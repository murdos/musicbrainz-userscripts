import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as vm from 'node:vm';

import { JSDOM } from 'jsdom';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');

type AjaxRequest = {
    url: string;
    headers: Record<string, string>;
    error: (jqXHR: { status: number }, textStatus: string, errorThrown: string) => void;
};

type ParseDiscogsRelease = (discogsRelease: Record<string, unknown>) => Record<string, unknown>;

// jQuery 2.x exports a factory when there is no global window; this is the version the userscript @requires.
const jqueryFactory = createRequire(import.meta.url)('jquery') as (window: Window) => {
    ajax: (options: AjaxRequest) => void;
    fn: { ready: () => unknown };
    fx: { off: boolean };
};

export function loadParseDiscogsRelease() {
    // #release-stats is one of the sidebar anchors insertMbUI() looks for
    const dom = new JSDOM('<!doctype html><html><body><div id="release-stats"></div></body></html>');
    const ajaxRequests: AjaxRequest[] = [];
    const jQuery = jqueryFactory(dom.window as unknown as Window);
    // userscript bootstrapping is not needed for unit tests
    jQuery.fn.ready = function ready() {
        return this;
    };
    jQuery.fx.off = true;
    // Records the request instead of sending it: tests assert on it and call its callbacks.
    jQuery.ajax = options => {
        ajaxRequests.push(options);
    };

    function MBLinks(this: { resolveMBID: () => string }) {
        this.resolveMBID = function resolveMBID() {
            return '';
        };
    }

    const tokenStore: Record<string, string> = {};
    const GM_getValue = (key: string, defaultValue: string) => tokenStore[key] ?? defaultValue;
    const GM_setValue = (key: string, value: string) => {
        tokenStore[key] = value;
    };

    const sandbox: vm.Context & {
        parseDiscogsRelease?: ParseDiscogsRelease;
        getDiscogsToken?: () => string;
        setDiscogsToken?: (token: string) => void;
        insertDiscogsTokenSection?: (current_page_key: string, message?: string) => void;
        getDiscogsLinkKey?: (url: string) => string | false;
        console: Console;
    } = {
        console,
        jQuery,
        $: jQuery,
        MBLinks,
        GM_getValue,
        GM_setValue,
        document: dom.window.document,
        window: dom.window,
        module: { exports: {} },
    };

    sandbox['this'] = sandbox;
    vm.createContext(sandbox);

    for (const lib of ['logger.js', 'mbimport.js']) {
        vm.runInContext(fs.readFileSync(path.join(ROOT, 'lib', lib), 'utf8'), sandbox);
    }

    let script = fs.readFileSync(path.join(ROOT, 'discogs_importer.user.js'), 'utf8');
    script = script.replace(/^\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==\r?\n/, '');
    script = script.replace(/\r\n/g, '\n');

    vm.runInContext(script, sandbox);

    const parseDiscogsRelease = sandbox.parseDiscogsRelease;
    const getDiscogsToken = sandbox.getDiscogsToken;
    const setDiscogsToken = sandbox.setDiscogsToken;
    const insertDiscogsTokenSection = sandbox.insertDiscogsTokenSection;
    const getDiscogsLinkKey = sandbox.getDiscogsLinkKey;
    if (
        typeof parseDiscogsRelease !== 'function' ||
        typeof getDiscogsToken !== 'function' ||
        typeof setDiscogsToken !== 'function' ||
        typeof insertDiscogsTokenSection !== 'function' ||
        typeof getDiscogsLinkKey !== 'function'
    ) {
        throw new Error('discogs_importer.user.js was not loaded');
    }

    return {
        parseDiscogsRelease(discogsRelease: Record<string, unknown>): Record<string, unknown> {
            const log = sandbox.console.log;
            sandbox.console.log = function noop() {};
            try {
                return parseDiscogsRelease(discogsRelease);
            } finally {
                sandbox.console.log = log;
            }
        },
        getDiscogsToken,
        setDiscogsToken,
        insertDiscogsTokenSection,
        getDiscogsLinkKey,
        document: dom.window.document,
        ajaxRequests,
    };
}
