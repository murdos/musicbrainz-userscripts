import { LOGGER } from '~/lib/cover-art/logging/logger';
import { logFailure } from '~/lib/cover-art/util/async';
import { qs, qsa } from '~/lib/cover-art/util/dom';
import { formatFileSize } from '~/lib/cover-art/util/format';
import { getProvider } from '~/userscripts/mb_enhanced_cover_art_uploads/providers/index';
import type { Seeder } from '~/userscripts/mb_enhanced_cover_art_uploads/seeding/base';
import { getImageInfo } from '~/userscripts/mb_enhanced_cover_art_uploads/seeding/dimensions';
import { SeedParameters } from '~/userscripts/mb_enhanced_cover_art_uploads/seeding/parameters';

export const HarmonySeeder: Seeder = {
    supportedDomains: ['harmony.pulsewidth.org.uk', 'harmony.mybrainz.dev'],
    supportedRegexes: [/\/release\/actions.*release_mbid=([a-f\d-]{36})/],

    insertSeedLinks(): void {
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
    },
};

/** Mapping of Harmony provider names to provider release URLs. */
let providerReleaseUrlMap: Record<string, string | undefined>;

function addSeedLinksToCovers(mbid: string, origin: string): void {
    // Find cover image elements on the page
    const covers = qsa<HTMLElement>('figure.cover-image');

    if (covers.length === 0) {
        LOGGER.warn('No cover images found on the page.');
        return;
    }

    // Populate mapping with provider names from data attributes and release URLs.
    providerReleaseUrlMap = Object.fromEntries(
        qsa<HTMLElement>('ul.provider-list > li').map(li => [li.dataset['provider']!, qs<HTMLAnchorElement>('a.provider-id', li).href]),
    );

    for (const coverElement of covers) {
        addSeedLinkToCover(coverElement, mbid, origin);
    }
}

function addDimensionsToCovers(): void {
    const covers = qsa<HTMLElement>('figure.cover-image');
    for (const fig of covers) {
        addDimensions(fig).catch(logFailure('Failed to insert image information'));
    }
}

function addSeedLinkToCover(coverElement: HTMLElement, mbid: string, origin: string): void {
    let coverUrl = qs<HTMLImageElement>('img', coverElement).src;

    // Prefer seeding the release URL over the image URL for supported providers.
    const providerName = coverElement.dataset['provider'];
    if (providerName) {
        const releaseUrl = providerReleaseUrlMap[providerName];
        if (releaseUrl && getProvider(new URL(releaseUrl))) {
            coverUrl = releaseUrl;
        }
    }

    const parameters = new SeedParameters(
        [
            {
                url: new URL(coverUrl),
            },
        ],
        origin,
    );

    const seedUrl = parameters.createSeedURL(mbid);

    const seedLink = (
        <a className="label" href={seedUrl}>
            + Add Cover Art
        </a>
    );

    // Append the link to the cover container
    qs<HTMLElement>('figcaption', coverElement).insertAdjacentElement('beforeend', seedLink);
}

async function addDimensions(fig: HTMLElement): Promise<void> {
    const imageUrl = qs<HTMLImageElement>('img', fig).src;
    const dimSpan: HTMLSpanElement = <span className="label">loading…</span>;
    qs('figcaption', fig).insertAdjacentElement('beforeend', dimSpan);

    const imageInfo = await getImageInfo(imageUrl);

    const infoStringParts = [
        imageInfo.dimensions ? `${imageInfo.dimensions.width}×${imageInfo.dimensions.height}` : '',
        imageInfo.size !== undefined ? formatFileSize(imageInfo.size) : '',
        imageInfo.fileType,
    ];
    const infoString = infoStringParts.filter(Boolean).join(', ');

    if (infoString) {
        dimSpan.textContent = infoString;
    } else {
        dimSpan.remove();
    }
}
