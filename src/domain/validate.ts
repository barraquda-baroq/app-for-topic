// 記録の確かめ（コネクタが送る直前。docs/SPEC.md の 7.1 の「上限の一覧と決まりの範囲」の「確かめる場所」・作り直しの設計の 2.2・2.3・4.4）。
// 上限（RECORD_LIMITS）・形・決まった値・名札（id）・表どうしの決まりに合わない物は断る物（errors）、決まりの範囲（WORD_NORMS）の外は
// 知らせる物（warnings。断らない。定期実行の報告に書く）として分けて返す（docs/SPEC.md の 16.6 の 13）。
// アプリの読み取りは、ここでは断らずに src/domain/repair.ts で表示用に直す（壊さない・書き戻さない）。
// 段階3のコネクタは、入力の形（JSON Schema）と、下書きを置く時（connector/src/vault/drafts.ts）でも確かめる（重ねる）。資料の控え・人の印・
// 今の辞書・「届けた」の表・30日の内の言葉など、クラウドや DO の写しを見ないと分からない決まりは、ここでは見ない。
// 誤りの文は欄の道と字数・数だけを出し、記録の値（記事への道しるべ・急上昇の語・出典の題や URL など）を引かない（作り直しの設計の 1.5 の 18）。
import { stableStringify } from './equal'
import {
  correctionIdOf,
  CORRECTION_ID_RE,
  editionFailIdOf,
  editionIdOf,
  editionIdOfRecordId,
  EDITION_ID_RE,
  normalizeIdText,
  parseEditionId,
  READ_ID_RE,
  termIdOf,
  termPackIdOf,
  TERM_ID_RE,
  topicIdOf,
  TOPIC_ID_RE,
} from './ids'
import { addDaysToDate, isJstDateTime, isPublishedAt, isYm, isYmd, RETENTION_DAYS } from './jst'
import { countChars, RECORD_LIMITS, WORD_NORMS } from './limits'
import {
  DEFAULT_OUTLETS,
  httpsHostOf,
  isAllowedSourceUrl,
  isPlainHttpsUrl,
  isTrendsPageUrl,
  type OutletDirectory,
} from './outlets'
import {
  BASIS_VALUES,
  FIELD_VALUES,
  INTEREST_VALUES,
  isOneOf,
  KNOWN_V,
  LEAN_VALUES,
  NOW_PART_KINDS,
  PERSON_STAGE_VALUES,
  REASON_KIND_VALUES,
  SLOT_VALUES,
  STAPLE_VIA_VALUES,
  TRIGGER_KIND_VALUES,
  WORD_KIND_VALUES,
  WORD_SUBJECT_VALUES,
  type Edition,
  type Field,
  type PersonStage,
  type TableName,
  type TermEntry,
  type WordItem,
} from './types'

/** 断る訳・知らせる訳（path は欄の道。例 'view.stances[1].text'・'now[0].refs[0]'） */
export interface Problem {
  path: string
  code: string
  message: string
}

export interface CheckResult {
  errors: Problem[]
  warnings: Problem[]
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 確かめた訳を集める（文は欄の道と字数・数だけ。値は引かない） */
class Collector {
  readonly errors: Problem[] = []
  readonly warnings: Problem[] = []

  err(path: string, code: string, message: string): void {
    this.errors.push({ path, code, message })
  }

  warn(path: string, code: string, message: string): void {
    this.warnings.push({ path, code, message })
  }

  /** 文字の欄（字数は countChars。nullable なら null も通す） */
  text(path: string, v: unknown, min: number, max: number, nullable = false): v is string {
    if (v === null && nullable) return false
    if (typeof v !== 'string') {
      this.err(path, 'type', `${path} は文字${nullable ? 'か null' : ''}にしてください`)
      return false
    }
    const n = countChars(v)
    if (n < min || n > max) {
      this.err(path, 'length', `${path} は ${min}〜${max}字にしてください（${n}字）`)
      return false
    }
    return true
  }

  /** ふつうの文の欄（字数に加えて、改行・URL・記法の記号を断る。isPlainText） */
  plain(path: string, v: unknown, min: number, max: number, nullable = false): v is string {
    if (!this.text(path, v, min, max, nullable)) return false
    if (!isPlainText(v)) {
      this.err(path, 'plain', `${path} に改行・URL・記法の記号は使えません`)
      return false
    }
    return true
  }

  /** 整数の欄 */
  int(path: string, v: unknown, min: number, max: number, nullable = false): void {
    if (v === null && nullable) return
    if (typeof v !== 'number' || !Number.isInteger(v))
      this.err(path, 'type', `${path} は整数${nullable ? 'か null' : ''}にしてください`)
    else if (v < min || v > max) this.err(path, 'range', `${path} は ${min}〜${max} にしてください（${v}）`)
  }

  bool(path: string, v: unknown): void {
    if (typeof v !== 'boolean') this.err(path, 'type', `${path} は true か false にしてください`)
  }

  oneOf(path: string, values: readonly string[], v: unknown): boolean {
    if (isOneOf(values, v)) return true
    this.err(path, 'value', `${path} は ${values.join('・')} のどれかにしてください`)
    return false
  }

  /** 並びの欄（数の上限も見る） */
  list(path: string, v: unknown, min: number, max: number): v is unknown[] {
    if (!Array.isArray(v)) {
      this.err(path, 'type', `${path} は並びにしてください`)
      return false
    }
    if (v.length < min || v.length > max) this.err(path, 'count', `${path} は ${min}〜${max}件にしてください（${v.length}件）`)
    return true
  }

  obj(path: string, v: unknown, nullable = false): v is Obj {
    if (v === null && nullable) return false
    if (!isObj(v)) {
      this.err(path, 'type', `${path} はオブジェクト${nullable ? 'か null' : ''}にしてください`)
      return false
    }
    return true
  }

  /** ふつうの文の並びの欄（各要素の字数も見る） */
  plains(path: string, v: unknown, minCount: number, maxCount: number, minChars: number, maxChars: number): string[] {
    if (!this.list(path, v, minCount, maxCount)) return []
    const out: string[] = []
    v.forEach((s, i) => {
      if (this.plain(`${path}[${i}]`, s, minChars, maxChars)) out.push(s)
    })
    return out
  }

  /** 'YYYY-MM' か null の欄 */
  ymOrNull(path: string, v: unknown): void {
    if (v !== null && !isYm(v)) this.err(path, 'format', `${path} は 'YYYY-MM' か null にしてください`)
  }

  /** 語の id（'t' ＋ 12字）の欄 */
  termId(path: string, v: unknown): v is string {
    if (typeof v === 'string' && TERM_ID_RE.test(v)) return true
    this.err(path, 'id', `${path} は 't' ＋ 12字にしてください`)
    return false
  }

  /** 記録の json の長さ（docs/SPEC.md の 7.7） */
  json(table: TableName, record: unknown): void {
    const n = stableStringify(record).length
    const max = RECORD_LIMITS.json[table]
    if (n > max) this.err('', 'json', `記録の json が ${n}字です（${table} は ${max}字まで）`)
  }

  result(): CheckResult {
    return { errors: this.errors, warnings: this.warnings }
  }
}

/** 改行・URL・記法の記号を含まない、ふつうの文か（言葉の文・辞書の文・訂正の文。docs/SPEC.md の 7.1・7.3。4.6） */
export function isPlainText(s: string): boolean {
  if (/[\r\n\u2028\u2029]/.test(s)) return false
  if (/https?:\/\/|www\./i.test(s)) return false
  // Markdown・HTML の記法（コード・太字・取り消し線・リンク・タグ・見出し・引用）
  return !/`|\*\*|__|~~|\]\(|<\/?[a-z!]|^\s*#{1,6}\s|^\s*>/i.test(s)
}

/**
 * 記事への道しるべの URL の形か（形のそろった https: の URL（src/domain/outlets.ts の isPlainHttpsUrl。利用者の名前の印・ポートの印・
 * 空白・改行・制御文字・書式文字・逆斜線が無い）で、ホストに点がある・500字まで。作り直しの設計の 2.5 の「道しるべの URL の決まり」。
 * アプリのリンクの決まり（src/domain/guideLinks.ts の guideLinkUrl）と同じ形にする）
 */
export function isGuideUrl(url: unknown): url is string {
  if (typeof url !== 'string' || countChars(url) > RECORD_LIMITS.word.articleUrl) return false
  return isPlainHttpsUrl(url) && isDottedHttpsUrl(url)
}

/**
 * https: で、利用者の名前やポートが無く、ホストに点がある URL か。ふつうのドメイン名だけを通す: 空のラベル（両端の点・続く点）・IP の数の
 * ホスト（最後のラベルが数字だけ）・書いてあるポート（既定の :443 も。URL の部品は既定のポートを消すので、元の文字で見る）は断る
 */
function isDottedHttpsUrl(url: string): boolean {
  const host = httpsHostOf(url)
  if (host === null || !host.includes('.')) return false
  const labels = host.split('.')
  if (!labels.every(Boolean) || /^[0-9]+$/.test(labels[labels.length - 1])) return false
  const authority = /^https:\/\/([^/?#]*)/i.exec(url)?.[1]
  return authority !== undefined && !authority.includes(':')
}

/** 読みの文字か（ひらがな・カタカナ・長音・中点・空白。外れたら知らせるだけ） */
const isReading = (s: string): boolean => /^[ぁ-ゖァ-ヺー・ゝゞヽヾ\s]+$/u.test(s)

function connectorBase(c: Collector, r: Obj, v: number): void {
  if (r.v !== v) c.err('v', 'value', `v は ${v} にしてください`)
  if (typeof r.createdAt !== 'number' || !Number.isFinite(r.createdAt) || r.createdAt < 0)
    c.err('createdAt', 'type', 'createdAt はミリ秒の数にしてください')
  if (r.by !== 'connector') c.err('by', 'value', "by は 'connector' にしてください")
  if (r.ai !== 'claude') c.err('ai', 'value', "ai は 'claude' にしてください")
  c.text('model', r.model, 1, RECORD_LIMITS.base.model)
  c.text('runId', r.runId, 1, RECORD_LIMITS.base.runId)
}

function userBase(c: Collector, r: Obj): void {
  if (r.v !== 1) c.err('v', 'value', 'v は 1 にしてください')
  for (const k of ['createdAt', 'updatedAt'] as const)
    if (typeof r[k] !== 'number' || !Number.isFinite(r[k]) || (r[k] as number) < 0)
      c.err(k, 'type', `${k} はミリ秒の数にしてください`)
  if (r.by !== 'user') c.err('by', 'value', "by は 'user' にしてください")
  if (r.ai !== null) c.err('ai', 'value', 'ai は null にしてください')
}

const safe = <T>(f: () => T): T | null => {
  try {
    return f()
  } catch {
    return null
  }
}

// ---------- 言葉の字数（作り直しの設計の 2.3。決まった文の字数は WORD_NORMS.fixedChars） ----------

/** 言葉の欄ごとの字数と本文の合計（いま世界では は point の決まった文を、本文は結びの文を含めて数える） */
export interface WordChars {
  oneLine: number
  what: number
  why: number
  now: number
  view: number
  related: number
  body: number
}

const lenOf = (v: unknown): number => (typeof v === 'string' ? countChars(v) : 0)
const objs = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : [])

/** 形の分からない値も数えられる形で数える（文字でない欄・要素は 0 字） */
function charsOf(w: Obj): WordChars {
  const now = objs(w.now).reduce(
    (n, p) => n + (p.t === 'point' ? WORD_NORMS.fixedChars.point : p.t === 'checked' || p.t === 'ai' ? lenOf(p.text) : 0),
    0,
  )
  const v = isObj(w.view) ? w.view : {}
  const view =
    objs(v.stances).reduce((n, s) => n + lenOf(s.name) + lenOf(s.text), 0) +
    lenOf(v.split) +
    objs(v.paths).reduce((n, p) => n + lenOf(p.gain) + lenOf(p.cost), 0) +
    lenOf(v.note)
  const related = objs(w.related).reduce((n, r) => n + lenOf(r.term) + lenOf(r.line), 0)
  const oneLine = lenOf(w.oneLine)
  const what = lenOf(w.what)
  const why = lenOf(w.why)
  const body = oneLine + what + why + now + view + WORD_NORMS.fixedChars.closing + related
  return { oneLine, what, why, now, view, related, body }
}

/** 言葉の欄ごとの字数と本文の合計（作り物の字数の確かめ・決まりの文の狙いの確かめにも使う） */
export function wordChars(word: Pick<WordItem, 'oneLine' | 'what' | 'why' | 'now' | 'view' | 'related'>): WordChars {
  return charsOf(word as unknown as Obj)
}

// ---------- 言葉（表 topics の1件。作り直しの設計の 2.2） ----------

export interface WordCheckOptions {
  /** 社の名前の一覧（作り物の版では作り物の一覧） */
  outlets?: OutletDirectory
  /** 人の言葉を許す段（〔問F〕。既定は WORD_NORMS.personStage） */
  personStage?: PersonStage
}

/** 範囲の外を知らせる（字数の決まり） */
function normChars(c: Collector, path: string, label: string, n: number, range: { min: number; max: number }): void {
  if (n < range.min || n > range.max) c.warn(path, 'norm', `${label}が ${n}字です（目安は ${range.min}〜${range.max}字）`)
}

/** 記事への道しるべの並び（言葉と「また話題に」の行で同じ形） */
function articlesInto(c: Collector, path: string, v: unknown): void {
  const L = RECORD_LIMITS.word
  if (!c.list(path, v, 0, L.articles)) return
  v.forEach((a, i) => {
    const q = `${path}[${i}]`
    if (!c.obj(q, a)) return
    c.text(`${q}.title`, a.title, 1, L.articleTitle)
    c.text(`${q}.outletName`, a.outletName, 1, L.articleOutlet)
    if (c.text(`${q}.url`, a.url, 1, L.articleUrl) && !isGuideUrl(a.url))
      c.err(`${q}.url`, 'url', `${q}.url は https: で、利用者の名前やポートが無く、ホストに点がある URL にしてください`)
  })
}

/** 言葉を確かめる（コネクタが送る直前） */
export function checkWord(word: unknown, opts: WordCheckOptions = {}): CheckResult {
  const c = new Collector()
  if (!c.obj('', word)) return c.result()
  const w = word
  const L = RECORD_LIMITS.word
  const N = WORD_NORMS
  connectorBase(c, w, KNOWN_V.topics)

  // 名札（id）: 版の id ＋ 中身の指紋8字（docs/SPEC.md の 7.7。指紋に入れない欄は src/domain/ids.ts）
  const idOk = typeof w.id === 'string' && TOPIC_ID_RE.test(w.id)
  if (!idOk) c.err('id', 'id', "id は '{版の id}-{指紋8字}' の形にしてください")
  const edition = parseEditionId(w.editionId)
  if (!edition) c.err('editionId', 'id', 'editionId は版の id（YYYY-MM-DD-12・20）にしてください')
  else if (idOk && !(w.id as string).startsWith(`${w.editionId}-`)) c.err('id', 'id', 'id は editionId で始めてください')
  if (idOk && safe(() => topicIdOf(w as unknown as WordItem)) !== w.id)
    c.err('id', 'id', 'id が中身の指紋と合いません（中身から作り直してください）')

  c.int('rank', w.rank, L.rankMin, L.rankMax)
  c.oneOf('kind', WORD_KIND_VALUES, w.kind)
  c.oneOf('subject', WORD_SUBJECT_VALUES, w.subject)
  c.oneOf('field', FIELD_VALUES, w.field)
  const wordOk = c.plain('word', w.word, 1, L.word)
  const ownTermId = c.termId('termId', w.termId) ? w.termId : null
  if (c.plain('reading', w.reading, 1, L.reading) && !isReading(w.reading))
    c.warn('reading', 'norm', '読みはひらがな（英字の語はカタカナ）で書いてください')
  c.plains('aliases', w.aliases, 0, L.aliases, 1, L.alias)
  c.ymOrNull('asOf', w.asOf)

  const chars = charsOf(w)
  if (c.plain('oneLine', w.oneLine, 1, L.oneLine)) normChars(c, 'oneLine', '一言で', chars.oneLine, N.oneLine)
  if (c.plain('what', w.what, 1, L.what)) normChars(c, 'what', 'どういうもの？', chars.what, N.what)
  if (c.plain('why', w.why, 1, L.why)) normChars(c, 'why', 'なぜ大事？', chars.why, N.why)

  // 説明の裏付け（refs が指す先なので先に数える）
  const dir = opts.outlets ?? DEFAULT_OUTLETS
  const sourceCount = Array.isArray(w.sources) ? w.sources.length : 0
  if (c.list('sources', w.sources, 0, L.sources)) {
    if (w.sources.length > N.sources.max)
      c.warn('sources', 'norm', `説明の裏付けが ${w.sources.length}本です（目安は ${N.sources.min}〜${N.sources.max}本）`)
    w.sources.forEach((s, i) => {
      const p = `sources[${i}]`
      if (!c.obj(p, s)) return
      const outletOk = c.text(`${p}.outlet`, s.outlet, 1, L.outlet)
      c.text(`${p}.title`, s.title, 1, L.sourceTitle)
      const viaOk = s.via === null || c.text(`${p}.via`, s.via, 1, L.via, true)
      if (c.text(`${p}.url`, s.url, 1, L.url) && outletOk && viaOk) {
        if (!isAllowedSourceUrl({ outlet: s.outlet as string, url: s.url, via: s.via as string | null }, dir))
          c.err(`${p}.url`, 'url', `${p}.url は https: で、ホストが社か読んだ所の決まったホストの URL にしてください`)
      }
      if (s.publishedAt !== null && !isPublishedAt(s.publishedAt))
        c.err(
          `${p}.publishedAt`,
          'format',
          `${p}.publishedAt は 'YYYY-MM-DDTHH:MM(:SS)?+09:00' か 'YYYY-MM-DD' か null にしてください`,
        )
      c.text(`${p}.publishedNote`, s.publishedNote, 1, L.publishedNote, true)
      // 著者（段階3で足した欄。無い・null・1〜80字の文字だけ）
      if (s.author !== undefined) c.text(`${p}.author`, s.author, 1, L.author, true)
      // 読んだ日（言葉の版で足した欄。'YYYY-MM-DD' か null）
      if (s.readAt !== null && !isYmd(s.readAt))
        c.err(`${p}.readAt`, 'format', `${p}.readAt は 'YYYY-MM-DD' か null にしてください`)
    })
  }

  /** sources の添え字の並び（重なり無し） */
  const refsInto = (path: string, v: unknown): void => {
    if (!c.list(path, v, 0, L.sources)) return
    const seen = new Set<number>()
    v.forEach((r, i) => {
      const q = `${path}[${i}]`
      if (typeof r !== 'number' || !Number.isInteger(r)) c.err(q, 'type', `${q} は整数にしてください`)
      else if (r < 0 || r >= sourceCount)
        c.err(
          q,
          'ref',
          sourceCount ? `${q} は sources の添え字（0〜${sourceCount - 1}）にしてください` : `${q} の指す sources がありません`,
        )
      else if (seen.has(r)) c.err(q, 'rule', `${q} が2回あります`)
      else seen.add(r)
    })
  }

  // いま世界では（出典つきの文は refs が1つ以上。point の決まった文は1つまで）
  if (c.list('now', w.now, L.nowMin, L.now)) {
    let points = 0
    w.now.forEach((p, i) => {
      const q = `now[${i}]`
      if (!c.obj(q, p)) return
      if (p.t === 'checked') {
        c.plain(`${q}.text`, p.text, 1, L.nowText)
        if (Array.isArray(p.refs) && p.refs.length === 0)
          c.err(`${q}.refs`, 'rule', `${q} は出典つきの文なので、refs を1つ以上付けてください`)
        refsInto(`${q}.refs`, p.refs)
      } else if (p.t === 'ai') c.plain(`${q}.text`, p.text, 1, L.nowText)
      else if (p.t === 'point') {
        points += 1
        if (points > 1) c.err(q, 'rule', 'point（いまの動きは記事で確かめてください）は1つまでにしてください')
      } else c.err(`${q}.t`, 'value', `${q}.t は ${NOW_PART_KINDS.join('・')} のどれかにしてください`)
    })
    if (chars.now > L.nowTotal) c.err('now', 'length', `now は合計 ${L.nowTotal}字までにしてください（${chars.now}字）`)
    else normChars(c, 'now', 'いま世界では', chars.now, N.now)
  }

  // AI の見方（立場は 0 か 2〜4。立場が2つ以上なら split・paths が要り、0 なら note が要る）
  let stanceCount = 0
  if (c.obj('view', w.view)) {
    const v = w.view
    const texts: number[] = []
    if (c.list('view.stances', v.stances, 0, L.stances)) {
      stanceCount = v.stances.length
      if (stanceCount === 1) c.err('view.stances', 'rule', '立場は 0 か 2〜4 つにしてください（1つだけの立場は断ります）')
      else if (stanceCount > N.stances.max)
        c.warn('view.stances', 'norm', `立場が ${stanceCount}つです（目安は ${N.stances.min}〜${N.stances.max}つ）`)
      let lastLean = -1
      let leanOrderOk = true
      v.stances.forEach((s, i) => {
        const q = `view.stances[${i}]`
        if (!c.obj(q, s)) return
        c.plain(`${q}.name`, s.name, 1, L.stanceName)
        if (c.oneOf(`${q}.lean`, LEAN_VALUES, s.lean)) {
          const k = LEAN_VALUES.indexOf(s.lean as (typeof LEAN_VALUES)[number])
          if (k < lastLean) leanOrderOk = false
          lastLean = k
        }
        if (c.plain(`${q}.text`, s.text, 1, L.stanceText)) texts.push(countChars(s.text))
        refsInto(`${q}.refs`, s.refs)
      })
      if (!leanOrderOk) c.err('view.stances', 'rule', '立場は lean の change → keep → other の順に並べてください')
      // 立場どうしの言い分の分量の差（(最大 − 最小) ÷ 最大。百分率の整数で比べる）
      if (stanceCount >= 2 && texts.length === stanceCount) {
        const max = Math.max(...texts)
        const min = Math.min(...texts)
        const D = N.stanceDiff
        if ((max - min) * 100 > max * D.rejectPercent)
          c.err(
            'view.stances',
            'balance',
            `立場どうしの言い分の分量の差が${D.rejectPercent}%を超えています（最大 ${max}字・最小 ${min}字）`,
          )
        else if ((max - min) * 100 > max * D.warnPercent)
          c.warn(
            'view.stances',
            'norm',
            `立場どうしの言い分の分量の差が${D.warnPercent}%を超えています（最大 ${max}字・最小 ${min}字）`,
          )
      }
    }
    const listed = Array.isArray(v.stances)
    if (listed && stanceCount >= 2) {
      if (v.split === null) c.err('view.split', 'rule', '立場が2つ以上の時は split（どこで分かれるか）を書いてください')
      else c.plain('view.split', v.split, 1, L.split)
      if (v.paths === null) c.err('view.paths', 'rule', '立場が2つ以上の時は paths（立場ごとの得る物と失う物）を書いてください')
      else if (c.list('view.paths', v.paths, 0, L.stances)) {
        if (v.paths.length !== stanceCount)
          c.err('view.paths', 'rule', `paths は立場ごとに1つ（${stanceCount}つ）にしてください（${v.paths.length}つ）`)
        const seen = new Set<number>()
        v.paths.forEach((p, i) => {
          const q = `view.paths[${i}]`
          if (!c.obj(q, p)) return
          if (typeof p.stance !== 'number' || !Number.isInteger(p.stance) || p.stance < 0 || p.stance >= stanceCount)
            c.err(`${q}.stance`, 'ref', `${q}.stance は view.stances の添え字（0〜${stanceCount - 1}）にしてください`)
          else if (seen.has(p.stance)) c.err(`${q}.stance`, 'rule', `${q}.stance の立場が2回あります（立場ごとに1つ）`)
          else seen.add(p.stance)
          c.plain(`${q}.gain`, p.gain, 1, L.pathText)
          c.plain(`${q}.cost`, p.cost, 1, L.pathText)
        })
      }
      if (v.note !== null) c.err('view.note', 'rule', '立場が2つ以上の時は note を null にしてください')
    } else if (listed && stanceCount === 0) {
      if (v.split !== null) c.err('view.split', 'rule', '立場が無い時は split を null にしてください')
      if (v.paths !== null) c.err('view.paths', 'rule', '立場が無い時は paths を null にしてください')
      if (v.note === null) c.err('view.note', 'rule', '立場が無い時は note（読み解きの要所）を書いてください')
      else c.plain('view.note', v.note, 1, L.note)
    }
    if (chars.view > L.viewTotal) c.err('view', 'length', `view は合計 ${L.viewTotal}字までにしてください（${chars.view}字）`)
    else normChars(c, 'view', 'AI の見方', chars.view, N.view)
  }

  // つながる言葉（見出しの語と重ならない・同じ語は1つ）
  if (c.list('related', w.related, L.relatedMin, L.related)) {
    if (w.related.length < N.related.min || w.related.length > N.related.max)
      c.warn('related', 'norm', `つながる言葉が ${w.related.length}語です（目安は ${N.related.min}〜${N.related.max}語）`)
    const seen = new Set<string>()
    w.related.forEach((r, i) => {
      const q = `related[${i}]`
      if (!c.obj(q, r)) return
      if (c.termId(`${q}.termId`, r.termId)) {
        if (r.termId === ownTermId) c.err(`${q}.termId`, 'rule', `${q} は見出しの語と同じ語です`)
        else if (seen.has(r.termId)) c.err(`${q}.termId`, 'rule', `${q} の語は、もう前に出ています`)
        else seen.add(r.termId)
      }
      c.plain(`${q}.term`, r.term, 1, L.relatedTerm)
      if (c.plain(`${q}.line`, r.line, 1, L.relatedLine))
        normChars(c, `${q}.line`, 'つながる言葉の一行', countChars(r.line), N.relatedLine)
      c.ymOrNull(`${q}.asOf`, r.asOf)
      c.plains(`${q}.aliases`, r.aliases, 0, L.aliases, 1, L.alias)
    })
  }

  // 拾ったきっかけ（いま話題は信号から、定番は定番の種類から）
  if (c.obj('trigger', w.trigger)) {
    const t = w.trigger
    const kindOf = t.kind === 'staple' ? 'staple' : t.kind === 'trends' || t.kind === 'notice' ? 'trend' : null
    if (kindOf && isOneOf(WORD_KIND_VALUES, w.kind) && kindOf !== w.kind)
      c.err(
        'trigger.kind',
        'rule',
        'いま話題（trend）の言葉は trends か notice、定番（staple）の言葉は staple のきっかけにしてください',
      )
    if (t.kind === 'trends') {
      if (t.geo !== 'JP') c.err('trigger.geo', 'value', "trigger.geo は 'JP' にしてください")
      // 急上昇の語は見出しの語と同じ時だけ持つ（違う語を記録に残さない。D11・作り直しの設計の 1.5 の 13）
      if (
        c.text('trigger.term', t.term, 1, L.word, true) &&
        wordOk &&
        normalizeIdText(t.term) !== normalizeIdText(w.word as string)
      )
        c.err('trigger.term', 'rule', 'trigger.term は見出しの語と同じ時だけ書き、違う時は null にしてください')
      if (!isJstDateTime(t.at)) c.err('trigger.at', 'format', 'trigger.at は日本時間の時差つきの日時にしてください')
      // 急上昇の一覧のページの URL だけ（社の一覧の trends の社のホスト。アプリのリンクの決まり src/domain/guideLinks.ts の triggerLinkUrl と同じ）
      if (c.text('trigger.url', t.url, 1, L.url) && !(isTrendsPageUrl(t.url, dir) && isDottedHttpsUrl(t.url)))
        c.err('trigger.url', 'url', 'trigger.url は急上昇の一覧のページ（決まったホストの https: の URL）にしてください')
    } else if (t.kind === 'notice') {
      const outletOk = c.text('trigger.outlet', t.outlet, 1, L.outlet)
      c.text('trigger.title', t.title, 1, L.sourceTitle)
      if (t.at !== null && !isPublishedAt(t.at))
        c.err('trigger.at', 'format', "trigger.at は 'YYYY-MM-DDTHH:MM(:SS)?+09:00' か 'YYYY-MM-DD' か null にしてください")
      if (
        c.text('trigger.url', t.url, 1, L.url) &&
        outletOk &&
        !isAllowedSourceUrl({ outlet: t.outlet as string, url: t.url, via: null }, dir)
      )
        c.err('trigger.url', 'url', 'trigger.url は https: で、ホストが発表の社の決まったホストの URL にしてください')
    } else if (t.kind === 'staple') {
      c.oneOf('trigger.via', STAPLE_VIA_VALUES, t.via)
      if (t.from === null) {
        if (t.via === 'deepen') c.err('trigger.from', 'rule', 'deepen（つながる言葉から）は from（元の語）を書いてください')
      } else if (c.obj('trigger.from', t.from, true)) {
        if (t.via !== 'deepen') c.err('trigger.from', 'rule', 'from は deepen の時だけ書き、ほかは null にしてください')
        if (c.termId('trigger.from.termId', t.from.termId) && t.from.termId === ownTermId)
          c.err('trigger.from.termId', 'rule', 'trigger.from は見出しの語と別の語にしてください')
        c.text('trigger.from.term', t.from.term, 1, L.relatedTerm)
      }
    } else c.err('trigger.kind', 'value', `trigger.kind は ${TRIGGER_KIND_VALUES.join('・')} のどれかにしてください`)
  }

  articlesInto(c, 'articles', w.articles)
  c.plain('searchQuery', w.searchQuery, 1, L.searchQuery)

  // AI の知識で書いた所の記録（'sources'・'mixed' は refs が1つ以上、'ai' は refs が []）
  const byOf: Partial<Record<'what' | 'why', string>> = {}
  if (c.obj('basis', w.basis))
    for (const k of ['what', 'why'] as const) {
      const q = `basis.${k}`
      const m = w.basis[k]
      if (!c.obj(q, m)) continue
      const byOk = c.oneOf(`${q}.by`, BASIS_VALUES, m.by)
      refsInto(`${q}.refs`, m.refs)
      if (byOk) byOf[k] = m.by as string
      if (byOk && Array.isArray(m.refs)) {
        if (m.by === 'ai' && m.refs.length > 0) c.err(`${q}.refs`, 'rule', `${q} は AI の知識なので、refs を [] にしてください`)
        else if (m.by !== 'ai' && m.refs.length === 0)
          c.err(`${q}.refs`, 'rule', `${q} は資料で確かめた所があるので、refs を1つ以上付けてください`)
      }
    }

  if (!isYm(w.aiAsOf)) c.err('aiAsOf', 'format', "aiAsOf は 'YYYY-MM' にしてください")

  // 利害の断りの印（maker を先に・重なり無し）
  if (c.list('interest', w.interest, 0, L.interest)) {
    let last = -1
    w.interest.forEach((x, i) => {
      if (!c.oneOf(`interest[${i}]`, INTEREST_VALUES, x)) return
      const k = INTEREST_VALUES.indexOf(x as (typeof INTEREST_VALUES)[number])
      if (k <= last) c.err(`interest[${i}]`, 'rule', 'interest は maker → ai の順に、重ならないように並べてください')
      last = k
    })
  }

  // 前に届けた日と繰り返し（〔問I〕の A。作り直しの設計の 2.9）: 定番は一度見出しにした語を繰り返さない。いま話題は、前に届けた日から30日
  // あけた時だけ書き直す（版の日付 − 30日の日より後なら、前の言葉はまだ30日の内にあるので、版の「また話題に」の行にする。30日の境は
  // src/domain/jst.ts の retentionBoundary と同じ）。前に届けた言葉が定番だったかは記録に無いので、コネクタが「届けた」の表で見る。
  // 版の日付と同じ日（同じ日の前の版で届けた語）は「届けた」語なので、日付の前後では断らず、下の30日の決まり・定番の決まりの文で断る
  // （W4a・W4b の点検の決め。2026-11-30）。版の日付より後の日だけを、日付の誤りとして断る。どの文にも欄の名前 prevDate を入れる（コネクタは
  // この名前で見分けて、書く係には欄の名前を引かない決まった文 PREV_DATE_TEXT を返す。connector/src/vault/drafts.ts）
  if (w.prevDate !== null) {
    if (!isYmd(w.prevDate)) c.err('prevDate', 'format', "prevDate は 'YYYY-MM-DD' か null にしてください")
    else if (edition && w.prevDate > edition.date)
      c.err('prevDate', 'rule', 'prevDate は版の日付か、それより前の日にしてください')
    else if (w.kind === 'staple')
      c.err('prevDate', 'rule', '定番の言葉は、前に見出しにした語を繰り返しません（prevDate のある語は定番にしない）')
    else if (edition && w.kind === 'trend' && w.prevDate > addDaysToDate(edition.date, -RETENTION_DAYS))
      c.err(
        'prevDate',
        'rule',
        `いま話題の言葉を書き直せるのは、前に届けた日（prevDate）から${RETENTION_DAYS}日あけた時だけです（${RETENTION_DAYS}日の内は版の「また話題に」の行にしてください）`,
      )
  }

  if (c.obj('check', w.check)) {
    c.int('check.claims', w.check.claims, 0, L.checkClaims)
    c.int('check.fixed', w.check.fixed, 0, typeof w.check.claims === 'number' ? Math.max(0, w.check.claims) : L.checkClaims)
    c.text('check.model', w.check.model, 1, L.checkModel, true)
  }

  // 人の言葉（〔問F〕。ここで決められる所だけ。人の印のある控え・この回の人数・週の人数はコネクタが控えと写しで断る）。知らない段（打ち間違い
  // など）は、いちばん狭い off に倒す（広い段の側に倒さない）
  if (w.subject === 'person') {
    const given: unknown = opts.personStage ?? N.personStage
    const stage: PersonStage = isOneOf(PERSON_STAGE_VALUES, given) ? given : 'off'
    const field = isOneOf(FIELD_VALUES, w.field) ? (w.field as Field) : null
    if (stage === 'off') c.err('subject', 'rule', '人の言葉は、いまは取り上げません（〔問F〕）')
    else if (stage === 'notice' && field === 'culture')
      c.err('subject', 'rule', '辞典が開くまでは、芸能・スポーツの人（field が culture）は取り上げません（〔問F〕の1段目）')
    if (stage !== 'off') {
      if (byOf.what === 'ai')
        c.err('basis.what.by', 'rule', '人の言葉の「どういうもの？」は資料で確かめた所だけで書いてください（by を ai にしない）')
      else if (byOf.what === 'mixed')
        c.warn(
          'basis.what.by',
          'norm',
          '人の言葉の「どういうもの？」は資料で確かめた所だけで書いてください（一部が AI の知識になっています）',
        )
      // 政治の人でなければ立場を並べない（作り直しの設計の 2.2）。政治の人かは分野では決められない（府省の大臣は economy・law などの分野にも
      // なり、国の首脳は world にもなる）ので、ここでは政治の人でないと言える culture の人だけを知らせ、ほかは照合（verify）の pick・balance に任せる
      if (field === 'culture' && stanceCount > 0)
        c.warn('view.stances', 'norm', '芸能・スポーツの人の言葉は、立場を並べずに note で書いてください')
    }
  }

  // 本文の合計（決まりの1つ。知らせるだけ）
  normChars(c, '', '本文の合計', chars.body, N.body)

  c.json('topics', word)
  return c.result()
}

// ---------- 版・作れなかった印（docs/SPEC.md の 7.2） ----------

/** 版を確かめる（コネクタが送る直前。order の言葉がクラウドにあるか・数の門は、コネクタが別に確かめる） */
export function checkEdition(edition: unknown): CheckResult {
  const c = new Collector()
  if (!c.obj('', edition)) return c.result()
  const e = edition
  const E = RECORD_LIMITS.edition
  const L = RECORD_LIMITS.word
  connectorBase(c, e, KNOWN_V.editions)
  if (!isYmd(e.date)) c.err('date', 'format', "date は 'YYYY-MM-DD' にしてください")
  c.oneOf('slot', SLOT_VALUES, e.slot)
  const idOk = typeof e.id === 'string' && EDITION_ID_RE.test(e.id) && parseEditionId(e.id) !== null
  if (!idOk) c.err('id', 'id', "id は 'YYYY-MM-DD-12' か '-20' にしてください")
  else if (isYmd(e.date) && isOneOf(SLOT_VALUES, e.slot) && e.id !== editionIdOf(e.date, e.slot))
    c.err('id', 'id', 'id は date と slot から作ってください')
  if (c.list('order', e.order, E.orderMin, E.order)) {
    const seen = new Set<string>()
    e.order.forEach((id, i) => {
      if (typeof id !== 'string' || !TOPIC_ID_RE.test(id)) c.err(`order[${i}]`, 'id', `order[${i}] は言葉の id にしてください`)
      else if (typeof e.id === 'string' && !id.startsWith(`${e.id}-`))
        c.err(`order[${i}]`, 'rule', `order[${i}] はこの版の言葉にしてください`)
      else if (seen.has(id)) c.err(`order[${i}]`, 'rule', `order[${i}] の言葉が2回あります`)
      else seen.add(id)
    })
  }
  c.int('candidateCount', e.candidateCount, 0, E.candidateCount, true)
  if (c.list('notChosen', e.notChosen, 0, E.notChosen))
    e.notChosen.forEach((n, i) => {
      const p = `notChosen[${i}]`
      if (!c.obj(p, n)) return
      c.text(`${p}.headline`, n.headline, 1, E.notChosenHeadline)
      c.text(`${p}.whyNot`, n.whyNot, 1, E.whyNot)
    })
  if (c.obj('window', e.window, true)) {
    const { since, until } = e.window
    if (!isJstDateTime(since)) c.err('window.since', 'format', 'window.since は日本時間の時差つきの日時にしてください')
    if (!isJstDateTime(until)) c.err('window.until', 'format', 'window.until は日本時間の時差つきの日時にしてください')
    if (isJstDateTime(since) && isJstDateTime(until) && Date.parse(since) > Date.parse(until))
      c.err('window', 'rule', 'window.since は window.until より前にしてください')
  }
  if (c.obj('usage', e.usage, true))
    for (const k of ['tokens', 'toolCalls', 'minutes'] as const) {
      const v = e.usage[k]
      if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v < 0))
        c.err(`usage.${k}`, 'type', `usage.${k} は 0 以上の数にしてください`)
    }
  // また話題に（〔問I〕。2件まで。前の言葉の id は、この版より前の版の物）
  if (c.list('again', e.again, 0, E.again)) {
    const seen = new Set<string>()
    e.again.forEach((a, i) => {
      const p = `again[${i}]`
      if (!c.obj(p, a)) return
      if (c.termId(`${p}.termId`, a.termId)) {
        if (seen.has(a.termId)) c.err(`${p}.termId`, 'rule', `${p} の語が2回あります`)
        seen.add(a.termId)
      }
      c.plain(`${p}.term`, a.term, 1, L.word)
      c.plain(`${p}.oneLine`, a.oneLine, 1, L.oneLine)
      if (a.wordId !== null) {
        if (typeof a.wordId !== 'string' || !TOPIC_ID_RE.test(a.wordId))
          c.err(`${p}.wordId`, 'id', `${p}.wordId は言葉の id か null にしてください`)
        else if (idOk && (editionIdOfRecordId(a.wordId) ?? '') >= (e.id as string))
          c.err(`${p}.wordId`, 'rule', `${p}.wordId はこの版より前の版の言葉にしてください`)
      }
      if (!isJstDateTime(a.at)) c.err(`${p}.at`, 'format', `${p}.at は日本時間の時差つきの日時にしてください`)
      articlesInto(c, `${p}.articles`, a.articles)
    })
  }
  c.json('editions', edition)
  return c.result()
}

/**
 * 版の決まりの範囲（知らせるだけ。作り直しの設計の 2.3・2.6・4.5）: 語の数（目安 5語）・数の門（3語。本番の回はコネクタが断り、試しの回は
 * 知らせるだけ）・混ぜ方（いま話題 0〜3。いま話題・定番がそれぞれ1語以上）・同じ分野は2語まで・人は1人まで・同じ語は1つ・「また話題に」の
 * 行はその版の言葉の外の語。words は order の言葉（足りない言葉は数えない）。人の数・同じ語はコネクタが下書きで断る
 */
export function checkEditionNorms(
  edition: Pick<Edition, 'order'> & Partial<Pick<Edition, 'again'>>,
  words: readonly Pick<WordItem, 'id' | 'kind' | 'field' | 'subject' | 'termId'>[],
): Problem[] {
  const c = new Collector()
  const N = WORD_NORMS
  if (edition.order.length !== N.editionWords)
    c.warn('order', 'norm', `言葉が ${edition.order.length}語です（目安は ${N.editionWords}語）`)
  if (edition.order.length < N.editionGate)
    c.warn('order', 'norm', `言葉が数の門（${N.editionGate}語）に届いていません（${edition.order.length}語）`)
  const byId = new Map(words.map((w) => [w.id, w]))
  const inOrder = edition.order.map((id) => byId.get(id)).filter((w) => w !== undefined)
  const trends = inOrder.filter((w) => w.kind === 'trend').length
  const staples = inOrder.filter((w) => w.kind === 'staple').length
  const M = N.kindMix
  if (trends > M.trendMax) c.warn('order', 'norm', `いま話題の言葉が ${trends}語です（${M.trendMin}〜${M.trendMax}語）`)
  if (inOrder.length && trends === 0)
    c.warn('order', 'norm', 'いま話題の言葉がありません（定番だけの版は、急上昇からも発表からも選べない時だけ）')
  if (inOrder.length && staples === 0) c.warn('order', 'norm', '定番の言葉がありません')
  const fields = new Map<string, number>()
  for (const w of inOrder) fields.set(w.field, (fields.get(w.field) ?? 0) + 1)
  for (const [f, k] of fields)
    if (k > N.fieldPerEdition) c.warn('order', 'norm', `分野 ${f} が ${k}語です（${N.fieldPerEdition}語まで）`)
  const persons = inOrder.filter((w) => w.subject === 'person').length
  if (persons > N.personPerEdition) c.warn('order', 'norm', `人の言葉が ${persons}語です（${N.personPerEdition}人まで）`)
  const terms = inOrder.map((w) => w.termId)
  if (new Set(terms).size !== terms.length) c.warn('order', 'norm', '同じ語の言葉が2つあります')
  ;(edition.again ?? []).forEach((a, i) => {
    if (terms.includes(a.termId))
      c.warn(`again[${i}]`, 'norm', `again[${i}] の語は、この版の言葉にもあります（また話題には版の5語の外の語）`)
  })
  return c.warnings
}

/** 作れなかった印を確かめる */
export function checkEditionFail(fail: unknown): CheckResult {
  const c = new Collector()
  if (!c.obj('', fail)) return c.result()
  const f = fail
  connectorBase(c, f, KNOWN_V.editionFails)
  const ed = parseEditionId(f.editionId)
  if (!ed) c.err('editionId', 'id', 'editionId は版の id にしてください')
  c.oneOf('reasonKind', REASON_KIND_VALUES, f.reasonKind)
  c.text('reason', f.reason, 1, RECORD_LIMITS.editionFail.reason)
  if (typeof f.id !== 'string' || !TOPIC_ID_RE.test(f.id)) c.err('id', 'id', "id は '{版の id}-{指紋8字}' の形にしてください")
  else if (ed) {
    const expected = safe(() =>
      editionFailIdOf({
        editionId: f.editionId as string,
        runId: f.runId as string,
        reasonKind: f.reasonKind as never,
        reason: f.reason as string,
      }),
    )
    if (expected !== f.id) c.err('id', 'id', 'id が runId・reasonKind・reason の指紋と合いません（中身から作り直してください）')
  }
  c.json('editionFails', fail)
  return c.result()
}

// ---------- 用語の辞書の束（docs/SPEC.md の 7.3。言葉の台帳） ----------

/** 辞書の1語を確かめる（束の確かめと、組み立てで下書きの新しい語を確かめる所で同じ物を使う） */
function termEntryInto(c: Collector, q: string, e: unknown): void {
  const P = RECORD_LIMITS.termPack
  if (!c.obj(q, e)) return
  if (c.text(`${q}.key`, e.key, 1, P.key)) {
    if (typeof e.termId !== 'string' || e.termId !== termIdOf(e.key))
      c.err(`${q}.termId`, 'id', `${q}.termId は key の指紋にしてください`)
  } else c.termId(`${q}.termId`, e.termId)
  const plain = (path: string, s: unknown) => {
    if (typeof s === 'string' && !isPlainText(s)) c.err(path, 'plain', `${path} に改行・URL・記法の記号は使えません`)
  }
  c.text(`${q}.term`, e.term, 1, P.term)
  plain(`${q}.key`, e.key)
  plain(`${q}.term`, e.term)
  c.plains(`${q}.aliases`, e.aliases, 0, P.aliases, 1, P.alias)
  if (c.text(`${q}.explanation`, e.explanation, 1, P.explanation)) plain(`${q}.explanation`, e.explanation)
  c.ymOrNull(`${q}.asOf`, e.asOf)
  c.int(`${q}.rev`, e.rev, 1, Number.MAX_SAFE_INTEGER)
  if (e.retired !== undefined && e.retired !== true) c.err(`${q}.retired`, 'value', `${q}.retired は true か、書かないでください`)
  // 読み（言葉の版で足した欄。見出しにした語は要る。束の words との照らし合わせは checkTermPack）
  if (e.reading !== undefined) c.plain(`${q}.reading`, e.reading, 1, P.reading)
}

/** 辞書の語を1つずつ確かめる（束の id・数・重なりは見ない。path は欄の道の頭。段階3の組み立て。src/domain/assemble.ts） */
export function checkTermEntry(entry: unknown, path = 'entry'): CheckResult {
  const c = new Collector()
  termEntryInto(c, path, entry)
  return c.result()
}

/** 辞書の束を確かめる（今の辞書との表記の重なり・届けた語かは、コネクタが DO の写しで確かめる） */
export function checkTermPack(pack: unknown): CheckResult {
  const c = new Collector()
  if (!c.obj('', pack)) return c.result()
  const p = pack
  const P = RECORD_LIMITS.termPack
  connectorBase(c, p, KNOWN_V.termPacks)
  const ed = parseEditionId(p.editionId)
  if (!ed) c.err('editionId', 'id', 'editionId は版の id にしてください')
  const entries = c.list('entries', p.entries, P.entriesMin, P.entries) ? p.entries : null
  const entryIndex = new Map<string, number>()
  if (entries)
    entries.forEach((e, i) => {
      const q = `entries[${i}]`
      termEntryInto(c, q, e)
      if (isObj(e) && typeof e.termId === 'string') {
        if (entryIndex.has(e.termId)) c.err(`${q}.termId`, 'rule', `${q} の語が束の中に2回あります`)
        else entryIndex.set(e.termId, i)
      }
    })
  // この版で見出しとして届けた語（版の order に載った言葉だけ。作り直しの設計の 2.7）
  const words = c.list('words', p.words, 0, P.words) ? p.words : null
  if (words) {
    const seen = new Set<string>()
    words.forEach((x, i) => {
      const q = `words[${i}]`
      if (!c.obj(q, x)) return
      const own = c.termId(`${q}.termId`, x.termId) ? x.termId : null
      if (own !== null) {
        if (seen.has(own)) c.err(`${q}.termId`, 'rule', `${q} の語が束の中に2回あります`)
        seen.add(own)
        // 見出しにした語の辞書の語には読みが要る
        const j = entryIndex.get(own)
        const entry = j === undefined || !entries ? null : entries[j]
        if (isObj(entry) && entry.reading === undefined)
          c.err(`entries[${j}].reading`, 'rule', `entries[${j}] は見出しにした語なので、読み（reading）を書いてください`)
      }
      c.oneOf(`${q}.kind`, WORD_KIND_VALUES, x.kind)
      c.oneOf(`${q}.field`, FIELD_VALUES, x.field)
      if (c.list(`${q}.related`, x.related, 0, P.wordRelated)) {
        const rel = new Set<string>()
        x.related.forEach((r, k) => {
          const rq = `${q}.related[${k}]`
          if (!c.termId(rq, r)) return
          if (r === own) c.err(rq, 'rule', `${rq} は見出しの語と同じ語です`)
          else if (rel.has(r)) c.err(rq, 'rule', `${rq} が2回あります`)
          rel.add(r)
        })
      }
    })
  }
  if (entries && words && entries.length === 0 && words.length === 0)
    c.err('', 'count', '辞書の束には entries か words を1つ以上入れてください')
  if (typeof p.id !== 'string' || !TOPIC_ID_RE.test(p.id)) c.err('id', 'id', "id は '{版の id}-{指紋8字}' の形にしてください")
  else if (ed && Array.isArray(p.entries)) {
    const expected = safe(() => termPackIdOf(p.editionId as string, p.entries as TermEntry[]))
    if (expected !== p.id) c.err('id', 'id', 'id が entries の指紋と合いません（中身から作り直してください）')
  }
  c.json('termPacks', pack)
  return c.result()
}

// ---------- 訂正（docs/SPEC.md の 7.1 の「訂正」） ----------

export interface CorrectionCheckOptions {
  /** その言葉に今ある訂正の数（10件まで。案） */
  existingForTopic?: number
}

/** 訂正を確かめる（30日の内で版の記録がある版の order にある言葉かは、コネクタが確かめる） */
export function checkCorrection(correction: unknown, opts: CorrectionCheckOptions = {}): CheckResult {
  const c = new Collector()
  if (!c.obj('', correction)) return c.result()
  const r = correction
  connectorBase(c, r, KNOWN_V.corrections)
  const topicOk = typeof r.topicId === 'string' && TOPIC_ID_RE.test(r.topicId)
  if (!topicOk) c.err('topicId', 'id', 'topicId は言葉の id にしてください')
  else if (r.editionId !== (r.topicId as string).slice(0, 13))
    c.err('editionId', 'id', 'editionId は言葉の版の id（topicId の頭）にしてください')
  if (c.text('text', r.text, 1, RECORD_LIMITS.correction.text) && !isPlainText(r.text))
    c.err('text', 'plain', 'text に改行・URL・記法の記号は使えません')
  if (typeof r.id !== 'string' || !CORRECTION_ID_RE.test(r.id))
    c.err('id', 'id', "id は '{言葉の id}-{指紋8字}' の形にしてください")
  else if (topicOk && typeof r.text === 'string' && r.id !== correctionIdOf({ topicId: r.topicId as string, text: r.text }))
    c.err('id', 'id', 'id が topicId と text の指紋と合いません')
  if ((opts.existingForTopic ?? 0) >= RECORD_LIMITS.correction.perTopic)
    c.err('topicId', 'count', `1つの言葉に訂正は ${RECORD_LIMITS.correction.perTopic}件までです`)
  c.json('corrections', correction)
  return c.result()
}

// ---------- アプリの記録（docs/SPEC.md の 7.4） ----------

/** 知ってるを確かめる（アプリが送る前） */
export function checkKnownTerm(known: unknown): CheckResult {
  const c = new Collector()
  if (!c.obj('', known)) return c.result()
  const k = known
  userBase(c, k)
  if (typeof k.id !== 'string' || !TERM_ID_RE.test(k.id)) c.err('id', 'id', "id は 't' ＋ 12字にしてください")
  c.text('term', k.term, 1, RECORD_LIMITS.knownTerm.term)
  c.ymOrNull('asOf', k.asOf)
  c.bool('on', k.on)
  c.json('knownTerms', known)
  return c.result()
}

/** 既読を確かめる（アプリが送る前） */
export function checkReadMark(read: unknown): CheckResult {
  const c = new Collector()
  if (!c.obj('', read)) return c.result()
  const r = read
  userBase(c, r)
  const idOk = typeof r.id === 'string' && READ_ID_RE.test(r.id) && parseEditionId(r.id) !== null
  if (!idOk) c.err('id', 'id', 'id は版の id にしてください')
  else if (r.editionId !== r.id) c.err('editionId', 'id', 'editionId は id と同じ版の id にしてください')
  if (c.list('topicIds', r.topicIds, 0, RECORD_LIMITS.read.topicIds)) {
    const seen = new Set<string>()
    r.topicIds.forEach((id, i) => {
      if (typeof id !== 'string' || !TOPIC_ID_RE.test(id))
        c.err(`topicIds[${i}]`, 'id', `topicIds[${i}] は言葉の id にしてください`)
      else if (idOk && !id.startsWith(`${r.id}-`)) c.err(`topicIds[${i}]`, 'rule', `topicIds[${i}] はこの版の言葉にしてください`)
      else if (seen.has(id)) c.err(`topicIds[${i}]`, 'rule', `topicIds[${i}] が2回あります`)
      else seen.add(id)
    })
  }
  c.bool('seen', r.seen)
  c.json('reads', read)
  return c.result()
}

/** 表の名前で確かめ方を選ぶ（表 topics は言葉） */
export function checkRecord(table: TableName, record: unknown, opts: WordCheckOptions = {}): CheckResult {
  switch (table) {
    case 'topics':
      return checkWord(record, opts)
    case 'editions':
      return checkEdition(record)
    case 'editionFails':
      return checkEditionFail(record)
    case 'termPacks':
      return checkTermPack(record)
    case 'corrections':
      return checkCorrection(record)
    case 'knownTerms':
      return checkKnownTerm(record)
    case 'reads':
      return checkReadMark(record)
  }
}
