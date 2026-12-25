import { onDocumentLoaded } from '~/lib/cover-art/util/dom';

import { maybeDisplayNewFeatures } from './index';

if (document.location.hostname === 'musicbrainz.org' || document.location.hostname.endsWith('.musicbrainz.org')) {
    onDocumentLoaded(maybeDisplayNewFeatures);
}
