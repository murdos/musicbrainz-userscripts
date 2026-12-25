import type { CoverArtProvider } from '~/userscripts/mb_enhanced_cover_art_uploads/providers/base';
import { getProvider } from '~/userscripts/mb_enhanced_cover_art_uploads/providers/index';

import { getURLsForRelease } from './urls';

interface ProviderLink {
    url: URL;
    provider: CoverArtProvider;
}

function getSidebarURLs(): URL[] {
    const urls = [];
    for (const link of document.querySelectorAll<HTMLAnchorElement>('#sidebar ul.external_links a[href]')) {
        try {
            urls.push(new URL(link.href));
        } catch {
            // Ignore malformed links in the sidebar.
        }
    }
    return urls;
}

export async function renderReleaseProviderLinks(
    releaseId: string,
    render: (links: ProviderLink[]) => Promise<void> | void,
): Promise<void> {
    const seen = new Set<string>();
    const collect = (urls: URL[]): ProviderLink[] => {
        const links = [];
        for (const url of urls) {
            if (url.protocol !== 'http:' && url.protocol !== 'https:') continue;

            // MusicBrainz renders some URLs without a scheme in the sidebar.
            const key = url.href.replace(/^https?:/, '');
            if (seen.has(key)) continue;

            const provider = getProvider(url);
            if (!provider?.allowButtons) continue;

            seen.add(key);
            links.push({ url, provider });
        }
        return links;
    };

    const apiURLs = getURLsForRelease(releaseId, { excludeEnded: true, excludeDuplicates: true });
    const sidebarButtons = Promise.resolve().then(() => render(collect(getSidebarURLs())));
    const [, attachedURLs] = await Promise.all([sidebarButtons, apiURLs]);
    await render(collect(attachedURLs));
}
