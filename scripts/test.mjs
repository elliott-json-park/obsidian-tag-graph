/*
 * Unit tests for the parts that do not need Obsidian: the graph model and the
 * frontmatter / inline-tag edits. Both are bundled to a temporary CommonJS file
 * with esbuild and exercised with node:assert.
 *
 *   node scripts/test.mjs
 */
import esbuild from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const dir = mkdtempSync(join(tmpdir(), 'tag-graph-test-'));
const require = createRequire(import.meta.url);
let passed = 0, failed = 0;

/** Stands in for the obsidian module: getLanguage() answers with globalThis.obsidianLanguage. */
const obsidianStub = {
  name: 'obsidian-stub',
  setup(b) {
    b.onResolve({ filter: /^obsidian$/ }, () => ({ path: 'obsidian', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const getLanguage = () => globalThis.obsidianLanguage || "en"; export class Modal {}; export const setIcon = () => {};' }));
  },
};

async function load(entry) {
  const out = join(dir, entry.replace(/\W/g, '_') + '.cjs');
  await esbuild.build({ entryPoints: [entry], bundle: true, format: 'cjs', platform: 'node', outfile: out, logLevel: 'silent', plugins: [obsidianStub] });
  return require(out);
}

function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.message ? e.message.split('\n').join('\n       ') : e)); }
}

const M = await load('src/model.ts');
const F = await load('src/frontmatter.ts');
const I = await load('src/insights.ts');
const T = await load('src/tidy.ts');
const L = await load('src/i18n.ts');
const V = await load('src/motion.ts');
const STAR = await load('src/star.ts');

/* ---------------------------------------------------------------- fixtures */

const tags = { id: 'file.tags', label: 'Tags', kind: 'tags', list: true };
const status = { id: 'note.status', label: 'Status', kind: 'text', list: false };
const project = { id: 'note.project', label: 'Project', kind: 'link', list: false };
const tv = t => ({ key: M.tagKey(t), label: M.tagLabel(t) });
const sv = s => ({ key: s, label: s });

function note(path, { t = [], s = [], p = [], links = [], colors = [] } = {}) {
  const i = path.lastIndexOf('/');
  return {
    path, name: path.slice(i + 1).replace(/\.md$/, ''), folder: i < 0 ? '' : path.slice(0, i),
    facets: { 'file.tags': t.map(tv), 'note.status': s.map(sv), 'note.project': p }, colors, links,
  };
}

const opts = (o = {}) => ({
  facets: [tags], minCount: 1, splitByFolder: false, linkKinds: new Set(M.LINK_KINDS),
  hidden: new Set(), showIsolated: true, ...o,
});

const ids = m => m.nodes.map(n => n.id).sort();
const hubs = m => m.nodes.filter(n => n.type === 'hub').map(n => n.label).sort();

/* ---------------------------------------------------------------- model */

console.log('model');

test('notes sharing a tag meet at one hub', () => {
  const m = M.buildGraph([note('a.md', { t: ['x'] }), note('b.md', { t: ['#X'] })], opts());
  assert.deepEqual(hubs(m), ['#x']);
  assert.equal(m.edges.filter(e => e.type === 'member').length, 2);
});

test('minCount hides values used by too few notes and counts them in the legend', () => {
  const m = M.buildGraph([note('a.md', { t: ['x', 'typo'] }), note('b.md', { t: ['x'] })], opts({ minCount: 2 }));
  assert.deepEqual(hubs(m), ['#x']);
  const lf = m.legend[0];
  assert.equal(lf.values.find(v => v.label === '#typo').belowMin, true);
});

test('a hidden value and a hidden facet are not drawn', () => {
  const ns = [note('a.md', { t: ['x', 'y'], s: ['done'] }), note('b.md', { t: ['x', 'y'], s: ['done'] })];
  const m1 = M.buildGraph(ns, opts({ facets: [tags, status], hidden: new Set([M.hubKey('file.tags', 'y')]) }));
  assert.deepEqual(hubs(m1), ['#x', 'done']);
  const m2 = M.buildGraph(ns, opts({ facets: [tags, status], hidden: new Set(['note.status']) }));
  assert.deepEqual(hubs(m2), ['#x', '#y']);
  assert.equal(m2.legend[1].hidden, true);
});

test('split by folder adds one sub-hub per folder, joined to the hub', () => {
  const ns = [note('Games/a.md', { t: ['toread'] }), note('Games/b.md', { t: ['toread'] }), note('Books/c.md', { t: ['toread'] })];
  const m = M.buildGraph(ns, opts({ splitByFolder: true }));
  const subs = m.nodes.filter(n => n.type === 'subhub');
  assert.equal(subs.length, 2);
  assert.deepEqual(subs.map(s => s.subFolder).sort(), ['Books', 'Games']);
  assert.equal(subs.find(s => s.subFolder === 'Games').count, 2);
  assert.equal(m.edges.filter(e => e.type === 'split').length, 2);
  // Notes join the sub-hub, not the hub.
  const hub = M.hubId('file.tags', 'toread');
  assert.equal(m.edges.filter(e => e.type === 'member' && e.target === hub).length, 0);
});

test('split by folder leaves a single-folder value unsplit', () => {
  const m = M.buildGraph([note('G/a.md', { t: ['x'] }), note('G/b.md', { t: ['x'] })], opts({ splitByFolder: true }));
  assert.equal(m.nodes.filter(n => n.type === 'subhub').length, 0);
});

test('a link value that is itself a note joins members to that note, with no hub', () => {
  const ns = [
    note('P.md'),
    note('t1.md', { p: [{ key: 'link:P.md', label: 'P', notePath: 'P.md' }] }),
    note('t2.md', { p: [{ key: 'link:P.md', label: 'P', notePath: 'P.md' }] }),
  ];
  const m = M.buildGraph(ns, opts({ facets: [project], minCount: 5 }));
  assert.deepEqual(hubs(m), []);
  assert.equal(m.edges.filter(e => e.type === 'member' && e.target === M.noteId('P.md')).length, 2);
  assert.equal(m.legend[0].values[0].isNote, true);
  assert.equal(m.legend[0].values[0].belowMin, false);
});

test('links are classified, deduplicated and filtered by kind', () => {
  const ns = [
    note('a.md', { links: [
      { target: 'b.md', kind: 'body' }, { target: 'b.md', kind: 'body' },
      { target: 'b.md', kind: 'heading' }, { target: 'c.md', kind: 'block' },
      { target: 'a.md', kind: 'body' }, { target: 'zz.md', kind: 'body' },
    ] }),
    note('b.md', { links: [{ target: 'a.md', kind: 'body' }] }),
    note('c.md'),
  ];
  const m = M.buildGraph(ns, opts({ facets: [], linkKinds: new Set(['body']) }));
  assert.deepEqual(m.linkCounts, { body: 1, heading: 1, block: 1, property: 0, embed: 0 });
  assert.equal(m.edges.length, 1);
  assert.equal(m.edges[0].kind, 'body');
  // a links b and b links a back: one edge, marked two-way.
  assert.equal(m.edges[0].both, true);
  const one = M.buildGraph([note('a.md', { links: [{ target: 'b.md', kind: 'body' }] }), note('b.md')], opts({ facets: [] }));
  assert.equal(one.edges[0].both, undefined);
});

test('isolated notes can be left out', () => {
  const ns = [note('a.md', { t: ['x'] }), note('b.md', { t: ['x'] }), note('lonely.md')];
  assert.equal(M.buildGraph(ns, opts()).nodes.length, 4);
  assert.deepEqual(ids(M.buildGraph(ns, opts({ showIsolated: false }))).includes(M.noteId('lonely.md')), false);
});

test('colour keys are ordered by use', () => {
  const ns = [note('a.md', { colors: ['red'] }), note('b.md', { colors: ['blue'] }), note('c.md', { colors: ['blue', 'red'] }), note('d.md', { colors: ['blue'] })];
  assert.deepEqual(M.buildGraph(ns, opts({ facets: [] })).colorKeys.map(c => c.key), ['blue', 'red']);
});

test('a note listing the same value twice joins its hub once', () => {
  const n = note('a.md', { t: ['x', 'X', '#x'] });
  const m = M.buildGraph([n, note('b.md', { t: ['x'] })], opts());
  assert.equal(m.edges.filter(e => e.source === M.noteId('a.md')).length, 1);
});

test('helpers', () => {
  assert.equal(M.wikilinkPath('[[A/B#h|alias]]'), 'A/B');
  assert.equal(M.wikilinkPath('plain'), null);
  assert.equal(M.bodyLinkKind('a#^blk'), 'block');
  assert.equal(M.bodyLinkKind('a#Heading'), 'heading');
  assert.equal(M.bodyLinkKind('a'), 'body');
  assert.deepEqual(M.rawValues(['a', ['b', null], 3, true, { x: 1 }, '  ']), ['a', 'b', '3', 'true']);
  assert.equal(M.folderLabel('a/b/c'), 'c');
  assert.equal(M.folderLabel(''), '/');
});

test('folderMoveDest: a folder dropped on a folder goes inside it, never into itself', () => {
  assert.deepEqual(M.folderMoveDest('Inbox/Books', 'Library'), { dest: 'Library/Books' });
  assert.deepEqual(M.folderMoveDest('Inbox/Books', '/'), { dest: 'Books' });
  assert.deepEqual(M.folderMoveDest('Books', 'Library/2026'), { dest: 'Library/2026/Books' });
  assert.deepEqual(M.folderMoveDest('Books', 'Books'), { reason: 'inside' });
  assert.deepEqual(M.folderMoveDest('Books', 'Books/Old'), { reason: 'inside' });
  // A sibling whose name only starts the same is not inside.
  assert.deepEqual(M.folderMoveDest('Books', 'Books2'), { dest: 'Books2/Books' });
  assert.deepEqual(M.folderMoveDest('Library/Books', 'Library'), { reason: 'same' });
  assert.deepEqual(M.folderMoveDest('Books', '/'), { reason: 'same' });
  assert.deepEqual(M.folderMoveDest('/', 'Library'), { reason: 'root' });
});

/* ---------------------------------------------------------------- insights */

const folderFacet = { id: 'file.folder', label: 'Folder', kind: 'folder', list: false };
const inFolder = path => {
  const n = note(path);
  const key = n.folder || '/';
  n.facets['file.folder'] = [{ key, label: key === '/' ? 'Vault root' : key }];
  return n;
};

test('folder tree: each folder hub joins its parent, drawing empty parents, one subtree per top-level folder', () => {
  const notes = [inFolder('Work/Clients/Acme/a.md'), inFolder('Work/b.md'), inFolder('Home/c.md'), inFolder('d.md')];
  const flat = M.buildGraph(notes, opts({ facets: [folderFacet] }));
  assert.equal(flat.edges.filter(e => e.type === 'tree').length, 0);
  const m = M.buildGraph(notes, opts({ facets: [folderFacet], folderTree: true }));
  const tree = m.edges.filter(e => e.type === 'tree').map(e => e.source + ' -> ' + e.target).sort();
  const h = k => M.hubId('file.folder', k);
  assert.deepEqual(tree, [h('Work/Clients') + ' -> ' + h('Work'), h('Work/Clients/Acme') + ' -> ' + h('Work/Clients')].sort());
  const clients = m.nodes.find(n => n.id === h('Work/Clients'));
  assert.equal(clients.structural, true);
  assert.equal(clients.count, 0);
  assert.equal(m.nodes.find(n => n.id === h('Work')).structural, undefined);
  // Top-level folders and the root are not joined to anything.
  assert.ok(!m.edges.some(e => e.type === 'tree' && (e.source === h('Home') || e.source === h('/') || e.target === h('/'))));
});

test('folder tree: a hidden folder is skipped over, a below-minimum parent is drawn with its notes', () => {
  const notes = [inFolder('A/B/C/x.md'), inFolder('A/B/C/y.md'), inFolder('A/z.md')];
  const h = k => M.hubId('file.folder', k);
  const m = M.buildGraph(notes, opts({ facets: [folderFacet], folderTree: true, minCount: 2,
    hidden: new Set([M.hubKey('file.folder', 'A/B')]) }));
  const tree = m.edges.filter(e => e.type === 'tree').map(e => e.source + ' -> ' + e.target);
  assert.deepEqual(tree, [h('A/B/C') + ' -> ' + h('A')]);
  assert.ok(!m.nodes.some(n => n.id === h('A/B')));
  const a = m.nodes.find(n => n.id === h('A'));
  assert.equal(a.count, 1);
  assert.equal(a.structural, false);
  assert.ok(m.edges.some(e => e.type === 'member' && e.source === M.noteId('A/z.md') && e.target === h('A')));
});

test('folder names: hubs are labelled with the folder name instead of the path', () => {
  const notes = [inFolder('Work/Clients/a.md'), inFolder('b.md')];
  const m = M.buildGraph(notes, opts({ facets: [folderFacet], folderTree: true, folderNames: true }));
  assert.deepEqual(hubs(m), ['Clients', 'Vault root', 'Work']);
  assert.deepEqual(hubs(M.buildGraph(notes, opts({ facets: [folderFacet] }))), ['Vault root', 'Work/Clients']);
});

test('validFileName refuses the characters Obsidian refuses', () => {
  assert.equal(M.validFileName('Meeting notes 2026-10-15'), true);
  assert.equal(M.validFileName('회의록'), true);
  for (const bad of ['a/b', 'a\\b', 'a:b', 'a#b', 'a^b', 'a[b', 'a]b', 'a|b', 'a?b', '.', '..']) assert.equal(M.validFileName(bad), false, bad);
});

console.log('insights');

const inote = (path, tags) => {
  const i = path.lastIndexOf('/');
  return { path, name: path.slice(i + 1).replace(/\.md$/, ''), folder: i < 0 ? '' : path.slice(0, i), values: { 'file.tags': tags.map(tv) }, mtime: 0 };
};

test('valueInsight: members, their folders, and the values they come with', () => {
  const ns = [
    inote('Tasks/b.md', ['task', 'urgent']), inote('Tasks/a.md', ['task', 'urgent', 'home']),
    inote('Inbox/c.md', ['task']), inote('Inbox/d.md', ['idea']),
  ];
  const vi = I.valueInsight(ns, 'file.tags', 'task');
  assert.deepEqual(vi.notes.map(n => n.name), ['a', 'b', 'c']);
  assert.deepEqual(vi.folders, [{ key: 'Tasks', count: 2 }, { key: 'Inbox', count: 1 }]);
  assert.deepEqual(vi.together.map(t => [t.label, t.count]), [['#urgent', 2], ['#home', 1]]);
});

test('valueInsight: the latest member and how many changed recently', () => {
  const D = 86400000, now = 100 * D;
  const ns = [inote('a.md', ['x']), inote('b.md', ['x']), inote('c.md', ['x']), inote('d.md', ['y'])];
  ns[0].mtime = now - 2 * D; ns[1].mtime = now - 40 * D; ns[3].mtime = now;
  const vi = I.valueInsight(ns, 'file.tags', 'x', now);
  assert.equal(vi.latest.name, 'a');
  assert.equal(vi.recent, 1);
  assert.equal(I.valueInsight(ns, 'file.tags', 'x').recent, 0);
});

test('groupByFolder: folders in name order with the root last, notes in name order inside', () => {
  const n = (path) => {
    const i = path.lastIndexOf('/');
    return { path, name: path.slice(i + 1).replace(/\.md$/, ''), folder: i < 0 ? '' : path.slice(0, i), values: {}, mtime: 0 };
  };
  const groups = I.groupByFolder([n('Photos/b.md'), n('root note.md'), n('Games/Zelda.md'), n('apple/x.md'),
    n('Games/Dota.md'), n('Photos/a.md'), n('Games/mods/Dota mod.md')]);
  assert.deepEqual(groups.map(g => g.folder), ['apple', 'Games', 'Games/mods', 'Photos', '']);
  assert.deepEqual(groups[1].notes.map(x => x.name), ['Dota', 'Zelda']);
  assert.deepEqual(groups[3].notes.map(x => x.name), ['a', 'b']);
  assert.equal(groups.reduce((k, g) => k + g.notes.length, 0), 7);
});

test('similarNotes weighs rare shared values above common ones, and missing finds untagged notes', () => {
  const ns = [inote('a.md', ['task', 'homelab']), inote('b.md', ['task']), inote('c.md', ['task']), inote('d.md', ['task']),
    inote('e.md', ['homelab']), inote('f.md', [])];
  // e shares one rare value; b-d share one common one.
  assert.deepEqual(I.similarNotes(ns, 'a.md', 2).map(s => [s.note.name, s.shared]), [['e', ['#homelab']], ['b', ['#task']]]);
  const both = [inote('a.md', ['x', 'y']), inote('b.md', ['x', 'y']), inote('c.md', ['y'])];
  assert.deepEqual(I.similarNotes(both, 'a.md')[0].shared, ['#x', '#y']);
  assert.deepEqual(I.similarNotes(ns, 'f.md'), []);
  assert.deepEqual(I.missing(ns, 'file.tags').map(n => n.name), ['f']);
});

test('nearDuplicates: plurals, separators and typos, but not short look-alikes', () => {
  const v = (label, count) => ({ key: label.toLowerCase(), label, count });
  const pairs = I.nearDuplicates([v('#recipe', 6), v('#recipes', 2), v('#to-read', 1), v('#toread', 3),
    v('#game', 5), v('#gate', 1), v('#jounral', 1), v('#journal', 9), v('#boxes', 1), v('#box', 2), v('#study', 2), v('#studies', 1)]);
  const names = pairs.map(p => p.from.label + '>' + p.into.label).sort();
  assert.deepEqual(names, ['#boxes>#box', '#jounral>#journal', '#recipes>#recipe', '#studies>#study', '#to-read>#toread']);
  assert.equal(I.looseForm('#Class'), 'class');
});

test('nodeCommand: remove and delete act on what the right-click menu offers, and nothing else (#3)', () => {
  const note = { id: 'n', type: 'note', path: 'a.md', label: 'a', count: 0, colors: [] };
  const hub = (valueKey, type = 'hub') => ({ id: 'h', type, facet: 'f', valueKey, label: valueKey, count: 1, colors: [] });
  assert.equal(M.nodeCommand('delete', note, undefined), 'delete-note');
  assert.equal(M.nodeCommand('remove', note, undefined), null);
  assert.equal(M.nodeCommand('remove', hub('#a'), 'tags'), 'remove-all');
  assert.equal(M.nodeCommand('remove', hub('#a', 'subhub'), 'tags'), 'remove-all');
  assert.equal(M.nodeCommand('remove', hub('x'), 'text'), 'remove-all');
  assert.equal(M.nodeCommand('delete', hub('#a'), 'tags'), null);
  assert.equal(M.nodeCommand('remove', hub('x'), 'readonly'), null);
  assert.equal(M.nodeCommand('remove', hub('Projects'), 'folder'), null);
  assert.equal(M.nodeCommand('delete', hub('Projects'), 'folder'), 'delete-folder');
  assert.equal(M.nodeCommand('delete', hub('/'), 'folder'), null);
  assert.equal(M.nodeCommand('delete', undefined, undefined), null);
});

/* ---------------------------------------------------------------- i18n */

console.log('tidy');

{
  const DAY = 86400000, now = 1000 * DAY;
  const use = (label, n, daysAgo) => ({
    key: M.tagKey(label), label: M.tagLabel(label),
    notes: Array.from({ length: n }, (_, i) => label + i + '.md'), latest: now - daysAgo * DAY,
  });
  const tags = [use('recipe', 6, 2), use('recipes', 2, 3), use('old-project', 4, 400), use('once', 1, 60), use('fresh', 1, 2), use('busy', 9, 1)];

  test('tidyList: look-alikes first (less used into more used), then stale tags, then old one-note tags', () => {
    const { items, total } = T.tidyList(tags, { now, kept: new Set() });
    assert.deepEqual(items.map(i => i.id), ['dup:recipes>recipe', 'stale:old-project', 'single:once']);
    assert.equal(total, 3);
    assert.equal(items[1].days, 400);
  });

  test('tidyList: a kept item is not offered again, and the limit cuts the list but not the total', () => {
    const kept = new Set([T.dupId('recipes', 'recipe')]);
    assert.deepEqual(T.tidyList(tags, { now, kept }).items.map(i => i.id), ['stale:old-project', 'single:once']);
    const cut = T.tidyList(tags, { now, kept: new Set(), limit: 1 });
    assert.equal(cut.items.length, 1);
    assert.equal(cut.total, 3);
  });

  test('tidyList: a tag in a look-alike pair is not also listed as rare', () => {
    const { items } = T.tidyList([use('meeting', 1, 90), use('meetings', 5, 90)], { now, kept: new Set() });
    assert.deepEqual(items.map(i => i.id), ['dup:meeting>meetings']);
  });
}

console.log('i18n');

const placeholders = s => new Set(s.match(/\{\w+\}/g) || []);

test('every English string has a Chinese one, with the same placeholders', () => {
  const { en, zh, ko } = L.i18nTables();
  assert.deepEqual(Object.keys(en).filter(k => !(k in zh)), []);
  assert.deepEqual(Object.keys(zh).filter(k => !(k in en)), []);
  for (const k of Object.keys(ko)) assert.ok(k in en, 'ko has unknown key ' + k);
  // tip.links spells out "links out" and "backlinks" instead of taking them as labels.
  const optional = new Set(['{outLabel}', '{inLabel}']);
  for (const [k, s] of Object.entries(en)) {
    for (const p of placeholders(zh[k])) assert.ok(placeholders(s).has(p), `zh ${k} has unknown ${p}`);
    for (const p of placeholders(s)) if (!optional.has(p)) assert.ok(placeholders(zh[k]).has(p), `zh ${k} misses ${p}`);
    assert.ok(zh[k].trim(), `zh ${k} is empty`);
  }
});

test('language: auto follows Obsidian (zh, zh-TW → Chinese), a choice overrides it', () => {
  assert.equal(L.langOf('zh'), 'zh');
  assert.equal(L.langOf('zh-TW'), 'zh');
  assert.equal(L.langOf('ko'), 'ko');
  assert.equal(L.langOf('ja'), 'en');
  globalThis.obsidianLanguage = 'zh-TW';
  L.initI18n('auto');
  assert.equal(L.t('view.name'), '标签图谱');
  assert.equal(L.t('ui.notes', { n: 3 }), '3 篇笔记');
  L.initI18n('en');
  assert.equal(L.t('view.name'), 'Tag graph');
  globalThis.obsidianLanguage = 'ko';
  L.initI18n();
  assert.equal(L.t('view.name'), '태그 그래프');
  L.initI18n('zh');
  const now = Date.UTC(2026, 9, 16), D = 86400000;
  assert.equal(L.ago(now - 10 * 1000, now), '刚刚');
  assert.equal(L.ago(now - D, now), '昨天');
  assert.equal(L.ago(now - 3 * D, now), '3 天前');
  assert.equal(L.ago(now - 400 * D, now), '1 年前');
  assert.equal(L.isLangChoice('zh'), true);
  assert.equal(L.isLangChoice('fr'), false);
  L.initI18n('en');
  delete globalThis.obsidianLanguage;
});

/* ---------------------------------------------------------------- frontmatter */

console.log('frontmatter');

const eq = v => raw => raw.trim() === v;
const teq = v => raw => M.tagKey(raw) === M.tagKey(v);

test('fmAdd appends to a list and does not duplicate', () => {
  const fm = { aliases: ['x'] };
  assert.equal(F.fmAdd(fm, 'aliases', 'y', true, eq('y')), true);
  assert.deepEqual(fm.aliases, ['x', 'y']);
  assert.equal(F.fmAdd(fm, 'aliases', 'y', true, eq('y')), false);
});

test('fmAdd replaces a single value, and wraps a scalar when the facet is a list', () => {
  const fm = { status: 'todo' };
  F.fmAdd(fm, 'status', 'done', false, eq('done'));
  assert.equal(fm.status, 'done');
  const fm2 = { area: 'work' };
  F.fmAdd(fm2, 'area', 'home', true, eq('home'));
  assert.deepEqual(fm2.area, ['work', 'home']);
  const fm3 = {};
  F.fmAdd(fm3, 'area', 'home', true, eq('home'));
  assert.deepEqual(fm3.area, ['home']);
});

test('fmRemove takes the value out of lists and scalars', () => {
  const fm = { a: ['x', 'y', 'x'], b: 'x', c: 'z' };
  assert.equal(F.fmRemove(fm, 'a', eq('x')), true);
  assert.deepEqual(fm.a, ['y']);
  assert.equal(F.fmRemove(fm, 'b', eq('x')), true);
  assert.equal('b' in fm, false);
  assert.equal(F.fmRemove(fm, 'c', eq('x')), false);
});

test('fmReplace keeps position and drops the duplicate it would create', () => {
  const fm = { a: ['p', 'old', 'q', 'new'] };
  F.fmReplace(fm, 'a', eq('old'), 'new', eq('new'));
  assert.deepEqual(fm.a, ['p', 'new', 'q']);
});

test('tags: key is reused, string form is split, # is stripped, case-insensitive match', () => {
  const fm = { Tags: 'alpha, Beta gamma' };
  assert.equal(F.tagsKey(fm), 'Tags');
  assert.equal(F.fmAddTag(fm, '#delta', teq('delta')), true);
  assert.deepEqual(fm.Tags, ['alpha', 'Beta', 'gamma', 'delta']);
  assert.equal(F.fmAddTag(fm, 'BETA', teq('BETA')), false);
  assert.equal(F.fmReplaceTag(fm, teq('beta'), 'b2', teq('b2')), true);
  assert.deepEqual(fm.Tags, ['alpha', 'b2', 'gamma', 'delta']);
  assert.equal(F.fmRemoveTag(fm, teq('gamma')), true);
  assert.deepEqual(fm.Tags, ['alpha', 'b2', 'delta']);
  const empty = {};
  F.fmAddTag(empty, 'x', teq('x'));
  assert.deepEqual(empty.tags, ['x']);
});

test('inline tags are rewritten at their offsets, and refused if the text moved', () => {
  const text = 'Hello #Todo and #todo/sub and #todo.';
  const spans = [{ start: 6, end: 11 }, { start: 30, end: 35 }];
  assert.equal(F.rewriteInlineTags(text, spans, teq('todo'), 'task'), 'Hello #task and #todo/sub and #task.');
  assert.equal(F.rewriteInlineTags(text, spans, teq('todo'), null), 'Hello and #todo/sub and.');
  assert.equal(F.rewriteInlineTags('XX' + text, spans, teq('todo'), 'task'), null);
});

test('validTag', () => {
  assert.equal(F.validTag('project/alpha'), true);
  assert.equal(F.validTag('#ok_1-2'), true);
  assert.equal(F.validTag('has space'), false);
  assert.equal(F.validTag('1984'), false);
  assert.equal(F.validTag(''), false);
  assert.equal(F.validTag('a,b'), false);
});

/* ---------------------------------------------------------------- motion */

test('spring: arrives without overshooting, and the same whatever the frame rate', () => {
  const rate = V.springRate(380);
  let s = { x: 0, v: 0 }, top = 0;
  for (let i = 0; i < 60; i++) { s = V.stepSpring(s, 100, rate, 1000 / 60); top = Math.max(top, s.x); }
  assert.ok(Math.abs(s.x - 100) < 0.01, 'ended at ' + s.x);
  assert.ok(top <= 100, 'overshot to ' + top);
  let fine = { x: 0, v: 0 };
  for (let i = 0; i < 20; i++) fine = V.stepSpring(fine, 100, rate, 5);
  const coarse = V.stepSpring({ x: 0, v: 0 }, 100, rate, 100);
  assert.ok(Math.abs(fine.x - coarse.x) < 1e-6 && Math.abs(fine.v - coarse.v) < 1e-6);
});

test('spring: a new target on the way keeps the speed it had', () => {
  const rate = V.springRate(380);
  const s = V.stepSpring({ x: 0, v: 0 }, 100, rate, 80);
  assert.ok(s.v > 0);
  const next = V.stepSpring(s, -100, rate, 0.001);
  assert.ok(Math.abs(next.v - s.v) < 0.001, 'speed jumped from ' + s.v + ' to ' + next.v);
});

test('trail: speed over the window, none after a pause or from a single point', () => {
  const trail = [{ t: 0, x: 0, y: 0 }, { t: 100, x: 50, y: -20 }, { t: 120, x: 60, y: -24 }];
  assert.deepEqual(V.trailSpeed(trail, 125), [0.5, -0.2]);
  assert.deepEqual(V.trailSpeed(trail, 400), [0, 0]);
  assert.deepEqual(V.trailSpeed(trail.slice(0, 1), 0), [0, 0]);
  V.trimTrail(trail, 130, 40);
  assert.deepEqual(trail.map(p => p.t), [100, 120]);
});

test('bringBack: only when almost none of the range is left on screen', () => {
  assert.equal(V.bringBack(100, 400, 800, 90), 0);
  assert.equal(V.bringBack(-500, 1200, 800, 90), 0);
  assert.equal(V.bringBack(-400, -100, 800, 90), 190);
  assert.equal(V.bringBack(900, 1200, 800, 90), -190);
  // Smaller than what should be kept: half of it is enough.
  assert.equal(V.bringBack(-40, 0, 800, 90), 20);
});

test('edgeSpeed: still in the middle, faster the nearer the edge, never above the limit', () => {
  assert.equal(Math.abs(V.edgeSpeed(400, 800, 48, 1)), 0);
  assert.ok(V.edgeSpeed(30, 800, 48, 1) > 0 && V.edgeSpeed(770, 800, 48, 1) < 0);
  assert.ok(V.edgeSpeed(5, 800, 48, 1) > V.edgeSpeed(30, 800, 48, 1));
  assert.equal(V.edgeSpeed(-200, 800, 48, 1), 1);
  assert.equal(V.edgeSpeed(1000, 800, 48, 1), -1);
});

test('BoxIndex: finds overlaps across cells, touching is not overlapping, and an owner ignores its own', () => {
  const ix = new V.BoxIndex(50);
  ix.add([-120, 10, 130, 30], 'a');
  assert.equal(ix.hits([100, 20, 200, 60]), true);
  assert.equal(ix.hits([130, 10, 200, 30]), false);
  assert.equal(ix.hits([-200, 0, -110, 12]), true);
  assert.equal(ix.hits([100, 20, 200, 60], 'a'), false);
  assert.equal(ix.hits([500, 500, 510, 510]), false);
});

test('the star and coffee window comes once per new version', () => {
  const first = STAR.starOnLoad(undefined, false, '1.0.0');
  assert.ok(!first.pending, 'a fresh install is never asked');
  const next = STAR.starOnLoad(first, true, '1.1.0');
  assert.equal(next.pending, true);
  const shown = { ...next, pending: false, asked: true };
  assert.ok(!STAR.starOnLoad(shown, true, '1.1.0').pending, 'once per version');
  assert.equal(STAR.starOnLoad(shown, true, '1.2.0').pending, true, 'again after the next update');
  assert.equal(STAR.starOnLoad({ seen: '1.0.0', asked: true, round: 2, starred: true }, true, '1.1.0').pending, true, 'people who saw the old window too');
  assert.equal(STAR.starChanged(shown, { ...shown, starred: true }), true);
});

rmSync(dir, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
