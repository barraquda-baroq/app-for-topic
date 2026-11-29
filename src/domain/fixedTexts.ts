// 決まった値の画面の言葉と、アプリが出す決まった文（docs/SPEC.md の 7.1 の「決まった値と決まった文」・作り直しの設計の 2.4）。
// 決まった文は記録に持たず、印（basis の by・NowPart の point・interest・trigger の種類など）で持つ。アプリがここの文を出す（揺れを無くす）。
// コネクタは、書く係の文の中にここの文があれば外す（src/domain/assemble.ts。FIXED_SENTENCES・AI_PREFIX_RE）。
// 知らない値（後の版で足した値）の扱いも決める（枠は版として出さない・作れなかった理由は「そのほか」・欄の印は AI の知識の側に倒す）。
// 段階2で足した日付の書き方（editionDateText・editionLongDateText・editionNameText・publishedAtText・sourceDateText）は、そのまま使う。
// 言葉の版（2026-11 の方針替え）で、段階2までの決まった文（特になし・主張を確かめられなかった・対立見解なし・当事者の見出し・共通の注記・
// AI のジャンルの注記）と、地域・ジャンル・結論・立場のラベル、経緯の日付の書き方、出どころの言葉（SOURCE_WORDS）は消した。
// 文の中に会社の名前は書かない（「この解説を書いた AI の作り手の会社」。名前の照らし合わせの一覧はコネクタの data。作り直しの設計の 5.3）
import { weekdayJaOf } from './dates'
import { isJstDateTime, isYm, isYmd } from './jst'
import {
  FIELD_VALUES,
  isOneOf,
  LEAN_VALUES,
  REASON_KIND_VALUES,
  SLOT_VALUES,
  WORD_KIND_VALUES,
  type Field,
  type Lean,
  type ReasonKind,
  type Slot,
  type WordKind,
} from './types'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

// ---------- 決まった値の画面の言葉 ----------

export const SLOT_LABELS: Readonly<Record<Slot, string>> = { '12': '12:00', '20': '20:00' }

/**
 * 作れなかった理由の言葉（作り直しの設計の 2.4。no-sources は「確かめの済んだ言葉が足りない」。reasonKind の値は替えない（ルールと
 * 確かめを替えないため））
 */
export const REASON_KIND_LABELS: Readonly<Record<ReasonKind, string>> = {
  quota: '使用量の上限',
  outage: '障害',
  timeout: '時間切れ',
  'no-sources': '確かめの済んだ言葉が足りない',
  other: 'そのほか',
}

/** 言葉の種類の短い言葉（詳細の頭・クリップの版の行） */
export const WORD_KIND_LABELS: Readonly<Record<WordKind, string>> = { trend: 'きょうの話題', staple: '知っておきたい言葉' }

/**
 * トップの区切りの名前（作り直しの設計の 3.2。「いま話題」にしないのは、府省の発表から選んだ語が世の中で話題とは限らないため。■ で
 * 形を見てもらう）
 */
export const WORD_KIND_SECTION_LABELS: Readonly<Record<WordKind, string>> = {
  trend: 'きょうの話題の言葉',
  staple: '知っておきたい言葉',
}

/** 分野の言葉（中だけで使う。画面に出さない。コネクタの道具の答え・報告に使う） */
export const FIELD_LABELS: Readonly<Record<Field, string>> = {
  politics: '政治・行政',
  economy: '経済・お金',
  world: '国際',
  law: '法・制度',
  society: '社会・暮らし',
  science: '科学・技術',
  digital: 'AI・デジタル',
  environment: '環境・災害',
  health: '健康・医療',
  culture: '文化・ことば',
}

/** 立場の向きの言葉（画面には立場の名前を出し、向きは出さない。コネクタの下書きの読みに使う） */
export const LEAN_LABELS: Readonly<Record<Lean, string>> = {
  change: '今を変える側',
  keep: '今を保つ側',
  other: 'どちらでもない',
}

/** 枠の言葉（'12:00'。知らない値は null = 版として出さない） */
export function slotLabel(v: unknown): string | null {
  return isOneOf(SLOT_VALUES, v) ? SLOT_LABELS[v] : null
}

/** 作れなかった理由の言葉（知らない値は「そのほか」） */
export function reasonKindLabel(v: unknown): string {
  return isOneOf(REASON_KIND_VALUES, v) ? REASON_KIND_LABELS[v] : REASON_KIND_LABELS.other
}

/** 言葉の種類の短い言葉（知らない値は null = 書かない） */
export function wordKindLabel(v: unknown): string | null {
  return isOneOf(WORD_KIND_VALUES, v) ? WORD_KIND_LABELS[v] : null
}

/** 分野の言葉（知らない値は null） */
export function fieldLabel(v: unknown): string | null {
  return isOneOf(FIELD_VALUES, v) ? FIELD_LABELS[v] : null
}

/** 立場の向きの言葉（知らない値は「どちらでもない」と同じ） */
export function leanLabel(v: unknown): string {
  return isOneOf(LEAN_VALUES, v) ? LEAN_LABELS[v] : LEAN_LABELS.other
}

/** 書いた AI の言葉（'claude' は「Claude」、知らない値は「AI」。docs/SPEC.md の 7.7 の「記録に共通の欄」） */
export function aiLabel(v: unknown): string {
  return v === 'claude' ? 'Claude' : 'AI'
}

// ---------- 日付の部品 ----------

/** 'YYYY-MM-DD' を数にする（本当に無い日・形の違う物は null） */
function ymdOf(date: unknown): { y: number; m: number; d: number } | null {
  if (!isYmd(date)) return null
  return { y: Number(date.slice(0, 4)), m: Number(date.slice(5, 7)), d: Number(date.slice(8, 10)) }
}

/** 日本時間の時差つきの日時の月・日・時（形の違う物は null） */
function jstMdhOf(at: unknown): { m: number; d: number; h: number } | null {
  if (!isJstDateTime(at)) return null
  return { m: Number(at.slice(5, 7)), d: Number(at.slice(8, 10)), h: Number(at.slice(11, 13)) }
}

/** 時差つきの日時か日付の月・日（形の違う物は null） */
function mdOf(at: unknown): { m: number; d: number } | null {
  const v = isJstDateTime(at) ? ymdOf(at.slice(0, 10)) : ymdOf(at)
  return v ? { m: v.m, d: v.d } : null
}

/** 'YYYY-MM' を「2026年5月」に（形の違う物は null） */
function ymText(ym: unknown): string | null {
  return isYm(ym) ? `${Number(ym.slice(0, 4))}年${Number(ym.slice(5, 7))}月` : null
}

// ---------- アプリが出す決まった文（作り直しの設計の 2.4） ----------

export const FIXED_TEXTS = {
  /** AI の見方の結び（いつも。AI の見方の枠の中の終わり）。字数は WORD_NORMS.fixedChars.closing（34字） */
  viewClosing: 'AI の見方です。偏りがありうるので、ほかの見方も確かめてください。',
  /** AI の見方の見出しの下の印（■ で形を見てもらう） */
  viewHead: 'AI の意見の欄です（事実の欄とは分けています）。',
  /** いま世界では の point（記事への道しるべがある時）。字数は WORD_NORMS.fixedChars.point（20字） */
  nowPointArticles: 'いまの動きは下の記事で確かめてください。',
  /** いま世界では の point（道しるべが無い時。探すリンクで）。字数は同じ 20字 */
  nowPointSearch: 'いまの動きは下の検索で確かめてください。',
  /** 利害の断り maker（記事の題か資料に、作り手の会社の名前が出ている。名前は書かない） */
  interestMaker:
    'この言葉の話題の記事の題か資料に、この解説を書いた AI の作り手の会社の名前が出ています。その分の偏りがありうる点に気をつけてください。',
  /** 利害の断り ai（AI に関わる言葉） */
  interestAi:
    'この言葉は AI に関わる話題で、この解説を書いた AI も当事者になりえます。見方に偏りがありうる点に気をつけてください。',
  /** 記事への道しるべの注 */
  guideNote: '記事の題・社名・リンクは Google トレンドの一覧のままです。AI は記事を開いておらず、解説の材料にもしていません。',
  /** 探すリンクの注 */
  searchNote: '検索の結果の並びは、それぞれのサイトの物です（AI は見ていません）。',
  /** つながる言葉の行き先が、まだ解説の無い語の時（言葉の箱。作り直しの設計の 3.4 の 3.） */
  relatedNotYet: 'この言葉は、まだ詳しく取り上げていません。つながる言葉として、これから取り上げる候補に入っています。',
  /** 説明の裏付けに資料が無い時 */
  noSources: '資料で確かめた所はありません。',
  /** 訂正の頭の言葉（詳細の見出しの上に、足した順に「訂正: …」。カードは「訂正あり」） */
  correctionPrefix: '訂正:',
  /** 記録の v が知っている版より大きい物（書き戻さない。docs/SPEC.md の 7.1） */
  newerRecord: '新しい形の記録（アプリを更新してください）',
} as const

/**
 * 書く係の文から外す決まった文（文として丸ごと書かれた物。src/domain/assemble.ts が外す）。日付の入る決まった文（きっかけ・前にも・
 * また話題に・欄の印）は AI の書く欄に出る見込みが無いので入れない。AI の知識の前置きは AI_PREFIX_RE で外す
 */
export const FIXED_SENTENCES: readonly string[] = [
  FIXED_TEXTS.viewClosing,
  FIXED_TEXTS.viewHead,
  FIXED_TEXTS.nowPointArticles,
  FIXED_TEXTS.nowPointSearch,
  FIXED_TEXTS.interestMaker,
  FIXED_TEXTS.interestAi,
  FIXED_TEXTS.guideNote,
  FIXED_TEXTS.searchNote,
  FIXED_TEXTS.relatedNotYet,
  FIXED_TEXTS.noSources,
]

/**
 * AI の知識の前置き（「AI の知識（2026年5月ごろまで）では、」と時点の無い「AI の知識では、」。書く係の文から外す）。g の無い形で export
 * する（g の付いた正規表現は test・exec の後に lastIndex が残り、答えが交互に変わる）。全部外す所（src/domain/assemble.ts）は
 * new RegExp(AI_PREFIX_RE.source, 'g') で g を付ける
 */
export const AI_PREFIX_RE = /AI\s?の知識(?:（\d{4}年\d{1,2}月ごろまで）)?では、/

/** AI の知識の時点の言葉（「AI の知識（2026年5月ごろまで）」。時点が分からなければ「AI の知識」） */
export function aiKnowledgeText(aiAsOf: unknown): string {
  const ym = ymText(aiAsOf)
  return ym === null ? 'AI の知識' : `AI の知識（${ym}ごろまで）`
}

/** いま世界では の AI の知識の文の前置き（「AI の知識（2026年5月ごろまで）では、」。アプリが文の頭に付ける） */
export function nowAiPrefix(aiAsOf: unknown): string {
  return `${aiKnowledgeText(aiAsOf)}では、`
}

/** いま世界では の point の文（道しるべがある時は「下の記事で」、無い時は「下の検索で」） */
export function nowPointText(hasArticles: boolean): string {
  return hasArticles ? FIXED_TEXTS.nowPointArticles : FIXED_TEXTS.nowPointSearch
}

/**
 * 欄の印（どういうもの？・なぜ大事？の見出しの横。basis の by から）: 資料で確かめた／AI の知識（{YYYY}年{M}月ごろまで）／一部を資料で
 * 確かめた。知らない値・形の分からない値は AI の知識の側に倒す（資料で確かめたと言い過ぎない）
 */
export function basisLabel(by: unknown, aiAsOf: unknown): string {
  if (by === 'sources') return '資料で確かめた'
  if (by === 'mixed') return '一部を資料で確かめた'
  return aiKnowledgeText(aiAsOf)
}

/** 利害の断りの文（maker を先に。知らない値と重なりは出さない） */
export function interestTexts(interest: readonly unknown[]): string[] {
  const out: string[] = []
  if (interest.includes('maker')) out.push(FIXED_TEXTS.interestMaker)
  if (interest.includes('ai')) out.push(FIXED_TEXTS.interestAi)
  return out
}

/** 説明の裏付けの頭の1行の材料（言葉の写しの一部） */
export interface BasisSummaryInput {
  basis: { what: { by: unknown }; why: { by: unknown } }
  now: readonly { t: unknown }[]
  aiAsOf: unknown
}

/** 欄の名前（説明の裏付けの頭の1行・クリップの見出し） */
export const WORD_FIELD_NAMES = {
  what: 'どういうもの？',
  why: 'なぜ大事？',
  now: 'いま世界では',
  view: 'AI の見方',
} as const

/**
 * 説明の裏付けの頭の1行（「資料で確かめた所: どういうもの？・いま世界では。AI の知識で書いた所: なぜ大事？・いま世界では・AI の見方
 * （2026年5月ごろまでの知識）。」）。一部を資料で確かめた欄は両方に入る。AI の見方はいつも AI の知識。資料で確かめた所が無い時は
 * 「資料で確かめた所はありません。」で始める
 */
export function basisSummaryText(word: BasisSummaryInput): string {
  const checked: string[] = []
  const ai: string[] = []
  for (const k of ['what', 'why'] as const) {
    const by = isObj(word.basis?.[k]) ? word.basis[k].by : null
    if (by === 'sources' || by === 'mixed') checked.push(WORD_FIELD_NAMES[k])
    if (by !== 'sources') ai.push(WORD_FIELD_NAMES[k])
  }
  const kinds = new Set((word.now ?? []).map((p) => p?.t))
  if (kinds.has('checked')) checked.push(WORD_FIELD_NAMES.now)
  if (kinds.has('ai')) ai.push(WORD_FIELD_NAMES.now)
  ai.push(WORD_FIELD_NAMES.view)
  const ym = ymText(word.aiAsOf)
  const head = checked.length ? `資料で確かめた所: ${checked.join('・')}。` : FIXED_TEXTS.noSources
  return `${head}AI の知識で書いた所: ${ai.join('・')}${ym === null ? '' : `（${ym}ごろまでの知識）`}。`
}

/**
 * 拾ったきっかけの文（記録の trigger から。作り直しの設計の 2.4）。知らない種類・形の分からない値は null（拾ったきっかけを出さない）:
 * - trends・語が同じ: Google トレンドの急上昇（日本）に、{M}月{D}日 {H}時台に「{語}」が出ていました。
 * - trends・語が違う（term が null）: Google トレンドの急上昇（日本）の語から選びました（{M}月{D}日 {H}時台）。
 * - notice: {出どころ}の発表「{題}」（{M}月{D}日）から。
 * - staple: field・basic・deepen の決まった文（deepen は元の語）
 * 時刻・日付が読めない時は、その部分を書かない。急上昇の語は、見出しの語と同じ時だけ記録にある（違う語は記録にも無い。D11）
 */
export function triggerText(trigger: unknown): string | null {
  if (!isObj(trigger)) return null
  if (trigger.kind === 'trends') {
    const at = jstMdhOf(trigger.at)
    const when = at ? `${at.m}月${at.d}日 ${at.h}時台` : null
    const term = typeof trigger.term === 'string' && trigger.term.trim() ? trigger.term : null
    if (term !== null) return `Google トレンドの急上昇（日本）に${when ? `、${when}に` : ''}「${term}」が出ていました。`
    return `Google トレンドの急上昇（日本）の語から選びました${when ? `（${when}）` : ''}。`
  }
  if (trigger.kind === 'notice') {
    if (typeof trigger.outlet !== 'string' || typeof trigger.title !== 'string') return null
    const md = mdOf(trigger.at)
    return `${trigger.outlet}の発表「${trigger.title}」${md ? `（${md.m}月${md.d}日）` : ''}から。`
  }
  if (trigger.kind === 'staple') {
    if (trigger.via === 'basic') return 'その日の発表に出てくる、知っておきたい言葉として選びました。'
    if (trigger.via === 'deepen') {
      const from = isObj(trigger.from) && typeof trigger.from.term === 'string' ? trigger.from.term : null
      return from === null
        ? '前に取り上げた言葉のつながる言葉から選びました。'
        : `前に取り上げた「${from}」のつながる言葉から選びました。`
    }
    // field と知らない種類（後の版で足した定番の種類）
    return '知っておきたい定番の言葉として選びました。'
  }
  return null
}

/** 発表から選んだ語のカードの印（「〇〇省の発表から」。作り直しの設計の 3.2。■ で形を見てもらう） */
export function noticeMarkText(outlet: unknown): string | null {
  return typeof outlet === 'string' && outlet.trim() ? `${outlet}の発表から` : null
}

/** 前にも（「前にも取り上げました（11/20）。」。prevDate が形に合わなければ null = 出さない） */
export function prevDateText(prevDate: unknown): string | null {
  const v = ymdOf(prevDate)
  return v ? `前にも取り上げました（${v.m}/${v.d}）。` : null
}

/** また話題に の行の文（「前に取り上げた言葉が、また急上昇に出ていました（11月28日 9時台）。」。時刻が読めなければ時刻を書かない） */
export function againText(at: unknown): string {
  const v = jstMdhOf(at)
  return `前に取り上げた言葉が、また急上昇に出ていました${v ? `（${v.m}月${v.d}日 ${v.h}時台）` : ''}。`
}

/** 作れなかった版（「12:00版は作れませんでした（使用量の上限）」。知らない枠は null = 出さない） */
export function editionFailedText(slot: unknown, reasonKind: unknown): string | null {
  const s = slotLabel(slot)
  return s === null ? null : `${s}版は作れませんでした（${reasonKindLabel(reasonKind)}）`
}

/** 版の名前（「12:00版」。知らない枠は null） */
export function editionSlotText(slot: unknown): string | null {
  const s = slotLabel(slot)
  return s === null ? null : `${s}版`
}

/** 説明の時点（言葉・語の asOf 'YYYY-MM' から「2026年11月時点」。asOf が null・形が違う時は null = 添えない。D26） */
export function asOfText(asOf: unknown): string | null {
  const ym = ymText(asOf)
  return ym === null ? null : `${ym}時点`
}

// ---------- 日付の書き方（段階2の画面。docs/SPEC.md の 9.・7.1。開発。設計: 段階2の 1.20） ----------

/** 版の日付の短い形（ヘッダー・一覧の「11/15（日）」。月と日は0で埋めない。形の違う日付は null） */
export function editionDateText(date: unknown): string | null {
  const v = ymdOf(date)
  return v ? `${v.m}/${v.d}（${weekdayJaOf(date)}）` : null
}

/** 版の日付の長い形（クリップの「2026年11月15日（日）」。docs/SPEC.md の 9. の例。形の違う日付は null） */
export function editionLongDateText(date: unknown): string | null {
  const v = ymdOf(date)
  return v ? `${v.y}年${v.m}月${v.d}日（${weekdayJaOf(date)}）` : null
}

/** 版の名前（ヘッダーの版の表示・版の一覧・追いつきの「11/15（日）12:00版」。日付か枠が分からなければ null） */
export function editionNameText(date: unknown, slot: unknown): string | null {
  const d = editionDateText(date)
  const s = editionSlotText(slot)
  return d === null || s === null ? null : `${d}${s}`
}

/** 読んだ日（'YYYY-MM-DD' を「2026年11月29日」に。出典の書き方の読んだ日。形の違う物は null） */
export function readDateText(date: unknown): string | null {
  const v = ymdOf(date)
  return v ? `${v.y}年${v.m}月${v.d}日` : null
}

/**
 * 出典の掲載日時（publishedAt）の書き方: 日本時間の時差つきの日時は「2026年11月15日 11:30」（秒は書かない）、日付だけは
 * 「2026年11月15日」。null・形の違う物は null（書かない。補足の文か「掲載日時は不明」は sourceDateText）
 */
export function publishedAtText(publishedAt: unknown): string | null {
  if (isJstDateTime(publishedAt)) {
    const v = ymdOf(publishedAt.slice(0, 10))!
    return `${v.y}年${v.m}月${v.d}日 ${publishedAt.slice(11, 16)}`
  }
  return readDateText(publishedAt)
}

/** 掲載日時が分からない出典の言葉（publishedAt が null で、補足の文 publishedNote も無い時。開発。設計: 段階2の 1.17） */
export const PUBLISHED_UNKNOWN_TEXT = '掲載日時は不明'

/** 出典の日時の欄に出す言葉（publishedAtText か、無ければ補足の文 publishedNote、それも無ければ「掲載日時は不明」） */
export function sourceDateText(source: { publishedAt: unknown; publishedNote?: unknown }): string {
  const at = publishedAtText(source.publishedAt)
  if (at !== null) return at
  return typeof source.publishedNote === 'string' && source.publishedNote.trim() ? source.publishedNote : PUBLISHED_UNKNOWN_TEXT
}
