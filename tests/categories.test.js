import test from 'node:test';
import assert from 'node:assert/strict';

import { openDatabase } from '../server/db.js';
import { upsertSource, updateAnnotation, getRepo, listFilterOptions, bulkUpdateTags, renameTag } from '../server/repos.js';
import { searchRepos } from '../server/search.js';

function meta(id, name, description = '') {
  return {
    githubId: id, owner: 'o', name, fullName: `o/${name}`, htmlUrl: `https://github.com/o/${name}`,
    description, topics: [], language: 'TypeScript', licenseId: 'MIT', archived: false,
    pushedAt: '2026-09-01T00:00:00Z', stars: 1, defaultBranch: 'main',
  };
}

function seed() {
  const db = openDatabase(':memory:');
  for (let i = 1; i <= 4; i++) upsertSource(db, meta(i, `repo${i}`, `desc ${i}`), { readme: `# repo${i}` });
  updateAnnotation(db, 1, { tags: ['前端视觉'], notes: 'keep me' });
  updateAnnotation(db, 2, { tags: ['前端视觉', '金融'] });
  return db;
}

test('filter options expose category counts and the uncategorized count', () => {
  const db = seed();
  const f = listFilterOptions(db);
  assert.deepEqual(f.tagCounts, [{ name: '前端视觉', count: 2 }, { name: '金融', count: 1 }]);
  assert.equal(f.untagged, 2);
  assert.equal(f.total, 4);
});

test('untagged filter lists only repositories without a category', () => {
  const db = seed();
  const r = searchRepos(db, { untagged: true });
  assert.deepEqual(r.items.map((i) => i.row.name).sort(), ['repo3', 'repo4']);
});

test('search limit can be raised for link export, default stays capped', () => {
  const db = openDatabase(':memory:');
  for (let i = 1; i <= 230; i++) upsertSource(db, meta(i, `r${i}`), {});
  assert.equal(searchRepos(db, { limit: 5000 }).items.length, 200);
  assert.equal(searchRepos(db, { limit: 5000, maxLimit: 5000, highlight: false }).items.length, 230);
});

test('bulk add/remove categories touches only tags', () => {
  const db = seed();
  const res = bulkUpdateTags(db, { ids: [1, 3, 4, 999], add: ['金融'], remove: ['前端视觉'] });
  assert.equal(res.updated, 3);
  assert.deepEqual(getRepo(db, 1).annotation.tags, ['金融']);
  assert.equal(getRepo(db, 1).annotation.notes, 'keep me');
  assert.deepEqual(getRepo(db, 3).annotation.tags, ['金融']);
  assert.deepEqual(getRepo(db, 2).annotation.tags, ['前端视觉', '金融']);
  // No-op changes are not counted.
  assert.equal(bulkUpdateTags(db, { ids: [1], add: ['金融'] }).updated, 0);
});

test('bulk update validates input', () => {
  const db = seed();
  assert.throws(() => bulkUpdateTags(db, { ids: [], add: ['x'] }), /ids/);
  assert.throws(() => bulkUpdateTags(db, { ids: [1] }), /add or remove/);
  assert.throws(() => bulkUpdateTags(db, { ids: [1], add: ['x'.repeat(101)] }), /add/);
});

test('rename merges into an existing category; empty target deletes', () => {
  const db = seed();
  assert.equal(renameTag(db, { from: '金融', to: '前端视觉' }).updated, 1);
  assert.deepEqual(getRepo(db, 2).annotation.tags, ['前端视觉']);
  assert.equal(renameTag(db, { from: '前端视觉', to: '' }).updated, 2);
  assert.equal(listFilterOptions(db).untagged, 4);
  assert.throws(() => renameTag(db, { from: '' }), /from is required/);
});

test('searchRepos sorts by saved, stars, pushed, name and rejects invalid sort', () => {
  const db = openDatabase(':memory:');
  const item = (id, name, { description = 'common tool', pushedAt = null, stars = null, readme = '' } = {}) => ({
    githubId: id, owner: 'o', name, fullName: `o/${name}`, htmlUrl: `https://github.com/o/${name}`,
    description, topics: [], language: 'TypeScript', licenseId: 'MIT', archived: false,
    pushedAt, stars, defaultBranch: 'main',
  });
  upsertSource(db, item(1, 'zebra', { pushedAt: '2026-01-01T00:00:00Z', stars: 5 }), {});
  upsertSource(db, item(2, 'Alpha', { description: 'other', pushedAt: '2026-03-01T00:00:00Z', stars: 50 }), { readme: 'common in readme' });
  upsertSource(db, item(3, 'beta', { pushedAt: '2026-04-01T00:00:00Z', stars: null }), {});
  upsertSource(db, item(4, 'gamma', { pushedAt: null, stars: 50 }), {});

  db.prepare('UPDATE repos SET created_at = ? WHERE id = ?').run('2026-01-01T00:00:00Z', 1);
  db.prepare('UPDATE repos SET created_at = ? WHERE id = ?').run('2026-01-02T00:00:00Z', 2);
  db.prepare('UPDATE repos SET created_at = ? WHERE id = ?').run('2026-01-03T00:00:00Z', 3);
  db.prepare('UPDATE repos SET created_at = ? WHERE id = ?').run('2026-01-04T00:00:00Z', 4);

  const names = (opts) => searchRepos(db, opts).items.map((i) => i.row.name);

  assert.deepEqual(names({ sort: 'stars' }), ['gamma', 'Alpha', 'zebra', 'beta']);
  assert.deepEqual(names({ sort: 'pushed' }), ['beta', 'Alpha', 'zebra', 'gamma']);
  assert.deepEqual(names({ sort: 'name' }), ['Alpha', 'beta', 'gamma', 'zebra']);
  assert.deepEqual(names({ sort: 'saved' }), ['gamma', 'beta', 'Alpha', 'zebra']);
  assert.deepEqual(names({ sort: null }), ['gamma', 'beta', 'Alpha', 'zebra']);

  const savedQuery = searchRepos(db, { q: 'common', sort: 'saved' });
  const nullQuery = searchRepos(db, { q: 'common', sort: null });
  assert.deepEqual(savedQuery.items.map((i) => i.row.name), nullQuery.items.map((i) => i.row.name));
  const ranks = savedQuery.items.map((i) => i.row.rank);
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  assert.equal(savedQuery.items.at(-1).row.name, 'Alpha');

  assert.throws(() => searchRepos(db, { sort: 'bogus' }), (err) => err.code === 'invalid_filter');
});
