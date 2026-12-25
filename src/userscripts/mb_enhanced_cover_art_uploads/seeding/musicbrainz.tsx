import { filterNonNull } from '~/lib/cover-art/util/array';
import { assertHasValue } from '~/lib/cover-art/util/assert';
import { qs } from '~/lib/cover-art/util/dom';
// Seeder for provider buttons on /cover-art pages
import { getURLsForRelease } from '~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/urls';
import { getProvider } from '~/userscripts/mb_enhanced_cover_art_uploads/providers/index';

import type { Seeder } from './base';
import { SeedParameters } from './parameters';

export const MusicBrainzSeeder: Seeder = {
    supportedDomains: ['musicbrainz.org', 'beta.musicbrainz.org'],
    supportedRegexes: [/release\/[a-f\d-]{36}\/cover-art/],

    async insertSeedLinks(): Promise<void> {
        const mbid = /musicbrainz\.org\/release\/([a-f\d-]+)\//.exec(window.location.href)?.[1];
        assertHasValue(mbid);
        const attachedURLs = await getURLsForRelease(mbid, {
            excludeEnded: true,
            excludeDuplicates: true,
        });

        const buttons = await Promise.all(
            attachedURLs.map(async (url): Promise<HTMLElement | undefined> => {
                const provider = getProvider(url);
                if (!provider?.allowButtons) return;

                const favicon = await provider.favicon;
                const seedUrl = new SeedParameters([
                    {
                        url,
                    },
                ]).createSeedURL(mbid, window.location.host);

                return (
                    <a title={url.href} href={seedUrl}>
                        <img src={favicon} alt={provider.name} />
                        <span>{`Import from ${provider.name}`}</span>
                    </a>
                );
            }),
        );

        const buttonRow = qs('#content > .buttons');
        for (const button of filterNonNull(buttons)) {
            buttonRow.append(button);
        }
    },
};
