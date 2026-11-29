// 作り物の版（docs/SPEC.md の 16.3 の「作り物の版」・作り直しの設計の 9.2 の W1c）。単体テスト・偽のクラウド・エミュレーターに入れる道具・
// 画面の見本で同じ作り物を使う。言葉の版（2026-11 の方針替え）で、1つの版を「言葉5つ」の形に作り直した。
// - makeFakeEdition({ date, slot, seed }): 1つの枠の版と、その5つの言葉と、辞書の束（その版で足した語。辞書がまだ空なので、使った語の全部）
// - makeFakeMonth({ until, days }): 何日分かの版。作れなかった枠・訂正・また話題に・30日の網（つながる言葉で前の版の言葉どうしがつながる）を
//   含める。extras で場面を足す（いちばん新しい枠の作れなかった印・新しい形の言葉 v: 3・新しい形の版 v: 2・上限いっぱいの言葉・知らない
//   値と欄のある言葉・コネクタなら断る形の言葉・上限いっぱいの言葉を順位の頭に。上限いっぱい〜断る形の3つは W2、順位の頭は W3d で足した）
// - fakeRecordsOf: 記録を、コネクタが足す順（言葉 → 辞書の束 → 版。作った時刻の順）に並べる（エミュレーターに入れる道具・偽のクラウド用）
// 返すのは記録（docs/SPEC.md の 7.1〜7.3 の型）と、言葉ごとの控え（kept。組み立ての元にした資料の控え・候補の控えと、辞書に足す語。記録には
// 写らない物も含む。src/test/fixtures/fakeInputs.ts が書く係の入力に戻すのに使う）。外側の文書（RecordDoc）は src/sync/codec.ts で作る。
// 記録は「コネクタの組み立て（src/domain/assemble.ts の assembleWord）の出力の形」で、組み立てを通さずに作る（組み立ての確かめの見本にするため。
// 入力に戻して組み立てると同じ記録に戻る事は src/test/fixtures/fakeInputs.test.ts が確かめる）。id は src/domain/ids.ts で作る。
// 乱数は種から作り、Math.random・Date.now を使わない（同じ種からは同じ物。テストと画面の見本で同じ作り物を使うため）。
//
// 1つの版の5つの言葉（順位ごとに場面を決める。FAKE_TOPIC_SCENES。どの版も同じ順位に同じ場面）:
// 1. いま話題・急上昇の語が見出しと同じ・記事への道しるべ3件（1件の題に作り物の作り手の会社の名前 → 利害の断り maker）・前にも（prevDate は
//    版の40日前。その日が作り物の範囲に入る時は、範囲のいちばん古い日の前の日）・出典つきの文・府省（site）と辞典（CC BY-SA・読んだ日）の
//    裏付け・立場2つ（〇〇指数。経済）
// 2. いま話題・急上昇の語が見出しと違う（記録の term は null。作り手の会社の名前は急上昇の語の側にだけある）・道しるべなし・裏付けなし
//    （AI の知識で書いた所: どういうもの？・なぜ大事？・いま世界では）・利害の断り maker と ai の両方（△△学習。AI・デジタル）
// 3. いま話題・府省の発表から・人の言葉（1段目: 府省の発表の控えに人の印 'notice-name'。控えと候補の控えの本文に、見出しの語の名前と役目が
//    出ている。作り直しの設計の 4.4。field は politics、basis.what.by は sources）・探す語に足した言葉・立場2つ（□□ 一郎。政治）
// 4. 定番・前の言葉のつながる言葉から（deepen。前の版の1位のつながる言葉を見出しにし、辞書の rev を上げる）・立場3つ・PDL の社とリンクに
//    しない社の裏付け（▽▽債。経済）
// 5. 定番・分野の巡り（12:00版）か基本の言葉（20:00版）・立場の分かれない言葉の見方（note）・利害の断り ai だけ・CC0 と CC BY（著者つき）の
//    裏付け・掲載日時の無い出典（◇◇透かし。AI・デジタル）
// 見出しの語の名前は、記号の札（記号2つの 〇〇・△△・…・〇△ など121個の後ろに、記号3つの 〇〇〇・〇〇△ など1,331個）と語の種類（指数・
// 学習・人・債・透かし）を組み合わせ、版ごとに札をずらす（いちばん新しい版から 〇〇指数・△△学習・□□ 一郎・▽▽債・◇◇透かし。何日分かの
// 版で、FAKE_MONTH_MAX_DAYS（724日）分まで同じ見出しの語を2度使わず、それより多い日数は投げる。59日分までは記号2つの札だけ。定番を
// 繰り返さない・いま話題を30日の内に書き直さない決まり（〔問I〕の A）に合う）。文は順位ごとに同じ形で、名前だけが替わる。
// 30日の網: 1位のつながる言葉に、1つ新しい版の4位の語を入れる（4位はそれを掘り下げて見出しにする）。5位のつながる言葉に、1つ古い版の2位の
// 語を入れる（押すと、その言葉の詳細へ進む）。いちばん新しい版の1位のつながる言葉の □□債 は、まだ見出しにしていない語（言葉の箱）。
// いちばん古い版（と makeFakeEdition）は、前の版の代わりに同じ版の1位・2位を指す。
// 前に届けた日（prevDate）は作り物の範囲より前の日（版の40日前か、範囲のいちばん古い日の前の日の早い方）で、その時の辞書の束は作り物に
// 無い（語はその版の束で新しく足す形のまま）。
// 字数は決まりの範囲（src/domain/limits.ts の WORD_NORMS。本文 1,300〜1,500字）の中で、どの言葉も確かめで断る物も知らせる物も無い
// （src/domain/validate.ts の checkWord・checkEdition・checkEditionNorms・checkTermPack。fakeEditions.test.ts が確かめる）。
// 中身はすべて作り物（公開のリポジトリ・CI のログに本物を入れない。docs/SPEC.md の 3.）: 語は作り物の語（〇〇指数・△△学習など）か一般の語
// （株価・金利など）、人は記号の名字の作り物の人、府省は「〇〇省」、社は作り物の一覧（src/test/fixtures/fakeOutlets.ts）、URL は
// https://example.com/… だけ、記録の model は fake-writer-model。社の一覧は作り物の一覧なので、repairWord・checkWord には
// { outlets: FAKE_OUTLETS } を渡す。
import type { SourceMaterial, TriggerCandidate } from '../../domain/assemble'
import { cyrb53 } from '../../domain/hash'
import { correctionIdOf, editionFailIdOf, editionIdOf, runIdAt, termIdOf, termPackIdOf, topicIdOf } from '../../domain/ids'
import { addDaysToDate, isYmd, jstDateTimeOf, PUBLISHED_UNKNOWN_NOTE, slotTimeMs } from '../../domain/jst'
import { RECORD_LIMITS } from '../../domain/limits'
import { applyPack, type TermDictionary } from '../../domain/terms'
import {
  SLOT_VALUES,
  type AgainEntry,
  type BasisMark,
  type ConnectorTableName,
  type CorrectionRecord,
  type Edition,
  type EditionFail,
  type Field,
  type GuideArticle,
  type NowPart,
  type Path,
  type RelatedWord,
  type Slot,
  type Source,
  type Stance,
  type StapleVia,
  type TableRecords,
  type TermEntry,
  type TermPack,
  type Trigger,
  type WordItem,
  type WordKind,
  type WordSubject,
} from '../../domain/types'
import { FAKE_ARTICLE_OUTLET, FAKE_CREDIT_OUTLETS, FAKE_MAKER, FAKE_UNLISTED_OUTLET } from './fakeOutlets'

/** 作り物の記録の model（書いたモデル）と、照合の係の model（作り物の名前。本物のモデルの名前を使わない） */
export const FAKE_MODEL = 'fake-writer-model'
export const FAKE_CHECK_MODEL = 'fake-checker-model'
/** 読んだ所（作り物の「××ニュース」だけ。本物の配信の所の名前を使わない。言葉の版の作り物の出典は読んだ所を通さない） */
export const FAKE_VIA = '××ニュース'
/** 作り物の URL の頭（URL はこれで始まる物だけ） */
export const FAKE_URL_PREFIX = 'https://example.com/'
/** CC BY の作り物の社（□□ボイス）の出典の著者 */
export const FAKE_CREDIT_AUTHOR = 'FAKE_作り物の著者'
/** 作り物の資料の控えの本文の字数（出典にできる 200字以上） */
export const FAKE_BODY_CHARS = 1000
/**
 * 作り物の資料の控えの本文（利害の印の照らし合わせに使う。作り手の会社の名前を含まない）。人の印（notice-name）のある府省の発表の控えと、
 * その発表の候補の控えは、頭に見出しの語の名前と役目の文を足す（fakeNoticeBodyOf。作り直しの設計の 4.4）
 */
export const FAKE_MATERIAL_BODY =
  'これは作り物の資料の本文です。中身は試しのために作った物で、本当の出来事・人・会社を書いていません。資料の題と同じ話の、作り物の説明が続きます。'

/**
 * 人の印（notice-name。〔問F〕の1段目）のある府省の発表の控えの本文: 見出しの語（人の名前）と役目が本文に出ている（NFKC でそろえて
 * 見出しの語を含む。作り直しの設計の 4.4）。作り手の会社の名前は含まない
 */
export const fakeNoticeBodyOf = (name: string, role: string): string =>
  `${FAKE_CREDIT_OUTLETS.site}は、${name}氏が${role}に就いたと発表しました。${FAKE_MATERIAL_BODY}`

/**
 * 1つの版の中の、場面 → 順位（1〜5）。1つの言葉に場面が2つ以上ある。種や版が変わっても、どの順位にどの場面があるかは変えない
 * （テストが場面の言葉を引けるように。5位の定番の種類だけは、12:00版が分野の巡り・20:00版が基本の言葉）
 */
export const FAKE_TOPIC_SCENES = {
  /** いま話題・急上昇の語が見出しの語と同じ（trigger.term がある） */
  trendSame: 1,
  /** 記事への道しるべ3件 */
  articles: 1,
  /** 利害の断り maker だけ（道しるべの題に作り物の作り手の会社の名前） */
  maker: 1,
  /** 前にも（prevDate。版の日付の40日前か、それが作り物の範囲に入る時は範囲のいちばん古い日の前の日） */
  prevDate: 1,
  /** いま世界では に出典つきの文・AI の知識の文・決まった文（point）がある */
  nowMixed: 1,
  /** CC BY-SA の作り物の辞典（〇〇百科。読んだ日）の出典・欄の印「資料で確かめた」「一部を資料で確かめた」 */
  ccBySa: 1,
  /** いま話題・急上昇の語が見出しの語と違う（trigger.term は null） */
  trendOther: 2,
  /** 記事への道しるべなし */
  noArticles: 2,
  /** AI の知識の所（裏付けなし・basis は両方 ai・いま世界では が AI の知識の文と決まった文だけ） */
  aiKnowledge: 2,
  /** 利害の断り maker と ai の両方 */
  makerAndAi: 2,
  /** いま話題・府省の発表から（trigger.kind が notice） */
  notice: 3,
  /** 人の言葉（〔問F〕の1段目。府省の発表の控えに人の印。控えと候補の控えの本文に名前と役目） */
  person: 3,
  /** 探す語に足した言葉（searchQuery が「語（言葉）」） */
  searchExtra: 3,
  /** 定番・前の言葉のつながる言葉から（deepen。辞書の rev を上げる） */
  deepen: 4,
  /** 立場3つ（change・keep・other） */
  threeStances: 4,
  /** PDL の作り物の社（▽▽府）と、リンクにしない作り物の社（〇〇協会）の出典 */
  pdlAndNoLink: 4,
  /** 定番・分野の巡り（12:00版）か基本の言葉（20:00版） */
  staple: 5,
  /** 立場の分かれない言葉の見方（stances が 0 で note） */
  noteView: 5,
  /** 利害の断り ai だけ */
  aiOnly: 5,
  /** CC0 の作り物の社（△△データ）・CC BY の作り物の社（□□ボイス。著者つき）の出典・掲載日時の無い出典 */
  cc0AndCcBy: 5,
} as const satisfies Record<string, number>

export type FakeTopicScene = keyof typeof FAKE_TOPIC_SCENES

/** 候補の控え（コネクタの候補の表と道しるべの表の物。ref は 'c'＋順位2桁） */
export type FakeCandidate = TriggerCandidate & { ref: string }

/** 資料の控え（ref は 'm'＋順位2桁＋出典の番号2桁。personMark は人の印（府省の発表で名前・役目を確かめた控え。〔問F〕の1段目）） */
export type FakeMaterial = SourceMaterial & { ref: string; personMark: 'notice-name' | null }

/** 言葉1つの控え（記録に写らない物を含む。src/test/fixtures/fakeInputs.ts が書く係の入力に戻すのに使う） */
export interface FakeWordKept {
  /** 拾ったきっかけの候補の控え（定番は null） */
  candidate: FakeCandidate | null
  /** 説明の裏付けの資料の控え（記録の sources の順） */
  materials: FakeMaterial[]
  /** この言葉が辞書に足す語（新しい語・見出しにして説明を新しくした語。組み立ての termEntries と同じ物・同じ順） */
  entries: TermEntry[]
}

/** 1つの版の作り物 */
export interface FakeEdition {
  edition: Edition
  /** 表 topics の記録（言葉。版の order の順） */
  topics: WordItem[]
  /** この版で足した語の束（words はこの版の言葉、entries は辞書の今の形に無い語と説明を新しくした語） */
  termPack: TermPack
  /** 場面 → 言葉の id */
  scenes: Record<FakeTopicScene, string>
  /** 言葉の id → 控え */
  kept: Record<string, FakeWordKept>
}

export interface FakeEditionOptions {
  /** 版の日付（'YYYY-MM-DD'。日本時間） */
  date: string
  slot: Slot
  /** 乱数の種（同じ種からは同じ物） */
  seed: string
}

/** 資料の控えの ref（'m'＋順位2桁＋出典の番号2桁） */
export const fakeMaterialRefOf = (rank: number, index: number): string => `m${pad2(rank)}${pad2(index + 1)}`
/** 候補の控えの ref（'c'＋順位2桁） */
export const fakeCandidateRefOf = (rank: number): string => `c${pad2(rank)}`

/** 1つの枠の作り物の版（辞書が空の時の版。束には使った語が全部入る。また話題に は30日より前に届けた語の1行） */
export function makeFakeEdition(opts: FakeEditionOptions): FakeEdition {
  if (!isYmd(opts.date)) throw new RangeError(`版の日付は 'YYYY-MM-DD' にしてください（${opts.date}）`)
  return buildEdition({
    ...opts,
    k: 0,
    oldest: true,
    firstDate: opts.date,
    committed: new Map(),
    again: (runStart) => [ledgerAgainOf(opts, runStart)],
  })
}

// ---------- 乱数（種から。mulberry32） ----------

interface FakeRng {
  /** 0 以上 1 未満 */
  next(): number
  /** min 以上 max 以下の整数 */
  int(min: number, max: number): number
  /** [0-9a-z] の n 字 */
  chars(n: number): string
}

const ALNUM = '0123456789abcdefghijklmnopqrstuvwxyz'

/** 種の文字列から乱数を作る（種の文字列は cyrb53 で数にする。Math.random を使わない） */
function fakeRng(seed: string): FakeRng {
  let a = (Number.parseInt(cyrb53(seed, 0x5eed), 36) % 4294967296) >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chars: (n) => Array.from({ length: n }, () => ALNUM[Math.floor(next() * ALNUM.length)]).join(''),
  }
}

const pad2 = (n: number): string => String(n).padStart(2, '0')
const MINUTE_MS = 60 * 1000

// ---------- 名前の札（見出しの語の名前） ----------

/** 記号とその読み（作り物の名前の札に使う。作り手の会社の名前の ◆ は使わない） */
const MARKS = [
  ['〇', 'まる'],
  ['△', 'さんかく'],
  ['□', 'しかく'],
  ['▽', 'ぎゃくさんかく'],
  ['◇', 'ひしがた'],
  ['×', 'ばつ'],
  ['▲', 'くろさんかく'],
  ['■', 'くろしかく'],
  ['●', 'くろまる'],
  ['☆', 'ほし'],
  ['★', 'くろぼし'],
] as const

interface NameToken {
  text: string
  reading: string
}

/**
 * 名前の札（記号2つの121個: 同じ記号の2つ（〇〇・△△…）が先、ほかは違う記号の組（〇△・〇□…）。その後ろに記号3つの組（〇〇〇・〇〇△…）の
 * 1,331個）。新しい版から順に使うので、59日分までの版は記号2つの札だけ
 */
const NAME_TOKENS: readonly NameToken[] = [
  ...MARKS.map(([m, r]) => ({ text: m + m, reading: r + r })),
  ...MARKS.flatMap(([a, ra], i) => MARKS.filter((_, j) => j !== i).map(([b, rb]) => ({ text: a + b, reading: ra + rb }))),
  ...MARKS.flatMap(([a, ra]) => MARKS.flatMap(([b, rb]) => MARKS.map(([c, rc]) => ({ text: a + b + c, reading: ra + rb + rc })))),
]

/**
 * 名前の札の数（1,452個）。版（いちばん新しい版から数えて k 番目）は札 k〜k+4 を使うので、版の数＋4 がこの数までなら、同じ札を2度使わない
 * （同じ見出しの語を2度使わない）
 */
export const FAKE_NAME_TOKENS = NAME_TOKENS.length

/** makeFakeMonth の days の上限（版の数 2×days−1 に4を足して FAKE_NAME_TOKENS まで。724日。seed:emu の --days の上限 366 より多い） */
export const FAKE_MONTH_MAX_DAYS = Math.floor((FAKE_NAME_TOKENS - 3) / 2)

function tokenAt(i: number): NameToken {
  const t = NAME_TOKENS[i]
  if (!t) throw new RangeError(`作り物の名前の札が足りません（${i}番目。${NAME_TOKENS.length}個まで）`)
  return t
}

/** 作り物の人の下の名前と読み */
const GIVEN_NAMES = [
  ['一郎', 'いちろう'],
  ['花子', 'はなこ'],
  ['次郎', 'じろう'],
  ['春子', 'はるこ'],
  ['三郎', 'さぶろう'],
  ['秋子', 'あきこ'],
] as const

/** 辞書の語の元（key は表記と同じ） */
interface TermSpec {
  term: string
  aliases: string[]
}

/** 見出しにする語の元（読みも持つ） */
interface HeadSpec extends TermSpec {
  reading: string
}

const indexTerm = (t: NameToken): HeadSpec => ({
  term: `${t.text}指数`,
  aliases: [`${t.text}株価指数`],
  reading: `${t.reading}しすう`,
})
const learningTerm = (t: NameToken): HeadSpec => ({
  term: `${t.text}学習`,
  aliases: [`${t.text}式の学習`],
  reading: `${t.reading}がくしゅう`,
})
const personTerm = (t: NameToken, k: number): HeadSpec => {
  const [given, givenReading] = GIVEN_NAMES[k % GIVEN_NAMES.length]
  return { term: `${t.text} ${given}`, aliases: [], reading: `${t.reading} ${givenReading}` }
}
const bondTerm = (t: NameToken): HeadSpec => ({ term: `${t.text}債`, aliases: [`${t.text}債券`], reading: `${t.reading}さい` })
const markTerm = (t: NameToken): HeadSpec => ({ term: `${t.text}透かし`, aliases: [], reading: `${t.reading}すかし` })

/** 版（いちばん新しい版から数えて k 番目）の見出しの語と、つながる言葉に入れる前後の版の語 */
interface EditionNames {
  index: HeadSpec
  learning: HeadSpec
  person: HeadSpec
  bond: HeadSpec
  mark: HeadSpec
  /** 1つ新しい版の4位の語（1位のつながる言葉。いちばん新しい版では、まだ見出しにしていない語） */
  nextBond: HeadSpec
  /** 4位の掘り下げの元（1つ古い版の1位の語。いちばん古い版は同じ版の1位） */
  fromIndex: HeadSpec
  /** 5位のつながる言葉（1つ古い版の2位の語。いちばん古い版は同じ版の2位） */
  prevLearning: HeadSpec
  oldest: boolean
  /** 名前の札の番号（データの辞典の項目の URL に使う） */
  k: number
}

function namesAt(k: number, oldest: boolean): EditionNames {
  const index = indexTerm(tokenAt(k))
  const learning = learningTerm(tokenAt(k + 1))
  return {
    index,
    learning,
    person: personTerm(tokenAt(k + 2), k),
    bond: bondTerm(tokenAt(k + 3)),
    mark: markTerm(tokenAt(k + 4)),
    nextBond: bondTerm(tokenAt(k + 2)),
    fromIndex: oldest ? index : indexTerm(tokenAt(k + 1)),
    prevLearning: oldest ? learning : learningTerm(tokenAt(k + 2)),
    oldest,
    k,
  }
}

// ---------- 言葉の元（順位ごとの形と文） ----------

interface SourceSpec {
  outlet: string
  title: string
  /** URL の FAKE_URL_PREFIX の後ろ */
  path: string
  publishedAt: string | null
  author?: string
  personMark?: 'notice-name'
  /** 資料の控えの本文（省くと FAKE_MATERIAL_BODY） */
  body?: string
}

type TriggerSpec =
  | {
      kind: 'trends'
      /** 急上昇の語（見出しの語と違う時は記録に残らない） */
      term: string
      atMs: number
      /** 候補の控えの時刻の形（ミリ秒か、配信の pubDate の文字） */
      atForm: 'ms' | 'pubDate'
      articles: { title: string; outletName: string }[]
    }
  | { kind: 'notice'; outlet: string; title: string; published: string; path: string; body: string }
  | { kind: 'staple'; via: StapleVia; from: HeadSpec | null }

interface RelatedSpec {
  term: TermSpec
  line: string
}

interface WordSpec {
  kind: WordKind
  subject: WordSubject
  field: Field
  head: HeadSpec
  asOf: string | null
  oneLine: string
  what: string
  why: string
  /** refs は sources の添え字 */
  now: NowPart[]
  view: { stances: Stance[]; split: string | null; paths: Path[] | null; note: string | null }
  related: RelatedSpec[]
  trigger: TriggerSpec
  sources: SourceSpec[]
  basis: { what: BasisMark; why: BasisMark }
  /** 利害の断りの maker（作り手の会社の名前が、急上昇の語・道しるべ・資料のどこかに出ている） */
  maker: boolean
  aiIsParty: boolean
  /** 探す語に足す言葉（無ければ null） */
  searchExtra: string | null
  prevDate: string | null
}

interface SpecContext {
  date: string
  slot: Slot
  editionId: string
  runStart: number
  names: EditionNames
  /** 作り物の範囲のいちばん古い日（makeFakeEdition は版の日付） */
  firstDate: string
}

/** 前に届けた日（版の40日前。その日が作り物の範囲に入る時は、範囲のいちばん古い日の前の日。どちらも30日の境より前） */
function prevDateOf(date: string, firstDate: string): string {
  const d = addDaysToDate(date, -40)
  return d < firstDate ? d : addDaysToDate(firstDate, -1)
}

/** 'YYYY-MM-DD' の「11月28日」 */
const mdText = (date: string): string => `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`

/** 一般の語のつながる言葉（作り物の文の一行。辞書の説明は最初に使った言葉の一行） */
const GENERAL = {
  stockPrice: {
    term: { term: '株価', aliases: [] },
    line: '会社の株が、市場で売り買いされる時の値段のこと。会社の調子の目安になります。',
  },
  investmentTrust: {
    term: { term: '投資信託', aliases: [] },
    line: '多くの人から集めたお金を、専門の会社がまとめて株や債券に分けて運用する仕組み。',
  },
  economy: {
    term: { term: '景気', aliases: [] },
    line: '物の売り買いやお金の動きが、全体として活発かどうかのようす。働き口にも関わります。',
  },
  genAi: {
    term: { term: '生成AI', aliases: ['生成系AI'] },
    line: '文章や絵、声などを、手本から学んで新しく作り出す AI のこと。使い道が広がっています。',
  },
  trainingData: {
    term: { term: '学習データ', aliases: [] },
    line: 'AI が覚えるために読む、たくさんの文章や画像のまとまり。中身で AI の癖が決まります。',
  },
  copyright: {
    term: { term: '著作権', aliases: [] },
    line: '文章や絵を作った人が持つ、使い方を決められる権利のこと。写す時は許しが要ります。',
  },
  dataCenter: {
    term: { term: 'データセンター', aliases: [] },
    line: 'たくさんのコンピューターを集めて、一日中動かしている建物。多くの電気を使います。',
  },
  minister: {
    term: { term: '大臣', aliases: [] },
    line: '国の省のいちばん上に立ち、仕事の向きを決めて責任を負う人。内閣の一員です。',
  },
  viceMinister: {
    term: { term: '副大臣', aliases: [] },
    line: '大臣を助け、大臣がいない時は代わりに仕事を受け持つ人。国会の議員が多く就きます。',
  },
  system: {
    term: { term: '〇〇制度', aliases: [] },
    line: '〇〇省が受け持つ、暮らしの手続きを助けるための作り物の制度。子育てや介護に関わります。',
  },
  pressConference: {
    term: { term: '記者会見', aliases: [] },
    line: '記者を集めて発表や説明をし、その場で質問に答える会のこと。中身が後で公開されることもあります。',
  },
  interestRate: {
    term: { term: '金利', aliases: [] },
    line: 'お金を借りた時に、借りた額に上乗せして払う割合のこと。預けた時の利子にも関わります。',
  },
  yieldRate: {
    term: { term: '利回り', aliases: [] },
    line: '払ったお金に対して、1年でどれだけの利子が得られるかの割合。債券の値段で変わります。',
  },
  centralBank: {
    term: { term: '中央銀行', aliases: [] },
    line: '国のお金を出し、金利のもとを決める役目を持つ特別な銀行。物の値段の安定をめざします。',
  },
  publicFinance: {
    term: { term: '財政', aliases: [] },
    line: '国や自治体が、税などで集めたお金をどう使うかのやりくり。予算の形で決まります。',
  },
  misinformation: {
    term: { term: '偽情報', aliases: [] },
    line: '本当ではないのに、本当のことのように広まってしまう情報。わざと作られることもあります。',
  },
  impersonation: {
    term: { term: 'なりすまし', aliases: [] },
    line: 'ほかの人のふりをして、相手をだましたり話したりすること。声や顔をまねる手口もあります。',
  },
} satisfies Record<string, RelatedSpec>

/** 1つ新しい版の4位の語（▽▽債 など）を、1位のつながる言葉にする時の一行 */
const BOND_LINE = '国が足りないお金を借りるために出す、作り物の証書のこと。利子を付けて返します。'
/** 1つ古い版の2位の語（△△学習 など）を、5位のつながる言葉にする時の一行 */
const LEARNING_LINE = 'AI に、少ない手本と短い説明から新しい仕事を覚えさせる学び方。'

/** 1位: 〇〇指数（いま話題・急上昇の語が同じ・道しるべ3件・maker・前にも・府省と辞典の裏付け） */
const indexWord = (c: SpecContext): WordSpec => {
  const X = c.names.index.term
  const noticeDate = addDaysToDate(c.date, -1)
  return {
    kind: 'trend',
    subject: 'term',
    field: 'economy',
    head: c.names.index,
    asOf: null,
    oneLine: '〇〇市場で売り買いされる会社の株価の動きを、1つの数にした作り物の指数。',
    what: `${X}は、〇〇市場で売り買いされている会社のうち、決まった数の会社の株価をもとに計算する作り物の株価指数です。基準の日の値を100として、いまの値がどれだけ上がったか、下がったかを示します。会社ごとの株価に、会社の大きさに応じた重みを付けて足し合わせるので、大きな会社の株価が動くと、指数も大きく動きます。値は取引のある日に何度も計算し直され、取引の終わりの値がその日の値になります。会社が市場から外れた時は、別の会社と入れ替えて計算を続けます。どの会社を入れるかは、年に一度見直されます。`,
    why: `株価指数は、市場全体の調子をひと目で知るための物差しです。${X}が上がっていれば、多くの会社の株が買われていて、この先の景気がよくなると見る人が多いと読めます。年金や投資信託の中には、${X}と同じ動きをめざして株を持つ物があり、指数の上がり下がりが、老後のためのお金や積み立ての額に関わります。株価指数は、会社の決算や為替の動き、海外の市場の動きでも上下します。ニュースでは、前の日と比べて何ポイント動いたかの形でよく伝えられますが、何割動いたかで見ると、ほかの日と比べやすくなります。一方で、指数は一部の大きな会社の動きに引っぱられやすく、市場全体のようすと食い違うこともあるので、指数だけで景気のよしあしを決めつけないことが大切です。`,
    now: [
      {
        t: 'checked',
        text: `〇〇省は、${X}の計算に使う会社の選び方を見直す案をまとめ、広く意見を集め始めたと発表しました。`,
        refs: [0],
      },
      {
        t: 'checked',
        text: '見直し案では、新しい産業の会社を入れる時期を早めることと、1つの会社の重みに上限を設けることが示されています。',
        refs: [0],
      },
      {
        t: 'ai',
        text: '株価指数の中身の見直しは、多くの国の市場で数年ごとに行われ、重みの上限もよく使われる工夫とされてきました。',
      },
      {
        t: 'ai',
        text: '計算のしかたを変える時は、前もって日付を決めて知らせ、売り買いの混乱を小さくするのがふつうでした。',
      },
      { t: 'point' },
    ],
    view: {
      stances: [
        {
          name: '選び方を広げる立場',
          lean: 'change',
          text: '指数に入る会社を増やし、新しい産業の会社も早めに入れれば、市場全体の姿に近づき、指数をもとにした積み立ても、一部の会社に偏りにくくなるという考えです。',
          refs: [],
        },
        {
          name: '今の選び方を保つ立場',
          lean: 'keep',
          text: '選び方を何度も変えると、過去の値と比べにくくなり、指数に合わせて株を持つ人の売り買いも増えるので、決まった基準を長く保つほうが頼りやすいという考えです。',
          refs: [],
        },
      ],
      split:
        '指数に、いまの市場の姿を早く映すことと、長い間比べられる物差しであることの、どちらを先にするかで考えが分かれます。どちらも、指数を頼りにする人を守ろうとする点は同じです。',
      paths: [
        {
          stance: 0,
          gain: '新しい産業の動きが、指数に早く表れるようになります。',
          cost: '過去の値と比べる時に、注意が要るようになります。',
        },
        {
          stance: 1,
          gain: '長い期間で比べやすい物差しが、そのまま保たれます。',
          cost: '新しい産業の重みが、指数に表れにくいままです。',
        },
      ],
      note: null,
    },
    related: [
      GENERAL.stockPrice,
      GENERAL.investmentTrust,
      GENERAL.economy,
      { term: c.names.nextBond, line: BOND_LINE },
      ...(c.names.oldest ? [{ term: c.names.bond, line: BOND_LINE }] : []),
    ],
    trigger: {
      kind: 'trends',
      term: X,
      atMs: c.runStart - 75 * MINUTE_MS,
      atForm: 'ms',
      articles: [
        { title: `${X}、3日続けて上がる`, outletName: '〇〇通信' },
        { title: `${FAKE_MAKER}の株が買われ、${X}を押し上げる`, outletName: '△△新聞' },
        { title: `${X}の会社の選び方、見直し案に意見を募る`, outletName: FAKE_ARTICLE_OUTLET },
      ],
    },
    sources: [
      {
        outlet: FAKE_CREDIT_OUTLETS.site,
        title: `${X}の計算に使う会社の選び方の見直し案について`,
        path: `notice/${c.editionId}/01-1`,
        publishedAt: `${noticeDate}T15:00+09:00`,
      },
      { outlet: FAKE_CREDIT_OUTLETS.ccBySa, title: '株価指数', path: 'dict/stock-index', publishedAt: null },
    ],
    basis: { what: { by: 'sources', refs: [1] }, why: { by: 'mixed', refs: [1] } },
    maker: true,
    aiIsParty: false,
    searchExtra: null,
    prevDate: prevDateOf(c.date, c.firstDate),
  }
}

/** 2位: △△学習（いま話題・急上昇の語が違う・道しるべなし・裏付けなし・maker と ai） */
const learningWord = (c: SpecContext): WordSpec => {
  const X = c.names.learning.term
  return {
    kind: 'trend',
    subject: 'term',
    field: 'digital',
    head: c.names.learning,
    asOf: c.date.slice(0, 7),
    oneLine: 'AI に、少ない手本から新しい仕事を覚えさせる作り物の学び方。',
    what: `${X}は、AI に新しい仕事を覚えさせる時に、たくさんの手本を集め直さず、少しの手本と短い説明だけで覚えさせる作り物の学び方です。すでに多くの文章で学んだ AI を土台にして、その上に新しい仕事の決まりを足していきます。手本を集める手間と、計算に使う電気を減らせる点が特徴です。決まった形の書類を読み分ける、問い合わせに答えるといった、型のある仕事に向くとされます。一方で、土台の AI がもともと持っている癖や誤りを、そのまま引き継ぎやすいとされます。`,
    why: `AI に仕事を覚えさせるには、これまで大量の手本と、大きな計算の設備が要りました。${X}のような学び方が広まると、大きな会社でなくても、自分たちの仕事に合わせた AI を作りやすくなります。役所や病院、小さな店でも AI を使う場面が増え、手続きや相談の窓口のようすが変わりえます。また、手本が少ない分、どの手本を選んだかで AI の答え方が大きく変わるので、選んだ手本を記録して、あとから確かめられるようにしておくことが大切になります。安く作れる分、使い始める前の確かめを省いてしまう心配も指摘されます。土台の AI の誤りや偏りが、多くの場所に同じように広がるおそれもあり、誰がどこまで確かめる責任を負うのかが問われます。`,
    now: [
      { t: 'ai', text: 'AI を少ない手本で覚えさせる工夫は、ここ数年で多くの研究や製品に取り入れられてきました。' },
      {
        t: 'ai',
        text: '大きな会社だけでなく、地域の役所や小さな会社が、自分たちの書類を手本にして AI を試す例も増えていました。',
      },
      {
        t: 'ai',
        text: '土台の AI の偏りを使う側でどう確かめるかや、どんな手本で覚えさせたかを示すしくみが、各地で話し合われていました。',
      },
      {
        t: 'ai',
        text: '手本の中に人の名前や住所が混ざらないよう、手本を選ぶ時の決まりを作る動きもありました。',
      },
      { t: 'point' },
    ],
    view: {
      stances: [
        {
          name: '使う前の確かめを義務にする立場',
          lean: 'change',
          text: '土台の AI の誤りが多くの場所に広がる前に、使う前に偏りや誤りを確かめる手順を決まりにし、確かめた結果を示させれば、使う人が安心して頼れるという考えです。',
          refs: [],
        },
        {
          name: '今の自主的な確かめを保つ立場',
          lean: 'keep',
          text: '新しい学び方は移り変わりが速く、決まりで手順を固めると工夫が止まりやすいので、作る側と使う側がそれぞれ確かめる今のやり方を続けるほうがよいという考えです。',
          refs: [],
        },
      ],
      split: '誤りや偏りが広がるのを先に防ぐことと、新しい工夫を試す速さを保つことの、どちらを重く見るかで考えが分かれます。',
      paths: [
        {
          stance: 0,
          gain: '使う人が、確かめ済みの AI を選んで、安心して使いやすくなります。',
          cost: '小さな作り手には、確かめの手間と費用が重くなります。',
        },
        {
          stance: 1,
          gain: '新しい学び方を、速く安く試し続けられます。',
          cost: '誤りや偏りに気づくのが、遅れることがあります。',
        },
      ],
      note: null,
    },
    related: [GENERAL.genAi, GENERAL.trainingData, GENERAL.copyright, GENERAL.dataCenter],
    trigger: {
      kind: 'trends',
      term: `${FAKE_MAKER}の新しい学び方`,
      atMs: c.runStart - 95 * MINUTE_MS,
      atForm: 'pubDate',
      articles: [],
    },
    sources: [],
    basis: { what: { by: 'ai', refs: [] }, why: { by: 'ai', refs: [] } },
    maker: true,
    aiIsParty: true,
    searchExtra: null,
    prevDate: null,
  }
}

/** 3位: □□ 一郎（いま話題・府省の発表から・人の言葉の1段目・探す語に足した言葉） */
const personWord = (c: SpecContext): WordSpec => {
  const X = c.names.person.term
  const noticeDate = addDaysToDate(c.date, -1)
  const noticePath = `notice/${c.editionId}/03`
  const noticeTitle = `${X}氏の〇〇大臣への就任について`
  const noticeAt = `${noticeDate}T15:00+09:00`
  const noticeBody = fakeNoticeBodyOf(X, '〇〇大臣')
  return {
    kind: 'trend',
    subject: 'person',
    field: 'politics',
    head: c.names.person,
    asOf: c.date.slice(0, 7),
    oneLine: '〇〇省の仕事をまとめる〇〇大臣に、新しく就いた作り物の政治家。',
    what: `${X}は、${mdText(noticeDate)}に〇〇大臣に就いた作り物の政治家です。〇〇省の発表によると、これまで△△県の議会の議員と、国の〇〇副大臣を務めてきました。〇〇大臣は、〇〇省の仕事をまとめる役目で、暮らしに関わる決まりの案を作り、国会で中身を説明します。省の中の部署に指示を出し、予算の案づくりにも関わります。国会の委員会では、議員の質問に答える場にも立ちます。内閣の一員として、ほかの大臣と話し合いながら、国の方針を決める場にも加わります。`,
    why: `大臣は、受け持つ省の仕事の向きを決め、予算の案や法律の案を国会に出す役目を持ちます。${X}が就いた〇〇大臣は、〇〇省が進めている〇〇制度の見直しを受け持ちます。〇〇制度は、子育てや介護の手続きにも関わる作り物の制度で、見直しの中身によって、手続きのしかたや、窓口で受けられる助けが変わることがあります。見直しは、窓口で働く人の数や、手続きに使う書類の形にも関わります。大臣が替わると、前の大臣が進めた案がそのまま続くとは限りません。新しい大臣が何を先にするかは、記者会見や国会での説明で少しずつ示されます。誰がどの役目に就いたかを知っておくと、その後のニュースの流れを追いやすくなります。ニュースで大臣の名前が出た時は、どの省の大臣かを確かめると、話の向きをつかみやすくなります。`,
    now: [
      {
        t: 'checked',
        text: `〇〇省は、${X}が〇〇大臣に就いたと発表し、就任の会見で〇〇制度の見直しを進める考えを示したとしています。`,
        refs: [0],
      },
      {
        t: 'checked',
        text: '△△庁は、〇〇制度の見直しの進め方について、次の年度の半ばまでに案をまとめるとしています。',
        refs: [1],
      },
      {
        t: 'ai',
        text: '大臣が替わった後は、最初の数か月で、受け持つ仕事のうち何を先にするかが示されることが多くありました。',
      },
      {
        t: 'ai',
        text: '新しい大臣の考えは、就任の後の最初の国会の質問の場で、より詳しく問われることが多くありました。',
      },
      { t: 'point' },
    ],
    view: {
      stances: [
        {
          name: '見直しを急ぐ立場',
          lean: 'change',
          text: '手続きがわかりにくく、窓口で助けを受けられない人がいるのなら、案を早くまとめて決まりを変え、困っている人に一日でも早く届くようにするべきだという考えです。',
          refs: [],
        },
        {
          name: '時間をかけて見直す立場',
          lean: 'keep',
          text: '決まりを急いで変えると、窓口の仕事や使う人の準備が追いつかず、かえって混乱しやすいので、試しを重ねてから少しずつ変えるほうが、結局は早く届くという考えです。',
          refs: [],
        },
      ],
      split:
        '困っている人に早く届けることと、決まりを変える時の混乱を小さくすることの、どちらを先にするかで考えが分かれます。どちらも、使う人の負担を減らそうとしています。',
      paths: [
        {
          stance: 0,
          gain: '新しい手続きの助けが、困っている人に早く届きます。',
          cost: '窓口や使う人の準備が、追いつかないことがあります。',
        },
        {
          stance: 1,
          gain: '窓口も使う人も、落ち着いて新しい形に慣れられます。',
          cost: '今の手続きの困りごとが、しばらく残ります。',
        },
      ],
      note: null,
    },
    related: [GENERAL.minister, GENERAL.viceMinister, GENERAL.system, GENERAL.pressConference],
    trigger: {
      kind: 'notice',
      outlet: FAKE_CREDIT_OUTLETS.site,
      title: noticeTitle,
      published: noticeAt,
      path: noticePath,
      body: noticeBody,
    },
    sources: [
      {
        outlet: FAKE_CREDIT_OUTLETS.site,
        title: noticeTitle,
        path: noticePath,
        publishedAt: noticeAt,
        personMark: 'notice-name',
        body: noticeBody,
      },
      {
        outlet: FAKE_CREDIT_OUTLETS.title,
        title: '〇〇制度の見直しの進め方',
        path: `notice/${c.editionId}/03-2`,
        publishedAt: noticeDate,
      },
    ],
    basis: { what: { by: 'sources', refs: [0] }, why: { by: 'mixed', refs: [1] } },
    maker: false,
    aiIsParty: false,
    searchExtra: '〇〇大臣',
    prevDate: null,
  }
}

/** 4位: ▽▽債（定番・前の言葉のつながる言葉から・立場3つ・PDL とリンクにしない社の裏付け） */
const bondWord = (c: SpecContext): WordSpec => {
  const X = c.names.bond.term
  return {
    kind: 'staple',
    subject: 'term',
    field: 'economy',
    head: c.names.bond,
    asOf: c.date.slice(0, 7),
    oneLine: '国がお金を借りる時に出し、決まった日に利子を付けて返す作り物の証書。',
    what: `${X}は、国が足りないお金を借りるために出す作り物の債券です。買った人は、決まった間ごとに利子を受け取り、決まった日に元のお金を返してもらいます。利子の割合は出す時に決まりますが、市場で売り買いされる値段によって、実際の利回りは毎日少しずつ変わります。多くは銀行や年金のお金を預かる所が買いますが、個人が買える物もあります。返す日までの長さによって、短い物と長い物があり、返す日まで10年の物の利回りは、金利の動きを見る時の目安としてよく使われます。`,
    why: `国の債券の利回りは、お金を借りる時の金利のもとになります。${X}の利回りが上がると、銀行が会社や家庭に貸す時の金利も上がりやすく、住宅のローンの返す額が増えることがあります。反対に利回りが下がると、お金を借りやすくなる一方で、預けたお金に付く利子は少なくなります。国の債券は安全な預け先として多くの所が持つため、その値段の動きは市場全体の空気も映します。利回りが急に動く時は、国がきちんと返せるかを市場が心配している印のこともあります。ニュースで利回りが上がったと聞いた時は、借りる人と預ける人のどちらに効く話かを分けて考えると、分かりやすくなります。国がたくさん借りれば、返すお金を将来の税でまかなうことになるので、今の世代と将来の世代の負担の分け方にも関わります。`,
    now: [
      {
        t: 'checked',
        text: `▽▽府は、次の年度に出す${X}の額の見通しを示し、前の年度より少し減らす考えだとしています。`,
        refs: [0],
      },
      {
        t: 'checked',
        text: `〇〇協会のまとめでは、${X}の利回りは、この1年でゆるやかに上がってきたとしています。`,
        refs: [1],
      },
      {
        t: 'checked',
        text: '▽▽府は、返す日まで長い物の割合を少し増やし、借り換えの手間を減らすとしています。',
        refs: [0],
      },
      {
        t: 'ai',
        text: '国の債券の利回りは、物の値段の上がり方や、中央銀行の金利の決め方に合わせて動いてきました。借りる額の見通しは、予算の案と一緒に示されることが多くありました。',
      },
      { t: 'point' },
    ],
    view: {
      stances: [
        {
          name: '借りる額を減らす立場',
          lean: 'change',
          text: '借りる額を減らせば、将来の世代が返すお金の重さが軽くなり、利回りが急に上がる心配も小さくなるという考えです。',
          refs: [],
        },
        {
          name: '今の借り方を保つ立場',
          lean: 'keep',
          text: '景気が弱い時に借りる額を急に減らすと、国の仕事や暮らしの助けが細り、かえって税の入りも減りうるという考えです。',
          refs: [],
        },
        {
          name: '使い道で決める立場',
          lean: 'other',
          text: '額の多い少ないより、借りたお金を将来の役に立つ物に使うか、毎年の出費に使うかで、よしあしを決めるべきだという考えです。',
          refs: [],
        },
      ],
      split: '将来の世代の負担を先に軽くするか、今の景気と暮らしを先に支えるかで、考えが分かれます。',
      paths: [
        { stance: 0, gain: '将来の世代が返す重さが軽くなります。', cost: '今の国の仕事や助けが細りやすくなります。' },
        { stance: 1, gain: '今の暮らしの助けが、そのまま保たれます。', cost: '将来の世代が返す額は増えていきます。' },
        { stance: 2, gain: '使い道を確かめる目が育ちます。', cost: '何が役に立つかで、意見がまとまりにくくなります。' },
      ],
      note: null,
    },
    related: [GENERAL.interestRate, GENERAL.yieldRate, GENERAL.centralBank, GENERAL.publicFinance],
    trigger: { kind: 'staple', via: 'deepen', from: c.names.fromIndex },
    sources: [
      {
        outlet: FAKE_CREDIT_OUTLETS.pdl,
        title: `次の年度の${X}の発行の見通し`,
        path: `notice/${c.editionId}/04-1`,
        publishedAt: addDaysToDate(c.date, -3),
      },
      {
        outlet: FAKE_CREDIT_OUTLETS.noLink,
        title: `${X}の利回りの動き`,
        path: `notice/${c.editionId}/04-2`,
        publishedAt: `${addDaysToDate(c.date, -2)}T10:00+09:00`,
      },
    ],
    basis: { what: { by: 'mixed', refs: [0] }, why: { by: 'ai', refs: [] } },
    maker: false,
    aiIsParty: false,
    searchExtra: null,
    prevDate: null,
  }
}

/** 5位: ◇◇透かし（定番・分野の巡りか基本の言葉・note・ai だけ・CC0 と CC BY の裏付け） */
const markWord = (c: SpecContext): WordSpec => {
  const X = c.names.mark.term
  const L = c.names.prevLearning.term
  return {
    kind: 'staple',
    subject: 'term',
    field: 'digital',
    head: c.names.mark,
    asOf: null,
    oneLine: 'AI が作った絵や声に見えない印を入れ、見分けやすくする作り物の技術。',
    what: `${X}は、AI が作った絵や声、文章に、人の目や耳では気づかない印を入れておき、あとで専用の道具で調べると、AI が作った物だと分かるようにする作り物の技術です。印は、絵の色のわずかな違いや、声の高さの細かい揺れとして入れられます。絵を少し切り取ったり色を変えたりしても残るように作られますが、強く手を加えると消えることもあります。入れた印は作る会社の決めた形で記録され、道具はその記録と照らし合わせます。作る側が印を入れ、見る側が道具で確かめる、という2つの手順で働きます。`,
    why: `AI が本物そっくりの絵や声を作れるようになり、写真や録音が、本当にあった事の証しになるとは言いにくくなっています。${X}のような印があれば、ニュースの写真や電話の声が、AI の作った物かを確かめる手がかりになります。選挙や災害の時には、偽の写真や声が速く広まりやすく、確かめる手がかりがあるかどうかで、受け取る側の判断が変わります。AI の作った絵だと分かれば、使ってよい範囲を確かめる手がかりにもなり、著作権の話し合いにも役立つとされます。偽の情報やなりすましの被害を減らす助けになる一方で、印を消したり、偽の印を付けたりする手口もありうるので、印だけで本物かどうかを決められるわけではありません。`,
    now: [
      { t: 'checked', text: `△△データの記録では、${X}の決まりの最初の版は、2年前に公開されたとされています。`, refs: [0] },
      {
        t: 'checked',
        text: `□□ボイスの記事は、${X}を使う会社が増える一方で、確かめる道具がまだそろっていないと伝えています。`,
        refs: [1],
      },
      {
        t: 'checked',
        text: '同じ記事は、印を確かめる道具を、誰でも使える形で公開する動きもあるとしています。',
        refs: [1],
      },
      { t: 'ai', text: `${L}のような新しい学び方で作られた絵にも、印を入れる工夫が考えられてきました。` },
      {
        t: 'ai',
        text: '写真を扱う会社や放送の会社の間では、撮った時の記録を写真に付けて残す工夫も話し合われてきました。',
      },
    ],
    view: {
      stances: [],
      split: null,
      paths: null,
      note: '印が見つからないことは、AI が作っていない証しにはなりません。印を入れない道具や、印を消した物もあるからです。反対に、印がある物でも、作った後に人が手を加えていることがあり、印は作り始めに使った道具を示すだけのこともあります。ニュースで「AI の印があった」と出た時は、誰がどの道具で確かめたのかを一緒に見ると、読み違えにくくなります。また、印の仕組みは作る会社や国ごとに違い、ある道具では読めない印もあります。確かめた道具の名前と日が添えられているかを見ておくと、写真や声の確かさを考える手がかりになります。印のある無しは、確かさを考える材料の1つで、ほかの材料と合わせて見ることが大切です。特に、何度も送り直された絵や声は、途中で印が薄れていることがあります。',
    },
    related: [GENERAL.genAi, GENERAL.misinformation, { term: c.names.prevLearning, line: LEARNING_LINE }, GENERAL.impersonation],
    trigger: { kind: 'staple', via: c.slot === '12' ? 'field' : 'basic', from: null },
    sources: [
      {
        outlet: FAKE_CREDIT_OUTLETS.cc0,
        title: `${X}の項目`,
        path: `data/q${1000 + c.names.k + 4}`,
        publishedAt: null,
      },
      {
        outlet: FAKE_CREDIT_OUTLETS.ccBy,
        title: 'AI の作った絵に印を入れる取り組み',
        path: `voices/${c.editionId}/05-2`,
        publishedAt: addDaysToDate(c.date, -2),
        author: FAKE_CREDIT_AUTHOR,
      },
    ],
    basis: { what: { by: 'sources', refs: [1] }, why: { by: 'ai', refs: [] } },
    maker: false,
    aiIsParty: true,
    searchExtra: null,
    prevDate: null,
  }
}

/** 版の順位の順の言葉（いま話題3・定番2） */
const LAYOUT: readonly ((c: SpecContext) => WordSpec)[] = [indexWord, learningWord, personWord, bondWord, markWord]

/** 30日より前に届けた語の「また話題に」の行（いちばん新しい版と makeFakeEdition。前の言葉は30日の内に無いので wordId は null） */
export const FAKE_AGAIN_LEDGER = {
  term: '△△条約',
  oneLine: '△△国と□□国が結んだ、川の水の分け方を決めた作り物の約束。',
} as const

function ledgerAgainOf(o: { date: string; slot: Slot }, runStart: number): AgainEntry {
  const editionId = editionIdOf(o.date, o.slot)
  return {
    termId: termIdOf(FAKE_AGAIN_LEDGER.term),
    term: FAKE_AGAIN_LEDGER.term,
    oneLine: FAKE_AGAIN_LEDGER.oneLine,
    wordId: null,
    at: jstDateTimeOf(runStart - 50 * MINUTE_MS),
    articles: [
      {
        title: `${FAKE_AGAIN_LEDGER.term}の話し合い、次の会合の日取りが決まる`,
        outletName: '□□放送',
        url: `${FAKE_URL_PREFIX}news/${editionId}/again-1`,
      },
    ],
  }
}

// ---------- 言葉を組み立てる（コネクタの組み立ての出力の形） ----------

/** 語の中身が同じか（rev を除く。src/domain/assemble.ts の組み立てと同じ見比べ） */
const sameEntry = (a: TermEntry, b: TermEntry): boolean =>
  a.termId === b.termId &&
  a.key === b.key &&
  a.term === b.term &&
  a.explanation === b.explanation &&
  a.asOf === b.asOf &&
  a.reading === b.reading &&
  a.aliases.length === b.aliases.length &&
  a.aliases.every((x, i) => x === b.aliases[i])

interface WordBuild {
  word: WordItem
  kept: FakeWordKept
}

function wordOf(
  spec: WordSpec,
  base: Pick<WordItem, 'v' | 'by' | 'ai' | 'model' | 'runId' | 'createdAt'>,
  c: SpecContext & { rank: number; committed: TermDictionary; run: readonly TermEntry[]; rng: FakeRng },
): WordBuild {
  const L = RECORD_LIMITS.word
  const effective = applyPack(c.committed, c.run)
  const entries: TermEntry[] = []
  // 見出しの語（辞書に無ければ新しい語、あれば説明を「一言で」・読み・時点にそろえ、違えば rev を上げる）
  const termId = termIdOf(spec.head.term)
  const had = effective.get(termId)
  let head: TermEntry
  if (!had) {
    head = {
      termId,
      key: spec.head.term,
      term: spec.head.term,
      aliases: [...spec.head.aliases],
      explanation: spec.oneLine,
      asOf: spec.asOf,
      rev: 1,
      reading: spec.head.reading,
    }
    entries.push(head)
  } else {
    const desired: TermEntry = { ...had, explanation: spec.oneLine, asOf: spec.asOf, reading: spec.head.reading }
    delete desired.retired
    if (sameEntry(had, desired)) head = had
    else {
      head = { ...desired, rev: (c.committed.get(termId)?.rev ?? 0) + 1 }
      entries.push(head)
    }
  }
  // つながる言葉（辞書に無い語は、その一行を説明にして足す。表記・時点・別名は辞書の写し）
  const related: RelatedWord[] = spec.related.map((r) => {
    const id = termIdOf(r.term.term)
    let entry = effective.get(id) ?? entries.find((e) => e.termId === id)
    if (!entry) {
      entry = {
        termId: id,
        key: r.term.term,
        term: r.term.term,
        aliases: [...r.term.aliases],
        explanation: r.line,
        asOf: null,
        rev: 1,
      }
      entries.push(entry)
    }
    return { termId: id, term: entry.term, line: r.line, asOf: entry.asOf, aliases: entry.aliases.slice(0, L.aliases) }
  })
  // 説明の裏付けと資料の控え（読んだ日は控えを取った日）
  const fetchedAt = c.runStart + 20 * MINUTE_MS
  const materials: FakeMaterial[] = []
  const sources: Source[] = spec.sources.map((s, i) => {
    const url = `${FAKE_URL_PREFIX}${s.path}`
    materials.push({
      ref: fakeMaterialRefOf(c.rank, i),
      url,
      title: s.title,
      published: s.publishedAt,
      bodyChars: FAKE_BODY_CHARS,
      read: true,
      outlet: s.outlet,
      fetchedAt: fetchedAt + i * MINUTE_MS,
      body: s.body ?? FAKE_MATERIAL_BODY,
      ...(s.author !== undefined ? { author: s.author } : {}),
      personMark: s.personMark ?? null,
    })
    return {
      outlet: s.outlet,
      title: s.title,
      url,
      publishedAt: s.publishedAt,
      publishedNote: s.publishedAt === null ? PUBLISHED_UNKNOWN_NOTE : null,
      via: null,
      ...(s.author !== undefined ? { author: s.author } : {}),
      readAt: c.date,
    }
  })
  // 拾ったきっかけと候補の控え
  let trigger: Trigger
  let articles: GuideArticle[] = []
  let candidate: FakeCandidate | null = null
  const t = spec.trigger
  if (t.kind === 'trends') {
    const url = `${FAKE_URL_PREFIX}trends/${c.editionId}`
    articles = t.articles.map((a, i) => ({ ...a, url: `${FAKE_URL_PREFIX}news/${c.editionId}/${pad2(c.rank)}-${i + 1}` }))
    trigger = { kind: 'trends', geo: 'JP', term: t.term === spec.head.term ? t.term : null, at: jstDateTimeOf(t.atMs), url }
    candidate = {
      ref: fakeCandidateRefOf(c.rank),
      kind: 'trends',
      term: t.term,
      at: t.atForm === 'ms' ? t.atMs : new Date(t.atMs).toUTCString(),
      url,
      articles: articles.map((a) => ({ ...a })),
    }
  } else if (t.kind === 'notice') {
    const url = `${FAKE_URL_PREFIX}${t.path}`
    trigger = { kind: 'notice', outlet: t.outlet, title: t.title, at: t.published, url }
    candidate = {
      ref: fakeCandidateRefOf(c.rank),
      kind: 'notice',
      outlet: t.outlet,
      title: t.title,
      published: t.published,
      url,
      body: t.body,
    }
  } else {
    const from = t.from === null ? null : effective.get(termIdOf(t.from.term))
    if (from === undefined) throw new Error(`作り物の版 ${c.editionId} の${c.rank}位の掘り下げの元の語が辞書にありません`)
    trigger = { kind: 'staple', via: t.via, from: from === null ? null : { termId: from.termId, term: from.term } }
  }
  const searchQuery = spec.searchExtra === null ? head.term : `${head.term}（${spec.searchExtra}）`
  const word: WordItem = {
    id: '',
    ...base,
    editionId: c.editionId,
    rank: c.rank,
    kind: spec.kind,
    subject: spec.subject,
    field: spec.field,
    word: head.term,
    termId,
    reading: spec.head.reading,
    aliases: head.aliases.slice(0, L.aliases),
    asOf: spec.asOf,
    oneLine: spec.oneLine,
    what: spec.what,
    why: spec.why,
    now: spec.now.map((p): NowPart => (p.t === 'checked' ? { ...p, refs: [...p.refs] } : { ...p })),
    view: {
      stances: spec.view.stances.map((s) => ({ ...s, refs: [...s.refs] })),
      split: spec.view.split,
      paths: spec.view.paths === null ? null : spec.view.paths.map((p) => ({ ...p })),
      note: spec.view.note,
    },
    related,
    trigger,
    articles,
    searchQuery,
    sources,
    basis: {
      what: { by: spec.basis.what.by, refs: [...spec.basis.what.refs] },
      why: { by: spec.basis.why.by, refs: [...spec.basis.why.refs] },
    },
    aiAsOf: aiAsOfOf(c.date),
    interest: [...(spec.maker ? (['maker'] as const) : []), ...(spec.aiIsParty ? (['ai'] as const) : [])],
    prevDate: spec.prevDate,
    check: { claims: c.rng.int(8, 24), fixed: c.rng.int(0, 2), model: FAKE_CHECK_MODEL },
  }
  word.id = topicIdOf(word)
  return { word, kept: { candidate, materials, entries } }
}

/** AI の知識の時点（回に1つ。作り物は版の日付の半年ほど前の年月） */
const aiAsOfOf = (date: string): string => addDaysToDate(date, -183).slice(0, 7)

// ---------- 版を組み立てる ----------

/** 回を始めた時刻（枠の時刻の 104分前。12:00版は 10:16、20:00版は 18:16。docs/SCHEDULE.md） */
const RUN_LEAD_MINUTES = 104
const runStartOf = (date: string, slot: Slot): number => slotTimeMs(date, slot) - RUN_LEAD_MINUTES * MINUTE_MS

/** 回の id（src/domain/ids.ts の runIdAt。乱数は種から） */
const runIdOf = (ms: number, rng: FakeRng): string => runIdAt(ms, rng.chars(4))

/** 前の枠の時刻（候補を集めた窓の頭） */
function prevSlotTimeOf(date: string, slot: Slot): number {
  return slot === '12' ? slotTimeMs(addDaysToDate(date, -1), '20') : slotTimeMs(date, '12')
}

interface BuildOptions extends FakeEditionOptions {
  /** いちばん新しい版から数えた番号（名前の札をずらす） */
  k: number
  /** 何日分かのいちばん古い版か（1つの版だけの時も。掘り下げの元とつながる言葉を同じ版の語にする） */
  oldest: boolean
  /** 作り物の範囲のいちばん古い日（前に届けた日を範囲の外にする） */
  firstDate: string
  /** 辞書の今の形（この版より前の束を重ねた物） */
  committed: TermDictionary
  /** また話題に の行（回を始めた時刻から作る） */
  again: (runStart: number) => AgainEntry[]
}

/** 同じ語の entry を1つにする（見出しにした語の、読みのある物を選ぶ。束の語の並びは初めに出た順） */
function mergeEntries(list: readonly TermEntry[]): TermEntry[] {
  const out = new Map<string, TermEntry>()
  for (const e of list) {
    const had = out.get(e.termId)
    if (!had || (had.reading === undefined && e.reading !== undefined)) out.set(e.termId, e)
  }
  return [...out.values()]
}

function buildEdition(o: BuildOptions): FakeEdition {
  const { date, slot, seed } = o
  const editionId = editionIdOf(date, slot)
  const runStart = runStartOf(date, slot)
  const base = {
    v: 2 as const,
    by: 'connector' as const,
    ai: 'claude' as const,
    model: FAKE_MODEL,
    runId: runIdOf(runStart, fakeRng(`${seed}/run`)),
  }
  const ctx: SpecContext = { date, slot, editionId, runStart, names: namesAt(o.k, o.oldest), firstDate: o.firstDate }
  let run: TermEntry[] = []
  const topics: WordItem[] = []
  const kept: Record<string, FakeWordKept> = {}
  LAYOUT.forEach((layout, i) => {
    const rank = i + 1
    const rng = fakeRng(`${seed}/word-${pad2(rank)}`)
    const createdAt = runStart + (40 + rank * 4) * MINUTE_MS + rng.int(0, 59) * 1000
    const built = wordOf(layout(ctx), { ...base, createdAt }, { ...ctx, rank, committed: o.committed, run, rng })
    run = [...run, ...built.kept.entries]
    topics.push(built.word)
    kept[built.word.id] = built.kept
  })
  const entries = mergeEntries(run)
  if (entries.length > RECORD_LIMITS.termPack.entries)
    throw new Error(`作り物の版 ${editionId} の束の語の数が ${entries.length} です（${RECORD_LIMITS.termPack.entries}まで）`)
  const createdAt = slotTimeMs(date, slot) - 5 * MINUTE_MS
  const connector = { ...base, v: 1 as const, createdAt }
  // 辞書の束は、版と同じ commit の頭に書く（words はこの版の言葉だけ。作り直しの設計の 2.7）
  const termPack: TermPack = {
    id: termPackIdOf(editionId, entries),
    ...connector,
    editionId,
    entries,
    words: topics.map((t) => ({ termId: t.termId, kind: t.kind, field: t.field, related: t.related.map((r) => r.termId) })),
  }
  const er = fakeRng(`${seed}/edition`)
  const edition: Edition = {
    id: editionId,
    ...connector,
    date,
    slot,
    order: topics.map((t) => t.id),
    candidateCount: er.int(20, 60),
    notChosen: [],
    window: { since: jstDateTimeOf(prevSlotTimeOf(date, slot)), until: jstDateTimeOf(runStart) },
    usage: er.next() < 0.25 ? null : { tokens: er.int(300, 650) * 1000, toolCalls: er.int(60, 140), minutes: er.int(50, 95) },
    again: o.again(runStart),
  }
  const scenes = Object.fromEntries(
    Object.entries(FAKE_TOPIC_SCENES).map(([scene, rank]) => [scene, topics[rank - 1].id]),
  ) as Record<FakeTopicScene, string>
  return { edition, topics, termPack, scenes, kept }
}

// ---------- 何日分かの版（作れなかった枠・訂正・また話題に・30日の網） ----------

export interface FakeMonthOptions {
  /** いちばん新しい版の日付（'YYYY-MM-DD'。日本時間。ふつうは今日） */
  until: string
  /**
   * 何日分か（3〜FAKE_MONTH_MAX_DAYS（724）の整数。31以上なら、いちばん古い日の版は until から見て30日の境の外。60以上なら、古い版の見出しの
   * 語に記号3つの札を使う。41以上なら、新しい版の 前にも（prevDate）は範囲のいちばん古い日の前の日）
   */
  days: number
  /** 乱数の種（省くと 'fake-month'） */
  seed?: string
  /** until の日の最後の枠（省くと '20'。'12' なら until の 20:00版を作らない） */
  untilSlot?: Slot
  /** 足す場面（画面の見本と E2E。FAKE_MONTH_EXTRAS。省くと何も足さない） */
  extras?: readonly FakeMonthExtra[]
}

/**
 * makeFakeMonth に足せる場面。どれも既定の記録（言葉・訂正・作れなかった印）の id・中身を変えず、足すか、いちばん新しい版の記録の形の版か
 * order を替えるだけ:
 * - failsNext: untilSlot の次の枠（いちばん新しい枠）に、作れなかった印（使用量の上限）だけを足す（その枠には版を作らない）
 * - newerTopic: いちばん新しい版の5位の言葉の記録を v: 3 にする（id は変えない。言葉の知っている版 2 より新しい「新しい形の記録」の場面）
 * - newerEdition: いちばん新しい版の記録を v: 2 にする（言葉はそのまま。いちばん新しい枠が新しい形の記録の場面）
 * - longWord: いちばん新しい版の order の後ろに、上限いっぱいの言葉（RECORD_LIMITS.word の境目ちょうど。1位の言葉の形を写した物）を
 *   1つ足す（6語目。送る直前の確かめ checkWord で断る物は無く、決まりの範囲の外の知らせは出る。画面の長い文の確かめに使う）
 * - newerValues: いちばん新しい版の order の後ろに、後の版のコネクタが作った言葉（知らない決まった値（kind・field・lean・basis の by・
 *   interest）・知らない欄・知らない種類の「いま世界では」の文・一覧に無い社の出典（リンクにならない））を1つ足す
 *   （longWord の後ろ。記録の形の版は 2 のまま。checkWord は知らない値で断るが、アプリの repairWord は知らない値を残して出す）
 * - connectorRejects: いちばん新しい版の order の後ろ（newerValues の後ろ）に、コネクタなら断る形の言葉を2つ足す（記録の形の版は 2 のまま。
 *   checkWord は断るが、アプリの repairWord は直して出す）。noView は1位の言葉を写し、立場が1つ（AI の見方の所を出さない）・急上昇の語が
 *   見出しの語と違う（きっかけの語を出さない）・無い出典を指す refs（捨てる）。noPaths は4位の言葉（立場3つ）を写し、進む先が2つだけ
 *   （進む先だけを出さない。立場と分かれ目は出す）
 * - longWordTop: いちばん新しい版の order と topics の頭（上の3語の1つ目）に、上限いっぱいの言葉（longWord と同じ形で、語・別名・立場・
 *   つながる言葉・出典の題と URL の札が違う物。見出しの語は RECORD_LIMITS.word の境目ちょうどの 40字）を1つ足す（版の一覧の行・トップの
 *   カードで、長い語が語の並びの頭に出る場面。longWord は6語目なので、版の一覧の行では「ほか n語」に入って見えない）。ほかの場面を決め
 *   終えた後に足すので、既定の5語・ほかの extras の言葉の id・中身・順位は変えない。記録の順位の数（rank）は、足した言葉の後ろの番号
 *   （order の長さ＋1。ほかの言葉と重ねない）で、order の頭の位置とは合わない（アプリは順位の数を出さず、order の順に並べる）
 * newerTopic・newerEdition の記録は、送る直前の確かめ（checkWord・checkEdition）の v で断られる（アプリより新しいコネクタの記録の見本）。
 * 足した言葉は辞書の束（termPack）に入れない（アプリは束を受け取らない）。控え（kept）は longWord・longWordTop だけが持つ
 * （src/test/fixtures/fakeInputs.ts で書く係の入力に戻し、組み立てが境目ちょうどの字数の文を切らずに同じ記録に戻す事を確かめる。
 * newerValues・connectorRejects は組み立てでは作れない形なので控えを持たない）
 */
export const FAKE_MONTH_EXTRAS = [
  'failsNext',
  'newerTopic',
  'newerEdition',
  'longWord',
  'newerValues',
  'connectorRejects',
  'longWordTop',
] as const
export type FakeMonthExtra = (typeof FAKE_MONTH_EXTRAS)[number]

/** 足した場面の id（extras を渡した物だけ） */
export interface FakeMonthExtraScenes {
  /** failsNext: 作れなかった印だけを足した枠の版の id */
  failsNext?: string
  /** newerTopic: v: 3 にした言葉の id */
  newerTopic?: string
  /** newerEdition: v: 2 にした版の id */
  newerEdition?: string
  /** longWord: いちばん新しい版に足した、上限いっぱいの言葉の id */
  longWord?: string
  /** newerValues: いちばん新しい版に足した、知らない値・欄のある言葉の id */
  newerValues?: string
  /** connectorRejects: いちばん新しい版に足した、コネクタなら断る形の言葉の id（noView = 立場1つ、noPaths = 進む先が立場の数より少ない） */
  connectorRejects?: { noView: string; noPaths: string }
  /** longWordTop: いちばん新しい版の order の頭に足した、上限いっぱいの言葉の id */
  longWordTop?: string
}

export interface FakeMonthScenes {
  /** 作れなかった枠の版の id（版の記録は無く、作れなかった印だけがある。reasonKind: 'quota'） */
  failedEditionId: string
  /** 訂正を付けた言葉の id */
  corrections: {
    /** 1つ新しい版の回の中で足した訂正が1つある言葉（2つ目に新しい版の3位） */
    once: string
    /** 訂正が2つある言葉（いちばん新しい版の4位。2つ目は1つ目の訂正の誤りを正す） */
    twice: string
    /** いちばん古い版の1位（days が31以上なら、until から見て30日の境の外） */
    oldest: string
  }
  /**
   * 説明が新しくなった語（いちばん新しい版の4位の語。1つ前の版の1位のつながる言葉で足した時は時点が null・一行の説明の rev 1、
   * いちばん新しい版で見出しにして、時点が版の年月・「一言で」の説明・読みの rev 2）
   */
  changingTerm: { key: string; termId: string; asOfBefore: string | null; asOfAfter: string; changedIn: string }
  /** 30日の網（つながる言葉で前の版の言葉どうしがつながる。作り直しの設計の 3.4） */
  net: {
    /** いちばん新しい版の4位（掘り下げ）と、その語をつながる言葉に持つ1つ前の版の1位（前の言葉から） */
    deepen: { wordId: string; termId: string; fromWordId: string }
    /** いちばん新しい版の5位のつながる言葉の、1つ前の版の2位の語（押すと、その言葉の詳細） */
    toWord: { fromWordId: string; termId: string; wordId: string }
    /** いちばん新しい版の1位のつながる言葉の、まだ見出しにしていない語（押すと言葉の箱） */
    notYet: { fromWordId: string; termId: string }
  }
  /** いちばん新しい版の「また話題に」の行（30日の内の前の言葉の行と、30日より前に届けた語の行） */
  again: { editionId: string; word: { termId: string; wordId: string }; ledgerTermId: string }
  /** 足した場面（extras を渡した時だけある） */
  extras?: FakeMonthExtraScenes
}

export interface FakeMonth {
  /** 作れた版（古い順） */
  editions: FakeEdition[]
  /** 作れなかった印 */
  editionFails: EditionFail[]
  /** 訂正（作った順） */
  corrections: CorrectionRecord[]
  scenes: FakeMonthScenes
}

const QUOTA_REASON = '使用量の上限に届いたため、この回は版を作れませんでした'

/** 何日分かの作り物の版（古い順） */
export function makeFakeMonth(opts: FakeMonthOptions): FakeMonth {
  const { until, days, seed = 'fake-month', untilSlot = '20' } = opts
  const extras = new Set<FakeMonthExtra>(opts.extras ?? [])
  for (const x of extras)
    if (!(FAKE_MONTH_EXTRAS as readonly string[]).includes(x)) throw new RangeError(`知らない extras です（${String(x)}）`)
  if (!isYmd(until)) throw new RangeError(`until は 'YYYY-MM-DD' にしてください（${until}）`)
  if (!Number.isInteger(days) || days < 3 || days > FAKE_MONTH_MAX_DAYS)
    throw new RangeError(`days は3〜${FAKE_MONTH_MAX_DAYS}の整数にしてください（${days}。名前の札が足りる日数まで）`)
  const failedEditionId = editionIdOf(addDaysToDate(until, -1), '12')
  const slots: { date: string; slot: Slot }[] = []
  for (let i = days - 1; i >= 0; i--) {
    const date = addDaysToDate(until, -i)
    for (const slot of SLOT_VALUES)
      if (!(i === 0 && slot === '20' && untilSlot === '12') && editionIdOf(date, slot) !== failedEditionId)
        slots.push({ date, slot })
  }
  const editions: FakeEdition[] = []
  let committed: TermDictionary = new Map()
  slots.forEach(({ date, slot }, i) => {
    const editionId = editionIdOf(date, slot)
    const ed = buildEdition({
      date,
      slot,
      seed: `${seed}/${editionId}`,
      k: slots.length - 1 - i,
      oldest: i === 0,
      firstDate: slots[0].date,
      committed,
      again: () => [],
    })
    committed = applyPack(committed, ed.termPack.entries)
    editions.push(ed)
  })
  // 作れなかった枠（使用量の上限。版の記録の代わりに印を足す。docs/SPEC.md の 4.7・7.2）
  const failOf = (date: string, slot: Slot, runSeed: string): EditionFail => {
    const fail = {
      editionId: editionIdOf(date, slot),
      runId: runIdOf(runStartOf(date, slot), fakeRng(runSeed)),
      reasonKind: 'quota' as const,
      reason: QUOTA_REASON,
    }
    return {
      id: editionFailIdOf(fail),
      v: 1,
      createdAt: slotTimeMs(date, slot) - 2 * MINUTE_MS,
      by: 'connector',
      ai: 'claude',
      model: FAKE_MODEL,
      ...fail,
    }
  }
  const editionFails = [failOf(addDaysToDate(until, -1), '12', `${seed}/${failedEditionId}/run`)]

  const newest = editions[editions.length - 1]
  const second = editions[editions.length - 2]
  const oldest = editions[0]
  const rankOf = (e: FakeEdition, rank: number): WordItem => e.topics[rank - 1]

  // また話題に（いちばん新しい版。2つ前の版の1位の語がまた急上昇に出た行と、30日より前に届けた語の行。〔問I〕の A）
  const runStart = runStartOf(newest.edition.date, newest.edition.slot)
  const back = editions[Math.max(0, editions.length - 3)]
  const backWord = rankOf(back, 1)
  const againWord: AgainEntry = {
    termId: backWord.termId,
    term: backWord.word,
    oneLine: backWord.oneLine,
    wordId: backWord.id,
    at: jstDateTimeOf(runStart - 55 * MINUTE_MS),
    articles: [
      {
        title: `${backWord.word}、また上がる`,
        outletName: '〇〇通信',
        url: `${FAKE_URL_PREFIX}news/${newest.edition.id}/again-2`,
      },
    ],
  }
  newest.edition = { ...newest.edition, again: [againWord, ledgerAgainOf(newest.edition, runStart)] }

  // 訂正（docs/SPEC.md の 7.1 の「訂正」）: 2つ目に新しい版の3位に1つ（いちばん新しい版の回の中で、版の記録より前に足す）・
  // いちばん新しい版の4位に2つ（どちらも訂正だけの回で足し、2つ目は1つ目の誤りを正す。訂正は直さず、もう1つ足して正す）・
  // いちばん古い版の1位に1つ（その日の訂正だけの回。days が31以上なら、until から見て30日の境の外で、言葉と一緒に消える物）
  const cr = fakeRng(`${seed}/corrections`)
  const correction = (word: WordItem, text: string, createdAt: number, runId: string): CorrectionRecord => ({
    id: correctionIdOf({ topicId: word.id, text }),
    v: 1,
    createdAt,
    by: 'connector',
    ai: 'claude',
    model: FAKE_MODEL,
    runId,
    topicId: word.id,
    editionId: word.editionId,
    text,
  })
  const once = rankOf(second, 3)
  const twice = rankOf(newest, 4)
  const old = rankOf(oldest, 1)
  const firstAt = newest.edition.createdAt + 40 * MINUTE_MS
  const secondAt = newest.edition.createdAt + 90 * MINUTE_MS
  const oldAt = oldest.edition.createdAt + 6 * 60 * MINUTE_MS
  const corrections = [
    correction(old, `${old.word}の基準の日の値を100と書きましたが、正しくは1,000でした`, oldAt, runIdOf(oldAt, cr)),
    correction(
      once,
      `${once.word}氏がこれまで務めた役目を国の〇〇副大臣と書きましたが、正しくは〇〇省の政務官でした`,
      newest.edition.createdAt - 30 * MINUTE_MS,
      newest.edition.runId,
    ),
    correction(
      twice,
      `${twice.word}の額を前の年度より少し減らす考えだと書きましたが、正しくは前の年度と同じ額にする考えでした`,
      firstAt,
      runIdOf(firstAt, cr),
    ),
    correction(
      twice,
      `先の訂正は誤りで、${twice.word}の額は前の年度より少し減らす考えで合っていました`,
      secondAt,
      runIdOf(secondAt, cr),
    ),
  ]

  // 足す場面（既定の記録を作り終えた後に足す。乱数の並びを変えず、既定の記録の id・中身を変えない）
  const extraScenes: FakeMonthExtraScenes = {}
  if (extras.has('failsNext')) {
    const last = slots[slots.length - 1]
    const next =
      last.slot === '12' ? { date: last.date, slot: '20' as const } : { date: addDaysToDate(last.date, 1), slot: '12' as const }
    const editionId = editionIdOf(next.date, next.slot)
    editionFails.push(failOf(next.date, next.slot, `${seed}/${editionId}/run`))
    extraScenes.failsNext = editionId
  }
  // addWord で後ろに足す言葉（いちばん新しい版の order の後ろ。既定の5語の id・中身は変えない）。そのうち控えを持つのは longWord だけ
  // （longWordTop は下で order の頭に足し、控えを持つ）
  const addWord = (word: WordItem, kept?: FakeWordKept): string => {
    newest.topics.push(word)
    newest.edition = { ...newest.edition, order: [...newest.edition.order, word.id] }
    if (kept) newest.kept[word.id] = kept
    return word.id
  }
  const nextRank = () => newest.edition.order.length + 1
  if (extras.has('longWord')) {
    const base = rankOf(newest, 1)
    const built = longWordOf(base, newest.kept[base.id], nextRank())
    extraScenes.longWord = addWord(built.word, built.kept)
  }
  if (extras.has('newerValues')) extraScenes.newerValues = addWord(newerValuesWordOf(rankOf(newest, 1), nextRank()))
  if (extras.has('connectorRejects')) {
    const noView = addWord(noViewWordOf(rankOf(newest, 1), nextRank()))
    extraScenes.connectorRejects = { noView, noPaths: addWord(noPathsWordOf(rankOf(newest, 4), nextRank())) }
  }
  if (extras.has('newerTopic')) {
    // 記録の形の版だけを替える（id・中身は同じ。アプリは中身を読まずに「新しい形の記録」と出す）
    const i = NEWER_TOPIC_RANK - 1
    newest.topics[i] = { ...newest.topics[i], v: 3 } as unknown as WordItem
    extraScenes.newerTopic = newest.topics[i].id
  }
  if (extras.has('newerEdition')) {
    newest.edition = { ...newest.edition, v: 2 } as unknown as Edition
    extraScenes.newerEdition = newest.edition.id
  }

  const deepen = rankOf(newest, 4)
  const mark = rankOf(newest, 5)
  const index = rankOf(newest, 1)
  const learnedBefore = rankOf(second, 2)
  const notYetId = termIdOf(namesAt(0, editions.length === 1).nextBond.term)
  const notYet = index.related.find((r) => r.termId === notYetId)
  if (!notYet || editions.some((e) => e.topics.some((t) => t.termId === notYetId)))
    throw new Error('作り物の版のいちばん新しい版の1位に、まだ見出しにしていないつながる言葉がありません')
  // 上限いっぱいの言葉を順位の頭に（ほかの場面を決め終えた後。順位で引く rankOf・ほかの extras の言葉の順位を替えないように）
  if (extras.has('longWordTop')) {
    const built = longWordOf(index, newest.kept[index.id], nextRank(), LONG_WORD_TOP_LOOK)
    newest.topics.unshift(built.word)
    newest.edition = { ...newest.edition, order: [built.word.id, ...newest.edition.order] }
    newest.kept[built.word.id] = built.kept
    extraScenes.longWordTop = built.word.id
  }
  return {
    editions,
    editionFails,
    corrections: corrections.sort((a, b) => a.createdAt - b.createdAt),
    scenes: {
      failedEditionId,
      corrections: { once: once.id, twice: twice.id, oldest: old.id },
      changingTerm: {
        key: deepen.word,
        termId: deepen.termId,
        asOfBefore: rankOf(second, 1).related.find((r) => r.termId === deepen.termId)?.asOf ?? null,
        asOfAfter: deepen.asOf ?? '',
        changedIn: newest.edition.id,
      },
      net: {
        deepen: { wordId: deepen.id, termId: deepen.termId, fromWordId: rankOf(second, 1).id },
        toWord: { fromWordId: mark.id, termId: learnedBefore.termId, wordId: learnedBefore.id },
        notYet: { fromWordId: index.id, termId: notYet.termId },
      },
      again: {
        editionId: newest.edition.id,
        word: { termId: againWord.termId, wordId: backWord.id },
        ledgerTermId: termIdOf(FAKE_AGAIN_LEDGER.term),
      },
      ...(extras.size ? { extras: extraScenes } : {}),
    },
  }
}

/** extras の newerTopic が v: 3 にする、いちばん新しい版の言葉の順位（5位） */
const NEWER_TOPIC_RANK = 5

/** 文をちょうど n 字にする（label を「、」でつないで繰り返し、終わりを「。」にする。記号・改行・URL を含めない） */
function filledText(label: string, n: number): string {
  const unit = [...`${label}、`]
  const out: string[] = []
  while (out.length < n - 1) out.push(unit[out.length % unit.length])
  return `${out.join('')}。`.slice(0, n)
}

/** 語をちょうど n 字にする（label の後ろに、ひらがなの読みの見本を足す。終わりに句点を付けない） */
function fittedTerm(label: string, n: number): string {
  const pad = [...'ながいことばのみほん']
  const head = [...label].slice(0, n)
  while (head.length < n) head.push(pad[head.length % pad.length])
  return head.join('')
}

/** https://example.com/… の URL をちょうど n 字にする */
const fittedUrl = (head: string, n: number): string => head + 'a'.repeat(Math.max(0, n - head.length))

/** 上限いっぱいの言葉の名前の札（語・別名・立場・つながる言葉・出典の題の頭と、URL の道の頭。場面ごとに替えて、語が重ならないように） */
interface LongWordLook {
  tag: string
  path: string
}
/** extras の longWord の札 */
const LONG_WORD_LOOK: LongWordLook = { tag: '長い言葉', path: 'long' }
/** extras の longWordTop の札（longWord と語・URL が重ならない） */
const LONG_WORD_TOP_LOOK: LongWordLook = { tag: '上位の長い言葉', path: 'long-top' }

/**
 * 上限いっぱいの言葉（extras の longWord・longWordTop。名前の札は look）。1位の言葉（いま話題・道しるべ3件・府省と辞典の裏付け）の形を写し、どの欄も RECORD_LIMITS.word の
 * 境目ちょうどの字数・数にする: 見出しの語 40字・読み 60字・別名 5つ（各 40字）・一言で 60字・どういうもの？ 500字・なぜ大事？ 700字・
 * いま世界では 8つ（合計 600字）・AI の見方（立場4つ（名前 30字）・合計 800字）・つながる言葉 8語（語 40字・一行 100字）・道しるべ 3件
 * （題 200字・URL 500字）・裏付け 4本（題 200字・URL 2,000字・掲載日時の補足 100字）・探す語 40字・利害の断り 2つ。checkWord で断る物は無い。
 * 控え（候補の控え・資料の控え・辞書に足す語）は1位の言葉の控えを写して、この言葉の字数にそろえる（見出しの語もつながる言葉も辞書に無い語）
 */
function longWordOf(
  base: WordItem,
  baseKept: FakeWordKept | undefined,
  rank: number,
  look: LongWordLook = LONG_WORD_LOOK,
): WordBuild {
  if (!baseKept?.candidate || baseKept.materials.length === 0)
    throw new Error(`作り物の言葉 ${base.id} の控え（候補・資料）がありません`)
  const L = RECORD_LIMITS.word
  const e = base.editionId
  const { tag, path } = look
  const word = fittedTerm(`${tag}の見本の`, L.word)
  const stanceText = 90
  const pathText = 30
  const split = L.viewTotal - L.stances * (L.stanceName + stanceText + 2 * pathText)
  const leans = ['change', 'keep', 'other', 'other'] as const
  const sources: Source[] = Array.from({ length: L.sources }, (_, i) => {
    const src = base.sources[i % base.sources.length]
    return {
      ...src,
      title: filledText(`${tag}の裏付け${pad2(i + 1)}の題`, L.sourceTitle),
      url: fittedUrl(`${FAKE_URL_PREFIX}${path}/${e}/${pad2(i + 1)}/`, L.url),
      ...(i === L.sources - 1 ? { publishedAt: null, publishedNote: filledText('掲載日時の補足', L.publishedNote) } : {}),
    }
  })
  const out: WordItem = {
    ...base,
    id: '',
    rank,
    word,
    termId: termIdOf(word),
    reading: fittedTerm('ながいことばのみほんのご', L.reading),
    aliases: Array.from({ length: L.aliases }, (_, i) => fittedTerm(`${tag}の別名${pad2(i + 1)}・`, L.alias)),
    oneLine: filledText('上限いっぱいの長さの一言の説明の見本', L.oneLine),
    what: filledText('上限いっぱいの長さのどういうものかの説明の見本', L.what),
    why: filledText('上限いっぱいの長さのなぜ大事かの説明の見本', L.why),
    now: Array.from({ length: L.now }, (_, i): NowPart => {
      const text = filledText(`いま世界ではの文${pad2(i + 1)}`, L.nowTotal / L.now)
      return i % 2 === 0 ? { t: 'checked', text, refs: [i % L.sources] } : { t: 'ai', text }
    }),
    view: {
      stances: leans.map((lean, i) => ({
        name: fittedTerm(`${tag}の立場${pad2(i + 1)}・`, L.stanceName),
        lean,
        text: filledText(`立場${pad2(i + 1)}の言い分`, stanceText),
        refs: [],
      })),
      split: filledText('どこで分かれるかの文', split),
      paths: leans.map((_, i) => ({
        stance: i,
        gain: filledText(`立場${pad2(i + 1)}の得る物`, pathText),
        cost: filledText(`立場${pad2(i + 1)}の失う物`, pathText),
      })),
      note: null,
    },
    related: Array.from({ length: L.related }, (_, i) => {
      const term = fittedTerm(`${tag}のつながる言葉${pad2(i + 1)}・`, L.relatedTerm)
      return {
        termId: termIdOf(term),
        term,
        line: filledText(`つながる言葉${pad2(i + 1)}の一行の説明`, L.relatedLine),
        asOf: null,
        aliases: [],
      }
    }),
    trigger: base.trigger.kind === 'trends' ? { ...base.trigger, term: word } : base.trigger,
    articles: base.articles.map((a, i) => ({
      ...a,
      title: filledText(`${a.title}・長い題の見本`, L.articleTitle),
      url: fittedUrl(`${FAKE_URL_PREFIX}news/${e}/${path}-${i + 1}/`, L.articleUrl),
    })),
    searchQuery: word,
    sources,
    basis: {
      what: { by: 'sources', refs: sources.map((_, i) => i) },
      why: { by: 'mixed', refs: [0] },
    },
    interest: ['maker', 'ai'],
  }
  out.id = topicIdOf(out)
  const materials: FakeMaterial[] = sources.map((src, i) => {
    const m = baseKept.materials[i % baseKept.materials.length]
    return {
      ...m,
      ref: fakeMaterialRefOf(rank, i),
      url: src.url,
      title: src.title,
      ...(src.publishedAt === null ? { published: null, publishedNote: src.publishedNote } : {}),
    }
  })
  const candidate: FakeCandidate =
    baseKept.candidate.kind === 'trends'
      ? { ...baseKept.candidate, ref: fakeCandidateRefOf(rank), term: word, articles: out.articles.map((a) => ({ ...a })) }
      : { ...baseKept.candidate, ref: fakeCandidateRefOf(rank) }
  const entries: TermEntry[] = [
    {
      termId: out.termId,
      key: word,
      term: word,
      aliases: [...out.aliases],
      explanation: out.oneLine,
      asOf: out.asOf,
      rev: 1,
      reading: out.reading,
    },
    ...out.related.map((r) => ({
      termId: r.termId,
      key: r.term,
      term: r.term,
      aliases: [],
      explanation: r.line,
      asOf: null,
      rev: 1,
    })),
  ]
  return { word: out, kept: { candidate, materials, entries } }
}

/**
 * 後の版のコネクタが作った言葉（extras の newerValues）。1位の言葉を写し、知らない決まった値（kind 'glossary'・field 'space'・2つ目の立場の
 * lean 'neutral'・basis.what の by 'wiki'・interest の 'sponsor'）・知らない欄（言葉の layout・つながる言葉の pronunciation・出典の license）・
 * 知らない種類の「いま世界では」の文（t: 'chart'。アプリは出さない）・一覧に無い社（◇◇日報）で読んだ所の無い出典（リンクにならない）を入れる。
 * 見出しの語は「新しい値の見本」（ほかの作り物の語と重ならない）。記録の形の版は 2 のまま
 */
function newerValuesWordOf(base: WordItem, rank: number): WordItem {
  const word = '新しい値の見本'
  const stances = base.view.stances.map((s, i) => (i === 1 ? { ...s, lean: 'neutral' } : s))
  const out = {
    ...base,
    id: '',
    rank,
    kind: 'glossary',
    field: 'space',
    word,
    termId: termIdOf(word),
    reading: 'あたらしいあたいのみほん',
    aliases: [],
    searchQuery: word,
    trigger: base.trigger.kind === 'trends' ? { ...base.trigger, term: word } : base.trigger,
    now: [...base.now, { t: 'chart', series: [1, 2, 3] }],
    view: { ...base.view, stances },
    related: base.related.map((r, i) => (i === 0 ? { ...r, pronunciation: 'かぶか' } : r)),
    sources: [
      ...base.sources,
      {
        outlet: FAKE_UNLISTED_OUTLET,
        title: `${word}の一覧に無い社の記事`,
        url: `${FAKE_URL_PREFIX}unlisted/${base.editionId}/1`,
        publishedAt: null,
        publishedNote: PUBLISHED_UNKNOWN_NOTE,
        via: null,
        readAt: base.editionId.slice(0, 10),
        license: 'future-license',
      },
    ],
    basis: { ...base.basis, what: { by: 'wiki', refs: [0] } },
    interest: ['maker', 'sponsor'],
    layout: 'future',
  } as unknown as WordItem
  out.id = topicIdOf(out)
  return out
}

/**
 * コネクタなら断る形の言葉（extras の connectorRejects の noView）。1位の言葉（立場2つ・急上昇の語が見出しの語と同じ）を写し、立場を1つに
 * （進む先も1つ）、急上昇の語を見出しの語と違う語に、いま世界では の初めの出典つきの文の refs に無い出典の番号を足す。アプリの repairWord は
 * AI の見方を出さず（view: null）、きっかけの語を出さず（trigger.term: null）、無い出典の番号を捨てる。見出しの語は「断る形の見本その1」
 */
function noViewWordOf(base: WordItem, rank: number): WordItem {
  const word = '断る形の見本その1'
  const first = base.now.findIndex((p) => p.t === 'checked')
  const [stance] = base.view.stances
  if (!stance || first < 0 || base.trigger.kind !== 'trends')
    throw new Error(`作り物の言葉 ${base.id} は、断る形の見本の元にできません（立場・出典つきの文・急上昇が要る）`)
  const out: WordItem = {
    ...base,
    id: '',
    rank,
    word,
    termId: termIdOf(word),
    reading: 'ことわるかたちのみほんいち',
    aliases: [],
    searchQuery: word,
    trigger: { ...base.trigger, term: `${word}の言い換え` },
    now: base.now.map((p, i) => (i === first && p.t === 'checked' ? { ...p, refs: [...p.refs, base.sources.length + 2] } : p)),
    view: {
      stances: [stance],
      split: base.view.split,
      paths: base.view.paths === null ? null : base.view.paths.filter((x) => x.stance === 0),
      note: null,
    },
  }
  out.id = topicIdOf(out)
  return out
}

/**
 * コネクタなら断る形の言葉（extras の connectorRejects の noPaths）。4位の言葉（立場3つ）を写し、進む先を初めの2つの立場の分だけにする。
 * アプリの repairWord は立場3つと分かれ目を出し、進む先だけを出さない（paths: null）。見出しの語は「断る形の見本その2」
 */
function noPathsWordOf(base: WordItem, rank: number): WordItem {
  const word = '断る形の見本その2'
  if (base.view.stances.length < 3 || base.view.paths === null)
    throw new Error(`作り物の言葉 ${base.id} は、断る形の見本の元にできません（立場3つと進む先が要る）`)
  const out: WordItem = {
    ...base,
    id: '',
    rank,
    word,
    termId: termIdOf(word),
    reading: 'ことわるかたちのみほんに',
    aliases: [],
    searchQuery: word,
    view: { ...base.view, paths: base.view.paths.slice(0, 2) },
  }
  out.id = topicIdOf(out)
  return out
}

// ---------- 記録をコネクタが足す順に並べる ----------

/** 作り物の記録1件（表の名前と記録） */
export type FakeRecord = { [T in ConnectorTableName]: { table: T; record: TableRecords[T] } }[ConnectorTableName]

const TABLE_ORDER: Readonly<Record<ConnectorTableName, number>> = {
  topics: 0,
  termPacks: 1,
  editions: 2,
  editionFails: 3,
  corrections: 4,
}

/**
 * 記録を、コネクタが足す順（作った時刻の順。同じ時刻なら言葉 → 辞書の束 → 版。辞書の束は版と同じ commit の頭に書くので、版と同じ時刻。
 * 作り直しの設計の 2.7・4.3）に並べる。エミュレーターに入れる道具・偽のクラウドが、updated の順に書くのに使う
 */
export function fakeRecordsOf(src: FakeEdition | FakeMonth): FakeRecord[] {
  const eds = 'editions' in src ? src.editions : [src]
  const out: FakeRecord[] = []
  for (const e of eds) {
    for (const t of e.topics) out.push({ table: 'topics', record: t })
    out.push({ table: 'termPacks', record: e.termPack })
    out.push({ table: 'editions', record: e.edition })
  }
  if ('editions' in src) {
    for (const f of src.editionFails) out.push({ table: 'editionFails', record: f })
    for (const c of src.corrections) out.push({ table: 'corrections', record: c })
  }
  return out.sort((a, b) => a.record.createdAt - b.record.createdAt || TABLE_ORDER[a.table] - TABLE_ORDER[b.table])
}
