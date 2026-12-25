import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const releaseId = 'f6f2b7c8-7656-4c4f-acf8-2b2d017aaded';
const bandcampUrl = 'https://artist.bandcamp.com/album/example';
const vgmdbUrl = 'https://vgmdb.net/album/123';
const now = new Date('2026-12-25T02:35:09Z');

function busy(retryAfter?: string): Response {
    return new Response(null, { status: 503, headers: retryAfter === undefined ? {} : { 'Retry-After': retryAfter } });
}

function release(): Response {
    return Response.json({ relations: [{ url: { resource: bandcampUrl } }] });
}

describe('cover art release URL lookup', () => {
    const fetchMock = vi.fn<typeof fetch>();
    let getReleaseIDsForURL: typeof import('~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/urls').getReleaseIDsForURL;
    let getURLsForRelease: typeof import('~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/urls').getURLsForRelease;

    beforeEach(async () => {
        vi.useFakeTimers();
        vi.setSystemTime(now);
        fetchMock.mockReset();
        vi.stubGlobal('fetch', fetchMock);
        vi.resetModules();
        ({ getReleaseIDsForURL, getURLsForRelease } = await import('~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/urls'));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it.each(['5', 'Fri, 25 Dec 2026 02:35:14 GMT'])('waits for Retry-After %s before retrying', async retryAfter => {
        fetchMock.mockResolvedValueOnce(busy(retryAfter)).mockResolvedValueOnce(release());

        const urls = getURLsForRelease(releaseId);
        await vi.advanceTimersByTimeAsync(4999);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(1);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        await expect(urls).resolves.toEqual([new URL(bandcampUrl)]);
    });

    it('backs off after missing or malformed headers and stops within the shared retry budget', async () => {
        fetchMock
            .mockResolvedValueOnce(busy())
            .mockResolvedValueOnce(busy('-1'))
            .mockImplementation(async () => busy());

        const urls = getURLsForRelease(releaseId);
        const failure = expect(urls).rejects.toThrow('MusicBrainz returned HTTP 503');
        for (const [retry, waitMs] of [1000, 2000, 4000, 8000, 16_000].entries()) {
            await vi.advanceTimersByTimeAsync(waitMs - 1);
            expect(fetchMock).toHaveBeenCalledTimes(retry + 1);
            await vi.advanceTimersByTimeAsync(1);
            expect(fetchMock).toHaveBeenCalledTimes(retry + 2);
        }
        await vi.advanceTimersByTimeAsync(269_000);
        await failure;
        expect(fetchMock).toHaveBeenCalledTimes(14);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('fails immediately on other HTTP errors', async () => {
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));

        await expect(getURLsForRelease(releaseId)).rejects.toThrow('MusicBrainz returned HTTP 404');
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('pauses both lookup directions when a URL-to-release lookup is throttled', async () => {
        fetchMock
            .mockResolvedValueOnce(busy('5'))
            .mockResolvedValueOnce(Response.json({ relations: [{ release: { id: releaseId } }] }))
            .mockResolvedValueOnce(release());

        const ids = getReleaseIDsForURL(vgmdbUrl);
        const urls = getURLsForRelease(releaseId);
        const endpoint = `https://musicbrainz.org/ws/2/url?resource=${encodeURIComponent(vgmdbUrl)}&inc=release-rels&fmt=json`;
        await vi.advanceTimersByTimeAsync(4999);
        expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([endpoint]);

        await vi.advanceTimersByTimeAsync(1);
        expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([endpoint, endpoint]);
        await expect(ids).resolves.toEqual([releaseId]);

        await vi.advanceTimersByTimeAsync(1000);
        expect(fetchMock).toHaveBeenCalledTimes(3);
        await expect(urls).resolves.toEqual([new URL(bandcampUrl)]);
    });

    it('returns no matches for a URL MusicBrainz does not know', async () => {
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));

        await expect(getReleaseIDsForURL(vgmdbUrl)).resolves.toEqual([]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('reads Retry-After through the legacy userscript request API', async () => {
        const gmRequest = vi.fn(({ onload }: { onload: (response: object) => void }) => {
            const firstAttempt = gmRequest.mock.calls.length === 1;
            onload({
                status: firstAttempt ? 503 : 200,
                statusText: '',
                responseHeaders: firstAttempt ? 'retry-after: 3\r\n' : '',
                responseText: firstAttempt ? '' : JSON.stringify({ relations: [] }),
            });
        });
        vi.stubGlobal('GM_xmlhttpRequest', gmRequest);

        const urls = getURLsForRelease(releaseId);
        await vi.advanceTimersByTimeAsync(2999);
        expect(gmRequest).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(gmRequest).toHaveBeenCalledTimes(2);
        expect(fetchMock).not.toHaveBeenCalled();
        await expect(urls).resolves.toEqual([]);
    });
});
