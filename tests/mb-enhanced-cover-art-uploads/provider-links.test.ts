import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderReleaseProviderLinks } from '~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/provider-links';
import { getURLsForRelease } from '~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/urls';

vi.mock(import('~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/urls'), () => ({ getURLsForRelease: vi.fn() }));
vi.mock('~/userscripts/mb_enhanced_cover_art_uploads/providers/index', () => ({
    getProvider: (url: URL) => {
        switch (url.hostname) {
            case 'artist.bandcamp.com':
                return { name: 'Bandcamp', allowButtons: true };
            case 'www.discogs.com':
                return { name: 'Discogs', allowButtons: true };
            case 'musicbrainz.org':
                return { name: 'MusicBrainz', allowButtons: false };
            default:
                return undefined;
        }
    },
}));

const releaseId = 'f6f2b7c8-7656-4c4f-acf8-2b2d017aaded';
const bandcamp = new URL('https://artist.bandcamp.com/album/example');
const otherBandcamp = new URL('https://artist.bandcamp.com/album/other');
const discogs = new URL('https://www.discogs.com/release/123');
const lookup = vi.mocked(getURLsForRelease);

function setSidebarLinks(...hrefs: string[]): void {
    const anchors = hrefs.map(href => ({
        href: URL.canParse(href, 'https://musicbrainz.org') ? new URL(href, 'https://musicbrainz.org').href : href,
    }));
    vi.stubGlobal('document', { querySelectorAll: vi.fn().mockReturnValue(anchors) });
}

describe('release cover art provider links', () => {
    beforeEach(() => {
        lookup.mockReset();
    });
    afterEach(() => vi.unstubAllGlobals());

    it('renders the sidebar while the request is pending and appends only new URLs', async () => {
        setSidebarLinks(
            '//artist.bandcamp.com/album/example',
            bandcamp.href,
            'https://harmony.pulsewidth.org.uk/release?url=example',
            `https://musicbrainz.org/release/${releaseId}`,
            'https://[',
        );
        const api = Promise.withResolvers<URL[]>();
        lookup.mockReturnValue(api.promise);
        const rendered: URL[] = [];

        const done = renderReleaseProviderLinks(releaseId, async links => {
            rendered.push(...links.map(({ url }) => url));
        });
        await Promise.resolve();
        expect(rendered).toEqual([bandcamp]);
        expect(lookup).toHaveBeenCalledWith(releaseId, { excludeEnded: true, excludeDuplicates: true });

        api.resolve([discogs, new URL(bandcamp.href.replace('https:', 'http:')), otherBandcamp, discogs]);
        await done;
        expect(rendered).toEqual([bandcamp, discogs, otherBandcamp]);
    });

    it('waits for the sidebar buttons before appending results from a fast API response', async () => {
        setSidebarLinks(bandcamp.href);
        lookup.mockResolvedValue([discogs]);
        const sidebarRender = Promise.withResolvers<void>();
        const render = vi.fn().mockReturnValueOnce(sidebarRender.promise).mockResolvedValueOnce(undefined);

        const done = renderReleaseProviderLinks(releaseId, render);
        await Promise.resolve();
        expect(render).toHaveBeenCalledTimes(1);

        sidebarRender.resolve();
        await done;
        expect(render).toHaveBeenCalledTimes(2);
        expect(render).toHaveBeenLastCalledWith([{ url: discogs, provider: { name: 'Discogs', allowButtons: true } }]);
    });

    it('keeps the sidebar buttons if the API lookup fails', async () => {
        setSidebarLinks(bandcamp.href);
        lookup.mockRejectedValue(new Error('HTTP error 503'));
        const render = vi.fn().mockResolvedValue(undefined);

        await expect(renderReleaseProviderLinks(releaseId, render)).rejects.toThrow('HTTP error 503');
        expect(render).toHaveBeenCalledExactlyOnceWith([{ url: bandcamp, provider: { name: 'Bandcamp', allowButtons: true } }]);
    });

    it('renders API links when the sidebar is empty', async () => {
        setSidebarLinks();
        lookup.mockResolvedValue([discogs]);
        const render = vi.fn().mockResolvedValue(undefined);

        await renderReleaseProviderLinks(releaseId, render);
        expect(render).toHaveBeenNthCalledWith(1, []);
        expect(render).toHaveBeenNthCalledWith(2, [{ url: discogs, provider: { name: 'Discogs', allowButtons: true } }]);
    });
});
