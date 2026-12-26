import { afterEach, expect, it, vi } from 'vitest';

import { fetchEntities, getEntityList } from '~/userscripts/mb_relationship_shortcuts/musicbrainz';

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

it('waits for each Retry-After value before repeating the same browse request', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T02:35:00Z'));
    const parentId = '11111111-1111-1111-1111-111111111111';
    const list = getEntityList(new URL(`https://beta.musicbrainz.org/artist/${parentId}/works?page=2`))!;
    const works = [{ id: '22222222-2222-2222-2222-222222222222' }];
    const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(null, { status: 503, headers: { 'Retry-After': '4' } }))
        .mockResolvedValueOnce(new Response(null, { status: 503, headers: { 'Retry-After': 'Fri, 25 Dec 2026 02:35:11 GMT' } }))
        .mockResolvedValueOnce(new Response(null, { status: 503, headers: { 'Retry-After': '0' } }))
        .mockResolvedValueOnce(Response.json({ works }));
    vi.stubGlobal('fetch', fetchMock);

    const entities = fetchEntities(list);
    for (const [retry, waitMs] of [4000, 7000, 4000].entries()) {
        await vi.advanceTimersByTimeAsync(waitMs - 1);
        expect(fetchMock).toHaveBeenCalledTimes(retry + 1);
        await vi.advanceTimersByTimeAsync(1);
        expect(fetchMock).toHaveBeenCalledTimes(retry + 2);
    }

    await expect(entities).resolves.toEqual(works);
    const url = `/ws/2/work?artist=${parentId}&inc=url-rels&limit=100&offset=100`;
    expect(fetchMock.mock.calls).toEqual(Array.from({ length: 4 }, () => [url, { headers: { Accept: 'application/json' } }]));
});
