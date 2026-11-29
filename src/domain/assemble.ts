// 言葉の下書きの入力から、言葉の記録を組み立てる（作り直しの設計の 4.4 の「組み立て」。docs/SPEC.md の 7.8 の「コネクタの足す順」の 3.）。
// 書く係の下書きの入力（src/domain/input.ts の WordDraftInput）を、その回の資料の控え・候補の控え・辞書の今の形・「届けた」の表・回と合わせて、
// 記録（WordItem）にする。純粋な関数で、コネクタ（Workers）とアプリの作り物の版のテストで同じ物を使う。コネクタが作る欄は AI に書かせない:
// - 見出しの語: termId か辞書に無い語（new）で指し、表記・別名（5件まで。辞書は10件まで持てるので写す時に切る）を辞書から写す。辞書の説明は
//   「一言で」・読み・時点にそろえ、違えば新しい説明（rev ＋1。新しい語は rev 1）として辞書に足す語に返す（作り直しの設計の 2.7）
// - つながる言葉: termId と一行か、辞書に無い語（new。辞書の説明はその一行）。表記・時点・別名（5件まで）は辞書から写す
// - 拾ったきっかけ: 候補の控え（c…）から。急上昇の語は、見出しの語と NFKC でそろえて同じ時だけ残し、違えば null（記録にも持たない。D11）。
//   急上昇の時刻は日本時間の時差つきの日時（秒なし。ミリ秒で受けても配信の pubDate の文字で受けても同じ形）にする。記事への道しるべは、その候補の表の物（入れる時に切る・落とすを済ませた物）を、同じ決まりで
//   もう一度通して写す。定番は種類と元の語（deepen は辞書の語）。種類（kind）はきっかけに合わせる（違えば知らせる）
// - 説明の裏付け: backing（控えの ref）の順に、控えから書く（URL・題・掲載日時・著者（値がある時だけ）・読んだ日）。この回で読んでいない資料・
//   本文が200字未満の資料・信号にだけ使う出どころの控えは裏付けにできない。refs（いま世界では・立場・basis）は backing にある控えだけを指し、
//   sources の添え字に替える
// - AI の見方: 立場を lean の change → keep → other の順に並べ替え（同じ向きは入力の順）、進む先（paths）の stance を付け替えて立場の順に並べる
// - 利害の断り: maker（信号の語・道しるべの題と社名・発表の題と本文・裏付けの題と本文・組み立てた本文に、作り手の会社の名前が出ている。
//   名前の一覧はコネクタの data）→ ai（書く係の aiIsParty）の順。AI・デジタルの分野の語で aiIsParty が true でなければ知らせる。知らせは
//   書く係の書いた印だけで決め、maker の印を混ぜない（maker は書く係の見ていない道しるべの題からも付くので、知らせの有る無しから、記事の
//   題に作り手の名前があったかが漏れる。作り直しの設計の 5.3 の「Claude には印も数も渡さない」・1.5 の 6）
// - 前に届けた日（「届けた」の表）・AI の知識の時点（回に1つ）・探す語（見出しの語＋足す言葉。1〜40字）・照合の数（null にしない）
// - 文: 前後の空白を除き、改行をつなぎ（AI の書く文に改行を入れない）、決まった文（src/domain/fixedTexts.ts の FIXED_SENTENCES と AI の知識の
//   前置き）を外す。point の決まった文は1つまで（2つ目からは外す）。決まった文だけだった文は point にする
// 壊れた控え・候補・辞書の語（欄が無い・形が違う）は、例外を投げずに断る（trigger-broken・term-broken・source-short など）。
// 最後に src/domain/validate.ts の checkWord を当て、断る物・知らせる物を合わせて返す。欄の道は入力の道（'now.2.text'・'view.stances.1.text'・
// 'backing.0'・'related.3'・'related.4.new.line'。前のつながる言葉が外れても、入力の番号で返す）。コネクタが作る欄（trigger・articles・sources・aliases）の誤りは、その元の入力の欄の道（'trigger'・'backing.n'・
// 'word'）にし、値を引かない（作り直しの設計の 4.1 の「誤りの文」・1.5 の 18）
import { AI_PREFIX_RE, FIXED_SENTENCES, FIXED_TEXTS } from './fixedTexts'
import { guideArticlesOf } from './guideLinks'
import { normalizeIdText, termIdOf, topicIdOf } from './ids'
import type { RelatedInput, WordDraftInput } from './input'
import { isJstDateTime, jstDateOf, jstDateTimeOf, PUBLISHED_UNKNOWN_NOTE, publishedAtOf } from './jst'
import { countChars, RECORD_LIMITS, SOURCE_BODY_MIN_CHARS } from './limits'
import {
  canonicalOutletName,
  canonicalViaName,
  DEFAULT_OUTLETS,
  httpsHostOf,
  outletEntryOf,
  outletRoleOf,
  outletsOfHost,
  viasOfHost,
  type OutletDirectory,
} from './outlets'
import { applyPack, termOverlapProblems, type TermDictionary } from './terms'
import {
  LEAN_VALUES,
  type GuideArticle,
  type Interest,
  type NowPart,
  type Path,
  type PersonStage,
  type RelatedWord,
  type Source,
  type Stance,
  type TermEntry,
  type TopicCheck,
  type Trigger,
  type WordItem,
  type WordKind,
} from './types'
import { checkTermEntry, checkWord, type Problem } from './validate'

/** その回の資料の控え（コネクタが資料を読んだ時に置く物。説明の裏付けはここから書く） */
export interface SourceMaterial {
  /** 本文を取った URL（https:。転送の後の物） */
  url: string
  /** 資料の題 */
  title: string
  /** 資料の頭の時刻か、ページ・一覧の日付（そのままの文字。publishedAtOf で直す）。無ければ null */
  published: string | null
  /** 日時の補足（控えが持つ時だけ。無ければ、日時が読めない時に「掲載日時は不明」） */
  publishedNote?: string | null
  /** 本文の字数（SOURCE_BODY_MIN_CHARS 未満と、数でない・無い物は裏付けにできない） */
  bodyChars: number
  /** この回で topic_read_article が読んだか（読んでいない資料は裏付けにできない） */
  read: boolean
  /** 著者（出どころの credit が著者を求める形の時だけ。RSS の dc:creator） */
  author?: string | null
  /** 読んだ所（その資料が、社の一覧の読んだ所のホストの物の時だけ。今の data には無い） */
  via?: string | null
  /** 社の決まった書き方（コネクタが出どころの data から渡す。無ければ控えのホストの社。読んだ所の資料では元の社） */
  outlet?: string | null
  /** 控えを取った時刻（ミリ秒。読んだ日 readAt を日本時間の日付で作る。無ければ readAt は null） */
  fetchedAt?: number | null
  /** 本文（利害の印の照らし合わせにだけ使う。記録には写さない） */
  body?: string | null
}

/** 候補の控え（c…。拾ったきっかけの元。コネクタが候補の表・道しるべの表から渡す。AI には渡っていない欄を含む） */
export type TriggerCandidate =
  | {
      kind: 'trends'
      /** 急上昇の語（見出しの語と同じ時だけ記録に残す） */
      term: string
      /** 項目の時刻（ミリ秒か、配信の pubDate の文字） */
      at: number | string | null
      /** 急上昇の一覧のページ */
      url: string
      /** 記事への道しるべ（表 guide_links の物） */
      articles: readonly GuideArticle[]
    }
  | {
      kind: 'notice'
      /** 発表の社（府省・Global Voices） */
      outlet: string
      title: string
      /** 掲載日時（そのままの文字。publishedAtOf で直す） */
      published: string | null
      url: string
      /** 発表の本文（利害の印の照らし合わせにだけ使う） */
      body?: string | null
    }

/**
 * 作り手の名前の照らし合わせの一覧（コネクタの data。会社の名前と、AI の語と同じ文に出た時だけ数える製品の名前。モデルの名前は入れない）。
 * どれも NFKC・小文字にそろえて比べ、英数字だけの名前は語の切れ目で比べる（ほかの語の中の同じ綴りに当てない）
 */
export interface MakerNames {
  companies: readonly string[]
  products?: readonly string[]
  /** 製品の名前と同じ文に出たら数える AI の語（「生成 AI」「対話 AI」など） */
  aiWords?: readonly string[]
}

/** 組み立てに要る、その回の物 */
export interface WordAssembleContext {
  /** 回の枠の版の id */
  editionId: string
  runId: string
  /** 記録の model（topic_save_draft の model。書いた係） */
  model: string
  /** 記録の createdAt（ミリ秒） */
  createdAt: number
  /** AI の知識の時点 'YYYY-MM'（回に1つ。topic_begin_run でまとめ役が渡した物） */
  aiAsOf: string
  /** 照合した件数（照合の前の下書きは null。記録は 0件で書く） */
  check?: TopicCheck | null
  /**
   * 辞書の今の形（src/domain/terms.ts）。部分の辞書でよいが、次の語を必ず含める（無いと term-not-found・trigger-from・重なりの見落としになる）:
   * 見出しの語の termId（word.termId）と、new の key の termId（termIdOf(word.new.key)）・つながる言葉の termId と new の key の termId・
   * 定番の元の語（trigger.from）・新しい語（見出しとつながる言葉の new）の表記（key の添え字を除いた形・term・別名）に当たる語
   * （termOverlapProblems が見る）。外した語も入れる（term-retired で断るため）
   */
  dict: TermDictionary
  /** 同じ回のほかの下書きで足す語（新しい語・新しい説明。辞書に重ねて解く。同じ版の言葉どうしで説明がぶれない） */
  runEntries?: readonly TermEntry[]
  /** 資料の控えを ref（'m…'・'c…' か URL）で引く（無ければ null） */
  material: (ref: string) => SourceMaterial | null
  /** 候補の控えを ref（'c…'）で引く（無ければ null） */
  candidate: (ref: string) => TriggerCandidate | null
  /** 前に見出しとして届けた日（「届けた」の表 term_words。無ければ null） */
  prevDate?: (termId: string) => string | null
  /** 作り手の名前の照らし合わせの一覧（無ければ maker の印を付けない） */
  makers?: MakerNames
  /** 社の一覧（作り物の版では作り物の一覧） */
  outlets?: OutletDirectory
  /** 人の言葉を許す段（〔問F〕。既定は WORD_NORMS.personStage） */
  personStage?: PersonStage
}

/** 組み立てた結果 */
export interface WordAssembleResult {
  /** 組み立てた記録（断る物が1つでもあれば null） */
  word: WordItem | null
  /** 断る物（欄の道は入力の道） */
  errors: Problem[]
  /** 知らせる物（断らない。定期実行の報告に書く） */
  warnings: Problem[]
  /** この言葉が辞書に足す語（新しい語・見出しにして説明を新しくした語。辞書の束は版を足す時に書く） */
  termEntries: TermEntry[]
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

const ASCII_WORD = /[A-Za-z0-9]/

/** 改行の所をつなぐ（英数字どうしの間は空白1つ、ほかは詰める） */
function joinLines(s: string): string {
  const parts = s.split(/\s*[\r\n\u2028\u2029]+\s*/)
  let out = parts[0] ?? ''
  for (const p of parts.slice(1)) {
    if (!p) continue
    out = ASCII_WORD.test(out.slice(-1)) && ASCII_WORD.test(p.slice(0, 1)) ? `${out} ${p}` : out + p
  }
  return out
}

/** AI の知識の前置き（文の中のどこにあっても、全部外す。AI_PREFIX_RE は g の無い形で export しているので、ここで g を付ける） */
const AI_PREFIX_ALL = new RegExp(AI_PREFIX_RE.source, 'g')

/** 文を整える（改行をつなぎ、決まった文と AI の知識の前置きを外し、前後の空白を除く）。文字でない値は、そのまま（checkWord が型で断る） */
function clean<T>(v: T): T {
  if (typeof v !== 'string') return v
  let s = joinLines(v)
  for (const f of FIXED_SENTENCES) s = s.split(f).join('')
  return s.replace(AI_PREFIX_ALL, '').trim() as T
}

/**
 * 配信・資料の文（題・社名・著者）を1行にし、残る制御文字・書式文字（NUL・向きの印・ゼロ幅の文字など）を外して、字数（コードポイント）で
 * 切る（書く係が直せない欄なので、上限で切る）
 */
function cut(s: string, max: number): string {
  const chars = Array.from(
    joinLines(s)
      .replace(/[\p{Cc}\p{Cf}]/gu, '')
      .trim(),
  )
  return chars.length <= max ? chars.join('') : chars.slice(0, max).join('').trim()
}

/** 語の中身が同じか（rev を除く。別名の並びの無い壊れた語は、同じでない） */
const sameContent = (a: TermEntry, b: TermEntry): boolean =>
  a.termId === b.termId &&
  a.key === b.key &&
  a.term === b.term &&
  a.explanation === b.explanation &&
  a.asOf === b.asOf &&
  a.reading === b.reading &&
  Array.isArray(a.aliases) &&
  Array.isArray(b.aliases) &&
  a.aliases.length === b.aliases.length &&
  a.aliases.every((x, i) => x === b.aliases[i])

/** 辞書の語の形が読めるか（表記・別名を写すのに要る欄。壊れた語は、例外を投げずに term-broken で断る） */
const entryOk = (e: unknown): e is TermEntry =>
  isObj(e) &&
  typeof e.termId === 'string' &&
  typeof e.key === 'string' &&
  typeof e.term === 'string' &&
  Array.isArray(e.aliases) &&
  e.aliases.every((a) => typeof a === 'string')

/** 候補の控えの形が読めるか（コネクタの表から作るので、ふつうは読める。壊れた控えは、例外を投げずに trigger-broken で断る） */
function candidateOk(c: unknown): c is TriggerCandidate {
  if (!isObj(c)) return false
  if (c.kind === 'trends') return typeof c.term === 'string' && typeof c.url === 'string' && Array.isArray(c.articles)
  if (c.kind === 'notice') return typeof c.outlet === 'string' && typeof c.title === 'string' && typeof c.url === 'string'
  return false
}

/** 英数字だけの名前は語の切れ目で、ほかは文字の並びで含むか（どちらもそろえた形） */
function includesName(text: string, name: string): boolean {
  if (!/^[a-z0-9][a-z0-9 .&-]*$/.test(name)) return text.includes(name)
  for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) {
    const before = text.slice(i - 1, i)
    const after = text.slice(i + name.length, i + name.length + 1)
    if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) return true
  }
  return false
}

/**
 * 作り手の名前が文に出ているか（会社の名前はどこに出ても、製品の名前は AI の語と同じ文に出た時だけ。作り直しの設計の 5.3 の「利害の印」）。
 * 何が当たったかは返さない（Claude に印も数も渡さない）
 */
export function makerMentioned(texts: readonly unknown[], makers: MakerNames | undefined): boolean {
  if (!makers) return false
  const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
  const companies = makers.companies.map(norm).filter(Boolean)
  const products = (makers.products ?? []).map(norm).filter(Boolean)
  const aiWords = (makers.aiWords ?? []).map(norm).filter(Boolean)
  for (const t of texts) {
    if (typeof t !== 'string' || !t) continue
    const n = norm(t)
    if (companies.some((c) => includesName(n, c))) return true
    if (products.length && aiWords.length)
      for (const sentence of n.split(/[。．！？!?\n]/))
        if (products.some((p) => includesName(sentence, p)) && aiWords.some((a) => includesName(sentence, a))) return true
  }
  return false
}

/** 欄の道を入力の道にする時の番号の対応（記録の番号 → 入力の番号） */
interface PathMaps {
  now: number[]
  stances: number[]
  paths: number[]
  sources: number[]
  related: number[]
  /** 記録の番号 → 辞書に無い語（new）で書いたか（一行・表記・別名の道を related.n.new.… にする） */
  relatedNew: boolean[]
}

/** checkWord の欄の道（'view.stances[1].text'・'sources[0].url'）を入力の道にする */
function inputPathOf(path: string, m: PathMaps): string {
  const p = path.replace(/\[(\d+)\]/g, '.$1')
  const at = (list: number[], i: string) => String(list[Number(i)] ?? i)
  let r: RegExpExecArray | null
  if ((r = /^now\.(\d+)\.refs(?:\.\d+)?$/.exec(p))) return `now.${at(m.now, r[1])}.refs`
  if ((r = /^now\.(\d+)(.*)$/.exec(p))) return `now.${at(m.now, r[1])}${r[2]}`
  if ((r = /^view\.stances\.(\d+)\.refs(?:\.\d+)?$/.exec(p))) return `view.stances.${at(m.stances, r[1])}.refs`
  if ((r = /^view\.stances\.(\d+)(.*)$/.exec(p))) return `view.stances.${at(m.stances, r[1])}${r[2]}`
  if ((r = /^view\.paths\.(\d+)(.*)$/.exec(p))) return `view.paths.${at(m.paths, r[1])}${r[2]}`
  if ((r = /^related\.(\d+)(.*)$/.exec(p))) {
    // 前のつながる言葉が外れると記録の番号がずれるので、入力の番号にする。表記・時点・別名は辞書から写した欄なので、辞書の語（termId）では
    // related.n（指す語を替える）、辞書に無い語（new）では related.n.new.term・related.n.new.aliases。一行は related.n.line か related.n.new.line
    const head = `related.${at(m.related, r[1])}`
    const field = /^\.(termId|term|asOf|aliases|line)(?:\.|$)/.exec(r[2])?.[1]
    if (field === undefined) return `${head}${r[2]}`
    if (m.relatedNew[Number(r[1])]) return field === 'termId' || field === 'asOf' ? head : `${head}.new.${field}`
    return field === 'line' ? `${head}.line` : head
  }
  if ((r = /^sources\.(\d+)(?:\..*)?$/.exec(p))) return `backing.${at(m.sources, r[1])}`
  if (p === 'sources') return 'backing'
  if ((r = /^basis\.(what|why)\.refs(?:\.\d+)?$/.exec(p))) return `basis.${r[1]}.refs`
  if (/^(?:trigger|articles)(?:\.|$)/.test(p)) return 'trigger'
  if (/^(?:word|termId|aliases|prevDate)(?:\.|$)/.test(p)) return 'word'
  if (p === 'searchQuery') return 'searchExtra'
  if (/^interest(?:\.|$)/.test(p)) return 'aiIsParty'
  if (/^(?:id|v|createdAt|by|ai|model|runId|editionId|aiAsOf|check)(?:\.|$)/.test(p)) return ''
  return p
}

/**
 * 辞書の語の確かめの欄の道（'word.new.explanation' など）を入力の道にする。head は確かめの道の頭（'word.new'・見出しの語の新しい説明の
 * 'word.entry'・'related.n.new'）、explanation は説明の元の入力の欄（見出しは 'oneLine'、つながる言葉は 'related.n.new.line'）
 */
function entryPathOf(path: string, head: string, explanation: string): string {
  const p = path.replace(/\[(\d+)\]/g, '.$1')
  if (p === `${head}.explanation`) return explanation
  if (head === 'word.new' || head === 'word.entry') {
    if (p === `${head}.reading`) return 'reading'
    if (p === `${head}.asOf`) return 'asOf'
    if (head === 'word.entry') return 'word'
    if (p === 'word.new.rev' || p === 'word.new.termId') return 'word.new.key'
  }
  return p
}

const leanRank = (lean: unknown): number => {
  const i = (LEAN_VALUES as readonly unknown[]).indexOf(lean)
  return i < 0 ? LEAN_VALUES.length : i
}

/** 言葉を組み立てる（入力は変えない） */
export function assembleWord(input: WordDraftInput, ctx: WordAssembleContext): WordAssembleResult {
  const errors: Problem[] = []
  const warnings: Problem[] = []
  const err = (path: string, code: string, message: string) => errors.push({ path, code, message })
  const warn = (path: string, code: string, message: string) => warnings.push({ path, code, message })
  const dir = ctx.outlets ?? DEFAULT_OUTLETS
  const L = RECORD_LIMITS.word
  const effective = applyPack(ctx.dict, ctx.runEntries ?? [])
  const fromRun = (termId: string) => (ctx.runEntries ?? []).find((e) => e.termId === termId)
  const termEntries: TermEntry[] = []
  const newEntryPaths = new Map<string, string>()
  let headFailed = false
  let triggerFailed = false
  let sourceFailed = false

  const oneLine = clean(input.oneLine)
  const reading = clean(input.reading)
  const what = clean(input.what)
  const why = clean(input.why)

  // ---------- 見出しの語 ----------
  let head: TermEntry | null = null
  const w = input.word as unknown
  if (isObj(w) && isObj(w.new)) {
    const n = w.new as Obj
    const key = clean(n.key) as string
    const candidate: TermEntry = {
      termId: typeof key === 'string' ? termIdOf(key) : '',
      key,
      term: clean(n.term) as string,
      aliases: Array.isArray(n.aliases) ? n.aliases.map((a) => clean(a) as string) : (n.aliases as string[]),
      explanation: oneLine,
      asOf: input.asOf,
      rev: 1,
      reading,
    }
    if (typeof n.reading === 'string' && clean(n.reading) !== reading)
      warn('word.new.reading', 'term-mismatch', '読みは reading の値を使います（word.new.reading と違います）')
    if (n.asOf !== undefined && n.asOf !== input.asOf)
      warn('word.new.asOf', 'term-mismatch', '時点は asOf の値を使います（word.new.asOf と違います）')
    const checked = checkTermEntry(candidate, 'word.new')
    for (const e of checked.errors) err(entryPathOf(e.path, 'word.new', 'oneLine'), `term:${e.code}`, e.message)
    const committed = ctx.dict.get(candidate.termId)
    const pending = effective.get(candidate.termId)
    if (checked.errors.length) headFailed = true
    else if (pending !== undefined && !entryOk(pending)) {
      headFailed = true
      err('word', 'term-broken', '見出しの語の辞書の形が読めません（使えません）')
    } else if (committed?.retired === true || pending?.retired === true) {
      headFailed = true
      err('word', 'term-retired', '見出しの語は辞書から外した語です（使えません）')
    } else if (committed) {
      headFailed = true
      err('word', 'term-exists', `見出しの語は辞書にあります（${candidate.termId}）。{ termId } で指してください`)
    } else if (pending && pending.reading !== undefined && !sameContent(pending, candidate)) {
      headFailed = true
      err('word', 'term-conflict', '見出しの語は、同じ回のほかの下書きで別の説明で足しています（termId で指してください）')
    } else {
      // 同じ回のほかの下書きがつながる言葉として足した語（読みの無い語）は、見出しの説明が勝つ（束はコネクタが見出しの物を選ぶ）
      head = candidate
      termEntries.push(candidate)
      newEntryPaths.set(candidate.termId, 'word')
    }
  } else if (isObj(w) && typeof w.termId === 'string') {
    const base = effective.get(w.termId.trim())
    if (!base) {
      headFailed = true
      err('word', 'term-not-found', '見出しの語は辞書にありません（辞書に無い語は { new: … } で書いてください）')
    } else if (!entryOk(base)) {
      headFailed = true
      err('word', 'term-broken', '見出しの語の辞書の形が読めません（使えません）')
    } else if (base.retired === true) {
      headFailed = true
      err('word', 'term-retired', '見出しの語は辞書から外した語です（使えません）')
    } else {
      // 辞書の説明を「一言で」・読み・時点にそろえる（違えば新しい説明として足す。前に見出しにした語でも、説明が替われば rev を上げる）
      const desired: TermEntry = { ...base, explanation: oneLine, asOf: input.asOf, reading }
      delete desired.retired
      if (sameContent(base, desired)) head = base
      else {
        const run = fromRun(base.termId)
        if (run && run.reading !== undefined && !sameContent(run, desired)) {
          headFailed = true
          err('word', 'term-conflict', '見出しの語は、同じ回のほかの下書きで別の説明に新しくしています（同じ語を2つ書かない）')
        } else {
          const committed = ctx.dict.get(base.termId)
          head = { ...desired, rev: (committed?.rev ?? 0) + 1 }
          const checked = checkTermEntry(head, 'word.entry')
          for (const e of checked.errors) err(entryPathOf(e.path, 'word.entry', 'oneLine'), `term:${e.code}`, e.message)
          if (checked.errors.length) headFailed = true
          else termEntries.push(head)
        }
      }
    }
  } else {
    headFailed = true
    err('word', 'type', 'word は { termId } か { new: … } にしてください')
  }
  const termId = head?.termId ?? ''
  const headWord = head?.term ?? ''

  // ---------- つながる言葉 ----------
  const related: RelatedWord[] = []
  const relatedMap: number[] = []
  const relatedNew: boolean[] = []
  ;(Array.isArray(input.related) ? input.related : []).forEach((r: RelatedInput, i) => {
    const path = `related.${i}`
    const x = r as unknown
    let entry: TermEntry | null = null
    let line: string
    const isNew = isObj(x) && isObj(x.new)
    if (isObj(x) && isObj(x.new)) {
      const n = x.new as Obj
      const key = clean(n.key) as string
      line = clean(n.line) as string
      const candidate: TermEntry = {
        termId: typeof key === 'string' ? termIdOf(key) : '',
        key,
        term: clean(n.term) as string,
        aliases: Array.isArray(n.aliases) ? n.aliases.map((a) => clean(a) as string) : (n.aliases as string[]),
        explanation: line,
        asOf: null,
        rev: 1,
      }
      const checked = checkTermEntry(candidate, `${path}.new`)
      for (const e of checked.errors) err(entryPathOf(e.path, `${path}.new`, `${path}.new.line`), `term:${e.code}`, e.message)
      if (checked.errors.length) return
      const committed = ctx.dict.get(candidate.termId)
      const pending = effective.get(candidate.termId)
      if (pending !== undefined && !entryOk(pending))
        return err(path, 'term-broken', `${path} の辞書の形が読めません（使えません）`)
      if (committed?.retired === true || pending?.retired === true)
        return err(path, 'term-retired', `${path} は辞書から外した語です（使えません）`)
      if (committed)
        return err(path, 'term-exists', `${path} は辞書にあります（${candidate.termId}）。{ termId, line } で指してください`)
      if (pending && !sameContent(pending, candidate))
        return err(path, 'term-conflict', `${path} は、同じ回のほかの下書きで足しています（termId で指してください）`)
      entry = pending ?? candidate
      if (!pending && !termEntries.some((e) => e.termId === candidate.termId)) {
        termEntries.push(candidate)
        newEntryPaths.set(candidate.termId, path)
      }
    } else if (isObj(x) && typeof x.termId === 'string') {
      line = clean(x.line) as string
      const base = effective.get(x.termId.trim())
      if (!base) return err(path, 'term-not-found', `${path} は辞書にありません（辞書に無い語は { new: … } で書いてください）`)
      if (!entryOk(base)) return err(path, 'term-broken', `${path} の辞書の形が読めません（使えません）`)
      if (base.retired === true) return err(path, 'term-retired', `${path} は辞書から外した語です（使えません）`)
      entry = base
    } else return err(path, 'type', `${path} は { termId, line } か { new: … } にしてください`)
    related.push({
      termId: entry.termId,
      term: entry.term,
      line,
      asOf: entry.asOf,
      aliases: entry.aliases.slice(0, L.aliases),
    })
    relatedMap.push(i)
    relatedNew.push(isNew)
  })
  // 重なりの見比べは、形の読める語だけで（壊れた語で例外を投げない。新しい語は checkTermEntry を通った物）
  const adding = termEntries.filter((e) => newEntryPaths.has(e.termId) && e.rev === 1)
  if (adding.length)
    for (const o of termOverlapProblems(adding, new Map([...effective].filter(([, e]) => entryOk(e)))))
      err(newEntryPaths.get(o.termId) ?? 'word', 'term-overlap', o.message)

  // ---------- 説明の裏付け（backing の順） ----------
  const sources: Source[] = []
  const sourceMap: number[] = []
  const urlIndex = new Map<string, number>()
  const failedUrls = new Set<string>()
  const materialTexts: unknown[] = []
  ;(Array.isArray(input.backing) ? input.backing : []).forEach((ref, i) => {
    const path = `backing.${i}`
    const before = errors.length
    const r = typeof ref === 'string' ? ref.trim() : ''
    const m = r ? ctx.material(r) : null
    const fail = (code: string, message: string) => err(path, code, `${path}: ${message}`)
    if (!m) fail('source-unknown', 'この回の資料の控えにありません（この回で読んだ控えの ref にしてください）')
    else if (!m.read)
      fail('source-unread', 'この回で読んでいない資料です（topic_read_article で読んだ資料だけを裏付けにできます）')
    else if (!(typeof m.bodyChars === 'number' && m.bodyChars >= SOURCE_BODY_MIN_CHARS))
      fail('source-short', `本文が${SOURCE_BODY_MIN_CHARS}字未満の資料です（PDF の資料だけの発表など。裏付けにできません）`)
    else {
      const host = httpsHostOf(m.url)
      const title = typeof m.title === 'string' ? cut(m.title, L.sourceTitle) : ''
      let outlet: string | null = null
      let via: string | null = null
      const named = typeof m.outlet === 'string' && m.outlet.trim() ? canonicalOutletName(m.outlet, dir) : null
      if (!host) fail('source-url', 'URL が https: の URL ではありません（裏付けにできません）')
      else if (urlIndex.has(m.url) || failedUrls.has(m.url)) fail('source-dup', 'ほかの裏付けと同じ資料です')
      else if (!title) fail('source-title', '題がありません（裏付けにできません）')
      else if (typeof m.via === 'string' && m.via.trim()) {
        const v = canonicalViaName(m.via, dir)
        if (!viasOfHost(host, dir).includes(v)) fail('source-via', '読んだ所のホストの資料ではありません')
        else if (!named) fail('source-outlet', '読んだ所の資料の元の社がありません')
        else {
          outlet = named
          via = v
        }
      } else if (named !== null) {
        if (outletsOfHost(host, dir).includes(named)) outlet = named
        else fail('source-outlet', '資料のホストが、その社の決まったホストではありません')
      } else {
        const hostOutlets = outletsOfHost(host, dir)
        if (hostOutlets.length === 1) outlet = hostOutlets[0]
        else if (hostOutlets.length === 0) fail('source-outlet', '資料のホストは社の一覧にありません（裏付けにできません）')
        else fail('source-outlet', '資料のホストに社が2つ以上あります（控えに社の名前が要ります）')
      }
      if (outlet !== null) {
        const form = outletEntryOf(outlet, dir)?.credit?.form
        const author = typeof m.author === 'string' && m.author.trim() ? cut(m.author, L.author) : null
        const readAt = typeof m.fetchedAt === 'number' && Number.isFinite(m.fetchedAt) ? jstDateOf(m.fetchedAt) : null
        if (outletRoleOf(outlet, dir) === 'signal') fail('source-signal', '信号にだけ使う出どころの資料は、裏付けにできません')
        else if (form === 'cc-by' && author === null)
          fail('source-author', '著者の名前がありません（この出どころは、著者の名前の無い資料を裏付けにできません）')
        else if (form === 'cc-by-sa' && readAt === null)
          fail('source-read-at', '読んだ日がありません（この出どころは、出典に読んだ日を書く決まりです）')
        else {
          const publishedAt = publishedAtOf(m.published)
          const note =
            typeof m.publishedNote === 'string' && m.publishedNote.trim() ? cut(m.publishedNote, L.publishedNote) : null
          urlIndex.set(m.url, sources.length)
          sourceMap.push(i)
          sources.push({
            outlet,
            title,
            url: m.url,
            publishedAt,
            publishedNote: note ?? (publishedAt === null ? PUBLISHED_UNKNOWN_NOTE : null),
            via,
            ...(author !== null ? { author } : {}),
            readAt,
          })
          materialTexts.push(m.title, m.body)
        }
      }
    }
    if (errors.length > before) {
      sourceFailed = true
      if (m) failedUrls.add(m.url)
    }
  })

  /** refs を解けなかった並びの欄の道（そこから出る「refs が空」の誤りは、解けなかった訳で足りる） */
  const refErrorPaths = new Set<string>()
  /** refs（控えの ref の並び）を sources の添え字に（backing にある控えだけ。重なりは除く） */
  const refsOf = (path: string, refs: unknown): number[] => {
    if (!Array.isArray(refs)) {
      err(path, 'type', `${path} は控えの ref の並びにしてください`)
      return []
    }
    const out: number[] = []
    refs.forEach((ref, k) => {
      const m = typeof ref === 'string' && ref.trim() ? ctx.material(ref.trim()) : null
      const idx = m ? urlIndex.get(m.url) : undefined
      if (idx !== undefined) {
        if (!out.includes(idx)) out.push(idx)
      } else {
        refErrorPaths.add(path)
        if (!(m && failedUrls.has(m.url)))
          err(`${path}.${k}`, 'ref-not-backing', `${path}.${k} は backing（裏付けに読んだ控え）に無い控えです`)
      }
    })
    return out
  }

  // ---------- いま世界では（point は1つまで。決まった文だけだった文は point に） ----------
  const now: NowPart[] = []
  const nowMap: number[] = []
  let points = 0
  const pushPoint = (i: number) => {
    if (points++ > 0) return
    now.push({ t: 'point' })
    nowMap.push(i)
  }
  ;(Array.isArray(input.now) ? input.now : []).forEach((p, i) => {
    const q = p as unknown
    if (!isObj(q)) {
      now.push(q as NowPart)
      nowMap.push(i)
      return
    }
    if (q.t === 'point') return pushPoint(i)
    if (q.t === 'checked' || q.t === 'ai') {
      const text = clean(q.text)
      const wasPoint =
        typeof q.text === 'string' &&
        text === '' &&
        (q.text.includes(FIXED_TEXTS.nowPointArticles) || q.text.includes(FIXED_TEXTS.nowPointSearch))
      if (wasPoint) return pushPoint(i)
      if (q.t === 'checked') now.push({ t: 'checked', text: text as string, refs: refsOf(`now.${i}.refs`, q.refs) })
      else now.push({ t: 'ai', text: text as string })
      nowMap.push(i)
      return
    }
    now.push(q as unknown as NowPart)
    nowMap.push(i)
  })

  // ---------- AI の見方（立場を lean の順に並べ替え、進む先の stance を付け替える） ----------
  const vIn = isObj(input.view) ? input.view : { stances: [], split: null, paths: null, note: null }
  const stancesIn = Array.isArray(vIn.stances) ? vIn.stances : []
  const stanceMap = stancesIn
    .map((_, i) => i)
    .sort((a, b) => leanRank(stancesIn[a]?.lean) - leanRank(stancesIn[b]?.lean) || a - b)
  const stances: Stance[] = stanceMap.map((i) => {
    const s = stancesIn[i] as unknown
    // 形の違う立場は、そのまま渡して checkWord に断らせる（例外を投げない）
    if (!isObj(s)) return s as Stance
    return { name: clean(s.name), lean: s.lean, text: clean(s.text), refs: refsOf(`view.stances.${i}.refs`, s.refs) } as Stance
  })
  let paths: Path[] | null = null
  let pathMap: number[] = []
  if (Array.isArray(vIn.paths)) {
    const mapped = vIn.paths.map((p, k) => {
      const at = typeof p?.stance === 'number' ? stanceMap.indexOf(p.stance) : -1
      return { k, path: { stance: at >= 0 ? at : (p?.stance as number), gain: clean(p?.gain), cost: clean(p?.cost) } as Path, at }
    })
    mapped.sort((a, b) => (a.at < 0 ? 1 : 0) - (b.at < 0 ? 1 : 0) || a.at - b.at || a.k - b.k)
    paths = mapped.map((x) => x.path)
    pathMap = mapped.map((x) => x.k)
  } else if (vIn.paths !== null) paths = vIn.paths as never
  const view = {
    stances,
    split: clean(vIn.split),
    paths,
    note: clean(vIn.note),
  }

  // ---------- 拾ったきっかけ ----------
  let trigger: Trigger | null = null
  let articles: GuideArticle[] = []
  let kind: WordKind = input.kind
  const signalTexts: unknown[] = []
  const t = input.trigger as unknown
  if (typeof t === 'string') {
    const cand = t.trim() ? ctx.candidate(t.trim()) : null
    if (!cand) {
      triggerFailed = true
      err('trigger', 'trigger-unknown', 'trigger はこの回の候補にありません（候補の c… で指してください）')
    } else if (!candidateOk(cand)) {
      triggerFailed = true
      err('trigger', 'trigger-broken', 'trigger の候補の控えの形が読めません（この候補はきっかけにできません）')
    } else if (cand.kind === 'trends') {
      const raw = typeof cand.at === 'number' && Number.isFinite(cand.at) ? jstDateTimeOf(cand.at) : publishedAtOf(cand.at)
      // ミリ秒で受けても配信の pubDate の文字で受けても、同じ時刻は同じ形（秒なし）にそろえる（記録の at と id が渡し方で変わらない）
      const at = isJstDateTime(raw) ? jstDateTimeOf(Date.parse(raw)) : null
      if (at === null) {
        triggerFailed = true
        err('trigger', 'trigger-at', '急上昇の項目の時刻が読めません（この候補はきっかけにできません）')
      }
      const same = headWord !== '' && normalizeIdText(cand.term) === normalizeIdText(headWord)
      trigger = { kind: 'trends', geo: 'JP', term: same ? cand.term : null, at: at ?? '', url: cand.url }
      articles = guideArticlesOf(cand.articles)
      kind = 'trend'
      signalTexts.push(cand.term, ...cand.articles.filter(isObj).flatMap((a) => [a.title, a.outletName]))
    } else {
      trigger = {
        kind: 'notice',
        outlet: canonicalOutletName(cand.outlet, dir),
        title: cut(cand.title, L.sourceTitle),
        at: publishedAtOf(cand.published),
        url: cand.url,
      }
      kind = 'trend'
      signalTexts.push(cand.title, cand.body)
    }
  } else if (isObj(t) && typeof t.staple === 'string') {
    let from: { termId: string; term: string } | null = null
    if (typeof t.from === 'string' && t.from.trim()) {
      const e = effective.get(t.from.trim())
      if (!e || !entryOk(e) || e.retired === true) {
        triggerFailed = true
        err('trigger', 'trigger-from', 'trigger.from は辞書の語の termId にしてください')
      } else from = { termId: e.termId, term: e.term }
    } else if (t.from !== null && t.from !== undefined) {
      triggerFailed = true
      err('trigger', 'trigger-from', 'trigger.from は辞書の語の termId か null にしてください')
    }
    trigger = { kind: 'staple', via: t.staple as never, from }
    kind = 'staple'
  } else {
    triggerFailed = true
    err('trigger', 'type', 'trigger は候補の c… か { staple, from } にしてください')
  }
  if (!triggerFailed && kind !== input.kind) warn('kind', 'kind-adjusted', `kind をきっかけの種類に合わせました（${kind}）`)

  // ---------- 探す語 ----------
  const extra = typeof input.searchExtra === 'string' ? clean(input.searchExtra) : ''
  let searchQuery = headWord
  if (extra) {
    searchQuery = normalizeIdText(extra).includes(normalizeIdText(headWord)) ? extra : `${headWord}（${extra}）`
    if (countChars(searchQuery) > L.searchQuery) {
      warn('searchExtra', 'search-long', `探す語が ${L.searchQuery}字を超えるので、見出しの語だけで探します`)
      searchQuery = headWord
    }
  }

  // ---------- 記録 ----------
  const basisOf = (k: 'what' | 'why') => {
    const b = isObj(input.basis) && isObj(input.basis[k]) ? input.basis[k] : { by: 'ai' as const, refs: [] }
    return { by: b.by, refs: refsOf(`basis.${k}.refs`, b.refs) }
  }
  const basis = { what: basisOf('what'), why: basisOf('why') }
  const body = [
    headWord,
    oneLine,
    what,
    why,
    ...now.map((p) => (isObj(p) && 'text' in p ? p.text : null)),
    ...stances.flatMap((s) => (isObj(s) ? [s.name, s.text] : [])),
    view.split,
    ...(paths ?? []).flatMap((p) => [p?.gain, p?.cost]),
    view.note,
    ...related.flatMap((r) => [r.term, r.line]),
  ]
  const maker = makerMentioned([...signalTexts, ...materialTexts, ...body], ctx.makers)
  const interest: Interest[] = [...(maker ? (['maker'] as const) : []), ...(input.aiIsParty === true ? (['ai'] as const) : [])]
  // 知らせは書く係の書いた印（aiIsParty）だけで決める。maker の印（道しるべの題・社名からも付く）を混ぜると、知らせの有る無しから、書く係が
  // 見ていない記事の題に作り手の名前があったかが漏れる（作り直しの設計の 5.3・1.5 の 6）
  if (input.field === 'digital' && input.aiIsParty !== true)
    warn(
      'aiIsParty',
      'interest',
      'AI・デジタルの分野の言葉ですが、aiIsParty が true ではありません（AI に関わる言葉か確かめてください）',
    )

  const record: WordItem = {
    id: '',
    v: 2,
    createdAt: ctx.createdAt,
    by: 'connector',
    ai: 'claude',
    model: ctx.model,
    runId: ctx.runId,
    editionId: ctx.editionId,
    rank: input.rank,
    kind,
    subject: input.subject,
    field: input.field,
    word: headWord,
    termId,
    reading,
    aliases: (head?.aliases ?? []).slice(0, L.aliases),
    asOf: input.asOf,
    oneLine,
    what,
    why,
    now,
    view,
    related,
    trigger: trigger as Trigger,
    articles,
    searchQuery,
    sources,
    basis,
    aiAsOf: ctx.aiAsOf,
    interest,
    prevDate: termId ? (ctx.prevDate?.(termId) ?? null) : null,
    check: ctx.check ?? { claims: 0, fixed: 0, model: null },
  }
  record.id = topicIdOf(record)

  const maps: PathMaps = {
    now: nowMap,
    stances: stanceMap,
    paths: pathMap,
    sources: sourceMap,
    related: relatedMap,
    relatedNew,
  }
  const checked = checkWord(record, { outlets: dir, personStage: ctx.personStage })
  for (const e of checked.errors) {
    const path = inputPathOf(e.path, maps)
    // 解けなかった物（見出しの語・きっかけ・裏付け）から出る誤りは、解けなかった訳で足りる。外れた控えを指していた refs の欄は refErrorPaths
    // で外すので、外れた控えと関わりの無い refs の誤り（checked の文の refs が [] など）は、裏付けが外れても返す
    if (headFailed && (path === 'word' || path === 'searchExtra')) continue
    if (triggerFailed && path === 'trigger') continue
    if (sourceFailed && path === 'backing') continue
    if (refErrorPaths.has(path)) continue
    if (!errors.some((x) => x.path === path && x.code === e.code)) err(path, e.code, e.message)
  }
  for (const x of checked.warnings) warn(inputPathOf(x.path, maps), x.code, x.message)
  return { word: errors.length ? null : record, errors, warnings, termEntries }
}
