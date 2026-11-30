// 足す道具と訂正する言葉を探す道具の中身（B5。言葉の版は W4b。作り直しの設計の 2.6・2.7・2.9・4.1・4.5）: topic_add_words・
// topic_add_edition・topic_add_edition_fail・topic_add_correction・topic_find_words。
// - 書き込みは ctx.add（書き込みの順番・許可とデータの形の版・写しを最後まで読む・「もうある」の時は名前で読み直して build を呼び直す）。
//   build は写し（core.mirror.has など）で「もうある」を見分ける。言葉・版・辞書の束は書き込みの日枠を WRITE_RESERVE（vault/quota.ts）残し、
//   作れなかった印と訂正は 0（設計の 1.6）
// - 足す順（作り直しの設計の 2.7）: topic_add_words は照合済みの言葉だけを書く（辞書の束は書かない）。topic_add_edition が、辞書の束（words は
//   その版の order の言葉だけ・entries はその版の言葉が指す語のうち、まだ束に入っていない語と rev を上げた語だけ）を版と同じ commit の頭に入れる。
//   束が写しに入った時に、届けた語の表（term_words・term_links・term_deepen）を書く（mirror.ts。版を足せなかった回の語は届けたにならない）
// - 数の門（WORD_NORMS.editionGate。〔問G〕の A で 3）: 版の回は、その回の照合済みの下書きが門に届くまで topic_add_words を断り、order が門より
//   少ない版を断る（その時は辞書の束も書かない）。試しの回は知らせるだけで、何も書かない（足すと何件かを返す）
// - 照合の済んでいない下書きは足さない。定番で届けた語は、30日より前でも、いま話題としても書き直さない（〔問I〕の A。届けた語の表の種類で見る。
//   vault/drafts.ts の buildDraft が置く・照合・足す時に同じに断る。30日の内の書き直しと、定番の繰り返しは src/domain/validate.ts の checkWord）
// - 「また話題に」（again。〔問I〕の A）はコネクタが作る（AI は書かない・見ない）: この回の信号（急上昇の語）のうち、前に見出しとして届けた語の
//   表記に当たり、この版の言葉に無い語を、信号の順に2つまで。一言は辞書の説明（60字まで）・前の言葉の id は写しの30日の内の版の言葉・時刻は
//   信号の時刻・道しるべはその信号の guide_links（入れる時に切る・落とした物を、もう一度 guideArticlesOf に通す）。版の決まりに合わない行は
//   その行だけを外す（ほかの行は残す）。読み手の履歴ではなく信号で決まる（D21）
// - 版の見た信号の数（candidateCount）はコネクタが数える（急上昇の語と読める発表。知ってる語の信号は数えない）。notChosen はいつも空
// - 版か作れなかった印が通ったら、回の物（候補・道しるべ・控え・下書き・数え・新しい語）を消す（vault/runs.ts の finishRun）
// - 答えに、その回で足した訂正の全部（言葉の短い id と文の頭20字）を出す（点検 guard-G1。作者が気づけるように）。記録の作った時刻・回・
//   モデルは出さない（D21）。訂正の id は回の覚え書き（notes.corrections）に持ち、文は写しから引く（覚え書きに文を持たない）
// - 記事への道しるべ（articles・again の articles）・作り手の印（interest の maker）・記事の件数は、どの答えにも誤りの文にも出さない
//   （作り直しの設計の 1.5 の 6・18）。コネクタが作る欄（again）の誤りは、値を引かない決まった文にする
import { SLOT_LABELS } from '../../../../src/domain/fixedTexts'
import { guideArticlesOf } from '../../../../src/domain/guideLinks'
import {
  correctionIdOf,
  editionFailIdOf,
  editionShortId,
  normalizeIdText,
  parseEditionId,
  resolveEditionRef,
  resolveTopicRef,
  termPackIdOf,
  topicShortId,
} from '../../../../src/domain/ids'
import { jstDateOf, jstDateTimeOf } from '../../../../src/domain/jst'
import { RECORD_LIMITS, WORD_NORMS } from '../../../../src/domain/limits'
import { termOverlapProblems } from '../../../../src/domain/terms'
import {
  isOneOf,
  REASON_KIND_VALUES,
  type AgainEntry,
  type BasisBy,
  type CorrectionRecord,
  type Edition,
  type EditionFail,
  type Field,
  type TermEntry,
  type TermPack,
  type WordItem,
  type WordKind,
  type WordSubject,
} from '../../../../src/domain/types'
import {
  checkCorrection,
  checkEdition,
  checkEditionFail,
  checkEditionNorms,
  checkTermPack,
  isPlainText,
  type Problem,
} from '../../../../src/domain/validate'
import { CONNECTOR_DEVICE } from '../../version'
import type { ToolHandler, VaultCore } from '../core'
import { buildDraft, inputOf, parseDraftRef, problemLines, runTermMap, verifiedCount } from '../drafts'
import { ConnectorError } from '../errors'
import { WRITE_RESERVE } from '../quota'
import { editionText, finishRun, RUN_KIND_LABELS, type RunKind } from '../runs'
import type { DeliveredWord, DraftRow, RunRow } from '../store'
import type { WritableRecord } from '../writer'
import {
  DEFAULT_ITEM_BUDGET,
  fail,
  fenced,
  FENCE_LABELS,
  head,
  num,
  ok,
  str,
  strList,
  stripMarks,
  type AddStructured,
  type ToolResult,
} from './common'
import { noticesOf, signalsOf, wordLine } from './read'

/** 1つの回に足せる言葉の数（5語＋予備2語。作り直しの設計の 4.5） */
export const WORDS_PER_RUN = 7
/** 1回の topic_add_words で足せる言葉の数（mcp/schemas.ts の ADD_WORDS_MAX と同じ） */
export const ADD_WORDS_MAX = 5
/** 訂正の上限（1つの回: 版の回・訂正だけの回、1日。設計の 1.6。1つの言葉には RECORD_LIMITS.correction.perTopic） */
export const CORRECTIONS_PER_RUN: Readonly<Record<'edition' | 'correction', number>> = { edition: 3, correction: 5 }
export const CORRECTIONS_PER_DAY = 10
/** 訂正の文の頭の字数（答えと報告） */
const CORRECTION_HEAD_CHARS = 20
/** 訂正する言葉を1回に返す数（字数は DEFAULT_ITEM_BUDGET まで） */
export const FIND_WORDS_MAX = 60
/** また話題に の行の上限（版の again。〔問I〕の A） */
export const AGAIN_MAX = RECORD_LIMITS.edition.again

// ---------- 回の覚え書き ----------

interface WriteNotes {
  /** 足した訂正の id */
  corrections?: string[]
  /**
   * 書こうとした訂正の id（commit の前に置く。答えが届かずに試し直して「もうある」になった時も、送り直した時も、この回の物として数える）
   */
  correctionsTried?: string[]
  /** 足した辞書の束の id */
  packs?: string[]
  /**
   * 下書きごとに書こうとした言葉の id と順位（commit の前に置く。答えが届かずに順位を替えて送り直されても、前の言葉がクラウドにあれば
   * 2つ目を書かない）
   */
  wordsTried?: Record<string, { id: string; rank: number }>
}

const notesOf = (core: VaultCore, runId: string): WriteNotes => (core.store.getRun(runId)?.notes ?? {}) as WriteNotes

function addNote(
  core: VaultCore,
  runId: string,
  key: 'corrections' | 'correctionsTried' | 'packs',
  ids: readonly string[],
): void {
  if (!ids.length) return
  const notes = core.store.getRun(runId)?.notes ?? {}
  const cur = Array.isArray(notes[key]) ? (notes[key] as string[]) : []
  core.store.setRunNotes(runId, { ...notes, [key]: [...cur, ...ids.filter((id) => !cur.includes(id))] })
}

/** その回で足した訂正の行（言葉の短い id と文の頭20字。作った時刻は出さない） */
function correctionLines(core: VaultCore, runId: string): string[] {
  const ids = notesOf(core, runId).corrections ?? []
  if (!ids.length) return ['この回で足した訂正: 0件']
  const lines = [`この回で足した訂正: ${ids.length}件`]
  for (const id of ids) {
    const c = core.mirror.get('corrections', id)
    lines.push(
      c
        ? `- ${topicShortId(c.topicId)}「${head(stripMarks(c.text), CORRECTION_HEAD_CHARS)}」`
        : `- ${topicShortId(id.slice(0, -9))}`,
    )
  }
  return lines
}

const structured = (created: AddStructured['created'], skipped: AddStructured['skipped'] = []): AddStructured => ({
  created,
  skipped,
})

const withStructured = (r: ToolResult, s: AddStructured): ToolResult => ({ ...r, structured: s })

// ---------- 足した言葉の形の覚え ----------

/**
 * 足した言葉の形の覚え（drafts.added。topic_add_words が書いた言葉の記録から取る）。版を出す時に、辞書の束（words・entries）・届けた語の表・
 * 決まりの範囲の確かめ・AI の知識で書いた所の数に使う（足した後に辞書・同じ回の語が替わっても、書いた言葉と同じ形で束を作る）
 */
export interface AddedFacts {
  /** 書いた言葉の id */
  id: string
  termId: string
  kind: WordKind
  field: Field
  subject: WordSubject
  /** つながる言葉の termId（記録の順） */
  related: string[]
  /** この言葉が辞書に足す語（新しい語・見出しにして説明を新しくした語。組み立ての termEntries） */
  entries: TermEntry[]
  /** AI の知識で書いた所（どういうもの？・なぜ大事？の by と、いま世界では の AI の知識の文があるか） */
  basis: { what: BasisBy; why: BasisBy; nowAi: boolean }
}

/** 組み立てた言葉から、足した言葉の形の覚えを作る */
function factsOf(word: WordItem, entries: readonly TermEntry[], id = word.id): AddedFacts {
  return {
    id,
    termId: word.termId,
    kind: word.kind,
    field: word.field,
    subject: word.subject,
    related: word.related.map((r) => r.termId),
    entries: [...entries],
    basis: { what: word.basis.what.by, why: word.basis.why.by, nowAi: word.now.some((p) => p.t === 'ai') },
  }
}

/** 下書きの行の、足した言葉の形の覚え（読めない・足していない時は null） */
export function addedFactsOf(row: DraftRow): AddedFacts | null {
  if (!row.topicId || typeof row.added !== 'string') return null
  try {
    const f = JSON.parse(row.added) as AddedFacts
    return f && f.id === row.topicId && typeof f.termId === 'string' ? f : null
  } catch {
    return null
  }
}

// ---------- topic_add_words ----------

interface ItemPlan {
  draft: DraftRow
  rank: number
  word: WordItem
  facts: AddedFacts
}

/** 足す時の断り（組み立て直すと断られる物と、定番で届けた語の書き直し。誤りの文は欄の道と決まった文だけ） */
interface ItemFail {
  ref: string
  reason: string
  problems: Problem[]
}

/**
 * 足す言葉を決める（照合済みの下書きを組み立て直す。定番で届けた語の書き直し・いまの説明で知ってる語なども、組み立て直しが置く時と同じに
 * 断る（vault/drafts.ts の buildDraft。照合の後に表が替わった時のため））
 */
function planWords(
  core: VaultCore,
  run: RunRow,
  picked: readonly { draft: DraftRow; rank: number }[],
  now: number,
): { plans: ItemPlan[]; failed: ItemFail[] } {
  const plans: ItemPlan[] = []
  const failed: ItemFail[] = []
  for (const p of picked) {
    const d = p.draft
    const check = { claims: d.claims ?? 0, fixed: d.fixed ?? 0, model: d.checkModel }
    const b = buildDraft(core, run, d.draftId, inputOf(d), { now, follow: true, check, rank: p.rank, model: d.model })
    const word = b.result.word
    if (!word) {
      const staple = b.result.errors.some((e) => e.code === 'staple-again')
      failed.push({
        ref: d.draftId,
        reason: staple ? '定番で届けた語は、いま話題としても書き直しません' : '組み立て直すと断られます',
        problems: b.result.errors,
      })
      continue
    }
    plans.push({ draft: d, rank: p.rank, word, facts: factsOf(word, b.result.termEntries) })
  }
  return { plans, failed }
}

/** 言葉を足す（topic_add_words） */
export const topicAddWords: ToolHandler = async (core, args, ctx) => {
  const run = ctx.run!
  const trial = run.kind === 'trial'
  const items = Array.isArray(args.items) ? (args.items as { draft?: unknown; rank?: unknown }[]) : []
  if (!items.length || items.length > ADD_WORDS_MAX)
    throw new ConnectorError('invalid', `items に足す照合済みの下書き（{ draft, rank }）を1〜${ADD_WORDS_MAX}件渡してください。`)
  const gate = verifiedCount(core.store, run.runId)
  const gateNote = `照合済み ${gate.verified}本（数の門は${WORD_NORMS.editionGate}本）`
  if (gate.left && !trial)
    throw new ConnectorError(
      'draft_state',
      `照合済みの下書きが${WORD_NORMS.editionGate}本そろうまで、言葉は足せません（${gateNote}。何も書いていません）。照合を待つか、そろわなければ作れなかった印（topic_add_edition_fail）を足してください。`,
    )
  const skipped: AddStructured['skipped'] = []
  const picked: { draft: DraftRow; rank: number }[] = []
  const seen = new Set<string>()
  for (const it of items) {
    const id = parseDraftRef(it.draft)
    const ref = typeof it.draft === 'string' ? stripMarks(it.draft).slice(0, 20) : '?'
    const row = id ? core.store.draft(run.runId, id) : null
    const rank = num(it.rank)
    if (!row) skipped.push({ ref, reason: 'この回に無い下書きです' })
    else if (seen.has(row.draftId)) skipped.push({ ref: row.draftId, reason: '同じ下書きが2回あります' })
    else if (row.status !== 'verified')
      skipped.push({ ref: row.draftId, reason: `${row.status === 'pending' ? '照合待ち' : '照合で外した'}の下書きは足しません` })
    else if (row.topicId && (trial || core.mirror.has('topics', row.topicId)))
      skipped.push({ ref: row.draftId, reason: `もう足してあります（${topicShortId(row.topicId)}）` })
    else if (rank === undefined || !Number.isInteger(rank))
      skipped.push({ ref: row.draftId, reason: 'rank（版の中の順位）がありません' })
    else picked.push({ draft: row, rank })
    if (row) seen.add(row.draftId)
  }
  const addedBefore = core.store
    .drafts(run.runId)
    .filter((d) => d.topicId !== null && !picked.some((p) => p.draft.draftId === d.draftId))
  const room = Math.max(0, WORDS_PER_RUN - addedBefore.length)
  for (const p of picked.splice(room))
    skipped.push({ ref: p.draft.draftId, reason: `1つの回に足せる言葉は${WORDS_PER_RUN}語までです` })

  if (trial) {
    await ctx.fresh(false)
    const { plans, failed } = planWords(core, run, picked, ctx.now)
    core.store.transaction(() => {
      for (const p of plans)
        core.store.putDraft({
          ...p.draft,
          rank: p.rank,
          topicId: p.word.id,
          added: JSON.stringify(p.facts),
          updated: ctx.now,
        })
    })
    const lines = [`試しの回なので、クラウドには何も書きません（足すと: 言葉 ${plans.length}語）。`]
    if (gate.left) lines.push(`版の回なら断ります: ${gateNote}。`)
    for (const p of plans) lines.push(`- ${p.draft.draftId} → ${topicShortId(p.word.id)}（順位 ${p.rank}）`)
    for (const f of failed) lines.push(`- ${f.ref}: ${f.reason}`, ...problemLines(f.problems).map((l) => `  ${l}`))
    for (const s of skipped) lines.push(`- ${s.ref}: とばしました（${s.reason}）`)
    lines.push('次: 全部の確かめが済んだら topic_add_edition（試しの回は確かめだけ。辞書の束・また話題に はコネクタが作ります）')
    return withStructured(
      ok(lines.join('\n')),
      structured(
        plans.map((p) => ({ id: topicShortId(p.word.id), label: `${p.draft.draftId}（試し・書いていない）` })),
        [...skipped, ...failed.map((f) => ({ ref: f.ref, reason: f.reason }))],
      ),
    )
  }

  if (!picked.length) {
    const lines = skipped.map((s) => `- ${s.ref}: ${s.reason}`)
    // 送り直し（どれももう足してある）は失敗にしない
    if (skipped.every((s) => s.reason.startsWith('もう足してあります')))
      return withStructured(
        ok(['どの下書きも、もう足してあります（何も書いていません）:', ...lines].join('\n')),
        structured([], skipped),
      )
    return withStructured(fail(['足せる下書きがありません（何も書いていません）:', ...lines].join('\n')), structured([], skipped))
  }

  /** 前の呼び出しで書けていた言葉（答えが届かずに、順位を替えて送り直された下書き） */
  type Reused = { draft: DraftRow; rank: number; facts: AddedFacts }
  let last: { plans: ItemPlan[]; failed: ItemFail[]; reused: Reused[] } = { plans: [], failed: [], reused: [] }
  const out = await ctx.add(
    () => {
      const now = core.now()
      const built = planWords(core, run, picked, now)
      // 前に書こうとした言葉（別の順位）がクラウドにある下書きは、2つ目を書かずに前の言葉を足した物として扱う
      const tried = notesOf(core, run.runId).wordsTried ?? {}
      const reused: Reused[] = []
      const plans: ItemPlan[] = []
      for (const p of built.plans) {
        const prev = tried[p.draft.draftId]
        if (prev && prev.id !== p.word.id && core.mirror.has('topics', prev.id))
          reused.push({ draft: p.draft, rank: prev.rank, facts: { ...p.facts, id: prev.id } })
        else plans.push(p)
      }
      last = { plans, failed: built.failed, reused }
      const writing = plans.filter((p) => !core.mirror.has('topics', p.word.id))
      if (writing.length) {
        const notes = core.store.getRun(run.runId)?.notes ?? {}
        const next = { ...tried }
        for (const p of writing) next[p.draft.draftId] = { id: p.word.id, rank: p.rank }
        core.store.setRunNotes(run.runId, { ...notes, wordsTried: next })
      }
      // 辞書の束は書かない（版と同じ commit で topic_add_edition が書く。作り直しの設計の 2.7）
      const records: WritableRecord[] = writing.map((p) => ({ table: 'topics' as const, record: p.word }))
      return { ok: true, records }
    },
    { reserve: WRITE_RESERVE },
  )
  if (!out.ok) return out.result
  const added = last.plans.filter((p) => core.mirror.has('topics', p.word.id))
  core.store.transaction(() => {
    for (const p of added)
      core.store.putDraft({
        ...p.draft,
        rank: p.rank,
        topicId: p.word.id,
        added: JSON.stringify(p.facts),
        updated: core.now(),
      })
    for (const r of last.reused)
      core.store.putDraft({
        ...r.draft,
        rank: r.rank,
        topicId: r.facts.id,
        added: JSON.stringify(r.facts),
        updated: core.now(),
      })
  })
  const remaining = core.store.drafts(run.runId).filter((d) => d.status === 'verified' && d.topicId === null).length
  const lines = [`言葉を足しました: ${added.length}語`]
  for (const p of added) lines.push(`- ${topicShortId(p.word.id)}（${p.draft.draftId}・順位 ${p.rank}）`)
  for (const r of last.reused)
    lines.push(`- ${topicShortId(r.facts.id)}（${r.draft.draftId}・もう足してありました。順位は前の ${r.rank} のまま）`)
  const notAdded = last.plans.filter((p) => !core.mirror.has('topics', p.word.id))
  for (const p of notAdded) skipped.push({ ref: p.draft.draftId, reason: '書けませんでした' })
  for (const f of last.failed) {
    skipped.push({ ref: f.ref, reason: f.reason })
    lines.push(`- ${f.ref}: ${f.reason}`, ...problemLines(f.problems).map((l) => `  ${l}`))
  }
  for (const s of skipped.filter((s) => !last.failed.some((f) => f.ref === s.ref)))
    lines.push(`- ${s.ref}: とばしました（${s.reason}）`)
  if (out.failed) lines.push(`途中の組が書けませんでした: ${out.failed}`)
  lines.push(
    remaining
      ? `照合済みの残り ${remaining}本。全部足したら topic_add_edition（order は p:… か d:…。辞書の束・また話題に はコネクタが作ります）`
      : '照合済みの下書きは全部足しました。次: topic_add_edition（order は p:… か d:…。辞書の束・また話題に はコネクタが作ります）',
  )
  return withStructured(
    ok(lines.join('\n')),
    structured(
      [
        ...added.map((p) => ({ id: topicShortId(p.word.id), label: `${p.draft.draftId}・順位 ${p.rank}` })),
        ...last.reused.map((r) => ({
          id: topicShortId(r.facts.id),
          label: `${r.draft.draftId}・順位 ${r.rank}（前の呼び出し）`,
        })),
      ],
      skipped,
    ),
  )
}

// ---------- topic_add_edition ----------

/**
 * order の指し方を言葉の id にする（d:… は足した下書き、p:… と id はこの回で足した言葉）。この回で足した言葉だけを版に入れる（辞書の束と
 * 届けた語を、足した時の形で作るため。前の回の言葉は、下書きを置き直して足し直す。同じ中身なら同じ id で「もうある」になる）
 */
function resolveOrder(
  core: VaultCore,
  run: RunRow,
  order: readonly string[],
): { ids: string[]; errors: string[]; facts: Map<string, AddedFacts> } {
  const drafts = core.store.drafts(run.runId)
  const byWord = new Map<string, DraftRow>()
  for (const d of drafts) if (d.topicId) byWord.set(d.topicId, d)
  const ids: string[] = []
  const errors: string[] = []
  const facts = new Map<string, AddedFacts>()
  order.forEach((raw, i) => {
    const ref = String(raw).trim()
    const at = `order.${i}（${stripMarks(ref).slice(0, 20)}）`
    const did = parseDraftRef(ref)
    let row: DraftRow | null = null
    if (did) {
      const d = drafts.find((x) => x.draftId === did)
      if (!d) errors.push(`${at}: この回に無い下書きです`)
      else if (!d.topicId) errors.push(`${at}: まだ足していない下書きです（先に topic_add_words）`)
      else row = d
    } else {
      const r = resolveTopicRef(ref, [...byWord.keys()])
      if (r.ok) row = byWord.get(r.id) ?? null
      else
        errors.push(
          `${at}: ${r.reason === 'ambiguous' ? '2つ以上の言葉に当たります（言葉の id で指してください）' : 'この回で足した言葉にありません'}`,
        )
    }
    if (!row) return
    const f = addedFactsOf(row)
    if (!f) {
      errors.push(`${at}: 足した時の形を覚えていません（topic_add_words で足し直してください）`)
      return
    }
    if (ids.includes(f.id)) errors.push(`${at}: 同じ言葉が2回あります`)
    else {
      ids.push(f.id)
      facts.set(f.id, f)
    }
  })
  return { ids, errors, facts }
}

/** 照合の訳の言葉（版の答えの照合のまとめ） */
const WHY_TEXTS: Readonly<Record<string, string>> = {
  name: '固有名',
  date: '日付',
  number: '数字',
  quote: '引用',
  reason: '理由',
  overstate: '言い過ぎ',
  notInSource: '資料に無い',
  rule: '決まり',
  term: '用語',
  subject: '主体',
  area: '区域',
  balance: '立場の並べ方',
  verdict: '評価の言葉',
  knowledge: 'AI の知識',
  pick: '選び方',
  copy: '写し',
  other: 'その他',
}

/** 照合のまとめ（主張・直した数・種類・外した本数・確かめが早すぎる下書きの数） */
function checkSummary(core: VaultCore, run: RunRow): string[] {
  const s = core.store
  const why = s.runCounts(run.runId, 'why:')
  const kinds = Object.entries(why)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${WHY_TEXTS[k.slice(4)] ?? k.slice(4)} ${n}`)
  return [
    `照合のまとめ: 主張 ${s.runCount(run.runId, 'claims')}件・直した ${s.runCount(run.runId, 'fixed')}件${kinds.length ? `（${kinds.join('・')}）` : ''}・照合で外した ${s.runCount(run.runId, 'rejected')}本`,
    `確かめが早すぎる下書き: ${s.runCount(run.runId, 'early')}本（置いてから2分たたずに照合済みになった物）`,
  ]
}

/** かかった分と道具の回数 */
function usageOf(core: VaultCore, run: RunRow, now: number, tokens: number | undefined): Edition['usage'] {
  const calls = core.store.runCount(run.runId, 'calls')
  return {
    minutes: Math.max(0, Math.round((now - run.started) / 60_000)),
    ...(calls > 0 ? { toolCalls: calls } : {}),
    ...(tokens !== undefined ? { tokens } : {}),
  }
}

/** 字数（コードポイント）で切る */
const cutChars = (s: string, max: number): string => {
  const chars = Array.from(s.replace(/\s+/g, ' ').trim())
  return chars.length <= max ? chars.join('') : chars.slice(0, max).join('').trim()
}

/**
 * 版の辞書の束（作り直しの設計の 2.7）: words は order の言葉（見出しの語・種類・分野・つながる言葉）だけ。entries は、その言葉が辞書に足す語と、
 * 言葉が指す語（見出し・つながる言葉）のうち同じ回のほかの下書きが足した語で、まだ束に入っていない物（束に入れた rev より大きい物）だけ。
 * 同じ termId の語は1つにし、読みのある方（見出しにした物）を選ぶ（同じ回でつながる言葉に足した語を見出しにした時。checkTermPack は同じ語の
 * 2回を断る）。語は termId の順
 */
export function packFor(core: VaultCore, run: RunRow, words: readonly AddedFacts[], now: number): TermPack {
  const runTerms = runTermMap(core.store, run.runId)
  const byId = new Map<string, TermEntry>()
  const take = (e: TermEntry) => {
    if (core.dictionary.packedRev(e.termId) >= e.rev) return
    const cur = byId.get(e.termId)
    const better =
      !cur ||
      (cur.reading === undefined && e.reading !== undefined) ||
      ((cur.reading === undefined) === (e.reading === undefined) && e.rev > cur.rev)
    if (better) byId.set(e.termId, e)
  }
  for (const w of words) for (const e of w.entries) take(e)
  for (const w of words)
    for (const t of [w.termId, ...w.related]) {
      const r = runTerms.get(t)
      if (r && !byId.has(t)) take(r.entry)
    }
  const entries = [...byId.values()].sort((a, b) => (a.termId < b.termId ? -1 : a.termId > b.termId ? 1 : 0))
  return {
    id: termPackIdOf(run.editionId!, entries),
    v: 1,
    createdAt: now,
    by: 'connector',
    ai: 'claude',
    model: run.model,
    runId: run.runId,
    editionId: run.editionId!,
    entries,
    words: words.map((w) => ({ termId: w.termId, kind: w.kind, field: w.field, related: [...w.related] })),
  }
}

/** 信号の時刻（配信の pubDate か、一覧の時刻。ms。読めなければ null） */
function signalAtMs(extra: Record<string, unknown> | undefined, atMs: number | null): number | null {
  const pub = extra?.pubDate
  if (typeof pub === 'string' && Number.isFinite(Date.parse(pub))) return Date.parse(pub)
  return atMs !== null && Number.isFinite(atMs) ? atMs : null
}

/** 写しの30日の内の、版の記録がある版の言葉で、その語のいちばん新しい物（この版より前の版だけ。無ければ null） */
function latestWordOf(core: VaultCore, termId: string, editionId: string): string | null {
  const editions = core.mirror
    .rows('editions')
    .filter((e) => e.id < editionId)
    .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
  for (const e of editions)
    for (const id of e.order) {
      const w = core.mirror.get('topics', id)
      if (w && w.termId === termId) return id
    }
  return null
}

/**
 * また話題に（〔問I〕の A。作り直しの設計の 2.6・2.9）: この回の信号（急上昇の語。知ってる語は信号から落としてある）のうち、語の表記が前に
 * 見出しとして届けた語に当たり、この版の言葉に無い語を、信号の順に AGAIN_MAX まで（定番で届けた語・30日の内の語と、30日より前でもこの版で
 * 書き直さなかった語）。AI は書かない・見ない（答えには行の数だけを出す）
 */
export function againFor(core: VaultCore, run: RunRow, orderTermIds: ReadonlySet<string>): AgainEntry[] {
  const L = RECORD_LIMITS.word
  const editionId = run.editionId!
  const out: AgainEntry[] = []
  const used = new Set<string>()
  for (const { row } of signalsOf(core, run)) {
    if (out.length >= AGAIN_MAX) break
    const at = signalAtMs(row.extra, row.atMs)
    if (at === null) continue
    for (const id of core.dictionary.idsOfForm(normalizeIdText(row.title))) {
      if (orderTermIds.has(id) || used.has(id)) continue
      const e = core.dictionary.get(id)
      if (!e || e.retired === true || !core.dictionary.delivered(id, editionId)) continue
      out.push({
        termId: id,
        term: cutChars(e.term, L.word),
        oneLine: cutChars(e.explanation, L.oneLine),
        wordId: latestWordOf(core, id, editionId),
        at: jstDateTimeOf(at),
        articles: guideArticlesOf(core.store.guideLinks(run.runId, row.cid)),
      })
      used.add(id)
      break
    }
  }
  return out
}

/**
 * 版の確かめの誤りのうち、また話題に の行の物（行の番号の組。並びそのもの（again）の誤りは 'all'、無ければ null）。誤りの文は使わない
 * （道しるべの値を引きうるので、答えに出さない）
 */
export function againErrorRows(errors: readonly Problem[]): Set<number> | 'all' | null {
  const rows = new Set<number>()
  for (const e of errors) {
    if (!e.path.startsWith('again')) continue
    const m = /^again\[(\d+)\]/.exec(e.path)
    if (!m) return 'all'
    rows.add(Number(m[1]))
  }
  return rows.size ? rows : null
}

/** AI の知識で書いた所の数の1行（答え。欄ごとの語の数。AI の見方はいつも AI の知識） */
export function aiKnowledgeLine(words: readonly AddedFacts[]): string {
  const ai = (b: BasisBy) => b !== 'sources'
  const what = words.filter((w) => ai(w.basis.what)).length
  const why = words.filter((w) => ai(w.basis.why)).length
  const now = words.filter((w) => w.basis.nowAi).length
  const any = words.filter((w) => ai(w.basis.what) || ai(w.basis.why) || w.basis.nowAi).length
  return `AI の知識で書いた所: ${any}語（どういうもの？ ${what}・なぜ大事？ ${why}・いま世界では ${now}。AI の見方は${words.length}語とも AI の知識）`
}

/** 版を出す（topic_add_edition） */
export const topicAddEdition: ToolHandler = async (core, args, ctx) => {
  const run = core.store.getRun(ctx.run!.runId) ?? ctx.run!
  const trial = run.kind === 'trial'
  const order = strList(args.order) ?? []
  const tokens = num(args.tokens)
  if (!order.length) throw new ConnectorError('invalid', 'order に版の言葉の並び（p:… か d:…）を渡してください。')
  const parsed = parseEditionId(run.editionId)
  if (!parsed) throw new ConnectorError('invalid', 'この回には版の枠がありません。')
  const gateMsg = `版の言葉は${WORD_NORMS.editionGate}語から出せます（order ${order.length}語）`
  // 見た信号の数（急上昇の語と読める発表。回の物を消す前に数える。作り直しの設計の 2.6）
  const candidateCount = Math.min(RECORD_LIMITS.edition.candidateCount, signalsOf(core, run).length + noticesOf(core, run).length)

  const make = (ids: string[], again: AgainEntry[], now: number): Edition => ({
    id: run.editionId!,
    v: 1,
    createdAt: now,
    by: 'connector',
    ai: 'claude',
    model: run.model,
    runId: run.runId,
    date: parsed.date,
    slot: parsed.slot,
    order: ids,
    candidateCount,
    notChosen: [],
    window:
      run.sinceMs !== null && run.untilMs !== null
        ? { since: jstDateTimeOf(run.sinceMs, true), until: jstDateTimeOf(run.untilMs, true) }
        : null,
    usage: usageOf(core, run, now, tokens),
    again,
  })

  /**
   * 版の記録を組み立てて確かめる（また話題に の行が決まりに合わなければ、その行だけを外して作り直す。並びの誤り・外しても合わない時は
   * 行を入れずに作り直す。誤りの文は値を引かない）
   */
  const editionOf = (ids: string[], facts: Map<string, AddedFacts>, now: number): { edition: Edition; errors: Problem[] } => {
    let again = againFor(core, run, new Set(ids.map((id) => facts.get(id)!.termId)))
    let edition = make(ids, again, now)
    let checked = checkEdition(edition)
    const bad = againErrorRows(checked.errors)
    if (bad) {
      again = bad === 'all' ? [] : again.filter((_, i) => !bad.has(i))
      edition = make(ids, again, now)
      checked = checkEdition(edition)
      if (againErrorRows(checked.errors)) {
        edition = make(ids, [], now)
        checked = checkEdition(edition)
      }
    }
    return { edition, errors: checked.errors.filter((e) => !e.path.startsWith('again')) }
  }

  const norms = (edition: Edition, facts: Map<string, AddedFacts>): Problem[] =>
    checkEditionNorms(
      edition,
      edition.order.flatMap((id) => {
        const f = facts.get(id)
        return f ? [{ id, kind: f.kind, field: f.field, subject: f.subject, termId: f.termId }] : []
      }),
    ).map((p) => (p.path.startsWith('again') ? { ...p, message: 'また話題に の行の語は、この版の言葉にもあります' } : p))

  const report = (
    edition: Edition,
    pack: TermPack | null,
    facts: Map<string, AddedFacts>,
    warnings: readonly Problem[],
    wrote: boolean,
  ): string[] => {
    const words = edition.order.flatMap((id) => facts.get(id) ?? [])
    const packText = pack ? `辞書の束（語 ${pack.entries.length}・届けた言葉 ${pack.words.length}）` : '辞書の束（もうあります）'
    const lines = [
      wrote
        ? `版を出しました: ${editionShortId(edition.id)}（${editionText(edition.id)}。言葉 ${edition.order.length}語・${packText}を版と同じ commit で）`
        : `試しの回なので、クラウドには何も書きません（出すと: ${editionShortId(edition.id)}（${editionText(edition.id)}）・言葉 ${edition.order.length}語・${packText}）`,
    ]
    lines.push(`また話題に: ${edition.again.length}行（コネクタが急上昇の語と前に届けた語から作りました）`)
    lines.push(`見た信号の数: ${edition.candidateCount ?? 0}（急上昇の語と読める発表）`)
    lines.push(aiKnowledgeLine(words))
    if (warnings.length) lines.push('知らせる物（断りません。報告に書く）:', ...problemLines(warnings))
    lines.push(...checkSummary(core, run))
    lines.push(...correctionLines(core, run.runId))
    const u = edition.usage
    lines.push(`かかった分: ${u?.minutes ?? 0}分${u?.toolCalls ? `（道具の呼び出し ${u.toolCalls}回）` : ''}`)
    return lines
  }

  /** 束を作って確かめる（語の表記の重なり・束の形。誤りなら行の言葉で返す） */
  const packChecked = (words: AddedFacts[], now: number): { pack: TermPack } | { error: string } => {
    const pack = packFor(core, run, words, now)
    const overlap = termOverlapProblems(pack.entries, core.dictionary.subsetFor({ entries: pack.entries }))
    if (overlap.length)
      return {
        error: [
          '辞書に足す語の表記が、辞書のほかの語と重なります（何も書いていません）:',
          ...overlap.map((o) => `- ${o.termId}: ${o.message}`),
        ].join('\n'),
      }
    const c = checkTermPack(pack)
    if (c.errors.length) return { error: ['辞書の束を作れません（何も書いていません）:', ...problemLines(c.errors)].join('\n') }
    return { pack }
  }

  if (trial) {
    await ctx.fresh(false)
    const { ids, errors, facts } = resolveOrder(core, run, order)
    if (errors.length)
      return fail(['版の並びに直す所があります（試しの回。何も書いていません）:', ...errors.map((e) => `- ${e}`)].join('\n'))
    const { edition, errors: eerr } = editionOf(ids, facts, ctx.now)
    if (eerr.length) return fail(['版の記録を作れません（試しの回）:', ...problemLines(eerr)].join('\n'))
    const p = packChecked(
      ids.map((id) => facts.get(id)!),
      ctx.now,
    )
    if ('error' in p) return fail(`${p.error}\n（試しの回）`)
    const warnings = [
      ...norms(edition, facts),
      ...(ids.length < WORD_NORMS.editionGate
        ? [{ path: 'order', code: 'gate', message: `版の回なら断ります（${gateMsg}）` }]
        : []),
    ]
    const lines = report(edition, p.pack, facts, warnings, false)
    finishRun(core.store, run.runId)
    lines.push('この回の作業は終わりです（報告を書く）。候補・資料の控え・下書きは消しました。')
    return withStructured(ok(lines.join('\n')), structured([]))
  }

  if (order.length < WORD_NORMS.editionGate)
    throw new ConnectorError(
      'draft_state',
      `${gateMsg}。照合済みの言葉が足りなければ、作れなかった印（topic_add_edition_fail）を足してください（辞書の束も書いていません）。`,
    )

  let edition: Edition | null = null
  let packLast: TermPack | null = null
  let factsLast = new Map<string, AddedFacts>()
  let already = false
  const out = await ctx.add(
    () => {
      const now = core.now()
      const existing = core.mirror.get('editions', run.editionId!)
      const { ids, errors, facts } = resolveOrder(core, run, order)
      factsLast = facts
      if (errors.length)
        return {
          ok: false,
          result: fail(['版の並びに直す所があります（何も書いていません）:', ...errors.map((e) => `- ${e}`)].join('\n')),
        }
      if (existing) {
        if (existing.order.length === ids.length && existing.order.every((x, i) => x === ids[i])) {
          already = true
          edition = editionOf(ids, facts, now).edition
          packLast = null
          return { ok: true, records: [] }
        }
        return {
          ok: false,
          result: fail(
            `この枠の版はもうあります（${editionShortId(existing.id)}。${editionText(existing.id)}）。1つの枠に版は1つで、作り直しません。`,
          ),
        }
      }
      const missing = ids.filter((id) => !core.mirror.has('topics', id))
      if (missing.length)
        return {
          ok: false,
          result: fail(
            `order の言葉がクラウドにありません（${missing.map(topicShortId).join('・')}）。先に topic_add_words で足してください（何も書いていません）。`,
          ),
        }
      const p = packChecked(
        ids.map((id) => facts.get(id)!),
        now,
      )
      if ('error' in p) return { ok: false, result: fail(p.error) }
      const { edition: e, errors: eerr } = editionOf(ids, facts, now)
      if (eerr.length)
        return {
          ok: false,
          result: fail(['版の記録を作れません（何も書いていません）:', ...problemLines(eerr)].join('\n')),
        }
      edition = e
      // 束は版と同じ commit の頭に（束が写しに入った時に、届けた語の表を書く。もうある束は書き直さない）
      const writePack = !core.mirror.has('termPacks', p.pack.id)
      packLast = writePack ? p.pack : null
      const records: WritableRecord[] = [
        ...(writePack ? [{ table: 'termPacks' as const, record: p.pack }] : []),
        { table: 'editions', record: e },
      ]
      return { ok: true, records }
    },
    { reserve: WRITE_RESERVE },
  )
  if (!out.ok) return out.result
  const e = edition as Edition | null
  if (!e || (!already && !core.mirror.has('editions', e.id)))
    return fail(
      `版を書けませんでした${out.failed ? `（${out.failed}）` : ''}。少し待ってから、もう一度 topic_add_edition を呼んでください。`,
    )
  const pack = packLast as TermPack | null
  // 版を足せた: 届けた語の表を書く（束が写しに入った時にも書いてある。同じ形を2回書いても同じ。人かは足した時の形から）
  const words = e.order.flatMap((id) => factsLast.get(id) ?? [])
  core.store.transaction(() => {
    core.dictionary.applyDelivered(
      e.id,
      e.date,
      pack?.createdAt ?? core.now(),
      words.map(
        (w): DeliveredWord => ({ termId: w.termId, kind: w.kind, field: w.field, subject: w.subject, related: w.related }),
      ),
    )
    if (pack && core.mirror.has('termPacks', pack.id)) addNote(core, run.runId, 'packs', [pack.id])
  })
  const lines = report(e, pack, factsLast, norms(e, factsLast), true)
  if (already) lines.splice(0, 1, `この版はもう出してあります: ${editionShortId(e.id)}（${editionText(e.id)}。同じ並び）`)
  finishRun(core.store, run.runId)
  lines.push('この回の作業は終わりです（報告を書く）。候補・資料の控え・下書きは消しました。')
  return withStructured(ok(lines.join('\n')), structured([{ id: editionShortId(e.id), label: editionText(e.id) }]))
}

// ---------- topic_add_edition_fail ----------

/** 作れなかった印を足す（topic_add_edition_fail） */
export const topicAddEditionFail: ToolHandler = async (core, args, ctx) => {
  const run = ctx.run!
  const reasonKind = args.reasonKind
  if (!isOneOf(REASON_KIND_VALUES, reasonKind))
    throw new ConnectorError('invalid', `reasonKind は ${REASON_KIND_VALUES.join('・')} のどれかです。`)
  const reason = str(args.reason)?.replace(/\s+/g, ' ').trim() ?? ''
  if (!reason)
    throw new ConnectorError(
      'invalid',
      `reason に画面に出す短い訳（${RECORD_LIMITS.editionFail.reason}字まで）を書いてください。`,
    )
  let fail0: EditionFail | null = null
  let already = false
  const out = await ctx.add(() => {
    if (core.mirror.has('editions', run.editionId!))
      return {
        ok: false,
        result: fail(`この枠の版はもうあります（${editionShortId(run.editionId!)}）。作れなかった印は足しません。`),
      }
    const base = { editionId: run.editionId!, runId: run.runId, reasonKind, reason }
    const f: EditionFail = {
      id: editionFailIdOf(base),
      v: 1,
      createdAt: core.now(),
      by: 'connector',
      ai: 'claude',
      model: run.model,
      ...base,
    }
    const checked = checkEditionFail(f)
    if (checked.errors.length)
      return { ok: false, result: fail(['作れなかった印を作れません:', ...problemLines(checked.errors)].join('\n')) }
    fail0 = f
    if (core.mirror.has('editionFails', f.id)) {
      already = true
      return { ok: true, records: [] }
    }
    return { ok: true, records: [{ table: 'editionFails', record: f }] }
  })
  if (!out.ok) return out.result
  const f = fail0 as EditionFail | null
  if (!f || !core.mirror.has('editionFails', f.id))
    return fail(
      `作れなかった印を書けませんでした${out.failed ? `（${out.failed}）` : ''}。少し待ってから、もう一度呼んでください。`,
    )
  const lines = [
    `${already ? '作れなかった印はもうあります' : '作れなかった印を足しました'}: ${f.id}（${editionText(f.editionId)}。${SLOT_LABELS[parseEditionId(f.editionId)!.slot]}の枠）`,
    ...correctionLines(core, run.runId),
  ]
  finishRun(core.store, run.runId)
  lines.push('この回の作業は終わりです（報告を書く）。候補・資料の控え・下書きは消しました。')
  return withStructured(ok(lines.join('\n')), structured([{ id: f.id, label: editionText(f.editionId) }]))
}

// ---------- 訂正 ----------

/** 訂正できる言葉（30日の内で、版の記録がある版の order にある言葉。写しは30日を過ぎた行を持たない） */
function correctableWords(core: VaultCore): string[] {
  const out = new Set<string>()
  for (const e of core.mirror.rows('editions')) for (const id of e.order) if (core.mirror.has('topics', id)) out.add(id)
  return [...out]
}

/** 今日（日本時間）コネクタが足した訂正の数（写しの updated で数える。回の種類で分けない） */
function correctionsToday(core: VaultCore, now: number): number {
  const today = jstDateOf(now)
  return core.store
    .mirrorRows('corrections')
    .filter((r) => r.device === CONNECTOR_DEVICE && jstDateOf(Date.parse(r.updated)) === today).length
}

/** 訂正を足す（topic_add_correction） */
export const topicAddCorrection: ToolHandler = async (core, args, ctx) => {
  const run = ctx.run!
  const kind = run.kind as RunKind
  const model = str(args.model)?.trim() ?? ''
  const ref = str(args.topic)?.trim() ?? ''
  const text = str(args.text)?.trim() ?? ''
  if (!model) throw new ConnectorError('invalid', 'model に使っているモデルの名前を書いてください。')
  if (!ref) throw new ConnectorError('invalid', 'topic に訂正する言葉（p:…）を渡してください。')
  if (!text)
    throw new ConnectorError(
      'invalid',
      `text に、何がどう誤りで正しくは何かを、ふつうの文で${RECORD_LIMITS.correction.text}字まで書いてください。`,
    )
  if (!isPlainText(text))
    throw new ConnectorError('invalid', 'text に改行・URL・記法の記号は使えません（ふつうの文で書いてください）。')
  const perRun = kind === 'correction' ? CORRECTIONS_PER_RUN.correction : CORRECTIONS_PER_RUN.edition
  const perRunText = `1つの回に足せる訂正は${perRun}件までです（${RUN_KIND_LABELS[kind] ?? 'この回'}）。`
  // 書く前の確かめ（読み取りを使わない）。もうある訂正の送り直しは、上限に届いていても「もうある」と答える（下の build の中で）
  const pre = resolveTopicRef(ref, correctableWords(core))
  const known = pre.ok && core.mirror.has('corrections', correctionIdOf({ topicId: pre.id, text }))
  if (!known && core.store.runCount(run.runId, 'corrections') >= perRun) throw new ConnectorError('draft_limit', perRunText)
  let record: CorrectionRecord | null = null
  let already = false
  const out = await ctx.add(() => {
    const r = resolveTopicRef(ref, correctableWords(core))
    if (!r.ok)
      return {
        ok: false,
        result: fail(
          r.reason === 'ambiguous'
            ? `「${stripMarks(ref).slice(0, 20)}」が2つ以上の言葉に当たります（言葉の id で指してください）。`
            : `「${stripMarks(ref).slice(0, 20)}」は訂正できる言葉にありません（30日の内の、版の記録がある版の言葉だけ。topic_find_words で探してください）。`,
        ),
      }
    const c: CorrectionRecord = {
      id: correctionIdOf({ topicId: r.id, text }),
      v: 1,
      createdAt: core.now(),
      by: 'connector',
      ai: 'claude',
      model,
      runId: run.runId,
      topicId: r.id,
      editionId: r.id.slice(0, 13),
      text,
    }
    record = c
    if (core.mirror.has('corrections', c.id)) {
      already = true
      return { ok: true, records: [] }
    }
    // 1つの回の数は、書き込みの順番の中でもう一度見る（同時に呼ばれた訂正が、前の呼び出しの数えの前に上の確かめを通っても超えない）
    if (core.store.runCount(run.runId, 'corrections') >= perRun) return { ok: false, result: fail(perRunText) }
    const existing = core.mirror.rows('corrections').filter((x) => x.topicId === r.id).length
    const checked = checkCorrection(c, { existingForTopic: existing })
    if (checked.errors.length)
      return { ok: false, result: fail(['訂正を足せません:', ...problemLines(checked.errors)].join('\n')) }
    if (correctionsToday(core, core.now()) >= CORRECTIONS_PER_DAY)
      return { ok: false, result: fail(`今日（日本時間）足せる訂正は${CORRECTIONS_PER_DAY}件までです。明日また足してください。`) }
    // 書く前に、この回が書こうとした訂正として覚える（答えが届かずに試し直した・送り直した時も、この回の物として数えるため）
    addNote(core, run.runId, 'correctionsTried', [c.id])
    return { ok: true, records: [{ table: 'corrections', record: c }] }
  })
  if (!out.ok) return out.result
  const c = record as CorrectionRecord | null
  if (!c || !core.mirror.has('corrections', c.id))
    return fail(`訂正を書けませんでした${out.failed ? `（${out.failed}）` : ''}。少し待ってから、もう一度呼んでください。`)
  // この呼び出しで書けた（試し直しで「もうある」になった時も）・この回が前に書こうとした訂正は、まだ数えていなければ、この回の訂正として数える
  const notes = notesOf(core, run.runId)
  const mine = out.created.has(`corrections:${c.id}`) || (notes.correctionsTried ?? []).includes(c.id)
  const counted = (notes.corrections ?? []).includes(c.id)
  const added = mine && !counted
  if (added) {
    core.store.addRunCount(run.runId, 'corrections')
    addNote(core, run.runId, 'corrections', [c.id])
  }
  return withStructured(
    ok(
      `${added || !already ? '訂正を足しました' : '同じ訂正はもうあります'}: ${c.id}（${topicShortId(c.topicId)} への訂正。言葉は書き換えていません）`,
    ),
    structured([{ id: c.id, label: topicShortId(c.topicId) }]),
  )
}

// ---------- topic_find_words ----------

/** 訂正する言葉を探す（topic_find_words。30日の内の、版に載った言葉。見出しの語・読み・一言で の頭で絞る） */
export const topicFindWords: ToolHandler = async (core, args, ctx) => {
  const { note } = await ctx.fresh(false)
  const edition = str(args.edition) ? resolveEditionRef(String(args.edition)) : null
  if (str(args.edition) && !edition)
    throw new ConnectorError('invalid', 'edition は e:2026-11-15-12 の形か版の id で渡してください。')
  const date = str(args.date)
  const slot = str(args.slot)
  const words = (strList(args.words) ?? []).map((w) => normalizeIdText(w)).filter(Boolean)
  const editions = core.mirror
    .rows('editions')
    .filter((e) => (!edition || e.id === edition) && (!date || e.date === date) && (!slot || e.slot === slot))
    .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
  const corrections = new Map<string, string[]>()
  for (const c of core.mirror.rows('corrections')) corrections.set(c.topicId, [...(corrections.get(c.topicId) ?? []), c.text])
  const body: string[] = []
  let n = 0
  let more = 0
  let chars = 0
  for (const e of editions) {
    const found = e.order
      .map((id) => core.mirror.get('topics', id))
      .filter((t): t is NonNullable<typeof t> => t !== null)
      .filter((t) => words.every((w) => normalizeIdText(`${t.word} ${t.reading} ${t.oneLineHead}`).includes(w)))
    if (!found.length) continue
    for (const t of found) {
      const part: string[] = []
      if (!body.length || !body.some((l) => l.startsWith(editionShortId(e.id))))
        part.push(`${editionShortId(e.id)}（${editionText(e.id)}）`)
      part.push(wordLine(t))
      for (const text of corrections.get(t.id) ?? []) part.push(`  今ある訂正: ${stripMarks(text)}`)
      const size = part.reduce((k, l) => k + l.length + 1, 0)
      // 1回に返すのは FIND_WORDS_MAX 語・DEFAULT_ITEM_BUDGET 字まで（残りは数だけ。版・日付・語で絞ってもらう）
      if (n >= FIND_WORDS_MAX || (n > 0 && chars + size > DEFAULT_ITEM_BUDGET)) {
        more += 1
        continue
      }
      body.push(...part)
      chars += size
      n += 1
    }
  }
  const lines: string[] = []
  if (note) lines.push(note)
  if (!n) {
    lines.push(
      '訂正できる言葉は見つかりませんでした（30日の内の、版の記録がある版の言葉だけを探します。版・日付・枠・語を替えてください）。',
    )
    return ok(lines.join('\n'))
  }
  lines.push(
    `訂正する言葉（30日の内・版の記録がある版の並びの言葉。${n}語${more ? `・ほかに ${more}語（版・日付・語で絞ってください）` : ''}）`,
  )
  lines.push(fenced(FENCE_LABELS.topics, body))
  lines.push('次: 言葉の誤りを topic_read_article で資料と照らしてから、topic_add_correction（topic: p:…）')
  return ok(lines.join('\n'))
}
