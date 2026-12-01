// Class MBLinks : query MusicBrainz for urls and display links for matching urls
// The main method is searchAndDisplayMbLink()

// Example:
// document.addEventListener('DOMContentLoaded', function () {
//
//  var mblinks = new MBLinks('EXAMPLE_MBLINKS_CACHE', 7*24*60); // force refresh of cached links once a week
//
//  var artist_link = 'http://' + window.location.href.match( /^https?:\/\/(.*)\/album\/.+$/i)[1];
//  mblinks.searchAndDisplayMbLink(artist_link, 'artist', function (link) { document.querySelector('div#there').insertAdjacentHTML('beforebegin', link); } );
//
//  var album_link = 'http://' + window.location.href.match( /^https?:\/\/(.*\/album\/.+)$/i)[1];
//  mblinks.searchAndDisplayMbLink(album_link, 'release', function (link) { document.querySelector('div#there').insertAdjacentHTML('afterend', link); } );
// }

// user_cache_key = textual key used to store cached data in local storage
// version = optionnal version,  to force creation of a cache (ie. when format of keys changes)
// expiration = time in minutes before an entry is refreshed, value <= 0 disables cache reads, if undefined or false, use defaults
// oxlint-disable-next-line no-unused-vars
const MBLinks = function (user_cache_key, version, expiration) {
    /**
     * Processes a URL match from the MusicBrainz API response: updates cache and inserts
     * MusicBrainz links into all batch entries that reference this resource.
     *
     * @private
     * @param {Object} options - Options for processing the URL match.
     * @param {MBLinks} options.mblinks - The MBLinks instance (for cache and link creation).
     * @param {Array<{url: string, mb_type: string, insert_func: Function, key?: string, url_regex?: string}>} options.batch - Batch of URL data entries for this request.
     * @param {string} options.resource - The resource URL from the API response.
     * @param {Array<Object>} [options.relations] - Relations array from the API response.
     */
    function processUrlMatch({ mblinks, batch, resource, relations, foundQueries }) {
        const matching_urls_data = batch.filter(query => queryMatchesResource(query, resource));
        if (matching_urls_data.length === 0) return;

        if (!relations) return;

        matching_urls_data.forEach(reference => {
            const key = reference.key || reference.url;
            const _type = reference.mb_type.replace('-', '_');

            if (!mblinks.cache[key]) {
                mblinks.cache[key] = {
                    timestamp: new Date().getTime(),
                    urls: [],
                };
            }

            // Build map of mb_url -> ended (true only if every relation for that URL+entity is ended).
            const urlData = {};
            relations.forEach(relation => {
                if (_type in relation) {
                    const mb_url = `${mblinks.mb_server}/${reference.mb_type}/${relation[_type].id}`;
                    if (!(mb_url in urlData)) urlData[mb_url] = { ended: true };
                    if (!relation.ended) urlData[mb_url].ended = false;
                }
            });

            const cacheUrls = mblinks.cache[key].urls;
            const getUrl = entry => (typeof entry === 'string' ? entry : entry.url);
            Object.keys(urlData).forEach(mb_url => {
                foundQueries?.add(reference);
                const ended = urlData[mb_url].ended;
                const alreadyCached = cacheUrls.some(e => getUrl(e) === mb_url);
                if (!alreadyCached) {
                    cacheUrls.push({ url: mb_url, ended: _type === 'release' ? ended : false });
                }
                const link = mblinks.createMusicBrainzLink(mb_url, _type, _type === 'release' ? { ended } : {});
                reference.insert_func(link);
            });
        });
    }

    function queryMatchesResource(query, resource) {
        if (!query.url_regex) return query.url === resource;
        try {
            return new RegExp(`^(?:${query.url_regex})$`).test(resource);
        } catch {
            return false;
        }
    }

    this.supports_local_storage = (function () {
        try {
            return !!localStorage.getItem;
        } catch {
            return false;
        }
    })();

    this.ajax_requests = {
        // properties: "key": {handler: function, next: property, context: {}}
        first: '',
        last: '',
        empty: function () {
            return this.first == '';
        },
        push: function (key, handler, context) {
            if (key in this) {
                this[key].handler = handler;
                this[key].context = context;
            } else {
                this[key] = { handler: handler, next: '', context: context };
                if (this.first == '') {
                    this.first = this.last = key;
                } else {
                    this[this.last].next = key;
                    this.last = key;
                }
            }
        },
        shift: function () {
            if (this.empty()) {
                return;
            }
            let key = this.first;
            let handler = this[key].handler;
            let context = this[key].context;
            this.first = this[key].next;
            delete this[key]; // delete this property
            return handler.bind(context);
        },
    };
    let nextRequestAt = 0;
    let rateLimitResetAt = 0;
    let consecutiveRequestFailures = 0;
    let requestTimer;
    let requestInFlight = false;
    const pendingRequests = [];

    const recordRequestFailure = serverDelayMs => {
        consecutiveRequestFailures += 1;
        const retryDelayMs = Math.max(serverDelayMs, Math.min(30_000, 1000 * 2 ** (consecutiveRequestFailures - 1)));
        this.pauseRequests(retryDelayMs);
        return retryDelayMs;
    };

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
        const modernGM = Reflect.get(globalThis, 'GM');
        const gmRequest = modernGM?.xmlHttpRequest ?? Reflect.get(globalThis, 'GM_xmlhttpRequest');
        if (!gmRequest) {
            return fetch(url, { headers: { Accept: 'application/json' } }).then(response => ({
                ok: response.ok,
                status: response.status,
                getHeader: name => response.headers?.get(name) ?? null,
                json: () => response.json(),
            }));
        }

        return new Promise((resolve, reject) => {
            gmRequest({
                method: 'GET',
                url,
                headers: { Accept: 'application/json' },
                responseType: 'json',
                onload: response => {
                    resolve({
                        ok: response.status >= 200 && response.status < 300,
                        status: response.status,
                        getHeader: name => getRawHeader(response.responseHeaders, name),
                        json: () => Promise.resolve(response.response ?? JSON.parse(response.responseText)),
                    });
                },
                onerror: () => reject(new Error('Network request failed')),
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
    this.cache = {};
    this.expirationMinutes = typeof expiration != 'undefined' && expiration !== false ? parseInt(expiration, 10) : 90 * 24 * 60; // default to 90 days
    let cache_version = 3;
    this.user_cache_key = user_cache_key;
    this.cache_key = `${this.user_cache_key}-v${cache_version}${typeof version != 'undefined' ? `.${version}` : ''}`;
    this.mb_server = 'https://musicbrainz.org';
    // Icons are loaded from GitHub because musicbrainz.org serves a bot check page for cross-site image requests.
    this.icon_base_url =
        'https://raw.githubusercontent.com/metabrainz/musicbrainz-server/c5b627dce2304ddfdb1d9b54d5262a7569a389d6/root/static/images/entity';
    // overrides link title and img src url (per type), see createMusicBrainzLink()
    this.type_link_info = {
        release_group: {
            title: 'See this release group on MusicBrainz',
        },
        place: {
            img_src: `<img src="${this.icon_base_url}/place.svg" height=16 width=16 />`,
        },
    };

    this.initAjaxEngine = function () {
        let ajax_requests = this.ajax_requests;
        setInterval(function () {
            if (!ajax_requests.empty()) {
                let request = ajax_requests.shift();
                if (typeof request === 'function') {
                    request();
                }
            }
        }, 1000);
    };

    /**
     * GET JSON with retry on 5xx and status-less network errors, using server-provided rate-limit headers when available, with queue-wide exponential backoff capped at 30 seconds and a five-minute retry budget.
     * @param {string} url - The URL to request.
     * @param {function} successCallback - Called with response data on success.
     * @param {function} [alwaysCallback] - Called when the request is finally done (success or after giving up retries).
     */
    this.getJSONWithRetry = function (url, successCallback, alwaysCallback) {
        const retryDeadline = Date.now() + 5 * 60 * 1000;
        const retry = (serverDelayMs = 0) => {
            const retryDelayMs = recordRequestFailure(serverDelayMs);
            if (Date.now() + retryDelayMs <= retryDeadline) {
                setTimeout(() => this.scheduleRequest(doRequest, true), retryDelayMs);
            } else if (typeof alwaysCallback === 'function') {
                alwaysCallback(false);
            }
        };

        const doRequest = async () => {
            let response;
            try {
                response = await requestJSON(url);
            } catch {
                // Extension throttling and ordinary network failures both arrive without an HTTP status.
                retry();
                return;
            }

            const serverDelayMs = getRetryDelayMs(response) || 0;
            if (!response.ok) {
                if (response.status >= 500 && response.status < 600) {
                    retry(serverDelayMs);
                } else if (response.status === 404) {
                    // The URL endpoint uses 404 to report a resource with no relationships.
                    consecutiveRequestFailures = 0;
                    try {
                        successCallback({});
                        if (typeof alwaysCallback === 'function') alwaysCallback(true);
                    } catch {
                        if (typeof alwaysCallback === 'function') alwaysCallback(false);
                    }
                } else {
                    consecutiveRequestFailures = 0;
                    if (typeof alwaysCallback === 'function') alwaysCallback(false);
                }
                return;
            }

            consecutiveRequestFailures = 0;
            if (response.getHeader('x-ratelimit-remaining') === '0') this.pauseRequests(serverDelayMs);
            try {
                successCallback(await response.json());
                if (typeof alwaysCallback === 'function') alwaysCallback(true);
            } catch {
                if (typeof alwaysCallback === 'function') alwaysCallback(false);
            }
        };
        this.scheduleRequest(doRequest);
    };

    this.scheduleRequest = function (request, priority = false) {
        if (priority) pendingRequests.unshift(request);
        else pendingRequests.push(request);
        this.runNextRequest();
    };

    this.pauseRequests = function (delayMs) {
        rateLimitResetAt = Math.max(rateLimitResetAt, Date.now() + delayMs);
    };

    this.runNextRequest = function () {
        if (requestTimer || requestInFlight || pendingRequests.length === 0) return;

        const now = Date.now();
        const runAt = Math.max(now, nextRequestAt, rateLimitResetAt);
        const delay = runAt - now;
        if (delay > 0) {
            requestTimer = setTimeout(() => {
                requestTimer = undefined;
                this.runNextRequest();
            }, delay);
            return;
        }

        const request = pendingRequests.shift();
        nextRequestAt = now + 1000;
        requestInFlight = true;
        Promise.resolve()
            .then(request)
            .catch(() => undefined)
            .finally(() => {
                requestInFlight = false;
                this.runNextRequest();
            });
    };

    this.initCache = function () {
        if (!this.supports_local_storage) return;
        // Check if we already added links for this content
        this.cache = JSON.parse(localStorage.getItem(this.cache_key) || '{}');
        // remove old entries
        this.clearCacheExpired();
        // remove old cache versions
        this.removeOldCacheVersions();
    };

    this.saveCache = function () {
        if (!this.supports_local_storage) return;
        try {
            localStorage.setItem(this.cache_key, JSON.stringify(this.cache));
        } catch (e) {
            alert(e);
        }
    };

    this.removeOldCacheVersions = function () {
        let to_remove = [];
        for (let i = 0, len = localStorage.length; i < len; ++i) {
            let key = localStorage.key(i);
            if (key.startsWith(this.user_cache_key)) {
                if (key !== this.cache_key) {
                    // we don't want to remove current cache
                    to_remove.push(key);
                }
            }
        }
        // remove old cache keys
        for (const element of to_remove) {
            localStorage.removeItem(element);
        }
    };

    this.clearCacheExpired = function () {
        let new_cache = {};
        Object.keys(this.cache).forEach(key => {
            if (this.is_cached(key)) {
                new_cache[key] = this.cache[key];
            }
        });
        this.cache = new_cache;
    };

    this.is_cached = function (key) {
        return (
            this.cache[key] &&
            this.cache[key].urls &&
            this.cache[key].urls.length > 0 &&
            this.expirationMinutes > 0 &&
            new Date().getTime() < this.cache[key].timestamp + this.expirationMinutes * 60 * 1000
        );
    };

    // Search for ressource 'url' in local cache, and return the matching MBID if there's only matching MB entity.
    // If the url is not known by the cache, no attempt will be made to request the MusicBrainz webservice, in order to keep this method synchronous.
    this.resolveMBID = function (key) {
        if (this.is_cached(key) && this.cache[key].urls.length == 1) {
            const entry = this.cache[key].urls[0];
            const mb_url = typeof entry === 'string' ? entry : entry.url;
            return mb_url.slice(-36);
        }
    };

    /**
     * Create an HTML element for a MusicBrainz link with the given type and URL.
     * @param {string} mb_url - The URL of the MusicBrainz entity.
     * @param {string} _type - The type of the MusicBrainz entity.
     * @param {Object} [options] - Optional options.
     * @param {boolean} [options.ended] - When true and type is release, applies grayscale to the icon.
     * @returns {string} The HTML for the MusicBrainz link.
     */
    this.createMusicBrainzLink = function (mb_url, _type, options) {
        let title = `See this ${_type} on MusicBrainz`;
        let img_url = `${this.icon_base_url}/${_type}.svg`;
        let img_src = `<img src="${img_url}" height=16 width=16 />`;
        // handle overrides
        let ti = this.type_link_info[_type];
        if (ti) {
            if (ti.title) title = ti.title;
            if (ti.img_url) img_url = ti.img_url;
            if (ti.img_src) img_src = ti.img_src;
        }
        if (_type === 'release' && options && options.ended) {
            img_src = img_src.replace('/>', ' style="filter: grayscale(1)" />');
        }
        return `<a href="${mb_url}" title="${title}">${img_src}</a> `;
    };

    /**
     * Searches for resource 'url' on MB, for relation of type 'mb_type' (artist, release, label, release-group, ...) and calls 'insert_func' function with matching MB links (a tag built in createMusicBrainzLink) for each entry found.
     * @param {string} url - The URL of the resource to search for.
     * @param {string} mb_type - The type of the MusicBrainz entity.
     * @param {function} insert_func - The function to call with the matching MB links.
     * @param {string} [key] - The optional key to use for the cache.
     * @param {function} [onComplete] - Optional callback invoked when the request finishes (with or without results).
     */
    this.searchAndDisplayMbLink = function (url, mb_type, insert_func, key, onComplete) {
        let mblinks = this;
        let _type = mb_type.replace('-', '_'); // underscored type

        if (!key) key = url;
        if (this.is_cached(key)) {
            mblinks.cache[key].urls.forEach(cacheEntry => {
                const mb_url = typeof cacheEntry === 'string' ? cacheEntry : cacheEntry.url;
                insert_func(mblinks.createMusicBrainzLink(mb_url, _type));
            });
            if (typeof onComplete === 'function') {
                onComplete({ found: true, status: 'success' });
            }
        } else {
            // webservice query url
            let query = `${mblinks.mb_server}/ws/2/url?resource=${encodeURIComponent(url)}&inc=${mb_type}-rels`;

            // Merge with previous context if there's already a pending ajax request
            let handlers = [];
            let completionHandlers = [];
            if (query in mblinks.ajax_requests) {
                handlers = mblinks.ajax_requests[query].context.handlers;
                completionHandlers = mblinks.ajax_requests[query].context.completionHandlers;
            }
            handlers.push(insert_func);
            if (typeof onComplete === 'function') {
                completionHandlers.push(onComplete);
            }

            mblinks.ajax_requests.push(
                // key
                query,

                // handler
                function () {
                    let ctx = this; // context from handler.bind()
                    let mbl = ctx.mblinks;
                    let found = false;
                    mbl.getJSONWithRetry(
                        ctx.query,
                        function (data) {
                            if ('relations' in data) {
                                mbl.cache[ctx.key] = {
                                    timestamp: new Date().getTime(),
                                    urls: [],
                                };
                                data['relations'].forEach(relation => {
                                    if (ctx._type in relation) {
                                        let mb_url = `${mbl.mb_server}/${ctx.mb_type}/${relation[ctx._type]['id']}`;
                                        if (!mbl.cache[ctx.key].urls.includes(mb_url)) {
                                            // prevent dupes
                                            mbl.cache[ctx.key].urls.push(mb_url);
                                            ctx.handlers.forEach(handler => {
                                                handler(mbl.createMusicBrainzLink(mb_url, ctx._type));
                                            });
                                        }
                                        found = true;
                                    }
                                });
                                mbl.saveCache();
                            }
                        },
                        function (succeeded) {
                            const result = { found: succeeded && found, status: succeeded ? 'success' : 'error' };
                            ctx.completionHandlers.forEach(fn => fn(result));
                        },
                    );
                },

                // context
                {
                    key: key, // cache key
                    handlers: handlers, // list of handlers
                    completionHandlers: completionHandlers,
                    mb_type: mb_type, // musicbrainz type ie. release-group
                    _type: _type, // musicbrainz type '-' replaced, ie. release_group
                    query: query, // json request url
                    mblinks: mblinks, // MBLinks object
                },
            );
        }
    };

    // Batch process multiple URLs in a single request
    // urls_data should be an array of objects with the following structure:
    // { url: string, mb_type: string, insert_func: function, key: string }
    this.searchAndDisplayMbLinks = function (urls_data) {
        let mblinks = this;

        // Filter out URLs that are already cached
        let uncached_urls = [];

        urls_data.forEach(data => {
            const key = data.key || data.url;
            if (this.is_cached(key)) {
                // Handle cached results immediately
                const data_type = data.mb_type.replace('-', '_');
                mblinks.cache[key].urls.forEach(cacheEntry => {
                    const mb_url = typeof cacheEntry === 'string' ? cacheEntry : cacheEntry.url;
                    const ended = typeof cacheEntry === 'string' ? false : cacheEntry.ended;
                    const options = data_type === 'release' ? { ended } : {};
                    data.insert_func(mblinks.createMusicBrainzLink(mb_url, data_type, options));
                });
                data.complete_func?.({ found: true, status: 'success' });
            } else {
                uncached_urls.push(data);
            }
        });

        if (uncached_urls.length === 0) {
            return; // All URLs were cached
        }

        // Process URLs in batches
        const BATCH_SIZE = 75;
        for (let i = 0; i < uncached_urls.length; i += BATCH_SIZE) {
            const batch = uncached_urls.slice(i, i + BATCH_SIZE);
            const resources = batch.map(data => encodeURIComponent(data.url)).join('&resource=');
            const mb_type = batch[0].mb_type;
            const query = `${mblinks.mb_server}/ws/2/url?resource=${resources}&inc=${mb_type}-rels`;

            // Merge with previous context if there's already a pending ajax request
            let handlers = [];
            let failureHandlers = [];
            if (query in mblinks.ajax_requests) {
                handlers = mblinks.ajax_requests[query].context.handlers;
                failureHandlers = mblinks.ajax_requests[query].context.failureHandlers;
            }
            handlers.push(function (data) {
                const foundQueries = new Set();
                if ('urls' in data) {
                    const processedResources = {};
                    data.urls.forEach(url_data => {
                        if (processedResources[url_data.resource]) return;
                        processedResources[url_data.resource] = true;
                        processUrlMatch({
                            mblinks,
                            batch,
                            resource: url_data.resource,
                            relations: url_data.relations,
                            foundQueries,
                        });
                    });
                } else if ('relations' in data && 'resource' in data) {
                    /**
                     * For some reason, for a single entity request the API response has a different shape.
                     */
                    processUrlMatch({
                        mblinks,
                        batch,
                        resource: data.resource,
                        relations: data.relations,
                        foundQueries,
                    });
                }
                mblinks.saveCache();
                batch.forEach(queryData => {
                    queryData.complete_func?.({ found: foundQueries.has(queryData), status: 'success' });
                });
            });
            failureHandlers.push(() => {
                batch.forEach(queryData => queryData.complete_func?.({ found: false, status: 'error' }));
            });

            mblinks.ajax_requests.push(
                query,
                function () {
                    let ctx = this;
                    ctx.mblinks.getJSONWithRetry(
                        ctx.query,
                        function (data) {
                            ctx.handlers.forEach(handler => handler(data));
                        },
                        function (succeeded) {
                            if (!succeeded) ctx.failureHandlers.forEach(handler => handler());
                        },
                    );
                },
                {
                    failureHandlers: failureHandlers,
                    handlers: handlers,
                    query: query,
                    mblinks: mblinks,
                },
            );
        }
    };

    /**
     * Search MusicBrainz's indexed URL field with Lucene regular expressions,
     * then resolve the discovered resources to load their relationships.
     * @param {Array<{url: string, url_regex: string, mb_type: string, insert_func: Function, key?: string}>} urls_data
     */
    this.searchAndDisplayMbLinksByRegex = function (urls_data) {
        const mblinks = this;
        const uncachedQueries = [];

        urls_data.forEach(data => {
            const key = data.key || data.url;
            if (this.is_cached(key)) {
                const dataType = data.mb_type.replace('-', '_');
                mblinks.cache[key].urls.forEach(cacheEntry => {
                    const mbUrl = typeof cacheEntry === 'string' ? cacheEntry : cacheEntry.url;
                    const ended = typeof cacheEntry === 'string' ? false : cacheEntry.ended;
                    data.insert_func(mblinks.createMusicBrainzLink(mbUrl, dataType, dataType === 'release' ? { ended } : {}));
                });
                data.complete_func?.({ found: true, status: 'success' });
            } else if (data.url_regex) {
                uncachedQueries.push(data);
            }
        });

        const batchSize = 20;
        for (let i = 0; i < uncachedQueries.length; i += batchSize) {
            const batch = uncachedQueries.slice(i, i + batchSize);
            const regex = batch.map(data => `(${data.url_regex})`).join('|');
            const lookup = {
                batch,
                discoveredResources: new Set(),
                outcomes: new Map(batch.map(query => [query, { failed: false, found: false }])),
                pending: 0,
            };
            this.enqueueRegexSearchPage(batch, regex, 0, lookup);
        }
    };

    this.enqueueRegexSearchPage = function (batch, regex, offset, lookup) {
        lookup.pending += 1;
        const mblinks = this;
        const search = `url:/(${regex})/`;
        const query = `${mblinks.mb_server}/ws/2/url?query=${encodeURIComponent(search)}&fmt=json&limit=100&offset=${offset}`;
        let handlers = [];
        let failureHandlers = [];
        if (query in mblinks.ajax_requests) {
            handlers = mblinks.ajax_requests[query].context.handlers;
            failureHandlers = mblinks.ajax_requests[query].context.failureHandlers;
        }

        handlers.push(function (data) {
            const urls = data.urls || [];
            const discoveredQueries = [];
            urls.forEach(urlData => {
                batch.forEach(queryData => {
                    if (!queryMatchesResource(queryData, urlData.resource)) return;
                    const resourceKey = `${queryData.key ?? queryData.url}\0${urlData.resource}`;
                    if (lookup.discoveredResources.has(resourceKey)) return;
                    lookup.discoveredResources.add(resourceKey);
                    lookup.pending += 1;
                    discoveredQueries.push({
                        url: urlData.resource,
                        mb_type: queryData.mb_type,
                        insert_func: queryData.insert_func,
                        key: queryData.key || queryData.url,
                        complete_func: result => {
                            const outcome = lookup.outcomes.get(queryData);
                            outcome.found ||= result.found;
                            outcome.failed ||= result.status === 'error';
                            mblinks.finishRegexOperation(lookup);
                        },
                    });
                });
            });
            mblinks.searchAndDisplayMbLinks(discoveredQueries);

            const responseOffset = data.offset || offset;
            const nextOffset = responseOffset + urls.length;
            if (typeof data.count === 'number' && urls.length > 0 && nextOffset < data.count) {
                mblinks.enqueueRegexSearchPage(batch, regex, nextOffset, lookup);
            }
            mblinks.finishRegexOperation(lookup);
        });
        failureHandlers.push(() => {
            lookup.outcomes.forEach(outcome => {
                outcome.failed = true;
            });
            mblinks.finishRegexOperation(lookup);
        });

        mblinks.ajax_requests.push(
            query,
            function () {
                const ctx = this;
                ctx.mblinks.getJSONWithRetry(
                    ctx.query,
                    function (data) {
                        ctx.handlers.forEach(handler => handler(data));
                    },
                    function (succeeded) {
                        if (!succeeded) ctx.failureHandlers.forEach(handler => handler());
                    },
                );
            },
            { failureHandlers, handlers, query, mblinks },
        );
    };

    this.finishRegexOperation = function (lookup) {
        lookup.pending -= 1;
        if (lookup.pending !== 0) return;
        lookup.batch.forEach(query => {
            const outcome = lookup.outcomes.get(query);
            query.complete_func?.({ found: outcome.found, status: outcome.failed ? 'error' : 'success' });
        });
    };

    this.initCache();
    this.initAjaxEngine();

    return this;
};
