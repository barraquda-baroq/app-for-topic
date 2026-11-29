// 上限（RECORD_LIMITS）と決まりの範囲（WORD_NORMS）（docs/SPEC.md の 7.1 の「上限の一覧と決まりの範囲」・7.2〜7.4。言葉の版は作り直しの設計の
// 2.3）。アプリ・段階3のコネクタ・ルールで同じ値を使う（NS の RECORD_LIMITS と同じ考え）。上限を超えた物はコネクタが断り、決まりの範囲の外は
// 断らずに知らせる（定期実行の報告に書く。docs/SPEC.md の 16.6 の 13）。確かめる関数は src/domain/validate.ts（コネクタが送る直前）。
// 上限は「決まりの範囲の約2倍」（SPEC 7.1 の考え）。決まりの範囲は、作者が見本で「良い」とした1語の形のとおり（2026-11-28）。
// 字数は Unicode の文字（コードポイント）で前後の空白を除いて数える（DS・NS と同じ。countChars）。json の長さは JS の文字列の長さ。
// 段階2までの話題の上限（topic）・強調の上限と、ジャンル・重大印・見出し・要約・用語の数の決まり（RECORD_NORMS）は、言葉の版で消した。
import type { PersonStage, TableName } from './types'

/** 上限（境目の字数で通り、1字多いと断る。下の段は src/domain/types.ts の型の注釈と同じ値） */
export const RECORD_LIMITS = {
  /** 1件の記録の json（stableStringify）の長さ（UTF-16。ルールの appDoc・connectorCreate と同じ値。docs/SPEC.md の 7.7） */
  json: {
    topics: 100_000,
    editions: 20_000,
    termPacks: 200_000,
    editionFails: 2_000,
    corrections: 2_000,
    knownTerms: 2_000,
    reads: 5_000,
  } satisfies Record<TableName, number>,
  /** 記録に共通の欄（docs/SPEC.md の 7.7 の「記録に共通の欄」） */
  base: { model: 60, runId: 60 },
  /** 言葉（表 topics の1件。作り直しの設計の 2.2・2.3） */
  word: {
    rankMin: 1,
    rankMax: 30,
    word: 40,
    reading: 60,
    aliases: 5,
    alias: 40,
    oneLine: 60,
    what: 500,
    why: 700,
    /** いま世界では: 1〜8個・1つの文 300字・合計 600字（point の決まった文を含めて数える） */
    nowMin: 1,
    now: 8,
    nowText: 300,
    nowTotal: 600,
    /** AI の見方: 立場は 0 か 2〜4（1つは断る）・名前 30字・言い分 300字・split 300字・得る物と失う物 各 150字・note 400字・合計 800字 */
    stances: 4,
    stanceName: 30,
    stanceText: 300,
    split: 300,
    pathText: 150,
    note: 400,
    viewTotal: 800,
    /** つながる言葉: 1〜8語・語 40字・一行 100字（見本の一行は最も長い物で 80字台だった） */
    relatedMin: 1,
    related: 8,
    relatedTerm: 40,
    relatedLine: 100,
    /** 記事への道しるべ（コネクタが表に入れる時に切る・落とす） */
    articles: 3,
    articleTitle: 200,
    articleOutlet: 60,
    articleUrl: 500,
    /** 説明の裏付け（書く係の3本＋照合の係が読んだ1本） */
    sources: 4,
    outlet: 40,
    sourceTitle: 200,
    url: 2_000,
    publishedNote: 100,
    via: 40,
    /** 出典の著者（著者を書く決まりのある出どころだけ。段階3で足した） */
    author: 80,
    searchQuery: 40,
    /** 利害の断りの印（maker・ai） */
    interest: 2,
    checkClaims: 500,
    checkModel: 60,
  },
  /** 版（docs/SPEC.md の 7.2）。again は「また話題に」の行（各欄の上限は言葉と同じ。作り直しの設計の 2.6） */
  edition: { orderMin: 1, order: 30, candidateCount: 10_000, notChosen: 20, notChosenHeadline: 120, whyNot: 150, again: 2 },
  /** 作れなかった印（docs/SPEC.md の 7.2） */
  editionFail: { reason: 200 },
  /**
   * 辞書の束（docs/SPEC.md の 7.3）。entries と words を合わせて1つ以上（言葉の版で、その版の語がみな前の束にある時は entries が 0 になりうる）。
   * words は版の order の数まで、words の related はつながる言葉の数まで
   */
  termPack: {
    entriesMin: 0,
    entries: 200,
    words: 30,
    wordRelated: 8,
    key: 60,
    term: 40,
    aliases: 10,
    alias: 40,
    explanation: 200,
    reading: 60,
  },
  /** 訂正（docs/SPEC.md の 7.1 の「訂正」。1つの言葉に10件までは案。コネクタが断る） */
  correction: { text: 300, perTopic: 10 },
  /** 知ってる（docs/SPEC.md の 7.4） */
  knownTerm: { term: 40 },
  /** 既読（docs/SPEC.md の 7.4） */
  read: { topicIds: 30 },
} as const

/**
 * 言葉の決まりの範囲（外れたらコネクタが知らせる。断らない。作り直しの設計の 2.3）と、書く係の決まりの文に書く狙いの字数（target）。
 * 狙いは範囲の真ん中ではなく、作者が良いとした見本の3語の欄ごとの字数（数だけを測った。2026-11-29）に寄せ、合計が本文の範囲に入るように決めた（32＋230＋320＋270＋380＋結び 34＋つながる言葉 5語×約40 ＝ 約1,470字）。
 * 版の語の数・門・予備・混ぜ方・分野・人の数も置く（コネクタの数の門・決まりの文・依頼文のテストが同じ値を読む）。
 * 割合は百分率の整数で比べる（小数の誤差を入れない）
 */
export const WORD_NORMS = {
  /** 一言で（30字台） */
  oneLine: { min: 30, max: 39, target: 32 },
  /** どういうもの？ */
  what: { min: 150, max: 250, target: 230 },
  /** なぜ大事？ */
  why: { min: 200, max: 350, target: 320 },
  /** いま世界では（point の決まった文を含めて数える） */
  now: { min: 150, max: 300, target: 270 },
  /** AI の見方（結びの文を除く。立場の名前・言い分・split・得る物と失う物・note の合計） */
  view: { min: 250, max: 400, target: 380 },
  /** 立場の数（0 の言葉は note だけで、知らせない） */
  stances: { min: 2, max: 3, target: 2 },
  /** つながる言葉の数 */
  related: { min: 3, max: 5, target: 5 },
  /** つながる言葉の一行 */
  relatedLine: { min: 15, max: 50, target: 35 },
  /** 本文（一言で＋どういうもの？＋なぜ大事？＋いま世界では＋AI の見方＋結び＋つながる言葉の語と一行）の合計 */
  body: { min: 1_300, max: 1_500, target: 1_450 },
  /** 説明の裏付けの本数（上限は RECORD_LIMITS.word.sources の 4） */
  sources: { min: 0, max: 3 },
  /** 立場どうしの言い分の分量の差（(最大 − 最小) ÷ 最大）。warnPercent を超えたら知らせ、rejectPercent を超えたら断る */
  stanceDiff: { warnPercent: 10, rejectPercent: 30 },
  /** 版の語の数（order。目安。外れたら知らせるだけ） */
  editionWords: 5,
  /**
   * 数の門〔問G〕: 照合済みの下書きがこの数に届くまで、版の回は言葉を足さない（辞書の束も書かない）。order がこの数より少ない版は断る。
   * 届かなければ作れなかった印（5語のうち2語まで照合で外れても出すため）
   */
  editionGate: 3,
  /** 選ぶ係が選ぶ予備の語の数（書けなかった語のためだけ。照合で外れた語は予備で書き直さない） */
  editionSpares: 2,
  /** 混ぜ方: いま話題 0〜3（目安 2）。足りない分は定番で埋める。いま話題・定番がそれぞれ1語以上でない時は知らせる */
  kindMix: { trendMin: 0, trendMax: 3, trendTarget: 2 },
  /** 同じ分野は1つの版に2語まで */
  fieldPerEdition: 2,
  /** 人の言葉は1つの版に1人まで（〔問F〕。コネクタが下書きを置く時に断る） */
  personPerEdition: 1,
  /** 芸能・スポーツの人（field が culture の人）は週に2人まで（〔問F〕。コネクタが「届けた」の表で数えて断る） */
  personPerWeek: 2,
  /** 今の人の段（〔問F〕の A。辞典が開くまでは 1段目） */
  personStage: 'notice' as PersonStage,
  /**
   * 数える時に足す決まった文の字数（文は src/domain/fixedTexts.ts。記録に持たない）: point「いまの動きは下の記事で確かめてください。」・
   * 結び「AI の見方です。偏りがありうるので、ほかの見方も確かめてください。」
   */
  fixedChars: { point: 20, closing: 34 },
} as const

/**
 * 出典にできる資料の本文の字数の下限（これより短い資料は出典にできず、読める候補にも数えない。PDF の資料だけの発表など。段階3の設計の
 * 1.2・1.5。D23・5.10 の「実際に開いて読んだ記事だけ」を作りで守る）
 */
export const SOURCE_BODY_MIN_CHARS = 200

/** 字数（Unicode の文字＝コードポイントで、前後の空白を除いて数える。DS・NS と同じ） */
export function countChars(s: string): number {
  return Array.from(s.trim()).length
}

/** 文字の並びで、字数が min〜max に入るか */
export function withinChars(v: unknown, min: number, max: number): v is string {
  if (typeof v !== 'string') return false
  const n = countChars(v)
  return n >= min && n <= max
}
