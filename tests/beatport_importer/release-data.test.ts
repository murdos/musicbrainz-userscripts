import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { Logger } from '~/lib/logger';
import type { BeatportReleaseData, BeatportReleasePageData, BeatportTrackData } from '~/userscripts/beatport_importer/types';

const tracksURL = 'https://api.beatport.com/v4/catalog/releases/7518082/tracks/?page=1&per_page=100';
const logger = new Logger('beatport_test');
const track = { id: 30785933, release: { id: 7518082 } } as BeatportTrackData;

class MockXMLHttpRequest extends EventTarget {
    status = 200;
    responseType = '';
    response = { results: [track] };
    responseText = JSON.stringify(this.response);

    open(_method: string, _url: string | URL, _async = true, _username?: string | null, _password?: string | null) {}
    setRequestHeader(_name: string, _value: string) {}

    send() {
        const event = new Event('loadend');
        this.dispatchEvent(event);
    }
}

beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const modernRelease = {
    release_id: 7750101,
    release_name: 'Parallax',
    release_date: '2026-12-11T00:00:00',
    upc: '853567849373',
    catalog_number: 'GFR383',
    track_count: 1,
    artists: [{ id: 2374029, name: 'Into Moon', slug: 'into-moon' }],
    label: { id: 25527, name: 'Girlfriend Records', slug: 'girlfriend-records' },
};

const setup = async (embedded = false, trackCount = 1, modern = false) => {
    const release = modern ? modernRelease : ({ id: 7518082, track_count: trackCount } as BeatportReleaseData);
    const data: BeatportReleasePageData = { pageProps: { release, dehydratedState: { queries: [] } } };

    if (embedded) {
        const query = { queryKey: ['release-7518082-tracks'], state: { data: { results: [track] } } };
        data.pageProps.dehydratedState.queries.push(query);
    }

    const initialState = JSON.stringify({ props: data });
    const fetchMock = vi.fn<typeof fetch>();
    const browserWindow = {
        location: new URL(
            modern ? 'https://www.beatport.com/release/parallax/7750101' : 'https://www.beatport.com/release/interchange/7518082',
        ),
        fetch: fetchMock,
    };
    const browserDocument = { getElementById: () => ({ innerHTML: initialState }) };
    vi.stubGlobal('window', browserWindow);
    vi.stubGlobal('document', browserDocument);
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => window.fetch(input, init));

    // Each test gets an unpatched prototype.
    class TestXMLHttpRequest extends MockXMLHttpRequest {}
    vi.stubGlobal('XMLHttpRequest', TestXMLHttpRequest);

    const helpers = await import('~/userscripts/beatport_importer/utils/getBeatportReleaseData');
    helpers.installFetchInterceptor(logger);

    return { fetchMock, getRelease: helpers.getBeatportReleaseData, data };
};

it('waits for and reuses Beatport’s authenticated track response without consuming its body', async () => {
    const { fetchMock, getRelease } = await setup();
    const responseData = { results: [track] };
    const response = Response.json(responseData);
    fetchMock.mockResolvedValue(response);
    const pendingRelease = getRelease(logger);
    await vi.advanceTimersByTimeAsync(500);

    const headers = new Headers({ Authorization: 'Bearer test-only' });
    const originalResponse = await window.fetch(tracksURL, { headers });
    const originalData = await originalResponse.json();
    await vi.advanceTimersByTimeAsync(100);
    const release = await pendingRelease;
    const tracks = release?.pageProps.dehydratedState.queries[0]?.state?.data.results;

    expect(originalData).toEqual(responseData);
    expect(tracks).toEqual([track]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('fetches missing pages using authorization from a Request object', async () => {
    const { fetchMock, getRelease } = await setup(false, 101);
    const firstPage = Array.from({ length: 100 }, (_, index) => ({ ...track, id: index + 1 }));
    const firstResponse = Response.json({ results: firstPage });
    const lastTrack = { ...track, id: 30785934 };
    const lastResponse = Response.json({ results: [lastTrack] });
    fetchMock.mockResolvedValueOnce(firstResponse);
    fetchMock.mockResolvedValueOnce(lastResponse);

    const request = new Request(tracksURL, { headers: { Authorization: 'Bearer test-only' } });
    await window.fetch(request);
    const release = await getRelease(logger);
    const tracks = release?.pageProps.dehydratedState.queries[0]?.state?.data.results;
    const secondPageURL = tracksURL.replace('page=1', 'page=2');
    const options: RequestInit = { headers: { Authorization: 'Bearer test-only' }, redirect: 'error' };

    expect(tracks).toHaveLength(101);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(secondPageURL, options);
});

it('keeps using embedded track queries without API requests', async () => {
    const { fetchMock, getRelease } = await setup(true);
    const release = await getRelease(logger);
    const tracks = release?.pageProps.dehydratedState.queries[0]?.state?.data.results;

    expect(tracks).toEqual([track]);
    expect(fetchMock).not.toHaveBeenCalled();
});

it('does not reuse credentials from another origin', async () => {
    const { fetchMock, getRelease } = await setup();
    const response = Response.json({});
    fetchMock.mockResolvedValue(response);
    const errorSpy = vi.spyOn(logger, 'error');
    errorSpy.mockImplementation(() => {});

    await window.fetch('https://example.com/test', { headers: { Authorization: 'Bearer unrelated' } });
    const pendingRelease = getRelease(logger);
    await vi.advanceTimersByTimeAsync(10_000);
    const release = await pendingRelease;

    expect(release).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('stops on API failure without logging credentials', async () => {
    const { fetchMock, getRelease } = await setup();
    const response = new Response(null, { status: 401 });
    fetchMock.mockResolvedValue(response);
    const errorSpy = vi.spyOn(logger, 'error');
    errorSpy.mockImplementation(() => {});

    await window.fetch(tracksURL, { headers: { Authorization: 'Bearer test-only' } });
    const release = await getRelease(logger);
    const loggedErrors = JSON.stringify(errorSpy.mock.calls);

    expect(release).toBeNull();
    expect(loggedErrors).not.toContain('test-only');
});

it.each(['', 'json'])('captures XHR tracks with responseType “%s” without a duplicate fetch', async responseType => {
    const { fetchMock, getRelease } = await setup();
    const pendingRelease = getRelease(logger);
    await vi.advanceTimersByTimeAsync(500);

    const xhr = new XMLHttpRequest();
    xhr.open('GET', tracksURL);
    xhr.responseType = responseType as XMLHttpRequestResponseType;
    xhr.setRequestHeader('Authorization', 'Bearer xhr-test-only');
    xhr.send();

    await vi.advanceTimersByTimeAsync(100);
    const release = await pendingRelease;
    const tracks = release?.pageProps.dehydratedState.queries[0]?.state?.data.results;

    expect(tracks).toEqual([track]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(xhr.responseText).toContain('30785933');
});

it('uses authorization captured from XHR to fetch a missing page', async () => {
    const { fetchMock, getRelease } = await setup(false, 101);
    const response = Response.json({ results: [track] });
    fetchMock.mockResolvedValue(response);

    const xhr = new XMLHttpRequest();
    xhr.open('GET', tracksURL);
    xhr.setRequestHeader('Authorization', 'Bearer xhr-test-only');
    xhr.send();
    const release = await getRelease(logger);
    const secondPageURL = tracksURL.replace('page=1', 'page=2');
    const options: RequestInit = { headers: { Authorization: 'Bearer xhr-test-only' }, redirect: 'error' };

    expect(release).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenLastCalledWith(secondPageURL, options);
});

it('does not capture authorization from XHR sent to another origin', async () => {
    const { fetchMock, getRelease } = await setup();
    const errorSpy = vi.spyOn(logger, 'error');
    errorSpy.mockImplementation(() => {});

    const xhr = new XMLHttpRequest();
    xhr.open('GET', 'https://example.com/test');
    xhr.setRequestHeader('Authorization', 'Bearer unrelated');
    xhr.send();
    const pendingRelease = getRelease(logger);
    await vi.advanceTimersByTimeAsync(10_000);
    const release = await pendingRelease;

    expect(release).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
});

const expectModernRelease = (release: BeatportReleaseData | undefined) => {
    expect(release).toEqual({
        id: 7750101,
        name: 'Parallax',
        new_release_date: '2026-12-11T00:00:00',
        upc: '853567849373',
        catalog_number: 'GFR383',
        track_count: 1,
        artists: modernRelease.artists,
        label: modernRelease.label,
    });
};

it('imports the renamed release fields and separately loaded tracks on initial load', async () => {
    const { fetchMock, getRelease } = await setup(false, 1, true);
    const modernTrack = { ...track, release: { id: 7750101 } };
    fetchMock.mockResolvedValue(Response.json({ results: [modernTrack] }));
    await window.fetch(tracksURL.replace('7518082', '7750101'), { headers: { Authorization: 'Bearer test-only' } });

    const result = await getRelease(logger);

    expectModernRelease(result?.pageProps.release);
    expect(result?.pageProps.dehydratedState.queries[0]?.state?.data.results).toEqual([modernTrack]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
});

it.each(['intercepted', 'fetched'])('normalizes %s Next data on SPA navigation', async source => {
    const { fetchMock, getRelease, data } = await setup(true);
    const pageData = { pageProps: { ...data.pageProps, release: modernRelease } };
    const url = 'https://www.beatport.com/_next/data/test-build/en/release/parallax/7750101.json?id=7750101';
    window.location.pathname = '/release/parallax/7750101';
    vi.stubGlobal('document', { getElementById: () => ({ innerHTML: JSON.stringify({ buildId: 'test-build', props: data }) }) });
    fetchMock.mockImplementation(async () => Response.json(pageData));

    if (source === 'intercepted') {
        await window.fetch(url);
        // Allow the interceptor’s cloned JSON response to populate its cache.
        await vi.advanceTimersByTimeAsync(0);
    }

    const result = await getRelease(logger);

    expectModernRelease(result?.pageProps.release);
    expect(fetchMock).toHaveBeenCalledTimes(1);
});
