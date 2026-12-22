/*
 * Every change the graph makes to the vault goes through here. Each operation
 * records what the touched files looked like before and after, so the last
 * one can be undone — but only if nobody has changed those files since.
 */
import { App, Notice, TFile, TFolder, normalizePath, parsePropertyId } from 'obsidian';
import { FacetSpec, FacetValue, folderMoveDest, tagKey, tagLabel } from './model';
import { fmAdd, fmAddTag, fmRemove, fmRemoveTag, fmReplace, fmReplaceTag, rewriteInlineTags, Matcher } from './frontmatter';
import { Resolver, frontmatterKey } from './values';
import { t } from './i18n';

/** The frontmatter object processFrontMatter hands over. */
type FM = Record<string, unknown>;

interface FileSnap { path: string; before: string; after: string }
interface MoveSnap { from: string; to: string }
interface Op { files: FileSnap[]; moves: MoveSnap[] }

export interface ActionSettings {
  inlineTags: boolean;
}

/** How many edits back undo goes, and how many notes' text it holds on to for that. */
const UNDO_STEPS = 30, UNDO_NOTES = 2000;

export class Actions {
  /** What can be undone, oldest first. */
  private done: Op[] = [];
  private resolver: Resolver;

  constructor(private app: App, private settings: () => ActionSettings) {
    this.resolver = new Resolver(app);
  }

  /* ------------------------------------------------------------ helpers */

  private matcher(facet: FacetSpec, valueKey: string, sourcePath: string): Matcher {
    const kind = facet.kind === 'tags' ? 'tags' : 'text';
    return raw => this.resolver.keyOf(kind, raw, sourcePath) === valueKey;
  }

  /** The string to store for a value: a tag without '#', a link as `[[…]]`, text as is. */
  private written(facet: FacetSpec, value: FacetValue, sourcePath: string): string {
    if (facet.kind === 'tags') return value.label.replace(/^#/, '');
    if (value.notePath) {
      const f = this.app.vault.getAbstractFileByPath(value.notePath);
      if (f instanceof TFile) return '[[' + this.app.metadataCache.fileToLinktext(f, sourcePath, true) + ']]';
    }
    if (value.key.startsWith('link:')) return '[[' + value.label + ']]';
    return value.label;
  }

  /** Run `edit` on each file, keeping before/after text. Returns the files that changed. */
  private async edit(files: TFile[], edit: (file: TFile) => Promise<boolean>): Promise<FileSnap[]> {
    const snaps: FileSnap[] = [];
    for (const file of files) {
      try {
        const before = await this.app.vault.read(file);
        const changed = await edit(file);
        if (!changed) continue;
        const after = await this.app.vault.read(file);
        if (after !== before) snaps.push({ path: file.path, before, after });
      } catch (e) {
        new Notice(t('notice.failed', { note: file.basename, error: e instanceof Error ? e.message : String(e) }));
      }
    }
    return snaps;
  }

  /** Keep an edit for undo and say what it did. Returns whether it changed anything. */
  private remember(op: Op, message: string): boolean {
    if (op.files.length === 0 && op.moves.length === 0) return false;
    this.done.push(op);
    // Each keeps the text of the notes it touched, so old ones go once there are many notes in all.
    let kept = 0;
    for (const o of this.done) kept += o.files.length;
    while (this.done.length > 1 && (this.done.length > UNDO_STEPS || kept > UNDO_NOTES)) kept -= this.done.shift()!.files.length;
    const frag = createFragment(f => {
      f.createSpan({ text: message + ' ' });
      const a = f.createEl('a', { text: t('notice.undo'), href: '#', cls: 'tag-graph-undo-link' });
      a.addEventListener('click', ev => { ev.preventDefault(); void this.undo(op); });
    });
    new Notice(frag, 6000);
    return true;
  }

  /** Inline #tags in the body that match, at the offsets the cache knows. */
  private async editBodyTags(file: TFile, same: Matcher, to: string | null): Promise<boolean> {
    if (!this.settings().inlineTags) return false;
    const cache = this.app.metadataCache.getFileCache(file);
    const spans = (cache?.tags || [])
      .filter(tg => same(tg.tag))
      .map(tg => ({ start: tg.position.start.offset, end: tg.position.end.offset }));
    if (spans.length === 0) return false;
    let changed = false;
    await this.app.vault.process(file, text => {
      const next = rewriteInlineTags(text, spans, same, to);
      if (next === null || next === text) return text;
      changed = true;
      return next;
    });
    return changed;
  }

  /* ------------------------------------------------------------ operations */

  /** Give one note a value. For a folder facet this moves the file. */
  async add(file: TFile, facet: FacetSpec, value: FacetValue): Promise<boolean> {
    if (facet.kind === 'folder') return this.move(file, value.key);
    const same = this.matcher(facet, value.key, file.path);
    const written = this.written(facet, value, file.path);
    let replaced = false;
    const snaps = await this.edit([file], async f => {
      let changed = false;
      await this.app.fileManager.processFrontMatter(f, (fm: FM) => {
        if (facet.kind === 'tags') { changed = fmAddTag(fm, written, same); return; }
        const key = frontmatterKey(fm, parsePropertyId(facet.id as `note.${string}`).name);
        const cur: unknown = fm[key];
        replaced = !facet.list && !Array.isArray(cur) && cur !== undefined && cur !== null && cur !== '';
        changed = fmAdd(fm, key, written, facet.list, same);
      });
      return changed;
    });
    const label = facet.kind === 'tags' ? tagLabel(written) : value.label;
    return this.remember({ files: snaps, moves: [] }, replaced
      ? t('notice.set', { facet: facet.label, note: file.basename, value: label })
      : t('notice.added', { value: label, note: file.basename }));
  }

  /** Take a value off one note. */
  async remove(file: TFile, facet: FacetSpec, valueKey: string, label: string): Promise<boolean> {
    const snaps = await this.edit([file], f => this.strip(f, facet, valueKey));
    return this.remember({ files: snaps, moves: [] }, t('notice.removed', { value: label, note: file.basename }));
  }

  /** Take a value off every given note (a hub's "Remove from all notes"). */
  async removeAll(files: TFile[], facet: FacetSpec, valueKey: string, label: string): Promise<boolean> {
    const snaps = await this.edit(files, f => this.strip(f, facet, valueKey));
    return this.remember({ files: snaps, moves: [] }, t('notice.removedAll', { value: label, n: snaps.length }));
  }

  private async strip(f: TFile, facet: FacetSpec, valueKey: string): Promise<boolean> {
    const same = this.matcher(facet, valueKey, f.path);
    const body = facet.kind === 'tags' ? await this.editBodyTags(f, same, null) : false;
    let changed = false;
    await this.app.fileManager.processFrontMatter(f, (fm: FM) => {
      if (facet.kind === 'tags') { changed = fmRemoveTag(fm, same); return; }
      const key = frontmatterKey(fm, parsePropertyId(facet.id as `note.${string}`).name);
      changed = fmRemove(fm, key, same);
    });
    return changed || body;
  }

  /** Give a note or a folder a new name where it is. A note keeps its extension. */
  async renameItem(item: TFile | TFolder, name: string): Promise<boolean> {
    const parent = item.parent && !item.parent.isRoot() ? item.parent.path + '/' : '';
    const dest = normalizePath(parent + name + (item instanceof TFile ? '.' + item.extension : ''));
    if (dest === item.path) return false;
    // A case-only rename is the same path on case-insensitive disks, so only a different file counts as taken.
    const there = this.app.vault.getAbstractFileByPath(dest);
    if (there && there !== item) { new Notice(t('notice.nameTaken', { name })); return false; }
    const from = item.path, fromName = item instanceof TFile ? item.basename : item.name;
    try {
      await this.app.fileManager.renameFile(item, dest);
    } catch (e) {
      new Notice(t('notice.failed', { note: fromName, error: e instanceof Error ? e.message : String(e) }));
      return false;
    }
    return this.remember({ files: [], moves: [{ from, to: dest }] }, t('notice.renamedFile', { from: fromName, to: name }));
  }

  /** Send a note or a folder to the trash the user's settings choose. Not undoable here. */
  async trash(item: TFile | TFolder): Promise<void> {
    const name = item instanceof TFile ? item.basename : item.name;
    try {
      await this.app.fileManager.trashFile(item);
    } catch (e) {
      new Notice(t('notice.failed', { note: name, error: e instanceof Error ? e.message : String(e) }));
      return;
    }
    new Notice(t('notice.deleted', { name }));
  }

  /**
   * Replace a value with another on every given note. Used for both rename
   * (`to` is new text) and merge (`to` is the other hub's value).
   */
  async replace(files: TFile[], facet: FacetSpec, fromKey: string, fromLabel: string, to: FacetValue, merge: boolean): Promise<boolean> {
    const snaps = await this.edit(files, async f => {
      const same = this.matcher(facet, fromKey, f.path);
      const written = this.written(facet, to, f.path);
      const sameAsNew = this.matcher(facet, facet.kind === 'tags' ? tagKey(written) : to.key, f.path);
      const body = facet.kind === 'tags' ? await this.editBodyTags(f, same, written) : false;
      let changed = false;
      await this.app.fileManager.processFrontMatter(f, (fm: FM) => {
        if (facet.kind === 'tags') { changed = fmReplaceTag(fm, same, written, sameAsNew); return; }
        const key = frontmatterKey(fm, parsePropertyId(facet.id as `note.${string}`).name);
        changed = fmReplace(fm, key, same, written, sameAsNew);
      });
      return changed || body;
    });
    const toLabel = facet.kind === 'tags' ? tagLabel(to.label) : to.label;
    return this.remember({ files: snaps, moves: [] }, t(merge ? 'notice.merged' : 'notice.renamed', { from: fromLabel, to: toLabel, n: snaps.length }));
  }

  /** Move a file into a folder (a drop on a folder hub). */
  async move(file: TFile, folderPath: string): Promise<boolean> {
    const folder = folderPath === '/' ? this.app.vault.getRoot() : this.app.vault.getAbstractFileByPath(folderPath);
    if (!(folder instanceof TFolder)) return false;
    const dest = normalizePath((folder.isRoot() ? '' : folder.path + '/') + file.name);
    if (dest === file.path) return false;
    if (this.app.vault.getAbstractFileByPath(dest)) {
      new Notice(t('notice.exists', { folder: folder.isRoot() ? '/' : folder.path }));
      return false;
    }
    const from = file.path;
    try {
      await this.app.fileManager.renameFile(file, dest);
    } catch (e) {
      new Notice(t('notice.failed', { note: file.basename, error: e instanceof Error ? e.message : String(e) }));
      return false;
    }
    return this.remember({ files: [], moves: [{ from, to: dest }] },
      t('notice.moved', { note: file.basename, folder: folder.isRoot() ? '/' : folder.path }));
  }

  /** Move a folder, with everything in it, into another folder (a folder hub dropped on a folder hub). */
  async moveFolder(fromPath: string, intoPath: string): Promise<boolean> {
    const folder = this.app.vault.getAbstractFileByPath(fromPath);
    const into = intoPath === '/' ? this.app.vault.getRoot() : this.app.vault.getAbstractFileByPath(intoPath);
    if (!(folder instanceof TFolder) || !(into instanceof TFolder)) return false;
    const where = folderMoveDest(folder.path, into.isRoot() ? '/' : into.path);
    if (!('dest' in where)) return false;
    const intoLabel = into.isRoot() ? '/' : into.path;
    if (this.app.vault.getAbstractFileByPath(where.dest)) {
      new Notice(t('notice.exists', { folder: intoLabel }));
      return false;
    }
    const from = folder.path;
    try {
      await this.app.fileManager.renameFile(folder, where.dest);
    } catch (e) {
      new Notice(t('notice.failed', { note: folder.name, error: e instanceof Error ? e.message : String(e) }));
      return false;
    }
    return this.remember({ files: [], moves: [{ from, to: where.dest }] }, t('notice.moved', { note: folder.name, folder: intoLabel }));
  }

  /** Add a link to `target` in the given property of `file` (a note dropped on a note). */
  async link(file: TFile, target: TFile, property: string): Promise<boolean> {
    const written = '[[' + this.app.metadataCache.fileToLinktext(target, file.path, true) + ']]';
    const same: Matcher = raw => this.resolver.keyOf('text', raw, file.path) === 'link:' + target.path;
    const snaps = await this.edit([file], async f => {
      let changed = false;
      await this.app.fileManager.processFrontMatter(f, (fm: FM) => {
        changed = fmAdd(fm, frontmatterKey(fm, property), written, true, same);
      });
      return changed;
    });
    return this.remember({ files: snaps, moves: [] }, t('notice.linked', { to: target.basename, note: file.basename }));
  }

  /** Whether the given property of `file` already links to `target`. */
  isLinked(file: TFile, target: TFile, property: string): boolean {
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter as FM | undefined;
    if (!fm) return false;
    const raw = fm[frontmatterKey(fm, property)];
    const list = Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw];
    return list.some(v => typeof v === 'string' && this.resolver.keyOf('text', v, file.path) === 'link:' + target.path);
  }

  /** Take the link to `target` out of the given property of `file` (the same drop made again). */
  async unlink(file: TFile, target: TFile, property: string): Promise<boolean> {
    const same: Matcher = raw => this.resolver.keyOf('text', raw, file.path) === 'link:' + target.path;
    const snaps = await this.edit([file], async f => {
      let changed = false;
      await this.app.fileManager.processFrontMatter(f, (fm: FM) => {
        changed = fmRemove(fm, frontmatterKey(fm, property), same);
      });
      return changed;
    });
    return this.remember({ files: snaps, moves: [] }, t('notice.unlinked', { to: target.basename, note: file.basename }));
  }

  /** Undo the last edit, or the one a notice was about: its files are checked, so an earlier one is safe to take back too. */
  async undo(which?: Op): Promise<void> {
    const op = which || this.done[this.done.length - 1];
    const at = op ? this.done.indexOf(op) : -1;
    if (at < 0) { new Notice(t('notice.nothingToUndo')); return; }
    this.done.splice(at, 1);
    // Check everything first: a half-undone operation is worse than none.
    let stale = 0;
    for (const s of op.files) {
      const f = this.app.vault.getAbstractFileByPath(s.path);
      if (!(f instanceof TFile) || (await this.app.vault.read(f)) !== s.after) stale++;
    }
    for (const m of op.moves) if (!this.app.vault.getAbstractFileByPath(m.to)) stale++;
    if (stale > 0) {
      // Taken out of turn, it may only be waiting for a later edit to be undone first.
      if (at < this.done.length) this.done.splice(at, 0, op);
      new Notice(t('notice.cannotUndo', { n: stale }));
      return;
    }
    for (const s of op.files) {
      const f = this.app.vault.getAbstractFileByPath(s.path);
      if (f instanceof TFile) await this.app.vault.modify(f, s.before);
    }
    for (const m of op.moves.slice().reverse()) {
      const f = this.app.vault.getAbstractFileByPath(m.to);
      if (f && !this.app.vault.getAbstractFileByPath(m.from)) await this.app.fileManager.renameFile(f, m.from);
    }
    new Notice(t('notice.undone'));
  }
}
