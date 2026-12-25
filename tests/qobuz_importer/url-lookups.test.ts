import fs from 'node:fs';
import vm from 'node:vm';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MBLinks } from '~/lib/mblinks';

type QobuzHelpers = {
    getQobuzEntityId: (url: string, mbType: string) => string | null;
    getQobuzUrlRegex: (entityId: string, mbType: string) => string | null;
    getQobuzDestinationUrls: (url: URL, locale: string) => Record<string, string> | null;
};

function loadQobuzHelpers(): QobuzHelpers {
    const source = fs.readFileSync(new URL('../../qobuz_importer.user.js', import.meta.url), 'utf8');
    const jquery = Object.assign(
        () => ({
            on() {},
            ready() {},
        }),
        {
            noConflict: () => jquery,
        },
    );
    const context = {
        URL,
        document: {},
        jQuery: jquery,
    };
    vm.runInNewContext(`${source}\nglobalThis.qobuzHelpers = { getQobuzEntityId, getQobuzUrlRegex, getQobuzDestinationUrls };`, context);
    return (context as typeof context & { qobuzHelpers: QobuzHelpers }).qobuzHelpers;
}

const helpers = loadQobuzHelpers();

describe('Qobuz link switcher', () => {
    it('preserves the localized store album URL and removes tracking parameters', () => {
        const store = 'https://www.qobuz.com/us-en/album/graceful-voyager-the-american-dollar/rnelwg6afivbz';
        expect(helpers.getQobuzDestinationUrls(new URL(`${store}?utm_source=test`), 'fr-fr')).toEqual({
            Store: store,
            Open: 'https://open.qobuz.com/album/rnelwg6afivbz',
            Play: 'https://play.qobuz.com/album/rnelwg6afivbz',
        });
    });

    it.each(['open', 'play'])('generates store URLs from %s album and artist IDs', host => {
        expect(helpers.getQobuzDestinationUrls(new URL(`https://${host}.qobuz.com/album/1234567890123`), 'us-en')).toEqual({
            Store: 'https://www.qobuz.com/us-en/album/-/1234567890123',
            Open: 'https://open.qobuz.com/album/1234567890123',
            Play: 'https://play.qobuz.com/album/1234567890123',
        });
        expect(helpers.getQobuzDestinationUrls(new URL(`https://${host}.qobuz.com/artist/1241844`), 'us-en')).toEqual({
            Store: 'https://www.qobuz.com/us-en/interpreter/-/1241844',
            Open: 'https://open.qobuz.com/artist/1241844',
            Play: 'https://play.qobuz.com/artist/1241844',
        });
    });

    it('does not render on unrelated player routes', () => {
        expect(helpers.getQobuzDestinationUrls(new URL('https://play.qobuz.com/discover'), 'fr-fr')).toBeNull();
    });
});

describe('Qobuz URL lookup regexes', () => {
    it.each([
        ['https://www.qobuz.com/nl-nl/interpreter/marcu-rares/8365719', 'artist', '8365719'],
        ['https://www.qobuz.com/interpreter/marcu-rares/8365719', 'artist', '8365719'],
        ['https://open.qobuz.com/artist/8365719', 'artist', '8365719'],
        ['https://play.qobuz.com/artist/8365719', 'artist', '8365719'],
        ['https://www.qobuz.com/us-en/album/salvaging-the-future-dean-de-benedictis/ki3mxj3oly9vd', 'release', 'ki3mxj3oly9vd'],
        ['https://www.qobuz.com/album/salvaging-the-future-dean-de-benedictis/ki3mxj3oly9vd', 'release', 'ki3mxj3oly9vd'],
        ['https://open.qobuz.com/album/ki3mxj3oly9vd', 'release', 'ki3mxj3oly9vd'],
        ['https://play.qobuz.com/album/ki3mxj3oly9vd', 'release', 'ki3mxj3oly9vd'],
        ['https://www.qobuz.com/nl-nl/label/london-records-because-ltd/download-streaming-albums/4899837', 'label', '4899837'],
        ['https://www.qobuz.com/label/london-records-because-ltd/download-streaming-albums/4899837', 'label', '4899837'],
        ['https://play.qobuz.com/label/4899837', 'label', '4899837'],
    ])('extracts %s', (url, mbType, expectedId) => {
        expect(helpers.getQobuzEntityId(url, mbType)).toBe(expectedId);
    });

    it.each([
        [
            'artist',
            '8365719',
            [
                'https://www.qobuz.com/nl-nl/interpreter/marcu-rares/8365719',
                'https://www.qobuz.com/interpreter/marcu-rares/8365719',
                'https://open.qobuz.com/artist/8365719',
                'https://play.qobuz.com/artist/8365719',
            ],
        ],
        [
            'release',
            'ki3mxj3oly9vd',
            [
                'https://www.qobuz.com/us-en/album/salvaging-the-future-dean-de-benedictis/ki3mxj3oly9vd',
                'https://www.qobuz.com/album/salvaging-the-future-dean-de-benedictis/ki3mxj3oly9vd',
                'https://open.qobuz.com/album/ki3mxj3oly9vd',
                'https://play.qobuz.com/album/ki3mxj3oly9vd',
            ],
        ],
        [
            'label',
            '4899837',
            [
                'https://www.qobuz.com/nl-nl/label/london-records-because-ltd/download-streaming-albums/4899837',
                'https://www.qobuz.com/label/london-records-because-ltd/download-streaming-albums/4899837',
                'https://play.qobuz.com/label/4899837',
            ],
        ],
    ])('matches all %s lookup forms in one expression', (mbType, id, urls) => {
        const source = helpers.getQobuzUrlRegex(id, mbType);
        expect(source).not.toBeNull();
        const regex = new RegExp(`^(?:${source})$`);
        urls.forEach(url => {
            expect(regex.test(url)).toBe(true);
        });
        expect(regex.test(`https://playqobuz.com/${mbType}/${id}`)).toBe(false);
    });
});

describe('MBLinks regex URL search', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('localStorage', {
            getItem: vi.fn(() => null),
            key: vi.fn(() => null),
            length: 0,
            removeItem: vi.fn(),
            setItem: vi.fn(),
        });
    });

    afterEach(() => {
        vi.clearAllTimers();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('resolves discovered resources to obtain relationships missing from search results', async () => {
        const requestedUrls: string[] = [];
        const fetchMock = vi
            .fn()
            .mockImplementationOnce((input: string) => {
                requestedUrls.push(input);
                return Promise.resolve({
                    ok: true,
                    json: () =>
                        Promise.resolve({
                            count: 1,
                            offset: 0,
                            urls: [
                                {
                                    resource: 'https://www.qobuz.com/us-en/label/supply-room-records/download-streaming-albums/2777001',
                                },
                            ],
                        }),
                });
            })
            .mockImplementationOnce((input: string) => {
                requestedUrls.push(input);
                return Promise.resolve({
                    ok: true,
                    json: () =>
                        Promise.resolve({
                            resource: 'https://www.qobuz.com/us-en/label/supply-room-records/download-streaming-albums/2777001',
                            relations: [
                                {
                                    label: { id: '42d8e9b8-e60e-4588-895a-ee80709bc6cc' },
                                    ended: false,
                                },
                            ],
                        }),
                });
            });
        vi.stubGlobal('fetch', fetchMock);
        const insert = vi.fn();
        const complete = vi.fn();
        const mblinks = new MBLinks('QOBUZ_TEST');
        const urlRegex = helpers.getQobuzUrlRegex('2777001', 'label');

        mblinks.searchAndDisplayMbLinksByRegex([
            {
                url: 'https://play.qobuz.com/label/2777001',
                url_regex: urlRegex!,
                mb_type: 'label',
                insert_func: insert,
                complete_func: complete,
                key: 'qobuz:label:2777001',
            },
        ]);
        await vi.advanceTimersByTimeAsync(2000);

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(decodeURIComponent(requestedUrls[0]!)).toContain('query=url:/');
        expect(decodeURIComponent(requestedUrls[1]!)).toContain(
            'resource=https://www.qobuz.com/us-en/label/supply-room-records/download-streaming-albums/2777001&inc=label-rels',
        );
        expect(insert).toHaveBeenCalledWith(expect.stringContaining('/label/42d8e9b8-e60e-4588-895a-ee80709bc6cc'));
        expect(complete).toHaveBeenCalledWith({ found: true, status: 'success' });
        expect(mblinks.resolveMBID('qobuz:label:2777001')).toBe('42d8e9b8-e60e-4588-895a-ee80709bc6cc');
    });

    it('reports a successful lookup with no matching entity', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(() =>
                Promise.resolve({
                    ok: false,
                    status: 404,
                }),
            ),
        );
        const complete = vi.fn();
        const mblinks = new MBLinks('NO_MATCH_TEST');

        mblinks.searchAndDisplayMbLinks([
            {
                url: 'https://example.com/release',
                mb_type: 'release',
                insert_func: vi.fn(),
                complete_func: complete,
            },
        ]);
        await vi.advanceTimersByTimeAsync(1000);

        expect(complete).toHaveBeenCalledWith({ found: false, status: 'success' });
    });

    it('reports a terminal failure to all subscribers and allows a new lookup', async () => {
        const { promise, resolve } = Promise.withResolvers<Response>();
        const fetchMock = vi
            .fn<typeof fetch>()
            .mockReturnValueOnce(promise)
            .mockResolvedValueOnce(new Response(null, { status: 404 }));
        vi.stubGlobal('fetch', fetchMock);
        const firstComplete = vi.fn();
        const duplicateComplete = vi.fn();
        const nextComplete = vi.fn();
        const mblinks = new MBLinks('FAILED_LOOKUP_TEST');
        const query = { url: 'https://example.com/release', mb_type: 'release', insert_func: vi.fn() };

        mblinks.searchAndDisplayMbLinks([{ ...query, complete_func: firstComplete }]);
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        mblinks.searchAndDisplayMbLinks([{ ...query, complete_func: duplicateComplete }]);

        resolve(new Response(null, { status: 400 }));
        await vi.advanceTimersByTimeAsync(0);
        for (const complete of [firstComplete, duplicateComplete]) {
            expect(complete).toHaveBeenCalledExactlyOnceWith({ found: false, status: 'error' });
        }
        expect(fetchMock).toHaveBeenCalledTimes(1);

        mblinks.searchAndDisplayMbLinks([{ ...query, complete_func: nextComplete }]);
        await vi.advanceTimersByTimeAsync(1000);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(nextComplete).toHaveBeenCalledExactlyOnceWith({ found: false, status: 'success' });
    });

    it('shares a retrying lookup with a subscriber that arrives during backoff', async () => {
        const resource = 'https://example.com/release';
        const releaseId = 'c2c43990-6a04-48eb-90cf-cc82138a5894';
        const fetchMock = vi
            .fn<typeof fetch>()
            .mockResolvedValueOnce(new Response(null, { status: 503, headers: { 'Retry-After': '2' } }))
            .mockResolvedValueOnce(Response.json({ resource, relations: [{ release: { id: releaseId } }] }));
        vi.stubGlobal('fetch', fetchMock);
        const first = { url: resource, mb_type: 'release', insert_func: vi.fn(), complete_func: vi.fn() };
        const duplicate = { ...first, insert_func: vi.fn(), complete_func: vi.fn() };
        const mblinks = new MBLinks('RETRYING_LOOKUP_TEST');

        mblinks.searchAndDisplayMbLinks([first]);
        await vi.advanceTimersByTimeAsync(1000);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        mblinks.searchAndDisplayMbLinks([duplicate]);
        await vi.advanceTimersByTimeAsync(999);
        expect(first.complete_func).not.toHaveBeenCalled();
        expect(duplicate.complete_func).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(1);
        for (const subscriber of [first, duplicate]) {
            expect(subscriber.insert_func).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(`/release/${releaseId}`));
            expect(subscriber.complete_func).toHaveBeenCalledExactlyOnceWith({ found: true, status: 'success' });
        }
        await vi.advanceTimersByTimeAsync(1000);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('reports a failure from the relationship stage of a regex lookup', async () => {
        const fetchMock = vi
            .fn()
            .mockImplementationOnce(() =>
                Promise.resolve({
                    ok: true,
                    status: 200,
                    json: () =>
                        Promise.resolve({
                            count: 1,
                            offset: 0,
                            urls: [{ resource: 'https://example.com/release' }],
                        }),
                }),
            )
            .mockImplementationOnce(() => Promise.resolve({ ok: false, status: 400 }));
        vi.stubGlobal('fetch', fetchMock);
        const complete = vi.fn();
        const mblinks = new MBLinks('FAILED_REGEX_LOOKUP_TEST');

        mblinks.searchAndDisplayMbLinksByRegex([
            {
                url: 'https://example.com/release',
                url_regex: String.raw`https:\/\/example\.com\/release`,
                mb_type: 'release',
                insert_func: vi.fn(),
                complete_func: complete,
            },
        ]);
        await vi.advanceTimersByTimeAsync(2000);

        expect(complete).toHaveBeenCalledWith({ found: false, status: 'error' });
    });

    it('keeps retries at least one second apart from other requests', async () => {
        const requestTimes: number[] = [];
        const fetchMock = vi
            .fn()
            .mockImplementationOnce(() => {
                requestTimes.push(Date.now());
                return Promise.resolve({ ok: false, status: 503 });
            })
            .mockImplementation(() => {
                requestTimes.push(Date.now());
                return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
            });
        vi.stubGlobal('fetch', fetchMock);
        const mblinks = new MBLinks('QOBUZ_RETRY_TEST');

        mblinks.getJSONWithRetry('first', vi.fn());
        mblinks.getJSONWithRetry('second', vi.fn());
        await vi.advanceTimersByTimeAsync(3000);

        expect(fetchMock).toHaveBeenCalledTimes(3);
        expect(requestTimes[1]! - requestTimes[0]!).toBeGreaterThanOrEqual(1000);
        expect(requestTimes[2]! - requestTimes[1]!).toBeGreaterThanOrEqual(1000);
    });

    it('does not start another request while the current request is still in flight', async () => {
        let finishFirstRequest!: (response: { ok: boolean; status: number; json: () => Promise<object> }) => void;
        const fetchMock = vi
            .fn()
            .mockImplementationOnce(
                () =>
                    new Promise(resolve => {
                        finishFirstRequest = resolve;
                    }),
            )
            .mockImplementationOnce(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) }));
        vi.stubGlobal('fetch', fetchMock);
        const mblinks = new MBLinks('MBLINKS_IN_FLIGHT_TEST');

        mblinks.getJSONWithRetry('first', vi.fn());
        mblinks.getJSONWithRetry('second', vi.fn());
        await vi.advanceTimersByTimeAsync(10_000);

        expect(fetchMock).toHaveBeenCalledTimes(1);

        finishFirstRequest({ ok: true, status: 200, json: () => Promise.resolve({}) });
        await vi.advanceTimersByTimeAsync(0);

        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('keeps retrying 503 responses with exponential backoff', async () => {
        const requestTimes: number[] = [];
        const fetchMock = vi.fn(() => {
            requestTimes.push(Date.now());
            const ok = requestTimes.length === 6;
            return Promise.resolve({ ok, status: ok ? 200 : 503, json: () => Promise.resolve({}) });
        });
        vi.stubGlobal('fetch', fetchMock);
        const mblinks = new MBLinks('QOBUZ_BACKOFF_TEST');

        mblinks.getJSONWithRetry('request', vi.fn());
        await vi.advanceTimersByTimeAsync(32_000);

        expect(fetchMock).toHaveBeenCalledTimes(6);
        expect(requestTimes.map((time, index) => (index === 0 ? 0 : time - requestTimes[index - 1]!))).toEqual([
            0, 1000, 2000, 4000, 8000, 16_000,
        ]);
    });

    it('pauses queued requests until the server-provided rate-limit reset', async () => {
        vi.setSystemTime('2026-09-15T00:00:00Z');
        const requests: { time: number; url: string }[] = [];
        const xmlHttpRequest = vi.fn(
            (details: {
                onload: (response: {
                    response: Record<string, unknown>;
                    responseHeaders: string;
                    responseText: string;
                    status: number;
                }) => void;
                url: string;
            }) => {
                requests.push({ time: Date.now(), url: details.url });
                const isRateLimitedResponse = requests.length === 1;
                details.onload({
                    status: isRateLimitedResponse ? 503 : 200,
                    response: {},
                    responseText: '',
                    responseHeaders: isRateLimitedResponse
                        ? 'Date: Tue, 15 Sep 2026 00:00:00 GMT\r\nX-RateLimit-Reset: 1789430410\r\nX-RateLimit-Remaining: 12\r\n'
                        : '',
                });
            },
        );
        vi.stubGlobal('GM', { xmlHttpRequest });
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const mblinks = new MBLinks('QOBUZ_RATE_LIMIT_RESET_TEST');

        mblinks.getJSONWithRetry('first', vi.fn());
        mblinks.getJSONWithRetry('second', vi.fn());
        await vi.advanceTimersByTimeAsync(9_999);

        expect(requests).toEqual([{ time: Date.parse('2026-09-15T00:00:00Z'), url: 'first' }]);

        await vi.advanceTimersByTimeAsync(1_001);

        expect(requests.map(request => [request.time - Date.parse('2026-09-15T00:00:00Z'), request.url])).toEqual([
            [0, 'first'],
            [10_000, 'first'],
            [11_000, 'second'],
        ]);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('retries status-less userscript request failures with queue-wide backoff', async () => {
        const requests: { time: number; url: string }[] = [];
        let failedOnce = false;
        const xmlHttpRequest = vi.fn(
            (details: {
                onerror: () => void;
                onload: (response: {
                    response: Record<string, unknown>;
                    responseHeaders: string;
                    responseText: string;
                    status: number;
                }) => void;
                url: string;
            }) => {
                requests.push({ time: Date.now(), url: details.url });
                if (!failedOnce) {
                    failedOnce = true;
                    details.onerror();
                } else {
                    details.onload({ status: 200, response: {}, responseText: '', responseHeaders: '' });
                }
            },
        );
        vi.stubGlobal('GM', { xmlHttpRequest });
        const mblinks = new MBLinks('MBLINKS_EXTENSION_THROTTLE_TEST');
        const startedAt = Date.now();

        mblinks.getJSONWithRetry('first', vi.fn());
        mblinks.getJSONWithRetry('second', vi.fn());
        await vi.advanceTimersByTimeAsync(2_000);

        expect(requests.map(request => [request.time - startedAt, request.url])).toEqual([
            [0, 'first'],
            [1000, 'first'],
            [2000, 'second'],
        ]);
    });

    it('stops retrying before the five-minute retry budget is exceeded', async () => {
        const fetchMock = vi.fn(() => Promise.resolve({ ok: false, status: 503 }));
        const done = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const mblinks = new MBLinks('QOBUZ_RETRY_BUDGET_TEST');

        mblinks.getJSONWithRetry('request', vi.fn(), done);
        await vi.advanceTimersByTimeAsync(5 * 60 * 1000);

        expect(fetchMock).toHaveBeenCalledTimes(14);
        expect(done).toHaveBeenCalledOnce();
    });
});
