// 読み取りの確かめ（表示用の写しを作る。docs/SPEC.md の 7.1・7.8 の「版と言葉を受け取る」）。受け取った記録は端末に受け取ったまま入れ
// （知らない値・知らない欄も）、画面にはここで直した写しを渡す。受け取った記録は変えない・書き戻さない（コネクタの記録はアプリが書き戻さない。
// アプリの記録（知ってる・既読）を直す時も、写しではなく端末の記録に重ねる。src/domain/known.ts）。
// - 知らない欄は写しにも残す（後の版のアプリが足した欄を壊さない。DS の形3）。知らない決まった値（kind・field・lean・basis の by など）も残し、
//   画面の言葉は src/domain/fixedTexts.ts の関数が決める。形の分からない値は、決まった空の値にする
// - 記録の v が表ごとの知っている版（KNOWN_V。topics は 2、ほかは 1）より大きい物は、中身を読まずに「新しい形の記録」（kind: 'newer'）として
//   返す（画面は「新しい形の記録（アプリを更新してください）」と出す。書き戻さない。NS の「新しいコネクタの記録」と同じ考え）
// - 表 topics の1件は言葉1つ（作り直しの設計の 2.1）。段階2までの話題（v: 1）と見出しの語の無い記録は、言葉の形の確かめで落とす
//   （古い形の版のための作りは足さない。直せない言葉は落として版を出す: src/store/appStore.ts）
// - refs（sources の添え字）・paths の stance（立場の添え字）は、壊れた要素を出さない時に、写しの並びの番号に付け替える（同じ要素を指す。
//   番号を詰めて別の要素を指さない。壊れた要素を指す番号は捨てる）
// - 出典の URL は、社か読んだ所の決まったホストの https: の物だけを link にする（ほかは文として出す。src/domain/outlets.ts）。記事への道しるべの
//   リンクにするかは画面の部品が決める（src/domain/guideLinks.ts）
// - AI の見方は片側だけを出さない（立場を並べた記録で、直した後の立場が2つより少なければ見方の所を出さない。進む先が立場ごとに1つずつで
//   なければ進む先だけを出さない）。急上昇の語は、見出しの語と同じ時だけ出す（D11）
// DS・NS の src/domain/repair.ts の作り（小さな関数・知らない項目を残す）を写し、表の直しは TS の表で書き直した。
import { editionIdOfRecordId, normalizeIdText, parseEditionId, TOPIC_ID_RE } from './ids'
import { isJstDateTime, isPublishedAt, isYm, isYmd } from './jst'
import { DEFAULT_OUTLETS, sourceLinkUrl, type OutletDirectory } from './outlets'
import {
  KNOWN_V,
  type GuideArticle,
  type NotChosen,
  type NowPart,
  type Path,
  type RelatedWord,
  type Source,
  type TableName,
  type TopicCheck,
} from './types'

/** 直した結果: 読めた（写し）・新しい形の記録（v が知っている版より大きい）・形が分からない（オブジェクトでない・id が無い・形の確かめで落ちた） */
export type RepairOutcome<T> = { kind: 'ok'; value: T } | { kind: 'newer'; id: string; v: number } | { kind: 'broken' }

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null)
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const uniqueStrings = (v: unknown): string[] => [...new Set(strings(v))]

/** 記録の形の版（無い・数でない時は 1） */
const versionOf = (r: Obj): number => num(r.v, 1)

/** 共通の入口: オブジェクトで id があり、v がその表の知っている版（KNOWN_V）以下の物だけを直す */
function open<T>(table: TableName, raw: unknown, repair: (r: Obj, id: string) => T | null): RepairOutcome<T> {
  if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id) return { kind: 'broken' }
  const v = versionOf(raw)
  if (v > KNOWN_V[table]) return { kind: 'newer', id: raw.id, v }
  const value = repair(raw, raw.id)
  return value === null ? { kind: 'broken' } : { kind: 'ok', value }
}

/** コネクタの記録に共通の欄の写し（知らない ai も残し、画面は「AI」と出す） */
export interface ShownConnectorBase {
  id: string
  v: number
  createdAt: number
  by: string
  ai: string
  model: string
  runId: string
}

function connectorBase(r: Obj, id: string): ShownConnectorBase {
  return {
    id,
    v: versionOf(r),
    createdAt: num(r.createdAt),
    by: str(r.by),
    ai: str(r.ai),
    model: str(r.model),
    runId: str(r.runId),
  }
}

/** 版の id（欄が壊れていれば、記録の id の頭から） */
const editionIdFrom = (r: Obj, id: string): string =>
  parseEditionId(r.editionId) ? (r.editionId as string) : (editionIdOfRecordId(id) ?? str(r.editionId))

/**
 * 並びを直す（壊れた要素は出さない）。map は受け取った記録の番号 → 写しの番号（refs・paths の stance を付け替える）
 */
function repairList<T>(list: unknown, repair: (el: Obj) => T | null): { items: T[]; map: Map<number, number> } {
  const items: T[] = []
  const map = new Map<number, number>()
  if (!Array.isArray(list)) return { items, map }
  list.forEach((el, i) => {
    const v = isObj(el) ? repair(el) : null
    if (v === null) return
    map.set(i, items.length)
    items.push(v)
  })
  return { items, map }
}

/** 受け取った記録の番号の並びを、写しの番号の並びにする（壊れた要素を指す番号・数でない物は捨てる。重なりを除く） */
function remap(list: unknown, map: ReadonlyMap<number, number>): number[] {
  if (!Array.isArray(list)) return []
  const out: number[] = []
  for (const i of list) {
    const j = typeof i === 'number' ? map.get(i) : undefined
    if (j !== undefined && !out.includes(j)) out.push(j)
  }
  return out
}

/** 記事への道しるべの写し（題と URL の無い物は出さない） */
function repairArticles(list: unknown): GuideArticle[] {
  return repairList(list, (a) =>
    typeof a.title === 'string' && typeof a.url === 'string'
      ? { ...a, title: a.title, outletName: str(a.outletName), url: a.url }
      : null,
  ).items
}

// ---------- 言葉（表 topics の1件） ----------

/**
 * 出典の写し（link = 画面でリンクにする URL。決まったホストでない URL・リンクにしない社の URL は null で、文として出す。author は
 * 欄がある時だけ、文字か null）
 */
export interface ShownSource extends Source {
  link: string | null
}

/** 立場の写し（lean は知らない値も残す。refs は写しの sources の番号） */
export interface ShownStance {
  name: string
  lean: string
  text: string
  refs: number[]
}

/**
 * AI の見方の写し（stances は 0 か 2つ以上。paths の stance は写しの stances の番号で、paths は null か、出す立場ごとに1つずつ）
 */
export interface ShownWordView {
  stances: ShownStance[]
  split: string | null
  paths: Path[] | null
  note: string | null
}

/**
 * 拾ったきっかけの写し（知らない種類・形の分からない値は null で、拾ったきっかけを出さない。geo・via は知らない値も残す。
 * 急上昇の語は見出しの語と同じ時だけ（違えば null）、急上昇の時刻が形に合わなければ null）。url は受け取った文字のままなので、画面でリンクに
 * する前に決まりに通す（src/domain/guideLinks.ts の triggerLinkUrl。急上昇は trends の社のホスト、発表は社の決まったホスト）
 */
export type ShownTrigger =
  | { kind: 'trends'; geo: string; term: string | null; at: string | null; url: string }
  | { kind: 'notice'; outlet: string; title: string; at: string | null; url: string }
  | { kind: 'staple'; via: string; from: { termId: string; term: string } | null }

/** 欄を書いた元の写し（by は知らない値も残す。無い・形の分からない時は 'ai'。refs は写しの sources の番号） */
export interface ShownBasisMark {
  by: string
  refs: number[]
}

/** 言葉の写し（画面に渡す物。知らない欄も残っている） */
export interface ShownWord extends ShownConnectorBase {
  editionId: string
  rank: number
  /** 知らない値も残す */
  kind: string
  /** 知らない値も残す（'person' 以外は言葉として出す） */
  subject: string
  /** 知らない値も残す（画面に出さない） */
  field: string
  word: string
  termId: string
  reading: string
  aliases: string[]
  asOf: string | null
  oneLine: string
  what: string
  why: string
  /** 知らない種類の文・形の分からない文は出さない。refs は写しの sources の番号 */
  now: NowPart[]
  /** null = AI の見方の所を出さない（形の分からない値・立場を並べた記録で、出せる立場が2つより少ない） */
  view: ShownWordView | null
  related: RelatedWord[]
  trigger: ShownTrigger | null
  articles: GuideArticle[]
  /** 無い時は見出しの語 */
  searchQuery: string
  sources: ShownSource[]
  basis: { what: ShownBasisMark; why: ShownBasisMark }
  /** 形が合わなければ null（AI の知識の前置きの時点を出さない） */
  aiAsOf: string | null
  /** 知らない値も残す（重なりを除く） */
  interest: string[]
  prevDate: string | null
  check: TopicCheck | null
}

export interface WordRepairOptions {
  /** 社の名前の一覧（作り物の版では作り物の一覧） */
  outlets?: OutletDirectory
}

/** 拾ったきっかけの写し（急上昇の語は、見出しの語と NFKC でそろえて同じ時だけ出す。違えば null。D11・作り直しの設計の 1.5 の 13） */
function repairTrigger(t: unknown, word: string): ShownTrigger | null {
  if (!isObj(t)) return null
  if (t.kind === 'trends')
    return {
      ...t,
      kind: 'trends',
      geo: str(t.geo),
      term: typeof t.term === 'string' && normalizeIdText(t.term) === normalizeIdText(word) ? t.term : null,
      at: isJstDateTime(t.at) ? t.at : null,
      url: str(t.url),
    }
  if (t.kind === 'notice')
    return typeof t.outlet === 'string' && typeof t.title === 'string'
      ? { ...t, kind: 'notice', outlet: t.outlet, title: t.title, at: isPublishedAt(t.at) ? t.at : null, url: str(t.url) }
      : null
  if (t.kind === 'staple') {
    const from =
      isObj(t.from) && typeof t.from.term === 'string' ? { ...t.from, termId: str(t.from.termId), term: t.from.term } : null
    return { ...t, kind: 'staple', via: str(t.via), from }
  }
  return null
}

/** 言葉の表示用の写し */
export function repairWord(raw: unknown, opts: WordRepairOptions = {}): RepairOutcome<ShownWord> {
  const dir = opts.outlets ?? DEFAULT_OUTLETS
  return open('topics', raw, (r, id) => {
    // 言葉の形の確かめ: 段階2までの話題（v: 1。見出しの語 word が無い）と、見出しの語の無い記録は出さない
    if (versionOf(r) < KNOWN_V.topics || typeof r.word !== 'string' || !r.word.trim()) return null
    const word = r.word
    const sources = repairList(r.sources, (s) => {
      if (typeof s.outlet !== 'string' || typeof s.title !== 'string') return null
      const source: Source = {
        ...s,
        outlet: s.outlet,
        title: s.title,
        url: str(s.url),
        publishedAt: isPublishedAt(s.publishedAt) ? s.publishedAt : null,
        publishedNote: strOrNull(s.publishedNote),
        via: strOrNull(s.via),
        readAt: isYmd(s.readAt) ? s.readAt : null,
      }
      // 著者（段階3で足した欄。ある時だけ、文字か null にする。無い記録は欄の無いまま。出典の表示は src/domain/credit.ts）
      if (s.author !== undefined) source.author = strOrNull(s.author)
      return { ...source, link: sourceLinkUrl(source, dir) }
    })
    const refsOf = (v: unknown) => remap(v, sources.map)
    const now = repairList<NowPart>(r.now, (p): NowPart | null => {
      if (p.t === 'checked' && typeof p.text === 'string') return { ...p, t: 'checked', text: p.text, refs: refsOf(p.refs) }
      if (p.t === 'ai' && typeof p.text === 'string') return { ...p, t: 'ai', text: p.text }
      if (p.t === 'point') return { ...p, t: 'point' }
      return null
    }).items
    let view: ShownWordView | null = null
    if (isObj(r.view)) {
      const v = r.view
      const stances = repairList(v.stances, (s) =>
        typeof s.name === 'string' && typeof s.text === 'string'
          ? { ...s, name: s.name, lean: str(s.lean), text: s.text, refs: refsOf(s.refs) }
          : null,
      )
      const paths = Array.isArray(v.paths)
        ? repairList(v.paths, (p) => {
            const stance = typeof p.stance === 'number' ? stances.map.get(p.stance) : undefined
            return stance !== undefined && typeof p.gain === 'string' && typeof p.cost === 'string'
              ? { ...p, stance, gain: p.gain, cost: p.cost }
              : null
          }).items
        : null
      // 片側だけの見方を出さない（立場が1つは断る決まり。作り直しの設計の 2.2・4.4）: 立場を並べた記録で、直した後の立場が2つより少ない時は
      // AI の見方の所を出さない。進む先（paths）が出す立場ごとに1つずつでない時は、進む先だけを出さない（片側の得る物と失う物だけを出さない）
      const listed = Array.isArray(v.stances) && v.stances.length > 0
      if (!listed || stances.items.length >= 2) {
        const covered =
          paths !== null && paths.length === stances.items.length && new Set(paths.map((p) => p.stance)).size === paths.length
        view = {
          ...v,
          stances: stances.items,
          split: strOrNull(v.split),
          paths: covered ? paths : null,
          note: strOrNull(v.note),
        }
      }
    }
    const related = repairList(r.related, (x) =>
      typeof x.term === 'string' && typeof x.line === 'string'
        ? {
            ...x,
            termId: str(x.termId),
            term: x.term,
            line: x.line,
            asOf: isYm(x.asOf) ? x.asOf : null,
            aliases: strings(x.aliases),
          }
        : null,
    ).items
    const mark = (m: unknown): ShownBasisMark =>
      isObj(m) ? { ...m, by: typeof m.by === 'string' ? m.by : 'ai', refs: refsOf(m.refs) } : { by: 'ai', refs: [] }
    const basis = isObj(r.basis) ? r.basis : {}
    const check = isObj(r.check)
      ? { ...r.check, claims: num(r.check.claims), fixed: num(r.check.fixed), model: strOrNull(r.check.model) }
      : null
    const shown: ShownWord = {
      ...r,
      ...connectorBase(r, id),
      editionId: editionIdFrom(r, id),
      rank: num(r.rank),
      kind: str(r.kind),
      subject: str(r.subject),
      field: str(r.field),
      word,
      termId: str(r.termId),
      reading: str(r.reading),
      aliases: strings(r.aliases),
      asOf: isYm(r.asOf) ? r.asOf : null,
      oneLine: str(r.oneLine),
      what: str(r.what),
      why: str(r.why),
      now,
      view,
      related,
      trigger: repairTrigger(r.trigger, word),
      articles: repairArticles(r.articles),
      searchQuery: typeof r.searchQuery === 'string' && r.searchQuery.trim() ? r.searchQuery : word,
      sources: sources.items,
      basis: { ...basis, what: mark(basis.what), why: mark(basis.why) },
      aiAsOf: isYm(r.aiAsOf) ? r.aiAsOf : null,
      interest: uniqueStrings(r.interest),
      prevDate: isYmd(r.prevDate) ? r.prevDate : null,
      check,
    }
    return shown
  })
}

// ---------- 版・作れなかった印・訂正 ----------

/** また話題に の行の写し（at は形が合わなければ null。wordId は言葉の id の形の時だけ） */
export interface ShownAgainEntry {
  termId: string
  term: string
  oneLine: string
  wordId: string | null
  at: string | null
  articles: GuideArticle[]
}

/** 版の写し（slot は知らない値も残す。画面は版として出さない） */
export interface ShownEdition extends ShownConnectorBase {
  date: string
  slot: string
  order: string[]
  candidateCount: number | null
  notChosen: NotChosen[]
  window: { since: string; until: string } | null
  usage: { tokens?: number; toolCalls?: number; minutes?: number } | null
  /** 無い記録（言葉の版の前）は [] */
  again: ShownAgainEntry[]
}

/** 版の表示用の写し（date・slot が壊れていれば、id から） */
export function repairEdition(raw: unknown): RepairOutcome<ShownEdition> {
  return open('editions', raw, (r, id) => {
    const fromId = parseEditionId(id)
    const collected =
      isObj(r.window) && isJstDateTime(r.window.since) && isJstDateTime(r.window.until)
        ? { ...r.window, since: r.window.since, until: r.window.until }
        : null
    let usage: ShownEdition['usage'] = null
    if (isObj(r.usage)) {
      usage = { ...r.usage }
      for (const k of ['tokens', 'toolCalls', 'minutes'] as const) {
        const v = numOrNull(r.usage[k])
        if (v === null) delete usage[k]
        else usage[k] = v
      }
    }
    return {
      ...r,
      ...connectorBase(r, id),
      date: isYmd(r.date) ? r.date : (fromId?.date ?? ''),
      slot: typeof r.slot === 'string' ? r.slot : (fromId?.slot ?? ''),
      order: uniqueStrings(r.order),
      candidateCount: numOrNull(r.candidateCount),
      notChosen: repairList(r.notChosen, (n) => ({ ...n, headline: str(n.headline), whyNot: str(n.whyNot) })).items,
      window: collected,
      usage,
      again: repairList(r.again, (a) =>
        typeof a.term === 'string' && typeof a.oneLine === 'string'
          ? {
              ...a,
              termId: str(a.termId),
              term: a.term,
              oneLine: a.oneLine,
              wordId: typeof a.wordId === 'string' && TOPIC_ID_RE.test(a.wordId) ? a.wordId : null,
              at: isJstDateTime(a.at) ? a.at : null,
              articles: repairArticles(a.articles),
            }
          : null,
      ).items,
    }
  })
}

/** 作れなかった印の写し（reasonKind は知らない値も残す。画面は「そのほか」と出す） */
export interface ShownEditionFail extends ShownConnectorBase {
  editionId: string
  reasonKind: string
  reason: string
}

export function repairEditionFail(raw: unknown): RepairOutcome<ShownEditionFail> {
  return open('editionFails', raw, (r, id) => ({
    ...r,
    ...connectorBase(r, id),
    editionId: editionIdFrom(r, id),
    reasonKind: str(r.reasonKind),
    reason: str(r.reason),
  }))
}

/** 訂正の写し */
export interface ShownCorrection extends ShownConnectorBase {
  topicId: string
  editionId: string
  text: string
}

/** 訂正の表示用の写し（付ける言葉が分からない訂正は出さない） */
export function repairCorrection(raw: unknown): RepairOutcome<ShownCorrection> {
  return open('corrections', raw, (r, id) => {
    const topicId =
      typeof r.topicId === 'string' && TOPIC_ID_RE.test(r.topicId)
        ? r.topicId
        : TOPIC_ID_RE.test(id.slice(0, -9))
          ? id.slice(0, -9)
          : null
    if (topicId === null || typeof r.text !== 'string') return null
    return { ...r, ...connectorBase(r, id), topicId, editionId: topicId.slice(0, 13), text: r.text }
  })
}

// ---------- アプリの記録（知ってる・既読） ----------

/** アプリの記録に共通の欄の写し */
export interface ShownUserBase {
  id: string
  v: number
  createdAt: number
  updatedAt: number
  by: string
  ai: string | null
}

function userBase(r: Obj, id: string): ShownUserBase {
  const createdAt = num(r.createdAt)
  return { id, v: versionOf(r), createdAt, updatedAt: num(r.updatedAt, createdAt), by: str(r.by), ai: strOrNull(r.ai) }
}

export interface ShownKnownTerm extends ShownUserBase {
  term: string
  asOf: string | null
  on: boolean
}

/** 知ってるの表示用の写し（判定は src/domain/known.ts の isKnownTerm） */
export function repairKnownTerm(raw: unknown): RepairOutcome<ShownKnownTerm> {
  return open('knownTerms', raw, (r, id) => ({
    ...r,
    ...userBase(r, id),
    term: str(r.term),
    asOf: isYm(r.asOf) ? r.asOf : null,
    on: r.on === true,
  }))
}

export interface ShownReadMark extends ShownUserBase {
  editionId: string
  topicIds: string[]
  seen: boolean
}

/** 既読の表示用の写し（読んだ言葉は重なりを除く） */
export function repairReadMark(raw: unknown): RepairOutcome<ShownReadMark> {
  return open('reads', raw, (r, id) => ({
    ...r,
    ...userBase(r, id),
    editionId: parseEditionId(r.editionId) ? (r.editionId as string) : id,
    topicIds: uniqueStrings(r.topicIds),
    seen: r.seen === true,
  }))
}
