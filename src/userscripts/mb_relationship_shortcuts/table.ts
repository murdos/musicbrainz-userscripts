import { MBID_PATTERN, type ListEntityType } from './musicbrainz';

function getEntityId(cell: HTMLTableCellElement, entityPath: RegExp): string | undefined {
    for (const link of cell.querySelectorAll<HTMLAnchorElement>('a[href]')) {
        if (link.origin !== window.location.origin) continue;

        const id = entityPath.exec(link.pathname)?.[1];
        if (id) return id;
    }
    return undefined;
}

export function addRelationshipColumns(entityType: ListEntityType): Map<string, HTMLTableCellElement[]> {
    const cellsById = new Map<string, HTMLTableCellElement[]>();
    const entityPath = new RegExp(`^/${entityType}/(${MBID_PATTERN})/?$`);

    for (const table of document.querySelectorAll<HTMLTableElement>('table.tbl')) {
        const rows = [...table.rows];
        let column = -1;
        for (const row of rows) {
            if (row.classList.contains('subh')) continue;

            column = [...row.cells].findIndex(cell => cell.tagName === 'TD' && getEntityId(cell, entityPath));
            if (column !== -1) break;
        }
        if (column === -1) continue;

        for (const row of rows) {
            if (row.classList.contains('subh')) {
                const heading = row.querySelector<HTMLTableCellElement>(':scope > th[colspan]');
                if (heading) heading.colSpan += 1;
                continue;
            }

            const entityCell = row.cells[column];
            if (!entityCell) continue;

            if (entityCell.tagName === 'TH') {
                const heading = document.createElement('th');
                heading.textContent = 'Relationships';
                entityCell.after(heading);
                continue;
            }

            const cell = document.createElement('td');
            cell.className = 'relationships';
            entityCell.after(cell);

            const id = getEntityId(entityCell, entityPath);
            if (!id) continue;

            const cells = cellsById.get(id);
            if (cells) {
                cells.push(cell);
            } else {
                cellsById.set(id, [cell]);
            }
        }
    }

    return cellsById;
}
