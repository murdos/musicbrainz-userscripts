// ==UserScript==
// @name         MB: Display CAA image dimensions (murdos fork)
// @description  Displays the dimensions and size of images in the cover art archive. Forked from the MIT-licensed userscript by Ruben Opdebeeck (ROpdebee).
// @version      2026.12.25.1
// @author       ROpdebee
// @license      MIT; https://opensource.org/licenses/MIT
// @namespace    https://github.com/murdos/musicbrainz-userscripts
// @homepageURL  https://github.com/murdos/musicbrainz-userscripts
// @supportURL   https://github.com/murdos/musicbrainz-userscripts/issues
// @downloadURL  https://raw.githubusercontent.com/murdos/musicbrainz-userscripts/dist/mb_caa_dimensions.user.js
// @updateURL    https://raw.githubusercontent.com/murdos/musicbrainz-userscripts/dist/mb_caa_dimensions.user.js
// @match        *://*.musicbrainz.org/event/*
// @match        *://*.musicbrainz.org/release/*
// @match        *://*.musicbrainz.org/release-group/*
// @match        *://*.musicbrainz.org/edit/*
// @match        *://*.musicbrainz.org/*/edits*
// @match        *://*.musicbrainz.org/user/*/votes
// @match        *://*.musicbrainz.org/*/open_edits
// @exclude      *://*.musicbrainz.org/event/*/edit
// @exclude      *://*.musicbrainz.org/release/*/edit
// @exclude      *://*.musicbrainz.org/release/*/edit-relationships
// @exclude      *://*.musicbrainz.org/release-group/*/edit
// @grant        none
// @run-at       document-start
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

    var USERSCRIPT_ID = "mb_caa_dimensions";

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

    // Asynchronous utilities


    // istanbul ignore next: Fine.
    function logFailure(message = 'An error occurred') {
      return LOGGER.error.bind(LOGGER, message);
    }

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

    function insertStylesheet(css, elementId) {
      elementId ??= `ROpdebee_${USERSCRIPT_ID}_css`;

      // Skip if already inserted by other script
      if (qsMaybe(`style#${elementId}`) !== null) return;
      const cssElement = h("style", {
        id: elementId
      }, css);
      document.head.insertAdjacentElement('beforeend', cssElement);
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
        {
          // If an error message is defined, we should re-throw with a custom
          // error.
          throw new Error(`${errorMessage}: ${error}`);
        }
      }
    }

    /**
     * Array utility functions.
     */

    function groupBy(array, keyFunction, valueTransform) {
      const map = new Map();
      for (const element of array) {
        const k = keyFunction(element);
        const v = valueTransform(element);
        if (map.has(k)) map.get(k)?.push(v);else map.set(k, [v]);
      }
      return map;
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
    existsInGM('info') ? GM.info : GM_info;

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

    const hasGMXHR =
    // @ts-expect-error GMv3 API.
    typeof GM_xmlHttpRequest !== 'undefined' ||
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

    // Use memoized fetch so that a single page can reuse the same metadata.
    // Don't cache metadata across page loads, as it might change.
    const fetchIAMetadata = memoize(itemId => pRetry(() => getItemMetadata(itemId), {
      retries: 5,
      onFailedAttempt: /* istanbul ignore next: Difficult to cover */({
        error
      }) => {
        LOGGER.warn(`Failed to retrieve IA metadata: ${error.cause}. Retrying…`);
      }
    }));
    async function getCAAInfo(itemId, imageId) {
      const iaManifest = await fetchIAMetadata(itemId);
      const fileNameRegex = new RegExp(`mbid-[a-f0-9-]{36}-${imageId}\\.\\w+$`);
      const imageMetadata = iaManifest.files.find(fileMeta => fileNameRegex.test(fileMeta.name));
      if (imageMetadata === undefined) {
        throw new Error(`Could not find image "${imageId}" in IA manifest`);
      }
      const pageCount = imageMetadata.format.endsWith('PDF') ? await tryGetPDFPageCount(itemId, imageId) : undefined;
      return {
        fileType: imageMetadata.format,
        size: Number.parseInt(imageMetadata.size),
        pageCount
      };
    }
    async function tryGetPDFPageCount(itemId, imageId) {
      const zipListingUrl = `https://archive.org/download/${itemId}/${itemId}-${imageId}_jp2.zip/`;
      const zipListingResponse = await request.get(zipListingUrl);
      const page = parseDOM(zipListingResponse.text, zipListingUrl);

      // Grabbing tbody via `qs` separately so we throw an error in case we can't find it.
      const tbody = qs('tbody', page);
      return qsa('tr', tbody).length - 2; // Decrement the header and the directory entry.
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

    const CAA_ID_REGEX = /(mbid-[a-f\d-]{36})\/mbid-[a-f\d-]{36}-(\d+)/;
    const CAA_DOMAIN = 'coverartarchive.org';
    const IMG_DOMAINS = /^(cover|event)artarchive\.org$/;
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
    function caaUrlToDirectUrl(urlObject) {
      if (IMG_DOMAINS.test(urlObject.host) && /^\/(event|release)\//.test(urlObject.pathname)) {
        const [releaseId, imageName] = urlObject.pathname.split('/').slice(2);
        urlObject.href = `https://archive.org/download/mbid-${releaseId}/mbid-${releaseId}-${imageName}`;
      }
      return urlObject;
    }

    /**
     * Extract the cache key from a cover URL.
     *
     * For release group covers, this will return the thumbnail URL. For other
     * images, it will return the full size URL.
     *
     * @param      {string}  fullSizeUrl   The full size URL.
     * @param      {string}  thumbnailUrl  The thumbnail URL.
     * @return     {string}  Cache key.
     */
    function urlToCacheKey(fullSizeUrl, thumbnailUrl) {
      const urlObject = new URL(fullSizeUrl);

      // Use thumbnail URL as cache key for release group images. If the release group cover
      // is changed, the URL will remain the same, so using the full size URL as the cache
      // key would lead to the cache not being invalidated properly.
      // Ideally, the cache key for RG covers would be the full size URL of the release cover,
      // but we unfortunately cannot get the original image's extension here, so we cannot construct
      // it.
      if (urlObject.host === CAA_DOMAIN && urlObject.pathname.startsWith('/release-group/')) {
        assertDefined(thumbnailUrl, 'Release group image requires a thumbnail URL');
        return thumbnailUrl;
      }

      // For other types of images, we'll use the actual full-size URL rather than
      // the coverartarchive.org redirect, to maximise the ability for caching.
      // For PDFs, we'll also use that URL instead of the derived JP2 image.
      return caaUrlToDirectUrl(urlObject).href;
    }

    /**
     * Transform a URL to a direct full-size URL.
     *
     * @param      {string}  url     The URL to transform.
     * @return     {string}  Direct URL to the image to retrieve dimensions from.
     */
    function urlToDirectImageUrl(url) {
      let urlObject = new URL(url);

      // Transform CAA redirect
      urlObject = caaUrlToDirectUrl(urlObject);

      // For PDF URLs, since we cannot get dimensions of a PDF directly, we'll use
      // a JPEG derived by IA. These are accessible in the derived JP2 ZIP, which
      // we can access transparently. These JPEGs (should) have the same dimensions
      // as the PDF pages. We're only using the first page for now.
      if (urlObject.pathname.endsWith('.pdf')) {
        const [imageName] = urlObject.pathname.split('/').slice(3);
        const imageBasename = imageName.replace(/\.pdf$/, '');
        urlObject.pathname = urlObject.pathname.replace(/\.pdf$/, `_jp2.zip/${imageBasename}_jp2%2F${imageBasename}_0000.jp2`);
        urlObject.search = '?ext=jpg';
      }
      return urlObject.href;
    }

    /**
     * Parse IDs from CAA URLs.
     *
     * @param      {string}            url     The url.
     * @return     {[string, string]}  IA item ID and image ID.
     */
    function parseCAAIDs(url) {
      const urlObject = new URL(url);
      if (IMG_DOMAINS.test(urlObject.host) && /^\/(event|release)\//.test(urlObject.pathname)) {
        const [releaseId, thumbName] = urlObject.pathname.split('/').slice(2);
        const imageId = /^(\d+)/.exec(thumbName)?.[0];
        assertDefined(imageId, 'Malformed URL');
        return [`mbid-${releaseId}`, imageId];
      }
      if (urlObject.host !== 'archive.org') {
        throw new Error('Unsupported URL');
      }
      const matchGroups = CAA_ID_REGEX.exec(urlObject.pathname);
      if (matchGroups === null) {
        LOGGER.error(`Failed to extract image ID from URL ${url}`);
        throw new Error('Invalid URL');
      }
      const [itemId, imageId] = matchGroups.slice(1);
      return [itemId, imageId];
    }
    class CAAImage extends BaseImage {
      itemId;
      imageId;
      constructor(fullSizeUrl, cache, thumbnailUrl) {
        super(urlToDirectImageUrl(fullSizeUrl), cache, urlToCacheKey(fullSizeUrl, thumbnailUrl));
        const [itemId, imageId] = parseCAAIDs(thumbnailUrl ?? fullSizeUrl);
        this.itemId = itemId;
        this.imageId = imageId;
      }
      loadFileInfo() {
        return getCAAInfo(this.itemId, this.imageId);
      }
    }
    class QueuedUploadImage {
      imageElement;
      constructor(imageElement) {
        this.imageElement = imageElement;
      }
      getFileInfo() {
        return Promise.resolve(undefined); // Already displayed on the page by MB itself
      }
      getDimensions() {
        // Image may not have fully loaded yet, in which case its dimensions
        // would be 0x0. Wait for it to finish loading.
        return new Promise(resolve => {
          const onLoad = () => {
            resolve({
              width: this.imageElement.naturalWidth,
              height: this.imageElement.naturalHeight
            });
          };

          // Adding the event listener and then checking the state to make
          // sure that we don't miss the event in between the check and the
          // adding of the listener.
          this.imageElement.addEventListener('load', onLoad);
          if (this.imageElement.complete) {
            this.imageElement.removeEventListener('load', onLoad);
            onLoad();
          }
        });
      }
    }

    function createDimensionsString(imageInfo) {
      return imageInfo.dimensions !== undefined ? `${imageInfo.dimensions.width}×${imageInfo.dimensions.height}` : 'failed :(';
    }
    function createFileInfoString(imageInfo) {
      const details = [];
      if (imageInfo.size !== undefined) {
        details.push(formatFileSize(imageInfo.size));
      }
      if (imageInfo.fileType !== undefined) {
        details.push(imageInfo.fileType);
      }
      if (imageInfo.pageCount !== undefined) {
        details.push(imageInfo.pageCount.toString() + (imageInfo.pageCount === 1 ? ' page' : ' pages'));
      }
      return details.join(', ');
    }
    class BaseDisplayedImage {
      imageElement;
      _labelPlacementAnchor;
      _dimensionsSpan = null;
      _fileInfoSpan = null;
      constructor(imageElement, labelPlacementAnchor) {
        this._labelPlacementAnchor = labelPlacementAnchor ?? imageElement;
        this.imageElement = imageElement;
      }
      get dimensionsSpan() {
        if (this._dimensionsSpan !== null) return this._dimensionsSpan;

        // Possibly already added previously. Shouldn't happen within this script,
        // but can happen in Supercharged CAA Edits.
        this._dimensionsSpan = qsMaybe('span.ROpdebee_dimensions', this.imageElement.parentElement);
        if (this._dimensionsSpan !== null) return this._dimensionsSpan;

        // First time accessing the dimensions, add it now.
        this._dimensionsSpan = h("span", {
          className: "ROpdebee_dimensions"
        });
        this._labelPlacementAnchor.insertAdjacentElement('afterend', this._dimensionsSpan);
        return this._dimensionsSpan;
      }
      get fileInfoSpan() {
        if (this._fileInfoSpan !== null) return this._fileInfoSpan;
        this._fileInfoSpan = qsMaybe('span.ROpdebee_fileInfo', this.imageElement.parentElement);
        if (this._fileInfoSpan !== null) return this._fileInfoSpan;
        this._fileInfoSpan = h("span", {
          className: "ROpdebee_fileInfo"
        });
        this.dimensionsSpan.insertAdjacentElement('afterend', this._fileInfoSpan);
        return this._fileInfoSpan;
      }
    }
    class DisplayedCAAImage extends BaseDisplayedImage {
      image;
      imageInfo = null;
      constructor(imageElement, image) {
        super(imageElement);
        this.image = image;
      }
      async loadAndDisplay() {
        // Don't load dimensions if it's already loaded/currently being loaded
        if (this.imageElement.getAttribute('ROpdebee_lazyDimensions')) {
          return;
        }
        this.displayInfo('pending…');
        try {
          this.imageInfo = await this.image.getImageInfo();
          this.displayInfo(this.createDimensionsString(this.imageInfo), this.createFileInfoString(this.imageInfo));
        } catch (error) {
          LOGGER.error('Failed to load image information', error);
          this.displayInfo('failed :(');
        }
      }
      displayInfo(dimensionsString, fileInfoString) {
        this.imageElement.setAttribute('ROpdebee_lazyDimensions', dimensionsString);
        this.dimensionsSpan.textContent = dimensionsString;
        if (fileInfoString !== undefined) {
          this.fileInfoSpan.textContent = fileInfoString;
        }
      }
      createDimensionsString(imageInfo) {
        return `Dimensions: ${createDimensionsString(imageInfo)}`;
      }
      createFileInfoString(imageInfo) {
        const detailsString = createFileInfoString(imageInfo);
        if (detailsString) {
          return detailsString;
        }
        return undefined;
      }
    }

    /**
     * CAA images contained within an anchor element with `artwork-image` class.
     *
     * The full-size URL is the `href` of that anchor.
     */
    class ArtworkImageAnchorCAAImage extends DisplayedCAAImage {
      constructor(imageElement, cache) {
        const fullSizeUrl = imageElement.closest('a.artwork-image, a.artwork-pdf')?.href;
        assertDefined(fullSizeUrl);
        super(imageElement, new CAAImage(fullSizeUrl, cache, imageElement.src));
      }
    }

    /**
     * CAA images on the cover art tab.
     *
     * Full-size URL needs to be retrieved from the anchors below the image.
     */
    class CoverArtTabCAAImage extends DisplayedCAAImage {
      anchors;
      constructor(imageElement, cache) {
        const container = imageElement.closest('div.artwork-cont');
        assertNonNull(container);
        const anchors = qsa('p.small > a', container);
        const fullSizeUrl = anchors.at(-1).href;
        super(imageElement, new CAAImage(fullSizeUrl, cache));
        this.anchors = anchors;
      }
      async loadAndDisplay() {
        await super.loadAndDisplay();
        if (this.imageInfo?.dimensions === undefined) return;
        const {
          height,
          width
        } = this.imageInfo.dimensions;
        const maxDimension = Math.max(height, width);
        for (const anchor of this.anchors) {
          const resolutionString = /^(\d+)\s*px/.exec(anchor.textContent.trim())?.[1];
          if (resolutionString === undefined) continue;
          const resolution = Number.parseInt(resolutionString);
          if (resolution > maxDimension) {
            anchor.classList.add('unavailable');
          }
        }
      }
    }

    /**
     * CAA images with a `fullSizeURL` property.
     *
     * Intended for backward compatibility with other scripts.
     */
    class CAAImageWithFullSizeURL extends DisplayedCAAImage {
      constructor(imageElement, cache) {
        const fullSizeUrl = imageElement.getAttribute('fullSizeURL');
        assertNonNull(fullSizeUrl);
        super(imageElement, new CAAImage(fullSizeUrl, cache));
      }
    }

    /**
     * Like `ArtworkImageAnchorCAAImage`, but shorter info string.
     */
    class ThumbnailCAAImage extends ArtworkImageAnchorCAAImage {
      createDimensionsString(imageInfo) {
        return createDimensionsString(imageInfo);
      }
    }
    class DisplayedQueuedUploadImage extends BaseDisplayedImage {
      image;

      // No cache, unnecessary to cache.
      constructor(imageElement) {
        super(imageElement, imageElement.parentElement?.lastElementChild);
        this.image = new QueuedUploadImage(imageElement);
      }
      async loadAndDisplay() {
        // Don't display on PDF images
        if (this.imageElement.src.endsWith('/static/images/icons/pdf-icon.png')) return;
        const dimensions = await this.image.getDimensions();
        const infoString = `${dimensions.width}×${dimensions.height}`;
        this.dimensionsSpan.textContent = infoString;
      }
    }
    function displayedCoverArtFactory(image, cache) {
      try {
        if (image.closest('.artwork-cont') !== null) {
          // Release cover art tab
          return new CoverArtTabCAAImage(image, cache);
        } else if (image.closest('.thumb-position') !== null || image.closest('form#set-cover-art') !== null) {
          // Add cover art page, existing images; set-cover-art pages for RG
          return new ThumbnailCAAImage(image, cache);
        } else {
          return new ArtworkImageAnchorCAAImage(image, cache);
        }
      } catch (error) {
        LOGGER.error('Failed to process image', error);
        return undefined;
      }
    }
    const displayInfoWhenInView = (() => {
      // Map image src to DisplayedImage instances. We'll retrieve from this map
      // when the image scrolls into view.
      const imageMap = new Map();
      function inViewCallback(entries) {
        for (const entry of entries) {
          if (entry.intersectionRatio <= 0) continue;
          const image = imageMap.get(entry.target);
          image.loadAndDisplay().catch(logFailure('Failed to process image'));
        }
      }
      const observer = new IntersectionObserver(inViewCallback, {
        root: document
      });
      return image => {
        if (imageMap.has(image.imageElement)) {
          // Already observing
          return;
        }
        imageMap.set(image.imageElement, image);
        observer.observe(image.imageElement);
      };
    })();

    // istanbul ignore file: Covered by other scripts.

    function setupExports(cachePromise) {
      async function getCAAImageInfo(imageUrl) {
        if (new URL(imageUrl).hostname !== 'archive.org') {
          throw new Error('Unsupported URL: Need direct image URL');
        }
        const cache = await cachePromise;
        const image = new CAAImage(imageUrl, cache);
        return image.getImageInfo();
      }
      function getDimensionsWhenInView(imageElement) {
        cachePromise.then(cache => {
          const image = new CAAImageWithFullSizeURL(imageElement, cache);
          displayInfoWhenInView(image);
        }).catch(logFailure(`Something went wrong when attempting to load image info for ${imageElement.src}`));
      }
      async function loadImageDimensions(imageUrl) {
        const imageInfo = await getCAAImageInfo(imageUrl);
        return {
          url: imageUrl,
          ...(imageInfo.dimensions ?? {
            width: 0,
            height: 0
          }),
          size: imageInfo.size,
          format: imageInfo.fileType
        };
      }

      // Expose the function for use in other scripts that may load images.
      window.ROpdebee_getDimensionsWhenInView = getDimensionsWhenInView;
      // Deprecated, use `ROpdebee_getImageInfo` instead.
      window.ROpdebee_loadImageDimensions = loadImageDimensions;
      window.ROpdebee_getCAAImageInfo = getCAAImageInfo;
    }

    const instanceOfAny = (object, constructors) => constructors.some((c) => object instanceof c);

    let idbProxyableTypes;
    let cursorAdvanceMethods;
    // This is a function to prevent it throwing up in node environments.
    function getIdbProxyableTypes() {
        return (idbProxyableTypes ||
            (idbProxyableTypes = [
                IDBDatabase,
                IDBObjectStore,
                IDBIndex,
                IDBCursor,
                IDBTransaction,
            ]));
    }
    // This is a function to prevent it throwing up in node environments.
    function getCursorAdvanceMethods() {
        return (cursorAdvanceMethods ||
            (cursorAdvanceMethods = [
                IDBCursor.prototype.advance,
                IDBCursor.prototype.continue,
                IDBCursor.prototype.continuePrimaryKey,
            ]));
    }
    const transactionDoneMap = new WeakMap();
    const transformCache = new WeakMap();
    const reverseTransformCache = new WeakMap();
    function promisifyRequest(request) {
        const promise = new Promise((resolve, reject) => {
            const unlisten = () => {
                request.removeEventListener('success', success);
                request.removeEventListener('error', error);
            };
            const success = () => {
                resolve(wrap(request.result));
                unlisten();
            };
            const error = () => {
                reject(request.error);
                unlisten();
            };
            request.addEventListener('success', success);
            request.addEventListener('error', error);
        });
        // This mapping exists in reverseTransformCache but doesn't exist in transformCache. This
        // is because we create many promises from a single IDBRequest.
        reverseTransformCache.set(promise, request);
        return promise;
    }
    function cacheDonePromiseForTransaction(tx) {
        // Early bail if we've already created a done promise for this transaction.
        if (transactionDoneMap.has(tx))
            return;
        const done = new Promise((resolve, reject) => {
            const unlisten = () => {
                tx.removeEventListener('complete', complete);
                tx.removeEventListener('error', error);
                tx.removeEventListener('abort', error);
            };
            const complete = () => {
                resolve();
                unlisten();
            };
            const error = () => {
                reject(tx.error || new DOMException('AbortError', 'AbortError'));
                unlisten();
            };
            tx.addEventListener('complete', complete);
            tx.addEventListener('error', error);
            tx.addEventListener('abort', error);
        });
        // Cache it for later retrieval.
        transactionDoneMap.set(tx, done);
    }
    let idbProxyTraps = {
        get(target, prop, receiver) {
            if (target instanceof IDBTransaction) {
                // Special handling for transaction.done.
                if (prop === 'done')
                    return transactionDoneMap.get(target);
                // Make tx.store return the only store in the transaction, or undefined if there are many.
                if (prop === 'store') {
                    return receiver.objectStoreNames[1]
                        ? undefined
                        : receiver.objectStore(receiver.objectStoreNames[0]);
                }
            }
            // Else transform whatever we get back.
            return wrap(target[prop]);
        },
        set(target, prop, value) {
            target[prop] = value;
            return true;
        },
        has(target, prop) {
            if (target instanceof IDBTransaction &&
                (prop === 'done' || prop === 'store')) {
                return true;
            }
            return prop in target;
        },
    };
    function replaceTraps(callback) {
        idbProxyTraps = callback(idbProxyTraps);
    }
    function wrapFunction(func) {
        // Due to expected object equality (which is enforced by the caching in `wrap`), we
        // only create one new func per func.
        // Cursor methods are special, as the behaviour is a little more different to standard IDB. In
        // IDB, you advance the cursor and wait for a new 'success' on the IDBRequest that gave you the
        // cursor. It's kinda like a promise that can resolve with many values. That doesn't make sense
        // with real promises, so each advance methods returns a new promise for the cursor object, or
        // undefined if the end of the cursor has been reached.
        if (getCursorAdvanceMethods().includes(func)) {
            return function (...args) {
                // Calling the original function with the proxy as 'this' causes ILLEGAL INVOCATION, so we use
                // the original object.
                func.apply(unwrap(this), args);
                return wrap(this.request);
            };
        }
        return function (...args) {
            // Calling the original function with the proxy as 'this' causes ILLEGAL INVOCATION, so we use
            // the original object.
            return wrap(func.apply(unwrap(this), args));
        };
    }
    function transformCachableValue(value) {
        if (typeof value === 'function')
            return wrapFunction(value);
        // This doesn't return, it just creates a 'done' promise for the transaction,
        // which is later returned for transaction.done (see idbObjectHandler).
        if (value instanceof IDBTransaction)
            cacheDonePromiseForTransaction(value);
        if (instanceOfAny(value, getIdbProxyableTypes()))
            return new Proxy(value, idbProxyTraps);
        // Return the same value back if we're not going to transform it.
        return value;
    }
    function wrap(value) {
        // We sometimes generate multiple promises from a single IDBRequest (eg when cursoring), because
        // IDB is weird and a single IDBRequest can yield many responses, so these can't be cached.
        if (value instanceof IDBRequest)
            return promisifyRequest(value);
        // If we've already transformed this value before, reuse the transformed value.
        // This is faster, but it also provides object equality.
        if (transformCache.has(value))
            return transformCache.get(value);
        const newValue = transformCachableValue(value);
        // Not all types are transformed.
        // These may be primitive types, so they can't be WeakMap keys.
        if (newValue !== value) {
            transformCache.set(value, newValue);
            reverseTransformCache.set(newValue, value);
        }
        return newValue;
    }
    const unwrap = (value) => reverseTransformCache.get(value);

    /**
     * Open a database.
     *
     * @param name Name of the database.
     * @param version Schema version.
     * @param callbacks Additional callbacks.
     */
    function openDB(name, version, { blocked, upgrade, blocking, terminated } = {}) {
        const request = indexedDB.open(name, version);
        const openPromise = wrap(request);
        if (upgrade) {
            request.addEventListener('upgradeneeded', (event) => {
                upgrade(wrap(request.result), event.oldVersion, event.newVersion, wrap(request.transaction), event);
            });
        }
        if (blocked) {
            request.addEventListener('blocked', (event) => blocked(
            // Casting due to https://github.com/microsoft/TypeScript-DOM-lib-generator/pull/1405
            event.oldVersion, event.newVersion, event));
        }
        openPromise
            .then((db) => {
            if (terminated)
                db.addEventListener('close', () => terminated());
            if (blocking) {
                db.addEventListener('versionchange', (event) => blocking(event.oldVersion, event.newVersion, event));
            }
        })
            .catch(() => { });
        return openPromise;
    }

    const readMethods = ['get', 'getKey', 'getAll', 'getAllKeys', 'count'];
    const writeMethods = ['put', 'add', 'delete', 'clear'];
    const cachedMethods = new Map();
    function getMethod(target, prop) {
        if (!(target instanceof IDBDatabase &&
            !(prop in target) &&
            typeof prop === 'string')) {
            return;
        }
        if (cachedMethods.get(prop))
            return cachedMethods.get(prop);
        const targetFuncName = prop.replace(/FromIndex$/, '');
        const useIndex = prop !== targetFuncName;
        const isWrite = writeMethods.includes(targetFuncName);
        if (
        // Bail if the target doesn't exist on the target. Eg, getAll isn't in Edge.
        !(targetFuncName in (useIndex ? IDBIndex : IDBObjectStore).prototype) ||
            !(isWrite || readMethods.includes(targetFuncName))) {
            return;
        }
        const method = async function (storeName, ...args) {
            // isWrite ? 'readwrite' : undefined gzipps better, but fails in Edge :(
            const tx = this.transaction(storeName, isWrite ? 'readwrite' : 'readonly');
            let target = tx.store;
            if (useIndex)
                target = target.index(args.shift());
            // Must reject if op rejects.
            // If it's a write operation, must reject if tx.done rejects.
            // Must reject with op rejection first.
            // Must resolve with op value.
            // Must handle both promises (no unhandled rejections)
            return (await Promise.all([
                target[targetFuncName](...args),
                isWrite && tx.done,
            ]))[0];
        };
        cachedMethods.set(prop, method);
        return method;
    }
    replaceTraps((oldTraps) => ({
        ...oldTraps,
        get: (target, prop, receiver) => getMethod(target, prop) || oldTraps.get(target, prop, receiver),
        has: (target, prop) => !!getMethod(target, prop) || oldTraps.has(target, prop),
    }));

    const advanceMethodProps = ['continue', 'continuePrimaryKey', 'advance'];
    const methodMap = {};
    const advanceResults = new WeakMap();
    const ittrProxiedCursorToOriginalProxy = new WeakMap();
    const cursorIteratorTraps = {
        get(target, prop) {
            if (!advanceMethodProps.includes(prop))
                return target[prop];
            let cachedFunc = methodMap[prop];
            if (!cachedFunc) {
                cachedFunc = methodMap[prop] = function (...args) {
                    advanceResults.set(this, ittrProxiedCursorToOriginalProxy.get(this)[prop](...args));
                };
            }
            return cachedFunc;
        },
    };
    async function* iterate(...args) {
        // tslint:disable-next-line:no-this-assignment
        let cursor = this;
        if (!(cursor instanceof IDBCursor)) {
            cursor = await cursor.openCursor(...args);
        }
        if (!cursor)
            return;
        cursor = cursor;
        const proxiedCursor = new Proxy(cursor, cursorIteratorTraps);
        ittrProxiedCursorToOriginalProxy.set(proxiedCursor, cursor);
        // Map this double-proxy back to the original, so other cursor methods work.
        reverseTransformCache.set(proxiedCursor, unwrap(cursor));
        while (cursor) {
            yield proxiedCursor;
            // If one of the advancing methods was not called, call continue().
            cursor = await (advanceResults.get(proxiedCursor) || cursor.continue());
            advanceResults.delete(proxiedCursor);
        }
    }
    function isIteratorProp(target, prop) {
        return ((prop === Symbol.asyncIterator &&
            instanceOfAny(target, [IDBIndex, IDBObjectStore, IDBCursor])) ||
            (prop === 'iterate' && instanceOfAny(target, [IDBIndex, IDBObjectStore])));
    }
    replaceTraps((oldTraps) => ({
        ...oldTraps,
        get(target, prop, receiver) {
            if (isIteratorProp(target, prop))
                return iterate;
            return oldTraps.get(target, prop, receiver);
        },
        has(target, prop) {
            return isIteratorProp(target, prop) || oldTraps.has(target, prop);
        },
    }));

    const CACHE_DB_NAME = 'ROpdebee_CAA_Dimensions_Cache';
    const CACHE_DIMENSIONS_STORE_NAME = 'dimensionsStore';
    const CACHE_FILE_INFO_STORE_NAME = 'fileInfoStore';
    const CACHE_ADDED_TIMESTAMP_INDEX = 'addedDatetimeIdx';

    /**
     * Cache DB version.
     *
     * Version history:
     *   1. Original JS version, untyped.
     *   2. Initial TS rewritten version.
     */
    const CACHE_DB_VERSION = 2;
    const CACHE_TIMESTAMP_NAME = 'ROpdebee_Last_Cache_Prune_Check';

    /**
     * Minimum amount of time (in seconds) between two cache cleanup checks.
     */
    const CACHE_CHECK_INTERVAL = 24 * 60 * 60 * 1000; // Daily

    /**
     * Time until a cache entry is marked as stale and deleted.
     */
    const CACHE_STALE_TIME = 14 * 24 * 60 * 60 * 1000; // 2 weeks

    /**
     * Image information cache.
     */

    /**
     * Factory to create `InfoCache` instances depending on browser capabilities.
     *
     * @return     {InfoCache}  The image information cache.
     */
    async function createCache() {
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (window.indexedDB !== undefined) {
        try {
          // Need to await this to ensure we catch errors here and fall back
          // on the dummy cache.
          return await IndexedDBInfoCache.create();
        } catch (error) {
          LOGGER.error('Failed to create IndexedDB-backed image information cache, repeated lookups will be slow!', error);
          // fall through and create a dummy cache
        }
      } else {
        LOGGER.warn('Your browser does not seem to support IndexedDB. A persistent image information cache will not be used, which may result in slower lookups. Consider upgrading to a more modern browser version for improved performance.');
      }
      return new NoInfoCache();
    }

    /**
     * Dummy information cache used when no storage backend is available.
     */
    class NoInfoCache {
      getDimensions() {
        return Promise.resolve(undefined);
      }
      putDimensions() {
        return Promise.resolve();
      }
      getFileInfo() {
        return Promise.resolve(undefined);
      }
      putFileInfo() {
        return Promise.resolve();
      }
    }

    /**
     * Image information cache backed by an IndexedDB instance.
     */
    class IndexedDBInfoCache {
      database;
      constructor(database) {
        this.database = database;
      }
      static async create() {
        return new Promise((resolve, reject) => {
          let wasBlocked = false;
          const databasePromise = openDB(CACHE_DB_NAME, CACHE_DB_VERSION, {
            // eslint-disable-next-line @typescript-eslint/no-misused-promises -- Fairly sure it awaits this.
            async upgrade(database, oldVersion, newVersion, tx) {
              LOGGER.info(`Creating or upgrading IndexedDB cache version ${newVersion}`);
              if (oldVersion < 1) {
                // Unopened, create the original stores
                const dimensionsStore = database.createObjectStore(CACHE_DIMENSIONS_STORE_NAME);
                dimensionsStore.createIndex(CACHE_ADDED_TIMESTAMP_INDEX, 'addedDatetime');
                const fileInfoStore = database.createObjectStore(CACHE_FILE_INFO_STORE_NAME);
                fileInfoStore.createIndex(CACHE_ADDED_TIMESTAMP_INDEX, 'addedDatetime');
                return;
              }
              while (oldVersion < newVersion) {
                LOGGER.info(`Upgrading IndexedDB cache from version ${oldVersion} to ${oldVersion + 1}`);
                const migrator = DatabaseMigrations[oldVersion];
                await migrator(database, tx);
                oldVersion++;
              }
            },
            /* Upgrade mechanism
             * =================
             *
             * When carrying out schema changes, the database needs to be locked. The browser takes care of this.
             * However, when earlier versions of the DB are still open, the request which is supposed to carry out
             * the schema change is blocked, and the blocked handler on the new DB will be called. Simultaneously,
             * the blocking handler will be called on the old DB. This can happen when two tabs are open that use the DB,
             * which is likely to happen for this script.
             *
             * Typically, DBs are set up in a way that the old instance will close itself to allow the schema change
             * to occur. Scenario:
             *  1. Tab 1 has open connection to DB v1.
             *  2. User updates script to new DB v2.
             *  3. Tab 2 tries to open DB v2. `blocked` is called in tab 2, `blocking` is called in tab 1.
             *
             * Ideally:
             *  4. Tab 1's `blocking` closes connection to DB v1 and any further modification attempts will fail.
             *  5. Tab 2 is unblocked, its `upgrade` will be called and it can perform the schema change.
             *
             * However, older versions of this script **do not** have a `blocking` listener and will not close the DB.
             * This may prevent the new DB from opening indefinitely. Although we made an update to the old script to
             * close the DB when it's blocking, it is not guaranteed that this update has been applied for everyone.
             * Therefore, in the new script versions, when we notice that the request to perform a schema change is
             * blocked, we fail the creation of the cache and fall back on no cache immediately without waiting to
             * be unblocked. Whenever we get unblocked, we'll still perform the schema change, but the tab will
             * continue without cache regardless.
             *
             * For newer versions of scripts, which do have a `blocking` listener, it seems that the `blocked` handler
             * isn't called as long as the `blocking` handlers of the old DB instances immediately close the DB.
             * Tested only on Firefox though.
             */
            blocked() {
              // Some other tab is preventing us from carrying out the required schema change.
              // Fail and continue without cache.

              // When unblocked, this may still perform the upgrade.
              // However, it shouldn't attempt to resolve an already-rejected
              // promise, so make sure it doesn't.
              wasBlocked = true;
              reject(new Error('Required schema change on cache DB is blocked by an older version of the script. Please close or reload any other tab on which this script is running'));
            },
            blocking() {
              // We're preventing a new version of the script from carrying out a schema change.
              // Close this DB instance to allow the other tab to perform the schema change.

              // This will only be called after the DB was created successfully,
              // so this variable will have been initialised.
              LOGGER.warn('Closing DB for schema change in other tab');
              databasePromise.then(database => {
                database.close();
              }).catch(logFailure('Failed to close database'));
            }
          });

          // When database opened successfully, return it if we didn't already
          // reject before.
          databasePromise.then(async database => {
            LOGGER.debug('Successfully opened IndexedDB cache');
            await maybePruneDatabase(database);
            if (!wasBlocked) {
              resolve(new IndexedDBInfoCache(database));
            }
          }).catch(reject);
        });
      }
      async get(storeName, imageUrl) {
        try {
          const cachedResult = await this.database.get(storeName, imageUrl);
          if (cachedResult !== undefined) {
            LOGGER.debug(`${imageUrl}: Cache hit`);
          } else {
            LOGGER.debug(`${imageUrl}: Cache miss`);
          }
          return cachedResult;
        } catch (error) /* istanbul ignore next: Difficult to cover */{
          LOGGER.error(`Failed to load ${imageUrl} from cache`, error);
          throw error;
        }
      }
      async put(storeName, imageUrl, value) {
        try {
          await this.database.put(storeName, {
            ...value,
            addedDatetime: Date.now()
          }, imageUrl);
          LOGGER.debug(`Successfully stored ${imageUrl} in cache`);
        } catch (error) /* istanbul ignore next: Difficult to cover */{
          LOGGER.error(`Failed to store ${imageUrl} in cache`, error);
        }
      }
      async getDimensions(imageUrl) {
        return this.get(CACHE_DIMENSIONS_STORE_NAME, imageUrl);
      }
      async putDimensions(imageUrl, dimensions) {
        return this.put(CACHE_DIMENSIONS_STORE_NAME, imageUrl, dimensions);
      }
      async getFileInfo(imageUrl) {
        return this.get(CACHE_FILE_INFO_STORE_NAME, imageUrl);
      }
      async putFileInfo(imageUrl, fileInfo) {
        return this.put(CACHE_FILE_INFO_STORE_NAME, imageUrl, fileInfo);
      }
    }
    async function maybePruneDatabase(database) {
      const lastPruneTimestamp = Number.parseInt(localStorage.getItem(CACHE_TIMESTAMP_NAME) ?? '0');
      const timeSinceLastPrune = Date.now() - lastPruneTimestamp;
      if (timeSinceLastPrune < CACHE_CHECK_INTERVAL) {
        LOGGER.debug(`Cache was last pruned at ${new Date(lastPruneTimestamp)}, pruning is unnecessary`);
        return;
      }
      LOGGER.info('Pruning stale entries from cache');
      const pruneRange = IDBKeyRange.upperBound(Date.now() - CACHE_STALE_TIME);
      async function iterateAndPrune(storeName) {
        let cursor = await database.transaction(storeName, 'readwrite').store.index(CACHE_ADDED_TIMESTAMP_INDEX).openCursor(pruneRange);
        while (cursor !== null) {
          LOGGER.debug(`Removing ${cursor.key} (added at ${new Date(cursor.value.addedDatetime)})`);
          await cursor.delete();
          cursor = await cursor.continue();
        }
      }
      await iterateAndPrune(CACHE_DIMENSIONS_STORE_NAME);
      await iterateAndPrune(CACHE_FILE_INFO_STORE_NAME);
      LOGGER.debug('Done pruning stale entries');
      localStorage.setItem(CACHE_TIMESTAMP_NAME, Date.now().toString());
    }

    // Legacy stuff

    /**
     * Map of database migrations, indexed by current version.
     */
    const DatabaseMigrations = {
      // JS version to TS version
      1: async function (database, tx) {
        // Retrieve all existing values, drop and recreate the store, and reinsert all.
        // We can't update the values in-place since v1 uses a keypath and expects
        // the URL in the values, whereas v2 does not support that.
        const txV1 = tx;
        const databaseV1 = database;
        const oldRecords = await txV1.objectStore('cacheStore').getAll();
        databaseV1.deleteObjectStore('cacheStore');

        // Create new stores and indices
        const newDimensionsStore = database.createObjectStore(CACHE_DIMENSIONS_STORE_NAME);
        const newFileInfoStore = database.createObjectStore(CACHE_FILE_INFO_STORE_NAME);
        newDimensionsStore.createIndex(CACHE_ADDED_TIMESTAMP_INDEX, 'addedDatetime');
        newFileInfoStore.createIndex(CACHE_ADDED_TIMESTAMP_INDEX, 'addedDatetime');

        // Transfer the old records
        await Promise.all(oldRecords.map(async rec => {
          await tx.objectStore(CACHE_DIMENSIONS_STORE_NAME).put({
            width: rec.width,
            height: rec.height,
            addedDatetime: rec.added_datetime
          }, rec.url);
          await tx.objectStore(CACHE_FILE_INFO_STORE_NAME).put({
            size: rec.size,
            fileType: rec.format,
            addedDatetime: rec.added_datetime
          }, rec.url);
        }));
      }
    };

    var css = "div.thumb-position{height:auto;display:flex;flex-direction:column}.image-position{display:flex;flex-direction:row;flex-wrap:wrap}div.thumb-position>div:last-of-type::before{margin-bottom:auto}div.thumb-position>div:last-of-type{margin-top:auto;padding-top:5px}div.thumb-position img{display:block;margin:auto}#sidebar .cover-art.present{min-height:244px}span.cover-art-image,span.artwork-image{display:inline-block}span.ROpdebee_dimensions,span.ROpdebee_fileInfo{display:block}a.artwork-image span.ROpdebee_dimensions,a.artwork-image span.ROpdebee_fileInfo,a.artwork-pdf span.ROpdebee_dimensions,a.artwork-pdf span.ROpdebee_fileInfo{text-align:center}td.edit-cover-art span.ROpdebee_dimensions,td.edit-cover-art span.ROpdebee_fileInfo,td.edit-event-art span.ROpdebee_dimensions,td.edit-event-art span.ROpdebee_fileInfo{max-width:250px}div.thumb-position span.ROpdebee_dimensions,div.thumb-position span.ROpdebee_fileInfo{text-align:center;font-size:smaller}div.thumb-position span.ROpdebee_dimensions{padding-top:.5em}div.thumb-position span.ROpdebee_fileInfo{padding-bottom:.5em}img.uploader-preview-column>span.ROpdebee_dimensions{display:inline}.artwork-cont a.unavailable{color:gray;text-decoration:line-through}";

    var CHANGELOG_URL = "https://github.com/ROpdebee/mb-userscripts/blob/dist/mb_caa_dimensions.changelog.md";

    var USERSCRIPT_FEATURE_HISTORY = [{"versionAdded":"2026.2.19","description":"gray out thumbnail sizes that are unavailable"},{"versionAdded":"2024.7.25","description":"add support for new event art archive (EAA)"},{"versionAdded":"2022.7.3","description":"PDF dimensions and page count"}];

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

    // Query for the span element containing the cover art image.
    // Old class name is "cover-art-image", new (since beta.MBS of May 24 2024) is "artwork-image".
    // TODO: Change this when new class name lands in production MBS.
    const ARTWORK_QUERY = '.cover-art-image, .artwork-image';
    function processPageChange(mutations, cache) {
      const addedNodes = mutations.flatMap(mutation => [...mutation.addedNodes]);
      for (const addedNode of addedNodes) {
        if (!(addedNode instanceof HTMLImageElement)) continue;
        const displayedImage = displayedCoverArtFactory(addedNode, cache);
        if (displayedImage !== undefined) {
          displayInfoWhenInView(displayedImage);
        }
      }
    }
    function observeQueuedUploads(queuedUploadTable) {
      const queuedUploadObserver = new MutationObserver(mutations => {
        const addedNodes = mutations.flatMap(mutation => [...mutation.addedNodes]);
        // Looking for additions of table rows, this indicates a newly queued upload.
        for (const addedNode of addedNodes) {
          if (!(addedNode instanceof HTMLTableRowElement)) continue;
          const image = qsMaybe('img', addedNode);
          if (image !== null) {
            displayInfoWhenInView(new DisplayedQueuedUploadImage(image));
          }
        }
      });
      queuedUploadObserver.observe(qs('tbody', queuedUploadTable), {
        childList: true
      });
    }
    function detectAndObserveImages(cache) {
      // MB's react lazily loads images, and this might run before it was able
      // to insert the <img> elements. So we'll use a mutation observer and
      // process the image whenever it gets added.
      const imageLoadObserver = new MutationObserver(mutations => {
        processPageChange(mutations, cache);
      });
      for (const container of qsa(ARTWORK_QUERY)) {
        // Seems to cover all possible cover art images except for queued upload thumbnails
        const imageElement = qsMaybe('img', container);

        // Cover art not available or not loaded by react yet.
        if (imageElement === null) {
          imageLoadObserver.observe(container, {
            childList: true
          });
        } else {
          const displayedImage = displayedCoverArtFactory(imageElement, cache);
          if (!displayedImage) continue;
          displayInfoWhenInView(displayedImage);
        }
      }

      // Listen for new queued uploads on "add cover art" pages
      const queuedUploadTable = qsMaybe('#add-cover-art > table');
      if (queuedUploadTable !== null) {
        observeQueuedUploads(queuedUploadTable);
      }
    }
    const cachePromise = createCache();
    // Need to setup the exports before we wait for the cache promise to resolve,
    // since otherwise the exports might not yet be available for scripts that
    // might need them.
    setupExports(cachePromise);
    onDocumentLoaded(() => {
      insertStylesheet(css);
      cachePromise.then(cache => {
        detectAndObserveImages(cache);
      }).catch(logFailure());
    });

})();
