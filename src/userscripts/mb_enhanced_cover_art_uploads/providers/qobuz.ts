import { LOGGER } from '~/lib/cover-art/logging/logger';
import { assert, assertHasValue } from '~/lib/cover-art/util/assert';
import { safeParseJSON } from '~/lib/cover-art/util/json';
import { HTTPResponseError, request } from '~/lib/cover-art/util/request/index';
import { ArtworkTypeIDs } from '~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/cover-art';
import type { CoverArt } from '~/userscripts/mb_enhanced_cover_art_uploads/types';

import { CoverArtProvider } from './base';

interface Goodie {
    id: number;
    file_format_id: number;
    name: string;
    description: string;
    url: string | null;
    original_url: string | null;
}

// Incomplete, only what we need
interface AlbumMetadata {
    id: number;
    image: {
        large: string; // Note: Not the original
        small: string;
        thumbnail: string;
        // TODO: What's the format of these? I tried a bunch of well-known
        // albums where you'd expect that back covers were offered (Michael
        // Jackson etc) and it's always null.
        back: unknown;
    };

    goodies?: Goodie[];
}

export class QobuzProvider extends CoverArtProvider {
    public readonly supportedDomains = ['qobuz.com', 'open.qobuz.com'];
    public readonly favicon: string = 'https://www.qobuz.com/favicon.ico';
    public readonly name: string = 'Qobuz';
    // Splitting these regexps up for each domain. www.qobuz.com includes the album
    // title in the URL, open.qobuz.com does not. Although we could make the album
    // title part optional and match both domains with the same regexp, this could
    // lead to issues with URLs like this:
    // https://open.qobuz.com/album/1234567890/related
    // Not sure if such URLs would ever occur, but using a single regexp could
    // lead to `related` being matched as the ID and the actual ID as the title.
    protected readonly urlRegex = [/open\.qobuz\.com\/(?:.+?\/)?album\/([A-Za-z\d]+)(?:\/|$)/, /album\/[^/]+\/([A-Za-z\d]+)(?:\/|$)/];

    // Assuming this doesn't change often. If it does, we might have to extract it
    // from the JS code loaded on open.qobuz.com, but for simplicity's sake, let's
    // just use a constant app ID first.
    // eslint-disable-next-line @typescript-eslint/class-literal-property-style -- Static getter instead of property so that we can spy on it in the tests.
    private static get QOBUZ_APP_ID(): string {
        return '712109809';
    }

    // Status codes returned by API for which we should fall back on URL rewriting
    private static readonly apiFallbackStatusCodes: readonly number[] = [403, 404];

    private static idToCoverUrl(id: string): URL {
        const d1 = id.slice(-2);
        const d2 = id.slice(-4, -2);
        // Is this always .jpg?
        const imageUrl = `https://static.qobuz.com/images/covers/${d1}/${d2}/${id}_org.jpg`;
        return new URL(imageUrl);
    }

    private static async getMetadata(id: string): Promise<AlbumMetadata> {
        const response = await request.get(`https://www.qobuz.com/api.json/0.2/album/get?album_id=${id}&offset=0&limit=20`, {
            headers: {
                'x-app-id': QobuzProvider.QOBUZ_APP_ID,
            },
        });

        const metadata = safeParseJSON<AlbumMetadata>(response.text, 'Invalid response from Qobuz API');
        assert(metadata.id.toString() === id, `Qobuz returned wrong release: Requested ${id}, got ${metadata.id}`);

        return metadata;
    }

    private static extractGoodies(goodies: Goodie[]): CoverArt[] {
        return goodies
            .filter(goodie => !!goodie.original_url)
            .map(goodie => {
                // Livret Numérique = Digital Booklet
                const isBooklet = goodie.name.toLowerCase() === 'livret numérique';
                return {
                    url: new URL(goodie.original_url!),
                    types: isBooklet ? [ArtworkTypeIDs.Booklet] : [],
                    comment: isBooklet ? 'Qobuz booklet' : goodie.name,
                };
            });
    }

    public async findImages(url: URL): Promise<CoverArt[]> {
        const id = this.extractId(url);
        assertHasValue(id);

        let metadata: AlbumMetadata;
        try {
            metadata = await QobuzProvider.getMetadata(id);
        } catch (error) {
            // We could use the URL rewriting technique to still get the cover,
            // but if we do that, we'd have to swallow this error. It's better
            // to just throw here, IMO, so we could fix any error.
            if (error instanceof HTTPResponseError && error.statusCode == 400) {
                // Bad request, likely invalid app ID.
                // Log the original error silently to the console, and throw
                // a more user friendly one for displaying in the UI
                console.error(error);
                throw new Error('Bad request to Qobuz API, app ID invalid?');
            }

            // istanbul ignore else: Difficult to cover
            if (error instanceof HTTPResponseError && QobuzProvider.apiFallbackStatusCodes.includes(error.statusCode)) {
                // Qobuz API may occasionally throw a 404 for releases which
                // actually exist. Fall back to URL rewriting for these.
                LOGGER.warn(`Qobuz API returned ${error.statusCode}, falling back on URL rewriting. Booklets may be missed.`);
                return [
                    {
                        url: QobuzProvider.idToCoverUrl(id),
                        types: [ArtworkTypeIDs.Front],
                    },
                ];
            }

            // istanbul ignore next: Difficult to cover
            throw error;
        }

        const goodies = QobuzProvider.extractGoodies(metadata.goodies ?? []);
        const coverUrl = metadata.image.large.replace(/_\d+\.([a-zA-Z\d]+)$/, '_org.$1');
        return [
            {
                url: new URL(coverUrl),
                types: [ArtworkTypeIDs.Front],
            },
            ...goodies,
        ];
    }
}
