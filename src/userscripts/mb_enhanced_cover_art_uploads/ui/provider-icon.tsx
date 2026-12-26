import { LOGGER } from '~/lib/cover-art/logging/logger';
import type { CoverArtProvider } from '~/userscripts/mb_enhanced_cover_art_uploads/providers/base';

export function createProviderIcon(provider: CoverArtProvider): HTMLElement {
    const icon = <img alt={provider.name} />;
    void Promise.resolve()
        .then(() => provider.favicon)
        .then(favicon => icon.setAttribute('src', favicon))
        .catch((error: unknown) => LOGGER.warn(`Failed to load the ${provider.name} icon`, error));
    return icon;
}
