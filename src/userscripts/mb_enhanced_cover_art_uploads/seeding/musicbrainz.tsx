import { filterNonNull } from '~/lib/cover-art/util/array';
import { assertHasValue } from '~/lib/cover-art/util/assert';
import { insertStylesheet } from '~/lib/cover-art/util/css';
import { getURLsForRelease } from '~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/urls';
import { getProvider } from '~/userscripts/mb_enhanced_cover_art_uploads/providers/index';

import type { Seeder } from './base';
import { SeedParameters } from './parameters';

import css from './musicbrainz.scss';

export const MusicBrainzSeeder: Seeder = {
    supportedDomains: ['musicbrainz.org', 'beta.musicbrainz.org'],
    supportedRegexes: [/release\/[a-f\d-]{36}\/cover-art/],

    async insertSeedLinks(): Promise<void> {
        const buttonRow = document.querySelector('#content > .buttons');
        const addCoverArtButton = buttonRow?.querySelector(':scope > a[href$="/add-cover-art"]');
        if (!buttonRow || !addCoverArtButton) return;

        const mbid = /musicbrainz\.org\/release\/([a-f\d-]+)\//.exec(window.location.href)?.[1];
        assertHasValue(mbid);
        insertStylesheet(css);
        const loadingIndicator = (
            <span className="ROpdebee_provider_loading" role="progressbar" aria-label="Looking up cover art providers" />
        );
        addCoverArtButton.after(loadingIndicator);

        try {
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

            buttonRow.append(...filterNonNull(buttons));
        } finally {
            loadingIndicator.remove();
        }
    },
};
