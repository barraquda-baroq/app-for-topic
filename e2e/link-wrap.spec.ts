// 外へのリンクの印（↗）・道しるべのホスト名・出典の表示の文の閉じ括弧の折り返し（W3e。docs/WORDS-LOOKS.md の「見本に写っているが、
// こちらで直す所」）。作り物の版（既定の5語と、extras の longWord（題 200字・URL 2,000字の出典））を決めた時刻で入れ、トップの「また話題に」
// （前の言葉を出せない行の言葉の箱も開く）と、各語の詳細の出どころで見る:
// - どの外へのリンク（.out-link）も、アイコンの箱の上下が、リンクの最後の字（Range で取る）と同じ行にあり、その字のすぐ右にある
// - 道しるべのホスト名（.origin-host）の左と上の端が、リンクの最後の行の右（アイコンのすぐ後ろ）か、次の行の頭にある。次の行の頭なのは、
//   最後の行の残りの幅に入らない時だけ
// - 出典の表示の文（.word-credit）の各行の頭の字が、閉じ括弧・句読点でない（Range の各字の矩形で、前の字と上の端が行の高さの半分より
//   違う字を行の頭とみる）。選んで写した字は creditText のまま
// 幅を1つに決めると折れる所がたまたま良い所に来るので、見る所の箱（出どころ・「また話題に」）の最大の幅を 1px ずつ狭めて、どの所で折れても
// 崩れない事を見る（ページの幅と CSS の幅の区分はそのまま）。S（360・390px。指の端末）と L（1400px。右のパネル）で流す。
// 設定の「Claude との連携」のリンク（ボタンの形。アイコンが字の前で、折り返さない）も 360px で見る。
// 指の端末（S・M）では、道しるべのリンクの押せる所も見る（elementFromPoint。boundingBox では、行ごとの箱が隣の記事の箱と重なって、
// 押すと隣の記事が開く崩れを拾わないため）: 各行の切れの3つの x で、上下に続けて自分に当たる高さが 34px 以上、字の箱の中はどこも自分。
// 見る所の中のどのリンク・ボタンも、箱の上下左右の縁の近くと真ん中が自分に当たる（隣に取られない）。続く道しるべどうしの字の間は、
// 1つの記事の中の行どうしの字の間より目に見えて広い（折れた記事が続いても、どこからが次の記事か分かる）。
// リンクの字と読み上げの名前は、テストの側で作った字（社名「題」・決まったラベル・出典の社「題」）と同じで、見えない字を含まない。
// 行の頭に来てはいけない字は、アプリの決め（src/ui/lineBreak.ts の LINE_HEAD_AVOID）とは別に、ここで書く（同じ物で見ると、決めの抜けを
// 見落とすため）。最後の字は Intl.Segmenter で取る（アプリは字の種類で見る。src/ui/lineBreak.ts）。
// 守りの分け持ち: 終わりの書記素（複数の UTF-16 の字で1字になる絵文字・結合文字）と、終わりの閉じ括弧をその前の1字とまとめる所は、
// 単体（src/ui/lineBreak.test.ts・src/features/topic/OriginLinks.test.tsx）で守る。作り物の版のリンクの字には、その形（ZWJ の絵文字で
// 終わる題・英数字だけの長い題で「」」で終わる物）が無いので、ここでは落ちない
import { expect, test, type Locator, type Page } from '@playwright/test'
import { creditText } from '../src/domain/credit'
import { guideLinkUrl, triggerLinkUrl } from '../src/domain/guideLinks'
import { repairWord, type ShownWord } from '../src/domain/repair'
import { searchLinks } from '../src/domain/searchLinks'
import { FAKE_AGAIN_LEDGER, makeFakeMonth, type FakeMonth } from '../src/test/fixtures/fakeEditions'
import { FAKE_OUTLETS } from '../src/test/fixtures/fakeOutlets'
import { cardOf, collectDiagnosticsOnFailure, openTop } from './helpers'

collectDiagnosticsOnFailure()

/** 行の頭に来てはいけない字（閉じ括弧・句読点）。正規表現の字の組 */
const NOT_AT_LINE_HEAD = '[)\\]}）〕］｝〉》」』】、。，．,.・：；:;！？!?]'
/** 道しるべのホスト名の左の余白（topic.css の .origin-host の margin-left = --sp-2） */
const HOST_GAP = 8
/** 見る所の箱を狭める幅（0〜47px を 1px ずつ） */
const STEPS = Array.from({ length: 48 }, (_, i) => i)
/**
 * L の右のパネルと M で狭める幅（0〜160px を 4px ずつ。行が長いので、0〜47px の間には出典の URL の後ろで折れる所が来ないため）
 */
const WIDE_STEPS = Array.from({ length: 41 }, (_, i) => i * 4)
/** 押せる所を測る時に狭める幅（測る点が多いので、間を空ける） */
const HIT_STEPS = [0, 8, 16, 24, 32, 40]
/** 指で押せる所の最小（src/styles.css の --tap。docs/SPEC.md の 14.5） */
const TAP = 34
/**
 * 指の端末で、続く道しるべどうしの字の間が、1つの記事の中の行どうしの字の間より広い分の最小（今の形は、行の箱の上下の余白 5.8px ×2 と
 * 一覧の gap 2px で 13.6px 広い。余白が無いと 2px で、折れた記事が続くと一続きの段落に見える）
 */
const APART = 8
/** 新しい窓で開く事の読み上げ（src/features/topic/wordTexts.ts の OUT_LINK_TEXTS.newWindow） */
const NEW_WINDOW = '（新しい窓で開きます）'
/** 探すリンクの字（src/domain/searchLinks.ts。決まったラベル） */
const SEARCH_LABELS = ['Yahoo!ニュースで探す', 'Google ニュースで探す']
/** 拾ったきっかけのリンクの字（src/features/topic/wordTexts.ts の TRIGGER_LINK_TEXTS） */
const TRIGGER_LABELS: Record<string, string> = { trends: '急上昇の一覧', notice: '発表のページ' }
/** 見えない字（リンクの字・読み上げの名前に足していない事を見る）: 語をつなぐ字・幅の無い空白・ZWNJ・ZWJ・BOM・ソフトハイフン */
const INVISIBLE = /[\u2060\u200b\u200c\u200d\ufeff\u00ad]/
/** 記事への道しるべ・出典のリンクの字（社名「題」） */
const quoted = (outlet: string, title: string): string => `${outlet}「${title}」`
/** 正規表現の中で字のままにする */
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

interface WrapArgs {
  steps: number[]
  avoid: string
  hostGap: number
}

interface WrapResult {
  links: number
  hosts: number
  hostsSameLine: number
  hostsNextLine: number
  credits: number
  lineHeads: number
  problems: string[]
}

/**
 * ページの中で、root の最大の幅を steps の分ずつ狭めながら、外へのリンクのアイコン・道しるべのホスト名・出典の文の行の頭を測る
 * （終わったら幅を戻す）。崩れは problems に（測った数も返す）
 */
function wrapCheck(root: Element, { steps, avoid, hostGap }: WrapArgs): WrapResult {
  const seg = new Intl.Segmenter('ja', { granularity: 'grapheme' })
  const avoidRe = new RegExp(`^${avoid}`, 'u')
  const box = root as HTMLElement
  const before = box.style.maxWidth
  const width = box.getBoundingClientRect().width
  const out: WrapResult = { links: 0, hosts: 0, hostsSameLine: 0, hostsNextLine: 0, credits: 0, lineHeads: 0, problems: [] }
  const texts = (el: Element): Text[] => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    const list: Text[] = []
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if ((n as Text).data.length) list.push(n as Text)
    return list
  }
  const rectOf = (n: Text, from: number, to: number): DOMRect => {
    const r = document.createRange()
    r.setStart(n, from)
    r.setEnd(n, to)
    return r.getBoundingClientRect()
  }
  const fmt = (r: DOMRect) => `(${Math.round(r.left)},${Math.round(r.top)})-(${Math.round(r.right)},${Math.round(r.bottom)})`
  /** リンクの最後の字（書記素）の矩形とアイコンの矩形 */
  const endOf = (a: Element) => {
    const icon = a.querySelector('svg')
    const last = texts(a).at(-1)
    if (!icon || !last) return null
    const g = [...seg.segment(last.data)].at(-1)!
    return { g: g.segment, ch: rectOf(last, g.index, last.data.length), ic: icon.getBoundingClientRect() }
  }
  for (const d of steps) {
    box.style.maxWidth = `${width - d}px`
    for (const a of root.querySelectorAll('a.out-link')) {
      if (!a.getClientRects().length) continue
      const end = endOf(a)
      if (!end) {
        out.problems.push(`-${d}px アイコンか字の無いリンク「${a.textContent}」`)
        continue
      }
      const { g, ch, ic } = end
      const mid = (ic.top + ic.bottom) / 2
      out.links++
      if (mid < ch.top || mid > ch.bottom || ic.left < ch.right - 1 || ic.left - ch.right > 6)
        out.problems.push(`-${d}px リンク「…${a.textContent!.slice(-12)}」: アイコン ${fmt(ic)}・最後の字「${g}」 ${fmt(ch)}`)
    }
    for (const host of root.querySelectorAll('.origin-host')) {
      const row = host.closest('.origin-article')!
      const a = row.querySelector('a.out-link')
      const end = a ? endOf(a) : null
      // ホスト名は字の矩形で測る（要素の矩形は、ブロックにされると行の幅いっぱいになり、入るかどうかを見誤るため）
      const words = document.createRange()
      words.selectNodeContents(host)
      const hrs = [...words.getClientRects()].filter((r) => r.width > 0)
      const hr = hrs[0]
      if (!end || !hr) {
        out.problems.push(`-${d}px ホスト名の行にリンクが無い「${row.textContent}」`)
        continue
      }
      const { ch, ic } = end
      const line = (row.closest('li') ?? row.parentElement!).getBoundingClientRect()
      const hmid = (hr.top + hr.bottom) / 2
      out.hosts++
      const same = hmid >= ch.top && hmid <= ch.bottom && hr.left >= ic.right - 0.5 && hr.left - ic.right <= hostGap + 1
      const next = hr.top >= ch.bottom - 2 && hr.top - ch.bottom <= ch.height && hr.left - line.left <= hostGap + 1
      // 次の行の頭は、最後の行の残りの幅に入らない時だけ（ホスト名が1行に収まる時）
      const fits = hrs.length === 1 && line.right - ic.right >= hostGap + words.getBoundingClientRect().width + 0.5
      if (same) out.hostsSameLine++
      if (next) out.hostsNextLine++
      if (!same && !(next && !fits))
        out.problems.push(
          `-${d}px ホスト名「${host.textContent}」 ${fmt(hr)}: リンクの最後の字 ${fmt(ch)}・アイコン ${fmt(ic)}・行 ${fmt(line)}`,
        )
    }
    for (const c of root.querySelectorAll('.word-credit')) {
      out.credits++
      const half = parseFloat(getComputedStyle(c).lineHeight) / 2
      let prev: number | null = null
      let tail = ''
      for (const n of texts(c))
        for (const s of seg.segment(n.data)) {
          const r = rectOf(n, s.index, s.index + s.segment.length)
          if (!r.width && !r.height) continue
          if (prev !== null && Math.abs(r.top - prev) > half) {
            out.lineHeads++
            if (avoidRe.test(s.segment))
              out.problems.push(`-${d}px 出典の文の行の頭が「${s.segment}」（前の行の終わり「…${tail}」）`)
          }
          prev = r.top
          tail = (tail + s.segment).slice(-12)
        }
    }
  }
  box.style.maxWidth = before
  return out
}

interface HitArgs {
  steps: number[]
  /** 道しるべのリンクの押せる所の最小の高さ（null なら測らない。L のマウスの画面） */
  tap: number | null
  /** 続く道しるべどうしの字の間が、1つの記事の中の行どうしの字の間より広い分の最小（tap がある時だけ見る） */
  apart: number
}

interface HitResult {
  /** 測った道しるべのリンクの行の切れの数 */
  pieces: number
  /** 道しるべのリンクが自分に当たる高さのいちばん低い物 */
  minHeight: number
  /** 縁を見たリンク・ボタンの数 */
  targets: number
  /** 字の間を見た、続く道しるべの対の数 */
  pairs: number
  problems: string[]
}

/**
 * ページの中で、root の最大の幅を steps の分ずつ狭めながら、押せる所を elementFromPoint で測る（終わったら幅を戻す）:
 * - 道しるべのリンク（tap がある時）: 各行の切れの3つの x で、上下に続けて自分に当たる高さが tap 以上（測る刻み 0.25px の分を許す）。
 *   字の箱の中は、どこも自分に当たる
 * - 同じ一覧の続く道しるべ（tap がある時）: 前の記事の字の下の端から次の記事の字の上の端までが、1つの記事の中の行どうしの字の間
 *   （行の高さ − 字の箱の高さ）より apart 以上広い（折れた記事が続いても、どこからが次の記事か分かる）
 * - root の中のどのリンク・ボタンも、箱の上下左右の縁から 1px 内側の真ん中と、箱の真ん中が自分に当たる（隣に取られない）
 */
function hitCheck(root: Element, { steps, tap, apart }: HitArgs): HitResult {
  const STEP = 0.25
  const box = root as HTMLElement
  const before = box.style.maxWidth
  const width = box.getBoundingClientRect().width
  const out: HitResult = { pieces: 0, minHeight: Infinity, targets: 0, pairs: 0, problems: [] }
  const owner = (x: number, y: number): Element | null => document.elementFromPoint(x, y)?.closest('a, button') ?? null
  const nameOf = (el: Element | null): string => (el ? `「${(el.textContent ?? '').trim().slice(0, 16)}」` : '（無し）')
  const at = (x: number, y: number): string => `(${Math.round(x)},${Math.round(y)})`
  /** 落ちた時に何が上にあったかを書く（CI だけで落ちた時に、ログから元を辿れるように） */
  const boxOf = (r: DOMRect): string => `${r.left.toFixed(1)},${r.top.toFixed(1)} ${r.width.toFixed(1)}×${r.height.toFixed(1)}`
  const topAt = (x: number, y: number): string => {
    const e = document.elementFromPoint(x, y)
    if (!e) return '無し（画面の外）'
    const cls = typeof e.className === 'string' && e.className ? `.${e.className.trim().split(/\s+/).join('.')}` : ''
    return `${e.tagName.toLowerCase()}${cls}「${(e.textContent ?? '').trim().slice(0, 12)}」 ${boxOf(e.getBoundingClientRect())}`
  }
  /** 行の中の字（テキストのノード）の矩形 */
  const textRects = (el: Element): DOMRect[] => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    const list: DOMRect[] = []
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const r = document.createRange()
      r.selectNodeContents(n)
      list.push(...[...r.getClientRects()].filter((x) => x.width > 0))
    }
    return list
  }
  for (const d of steps) {
    box.style.maxWidth = `${width - d}px`
    if (tap !== null) {
      const rows = [...root.querySelectorAll('[data-testid="word-article"]')].filter((r) => r.querySelector('a.out-link'))
      for (let i = 1; i < rows.length; i++) {
        const [prev, next] = [rows[i - 1], rows[i]]
        if (prev.closest('ul') !== next.closest('ul')) continue
        const piece = prev.querySelector('a.out-link')!.getClientRects()[0]
        const inner = parseFloat(getComputedStyle(prev).lineHeight) - piece.height
        const gap = Math.min(...textRects(next).map((r) => r.top)) - Math.max(...textRects(prev).map((r) => r.bottom))
        out.pairs++
        if (gap < inner + apart)
          out.problems.push(
            `-${d}px 道しるべ${nameOf(prev)}と${nameOf(next)}の字の間 ${gap.toFixed(1)}px（記事の中の行の字の間 ${inner.toFixed(1)}px）`,
          )
      }
    }
    if (tap !== null)
      for (const a of root.querySelectorAll('[data-testid="word-article"] a.out-link')) {
        a.closest('[data-testid="word-article"]')!.scrollIntoView({ block: 'center' })
        for (const r of a.getClientRects()) {
          if (r.width < 4 || r.height < 4) continue
          out.pieces++
          const mid = (r.top + r.bottom) / 2
          for (const x of [r.left + 2, (r.left + r.right) / 2, r.right - 2]) {
            const o = owner(x, mid)
            if (o !== a) {
              out.problems.push(`-${d}px 道しるべ${nameOf(a)}の字の真ん中 ${at(x, mid)} が ${nameOf(o)} に当たる`)
              continue
            }
            let up = mid
            while (mid - up < 600 && owner(x, up - STEP) === a) up -= STEP
            let down = mid
            while (down - mid < 600 && owner(x, down + STEP) === a) down += STEP
            const height = down - up + STEP
            out.minHeight = Math.min(out.minHeight, height)
            if (height < tap - STEP * 2)
              out.problems.push(
                `-${d}px 道しるべ${nameOf(a)}の x=${Math.round(x)} で自分に当たる高さ ${height}px（${nameOf(owner(x, up - STEP))} が上、${nameOf(owner(x, down + STEP))} が下）`,
              )
            for (let y = r.top + 0.5; y < r.bottom; y += 1) {
              const p = owner(x, y)
              if (p === a) continue
              out.problems.push(`-${d}px 道しるべ${nameOf(a)}の字の箱の中 ${at(x, y)} が ${nameOf(p)} に当たる`)
              break
            }
          }
        }
      }
    for (const el of root.querySelectorAll('a, button')) {
      const rects = [...el.getClientRects()].filter((r) => r.width >= 3 && r.height >= 3)
      if (!rects.length) continue
      el.scrollIntoView({ block: 'center' })
      out.targets++
      for (const r of el.getClientRects()) {
        if (r.width < 3 || r.height < 3) continue
        const cx = (r.left + r.right) / 2
        const cy = (r.top + r.bottom) / 2
        for (const [x, y, where] of [
          [cx, r.top + 1, '上の縁'],
          [cx, r.bottom - 1, '下の縁'],
          [r.left + 1, cy, '左の縁'],
          [r.right - 1, cy, '右の縁'],
          [cx, cy, '真ん中'],
        ] as const) {
          const o = owner(x, y)
          if (o !== el)
            out.problems.push(
              `-${d}px ${el.tagName.toLowerCase()}${nameOf(el)} の${where} ${at(x, y)} が ${nameOf(o)} に当たる` +
                `（箱 ${boxOf(r)}・その点の一番上 ${topAt(x, y)}）`,
            )
        }
      }
    }
  }
  box.style.maxWidth = before
  return out
}

/** 折り返しと押せる所を測った数 */
type Checked = WrapResult & Pick<HitResult, 'pieces' | 'pairs'>

/** root の中で折り返しと押せる所を見る（崩れが無い事）。測った数を返す */
async function noBadWraps(
  root: Locator,
  label: string,
  { steps = STEPS, touch }: { steps?: number[]; touch: boolean },
): Promise<Checked> {
  await root.evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished)))
  const r = await root.evaluate(wrapCheck, { steps, avoid: NOT_AT_LINE_HEAD, hostGap: HOST_GAP })
  expect(r.problems, `${label}: 折り返しの崩れ`).toEqual([])
  const hit = await root.evaluate(hitCheck, { steps: HIT_STEPS, tap: touch ? TAP : null, apart: APART })
  expect(hit.problems, `${label}: 押せる所の重なり`).toEqual([])
  expect(hit.targets, `${label}: 縁を見たリンク・ボタン`).toBeGreaterThan(0)
  if (touch && hit.pieces) expect(hit.minHeight, `${label}: 道しるべの押せる所`).toBeGreaterThanOrEqual(TAP - 0.5)
  return { ...r, pieces: hit.pieces, pairs: hit.pairs }
}

/** 作り物の版（既定の5語と longWord）を入れてトップを開く */
async function openWords(page: Page, width: number, height: number): Promise<{ month: FakeMonth; ids: string[] }> {
  await page.setViewportSize({ width, height })
  const { editions } = await openTop(page, '/', { editions: { extras: ['longWord'] } })
  if (!editions) throw new Error('作り物の版を入れていません')
  const month = makeFakeMonth(editions)
  const newest = month.editions[month.editions.length - 1]
  return { month, ids: [...newest.edition.order, month.scenes.extras!.longWord!] }
}

/** その言葉の写し（テストの側で、記録から作る） */
function shownOf(month: FakeMonth, id: string): ShownWord {
  const raw = month.editions.flatMap((e) => e.topics).find((t) => t.id === id)
  const r = repairWord(raw, { outlets: FAKE_OUTLETS })
  if (r.kind !== 'ok') throw new Error(`作り物の言葉 ${id} を写しにできません`)
  return r.value
}

/** その言葉の出典の表示の文 */
function creditsOf(month: FakeMonth, id: string): string[] {
  return shownOf(month, id)
    .sources.map((s) => creditText(s, FAKE_OUTLETS))
    .filter((t): t is string => t !== null)
}

/** その言葉の詳細の出どころの外へのリンクの字（出る順。きっかけ → 道しるべ → 探す → 出典） */
function detailLinkTexts(month: FakeMonth, id: string): string[] {
  const w = shownOf(month, id)
  const out: string[] = []
  const kind = w.trigger?.kind
  if (kind && TRIGGER_LABELS[kind] && triggerLinkUrl(w.trigger, FAKE_OUTLETS)) out.push(TRIGGER_LABELS[kind])
  for (const a of w.articles) if (guideLinkUrl(a.url)) out.push(quoted(a.outletName, a.title))
  if (searchLinks(w.searchQuery || w.word).length) out.push(...SEARCH_LABELS)
  for (const s of w.sources) if (s.link) out.push(quoted(s.outlet, s.title))
  return out
}

/** 外へのリンクの字（textContent）がテストの側で作った字のままで、読み上げの名前がその後ろに「（新しい窓で開きます）」 */
async function linksAre(links: Locator, want: string[], label: string): Promise<void> {
  for (const w of want) expect(w, `${label}: 作った字`).not.toMatch(INVISIBLE)
  expect(await links.evaluateAll((els) => els.map((e) => e.textContent)), `${label}: リンクの字`).toEqual(want)
  for (const [i, w] of want.entries())
    await expect(links.nth(i), `${label}: 読み上げの名前`).toHaveAccessibleName(
      new RegExp(`^${escapeRe(w)}\\s?${escapeRe(NEW_WINDOW)}$`),
    )
}

/** トップの「また話題に」（前の言葉を出せない行の言葉の箱を開いて）の折り返し・押せる所・リンクの字 */
async function againWraps(page: Page, month: FakeMonth, label: string, touch: boolean) {
  const again = page.getByTestId('again-list')
  await again.scrollIntoViewIfNeeded()
  await again.getByRole('button', { name: FAKE_AGAIN_LEDGER.term }).click()
  await expect(again.getByTestId('term-note')).toBeVisible()
  const r = await noBadWraps(again, `${label} また話題に`, { touch })
  // 道しるべ2件（ホスト名つき）・言葉の箱の探すリンク2つ。作り物の道しるべは、どちらも題の後ろの同じ行にホスト名が入る幅がある
  expect(r.links).toBeGreaterThanOrEqual(4 * STEPS.length)
  expect(r.hosts).toBe(2 * STEPS.length)
  expect(r.hostsSameLine).toBeGreaterThan(0)
  const newest = month.editions[month.editions.length - 1].edition
  const articles = newest.again.flatMap((e) => e.articles).filter((a) => guideLinkUrl(a.url))
  await linksAre(
    again.locator('[data-testid="word-article"] a.out-link'),
    articles.map((a) => quoted(a.outletName, a.title)),
    `${label} また話題に の道しるべ`,
  )
  await linksAre(again.getByTestId('term-note').locator('a.out-link'), SEARCH_LABELS, `${label} また話題に の言葉の箱`)
}

/** 開いた詳細の出どころの折り返し・押せる所・リンクの字と読み上げの名前・出典の文の字 */
async function detailWraps(
  page: Page,
  month: FakeMonth,
  id: string,
  label: string,
  { touch, steps }: { touch: boolean; steps?: number[] },
): Promise<Checked> {
  const detail = page.getByTestId('word-detail')
  await expect(detail).toHaveAttribute('data-word-id', id)
  const origins = detail.locator('.word-origins')
  await origins.scrollIntoViewIfNeeded()
  const r = await noBadWraps(origins, `${label} ${id} の出どころ`, { touch, steps })
  // リンクの字と読み上げの名前は、見える字（テストの側で作った字）の後ろに「（新しい窓で開きます）」（今のまま）
  await linksAre(origins.locator('a.out-link'), detailLinkTexts(month, id), `${label} ${id} の出どころのリンク`)
  // 出典の文: 字は creditText のまま（見えない字を足さない）。選んで写した字も同じ
  const want = creditsOf(month, id)
  const credits = origins.getByTestId('word-credit')
  await expect(credits).toHaveText(want)
  const selected = await credits.evaluateAll((els) =>
    els.map((e) => {
      const sel = window.getSelection()!
      sel.selectAllChildren(e)
      const t = sel.toString()
      sel.removeAllRanges()
      return t
    }),
  )
  expect(selected).toEqual(want)
  return r
}

/** 指の端末（S・M）の幅で、「また話題に」と、既定の5語・上限いっぱいの言葉の詳細の出どころを見る */
async function touchWraps(page: Page, width: number, height: number, steps = STEPS) {
  const label = `${width}px`
  const { month, ids } = await openWords(page, width, height)
  await againWraps(page, month, label, true)
  let credits = 0
  let lineHeads = 0
  let hostsSameLine = 0
  let hostsNextLine = 0
  let pieces = 0
  let pairs = 0
  for (const id of ids) {
    expect(await page.evaluate((w) => window.__ts.openTopic(w), id)).toBe(true)
    const r = await detailWraps(page, month, id, label, { touch: true, steps })
    credits += r.credits
    lineHeads += r.lineHeads
    hostsSameLine += r.hostsSameLine
    hostsNextLine += r.hostsNextLine
    pieces += r.pieces
    pairs += r.pairs
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
  }
  // 出典の文を見た（上限いっぱいの言葉の 2,000字の URL は何行にも折れる）。ホスト名が同じ行に入る所も、次の行の頭に来る所も通った。
  // 道しるべの押せる所と、続く道しるべどうしの字の間も測った
  expect(pieces).toBeGreaterThan(0)
  expect(pairs).toBeGreaterThan(0)
  expect(credits).toBeGreaterThan(0)
  expect(lineHeads).toBeGreaterThan(100)
  expect(hostsSameLine).toBeGreaterThan(0)
  expect(hostsNextLine).toBeGreaterThan(0)
}

test.describe('外へのリンクの印・ホスト名・出典の閉じ括弧の折り返し（S）', { tag: ['@s'] }, () => {
  for (const [width, height] of [
    [360, 780],
    [390, 844],
  ]) {
    test(`${width}px: 「また話題に」と、既定の5語・上限いっぱいの言葉の詳細の出どころで、印・ホスト名・閉じ括弧だけが次の行に落ちず、押せる所が隣と重ならない`, async ({
      page,
    }) => {
      test.setTimeout(240_000)
      await touchWraps(page, width, height)
    })
  }

  test('360px: 設定の「Claude との連携」のリンク（ボタンの形）は、アイコンと字が1行に並ぶ', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await openTop(page, '/settings', { editions: null, expect: { testId: 'claude-settings' } })
    for (const id of ['claude-guide', 'claude-connector-doc-link']) {
      const link = page.getByTestId(id)
      await link.scrollIntoViewIfNeeded()
      const m = await link.evaluate((a) => {
        const icon = a.querySelector('svg')!.getBoundingClientRect()
        const text = [...a.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())!
        const r = document.createRange()
        r.selectNodeContents(text)
        const rects = [...r.getClientRects()]
        const t = r.getBoundingClientRect()
        return {
          lines: new Set(rects.map((x) => Math.round(x.top))).size,
          iconMid: (icon.top + icon.bottom) / 2,
          t,
          iconRight: icon.right,
        }
      })
      expect(m.lines, `${id} の字は1行`).toBe(1)
      expect(m.iconMid, `${id} のアイコンは字と同じ行`).toBeGreaterThanOrEqual(m.t.top)
      expect(m.iconMid, `${id} のアイコンは字と同じ行`).toBeLessThanOrEqual(m.t.bottom)
      expect(m.iconRight, `${id} のアイコンは字の前`).toBeLessThanOrEqual(m.t.left)
    }
  })
})

test.describe('外へのリンクの印・ホスト名・出典の閉じ括弧の折り返し（M）', { tag: ['@m'] }, () => {
  test('768px: 「また話題に」と、既定の5語・上限いっぱいの言葉の詳細の出どころで、印・ホスト名・閉じ括弧だけが次の行に落ちず、押せる所が隣と重ならない', async ({
    page,
  }) => {
    test.setTimeout(240_000)
    await touchWraps(page, 768, 1024, WIDE_STEPS)
  })
})

test.describe('外へのリンクの印・ホスト名・出典の閉じ括弧の折り返し（L）', { tag: ['@pc'] }, () => {
  test('1400px: 「また話題に」と、右のパネルの詳細（既定の5語・上限いっぱいの言葉）の出どころで、印・ホスト名・閉じ括弧だけが次の行に落ちない', async ({
    page,
  }) => {
    test.setTimeout(180_000)
    const { month, ids } = await openWords(page, 1400, 900)
    await againWraps(page, month, '1400px', false)
    let hostsSameLine = 0
    for (const id of ids) {
      await cardOf(page, id).locator('.word-card-open').click()
      await expect(page.getByTestId('word-detail')).toHaveAttribute('data-mode', 'panel')
      hostsSameLine += (await detailWraps(page, month, id, '1400px', { touch: false, steps: WIDE_STEPS })).hostsSameLine
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('word-detail')).toHaveCount(0)
    }
    expect(hostsSameLine).toBeGreaterThan(0)
  })
})
