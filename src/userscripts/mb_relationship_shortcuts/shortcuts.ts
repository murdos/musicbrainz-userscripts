import type { Relationship } from './musicbrainz';

const urlRelationsIconClasses: Readonly<Record<string, string>> = {
    allmusic: 'allmusic',
    'amazon asin': 'amazon',
    'creative commons licensed download': 'creativecommons',
    'official homepage': 'home',
    discogs: 'discogs',
    imdb: 'imdb',
    lyrics: 'lyrics',
    secondhandsongs: 'secondhandsongs',
    vgmdb: 'vgmdb',
    wikidata: 'wikidata',
    wikipedia: 'wikipedia',
    'discography entry': 'home',
};

const otherDatabasesIconClasses = {
    'genius.com': 'genius',
    'd-nb.info': 'dnb',
    'www.musik-sammler.de': 'musiksammler',
    'rateyourmusic.com': 'rateyourmusic',
    'www.worldcat.org': 'worldcat',
    'nocs.acum.org.il': 'acum',
    'stereo-ve-mono.com': 'stereo-ve-mono',
    'lantis.jp': 'lantis',
    'jvcmusic.co.jp': 'jvcmusic',
    'metal-archives.com': 'metalarchives',
    'www.sonymusic.co.jp': 'sonymusic',
    'www.offiziellecharts.de': 'offiziellecharts',
};

const streamingIconClasses = {
    '7digital.com': 'sevendigital',
    'audiomack.com': 'audiomack',
    'music.amazon.': 'amazonmusic',
    'music.apple.com': 'applemusic',
    'bandcamp.com': 'bandcamp',
    'www.deezer.com': 'deezer',
    'www.hdtracks.com': 'hdtracks',
    'itunes.apple.com': 'itunes',
    'qobuz.com': 'qobuz',
    'soundcloud.com': 'soundcloud',
    'open.spotify.com': 'spotify',
    'tidal.com': 'tidal',
    'dlsite.com': 'dlsite',
    'beatport.com': 'beatport',
    'mora.jp': 'mora',
    'music.youtube.com': 'youtubemusic',
    'music.bugs.co.kr': 'bugs',
    'melon.com': 'melon',
    'www.youtube.com': 'youtube',
    'archive.org': 'archive',
    'mediafire.com': 'mediafire',
    'store.steampowered.com': 'steam',
};

const purchaseForMailOrderIconClasses = {
    'bandcamp.com': 'bandcamp',
};

const streamingRelationshipTypes = new Set(['free streaming', 'streaming', 'download for free', 'purchase for download']);

const singleFromIcon =
    'data:image/gif;base64,R0lGODlhDwALAJEAAP2ZAZmZmf///wAAACH5BAAAAAAALAAAAAAPAAsAAAIflI+pq2ABY0DAiYmwqOyaCoaHxjHaZp0e9UhQB8dCAQA7';
const remasterIcon = 'http://web.archive.org/web/20060708200714/http://wiki.musicbrainz.org/-/musicbrainz/img/moin-www.png';

interface UrlShortcut {
    href: string;
    iconClass: string;
    ended: boolean;
}

function findIconClass(url: string, iconClasses: Readonly<Record<string, string>>): string | undefined {
    return Object.entries(iconClasses).find(([partialUrl]) => url.includes(partialUrl))?.[1];
}

function getUrlShortcut(relation: Relationship): UrlShortcut | undefined {
    const href = relation.url?.resource;
    if (relation['target-type'] !== 'url' || !href) return undefined;

    let iconClass: string | undefined;
    if (streamingRelationshipTypes.has(relation.type)) {
        iconClass = findIconClass(href, streamingIconClasses);
    } else if (relation.type === 'purchase for mail-order') {
        iconClass = findIconClass(href, purchaseForMailOrderIconClasses);
    }

    iconClass ??= findIconClass(href, otherDatabasesIconClasses);
    if (!iconClass && Object.hasOwn(urlRelationsIconClasses, relation.type)) {
        iconClass = urlRelationsIconClasses[relation.type];
    }
    return iconClass ? { href, iconClass, ended: relation.ended ?? false } : undefined;
}

function getEntityShortcut(relation: Relationship): { href: string; icon: string } | undefined {
    const targetType = relation['target-type'];
    if (targetType === 'release' && relation.type === 'remaster' && relation.release?.id) {
        return { href: `/release/${relation.release.id}`, icon: remasterIcon };
    }
    if ((targetType === 'release_group' || targetType === 'release-group') && relation.type === 'single from') {
        const id = (relation.release_group ?? relation['release-group'])?.id;
        if (id) return { href: `/release-group/${id}`, icon: singleFromIcon };
    }
    return undefined;
}

export function renderShortcuts(relations: Relationship[]): DocumentFragment {
    const urlShortcuts: UrlShortcut[] = [];
    const activeUrlsByIcon = new Map<string, Set<string>>();
    const entityLinksByIcon = new Map<string, string[]>();

    for (const relation of relations) {
        const shortcut = getUrlShortcut(relation);
        if (shortcut) {
            urlShortcuts.push(shortcut);
            if (!shortcut.ended) {
                let activeUrls = activeUrlsByIcon.get(shortcut.iconClass);
                if (!activeUrls) {
                    activeUrls = new Set();
                    activeUrlsByIcon.set(shortcut.iconClass, activeUrls);
                }
                activeUrls.add(shortcut.href);
            }
            continue;
        }

        const entityShortcut = getEntityShortcut(relation);
        if (entityShortcut) {
            const { href, icon } = entityShortcut;
            const links = entityLinksByIcon.get(icon);
            if (links) {
                links.push(href);
            } else {
                entityLinksByIcon.set(icon, [href]);
            }
        }
    }

    const fragment = document.createDocumentFragment();
    const displayedIcons = new Set<string>();
    for (const { href, iconClass, ended } of urlShortcuts) {
        if (ended && activeUrlsByIcon.get(iconClass)?.has(href)) continue;

        const key = `${ended ? 'ended' : 'active'}:${iconClass}`;
        if (displayedIcons.has(key)) continue;
        displayedIcons.add(key);

        const link = document.createElement('a');
        link.href = href;
        const icon = document.createElement('span');
        icon.classList.add('favicon', `${iconClass}-favicon`);
        if (ended) icon.classList.add('ended');
        link.append(icon);
        fragment.append(link);
    }

    for (const [icon, links] of entityLinksByIcon) {
        for (const href of links) {
            const link = document.createElement('a');
            link.href = href;
            const image = document.createElement('img');
            image.src = icon;
            link.append(image);
            fragment.append(link, '\u00a0');
        }
    }

    return fragment;
}
