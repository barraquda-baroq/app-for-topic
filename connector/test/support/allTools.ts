// テスト用（W4c）: 16の道具を全部、言葉の版の1つの流れで呼び、どの答えも集める（d21.test.ts の「全部の道具の答えをまとめて見る」と、
// sentinel.test.ts の見張りの文字列のテスト。作り直しの設計の 9.2 の W4c・10.）。作り物だけ（社は作り物の一覧 FAKE_OUTLETS、URL は
// https://example.com/…（と、その下の作り物のホスト）だけ、モデルは fake-writer-model・fake-checker-model）。
// - クラウドには作り物の4日分の版（前の版の言葉・訂正する言葉・辞書）を置く。急上昇の語の信号は表に直に入れ、記事への道しるべ
//   （題・社名・URL）に見張りの文字列（GUIDE_SENTINEL。URL のホストにも入れる）と作り手の会社の名前（FAKE_MAKER。利害の断りの印 maker の
//   元）を入れる。長すぎる題（入れる時に切る）と http の URL（入れる時に落とす）の道しるべも入れる
// - 信号は2つ: 見出しにする急上昇の語（SIGNAL_TERM）と、前に見出しとして届けた語（作り物の版の語）。後の方は、版の「また話題に」の行になる
//   （その行の道しるべも、答えには出ない物）
// - 取りに行く中身は作り物の出どころの data を持つ。版の回は何も取りに行かない（quietFetchWork）。probe の回（試しの回の probe: 'sources'）
//   だけは、作り物の出どころ（FakeNews）から本当に集め、probe の表を作る。作り手の名前の照らし合わせの一覧（makers）を env に足す（W5a が
//   本番の FetchEnv に足すまでの形）
// - 比べ合わせのテスト（sentinel.test.ts）のために、道しるべを入れない回（guides: false）と、作り手の名前の一覧を空にした回（makers）を
//   同じ時計・同じ流れで流せる。どちらでも、道具の答えは（言葉の id の指紋を除いて）同じでなければならない
// - 答えの文は、text と、足すツールの structuredContent（作った物の id と短い名前・とばした物と訳）を合わせた物
import type { MakerNames } from '../../../src/domain/assemble'
import { topicShortId } from '../../../src/domain/ids'
import type { GuideArticle, WordItem } from '../../../src/domain/types'
import { fakeRecordsOf, makeFakeMonth, type FakeMonth } from '../../../src/test/fixtures/fakeEditions'
import { FAKE_MAKER, FAKE_MAKERS } from '../../../src/test/fixtures/fakeOutlets'
import type { FetchWork } from '../../src/vault/runs'
import type { ToolResult } from '../../src/vault/tools/common'
import { GUIDE_SENTINEL } from '../e2e/fakeSignals'
import { AI_AS_OF, CHECKER, draftIdIn, draftInput, draftSetup, jst, quietFetchWork, seedMaterial, WRITER } from './drafts'
import { FakeFirebase } from './fakeFirebase'
import { fakeFetchWork, FakeNews, seedFakeNews } from './fakeNews'
import { drainAlarms, seedRecords } from './harness'
import { seedSignal } from './words'

/** 急上昇の語に入れる見張りの文字列（語は信号の行・言葉の記録には出てよいが、ログには出さない） */
export const TERM_SENTINEL = 'SENTINEL-TERM-9c1d'
/** 急上昇の語（見出しにする語） */
export const SIGNAL_TERM = `作り物の語${TERM_SENTINEL}`
/** 道しるべの URL のホスト（見張りの文字列入り。ホストは小文字になるので、答えは小文字にしても比べる） */
export const GUIDE_HOST = `${GUIDE_SENTINEL.toLowerCase()}.example.com`

/** 道しるべ（見張りの文字列と作り手の会社の名前入り。2つ目は長すぎる題で切って入れ、3つ目は http の URL で落とす） */
export const SIGNAL_ARTICLES: readonly GuideArticle[] = [
  {
    title: `作り物の記事の題 ${FAKE_MAKER} ${GUIDE_SENTINEL}-1`,
    outletName: `作り物の社 ${GUIDE_SENTINEL}`,
    url: `https://${GUIDE_HOST}/news/${GUIDE_SENTINEL}-1`,
  },
  {
    title: `長い題 ${GUIDE_SENTINEL} ${'あ'.repeat(300)}`,
    outletName: `作り物の社 ${GUIDE_SENTINEL}`,
    url: `https://example.com/news/${GUIDE_SENTINEL}-2`,
  },
  {
    title: `作り物の題 ${GUIDE_SENTINEL}-3`,
    outletName: `作り物の社 ${GUIDE_SENTINEL}`,
    url: `http://example.com/news/${GUIDE_SENTINEL}-3`,
  },
]

/** また話題に の行の道しるべ（前に届けた語の信号に付く） */
export const AGAIN_ARTICLES: readonly GuideArticle[] = [
  {
    title: `また話題の記事の題 ${FAKE_MAKER} ${GUIDE_SENTINEL}-again`,
    outletName: `作り物の社 ${GUIDE_SENTINEL}`,
    url: `https://${GUIDE_HOST}/news/${GUIDE_SENTINEL}-again`,
  },
]

export interface ToolAnswer {
  tool: string
  text: string
  isError: boolean
}

/** 答えの文（text と structuredContent） */
export const answerText = (r: ToolResult): string => (r.structured ? `${r.text}\n${JSON.stringify(r.structured)}` : r.text)

/**
 * 作り手の名前の照らし合わせの一覧を足した中身。版の回は何も取りに行かず、probe の回（試しの回の probe）だけ、作り物の出どころ（core の
 * sourceFetch。FakeNews）から集める
 */
export function makersFetchWork(makers: MakerNames = FAKE_MAKERS): FetchWork & { env: object } {
  const quiet = quietFetchWork() as FetchWork & { env: object }
  const real = fakeFetchWork()
  return {
    ...quiet,
    env: { ...quiet.env, makers },
    async collectStep(core, runId, now) {
      const run = core.store.getRun(runId)
      return run?.probe ? real.collectStep(core, runId, now) : quiet.collectStep(core, runId, now)
    },
  }
}

export interface AllToolsOptions {
  /** 連携の前にクラウドへ置く物（既読・知ってる など） */
  setup?: (fake: FakeFirebase, month: FakeMonth) => void
  /** 道しるべを入れるか（既定 true。false は全部の信号の道しるべを空にする。比べ合わせのテスト） */
  guides?: boolean
  /** 作り手の名前の照らし合わせの一覧（既定 FAKE_MAKERS。{ companies: [] } で何も照らさない。比べ合わせのテスト） */
  makers?: MakerNames
}

/**
 * 16の道具を全部呼ぶ（版の回: 状態 → 決まり → 候補 → 資料 → 前の版 → 辞書 → 訂正する言葉 → 下書き → 照合 → 言葉 → 訂正 → 版。試しの回の
 * probe の答え。次の枠の版の回で作れなかった印）
 */
export async function runAllTools(opts: AllToolsOptions = {}) {
  const guides = opts.guides ?? true
  const fake = new FakeFirebase()
  const month = makeFakeMonth({ until: '2026-11-18', days: 4, untilSlot: '20' })
  seedRecords(fake, fakeRecordsOf(month))
  opts.setup?.(fake, month)
  const clock = { now: jst(10, 16) }
  const news = seedFakeNews(new FakeNews(clock))
  const s = await draftSetup({
    fake,
    now: clock.now,
    config: {
      clock,
      fetchWork: makersFetchWork(opts.makers),
      sourceFetch: news.fetch as typeof fetch,
      sleep: async (ms) => {
        clock.now += ms
      },
    },
  })
  const answers: ToolAnswer[] = [{ tool: 'topic_begin_run', text: answerText(s.begun), isError: s.begun.isError === true }]
  const record = (tool: string, r: ToolResult) => {
    answers.push({ tool, text: answerText(r), isError: r.isError === true })
    return r
  }
  /** 回に結ばない道具 */
  const plain = async (tool: string, args: Record<string, unknown> = {}) =>
    record(tool, await s.core.callTool(tool, args, { grant: s.grant }))
  /** この回の道具 */
  const call = async (tool: string, args: Record<string, unknown> = {}) => record(tool, await s.call(tool, args))

  await plain('topic_status')
  for (const role of ['select', 'write', 'verify', 'correct']) await plain('topic_get_guide', { role })
  // 前の版の言葉（作り物の4日分の版の、いちばん新しい版の1位の語）。訂正する言葉と、また話題に の語にする
  const prev: WordItem = month.editions.at(-1)!.topics[0]
  // 信号（急上昇の語。道しるべに見張りの文字列）・前に届けた語の信号（また話題に の元）と、発表の候補と控え（c0001〜c0003）
  const signal = seedSignal(s.core, s.runId, 1, { term: SIGNAL_TERM, articles: guides ? SIGNAL_ARTICLES : [] })
  const again = seedSignal(s.core, s.runId, 2, { term: prev.word, articles: guides ? AGAIN_ARTICLES : [] })
  for (const n of [1, 2, 3]) seedMaterial(s.core, s.runId, n)
  await call('topic_status')
  await call('topic_list_candidates')
  for (const section of ['signals', 'notices', 'deepen']) await call('topic_list_candidates', { section })
  await call('topic_read_article', { ref: signal })
  await call('topic_read_article', { ref: 'c0001' })
  // 前の版・辞書・訂正する言葉
  await plain('topic_list_recent')
  await plain('topic_lookup_terms', { words: [SIGNAL_TERM, prev.word], runId: s.runId })
  await plain('topic_find_words', { words: [prev.word] })
  // 下書き: 1位は急上昇の語を見出しにした いま話題（きっかけは信号、裏付けは発表）。2位・3位は発表をきっかけに
  const inputs = [
    draftInput(1, {
      word: { new: { key: SIGNAL_TERM, term: SIGNAL_TERM, aliases: [], reading: 'つくりもののご', asOf: null } },
      trigger: signal,
    }),
    draftInput(2),
    draftInput(3),
  ]
  const drafts: string[] = []
  for (const input of inputs) {
    const saved = await call('topic_save_draft', { model: WRITER, word: input })
    if (saved.isError) throw new Error(`置けません: ${saved.text}`)
    drafts.push(draftIdIn(saved.text))
  }
  await call('topic_list_drafts')
  for (const d of drafts) await call('topic_get_draft', { draft: d })
  s.clock.now += 3 * 60_000
  for (const d of drafts) await call('topic_check_draft', { draft: d, model: CHECKER, claims: 4, patches: [] })
  const added = await call('topic_add_words', { items: drafts.map((draft, i) => ({ draft, rank: i + 1 })) })
  if (added.isError) throw new Error(`足せません: ${added.text}`)
  await call('topic_add_correction', {
    model: WRITER,
    topic: topicShortId(prev.id),
    text: '作り物の訂正の文です。作り物の数字の誤りを直しました。',
  })
  const edition = await call('topic_add_edition', { order: drafts })
  if (edition.isError) throw new Error(`版を出せません: ${edition.text}`)
  if (!edition.text.includes('また話題に: 1行')) throw new Error(`また話題に の行がありません: ${edition.text}`)
  await drainAlarms(s.core, s.clock)
  // 試しの回の probe の答え（数と番号だけ）。作り物の出どころから本当に集め、集めた後に道しるべ入りの信号も入れる
  s.clock.now = jst(11, 0)
  const probe = await plain('topic_begin_run', { kind: 'trial', model: WRITER, probe: 'sources' })
  const probeRun = /runId: (r\d{12}-[0-9a-z]{4})/.exec(probe.text)?.[1]
  if (!probeRun) throw new Error(`probe の回を始められません: ${probe.text}`)
  await drainAlarms(s.core, s.clock, { n: 200, within: 60 * 60_000 })
  seedSignal(s.core, probeRun, 1, { term: SIGNAL_TERM, articles: guides ? SIGNAL_ARTICLES : [] })
  const probeStatus = await plain('topic_status', { runId: probeRun })
  // 次の枠（20:00版）の版の回で、作れなかった印
  s.clock.now = jst(18, 16)
  const next = await plain('topic_begin_run', { kind: 'edition', model: WRITER, aiAsOf: AI_AS_OF })
  const nextRun = /runId: (r\d{12}-[0-9a-z]{4})/.exec(next.text)?.[1]
  if (!nextRun) throw new Error(`回を始められません: ${next.text}`)
  await drainAlarms(s.core, s.clock)
  await plain('topic_add_edition_fail', { runId: nextRun, reasonKind: 'no-sources', reason: '作り物の訳です' })
  await plain('topic_list_recent')
  return { s, fake, month, news, answers, signal, again, drafts, prev, probeRun, probeText: probeStatus.text }
}

/** 写しの言葉の きっかけの鍵（WordLite.triggerKey。道具の答えには出さない物） */
export function triggerKeysOf(core: { store: { sql: { all<T>(q: string): T[] } } }): string[] {
  return core.store.sql
    .all<{ lite: string }>("SELECT lite FROM mirror WHERE tbl = 'topics'")
    .map((r) => (JSON.parse(r.lite) as { triggerKey?: string | null }).triggerKey)
    .filter((k): k is string => typeof k === 'string' && k.length > 0)
}

/**
 * 比べ合わせのために、答えの文の中の、中身から決まる id をそろえる: 言葉の id の指紋（p:… と、記録の id の後ろの8字）。道しるべ・作り手の
 * 印は言葉の記録の中身なので、記録の指紋（id）は替わる（それは記録の欄で、答えに出る中身ではない）
 */
export const normalizeIds = (t: string): string =>
  t.replace(/\b(\d{4}-\d{2}-\d{2}-\d{2})-[0-9a-z]{8}\b/g, '$1-ID').replace(/\bp:[0-9a-z]{8}\b/g, 'p:ID')
