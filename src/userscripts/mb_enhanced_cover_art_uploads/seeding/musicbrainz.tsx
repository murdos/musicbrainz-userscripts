import { assertHasValue } from '~/lib/cover-art/util/assert';
import { insertStylesheet } from '~/lib/cover-art/util/css';
import { renderReleaseProviderLinks } from '~/userscripts/mb_enhanced_cover_art_uploads/lib/MB/provider-links';
import { createProviderIcon } from '~/userscripts/mb_enhanced_cover_art_uploads/ui/provider-icon';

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
            await renderReleaseProviderLinks(mbid, links => {
                if (links.length === 0) return;
                const buttons = links.map(({ url, provider }) => {
                    const seedUrl = new SeedParameters([{ url }]).createSeedURL(mbid, window.location.host);
                    return (
                        <a title={url.href} href={seedUrl}>
                            {createProviderIcon(provider)}
                            <span>{`Import from ${provider.name}`}</span>
                        </a>
                    );
                });
                buttonRow.append(...buttons);
                if (loadingIndicator.parentElement === buttonRow) buttonRow.append(loadingIndicator);
            });
        } finally {
            loadingIndicator.remove();
        }
    },
};
