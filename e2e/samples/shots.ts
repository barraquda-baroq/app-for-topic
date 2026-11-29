// 言葉の版の見本の画面で撮る物の一覧（作り直しの設計の 3.8・9.2 の W3d。作者に見た目を決めてもらう問いは docs/WORDS-LOOKS.md の ■1〜■15）。
// 段階2の見本の一覧（docs/STAGE2-LOOKS.md の ■1〜■14）を写して、言葉の版の画面と場面に作り直した（段階2の画面の testid・場面は無くなった
// ので、段階2の絵は撮り直せない）。
// 撮るのは e2e/samples/samples.spec.ts（E2E_SAMPLES=1 の時だけの samples の端末。npm run samples）。作り物の版は e2e/samples/sampleEditions.ts
// だけを使い、今は 2026年11月15日（日）14:10（20:00版の場面は 20:40）。どれも本物の行き先を開いて撮る。
// - SHOTS: 3つの外観（ホワイト・ダーク・ディープダーク。「端末の設定に合わせる」はそのどれかになる）で撮る画面。大きさは XS（360×780。
//   横にはみ出していないかを見る狭いスマホ）・S（スマホ 390×844）・M（タブレット 768×1024）・L（PC 1400×900）。どれも倍率 2
// - CROPS: 問いごとに、案（e2e/samples/variants.json）を差し込んで撮り直す所の切り抜き（A・B・C を並べて見比べる）
// 探す所は data-testid（src/features/top/testIds.ts）とその data-* の印、e2e/helpers.ts と同じ形の行き先（#/e/{id}・#/editions・#/catch-up・
// #/settings）と開発用のフック（window.__ts の markRead・know）を主にする。testid の無い所だけ、作り直しの設計の 3.3 の決まった形
// （カードの見出しのボタン <h3><button>）と部品のクラス（詳細の見出しの .word-head・一言での .word-one-line・つながる言葉の語の
// .word-related-term・また話題に の語の .again-open）を使う（どれも scripts/sample-shots.test.mjs が今の部品にある事を確かめる）。
// 案の CSS が読む見本だけの印（data-sample-*。SAMPLE_ATTRS）は、切り抜きの prepare が撮る前にページの中で付ける（アプリには入らない）
import type { Locator, Page } from '@playwright/test'
import type { TestEditionsOptions } from '../../src/features/login/testAuth'
import { noticeMarkText } from '../../src/domain/fixedTexts'
import { testIds } from '../../src/features/top/testIds'
import type { TextSize } from '../../src/store/uiStore'
import { SAMPLE_LATE, SAMPLE_NOW, sampleEditions, sampleMonth, sampleScenes } from './sampleEditions'

export type Appearance = 'white' | 'dark' | 'deep-dark'
export const APPEARANCES: readonly Appearance[] = ['white', 'dark', 'deep-dark']
export const APPEARANCE_NAMES: Record<Appearance, string> = { white: 'ホワイト', dark: 'ダーク', 'deep-dark': 'ディープダーク' }

/** 大きさ（XS = 狭いスマホ、S = スマホ（iPhone の大きさ）、M = タブレット（幅 600〜899px）、L = PC） */
export type Size = 'XS' | 'S' | 'M' | 'L'
export const SIZES: readonly Size[] = ['L', 'M', 'S', 'XS']
export const VIEWPORTS: Record<Size, { width: number; height: number }> = {
  XS: { width: 360, height: 780 },
  S: { width: 390, height: 844 },
  M: { width: 768, height: 1024 },
  L: { width: 1400, height: 900 },
}
/** 指で操作する端末として開く大きさ（L はマウス） */
export const TOUCH_SIZES: readonly Size[] = ['XS', 'S', 'M']

/** 案の CSS（e2e/samples/variants.json）が読む、見本だけの印（切り抜きの prepare が付ける） */
export const SAMPLE_ATTRS = ['data-sample-trigger', 'data-sample-notice', 'data-sample-interest'] as const

/** 撮る画面の開き方（e2e/helpers.ts の openTop に渡す物。省いた所は、時刻 SAMPLE_NOW・基本の作り物・字の大きさ 中） */
export interface ShotOpen {
  /** 時刻（'…+09:00'） */
  now?: string
  /** 作り物の版の作り方（null は版を入れない） */
  editions?: TestEditionsOptions | null
  /** 見たにしておく版 */
  seen?: readonly string[]
  /** 何が出るまで待つか（openTop の expect。省くと、版を入れる時はいちばん新しい版） */
  expect?: 'newest' | 'shown' | 'empty' | 'waiting' | { testId: string }
  /** 記事の字の大きさ */
  textSize?: TextSize
}

/** 撮る前の操作に渡す物 */
export interface ShotContext {
  appearance: Appearance
  /** 同じ開き方で読み込み直す（既読を付けた後に沈めるため） */
  reopen: () => Promise<void>
}

export interface Shot {
  /** 画面の名前（ファイルの名前にもする） */
  id: string
  size: Size
  /** 同じ画面の写し分け（S の詳細の欄ごと・場面ごと） */
  part?: string
  /** 見本のページの見出し */
  title: string
  /** 開く行き先（# の後ろ） */
  hash: string
  /** 開き方（作り物・時刻・見た版。呼んだ時に作る。場面の言葉の id は作り物から引くので） */
  open?: () => ShotOpen
  /** その画面の中身ができた印（これが出てから撮る） */
  ready: (page: Page) => Locator
  /** 撮る前の操作（詳細を開く・スクロールなど） */
  prepare?: (page: Page, ctx: ShotContext) => Promise<void>
}

/** その開き方の時刻（見本のページの「今は…」） */
export const shotNow = (s: Pick<Shot, 'open'>): string => s.open?.().now ?? SAMPLE_NOW

// ---------- 探す所 ----------

const tid = (id: string) => `[data-testid="${id}"]`
const topEdition = (p: Page) => p.getByTestId(testIds.topEdition)
/** 詳細の中身（言葉の id で） */
export const detailOf = (p: Page, wordId: string) => p.locator(`${tid(testIds.wordDetail)}[data-word-id="${wordId}"]`)
/** 詳細の欄（data-field = what・why・now・view・related・origins）の CSS のセレクタ */
export const fieldSelector = (field: string) => `${tid(testIds.wordField)}[data-field="${field}"]`
/** 詳細の欄 */
export const fieldOf = (p: Page, wordId: string, field: string) => detailOf(p, wordId).locator(fieldSelector(field))
/**
 * トップの一覧のカード（e2e/helpers.ts の cardOf と同じ形。helpers.ts は Playwright の test を読み込むので、node で読む
 * scripts/sample-shots.test.mjs のために同じ物をここに置く）
 */
export function cardOf(page: Page, wordId: string): Locator {
  return page.locator(`${tid(testIds.topEdition)} ${tid(testIds.wordCard)}[data-word-id="${wordId}"]`)
}
/** つながる言葉の、その語の行 */
const relatedRowOf = (p: Page, wordId: string, termId: string) =>
  detailOf(p, wordId).locator(`${tid(testIds.wordRelated)}[data-term-id="${termId}"]`)

// ---------- 撮る前の操作 ----------

/** 書体を読み終え、描き終わるまで待つ */
export async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  })
}

/**
 * 要素を、そのスクロールの中の at（0 = 上の端・0.5 = 真ん中）の高さに出す（いちばん近い、縦にスクロールする祖先。無ければページ）。
 * ページは上に固定のヘッダーがあるので、上の端に出す時も少し下げる（offset）
 */
async function reveal(target: Locator, at = 0, offset = 0): Promise<void> {
  await target.first().evaluate(
    (el, { at, offset }) => {
      let box: Element | null = el.parentElement
      while (
        box &&
        box !== document.documentElement &&
        !(box.scrollHeight > box.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(box).overflowY))
      )
        box = box.parentElement
      const page = !box || box === document.documentElement || box === document.body
      const r = el.getBoundingClientRect()
      if (page) {
        const y = r.top + window.scrollY - window.innerHeight * at - offset
        window.scrollTo(0, Math.max(0, y))
      } else {
        const b = box!.getBoundingClientRect()
        box!.scrollTop += r.top - b.top - box!.clientHeight * at - offset
      }
    },
    { at, offset },
  )
}

/**
 * 詳細の中の送り先。selector の要素を、シート・パネルの中のスクロールの at（0 = 上の端の 12px 下、0.3 = 3割の高さ）に出す。
 * 無ければ fraction の割合（0 = 上の端、1 = 下の端）
 */
export interface DetailSpot {
  selector?: string
  at?: number
  fraction?: number
}

/** 詳細（シート・パネル）を、その送り先まで中だけスクロールする */
async function scrollDetail(page: Page, wordId: string, spot: DetailSpot): Promise<void> {
  await detailOf(page, wordId).evaluate(
    (el, { selector, at, fraction }) => {
      let box: HTMLElement | null = el as HTMLElement
      while (box && !(box.scrollHeight > box.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(box).overflowY)))
        box = box.parentElement
      const scroller = box ?? (document.scrollingElement as HTMLElement)
      const target = selector ? el.querySelector<HTMLElement>(selector) : null
      if (target) {
        const top =
          scroller === document.scrollingElement
            ? target.getBoundingClientRect().top + window.scrollY
            : target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
        scroller.scrollTop = Math.max(0, top - (at > 0 ? scroller.clientHeight * at : 12))
      } else scroller.scrollTop = (scroller.scrollHeight - scroller.clientHeight) * fraction
    },
    { selector: spot.selector ?? null, at: spot.at ?? 0, fraction: spot.fraction ?? 0 },
  )
}

/**
 * 詳細の中身が出て、言葉から言葉への網を読み終えるまで待つ（つながる言葉の行に行き先の種類 data-dest が付く。本文の中の言葉の印も
 * 同じ時に出る。つながる言葉の無い言葉は待たない）
 */
async function waitDetail(page: Page, wordId: string): Promise<void> {
  const detail = detailOf(page, wordId)
  await detail.waitFor()
  if (await detail.getByTestId(testIds.wordRelated).count())
    await detail
      .locator(`${tid(testIds.wordRelated)}[data-dest]`)
      .first()
      .waitFor()
}

/**
 * カードを押して詳細を開く（L は右のパネル、XS・S・M は下からのシート。作り直しの設計の 3.2）。中身と網が出るまで待つ。
 * 押した後はマウスを画面の左上の端へ外す（PC はカードの見出しの上に残ると、乗せた時の下線が絵に写る）
 */
async function openCard(page: Page, wordId: string): Promise<void> {
  await cardOf(page, wordId).locator('h3 button').click()
  await page.mouse.move(0, 0)
  await waitDetail(page, wordId)
}

/** カードから詳細を開き、送り先まで送る */
const detail =
  (wordId: () => string, spot: DetailSpot = { fraction: 0 }) =>
  async (page: Page) => {
    await openCard(page, wordId())
    await scrollDetail(page, wordId(), spot)
  }

/** 欄の頭へ送る送り先 */
const atField = (field: string): DetailSpot => ({ selector: fieldSelector(field), fraction: 0.5 })

/** 開発用のフックで既読を付ける（付かなければ止める） */
async function markReadAll(page: Page, wordIds: readonly string[]): Promise<void> {
  for (const id of wordIds) {
    const r = await page.evaluate((wordId) => window.__ts.markRead(wordId), id)
    if (!r.ok) throw new Error(`既読にできません: ${id}（${r.reason}）`)
  }
  // 端末（Dexie）に書き終えてから開き直す（書く前に読み込み直すと、既読が消える。e2e/top.spec.ts と同じ）
  const flushed = await page.evaluate(
    async (file) => ((await import(/* @vite-ignore */ file)) as typeof import('../../src/store/appStore')).flushNow(),
    '/src/store/appStore.ts',
  )
  if (!flushed) throw new Error('既読を端末に書けませんでした')
}

/** クリップボードを使えないようにする（押すと文を選んだ窓が出る。e2e/clip.spec.ts と同じ形） */
async function refuseClipboard(page: Page): Promise<void> {
  await page.evaluate(() => {
    const deny = () => Promise.reject(new DOMException('見本: 使えない', 'NotAllowedError'))
    if (navigator.clipboard) Object.defineProperty(navigator.clipboard, 'writeText', { value: deny, configurable: true })
    else Object.defineProperty(navigator, 'clipboard', { value: { writeText: deny }, configurable: true })
  })
}

/** つながる言葉の行の語を押す（行き先が詳細なら進み、言葉の箱なら行の下に開く） */
async function pressRelated(page: Page, wordId: string, termId: string): Promise<void> {
  await relatedRowOf(page, wordId, termId).locator('button.word-related-term').click()
  await page.mouse.move(0, 0)
}

/** 設定の画面へ移り、その区切りが出るまで待つ */
async function toSettings(page: Page, testId: string): Promise<Locator> {
  await page.evaluate(() => {
    window.location.hash = '#/settings'
  })
  const target = page.getByTestId(testId)
  await target.waitFor()
  return target
}

const scenes = () => sampleScenes()
const late =
  (editions: TestEditionsOptions, expect: ShotOpen['expect'] = 'newest') =>
  () => ({ now: SAMPLE_LATE, editions, expect })
const withExtras =
  (...extras: NonNullable<TestEditionsOptions['extras']>) =>
  () => ({ editions: sampleEditions({ extras }) })

/** S の詳細の欄ごとの写し分け（上の端から順に） */
const S_PARTS = [
  ['top', '上', { fraction: 0 }],
  ['now', 'いま世界では', atField('now')],
  ['view', 'AI の見方', atField('view')],
  ['related', 'つながる言葉', atField('related')],
  ['origins', '出どころ', atField('origins')],
] as const satisfies readonly (readonly [string, string, DetailSpot])[]
type PartId = (typeof S_PARTS)[number][0]

/** その言葉の詳細を、S で欄ごとに撮る物（parts で選ぶ） */
function detailParts(id: string, name: string, wordId: () => string, parts: readonly PartId[]): Shot[] {
  return S_PARTS.filter(([p]) => parts.includes(p)).map(
    ([part, label, spot]): Shot => ({
      id,
      size: 'S',
      part,
      title: `詳細（${name}）${label}`,
      hash: '/',
      ready: topEdition,
      prepare: detail(wordId, spot),
    }),
  )
}

export const SHOTS: readonly Shot[] = [
  // ----- トップ -----
  ...SIZES.map(
    (size): Shot => ({
      id: 'top',
      size,
      title: 'トップ（11/15 12:00版の5語）',
      hash: '/',
      ready: topEdition,
    }),
  ),
  {
    id: 'top-bottom',
    size: 'S',
    title: 'トップのいちばん下（また話題に・この版の選び方）',
    hash: '/',
    ready: (p) => p.getByTestId(testIds.againList),
    prepare: async (page) => {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    },
  },
  ...(['S', 'L'] as const).map(
    (size): Shot => ({
      id: 'top-read',
      size,
      title: 'トップ（2語を読んだ後に開き直し、「既読 2件」を開いた所）',
      hash: '/',
      ready: topEdition,
      prepare: async (page, ctx) => {
        await markReadAll(page, scenes().readWordIds)
        await ctx.reopen()
        const fold = page.getByTestId(testIds.topReadFold)
        await fold.getByRole('button').first().click()
        await page.mouse.move(0, 0)
        await reveal(fold, 0.15)
      },
    }),
  ),
  {
    id: 'top-long',
    size: 'XS',
    title: 'トップ（上限いっぱいの 40字の語が頭に出た所）',
    hash: '/',
    open: withExtras('longWordTop'),
    ready: topEdition,
  },
  {
    id: 'again-note',
    size: 'S',
    title: 'また話題に（前の言葉を端末で出せない行を押して、言葉の箱を開いた所）',
    hash: '/',
    ready: (p) => p.getByTestId(testIds.againList),
    prepare: async (page) => {
      const row = page.locator(`${tid(testIds.againRow)}[data-term-id="${scenes().again.ledgerTermId}"]`)
      await row.locator('button.again-open').click()
      await page.mouse.move(0, 0)
      await row.getByTestId(testIds.termNote).waitFor()
      await reveal(page.getByTestId(testIds.againList), 0.1)
    },
  },
  {
    id: 'newer',
    size: 'S',
    title: '新しい形の記録の言葉（「そのほかの言葉」の区切り）',
    hash: '/',
    open: withExtras('newerTopic'),
    ready: topEdition,
    prepare: async (page) => {
      await reveal(page.locator(`${tid(testIds.wordSection)}[data-kind="other"]`), 0.35)
    },
  },

  // ----- 詳細 -----
  {
    id: 'detail-trend',
    size: 'L',
    title: '詳細（1位・きょうの話題の言葉。右のパネル）',
    hash: '/',
    ready: topEdition,
    prepare: detail(() => scenes().trend),
  },
  {
    id: 'detail-trend',
    size: 'M',
    title: '詳細（1位・きょうの話題の言葉。下からのシート）',
    hash: '/',
    ready: topEdition,
    prepare: detail(() => scenes().trend),
  },
  ...detailParts('detail-trend', '1位・きょうの話題の言葉', () => scenes().trend, ['top', 'now', 'view', 'related', 'origins']),
  {
    id: 'detail-trend',
    size: 'XS',
    part: 'top',
    title: '詳細（1位・きょうの話題の言葉）上',
    hash: '/',
    ready: topEdition,
    prepare: detail(() => scenes().trend),
  },
  ...detailParts('detail-ai', '2位・AI の知識で書いた言葉', () => scenes().aiKnowledge, ['top', 'view']),
  ...detailParts('detail-notice', '3位・府省の発表から選んだ人の言葉', () => scenes().notice, ['top', 'origins']),
  {
    id: 'detail-staple',
    size: 'L',
    title: '詳細（4位・知っておきたい言葉。訂正あり・時期で変わる言葉）',
    hash: '/',
    ready: topEdition,
    prepare: detail(() => scenes().staple),
  },
  ...detailParts('detail-staple', '4位・知っておきたい言葉。訂正あり', () => scenes().staple, [
    'top',
    'view',
    'related',
    'origins',
  ]),
  ...detailParts('detail-note', '5位・立場の分かれない言葉', () => scenes().note, ['now', 'view', 'related', 'origins']),
  {
    id: 'detail-noview',
    size: 'S',
    title: '詳細（AI の見方が出せない言葉。利害の断りを枠なしで出す所）',
    hash: '/',
    open: withExtras('connectorRejects'),
    ready: topEdition,
    prepare: detail(() => scenes().noView, { selector: tid(testIds.wordInterest), at: 0.35 }),
  },
  ...(['S', 'XS'] as const).map(
    (size): Shot => ({
      id: 'detail-long',
      size,
      part: 'top',
      title: '詳細（上限いっぱいの言葉）上',
      hash: '/',
      open: withExtras('longWordTop'),
      ready: topEdition,
      prepare: detail(() => scenes().longTop),
    }),
  ),
  ...(['S', 'L'] as const).map(
    (size): Shot => ({
      id: 'term-note',
      size,
      title: '言葉の箱（1位のつながる言葉の、まだ取り上げていない語を押した所）',
      hash: '/',
      ready: topEdition,
      prepare: async (page) => {
        const { trend, net } = scenes()
        await openCard(page, trend)
        await pressRelated(page, trend, net.notYet.termId)
        const note = relatedRowOf(page, trend, net.notYet.termId).getByTestId(testIds.termNote)
        await note.waitFor()
        await reveal(note, 0.3)
      },
    }),
  ),
  {
    id: 'term-mark',
    size: 'S',
    title: '本文の中の言葉の印（5位の「なぜ大事？」の印を押して、言葉の箱を開いた所）',
    hash: '/',
    ready: topEdition,
    prepare: async (page) => {
      const id = scenes().note
      await openCard(page, id)
      const why = fieldOf(page, id, 'why')
      await why
        .locator(`${tid(testIds.termMark)}[data-dest="note"]`)
        .first()
        .click()
      await page.mouse.move(0, 0)
      await why.getByTestId(testIds.termNote).waitFor()
      // 開いた箱が、シートの下の［クリップ］の帯に隠れない高さ（箱の上の端を中の高さの 4割）に出す（その上に押した印の行が見える）
      await scrollDetail(page, id, { selector: `${fieldSelector('why')} ${tid(testIds.termNote)}`, at: 0.4 })
    },
  },
  ...(['S', 'L'] as const).map(
    (size): Shot => ({
      id: 'net-step',
      size,
      title: '言葉から言葉へ（5位のつながる言葉から、前の版の言葉へ進んだ所。頭に「← 戻る」）',
      hash: '/',
      ready: topEdition,
      prepare: async (page) => {
        const { note, net } = scenes()
        await openCard(page, note)
        await pressRelated(page, note, net.toWord.termId)
        await waitDetail(page, net.toWord.wordId)
        await page.getByTestId(testIds.wordBack).waitFor()
      },
    }),
  ),
  ...(
    [
      [undefined, '頭'],
      ['end', '終わり（出どころ）'],
    ] as const
  ).map(
    ([part, name]): Shot => ({
      id: 'clip-dialog',
      size: 'S',
      ...(part ? { part } : {}),
      title: `［クリップ］でクリップボードを使えない時の窓（1位。写す文の${name}）`,
      hash: '/',
      ready: topEdition,
      prepare: async (page) => {
        await refuseClipboard(page)
        await openCard(page, scenes().trend)
        await page.getByTestId(testIds.topicClip).click()
        const dialog = page.getByTestId(testIds.clipDialog)
        await dialog.waitFor()
        // 写す文の終わり（出どころの行）まで、文の欄の中だけを送る
        if (part === 'end') await dialog.locator('textarea').evaluate((el) => (el.scrollTop = el.scrollHeight))
      },
    }),
  ),

  // ----- 追いつき・版の一覧 -----
  {
    id: 'catch-up',
    size: 'S',
    part: 'band',
    title: '追いつきの帯（11/13 12:00版までを見た。見ていない版が2つ）',
    hash: '/',
    open: () => ({ seen: [scenes().catchUpSeen] }),
    ready: (p) => p.getByTestId(testIds.catchUpBand),
  },
  ...(['S', 'L'] as const).map(
    (size): Shot => ({
      id: 'catch-up',
      size,
      part: 'page',
      title: '追いつきの画面（11/14 20:00版・11/13 20:00版。間の 11/14 12:00版は作れなかったので並ばない）',
      hash: '/catch-up',
      open: () => ({ seen: [scenes().catchUpSeen], expect: { testId: testIds.catchUpPage } }),
      ready: (p) => p.getByTestId(testIds.catchUpPage).getByTestId(testIds.catchUpRow).first(),
    }),
  ),
  {
    id: 'editions',
    size: 'S',
    title: '版の一覧（11/14 12:00版は作れなかった）',
    hash: '/editions',
    open: () => ({ expect: { testId: testIds.editionsPage } }),
    ready: (p) => p.getByTestId(testIds.editionsRow).first(),
  },
  {
    id: 'editions',
    size: 'XS',
    part: 'long',
    title: '版の一覧（360px。いちばん新しい版の頭に上限いっぱいの 40字の語）',
    hash: '/editions',
    open: () => ({ editions: sampleEditions({ extras: ['longWordTop'] }), expect: { testId: testIds.editionsPage } }),
    ready: (p) => p.getByTestId(testIds.editionsRow).first(),
  },
  {
    id: 'editions',
    size: 'S',
    part: 'receiving',
    title: '版の一覧（いちばん新しい版を受け取っている間。届いた語だけ）',
    hash: '/editions',
    open: () => ({ editions: sampleEditions({ withholdNewest: 2 }), expect: { testId: testIds.editionsPage } }),
    ready: (p) => p.locator(`${tid(testIds.editionsRow)}[data-kind="receiving"]`),
  },

  // ----- トップの状態の1行・待つ間（段階2の ■11 の答えのまま。言葉の版で替えていない） -----
  {
    id: 'status-failed',
    size: 'S',
    title: '「20:00版は作れませんでした（使用量の上限）」',
    hash: '/',
    open: late(sampleEditions({ extras: ['failsNext'] })),
    ready: (p) => p.getByTestId(testIds.editionStatus),
  },
  {
    id: 'status-not-arrived',
    size: 'S',
    title: '「20:00版はまだ届いていません」',
    hash: '/',
    open: late(sampleEditions()),
    ready: (p) => p.getByTestId(testIds.editionStatus),
  },
  {
    id: 'status-waiting',
    size: 'S',
    title: '「11/15（日）20:00版を受け取っています…」（前の版を出して待つ）',
    hash: '/',
    open: late(sampleEditions({ untilSlot: '20', withholdNewest: 2 }), 'shown'),
    ready: (p) => p.getByTestId(testIds.editionStatus),
  },
  {
    id: 'status-receiving',
    size: 'S',
    title: '「版を受け取っています…」（出せる版が1つも無い）',
    hash: '/',
    open: () => ({ editions: sampleEditions({ onlyNewest: true, withholdNewest: 5 }), expect: 'waiting' }),
    ready: (p) => p.getByTestId(testIds.topWaiting),
  },
  {
    id: 'status-newer',
    size: 'S',
    title: '「20:00版は新しい形の記録です（アプリを更新してください）」',
    hash: '/',
    open: late(sampleEditions({ untilSlot: '20', extras: ['newerEdition'] }), 'shown'),
    ready: (p) => p.getByTestId(testIds.editionStatus),
  },
  {
    id: 'empty',
    size: 'S',
    title: '「まだ版はありません」（版が1つも無い）',
    hash: '/',
    open: () => ({ editions: null, expect: 'empty' }),
    ready: (p) => p.getByTestId(testIds.topEmpty),
  },

  // ----- 設定 -----
  {
    id: 'settings',
    size: 'S',
    part: 'known',
    title: '設定（「知ってる」にした言葉。3語）',
    hash: '/',
    ready: topEdition,
    prepare: async (page) => {
      for (const termId of scenes().knownTermIds) {
        const r = await page.evaluate((id) => window.__ts.know(id), termId)
        if (!r.ok) throw new Error(`「知ってる」にできません: ${termId}（${r.reason}）`)
      }
      await reveal(await toSettings(page, testIds.knownTerms), 0, 64)
    },
  },
  {
    id: 'settings',
    size: 'S',
    part: 'claude',
    title: '設定（Claude との連携。コネクタの説明のページの行）',
    hash: '/',
    ready: topEdition,
    prepare: async (page) => {
      await reveal(await toSettings(page, 'claude-settings'), 0, 64)
    },
  },
]

/** 撮った絵のファイルの名前（拡張子なし） */
export const shotName = (s: Pick<Shot, 'id' | 'size' | 'part'>, appearance: Appearance) =>
  `${s.id}-${s.size}${s.part ? `-${s.part}` : ''}-${appearance}`

// ---------- 問いごとの切り抜き ----------

/** 画面の座標の四角 */
export interface Box {
  x: number
  y: number
  width: number
  height: number
  /**
   * 見せたい所が、画面かシート・パネルの見えている所の端で切れた（切れた端の名前）。撮る時に止める（samples.spec.ts。切り抜きの viewport
   * を大きくして撮り直す）
   */
  cut?: string
  /** 上から決めた高さだけを見せる切り抜き（topOf。撮る前に、下の端を字の行の間へ上げる: snapToLines） */
  partial?: boolean
}

/** 撮る時に page.screenshot の clip に渡す形（四角だけ） */
export const clipOf = (b: Box): Box => ({ x: b.x, y: b.y, width: b.width, height: b.height })

export interface Crop {
  /** 問いの番号（docs/WORDS-LOOKS.md の ■。e2e/samples/variants.json の questions） */
  question: number
  id: string
  title: string
  /** どの画面の状態で切り抜くか（SHOTS の id・size・part） */
  shot: { id: string; size: Size; part?: string }
  /** 撮る案の字（省くと、その問いの案の全部） */
  letters?: readonly string[]
  /** 撮る外観（省くと、その問いの外観。variants.json の questions の appearances） */
  appearances?: readonly Appearance[]
  /** 案を差し込む前の操作（案の CSS が読む見本だけの印を付ける） */
  prepare?: (page: Page) => Promise<void>
  /**
   * 切り抜く四角を、案を差し込む前に1回だけ決めるか（省くと、案ごとに差し込んだ後に決める。案で物が消える時に、ほかの案と同じ所を撮る）
   */
  fixedArea?: boolean
  /** 切り抜く四角（見えている要素の箱を合わせた物） */
  area: (page: Page) => Promise<Box>
  /**
   * この切り抜きだけ画面を縦に大きくして撮る（見せたい所が S の画面 844px・シートの見えている所より長い時。四角が画面・シートの端で
   * 切れると、撮る時に止まる）
   */
  viewport?: { width: number; height: number }
}

/** 切り抜く四角の、見せたい要素の外の余白（px） */
const PAD = 8

/**
 * 見えている要素の箱を合わせた四角（pad だけ広げ、画面の中に収める。見えない要素は飛ばす）。要素が画面の外へはみ出していた時は
 * cut を付ける（余白だけが外へ出るのは切れたとしない）
 */
export async function unionBox(page: Page, targets: Locator[], pad = PAD): Promise<Box> {
  const boxes: Box[] = []
  for (const t of targets) {
    for (const el of await t.all()) {
      const b = await el.boundingBox()
      if (b && b.width > 0 && b.height > 0) boxes.push(b)
    }
  }
  if (!boxes.length) throw new Error('切り抜く所が見つかりません')
  const vp = page.viewportSize() ?? VIEWPORTS.L
  const rx0 = Math.min(...boxes.map((b) => b.x))
  const ry0 = Math.min(...boxes.map((b) => b.y))
  const rx1 = Math.max(...boxes.map((b) => b.x + b.width))
  const ry1 = Math.max(...boxes.map((b) => b.y + b.height))
  const x0 = Math.max(0, rx0 - pad)
  const y0 = Math.max(0, ry0 - pad)
  const x1 = Math.min(vp.width, rx1 + pad)
  const y1 = Math.min(vp.height, ry1 + pad)
  const box: Box = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
  if (rx0 < -0.5 || ry0 < -0.5 || rx1 > vp.width + 0.5 || ry1 > vp.height + 0.5) box.cut = '画面の端'
  return box
}

/** 四角の上から height だけ（画面の中に収める。わざと下を切る切り抜きなので cut は外し、partial を付ける） */
export function topOf(box: Box, height: number, vp: { height: number } = VIEWPORTS.L): Box {
  return { x: box.x, y: box.y, width: box.width, height: Math.max(1, Math.min(height, vp.height - box.y)), partial: true }
}

/**
 * 上から決めた高さだけを見せる切り抜き（partial）の下の端を、字の行の途中で切らないように、切れる行の上の端（の 1px 上）まで上げる
 * （四角の横の範囲にかかる字の行の箱を見る。行が無い所はそのまま）
 */
export async function snapToLines(page: Page, box: Box): Promise<Box> {
  const bottom = await page.evaluate(({ x, y, width, height }) => {
    const rects: { top: number; bottom: number }[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!(n.textContent ?? '').trim()) continue
      range.selectNodeContents(n)
      for (const r of range.getClientRects())
        if (r.width > 0 && r.height > 0 && r.right > x && r.left < x + width && r.bottom > y) rects.push(r)
    }
    let limit = y + height
    for (let i = 0; i < 50; i++) {
      const straddle = rects.filter((r) => r.top < limit && r.bottom > limit)
      if (!straddle.length) break
      limit = Math.min(...straddle.map((r) => r.top)) - 1
    }
    return limit
  }, clipOf(box))
  return { ...box, height: Math.max(1, Math.min(box.height, bottom - box.y)) }
}

/** 画面の全部 */
async function wholeScreen(page: Page): Promise<Box> {
  const vp = page.viewportSize() ?? VIEWPORTS.L
  return { x: 0, y: 0, width: vp.width, height: vp.height }
}

/** ■2 の C の見本だけの言葉（カードに出す、拾ったきっかけの短い言葉。作り物の版の記録の trigger から作る） */
export function triggerLabelOf(trigger: unknown): string | null {
  if (!trigger || typeof trigger !== 'object') return null
  const t = trigger as { kind?: unknown; via?: unknown; outlet?: unknown }
  if (t.kind === 'trends') return '急上昇の語から'
  if (t.kind === 'notice') return noticeMarkText(t.outlet)
  if (t.kind === 'staple')
    return t.via === 'deepen'
      ? '定番（前の言葉のつながりから）'
      : t.via === 'basic'
        ? '定番（発表に出てくる基本の言葉）'
        : '定番（分野の巡りから）'
  return null
}

/**
 * ■2 の案の CSS が読む印を、トップのカードに付ける: data-sample-trigger（拾ったきっかけの短い言葉。C）・印の行の「〇〇の発表から」の
 * 字に data-sample-notice（B・C で隠す）
 */
async function tagCards(page: Page): Promise<void> {
  const newest = sampleMonth().editions.at(-1)!
  const labels = Object.fromEntries(newest.topics.map((t) => [t.id, triggerLabelOf(t.trigger)]))
  const notices = newest.topics.flatMap((t) => (t.trigger.kind === 'notice' ? [noticeMarkText(t.trigger.outlet)] : []))
  await page.evaluate(
    ({ labels, notices, card }) => {
      for (const el of document.querySelectorAll<HTMLElement>(card)) {
        const label = labels[el.getAttribute('data-word-id') ?? '']
        if (label) el.setAttribute('data-sample-trigger', label)
        for (const span of el.querySelectorAll('p span'))
          if (notices.includes(span.textContent ?? '')) span.setAttribute('data-sample-notice', '')
      }
    },
    { labels, notices, card: `${tid(testIds.topEdition)} ${tid(testIds.wordCard)}` },
  )
}

/** ■6 の C の案の CSS が読む印: 詳細の見出し（.word-head）に、その言葉の利害の断りの文（画面に出ている文そのまま）を付ける */
async function tagInterest(page: Page, wordId: string): Promise<void> {
  await detailOf(page, wordId).evaluate((el, interest) => {
    const texts = [...el.querySelectorAll(interest)].map((p) => (p.textContent ?? '').trim()).filter(Boolean)
    el.querySelector('.word-head')?.setAttribute('data-sample-interest', texts.join('\n'))
  }, tid(testIds.wordInterest))
}

/** シート・パネルの中のスクロールする所（S・M のシートの中身・L のパネルの中身。シートの下の［クリップ］の帯は入らない） */
export const DETAIL_SCROLLER = '.modal.topic-sheet .modal-body, .topic-panel-body'

/**
 * 四角を、シート・パネルの中のスクロールする所の中に収める（シート・パネルが無ければそのまま）。見せたい所（四角から余白を除いた所）が
 * スクロールする所の見えている所の外へはみ出していた時は cut を付ける（上から決めた高さだけの切り抜き partial は、下を切ってよい）
 */
async function inScroller(page: Page, box: Box): Promise<Box> {
  const scrollers = await page.locator(DETAIL_SCROLLER).all()
  for (const s of scrollers) {
    const b = await s.boundingBox()
    if (!b || b.width <= 0 || b.height <= 0) continue
    const y0 = Math.max(box.y, b.y)
    const y1 = Math.min(box.y + box.height, b.y + b.height)
    if (y1 <= y0) continue
    const out: Box = { ...box, y: y0, height: y1 - y0 }
    const topCut = box.y + PAD < b.y - 0.5
    const bottomCut = !box.partial && box.y + box.height - PAD > b.y + b.height + 0.5
    if (!out.cut && (topCut || bottomCut)) out.cut = 'シート・パネルの見えている所の端'
    return out
  }
  return box
}

/** 欄の箱（上から height まで。省くと欄の全部。シート・パネルの中の見えている所に収める） */
const fieldArea = (wordId: () => string, field: string, height?: number, size: Size = 'S') =>
  async function (page: Page): Promise<Box> {
    const box = await unionBox(page, [fieldOf(page, wordId(), field)])
    return inScroller(page, height ? topOf(box, height, VIEWPORTS[size]) : box)
  }

/**
 * 開いた言葉の箱と、押した印の行の上の2行（行の途中で切らないように、段落の行の高さで印の行の上の端から2行分上。行の高さが読めない時は
 * 印の 8px 上から）から、箱の下の端まで。欄の幅で、欄の上の端より上には出ない
 */
async function openedNoteArea(page: Page, wordId: string, field: string): Promise<Box> {
  const f = fieldOf(page, wordId, field)
  const whole = await unionBox(page, [f])
  const markLoc = f.locator(`${tid(testIds.termMark)}[aria-expanded="true"]`)
  const mark = await unionBox(page, [markLoc], 0)
  const note = await unionBox(page, [f.getByTestId(testIds.termNote)], 8)
  const first = markLoc.first()
  const lineH =
    'evaluate' in first ? await first.evaluate((el) => parseFloat(getComputedStyle(el.parentElement ?? el).lineHeight) || 0) : 0
  const lineTop = lineH ? mark.y - (lineH - mark.height) / 2 : mark.y
  const y = Math.max(whole.y, lineH ? lineTop - 2 * lineH : mark.y - 8)
  // 開いた箱が画面の外へはみ出していた時は、その印を引き継ぐ（欄の全部 whole は画面より長くてよい）
  return inScroller(page, {
    x: whole.x,
    y,
    width: whole.width,
    height: note.y + note.height - y,
    ...(note.cut ? { cut: note.cut } : {}),
  })
}

export const CROPS: readonly Crop[] = [
  // ■1 トップの区切り: 種類ごとの区切りの所（S のトップの頭）
  {
    question: 1,
    id: 'sections',
    title: 'トップの区切り（スマホ）',
    shot: { id: 'top', size: 'S' },
    area: (page) => unionBox(page, [page.getByTestId(testIds.wordSection)]),
  },
  // ■2 カードの印: 同じ所（B・C は「〇〇省の発表から」を隠す。C は拾ったきっかけの短い言葉をどのカードにも出す）。C は区切りが
  // 画面より長くなるので、画面を縦に大きくして撮る
  {
    question: 2,
    id: 'cards',
    title: 'トップのカード（スマホ）',
    shot: { id: 'top', size: 'S' },
    viewport: { width: 390, height: 1200 },
    prepare: tagCards,
    area: (page) => unionBox(page, [page.getByTestId(testIds.wordSection)]),
  },
  // ■4 L の並べ方: 右のパネルを開いた PC の画面の全部
  {
    question: 4,
    id: 'layout',
    title: 'PC で1位の詳細を開いた所',
    shot: { id: 'detail-trend', size: 'L' },
    area: wholeScreen,
  },
  // ■5 事実の欄と AI の欄の見分け方: 欄の印（AI の知識で書いた2位の上）・いま世界では（1位）・AI の見方の枠の上（1位）
  {
    question: 5,
    id: 'basis',
    title: '欄の印（2位の「どういうもの？」。AI の知識で書いた欄）',
    shot: { id: 'detail-ai', size: 'S', part: 'top' },
    area: async (page) => topOf(await unionBox(page, [detailOf(page, scenes().aiKnowledge)]), 460, VIEWPORTS.S),
  },
  {
    question: 5,
    id: 'now',
    title: 'いま世界では（1位。出典つきの文と AI の知識の文）',
    shot: { id: 'detail-trend', size: 'S', part: 'now' },
    area: fieldArea(() => scenes().trend, 'now'),
  },
  {
    question: 5,
    id: 'view',
    title: 'AI の見方の枠の上（1位）',
    shot: { id: 'detail-trend', size: 'S', part: 'view' },
    fixedArea: true,
    area: fieldArea(() => scenes().trend, 'view', 560),
  },
  // ■6 利害の断りの位置: 見出しの所（B・C で見出しの下に足す）と、AI の見方の頭（C で消える）
  {
    question: 6,
    id: 'interest-head',
    title: '1位の見出しの所',
    shot: { id: 'detail-trend', size: 'S', part: 'top' },
    prepare: (page) => tagInterest(page, scenes().trend),
    area: (page) =>
      unionBox(page, [
        detailOf(page, scenes().trend).locator('.word-head'),
        detailOf(page, scenes().trend).locator('.word-one-line'),
      ]),
  },
  {
    question: 6,
    id: 'interest-view',
    title: '1位の AI の見方の頭',
    shot: { id: 'detail-trend', size: 'S', part: 'view' },
    letters: ['A', 'C'],
    fixedArea: true,
    area: fieldArea(() => scenes().trend, 'view', 360),
  },
  // ■7 本文の中の言葉の印と言葉の箱: 箱を開く印と開いた箱（5位の「なぜ大事？」）と、詳細へ進む印（5位の「いま世界では」）。B は詳細へ
  // 進む印だけを替えるので、箱を開く印だけが写る term-box では撮らない（A と同じ絵になる）。C は箱の中だけを替えるので term-word では撮らない
  {
    question: 7,
    id: 'term-box',
    title: '箱を開く印と、開いた言葉の箱（5位の「なぜ大事？」）',
    shot: { id: 'term-mark', size: 'S' },
    letters: ['A', 'C'],
    area: (page) => openedNoteArea(page, scenes().note, 'why'),
  },
  {
    question: 7,
    id: 'term-word',
    title: '詳細へ進む印（5位の「いま世界では」）',
    shot: { id: 'detail-note', size: 'S', part: 'now' },
    letters: ['A', 'B'],
    area: fieldArea(() => scenes().note, 'now'),
  },
  // ■9 出どころの並び（1位）。欄の全部（拾ったきっかけ〜説明の裏付けの出典の書き方まで）がシートの見えている所に入るよう、画面を縦に
  // 大きくして撮る
  {
    question: 9,
    id: 'origins',
    title: '出どころ（1位）',
    shot: { id: 'detail-trend', size: 'S', part: 'origins' },
    viewport: { width: 390, height: 1800 },
    area: fieldArea(() => scenes().trend, 'origins'),
  },
  // ■10 時点の置き場: 見出しの横（4位。スマホでは読みが長くて時点が次の行に落ちるので、PC の右のパネルでも撮る）と、つながる言葉の
  // 行の後ろ（5位）
  {
    question: 10,
    id: 'asof-head',
    title: '見出しの横の時点（4位。スマホ）',
    shot: { id: 'detail-staple', size: 'S', part: 'top' },
    letters: ['A', 'B'],
    area: (page) =>
      unionBox(page, [
        detailOf(page, scenes().staple).locator('.word-head'),
        detailOf(page, scenes().staple).locator('.word-one-line'),
      ]),
  },
  {
    question: 10,
    id: 'asof-head-pc',
    title: '見出しの横の時点（4位。PC の右のパネル）',
    shot: { id: 'detail-staple', size: 'L' },
    letters: ['A', 'B'],
    area: (page) =>
      unionBox(page, [
        detailOf(page, scenes().staple).locator('.word-head'),
        detailOf(page, scenes().staple).locator('.word-one-line'),
      ]),
  },
  {
    question: 10,
    id: 'asof-related',
    title: 'つながる言葉の行の後ろの時点（5位の3つ目の行）',
    shot: { id: 'detail-note', size: 'S', part: 'related' },
    letters: ['A', 'C'],
    area: fieldArea(() => scenes().note, 'related'),
  },
  // ■11 「知ってる」: つながる言葉の行の［知ってる］（1位）。B は行が短くなるので、案ごとに欄の箱で切る（次の欄を写さない）
  {
    question: 11,
    id: 'known-related',
    title: 'つながる言葉の行（1位）',
    shot: { id: 'detail-trend', size: 'S', part: 'related' },
    area: fieldArea(() => scenes().trend, 'related'),
  },
  // ■13 追いつき: 追いつきの画面（スマホ）。2つの版の行と下の添え書きまで入るよう、画面を縦に大きくして撮る
  {
    question: 13,
    id: 'catch-up',
    title: '追いつきの画面（スマホ）',
    shot: { id: 'catch-up', size: 'S', part: 'page' },
    viewport: { width: 390, height: 1800 },
    area: (page) => unionBox(page, [page.getByTestId(testIds.catchUpPage)]),
  },
  // ■14 版の一覧の行: 360px の版の一覧（頭の版の語に 40字の語）。12版の行の全部が入るよう、画面を縦に大きくして撮る
  {
    question: 14,
    id: 'editions',
    title: '版の一覧の行（360px）',
    shot: { id: 'editions', size: 'XS', part: 'long' },
    viewport: { width: 360, height: 1400 },
    area: (page) => unionBox(page, [page.getByTestId(testIds.editionsRow)]),
  },
  // ■15 Claude との連携: 設定の「Claude との連携」の区切り（区切りの全部が入るよう、画面を縦に大きくして撮る）
  {
    question: 15,
    id: 'claude',
    title: '設定の「Claude との連携」（スマホ）',
    shot: { id: 'settings', size: 'S', part: 'claude' },
    viewport: { width: 390, height: 1600 },
    area: (page) => unionBox(page, [page.getByTestId('claude-settings')]),
  },
]

/** 切り抜いた絵のファイルの名前（拡張子なし。letter は案の A・B・C） */
export const cropName = (c: Pick<Crop, 'question' | 'id'>, letter: string, appearance: Appearance) =>
  `q${c.question}-${c.id}-${letter}-${appearance}`

/** 切り抜きの状態を作る撮る物 */
export function shotOf(c: Crop): Shot {
  const s = SHOTS.find((x) => x.id === c.shot.id && x.size === c.shot.size && x.part === c.shot.part)
  if (!s) throw new Error(`撮る物 ${c.shot.id} ${c.shot.size} ${c.shot.part ?? ''} がありません`)
  return s
}

/** e2e/samples/variants.json の中身のうち、撮る案を決めるのに使う所 */
export interface VariantsLike {
  questions: Record<
    string,
    { appearances: readonly Appearance[]; options: readonly { letter: string; id: string; label: string }[] }
  >
  options: Record<string, { appearances: readonly Appearance[] }>
}

/** 切り抜きを撮る外観（省くと、その問いの外観） */
export const cropAppearancesOf = (c: Crop, variants: VariantsLike): readonly Appearance[] =>
  c.appearances ?? variants.questions[String(c.question)].appearances

/** その外観で撮る案（撮る案の字で絞り、その外観を変えない案は撮らない。「今」は撮る） */
export function cropOptionsOf(c: Crop, variants: VariantsLike, appearance: Appearance) {
  return variants.questions[String(c.question)].options.filter(
    (o) =>
      (!c.letters || c.letters.includes(o.letter)) &&
      (o.id === 'now' || (variants.options[o.id]?.appearances ?? []).includes(appearance)),
  )
}

/**
 * 1回の撮影で撮る絵の名前のすべて（画面 × 3つの外観と、切り抜き）。samples.spec.ts が見本の置き場の expected.json に書き、
 * scripts/sample-sheet.mjs はこれに無い絵（前に撮って残った控え）を見本のページに出さない
 */
export function pictureNames(variants: VariantsLike): string[] {
  return [
    ...SHOTS.flatMap((s) => APPEARANCES.map((a) => shotName(s, a))),
    ...CROPS.flatMap((c) =>
      cropAppearancesOf(c, variants).flatMap((a) => cropOptionsOf(c, variants, a).map((o) => cropName(c, o.letter, a))),
    ),
  ]
}
