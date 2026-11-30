// 言葉の下書き（作り直しの設計の 4.4・段階3の設計の 1.2 の 9〜13・1.3・1.5）: 書く係が置いた下書き（src/domain/input.ts の WordDraftInput）を
// DO の drafts の表に持ち、照合の係の直す所を当て、足す時に組み立て直す。道具の答えの文は vault/tools/drafts.ts（下書きの道具）と
// vault/tools/write.ts（足す道具。W4b）。ここは決まりと表の読み書きだけ。
// - 組み立ては src/domain/assemble.ts の assembleWord（WordAssembleContext → WordAssembleResult の word・errors・warnings・termEntries）、
//   照合の直す所は src/domain/patch.ts の applyPatches(input, patches)（どちらも W1。純粋な関数）。辞書は core.dictionary.forInput（部分の
//   辞書）、資料の控えは tools/fetch.ts の materialForRef（候補の c0012 か URL で引く）、候補の控えは triggerCandidateOf（candidates の表と
//   道しるべの表。W4b が表を作る）、AI の知識の時点は回の覚え書き（runs.ai_as_of。topic_begin_run の aiAsOf）
// - 置く時に断る物（4.4 の「置く時に断る物」）: 形と上限（checkWord）・入力の形に無い欄と足りない欄・資料の印の文字列（markedPaths）・
//   この回に読んでいない控え・本文200字未満の控え・backing に無い控えを指す refs（assembleWord）・この回の候補に無いきっかけ・定番の元の語・
//   いま世界では の文が無い・checked の refs が空・立場が1つ・split と paths の書き忘れ・立場どうしの分量の差 30% 超え・basis の refs の書き忘れ
//   （checkWord）・同じ回に同じ見出しの語（word-dup）・いまの説明で「知ってる」の語を見出しにした（known。作り直しの設計の 2.8 の「次から
//   届けない」）・定番で届けた語の書き直し（staple-again。〔問I〕の A。30日より前でも、いま話題としても書き直さない。届けた語の表の種類で見る）・
//   届けた語の表が読めない（delivered-unknown。前に届けた日を決められないので組み立てない）・人の守り（personProblems）・写しの疑い（W5d から。
//   今は入口だけ）。置く・照合・足す時の組み立て直しで同じに断る（照合済みの言葉が足す時に初めて落ちて、門を割らないように）
// - 1つの回に8本まで（置き換えは数えない。作り直しの設計の 4.5）。照合の前だけ置き換えられる。同じ中身を送り直したら同じ下書きを返す
//   （topic_save_draft は idempotentHint: true）。資料の印の文字列（<<< >>>）を含む欄は断る（get_draft で囲いを偽られないように）
// - 照合: topic_get_draft で読む前は断る・1つの下書きに5回まで・全部当たるか何も当てない（applyPatches）・当てた後に組み立て直して確かめる・
//   置いてから（置き換えた下書きは置き換えてから）照合済みになるまでが2分より短い下書きは「確かめが早すぎる」と数える
// - 締め切り: 書く係の締め切りの後の置く物は置いて知らせ、照合の打ち切りの後の置く・照合は断る（回の覚え書きの writerMs・checkerMs）
// 人の守り（〔問F〕の A。作り直しの設計の 2.2・4.4・10.。作者の答え 2026-11-29）: subject が person の下書きは、次の時に断る:
// 段（personStage）で許されない（validate の checkWord）・定番（kind が staple）・この回で2人目・field が culture の人が週に3人目（届けた語の表
// term_words の subject と field で数える。表が無い・読めない間は数えられないので断る＝0 として扱わない）・backing に段で許す人の印のある
// 控えが無い・basis.what.by が ai か mixed（mixed は「確かめていない経歴は書かない」に当たるので断る。validate は知らせるだけ）・what の refs が
// 人の印のある控えを指さない・急上昇だけを元にした人（trigger が急上昇の候補で、府省の発表の印 notice-name の控えが backing に無い）。
// 人の印は、控えを読んだ時に控えだけで決まる印（materials.person_mark の wiki-category・wikidata-human。W5d）と、置く時に見出しの語で決める
// notice-name（府省・庁の社（社の一覧の gov。出典の書き方の形では決めない）の発表の控えで、見出しの語が本文に NFKC でそろえて出ている。
// 見出しの語は置くまで分からないので、置く時・照合の時・足す時に毎回見出しの語で確かめる。表の person_mark の notice-name は使わない）。段ごとに使える印:
// 1段目（notice。辞典が開くまで）は notice-name だけ、2段目（wiki）は3つ全部。今の段は PERSON_STAGE（data の段。PERSON_STAGE_VALUES の値）
// 同じ回の辞書の語（run_terms。語ごとに持ち主の下書き。段階3の決まりを言葉の形にした）:
// - 書く係が置く時: ほかの下書きが同じ語を別の説明で足している時は断る（assembleWord の term-conflict。先に置いた方が勝つ）。ただし、ほかの
//   下書きがつながる言葉として足しただけの語（読みの無い語）を見出しにした時は、見出しの説明が勝つ（持ち主を移す。束は W4b が読みのある方を選ぶ）
// - 照合の係が当てた時: その下書きの新しい語が、その回の語になる（持ち主を移す）
// - 組み立て直す時（照合・下書きを読む・言葉を足す）: ほかの下書きが持ち主のつながる言葉の new は、その回の語を termId で指す形にする
//   （一行はこの言葉の一行のまま。followRunTerms）。辞書に入った後の語は辞書の語として指す
// 誤りの文は欄の道（入力の道）だけで、値を引かない。コネクタが作る欄（articles・trigger の記録・sources・aliases）の誤りの文は、決まった文に
// 替える（safeProblems。記事への道しるべの件数・題の字数も出さない）。作り手の印（interest の maker）は道具の答えにも誤りの文にも出さない
// （作り直しの設計の 1.5 の 6・18・5.3）。
import {
  assembleWord,
  type MakerNames,
  type SourceMaterial,
  type TriggerCandidate,
  type WordAssembleResult,
} from '../../../src/domain/assemble'
import { stableStringify } from '../../../src/domain/equal'
import { parseEditionId, termIdOf } from '../../../src/domain/ids'
import type { DraftPatch, PatchWhy, WordDraftInput } from '../../../src/domain/input'
import { addDaysToDate, RETENTION_DAYS } from '../../../src/domain/jst'
import { isKnownTerm } from '../../../src/domain/known'
import { RECORD_LIMITS, WORD_NORMS } from '../../../src/domain/limits'
import { outletEntryOf, type OutletDirectory } from '../../../src/domain/outlets'
import { applyPatches, type PatchResult } from '../../../src/domain/patch'
import { applyPack } from '../../../src/domain/terms'
import { PERSON_STAGE_VALUES, type PersonStage, type TermEntry, type TopicCheck } from '../../../src/domain/types'
import type { Problem } from '../../../src/domain/validate'
import { envOf } from '../fetch/article'
import type { SourceConfig } from '../fetch/sources'
import type { ToolCallContext, VaultCore } from './core'
import { ConnectorError } from './errors'
import { copySuspects, type CopySuspect } from './numbersCheck'
import { CANDIDATE_KINDS, type DraftRow, type MaterialRow, type MirrorStore, type PersonMark, type RunRow } from './store'
import { hasMark, stripMarks } from './tools/common'
import { materialForRef } from './tools/fetch'

/** 1つの回に置ける下書きの数（置き換えは数えない。5語＋予備2語＋置き直しの余り1。作り直しの設計の 4.5） */
export const DRAFTS_PER_RUN = 8
/** 1つの下書きに照合を当てられる回数（断られた分も数える） */
export const CHECKS_PER_DRAFT = 5
/** 置いてから照合済みになるまでがこれより短い下書きは「確かめが早すぎる」 */
export const EARLY_CHECK_MS = 2 * 60_000
/** 照合で外す訳の字数 */
export const REJECT_REASON_MAX = 200

/**
 * 人の言葉を許す今の段（data の段。〔問F〕の A。辞典が開くまでは 'notice'（1段目）。辞典を開ける塊（W5d）で 'wiki' に替え、〔問F〕が C に
 * なれば 'off'）。checkWord・checkRecord に渡す値は PERSON_STAGE_VALUES の値だけ（知らない値は validate が 'off' として人を全部断る）
 */
export const PERSON_STAGE: PersonStage = WORD_NORMS.personStage

/** 段ごとに、人の言葉の裏付けとして使える人の印（作り直しの設計の 4.4） */
export const PERSON_MARKS_BY_STAGE: Readonly<Record<PersonStage, readonly PersonMark[]>> = {
  off: [],
  notice: ['notice-name'],
  wiki: ['notice-name', 'wiki-category', 'wikidata-human'],
}

/** 状態の言葉 */
export const DRAFT_STATUS_TEXTS = { pending: '照合待ち', verified: '照合済み', rejected: '照合で外した' } as const

/** 入力の欄（WordDraftInput の欄。これより多い欄・足りない欄は断る） */
export const WORD_INPUT_KEYS = [
  'rank',
  'kind',
  'subject',
  'field',
  'word',
  'reading',
  'asOf',
  'oneLine',
  'what',
  'why',
  'now',
  'view',
  'related',
  'trigger',
  'backing',
  'basis',
  'aiIsParty',
  'searchExtra',
] as const satisfies readonly (keyof WordDraftInput)[]
/** WORD_INPUT_KEYS が WordDraftInput の欄を全部持つ（欄を足した時に、ここで型チェックが落ちる） */
export type InputKeysComplete = Exclude<keyof WordDraftInput, (typeof WORD_INPUT_KEYS)[number]> extends never ? true : never
const inputKeysComplete: InputKeysComplete = true
void inputKeysComplete

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

// ---------- id ----------

const pad2 = (n: number) => String(n).padStart(2, '0')

/** 下書きの id（'d:01' から。回ごとに置いた順） */
export const draftIdOf = (seq: number): string => `d:${pad2(seq)}`

/** 下書きの指し方を読む（'d:01'・'d:1'・大文字も。形が違えば null） */
export function parseDraftRef(v: unknown): string | null {
  const m = typeof v === 'string' ? /^d:(\d{1,2})$/i.exec(v.trim()) : null
  return m && Number(m[1]) >= 1 ? draftIdOf(Number(m[1])) : null
}

/** 回の下書きを引く（無ければ draft_unknown） */
export function requireDraft(store: MirrorStore, run: RunRow, ref: unknown): DraftRow {
  const id = parseDraftRef(ref)
  const row = id ? store.draft(run.runId, id) : null
  if (!row)
    throw new ConnectorError(
      'draft_unknown',
      `この回に下書き「${typeof ref === 'string' ? stripMarks(ref).slice(0, 20) : ''}」はありません（topic_list_drafts で id を確かめてください）。`,
    )
  return row
}

export const inputOf = (row: DraftRow): WordDraftInput => JSON.parse(row.input) as WordDraftInput

// ---------- 締め切り ----------

/** 照合の打ち切りの後か（置く・照合は断る） */
export function pastVerifyBy(run: RunRow, now: number): boolean {
  return run.checkerMs !== null && now >= run.checkerMs
}

/** 書く係の締め切りの後か（置くが知らせる） */
export function pastWriteBy(run: RunRow, now: number): boolean {
  return run.writerMs !== null && now >= run.writerMs
}

const DEADLINE_REFUSAL =
  '照合の打ち切りを過ぎました（何も置いていません）。照合の済んだ下書きで版を出すか（topic_add_words → topic_add_edition）、作れなかった印を足してください（topic_add_edition_fail）。'

const AI_AS_OF_REFUSAL =
  'この回は AI の知識の時点（aiAsOf）を渡さずに始めたので、下書きを置けません（何も置いていません）。まとめ役が topic_begin_run を aiAsOf（YYYY-MM）つきで始め直してください。'

// ---------- 資料の控え・候補の控え ----------

/** 控えの出どころの社（出どころの data の outlet。無ければ null） */
const outletOfSource = (sourceId: string, sources: readonly SourceConfig[]): string | null =>
  sources.find((s) => s.id === sourceId)?.outlet ?? null

/** 控えを組み立ての形に（この回で読んだか・本文の字数・社・取った時刻・本文。裏付けにできるかは assembleWord が決める） */
export function sourceMaterialOf(m: MaterialRow, sources: readonly SourceConfig[]): SourceMaterial {
  return {
    url: m.url,
    title: m.title,
    published: m.published,
    publishedNote: m.publishedNote,
    bodyChars: m.bodyChars,
    read: m.readAt !== null,
    author: m.author,
    via: m.via,
    outlet: outletOfSource(m.source, sources),
    fetchedAt: m.fetched,
    body: m.body,
  }
}

/** 控えの ref で、この回の控えを引く（候補の c0012 か URL。無ければ null） */
export function materialRowOf(core: VaultCore, run: RunRow, ref: unknown): MaterialRow | null {
  const r = typeof ref === 'string' ? ref.trim() : ''
  return r ? materialForRef(core.store, run.runId, r, envOf(core).sources) : null
}

/** 下書きの裏付けの控え（backing の順。index は入力の番号。引けない ref は飛ばす） */
export function draftMaterials(
  core: VaultCore,
  run: RunRow,
  input: WordDraftInput,
): { index: number; ref: string; m: MaterialRow }[] {
  const out: { index: number; ref: string; m: MaterialRow }[] = []
  ;(Array.isArray(input.backing) ? input.backing : []).forEach((ref, index) => {
    const m = materialRowOf(core, run, ref)
    if (m && typeof ref === 'string') out.push({ index, ref: ref.trim(), m })
  })
  return out
}

/**
 * 候補の控え（c…）を、拾ったきっかけの元の形にする（作り直しの設計の 4.2 の candidates・guide_links）。信号（kind 'signal'。急上昇の語）は
 * 語・時刻（extra の pubDate か、一覧の時刻）・急上昇の一覧のページ・道しるべ（store.guideLinks。入れる時に切る・落とすを済ませた物。道具の
 * 答え・誤りの文・ログには出さない）、発表（'notice'・気象庁の 'jma'）は社・題・掲載日時・URL・本文（利害の印の照らし合わせにだけ使う）。
 * 知らない kind（表は知らない値をそのまま返す）・社の分からない行は形の読めない控え（assembleWord が trigger-broken で断る）
 */
export function triggerCandidateOf(core: VaultCore, run: RunRow, ref: string): TriggerCandidate | null {
  const row = core.store.candidate(run.runId, ref.trim())
  if (!row) return null
  const kind: unknown = row.kind ?? 'notice'
  const extra = isObj(row.extra) ? row.extra : {}
  if (kind === 'signal')
    return {
      kind: 'trends',
      term: row.title,
      at: typeof extra.pubDate === 'string' ? extra.pubDate : row.atMs,
      url: row.url,
      articles: core.store.guideLinks(run.runId, row.cid),
    }
  const outlet = outletOfSource(row.source, envOf(core).sources)
  if (!(CANDIDATE_KINDS as readonly unknown[]).includes(kind) || outlet === null)
    return { kind: 'broken' } as unknown as TriggerCandidate
  return {
    kind: 'notice',
    outlet,
    title: row.title,
    published: row.published,
    url: row.url,
    body: core.store.material(run.runId, row.url)?.body ?? null,
  }
}

/** 作り手の名前の照らし合わせの一覧（出どころの data。W5a が FetchEnv に makers を足す。無い間は maker の印を付けない） */
function makersOf(core: VaultCore): MakerNames | undefined {
  const m = (envOf(core) as unknown as { makers?: MakerNames }).makers
  return m && Array.isArray(m.companies) ? m : undefined
}

// ---------- 届けた（term_words。W4b が表と store のメソッドを作った） ----------

/**
 * 「届けた」の表（term_words。作り直しの設計の 4.2: term_id・edition_id・date・kind・field・subject。辞書の束が写しに入った時（版を足せた時）
 * だけ書く）を store のメソッドで読む。表が読めない時は undefined（読めない）を返し、「届けていない」「0人」として扱わない。どれも断る側に
 * 倒す: 前に届けた日・届けた種類が読めない時は組み立てない（delivered-unknown）、人の週の数が数えられない時は人を断る（person-week）
 */
function readDelivered<T>(read: () => T): T | undefined {
  try {
    return read()
  } catch {
    return undefined
  }
}

/**
 * その版より前の版で、その語を見出しとして届けたいちばん新しい日（無ければ null。表が読めない時は undefined）。before は版の id
 * （同じ日の 12:00版も前に入る。日付で比べると、同じ日の 20:00版で 12:00版の語を前に届けたと見なせない）か日付
 */
export function prevDateOf(store: MirrorStore, termId: string, before: string): string | null | undefined {
  return readDelivered(() => store.lastDelivered(termId, before)?.date ?? null)
}

/** from〜to（どちらも含む。'YYYY-MM-DD'）に届けた、芸能・スポーツの人（subject person・field culture）の数（表が読めない時は null） */
export function deliveredCulturePeople(store: MirrorStore, from: string, to: string): number | null {
  return readDelivered(() => store.deliveredCulturePeople(from, to)) ?? null
}

// ---------- 人の守り（〔問F〕） ----------

/** 名前を比べる形（NFKC・空白を除く・小文字） */
const nameForm = (s: string) =>
  s
    .normalize('NFKC')
    .replace(/[\s　]+/g, '')
    .toLowerCase()

/** 見出しの語（人の名前）が文に出ているか（2字以上の名前だけ。1字では印にしない） */
export function nameAppears(text: string, word: string): boolean {
  const w = nameForm(word)
  return Array.from(w).length >= 2 && nameForm(text).includes(w)
}

/**
 * 控えの人の印（見出しの語で決める）: 控えを読んだ時に付けた辞典の印（wiki-category・wikidata-human）は、見出しの語が題か本文に出ている時。
 * notice-name は、府省・庁の発表の控え（出どころの社が、社の一覧で府省・庁の印 gov を持つ）で、見出しの語が本文に出ている時。出典の書き方の
 * 形（site など）は府省でない社も使うので、形では決めない。表の person_mark の notice-name も使わない（社の一覧の gov だけで府省と決める）
 */
export function personMarkOf(
  m: Pick<MaterialRow, 'source' | 'title' | 'body' | 'personMark'>,
  headWord: string | null,
  sources: readonly SourceConfig[],
  dir: OutletDirectory,
): PersonMark | null {
  if (!headWord) return null
  if (m.personMark === 'wiki-category' || m.personMark === 'wikidata-human')
    return nameAppears(`${m.title}\n${m.body}`, headWord) ? m.personMark : null
  const outlet = outletOfSource(m.source, sources)
  const gov = outlet !== null && outletEntryOf(outlet, dir)?.gov === true
  return gov && nameAppears(m.body, headWord) ? 'notice-name' : null
}

/** 人の守りの確かめに渡す物（組み立てとは別に、控え・この回・届けた表から集める） */
export interface PersonCheck {
  input: Pick<WordDraftInput, 'subject' | 'kind' | 'field' | 'basis'>
  /** 人の言葉を許す段 */
  stage: PersonStage
  /** きっかけの種類（候補の控えから。解けない時は null） */
  triggerKind: 'trends' | 'notice' | 'staple' | null
  /** backing の控えの人の印（backing の順。引けない控えは null） */
  backingMarks: readonly (PersonMark | null)[]
  /** basis.what.refs が指す backing の控えの人の印（backing に無い控えは null） */
  whatRefMarks: readonly (PersonMark | null)[]
  /** この回のほかの下書き（外した物・この下書きを除く）の人の言葉の数と、そのうち芸能・スポーツの人の数 */
  otherPeople: number
  otherCulturePeople: number
  /** 版の日付までの7日に届けた芸能・スポーツの人の数（数えられない時は null） */
  deliveredCulture: number | null
}

/**
 * 人の言葉の断る物（作り直しの設計の 4.4。段で許されない時・芸能・スポーツの人を1段目で断る所と、basis.what.by が ai の所は validate の
 * checkWord も断る）。誤りの文は欄の道と決まった文だけ（名前・控えの題を引かない）
 */
export function personProblems(p: PersonCheck): Problem[] {
  if (p.input.subject !== 'person' || p.stage === 'off') return []
  const out: Problem[] = []
  const err = (path: string, code: string, message: string) => out.push({ path, code, message })
  const allowed = PERSON_MARKS_BY_STAGE[isPersonStage(p.stage) ? p.stage : 'off']
  const usable = (m: PersonMark | null) => m !== null && allowed.includes(m)
  if (p.input.kind === 'staple' || p.triggerKind === 'staple')
    err('subject', 'person-staple', '定番の言葉では人を取り上げません（人は、いま話題の言葉で、確かめる控えがある時だけ）')
  if (p.otherPeople >= WORD_NORMS.personPerEdition)
    err(
      'subject',
      'person-run',
      `人の言葉は1つの回に${WORD_NORMS.personPerEdition}人までです（この回のほかの下書きに人の言葉があります）`,
    )
  // 芸能・スポーツの人は2段目（wiki）からだけ（1段目は validate の checkWord が断る）。週の数は2段目で数える
  if (p.input.field === 'culture' && p.stage === 'wiki') {
    if (p.deliveredCulture === null)
      err(
        'subject',
        'person-week',
        '芸能・スポーツの人（field が culture）の週の数を数えられません（届けた語の表が読めません）。いまは取り上げません',
      )
    else if (p.deliveredCulture + p.otherCulturePeople >= WORD_NORMS.personPerWeek)
      err(
        'subject',
        'person-week',
        `芸能・スポーツの人（field が culture）は週に${WORD_NORMS.personPerWeek}人までです（この7日の分が上限に届いています）`,
      )
  }
  const marked = p.backingMarks.some(usable)
  if (!marked)
    err(
      'backing',
      'person-mark',
      p.stage === 'notice'
        ? '人の言葉は、府省・庁の発表で見出しの語（名前）が本文に出ている控えを backing に入れてください（印の無い控えだけの人は取り上げません）'
        : '人の言葉は、人の印のある控え（府省・庁の発表で名前が本文に出ている控えか、辞典で人と読める控え）を backing に入れてください',
    )
  const by = isObj(p.input.basis) && isObj(p.input.basis.what) ? p.input.basis.what.by : undefined
  if (by === 'ai')
    err('basis.what.by', 'person-ai', '人の言葉の「どういうもの？」は資料で確かめた所だけで書いてください（by を ai にしない）')
  else if (by === 'mixed')
    err(
      'basis.what.by',
      'person-mixed',
      '人の言葉の「どういうもの？」は資料で確かめた所だけで書いてください（確かめていない経歴は書かず、by を sources にする）',
    )
  if (by !== 'ai' && !p.whatRefMarks.some(usable))
    err('basis.what.refs', 'person-what', '人の言葉の「どういうもの？」の refs に、人の印のある控えを入れてください')
  // 急上昇の語だけを元に人を選ばない（府省の発表で名前・役目・なぜ今を確かめた控えが要る。印の無い時は person-mark で足りる）
  if (p.triggerKind === 'trends' && marked && !p.backingMarks.includes('notice-name'))
    err(
      'trigger',
      'person-trends',
      '急上昇の語だけを元に人は取り上げません（府省・庁の発表で名前・役目・なぜ今を確かめた控えを backing に入れてください）',
    )
  return out
}

const isPersonStage = (v: unknown): v is PersonStage => (PERSON_STAGE_VALUES as readonly unknown[]).includes(v)

// ---------- 同じ回の語（run_terms） ----------

export interface RunTerm {
  entry: TermEntry
  /** 持ち主の下書き */
  draft: string
}

/** 回の語（termId → 語と持ち主） */
export function runTermMap(store: MirrorStore, runId: string): Map<string, RunTerm> {
  return new Map(store.runTerms(runId).map((r) => [r.entry.termId, r]))
}

const sameEntry = (a: TermEntry, b: TermEntry): boolean =>
  stableStringify({ ...a, retired: a.retired === true }) === stableStringify({ ...b, retired: b.retired === true })

/** new の key の termId（形が違えば null） */
const newKeyId = (v: unknown): string | null =>
  isObj(v) && isObj(v.new) && typeof v.new.key === 'string' && v.new.key.trim() ? termIdOf(v.new.key) : null

/** 見出しの語の termId（new は key から。形が違えば null） */
export function headTermIdOf(input: WordDraftInput): string | null {
  const w = input.word as unknown
  if (isObj(w) && typeof w.termId === 'string' && w.termId.trim()) return w.termId.trim()
  return newKeyId(w)
}

/** 入力が辞書に足しうる語の termId（見出しの語と、つながる言葉の new） */
export function ownTermIds(input: WordDraftInput): Set<string> {
  const out = new Set<string>()
  const head = headTermIdOf(input)
  if (head) out.add(head)
  for (const r of Array.isArray(input.related) ? input.related : []) {
    const t = newKeyId(r)
    if (t) out.add(t)
  }
  return out
}

/** 入力が使う語の termId（見出し・つながる言葉・定番の元の語） */
function usedTermIds(input: WordDraftInput): Set<string> {
  const out = ownTermIds(input)
  for (const r of Array.isArray(input.related) ? input.related : []) {
    const x = r as unknown
    if (isObj(x) && typeof x.termId === 'string') out.add(x.termId.trim())
  }
  const t = input.trigger as unknown
  if (isObj(t) && typeof t.from === 'string') out.add(t.from.trim())
  return out
}

/**
 * 組み立て直す前に、同じ回の語と辞書に合わせる（照合・読む・足す時）: 見出しの new は、辞書に入った語なら termId で指す。つながる言葉の new
 * は、辞書に入った語か、ほかの下書きが持ち主の語なら termId で指す（一行はこの言葉の一行のまま。その回の語の説明を使う）
 */
export function followRunTerms(
  input: WordDraftInput,
  draftId: string,
  runTerms: ReadonlyMap<string, RunTerm>,
  committed: (termId: string) => TermEntry | null,
): WordDraftInput {
  let changed = false
  let word = input.word
  const head = newKeyId(word)
  if (head && committed(head)) {
    word = { termId: head }
    changed = true
  }
  const related = Array.isArray(input.related)
    ? input.related.map((r) => {
        const t = newKeyId(r)
        if (!t || !('new' in r)) return r
        const owner = runTerms.get(t)
        if (!committed(t) && !(owner && owner.draft !== draftId)) return r
        changed = true
        return { termId: t, line: r.new.line }
      })
    : input.related
  return changed ? { ...input, word, related } : input
}

/**
 * 回の語の持ち主を決め直す（置いた・照合を当てた・外した後）: entries をこの下書きの語にする（overwrite = false なら、ほかの下書きが持ち主の
 * 語はそのまま。ただし、つながる言葉として足しただけの語（読みの無い語）を見出しにした時は、見出しの方を持ち主にする）。この下書きが持ち主で
 * entries に無い語は、ほかの下書き（外した物を除く）が使っていなければ消す
 */
export function claimRunTerms(
  store: MirrorStore,
  runId: string,
  draftId: string,
  entries: readonly TermEntry[],
  overwrite: boolean,
): void {
  const map = runTermMap(store, runId)
  const keep = new Set<string>()
  for (const e of entries) {
    keep.add(e.termId)
    const cur = map.get(e.termId)
    const headOverRelated = cur !== undefined && cur.entry.reading === undefined && e.reading !== undefined
    if (cur && cur.draft !== draftId && !overwrite && !headOverRelated) continue
    if (cur && cur.draft === draftId && sameEntry(cur.entry, e)) continue
    store.putRunTerm(runId, e, draftId)
  }
  const others = store.drafts(runId).filter((d) => d.draftId !== draftId && d.status !== 'rejected')
  for (const [t, r] of map) {
    if (r.draft !== draftId || keep.has(t)) continue
    const used = others.some((d) => usedTermIds(inputOf(d)).has(t))
    if (!used) store.deleteRunTerm(runId, t)
  }
}

// ---------- 誤りの文（値を引かない） ----------

/** コネクタが作る欄（記事への道しるべ・きっかけの記録・説明の裏付け・別名・探す語）の道を引く確かめの文 */
const CONNECTOR_FIELD_RE = /articles|sources\[|aliases\[|trigger\.(?:term|url|title|outlet|at|geo)|searchQuery/

/**
 * 組み立ての誤りの文から、コネクタが作る欄の値の手がかり（道しるべの番号・字数など）を除く: その欄の確かめの文は、入力の道ごとの決まった文に
 * 替える（書く係には直せない欄なので、どの控え・候補が使えないかだけを返す）。同じ文は1つにする
 */
export function safeProblems(problems: readonly Problem[]): Problem[] {
  const out: Problem[] = []
  for (const p of problems) {
    let message = p.message
    if (CONNECTOR_FIELD_RE.test(message)) {
      if (p.path === 'trigger' || p.path.startsWith('trigger.'))
        message = '候補の控えから作るきっかけ・記事への道しるべが、記録の決まりに合いません（この候補はきっかけにできません）'
      else if (/^backing(?:\.\d+)?$/.test(p.path))
        message = '控えから作る説明の裏付けが、記録の決まりに合いません（この控えは裏付けにできません）'
      else if (p.path === 'searchExtra') message = '探す語が、記録の決まりに合いません（searchExtra を短くしてください）'
      else message = '辞書から写す語の形が、記録の決まりに合いません（辞書の語を確かめてください）'
    }
    if (!out.some((x) => x.path === p.path && x.code === p.code && x.message === message)) out.push({ ...p, message })
  }
  return out
}

// ---------- 組み立て ----------

/**
 * 前に届けた語の誤りの文（validate の prevDate の決まり。同じ日の前の版で届けた語・定番での書き直し・30日の内の いま話題 の書き直しの、
 * どれでも同じ文。書く係は prevDate を書かないので、欄の名前を引かずに、することを返す）
 */
export const PREV_DATE_TEXT = `前に見出しとして届けた語です（定番の言葉としては書き直しません。いま話題としては、前に届けた日から${RETENTION_DAYS}日あけた時だけ書き直します。同じ日の前の版で届けた語も届けた語です）。ほかの語を選んでください（信号に出ていれば、コネクタが版の「また話題に」の行にします）`

/** 定番で届けた語の書き直しの誤りの文（〔問I〕の A） */
export const STAPLE_AGAIN_TEXT =
  '前に定番として届けた語です（書き直さず、信号に出ていればコネクタが版の「また話題に」の行にします）'

/** いまの説明で「知ってる」の語を見出しにした時の誤りの文（作り直しの設計の 2.8。語は topic_lookup_terms で「知ってる」と出る語） */
export const KNOWN_HEAD_TEXT =
  'いまの説明で「知ってる」の語は見出しにしません（topic_lookup_terms で「知ってる」と出る語です。ほかの語を選んでください）'

/** 届けた語の表が読めない時の誤りの文 */
export const DELIVERED_UNKNOWN_TEXT =
  '前に届けた語の表が読めないので、いまは組み立てられません（前に届けた日を決められません。少し後でもう一度）'

export interface DraftBuild {
  /** 組み立てに使った入力（同じ回の語に合わせた後） */
  input: WordDraftInput
  /**
   * 組み立ての結果（errors には人の守り・同じ見出しの語・写しの疑いも入れ、誤りの文はコネクタが作る欄の値の手がかりを除いた物。word の
   * interest（maker）・articles は道具の答え・誤りの文に出さない）
   */
  result: WordAssembleResult
  /** 同じ回のほかの下書きの語（組み立てに重ねた物） */
  runEntries: TermEntry[]
  /** 辞書の今の形に同じ回の語を重ねた部分の辞書（表示・照合の語を引く） */
  effective: Map<string, TermEntry>
  /** 写しの疑い（W5d から。辞典の控えが無い間は空） */
  copies: CopySuspect[]
}

export interface BuildOptions {
  now: number
  /** 同じ回の語に合わせる（照合・読む・足す時。置く時は合わせない: ほかの下書きと違う説明は断る） */
  follow: boolean
  /** 照合で持ち主を移す語（ほかの下書きの語を重ねない） */
  takeover?: ReadonlySet<string>
  check?: TopicCheck | null
  /** 足す時の順位 */
  rank?: number
  /** 記録の model（書いた係） */
  model: string
  /** 写しの疑いを断るか（置き直し・照合・足す時は 'refuse'。初めて置く時は 'warn' で知らせる）。既定 'refuse' */
  copy?: 'warn' | 'refuse'
  /** 人の言葉を許す段（既定 PERSON_STAGE。PERSON_STAGE_VALUES の値だけ） */
  personStage?: PersonStage
}

/** 見出しの語の表記（組み立てた記録か、入力と辞書から。解けなければ null） */
function headWordOf(input: WordDraftInput, effective: ReadonlyMap<string, TermEntry>, built: string | null): string | null {
  if (built) return built
  const w = input.word as unknown
  if (isObj(w) && isObj(w.new) && typeof w.new.term === 'string') return w.new.term
  const t = headTermIdOf(input)
  return t ? (effective.get(t)?.term ?? null) : null
}

/** 下書きの入力を組み立てる（記録の形と、断る物・知らせる物） */
export function buildDraft(core: VaultCore, run: RunRow, draftId: string, input: WordDraftInput, opts: BuildOptions): DraftBuild {
  const store = core.store
  const runTerms = runTermMap(store, run.runId)
  const committed = (t: string) => core.dictionary.get(t)
  const followed = opts.follow ? followRunTerms(input, draftId, runTerms, committed) : input
  // 重ねない語: この入力が足しうる自分の語（前の説明と取り合わないように）と、照合で持ち主を移す語
  const own = ownTermIds(followed)
  const runEntries = [...runTerms.values()]
    .filter((r) => !(r.draft === draftId && own.has(r.entry.termId)) && !opts.takeover?.has(r.entry.termId))
    .map((r) => r.entry)
  const dict = core.dictionary.forInput(followed, runEntries)
  const effective = applyPack(dict, runEntries)
  const used = opts.rank !== undefined ? { ...followed, rank: opts.rank } : followed
  const sources = envOf(core).sources
  const stage = opts.personStage ?? PERSON_STAGE
  const editionDate = parseEditionId(run.editionId)?.date ?? null
  // 届けた語の表が読めなかったか（前に届けた日・届けた種類。読めない時は組み立てない）
  let deliveredUnread = false
  const prevDate = (termId: string): string | null => {
    if (!run.editionId || !editionDate) return null
    const d = prevDateOf(store, termId, run.editionId)
    if (d === undefined) deliveredUnread = true
    return d ?? null
  }
  const raw = assembleWord(used, {
    editionId: run.editionId ?? '',
    runId: run.runId,
    model: opts.model,
    createdAt: opts.now,
    aiAsOf: run.aiAsOf ?? '',
    check: opts.check ?? null,
    dict,
    runEntries,
    material: (ref) => {
      const m = materialForRef(store, run.runId, ref, sources)
      return m ? sourceMaterialOf(m, sources) : null
    },
    candidate: (ref) => triggerCandidateOf(core, run, ref),
    prevDate,
    makers: makersOf(core),
    outlets: core.outlets,
    personStage: stage,
  })
  const errors = [...raw.errors]
  const warnings = [...raw.warnings]

  // 前に届けた語の誤り（validate の prevDate の決まり。組み立てで欄の道は word になる）は、欄の名前を引かない決まった文にする（同じ日の
  // 12:00版の語を 20:00版で書き直す時も、定番の繰り返しも、書く係には直せない欄の名前だけが出て、何をすればよいか分からないため）
  for (let i = 0; i < errors.length; i++)
    if (errors[i].path === 'word' && errors[i].message.includes('prevDate')) errors[i] = { ...errors[i], message: PREV_DATE_TEXT }

  // 同じ回に同じ見出しの語（外した下書きは除く）
  const others = store.drafts(run.runId).filter((d) => d.draftId !== draftId && d.status !== 'rejected')
  const head = headTermIdOf(used)
  const dup = head ? others.find((d) => headTermIdOf(inputOf(d)) === head) : undefined
  if (dup)
    errors.push({
      path: 'word',
      code: 'word-dup',
      message: `同じ回に同じ見出しの語の下書きがもうあります（${dup.draftId}。1つの版に同じ語は1つだけ）`,
    })

  // いまの説明で「知ってる」の語は見出しにしない（作り直しの設計の 2.8。辞書の今の説明の時点で比べる。信号・掘り下げの候補と同じ決まり）
  const headEntry = head ? core.dictionary.get(head) : null
  if (head && headEntry && isKnownTerm(core.mirror.get('knownTerms', head), headEntry.asOf ?? null))
    errors.push({ path: 'word', code: 'known', message: KNOWN_HEAD_TEXT })

  // 定番で届けた語は、30日より前でも、いま話題としても書き直さない（〔問I〕の A。前に届けた時の種類は記録に無いので、届けた語の表で見る。
  // 置く・照合・足すのどこでも同じに断る）
  const kinds = head && run.editionId ? readDelivered(() => core.dictionary.deliveredKinds(head, run.editionId!)) : new Set()
  if (kinds === undefined) deliveredUnread = true
  else if (kinds.has('staple')) errors.push({ path: 'word', code: 'staple-again', message: STAPLE_AGAIN_TEXT })
  if (deliveredUnread) errors.push({ path: 'word', code: 'delivered-unknown', message: DELIVERED_UNKNOWN_TEXT })

  // 人の守り（〔問F〕）
  if (used.subject === 'person') {
    const word = headWordOf(used, effective, raw.word?.word ?? null)
    const markOf = (m: MaterialRow | null) => (m ? personMarkOf(m, word, sources, core.outlets) : null)
    const backing = (Array.isArray(used.backing) ? used.backing : []).map((ref) => materialRowOf(core, run, ref))
    const backingUrls = new Set(backing.filter((m): m is MaterialRow => m !== null).map((m) => m.url))
    const whatRefs =
      isObj(used.basis) && isObj(used.basis.what) && Array.isArray(used.basis.what.refs) ? used.basis.what.refs : []
    const t = used.trigger as unknown
    const cand = typeof t === 'string' && t.trim() ? triggerCandidateOf(core, run, t) : null
    const people = others.map((d) => inputOf(d)).filter((x) => x.subject === 'person')
    const problems = personProblems({
      input: used,
      stage,
      triggerKind: isObj(t) ? 'staple' : cand?.kind === 'trends' || cand?.kind === 'notice' ? cand.kind : null,
      backingMarks: backing.map(markOf),
      whatRefMarks: whatRefs.map((ref) => {
        const m = materialRowOf(core, run, ref)
        return m && backingUrls.has(m.url) ? markOf(m) : null
      }),
      otherPeople: people.length,
      otherCulturePeople: people.filter((x) => x.field === 'culture').length,
      deliveredCulture: editionDate ? deliveredCulturePeople(store, addDaysToDate(editionDate, -6), editionDate) : null,
    })
    // validate の checkWord がもう断った欄（basis.what.by を ai にした人）は重ねない
    for (const p of problems) if (!(p.code === 'person-ai' && errors.some((e) => e.path === p.path))) errors.push(p)
  }

  // 写しの疑い（作り直しの設計の 4.4 の copy。中身は W5d。辞典（CC BY-SA）の控えが無い間は何もしない）
  const wikiTexts = draftMaterials(core, run, used)
    .filter(({ m }) => {
      const outlet = outletOfSource(m.source, sources)
      return outlet !== null && outletEntryOf(outlet, core.outlets)?.credit?.form === 'cc-by-sa'
    })
    .map(({ m }) => m.body)
  const copies = copySuspects(used, wikiTexts)
  for (const c of copies) {
    const p = {
      path: c.path,
      code: 'copy',
      message: '辞典の控えと同じ字の並びが続いています（写さずに、自分の言葉で書き直してください）',
    }
    if ((opts.copy ?? 'refuse') === 'refuse') errors.push(p)
    else warnings.push(p)
  }

  const result: WordAssembleResult = {
    word: errors.length ? null : raw.word,
    errors: safeProblems(errors),
    warnings: safeProblems(warnings),
    termEntries: raw.termEntries,
  }
  return { input: used, result, runEntries, effective, copies }
}

// ---------- 置く（topic_save_draft） ----------

/** 資料の印の文字列を含む欄の道（入力の全部の文字の欄。欄の名前も） */
export function markedPaths(v: unknown, path = ''): string[] {
  if (typeof v === 'string') return hasMark(v) ? [path || 'word'] : []
  if (Array.isArray(v)) return v.flatMap((x, i) => markedPaths(x, path ? `${path}.${i}` : String(i)))
  if (v && typeof v === 'object')
    return Object.entries(v as Record<string, unknown>).flatMap(([k, x]) =>
      markedPaths(x, path ? `${path}.${k}` : k).concat(hasMark(k) ? [path ? `${path}.${k}` : k] : []),
    )
  return []
}

/** 入力の形に無い欄・足りない欄（頭の欄だけ。中の形は組み立てと checkWord が欄の道つきで断る） */
export function shapeProblems(v: Obj): Problem[] {
  const out: Problem[] = []
  const known = new Set<string>(WORD_INPUT_KEYS)
  for (const k of Object.keys(v))
    if (!known.has(k))
      out.push({
        path: hasMark(k) ? '(欄の名前)' : k.slice(0, 40),
        code: 'unknown-field',
        message: '入力の形に無い欄です（記録のきっかけ・道しるべ・裏付け・利害の印・時点はコネクタが作ります）',
      })
  for (const k of WORD_INPUT_KEYS)
    if (!(k in v)) out.push({ path: k, code: 'missing-field', message: 'この欄がありません（入力の形の欄は全部要ります）' })
  return out
}

export type SaveOutcome =
  | { kind: 'refused'; errors: Problem[] }
  | { kind: 'saved' | 'same'; row: DraftRow; build: DraftBuild | null; late: boolean; replaced: boolean }

/** 回の数え（知らせる物の数など）を n にそろえる */
function setRunCount(store: MirrorStore, runId: string, key: string, n: number): void {
  const cur = store.runCount(runId, key)
  if (cur !== n) store.addRunCount(runId, key, n - cur)
}

/** 下書きを置く（断る時は投げるか refused。同じ中身なら same） */
export function saveDraft(
  core: VaultCore,
  ctx: ToolCallContext,
  run: RunRow,
  args: { model: string; word: unknown; replace?: unknown },
  opts: { personStage?: PersonStage } = {},
): SaveOutcome {
  const now = ctx.now
  const store = core.store
  if (pastVerifyBy(run, now)) throw new ConnectorError('draft_deadline', DEADLINE_REFUSAL)
  if (!run.aiAsOf) throw new ConnectorError('invalid', AI_AS_OF_REFUSAL)
  const word = args.word
  if (!isObj(word)) throw new ConnectorError('invalid', 'word に言葉の下書き（言葉の入力の形）を渡してください。')
  const marked = markedPaths(word)
  if (marked.length)
    return {
      kind: 'refused',
      errors: marked.map((path) => ({
        path,
        code: 'mark',
        message: '資料の印の文字列（<<< か >>>）は使えません（この欄を直してください）',
      })),
    }
  const shape = shapeProblems(word)
  if (shape.length) return { kind: 'refused', errors: shape }
  const input = word as unknown as WordDraftInput
  const late = pastWriteBy(run, now)
  const target = args.replace !== undefined ? requireDraft(store, run, args.replace) : null
  if (target && target.status !== 'pending')
    throw new ConnectorError(
      'draft_state',
      `${target.draftId} は${DRAFT_STATUS_TEXTS[target.status]}です。照合の後の下書きは置き換えられません（新しい下書きとして置いてください）。`,
    )
  // 同じ中身の送り直しは同じ下書き（照合で外した物は除く）
  const key = stableStringify(input)
  const drafts = store.drafts(run.runId)
  const same = (target ? [target] : drafts).find((d) => d.status !== 'rejected' && stableStringify(inputOf(d)) === key)
  if (same) return { kind: 'same', row: same, build: null, late, replaced: false }
  if (!target && drafts.length >= DRAFTS_PER_RUN)
    throw new ConnectorError(
      'draft_limit',
      `1つの回に置ける下書きは${DRAFTS_PER_RUN}本までです（置き換えは replace で。数えません）。照合の済んだ下書きで版を作ってください。`,
    )
  const draftId = target?.draftId ?? draftIdOf(drafts.reduce((n, d) => Math.max(n, d.seq), 0) + 1)
  const build = buildDraft(core, run, draftId, input, {
    now,
    follow: false,
    model: args.model,
    copy: target ? 'refuse' : 'warn',
    personStage: opts.personStage,
  })
  if (build.result.errors.length) return { kind: 'refused', errors: build.result.errors }
  const row: DraftRow = {
    runId: run.runId,
    draftId,
    seq: target?.seq ?? Number(draftId.slice(2)),
    rank: typeof input.rank === 'number' ? input.rank : 0,
    model: args.model,
    input: JSON.stringify(input),
    status: 'pending',
    rejectReason: null,
    // created は初めに置いた時刻（表は置き換えで created を替えない）。updated は今の中身を置いた時刻で、照合済みになるまでは置く・置き換える
    // 時だけ進める（読む・断られた照合では進めない）。「確かめが早すぎる」は updated から数える
    created: target?.created ?? now,
    updated: now,
    // 置き換えた下書きは、照合の前にもう一度読む
    readAt: null,
    verifiedAt: null,
    checks: target?.checks ?? 0,
    claims: null,
    fixed: null,
    checkModel: null,
    topicId: null,
  }
  store.transaction(() => {
    store.putDraft(row)
    claimRunTerms(store, run.runId, draftId, build.result.termEntries, false)
    setRunCount(store, run.runId, `warn:${draftId}`, build.result.warnings.length)
  })
  return { kind: 'saved', row, build, late, replaced: target !== null }
}

// ---------- 読む（topic_get_draft） ----------

/** 読んだ時刻を覚える（初めて読んだ時だけ。読む前の照合は断る） */
export function markDraftRead(store: MirrorStore, row: DraftRow, now: number): DraftRow {
  if (row.readAt !== null) return row
  const next = { ...row, readAt: now }
  store.putDraft(next)
  return next
}

// ---------- 照合（topic_check_draft） ----------

export type CheckOutcome =
  | { kind: 'refused'; errors: Problem[] }
  | { kind: 'rejected'; row: DraftRow }
  | {
      kind: 'verified'
      row: DraftRow
      build: DraftBuild
      patch: PatchResult
      /** 置いてから2分未満で照合済みになった */
      early: boolean
    }

/** 照合の結果を当てる */
export function checkDraft(
  core: VaultCore,
  ctx: ToolCallContext,
  run: RunRow,
  args: { draft: unknown; model: string; claims: number; patches: readonly DraftPatch[]; reject?: string },
  opts: { personStage?: PersonStage } = {},
): CheckOutcome {
  const now = ctx.now
  const store = core.store
  if (pastVerifyBy(run, now)) throw new ConnectorError('draft_deadline', DEADLINE_REFUSAL)
  const row = requireDraft(store, run, args.draft)
  if (row.status !== 'pending')
    throw new ConnectorError(
      'draft_state',
      `${row.draftId} は${DRAFT_STATUS_TEXTS[row.status]}です（照合は1つの下書きに1度だけ当てます）。`,
    )
  if (row.readAt === null)
    throw new ConnectorError(
      'draft_unread',
      `先に topic_get_draft で ${row.draftId} を読んでください（読む前の照合は断ります。置き換えた下書きも読み直します）。`,
    )
  if (row.checks >= CHECKS_PER_DRAFT)
    throw new ConnectorError(
      'draft_limit',
      `${row.draftId} の照合は${CHECKS_PER_DRAFT}回までです。直せない時は reject（版に入れない訳）で外してください。`,
    )
  const claims = Math.max(0, Math.min(RECORD_LIMITS.word.checkClaims, Math.floor(args.claims)))
  // 断られた照合も回数に数える（updated は今の中身を置いた時刻のまま。照合済み・外した時に進める）
  const counted: DraftRow = { ...row, checks: row.checks + 1 }
  store.putDraft(counted)

  if (typeof args.reject === 'string' && args.reject.trim()) {
    const reason = Array.from(stripMarks(args.reject.replace(/\s+/g, ' ').trim()))
      .slice(0, REJECT_REASON_MAX)
      .join('')
    const rejected: DraftRow = {
      ...counted,
      status: 'rejected',
      rejectReason: reason,
      claims,
      checkModel: args.model,
      updated: now,
    }
    store.transaction(() => {
      store.putDraft(rejected)
      claimRunTerms(store, run.runId, row.draftId, [], false)
      store.addRunCount(run.runId, 'rejected')
    })
    return { kind: 'rejected', row: rejected }
  }

  const runTerms = runTermMap(store, run.runId)
  const committed = (t: string) => core.dictionary.get(t)
  // 直す所の欄の道は、topic_get_draft が見せた入力（同じ回の語に合わせた後）の道
  const base = followRunTerms(inputOf(row), row.draftId, runTerms, committed)
  const patch = applyPatches(base, args.patches)
  if (!patch.ok) return { kind: 'refused', errors: patch.errors }
  // 直した文にも資料の印の文字列を入れない（置く時と同じ。下書きを読む時に囲いを偽られないように）
  const marked = markedPaths(patch.input)
  if (marked.length)
    return {
      kind: 'refused',
      errors: marked.map((path) => ({ path, code: 'mark', message: '資料の印の文字列（<<< か >>>）は使えません' })),
    }
  if (patch.fixed > claims)
    return {
      kind: 'refused',
      errors: [
        {
          path: 'claims',
          code: 'claims',
          message: `claims（照合した事柄の件数）は、直した数（${patch.fixed}）より少なくできません`,
        },
      ],
    }
  const patched = patch.input
  const takeover = new Set([...ownTermIds(patched)].filter((t) => runTerms.has(t) && runTerms.get(t)!.draft !== row.draftId))
  const check: TopicCheck = { claims, fixed: patch.fixed, model: args.model }
  const build = buildDraft(core, run, row.draftId, patched, {
    now,
    follow: false,
    takeover,
    check,
    model: row.model,
    copy: 'refuse',
    personStage: opts.personStage,
  })
  if (build.result.errors.length) return { kind: 'refused', errors: build.result.errors }
  // 今の中身を置いて（置き換えて）から数える
  const early = now - row.updated < EARLY_CHECK_MS
  const verified: DraftRow = {
    ...counted,
    updated: now,
    input: JSON.stringify(patched),
    status: 'verified',
    claims,
    fixed: patch.fixed,
    checkModel: args.model,
    verifiedAt: now,
  }
  store.transaction(() => {
    store.putDraft(verified)
    claimRunTerms(store, run.runId, row.draftId, build.result.termEntries, true)
    setRunCount(store, run.runId, `warn:${row.draftId}`, build.result.warnings.length)
    for (const [w, n] of Object.entries(patch.why) as [PatchWhy, number][]) store.addRunCount(run.runId, `why:${w}`, n)
    store.addRunCount(run.runId, 'claims', claims)
    store.addRunCount(run.runId, 'fixed', patch.fixed)
    if (early) store.addRunCount(run.runId, 'early')
  })
  return { kind: 'verified', row: verified, build, patch, early }
}

// ---------- 数え ----------

/** 照合済みの数と、数の門（WORD_NORMS.editionGate）まであと何本か */
export function verifiedCount(store: MirrorStore, runId: string): { verified: number; left: number } {
  const verified = store.drafts(runId).filter((d) => d.status === 'verified').length
  return { verified, left: Math.max(0, WORD_NORMS.editionGate - verified) }
}

/** 断る物・知らせる物の行（欄の道と訳） */
export function problemLines(problems: readonly Problem[], max = 40): string[] {
  const lines = problems.slice(0, max).map((p) => `- ${p.path}: ${p.message}`)
  if (problems.length > max) lines.push(`- ほか ${problems.length - max}件`)
  return lines
}
