// ［クリップ］の文（D10・docs/SPEC.md の 7.6・9.・作り直しの設計の 3.7）。詳細を開いた時に読んだ言葉と訂正の表示用の写し（repair の後）
// だけから作る（押した処理の中で待たずに navigator.clipboard.writeText を呼ぶため。iPhone の Safari は、待った後の書き込みを断る。7.6）。
// 入れる物の今の決め方 A（元の問N。別に伺わず ■ で見てもらう）: ことば・読み・版・一言で・どういうもの？・訂正（ある時）・出どころ（拾った
// きっかけ・記事の題とリンク・探すリンク・裏付けの出典の書き方）。なぜ大事？・いま世界では・AI の見方は入れない（前の答え「だから何？などは
// 入れない」に合わせる）。形（開発）:
//
//   {ことば}（{読み}）（{2026年11月時点}）
//   {2026年11月28日（土）}{12:00版}・{きょうの話題}
//
//   {一言で}
//
//   どういうもの？（{欄の印}）
//   {どういうもの？}
//
//   訂正: {1件目}
//
//   出どころ:
//   きっかけ: {拾ったきっかけの決まった文} {リンクにできる URL}
//   記事: {社名}「{題}」 {リンクにできる URL}
//   探す: {Yahoo!ニュースの検索} ／ {Google ニュースの検索}
//   裏付け: {出典の表示（URL を含む）か、社「題」 URL}
//
// - 訂正が無い時は訂正の段を書かない。読みの無い時は括弧を書かない。版・種類が分からない所は書かない
// - 説明の時点（D26。時期で変わる言葉の asOf 'YYYY-MM'）がある時は、頭の行の後ろに「（2026年11月時点）」（詳細の見出しの横と同じ
//   src/domain/fixedTexts.ts の asOfText。作り直しの設計の 3.7 の絵には無い。W3c でまとめ役が決めた。■）。無い・形の違う時は書かない
// - 拾ったきっかけ・記事への道しるべの URL は、画面のリンクと同じ決まり（src/domain/guideLinks.ts）に合う物だけ書く。記事の URL が
//   外れた時は、社名と題だけ書く。裏付けは出典の書き方のある社なら出典の表示の行、無ければ「社「題」」と https: の URL（段階3のまま）。
//   URL を受け取った文字のまま書くので、どの行も形のそろった https: の URL（src/domain/outlets.ts の isPlainHttpsUrl。改行・空白・制御
//   文字・書式文字を含まない）だけを書く（配信の URL 1つで、偽の「裏付け:」の行を作らせない。出典の表示の文も、URL の形がそろわなければ
//   作らない）
//   裏付けが無い時は「資料で確かめた所はありません。」
// - 本文の中の言葉の印は付けない（ふつうの文）。行の終わりは \n（最後の行の後には付けない）
// - どの行も1行にしてから並べる（改行になりうる字（制御文字・行の区切り・段落の区切り）は空白1つに、向きを変える書式の字は外す。flatLine）。
//   字の欄（ことば・読み・記事の題と社名・出典の題と著者・訂正の文）は入口（checkWord の plain・組み立ての cut・道しるべの oneLine）で
//   1行にしてあるので、ふつうは何も変わらない。写しの字の欄に改行が残っていても、偽の「裏付け:」などの行を作らせない重ねの守り
//   （W3c の点検で足した。開発）
// 何も記録しない（印・回数・時刻を残さない。7.6）。ここは文を作るだけ
import { creditText } from './credit'
import {
  asOfText,
  basisLabel,
  editionLongDateText,
  editionSlotText,
  FIXED_TEXTS,
  triggerText,
  WORD_FIELD_NAMES,
  wordKindLabel,
} from './fixedTexts'
import { guideLinkUrl, triggerLinkUrl } from './guideLinks'
import { parseEditionId } from './ids'
import { DEFAULT_OUTLETS, isPlainHttpsUrl, type OutletDirectory } from './outlets'
import { searchLinks } from './searchLinks'

/** クリップに使う言葉の欄（ShownWord の一部） */
export interface ClipWord {
  editionId: string
  kind: string
  word: string
  reading: string
  /** 説明の時点（'YYYY-MM'。時期で変わる言葉だけ。D26） */
  asOf: string | null
  oneLine: string
  what: string
  basis: { what: { by: string } }
  aiAsOf: string | null
  /** 拾ったきっかけの写し（知らない種類は null） */
  trigger: unknown
  articles: readonly { title: string; outletName: string; url: string }[]
  searchQuery: string
  sources: readonly {
    outlet: string
    title: string
    url: string
    via: string | null
    author?: string | null
    readAt?: string | null
  }[]
}

/**
 * 1行にする（改行になりうる字 = 制御文字（\n・\r・\t・垂直タブ・改ページ・U+0085 など）・U+2028・U+2029 の続きを空白1つに、文字の向きを
 * 変える書式の字（U+200E・U+200F・U+202A〜U+202E・U+2066〜U+2069）を外す。ゼロ幅の接続の字など、ほかの書式の字は残す）
 */
function flatLine(s: string): string {
  return s.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
}

/** 段の頭（「出どころ:」と、その中の行の頭） */
export const CLIP_HEADS = {
  sources: '出どころ:',
  trigger: 'きっかけ:',
  article: '記事:',
  search: '探す:',
  backing: '裏付け:',
} as const

/** 版の行（「2026年11月28日（土）12:00版・きょうの話題」。分からない所は書かない） */
export function clipEditionLine(word: Pick<ClipWord, 'editionId' | 'kind'>): string {
  const p = parseEditionId(word.editionId)
  const date = p ? editionLongDateText(p.date) : null
  const slot = p ? editionSlotText(p.slot) : null
  const head = date !== null && slot !== null ? `${date}${slot}` : null
  return [head, wordKindLabel(word.kind)].filter((s): s is string => s !== null).join('・')
}

/**
 * 頭の行（「〇〇税（まるまるぜい）」。読みの無い時は ことば だけ。説明の時点がある時は後ろに「（2026年11月時点）」。asOf を省いた時は
 * 時点を書かない）
 */
export function clipHeadLine(word: Pick<ClipWord, 'word' | 'reading'> & { asOf?: string | null }): string {
  const head = word.reading.trim() ? `${word.word}（${word.reading}）` : word.word
  const asOf = asOfText(word.asOf ?? null)
  return asOf ? `${head}（${asOf}）` : head
}

/** 出どころの段の行（拾ったきっかけ・記事・探す・裏付け） */
function sourceLines(word: ClipWord, dir: OutletDirectory): string[] {
  const H = CLIP_HEADS
  const lines: string[] = [H.sources]
  const trigger = triggerText(word.trigger)
  if (trigger !== null) {
    const link = triggerLinkUrl(word.trigger, dir)
    lines.push(`${H.trigger} ${trigger}${link ? ` ${link}` : ''}`)
  }
  for (const a of word.articles) {
    const link = guideLinkUrl(a.url)
    lines.push(`${H.article} ${a.outletName}「${a.title}」${link ? ` ${link}` : ''}`)
  }
  const search = searchLinks(word.searchQuery || word.word)
  if (search.length) lines.push(`${H.search} ${search.map((s) => s.url).join(' ／ ')}`)
  if (!word.sources.length) lines.push(`${H.backing} ${FIXED_TEXTS.noSources}`)
  for (const s of word.sources) {
    const credit = creditText(s, dir)
    const line =
      credit ?? `${s.outlet}「${s.title}」${s.via ? `（${s.via}で読んだ）` : ''}${isPlainHttpsUrl(s.url) ? ` ${s.url}` : ''}`
    lines.push(`${H.backing} ${line}`)
  }
  return lines
}

/**
 * クリップの文。corrections はその言葉の訂正の表示用の写し（足した順。src/domain/editionShow.ts の correctionsByTopic の順）。
 * 渡した順のまま並べる。dir は出典の書き方とリンクの決まりを引く社の一覧（作り物の版では作り物の一覧。既定はふだんの一覧）
 */
export function clipText(
  word: ClipWord,
  corrections: readonly { text: string }[] = [],
  dir: OutletDirectory = DEFAULT_OUTLETS,
): string {
  const blocks: string[][] = []
  const head = [clipHeadLine(word)]
  const edition = clipEditionLine(word)
  if (edition) head.push(edition)
  blocks.push(head)
  if (word.oneLine) blocks.push([word.oneLine])
  if (word.what) blocks.push([`${WORD_FIELD_NAMES.what}（${basisLabel(word.basis.what.by, word.aiAsOf)}）`, word.what])
  const fixes = corrections.map((c) => c.text).filter((t) => typeof t === 'string' && t !== '')
  if (fixes.length) blocks.push(fixes.map((t) => `${FIXED_TEXTS.correctionPrefix} ${t}`))
  blocks.push(sourceLines(word, dir))
  return blocks.map((b) => b.map(flatLine).join('\n')).join('\n\n')
}
