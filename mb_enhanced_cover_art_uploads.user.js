// ==UserScript==
// @name         MB: Enhanced Cover Art Uploads (murdos fork)
// @description  Enhance the cover art uploader! Upload directly from a URL, automatically import covers from Discogs/Spotify/Apple Music/..., automatically retrieve the largest version, and more! Forked from the MIT-licensed userscript by Ruben Opdebeeck (ROpdebee).
// @version      2026.12.25.5
// @author       ROpdebee
// @license      MIT; https://opensource.org/licenses/MIT
// @namespace    https://github.com/murdos/musicbrainz-userscripts
// @homepageURL  https://github.com/murdos/musicbrainz-userscripts
// @supportURL   https://github.com/murdos/musicbrainz-userscripts/issues
// @downloadURL  https://raw.githubusercontent.com/murdos/musicbrainz-userscripts/dist/mb_enhanced_cover_art_uploads.user.js
// @updateURL    https://raw.githubusercontent.com/murdos/musicbrainz-userscripts/dist/mb_enhanced_cover_art_uploads.user.js
// @match        *://*.musicbrainz.org/release/*/add-cover-art
// @match        *://*.musicbrainz.org/release/*/add-cover-art?*
// @match        *://*.musicbrainz.org/release/*/cover-art
// @match        *://*.musicbrainz.org/event/*/add-event-art
// @match        *://*.musicbrainz.org/event/*/add-event-art?*
// @match        *://atisket.pulsewidth.org.uk/*
// @match        *://etc.marlonob.info/atisket/*
// @match        *://harmony.pulsewidth.org.uk/release/actions?*
// @match        *://harmony.mybrainz.dev/release/actions?*
// @match        *://vgmdb.net/album/*
// @exclude      *://atisket.pulsewidth.org.uk/
// @connect      *
// @require      https://github.com/qsniyg/maxurl/blob/2c940ae1941bd300bfc16556c886c808466c3bcd/userscript.user.js?raw=true
// @resource     amazonFavicon https://www.amazon.com/favicon.ico
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @grant        GM_getResourceURL
// @grant        GM.getResourceUrl
// @grant        GM.getResourceURL
// @grant        GM_getValue
// @grant        GM.getValue
// @grant        GM_setValue
// @grant        GM.setValue
// @grant        GM_deleteValue
// @grant        GM.deleteValue
// @run-at       document-end
// ==/UserScript==

/*
MIT License

Copyright (c) 2021 Ruben Opdebeeck

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

(function () {
    'use strict';

    var USERSCRIPT_ID = "mb_enhanced_cover_art_uploads";

    class ConsoleSink {
      scriptName;
      constructor(scriptName) {
        this.scriptName = scriptName;
      }
      formatMessage(message) {
        return `[${this.scriptName}] ${message}`;
      }
      onDebug(message) {
        console.debug(this.formatMessage(message));
      }
      onLog(message) {
        console.log(this.formatMessage(message));
      }
      onInfo(message) {
        console.info(this.formatMessage(message));
      }
      onSuccess = this.onInfo.bind(this);
      onWarn(message, exception) {
        message = this.formatMessage(message);
        if (exception) console.warn(message, exception);else console.warn(message);
      }
      onError(message, exception) {
        message = this.formatMessage(message);
        if (exception) console.error(message, exception);else console.error(message);
      }
    }

    let LogLevel = /*#__PURE__*/function (LogLevel) {
      LogLevel[LogLevel["DEBUG"] = 0] = "DEBUG";
      LogLevel[LogLevel["LOG"] = 1] = "LOG";
      LogLevel[LogLevel["INFO"] = 2] = "INFO";
      LogLevel[LogLevel["SUCCESS"] = 3] = "SUCCESS";
      LogLevel[LogLevel["WARNING"] = 4] = "WARNING";
      LogLevel[LogLevel["ERROR"] = 5] = "ERROR";
      return LogLevel;
    }({});

    const HANDLER_NAMES = {
      [LogLevel.DEBUG]: 'onDebug',
      [LogLevel.LOG]: 'onLog',
      [LogLevel.INFO]: 'onInfo',
      [LogLevel.SUCCESS]: 'onSuccess',
      [LogLevel.WARNING]: 'onWarn',
      [LogLevel.ERROR]: 'onError'
    };
    const DEFAULT_OPTIONS = {
      logLevel: LogLevel.INFO,
      sinks: []
    };
    class Logger {
      _configuration;
      constructor(options) {
        this._configuration = {
          ...DEFAULT_OPTIONS,
          ...options
        };
      }
      fireHandlers(level, message, exception) {
        if (level < this._configuration.logLevel) return;
        for (const sink of this._configuration.sinks) {
          const handler = sink[HANDLER_NAMES[level]];
          if (!handler) continue;
          if (exception) {
            handler.call(sink, message, exception);
          } else {
            // Still using a conditional here, otherwise it will call
            // the handler with undefined as 2nd arg instead of with
            // just 1 arg, which might lead to bad output.
            handler.call(sink, message);
          }
        }
      }
      debug(message) {
        this.fireHandlers(LogLevel.DEBUG, message);
      }
      log(message) {
        this.fireHandlers(LogLevel.LOG, message);
      }
      info(message) {
        this.fireHandlers(LogLevel.INFO, message);
      }
      success(message) {
        this.fireHandlers(LogLevel.SUCCESS, message);
      }
      warn(message, exception) {
        this.fireHandlers(LogLevel.WARNING, message, exception);
      }
      error(message, exception) {
        this.fireHandlers(LogLevel.ERROR, message, exception);
      }
      configure(options) {
        Object.assign(this._configuration, options);
      }
      get configuration() {
        return this._configuration;
      }
      addSink(sink) {
        this._configuration.sinks.push(sink);
      }
    }
    const LOGGER = new Logger();

    LOGGER.configure({
      logLevel: LogLevel.INFO
    });
    LOGGER.addSink(new ConsoleSink(USERSCRIPT_ID));

    /**
     * List of known SVG tag names.
     *
     * @type {Array<string>}
     */
    const svgTagNames = [
      'a',
      'altGlyph',
      'altGlyphDef',
      'altGlyphItem',
      'animate',
      'animateColor',
      'animateMotion',
      'animateTransform',
      'animation',
      'audio',
      'canvas',
      'circle',
      'clipPath',
      'color-profile',
      'cursor',
      'defs',
      'desc',
      'discard',
      'ellipse',
      'feBlend',
      'feColorMatrix',
      'feComponentTransfer',
      'feComposite',
      'feConvolveMatrix',
      'feDiffuseLighting',
      'feDisplacementMap',
      'feDistantLight',
      'feDropShadow',
      'feFlood',
      'feFuncA',
      'feFuncB',
      'feFuncG',
      'feFuncR',
      'feGaussianBlur',
      'feImage',
      'feMerge',
      'feMergeNode',
      'feMorphology',
      'feOffset',
      'fePointLight',
      'feSpecularLighting',
      'feSpotLight',
      'feTile',
      'feTurbulence',
      'filter',
      'font',
      'font-face',
      'font-face-format',
      'font-face-name',
      'font-face-src',
      'font-face-uri',
      'foreignObject',
      'g',
      'glyph',
      'glyphRef',
      'handler',
      'hkern',
      'iframe',
      'image',
      'line',
      'linearGradient',
      'listener',
      'marker',
      'mask',
      'metadata',
      'missing-glyph',
      'mpath',
      'path',
      'pattern',
      'polygon',
      'polyline',
      'prefetch',
      'radialGradient',
      'rect',
      'script',
      'set',
      'solidColor',
      'stop',
      'style',
      'svg',
      'switch',
      'symbol',
      'tbreak',
      'text',
      'textArea',
      'textPath',
      'title',
      'tref',
      'tspan',
      'unknown',
      'use',
      'video',
      'view',
      'vkern'
    ];

    const svgTags = new Set(svgTagNames);
    svgTags.delete('a');
    svgTags.delete('audio');
    svgTags.delete('canvas');
    svgTags.delete('iframe');
    svgTags.delete('script');
    svgTags.delete('video');
    // Copied from Preact
    // https://github.com/preactjs/preact/blob/1bbd687c13c1fd16f0d6393e79ea6232f55fbec4/src/constants.js#L3
    const IS_NON_DIMENSIONAL = /acit|ex(?:s|g|n|p|$)|rph|grid|ows|mnc|ntw|ine[ch]|zoo|^ord|itera/i;
    const isFragment = (type) => type === DocumentFragment;
    const setCSSProps = (element, style) => {
        for (const [name, value] of Object.entries(style)) {
            if (name.startsWith('-')) {
                element.style.setProperty(name, value);
            }
            else if (typeof value === 'number' && !IS_NON_DIMENSIONAL.test(name)) {
                element.style[name] = `${value}px`;
            }
            else {
                element.style[name] = value;
            }
        }
    };
    const create = (type) => {
        if (typeof type === 'string') {
            if (svgTags.has(type)) {
                return document.createElementNS('http://www.w3.org/2000/svg', type);
            }
            return document.createElement(type);
        }
        if (isFragment(type)) {
            return document.createDocumentFragment();
        }
        return type(type.defaultProps);
    };
    const setAttribute = (element, name, value) => {
        if (value === undefined || value === null) {
            return;
        }
        // Naive support for xlink namespace
        // Full list: https://github.com/facebook/react/blob/1843f87/src/renderers/dom/shared/SVGDOMPropertyConfig.js#L258-L264
        if (/^xlink[AHRST]/.test(name)) {
            element.setAttributeNS('http://www.w3.org/1999/xlink', name.replace('xlink', 'xlink:').toLowerCase(), value);
        }
        else {
            element.setAttribute(name, value);
        }
    };
    const addChildren = (parent, children) => {
        for (const child of children) {
            if (child instanceof Node) {
                parent.appendChild(child);
            }
            else if (Array.isArray(child)) {
                addChildren(parent, child);
            }
            else if (typeof child !== 'boolean'
                && typeof child !== 'undefined'
                && child !== null) {
                parent.appendChild(document.createTextNode(child));
            }
        }
    };
    // These attributes allow "false" as a valid value
    // https://github.com/facebook/react/blob/3f8990898309c61c817fbf663f5221d9a00d0eaa/packages/react-dom/src/shared/DOMProperty.js#L288-L322
    const booleanishAttributes = new Set([
        // These attributes allow "false" as a valid value
        'contentEditable',
        'draggable',
        'spellCheck',
        'value',
        // SVG-specific
        'autoReverse',
        'externalResourcesRequired',
        'focusable',
        'preserveAlpha',
    ]);
    const h = (type, attributes, ...children) => {
        var _a;
        const element = create(type);
        addChildren(element, children);
        if (element instanceof DocumentFragment || !attributes) {
            return element;
        }
        // Set attributes
        for (let [name, value] of Object.entries(attributes)) {
            if (name === 'htmlFor') {
                name = 'for';
            }
            if (name === 'class' || name === 'className') {
                const existingClassname = (_a = element.getAttribute('class')) !== null && _a !== void 0 ? _a : '';
                setAttribute(element, 'class', (existingClassname + ' ' + String(value)).trim());
            }
            else if (name === 'style') {
                setCSSProps(element, value);
            }
            else if (name.startsWith('on')) {
                const eventName = name.slice(2).toLowerCase().replace(/^-/, '');
                element.addEventListener(eventName, value);
            }
            else if (name === 'dangerouslySetInnerHTML' && '__html' in value) {
                element.innerHTML = value.__html;
            }
            else if (name !== 'key' && (booleanishAttributes.has(name) || value !== false)) {
                setAttribute(element, name, value === true ? '' : value);
            }
        }
        return element;
    };

    // Asynchronous utilities

    function asyncSleep(ms) {
      return new Promise(resolve => setTimeout(resolve, ms));
    }
    function retryTimes(function_, times, retryWait) {
      if (times <= 0) {
        return Promise.reject(new TypeError(`Invalid number of retry times: ${times}`));
      }
      async function createTryPromise(triesLeft) {
        try {
          // Need to await if the provided function returns a promise, we
          // want to catch if the promise fails. If it doesn't return a
          // promise, await does nothing.
          return await function_();
        } catch (error) {
          // If we failed the last attempt, the whole thing fails.
          if (triesLeft <= 1) throw error;

          // Return a new promise after sleeping. Because of chaining, the
          // state of our current promise will be the state of this new
          // promise after it settles.
          return asyncSleep(retryWait).then(() => createTryPromise(triesLeft - 1));
        }
      }
      return createTryPromise(times);
    }

    // istanbul ignore next: Fine.
    function logFailure(message = 'An error occurred') {
      return LOGGER.error.bind(LOGGER, message);
    }

    /**
     * Polyfill for Promise.prototype.finally.
     */
    async function pFinally(promise, onFinally) {
      try {
        return await promise;
      } finally {
        await onFinally();
      }
    }

    /**
     * Assertion helpers.
     */

    class AssertionError extends Error {}

    /**
     * Assert a condition.
     *
     * @param      {boolean}            condition  The condition
     * @param      {string}             message    The message
     */
    function assert(condition, message) {
      if (!condition) {
        throw new AssertionError(message ?? 'Assertion failed');
      }
    }

    /**
     * Assert that a value is not undefined.
     *
     * @param      {any}            value    The value
     * @param      {string}         message  The message
     */
    function assertDefined(value, message) {
      assert(value !== undefined, message ?? 'Assertion failed: Expected value to be defined');
    }

    /**
     * Assert that a value is not null.
     *
     * @param      {any}            value    The value
     * @param      {string}         message  The message
     */
    function assertNonNull(value, message) {
      assert(value !== null, message ?? 'Assertion failed: Expected value to be non-null');
    }

    /**
     * Assert that a value is neither null nor undefined.
     *
     * @param      {any}            value    The value
     * @param      {string}         message  The message
     */
    function assertHasValue(value, message) {
      assert(value !== undefined && value !== null, message ?? 'Assertion failed: Expected value to be defined and non-null');
    }

    /**
     * DOM utilities.
     */


    /**
     * Element.querySelector shorthand, query result required to exist.
     *
     * If element is not provided, defaults to document.
     */
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
    function qs(query, element) {
      const queryResult = qsMaybe(query, element);
      assertNonNull(queryResult, 'Could not find required element');
      return queryResult;
    }

    /**
     * Element.querySelector shorthand, query result may be null.
     *
     * If element is not provided, defaults to document.
     */
    // TODO: Need to perform an actual type check instead of just using useless type parameter.
    // https://effectivetypescript.com/2020/07/27/safe-queryselector/
    // Although really, the entire API should probably be adjusted.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
    function qsMaybe(query, element) {
      const target = element ?? document;
      return target.querySelector(query);
    }

    /**
     * Element.querySelectorAll shorthand, with results converted to an array.
     *
     * If element is not provided, defaults to document.
     */
    function qsa(query, element) {
      const target = element ?? document;
      return [...target.querySelectorAll(query)];
    }

    /**
     * Add listener which is called when the document is loaded. If the document
     * is already loaded, will be fired immediately.
     */
    function onDocumentLoaded(listener) {
      if (document.readyState !== 'loading') {
        listener();
      } else {
        document.addEventListener('DOMContentLoaded', listener);
      }
    }
    function parseDOM(html, baseUrl) {
      const document_ = new DOMParser().parseFromString(html, 'text/html');

      // We need to set the base URL in the <head> element to properly resolve
      // relative links. If we don't, it'll resolve the hrefs relative to the
      // page on which the document is parsed, which is not always what we want.
      if (!qsMaybe('base', document_.head)) {
        const baseElement = document_.createElement('base');
        baseElement.href = baseUrl;
        document_.head.insertAdjacentElement('beforeend', baseElement);
      }
      return document_;
    }

    /**
     * Format a number to a human-readable file size string.
     *
     * @param      {number}  size    The file's size in bytes.
     * @return     {string}  Human-readable, formatted version.
     */
    function formatFileSize(size) {
      // Thanks to https://stackoverflow.com/a/20732091
      const order = size === 0 ? 0 : Math.floor(Math.log(size) / Math.log(1024));
      const suffixes = ['B', 'kB', 'MB', 'GB', 'TB'];
      const truncatedSize = Number((size / Math.pow(1024, order)).toFixed(2));
      return `${truncatedSize} ${suffixes[order]}`;
    }

    const objectToString = Object.prototype.toString;

    const isError = value => objectToString.call(value) === '[object Error]';

    const errorMessages = new Set([
    	'network error', // Chrome
    	'NetworkError when attempting to fetch resource.', // Firefox
    	'The Internet connection appears to be offline.', // Safari 16
    	'Network request failed', // `cross-fetch`
    	'fetch failed', // Undici (Node.js)
    	'terminated', // Undici (Node.js)
    	' A network error occurred.', // Bun (WebKit)
    	'Network connection lost', // Cloudflare Workers (fetch)
    ]);

    function isNetworkError(error) {
    	const isValid = error
    		&& isError(error)
    		&& error.name === 'TypeError'
    		&& typeof error.message === 'string';

    	if (!isValid) {
    		return false;
    	}

    	const {message, stack} = error;

    	// Safari 17+ has generic message but no stack for network errors
    	if (message === 'Load failed' || (message.startsWith('Load failed (') && message.endsWith(')'))) {
    		return stack === undefined
    			// Sentry adds its own stack trace to the fetch error, so also check for that
    			|| '__sentry_captured__' in error;
    	}

    	// Deno network errors start with specific text
    	if (message.startsWith('error sending request for url')) {
    		return true;
    	}

    	// Chrome: exact "Failed to fetch" or with hostname: "Failed to fetch (example.com)"
    	if (message === 'Failed to fetch' || (message.startsWith('Failed to fetch (') && message.endsWith(')'))) {
    		return true;
    	}

    	// Standard network error messages
    	return errorMessages.has(message);
    }

    function validateRetries(retries) {
    	if (typeof retries === 'number') {
    		if (retries < 0) {
    			throw new TypeError('Expected `retries` to be a non-negative number.');
    		}

    		if (Number.isNaN(retries)) {
    			throw new TypeError('Expected `retries` to be a valid number or Infinity, got NaN.');
    		}
    	} else if (retries !== undefined) {
    		throw new TypeError('Expected `retries` to be a number or Infinity.');
    	}
    }

    function validateNumberOption(name, value, {min = 0, allowInfinity = false} = {}) {
    	if (value === undefined) {
    		return;
    	}

    	if (typeof value !== 'number' || Number.isNaN(value)) {
    		throw new TypeError(`Expected \`${name}\` to be a number${allowInfinity ? ' or Infinity' : ''}.`);
    	}

    	if (!allowInfinity && !Number.isFinite(value)) {
    		throw new TypeError(`Expected \`${name}\` to be a finite number.`);
    	}

    	if (value < min) {
    		throw new TypeError(`Expected \`${name}\` to be \u2265 ${min}.`);
    	}
    }

    class AbortError extends Error {
    	constructor(message) {
    		super();

    		if (message instanceof Error) {
    			this.originalError = message;
    			({message} = message);
    		} else {
    			this.originalError = new Error(message);
    			this.originalError.stack = this.stack;
    		}

    		this.name = 'AbortError';
    		this.message = message;
    	}
    }

    function calculateDelay(retriesConsumed, options) {
    	const attempt = Math.max(1, retriesConsumed + 1);
    	const random = options.randomize ? (Math.random() + 1) : 1;

    	let timeout = Math.round(random * options.minTimeout * (options.factor ** (attempt - 1)));
    	timeout = Math.min(timeout, options.maxTimeout);

    	return timeout;
    }

    function calculateRemainingTime(start, max) {
    	if (!Number.isFinite(max)) {
    		return max;
    	}

    	return max - (performance.now() - start);
    }

    async function onAttemptFailure({error, attemptNumber, retriesConsumed, startTime, options}) {
    	const normalizedError = error instanceof Error
    		? error
    		: new TypeError(`Non-error was thrown: "${error}". You should only throw errors.`);

    	if (normalizedError instanceof AbortError) {
    		throw normalizedError.originalError;
    	}

    	const retriesLeft = Number.isFinite(options.retries)
    		? Math.max(0, options.retries - retriesConsumed)
    		: options.retries;

    	const maxRetryTime = options.maxRetryTime ?? Number.POSITIVE_INFINITY;

    	const context = Object.freeze({
    		error: normalizedError,
    		attemptNumber,
    		retriesLeft,
    		retriesConsumed,
    	});

    	await options.onFailedAttempt(context);

    	if (calculateRemainingTime(startTime, maxRetryTime) <= 0) {
    		throw normalizedError;
    	}

    	const consumeRetry = await options.shouldConsumeRetry(context);

    	const remainingTime = calculateRemainingTime(startTime, maxRetryTime);

    	if (remainingTime <= 0 || retriesLeft <= 0) {
    		throw normalizedError;
    	}

    	if (normalizedError instanceof TypeError && !isNetworkError(normalizedError)) {
    		if (consumeRetry) {
    			throw normalizedError;
    		}

    		options.signal?.throwIfAborted();
    		return false;
    	}

    	if (!await options.shouldRetry(context)) {
    		throw normalizedError;
    	}

    	if (!consumeRetry) {
    		options.signal?.throwIfAborted();
    		return false;
    	}

    	const delayTime = calculateDelay(retriesConsumed, options);
    	const finalDelay = Math.min(delayTime, remainingTime);

    	options.signal?.throwIfAborted();

    	if (finalDelay > 0) {
    		await new Promise((resolve, reject) => {
    			const onAbort = () => {
    				clearTimeout(timeoutToken);
    				options.signal?.removeEventListener('abort', onAbort);
    				reject(options.signal.reason);
    			};

    			const timeoutToken = setTimeout(() => {
    				options.signal?.removeEventListener('abort', onAbort);
    				resolve();
    			}, finalDelay);

    			if (options.unref) {
    				timeoutToken.unref?.();
    			}

    			options.signal?.addEventListener('abort', onAbort, {once: true});
    		});
    	}

    	options.signal?.throwIfAborted();

    	return true;
    }

    async function pRetry(input, options = {}) {
    	options = {...options};

    	validateRetries(options.retries);

    	if (Object.hasOwn(options, 'forever')) {
    		throw new Error('The `forever` option is no longer supported. For many use-cases, you can set `retries: Infinity` instead.');
    	}

    	options.retries ??= 10;
    	options.factor ??= 2;
    	options.minTimeout ??= 1000;
    	options.maxTimeout ??= Number.POSITIVE_INFINITY;
    	options.maxRetryTime ??= Number.POSITIVE_INFINITY;
    	options.randomize ??= false;
    	options.onFailedAttempt ??= () => {};
    	options.shouldRetry ??= () => true;
    	options.shouldConsumeRetry ??= () => true;

    	// Validate numeric options and normalize edge cases
    	validateNumberOption('factor', options.factor, {min: 0, allowInfinity: false});
    	validateNumberOption('minTimeout', options.minTimeout, {min: 0, allowInfinity: false});
    	validateNumberOption('maxTimeout', options.maxTimeout, {min: 0, allowInfinity: true});
    	validateNumberOption('maxRetryTime', options.maxRetryTime, {min: 0, allowInfinity: true});

    	// Treat non-positive factor as 1 to avoid zero backoff or negative behavior
    	if (!(options.factor > 0)) {
    		options.factor = 1;
    	}

    	options.signal?.throwIfAborted();

    	let attemptNumber = 0;
    	let retriesConsumed = 0;
    	const startTime = performance.now();

    	while (Number.isFinite(options.retries) ? retriesConsumed <= options.retries : true) {
    		attemptNumber++;

    		try {
    			options.signal?.throwIfAborted();

    			const result = await input(attemptNumber);

    			options.signal?.throwIfAborted();

    			return result;
    		} catch (error) {
    			if (await onAttemptFailure({
    				error,
    				attemptNumber,
    				retriesConsumed,
    				startTime,
    				options,
    			})) {
    				retriesConsumed++;
    			}
    		}
    	}

    	// Should not reach here, but in case it does, throw an error
    	throw new Error('Retry attempts exhausted without throwing an error.');
    }

    // TODO: Need to perform an actual type check of sorts.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters

    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters

    function safeParseJSON(jsonText, errorMessage) {
      try {
        return JSON.parse(jsonText);
      } catch (error) {
        if (errorMessage) {
          // If an error message is defined, we should re-throw with a custom
          // error.
          throw new Error(`${errorMessage}: ${error}`);
        }
        return undefined;
      }
    }

    /**
     * Array utility functions.
     */

    // Most of these are provided by other libraries like lodash, but it's less
    // bundled code if we write it ourselves.

    function filterNonNull(array) {
      return array.filter(element => !(element === null || element === undefined));
    }
    function groupBy(array, keyFunction, valueTransform) {
      const map = new Map();
      for (const element of array) {
        const k = keyFunction(element);
        const v = valueTransform(element);
        if (map.has(k)) map.get(k)?.push(v);else map.set(k, [v]);
      }
      return map;
    }

    /**
     * Sort an array of strings using `Intl.Collator`. Array is modified in-place,
     * and returned.
     */
    function collatedSort(array) {
      const coll = new Intl.Collator('en', {
        numeric: true
      });
      return array.sort(coll.compare.bind(coll));
    }
    function enumerate(array) {
      return array.map((element, index) => [element, index]);
    }
    function isFactory(maybeFactory) {
      return typeof maybeFactory === 'function';
    }

    /**
     * Create an array wherein a given element is inserted between every two
     * consecutive elements of the original array.
     *
     * Example:
     *  insertBetween([1,2,3], 0) // => [1, 0, 2, 0, 3]
     *  insertBetween([1], 0)  // => [1]
     *
     * @param      {readonly T1[]}   arr         The original array.
     * @param      {T2}              newElement  The element to insert, or a factory creating these elements.
     * @return     {(Array<T1|T2>)}  Resulting array.
     */
    function insertBetween(array, newElement) {
      return [...array.slice(0, 1), ...array.slice(1).flatMap(element => [isFactory(newElement) ? newElement() : newElement, element])];
    }

    /**
     * Split an array into chunks.
     *
     * @param      {T[]}     array      The array.
     * @param      {number}  chunkSize  The chunk size.
     * @return     {T[][]}   Resulting chunks.
     */
    function splitChunks(array, chunkSize) {
      const chunks = [];
      for (let index = 0; index < array.length; index += chunkSize) {
        chunks.push(array.slice(index, index + chunkSize));
      }
      return chunks;
    }

    /**
     * Deduplicate an array.
     *
     * @param      {T[]}  array   The array.
     * @return     {T[]}  Array without duplicates.
     */
    function deduplicate(array) {
      // Set iteration apparently happens in insertion order, so this should retain
      // the same order.
      return [...new Set(array)];
    }

    // Like `fetch`'s Headers, but without modification operations. We need a custom
    // class for XHR headers because we may not be able to construct a Headers
    // instance because of protected headers, and because Map doesn't do case-insensitive
    // checks.
    class ResponseHeadersImpl {
      map;

      // @ts-expect-error: False positive?
      [Symbol.iterator];
      entries;
      keys;
      values;
      constructor(crlfHeaders) {
        const headerList = crlfHeaders ? crlfHeaders.split('\r\n').filter(Boolean).map(header => {
          const [name = '', ...value] = header.split(':');
          return [name.toLowerCase().trim(), value.join(':').trim()];
        }) : /* istanbul ignore next: Shouldn't happen in practice. */[];
        const headerMultimap = groupBy(headerList, ([name]) => name, ([, value]) => value);
        // Can't construct a Headers instance because these may contain protected
        // headers.
        this.map = new Map([...headerMultimap.entries()].map(([name, values]) => [name, values.join(',')]));
        this.entries = this.map.entries.bind(this.map);
        this.keys = this.map.keys.bind(this.map);
        this.values = this.map.values.bind(this.map);
        this[Symbol.iterator] = this.map[Symbol.iterator].bind(this.map);
      }
      get(name) {
        return this.map.get(name.toLowerCase()) ?? null;
      }
      has(name) {
        return this.map.has(name.toLowerCase());
      }
      forEach(callbackfn) {
        for (const [key, values] of this.map.entries()) {
          callbackfn(values, key, this);
        }
      }
    }
    function createTextResponse(baseResponse, text) {
      return {
        ...baseResponse,
        text,
        json() {
          return JSON.parse(this.text);
        }
      };
    }

    /* eslint-disable no-restricted-globals */

    function convertFetchOptions(method, options) {
      // istanbul ignore next: We always need to pass options to test the fetch backend, since it'll always default to GMXHR in the tests.
      if (!options) return undefined;
      return {
        method,
        ...(options.body === undefined ? {} : {
          body: options.body
        }),
        ...(options.headers === undefined ? {} : {
          headers: options.headers
        })
      };
    }
    async function createFetchResponse(options, rawResponse) {
      const responseType = options?.responseType ?? 'text';
      const baseResponse = {
        headers: rawResponse.headers,
        url: rawResponse.url,
        status: rawResponse.status,
        statusText: rawResponse.statusText,
        rawResponse
      };
      switch (responseType) {
        case 'text':
          return createTextResponse(baseResponse, await rawResponse.text());
        case 'blob':
          return {
            ...baseResponse,
            blob: await rawResponse.blob()
          };
        case 'arraybuffer':
          return {
            ...baseResponse,
            arrayBuffer: await rawResponse.arrayBuffer()
          };
      }
    }
    async function performFetchRequest(method, url, options) {
      const rawResponse = await fetch(new URL(url), convertFetchOptions(method, options));
      return createFetchResponse(options, rawResponse);
    }

    // Compatibility wrappers
    // istanbul ignore file: Covered by E2E

    /* eslint-disable no-restricted-globals */

    // Declare v3 GM_* APIs, but not globally.

    function existsInGM(name) {
      return typeof GM !== 'undefined' && GM[name] !== undefined;
    }

    // We need to take care to ensure GM functions are properly bound. I'm not 100%
    // sure whether they ever use `this`, but it's better to be careful. However,
    // we cannot `.bind()` them, as that breaks the mocking in the tests.

    // Cannot use generics here as that doesn't play nicely with the mocks. The
    // type declarations for `@types/greasemonkey` don't use generics for this
    // function either.
    function GMxmlHttpRequest(details) {
      if (existsInGM('xmlHttpRequest')) {
        GM.xmlHttpRequest(details);
      } else {
        GM_xmlhttpRequest(details);
      }
    }
    function GMgetValue(name) {
      return existsInGM('getValue') ? GM.getValue(name) : Promise.resolve(GM_getValue(name));
    }
    function GMsetValue(name, value) {
      if (existsInGM('setValue')) {
        return GM.setValue(name, value);
      } else {
        GM_setValue(name, value);
        return Promise.resolve();
      }
    }
    function GMdeleteValue(name) {
      if (existsInGM('deleteValue')) {
        return GM.deleteValue(name);
      } else {
        GM_deleteValue(name);
        return Promise.resolve();
      }
    }
    function GMgetResourceUrl(resourceName) {
      if (existsInGM('getResourceUrl')) {
        return GM.getResourceUrl(resourceName);
      } else if (existsInGM('getResourceURL')) {
        // @ts-expect-error Violentmonkey alternative spelling.
        // We cannot add a declaration for it, because it would either need to
        // be globally available in the namespace, or our local declarations
        // would replace `GM` for the rest of this file.
        return GM.getResourceURL(resourceName);
      } else {
        return Promise.resolve(GM_getResourceURL(resourceName));
      }
    }
    const GMinfo = existsInGM('info') ? GM.info : GM_info;

    /* eslint-enable no-restricted-globals */

    // Declare the missing `cloneInto` function.
    /**
     * This function provides a safe way to take an object defined in a privileged
     * scope and create a structured clone of it in a less-privileged scope. It
     * returns a reference to the clone:
     * ```javascript
     * var clonedObject = cloneInto(myObject, targetWindow);
     * ```
     *
     * You can then assign the clone to an object in the target scope as an expando
     * property, and scripts running in that scope can access it:
     * ```javascript
     * targetWindow.foo = clonedObject;
     * ```
     * In this way privileged code, such as an add-on, can share an object with
     * less-privileged code like a normal web page script.
     * @param {T} object   The object to clone.
     * @param {object} targetScope   The object to attach the object to.
     * @param {CloneIntoOptions | undefined } options   Options
     * @returns {T} A reference to the cloned object.
     */

    /**
     * Clone an object to be usable in the page context (`unsafeWindow`).
     * If we cannot clone the object, or `unsafeWindow` doesn't exist, returns the
     * object itself.
     */
    function cloneIntoPageContext(object) {
      // eslint-disable-next-line unicorn/no-typeof-undefined
      if (typeof cloneInto !== 'undefined' && typeof unsafeWindow !== 'undefined') {
        return cloneInto(object, unsafeWindow);
      }
      return object;
    }

    /**
     * Retrieve an object from the page context's window object. If we're already
     * running in the page context, returns the object from this context's window
     * instead.
     */

    function getFromPageContext(name) {
      // eslint-disable-next-line @typescript-eslint/no-unsafe-return
      return (typeof unsafeWindow !== 'undefined' ? unsafeWindow : window)[name];
    }

    function fixProto(target, prototype) {
      var setPrototypeOf = Object.setPrototypeOf;
      setPrototypeOf ? setPrototypeOf(target, prototype) : target.__proto__ = prototype;
    }
    function fixStack(target, fn) {
      if (fn === void 0) {
        fn = target.constructor;
      }

      var captureStackTrace = Error.captureStackTrace;
      captureStackTrace && captureStackTrace(target, fn);
    }

    var __extends = function () {
      var _extendStatics = function extendStatics(d, b) {
        _extendStatics = Object.setPrototypeOf || {
          __proto__: []
        } instanceof Array && function (d, b) {
          d.__proto__ = b;
        } || function (d, b) {
          for (var p in b) {
            if (Object.prototype.hasOwnProperty.call(b, p)) d[p] = b[p];
          }
        };

        return _extendStatics(d, b);
      };

      return function (d, b) {
        if (typeof b !== "function" && b !== null) throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");

        _extendStatics(d, b);

        function __() {
          this.constructor = d;
        }

        d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
      };
    }();

    var CustomError = function (_super) {
      __extends(CustomError, _super);

      function CustomError(message, options) {
        var _newTarget = this.constructor;

        var _this = _super.call(this, message, options) || this;

        Object.defineProperty(_this, 'name', {
          value: _newTarget.name,
          enumerable: false,
          configurable: true
        });
        fixProto(_this, _newTarget.prototype);
        fixStack(_this);
        return _this;
      }

      return CustomError;
    }(Error);

    class ResponseError extends CustomError {
      url;
      constructor(url, extraMessage) {
        super(extraMessage);
        this.url = url;
      }
    }
    class HTTPResponseError extends ResponseError {
      statusCode;
      statusText;
      response;
      constructor(url, response, errorMessage) {
        /* istanbul ignore else: Should not happen */
        if (errorMessage) {
          super(url, errorMessage);
        } else if (response.statusText.trim()) {
          super(url, `HTTP error ${response.status}: ${response.statusText}`);
        } else {
          super(url, `HTTP error ${response.status}`);
        }
        this.response = response;
        this.statusCode = response.status;
        this.statusText = response.statusText;
      }
    }
    class TimeoutError extends ResponseError {
      constructor(url) {
        super(url, 'Request timed out');
      }
    }
    class AbortedError extends ResponseError {
      constructor(url) {
        super(url, 'Request aborted');
      }
    }
    class NetworkError extends ResponseError {
      constructor(url) {
        super(url, 'Network error');
      }
    }

    function createGMXHRResponse(options, rawResponse) {
      const responseType = options?.responseType ?? 'text';
      const baseResponse = {
        headers: new ResponseHeadersImpl(rawResponse.responseHeaders),
        url: rawResponse.finalUrl,
        status: rawResponse.status,
        statusText: rawResponse.statusText,
        rawResponse
      };
      switch (responseType) {
        case 'text':
          return createTextResponse(baseResponse, rawResponse.responseText);
        case 'blob':
          return {
            ...baseResponse,
            blob: rawResponse.response
          };
        case 'arraybuffer':
          return {
            ...baseResponse,
            arrayBuffer: rawResponse.response
          };
      }
    }
    function performGMXHRRequest(method, url, options) {
      return new Promise((resolve, reject) => {
        GMxmlHttpRequest({
          method,
          url: url instanceof URL ? url.href : url,
          headers: options?.headers,
          data: options?.body,
          responseType: options?.responseType,
          onload: rawResponse => {
            resolve(createGMXHRResponse(options, rawResponse));
          },
          onerror: () => {
            reject(new NetworkError(url));
          },
          onabort: () => {
            reject(new AbortedError(url));
          },
          ontimeout: () => {
            reject(new TimeoutError(url));
          },
          onprogress: options?.onProgress
        });
      });
    }

    let RequestBackend = /*#__PURE__*/function (RequestBackend) {
      RequestBackend[RequestBackend["FETCH"] = 1] = "FETCH";
      RequestBackend[RequestBackend["GMXHR"] = 2] = "GMXHR";
      return RequestBackend;
    }({});

    /* eslint-disable no-restricted-globals */

    const hasGMXHR = typeof GM_xmlhttpRequest !== 'undefined' ||
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- Might be using GMv3 API.
    typeof GM !== 'undefined' && GM.xmlHttpRequest !== undefined;
    function constructErrorMessage(options, response) {
      const messageHandler = options?.httpErrorMessages?.[response.status];
      if (typeof messageHandler === 'string') {
        return messageHandler;
      } else if (messageHandler !== undefined) {
        return messageHandler(response);
      } else {
        return undefined;
      }
    }
    const request = async function (method, url, options) {
      // istanbul ignore next: Difficult to test.
      const backend = options?.backend ?? (hasGMXHR ? RequestBackend.GMXHR : RequestBackend.FETCH);
      const response = await performRequest(backend, method, url, options);
      const throwForStatus = options?.throwForStatus ?? true;
      if (throwForStatus && response.status >= 400) {
        const errorMessage = constructErrorMessage(options, response);
        throw new HTTPResponseError(url, response, errorMessage);
      }
      return response;
    };
    request.get = request.bind(undefined, 'GET');
    request.post = request.bind(undefined, 'POST');
    request.head = request.bind(undefined, 'HEAD');
    function performRequest(backend, method, url, options) {
      switch (backend) {
        case RequestBackend.FETCH:
          return performFetchRequest(method, url, options);
        case RequestBackend.GMXHR:
          return performGMXHRRequest(method, url, options);
      }
    }

    // Incomplete.

    /**
     * Retrieve metadata of an Internet Archive item.
     *
     * @param      {string}                    itemId  The item identifier.
     * @return     {Promise<ArchiveMetadata>}  Promise resolving to the parsed
     *                                         metadata, or rejecting in case the
     *                                         item does not exist or has been
     *                                         taken down.
     */
    async function getItemMetadata(itemId) {
      const itemMetadataResponse = await request.get(new URL(`https://archive.org/metadata/${itemId}`));
      const itemMetadata = safeParseJSON(itemMetadataResponse.text, 'Could not parse IA metadata');

      // IA's metadata API always returns a 200, even for items which don't
      // exist.
      if (!itemMetadata.server) {
        throw new Error('Empty IA metadata, item might not exist');
      }
      if (itemMetadata.is_dark) {
        throw new Error('Cannot access IA metadata: This item is darkened');
      }
      return itemMetadata;
    }

    /**
     * Convert a function into a memoized function which caches its return value.
     *
     * An optional key function can be provided. This can be used to override
     * function application equivalence checks. Such checks are used to determine
     * when a subsequent evaluation of the function can reuse an old value, and
     * which old application can be reused.
     *
     * @param      {(...args:T)=>V}       fn      The function to memoize.
     * @param      {(...args:T)=>string}  keyFn   Function to extract a
     *                                              memoization key.
     * @return     {(...args:T)=>V}       Memoized version of `fn`.
     */
    function memoize(function_, keyFunction = arguments_ => `${arguments_[0]}`) {
      const memoMap = new Map();
      return (...arguments_) => {
        // We're requiring the memoization key to be a string to ensure proper
        // equality checks. Not the best solution, but it works.
        const key = keyFunction(arguments_);
        if (!memoMap.has(key)) {
          const result = function_(...arguments_);
          memoMap.set(key, result);
        }
        return memoMap.get(key);
      };
    }
    function identity(argument) {
      return argument;
    }

    function _getImageDimensions(url) {
      LOGGER.info(`Getting image dimensions for ${url}`);
      return new Promise((resolve, reject) => {
        let done = false;
        function dimensionsLoaded(dimensions) {
          // Make sure we don't poll again, it's not necessary.
          clearInterval(interval);
          if (!done) {
            // Prevent resolving twice.
            resolve(dimensions);
            done = true;
            // eslint-disable-next-line unicorn/prevent-abbreviations
            image.src = ''; // Cancel loading the image
          }
        }
        function dimensionsFailed(event_) {
          clearInterval(interval);
          if (!done) {
            done = true;
            // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- Firefox doesn't have a message property.
            reject(new Error(event_.message ?? 'Image failed to load for unknown reason'));
          }
        }
        const image = document.createElement('img');
        image.addEventListener('load', () => {
          dimensionsLoaded({
            height: image.naturalHeight,
            width: image.naturalWidth
          });
        });
        image.addEventListener('error', dimensionsFailed);

        // onload and onerror are asynchronous, so this interval should have
        // already been set before they are called.
        const interval = window.setInterval(() => {
          if (image.naturalHeight) {
            // naturalHeight will be non-zero as soon as enough of the image
            // is loaded to determine its dimensions.
            dimensionsLoaded({
              height: image.naturalHeight,
              width: image.naturalWidth
            });
          }
        }, 50);

        // Start loading the image
        // eslint-disable-next-line unicorn/prevent-abbreviations
        image.src = url;
      });
    }
    const getImageDimensions = memoize(url => pRetry(() => _getImageDimensions(url), {
      retries: 5,
      onFailedAttempt: /* istanbul ignore next: Difficult to cover */({
        error
      }) => {
        LOGGER.warn(`Failed to retrieve image dimensions: ${error.message}. Retrying…`);
      }
    }));

    class BaseImage {
      imageUrl;
      cacheKey;
      cache;
      constructor(imageUrl, cache, cacheKey) {
        this.imageUrl = imageUrl;
        this.cacheKey = cacheKey ?? imageUrl;
        this.cache = cache;
      }
      async getDimensions() {
        try {
          const cachedResult = await this.cache?.getDimensions(this.cacheKey);
          if (cachedResult !== undefined) {
            return cachedResult;
          }
        } catch (error) {
          LOGGER.warn('Failed to retrieve image dimensions from cache', error);
        }
        try {
          const liveResult = await getImageDimensions(this.imageUrl);
          await this.cache?.putDimensions(this.cacheKey, liveResult);
          return liveResult;
        } catch (error) {
          LOGGER.error('Failed to retrieve image dimensions', error);
        }
        return undefined;
      }
      async getFileInfo() {
        try {
          const cachedResult = await this.cache?.getFileInfo(this.cacheKey);
          if (cachedResult !== undefined) {
            return cachedResult;
          }
        } catch (error) {
          LOGGER.warn('Failed to retrieve image file info from cache', error);
        }
        try {
          const liveResult = await this.loadFileInfo();
          await this.cache?.putFileInfo(this.cacheKey, liveResult);
          return liveResult;
        } catch (error) {
          LOGGER.error('Failed to retrieve image file info', error);
        }
        return undefined;
      }
      async getImageInfo() {
        const dimensions = await this.getDimensions();
        const fileInfo = await this.getFileInfo();
        return {
          dimensions,
          // The explicit undefined isn't strictly necessary but IMO it's still
          // better to ensure the properties actually exist, otherwise it might
          // look like we forgot to query this info altogether.
          ...(fileInfo ?? {
            size: undefined,
            fileType: undefined
          })
        };
      }
    }

    function splitDomain(domain) {
      // Split e.g. 'itunes.apple.com' into ['itunes', 'apple.com'], 'a.b.c.d'
      // into ['a', 'b', 'c.d'].
      // We keep base and TLD together to avoid unnecessary common lookups.
      const parts = domain.split('.');
      let splitIndex = -2;
      // Watch out for e.g. amazon.co.uk or amazon.com.au. Our handling of this is
      // pretty naive (co.be is a valid site for example), but it works well enough.
      if (['org', 'co', 'com'].includes(parts.at(-2))) {
        splitIndex = -3;
      }
      return [
      // ['sub', 'domain']
      ...parts.slice(0, splitIndex),
      // 'site.com'
      parts.slice(splitIndex).join('.')];
    }
    class DispatchMap {
      /*
      Tree structure to implement mapping domain name patterns to arbitrary
      objects. There are two types of nodes:
        1. Internal nodes, which are themselves DispatchMap instances pointing
           to different subtrees.
        2. Leaf nodes, which are the leaf objects.
       Internal nodes map keys to subtrees. Keys can take one of three forms:
        1. A part of a domain name, e.g. `b` from `a.b.example.com`. These point
           to subtrees (which can be leafs). Top-level keys include the TLD, e.g.
           `example.com`.
        2. The wildcard `*`, pointing to a leaf. This matches a prefix of the
           domain name.
        3. The empty string, pointing to a leaf. These are used to match e.g.
           `a.example.com` when another pattern like `b.a.example.com` exists
           alongside it.
       Matching domain names always prefers the most specific pattern if multiple
      matching patterns are available. For example, for the domain `a.b.example.com`,
      the pattern precedence is as follows (first match wins):
        1. a.b.example.com
        2. *.b.example.com
        3. *.example.com
       Example tree:
        'discogs.com' -> DiscogsProvider
        'qobuz.com'
           |-> '' -> QobuzProvider
           |-> 'open' -> QobuzProvider
        'bandcamp.com'
           |-> '*' -> BandcampProvider
        'example.com'
           |-> 'a'
           |    |-> '' -> Provider for 'a.example.com'
           |    |-> 'b' -> Provider for 'b.a.example.com'
           |-> '*' -> Provider for '*.example.com', excluding 'a.example.com' and 'b.a.example.com'
      */

      // Using composition over inheritance because our interface is semantically
      // different from that of a standard map
      map = new Map();
      set(domainPattern, leaf) {
        // Don't allow e.g. sub*.domain.com or *.com or domain.* or a.*.c.com.
        const domainParts = splitDomain(domainPattern);
        if (domainPattern === '*' || domainParts[0].includes('*') && domainParts[0] !== '*' || domainParts.slice(1).some(part => part.includes('*'))) {
          throw new Error(`Invalid pattern: ${domainPattern}`);
        }
        this.insert([...domainParts].reverse(), leaf);
        return this;
      }
      get(domain) {
        return this.retrieve([...splitDomain(domain)].reverse());
      }
      _get(domainPart) {
        return this.map.get(domainPart);
      }
      _set(domainPart, value) {
        this.map.set(domainPart, value);
        return this;
      }
      insertLeaf(key, leaf) {
        const existing = this._get(key);
        if (!existing) {
          this._set(key, leaf);
        } else {
          assert(existing instanceof DispatchMap && !existing.map.has(''), 'Duplicate leaf!');
          existing._set('', leaf);
        }
      }
      insertInternal(keyPath, leaf) {
        const firstKey = keyPath[0];
        const existing = this._get(firstKey);
        let subMap;
        if (existing instanceof DispatchMap) {
          subMap = existing;
        } else {
          // Either no entry yet, or a bare entry -> Create a submap
          subMap = new DispatchMap();
          this._set(firstKey, subMap);
          if (existing !== undefined) {
            // existing instanceof Leaf -> Add it to the new submap
            subMap._set('', existing);
          }
        }
        subMap.insert(keyPath.slice(1), leaf);
      }
      insert(keyPath, leaf) {
        if (keyPath.length > 1) {
          this.insertInternal(keyPath, leaf);
        } else {
          assert(keyPath.length === 1, 'Empty domain parts?!');
          this.insertLeaf(keyPath[0], leaf);
        }
      }
      retrieveLeaf(key) {
        let child = this._get(key);
        if (child instanceof DispatchMap) {
          // Also match *.example.com to example.com
          child = child._get('') ?? child._get('*');
        }
        return child;
      }
      retrieveInternal(keyPath) {
        const child = this._get(keyPath[0]);
        if (!(child instanceof DispatchMap)) {
          // following the path may have led us to a leaf, but we need to
          // match additional subdomains, which can't be done with a leaf.
          // Note that this won't work if Leaf is a subtype of DispatchMap
          // itself, e.g. DispatchMap<DispatchMap<string>>, as leafs will
          // be instances of DispatchMap themselves. That shouldn't ever be
          // done, though.
          return;
        }
        return child.retrieve(keyPath.slice(1));
      }
      retrieve(keyPath) {
        const child = keyPath.length === 1 ? this.retrieveLeaf(keyPath[0]) : this.retrieveInternal(keyPath);

        // Fall back to wildcard if there is one
        // Could still be undefined in case a wildcard doesn't exist, in which case
        // the recursive caller will try a wildcard themselves.
        return child ?? this._get('*');
      }
    }

    function urlBasename(url, defaultBasename = '') {
      if (typeof url !== 'string') url = url.pathname;
      // We don't need nullish coalescing here, since the array will always have
      // at least one element, but the last element may be the empty string.
      return url.split('/').pop() || defaultBasename;
    }
    function urlJoin(base, ...subPaths) {
      let newUrl = new URL(base);
      for (const subPath of subPaths) {
        newUrl = new URL(subPath, newUrl);
      }
      return newUrl;
    }

    let ArtworkTypeIDs = /*#__PURE__*/function (ArtworkTypeIDs) {
      ArtworkTypeIDs[ArtworkTypeIDs["Back"] = 2] = "Back";
      ArtworkTypeIDs[ArtworkTypeIDs["Booklet"] = 3] = "Booklet";
      ArtworkTypeIDs[ArtworkTypeIDs["Front"] = 1] = "Front";
      ArtworkTypeIDs[ArtworkTypeIDs["Liner"] = 12] = "Liner";
      ArtworkTypeIDs[ArtworkTypeIDs["Medium"] = 4] = "Medium";
      ArtworkTypeIDs[ArtworkTypeIDs["Obi"] = 5] = "Obi";
      ArtworkTypeIDs[ArtworkTypeIDs["Other"] = 8] = "Other";
      ArtworkTypeIDs[ArtworkTypeIDs["Poster"] = 11] = "Poster";
      ArtworkTypeIDs[ArtworkTypeIDs["Raw/Unedited"] = 14] = "Raw/Unedited";
      ArtworkTypeIDs[ArtworkTypeIDs["Spine"] = 6] = "Spine";
      ArtworkTypeIDs[ArtworkTypeIDs["Sticker"] = 10] = "Sticker";
      ArtworkTypeIDs[ArtworkTypeIDs["Track"] = 7] = "Track";
      ArtworkTypeIDs[ArtworkTypeIDs["Tray"] = 9] = "Tray";
      ArtworkTypeIDs[ArtworkTypeIDs["Watermark"] = 13] = "Watermark";
      ArtworkTypeIDs[ArtworkTypeIDs["Matrix/Runout"] = 15] = "Matrix/Runout";
      ArtworkTypeIDs[ArtworkTypeIDs["Top"] = 48] = "Top";
      ArtworkTypeIDs[ArtworkTypeIDs["Bottom"] = 49] = "Bottom";
      ArtworkTypeIDs[ArtworkTypeIDs["Panel"] = 81] = "Panel";
      return ArtworkTypeIDs;
    }({});

    function hexEncode(buffer) {
      // https://stackoverflow.com/a/40031979
      // eslint-disable-next-line sonarjs/no-globals-shadowing
      const Uint8Array = getFromPageContext('Uint8Array');
      return [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    async function blobToDigest(blob) {
      const buffer = await blobToBuffer(blob);
      // Crypto API might be unavailable in older browsers, and on http://*
      // istanbul ignore next: Not available in node
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      return hexEncode(await (crypto?.subtle?.digest?.('SHA-256', buffer) ?? buffer));
    }
    function blobToBuffer(blob) {
      return new Promise((resolve, reject) => {
        // Can't use blob.arrayBuffer since it's very new and not polyfilled
        // by core-js (W3C, not ES)
        const reader = new FileReader();
        reader.addEventListener('error', reject);
        reader.addEventListener('load', () => {
          resolve(reader.result);
        });
        reader.readAsArrayBuffer(blob);
      });
    }

    class CoverArtProvider {
      /**
       * Domains supported by the provider, without www. Domains such as
       * `*.domain.tld` mean "any subdomain of domain.tld, including domain.tld
       * itself", whereas a bare `domain.tld` only matches `domain.tld`. Wildcard
       * must be the first part of the pattern. In case of multiple providers with
       * the same patterns, more specific takes precedence, e.g. for domain
       * `abc.example.xyz`, a provider with domain pattern `abc.example.xyz` wins
       * from one with `*.example.xyz`. Similarly, for domain `example.com`, a
       * provider with the pattern `example.com` wins from one with `*.example.com`.
       */

      /**
       * URL of the provider's favicon, for use in import buttons.
       */

      /**
       * Provider name, used in import buttons.
       */

      /**
       * Regular expression used to both match supported URLs and extract ID
       * from the URL. Matched against the full URL.
       */

      /**
       * Set to false to disallow placing provider buttons on cover art pages.
       */
      allowButtons = true;

      /**
       * Find the provider's images.
       *
       * @param      {string}     url           The URL to the release. Guaranteed to have passed validation.
       * @return     {Promise<CoverArt[]>}  List of cover arts that should be imported.
       */

      /**
       * Postprocess a fetched image. By default, does nothing, however,
       * subclasses can override this to e.g. filter out an image after it has
       * been fetched.
       */
      postprocessImage(image) {
        return Promise.resolve(image);
      }

      /**
       * Returns a clean version of the given URL.
       * This version should be used to match against `urlRegex`.
       */
      cleanUrl(url) {
        return url.host + url.pathname;
      }

      /**
       * Check whether the provider supports the given URL.
       *
       * @param      {URL}    url     The provider URL.
       * @return     {boolean}  Whether images can be extracted for this URL.
       */
      supportsUrl(url) {
        if (Array.isArray(this.urlRegex)) {
          return this.urlRegex.some(regex => regex.test(this.cleanUrl(url)));
        }
        return this.urlRegex.test(this.cleanUrl(url));
      }

      /**
       * Extract ID from a release URL.
       */
      extractId(url) {
        if (!Array.isArray(this.urlRegex)) {
          return this.urlRegex.exec(this.cleanUrl(url))?.[1];
        }
        return this.urlRegex.map(regex => regex.exec(this.cleanUrl(url))?.[1]).find(id => id !== undefined);
      }

      /**
       * Check whether a redirect is safe, i.e. both URLs point towards the same
       * release.
       */
      isSafeRedirect(originalUrl, redirectedUrl) {
        const id = this.extractId(originalUrl);
        return !!id && id === this.extractId(redirectedUrl);
      }
      async fetchPage(url, options) {
        const response = await request.get(url, {
          // Standardise error messages for 404 pages, otherwise the HTTP error
          // will be shown in the UI.
          httpErrorMessages: {
            404: `${this.name} release does not exist`,
            // 410: Gone used on e.g. Juno Download
            410: `${this.name} release does not exist`,
            // 403: Check for Captchas.
            403: errorResponse => {
              // Check for Cloudflare Captcha pages. Solving the challenge manually sets the required cookies.
              const hasCaptcha = Object.hasOwn(errorResponse, 'text') && errorResponse.text.includes('<title>Just a moment...</title>');
              /* istanbul ignore next: Difficult to cover, default behaviour */
              return hasCaptcha ? 'Cloudflare captcha page detected. Please navigate to the page, solve the challenge, and try again.' : undefined;
            }
          },
          ...options
        });
        if (response.url === undefined) {
          LOGGER.warn(`Could not detect if ${url.href} caused a redirect`);
        } else if (response.url !== url.href && !this.isSafeRedirect(url, new URL(response.url))) {
          throw new Error(`Refusing to extract images from ${this.name} provider because the original URL redirected to ${response.url}, which may be a different release. If this redirected URL is correct, please retry with ${response.url} directly.`);
        }
        return response.text;
      }
    }
    class HeadMetaPropertyProvider extends CoverArtProvider {
      // Providers for which the cover art can be retrieved from the head
      // og:image property and maximised using maxurl

      /**
       * Template method to be used by subclasses to check whether the document
       * indicates a missing release. This only needs to be implemented if the
       * provider returns success codes for releases which are 404.
       */
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      is404Page(_document) {
        return false;
      }
      async findImages(url) {
        const responseDocument = parseDOM(await this.fetchPage(url), url.href);
        if (this.is404Page(responseDocument)) {
          throw new Error(`${this.name} release does not exist`);
        }
        const coverElement = qs('head > meta[property="og:image"]', responseDocument);
        return [{
          url: new URL(coverElement.content, url),
          types: [ArtworkTypeIDs.Front]
        }];
      }
    }

    // All URLs in a URL group are expected to be equivalent.

    class ProviderWithTrackImages extends CoverArtProvider {
      // Providers that provide track images which need to be deduplicated. The
      // base class supports deduping by URL and thumbnail content.
      //
      // Some providers, like SoundCloud and sometimes Bandcamp, use unique URLs
      // for each track image, so deduplicating based on URL won't work. They may
      // also not return any headers that uniquely identify the image (like a
      // Digest or an ETag), so we need to load the image and compare its data
      // ourselves. Thankfully, most of these providers generate thumbnails whose
      // payload is identical if the source images are identical, so then we don't
      // have to load the full image.

      imageToThumbnailUrl(imageUrl) {
        // To be overridden by subclass if necessary.
        return imageUrl;
      }

      /**
       * Create groups of image URLs.
       *
       * Effectively, this just removes duplicates and creates singleton groups
       * for each URL.
       */
      groupImageUrls(imageUrls) {
        return splitChunks(deduplicate(imageUrls), 1);
      }
      async groupImageUrlsByContent(imageGroups) {
        LOGGER.info('Deduplicating track images by file size, this may take a while…');
        let groupedBySize;
        try {
          const imagesWithSize = await getImageSizes(imageGroups);
          groupedBySize = [...groupBy(imagesWithSize, image => image.size, image => image.group).values()];
        } catch (error) {
          LOGGER.error('Cannot deduplicate based on file size', error);
          groupedBySize = [imageGroups];
        }

        // Groups with the same file size need to be further compared based on
        // content.
        LOGGER.info('Deduplicating track images by file contents, this may take a while…');
        let numberProcessed = 0;
        const groupedByContent = await Promise.all(groupedBySize.map(async groups => {
          // `groups` is a list of groups with the same size. URLs in individual
          // groups are equivalent, but they might not be equivalent across
          // different groups.

          numberProcessed++;
          LOGGER.info(`Deduplicating track images by file contents, this may take a while… (${numberProcessed}/${groupedBySize.length})`);

          // No need to check if there's only one group.
          if (groups.length <= 1) {
            return groups;
          }

          // Compute a digest of the image content for each group of images that
          // need to be compared.
          const imagesWithDigest = await getImageDigests(groups);
          const groupedImages = groupBy(imagesWithDigest, image => image.digest, image => image.group);
          // groupedImages = { digest1 -> [g1, g2]; digest2 -> [g3]; ... }
          // Now merge the equivalent groups: { digest1 -> g12; digest2 -> g3; ... }
          // and return the groups.
          return [...groupedImages.values()].map(matchedGroups => matchedGroups.flat());
        }));
        return groupedByContent.flat();
      }
      async mergeTrackImages(parsedTrackImages, mainUrl, byContent) {
        const allTrackImages = filterNonNull(parsedTrackImages);
        const urlToTrackImages = groupBy(allTrackImages,
        // Convert URLs to consistent URLs already.
        image => this.imageToThumbnailUrl(image.url), image => image);
        let allTrackImageUrls = allTrackImages.map(image => image.url);
        if (mainUrl) {
          allTrackImageUrls.push(mainUrl);
        }
        // Convert URLs to consistent URLs.
        allTrackImageUrls = allTrackImageUrls.map(url => this.imageToThumbnailUrl(url));

        // First pass: URL only
        let imageGroups = this.groupImageUrls(allTrackImageUrls);

        // Second pass: By content. Two images may have a different URL but the
        // same content. Only bother doing this if there are multiple groups.
        if (byContent && imageGroups.length > 1) {
          imageGroups = await this.groupImageUrlsByContent(imageGroups);
        }
        return createCoverArtForTrackImageGroups(imageGroups, urlToTrackImages,
        // Main URL may have been adjusted to a thumbnail URL, need to
        // the same so that comparisons continue working.
        mainUrl ? this.imageToThumbnailUrl(mainUrl) : undefined);
      }
    }
    async function getImageSizes(imageGroups) {
      // Cannot use `map`'s index argument since the callbacks are asynchronous
      // and might resolve out of order, so we need to keep track of a counter.
      let numberProcessed = 0;
      let results = [];

      // Do it in batches: Any URL may trigger a failure, and we want to skip the
      // remaining URLs in case that happens. We don't want to do it one-by-one
      // though.
      for (const batch of splitChunks(imageGroups, 10)) {
        const batchResults = await Promise.all(batch.map(async group => ({
          group,
          size: await getFileSize(group[0])
        })));
        results = [...results, ...batchResults];
        numberProcessed += batchResults.length;
        LOGGER.info(`Deduplicating track images by file size, this may take a while… (${numberProcessed}/${imageGroups.length})`);
      }
      return results;
    }
    async function getFileSize(imageUrl) {
      const response = await request.head(imageUrl);
      const fileSize = response.headers.get('Content-Length')?.match(/\d+/)?.[0];
      // This often happens on Soundcloud images.
      assertDefined(fileSize, `Could not fetch file size for ${imageUrl}`);
      return Number.parseInt(fileSize);
    }
    function getImageDigests(groups) {
      return Promise.all(groups.map(async group => ({
        group,
        digest: await getFileDigest(group[0])
      })));
    }
    async function getFileDigest(imageUrl) {
      const response = await request.get(imageUrl, {
        responseType: 'blob'
      });
      return blobToDigest(response.blob);
    }
    function createCoverArtForTrackImageGroups(imageGroups, urlToTrackImages, mainUrl) {
      // Queue one item for each group of track images. We'll create a comment
      // to indicate which tracks this image belongs to.
      const covers = imageGroups.map(group => {
        // Don't queue the main URL again.
        if (mainUrl && group.includes(mainUrl)) {
          return null;
        }
        const trackImages = filterNonNull(group.flatMap(url => {
          const tracks = urlToTrackImages.get(url);
          assertDefined(tracks, 'Could not map URL back to track images!');
          return tracks;
        }));

        // We can just use the first URL as the source, we've already established
        // that all URLs are identical.
        const imageUrl = group[0];
        return {
          url: new URL(imageUrl),
          types: [ArtworkTypeIDs.Track],
          comment: createTrackImageComment(trackImages) || undefined
        };
      });

      // One of them could be null if a group contained the main image.
      return filterNonNull(covers);
    }
    function createTrackImageComment(tracks) {
      const definedTrackNumbers = tracks.filter(track => Boolean(track.trackNumber));
      if (definedTrackNumbers.length === 0) return '';
      const commentBins = groupBy(definedTrackNumbers, track => track.customCommentPrefix?.[0] ?? 'Track', track => track);
      const commentChunks = [...commentBins.values()].map(bin => {
        const prefixes = bin[0].customCommentPrefix ?? ['Track', 'Tracks'];
        const prefix = prefixes[bin.length === 1 ? 0 : 1];
        const trackNumbers = bin.map(track => track.trackNumber);
        // Use a collated sort here to make sure we keep numeric ordering.
        // We can't just parse track numbers to actual numbers here, as the
        // tracks may reasonably be numbered as strings (e.g. Vinyl sides)
        return `${prefix} ${collatedSort(trackNumbers).join(', ')}`;
      });
      return commentChunks.join('; ');
    }

    // Not sure if this changes often. If it does, we might have to parse it from the
    // JS sources somehow.
    const QUERY_SHA256 = 'c7033a9fd1facb3e69fa50074b47e8aa0076857a968e6ed086153840e02b988a';
    class DiscogsProvider extends CoverArtProvider {
      supportedDomains = ['discogs.com'];
      favicon = 'https://catalog-assets.discogs.com/e95f0cd9.png';
      name = 'Discogs';
      urlRegex = /\/release\/(\d+)/;

      // Map of Discogs IDs to promises which will resolve to API responses.
      // We're using promises so we can make an entry as soon as we create a
      // request to the API, to prevent multiple concurrent requests in async
      // code.
      static apiResponseCache = new Map();
      async findImages(url) {
        // Loading the full HTML and parsing the metadata JSON embedded within
        // it.
        const releaseId = this.extractId(url);
        assertHasValue(releaseId);
        const data = await DiscogsProvider.getReleaseImages(releaseId);
        return data.data.release.images.edges.map(edge => {
          return {
            url: new URL(edge.node.fullsize.sourceUrl)
          };
        });
      }
      static getReleaseImages(releaseId) {
        let responseProm = this.apiResponseCache.get(releaseId);
        if (responseProm === undefined) {
          responseProm = this.actuallyGetReleaseImages(releaseId);
          this.apiResponseCache.set(releaseId, responseProm);
        }

        // Evict the promise from the cache if it rejects, so that we can retry
        // later. If we don't evict it, later retries will reuse the failing
        // promise. Only remove if it hasn't been replaced yet. It may have
        // already been replaced by another call, since this is asynchronous code
        responseProm.catch(() => {
          if (this.apiResponseCache.get(releaseId) === responseProm) {
            this.apiResponseCache.delete(releaseId);
          }
        });
        return responseProm;
      }
      static async actuallyGetReleaseImages(releaseId) {
        const graphqlParameters = new URLSearchParams({
          operationName: 'ReleaseAllImages',
          variables: JSON.stringify({
            discogsId: Number.parseInt(releaseId),
            count: 500
          }),
          extensions: JSON.stringify({
            persistedQuery: {
              version: 1,
              sha256Hash: QUERY_SHA256
            }
          })
        });
        const response = await request.get(`https://www.discogs.com/internal/release-page/api/graphql?${graphqlParameters}`);
        const metadata = safeParseJSON(response.text, 'Invalid response from Discogs API');
        assertHasValue(metadata.data.release, 'Discogs release does not exist');
        const responseId = metadata.data.release.discogsId.toString();
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        assert(responseId === undefined || responseId === releaseId, `Discogs returned wrong release: Requested ${releaseId}, got ${responseId}`);
        return metadata;
      }
      static getFilenameFromUrl(url) {
        // E.g. https://i.discogs.com/aRe2RbRXu0g4PvRjrPgQKb_YmFWO3Y0CYc098S8Q1go/rs:fit/g:sm/q:90/h:600/w:576/czM6Ly9kaXNjb2dz/LWltYWdlcy9SLTk4/OTI5MTItMTU3OTQ1/NjcwNy0yMzIwLmpw/ZWc.jpeg
        // First part is signature, everything following containing colon is param.
        // Last part is base64-encoded S3 URL, split with slashes.
        const urlParts = url.pathname.split('/');
        const firstFilenameIndex = urlParts.slice(2).findIndex(urlPart => !/^\w+:/.test(urlPart)) + 2;
        const s3Url = urlParts.slice(firstFilenameIndex).join('');

        // Cut off the extension added by Discogs, this leads to decoding errors.
        const s3UrlDecoded = atob(s3Url.slice(0, s3Url.indexOf('.')));
        return s3UrlDecoded.split('/').pop();
      }
      static async maximiseImage(url) {
        // Maximising by querying the API for all images of the release, finding
        // the right one, and extracting the "full size" (i.e., 600x600 JPEG) URL.
        const imageName = this.getFilenameFromUrl(url);
        const releaseId = /^R-(\d+)/.exec(imageName)?.[1];

        /* istanbul ignore if: Should never happen on valid image */
        if (!releaseId) return url;
        const releaseData = await this.getReleaseImages(releaseId);
        const matchedImage = releaseData.data.release.images.edges.find(image => this.getFilenameFromUrl(new URL(image.node.fullsize.sourceUrl)) === imageName);

        /* istanbul ignore if: Should never happen on valid image */
        if (!matchedImage) return url;
        return new URL(matchedImage.node.fullsize.sourceUrl);
      }
    }

    // Interface to maxurl

    // IMU does its initialisation synchronously, and it's loaded before the
    // userscript is executed, so $$IMU_EXPORT$$ should already exist now. However,
    // it does not exist in tests, and we can't straightforwardly inject this variable
    // without importing the module, thereby dereferencing it.
    function maxurl(url, options) {
      // In environments with GM.* APIs, the GM.getValue and GM.setValue functions
      // are asynchronous, leading to IMU defining its exports asynchronously too.
      // We can't await that, unfortunately. This is only really an issue when
      // processing seeding parameters, when user interaction is required, it'll
      // probably already be loaded.
      return retryTimes(() => {
        $$IMU_EXPORT$$(url, options);
      }, 100, 500); // Pretty large number of retries, but eventually it should work.
    }
    const options = {
      fill_object: true,
      exclude_videos: true,
      /* istanbul ignore next: Cannot test in unit tests, IMU unavailable */
      filter(url) {
        return !url.toLowerCase().endsWith('.webp') &&
        // Blocking webp images in Discogs
        !/:format(webp)/.test(url.toLowerCase());
      }
    };
    const IMU_EXCEPTIONS = new DispatchMap();
    async function getMaximisedCandidates(smallurl) {
      const exceptionFunction = IMU_EXCEPTIONS.get(smallurl.hostname);
      return (exceptionFunction ?? maximiseGeneric)(smallurl);
    }
    async function maximiseGeneric(smallurl) {
      const results = await new Promise(resolve => {
        maxurl(smallurl.href, {
          ...options,
          // eslint-disable-next-line unicorn/prevent-abbreviations -- 3rd party code
          cb: resolve
        }).catch(error => {
          LOGGER.error('Could not maximise image, maxurl unavailable?', error);
          // Just return no maximised candidates and proceed as usual.
          resolve([]);
        });
      });
      return results
      // Filter out results that will definitely not work
      // FIXME: We blanket-ban videos at the moment, even though in the future
      // we may want videos (e.g. Apple Music front cover videos). Currently
      // videos aren't supported though.
      .filter(result => !(result.fake || result.bad || result.video)).map(result => ({
        ...result,
        url: new URL(result.url)
      }));
    }

    // Discogs
    IMU_EXCEPTIONS.set('i.discogs.com', async smallurl => {
      // Workaround for maxurl returning broken links and webp images
      const fullSizeURL = await DiscogsProvider.maximiseImage(smallurl);
      return [{
        url: fullSizeURL,
        filename: DiscogsProvider.getFilenameFromUrl(smallurl),
        headers: {}
      }];
    });

    // Apple Music
    IMU_EXCEPTIONS.set('*.mzstatic.com', async smallurl => {
      // For Apple Music, IMU always returns a `/source` URL first, but it may
      // not always exist. Mark such a URL as likely broken so that we don't warn
      // for those. We don't reorder the candidates to ensure we always get the
      // largest possible image.

      const results = [];
      const smallOriginalName = /(?:[a-f\d]{2}\/){3}[a-f\d-]{36}\/([^/]+)/.exec(smallurl.href)?.[1];
      for (const imageGeneric of await maximiseGeneric(smallurl)) {
        if (urlBasename(imageGeneric.url) === 'source' && smallOriginalName !== 'source') {
          // Mark the `/source` image as likely broken if the alleged original
          // name isn't "source", but instead e.g. "20UMGIM63158.rgb.jpg".
          imageGeneric.likely_broken = true;
        }
        results.push(imageGeneric);
      }
      return results;
    });
    IMU_EXCEPTIONS.set('usercontent.jamendo.com', smallurl => {
      return [{
        url: new URL(smallurl.href.replace(/([&?])width=\d+/, '$1width=0')),
        filename: '',
        headers: {}
      }];
    });
    IMU_EXCEPTIONS.set('hw-img.datpiff.com', smallurl => {
      // Some sizes may be missing, so try '-large' and '-medium' first, but fall
      // back to smallest (no suffix) if neither exist.
      const urlNoSuffix = smallurl.href.replace(/-(?:large|medium)(\.\w+$)/, '$1');
      return ['-large', '-medium', ''].map(suffix => {
        return {
          url: new URL(urlNoSuffix.replace(/\.(\w+)$/, `${suffix}.$1`)),
          filename: '',
          headers: {}
        };
      });
    });

    // Use a multiple of 3, most a-tisket releases have 3 images.
    // Currently set to 30, should allow 10 releases open in parallel.
    const MAX_CACHED_IMAGES = 30;
    const CACHE_LOCALSTORAGE_KEY = 'ROpdebee_dimensions_cache';
    // Simple local storage-backed info cache. We want to cache a image information
    // for a limited number of images to prevent reloading information that we
    // already loaded. E.g. we loaded image information on the main page, and now
    // the images are displayed again on the post-submit screen. However, we don't
    // need as large of a cache as CAA Dimensions, and we don't want to reuse the
    // IndexedDB implementation since it adds quite a few dependencies.
    // We cannot use session storage since that's not shared between tabs and the
    // submission button opens a new tab.
    /* for tests */
    const localStorageCache = {
      getStore: function () {
        const rawStore = localStorage.getItem(CACHE_LOCALSTORAGE_KEY) ?? '{}';
        let store = this.deserializeStore(rawStore);
        if (!store) {
          LOGGER.warn('Cache was malformed, resetting');
          store = this.createEmptyStore();
          this.putStore(store);
        }
        return store;
      },
      putStore: function (store) {
        localStorage.setItem(CACHE_LOCALSTORAGE_KEY, this.serializeStore(store));
      },
      createEmptyStore: function () {
        return new Map();
      },
      serializeStore: function (store) {
        return JSON.stringify(Object.fromEntries(store.entries()));
      },
      deserializeStore: function (rawStore) {
        const rawObject = safeParseJSON(rawStore);
        return rawObject && new Map(Object.entries(rawObject));
      },
      getInfo: function (imageUrl) {
        return this.getStore().get(imageUrl);
      },
      putInfo: function (imageUrl, cacheEntry) {
        const store = this.getStore();
        if (store.size >= MAX_CACHED_IMAGES) {
          const entries = [...store.entries()];
          entries.sort(([, info1], [, info2]) => info2.addedDatetime - info1.addedDatetime);
          // Cannot use Object.fromEntries, it's not available in all browser versions that we support and a-tisket doesn't polyfill it.
          // So we can't just create a new object and assign it. Instead, just delete the entries we need to delete.
          for (const [url] of entries.slice(MAX_CACHED_IMAGES - 1)) {
            store.delete(url);
          }
        }
        store.set(imageUrl, {
          ...cacheEntry,
          addedDatetime: Date.now()
        });
        this.putStore(store);
      },
      getDimensions: function (imageUrl) {
        return Promise.resolve(this.getInfo(imageUrl)?.dimensions);
      },
      getFileInfo: function (imageUrl) {
        return Promise.resolve(this.getInfo(imageUrl)?.fileInfo);
      },
      putDimensions: function (imageUrl, dimensions) {
        const previousEntry = this.getInfo(imageUrl);
        this.putInfo(imageUrl, {
          ...previousEntry,
          dimensions
        });
        return Promise.resolve();
      },
      putFileInfo: function (imageUrl, fileInfo) {
        const previousEntry = this.getInfo(imageUrl);
        this.putInfo(imageUrl, {
          ...previousEntry,
          fileInfo
        });
        return Promise.resolve();
      }
    };
    class SeederImage extends BaseImage {
      constructor(imageUrl) {
        super(imageUrl, localStorageCache);
      }
      async loadFileInfo() {
        const response = await pRetry(() => request.head(this.imageUrl), {
          retries: 5,
          onFailedAttempt: context => {
            const {
              error
            } = context;
            // Don't retry on 4xx status codes except for 429. Anything below 400 doesn't throw a HTTPResponseError.
            if (error instanceof HTTPResponseError && error.statusCode < 500 && error.statusCode !== 429) {
              throw error;
            }
            LOGGER.warn(`Failed to retrieve image file info: ${error.message}. Retrying…`);
          }
        });
        const fileSize = response.headers.get('Content-Length')?.match(/\d+/)?.[0];
        const fileType = response.headers.get('Content-Type')?.match(/^\w+\/(\w+)$/)?.[1];
        return {
          fileType: fileType?.toUpperCase(),
          size: fileSize ? Number.parseInt(fileSize) : /* istanbul ignore next: Probably won't happen */undefined
        };
      }
    }
    async function getMaximisedImageInfo(imageUrl, maximisedCandidates) {
      // Try maximising the image
      for (const maxCandidate of maximisedCandidates) {
        // Skip likely broken images. Happens on Apple Music images a lot as the
        // first candidate.
        if (maxCandidate.likely_broken) continue;
        LOGGER.debug(`Trying to get image information for maximised candidate ${maxCandidate.url}`);
        const seederImage = new SeederImage(maxCandidate.url.toString());
        // Query dimensions and file info separately, don't use `Image#getImageInfo`
        // since it resolves even if both queries fail. We're dealing with images
        // that may not exist, so instead we'll call both parts separately and
        // check their output.

        // Load file info first, and skip loading dimensions if file info failed.
        // File info does a HEAD request and fails immediately on 404, dimensions
        // will retry on 404, which would be wasteful.
        const fileInfo = await seederImage.getFileInfo();
        const dimensions = fileInfo && (await seederImage.getDimensions());
        if (!dimensions) {
          LOGGER.warn(`Failed to load dimensions for maximised candidate ${maxCandidate.url}`);
          continue;
        }
        return {
          dimensions,
          ...fileInfo
        };
      }

      // Fall back on original URL. Using `Image#getImageInfo` is fine here.
      return new SeederImage(imageUrl).getImageInfo();
    }
    async function getImageInfo(imageUrl) {
      return getMaximisedImageInfo(imageUrl, await getMaximisedCandidates(new URL(imageUrl)));
    }

    function encodeValue(value) {
      if (value instanceof URL) return value.href;
      if (typeof value === 'string') return value;
      return JSON.stringify(value);
    }
    function decodeSingleKeyValue(key, value, images) {
      const keyName = key.split('.').pop();
      const imageIndexString = /x_seed\.image\.(\d+)\./.exec(key)?.[1];
      if (!imageIndexString || !['url', 'types', 'comment'].includes(keyName)) {
        throw new Error(`Unsupported seeded key: ${key}`);
      }
      const imageIndex = Number.parseInt(imageIndexString);
      if (!images[imageIndex]) {
        images[imageIndex] = {};
      }
      if (keyName === 'url') {
        images[imageIndex].url = new URL(value);
      } else if (keyName === 'types') {
        const types = safeParseJSON(value);
        if (!Array.isArray(types) || types.some(type => typeof type !== 'number')) {
          throw new Error(`Invalid 'types' parameter: ${value}`);
        }
        images[imageIndex].types = types;
      } else {
        images[imageIndex].comment = value;
      }
    }
    class SeedParameters {
      _images;
      origin;
      constructor(images, origin) {
        this._images = [...(images ?? [])];
        this.origin = origin;
      }
      get images() {
        return this._images;
      }
      addImage(image) {
        this._images.push(image);
      }
      encode() {
        const seedParameters = new URLSearchParams(this.images.flatMap((image, index) => Object.entries(image).map(([key, value]) => [`x_seed.image.${index}.${key}`, encodeValue(value)])));
        if (this.origin) {
          seedParameters.append('x_seed.origin', this.origin);
        }
        return seedParameters;
      }
      createSeedURL(releaseId, domain = 'musicbrainz.org') {
        return `https://${domain}/release/${releaseId}/add-cover-art?${this.encode()}`;
      }
      static decode(seedParameters) {
        let images = [];
        for (const [key, value] of seedParameters) {
          // only image parameters can be decoded to cover art images
          if (!key.startsWith('x_seed.image.')) continue;
          try {
            decodeSingleKeyValue(key, value, images);
          } catch (error) {
            LOGGER.error(`Invalid image seeding param ${key}=${value}`, error);
          }
        }

        // Sanity checks: Make sure all images have at least a URL, and condense
        // the array in case indices are missing.
        images = images.filter((image, index) => {
          // URL could be undefined if it either was never given as a param,
          // or if it was invalid.
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
          if (image.url) {
            return true;
          } else {
            LOGGER.warn(`Ignoring seeded image ${index}: No URL provided`);
            return false;
          }
        });
        const origin = seedParameters.get('x_seed.origin') ?? undefined;
        return new SeedParameters(images, origin);
      }
    }

    // For main page after search but before adding
    const AtisketSeeder = {
      supportedDomains: ['atisket.pulsewidth.org.uk', 'etc.marlonob.info'],
      supportedRegexes: [/(?:\.uk|\.info\/atisket)\/\?.+/],
      insertSeedLinks() {
        addDimensionsToCovers$1();
        const alreadyInMBItems = qsa('.already-in-mb-item');
        // If a-tisket doesn't report a release as already existing, we can't
        // know a potential MBID and we can't add a seed link.
        if (alreadyInMBItems.length === 0) {
          return;
        }
        const mbids = alreadyInMBItems.map(alreadyInMB => encodeURIComponent(qs('a.mb', alreadyInMB).textContent.trim())).filter(Boolean);

        // Try to use the cached link as the origin instead of the page URL itself,
        // so that we link to the state at the time the image was submitted.
        // If the cached link doesn't exist on the page, we're probably already
        // on a cached page, so fall back on the page URL instead.
        const cachedAnchor = qsMaybe('#submit-button + div > a');
        addSeedLinkToCovers(mbids, cachedAnchor?.href ?? document.location.href);
      }
    };

    // For post-add page with complementary links
    const AtasketSeeder = {
      supportedDomains: ['atisket.pulsewidth.org.uk', 'etc.marlonob.info'],
      supportedRegexes: [/(?:\.uk|\.info\/atisket)\/atasket\.php\?/],
      insertSeedLinks() {
        addDimensionsToCovers$1();
        const urlParameters = new URLSearchParams(document.location.search);
        const mbid = urlParameters.get('release_mbid');
        const selfId = urlParameters.get('self_id');
        if (!mbid || !selfId) {
          LOGGER.error('Cannot extract IDs! Seeding is disabled :(');
          return;
        }

        // For atasket links, we'll also use the cached URL as origin for the
        // same reasons as above.
        const cachedUrl = `${document.location.origin}/?cached=${selfId}`;
        addSeedLinkToCovers([mbid], cachedUrl);
      }
    };
    function addSeedLinkToCovers(mbids, origin) {
      const covers = qsa('figure.cover');
      for (const fig of covers) {
        addSeedLinkToCover$1(fig, mbids, origin);
      }
    }
    function addDimensionsToCovers$1() {
      const covers = qsa('figure.cover');
      for (const fig of covers) {
        addDimensions$1(fig).catch(logFailure('Failed to insert image information'));
      }
    }
    function tryExtractReleaseUrl(fig) {
      const countryCode = fig.closest('div')?.dataset['matchedCountry'];
      const vendorId = fig.dataset['vendorId'];
      const vendorCode = [...fig.classList].find(klass => ['spf', 'deez', 'itu'].includes(klass));
      // Vendor code and ID are required, but we only need a non-empty country code for Apple Music/iTunes releases
      if (!vendorCode || !vendorId || typeof countryCode !== 'string' || vendorCode === 'itu' && countryCode === '') {
        LOGGER.error(`Could not extract required data for ${fig.classList.value}`);
        return;
      }
      return RELEASE_URL_CONSTRUCTORS[vendorCode](vendorId, countryCode);
    }
    function addSeedLinkToCover$1(fig, mbids, origin) {
      const imageUrl = qs('a.icon', fig).href;

      // On atj's mirror, we'll seed the release URLs, instead of the images
      // directly. This will allow us to e.g. extract additional images for the
      // release, or handle some maximisations exceptions (e.g. Apple Music).
      // On marlonob's version, we cannot do this, since the required information
      // is not necessarily present.
      const realUrl = tryExtractReleaseUrl(fig) ?? imageUrl;
      const parameters = new SeedParameters([{
        url: new URL(realUrl)
      }], origin);
      for (const mbid of mbids) {
        const seedUrl = parameters.createSeedURL(mbid);

        // Include part of the release ID if there are multiple.
        const seedLink = h("a", {
          href: seedUrl,
          style: {
            display: 'block'
          }
        }, "Add to release ", mbids.length > 1 ? mbid.split('-')[0] : '');

        // The way in which we're adding the seed link here and the dimensions span
        // below should lead to a consistent ordering of elements.
        qs('figcaption', fig).insertAdjacentElement('beforeend', seedLink);
      }
    }
    async function addDimensions$1(fig) {
      const imageUrl = qs('a.icon', fig).href;
      const dimSpan = h("span", {
        style: {
          display: 'block'
        }
      }, "loading…");
      qs('figcaption > a', fig).insertAdjacentElement('afterend', dimSpan);
      const imageInfo = await getImageInfo(imageUrl);
      const infoStringParts = [imageInfo.dimensions ? `${imageInfo.dimensions.width}×${imageInfo.dimensions.height}` : '', imageInfo.size !== undefined ? formatFileSize(imageInfo.size) : '', imageInfo.fileType];
      const infoString = infoStringParts.filter(Boolean).join(', ');
      if (infoString) {
        dimSpan.textContent = infoString;
      } else {
        dimSpan.remove();
      }
    }
    const RELEASE_URL_CONSTRUCTORS = {
      itu: (id, country) => `https://music.apple.com/${country.toLowerCase()}/album/${id}`,
      deez: id => `https://www.deezer.com/album/${id}`,
      spf: id => `https://open.spotify.com/album/${id}`
    };

    // Technically, the cover URL is very predictable from the release ID. However,
    // we can also grab it from the <head> element metadata, which is a lot less
    // effort, and we get the added benefit of redirect safety.
    class SevenDigitalProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['*.7digital.com'];
      favicon = 'https://css-cdn.7digital.com/static/build/images/favicons/7digital/touch-ipad-retina.png';
      name = '7digital';
      urlRegex = /release\/.*-(\d+)(?:\/|$)/;
      postprocessImage(image) {
        // Filter out images that either are, or were redirected to the cover
        // with ID 0000000016. This is a placeholder image.
        if (/\/0{8}16_\d+/.test(image.finalUrl.pathname)) {
          LOGGER.warn(`Skipping "${image.finalUrl}" as it matches a placeholder cover`);
          return null;
        }
        return image;
      }
    }

    class AllMusicProvider extends CoverArtProvider {
      supportedDomains = ['allmusic.com'];
      favicon = 'https://fastly-gce.allmusic.com/images/favicon/favicon-32x32.png';
      name = 'AllMusic';
      urlRegex = /album\/release\/.*(mr\d+)(?:\/|$)/;
      async findImages(url) {
        // If the release does not exist, AllMusic redirects to the front page
        // (and sometimes to an album). The redirection check should figure that
        // out and raise an error.
        const page = await this.fetchPage(url);
        // Extracting from embedded JS which contains a JSON array of all images
        const galleryJson = /var imageGallery = (.+);$/m.exec(page)?.[1];
        // istanbul ignore if: Difficult to cover
        if (!galleryJson) {
          throw new Error('Failed to extract AllMusic images from embedded JS');
        }
        const gallery = safeParseJSON(galleryJson);
        // istanbul ignore if: Difficult to cover
        if (!gallery) {
          throw new Error('Failed to parse AllMusic JSON gallery data');
        }
        return gallery.map(image => {
          return {
            // Maximise to original format here already, generates less
            // edit note spam.
            url: new URL(image.url.replace(/&f=\d+$/, '&f=0'))
          };
        });
      }
    }

    const PLACEHOLDER_IMG_NAMES = ['01RmK+J4pJL',
    // .com via B000Q3KSMQ
    '01QFb8SNuTL',
    // .de via B08F6QNPJ4
    '01PkLIhTX3L',
    // .fr via B08F6QNPJ4
    '01MKUOLsA5L',
    // .co.jp via B003XZRSAE
    '31CTP6oiIBL' // Found on .pl and .es, e.g. B00E6GJAE6
    ];

    // Incomplete, only what we need

    const VARIANT_TYPE_MAPPING = {
      MAIN: ArtworkTypeIDs.Front,
      FRNT: ArtworkTypeIDs.Front,
      // not seen in use so far, usually MAIN is used for front covers
      BACK: ArtworkTypeIDs.Back,
      SIDE: ArtworkTypeIDs.Spine // not seen in use so far
      // PT01: ArtworkTypeIDs.Other,
      // See https://sellercentral.amazon.com/gp/help/external/JV4FNMT7563SF5F for further details
    };

    // CSS queries to figure out which type of page we're on
    const MUSIC_DIGITAL_PAGE_QUERY = 'img.logo[src*="amazon_music_"]'; // Dynamically loaded Amazon Music digital pages, searches for the Amazon Music logo.

    class AmazonProvider extends CoverArtProvider {
      supportedDomains = ['amazon.ae', 'amazon.ca', 'amazon.cn', 'amazon.de', 'amazon.eg', 'amazon.es', 'amazon.fr', 'amazon.in', 'amazon.it', 'amazon.jp', 'amazon.nl', 'amazon.pl', 'amazon.sa', 'amazon.se', 'amazon.sg', 'amazon.co.jp', 'amazon.co.uk', 'amazon.com', 'amazon.com.au', 'amazon.com.br', 'amazon.com.mx', 'amazon.com.tr'];

      // Favicon URL is blocked by Firefox' Enhanced Tracking Protection
      get favicon() {
        return GMgetResourceUrl('amazonFavicon');
      }
      name = 'Amazon';
      urlRegex = /\/(?:gp\/product|dp|hz\/audible\/mlp\/mfpdp)\/([A-Za-z\d]{10})(?:\/|$)/;
      async findImages(url) {
        const pageContent = await this.fetchPage(url);
        const pageDom = parseDOM(pageContent, url.href);

        // Check for Amazon rate limiting
        // istanbul ignore next: Difficult to exercise in tests.
        if (qsMaybe('form[action="/errors/validateCaptcha"]', pageDom) !== null) {
          throw new Error('Amazon served a captcha page');
        }

        // Amazon made it really difficult to extract images from these sort
        // of pages, so we don't support it for now.
        if (qsMaybe(MUSIC_DIGITAL_PAGE_QUERY, pageDom)) {
          throw new Error('Amazon Music releases are currently not supported. Please use a different provider or copy the image URL manually.');
        }
        const covers = this.findGenericPhysicalImages(url, pageContent);
        return covers.filter(image => !PLACEHOLDER_IMG_NAMES.some(name => decodeURIComponent(image.url.pathname).includes(name)));
      }
      findGenericPhysicalImages(_url, pageContent) {
        const imgs = this.extractEmbeddedJSImages(pageContent, /'colorImages': { 'initial': (.+)},$/m);
        assertNonNull(imgs, 'Failed to extract images from embedded JS on generic physical page');
        return imgs.map(image => {
          // `img.hiRes` is probably only `null` when `img.large` is the placeholder image?
          return this.convertVariant({
            url: image.hiRes ?? image.large,
            variant: image.variant
          });
        });
      }
      extractEmbeddedJSImages(pageContent, jsonRegex) {
        const embeddedImages = jsonRegex.exec(pageContent)?.[1];
        if (!embeddedImages) {
          LOGGER.debug('Could not extract embedded JS images, regex did not match');
          return null;
        }
        const imgs = safeParseJSON(embeddedImages);
        if (!Array.isArray(imgs)) {
          LOGGER.debug(`Could not parse embedded JS images, not array, got ${imgs}`);
          return null;
        }
        return imgs;
      }
      convertVariant(cover) {
        const url = new URL(cover.url);
        const type = cover.variant && VARIANT_TYPE_MAPPING[cover.variant];
        LOGGER.debug(`${url.href} has the Amazon image variant code '${cover.variant}'`);
        if (type) {
          return {
            url,
            types: [type]
          };
        }
        return {
          url
        };
      }
    }

    class AmazonMusicProvider extends CoverArtProvider {
      supportedDomains = ['music.amazon.ca', 'music.amazon.de', 'music.amazon.es', 'music.amazon.fr', 'music.amazon.in', 'music.amazon.it', 'music.amazon.co.jp', 'music.amazon.co.uk', 'music.amazon.com', 'music.amazon.com.au', 'music.amazon.com.br', 'music.amazon.com.mx'];
      favicon = 'https://d5fx445wy2wpk.cloudfront.net/icons/amznMusic_favicon.png';
      name = 'Amazon Music';
      urlRegex = /\/albums\/([A-Za-z\d]{10})(?:\/|$)/;
      findImages() {
        // Amazon made it really difficult to extract images from these sort
        // of pages, so we don't support it for now.
        return Promise.reject(new Error('Amazon Music releases are currently not supported. Please use a different provider or copy the image URL manually.'));
      }
    }

    class AppleMusicProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['music.apple.com', 'itunes.apple.com'];
      favicon = 'https://music.apple.com/assets/favicon/favicon-32.png';
      name = 'Apple Music';
      urlRegex = /\w{2}\/album\/(?:.+\/)?(?:id)?(\d+)/;
      is404Page(document_) {
        return qsMaybe('head > title', document_) === null;
      }
    }

    class ArchiveProvider extends CoverArtProvider {
      supportedDomains = ['archive.org'];
      favicon = 'https://archive.org/images/glogo.jpg';
      name = 'Archive.org';
      urlRegex = /(?:details|metadata|download)\/([^/?#]+)/;
      static CAA_ITEM_REGEX = /^mbid-[a-f\d-]+$/;
      static IMAGE_FILE_FORMATS = ['JPEG', 'PNG', 'Text PDF',
      // TODO: Is there a non-text variant?
      'Animated GIF' // TODO: Is there a non-animated variant?
      ];
      async findImages(url) {
        const itemId = this.extractId(url);
        assertDefined(itemId);
        const itemMetadata = await getItemMetadata(itemId);
        const baseDownloadUrl = this.createBaseDownloadUrl(itemMetadata);
        if (ArchiveProvider.CAA_ITEM_REGEX.test(itemId)) {
          // For MB/CAA items, try to extract from the CAA index.json to
          // prevent grabbing images which have been unlinked from the
          // release, and to extract artwork type information.
          try {
            return await this.extractCAAImages(itemId, baseDownloadUrl);
          } catch {
            // pass, fall through to generic extraction
            // istanbul ignore next: difficult to cover.
            LOGGER.warn('Failed to extract CAA images, falling back on generic IA extraction');
          }
        }
        return this.extractGenericImages(itemMetadata, baseDownloadUrl);
      }

      /**
       * Entrypoint for MB/CAA providers to delegate to IA. Does not fall back
       * onto generic extraction.
       */
      async findImagesCAA(itemId) {
        const itemMetadata = await getItemMetadata(itemId);
        const baseDownloadUrl = this.createBaseDownloadUrl(itemMetadata);
        return this.extractCAAImages(itemId, baseDownloadUrl);
      }
      async extractCAAImages(itemId, baseDownloadUrl) {
        // Grabbing metadata through CAA isn't 100% reliable, since the info
        // in the index.json isn't always up-to-date (see CAA-129, only a few
        // cases though).
        const caaIndexUrl = `https://archive.org/download/${itemId}/index.json`;
        const caaIndexResponse = await request.get(caaIndexUrl);
        const caaIndex = safeParseJSON(caaIndexResponse.text, 'Could not parse index.json');
        return caaIndex.images.map(image => {
          const imageFileName = urlBasename(image.image);
          return {
            url: urlJoin(baseDownloadUrl, `${itemId}-${imageFileName}`),
            comment: image.comment,
            types: image.types.map(type => ArtworkTypeIDs[type])
          };
        });
      }
      extractGenericImages(itemMetadata, baseDownloadUrl) {
        const originalImagePaths = itemMetadata.files.filter(file => file.source === 'original' && ArchiveProvider.IMAGE_FILE_FORMATS.includes(file.format)).map(file => encodeURIComponent(file.name).replaceAll('%2F', '/')); // keep path separators

        return originalImagePaths.map(path => {
          return {
            url: urlJoin(baseDownloadUrl, path)
          };
        });
      }
      createBaseDownloadUrl(itemMetadata) {
        // While we could just use the standard archive.org/download/... URL,
        // it would always lead to redirection warnings which can be avoided.
        return urlJoin(`https://${itemMetadata.server}`, `${itemMetadata.dir}/`);
      }
    }

    class AudiomackProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['audiomack.com'];
      name = 'Audiomack';
      favicon = 'https://audiomack.com/static/favicon-32x32.png';
      // /song/ URLs may or may not be singles. We'll include song or album in the
      // ID to prevent unsafe redirects from one to the other.
      urlRegex = /\.com\/([^/]+\/(?:song|album)\/[^/?#]+)/;
    }

    class ConfigProperty {
      name;
      description;
      defaultValue;
      constructor(name, description, defaultValue) {
        this.name = name;
        this.description = description;
        this.defaultValue = defaultValue;
      }
      async get() {
        const storedValue = await GMgetValue(this.name);
        if (storedValue === undefined) {
          return this.defaultValue;
        }
        if (typeof storedValue !== 'string') {
          LOGGER.error(`Invalid stored configuration data for property ${this.name}: expected a string, got ${storedValue}.`);
          await GMdeleteValue(this.name);
          return this.defaultValue;
        }
        try {
          return JSON.parse(storedValue);
        } catch (error) {
          LOGGER.error(`Invalid stored configuration data for property ${this.name}: Failed to parse JSON data: ${error}.`);
          await GMdeleteValue(this.name);
          return this.defaultValue;
        }
      }
      set(value) {
        return GMsetValue(this.name, JSON.stringify(value));
      }
    }

    /* eslint-disable sonarjs/no-duplicate-string */
    async function _or(...promises) {
      const booleans = await Promise.all(promises);
      return booleans.some(Boolean);
    }
    const CONFIG = {
      fetchFrontOnly: new ConfigProperty('fetchFrontOnly', 'Fetch front image only', false),
      skipTrackImagesProperty: new ConfigProperty('skipTrackImages', 'Skip extracting track images', false),
      prefetchMetadata: new ConfigProperty('prefetchMetadata', 'Always get cover art metadata', false),
      get skipTrackImages() {
        return _or(CONFIG.fetchFrontOnly.get(), CONFIG.skipTrackImagesProperty.get());
      },
      // Provider-specific configurations
      bandcamp: {
        skipTrackImagesProperty: new ConfigProperty('bandcamp.skipTrackImages', 'Skip extracting track images', false),
        get skipTrackImages() {
          return _or(CONFIG.skipTrackImages, CONFIG.bandcamp.skipTrackImagesProperty.get());
        },
        squareCropFirst: new ConfigProperty('bandcamp.squareCropFirst', 'Place square cropped artwork before original artwork', false)
      },
      soundcloud: {
        skipTrackImagesProperty: new ConfigProperty('soundcloud.skipTrackImages', 'Skip extracting track images', false),
        get skipTrackImages() {
          return _or(CONFIG.skipTrackImages, CONFIG.soundcloud.skipTrackImagesProperty.get());
        }
      },
      tidal: {
        checkAllCountries: new ConfigProperty('tidal.checkAllCountries', 'Check other countries when release cannot be found', false)
      },
      vgmdb: {
        keepEntireComment: new ConfigProperty('vgmdb.keepEntireComment', 'Keep entire cover art comment', false)
      }
    };

    // JSON type definitions adapted from Kellnerd, released under MIT license.
    // https://github.com/kellnerd/harmony/blob/eeafbd6244f358f68debc74cd8a1ee240d49ede0/providers/Bandcamp/json_types.ts

    class BandcampProvider extends ProviderWithTrackImages {
      supportedDomains = ['*.bandcamp.com'];
      favicon = 'https://s4.bcbits.com/img/favicon/favicon-32x32.png';
      name = 'Bandcamp';
      urlRegex = /^(.+)\.bandcamp\.com\/(track|album)\/([^/]+)(?:\/|$)/;
      extractId(url) {
        return this.urlRegex.exec(this.cleanUrl(url))?.slice(1).join('/');
      }
      async findImages(url) {
        const tralbum = await this.extractAlbumData(url);
        const albumArtId = tralbum.art_id;
        const isAlbum = tralbum.item_type === 'album';
        if (!isAlbum && tralbum.album_url) {
          LOGGER.warn('This Bandcamp track is part of an album rather than a standalone release');
        }
        const covers = [];
        if (albumArtId) {
          covers.push({
            url: new URL(this.constructArtUrl(albumArtId)),
            types: [ArtworkTypeIDs.Front]
          });
        } else {
          // Release has no images. May still have track covers though.
          LOGGER.warn('Bandcamp release has no cover');
        }
        const shouldExtractTrackImages = isAlbum && !(await CONFIG.bandcamp.skipTrackImages);
        const trackImages = shouldExtractTrackImages ? await this.findTrackImages(tralbum.id, albumArtId) : [];
        return this.amendSquareThumbnails([...covers, ...trackImages]);
      }
      constructArtUrl(artId) {
        return `https://f4.bcbits.com/img/a${artId}_10.jpg`;
      }
      async findTrackImages(albumId, frontArtId) {
        // It's possible to load all track image artwork from the embedded player
        // https://github.com/ROpdebee/mb-userscripts/issues/765
        const playerData = await this.extractPlayerData(albumId);
        if (playerData === undefined) {
          LOGGER.warn('Failed to extract track images: Player data could not be loaded. This may happen when tracks cannot be played (e.g., subscriber-only releases).');
          return [];
        }
        assert(playerData.album_art_id === frontArtId, 'Mismatching front album art between Bandcamp embedded player and release page');
        const trackImages = playerData.tracks.map(track => {
          if (track.art_id) {
            return {
              url: this.constructArtUrl(track.art_id),
              trackNumber: (track.tracknum + 1).toString()
            };
          }
          return undefined;
        });

        /* istanbul ignore next: Cannot find negative case. */
        const frontArtUrl = frontArtId ? this.constructArtUrl(frontArtId) : undefined;
        const mergedTrackImages = await this.mergeTrackImages(trackImages, frontArtUrl, true);
        if (mergedTrackImages.length > 0) {
          LOGGER.info(`Found ${mergedTrackImages.length} unique track images`);
        } else {
          LOGGER.info('Found no unique track images this time');
        }
        return mergedTrackImages;
      }
      async extractAlbumData(url) {
        const responseDocument = parseDOM(await this.fetchPage(url), url.href);
        const tralbum = safeParseJSON(qs('[data-tralbum]', responseDocument).dataset['tralbum']);
        assertDefined(tralbum, 'Could not extract Bandcamp tralbum JSON info');
        return tralbum;
      }
      async extractPlayerData(albumId) {
        const playerUrl = `https://bandcamp.com/EmbeddedPlayer/album=${albumId}`;
        const responseDocument = parseDOM(await this.fetchPage(new URL(playerUrl)), playerUrl);
        const playerDataJson = qsMaybe('[data-player-data]', responseDocument)?.dataset['playerData'];
        if (playerDataJson === undefined) {
          LOGGER.warn('Could not extract player data from page');
          return undefined;
        }
        const playerData = safeParseJSON(playerDataJson);
        /* istanbul ignore next: Should not happen. */
        if (playerData === undefined) {
          LOGGER.warn('Could not parse player data from page');
        }
        return playerData;
      }
      async amendSquareThumbnails(covers) {
        return Promise.all(covers.map(async cover => {
          // To figure out the original image's dimensions, we need to fetch
          // the cover itself, preferably the full-sized one. This means that
          // we're actually fetching the cover twice: Here, and in the fetcher
          // after we return our results. However, this isn't a big problem,
          // since to compute dimensions, typically only a very small portion
          // of the data is loaded, and besides, the second time the content
          // is fetched, browsers can reuse the data they already loaded
          // previously.
          let coverDims;
          try {
            coverDims = await getImageDimensions(cover.url.href.replace(/_\d+\.(\w+)$/, '_0.$1'));
          } catch (error) {
            LOGGER.warn(`Could not retrieve image dimensions for ${cover.url}, square thumbnail will not be added`, error);
            return [cover];
          }

          // Prevent zero-division errors
          /* istanbul ignore if: Should not happen */
          if (!coverDims.width || !coverDims.height) {
            return [cover];
          }
          const ratio = coverDims.width / coverDims.height;
          if (0.95 <= ratio && ratio <= 1.05) {
            // Consider anything between ratios of 95% and 105% to still be
            // square.
            return [cover];
          }
          const originalCover = {
            ...cover,
            comment: filterNonNull([cover.comment, 'Bandcamp full-sized cover']).join(' - ')
          };
          const squareCrop = {
            types: cover.types,
            // *_16.jpg URLs are the largest square crop available, always 700x700
            url: new URL(cover.url.href.replace(/_\d+\.(\w+)$/, '_16.$1')),
            comment: filterNonNull([cover.comment, 'Bandcamp square crop']).join(' - '),
            skipMaximisation: true
          };
          const squareCropFirst = await CONFIG.bandcamp.squareCropFirst.get();
          return squareCropFirst ? [squareCrop, originalCover] : [originalCover, squareCrop];
        })).then(nestedCovers => nestedCovers.flat());
      }
      imageToThumbnailUrl(imageUrl) {
        // Need to use slightly larger thumbnails, `_7` somehow has differences
        // even though the source images are identical.
        return imageUrl.replace(/_\d+\.(\w+)$/, '_10.$1');
      }
    }

    class BeatportProvider extends CoverArtProvider {
      supportedDomains = ['beatport.com'];
      favicon = 'https://www.beatport.com/images/favicon-48x48.png';
      name = 'Beatport';
      urlRegex = /release\/[^/]+\/(\d+)(?:\/|$)/;
      async findImages(url) {
        const responseDocument = parseDOM(await this.fetchPage(url), url.href);
        const releaseDataText = qs('script#__NEXT_DATA__', responseDocument).textContent;
        const releaseData = safeParseJSON(releaseDataText, 'Failed to parse Beatport release data');
        const cover = releaseData.props.pageProps.release.image;
        return [{
          url: new URL(cover.uri),
          types: [ArtworkTypeIDs.Front]
        }];
      }
    }

    class BoothProvider extends CoverArtProvider {
      supportedDomains = ['*.booth.pm'];
      favicon = 'https://booth.pm/static-images/pwa/icon_size_96.png';
      name = 'Booth';
      urlRegex = /items\/(\d+)/;
      async findImages(url) {
        const itemId = this.extractId(url);
        assertDefined(itemId);
        const apiJson = await this.fetchPage(this.createApiUrl(itemId));
        const apiData = safeParseJSON(apiJson, 'Failed to parse Booth API response');
        const covers = apiData.images.map(image => ({
          url: new URL(image.original)
        }));
        if (covers.length > 0) {
          // Assume first image is front cover.
          covers[0].types = [ArtworkTypeIDs.Front];
        }
        return covers;
      }
      createApiUrl(itemId) {
        return new URL(`https://booth.pm/en/items/${itemId}.json`);
      }
    }

    class BugsProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['music.bugs.co.kr'];
      favicon = 'https://file.bugsm.co.kr/wbugs/common/faviconBugs.ico';
      name = 'Bugs!';
      urlRegex = /album\/(\d+)/;
      isSafeRedirect(originalUrl, redirectedUrl) {
        // HACK: Bugs! redirects to '/noMusic' but doesn't return a 404 status code.
        // We need to consider this a safe redirect, otherwise the unsafe redirect
        // error gets thrown before we can check for 404 pages.
        return redirectedUrl.pathname === '/noMusic' || super.isSafeRedirect(originalUrl, redirectedUrl);
      }
      is404Page(document_) {
        return qsMaybe('.pgNoMusic', document_) !== null;
      }
    }

    class DeezerProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['deezer.com'];
      favicon = 'https://cdn-files.dzcdn.net/cache/images/common/favicon/favicon-32x32.ed120c279a693bed3a44.png';
      name = 'Deezer';
      urlRegex = /(?:\w{2}\/)?album\/(\d+)/;
      async findImages(url) {
        const covers = await super.findImages(url);

        // Filter out placeholder images
        return covers.filter(cover => {
          // Placeholder covers all use the same URLs, since the URL cover "ID"
          // is actually its MD5 sum. See https://github.com/ROpdebee/mb-userscripts/issues/172
          if (cover.url.pathname.includes('d41d8cd98f00b204e9800998ecf8427e')) {
            LOGGER.warn('Ignoring placeholder cover in Deezer release');
            return false;
          }
          return true;
        });
      }
    }

    class FreeMusicArchiveProvider extends CoverArtProvider {
      supportedDomains = ['freemusicarchive.org'];
      favicon = 'https://freemusicarchive.org/img/favicon.svg';
      name = 'Free Music Archive';
      urlRegex = /music\/([^/]+(?:\/[^/]+){1,2})(\/?$|\?)/;
      async findImages(url) {
        const responseDocument = parseDOM(await this.fetchPage(url), url.href);
        // .object-cover.hidden is the blurred backdrop, .object-cover without .hidden is the actual cover art.
        const coverImage = qs('.object-cover:not(.hidden)', responseDocument);
        this.checkStandaloneTracks(responseDocument);
        return [{
          url: new URL(coverImage.src),
          types: [ArtworkTypeIDs.Front]
        }];
      }

      // Check and warn about track pages that are part of a larger album rather
      // than standalone.
      checkStandaloneTracks(responseDocument) {
        if (qsMaybe('h1 span', responseDocument)?.textContent.trim() !== 'Track') {
          // Not a track page.
          return;
        }
        const trackInfoJson = qsMaybe('[data-track-info]', responseDocument)?.dataset['trackInfo'];

        /* istanbul ignore next: Should not happen */
        if (trackInfoJson === undefined) {
          LOGGER.warn('Could not process FMA track information');
          return;
        }
        const trackInfo = safeParseJSON(trackInfoJson);
        if (trackInfo !== undefined && trackInfo.albumTitle !== '-') {
          LOGGER.warn('This FMA track is part of an album rather than a standalone release');
        }
      }
    }

    class JamendoProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['jamendo.com'];
      favicon = 'https://www.jamendo.com/Client/assets/toolkit/images/icon/favicon-32x32.png';
      name = 'Jamendo';
      urlRegex = /album\/(\d+)\/?/;
    }

    class JunoDownloadProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['junodownload.com'];
      favicon = 'https://wwwcdn.junodownload.com/14000200/images/digital/icons/favicon-32x32.png';
      name = 'Juno Download';
      urlRegex = /products(?:\/.+)?\/(\d+-\d+)/;
    }

    class MelonProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['melon.com'];
      favicon = 'https://www.melon.com/favicon.ico';
      name = 'Melon';
      urlRegex = /album\/detail\.htm.*[?&]albumId=(\d+)/;
      cleanUrl(url) {
        // Album ID is in the query params, base `cleanUrl` strips those away.
        return super.cleanUrl(url) + url.search;
      }
      is404Page(document_) {
        return qsMaybe('body > input#returnUrl', document_) !== null;
      }
    }

    class MetalArchivesProvider extends CoverArtProvider {
      supportedDomains = ['metal-archives.com'];
      favicon = 'https://www.metal-archives.com/favicon.ico';
      name = 'Metal Archives';
      urlRegex = /albums\/([^/]+\/[^/]+(?:\/\d+)?)/;
      async findImages(url) {
        // We can actually figure out the cover image URL from the release ID
        // but explicitly requesting the page helps to identify dead links.
        const responseContent = await this.fetchPage(url);

        // Check for "redirects" when the release ID is invalid but an album with
        // the same name exists. These could be removed variants, perhaps.
        if (/'Release ID "\d+" not found/.test(responseContent)) {
          throw new Error('Release ID not found');
        }
        const responseDocument = parseDOM(responseContent, url.href);
        const imageAnchor = qs('#cover', responseDocument);
        return [{
          url: new URL(imageAnchor.href),
          // Assume front
          types: [ArtworkTypeIDs.Front]
        }];
      }
    }

    // Monstercat releases have multiple options for cover art:
    // https://www.monstercat.com/release/{release_id}/cover
    //      -> Redirects to Google storage, seems like the original?
    // https://cdx.monstercat.com/?encoding=...&url={above_url}&width=...
    //      -> For some parameters, redirects to URL above.
    //      -> For other parameters, seems to redirect to a cached copy of transcoded/resized image.
    //
    // In some cases, e.g. https://www.monstercat.com/release/MCEP270, the second
    // URL provides a higher resolution image. However, the images in both URLs are
    // of quite poor quality, while the image on Bandcamp is better.

    class MonstercatProvider extends CoverArtProvider {
      supportedDomains = ['monstercat.com', 'player.monstercat.app'];
      favicon = 'https://www.monstercat.com/favicon.ico';
      name = 'Monstercat';
      urlRegex = /release\/([^/]+)/;
      async findImages(url) {
        const releaseId = this.extractId(url);
        assertDefined(releaseId);

        // We'll return the image through URL rewriting, but we'll first fetch
        // the page to ensure the release exists and doesn't redirect.
        // player.monstercat.app loads data dynamically, need to check the API
        // instead.
        const checkUrl = url.host === 'player.monstercat.app' ? new URL(`https://player.monstercat.app/api/catalog/release/${releaseId}`) : url;
        await this.fetchPage(checkUrl);
        return [{
          // We'll let the fetcher follow the redirect
          url: new URL(`https://www.monstercat.com/release/${releaseId}/cover`),
          types: [ArtworkTypeIDs.Front]
        }];
      }
    }

    class MusicBrainzProvider extends CoverArtProvider {
      supportedDomains = ['musicbrainz.org', 'beta.musicbrainz.org'];
      favicon = 'https://musicbrainz.org/static/images/favicons/favicon-32x32.png';
      allowButtons = false;
      name = 'MusicBrainz';
      urlRegex = /release\/([a-f\d-]+)/;
      async findImages(url) {
        const mbid = this.extractId(url);
        assertDefined(mbid);
        // Delegate to Archive.org provider to prevent useless redirects.
        return new ArchiveProvider().findImagesCAA(`mbid-${mbid}`);
      }
    }

    // Mostly identical to MB provider, but a different domain and name.
    class CoverArtArchiveProvider extends MusicBrainzProvider {
      supportedDomains = ['coverartarchive.org'];
      favicon = 'https://coverartarchive.org/favicon.png';
      name = 'Cover Art Archive';
      urlRegex = /release\/([a-f\d-]+)\/?$/; // Don't match direct image URLs!
    }

    class MusicCircleProvider extends CoverArtProvider {
      supportedDomains = ['musiccircle.co.in'];
      favicon = 'https://musiccircle.co.in/cdn/shop/files/musiccircle_siteicon_b3ee4fab-31d5-4ff6-aa1d-9a88c84ffaf0.png';
      name = 'MusicCircle';
      urlRegex = /products\/([a-zA-Z\d-]+)/;
      async findImages(url) {
        const responseDocument = parseDOM(await this.fetchPage(url), url.href);

        // .productView-images-wrapper to avoid noscript part.
        // .productView-thumbnail-link selects <div>s that wrap the images in the gallery.
        // These have the image URL as a data attribute; as not all <img> elements have their src set due to lazy loading.
        const imageDivs = qsa('.productView-images-wrapper .productView-thumbnail-link', responseDocument);
        return filterNonNull(imageDivs.map((div, index) => {
          let imageUrl = div.dataset['image'];

          /* istanbul ignore next: Defensive, shouldn't happen */
          if (!imageUrl) {
            LOGGER.error(`Could not extract URL for image at index ${index}`);
            return null;
          }

          /* istanbul ignore else: Defensive, shouldn't happen */
          if (imageUrl.startsWith('//')) {
            imageUrl = `https:${imageUrl}`;
          }
          return {
            url: new URL(imageUrl)
          };
        }));
      }
    }

    class MusikSammlerProvider extends CoverArtProvider {
      supportedDomains = ['musik-sammler.de'];
      name = 'Musik-Sammler';
      favicon = 'https://www.musik-sammler.de/favicon.ico';
      urlRegex = /release\/(?:.*-)?(\d+)(?:\/|$)/;
      async findImages(url) {
        const page = parseDOM(await this.fetchPage(url), url.href);
        const coverElements = qsa('#imageGallery > li', page);
        return coverElements.map(coverLi => {
          const coverSource = coverLi.dataset['src'];
          assertDefined(coverSource, 'Musik-Sammler image without source?');
          return {
            url: new URL(coverSource, 'https://www.musik-sammler.de/')
          };
        });
      }
    }

    const ERROR_404_QUERY = '.n-for404';
    const COVER_IMG_QUERY = '.cover > img.j-img';
    class NetEaseProvider extends CoverArtProvider {
      supportedDomains = ['music.163.com'];
      name = 'NetEase';
      favicon = 'https://s1.music.126.net/style/favicon.ico';
      urlRegex = /\/album\?id=(\d+)/;
      cleanUrl(url) {
        // Album ID is in the query params, base `cleanUrl` strips those away.
        // Could also be part of the hash, so we'll just return the entire URL.
        return url.href;
      }
      async findImages(url) {
        // There's an API at https://music.163.com/api/album/${releaseId}, however,
        // it requires a cookie to be set to access. To set this cookie, we'd
        // need to access one of the NetEase pages, so we may as well just
        // load the release page and extract the image from the HTML.
        const releaseId = this.extractId(url);
        // The hash-based URL loads the cover data dynamically, the normal URL
        // already has the necessary information available.
        const staticUrl = new URL(`https://music.163.com/album?id=${releaseId}`);
        const responseDocument = parseDOM(await this.fetchPage(staticUrl), url.href);

        // Returns HTTP 200 on 404 errors. :facepalm:
        if (qsMaybe(ERROR_404_QUERY, responseDocument) !== null) {
          throw new Error('NetEase release does not exist');
        }
        const imageElement = qs(COVER_IMG_QUERY, responseDocument);
        const coverUrl = imageElement.dataset['src'];
        assertDefined(coverUrl, 'No image found in NetEase release');
        return [{
          url: new URL(coverUrl),
          types: [ArtworkTypeIDs.Front]
        }];
      }
    }

    // Incomplete, only what we need

    class QobuzProvider extends CoverArtProvider {
      supportedDomains = ['qobuz.com', 'open.qobuz.com'];
      favicon = 'https://www.qobuz.com/favicon.ico';
      name = 'Qobuz';
      // Splitting these regexps up for each domain. www.qobuz.com includes the album
      // title in the URL, open.qobuz.com does not. Although we could make the album
      // title part optional and match both domains with the same regexp, this could
      // lead to issues with URLs like this:
      // https://open.qobuz.com/album/1234567890/related
      // Not sure if such URLs would ever occur, but using a single regexp could
      // lead to `related` being matched as the ID and the actual ID as the title.
      urlRegex = [/open\.qobuz\.com\/(?:.+?\/)?album\/([A-Za-z\d]+)(?:\/|$)/, /album\/[^/]+\/([A-Za-z\d]+)(?:\/|$)/];

      // Assuming this doesn't change often. If it does, we might have to extract it
      // from the JS code loaded on open.qobuz.com, but for simplicity's sake, let's
      // just use a constant app ID first.
      // eslint-disable-next-line @typescript-eslint/class-literal-property-style -- Static getter instead of property so that we can spy on it in the tests.
      static get QOBUZ_APP_ID() {
        return '712109809';
      }

      // Status codes returned by API for which we should fall back on URL rewriting
      static apiFallbackStatusCodes = [403, 404];
      static idToCoverUrl(id) {
        const d1 = id.slice(-2);
        const d2 = id.slice(-4, -2);
        // Is this always .jpg?
        const imageUrl = `https://static.qobuz.com/images/covers/${d1}/${d2}/${id}_org.jpg`;
        return new URL(imageUrl);
      }
      static async getMetadata(id) {
        const response = await request.get(`https://www.qobuz.com/api.json/0.2/album/get?album_id=${id}&offset=0&limit=20`, {
          headers: {
            'x-app-id': QobuzProvider.QOBUZ_APP_ID
          }
        });
        const metadata = safeParseJSON(response.text, 'Invalid response from Qobuz API');
        assert(metadata.id.toString() === id, `Qobuz returned wrong release: Requested ${id}, got ${metadata.id}`);
        return metadata;
      }
      static extractGoodies(goodies) {
        return goodies.filter(goodie => !!goodie.original_url).map(goodie => {
          // Livret Numérique = Digital Booklet
          const isBooklet = goodie.name.toLowerCase() === 'livret numérique';
          return {
            url: new URL(goodie.original_url),
            types: isBooklet ? [ArtworkTypeIDs.Booklet] : [],
            comment: isBooklet ? 'Qobuz booklet' : goodie.name
          };
        });
      }
      async findImages(url) {
        const id = this.extractId(url);
        assertHasValue(id);
        let metadata;
        try {
          metadata = await QobuzProvider.getMetadata(id);
        } catch (error) {
          // We could use the URL rewriting technique to still get the cover,
          // but if we do that, we'd have to swallow this error. It's better
          // to just throw here, IMO, so we could fix any error.
          if (error instanceof HTTPResponseError && error.statusCode == 400) {
            // Bad request, likely invalid app ID.
            // Log the original error silently to the console, and throw
            // a more user friendly one for displaying in the UI
            console.error(error);
            throw new Error('Bad request to Qobuz API, app ID invalid?');
          }

          // istanbul ignore else: Difficult to cover
          if (error instanceof HTTPResponseError && QobuzProvider.apiFallbackStatusCodes.includes(error.statusCode)) {
            // Qobuz API may occasionally throw a 404 for releases which
            // actually exist. Fall back to URL rewriting for these.
            LOGGER.warn(`Qobuz API returned ${error.statusCode}, falling back on URL rewriting. Booklets may be missed.`);
            return [{
              url: QobuzProvider.idToCoverUrl(id),
              types: [ArtworkTypeIDs.Front]
            }];
          }

          // istanbul ignore next: Difficult to cover
          throw error;
        }
        const goodies = QobuzProvider.extractGoodies(metadata.goodies ?? []);
        const coverUrl = metadata.image.large.replace(/_\d+\.([a-zA-Z\d]+)$/, '_org.$1');
        return [{
          url: new URL(coverUrl),
          types: [ArtworkTypeIDs.Front]
        }, ...goodies];
      }
    }

    // The meta property in the HTML <head> provides a 1200px image. Full-resolution
    // images can only be accessed on `/buy` pages and require submitting a Captcha.
    class RateYourMusicProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['rateyourmusic.com'];
      favicon = 'https://e.snmc.io/2.5/img/sonemic.png';
      name = 'RateYourMusic';
      // Include release type in the ID to make sure it doesn't redirect a single
      // to an album and vice versa, and also to simplify the URL transformation
      // below. Release type can be "single", "album", "ep", "musicvideo", etc.
      urlRegex = /\/release\/(\w+(?:\/[^/]+){2})(?:\/|$)/;
      async findImages(url) {
        const releaseId = this.extractId(url);
        assertHasValue(releaseId);
        const coverArtUrl = `https://rateyourmusic.com/release/${releaseId}/coverart/`;
        LOGGER.warn(`Fetched RateYourMusic images are limited to 1200px. Better quality images can be accessed at ${coverArtUrl} but require solving a captcha.`);
        return super.findImages(url);
      }
    }

    // There's an API, but it requires an API key.
    class RockipediaProvider extends CoverArtProvider {
      supportedDomains = ['rockipedia.no'];
      favicon = 'https://www.rockipedia.no/wp-content/themes/rockipedia/img/favicon.ico';
      name = 'Rockipedia';
      urlRegex = /utgivelser\/.+?-(\d+)/;
      async findImages(url) {
        const id = this.extractId(url);
        assertDefined(id);
        const imageBrowserUrl = new URL(`https://www.rockipedia.no/?imagebrowser=true&t=album&id=${id}`);
        const imageBrowserDocument = parseDOM(await this.fetchPage(imageBrowserUrl), url.href);

        // No failure case, even for wrong IDs it still returns an empty gallery.

        const coverElements = qsa('li.royalSlide', imageBrowserDocument);
        return filterNonNull(coverElements.map(coverElement => {
          const coverUrl = coverElement.dataset['src'];
          // istanbul ignore if: Should not happen
          if (!coverUrl) {
            LOGGER.warn(`Could not extract a cover for Rockipedia release ${url}: Unexpected null src`);
            return null;
          }
          return {
            url: new URL(coverUrl)
            // No types. Sometimes there's a caption "Omslagsfoto", which
            // translates to "cover photo", but I don't think that necessarily
            // means "front cover". See e.g. https://www.rockipedia.no/utgivelser/good_man_good_girl__(radio_edit)-25786/,
            // that's a picture of the medium.
          };
        }));
      }
    }

    // Incomplete, only what we need.

    const SC_CLIENT_ID_REGEX = /client_id\s*:\s*"([a-zA-Z\d]{32})"/;
    const SC_CLIENT_ID_CACHE_KEY = 'ROpdebee_ECAU_SC_ID';
    const SC_HOMEPAGE = 'https://soundcloud.com/';
    const SC_MAX_TRACK_BATCH_SIZE = 50; // Maximum number of track IDs that can be provided to the API.

    class SoundCloudProvider extends ProviderWithTrackImages {
      supportedDomains = ['soundcloud.com'];
      favicon = 'https://a-v2.sndcdn.com/assets/images/sc-icons/favicon-2cadd14bdb.ico';
      name = 'SoundCloud';
      // SoundCloud's URL scheme is a bit complicated, so instead of creating overly
      // complex regular expressions, we'll match URLs programmatically. However,
      // we still need to define this field, even though it'll never be used.
      urlRegex = [];
      static badArtistIDs = new Set(['you', 'discover', 'stream', 'upload', 'search']);
      static badSubpaths = new Set(['likes', 'followers', 'following', 'reposts', 'albums', 'tracks', 'popular-tracks', 'comments', 'sets', 'recommended']);
      static async loadClientID() {
        const pageResponse = await request.get(SC_HOMEPAGE);
        const pageDom = parseDOM(pageResponse.text, SC_HOMEPAGE);
        const scriptUrls = qsa('script', pageDom).map(script => script.src).filter(source => source.startsWith('https://a-v2.sndcdn.com/assets/'));
        collatedSort(scriptUrls);
        for (const scriptUrl of scriptUrls) {
          const contentResponse = await request.get(scriptUrl);
          const content = contentResponse.text;
          const clientId = SC_CLIENT_ID_REGEX.exec(content);
          if (clientId?.[1]) {
            return clientId[1];
          }
        }
        throw new Error('Could not extract SoundCloud Client ID');
      }
      static async getClientID() {
        const cachedID = localStorage.getItem(SC_CLIENT_ID_CACHE_KEY);
        if (cachedID) {
          return cachedID;
        }
        const newID = await this.loadClientID();
        localStorage.setItem(SC_CLIENT_ID_CACHE_KEY, newID);
        return newID;
      }
      static async refreshClientID() {
        const oldId = await this.getClientID();
        const newId = await this.loadClientID();
        assert(oldId !== newId, 'Attempted to refresh SoundCloud Client ID but retrieved the same one.');
        localStorage.setItem(SC_CLIENT_ID_CACHE_KEY, newId);
      }
      supportsUrl(url) {
        const [artistId, ...pathParts] = url.pathname.trim()
        // Remove leading slash
        .slice(1)
        // Remove trailing slash, if any
        .replace(/\/$/, '').split('/');
        return pathParts.length > 0 && !SoundCloudProvider.badArtistIDs.has(artistId) &&
        // artist/likes, artist/track/recommended, artist/sets, ...
        // but not artist/sets/setname!
        !SoundCloudProvider.badSubpaths.has(urlBasename(url));
      }
      extractId(url) {
        // We'll use the full path as the ID. This will allow us to distinguish
        // between sets and single tracks, artists, etc.
        // We should've filtered out all bad URLs already.
        // https://soundcloud.com/jonnypalding/sets/talk-21/s-Oeb9wlaKWyl
        // Not sure what the last path component means, but it's required to
        // open that set. Perhaps because it's private?
        return url.pathname.slice(1); // Remove leading slash
      }
      async findImages(url) {
        const pageContent = await this.fetchPage(url);
        const metadata = this.extractMetadataFromJS(pageContent)?.find(data => ['sound', 'playlist'].includes(data.hydratable));
        if (!metadata) {
          throw new Error('Could not extract metadata from SoundCloud page. The release may have been removed.');
        }
        if (metadata.hydratable === 'sound') {
          return this.extractCoverFromTrackMetadata(metadata);
        } else {
          assert(metadata.hydratable === 'playlist');
          return this.extractCoversFromSetMetadata(metadata);
        }
      }
      extractMetadataFromJS(pageContent) {
        const jsonData = />window\.__sc_hydration = (.+);<\/script>/.exec(pageContent)?.[1];
        /* istanbul ignore if: Shouldn't happen */
        if (!jsonData) return;
        return safeParseJSON(jsonData);
      }
      extractCoverFromTrackMetadata(metadata) {
        if (!metadata.data.artwork_url) {
          return [];
        }
        const covers = [{
          url: new URL(metadata.data.artwork_url),
          types: [ArtworkTypeIDs.Front]
        }];

        // Check for backdrop images. They may be filtered out later if undesired
        // (e.g., because `fetchOnlyFront` is set).
        const backdrops = this.extractVisuals(metadata.data);
        covers.push(...backdrops.map(backdropUrl => ({
          url: new URL(backdropUrl),
          types: [ArtworkTypeIDs.Other],
          comment: 'SoundCloud backdrop'
        })));
        return covers;
      }
      async extractCoversFromSetMetadata(metadata) {
        const covers = [];
        /* istanbul ignore else: Cannot find case */
        if (metadata.data.artwork_url) {
          covers.push({
            url: new URL(metadata.data.artwork_url),
            types: [ArtworkTypeIDs.Front]
          });
        }

        // Don't bother extracting track covers if they won't be used anyway
        if (await CONFIG.soundcloud.skipTrackImages) return covers;

        // SoundCloud page only contains data for the first 5 tracks at first,
        // we need to load the rest of the tracks.
        const tracks = await this.lazyLoadTracks(metadata.data.tracks);
        const trackCovers = filterNonNull(tracks.flatMap((track, trackNumber) => {
          const trackImages = [];
          if (!track.artwork_url) {
            LOGGER.warn(`Track #${trackNumber + 1} has no track image?`);
          } else {
            trackImages.push({
              url: track.artwork_url,
              trackNumber: (trackNumber + 1).toString()
            });
          }
          const visuals = this.extractVisuals(track);
          trackImages.push(...visuals.map(visualUrl => ({
            url: visualUrl,
            trackNumber: (trackNumber + 1).toString(),
            customCommentPrefix: ['SoundCloud backdrop for track', 'SoundCloud backdrop for tracks']
          })));
          return trackImages;
        }));
        const mergedTrackCovers = await this.mergeTrackImages(trackCovers, metadata.data.artwork_url, true);
        return [...covers, ...mergedTrackCovers];
      }
      async lazyLoadTracks(tracks) {
        const lazyTrackIDs = tracks.filter(track => track.artwork_url === undefined).map(track => track.id);
        if (lazyTrackIDs.length === 0) return tracks;
        let trackData;
        try {
          trackData = await this.getTrackData(lazyTrackIDs);
        } catch (error) {
          LOGGER.error('Failed to load SoundCloud track data, some track images may be missed', error);
          // We'll still return the tracks that we couldn't load, otherwise
          // the track indices will be wrong.
          return tracks;
        }
        const trackIdToLoadedTrack = new Map(trackData.map(track => [track.id, track]));

        // Need to take care to retain all tracks and retain their original
        // order, since the order is used to infer track numbers.
        return tracks.map(track => {
          // Was already loaded, no need in doing it again
          if (track.artwork_url !== undefined) return track;
          const loadedTrack = trackIdToLoadedTrack.get(track.id);
          if (!loadedTrack) {
            LOGGER.error(`Could not load track data for track ${track.id}, some track images may be missed`);
            return track;
          }
          return loadedTrack;
        });
      }
      async getTrackData(lazyTrackIDs) {
        LOGGER.info('Loading SoundCloud track data');
        const batches = splitChunks(lazyTrackIDs, SC_MAX_TRACK_BATCH_SIZE);
        const batchInfos = [];
        // For loop so that all API requests happen in sequence instead of potentially in parallel.
        for (const batch of batches) {
          batchInfos.push(await this.getTrackDataBatch(batch));
        }
        return batchInfos.flat();
      }
      async getTrackDataBatch(lazyTrackIDs, firstTry = true) {
        assert(lazyTrackIDs.length <= SC_MAX_TRACK_BATCH_SIZE, 'Too many tracks to process');
        LOGGER.debug('Loading batch of SoundCloud track data');
        const clientId = await SoundCloudProvider.getClientID();
        const parameters = new URLSearchParams({
          ids: lazyTrackIDs.join(','),
          client_id: clientId
        });
        let trackDataResponse;
        try {
          trackDataResponse = await request.get(`https://api-v2.soundcloud.com/tracks?${parameters}`);
        } catch (error) {
          if (!(firstTry && error instanceof HTTPResponseError && error.statusCode === 401)) {
            throw error;
          }
          LOGGER.debug('Attempting to refresh client ID');
          await SoundCloudProvider.refreshClientID();
          return this.getTrackDataBatch(lazyTrackIDs, false);
        }
        return safeParseJSON(trackDataResponse.text, 'Failed to parse SoundCloud API response');
      }
      extractVisuals(track) {
        return track.visuals?.visuals.map(visual => visual.visual_url) ?? [];
      }
    }

    class SpotifyProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['open.spotify.com'];
      favicon = 'https://open.spotifycdn.com/cdn/images/favicon32.8e66b099.png';
      name = 'Spotify';
      urlRegex = /\/album\/(\w+)/;
      is404Page(document_) {
        return qsMaybe('head > meta[property="og:title"]', document_) === null;
      }

      // Spotify messes with Open Graph tags based on User-Agent. See also https://community.metabrainz.org/t/551947/210
      fetchPage(url, options) {
        return super.fetchPage(url, {
          ...options,
          headers: {
            ...options?.headers,
            'User-Agent': ''
          }
        });
      }
    }

    // Extracted from listen.tidal.com JS. There seem to be at least 10 different
    // API keys, I guess they might depend on the user type and/or country?
    // Also not sure whether these may change often or not. If they do, we might
    // need to switch to extracting them from the JS.
    // However, seeing as this key has been present in their JS code for at least
    // 3 years already, I doubt this will stop working any time soon.
    // https://web.archive.org/web/20181015184006/https://listen.tidal.com/app.9dbb572e8121f8755b73.js
    const APP_ID = 'CzET4vdadNUFQ5JU';

    // Country list from https://xythium.github.io/tidal.html
    const COUNTRIES = ['NZ', 'US', 'CA', 'GB', 'NL', 'JP', 'IT', 'DE'];

    // Incomplete and not entirely correct, but good enough for our purposes.

    class TidalProvider extends CoverArtProvider {
      supportedDomains = ['tidal.com', 'listen.tidal.com', 'store.tidal.com'];
      favicon = 'https://listen.tidal.com/favicon.ico';
      name = 'Tidal';
      urlRegex = /\/album\/(\d+)/;
      countryCode = null;
      async getCountryCode() {
        if (!this.countryCode) {
          const response = await request.get('https://listen.tidal.com/v1/country/context?countryCode=WW&locale=en_US&deviceType=BROWSER', {
            headers: {
              'x-tidal-token': APP_ID
            }
          });
          const codeResponse = safeParseJSON(response.text, 'Invalid JSON response from Tidal API for country code');
          this.countryCode = codeResponse.countryCode;
        }
        assertHasValue(this.countryCode, 'Cannot determine Tidal country');
        return this.countryCode;
      }
      async getCoverUrlFromMetadata(albumId) {
        const metadata = await this.getMetadata(albumId);
        const albumMetadata = metadata.rows[0]?.modules?.[0]?.album;
        assertHasValue(albumMetadata, 'Tidal API returned no album, 404?');
        assert(albumMetadata.id.toString() === albumId, `Tidal returned wrong release: Requested ${albumId}, got ${albumMetadata.id}`);
        const coverId = albumMetadata.cover;
        assertHasValue(coverId, 'Could not find cover in Tidal metadata');
        return `https://resources.tidal.com/images/${coverId.replaceAll('-', '/')}/origin.jpg`;
      }
      async getMetadata(albumId) {
        const countryCode = await this.getCountryCode();
        // Not sure whether it's strictly necessary to ping, but let's impersonate
        // the browser as much as we can to avoid getting accidentally blocked.
        await request.get('https://listen.tidal.com/v1/ping');
        const countries = [countryCode];
        if (await CONFIG.tidal.checkAllCountries.get()) {
          countries.push(...COUNTRIES);
        }
        const response = await this.getMetadataFromCountries(albumId, countries);
        return safeParseJSON(response.text, 'Invalid response from Tidal API');
      }
      async getMetadataFromCountries(albumId, countries) {
        let lastError;
        for (const countryCode of countries) {
          const apiUrl = `https://listen.tidal.com/v1/pages/album?albumId=${albumId}&countryCode=${countryCode}&deviceType=BROWSER`;
          try {
            const response = await request.get(apiUrl, {
              headers: {
                'x-tidal-token': APP_ID
              },
              httpErrorMessages: {
                404: 'Tidal release does not exist or is not available in your country'
              }
            });
            return response;
          } catch (error) {
            lastError = error;
            LOGGER.warn(`Could not load Tidal album ${albumId} from ${countryCode} API`);
          }
        }
        throw lastError;
      }
      async findImages(url) {
        // Rewrite the URL to point to the main page
        // Both listen.tidal.com and store.tidal.com load metadata through an
        // API. Bare tidal.com returns the image in a <meta> property.
        const albumId = this.extractId(url);
        assertHasValue(albumId);
        const coverUrl = await this.getCoverUrlFromMetadata(albumId);
        return [{
          url: new URL(coverUrl),
          types: [ArtworkTypeIDs.Front]
        }];
      }
    }

    class TraxsourceProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['traxsource.com'];
      favicon = 'https://geo-static.traxsource.com/img/favicon-128x128.png';
      name = 'Traxsource';
      urlRegex = /title\/(\d+)/;
    }

    // Not full, only what we need

    // type, list of types, or type with additional information

    function mapPackagingType(packaging, caption) {
      if (!caption && packaging === 'Jacket') {
        // Assume jacket is front, back, and spine.
        return {
          type: [ArtworkTypeIDs.Front, ArtworkTypeIDs.Back, ArtworkTypeIDs.Spine],
          comment: ''
        };
      } else if (!caption) {
        // Slipcase, digipak, box is likely just front
        return {
          type: [ArtworkTypeIDs.Front],
          comment: packaging
        };
      }
      const types = new Set();
      const keywords = caption.split(/,|\s|and|&/i);
      const typeKeywordsToTypes = [['front', ArtworkTypeIDs.Front], ['back', ArtworkTypeIDs.Back], ['spine', ArtworkTypeIDs.Spine], ['side', ArtworkTypeIDs.Spine], ['top', ArtworkTypeIDs.Top], ['bottom', ArtworkTypeIDs.Bottom], ['interior', ArtworkTypeIDs.Tray], ['inside', ArtworkTypeIDs.Tray]];
      for (const [typeKeyword, type] of typeKeywordsToTypes) {
        if (keywords.some(kw => kw.toLowerCase() === typeKeyword)) {
          types.add(type);
        }
      }

      // Assuming if the front and back are included, the spine is as well.
      if (types.has(ArtworkTypeIDs.Front) && types.has(ArtworkTypeIDs.Back)) {
        types.add(ArtworkTypeIDs.Spine);
      }

      // Copy anything other than the type keywords to the comment
      const typeKeywords = new Set(typeKeywordsToTypes.map(([typeKeyword]) => typeKeyword));
      const otherKeywords = keywords.filter(kw => !typeKeywords.has(kw.toLowerCase()));

      // Also include packaging name in comment if it's not a jacket.
      if (packaging !== 'Jacket') otherKeywords.unshift(packaging);
      const comment = otherKeywords.join(' ').trim();
      return {
        type: types.size > 0 ? [...types] : [ArtworkTypeIDs.Other],
        comment
      };
    }
    function mapDiscType(mediumType, caption) {
      const commentParts = [];
      let type = ArtworkTypeIDs.Medium;
      const keywords = caption.split(/,|\s/).filter(Boolean);
      for (const keyword of keywords) {
        // As a regular expression because it might be surrounded in parentheses
        if (/reverse|back/i.test(keyword)) {
          type = ArtworkTypeIDs['Matrix/Runout'];
        } else if (!/front/i.test(keyword)) {
          // Don't include "front" for e.g. "Disc Front"
          commentParts.push(keyword);
        }
      }

      // If the comment starts with a sequence number or isn't just "Disc", add the medium type
      if (commentParts.length > 0 && /^\d+/.test(commentParts[0]) || mediumType !== 'Disc') {
        commentParts.unshift(mediumType);
      }
      return {
        type,
        comment: commentParts.join(' ')
      };
    }

    // Keys: First word of the VGMdb caption (mostly structured), lower-cased
    // Values: Either MappedArtwork or a callable taking the remainder of the caption and returning MappedArtwork
    const __CAPTION_TYPE_MAPPING = {
      front: ArtworkTypeIDs.Front,
      booklet: ArtworkTypeIDs.Booklet,
      jacket: mapPackagingType.bind(undefined, 'Jacket'),
      // DVD jacket
      disc: mapDiscType.bind(undefined, 'Disc'),
      cd: mapDiscType.bind(undefined, 'CD'),
      cassette: ArtworkTypeIDs.Medium,
      vinyl: ArtworkTypeIDs.Medium,
      dvd: mapDiscType.bind(undefined, 'DVD'),
      'blu-ray': mapDiscType.bind(undefined, 'Blu‐ray'),
      tray: ArtworkTypeIDs.Tray,
      back: ArtworkTypeIDs.Back,
      obi: ArtworkTypeIDs.Obi,
      box: mapPackagingType.bind(undefined, 'Box'),
      card: {
        type: ArtworkTypeIDs.Other,
        comment: 'Card'
      },
      sticker: ArtworkTypeIDs.Sticker,
      slipcase: mapPackagingType.bind(undefined, 'Slipcase'),
      digipack: mapPackagingType.bind(undefined, 'Digipak'),
      sleeve: mapPackagingType.bind(undefined, 'Sleeve'),
      insert: {
        type: ArtworkTypeIDs.Other,
        comment: 'Insert'
      },
      // Or poster?
      inside: ArtworkTypeIDs.Tray,
      case: mapPackagingType.bind(undefined, 'Case'),
      contents: ArtworkTypeIDs['Raw/Unedited']
    };
    function convertMappingReturnValue(returnValue) {
      if (Object.prototype.hasOwnProperty.call(returnValue, 'type') && Object.prototype.hasOwnProperty.call(returnValue, 'comment')) {
        const returnValueObject = returnValue;
        return {
          types: Array.isArray(returnValueObject.type) ? returnValueObject.type : [returnValueObject.type],
          comment: returnValueObject.comment
        };
      }
      let types = returnValue;
      /* istanbul ignore next: No mapper generates this currently */
      if (!Array.isArray(types)) {
        types = [types];
      }
      return {
        types,
        comment: ''
      };
    }
    const CAPTION_TYPE_MAPPING = {};
    // Convert all definitions to a single signature for easier processing later on
    for (const [key, value] of Object.entries(__CAPTION_TYPE_MAPPING)) {
      // Since value is a block-scoped const, the lambda will close over that
      // exact value. It wouldn't if it was a var, as `value` would in the end
      // only refer to the last value. Babel transpiles this correctly, so this
      // is safe.
      CAPTION_TYPE_MAPPING[key] = caption => {
        if (typeof value === 'function') {
          // Assume the function sets everything correctly, including the
          // comment
          return convertMappingReturnValue(value(caption));
        }
        const returnValueObject = convertMappingReturnValue(value);
        // Add remainder of the caption to the comment returned by the mapping
        if (returnValueObject.comment && caption) returnValueObject.comment += ` ${caption}`;
        // If there's a caption but no comment, set the comment to the caption
        else if (caption) returnValueObject.comment = caption;
        // Otherwise there's a comment set by the mapper but no caption => keep,
        // or neither a comment nor a caption => nothing needs to be done.

        return returnValueObject;
      };
    }
    const PLACEHOLDER_URL = '/db/img/album-nocover-medium.gif';
    const NSFW_PLACEHOLDER_URL = '/db/img/album-nsfw-medium.gif';
    function cleanupCaption(captionRest) {
      return captionRest
      // Remove parentheses, braces and brackets, but only if they wrap the
      // whole caption
      .replace(/^\((.+)\)$/, '$1').replace(/^\[(.+)]$/, '$1').replace(/^{(.+)}$/, '$1')
      // Remove leading dash or colon, possibly used to split type from comment
      .replace(/^[-–:]\s*/, '');
    }
    async function convertCaption(caption) {
      LOGGER.debug(`Found caption “${caption}”`);
      const [captionType, ...captionRestParts] = caption.trim().split(/(?=[^a-zA-Z\d-])/);
      const captionRest = cleanupCaption(captionRestParts.join('').trim());
      const mapper = CAPTION_TYPE_MAPPING[captionType.toLowerCase()];
      if (!mapper) {
        LOGGER.debug(`Could not map “${captionType}” to any known cover art types`);
        LOGGER.debug(`Setting cover art comment to “${caption}”`);
        return {
          comment: caption
        };
      }
      const mappedResult = mapper(captionRest);
      LOGGER.debug(`Mapped caption to types ${mappedResult.types} and comment “${mappedResult.comment}”`);
      if (mappedResult.comment !== '' && (await CONFIG.vgmdb.keepEntireComment.get())) {
        mappedResult.comment = caption;
      }
      return mappedResult;
    }
    async function convertCaptions(cover) {
      const url = new URL(cover.url);
      if (!cover.caption) {
        return {
          url
        };
      }
      return {
        url,
        ...(await convertCaption(cover.caption))
      };
    }
    class VGMdbProvider extends CoverArtProvider {
      supportedDomains = ['vgmdb.net'];
      favicon = 'https://vgmdb.net/favicon.ico';
      name = 'VGMdb';
      urlRegex = /\/album\/(\d+)(?:\/|$)/;
      async findImages(url) {
        const pageSource = await this.fetchPage(url);
        if (pageSource.includes('/db/img/banner-error.gif')) {
          throw new Error('VGMdb returned an error');
        }
        const pageDom = parseDOM(pageSource, url.href);

        // istanbul ignore else: Tests are not logged in
        if (qsMaybe('#navmember', pageDom) === null) {
          LOGGER.warn('Heads up! VGMdb requires you to be logged in to view all images. Some images may have been missed. If you have an account, please log in to VGMdb to fetch all images.');
        }
        const coverGallery = qsMaybe('#cover_gallery', pageDom);
        const galleryCovers = coverGallery ? await VGMdbProvider.extractCoversFromDOMGallery(coverGallery) : [];

        // Add the main cover if it's not in the gallery
        const mainCoverUrl = qsMaybe('#coverart', pageDom)?.style.backgroundImage.match(/url\(["']?(.+?)["']?\)/)?.[1];
        if (mainCoverUrl && mainCoverUrl !== PLACEHOLDER_URL && !galleryCovers.some(cover => urlBasename(cover.url) === urlBasename(mainCoverUrl))) {
          if (mainCoverUrl === NSFW_PLACEHOLDER_URL) {
            // FIXME: We should be able to work around this by sending a cookie.
            // I've tried, but for some reason either the cookie isn't being sent,
            // or VGMdb isn't accepting it.
            LOGGER.warn('Heads up! The main cover of this VGMdb release is marked as NSFW. The original image may have been skipped. Please adjust your VGMdb preferences to show NSFW images to enable fetching these.');
          } else {
            galleryCovers.unshift({
              url: new URL(mainCoverUrl, url.origin),
              types: [ArtworkTypeIDs.Front],
              comment: ''
            });
          }
        }
        return galleryCovers;
      }
      static extractCoversFromDOMGallery(coverGallery) {
        const coverElements = qsa('a[id*="thumb_"]', coverGallery);
        return Promise.all(coverElements.map(this.extractCoverFromAnchor.bind(this)));
      }
      static extractCoverFromAnchor(anchor) {
        return convertCaptions({
          url: anchor.href,
          caption: qs('.label', anchor).textContent
        });
      }
      async findImagesWithApi(url) {
        // Using the unofficial API at vgmdb.info
        const id = this.extractId(url);
        assertHasValue(id);
        const apiUrl = `https://vgmdb.info/album/${id}?format=json`;
        const apiResponse = await request.get(apiUrl);
        const metadata = safeParseJSON(apiResponse.text, 'Invalid JSON response from vgmdb.info API');
        assert(metadata.link === `album/${id}`, `VGMdb.info returned wrong release: Requested album/${id}, got ${metadata.link}`);
        return VGMdbProvider.extractImagesFromApiMetadata(metadata);
      }
      static extractImagesFromApiMetadata(metadata) {
        const covers = metadata.covers.map(cover => {
          return {
            url: cover.full,
            caption: cover.name
          };
        });
        if (metadata.picture_full && !covers.some(cover => cover.url === metadata.picture_full)) {
          // Assuming the main picture is the front cover
          covers.unshift({
            url: metadata.picture_full,
            caption: 'Front'
          });
        }
        return Promise.all(covers.map(cover => convertCaptions(cover)));
      }
    }

    class VKMusicProvider extends CoverArtProvider {
      supportedDomains = ['*.vk.com'];
      favicon = 'https://vk.com/images/icons/favicons/fav_logo_2x.ico';
      name = 'VK Music';
      urlRegex = [/music\/album\/-(\d+_\d+)/, /audio\?act=audio_playlist-(\d+_\d+)/];
      cleanUrl(url) {
        return url.host + url.pathname + url.search;
      }
      async findImages(url) {
        const page = parseDOM(await this.fetchPage(url), url.href);
        // AudioPlaylistSnippet: Browser site; audioPlaylist: mobile site.
        const coverElement = qs('.AudioPlaylistSnippet__cover, .audioPlaylist__cover', page);
        const coverUrl = coverElement.getAttribute('style')?.match(/background-image:\s*url\('(.+)'\);/)?.[1];
        assertHasValue(coverUrl, 'Could not extract cover URL');
        return [{
          url: new URL(coverUrl, url),
          types: [ArtworkTypeIDs.Front]
        }];
      }
    }

    class YandexMusicProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['music.yandex.com', 'music.yandex.ru', 'music.yandex.by', 'music.yandex.uz', 'music.yandex.kz' // music.yandex.com.tr doesn't exist.
      ];
      favicon = 'https://music.yandex.com/favicon32.png';
      name = 'Yandex Music';
      urlRegex = /album\/(\d+)/;
    }

    class YoutubeProvider extends HeadMetaPropertyProvider {
      supportedDomains = ['youtube.com'];
      favicon = 'https://www.youtube.com/s/desktop/e4d15d2c/img/favicon_144x144.png';
      name = 'YouTube';
      urlRegex = /watch\?v=(\w+)/;
      cleanUrl(url) {
        return super.cleanUrl(url) + url.search;
      }
      is404Page(document_) {
        return document_.body.innerHTML.includes("This video isn't available anymore");
      }
      fetchPage(url, options) {
        // Override to add a language header, otherwise the 404 check will break depending on countries.
        return super.fetchPage(url, {
          ...options,
          headers: {
            ...options?.headers,
            'Accept-Language': 'en-GB,en;q=0.5'
          }
        });
      }
    }

    // Regular expression to parse page parameters and data from page source.
    const YOUTUBE_MUSIC_DATA_REGEXP = /initialData\.push\({path: '\\\/browse', params: JSON\.parse\('(.+?)'\), data: '(.+?)'}\);/;
    class YoutubeMusicProvider extends CoverArtProvider {
      supportedDomains = ['music.youtube.com'];
      favicon = 'https://music.youtube.com/img/favicon_144.png';
      name = 'YouTube Music';
      // /browse/ URLs redirect to /playlist?list= URLs, but with different IDs,
      // so we need to support both of them.
      // However, not every /playlist?list= URL is a valid release, some are just
      // playlist.
      // The redirect seems to be implemented in JS, and not server-side, so we
      // do not need to change the `isSafeRedirect` function.
      urlRegex = /\/(?:playlist\?list=|browse\/|watch\?v=)(\w+)/;
      cleanUrl(url) {
        // Album ID is sometimes in the query params, base `cleanUrl` strips those away.
        return super.cleanUrl(url) + url.search;
      }
      async findImages(url) {
        if (url.pathname === '/watch') {
          // Dispatch to the main YouTube page for the video.
          const ytUrl = new URL(url.toString());
          ytUrl.host = 'www.youtube.com';
          return new YoutubeProvider().findImages(ytUrl);
        }
        const responseDocument = await this.fetchPage(url);
        const pageInfo = this.extractPageInfo(responseDocument);
        this.checkAlbumPage(pageInfo);
        return this.extractImages(pageInfo);
      }
      extractPageInfo(document_) {
        const documentMatch = YOUTUBE_MUSIC_DATA_REGEXP.exec(document_);
        assertHasValue(documentMatch, 'Failed to extract page information, non-existent release?');
        const [stringParameters, stringData] = documentMatch.slice(1).map(string_ => this.unescapeJson(string_));
        return {
          parameters: safeParseJSON(stringParameters, 'Failed to parse `params` JSON data'),
          data: safeParseJSON(stringData, 'Failed to parse `data` JSON data')
        };
      }

      /**
       * Unescape JSON data embedded in YouTube Music source pages.
       *
       * JSON data is escaped with hexadecimal escapes, e.g., \x22 for '{'. This
       * function unescapes it to a string readable by the JSON parser.
       */
      unescapeJson(string_) {
        // Transform hex escapes to Unicode escapes. These can be parsed by the JSON parser,
        // which we'll use to parse the entire string.
        // See https://stackoverflow.com/a/4209128
        const unicodeEscaped = string_.replaceAll('\\x', '\\u00');
        const stringified = `"${unicodeEscaped}"`;
        return safeParseJSON(stringified, 'Could not decode YT Music JSON data');
      }

      /**
       * Check if the YT Music page is indeed an album, and raise an error otherwise.
       */
      checkAlbumPage(pageInfo) {
        const config = safeParseJSON(pageInfo.parameters.browseEndpointContextSupportedConfigs);
        const pageType = config.browseEndpointContextMusicConfig.pageType;
        const pageTypeReadable = /_([A-Z]+)$/.exec(pageType)?.[1]?.toLowerCase() ?? /* istanbul ignore next: Should not happen */pageType;
        assert(pageType === 'MUSIC_PAGE_TYPE_ALBUM', `Expected an album, got ${pageTypeReadable} instead`);
      }
      extractImages(pageInfo) {
        assert(pageInfo.data.background !== undefined, 'Failed to extract page information, non-existent release?');
        const thumbnails = pageInfo.data.background.musicThumbnailRenderer.thumbnail.thumbnails;
        const thumbnailUrl = thumbnails.at(-1).url;
        return [{
          url: new URL(thumbnailUrl),
          types: [ArtworkTypeIDs.Front]
        }];
      }
    }

    const PROVIDER_DISPATCH = new DispatchMap();
    function addProvider(provider) {
      for (const domain of provider.supportedDomains) {
        PROVIDER_DISPATCH.set(domain, provider);
      }
    }
    addProvider(new AllMusicProvider());
    addProvider(new AmazonProvider());
    addProvider(new AmazonMusicProvider());
    addProvider(new AppleMusicProvider());
    addProvider(new ArchiveProvider());
    addProvider(new AudiomackProvider());
    addProvider(new BandcampProvider());
    addProvider(new BeatportProvider());
    addProvider(new BoothProvider());
    addProvider(new BugsProvider());
    addProvider(new CoverArtArchiveProvider());
    addProvider(new DeezerProvider());
    addProvider(new DiscogsProvider());
    addProvider(new FreeMusicArchiveProvider());
    addProvider(new JamendoProvider());
    addProvider(new JunoDownloadProvider());
    addProvider(new MelonProvider());
    addProvider(new MetalArchivesProvider());
    addProvider(new MonstercatProvider());
    addProvider(new MusicBrainzProvider());
    addProvider(new MusicCircleProvider());
    addProvider(new MusikSammlerProvider());
    addProvider(new NetEaseProvider());
    addProvider(new QobuzProvider());
    addProvider(new RateYourMusicProvider());
    addProvider(new RockipediaProvider());
    addProvider(new SevenDigitalProvider());
    addProvider(new SoundCloudProvider());
    addProvider(new SpotifyProvider());
    addProvider(new TidalProvider());
    addProvider(new TraxsourceProvider());
    addProvider(new VGMdbProvider());
    addProvider(new VKMusicProvider());
    addProvider(new YandexMusicProvider());
    addProvider(new YoutubeMusicProvider());
    addProvider(new YoutubeProvider());
    function extractDomain(url) {
      return url.hostname.replace(/^www\./, '');
    }
    function getProvider(url) {
      const provider = getProviderByDomain(url);
      return provider?.supportsUrl(url) ? provider : undefined;
    }
    function getProviderByDomain(url) {
      return PROVIDER_DISPATCH.get(extractDomain(url));
    }

    const HarmonySeeder = {
      supportedDomains: ['harmony.pulsewidth.org.uk', 'harmony.mybrainz.dev'],
      supportedRegexes: [/\/release\/actions.*release_mbid=([a-f\d-]{36})/],
      insertSeedLinks() {
        const originUrl = new URL(document.location.href);

        // Extract the MBID from the URL parameters
        const mbid = originUrl.searchParams.get('release_mbid');
        if (!mbid) {
          LOGGER.error('Release MBID not found in URL.');
          return;
        }
        addDimensionsToCovers();

        // Use a cached link as the origin instead of the page URL itself,
        // so that we link to the state at the time the image was submitted.
        if (!originUrl.searchParams.has('ts')) {
          // It is safe to use the current time if we don't have a permalink already.
          const cacheTimestamp = Math.floor(Date.now() / 1000);
          originUrl.searchParams.set('ts', cacheTimestamp.toString());
        }
        addSeedLinksToCovers(mbid, originUrl.href);
      }
    };

    /** Mapping of Harmony provider names to provider release URLs. */
    let providerReleaseUrlMap;
    function addSeedLinksToCovers(mbid, origin) {
      // Find cover image elements on the page
      const covers = qsa('figure.cover-image');
      if (covers.length === 0) {
        LOGGER.warn('No cover images found on the page.');
        return;
      }

      // Populate mapping with provider names from data attributes and release URLs.
      providerReleaseUrlMap = Object.fromEntries(qsa('ul.provider-list > li').map(li => [li.dataset['provider'], qs('a.provider-id', li).href]));
      for (const coverElement of covers) {
        addSeedLinkToCover(coverElement, mbid, origin);
      }
    }
    function addDimensionsToCovers() {
      const covers = qsa('figure.cover-image');
      for (const fig of covers) {
        addDimensions(fig).catch(logFailure('Failed to insert image information'));
      }
    }
    function addSeedLinkToCover(coverElement, mbid, origin) {
      let coverUrl = qs('img', coverElement).src;

      // Prefer seeding the release URL over the image URL for supported providers.
      const providerName = coverElement.dataset['provider'];
      if (providerName) {
        const releaseUrl = providerReleaseUrlMap[providerName];
        if (releaseUrl && getProvider(new URL(releaseUrl))) {
          coverUrl = releaseUrl;
        }
      }
      const parameters = new SeedParameters([{
        url: new URL(coverUrl)
      }], origin);
      const seedUrl = parameters.createSeedURL(mbid);
      const seedLink = h("a", {
        className: "label",
        href: seedUrl
      }, "+ Add Cover Art");

      // Append the link to the cover container
      qs('figcaption', coverElement).insertAdjacentElement('beforeend', seedLink);
    }
    async function addDimensions(fig) {
      const imageUrl = qs('img', fig).src;
      const dimSpan = h("span", {
        className: "label"
      }, "loading…");
      qs('figcaption', fig).insertAdjacentElement('beforeend', dimSpan);
      const imageInfo = await getImageInfo(imageUrl);
      const infoStringParts = [imageInfo.dimensions ? `${imageInfo.dimensions.width}×${imageInfo.dimensions.height}` : '', imageInfo.size !== undefined ? formatFileSize(imageInfo.size) : '', imageInfo.fileType];
      const infoString = infoStringParts.filter(Boolean).join(', ');
      if (infoString) {
        dimSpan.textContent = infoString;
      } else {
        dimSpan.remove();
      }
    }

    function seederSupportsURL(seeder, url) {
      return seeder.supportedDomains.includes(url.hostname.replace(/^www\./, '')) && seeder.supportedRegexes.some(rgx => rgx.test(url.href));
    }
    const SEEDER_DISPATCH_MAP = new Map();
    function registerSeeder(seeder) {
      for (const domain of seeder.supportedDomains) {
        if (!SEEDER_DISPATCH_MAP.has(domain)) {
          SEEDER_DISPATCH_MAP.set(domain, []);
        }
        SEEDER_DISPATCH_MAP.get(domain).push(seeder);
      }
    }
    function seederFactory(url) {
      return SEEDER_DISPATCH_MAP.get(url.hostname.replace(/^www\./, ''))?.find(seeder => seederSupportsURL(seeder, url));
    }

    function insertStylesheet(css, elementId) {
      elementId ??= `ROpdebee_${USERSCRIPT_ID}_css`;

      // Skip if already inserted by other script
      if (qsMaybe(`style#${elementId}`) !== null) return;
      const cssElement = h("style", {
        id: elementId
      }, css);
      document.head.insertAdjacentElement('beforeend', cssElement);
    }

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

    const requests = new MusicBrainzRequests();
    async function getURLsForRelease(releaseId, options) {
      const {
        excludeEnded,
        excludeDuplicates
      } = options ?? {};
      const endpoint = `https://musicbrainz.org/ws/2/release/${releaseId}?inc=url-rels&fmt=json`;
      let {
        relations: urlARs = []
      } = await requests.getJSON(endpoint);
      if (excludeEnded) {
        urlARs = urlARs.filter(ar => !ar.ended);
      }
      let urls = urlARs.map(ar => ar.url.resource);
      if (excludeDuplicates) {
        urls = [...new Set(urls)];
      }
      return urls.flatMap(url => {
        try {
          return [new URL(url)];
        } catch /* istanbul ignore next: Likely won't happen */{
          // Bad URL
          console.warn(`Found malformed URL linked to release: ${url}`);
          return [];
        }
      });
    }
    async function getReleaseIDsForURL(url) {
      const endpoint = `https://musicbrainz.org/ws/2/url?resource=${encodeURIComponent(url)}&inc=release-rels&fmt=json`;
      const {
        relations = []
      } = await requests.getJSON(endpoint, {});
      return relations.map(relationship => relationship.release.id);
    }

    function getSidebarURLs() {
      const urls = [];
      for (const link of document.querySelectorAll('#sidebar ul.external_links a[href]')) {
        try {
          urls.push(new URL(link.href));
        } catch {
          // Ignore malformed links in the sidebar.
        }
      }
      return urls;
    }
    async function renderReleaseProviderLinks(releaseId, render) {
      const seen = new Set();
      const collect = urls => {
        const links = [];
        for (const url of urls) {
          if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;

          // MusicBrainz renders some URLs without a scheme in the sidebar.
          const key = url.href.replace(/^https?:/, '');
          if (seen.has(key)) continue;
          const provider = getProvider(url);
          if (!provider?.allowButtons) continue;
          seen.add(key);
          links.push({
            url,
            provider
          });
        }
        return links;
      };
      const apiURLs = getURLsForRelease(releaseId, {
        excludeEnded: true,
        excludeDuplicates: true
      });
      const sidebarButtons = Promise.resolve().then(() => render(collect(getSidebarURLs())));
      const [, attachedURLs] = await Promise.all([sidebarButtons, apiURLs]);
      await render(collect(attachedURLs));
    }

    function createProviderIcon(provider) {
      const icon = h("img", {
        alt: provider.name
      });
      void Promise.resolve().then(() => provider.favicon).then(favicon => icon.setAttribute('src', favicon)).catch(error => LOGGER.warn(`Failed to load the ${provider.name} icon`, error));
      return icon;
    }

    var css$2 = "@keyframes ROpdebee_provider_loading_spin{to{transform:rotate(360deg)}}.ROpdebee_provider_loading{float:left;margin:4px 7px 0 0;width:1.25rem;height:1.25rem;box-sizing:border-box;border:2px solid currentColor;border-right-color:rgba(0,0,0,0);border-radius:50%;animation:ROpdebee_provider_loading_spin .8s linear infinite}@media(prefers-reduced-motion: reduce){.ROpdebee_provider_loading{animation:none}}";

    const MusicBrainzSeeder = {
      supportedDomains: ['musicbrainz.org', 'beta.musicbrainz.org'],
      supportedRegexes: [/release\/[a-f\d-]{36}\/cover-art/],
      async insertSeedLinks() {
        const buttonRow = document.querySelector('#content > .buttons');
        const addCoverArtButton = buttonRow?.querySelector(':scope > a[href$="/add-cover-art"]');
        if (!buttonRow || !addCoverArtButton) return;
        const mbid = /musicbrainz\.org\/release\/([a-f\d-]+)\//.exec(window.location.href)?.[1];
        assertHasValue(mbid);
        insertStylesheet(css$2);
        const loadingIndicator = h("span", {
          className: "ROpdebee_provider_loading",
          role: "progressbar",
          "aria-label": "Looking up cover art providers"
        });
        addCoverArtButton.after(loadingIndicator);
        try {
          await renderReleaseProviderLinks(mbid, links => {
            if (links.length === 0) return;
            const buttons = links.map(({
              url,
              provider
            }) => {
              const seedUrl = new SeedParameters([{
                url
              }]).createSeedURL(mbid, window.location.host);
              return h("a", {
                title: url.href,
                href: seedUrl
              }, createProviderIcon(provider), h("span", null, `Import from ${provider.name}`));
            });
            buttonRow.append(...buttons);
            if (loadingIndicator.parentElement === buttonRow) buttonRow.append(loadingIndicator);
          });
        } finally {
          loadingIndicator.remove();
        }
      }
    };

    // VGMdb seeder to enqueue images that are only displayed for logged in users.
    // The VGMdb provider cannot extract those, so the user needs to manually navigate
    // to the release and seed the private images from there.
    const VGMdbSeeder = {
      supportedDomains: ['vgmdb.net'],
      supportedRegexes: [/\/album\/(\d+)(?:\/|#|\?|$)/],
      async insertSeedLinks() {
        if (!isLoggedIn()) {
          return;
        }
        const coverHeading = qsMaybe('#covernav')?.parentElement;
        if (!coverHeading) {
          LOGGER.info('No covers in release, not inserting seeding menu');
          return;
        }
        const releaseIdsProm = getMBReleases();
        const coversProm = extractCovers();

        // Load in parallel
        try {
          const [releaseIds, covers] = await Promise.all([releaseIdsProm, coversProm]);
          insertSeedButtons(coverHeading, releaseIds, covers);
        } catch (error) {
          LOGGER.error('Failed to insert seed links', error);
        }
      }
    };
    function isLoggedIn() {
      return qsMaybe('#navmember') !== null;
    }
    function getMBReleases() {
      // Account for possibility that we're on HTTP, remove any query params
      // or hash.
      const releaseUrl = `https://vgmdb.net${document.location.pathname}`;
      return getReleaseIDsForURL(releaseUrl);
    }
    async function extractCovers() {
      const covers = await VGMdbProvider.extractCoversFromDOMGallery(qs('#cover_gallery'));

      // Split the extracted covers into public and private, to provide the option
      // to seed only private covers.
      const publicCovers = await new VGMdbProvider().findImagesWithApi(new URL(document.location.href));
      const publicCoverURLs = new Set(publicCovers.map(cover => cover.url.href));
      const result = {
        allCovers: covers,
        privateCovers: covers.filter(cover => !publicCoverURLs.has(cover.url.href))
      };
      return result;
    }
    function insertSeedButtons(coverHeading, releaseIds, covers) {
      const seedParametersPrivate = new SeedParameters(covers.privateCovers, document.location.href);
      const seedParametersAll = new SeedParameters(covers.allCovers, document.location.href);
      const releaseIdToAnchors = new Map(releaseIds.map(releaseId => {
        const a = h("a", {
          href: seedParametersPrivate.createSeedURL(releaseId),
          target: "_blank",
          rel: "noopener noreferrer",
          style: {
            display: 'block'
          }
        }, `Seed covers to ${releaseId.split('-')[0]}`);
        return [releaseId, a];
      }));
      const anchors = [...releaseIdToAnchors.values()];
      const inclPublicCheckbox = h("input", {
        type: "checkbox",
        id: "ROpdebee_incl_public_checkbox",
        onChange: event_ => {
          for (const [releaseId, a] of releaseIdToAnchors.entries()) {
            const seedParameters = event_.currentTarget.checked ? seedParametersAll : seedParametersPrivate;
            a.href = seedParameters.createSeedURL(releaseId);
          }
        }
      });
      const inclPublicLabel = h("label", {
        htmlFor: "ROpdebee_incl_public_checkbox",
        title: "Leave this unchecked to only seed covers which cannot be extracted by the VGMdb provider",
        style: {
          cursor: 'help'
        }
      }, "Include publicly accessible covers");
      const containedElements = [inclPublicCheckbox, inclPublicLabel, ...anchors];
      if (anchors.length === 0) {
        containedElements.push(h("span", {
          style: {
            display: 'block'
          }
        }, "This album is not linked to any MusicBrainz releases!"));
      }
      const container = h("div", {
        style: {
          padding: '8px 8px 0px 8px',
          fontSize: '8pt'
        }
      }, containedElements);
      coverHeading.nextElementSibling?.insertAdjacentElement('afterbegin', container);
    }

    /* istanbul ignore file: Imports TSX, covered by E2E */

    registerSeeder(AtisketSeeder);
    registerSeeder(AtasketSeeder);
    registerSeeder(HarmonySeeder);
    registerSeeder(MusicBrainzSeeder);
    registerSeeder(VGMdbSeeder);

    /*
    How it works:
    `this.#head` is an instance of `Node` which keeps track of its current value and nests another instance of `Node` that keeps the value that comes after it. When a value is provided to `.enqueue()`, the code needs to iterate through `this.#head`, going deeper and deeper to find the last value. However, iterating through every single item is slow. This problem is solved by saving a reference to the last value as `this.#tail` so that it can reference it to add a new value.
    */

    let Node$1 = class Node {
    	value;
    	next;

    	constructor(value) {
    		this.value = value;
    	}
    };

    class Queue {
    	#head;
    	#tail;
    	#size;

    	constructor() {
    		this.clear();
    	}

    	enqueue(value) {
    		const node = new Node$1(value);

    		if (this.#head) {
    			this.#tail.next = node;
    			this.#tail = node;
    		} else {
    			this.#head = node;
    			this.#tail = node;
    		}

    		this.#size++;
    	}

    	dequeue() {
    		const current = this.#head;
    		if (!current) {
    			return;
    		}

    		this.#head = this.#head.next;
    		this.#size--;

    		// Clean up tail reference when queue becomes empty
    		if (!this.#head) {
    			this.#tail = undefined;
    		}

    		return current.value;
    	}

    	peek() {
    		if (!this.#head) {
    			return;
    		}

    		return this.#head.value;

    		// TODO: Node.js 18.
    		// return this.#head?.value;
    	}

    	clear() {
    		this.#head = undefined;
    		this.#tail = undefined;
    		this.#size = 0;
    	}

    	get size() {
    		return this.#size;
    	}

    	* [Symbol.iterator]() {
    		let current = this.#head;

    		while (current) {
    			yield current.value;
    			current = current.next;
    		}
    	}

    	* drain() {
    		while (this.#head) {
    			yield this.dequeue();
    		}
    	}
    }

    function pLimit(concurrency) {
    	let rejectOnClear = false;

    	if (typeof concurrency === 'object') {
    		({concurrency, rejectOnClear = false} = concurrency);
    	}

    	validateConcurrency(concurrency);

    	if (typeof rejectOnClear !== 'boolean') {
    		throw new TypeError('Expected `rejectOnClear` to be a boolean');
    	}

    	const queue = new Queue();
    	let activeCount = 0;

    	const resumeNext = () => {
    		// Process the next queued function if we're under the concurrency limit
    		if (activeCount < concurrency && queue.size > 0) {
    			activeCount++;
    			queue.dequeue().run();
    		}
    	};

    	const next = () => {
    		activeCount--;
    		resumeNext();
    	};

    	const run = async (function_, resolve, arguments_) => {
    		// Execute the function and capture the result promise
    		const result = (async () => function_(...arguments_))();

    		// Resolve immediately with the promise (don't wait for completion)
    		resolve(result);

    		// Wait for the function to complete (success or failure)
    		// We catch errors here to prevent unhandled rejections,
    		// but the original promise rejection is preserved for the caller
    		try {
    			await result;
    		} catch {}

    		// Decrement active count and process next queued function
    		next();
    	};

    	const enqueue = (function_, resolve, reject, arguments_) => {
    		const queueItem = {reject};

    		// Queue the internal resolve function instead of the run function
    		// to preserve the asynchronous execution context.
    		new Promise(internalResolve => { // eslint-disable-line promise/param-names
    			queueItem.run = internalResolve;
    			queue.enqueue(queueItem);
    		}).then(run.bind(undefined, function_, resolve, arguments_)); // eslint-disable-line promise/prefer-await-to-then

    		// Start processing immediately if we haven't reached the concurrency limit
    		if (activeCount < concurrency) {
    			resumeNext();
    		}
    	};

    	const generator = (function_, ...arguments_) => new Promise((resolve, reject) => {
    		enqueue(function_, resolve, reject, arguments_);
    	});

    	Object.defineProperties(generator, {
    		activeCount: {
    			get: () => activeCount,
    		},
    		pendingCount: {
    			get: () => queue.size,
    		},
    		clearQueue: {
    			value() {
    				if (!rejectOnClear) {
    					queue.clear();
    					return;
    				}

    				const abortError = AbortSignal.abort().reason;

    				while (queue.size > 0) {
    					queue.dequeue().reject(abortError);
    				}
    			},
    		},
    		concurrency: {
    			get: () => concurrency,

    			set(newConcurrency) {
    				validateConcurrency(newConcurrency);
    				concurrency = newConcurrency;

    				queueMicrotask(() => {
    					// eslint-disable-next-line no-unmodified-loop-condition
    					while (activeCount < concurrency && queue.size > 0) {
    						resumeNext();
    					}
    				});
    			},
    		},
    		map: {
    			async value(iterable, function_) {
    				const promises = Array.from(iterable, (value, index) => this(function_, value, index));
    				return Promise.all(promises);
    			},
    		},
    	});

    	return generator;
    }

    function validateConcurrency(concurrency) {
    	if (!((Number.isInteger(concurrency) || concurrency === Number.POSITIVE_INFINITY) && concurrency > 0)) {
    		throw new TypeError('Expected `concurrency` to be a number from 1 and up');
    	}
    }

    async function enqueueImage(image) {
      dropImage(image.content);
      await retryTimes(setImageParameters.bind(null, image.content.name, image.types, image.comment.trim()), 5, 500);
    }
    function dropImage(imageData) {
      // Greasemonkey acts up unless we use the page context `DataTransfer`.
      const DataTransfer = getFromPageContext('DataTransfer');
      const dataTransfer = new DataTransfer();

      // `files` is a readonly property, but we can circumvent that with Object.defineProperty.
      Object.defineProperty(dataTransfer, 'files', {
        value: cloneIntoPageContext([imageData])
      });
      const dropEvent = new DragEvent('drop', {
        dataTransfer
      });
      qs('#drop-zone').dispatchEvent(dropEvent);
    }
    function setImageParameters(imageName, imageTypes, imageComment) {
      // Find the row for this added image. We can't be 100% sure it's the last
      // added image, since another image may have been added in the meantime
      // as we're called asynchronously. We find the correct image via the file
      // name, which is guaranteed to be unique since we embed a unique ID into it.
      const pendingUploadRows = qsa('tbody[data-bind="foreach: files_to_upload"] > tr');
      const fileRow = pendingUploadRows.find(row => qs('.file-info span[data-bind="text: name"]', row).textContent == imageName);
      assertDefined(fileRow, `Could not find image ${imageName} in queued uploads`);

      // Set image types
      const checkboxesToCheck = qsa('ul.cover-art-type-checkboxes input[type="checkbox"]', fileRow).filter(cbox => imageTypes.includes(Number.parseInt(cbox.value)));
      for (const cbox of checkboxesToCheck) {
        cbox.checked = true;
        cbox.dispatchEvent(new Event('click'));
      }

      // Set comment if we should
      if (imageComment) {
        const commentInput = qs('div.comment > input.comment', fileRow);
        commentInput.value = imageComment;
        commentInput.dispatchEvent(new Event('change'));
      }
    }
    function fillEditNoteFragment(editNote, images, containerUrl) {
      const prefix = containerUrl ? ' * ' : '';
      if (containerUrl) {
        editNote.addExtraInfo(decodeURI(containerUrl.href));
      }
      for (const queuedUrl of images) {
        // Prevent noise from data: URLs
        if (queuedUrl.maximisedUrl.protocol === 'data:') {
          editNote.addExtraInfo(`${prefix}Uploaded from data URL`);
          continue;
        }
        editNote.addExtraInfo(prefix + decodeURI(queuedUrl.originalUrl.href));
        if (queuedUrl.wasMaximised) {
          editNote.addExtraInfo(`${' '.repeat(prefix.length)}→ Maximised to ${decodeURI(queuedUrl.maximisedUrl.href)}`);
        }
        if (queuedUrl.wasRedirected) {
          editNote.addExtraInfo(`${' '.repeat(prefix.length)}→ Redirected to ${decodeURI(queuedUrl.finalUrl.href)}`);
        }
      }
    }
    function fillEditNote(allFetchedImages, origin, editNote) {
      const totalNumberImages = allFetchedImages.reduce((accumulator, fetched) => accumulator + fetched.images.length, 0);
      // Nothing enqueued => Skip edit note altogether
      if (!totalNumberImages) return;

      // Limiting to 3 URLs to reduce noise
      const maxFilled = 3;
      let numberFilled = 0;
      for (const {
        containerUrl,
        images
      } of allFetchedImages) {
        const imagesToFill = images.slice(0, maxFilled - numberFilled);
        fillEditNoteFragment(editNote, imagesToFill, containerUrl);
        numberFilled += imagesToFill.length;
        if (numberFilled >= maxFilled) break;
      }
      if (totalNumberImages > maxFilled) {
        editNote.addExtraInfo(`…and ${totalNumberImages - maxFilled} additional image(s)`);
      }
      if (origin) {
        editNote.addExtraInfo(`Seeded from ${origin}`);
      }
      editNote.addFooter();
    }

    function getFilename(url) {
      return decodeURIComponent(urlBasename(url, 'image'));
    }

    /**
     * Hooks to observe downloader state. URL is indicative and may change in between
     * calls, e.g. after maximisation.
     */

    /**
     * Functionality to take a set of images and to download them and queue them.
     */
    class CoverArtDownloader {
      doneImages;
      hooks;
      // Monotonically increasing ID to uniquely identify the image. We use this
      // so we can later set the image type.
      lastId = 0;
      constructor(hooks) {
        this.doneImages = new Set();
        this.hooks = hooks;
      }
      async fetchAndEnqueueCoverArt(batch) {
        if (batch.images.length === 0) return {
          ...batch,
          images: []
        };
        if (this.urlAlreadyAdded(batch.jobUrl)) {
          LOGGER.warn(`${batch.jobUrl} has already been added`);
          return {
            ...batch,
            images: []
          };
        }
        const finalImages = (await CONFIG.fetchFrontOnly.get()) ? this.retainOnlyFront(batch.images) : batch.images;
        // FIXME: This may be broken for providers which skip checking track images.
        const hasMoreImages = batch.images.length !== finalImages.length;
        if (hasMoreImages) {
          LOGGER.info(`Skipping ${batch.images.length - finalImages.length} non-front image(s)`);
        }
        LOGGER.info(`Fetching ${finalImages.length} image(s) for ${batch.jobUrl}…`);
        const queuedResults = await this.fetchAndEnqueue(finalImages, batch.provider?.postprocessImage.bind(batch.provider) ?? identity);

        // Don't mark the whole provider URL as done if we haven't grabbed all images or some images failed.
        if (!hasMoreImages && queuedResults.length === finalImages.length) {
          this.doneImages.add(batch.jobUrl.href);
        }

        // Only define a container URL if there's an actual container.
        const containerUrl = queuedResults.length === 1 && queuedResults[0].originalUrl.href === batch.jobUrl.href ? undefined : batch.jobUrl;
        return {
          ...batch,
          containerUrl,
          images: queuedResults
        };
      }
      async fetchAndEnqueue(images, postprocessImage) {
        const queuedResults = [];

        // We need to fetch each image sequentially because each one is checked
        // against any previously fetched images, to avoid adding duplicates.
        // Fetching in parallel would lead to race conditions.
        for (const [image, index] of enumerate(images)) {
          if (this.urlAlreadyAdded(image.originalUrl)) {
            LOGGER.warn(`${image.originalUrl} has already been added`);
            continue;
          }
          LOGGER.info(`Fetching ${image.originalUrl} (${index + 1}/${images.length})`);
          try {
            const fetchedImage = await this.downloadImage(image);
            const postprocessedImage = fetchedImage && (await postprocessImage(fetchedImage));
            if (postprocessedImage) {
              const queuedImage = {
                types: image.types,
                comment: image.comment,
                ...fetchedImage
              };
              await enqueueImage(queuedImage);
              queuedResults.push(queuedImage);
            }
          } catch (error) {
            LOGGER.warn(`Skipping ${image.originalUrl}`, error);
          }
        }
        return queuedResults;
      }
      async downloadImage(image) {
        const {
          originalUrl
        } = image;
        const id = this.getImageId();
        this.hooks.onDownloadStarted?.(id, originalUrl);
        try {
          const fetchResult = await this.downloadBestImage(image, id);
          if (fetchResult === null) return null;
          this.doneImages.add(fetchResult.fetchedUrl.href);
          this.doneImages.add(fetchResult.requestedUrl.href);
          this.doneImages.add(originalUrl.href);
          return {
            content: fetchResult.file,
            originalUrl: originalUrl,
            maximisedUrl: fetchResult.requestedUrl,
            finalUrl: fetchResult.fetchedUrl,
            wasMaximised: originalUrl.href !== fetchResult.requestedUrl.href,
            wasRedirected: fetchResult.wasRedirected
          };
        } finally {
          this.hooks.onDownloadFinished?.(id);
        }
      }
      async downloadBestImage(image, id) {
        const {
          originalUrl,
          maximisedUrlCandidates
        } = image;
        for (const maxCandidate of maximisedUrlCandidates) {
          const candidateName = maxCandidate.filename || getFilename(maxCandidate.url);
          if (this.urlAlreadyAdded(maxCandidate.url)) {
            LOGGER.warn(`${maxCandidate.url} has already been added`);
            return null;
          }
          try {
            const result = await this.downloadImageContents(maxCandidate.url, candidateName, id, maxCandidate.headers);
            // IMU might return the same URL as was inputted, no use in logging that.
            // istanbul ignore next: Logging
            if (maxCandidate.url.href !== originalUrl.href) {
              LOGGER.info(`Maximised ${originalUrl.href} to ${maxCandidate.url.href}`);
            }
            return result;
          } catch (error) {
            // istanbul ignore if: Fine.
            if (maxCandidate.likely_broken) continue;
            LOGGER.warn(`Skipping maximised candidate ${maxCandidate.url}`, error);
          }
        }

        // If we couldn't fetch any maximised images, try the original URL
        return this.downloadImageContents(originalUrl, getFilename(originalUrl), id, {});
      }
      getImageId() {
        return this.lastId++;
      }
      createUniqueFilename(filename, id, mimeType) {
        const filenameWithoutExtension = filename.replace(/\.(?:png|jpe?g|gif|pdf)$/i, '');
        return `${filenameWithoutExtension}.${id}.${mimeType.split('/')[1]}`;
      }
      async downloadImageContents(url, fileName, id, headers) {
        const xhrOptions = {
          responseType: 'blob',
          headers: headers,
          onProgress: this.hooks.onDownloadProgress?.bind(this.hooks, id, url)
        };

        // Need to retry image loading because some services, like Discogs, may
        // return 429 HTTP errors.
        // TODO: Copied from seeding/atisket/dimensions.ts, should be put in lib.
        const response = await pRetry(() => request.get(url, xhrOptions), {
          retries: 10,
          onFailedAttempt: context => {
            const {
              error
            } = context;
            // Don't retry on 4xx status codes except for 429. Anything below 400 doesn't throw a HTTPResponseError.
            if (!(error instanceof HTTPResponseError) || error.statusCode < 500 && error.statusCode !== 429) {
              throw error;
            }
            LOGGER.info(`Failed to retrieve image contents after ${context.attemptNumber} attempt(s): ${error.message}. Retrying (${context.retriesLeft} attempt(s) left)…`);
          }
        });
        if (response.url === undefined) {
          LOGGER.warn(`Could not detect if URL ${url.href} caused a redirect`);
        }
        // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- Could be empty string.
        const fetchedUrl = new URL(response.url || url);
        const wasRedirected = fetchedUrl.href !== url.href;
        if (wasRedirected) {
          LOGGER.warn(`Followed redirect of ${url.href} -> ${fetchedUrl.href} while fetching image contents`);
        }
        const {
          mimeType,
          isImage
        } = await this.determineMimeType(response);
        if (!isImage) {
          if (!mimeType?.startsWith('text/')) {
            throw new Error(`Expected "${fileName}" to be an image, but received ${mimeType ?? 'unknown file type'}.`);
          }

          // Check for wrong provider URL, e.g. artist URLs. We need to delay
          // this check until now as we cannot check for unsupported provider
          // URLs in the top-level `fetchImages`, because the URL given there
          // could still point to an actual image.
          const candidateProvider = getProviderByDomain(url);
          if (candidateProvider !== undefined) {
            throw new Error(`This page is not (yet) supported by the ${candidateProvider.name} provider, are you sure this page corresponds to a MusicBrainz release?`);
          }
          throw new Error('Expected to receive an image, but received text. Perhaps this provider is not supported yet?');
        }

        // Convert and copy the response blob to a buffer.
        // We copy the content to make sure the contents do not get unloaded
        // before the image is uploaded. See https://github.com/ROpdebee/mb-userscripts/issues/582
        const contentBuffer = await blobToBuffer(response.blob);
        return {
          requestedUrl: url,
          fetchedUrl,
          wasRedirected,
          file: new File([contentBuffer], this.createUniqueFilename(fileName, id, mimeType), {
            type: mimeType
          })
        };
      }
      async determineMimeType(response) {
        const rawFile = new File([response.blob], 'image');
        return new Promise(resolve => {
          // Adapted from https://github.com/metabrainz/musicbrainz-server/blob/2b00b844f3fe4293fc4ccb9de1c30e3c2ddc95c1/root/static/scripts/edit/MB/CoverArt.js#L139
          // We can't use MB.CoverArt.validate_file since it's not available
          // in Greasemonkey unless we use unsafeWindow. However, if we use
          // unsafeWindow, we get permission errors (probably because we're
          // sending our functions into another context).
          const reader = new FileReader();
          // istanbul ignore next: Copied from MB.
          reader.addEventListener('load', () => {
            // eslint-disable-next-line sonarjs/no-globals-shadowing
            const Uint32Array = getFromPageContext('Uint32Array');
            const uint32view = new Uint32Array(reader.result);
            if ((uint32view[0] & 0x00ffffff) === 0x00ffd8ff) {
              resolve({
                mimeType: 'image/jpeg',
                isImage: true
              });
            } else {
              switch (uint32view[0]) {
                case 0x38464947:
                  resolve({
                    mimeType: 'image/gif',
                    isImage: true
                  });
                  break;
                case 0x474e5089:
                  resolve({
                    mimeType: 'image/png',
                    isImage: true
                  });
                  break;
                case 0x46445025:
                  resolve({
                    mimeType: 'application/pdf',
                    isImage: true
                  });
                  break;
                default:
                  resolve({
                    mimeType: response.headers.get('Content-Type')?.match(/[^;\s]+/)?.[0],
                    isImage: false
                  });
              }
            }
          });
          reader.readAsArrayBuffer(rawFile.slice(0, 4));
        });
      }
      urlAlreadyAdded(url) {
        return this.doneImages.has(url.href);
      }
      retainOnlyFront(images) {
        // Return only the front images. If no image with Front type is found
        // in the array, assume the first image is the front one. If there are
        // multiple front images, return them all (e.g. Bandcamp original and
        // square crop).
        const filtered = images.filter(image => image.types.includes(ArtworkTypeIDs.Front));
        return filtered.length > 0 ? filtered : images.slice(0, 1);
      }
    }

    /**
     * Functionality to take an input URL and resolve it to a set of images and their metadata.
     */
    class CoverArtResolver {
      cache = new Map();
      async resolveImages(job) {
        const {
          url
        } = job;
        if (this.cache.has(url.href)) {
          return this.cache.get(url.href);
        }
        let result;
        const provider = getProvider(url);
        if (provider) {
          result = await this.resolveImagesFromProvider(job, provider);
        } else {
          const coverArt = await this.augmentCoverArt({
            url: job.url
          }, job);
          result = {
            jobUrl: url,
            images: [coverArt]
          };
        }
        this.cache.set(url.href, result);
        return result;
      }
      async resolveImagesFromProvider(job, provider) {
        LOGGER.info(`Searching for images in ${provider.name} release…`);
        const {
          url
        } = job;

        // This could throw, assuming caller will catch.
        const bareImages = await provider.findImages(url);
        const images = await Promise.all(bareImages.map(image => this.augmentCoverArt(image, job)));
        LOGGER.info(`Found ${bareImages.length || 'no'} image(s) in ${provider.name} release`);
        return {
          provider,
          jobUrl: url,
          images
        };
      }
      async augmentCoverArt(image, job) {
        const {
          types: defaultTypes,
          comment: defaultComment
        } = job;
        return {
          ...image,
          types: image.types ?? defaultTypes ?? [],
          comment: image.comment ?? defaultComment ?? '',
          originalUrl: image.url,
          maximisedUrlCandidates: await getMaximisedCandidates(image.url)
        };
      }
    }

    var css$1 = "#ROpdebee_log_container{margin:1.5rem auto;width:75%}#ROpdebee_log_container .msg{padding:.5rem .75rem;margin-bottom:.5rem;width:100%;display:block;border:1px solid;border-radius:4px;font-weight:500;overflow-wrap:break-word}#ROpdebee_log_container .msg.error{background-color:#f8d7da;color:#721c24;font-weight:600;border-color:#f5c6cb}#ROpdebee_log_container .msg.warning{background-color:#fff3cd;color:#856404;border-color:#ffeeba}#ROpdebee_log_container .msg.success{background-color:#d4edda;color:#155724;border-color:#c3e6cb}#ROpdebee_log_container .msg.info{background-color:#e2e3e5;color:#383d41;border-color:#d6d8db}";

    class GuiSink {
      // public so that users of the GUI sink can add the container to the page.
      rootElement;
      persistentMessages = [];
      transientMessages = [];
      constructor() {
        // Inject our custom CSS
        insertStylesheet(css$1, 'ROpdebee_GUI_Logger');
        this.rootElement = h("div", {
          id: "ROpdebee_log_container",
          style: {
            display: 'none'
          }
        });
      }
      createMessage(className, message, exception) {
        const extraMessage = exception instanceof Error ? `: ${exception.message}` : '';
        const content = message + extraMessage;
        // Insert word-break hints before all forward slashes so that URLs are
        // more likely to be split in natural places. In case it's still too
        // long, CSS properties will break even further, but without these,
        // the long URLs tend to be put on their own line.
        // Need to use a factory for insertBetween, otherwise the same <wbr>
        // element will be reused and it'll only be placed at the last slash.
        const children = insertBetween(content.split(/(?=[/?&%])/), () => h("wbr", null));
        return h("span", {
          className: `msg ${className}`
        }, children);
      }
      addMessage(element) {
        this.removeTransientMessages();
        this.rootElement.append(element);
        this.rootElement.style.display = 'block';
      }
      removeTransientMessages() {
        for (const element of this.transientMessages) {
          element.remove();
        }
        this.transientMessages = [];
      }
      addPersistentMessage(element) {
        this.addMessage(element);
        this.persistentMessages.push(element);
      }
      addTransientMessage(element) {
        this.addMessage(element);
        this.transientMessages.push(element);
      }
      onLog(message) {
        this.addTransientMessage(this.createMessage('info', message));
      }
      onInfo = this.onLog.bind(this);
      onSuccess(message) {
        this.addTransientMessage(this.createMessage('success', message));
      }
      onWarn(message, exception) {
        this.addPersistentMessage(this.createMessage('warning', message, exception));
      }
      onError(message, exception) {
        this.addPersistentMessage(this.createMessage('error', message, exception));
      }
      clearAllLater() {
        this.transientMessages = [...this.transientMessages, ...this.persistentMessages];
        this.persistentMessages = [];
      }
    }

    // Edit note helpers

    const separator = '\n–\n';
    class EditNote {
      footer;
      extraInfoLines;
      editNoteTextArea;
      constructor(footer) {
        this.footer = footer;
        this.editNoteTextArea = qs('textarea.edit-note');
        // Maybe kept from page reload
        const existingInfoBlock = this.editNoteTextArea.value.split(separator)[0];
        this.extraInfoLines = new Set(existingInfoBlock ? existingInfoBlock.split('\n').map(l => l.trimEnd()) : null);
      }
      addExtraInfo(infoLine) {
        if (this.extraInfoLines.has(infoLine)) return;
        // eslint-disable-next-line prefer-const
        let [infoBlock, ...rest] = this.editNoteTextArea.value.split(separator);
        infoBlock = `${infoBlock}\n${infoLine}`.trim();
        this.editNoteTextArea.value = [infoBlock, ...rest].join(separator);
        this.extraInfoLines.add(infoLine);
      }
      addFooter() {
        // Edit note content might be retained after page reload, or may have
        // already been partially filled. Search any previous content and
        // remove it
        this.removePreviousFooter();
        const previousNote = this.editNoteTextArea.value;
        this.editNoteTextArea.value = [previousNote, separator, this.footer].join('');
      }
      removePreviousFooter() {
        const fragments = this.editNoteTextArea.value.split(separator);
        const otherFragments = fragments.filter(text => text.trim() !== this.footer);
        this.editNoteTextArea.value = otherFragments.join(separator);
      }
      static withFooterFromGMInfo() {
        const scriptMetadata = GMinfo.script;
        // namespace should be the homepage URL (homepageURL and homepage are not available in all userscript managers)
        const footer = `${scriptMetadata.name} ${scriptMetadata.version}\n${scriptMetadata.namespace}`;
        return new EditNote(footer);
      }
    }

    /**
     * Semaphore-like observable counter to control access to resources depending
     * on whether operations are running.
     *
     * Note that this doesn't truly lock anything and a consumer does not "wait" for
     * the semaphore to be unlocked. Instead, a consumer passes two callbacks to be
     * called when the semaphore locks or unlocks.
     *
     * The number of calls to `release` should never exceed the number of calls to
     * `acquire`, but this property is not checked.
     *
     * Example:
     *   const sema = new ObservableSemaphore({
     *       onAcquired() { console.log('locked'); }
     *       onReleased() { console.log('unlocked'); }
     *   });
     *
     *   sema.acquire();
     *   // prints 'locked'
     *   sema.acquire();
     *   sema.release();
     *   // still locked
     *   sema.release();
     *   // prints 'unlocked'
     *
     *   sema.acquire();
     *   // prints 'locked' again.
     *
     */
    class ObservableSemaphore {
      onAcquired;
      onReleased;
      counter = 0;

      /**
       * Initialise the instance.
       *
       * @param {ObservableSemaphoreCallbacks}  callbacks  State change callbacks.
       */
      constructor(callbacks) {
        this.onAcquired = callbacks.onAcquired.bind(callbacks);
        this.onReleased = callbacks.onReleased.bind(callbacks);
      }

      /**
       * Acquire the lock: Increment the internal counter of held locks by one.
       *
       * Calls the `onAcquired` callback for the first acquisition only.
       */
      acquire() {
        this.counter++;
        if (this.counter === 1) {
          // First time acquiring, switch state.
          this.onAcquired();
        }
      }

      /**
       * Release a previously-held lock: Decrement the internal counter by one.
       *
       * Calls the `onReleased` callback if no more locks are held past this point.
       * Must not be called without an accompanying `acquire()` call previously!
       */
      release() {
        this.counter--;
        if (this.counter === 0) {
          // All locks released, switch state.
          this.onReleased();
        }
      }

      /**
       * Run a function in a "critical section", automatically acquiring a lock
       * before running it, and releasing it afterwards. Locks will be released
       * on error. If the runnable returns a promise, the promise will not be
       * awaited but a handler will be added to release the lock after it does.
       *
       * @param      {()=>T}  runnable  The runnable.
       * @return     {T}      Result of the runnable.
       */

      runInSection(runnable) {
        this.acquire();
        let result;
        try {
          result = runnable();
          return result;
        } finally {
          if (result instanceof Promise) {
            // If the function returned a promise, we shouldn't release the
            // lock just yet, and instead wait until the promise has settled.
            pFinally(result, this.release.bind(this))
            // Also need to catch this one to prevent uncaught exceptions,
            // since this chain is "detached" from the one we return.
            // The one we return will reject separately.
            // eslint-disable-next-line @typescript-eslint/no-empty-function
            .catch(() => {});
          } else {
            this.release();
          }
        }
      }
    }

    var css = ".ROpdebee_paste_url_cont{position:relative;margin-left:32px;margin-top:10px;display:inline-grid;grid-template-columns:1fr 1fr;grid-template-rows:auto auto;column-gap:.5rem;row-gap:.25rem}.ROpdebee_paste_url_cont>input#ROpdebee_paste_url{grid-column:1/-1}.ROpdebee_paste_url_cont>details.ROpdebee_ecau_config{grid-column:1}.ROpdebee_paste_url_cont>a#ROpdebee_ecau_providers_link{grid-column:2}.ROpdebee_paste_url_cont+span{margin-left:32px}a#ROpdebee_ecau_providers_link{text-align:right;font-size:smaller}.ROpdebee_ecau_config input[type=checkbox],.ROpdebee_ecau_config label{display:inline;vertical-align:center}.ROpdebee_ecau_config label{float:none !important;margin-left:.5em}.ROpdebee_ecau_config details{padding:.5em .5em 0}.ROpdebee_ecau_config .ROpdebee_ecau_config_options{position:absolute;width:95%;padding:.5em;background-color:#ddd;border:1px solid #ccc;border-radius:6px;z-index:2;box-shadow:0px 0px 5px gray}.ROpdebee_ecau_config summary{font-weight:bold;margin:-0.5em -0.5em 0;padding:.5em;cursor:pointer;width:fit-content}.ROpdebee_ecau_config summary:hover{text-decoration:underline}.ROpdebee_import_url_buttons{margin-left:32px;vertical-align:middle;display:inline-block}.ROpdebee_import_url_buttons>#load-info{display:block;font-size:x-small;margin:auto}.ROpdebee_import_url_buttons>div>button{float:none;margin:4px;display:grid;grid-template-columns:16px 1fr;grid-template-rows:auto auto;column-gap:.5rem;align-items:center;justify-items:center;width:100%}.ROpdebee_import_url_buttons>div>button>img{grid-row:1/-1;margin:0 !important;width:16px;height:16px}.ROpdebee_import_url_buttons>div>button>.provider-title{grid-row:1}.ROpdebee_import_url_buttons>div>button>.provider-metadata{grid-row:2;font-size:x-small;color:gray}.ROpdebee_import_url_buttons>div>button>.provider-metadata.hidden{display:none}.ROpdebee_import_url_buttons>div>button>.provider-metadata.content-loading{position:relative !important;background-color:inherit;min-height:16px}";

    const INPUT_PLACEHOLDER_TEXT = 'or paste one or more URLs here';
    class ProgressElement {
      urlSpan;
      progressbar;
      rootElement;
      constructor(url) {
        this.urlSpan = h("span", null, url.href);
        // Need to insert a nbsp, otherwise it'll have a height of 0.
        this.progressbar = h("div", {
          className: "ui-progressbar-value ui-widget-header ui-corner-left",
          style: {
            backgroundColor: '#cce5ff',
            width: '0%'
          }
        }, "\xA0");
        this.rootElement = h("tr", {
          style: {
            display: 'flex'
          }
        }, h("td", {
          className: "uploader-preview-column"
        }, h("div", {
          className: "content-loading",
          style: {
            width: '120px',
            height: '120px',
            position: 'relative'
          }
        })), h("td", {
          style: {
            width: '65%'
          }
        }, h("div", {
          className: "row"
        }, h("label", null, "URL:"), this.urlSpan)), h("td", {
          style: {
            flexGrow: 1
          }
        }, h("div", {
          className: "ui-progressbar ui-widget ui-widget-content ui-corner-all",
          role: "progressbar",
          style: {
            width: '100%'
          }
        }, this.progressbar)));
      }
      set url(url) {
        this.urlSpan.textContent = url.href;
      }
      set progress(progressPercentage) {
        this.progressbar.style.width = `${progressPercentage * 100}%`;
      }
    }
    function parseHTMLURLs(htmlText) {
      LOGGER.debug(`Extracting URLs from ${htmlText}`);
      const document_ = parseDOM(htmlText, document.location.origin);
      // Get URLs from <img> sources
      let urls = qsa('img', document_).map(image => image.src);
      // If there are no <img> elements in the pasted content, try getting URLs from <a> elements.
      if (urls.length === 0) {
        urls = qsa('a', document_).map(anchor => anchor.href);
      }
      if (urls.length === 0) {
        // If there aren't any <img> or <a> elements whatsoever, assume the user
        // copied a list of plain-text URLs that happened to be on a HTML page
        // and parse it as plain text
        return parsePlainURLs(document_.body.textContent);
      }

      // Deduplicate URLs and retain only http:, https:, or data: URLs,
      // i.e. filter out javascript: etc.
      return [...new Set(urls)].filter(url => /^(?:https?|data):/.test(url));
    }
    function parsePlainURLs(text) {
      return text.trim().split(/\s+/);
    }
    function createCheckbox(property) {
      const propertyId = `ROpdebee_ecau_${property.name}`;
      const checkbox = h("input", {
        type: "checkbox",
        id: propertyId
      });

      // The property getter is async, so we need to do some trickery to get the
      // default value. Event listener should be registered AFTERWARDS so that
      // we don't explicitly store the default value.
      property.get().then(value => {
        checkbox.checked = value;
        checkbox.addEventListener('change', () => {
          property.set(checkbox.checked)
          // eslint-disable-next-line promise/no-nesting -- Not nested.
          .catch(error => {
            LOGGER.error(`Error when saving checkbox value for ${property.name}: ${error}`);
          });
        });
      }).catch(error => {
        LOGGER.error(`Error when initialising value for ${property.name} checkbox: ${error}`);
      });
      return h("div", null, checkbox, h("label", {
        htmlFor: propertyId
      }, property.description));
    }
    function createConfig() {
      return h("details", {
        className: "ROpdebee_ecau_config"
      }, h("summary", null, "Configure…"), h("div", {
        className: "ROpdebee_ecau_config_options"
      }, createCheckbox(CONFIG.fetchFrontOnly), createCheckbox(CONFIG.skipTrackImagesProperty), createCheckbox(CONFIG.prefetchMetadata), h("h3", null, "Bandcamp"), createCheckbox(CONFIG.bandcamp.skipTrackImagesProperty), createCheckbox(CONFIG.bandcamp.squareCropFirst), h("h3", null, "Soundcloud"), createCheckbox(CONFIG.soundcloud.skipTrackImagesProperty), h("h3", null, "Tidal"), createCheckbox(CONFIG.tidal.checkAllCountries), h("h3", null, "VGMdb"), createCheckbox(CONFIG.vgmdb.keepEntireComment)));
    }
    function providerInfoToString(infos) {
      if (infos.length === 0) {
        return '0 images';
      }
      const fileTypes = new Set(filterNonNull(infos.map(info => info.fileType)));
      let maxDimensions = {
        width: 0,
        height: 0
      };
      for (const currentDimension of infos.map(info => info.dimensions)) {
        if (currentDimension === undefined) continue;
        if (currentDimension.width * currentDimension.height > maxDimensions.width * maxDimensions.height) {
          maxDimensions = currentDimension;
        }
      }
      const maxSize = Math.max(...filterNonNull(infos.map(info => info.size)));
      const parts = [infos.length === 1 ? '1 image' : `${infos.length} images`, [...fileTypes].join('/'), `${maxDimensions.width}×${maxDimensions.height}`, formatFileSize(maxSize)];
      return parts.join(' · ');
    }
    class InputForm {
      urlInput;
      buttonContainer;
      buttonList;
      loadProviderInfoButton;
      orSpan;
      providers = [];
      fakeSubmitButton;
      // ID of the cover art upload form, used in CSS selectors.

      progressElements = new Map();
      constructor(app) {
        // Inject our custom CSS
        insertStylesheet(css);

        // The input element into which URLs will be pasted.
        this.urlInput = h("input", {
          type: "url",
          placeholder: INPUT_PLACEHOLDER_TEXT,
          size: 47,
          id: "ROpdebee_paste_url"
          // eslint-disable-next-line @typescript-eslint/no-misused-promises
          ,
          onPaste: async event_ => {
            // Get both HTML and plain text. If the user pastes just plain
            // text, HTML will be empty.
            const htmlText = event_.clipboardData.getData('text/html');
            const plainText = event_.clipboardData.getData('text');
            const urls = htmlText.length > 0 ? parseHTMLURLs(htmlText) : parsePlainURLs(plainText);

            // Don't fill the input element so the user can immediately
            // paste more URLs.
            event_.preventDefault();
            // Set the URL we'll process as the input's placeholder text as
            // an "acknowledgement".
            event_.currentTarget.placeholder = urls.join('\n');
            const inputUrls = filterNonNull(urls.map(inputUrl => {
              try {
                return new URL(inputUrl);
              } catch (error) {
                LOGGER.error(`Invalid URL: ${inputUrl}`, error);
                return null;
              }
            }));
            if (inputUrls.length === 0) {
              LOGGER.info('No URLs found in input');
              return;
            }
            await app.processURLs(inputUrls);
            app.clearLogLater();
            if (this.urlInput.placeholder === urls.join('\n')) {
              this.urlInput.placeholder = INPUT_PLACEHOLDER_TEXT;
            }
          }
        });

        // Container element for the URL input and additional information
        const container = h("div", {
          className: "ROpdebee_paste_url_cont"
        }, this.urlInput, createConfig(), h("a", {
          href: "https://github.com/ROpdebee/mb-userscripts/blob/main/src/mb_enhanced_cover_art_uploads/docs/supported_providers.md",
          target: "_blank",
          id: "ROpdebee_ecau_providers_link"
        }, "Supported providers"));
        this.buttonList = h("div", {
          className: "buttons"
        });
        this.loadProviderInfoButton = h("button", {
          id: "load-info",
          onClick: event_ => {
            event_.preventDefault();
            this.loadCoverArtInfo();
          }
        }, "Load cover art info…");
        this.buttonContainer = h("div", {
          className: "ROpdebee_import_url_buttons",
          style: {
            display: 'none'
          }
        }, this.buttonList, this.loadProviderInfoButton);
        this.orSpan = h("span", {
          style: {
            display: 'none'
          }
        }, "or");
        qs('#drop-zone').insertAdjacentElement('afterend', container)?.insertAdjacentElement('afterend', this.orSpan)?.insertAdjacentElement('afterend', this.buttonContainer);
        this.fakeSubmitButton = h("button", {
          type: "button",
          className: "submit positive",
          disabled: true,
          hidden: true
        }, "Enter edit");
        qs('form > .buttons').append(this.fakeSubmitButton);
      }
      async addImportButton(handle) {
        const {
          provider,
          url
        } = handle;
        const button = h("button", {
          type: "button",
          title: url,
          onClick: event_ => {
            event_.preventDefault();
            handle.onClick();
          }
        }, createProviderIcon(provider), h("span", {
          className: "provider-title"
        }, `Import from ${provider.name}`), h("span", {
          className: "provider-metadata hidden content-loading"
        }));
        const buttonHandle = {
          ...handle,
          button
        };
        this.providers.push(buttonHandle);
        this.orSpan.style.display = '';
        this.buttonContainer.style.display = '';
        this.buttonList.insertAdjacentElement('beforeend', button);
        if (await CONFIG.prefetchMetadata.get()) {
          this.loadCoverArtInfoForProvider(buttonHandle);
          this.loadProviderInfoButton.style.display = 'none';
        }
      }
      loadCoverArtInfo() {
        this.loadProviderInfoButton.style.display = 'none';
        for (const handle of this.providers) {
          this.loadCoverArtInfoForProvider(handle);
        }
      }
      loadCoverArtInfoForProvider(handle) {
        const metadataSpan = handle.button.querySelector('.provider-metadata');
        handle.getInfo().then(info => {
          metadataSpan.textContent = providerInfoToString(info);
          metadataSpan.classList.remove('content-loading');
          // Log something so that the log window doesn't seem "stuck" on "getting image dimensions"
          LOGGER.info(`Successfully retrieved image info for ${handle.provider.name}`);
        }).catch(error => {
          LOGGER.error(`Could not retrieve information for ${handle.url}`, error);
          metadataSpan.textContent = 'Error :(';
          metadataSpan.classList.remove('content-loading');
        });
        metadataSpan.classList.remove('hidden');
      }

      // MB has its own submission disabling logic which we don't want to interfere
      // with. Instead of setting the `disabled` property on the real button, we
      // instead hide it and replace it with a fake one while we are blocking
      // submissions. When we unblock, we remove our fake button and reveal the
      // real one again. Therefore, when the real one is still disabled, we can't
      // enable it on accident.
      disableSubmissions() {
        this.realSubmitButton.hidden = true;
        this.fakeSubmitButton.hidden = false;
      }
      enableSubmissions() {
        this.realSubmitButton.hidden = false;
        this.fakeSubmitButton.hidden = true;
      }
      onDownloadStarted(id, url) {
        const progressElement = new ProgressElement(url);
        this.progressElements.set(id, progressElement);
        qs(`form#${this.formId} tbody`).append(progressElement.rootElement);
      }
      onDownloadFinished(id) {
        const progressElement = this.progressElements.get(id);
        progressElement?.rootElement.remove();
        this.progressElements.delete(id);
      }
      onDownloadProgress(id, url, progress) {
        const progressElement = this.progressElements.get(id);
        assertDefined(progressElement);
        progressElement.url = url;
        if (progress.lengthComputable && progress.total > 0) {
          progressElement.progress = progress.loaded / progress.total;
        }
      }
    }
    class ReleaseInputForm extends InputForm {
      realSubmitButton;
      formId = 'add-cover-art';
      constructor(app) {
        super(app);
        this.realSubmitButton = qs('button#add-cover-art-submit');
      }
    }
    class EventInputForm extends InputForm {
      realSubmitButton;
      formId = 'add-event-art';
      constructor(app) {
        super(app);
        this.realSubmitButton = qs('button#add-event-art-submit');
      }
    }

    /* istanbul ignore file: Covered by E2E */

    const PROMISE_LIMIT = 8;
    class App {
      note;
      resolver;
      downloader;
      ui;
      urlsInProgress;
      loggingSink = new GuiSink();
      fetchingSema;
      static create() {
        const pageType = /^\/(\w+)\//.exec(window.location.pathname)?.[1];
        if (pageType === 'release') {
          return new ReleaseApp();
        }
        if (pageType === 'event') {
          return new EventApp();
        }
        throw new Error(`Unsupported page type: ${pageType}`);
      }
      constructor() {
        this.note = EditNote.withFooterFromGMInfo();
        this.urlsInProgress = new Set();

        // Set up logging banner
        LOGGER.addSink(this.loggingSink);
        qs('.add-files').insertAdjacentElement('afterend', this.loggingSink.rootElement);
        this.fetchingSema = new ObservableSemaphore({
          // Need to use lambdas here to access the original `this`.
          onAcquired: () => {
            this.ui.disableSubmissions();
          },
          onReleased: () => {
            this.ui.enableSubmissions();
          }
        });
        this.ui = this.createInputForm();
        this.resolver = new CoverArtResolver();
        this.downloader = new CoverArtDownloader(this.ui);
      }
      async processURLs(urls) {
        return this._processURLs(urls.map(url => ({
          url
        })));
      }
      clearLogLater() {
        this.loggingSink.clearAllLater();
      }
      async _processURLs(jobs, origin) {
        // Run the fetcher in a section during which submitting the edit form
        // will be blocked. This is to prevent users from submitting the edits
        // while we're still adding images. We run the whole loop in the section
        // to prevent toggling the button in between two URLs.
        const batches = await this.fetchingSema.runInSection(async () => {
          const queuedBatches = [];
          for (const [job, index] of enumerate(jobs)) {
            // Don't process a URL if we're already doing so, e.g. a user
            // clicked a button that was already processing via a seed param.
            if (this.urlsInProgress.has(job.url.href)) {
              continue;
            }
            this.urlsInProgress.add(job.url.href);
            if (jobs.length > 1) {
              LOGGER.info(`Fetching ${job.url} (${index + 1}/${jobs.length})`);
            } else {
              // Don't specify progress if there's just one image to process.
              LOGGER.info(`Fetching ${job.url}`);
            }
            try {
              const batchMetadata = await this.resolver.resolveImages(job);
              const fetchResult = await this.downloader.fetchAndEnqueueCoverArt(batchMetadata);
              queuedBatches.push(fetchResult);
            } catch (error) {
              LOGGER.error('Failed to fetch or enqueue images', error);
            }
            this.urlsInProgress.delete(job.url.href);
          }
          return queuedBatches;
        });
        fillEditNote(batches, origin ?? '', this.note);
        const totalNumberImages = batches.reduce((accumulator, batch) => accumulator + batch.images.length, 0);
        if (totalNumberImages > 0) {
          LOGGER.success(`Successfully added ${totalNumberImages} image(s)`);
        }
      }
      async processSeedingParameters() {
        const parameters = SeedParameters.decode(new URLSearchParams(document.location.search));
        await this._processURLs(parameters.images, parameters.origin);
        this.clearLogLater();
      }
      async prefetchCoverArtInfo(url) {
        const artInfo = await this.resolver.resolveImages({
          url
        });
        const limit = pLimit(PROMISE_LIMIT);
        const infoPromises = await Promise.allSettled(artInfo.images.map(image => limit(() => getMaximisedImageInfo(image.originalUrl.href, image.maximisedUrlCandidates))));
        const infos = [];
        for (const [infoPromise, index] of enumerate(infoPromises)) {
          if (infoPromise.status === 'rejected') {
            LOGGER.warn(`Could not retrieve image info for ${artInfo.images[index].originalUrl.href}`, infoPromise.reason);
          } else {
            infos.push(infoPromise.value);
          }
        }
        return infos;
      }
    }
    class ReleaseApp extends App {
      createInputForm() {
        return new ReleaseInputForm(this);
      }
      async addImportButtons() {
        const mbid = /musicbrainz\.org\/release\/([a-f\d-]+)\//.exec(window.location.href)?.[1];
        assertHasValue(mbid);

        // Helper to ensure we don't silently ignore promise rejections in
        // `this.processURL`, as the callback given to `ui.addImportButton`
        // expects a synchronous function.
        // eslint-disable-next-line unicorn/consistent-function-scoping -- Requires access to `this`.
        const syncProcessURL = url => {
          void pFinally(this.processURLs([url]).catch(error => {
            LOGGER.error(`Failed to process URL ${url.href}`, error);
          }), this.clearLogLater.bind(this));
        };
        await renderReleaseProviderLinks(mbid, async links => {
          links.sort((a, b) => a.provider.name.localeCompare(b.provider.name));
          await Promise.all(links.map(({
            url,
            provider
          }) => this.ui.addImportButton({
            provider,
            url: url.href,
            onClick: syncProcessURL.bind(this, url),
            getInfo: this.prefetchCoverArtInfo.bind(this, url)
          })));
        });
      }
    }
    class EventApp extends App {
      createInputForm() {
        return new EventInputForm(this);
      }
      addImportButtons() {
        // No event art providers supported at this time.
        return Promise.resolve();
      }
    }

    var CHANGELOG_URL = "https://github.com/ROpdebee/mb-userscripts/blob/dist/mb_enhanced_cover_art_uploads.changelog.md";

    var USERSCRIPT_FEATURE_HISTORY = [{"versionAdded":"2026.8.1","description":"support harmony.mybrainz.dev"},{"versionAdded":"2026.2.21","description":"support URL input on event art upload pages"},{"versionAdded":"2026.2.19","description":"search multiple Tidal countries for release (needs to be enabled in config)"},{"versionAdded":"2026.2.18","description":"prefetch cover art metadata"},{"versionAdded":"2025.5.12.2","description":"add Metal Archives provider"},{"versionAdded":"2025.5.12","description":"add MusicCircle provider"},{"versionAdded":"2025.5.9","description":"add Free Music Archive provider"},{"versionAdded":"2025.5.8","description":"configuration options"},{"versionAdded":"2025.3.10","description":"Display image dimensions and seed release URLs from Harmony"}];

    function parseVersion(vString) {
      // Can't use a bare function reference because parseInt will interpret the
      // index as the base.
      return vString.split('.').map(index => Number.parseInt(index));
    }
    function versionLessThan(v1, v2) {
      let index = 0;
      while (index < v1.length && index < v2.length) {
        if (v1[index] < v2[index]) return true;
        if (v1[index] > v2[index]) return false;
        // Check next part
        index++;
      }

      // Same prefix. If v1 has less parts than v2, v2 is newer.
      return v1.length < v2.length;
    }

    var bannerStyle = ".ROpdebee_feature_list{margin:0 auto;width:fit-content;font-weight:300}.ROpdebee_feature_list ul{margin:0px;margin-right:28px;margin-top:6px;text-align:left}";

    const LAST_DISPLAYED_KEY = `ROpdebee_${USERSCRIPT_ID}_last_notified_update`;
    function maybeDisplayNewFeatures() {
      const lastDisplayedVersionString = localStorage.getItem(LAST_DISPLAYED_KEY);
      // eslint-disable-next-line no-restricted-globals
      const scriptInfo = GM.info.script;

      // If we've never shown a notification before, don't show one. Otherwise
      // a couple of years down the line, someone might get spammed with a huge
      // banner if we've made many updates.
      if (!lastDisplayedVersionString) {
        // Set the userscript version so that the next update will be displayed.
        localStorage.setItem(LAST_DISPLAYED_KEY, scriptInfo.version);
        return;
      }
      const lastDisplayedVersion = parseVersion(lastDisplayedVersionString);
      const newFeatures = USERSCRIPT_FEATURE_HISTORY.filter(feat => versionLessThan(lastDisplayedVersion, parseVersion(feat.versionAdded)));

      // Don't show a notification when there are no new features
      if (newFeatures.length === 0) return;
      showFeatureNotification(scriptInfo.name, scriptInfo.version, newFeatures.map(feat => feat.description));
    }
    function showFeatureNotification(scriptName, newVersion, newFeatures) {
      insertStylesheet(bannerStyle, 'ROpdebee_Update_Banner');
      const banner = h("div", {
        className: "banner warning-header"
      }, h("p", null, `${scriptName} was updated to v${newVersion}! `, h("a", {
        href: CHANGELOG_URL
      }, "See full changelog here"), ". New features since last update:"), h("div", {
        className: "ROpdebee_feature_list"
      }, h("ul", null, newFeatures.map(feat => h("li", null, feat)))), h("button", {
        className: "dismiss-banner remove-item icon",
        "data-banner-name": "alert",
        type: "button",
        onClick: () => {
          banner.remove();
          // eslint-disable-next-line no-restricted-globals
          localStorage.setItem(LAST_DISPLAYED_KEY, GM.info.script.version);
        }
      }));
      qs('#page').insertAdjacentElement('beforebegin', banner);
    }

    if (document.location.hostname === 'musicbrainz.org' || document.location.hostname.endsWith('.musicbrainz.org')) {
      onDocumentLoaded(maybeDisplayNewFeatures);
    }

    const seeder = seederFactory(document.location);
    if (seeder) {
      Promise.resolve(seeder.insertSeedLinks()).catch(error => {
        LOGGER.error('Failed to add seeding links', error);
      });
    } else if (document.location.hostname === 'musicbrainz.org' || document.location.hostname.endsWith('.musicbrainz.org')) {
      // Initialise the app, which will start listening for pasted URLs.
      // The only reason we're using an app here is so we can easily access the
      // UI and fetcher instances without having to pass them around as
      // parameters.
      const app = App.create();
      app.processSeedingParameters().catch(error => {
        LOGGER.error('Failed to process seeded cover art parameters', error);
      });
      app.addImportButtons().catch(error => {
        LOGGER.error('Failed to add some provider import buttons', error);
      });
    } else {
      LOGGER.error('Somehow I am running on a page I do not support…');
    }

})();
