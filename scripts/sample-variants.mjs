// 言葉の版の見本で作者に見比べてもらう案を作る（作り直しの設計の 3.8・9.2 の W3d。問いの文は docs/WORDS-LOOKS.md）。段階2の
// scripts/sample-variants.mjs（DS の物から）を写して、言葉の版の問いに作り直した。
//   node scripts/sample-variants.mjs            → e2e/samples/variants.json に書き出す（いつも同じ結果。リポジトリに入れる）
//   node scripts/sample-variants.mjs --check    → 書き出し済みの e2e/samples/variants.json が作り直した物と合っているかだけ確かめる
//   node scripts/sample-variants.mjs --emit css --pick sections-mixed,fields-quiet
//                                               → 作者が選んだ案の、差し込んだ CSS を出す（部品の CSS を直す手がかり）
//   node scripts/sample-variants.mjs --emit spec --pick …
//                                               → 同じ案を、仕様書に書く行の形で出す
// 案（見本のページの A・B・C。「今」= A は今の画面のまま。何も差し込まない）は、どれも形の案（撮る時だけ CSS を差し込む。アプリには
// 入らない。見本は e2e/samples/samples.spec.ts が page.addStyleTag で差し込んで撮る）。色の値を替える案は作らない（言葉の版の問いは
// 並べ方・置き場・形の問いなので）。形の案が地に使う色は、字の読みやすさの決まり（5つの地で 4.5:1）を確かめてある地の変数（GROUNDS）
// だけ、字の色は確かめてある字の変数（TEXTS）だけ、線の色は今の画面が枠に使う変数（FRAME_LINES）だけにする（scripts/sample-variants.test.mjs
// が確かめる）。
// 今の src/styles.css がその決まりを満たす事も、書き出す前に確かめる（checkTheme。src/styles.test.ts と同じ決まり。満たさなければ止める）。
// 探す所は testid（src/features/top/testIds.ts と部品の data-testid）とその data-* の印を主にし、要る所だけ部品の CSS のクラスを使う
// （使うクラスが今の画面の CSS にあることは scripts/sample-variants.test.mjs で確かめる）。案の CSS が読む見本だけの印（data-sample-*）は、
// 撮る前に e2e/samples/shots.ts の切り抜きの prepare が付ける（SAMPLE_ATTRS）。
// 絵を作らない案（データの形・部品の作りを替える案。docs/WORDS-LOOKS.md の選ぶ物に「絵なし」と書いた物）は、ここに無い（文だけ）。
// 段階2の問い（強調の色・用語の印・重大印・訂正・同期の表示）の案と、その答えの控え（ANSWERS・ASKED_TOKENS・ASKED_SHAPE_CSS。答えは
// すべて今のまま A で、控えの値は空だった）は外した: 段階2の画面（強調の .emph・重大印のカード・続報の鎖など）が言葉の版で無くなり、
// その案はもう撮れないため（段階2の問いと答えの記録は docs/STAGE2-LOOKS.md と git の履歴にある）。答えた問いの絵を見比べた時と同じに
// 撮り直す作り（ANSWERS・ASKED_SHAPE_CSS・askedCss）は、言葉の版の問いの答えが来た時のために残す（今は空）
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromaOf, contrast } from './lib/color.mjs'

const repoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const STYLES_FILE = path.join(repoDir, 'src', 'styles.css')
export const VARIANTS_FILE = path.join(repoDir, 'e2e', 'samples', 'variants.json')

// ---------- 外観とトークン ----------

export const THEMES = ['white', 'dark', 'deep-dark']
export const THEME_NAMES = { white: 'ホワイト', dark: 'ダーク', 'deep-dark': 'ディープダーク' }
/** その外観の色を書く規則（src/styles.css。ホワイトは :root、ほかは :root[data-theme=…]） */
const SELECTORS = { white: ':root', dark: ":root[data-theme='dark']", 'deep-dark': ":root[data-theme='deep-dark']" }

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '')

/** いちばん外側の規則（@media の中は含めない）を、セレクタと中身の組にする（src/styles.test.ts と同じ読み方） */
function topLevelRules(source) {
  const src = stripComments(source)
  const rules = []
  let depth = 0
  let selStart = 0
  let bodyStart = 0
  let selector = ''
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (ch === '{') {
      if (depth === 0) {
        selector = src.slice(selStart, i).trim()
        bodyStart = i + 1
      }
      depth++
    } else if (ch === '}') {
      depth--
      if (depth === 0) {
        rules.push({ selector, body: src.slice(bodyStart, i) })
        selStart = i + 1
      }
    }
  }
  return rules
}

function declarations(body) {
  const map = new Map()
  for (const part of body.split(';')) {
    const m = /^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(part)
    if (m) map.set(m[1], m[2].replace(/\s+/g, ' '))
  }
  return map
}

/**
 * src/styles.css から、外観ごとに効く変数の値を読む（ホワイトの :root に、ダーク・ディープダークの規則を重ねた物。値は書いたまま。
 * var(--x) もそのまま）。戻り値: { white: Map, dark: Map, 'deep-dark': Map }
 */
export function readThemes(css) {
  const rules = topLevelRules(css)
  const base = new Map()
  for (const r of rules.filter((r) => r.selector === ':root')) for (const [k, v] of declarations(r.body)) base.set(k, v)
  const out = { white: base }
  for (const theme of ['dark', 'deep-dark']) {
    const own = rules.filter((r) => r.selector === SELECTORS[theme])
    if (own.length !== 1) throw new Error(`${SELECTORS[theme]} の規則が1つではありません（${own.length}）`)
    const map = new Map(base)
    for (const [k, v] of declarations(own[0].body)) map.set(k, v)
    out[theme] = map
  }
  return out
}

/** var(--x) をたどった値（16進の色でなければ null） */
export function hexOf(vars, name) {
  let v = vars.get(name)
  for (let i = 0; i < 10 && v; i++) {
    const m = /^var\((--[\w-]+)\)$/.exec(v)
    if (!m) break
    v = vars.get(m[1])
  }
  return typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v) ? v : null
}

/** 値を重ねた外観の変数 */
export function withTokens(vars, tokens = {}) {
  const map = new Map(vars)
  for (const [k, v] of Object.entries(tokens)) map.set(k, v)
  return map
}

// ---------- 確かめ（src/styles.test.ts と同じ決まり） ----------

/**
 * 字の色（5つの地の上で 4.5:1 以上。既読の見出しも同じ。条件で地を減らさない）。段階2の本文の強調（--emphasis）は、言葉の版で使う規則が
 * 無いので見ない（src/styles.css と src/styles.test.ts には段階2の値が残っている。消すかは画面の係が決める）
 */
export const TEXTS = ['--text', '--text-muted', '--text-faint', '--accent', '--read-text']
/** 字を置く5つの地（一覧の地・シートとパネルの地・--surface-2・訂正の箱の地・選んでいる所の地。設計: 段階2の 3.2） */
export const GROUNDS = ['--bg', '--surface', '--surface-2', '--surface-3', '--accent-soft']
/** 主なボタン・ログインの画面・選んだ文字・お知らせ・注意の字（4.5:1 以上） */
const PAIRS_45 = [
  ['--on-primary', '--primary'],
  ['--on-primary', '--primary-hover'],
  ['--on-accent', '--accent'],
  ['--accent-strong', '--accent-soft'],
  ['--on-cover', '--cover'],
  ['--text', '--selection'],
  ['--toast-text', '--toast-bg'],
  ['--toast-error-text', '--toast-error-bg'],
  ['--danger', '--surface'],
  ['--danger', '--danger-soft'],
  ['--text', '--surface'],
]
/** 線（本文の中の言葉の印の点線と、段階2の重大印の線。一覧とシートの地の上で 3:1 以上。src/styles.test.ts と同じ） */
export const LINES = ['--term-line', '--major-line']
/**
 * 形の案が枠・区切りに使ってよい線の変数（今の画面が枠に使う物。字や印の意味を線だけに持たせないので 3:1 は求めない。言葉の印の点線は
 * LINES で確かめてある --term-line のまま）
 */
export const FRAME_LINES = ['--border-strong', '--border', '--rule']
/** 差し色とログインの画面の色（OKLab の彩度 0.015 未満のグレー） */
const GRAY_TOKENS = [
  '--accent',
  '--accent-strong',
  '--accent-soft',
  '--on-accent',
  '--primary',
  '--primary-hover',
  '--primary-border',
  '--on-primary',
  '--switch-on',
  '--selection',
  '--cover',
  '--on-cover',
  '--cover-border',
]

const fmt = (n, d = 2) => n.toFixed(d)

/** その外観の変数が、src/styles.test.ts の決まりを満たすかを確かめる。戻り値は満たさない所の文（空なら通った） */
export function checkTheme(theme, vars) {
  const out = []
  const name = THEME_NAMES[theme]
  const hex = (n) => {
    const v = hexOf(vars, n)
    if (!v) out.push(`${name}: ${n} が16進の色になっていません（${vars.get(n)}）`)
    return v ?? '#000000'
  }
  const ratio = (fg, bg, min, why = '') => {
    const r = contrast(hex(fg), hex(bg))
    if (r < min) out.push(`${name}: ${fg} / ${bg} が ${fmt(r)}:1（${min}:1 未満${why}）`)
  }
  for (const fg of TEXTS) for (const bg of GROUNDS) ratio(fg, bg, 4.5)
  for (const [fg, bg] of PAIRS_45) ratio(fg, bg, 4.5)
  for (const line of LINES) for (const bg of ['--bg', '--surface']) ratio(line, bg, 3, '・線')
  for (const bg of GROUNDS) ratio('--accent', bg, 3, '・フォーカスの輪')
  ratio('--on-cover', '--cover', 3, '・ログインの画面のフォーカスの輪')
  ratio('--cover-border', '--cover', 3, '・ログインの画面のボタンの枠')
  ratio('--switch-on', '--border-strong', 2, '・切り替えのオンとオフ')
  ratio('--switch-on', '--surface', 3, '・切り替えのオン')
  for (const t of GRAY_TOKENS) {
    const c = chromaOf(hex(t))
    if (c >= 0.015) out.push(`${name}: ${t} の彩度が ${fmt(c, 4)}（グレーは 0.015 未満）`)
  }
  return out
}

// ---------- 案 ----------

/** ■6 の B の案が見出しの下に出す短い印（見本だけの言葉。採るなら src/domain/fixedTexts.ts の決まった文にする） */
export const INTEREST_MARK_TEXT = 'AI の利害の断りがあります（AI の見方の所）'

/**
 * 形の案の CSS（撮る時だけ差し込む）。探す所は testid（data-testid と、その data-* の印）を主にし、要る所だけ部品の CSS のクラス
 * （src/features/top/top.css・src/features/topic/topic.css・src/features/editions/editions.css・src/styles.css）を使う
 */
export const SHAPE_CSS = {
  // ■1 B: 区切らずに順位の順の1列（区切りの名前を出さない。作り物の版では順位の順と種類の順が同じなので、並びは変わらない）
  'sections-mixed': `[data-testid='word-section'] .word-section-head {
  display: none !important;
}
.word-section + .word-section {
  margin-top: 0 !important;
}
`,
  // ■2 B: 「〇〇省の発表から」も出さない（印は「訂正あり」「前にも」だけ。字だけの印が無くなったカードは印の行を出さない）
  'card-no-notice': `[data-testid='word-card'] [data-sample-notice] {
  display: none !important;
}
[data-testid='word-card'] .word-card-marks:not(:has(> :not([data-sample-notice]))) {
  display: none !important;
}
`,
  // ■2 C: どのカードにも、拾ったきっかけの短い言葉（「急上昇の語から」「〇〇省の発表から」「定番（…）」）をカードの下に出す
  'card-trigger': `[data-testid='word-card'] [data-sample-notice] {
  display: none !important;
}
[data-testid='word-card'] .word-card-marks:not(:has(> :not([data-sample-notice]))) {
  display: none !important;
}
[data-testid='word-card'][data-sample-trigger]::after {
  content: attr(data-sample-trigger);
  display: block;
  margin-top: var(--sp-2);
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
}
`,
  // ■4 B: パネルが出ても一覧は真ん中のまま。パネルは右の端に重ねる（一覧の右の端がパネルの下に隠れる）
  'layout-overlay': `.top-wide.has-panel {
  grid-template-columns: minmax(0, 1fr) !important;
}
.top-wide.has-panel .top-panel-lane {
  position: fixed !important;
  top: calc(var(--header-h) + var(--safe-top)) !important;
  right: 0;
  width: var(--panel-w);
  z-index: 5;
}
`,
  // ■4 C: パネルを狭くする（1400px の画面で 616px → 420px。一覧の左右の空きが広がる）
  'layout-narrow': `.top-wide {
  --panel-w: clamp(340px, 30vw, 440px) !important;
}
`,
  // ■5 B: 控えめに（欄の印は枠なしの字だけ・AI の知識の文は左の線だけ・AI の見方は左の太い線だけ）
  'fields-quiet': `[data-testid='word-basis'] {
  padding: 0 !important;
  border-color: transparent !important;
}
[data-testid='word-now-part'][data-t='ai'] {
  background: none !important;
}
[data-testid='word-field'][data-field='view'] {
  padding: 0 0 0 var(--sp-4) !important;
  border: 0 !important;
  border-left: 4px solid var(--border-strong) !important;
  border-radius: 0 !important;
  background: none !important;
}
`,
  // ■5 C: はっきりと（AI の側を濃く・太くする: AI の知識の欄の印は実線の枠と --surface-3 の地、AI の知識の文は枠で囲んで左の線を太く
  // （地は今と同じ --surface-3）、AI の見方の枠は線を太く地を --surface-3 に）
  'fields-strong': `[data-testid='word-basis'].is-ai {
  border-style: solid !important;
  background: var(--surface-3) !important;
  color: var(--text) !important;
}
[data-testid='word-now-part'][data-t='ai'] {
  border: 1px solid var(--border-strong) !important;
  border-left-width: 4px !important;
  border-radius: var(--radius-sm);
  background: var(--surface-3) !important;
}
[data-testid='word-field'][data-field='view'] {
  border-width: 2px !important;
  background: var(--surface-3) !important;
}
`,
  // ■6 B: AI の見方の頭の断りはそのまま、見出しの下にも短い印
  'interest-mark': `[data-testid='word-detail']:has([data-testid='word-interest']) .word-head::after {
  content: '${INTEREST_MARK_TEXT}';
  align-self: flex-start;
  padding: 0 6px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
}
`,
  // ■6 C: 断りの文を見出しの下へ移す（AI の見方の頭には出さない。AI の見方の無い言葉も見出しの下）
  'interest-move': `[data-testid='word-detail'] .word-interests {
  display: none !important;
}
[data-testid='word-detail'] .word-head[data-sample-interest]::after {
  content: attr(data-sample-interest);
  white-space: pre-line;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text);
}
`,
  // ■7 B: 行き先で印を分ける（詳細へ進む印は実線、言葉の箱を開く印は今の点線）
  'mark-by-dest': `[data-testid='term-mark'][data-dest='word'] {
  text-decoration-style: solid !important;
}
`,
  // ■7 C: 詳細の中の言葉の箱から探すリンクと注を外す（一行の説明・決まった文・［知ってる］だけ）。トップの「また話題に」の箱（同じ部品）
  // には効かせない（その箱の中身は ■3 で決める）
  'note-no-search': `[data-testid='word-detail'] [data-testid='term-note'] .term-note-search,
[data-testid='word-detail'] [data-testid='term-note'] .term-note-small {
  display: none !important;
}
`,
  // ■9 B: 探すを記事への道しるべの前に（拾ったきっかけ → 探す → 記事への道しるべ → 説明の裏付け）
  'origins-search-first': `.word-origins > .word-origin:has([data-testid='word-trigger']) {
  order: -2;
}
.word-origins > .word-origin:has([data-testid='word-search']) {
  order: -1;
}
`,
  // ■9 C: 説明の裏付けを先に（説明の裏付け → 拾ったきっかけ → 記事への道しるべ → 探す）
  'origins-backing-first': `.word-origins > .word-origin:last-child {
  order: -1;
}
`,
  // ■10 B: 見出しの横の時点を、見出しの下の行に分ける
  'asof-own-line': `[data-testid='word-asof'] {
  flex-basis: 100%;
  order: 1;
}
`,
  // ■10 C: つながる言葉の行の後ろには時点を出さない（見出しの横だけ）
  'asof-no-related': `.word-related-asof {
  display: none !important;
}
`,
  // ■11 B: つながる言葉の行には［知ってる］を置かない（行の直の子の［知ってる］・知ってるの印・押した後の印だけを隠す。見出しの
  // ［知ってる］と、行の下や本文の印から開いた言葉の箱の［知ってる］は ■7 の形のまま残す）
  'known-head-only': `[data-testid='word-related'] > [data-testid='term-known'],
[data-testid='word-related'] > .term-known-mark,
[data-testid='word-related'] > .term-known-done {
  display: none !important;
}
`,
  // ■13 B: ことばだけの行（一言で を出さない）
  'catch-up-words-only': `[data-testid='catch-up-row'] .catch-up-text {
  display: none !important;
}
`,
  // ■13 C: 版の小見出しを出さず、新しい版から1列に（版の間の空きと、2つ目からの版の頭の線も消し、行の線を1本ずつにする）
  'catch-up-one-list': `[data-testid='catch-up-edition'] .catch-up-edition-head {
  display: none !important;
}
.catch-up-list {
  gap: 0 !important;
}
[data-testid='catch-up-edition'] + [data-testid='catch-up-edition'] .catch-up-rows {
  border-top: 0 !important;
}
`,
  // ■14 B: 版の一覧の行に語を出さない（版の名前だけ。段階2の形）
  'editions-names-only': `[data-testid='editions-row'] .editions-row-words {
  display: none !important;
}
`,
  // ■15 B: コネクタの説明のページの行を、連携の状態の下へ（「Claude ができること」の前。連携の状態の後の行を、その後ろに送る）
  'claude-doc-after-pairing': `[data-testid='claude-connector-doc'] {
  order: 1;
}
[data-testid='claude-pairing'] ~ :not([data-testid='claude-connector-doc']) {
  order: 2;
}
`,
}

/**
 * 作者に聞く問いのうち、案を撮って見比べる物（見本のページの並び。now は今の画面のまま）。番号と題は docs/WORDS-LOOKS.md の ■ と同じ。
 * 絵の無い問い（■3・■8・■12）と、絵の無い案（選ぶ物に「絵なし」と書いた物）はここに無い。appearances は切り抜きを撮る外観（色の
 * 見え方が外観で違う所だけ3つ。並べ方・置き場の問いはホワイトだけ。画面の一覧の絵は、どれも3つの外観で撮る）
 */
export const QUESTIONS = {
  1: {
    title: 'トップの区切り',
    appearances: ['white'],
    options: [
      { letter: 'A', id: 'now', label: '種類ごとに分ける' },
      { letter: 'B', id: 'sections-mixed', label: '区切らずに順位の順' },
    ],
  },
  2: {
    title: 'カードの印',
    appearances: ['white'],
    options: [
      { letter: 'A', id: 'now', label: '今' },
      { letter: 'B', id: 'card-no-notice', label: '「〇〇省の発表から」も出さない' },
      { letter: 'C', id: 'card-trigger', label: 'どのカードにも、拾ったきっかけの短い言葉' },
    ],
  },
  4: {
    title: 'PC の並べ方',
    appearances: ['white'],
    options: [
      { letter: 'A', id: 'now', label: '今' },
      { letter: 'B', id: 'layout-overlay', label: '一覧は真ん中のまま、パネルを重ねる' },
      { letter: 'C', id: 'layout-narrow', label: 'パネルを狭く' },
    ],
  },
  5: {
    title: '事実の欄と AI の欄の見分け方',
    appearances: THEMES,
    options: [
      { letter: 'A', id: 'now', label: '今' },
      { letter: 'B', id: 'fields-quiet', label: '控えめに' },
      { letter: 'C', id: 'fields-strong', label: 'はっきりと' },
    ],
  },
  6: {
    title: '利害の断りの位置',
    appearances: ['white'],
    options: [
      { letter: 'A', id: 'now', label: '今' },
      { letter: 'B', id: 'interest-mark', label: '見出しの下にも短い印' },
      { letter: 'C', id: 'interest-move', label: '断りを見出しの下へ移す' },
    ],
  },
  7: {
    title: '本文の中の言葉の印と、言葉の箱',
    appearances: THEMES,
    options: [
      { letter: 'A', id: 'now', label: '今' },
      { letter: 'B', id: 'mark-by-dest', label: '行き先で印を分ける' },
      { letter: 'C', id: 'note-no-search', label: '箱から探すリンクを外す' },
    ],
  },
  9: {
    title: '出どころの並びと言葉',
    appearances: ['white'],
    options: [
      { letter: 'A', id: 'now', label: '今' },
      { letter: 'B', id: 'origins-search-first', label: '探すを記事への道しるべの前に' },
      { letter: 'C', id: 'origins-backing-first', label: '説明の裏付けを先に' },
    ],
  },
  10: {
    title: '説明の時点の置き場',
    appearances: ['white'],
    options: [
      { letter: 'A', id: 'now', label: '今' },
      { letter: 'B', id: 'asof-own-line', label: '見出しの下の行に分ける' },
      { letter: 'C', id: 'asof-no-related', label: 'つながる言葉の行には出さない' },
    ],
  },
  11: {
    title: '「知ってる」の意味と置き場',
    appearances: ['white'],
    options: [
      { letter: 'A', id: 'now', label: '今' },
      { letter: 'B', id: 'known-head-only', label: 'つながる言葉の行には置かない' },
    ],
  },
  13: {
    title: '追いつき',
    appearances: ['white'],
    options: [
      { letter: 'A', id: 'now', label: '今' },
      { letter: 'B', id: 'catch-up-words-only', label: 'ことばだけの行' },
      { letter: 'C', id: 'catch-up-one-list', label: '版の小見出しを出さない' },
    ],
  },
  14: {
    title: '版の一覧の行',
    appearances: ['white'],
    options: [
      { letter: 'A', id: 'now', label: '今' },
      { letter: 'B', id: 'editions-names-only', label: '語を出さない' },
    ],
  },
  15: {
    title: 'Claude との連携の「コネクタの説明のページ」の行',
    appearances: ['white'],
    options: [
      { letter: 'A', id: 'now', label: '今' },
      { letter: 'B', id: 'claude-doc-after-pairing', label: '連携の状態の下へ' },
    ],
  },
}

// ---------- 作者の答え（2026-11-30。■1〜■15 はすべて A（今の形）なので、下の3つは空のまま。docs/WORDS-LOOKS.md の「作者の答え」） ----------

/** 答えた問い → 選んだ案の id（例 { 5: 'fields-quiet' }）。A（今の形）を選んだ問いは足さない（敷く物が無いので） */
export const ANSWERS = {}
/**
 * 答える前の形（形の案を選んで部品の CSS を替えた時に、替える前の形に戻す CSS をここに残す。答えた問いの切り抜きは、これを敷いてから
 * 案を重ねる。敷かないと、「今」の絵が選んだ案と同じ絵になる）
 */
export const ASKED_SHAPE_CSS = ''

/** 答えた問いの切り抜きを撮る時に、先に差し込む CSS（答える前の形） */
export function askedCss() {
  return ASKED_SHAPE_CSS
}

/** すべての案を作り、確かめる。css = src/styles.css の中身。戻り値は e2e/samples/variants.json の中身。今の色が決まりを満たさない時は投げる */
export function buildVariants(css) {
  const themes = readThemes(css)
  for (const theme of THEMES) {
    const problems = checkTheme(theme, themes[theme])
    if (problems.length) throw new Error(`今の src/styles.css が決まりを満たしていません:\n${problems.join('\n')}`)
  }
  const options = {}
  for (const [number, q] of Object.entries(QUESTIONS)) {
    const question = Number(number)
    for (const opt of q.options) {
      if (opt.id === 'now') continue
      const shape = SHAPE_CSS[opt.id]
      if (!shape) throw new Error(`案 ${opt.id} の作り方がありません`)
      if (options[opt.id]) throw new Error(`案 ${opt.id} が2つの問いにあります`)
      options[opt.id] = {
        question,
        letter: opt.letter,
        label: opt.label,
        appearances: [...q.appearances],
        tokens: {},
        css: shape,
        notes: ['形の案（色は今のまま）'],
      }
    }
  }
  return {
    generatedBy: 'scripts/sample-variants.mjs',
    note: '言葉の版の見本の案（docs/WORDS-LOOKS.md。作り直しの設計の 3.8）。手で直さず、node scripts/sample-variants.mjs で作り直す',
    themes: THEMES,
    questions: QUESTIONS,
    options,
    // 答えた問いの切り抜きの下に敷く、答える前の形（askedCss。まだ答えが無いので空）
    asked: { questions: Object.keys(ANSWERS).map(Number), tokens: {}, css: askedCss() },
  }
}

/** 書き出す JSON の文字（いつも同じ並び・改行） */
export function variantsJson(css) {
  return `${JSON.stringify(buildVariants(css), null, 2)}\n`
}

/**
 * 書き出し済みの JSON の文字が、作り直した物と同じ中身か（空白・改行の違いは見ない。Prettier などで整えても、作り直し忘れとは
 * 言わない）。読めない・無い時は違うとする
 */
export function sameVariants(text, json) {
  try {
    return text !== null && JSON.stringify(JSON.parse(text)) === JSON.stringify(JSON.parse(json))
  } catch {
    return false
  }
}

// ---------- 選んだ案を書く形にする（答えが来た時） ----------

/** --pick の文字（'sections-mixed,fields-quiet'）を案の id の並びにする（知らない案・同じ問いの案を2つ選ぶのは投げる） */
export function parsePick(variants, pick) {
  const ids = String(pick ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const byQuestion = new Map()
  for (const id of ids) {
    const opt = variants.options[id]
    if (!opt) throw new Error(`知らない案: ${id}（${Object.keys(variants.options).join('・')}）`)
    const other = byQuestion.get(opt.question)
    if (other && other !== id && !COMBINABLE.has(opt.question))
      throw new Error(`■${opt.question} の案を2つ選んでいます（${other}・${id}）`)
    byQuestion.set(opt.question, id)
  }
  return ids
}

/** 案を2つ一緒に選べる問い（B と C が別の所を替える問い。docs/WORDS-LOOKS.md の選ぶ物に「一緒に選べます」と書いた物） */
export const COMBINABLE = new Set([7])

/** 選んだ案の、差し込んだ CSS を、部品の CSS を直す手がかりとして出す */
export function emitCss(variants, pick) {
  return `${parsePick(variants, pick)
    .map((id) => {
      const opt = variants.options[id]
      return `/* ■${opt.question} ${opt.letter}（${id}）: ${opt.label}。部品の CSS をこの形に直す（下は見本で差し込んだ CSS） */\n${opt.css.trimEnd()}`
    })
    .join('\n')}\n`
}

/** 選んだ案を仕様書の行の形にする */
export function emitSpec(variants, pick) {
  return `${parsePick(variants, pick)
    .map((id) => {
      const opt = variants.options[id]
      return `- ■${opt.question} ${opt.letter}: ${opt.label}（形の案。${id}）`
    })
    .join('\n')}\n`
}

// ---------- 動かした時 ----------

function main() {
  const args = process.argv.slice(2)
  const flag = (name) => {
    const i = args.indexOf(name)
    return i >= 0 ? (args[i + 1] ?? '') : null
  }
  const css = fs.readFileSync(STYLES_FILE, 'utf8')
  const emit = flag('--emit')
  if (emit !== null) {
    const variants = JSON.parse(variantsJson(css))
    const pick = flag('--pick') ?? ''
    if (emit === 'css') process.stdout.write(emitCss(variants, pick))
    else if (emit === 'spec') process.stdout.write(emitSpec(variants, pick))
    else throw new Error(`--emit は css・spec のどちらかです（${emit}）`)
    return
  }
  const json = variantsJson(css)
  const rel = path.relative(repoDir, VARIANTS_FILE)
  if (args.includes('--check')) {
    const now = fs.existsSync(VARIANTS_FILE) ? fs.readFileSync(VARIANTS_FILE, 'utf8') : null
    if (!sameVariants(now, json)) {
      console.error(`${rel} が作り直した物と合っていません。node scripts/sample-variants.mjs で作り直してください`)
      process.exit(1)
    }
    console.log(`${rel} は作り直した物と合っています`)
    return
  }
  fs.mkdirSync(path.dirname(VARIANTS_FILE), { recursive: true })
  fs.writeFileSync(VARIANTS_FILE, json)
  const variants = JSON.parse(json)
  console.log(`${rel} に ${Object.keys(variants.options).length} の案を書き出しました`)
}

const isMain = (() => {
  try {
    return Boolean(process.argv[1]) && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
})()
if (isMain) main()
