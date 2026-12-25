const includes = {
    'release-group': 'release-group-rels+url-rels',
    release: 'release-rels+url-rels+discids',
    recording: 'work-rels',
    work: 'url-rels',
};

export type ListEntityType = keyof typeof includes;

interface EntityList {
    parentType: 'artist' | 'label' | 'release-group';
    parentId: string;
    entityType: ListEntityType;
    offset: number;
}

export interface Relationship {
    'target-type': string;
    type: string;
    ended?: boolean;
    url?: { resource: string };
    release?: { id: string };
    release_group?: { id: string };
    'release-group'?: { id: string };
}

interface Entity {
    id: string;
    relations?: Relationship[];
}

type BrowseResponse = Partial<Record<`${ListEntityType}s`, Entity[]>>;

export const MBID_PATTERN = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';

const listPath = new RegExp(`^/(artist|label|release-group)/(${MBID_PATTERN})(?:/(releases|recordings|works))?/?$`);
const artistTabs = {
    releases: 'release',
    recordings: 'recording',
    works: 'work',
} satisfies Record<string, ListEntityType>;
const PAGE_SIZE = 100;

export function getEntityList(url: URL): EntityList | undefined {
    const [, parentType, parentId, tab] = listPath.exec(url.pathname) ?? [];
    if (!parentId || (parentType !== 'artist' && parentType !== 'label' && parentType !== 'release-group')) return;
    if (tab && parentType !== 'artist') return;

    let entityType: ListEntityType = parentType === 'artist' ? 'release-group' : 'release';
    if (tab === 'releases' || tab === 'recordings' || tab === 'works') {
        entityType = artistTabs[tab];
    }

    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '', 10) || 1);
    return { parentType, parentId, entityType, offset: (page - 1) * PAGE_SIZE };
}

export async function fetchEntities({ parentType, parentId, entityType, offset }: EntityList): Promise<Entity[]> {
    const url = `/ws/2/${entityType}?${parentType}=${parentId}&inc=${includes[entityType]}&limit=${PAGE_SIZE}&offset=${offset}`;
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) {
        throw new Error(`MusicBrainz returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as BrowseResponse;
    return data[`${entityType}s`] ?? [];
}
