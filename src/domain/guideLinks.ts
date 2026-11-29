// 記事への道しるべ（出どころ4つの (2)。作り直しの設計の 2.5・D32）と拾ったきっかけのリンクの決まり。記録の写し（src/domain/repair.ts の
// repairWord）の URL は受け取った文字のまま（'javascript:…' もそのまま出る）なので、画面の部品は href にする前に、必ずここを通す。
// 外れた物はリンクにせず、文だけ出す:
// - 記事への道しるべ（言葉の articles[].url・版の「また話題に」の again[].articles[].url）: guideLinkUrl
// - 拾ったきっかけ（trigger.url）: triggerLinkUrl（急上昇は道しるべの決まりに加えて急上昇の一覧のホスト、発表は出典と同じ社の決まったホスト）
// - 説明の裏付け（sources[].url）: 写しの link（src/domain/outlets.ts の sourceLinkUrl を通した物）
// 道しるべの決まりは、コネクタが記録を確かめる決まり（src/domain/validate.ts の isGuideUrl。https: だけ・利用者の名前やポートの無い URL・
// ホストに点があり、空のラベルと IP の数のホストを断る・500字まで）に、形のそろった URL の決まり（src/domain/outlets.ts の isPlainHttpsUrl。
// 空白・改行・制御文字・書式文字・逆斜線・空の利用者の名前 '@' を断る）を重ねた物。クリップは URL を受け取った文字のまま書くので、改行入りの
// URL 1つで偽の行を作らせない。コネクタも、表（guide_links）に入れる前に同じ決まりで落とし、題と社名を上限で切り、制御文字・書式文字を
// 外す（guideArticlesOf）。リンクの横にホスト名を小さく出し、社名を装ったリンクに気づけるようにする（guideHostOf）。
// 画面は新しい窓・rel="noopener noreferrer"・アイコン（ファビコン）と先読み（prefetch・preconnect・dns-prefetch）なし（作り直しの設計の 2.5）
import { RECORD_LIMITS } from './limits'
import { DEFAULT_OUTLETS, httpsHostOf, isPlainHttpsUrl, isTrendsPageUrl, sourceLinkUrl, type OutletDirectory } from './outlets'
import type { GuideArticle } from './types'
import { isGuideUrl } from './validate'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 道しるべの決まりに合う URL か（isGuideUrl と isPlainHttpsUrl の両方） */
const isGuideLink = (url: unknown): url is string => isGuideUrl(url) && isPlainHttpsUrl(url)

/** 道しるべの URL（決まりに合えば受け取った文字のまま、外れれば null で、リンクにせず文だけ出す） */
export function guideLinkUrl(url: unknown): string | null {
  return isGuideLink(url) ? url : null
}

/** リンクの横に小さく出すホスト名（決まりに合う URL だけ。合わなければ null） */
export function guideHostOf(url: unknown): string | null {
  return isGuideLink(url) ? httpsHostOf(url) : null
}

/** 字数（コードポイント）で切る（前後の空白を除いてから） */
function cut(s: string, max: number): string {
  const chars = Array.from(s.trim())
  return chars.length <= max ? chars.join('') : chars.slice(0, max).join('').trim()
}

/** 改行・続く空白を1つの空白にし、残る制御文字・書式文字（NUL・向きの印・ゼロ幅の文字など）を外す（配信の題に改行が入っていても、1行で出す） */
const oneLine = (s: string): string =>
  s
    .replace(/\s+/g, ' ')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()

/**
 * 配信の道しるべを、記録に入れる形にする（題 200字・社名 60字で切り、制御文字・書式文字を外す。URL が決まりに外れる物・題か社名の無い物は
 * 落とす・同じ URL は1つ・3件まで。作り直しの設計の 4.2 の guide_links）。コネクタが表に入れる時と、組み立て（src/domain/assemble.ts）の守りで同じ物を使う。
 * 落とした物・切った物の中身は返さない（道具の答え・誤りの文・ログに出さないため）
 */
export function guideArticlesOf(raw: unknown): GuideArticle[] {
  const L = RECORD_LIMITS.word
  const out: GuideArticle[] = []
  const seen = new Set<string>()
  if (!Array.isArray(raw)) return out
  for (const a of raw) {
    if (out.length >= L.articles) break
    if (!isObj(a) || typeof a.title !== 'string' || typeof a.outletName !== 'string') continue
    const url = guideLinkUrl(a.url)
    const title = cut(oneLine(a.title), L.articleTitle)
    const outletName = cut(oneLine(a.outletName), L.articleOutlet)
    if (url === null || !title || !outletName || seen.has(url)) continue
    seen.add(url)
    out.push({ title, outletName, url })
  }
  return out
}

/**
 * 拾ったきっかけのリンク（決まりに合えば受け取った文字のまま、外れれば null）:
 * - 急上昇（trends）: 道しるべの決まり（guideLinkUrl）に合い、ホストが急上昇の一覧のページのホスト（社の一覧の、出典の書き方が trends の
 *   社のホスト）の物だけ
 * - 発表（notice）: 出典と同じく、発表の社の決まったホストの物だけ（sourceLinkUrl に { outlet, url, via: null } を渡す）
 * - 定番（staple）・知らない種類・形の分からない値: null
 */
export function triggerLinkUrl(trigger: unknown, dir: OutletDirectory = DEFAULT_OUTLETS): string | null {
  if (!isObj(trigger)) return null
  if (trigger.kind === 'trends') {
    const url = guideLinkUrl(trigger.url)
    return url !== null && isTrendsPageUrl(url, dir) ? url : null
  }
  if (trigger.kind === 'notice')
    return typeof trigger.outlet === 'string' ? sourceLinkUrl({ outlet: trigger.outlet, url: trigger.url, via: null }, dir) : null
  return null
}
