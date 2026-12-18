// ==UserScript==
// @name         Import Qobuz releases to MusicBrainz
// @description  Import Qobuz albums into MusicBrainz and switch between Qobuz Store, Open and Play URLs
// @version      2026.12.18.3
// @namespace    https://github.com/murdos/musicbrainz-userscripts
// @downloadURL  https://raw.github.com/murdos/musicbrainz-userscripts/master/qobuz_importer.user.js
// @updateURL    https://raw.github.com/murdos/musicbrainz-userscripts/master/qobuz_importer.user.js
// @match        https://www.qobuz.com/*/album/*
// @match        https://www.qobuz.com/*/interpreter/*
// @match        https://www.qobuz.com/*/label/*
// @match        https://www.qobuz.com/album/*
// @match        https://www.qobuz.com/interpreter/*
// @match        https://open.qobuz.com/album/*
// @match        https://open.qobuz.com/artist/*
// @match        https://play.qobuz.com/*
// @connect      musicbrainz.org
// @require      https://ajax.googleapis.com/ajax/libs/jquery/2.1.4/jquery.min.js
// @require      https://raw.githubusercontent.com/murdos/musicbrainz-userscripts/17f74bff40e00823f552b0f5e47a10478599f81e/lib/mbimport.js
// @require      lib/logger.js
// @require      https://raw.githubusercontent.com/murdos/musicbrainz-userscripts/1130fdcd3013c7bfa220ee8a3079c2ed2eae95f0/lib/mblinks.js
// @require      https://raw.githubusercontent.com/murdos/musicbrainz-userscripts/c9c1bbee4cb7e1d6219ddf28d19fab72608256d2/lib/mbimportstyle.js
// @grant        GM.xmlHttpRequest
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_setClipboard
// @icon         https://metabrainz.org/static/img/projects/musicbrainz.svg
// @run-at       document-start
// ==/UserScript==

// prevent JQuery conflicts, see http://wiki.greasespot.net/@grant
this.$ = this.jQuery = jQuery.noConflict(true);

const DEBUG = false;

if (DEBUG) {
    LOGGER.setLevel('debug');
}

// list of qobuz artist id which should be mapped to Various Artists
const various_artists_ids = [26887, 145383, 353325, 183869, 997899, 2225160];
const various_composers_ids = [573076];

let is_classical = false; // release detected as classical
let album_artist_data = {}; // for switching album artists on classical

function escapeRegex(value) {
    return value.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
}

/**
 * Extract the stable Qobuz entity ID from any supported www, open, or play URL.
 */
function getQobuzEntityId(url, mb_type) {
    let parsedUrl;
    try {
        parsedUrl = new URL(url);
    } catch {
        return null;
    }
    if (!['www.qobuz.com', 'open.qobuz.com', 'play.qobuz.com'].includes(parsedUrl.hostname)) {
        return null;
    }

    const path = parsedUrl.pathname;
    let match;
    switch (mb_type) {
        case 'artist':
            match = path.match(/^\/(?:[a-z]{2}-[a-z]{2}\/)?interpreter\/[^/]+\/(\d+)\/?$/i);
            if (!match) match = path.match(/^\/artist\/(\d+)\/?$/i);
            break;
        case 'release':
            match = path.match(/^\/(?:[a-z]{2}-[a-z]{2}\/)?album\/[^/]+\/([^/]+)\/?$/i);
            if (!match) match = path.match(/^\/album\/([^/]+)\/?$/i);
            break;
        case 'label':
            match = path.match(/^\/(?:[a-z]{2}-[a-z]{2}\/)?label\/[^/]+\/download-streaming-albums\/(\d+)\/?$/i);
            if (!match) match = path.match(/^\/label\/(\d+)\/?$/i);
            break;
        default:
            return null;
    }
    return match?.[1] || null;
}

function getQobuzDestinationUrls(url, locale) {
    const releaseId = getQobuzEntityId(url.href, 'release');
    const artistId = getQobuzEntityId(url.href, 'artist');
    const id = releaseId || artistId;
    if (!id) return null;

    const type = releaseId ? 'album' : 'artist';
    const storeType = releaseId ? 'album' : 'interpreter';
    // Qobuz’s localized store accepts a placeholder slug when only the ID is known.
    const store =
        url.hostname === 'www.qobuz.com' ? `${url.origin}${url.pathname}` : `https://www.qobuz.com/${locale}/${storeType}/-/${id}`;

    return {
        Store: store,
        Open: `https://open.qobuz.com/${type}/${id}`,
        Play: `https://play.qobuz.com/${type}/${id}`,
    };
}

function createQobuzLinkSwitcher(urls, hostname) {
    const container = document.createElement('div');
    container.id = 'qobuz-link-switcher';
    const shadow = container.attachShadow({ mode: 'open' });
    const dark = hostname === 'play.qobuz.com';
    shadow.innerHTML = `<style>
        :host { position: relative; flex: none; align-self: center; z-index: 1000; }
        :host(.qobuz-switcher-side) { position: fixed; top: 76px; right: 8px; margin: 0; z-index: 1000; }
        details { font: 12px/1.4 system-ui, sans-serif; color: ${dark ? '#eee' : '#333'}; }
        summary, .links { background: ${dark ? '#242424' : '#fff'}; border: 1px solid ${dark ? '#555' : '#ccc'}; border-radius: 6px; }
        summary { cursor: pointer; padding: 5px 8px; white-space: nowrap; }
        .links { position: absolute; top: calc(100% + 4px); right: 0; min-width: 144px; padding: 4px; box-shadow: 0 3px 12px #0002; }
        .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 3px 5px; }
        a { color: ${dark ? '#8fc5ff' : '#005eb8'}; text-decoration: underline; text-underline-offset: 2px; padding: 4px 0; }
        a:hover { text-decoration-thickness: 2px; }
        a[aria-current] { font-weight: bold; }
        button { font: 11px/1.4 system-ui, sans-serif; color: ${dark ? '#b5b5b5' : '#666'}; background: transparent; border: 0; border-radius: 4px; cursor: pointer; padding: 3px 6px; }
        button:hover { color: inherit; background: ${dark ? '#444' : '#eee'}; }
    </style><details><summary>Qobuz links</summary><div class="links"></div></details>`;

    for (const [name, href] of Object.entries(urls)) {
        const row = document.createElement('div');
        row.className = 'row';
        const link = document.createElement('a');
        link.href = href;
        link.textContent = name;
        if (new URL(href).hostname === hostname) link.setAttribute('aria-current', 'page');

        const copy = document.createElement('button');
        copy.type = 'button';
        copy.textContent = 'Copy';
        copy.setAttribute('aria-label', `Copy ${name} URL`);
        copy.addEventListener('click', () => {
            GM_setClipboard(href, 'text');
            copy.textContent = 'Copied';
            setTimeout(() => {
                copy.textContent = 'Copy';
            }, 1200);
        });
        row.append(link, copy);
        shadow.querySelector('.links').append(row);
    }
    return container;
}

function initialiseQobuzLinkSwitcher() {
    let previousPath;
    let switcher;
    const refresh = () => {
        const url = new URL(window.location.href);
        const headerButton = document.querySelector(url.hostname === 'play.qobuz.com' ? '.NavBar__rightContainer' : '.header__button');
        const inHeader = url.hostname !== 'www.qobuz.com' && headerButton;
        const parent = inHeader ? headerButton.parentElement : document.body;
        if (url.pathname === previousPath && switcher?.isConnected && switcher.parentElement === parent) return;
        if (url.pathname === previousPath && !switcher) return;
        switcher?.remove();
        switcher = null;
        previousPath = url.pathname;

        const locale = url.hostname === 'www.qobuz.com' && url.pathname.match(/^\/([a-z]{2}-[a-z]{2})\//i)?.[1];
        if (locale) GM_setValue('qobuzStoreLocale', locale);
        const destinations = getQobuzDestinationUrls(url, locale || GM_getValue('qobuzStoreLocale', 'fr-fr'));
        if (!destinations) return;

        switcher = createQobuzLinkSwitcher(destinations, url.hostname);
        if (inHeader) {
            // The player’s global margin reset overrides normal :host margin declarations.
            if (url.hostname === 'play.qobuz.com') switcher.style.marginInline = '12px';
            headerButton.before(switcher);
        } else {
            switcher.classList.add('qobuz-switcher-side');
            document.body.append(switcher);
        }
    };
    refresh();
    document.addEventListener(
        'click',
        event => {
            if (switcher && !event.composedPath().includes(switcher)) {
                switcher.shadowRoot.querySelector('details').open = false;
            }
        },
        true,
    );
    // The web player changes routes without reloading the document.
    if (window.location.hostname === 'play.qobuz.com') setInterval(refresh, 500);
}

/**
 * Build a Lucene-compatible regex matching every supported URL for one Qobuz entity.
 * open and play are part of the same query as all localized and locale-free www URLs.
 */
function getQobuzUrlRegex(entityId, mb_type) {
    const id = escapeRegex(entityId);
    switch (mb_type) {
        case 'artist':
            return String.raw`https:\/\/((www\.qobuz\.com\/([a-z]{2}-[a-z]{2}\/)?interpreter\/[^\/]+)|((open|play)\.qobuz\.com\/artist))\/${id}\/?`;
        case 'release':
            return String.raw`https:\/\/((www\.qobuz\.com\/([a-z]{2}-[a-z]{2}\/)?album\/[^\/]+)|((open|play)\.qobuz\.com\/album))\/${id}\/?`;
        case 'label':
            return String.raw`https:\/\/((www\.qobuz\.com\/([a-z]{2}-[a-z]{2}\/)?label\/[^\/]+\/download-streaming-albums)|(play\.qobuz\.com\/label))\/${id}\/?`;
        default:
            return null;
    }
}

function createQobuzMbLinkQuery(url, mb_type, insert_func, complete_func) {
    const entityId = getQobuzEntityId(url, mb_type);
    const url_regex = entityId && getQobuzUrlRegex(entityId, mb_type);
    if (!entityId || !url_regex) return null;
    return {
        url,
        url_regex,
        mb_type,
        insert_func,
        complete_func,
        key: `qobuz:${mb_type}:${entityId}`,
    };
}

function isVariousArtists(artist) {
    // Check hard-coded various artist ids
    if ($.inArray(artist.id, various_artists_ids) != -1 || $.inArray(artist.id, various_composers_ids) != -1) {
        return true;
    } else if ($.inArray(artist.slug, ['various-artist', 'various-composers']) != -1) {
        // Let's assume various based on the slug
        return true;
    }
    return false;
}

function getPerformers(trackobj) {
    return (
        (typeof trackobj.performers !== 'undefined' &&
            trackobj.performers
                .replace('\r', '')
                .split(' - ')
                .map(function (v) {
                    let list = v.split(', ');
                    let name = list.shift();
                    return [name, list];
                })) || [[trackobj.performer.name, ['Primary']]]
    );
}

function parseRelease(data) {
    const locale = getCurrentLocale();
    let release = {};

    release.script = 'Latn';
    release.url = `https://www.qobuz.com${data.relative_url}`; // no lang

    release.title = data.title;
    if ($.inArray('Classique', data.genres_list) != -1) {
        is_classical = true;
        release.classical = {};
        release.classical.discs = [];
        album_artist_data.classical_is_various = false;
        album_artist_data.normal_is_various = false;
        // Use composer on classical
        if (typeof data.composer !== 'undefined') {
            if (isVariousArtists(data.composer)) {
                release.classical.artist_credit = [MBImport.specialArtist('various_artists')];
                album_artist_data.classical_is_various = true;
            } else {
                release.classical.artist_credit = MBImport.makeArtistCredits([data.composer.name]);
            }
        } else {
            release.classical.artist_credit = MBImport.makeArtistCredits([data.artist.name]);
        }
    }

    if (isVariousArtists(data.artist)) {
        release.artist_credit = [MBImport.specialArtist('various_artists')];
        release.artist_credit[0].mbid = '89ad4ac3-39f7-470e-963a-56509c546377'; // various artists mbid
        album_artist_data.normal_is_various = true;
    } else {
        release.artist_credit = MBImport.makeArtistCredits([data.artist.name]);
        release.artist_credit[0].qobuzUrl = `https://www.qobuz.com/${locale}/interpreter/${data.artist.slug}/${data.artist.id}`;
    }

    release.packaging = 'None';
    release.barcode = data.upc;
    release.country = 'XW'; // TODO: refine
    release.status = 'official';
    release.urls = [];
    release.urls.push({
        url: release.url,
        link_type: MBImport.URL_TYPES.purchase_for_download,
    });

    // release timestamps are using France time + daylight saving (GMT+1 or GMT+2),
    // add 3 hours to get the day of release (matching the one displayed)
    let releaseDate = new Date((parseInt(data.released_at, 10) + 3 * 3600) * 1000);
    release.year = releaseDate.getUTCFullYear();
    release.month = releaseDate.getUTCMonth() + 1;
    release.day = releaseDate.getUTCDate();

    release.labels = [];
    $.each(data.label.name.split(' - '), function (index, label) {
        release.labels.push({
            name: label,
            catno: '[none]', // no catno on qobuz ?
            qobuzUrl: `https://www.qobuz.com/${locale}/label/${data.label.slug}/download-streaming-albums/${data.label.id}`,
        });
    });
    release.isrcs = [];
    release.comment = 'Digital download';
    release.discs = [];
    let tracks = [],
        classical_tracks = [],
        old_media_num = 1;
    $.each(data.tracks.items, function (index, trackobj) {
        release.isrcs.push(trackobj.isrc);
        if (trackobj.media_number != old_media_num) {
            release.discs.push({
                tracks: tracks,
                format: 'Digital Media',
            });
            if (is_classical) {
                release.classical.discs.push({
                    tracks: classical_tracks,
                    format: 'Digital Media',
                });
                classical_tracks = [];
            }
            old_media_num = trackobj.media_number;
            tracks = [];
        }
        let track = {};
        track.title = trackobj.title.replace('"', '"');
        track.duration = trackobj.duration * 1000;
        let performers = getPerformers(trackobj);
        if (is_classical) {
            let classical_artists = [];
            if (typeof trackobj.composer !== 'undefined') {
                classical_artists.push(trackobj.composer.name);
            } else {
                $.each(performers, function (index, performer) {
                    if ($.inArray('Composer', performer[1]) != -1) {
                        classical_artists.push(performer[0]);
                    }
                });
            }
            let classical_track = $.extend({}, track);
            classical_track.artist_credit = MBImport.makeArtistCredits(classical_artists);
            classical_tracks.push(classical_track);
        }

        let artists = [];
        let featured_artists = [];
        $.each(performers, function (index, performer) {
            if ($.inArray('Featured Artist', performer[1]) != -1) {
                featured_artists.push(performer[0]);
            } else if (
                // (is_classical && $.inArray('Composer', performer[1]) != -1) ||
                $.inArray('MainArtist', performer[1]) != -1 ||
                $.inArray('Main Performer', performer[1]) != -1 ||
                $.inArray('Primary', performer[1]) != -1 ||
                $.inArray('interprète', performer[1]) != -1 ||
                $.inArray('Performer', performer[1]) != -1 ||
                $.inArray('Main Artist', performer[1]) != -1
            ) {
                artists.push(performer[0]);
            }
        });
        track.artist_credit = MBImport.makeArtistCredits(artists);
        if (featured_artists.length) {
            if (track.artist_credit.length) {
                track.artist_credit[track.artist_credit.length - 1].joinphrase = ' feat. ';
            }
            $.merge(track.artist_credit, MBImport.makeArtistCredits(featured_artists));
        }
        tracks.push(track);
    });
    release.discs.push({
        tracks: tracks,
        format: 'Digital Media',
    });
    if (is_classical) {
        release.classical.discs.push({
            tracks: classical_tracks,
            format: 'Digital Media',
        });
    }

    LOGGER.info('Parsed release: ', release);
    return release;
}

function insertErrorMessage(error_data) {
    let mbErrorMsg = $('<p class="musicbrainz_import">')
        .append('<h5>MB import</h5>')
        .append(`<em>Error ${error_data.code}: ${error_data.message}</em>`)
        .append('<p><strong>This probably means that you have to be logged in to Qobuz for the script to work.');
    $('#info div.meta').append(mbErrorMsg);
}

function changeAlbumArtist() {
    let album_artist, classical_artist;
    if (album_artist_data.forced) {
        // restore saved classical artist
        album_artist = album_artist_data.classical;
    } else {
        // use the original artist
        album_artist = $("#mbnormal input[name^='artist_credit.names.0.']");
    }
    classical_artist = $('#mbclassical input[name^="artist_credit.names.0."]').detach();
    if (typeof album_artist_data.classical === 'undefined') {
        album_artist_data.classical = classical_artist;
    }
    $('#mbclassical').prepend(album_artist);

    album_artist_data.forced = !album_artist_data.forced;
}

// Insert button into page under label information
function insertLink(release) {
    let edit_note = MBImport.makeEditNote(release.url, 'Qobuz'),
        parameters = MBImport.buildFormParameters(release, edit_note),
        $album_form = $(MBImport.buildFormHTML(parameters)),
        search_form = MBImport.buildSearchButton(release);
    let mbUI = $('<p class="musicbrainz_import">').append($album_form, search_form).hide();

    if (is_classical) {
        let classical_release = $.extend({}, release);
        classical_release.artist_credit = classical_release.classical.artist_credit;
        classical_release.discs = classical_release.classical.discs;

        let classical_parameters = MBImport.buildFormParameters(classical_release, edit_note),
            $classical_form = $(MBImport.buildFormHTML(classical_parameters));

        $('button', $classical_form).prop('title', 'The release was detected as classical. Import with composers as track artists.');
        $('button span', $classical_form).text('Import as classical');

        if (album_artist_data.classical_is_various && !album_artist_data.normal_is_various) {
            // Create stuff for forcing album artist
            $album_form.prop('id', 'mbnormal');
            $classical_form.prop('id', 'mbclassical');
            album_artist_data.forced = false;
        }
        mbUI.append('<p>');
        mbUI.append($classical_form);
        let title = 'Force album artist on classical import. Album artist will be various artists if there are multiple composers.';
        mbUI.append(
            $(
                `<label for="force_album_artist" class="musicbrainz_import" title="${title}"><input id="force_album_artist" type="checkbox" title="${title}">Force album artist</label>`,
            ),
        );
    }

    mbUI.append($('<button id="isrcs" type="submit" title="Show list of ISRCs">Show ISRCs</button>'));
    mbUI.append(
        MBImport.buildHarmonyButton({
            barcode: release.barcode,
            release_url: release.url,
            variant: 'full',
        }),
    );
    mbUI.css({
        marginTop: '5px',
        display: 'flex',
        alignItems: 'center',
        gap: '2px',
        flexWrap: 'wrap',
    });

    $('.album-meta').append(mbUI);
    mbUI.after($(`<textarea id="isrclist" style="display:none">${release.isrcs.join('\n')}</textarea>`));
    $('#isrclist').css({
        width: '100%',
        height: '100px',
    });
    $('form.musicbrainz_import').css({
        display: 'inline-block',
        margin: '1px',
    });
    $('form.musicbrainz_import img').css({
        display: 'inline-block',
        width: '16px',
        height: '16px',
    });
    $('label.musicbrainz_import').css({
        'white-space': 'nowrap',
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        cursor: 'pointer',
        'font-family': 'Arial',
        'font-size': '12px',
        padding: '2px 6px',
        margin: '0',
        color: '#334',
        height: '26px',
        'box-sizing': 'border-box',
    });
    $('label.musicbrainz_import input').css({
        cursor: 'pointer',
    });
    mbUI.slideDown();
}

function extractAlbumData() {
    return new Promise((resolve, reject) => {
        const script_elements = document.querySelectorAll('script[type="application/ld+json"]');
        for (const script of script_elements) {
            const json_data = JSON.parse(script.textContent);
            if (json_data['@type'] === 'Product' && json_data.sku) {
                let sku = json_data.sku;
                // Use the Qobuz API to get the album data for the SKU
                const req = new XMLHttpRequest();
                req.open('GET', `https://www.qobuz.com/api.json/0.2/album/get?album_id=${sku}`, true);
                req.setRequestHeader('X-App-Id', '712109809');
                req.onreadystatechange = function () {
                    if (req.readyState === 4) {
                        if (req.status === 200) {
                            const raw_release_data = JSON.parse(req.responseText);
                            resolve(raw_release_data);
                        } else {
                            console.error('Qobuz API request failed', sku, req.status, req.statusText);
                            reject({ message: 'Qobuz API request failed', code: req.status });
                        }
                    }
                };
                req.onerror = function () {
                    reject({ message: 'Qobuz API request network error', code: '?' });
                };
                req.send();
            }
        }
    });
}

/**
 * Get the current locale from the URL like https://www.qobuz.com/us-en/*, if not found, default is fr-fr.
 */
function getCurrentLocale() {
    const locale = window.location.href.match(/https:\/\/www\.qobuz\.com\/([a-z]{2}-[a-z]{2})\//)?.[1] || 'fr-fr';
    return locale;
}

/**
 * Lookup the release in MB and add the link to the page.
 */
function lookupReleaseAndDisplayLinks({ release, mblinks }) {
    let isReleaseLinkInserted = false;

    const insertReleaseLinkCb = function (link) {
        if (!isReleaseLinkInserted) {
            $('.album-title').append(link);
            $('.album-title a').css({
                position: 'relative',
                top: '-11px',
                display: 'inline-block', // for margin-top to work inside inline
                marginTop: '6px',
            });
            isReleaseLinkInserted = true;
        }
    };

    const query = createQobuzMbLinkQuery(release.url, 'release', insertReleaseLinkCb);
    if (query) mblinks.searchAndDisplayMbLinksByRegex([query]);
}

/**
 * Lookup the artists in MB and add the links to the page.
 */
function lookupArtistAndDisplayLinks({ release, mblinks }) {
    const queries = [];
    for (const artist of release.artist_credit) {
        let isArtistLinkInserted = false;

        const insertArtistLinkCb = function (link) {
            if (!isArtistLinkInserted) {
                $('.artist-name').append(link);
                $('.artist-name a').css({
                    display: 'inline-block',
                    marginTop: '6px',
                    position: 'relative',
                    top: '-11px',
                });
                isArtistLinkInserted = true;
            }
        };

        if (!artist.qobuzUrl) continue;
        const query = createQobuzMbLinkQuery(artist.qobuzUrl, 'artist', insertArtistLinkCb);
        if (!query) continue;
        queries.push(query);

        // Try to get artist MBID from cache and add it to release data
        const artist_mbid = mblinks.resolveMBID(query.key);
        if (artist_mbid) {
            artist.mbid = artist_mbid;
        }
    }
    mblinks.searchAndDisplayMbLinksByRegex(queries);
}

/**
 * Lookup the label in MB and add the link to the page.
 */
function lookupLabelAndDisplayLinks({ release, mblinks }) {
    const locale = getCurrentLocale();
    const queries = [];
    let isLabelLinkInserted = false;
    const insertLabelLinkCb = function (link) {
        if (isLabelLinkInserted) {
            return;
        }
        const label_link = $(`li.album-meta__item a.album-meta__link[href*="/${locale}/label/"]`);
        if (label_link) {
            label_link.after(link);
            isLabelLinkInserted = true;
        }
    };

    for (const label of release.labels) {
        const query = createQobuzMbLinkQuery(label.qobuzUrl, 'label', insertLabelLinkCb);
        if (!query) continue;
        queries.push(query);

        // Try to get label MBID from cache and add it to release data
        const label_mbid = mblinks.resolveMBID(query.key);
        if (label_mbid) {
            label.mbid = label_mbid;
        }
    }
    mblinks.searchAndDisplayMbLinksByRegex(queries);
}

function completeMbLookupsBeforeElements(elements, result) {
    for (const element of elements) {
        const indicator = element.previousElementSibling;
        if (indicator?.classList.contains('mb_searchit')) {
            MBSetLookupIndicatorState(indicator, result.status === 'error' ? 'error' : 'search');
        }
    }
}

function removeMbSearchLinksBefore(element) {
    while (element.previousElementSibling?.classList.contains('mb_searchit')) {
        element.previousElementSibling.remove();
    }
}

/*
 * Search placeholders are only useful before an unresolved Qobuz link. If a placeholder or resolved MB icon is already there, leave the DOM as-is.
 */
function hasMbIndicatorBeforeElement(element) {
    const sibling = element.previousElementSibling;
    return Boolean(sibling?.classList.contains('mb_searchit') || sibling?.matches('a[href^="https://musicbrainz.org/"]'));
}

function insertMbSearchLinkBeforeElement(element, mb_type, entityName) {
    if (hasMbIndicatorBeforeElement(element)) {
        return;
    }
    element.before(
        MBCreateLookupIndicator(mb_type, entityName, {
            searchMode: mb_type === 'release' ? 'indexed' : 'exact',
        }),
    );
}

/*
 * Extract the MB href from the generated link HTML so alias lookups can be deduped by target entity, not by the Qobuz URL variant that found it.
 */
function getLinkHref(link) {
    const template = document.createElement('template');
    template.innerHTML = link.trim();
    const anchor = template.content.querySelector('a[href]');
    return anchor?.href;
}

/*
 * Discography pages query several URL forms for the same Qobuz entity. When two aliases resolve to the same MB URL, avoid inserting the same icon twice.
 */
function hasMbLinkBeforeElement(element, href) {
    let sibling = element.previousElementSibling;
    while (sibling?.classList.contains('mb_searchit') || sibling?.matches('a[href^="https://musicbrainz.org/"]')) {
        if (sibling instanceof HTMLAnchorElement && sibling.href === href) {
            return true;
        }
        sibling = sibling.previousElementSibling;
    }
    return false;
}

function insertMbLinkBeforeElements(elements, link) {
    const styledLink = link.replace('<a ', '<a style="vertical-align:top" ');
    const href = getLinkHref(styledLink);
    const insertedElements = new Set();

    for (const element of elements) {
        if (insertedElements.has(element)) {
            continue;
        }
        insertedElements.add(element);
        if (href && hasMbLinkBeforeElement(element, href)) {
            continue;
        }
        removeMbSearchLinksBefore(element);
        element.insertAdjacentHTML('beforebegin', styledLink);
    }
}

function collectQobuzEntityLink(entityMap, url, mb_type, element) {
    const entityId = getQobuzEntityId(url, mb_type);
    if (!entityId) return;
    const key = `${mb_type}:${entityId}`;
    if (!entityMap.has(key)) entityMap.set(key, { url, elements: [] });
    entityMap.get(key).elements.push(element);
}

function processDiscographyPage({ mblinks }) {
    MBSearchItStyle();

    const items = document.querySelectorAll('.product__item');
    const artist_urls_data = [];
    const label_urls_data = [];
    const album_urls_data = [];
    const artist_urls_map = new Map();
    const label_urls_map = new Map();
    const album_urls_map = new Map();

    // Collect all artist links from the page
    for (const item of items) {
        const container = item.querySelector('.product__container');
        if (!container) {
            continue;
        }
        const artist_link = container.querySelector('a[href*="interpreter"]');
        if (artist_link && artist_link instanceof HTMLAnchorElement && artist_link.href) {
            const artist_url = artist_link.href.split('?')[0].split('#')[0];
            collectQobuzEntityLink(artist_urls_map, artist_url, 'artist', artist_link);
        }

        const label_link = container.querySelector('a[href*="label"]');
        if (label_link && label_link instanceof HTMLAnchorElement && label_link.href) {
            const label_url = label_link.href.split('?')[0].split('#')[0];
            collectQobuzEntityLink(label_urls_map, label_url, 'label', label_link);
        }

        const album_link = container.querySelector('a[href*="album"]');
        if (album_link && album_link instanceof HTMLAnchorElement && album_link.href) {
            const album_url = album_link.href.split('?')[0].split('#')[0];
            collectQobuzEntityLink(album_urls_map, album_url, 'release', album_link);
        }
    }

    // Build urls_data array for batch processing
    const elementsWithSearchLink = new Set();

    artist_urls_map.forEach(({ url: artist_url, elements: artist_link_elements }) => {
        for (const element of artist_link_elements) {
            if (!elementsWithSearchLink.has(element)) {
                elementsWithSearchLink.add(element);
                insertMbSearchLinkBeforeElement(element, 'artist', element.textContent.trim());
            }
        }
        const query = createQobuzMbLinkQuery(
            artist_url,
            'artist',
            function (link) {
                insertMbLinkBeforeElements(artist_link_elements, link);
            },
            result => completeMbLookupsBeforeElements(artist_link_elements, result),
        );
        if (query) artist_urls_data.push(query);
    });

    label_urls_map.forEach(({ url: label_url, elements: label_link_elements }) => {
        for (const element of label_link_elements) {
            if (!elementsWithSearchLink.has(element)) {
                elementsWithSearchLink.add(element);
                insertMbSearchLinkBeforeElement(element, 'label', element.textContent.trim());
            }
        }
        const query = createQobuzMbLinkQuery(
            label_url,
            'label',
            function (link) {
                insertMbLinkBeforeElements(label_link_elements, link);
            },
            result => completeMbLookupsBeforeElements(label_link_elements, result),
        );
        if (query) label_urls_data.push(query);
    });

    album_urls_map.forEach(({ url: album_url, elements: album_link_elements }) => {
        for (const element of album_link_elements) {
            if (!elementsWithSearchLink.has(element)) {
                elementsWithSearchLink.add(element);
                const albumName = element.querySelector('.product__name')?.textContent.trim() || element.textContent.trim();
                insertMbSearchLinkBeforeElement(element, 'release', albumName);
            }
        }
        const query = createQobuzMbLinkQuery(
            album_url,
            'release',
            function (link) {
                insertMbLinkBeforeElements(album_link_elements, link);
            },
            result => completeMbLookupsBeforeElements(album_link_elements, result),
        );
        if (query) album_urls_data.push(query);
    });

    // Batch retrieve and display links
    mblinks.searchAndDisplayMbLinksByRegex(artist_urls_data);
    mblinks.searchAndDisplayMbLinksByRegex(label_urls_data);
    mblinks.searchAndDisplayMbLinksByRegex(album_urls_data);
}

function processReleasePage({ mblinks }) {
    MBImportStyle();

    extractAlbumData()
        .then(raw_release_data => {
            let release = parseRelease(raw_release_data);
            lookupReleaseAndDisplayLinks({ release, mblinks });
            lookupArtistAndDisplayLinks({ release, mblinks });
            lookupLabelAndDisplayLinks({ release, mblinks });
            insertLink(release);
        })
        .catch(error => {
            console.error('Error extracting album data:', error);
            insertErrorMessage(error);
        });

    // Replace the image zoom link with the maximum size image link
    const ogImageMetaElement = document.querySelector('meta[property="og:image"]');
    if (ogImageMetaElement) {
        const content = ogImageMetaElement.getAttribute('content');
        if (content) {
            let maxImgURL = content.replace('_600', '_max');
            document.querySelectorAll('img.album-cover__image').forEach(imgElement => {
                imgElement.setAttribute('src', maxImgURL);
            });
        }
    }
}

$(document).ready(function () {
    initialiseQobuzLinkSwitcher();
    if (window.location.hostname !== 'www.qobuz.com') return;

    document.head.insertAdjacentHTML(
        'beforeend',
        `<style>
            a:has(.product__name) {
                width: calc(100% - 22px);
            }
        </style>`,
    );

    // Initialize MBLinks for checking already imported releases
    const mblinks = new MBLinks('QOBUZ_MBLINKS_CACHE');
    const pageTypeRegex = new RegExp(`^\\/([a-z]{2}-[a-z]{2})?(?:\\/)?(interpreter|album|label)\\/`);

    const pageType = window.location.pathname.match(pageTypeRegex)?.[2];

    if (!pageType) {
        return;
    } else {
        switch (pageType) {
            case 'interpreter':
                processDiscographyPage({ mblinks });
                break;
            case 'album':
                processReleasePage({ mblinks });
                break;
            case 'label':
                processDiscographyPage({ mblinks });
                break;
            default:
                return;
        }
    }
});

$(document).on('click', '#isrcs', function () {
    $('#isrclist').toggle();
    if ($('#isrclist').is(':visible')) {
        $('#isrclist').select();
        $(this).text('Hide ISRCs');
    } else $(this).text('Show ISRCs');
    return false;
});

$(document).on('click', '#force_album_artist', function () {
    changeAlbumArtist();
});
