import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from 'vitest';

import { RELEASES } from './config.ts';
import { loadParseDiscogsRelease } from './load-parser.ts';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.join(DIR, 'fixtures');
const SNAPSHOTS_DIR = path.join(DIR, 'snapshots');

const {
    parseDiscogsRelease,
    getDiscogsToken,
    setDiscogsToken,
    insertDiscogsTokenSection,
    getDiscogsLinkKey,
    document: page,
    ajaxRequests,
} = loadParseDiscogsRelease();

const releases = RELEASES.map(({ url, description }) => ({
    id: path.basename(new URL(url).pathname),
    description,
}));

function linkKey(id: string): string {
    const key = getDiscogsLinkKey(`https://www.discogs.com/release/${id}`);
    if (typeof key !== 'string') throw new Error(`no link key for release ${id}`);
    return key;
}

function readFixture(id: string): Record<string, unknown> {
    return JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, `${id}.json`), 'utf8')) as Record<string, unknown>;
}

test('the Discogs token round-trips through storage', () => {
    expect(getDiscogsToken()).toBe('');
    setDiscogsToken('abc123');
    expect(getDiscogsToken()).toBe('abc123');
    setDiscogsToken('');
    expect(getDiscogsToken()).toBe('');
});

test('insertDiscogsTokenSection asks for a token and links to the Discogs settings', () => {
    insertDiscogsTokenSection('release/1', 'Your token was rejected, please check it.');
    const section = page.querySelector('.musicbrainz');
    expect(section?.textContent).toContain('Your token was rejected');
    expect(section?.querySelector('a')?.getAttribute('href')).toBe('https://www.discogs.com/settings/developers');
    expect(page.querySelector('#discogs_token_input')?.getAttribute('type')).toBe('password');
});

test('saving a token stores it and retries the request', () => {
    insertDiscogsTokenSection(linkKey('249504'));
    const input = page.querySelector<HTMLInputElement>('#discogs_token_input');
    const save = page.querySelector<HTMLButtonElement>('#discogs_token_submit');
    expect(input).not.toBeNull();
    expect(save).not.toBeNull();

    input!.value = '  secret-token  ';
    save!.click();

    expect(getDiscogsToken()).toBe('secret-token');
    expect(ajaxRequests[ajaxRequests.length - 1]).toMatchObject({
        url: 'https://api.discogs.com/releases/249504',
        headers: { Authorization: 'Discogs token=secret-token' },
    });
    setDiscogsToken('');
});

test('a rejected token asks for a new one, other failures show an error', () => {
    insertDiscogsTokenSection(linkKey('249504'));
    page.querySelector<HTMLInputElement>('#discogs_token_input')!.value = 'revoked-token';
    page.querySelector<HTMLButtonElement>('#discogs_token_submit')!.click();
    const request = ajaxRequests[ajaxRequests.length - 1]!;

    request.error({ status: 401 }, 'error', 'Unauthorized');
    expect(page.querySelector('#discogs_token_input')).not.toBeNull();
    expect(page.querySelector('.musicbrainz')?.textContent).toContain('Your token was rejected');

    request.error({ status: 429 }, 'error', 'Too Many Requests');
    expect(page.querySelector('#discogs_token_input')).toBeNull();
    expect(page.querySelector('.musicbrainz')?.textContent).toContain('Discogs request failed (status 429).');
    setDiscogsToken('');
});

test.each(releases)('$id: $description', ({ id }) => {
    const fixture = readFixture(id);
    const snapshot = JSON.parse(fs.readFileSync(path.join(SNAPSHOTS_DIR, `${id}.json`), 'utf8')) as Record<string, unknown>;

    const result = JSON.parse(JSON.stringify(parseDiscogsRelease(fixture))) as Record<string, unknown>;

    expect(result).toEqual(snapshot);
});
