/*
 * A request to star the repository or buy the developer a coffee, shown to
 * people who updated the plugin (never to a fresh install), the first time they
 * open the plugin's own view after each update. A person who already pressed the
 * star button only sees the coffee button. It is disclosed in the README, opens a page only when a button
 * is pressed, and nothing in the plugin depends on it.
 */
import { App, Modal, Plugin, WorkspaceLeaf, setIcon } from 'obsidian';

/** What the plugin keeps in its data about the request. */
export interface StarState {
  /** The version that last ran, so an update can be told apart from a fresh install. */
  seen?: string;
  /** Armed by an update; cleared once the request has been shown. */
  pending?: boolean;
  /** Shown at least once. */
  asked?: boolean;
  /** The last round shown, written by older versions when the window came once. Not read any more. */
  round?: number;
  /** The star button was pressed: only the coffee button is shown from then on. */
  starred?: boolean;
}

/** Where the coffee button goes. */
const COFFEE_URL = 'https://buymeacoffee.com/elliottpark';

type Lang = 'en' | 'ko' | 'zh' | 'ja';

interface StarText { title: string; body: string; thanks: string; star: string; coffee: string }

const TEXT: Record<Lang, StarText> = {
  en: {
    title: 'Enjoying {name}?',
    body: 'I make this plugin on my own. A GitHub star or a coffee goes a long way in keeping it going.',
    thanks: 'Thank you for the star! If you would like to do more, a coffee goes a long way in keeping this plugin going.',
    star: 'Star on GitHub',
    coffee: 'Buy me a coffee',
  },
  ko: {
    title: '{name}, 잘 쓰고 계신가요?',
    body: '혼자 만드는 플러그인이에요. GitHub 별과 후원은 개발을 지속하는 데 큰 힘이 됩니다.',
    thanks: '별을 눌러 주셔서 고마워요! 후원은 개발을 지속하는 데 큰 힘이 됩니다.',
    star: '별 누르러 가기',
    coffee: '커피 한 잔 후원하기',
  },
  zh: {
    title: '喜欢 {name} 吗？',
    body: '这个插件由我一个人开发。GitHub 星标和赞助，都是我持续开发的巨大动力。',
    thanks: '谢谢你的星标！如果愿意，赞助会是我持续开发的巨大动力。',
    star: '去点星标',
    coffee: '请我喝杯咖啡',
  },
  ja: {
    title: '{name} を使っていただけていますか？',
    body: 'このプラグインは一人で作っています。GitHub のスターやご支援が、開発を続ける大きな力になります。',
    thanks: 'スターをありがとうございます！ご支援も、開発を続ける大きな力になります。',
    star: 'スターを押しに行く',
    coffee: 'コーヒーをおごる',
  },
};

/** Whether a click or key press just happened (the browser's transient user activation). */
function byPerson(): boolean {
  const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  return ua ? ua.isActive : true;
}

function langOf(code: string): Lang {
  const c = (code || '').toLowerCase();
  return c.startsWith('ko') ? 'ko' : c.startsWith('zh') ? 'zh' : c.startsWith('ja') ? 'ja' : 'en';
}

/**
 * Work out the state to keep after loading. `hadData` is whether the plugin
 * found saved data on disk: without it this is a fresh install, which is never asked.
 */
export function starOnLoad(prev: StarState | undefined, hadData: boolean, version: string): StarState {
  const s: StarState = { ...(prev || {}) };
  if (hadData && s.seen !== version) s.pending = true;
  s.seen = version;
  return s;
}

/** Whether `starOnLoad` changed anything that needs saving. */
export function starChanged(a: StarState | undefined, b: StarState): boolean {
  return !a || a.seen !== b.seen || !!a.pending !== !!b.pending || !!a.asked !== !!b.asked
    || !!a.starred !== !!b.starred;
}

class StarModal extends Modal {
  constructor(app: App, private name: string, private url: string, private lang: Lang, private starred: boolean,
    private onStar: () => void) {
    super(app);
  }

  onOpen(): void {
    const tx = TEXT[this.lang];
    this.modalEl.addClass('star-ask-modal');
    const box = this.contentEl.createDiv({ cls: 'star-ask' });
    const icon = box.createDiv({ cls: 'star-ask-icon' });
    setIcon(icon.createSpan({ cls: 'star-ask-mark' }), 'star');
    setIcon(icon.createSpan({ cls: 'star-ask-spark star-ask-spark-a' }), 'sparkle');
    setIcon(icon.createSpan({ cls: 'star-ask-spark star-ask-spark-b' }), 'sparkle');
    box.createDiv({ cls: 'star-ask-title', text: tx.title.replace('{name}', this.name) });
    box.createEl('p', { cls: 'star-ask-body', text: this.starred ? tx.thanks : tx.body });
    const go = (icon: string, text: string, main: boolean, press: () => void) => {
      const b = box.createEl('button', { cls: main ? 'mod-cta star-ask-cta' : 'star-ask-cta' });
      setIcon(b.createSpan({ cls: 'star-ask-cta-icon is-' + icon }), icon);
      b.createSpan({ text });
      b.addEventListener('click', () => { press(); this.close(); });
      if (main) b.focus();
    };
    if (!this.starred) go('star', tx.star, true, () => { this.onStar(); window.open(this.url); });
    go('coffee', tx.coffee, this.starred, () => { window.open(COFFEE_URL); });
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/**
 * Show the request if an update armed it. Call it when the plugin's own view
 * opens. `save` stores the new state; the request is marked shown before it opens.
 */
export function maybeAskForStar(app: App, opts: {
  state: StarState | undefined;
  save: (next: StarState) => void | Promise<void>;
  name: string;
  url: string;
  language: string;
}): void {
  const s = opts.state;
  if (!s || !s.pending) return;
  // Views restored with the workspace (or loaded late in a sidebar) open without
  // anyone asking for them: that would make this a start-up pop-up. Only a view
  // the person just opened or picked, with a click or a key, gets the request.
  if (!app.workspace.layoutReady || !byPerson()) return;
  const shown: StarState = { ...s, pending: false, asked: true };
  void opts.save(shown);
  const onStar = () => { void opts.save({ ...shown, starred: true }); };
  // Let the view draw first, so the request does not cover an empty pane.
  window.setTimeout(() => new StarModal(app, opts.name, opts.url, langOf(opts.language), !!s.starred, onStar).open(), 900);
}

/**
 * Also ask when the person switches to one of the plugin's views that was
 * already open (restored at start-up, or sitting in a sidebar).
 */
export function askWhenPicked(plugin: Plugin, isOurs: (leaf: WorkspaceLeaf) => boolean, ask: () => void): void {
  plugin.registerEvent(plugin.app.workspace.on('active-leaf-change', leaf => {
    if (leaf && plugin.app.workspace.layoutReady && isOurs(leaf)) ask();
  }));
}
