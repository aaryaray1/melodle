import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Track } from '../shared/types.ts';
import { buildIndex, MAX_RESULTS, matchGenre, mergeResults, searchTracks } from '../src/game/search.ts';

function make(title: string, artist: string): Track {
  return {
    id: `deezer:${artist}:${title}`,
    title,
    artist,
    previewUrl: 'https://cdnt-preview.dzcdn.net/x.mp3',
    previewFrom: 'deezer',
  };
}

// Pool order is the source's own ranking, so earlier means more popular.
const pool: Track[] = [
  make('Blinding Lights', 'The Weeknd'),
  make('Starboy', 'The Weeknd'),
  make('Billie Jean', 'Michael Jackson'),
  make('Save Your Tears', 'The Weeknd'),
  make('bad guy', 'Billie Eilish'),
  make('Beat It', 'Michael Jackson'),
  make('The Hills', 'The Weeknd'),
  make('Thriller', 'Michael Jackson'),
  make('Die For You', 'The Weeknd'),
  make('lovely', 'Billie Eilish'),
  make('Can’t Feel My Face', 'The Weeknd'),
  make('In Your Eyes', 'The Weeknd'),
  make('After Hours', 'The Weeknd'),
  make('Smooth Criminal', 'Michael Jackson'),
  make('ocean eyes', 'Billie Eilish'),
];
const index = buildIndex(pool);
const titles = (query: string) => searchTracks(index, query).map((track) => track.title);

test('searching an artist lists every one of their songs, most popular first', () => {
  assert.deepEqual(titles('the weeknd'), [
    'Blinding Lights',
    'Starboy',
    'Save Your Tears',
    'The Hills',
    'Die For You',
    'Can’t Feel My Face',
    'In Your Eyes',
    'After Hours',
  ]);
});

test('a partial artist name works before you finish typing', () => {
  assert.deepEqual(titles('weeknd').slice(0, 2), ['Blinding Lights', 'Starboy']);
  assert.deepEqual(titles('michael').slice(0, 3), ['Billie Jean', 'Beat It', 'Thriller']);
});

test('an artist with only a few songs returns only what they have', () => {
  const found = titles('billie eilish');
  assert.deepEqual(found, ['bad guy', 'lovely', 'ocean eyes']);
});

test('a title that starts with the query still leads, even when an artist matches it', () => {
  const found = titles('billie');
  assert.equal(found[0], 'Billie Jean', 'the song called Billie Jean must not be buried under Billie Eilish');
  assert.ok(found.includes('bad guy'), 'Billie Eilish should still be offered');
});

test('searching a song title finds that song', () => {
  assert.equal(titles('blinding')[0], 'Blinding Lights');
  assert.equal(titles('smooth criminal')[0], 'Smooth Criminal');
});

test('a misspelt title still turns up', () => {
  assert.ok(titles('blinidng lights').includes('Blinding Lights'));
});

test('case and punctuation do not matter', () => {
  assert.equal(titles('THE WEEKND').length, 8);
  assert.ok(titles('cant feel my face').includes('Can’t Feel My Face'));
});

test('an empty query offers nothing', () => {
  assert.deepEqual(titles(''), []);
  assert.deepEqual(titles('   '), []);
});

test('nonsense returns nothing rather than the whole pool', () => {
  assert.ok(titles('zzzqqqxyw').length < 3);
});

test('a word in the middle of titles finds every song with it', () => {
  const found = titles('eyes');
  assert.ok(found.includes('In Your Eyes'));
  assert.ok(found.includes('ocean eyes'));
});

test('every song whose title starts with the query is listed, not just the first two', () => {
  const big = buildIndex(
    Array.from({ length: 30 }, (_, n) => make(`Love Song ${n}`, `Singer ${n}`)).concat(make('Lovely Day', 'Bill Withers')),
  );
  const found = searchTracks(big, 'love').map((track) => track.title);
  assert.equal(found.length, 31);
  assert.equal(found[0], 'Love Song 0', 'pool order still decides who comes first');
});

test('the list stops at the cap however broad the query', () => {
  const huge = buildIndex(Array.from({ length: 200 }, (_, n) => make(`The Song ${n}`, `The Band ${n}`)));
  assert.equal(searchTracks(huge, 'the').length, MAX_RESULTS);
});

test('an empty pool searches cleanly', () => {
  assert.deepEqual(searchTracks(buildIndex([]), 'anything'), []);
});

test('worldwide results lead, pool-only matches follow, and nothing is listed twice', () => {
  const remote = [make('Blinding Lights', 'The Weeknd'), make('Heartless', 'The Weeknd'), make('Blinding Lights', 'The Weeknd')];
  remote[2] = { ...(remote[2] as Track), id: 'deezer:live-version' };
  const local = [make('Starboy', 'The Weeknd'), make('Blinding Lights', 'The Weeknd')];
  const merged = mergeResults(remote, local).map((track) => track.title);
  assert.deepEqual(merged, ['Blinding Lights', 'Heartless', 'Starboy']);
});

test('the merged list stops at the cap', () => {
  const remote = Array.from({ length: 30 }, (_, n) => make(`Remote ${n}`, 'A'));
  const local = Array.from({ length: 30 }, (_, n) => make(`Local ${n}`, 'B'));
  assert.equal(mergeResults(remote, local).length, MAX_RESULTS);
});

const genres = [
  { id: '0', label: 'Global hits' },
  { id: '132', label: 'Pop' },
  { id: '152', label: 'Rock' },
  { id: '116', label: 'Rap/Hip Hop' },
];

test('a genre named outright is matched, whole word or exact', () => {
  assert.equal(matchGenre(genres, 'rock')?.id, '152');
  assert.equal(matchGenre(genres, 'Rock')?.id, '152');
  assert.equal(matchGenre(genres, 'rap')?.id, '116');
});

test('a genre named by its second word still matches ("hip hop" for Rap/Hip Hop)', () => {
  assert.equal(matchGenre(genres, 'hip hop')?.id, '116');
});

test('too short a query never guesses a genre', () => {
  assert.equal(matchGenre(genres, 'po'), null);
  assert.equal(matchGenre(genres, ''), null);
});

test('a song title that happens to start the same way is not mistaken for the genre', () => {
  assert.equal(matchGenre(genres, 'popular'), null);
});

test('no genre fits, nothing is matched', () => {
  assert.equal(matchGenre(genres, 'jazz'), null);
});
