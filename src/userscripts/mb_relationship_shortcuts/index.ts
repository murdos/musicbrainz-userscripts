import { fetchEntities, getEntityList } from './musicbrainz';
import { renderShortcuts } from './shortcuts';
import { addRelationshipColumns } from './table';

import css from './style.scss';

async function init(): Promise<void> {
    const list = getEntityList(new URL(window.location.href));
    if (!list) return;

    const cellsById = addRelationshipColumns(list.entityType);
    if (cellsById.size === 0) return;

    const style = document.createElement('style');
    style.id = 'relationship-shortcuts-userscript-css';
    style.textContent = css;
    document.head.append(style);

    const entities = await fetchEntities(list);
    for (const { id, relations } of entities) {
        const cells = cellsById.get(id);
        if (!cells || !relations?.length) continue;

        const shortcuts = renderShortcuts(relations);
        for (const cell of cells) {
            cell.append(shortcuts.cloneNode(true));
        }
    }
}

function start(): void {
    init().catch(error => console.error('MusicBrainz API request failed', error));
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
    start();
}
