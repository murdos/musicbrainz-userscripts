// ==UserScript==
// @name         Display shortcut for relationships on MusicBrainz
// @description  Display icon shortcuts for release group, release, recording and work relationships so you can open links to sites such as Amazon, Discogs and Wikipedia directly from entity lists.
// @version      2026.12.25.1
// @author       Aurelien Mino <aurelien.mino@gmail.com>
// @license      GPL (http://www.gnu.org/copyleft/gpl.html)
// @namespace    https://github.com/murdos/musicbrainz-userscripts
// @downloadURL  https://raw.githubusercontent.com/murdos/musicbrainz-userscripts/dist/mb_relationship_shortcuts.user.js
// @updateURL    https://raw.githubusercontent.com/murdos/musicbrainz-userscripts/dist/mb_relationship_shortcuts.user.js
// @match        *://*.musicbrainz.org/artist/*
// @match        *://*.musicbrainz.org/release-group/*
// @match        *://*.musicbrainz.org/label/*
// @exclude      */artist/*/recordings*
// @exclude      */edit
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    function getGmApi(name) {
      // Tampermonkey may only inject granted APIs when the script references them directly.
      const apis = {};
      if (typeof GM !== 'undefined') {
        apis.getValue = GM.getValue;
        apis.setValue = GM.setValue;
        apis.xmlHttpRequest = GM.xmlHttpRequest;
      }
      if (!apis.getValue && typeof GM_getValue !== 'undefined') {
        apis.getValue = GM_getValue;
      }
      if (!apis.setValue && typeof GM_setValue !== 'undefined') {
        apis.setValue = GM_setValue;
      }
      if (!apis.xmlHttpRequest && typeof GM_xmlhttpRequest !== 'undefined') {
        apis.xmlHttpRequest = GM_xmlhttpRequest;
      }
      return apis[name];
    }

    function getRawHeader(rawHeaders, name) {
      const expectedName = name.toLowerCase();
      for (const line of rawHeaders.split(/\r?\n/)) {
        const separator = line.indexOf(':');
        if (separator >= 0 && line.slice(0, separator).trim().toLowerCase() === expectedName) {
          return line.slice(separator + 1).trim();
        }
      }
      return null;
    }
    function requestJSON(url) {
      const gmRequest = getGmApi('xmlHttpRequest');
      if (!gmRequest) {
        return fetch(url, {
          headers: {
            Accept: 'application/json'
          }
        }).then(response => ({
          ok: response.ok,
          status: response.status,
          getHeader: name => response.headers?.get(name) ?? null,
          json: () => response.json()
        }));
      }
      return new Promise((resolve, reject) => {
        gmRequest({
          method: 'GET',
          url,
          headers: {
            Accept: 'application/json'
          },
          responseType: 'json',
          onload: response => {
            resolve({
              ok: response.status >= 200 && response.status < 300,
              status: response.status,
              getHeader: name => getRawHeader(response.responseHeaders, name),
              json: () => Promise.resolve(response.response ?? JSON.parse(response.responseText))
            });
          },
          onerror: () => reject(new Error('Network request failed'))
        });
      });
    }
    function getRetryDelayMs(response) {
      const retryAfter = response.getHeader('retry-after');
      if (retryAfter) {
        const seconds = Number(retryAfter);
        const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now();
        if (Number.isFinite(delay) && delay >= 0) return delay;
      }
      const resetSeconds = Number(response.getHeader('x-ratelimit-reset'));
      if (!Number.isFinite(resetSeconds) || resetSeconds <= 0) return undefined;
      const serverDate = Date.parse(response.getHeader('date') ?? '');
      const referenceTime = Number.isFinite(serverDate) ? serverDate : Date.now();
      return Math.max(0, resetSeconds * 1000 - referenceTime);
    }
    class MusicBrainzRequests {
      pendingRequests = [];
      requestTimer;
      requestInFlight = false;
      nextRequestAt = 0;
      rateLimitResetAt = 0;
      consecutiveRequestFailures = 0;

      /**
       * Queues a JSON GET and retries server and network failures within five minutes.
       * Retries pause the whole queue when MusicBrainz signals that it is rate-limiting requests.
       */
      getJSON(url, notFoundValue) {
        const retryDeadline = Date.now() + 5 * 60 * 1000;
        return new Promise((resolve, reject) => {
          const retry = (error, serverDelayMs = 0) => {
            const retryDelayMs = this.recordRequestFailure(serverDelayMs);
            if (Date.now() + retryDelayMs <= retryDeadline) {
              setTimeout(() => this.scheduleRequest(doRequest, true), retryDelayMs);
            } else {
              reject(error);
            }
          };
          const doRequest = async () => {
            let response;
            try {
              response = await requestJSON(url);
            } catch (error) {
              // Extension throttling and ordinary network failures both arrive without an HTTP status.
              retry(error);
              return;
            }
            const serverDelayMs = getRetryDelayMs(response) ?? 0;
            if (!response.ok) {
              const error = new Error(`MusicBrainz returned HTTP ${response.status}`);
              if (response.status >= 500 && response.status < 600) {
                retry(error, serverDelayMs);
              } else {
                this.consecutiveRequestFailures = 0;
                if (response.status === 404 && notFoundValue !== undefined) {
                  resolve(notFoundValue);
                } else {
                  reject(error);
                }
              }
              return;
            }
            this.consecutiveRequestFailures = 0;
            if (response.getHeader('x-ratelimit-remaining') === '0') this.pauseRequests(serverDelayMs);
            try {
              resolve(await response.json());
            } catch (error) {
              reject(error);
            }
          };
          this.scheduleRequest(doRequest);
        });
      }
      scheduleRequest(request, priority = false) {
        if (priority) this.pendingRequests.unshift(request);else this.pendingRequests.push(request);
        this.runNextRequest();
      }
      recordRequestFailure(serverDelayMs) {
        this.consecutiveRequestFailures += 1;
        const retryDelayMs = Math.max(serverDelayMs, Math.min(30_000, 1000 * 2 ** (this.consecutiveRequestFailures - 1)));
        this.pauseRequests(retryDelayMs);
        return retryDelayMs;
      }
      pauseRequests(delayMs) {
        this.rateLimitResetAt = Math.max(this.rateLimitResetAt, Date.now() + delayMs);
      }
      runNextRequest() {
        if (this.requestTimer || this.requestInFlight || this.pendingRequests.length === 0) return;
        const now = Date.now();
        const runAt = Math.max(now, this.nextRequestAt, this.rateLimitResetAt);
        const delay = runAt - now;
        if (delay > 0) {
          this.requestTimer = setTimeout(() => {
            this.requestTimer = undefined;
            this.runNextRequest();
          }, Math.min(delay, 2_147_483_647));
          return;
        }
        const request = this.pendingRequests.shift();
        this.nextRequestAt = now + 1000;
        this.requestInFlight = true;
        void Promise.resolve().then(request).catch(() => undefined).finally(() => {
          this.requestInFlight = false;
          this.runNextRequest();
        });
      }
    }

    const includes = {
      'release-group': 'release-group-rels+url-rels',
      release: 'release-rels+url-rels+discids',
      recording: 'work-rels',
      work: 'url-rels'
    };
    const MBID_PATTERN = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
    const listPath = new RegExp(`^/(artist|label|release-group)/(${MBID_PATTERN})(?:/(releases|recordings|works))?/?$`);
    const artistTabs = {
      releases: 'release',
      recordings: 'recording',
      works: 'work'
    };
    const PAGE_SIZE = 100;
    const requests = new MusicBrainzRequests();
    function getEntityList(url) {
      const [, parentType, parentId, tab] = listPath.exec(url.pathname) ?? [];
      if (!parentId || parentType !== 'artist' && parentType !== 'label' && parentType !== 'release-group') return;
      if (tab && parentType !== 'artist') return;
      let entityType = parentType === 'artist' ? 'release-group' : 'release';
      if (tab === 'releases' || tab === 'recordings' || tab === 'works') {
        entityType = artistTabs[tab];
      }
      const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '', 10) || 1);
      return {
        parentType,
        parentId,
        entityType,
        offset: (page - 1) * PAGE_SIZE
      };
    }
    async function fetchEntities({
      parentType,
      parentId,
      entityType,
      offset
    }) {
      const url = `/ws/2/${entityType}?${parentType}=${parentId}&inc=${includes[entityType]}&limit=${PAGE_SIZE}&offset=${offset}`;
      const data = await requests.getJSON(url);
      return data[`${entityType}s`] ?? [];
    }

    const urlRelationsIconClasses = {
      allmusic: 'allmusic',
      'amazon asin': 'amazon',
      'creative commons licensed download': 'creativecommons',
      'official homepage': 'home',
      discogs: 'discogs',
      imdb: 'imdb',
      lyrics: 'lyrics',
      secondhandsongs: 'secondhandsongs',
      vgmdb: 'vgmdb',
      wikidata: 'wikidata',
      wikipedia: 'wikipedia',
      'discography entry': 'home'
    };
    const otherDatabasesIconClasses = {
      'genius.com': 'genius',
      'd-nb.info': 'dnb',
      'www.musik-sammler.de': 'musiksammler',
      'rateyourmusic.com': 'rateyourmusic',
      'www.worldcat.org': 'worldcat',
      'nocs.acum.org.il': 'acum',
      'stereo-ve-mono.com': 'stereo-ve-mono',
      'lantis.jp': 'lantis',
      'jvcmusic.co.jp': 'jvcmusic',
      'metal-archives.com': 'metalarchives',
      'www.sonymusic.co.jp': 'sonymusic',
      'www.offiziellecharts.de': 'offiziellecharts'
    };
    const streamingIconClasses = {
      '7digital.com': 'sevendigital',
      'audiomack.com': 'audiomack',
      'music.amazon.': 'amazonmusic',
      'music.apple.com': 'applemusic',
      'bandcamp.com': 'bandcamp',
      'www.deezer.com': 'deezer',
      'www.hdtracks.com': 'hdtracks',
      'itunes.apple.com': 'itunes',
      'qobuz.com': 'qobuz',
      'soundcloud.com': 'soundcloud',
      'open.spotify.com': 'spotify',
      'tidal.com': 'tidal',
      'dlsite.com': 'dlsite',
      'beatport.com': 'beatport',
      'mora.jp': 'mora',
      'music.youtube.com': 'youtubemusic',
      'music.bugs.co.kr': 'bugs',
      'melon.com': 'melon',
      'www.youtube.com': 'youtube',
      'archive.org': 'archive',
      'mediafire.com': 'mediafire',
      'store.steampowered.com': 'steam'
    };
    const purchaseForMailOrderIconClasses = {
      'bandcamp.com': 'bandcamp'
    };
    const streamingRelationshipTypes = new Set(['free streaming', 'streaming', 'download for free', 'purchase for download']);
    const singleFromIcon = 'data:image/gif;base64,R0lGODlhDwALAJEAAP2ZAZmZmf///wAAACH5BAAAAAAALAAAAAAPAAsAAAIflI+pq2ABY0DAiYmwqOyaCoaHxjHaZp0e9UhQB8dCAQA7';
    const remasterIcon = 'http://web.archive.org/web/20060708200714/http://wiki.musicbrainz.org/-/musicbrainz/img/moin-www.png';
    function findIconClass(url, iconClasses) {
      return Object.entries(iconClasses).find(([partialUrl]) => url.includes(partialUrl))?.[1];
    }
    function getUrlShortcut(relation) {
      const href = relation.url?.resource;
      if (relation['target-type'] !== 'url' || !href) return undefined;
      let iconClass;
      if (streamingRelationshipTypes.has(relation.type)) {
        iconClass = findIconClass(href, streamingIconClasses);
      } else if (relation.type === 'purchase for mail-order') {
        iconClass = findIconClass(href, purchaseForMailOrderIconClasses);
      }
      iconClass ??= findIconClass(href, otherDatabasesIconClasses);
      if (!iconClass && Object.hasOwn(urlRelationsIconClasses, relation.type)) {
        iconClass = urlRelationsIconClasses[relation.type];
      }
      return iconClass ? {
        href,
        iconClass,
        ended: relation.ended ?? false
      } : undefined;
    }
    function getEntityShortcut(relation) {
      const targetType = relation['target-type'];
      if (targetType === 'release' && relation.type === 'remaster' && relation.release?.id) {
        return {
          href: `/release/${relation.release.id}`,
          icon: remasterIcon
        };
      }
      if ((targetType === 'release_group' || targetType === 'release-group') && relation.type === 'single from') {
        const id = (relation.release_group ?? relation['release-group'])?.id;
        if (id) return {
          href: `/release-group/${id}`,
          icon: singleFromIcon
        };
      }
      return undefined;
    }
    function renderShortcuts(relations) {
      const urlShortcuts = [];
      const activeUrlsByIcon = new Map();
      const entityLinksByIcon = new Map();
      for (const relation of relations) {
        const shortcut = getUrlShortcut(relation);
        if (shortcut) {
          urlShortcuts.push(shortcut);
          if (!shortcut.ended) {
            let activeUrls = activeUrlsByIcon.get(shortcut.iconClass);
            if (!activeUrls) {
              activeUrls = new Set();
              activeUrlsByIcon.set(shortcut.iconClass, activeUrls);
            }
            activeUrls.add(shortcut.href);
          }
          continue;
        }
        const entityShortcut = getEntityShortcut(relation);
        if (entityShortcut) {
          const {
            href,
            icon
          } = entityShortcut;
          const links = entityLinksByIcon.get(icon);
          if (links) {
            links.push(href);
          } else {
            entityLinksByIcon.set(icon, [href]);
          }
        }
      }
      const fragment = document.createDocumentFragment();
      const displayedIcons = new Set();
      for (const {
        href,
        iconClass,
        ended
      } of urlShortcuts) {
        if (ended && activeUrlsByIcon.get(iconClass)?.has(href)) continue;
        const key = `${ended ? 'ended' : 'active'}:${iconClass}`;
        if (displayedIcons.has(key)) continue;
        displayedIcons.add(key);
        const link = document.createElement('a');
        link.href = href;
        const icon = document.createElement('span');
        icon.classList.add('favicon', `${iconClass}-favicon`);
        if (ended) icon.classList.add('ended');
        link.append(icon);
        fragment.append(link);
      }
      for (const [icon, links] of entityLinksByIcon) {
        for (const href of links) {
          const link = document.createElement('a');
          link.href = href;
          const image = document.createElement('img');
          image.src = icon;
          link.append(image);
          fragment.append(link, '\u00a0');
        }
      }
      return fragment;
    }

    function getEntityId(cell, entityPath) {
      for (const link of cell.querySelectorAll('a[href]')) {
        if (link.origin !== window.location.origin) continue;
        const id = entityPath.exec(link.pathname)?.[1];
        if (id) return id;
      }
      return undefined;
    }
    function addRelationshipColumns(entityType) {
      const cellsById = new Map();
      const entityPath = new RegExp(`^/${entityType}/(${MBID_PATTERN})/?$`);
      for (const table of document.querySelectorAll('table.tbl')) {
        const rows = [...table.rows];
        let column = -1;
        for (const row of rows) {
          if (row.classList.contains('subh')) continue;
          column = [...row.cells].findIndex(cell => cell.tagName === 'TD' && getEntityId(cell, entityPath));
          if (column !== -1) break;
        }
        if (column === -1) continue;
        for (const row of rows) {
          if (row.classList.contains('subh')) {
            const heading = row.querySelector(':scope > th[colspan]');
            if (heading) heading.colSpan += 1;
            continue;
          }
          const entityCell = row.cells[column];
          if (!entityCell) continue;
          if (entityCell.tagName === 'TH') {
            const heading = document.createElement('th');
            heading.textContent = 'Relationships';
            entityCell.after(heading);
            continue;
          }
          const cell = document.createElement('td');
          cell.className = 'relationships';
          entityCell.after(cell);
          const id = getEntityId(entityCell, entityPath);
          if (!id) continue;
          const cells = cellsById.get(id);
          if (cells) {
            cells.push(cell);
          } else {
            cellsById.set(id, [cell]);
          }
        }
      }
      return cellsById;
    }

    var css = "td.relationships span.favicon{display:inline-block;width:16px;height:16px;vertical-align:middle;margin:2px}td.relationships span.favicon.ended{opacity:25%}.hdtracks-favicon{background-image:url(https://www.hdtracks.com/favicon.ico);background-size:16px}.sonymusic-favicon{background-image:url(https://www.sonymusic.co.jp/favicon.ico);background-size:16px}.dlsite-favicon{background-image:url(https://www.dlsite.com/images/web/common/favicon.ico);background-size:16px}.jvcmusic-favicon{background-image:url(https://www.jvcmusic.co.jp/favicon.ico);background-size:16px}.creativecommons-favicon{background-image:url(https://creativecommons.org/favicon.ico)}.lyrics-favicon{background-image:url(data:image/gif;base64,R0lGODlhEQARALMAAAAAAP////z8/Onp6dzc3KmpqaGhoZGRkYyMjHx8fP///wAAAAAAAAAAAAAAAAAAACH5BAEAAAoALAAAAAARABEAAARNUBCUqr0JEVnI+GA4EJ0WnGiKTskQGEcsy0YwVK6q2/g7/7Vba6cTumA/Gm9ITBl9yViw10Q9kdEps7o8RqU8EzcwIXlEIrOEgsFoBBEAOw==)}.mediafire-favicon{background-image:url(https://www.mediafire.com/favicon.ico)}.steam-favicon{background-image:url(https://store.steampowered.com/favicon.ico);background-size:16px}";

    async function init() {
      const list = getEntityList(new URL(window.location.href));
      if (!list) return;
      const cellsById = addRelationshipColumns(list.entityType);
      if (cellsById.size === 0) return;
      const style = document.createElement('style');
      style.id = 'relationship-shortcuts-userscript-css';
      style.textContent = css;
      document.head.append(style);
      const entities = await fetchEntities(list);
      for (const {
        id,
        relations
      } of entities) {
        const cells = cellsById.get(id);
        if (!cells || !relations?.length) continue;
        const shortcuts = renderShortcuts(relations);
        for (const cell of cells) {
          cell.append(shortcuts.cloneNode(true));
        }
      }
    }
    function start() {
      init().catch(error => console.error('MusicBrainz API request failed', error));
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', start, {
        once: true
      });
    } else {
      start();
    }

})();
