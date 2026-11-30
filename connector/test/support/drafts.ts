// テスト用（W4a。段階3の B5 の形を言葉の版に）: 言葉の下書き・照合・足す道具の用意。作り物だけを使う（社は作り物の一覧 FAKE_OUTLETS、
// URL は https://example.com/… だけ、人は記号の名字の作り物の人、モデルは fake-writer-model・fake-checker-model）。候補と資料の控えは
// store の表に直に入れる（取りに行かない）。取りに行く中身は、作り物の出どころの data（FAKE_SOURCES）を持ち、候補集めはすぐ終わる物
// （idleFetchWork の歩み）にする。
// - draftInput(n): 断られない言葉の下書き（府省の発表の候補 c000n をきっかけと裏付けに。字数は決まりの範囲の中で、知らせる物も無い）
// - personInput(n): 人の言葉の下書き（府省の発表で名前と役目を確かめた控え c000n。〔問F〕の1段目に合う形）
// - stubSignal: 急上昇の語の候補（W4b が candidates の kind・extra と guide_links を作るまで、store の candidate・guideLinks をこの候補だけ
//   差し替える。道しるべの題・社名・URL は Claude に渡らない物で、見張りの文字列のテストに使う）
import type { NewRelatedTermInput, WordDraftInput } from '../../../src/domain/input'
import type { GuideArticle } from '../../../src/domain/types'
import { FAKE_CHECK_MODEL, FAKE_MODEL } from '../../../src/test/fixtures/fakeEditions'
import { FAKE_CREDIT_OUTLETS, FAKE_OUTLETS } from '../../../src/test/fixtures/fakeOutlets'
import type { VaultCore } from '../../src/vault/core'
import type { FetchWork } from '../../src/vault/runs'
import type { CandidateRow, MaterialRow } from '../../src/vault/store'
import { trendsPageUrl } from '../e2e/fakeSignals'
import { FakeFirebase } from './fakeFirebase'
import { fakeFetchWork, idleFetchWork } from './fakeNews'
import { drainAlarms, pairedCore } from './harness'

export const WRITER = FAKE_MODEL
export const CHECKER = FAKE_CHECK_MODEL
export const H = 'https://example.com'
/** 回に渡す AI の知識の時点（作り物の値） */
export const AI_AS_OF = '2026-05'

/** 日本時間の時刻（2026-11-19） */
export const jst = (h: number, m = 0, day = 19) => Date.UTC(2026, 10, day, h - 9, m, 0)

/** 作り物の出どころの data を持ち、何も取りに行かない中身 */
export function quietFetchWork(): FetchWork {
  const idle = idleFetchWork()
  return {
    ...fakeFetchWork(),
    collectStep: idle.collectStep,
    rulesStep: idle.rulesStep,
    jmaWatchEnabled: idle.jmaWatchEnabled,
    jmaWatchStep: idle.jmaWatchStep,
  }
}

/** 作り物の発表の URL */
export const pressUrl = (n: number) => `${H}/fake-ministry/press/${1000 + n}.html`

/** 作り物の発表の本文（200字を超える。数字と日付を含む） */
export function pressBody(n: number): string {
  return [
    `〇〇市は令和8年11月15日、作り物の新しい橋の長さを320メートルにすると決めた。工事の費用は3万2,000円の作り物の見積もりで、${n}番目の作り物の発表である。`,
    '市は、朝夕の渋滞が2割ほど減る見通しを示した。通行料はまだ決まっていない。市は来年3月までに決めるとしている。',
    '作り物の説明の文が続く。作り物の説明の文が続く。作り物の説明の文が続く。作り物の説明の文が続く。作り物の説明の文が続く。',
    '作り物の説明の文が続く。作り物の説明の文が続く。作り物の説明の文が続く。作り物の説明の文が続く。作り物の説明の文が続く。',
  ].join('\n')
}

/** 作り物の人の発表の本文（府省の発表に、名前と役目が出ている。人の印 notice-name の控え。200字を超える） */
export function personNoticeBody(name: string, role = '〇〇大臣'): string {
  return [`${FAKE_CREDIT_OUTLETS.site}は、${name}氏が${role}に就いたと発表しました。`, pressBody(0)].join('\n')
}

/** 候補の id（c0001 から） */
export const cidOf = (n: number) => `c${String(n).padStart(4, '0')}`

/** 候補と資料の控えを、表に直に入れる（cid は c0001 から。readAt を null にすると「読んでいない」。personMark は表の人の印） */
export function seedMaterial(
  core: VaultCore,
  runId: string,
  n: number,
  over: Partial<MaterialRow> & { readable?: boolean } = {},
): { cid: string; url: string } {
  const cid = cidOf(n)
  const url = over.url ?? pressUrl(n)
  const body = over.body ?? pressBody(n)
  const now = core.now()
  core.store.putCandidates([
    {
      runId,
      cid,
      source: over.source ?? 'fake-html',
      url,
      title: over.title ?? `作り物の発表${n}`,
      published: '令和8年11月15日',
      atMs: now - 3_600_000,
      tags: [],
      readable: over.readable ?? true,
    },
  ])
  core.store.putMaterial({
    runId,
    url,
    source: over.source ?? 'fake-html',
    title: over.title ?? `作り物の発表${n}`,
    published: over.published ?? '2026-11-15T10:00:00+09:00',
    publishedNote: null,
    author: over.author ?? null,
    via: null,
    body,
    bodyChars: over.bodyChars ?? Array.from(body).length,
    cut: false,
    fetched: now,
    readAt: over.readAt === undefined ? now : over.readAt,
    ...(over.personMark !== undefined ? { personMark: over.personMark } : {}),
  })
  return { cid, url }
}

/** 急上昇の一覧のページの作り物の URL（作り物の急上昇の社 ▽▽トレンド のホスト。test/e2e/fakeSignals.ts と同じ物） */
export { trendsPageUrl }

/**
 * 急上昇の語の候補を差し替えで作る（W4b が candidates に kind・extra、store に guideLinks を足すまでの形。この回のこの cid だけを差し替え、
 * ほかは元の表から引く）
 */
export function stubSignal(
  core: VaultCore,
  runId: string,
  cid: string,
  opts: { term: string; pubDate?: string | null; url?: string; articles?: readonly GuideArticle[] },
): void {
  const store = core.store as unknown as {
    candidate: (runId: string, cid: string) => CandidateRow | null
    guideLinks?: (runId: string, cid: string) => unknown
  }
  const candidate = store.candidate.bind(core.store)
  const links = store.guideLinks?.bind(core.store)
  const row = {
    runId,
    cid,
    source: 'fake-trends',
    url: opts.url ?? trendsPageUrl(1),
    title: opts.term,
    published: null,
    atMs: core.now() - 3_600_000,
    tags: [],
    readable: true,
    kind: 'signal',
    extra: { pubDate: opts.pubDate === undefined ? 'Thu, 19 Nov 2026 00:30:00 +0000' : opts.pubDate },
  }
  store.candidate = (r, c) => (r === runId && c === cid ? (row as CandidateRow) : candidate(r, c))
  store.guideLinks = (r, c) => (r === runId && c === cid ? [...(opts.articles ?? [])] : (links?.(r, c) ?? []))
}

/** ちょうど n 字の作り物の文（頭の文に、作り物の説明を続け、終わりを「。」にする） */
export function fill(head: string, n: number): string {
  const tail = '作り物の説明が続きます。'
  let s = head
  while (Array.from(s).length < n) s += tail
  return `${Array.from(s)
    .slice(0, n - 1)
    .join('')}。`
}

/** 作り物の辞書に無いつながる言葉（一行は30字） */
export const newTerm = (key: string, line = fill(`作り物の語「${key}」の一行の説明で、`, 30)): { new: NewRelatedTermInput } => ({
  new: { key, term: key, aliases: [], line },
})

/** 作り物の言葉の下書きの入力（断られず、知らせる物も無い形。n で語と中身を変える。trigger と backing は候補 c000n） */
export function draftInput(n: number, over: Partial<WordDraftInput> = {}): WordDraftInput {
  const c = cidOf(n)
  return {
    rank: n,
    kind: 'trend',
    subject: 'term',
    field: 'society',
    word: { new: { key: `作り物の語${n}`, term: `作り物の語${n}`, aliases: [], reading: 'つくりもののご', asOf: null } },
    reading: 'つくりもののご',
    asOf: null,
    oneLine: fill('作り物の橋の長さの決め方を表す言葉', 35),
    what: fill('〇〇市が作り物の橋の長さを決める時の手順を指す、試しのための言葉です。', 230),
    why: fill('作り物の橋の長さが決まると、朝夕の渋滞が2割ほど減るといわれます。', 320),
    now: [
      {
        t: 'checked',
        text: fill('〇〇市は令和8年11月15日、作り物の新しい橋の長さを320メートルにすると決めたとしています。', 130),
        refs: [c],
      },
      { t: 'ai', text: fill('作り物の橋の長さの決め方は、ほかの作り物の町でも話し合われてきました。', 100) },
      { t: 'point' },
    ],
    view: {
      stances: [
        {
          name: fill('長い橋を急ぐ作り物の立場', 12),
          lean: 'change',
          text: fill('早く長い橋を作れば、渋滞が減る見込みです。', 120),
          refs: [],
        },
        {
          name: fill('今の橋を保つ作り物の立場', 12),
          lean: 'keep',
          text: fill('今の橋を直して使えば、費用を抑えられます。', 120),
          refs: [],
        },
      ],
      split: fill('費用と時間のどちらを先にするかで分かれます。', 40),
      paths: [
        { stance: 0, gain: fill('渋滞が早く減ります。', 20), cost: fill('費用が多くかかります。', 20) },
        { stance: 1, gain: fill('費用を抑えられます。', 20), cost: fill('渋滞が長く続きます。', 20) },
      ],
      note: null,
    },
    related: [1, 2, 3, 4, 5].map((k) => newTerm(`作り物の関連${n}の${k}`)),
    trigger: c,
    backing: [c],
    basis: { what: { by: 'sources', refs: [c] }, why: { by: 'ai', refs: [] } },
    aiIsParty: false,
    searchExtra: null,
    ...over,
  }
}

/** 作り物の人の名前（記号の名字の作り物の人） */
export const personName = (n: number) => `△△ 太郎${n}`

/** 人の言葉の発表の控え（府省の発表で、名前と役目が本文に出ている。候補 c000n） */
export function seedPerson(core: VaultCore, runId: string, n: number, over: Partial<MaterialRow> = {}) {
  return seedMaterial(core, runId, n, { body: personNoticeBody(personName(n)), ...over })
}

/** 人の言葉の下書き（〔問F〕の1段目に合う形: 府省の発表の控え c000n で名前・役目を確かめ、what は sources） */
export function personInput(n: number, over: Partial<WordDraftInput> = {}): WordDraftInput {
  const name = personName(n)
  return draftInput(n, {
    subject: 'person',
    field: 'politics',
    word: { new: { key: name, term: name, aliases: [], reading: 'さんかくたろう', asOf: '2026-11' } },
    reading: 'さんかくたろう',
    asOf: '2026-11',
    oneLine: fill('〇〇大臣に就いた作り物の公人', 35),
    what: fill(`${name}氏は、〇〇省の発表によると〇〇大臣に就いた作り物の公人です。`, 230),
    ...over,
  })
}

/** 連携した Vault（作り物の社と作り物の出どころの data）と、始めた回（aiAsOf を渡す。null なら渡さない） */
export async function draftSetup(
  opts: {
    now?: number
    kind?: 'edition' | 'trial' | 'correction'
    fake?: FakeFirebase
    config?: Parameters<typeof pairedCore>[1]
    aiAsOf?: string | null
  } = {},
) {
  const fake = opts.fake ?? new FakeFirebase()
  const now = opts.now ?? jst(10, 16)
  const made = await pairedCore(fake, { clock: { now }, outlets: FAKE_OUTLETS, fetchWork: quietFetchWork(), ...opts.config })
  await drainAlarms(made.core, made.clock)
  made.clock.now = now
  const kind = opts.kind ?? 'edition'
  const aiAsOf = opts.aiAsOf === undefined ? (kind === 'correction' ? null : AI_AS_OF) : opts.aiAsOf
  const begun = await made.core.callTool(
    'topic_begin_run',
    { kind, model: WRITER, ...(aiAsOf ? { aiAsOf } : {}) },
    { grant: made.grant },
  )
  const m = /runId: (r\d{12}-[0-9a-z]{4})/.exec(begun.text)
  if (!m) throw new Error(`回を始められません: ${begun.text}`)
  const runId = m[1]
  await drainAlarms(made.core, made.clock)
  made.clock.now = now
  const call = (tool: string, args: Record<string, unknown> = {}) =>
    made.core.callTool(tool, { runId, ...args }, { grant: made.grant })
  return { fake, ...made, runId, call, begun }
}

/** 下書きの id（答えの頭の行の後の「d:01」） */
export const draftIdIn = (text: string): string => {
  const m = /(d:\d{2})/.exec(text)
  if (!m) throw new Error(`下書きの id がありません: ${text}`)
  return m[1]
}

type Call = (tool: string, args?: Record<string, unknown>) => ReturnType<VaultCore['callTool']>

/** 下書きを置いて、読んで、照合済みにする（直す所なし。時計を3分進めてから当てる） */
export async function placeVerified(
  call: Call,
  clock: { now: number },
  input: WordDraftInput,
  opts: { patches?: unknown[]; claims?: number } = {},
): Promise<string> {
  const saved = await call('topic_save_draft', { model: WRITER, word: input })
  if (saved.isError) throw new Error(`置けません: ${saved.text}`)
  const id = draftIdIn(saved.text)
  await call('topic_get_draft', { draft: id })
  clock.now += 3 * 60_000
  const checked = await call('topic_check_draft', {
    draft: id,
    model: CHECKER,
    claims: opts.claims ?? 4,
    patches: opts.patches ?? [],
  })
  if (checked.isError) throw new Error(`照合できません: ${checked.text}`)
  return id
}
