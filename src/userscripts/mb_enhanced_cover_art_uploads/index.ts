import '~/lib/cover-art/logging/setup';
/* istanbul ignore file: Covered by E2E */
import { LOGGER } from '~/lib/cover-art/logging/logger';
import { seederFactory } from '~/userscripts/mb_enhanced_cover_art_uploads/seeding/index';

import { App } from './app';

const seeder = seederFactory(document.location);
if (seeder) {
    Promise.resolve(seeder.insertSeedLinks()).catch((error: unknown) => {
        LOGGER.error('Failed to add seeding links', error);
    });
} else if (document.location.hostname === 'musicbrainz.org' || document.location.hostname.endsWith('.musicbrainz.org')) {
    // Initialise the app, which will start listening for pasted URLs.
    // The only reason we're using an app here is so we can easily access the
    // UI and fetcher instances without having to pass them around as
    // parameters.
    const app = App.create();

    app.processSeedingParameters().catch((error: unknown) => {
        LOGGER.error('Failed to process seeded cover art parameters', error);
    });
    app.addImportButtons().catch((error: unknown) => {
        LOGGER.error('Failed to add some provider import buttons', error);
    });
} else {
    LOGGER.error('Somehow I am running on a page I do not support…');
}

import '~/lib/cover-art/update-notifications/register';
