import { MusicBrainzRequests } from '~/lib/musicbrainz-retry';

import type { ReleaseAdvancedRelationship, URLAdvancedRelationship } from './advanced-relationships';

const requests = new MusicBrainzRequests();

export async function getURLsForRelease(
    releaseId: string,
    options?: { excludeEnded?: boolean; excludeDuplicates?: boolean },
): Promise<URL[]> {
    const { excludeEnded, excludeDuplicates } = options ?? {};
    const endpoint = `https://musicbrainz.org/ws/2/release/${releaseId}?inc=url-rels&fmt=json`;
    let { relations: urlARs = [] } = await requests.getJSON<{ relations?: URLAdvancedRelationship[] }>(endpoint);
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
    const endpoint = `https://musicbrainz.org/ws/2/url?resource=${encodeURIComponent(url)}&inc=release-rels&fmt=json`;
    const { relations = [] } = await requests.getJSON<{ relations?: ReleaseAdvancedRelationship[] }>(endpoint, {});
    return relations.map(relationship => relationship.release.id);
}
