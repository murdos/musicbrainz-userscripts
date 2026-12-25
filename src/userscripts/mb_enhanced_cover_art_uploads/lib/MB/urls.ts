import { HTTPResponseError, request } from '~/lib/cover-art/util/request/index';

import type { ReleaseAdvancedRelationship, URLAdvancedRelationship } from './advanced-relationships';

interface ReleaseMetadataWithARs {
    relations?: Array<ReleaseAdvancedRelationship & URLAdvancedRelationship>;
}

const MAX_TIMEOUT_MS = 2_147_483_647;
const MAX_RETRIES_WITHOUT_HEADER = 5;

function parseRetryAfterMs(header: string | null): number | undefined {
    if (!header) return undefined;
    if (/^\d+$/.test(header)) {
        const delayMs = Number(header) * 1000;
        return Number.isFinite(delayMs) ? delayMs : undefined;
    }

    // HTTP dates start with a weekday. Avoid letting Date.parse interpret malformed numbers as dates.
    const retryAt = /^[a-z]{3}/i.test(header) ? Date.parse(header) : NaN;
    return Number.isNaN(retryAt) ? undefined : Math.max(0, retryAt - Date.now());
}

async function waitForRetry(delayMs: number): Promise<void> {
    // Split waits that would overflow a browser timer.
    while (delayMs > 0) {
        const intervalMs = Math.min(delayMs, MAX_TIMEOUT_MS);
        await new Promise(resolve => setTimeout(resolve, intervalMs));
        delayMs -= intervalMs;
    }
}

async function getReleaseUrlARs(releaseId: string): Promise<Array<ReleaseAdvancedRelationship & URLAdvancedRelationship>> {
    // TODO: Interacting with the ws/ endpoint should probably be factored out
    const url = `https://musicbrainz.org/ws/2/release/${releaseId}?inc=url-rels&fmt=json`;
    let retriesWithoutHeader = 0;
    while (true) {
        try {
            const response = await request.get(url);
            const metadata = (await response.json()) as ReleaseMetadataWithARs;
            return metadata.relations ?? /* istanbul ignore next: Likely won’t happen */ [];
        } catch (error) {
            if (!(error instanceof HTTPResponseError) || error.statusCode !== 503) throw error;

            const retryAfterMs = parseRetryAfterMs(error.response.headers.get('Retry-After'));
            if (retryAfterMs !== undefined) {
                await waitForRetry(retryAfterMs);
                continue;
            }

            if (retriesWithoutHeader === MAX_RETRIES_WITHOUT_HEADER) throw error;
            const backoffMs = 1000 * 2 ** retriesWithoutHeader;
            retriesWithoutHeader++;
            await waitForRetry(backoffMs);
        }
    }
}

export async function getURLsForRelease(
    releaseId: string,
    options?: { excludeEnded?: boolean; excludeDuplicates?: boolean },
): Promise<URL[]> {
    const { excludeEnded, excludeDuplicates } = options ?? {};
    let urlARs = await getReleaseUrlARs(releaseId);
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
        } catch /* istanbul ignore next: Likely won't happen */ {
            // Bad URL
            console.warn(`Found malformed URL linked to release: ${url}`);
            return [];
        }
    });
}

export async function getReleaseIDsForURL(url: string): Promise<string[]> {
    const response = await request.get(`https://musicbrainz.org/ws/2/url?resource=${encodeURIComponent(url)}&inc=release-rels&fmt=json`, {
        throwForStatus: false,
    });
    const metadata = (await response.json()) as ReleaseMetadataWithARs;
    return metadata.relations?.map(relationship => relationship.release.id) ?? [];
}
