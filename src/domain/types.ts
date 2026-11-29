// データの型（docs/SPEC.md の 7.1〜7.4・7.7）。アプリと段階3のコネクタ（Cloudflare Workers）で同じ物を使うので、ブラウザ・Dexie・
// Firebase・React に頼らない、ふつうの TypeScript にしておく（docs/SPEC.md の 7.7 の「名札」）。
// 段階0の DomainError（画面の操作の失敗を知らせる。src/store/uiStore.ts の attempt）は、そのまま残す。
// 言葉の版（2026-11 の方針替え。作り直しの設計の 2.）: 表 topics の1件は「言葉1つ」（WordItem）。表の名前・id の形・json の上限・置き場は
// 段階2までのまま（ルール・索引・同期・30日の削除を替えないため）で、記録の形の版 v を 2 にした（KNOWN_V）。

/** 決まりの上でできない操作（画面ではエラーのお知らせにする。src/store/uiStore.ts の attempt） */
export class DomainError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DomainError'
  }
}

// ---------- 決まった値（docs/SPEC.md の 7.1 の「決まった値と決まった文」） ----------
// 選べる値は英字の決まった値で持ち、画面の言葉（src/domain/fixedTexts.ts）と分ける。受け取った記録の知らない値（後の版で足した値）は
// 消さずに残す（docs/SPEC.md の 7.7 の「記録に共通の欄」。DS の形3）。
// 言葉の版（2026-11 の方針替え）で、段階2までの地域・ジャンル・結論ラベル・当事者の立場・見解の種類の決まった値は消した。

export const WORD_KIND_VALUES = ['trend', 'staple'] as const
/** 言葉の種類（いま話題・知っておきたい定番。D30） */
export type WordKind = (typeof WORD_KIND_VALUES)[number]

export const WORD_SUBJECT_VALUES = ['term', 'person'] as const
/** 言葉の中身（ふつうの言葉・人。'person' は〔問F〕の段で許す時だけ。D34） */
export type WordSubject = (typeof WORD_SUBJECT_VALUES)[number]

export const FIELD_VALUES = [
  'politics',
  'economy',
  'world',
  'law',
  'society',
  'science',
  'digital',
  'environment',
  'health',
  'culture',
] as const
/**
 * 分野（中だけで使う。画面に出さない。定番の巡りと「同じ分野は2語まで」に使う）。政治・行政／経済・お金／国際／法・制度／社会・暮らし／
 * 科学・技術／AI・デジタル／環境・災害／健康・医療／文化・ことば（culture は芸能・スポーツを含む。人の週の上限は culture の人で数える）
 */
export type Field = (typeof FIELD_VALUES)[number]

export const BASIS_VALUES = ['sources', 'ai', 'mixed'] as const
/** 欄を書いた元（資料で確かめた・AI の知識・一部を資料で確かめた。D23 の書き直し） */
export type BasisBy = (typeof BASIS_VALUES)[number]

export const LEAN_VALUES = ['change', 'keep', 'other'] as const
/** 立場の向き（今を変える側・今を保つ側・どちらでもない。立場はこの順に並べる） */
export type Lean = (typeof LEAN_VALUES)[number]

export const INTEREST_VALUES = ['maker', 'ai'] as const
/**
 * 利害の断りの印（決まった文の印。並びはこの順で maker を先に）。maker = 話題の記事の題か資料に、解説を書いた AI の作り手の会社の
 * 名前が出ている（コネクタの名前の照らし合わせ）、ai = AI に関わる言葉（書く係の aiIsParty）
 */
export type Interest = (typeof INTEREST_VALUES)[number]

export const NOW_PART_KINDS = ['checked', 'ai', 'point'] as const
/**
 * いま世界では の文の種類（出典つきの文・AI の知識の文・決まった文「いまの動きは下の記事で確かめてください。」）。NowPart['t'] と同じ値の組
 * である事は src/domain/types.test.ts が型で確かめる（種類を足す時は両方を替える）
 */
export type NowPartKind = (typeof NOW_PART_KINDS)[number]

export const TRIGGER_KIND_VALUES = ['trends', 'notice', 'staple'] as const
/**
 * 拾ったきっかけの種類（Google トレンドの急上昇・府省と Global Voices の発表・定番。後の塊で足す種類がある）。Trigger['kind'] と同じ値の組
 * である事は src/domain/types.test.ts が型で確かめる
 */
export type TriggerKind = (typeof TRIGGER_KIND_VALUES)[number]

export const STAPLE_VIA_VALUES = ['deepen', 'field', 'basic'] as const
/** 定番の選び方（前の言葉のつながる言葉から・分野の巡り・その日の発表に出る社会の基本の言葉） */
export type StapleVia = (typeof STAPLE_VIA_VALUES)[number]

export const PERSON_STAGE_VALUES = ['off', 'notice', 'wiki'] as const
/**
 * 人の言葉を許す段（〔問F〕。D34）: off = 取り上げない、notice = 1段目（辞典が開くまで。府省の発表で名前・役目・なぜ今を確かめた公人だけ。
 * 芸能・スポーツの人は取り上げない）、wiki = 2段目（辞典が開いた後。芸能・スポーツの人も）。今の段は src/domain/limits.ts の WORD_NORMS
 */
export type PersonStage = (typeof PERSON_STAGE_VALUES)[number]

export const SLOT_VALUES = ['12', '20'] as const
/** 版の枠（12:00版・20:00版。D4） */
export type Slot = (typeof SLOT_VALUES)[number]

export const REASON_KIND_VALUES = ['quota', 'outage', 'timeout', 'no-sources', 'other'] as const
/** 作れなかった理由の種類（使用量の上限・障害・時間切れ・読める資料が足りない・そのほか。docs/SPEC.md の 7.2） */
export type ReasonKind = (typeof REASON_KIND_VALUES)[number]

/** 決まった値の並びにある値か */
export function isOneOf<T extends string>(values: readonly T[], v: unknown): v is T {
  return typeof v === 'string' && (values as readonly string[]).includes(v)
}

// ---------- 記録に共通の欄（docs/SPEC.md の 7.7） ----------

/** 書いた端末の ID のうち、コネクタが書く物（外側の文書の device。docs/SPEC.md の 7.7） */
export const CONNECTOR_DEVICE = 'claude-connector'

/** コネクタが作る記録（版・言葉・辞書の束・作れなかった印・訂正）。誰も書き換えないので updatedAt は無い。V は表ごとの記録の形の版（KNOWN_V） */
export interface ConnectorBase<V extends number = 1> {
  id: string
  /** 記録の形の版（表ごとの KNOWN_V より大きい物は「新しい形の記録」。src/domain/repair.ts） */
  v: V
  /** ミリ秒（UTC）。コネクタが組み立てた時刻 */
  createdAt: number
  by: 'connector'
  /** 知らない値は残し、「AI」と出す */
  ai: 'claude'
  /** 1〜60字。作った（書いた）モデルの名前（D7）。Claude が名乗った物 */
  model: string
  /** 1〜60字。どの回か（回を始める道具でコネクタが作った id。docs/SPEC.md の 7.8 の「コネクタの足す順」） */
  runId: string
}

/** アプリが作る記録（知ってる・既読） */
export interface UserBase {
  id: string
  v: 1
  createdAt: number
  updatedAt: number
  by: 'user'
  ai: null
}

// ---------- 言葉 topics（作り直しの設計の 2.2。表 topics の1件は言葉1つ） ----------

/**
 * いま世界では の文（並び）。refs は sources の添え字（0 から）。AI の知識の文の前置き「AI の知識（…ごろまで）では、」と、point の決まった文
 * 「いまの動きは下の記事で確かめてください。」（道しるべが無い時は「下の検索で」）は、アプリが付ける（記録に文を持たない）
 */
export type NowPart = { t: 'checked'; text: string; refs: number[] } | { t: 'ai'; text: string } | { t: 'point' }

/** AI の見方の立場（考えの中身の名前で、党・団体・人の名前にしない。持ち主を書くのは refs で確かめた時だけ） */
export interface Stance {
  /** 1〜30字（「規制を強める立場」「今の仕組みを保つ立場」など） */
  name: string
  lean: Lean
  /** 1〜300字。いちばん強い形の言い分 */
  text: string
  /** 持ち主や言い分の中の事実を確かめた sources の添え字（無ければ []） */
  refs: number[]
}

/** 進む先（立場ごとに1つ。stance は stances の添え字。得る物と失う物は各 1〜150字） */
export interface Path {
  stance: number
  gain: string
  cost: string
}

/**
 * AI の見方（stances は 0 か 2〜4。1つは断る）。立場が2つ以上なら split（どこで分かれるか）と paths（立場ごとに1つ）が要り note は null、
 * 立場が 0 なら note（読み解きの要所・誤解されやすい所・数字の読み方）が要り split・paths は null。結びの文はアプリの決まった文
 */
export interface WordView {
  /** 並びは lean の change → keep → other（コネクタが並べ替える） */
  stances: Stance[]
  /** 1〜300字 */
  split: string | null
  paths: Path[] | null
  /** 1〜400字 */
  note: string | null
}

/** つながる言葉（term・line は書く係、ほかはコネクタが辞書から写す） */
export interface RelatedWord {
  /** 辞書の語（'t' + 12字） */
  termId: string
  /** 1〜40字 */
  term: string
  /** 1〜60字。一行の説明 */
  line: string
  /** 'YYYY-MM'（辞書の写し。「知ってる」をこの行で押した時の時点） */
  asOf: string | null
  /** 0〜5件・各 1〜40字（辞書の写し。本文の中の言葉の印に使う） */
  aliases: string[]
}

/**
 * Google トレンドの急上昇（日本）から拾った。term は見出しの語と同じ時だけ（NFKC でそろえて比べる。違えば null で、急上昇の語は記録にも
 * 持たない。D11）。at は項目の時刻（日本時間の時差つきの日時）、url は急上昇の一覧のページ
 */
export interface TrendsTrigger {
  kind: 'trends'
  geo: 'JP'
  term: string | null
  at: string
  url: string
}

/** 府省・Global Voices の発表から拾った（at は掲載日時か日付。分からなければ null） */
export interface NoticeTrigger {
  kind: 'notice'
  outlet: string
  title: string
  at: string | null
  url: string
}

/** 定番（deepen は前の言葉のつながる言葉から。その時だけ from（元の語）が要る） */
export interface StapleTrigger {
  kind: 'staple'
  via: StapleVia
  from: { termId: string; term: string } | null
}

/** 拾ったきっかけ（コネクタが候補の控えから作る。画面の文はアプリの決まった文）。後の塊で足す: 辞典の最近の出来事・閲覧数 */
export type Trigger = TrendsTrigger | NoticeTrigger | StapleTrigger

/** 記事への道しるべ（Google トレンドの項目に付く記事の題・社名・リンクを配信のまま。コネクタが写す。AI は書かない・見ない。D32） */
export interface GuideArticle {
  /** 1〜200字 */
  title: string
  /** 1〜60字 */
  outletName: string
  /** 1〜500字。https: だけ・利用者の名前やポートの無い URL・ホストに点がある */
  url: string
}

/** 欄を書いた元（'sources'・'mixed' は refs が1つ以上、'ai' は refs が []。refs は sources の添え字） */
export interface BasisMark {
  by: BasisBy
  refs: number[]
}

/** AI の知識で書いた所の記録（now は NowPart から決まり、view はいつも AI の知識なので持たない） */
export interface WordBasis {
  what: BasisMark
  why: BasisMark
}

/** 出典・説明の裏付け（docs/SPEC.md の 5.10。言葉では「説明の裏付け」。コネクタが資料の控えから作る） */
export interface Source {
  /** 1〜40字（社の名前の決まった一覧の書き方。src/domain/outlets.ts） */
  outlet: string
  /** 1〜200字 */
  title: string
  /** 'https:' で、ホストが outlet か via の決まったホストの物だけ。1〜2,000字 */
  url: string
  /** 'YYYY-MM-DDTHH:MM(:SS)?+09:00' か 'YYYY-MM-DD'。分からなければ null */
  publishedAt: string | null
  /** 1〜100字（「掲載日時は不明」など） */
  publishedNote: string | null
  /** 1〜40字。読んだ所（例 'Yahoo!ニュース'）。その時 url は読んだ所の URL、outlet は元の社。段階3の出どころには無い（いつも null） */
  via: string | null
  /**
   * 1〜80字。著者（著者を書く決まりのある出どころ（src/domain/outlets.ts の credit が cc-by の社。今は Global Voices）だけ。コネクタが
   * RSS の dc:creator から写す）。値がある時だけ欄を書く（無い時は欄ごと書かないので、ほかの出典の指紋は変わらない。段階3で足した）
   */
  author?: string | null
  /** 読んだ日 'YYYY-MM-DD'（CC BY-SA の出典に要る。コネクタが控えの取った時刻から。言葉の版で足した） */
  readAt: string | null
}

/** 照合した件数（0〜500）・直した件数（0〜claims）・照合したモデル */
export interface TopicCheck {
  claims: number
  fixed: number
  model: string | null
}

/**
 * 表 topics の1件（中身は「言葉1つ」。作り直しの設計の 2.2・D31）。id = '{版の id}-{指紋8字}'（段階2までの話題と同じ形）・v: 2。
 * 書く係が書く欄: kind・subject・field・word・reading・asOf・oneLine・what・why・now・view・related の term と line・basis・interest の 'ai'。
 * コネクタが作る欄: trigger・articles・searchQuery・sources・interest の 'maker'・prevDate・termId・aliases・related の termId と asOf と
 * aliases・aiAsOf・立場の並べ替え・check
 */
export interface WordItem extends ConnectorBase<(typeof KNOWN_V)['topics']> {
  editionId: string
  /** 1〜30。版の中の順（並べるためだけ。画面に順位は出さない。正は版の order） */
  rank: number
  kind: WordKind
  subject: WordSubject
  /** 中だけ。画面に出さない */
  field: Field
  /** 1〜40字。見出しのことば */
  word: string
  /** 辞書の語（'t' + 12字）。「知ってる」の id */
  termId: string
  /** 1〜60字。読み（ひらがな。英字の語はカタカナ） */
  reading: string
  /** 0〜5件・各 1〜40字。別の言い方（辞書からコネクタが写す。本文の中の言葉の印に使う） */
  aliases: string[]
  /** 説明の時点 'YYYY-MM'（時期で変わる語だけ。D26） */
  asOf: string | null
  /** 1〜60字（目安 30字台）。一言で */
  oneLine: string
  /** 1〜500字（目安 150〜250字）。どういうもの？（辞書のような説明。事実だけ） */
  what: string
  /** 1〜700字（目安 200〜350字）。なぜ大事？（仕組みと、広く認められた影響のつながり。D14） */
  why: string
  /** 1〜8個（合計 600字・1つの文 300字。決まった文を含めて目安 150〜300字）。いま世界では */
  now: NowPart[]
  /** AI の見方（合計 800字。目安 250〜400字） */
  view: WordView
  /** 1〜8語（目安 3〜5語）。つながる言葉 */
  related: RelatedWord[]
  trigger: Trigger
  /** 0〜3件 */
  articles: GuideArticle[]
  /** 1〜40字。探すリンクの元の語（既定は word。アプリが URL を作る） */
  searchQuery: string
  /** 0〜4本（書く係の3本＋照合の係が読んだ1本） */
  sources: Source[]
  basis: WordBasis
  /** AI の知識の時点 'YYYY-MM'（回に1つ。まとめ役が回を始める道具で渡し、コネクタが入れる） */
  aiAsOf: string
  /** 0〜2件。maker を先に（無ければ []） */
  interest: Interest[]
  /** 前に見出しとして届けた日 'YYYY-MM-DD'（コネクタが「届けた」の表から付ける。指紋に入れない。src/domain/ids.ts） */
  prevDate: string | null
  check: TopicCheck
}

/** 訂正（id = '{言葉の id}-{指紋8字}'。指紋は text。D25。docs/SPEC.md の 7.1 の「訂正」） */
export interface CorrectionRecord extends ConnectorBase {
  /** 訂正する言葉の id（表 topics の記録の id） */
  topicId: string
  /** その言葉の版の id（topicId の頭と同じ。コネクタが言葉から写す） */
  editionId: string
  /** 1〜300字。何がどう誤りで、正しくは何か（ふつうの文） */
  text: string
}

// ---------- 版 editions・作れなかった印 editionFails（docs/SPEC.md の 7.2） ----------

/** 選ばなかった候補（見出し 120字・理由 150字。docs/SPEC.md の 6.5。言葉の版のコネクタはいつも空で書く） */
export interface NotChosen {
  headline: string
  whyNot: string
}

/**
 * また話題に（〔問I〕。前に届けた語が、また急上昇に出た時に、その版の5語の外に出す行。コネクタが作る。AI は書かない・見ない）。
 * oneLine は前の言葉の「一言で」（辞書の説明）、wordId は30日の内の前の言葉の id（無ければ null）、at は急上昇の項目の時刻、
 * articles はその信号の道しるべ
 */
export interface AgainEntry {
  termId: string
  /** 1〜40字 */
  term: string
  /** 1〜60字 */
  oneLine: string
  wordId: string | null
  at: string
  /** 0〜3件 */
  articles: GuideArticle[]
}

/** 版（id = '2026-11-15-12'。版の記録 = 出してよいの印） */
export interface Edition extends ConnectorBase {
  /** 'YYYY-MM-DD'（日本時間） */
  date: string
  slot: Slot
  /** 言葉の id。1〜30件（目安 5語）。正の並び */
  order: string[]
  /** 0〜10,000。見た信号の数（急上昇の語＋読める発表。コネクタが数える） */
  candidateCount: number | null
  /** 0〜20件（言葉の版ではいつも空） */
  notChosen: NotChosen[]
  /** 候補を集めた窓（ISO 8601・+09:00） */
  window: { since: string; until: string } | null
  /** 測れる時だけ（docs/SPEC.md の 4.9） */
  usage: { tokens?: number; toolCalls?: number; minutes?: number } | null
  /** 0〜2件。また話題に（言葉の版で足した） */
  again: AgainEntry[]
}

/** 作れなかった印（id = '{editionId}-{指紋8字}'。指紋は runId・reasonKind・reason。版と別の id） */
export interface EditionFail extends ConnectorBase {
  editionId: string
  reasonKind: ReasonKind
  /** 1〜200字（画面に出す短い理由） */
  reason: string
}

// ---------- 用語の辞書 termPacks（docs/SPEC.md の 7.3。言葉の台帳） ----------

/** 辞書の1語 */
export interface TermEntry {
  /** 't' + 12字（key の指紋） */
  termId: string
  /** 1〜60字（照らすための形）。国などで中身の違う語は括弧の添え字を付けてよい（例「与党（日本）」） */
  key: string
  /** 1〜40字（見出しの表記） */
  term: string
  /** 0〜10件・各 1〜40字 */
  aliases: string[]
  /** 1〜200字（見出しにした語は「一言で」、つながる言葉だけの語はその一行） */
  explanation: string
  /** 'YYYY-MM' */
  asOf: string | null
  /** 1〜。同じ語の新しい説明ほど大きい（コネクタが付ける） */
  rev: number
  /** この語を辞書から外す（誤った語・使わなくなった語） */
  retired?: true
  /** 1〜60字。読み（見出しにした語は要る。言葉の版で足した） */
  reading?: string
}

/** この版で見出しとして届けた語と、そのつながる言葉の termId（言葉の版で足した） */
export interface TermPackWord {
  termId: string
  kind: WordKind
  field: Field
  /** 0〜8件 */
  related: string[]
}

/**
 * 辞書の束（id = '{editionId}-{指紋8字}'。指紋は entries の中身）。版と同じ commit で書く（作り直しの設計の 2.7）。entries はその版の言葉が
 * 指す語のうち、まだどの束にも入っていない物と rev を上げた物だけ、words はその版の order に載った言葉だけ
 */
export interface TermPack extends ConnectorBase {
  /** どの版の作業で足したか */
  editionId: string
  /** 0〜200語（words と合わせて1つ以上） */
  entries: TermEntry[]
  /** 0〜30件 */
  words: TermPackWord[]
}

// ---------- アプリ側だけの記録（docs/SPEC.md の 7.4） ----------

/** 知ってる（id = termId） */
export interface KnownTerm extends UserBase {
  /** 1〜40字（押した時の表記。設定の一覧に出す） */
  term: string
  /** 知っている説明のうち、いちばん新しい時点（'YYYY-MM'。null がいちばん古い） */
  asOf: string | null
  /** false = 外した（記録は消さない） */
  on: boolean
}

/** 既読・見た版（id = editionId。Claude が読めない置き場） */
export interface ReadMark extends UserBase {
  editionId: string
  /** 0〜30件。読んだ言葉の id（重なり無し） */
  topicIds: string[]
  /** その版の一覧を見たか（追いつき） */
  seen: boolean
}

// ---------- 表と置き場（docs/SPEC.md の 7.7 の「表の一覧」） ----------

/** コネクタが作る表（誰も書き換えない） */
export const CONNECTOR_TABLES = ['editions', 'topics', 'corrections', 'termPacks', 'editionFails'] as const
export type ConnectorTableName = (typeof CONNECTOR_TABLES)[number]

/** アプリが作る・直す表 */
export const USER_TABLES = ['knownTerms', 'reads'] as const
export type UserTableName = (typeof USER_TABLES)[number]

export const TABLE_NAMES = [...CONNECTOR_TABLES, ...USER_TABLES] as const
export type TableName = (typeof TABLE_NAMES)[number]

/**
 * Claude（コネクタ）に読ませる表（records の6つ。アクセスルールの records の read の `table in [...]` と同じ並び。
 * src/domain/types.test.ts がルールの文から並びを取り出して比べる）。既読（reads）は private にあり、読ませない（D21）
 */
export const CLAUDE_READ_TABLES = ['editions', 'topics', 'corrections', 'termPacks', 'editionFails', 'knownTerms'] as const
export type ClaudeReadTableName = (typeof CLAUDE_READ_TABLES)[number]

/** 置き場: Claude が読める records と、Claude が読めない private（既読だけ。D21） */
export type Place = 'records' | 'private'

/** 表ごとの置き場（reads は必ず private、ほかは records。docs/SPEC.md の 7.7） */
export const TABLE_PLACE: Readonly<Record<TableName, Place>> = {
  editions: 'records',
  topics: 'records',
  corrections: 'records',
  termPacks: 'records',
  editionFails: 'records',
  knownTerms: 'records',
  reads: 'private',
}

/**
 * 表ごとの、このアプリが知っている記録の形の版（これより大きい v の記録は、中身を読まずに「新しい形の記録」と出す。src/domain/repair.ts の
 * open）。topics は言葉の形で 2（段階2までの話題は 1。作り直しの設計の 2.1・2.11）。ほかは 1 のまま
 */
export const KNOWN_V = {
  editions: 1,
  topics: 2,
  corrections: 1,
  termPacks: 1,
  editionFails: 1,
  knownTerms: 1,
  reads: 1,
} as const satisfies Record<TableName, number>

/** 30日で消す表（docs/SPEC.md の 7.8 の「30日で消す」）。knownTerms・termPacks は消さない */
export const EXPIRING_TABLES = ['editions', 'topics', 'corrections', 'editionFails', 'reads'] as const
export type ExpiringTableName = (typeof EXPIRING_TABLES)[number]

/** 表の名前 → 記録の型 */
export interface TableRecords {
  editions: Edition
  /** 表 topics の1件は言葉1つ（表の名前は段階2までのまま） */
  topics: WordItem
  corrections: CorrectionRecord
  termPacks: TermPack
  editionFails: EditionFail
  knownTerms: KnownTerm
  reads: ReadMark
}

/**
 * 1件の文書の形（外側。docs/SPEC.md の 7.7 の「1件の文書の形」）。DS・NS の RecordDoc と同じ8つの欄。
 * json は記録をキーの順にそろえた JSON（stableStringify）、hash はその指紋（recordHash）、updated はサーバー時刻（Firestore の
 * Timestamp。domain は Firebase に頼らないので型は呼ぶ側が決める）、device は書いた端末の ID（コネクタは CONNECTOR_DEVICE）。
 * chunks はいつも 0、deleted はいつも false（分けた文書と削除の印を使わない。ルールで決め打ち）
 */
export interface RecordDoc<TUpdated = unknown> {
  table: TableName
  id: string
  json: string
  chunks: 0
  deleted: false
  hash: string
  updated: TUpdated
  device: string
}

/** 外側の文書の id（'{表名}:{id}'） */
export const docIdOf = (table: TableName, id: string): string => `${table}:${id}`
