// テスト用（W4b）: 言葉を足す・版を出す道具の用意。作り物だけ（社は作り物の一覧 FAKE_OUTLETS、URL は https://example.com/… だけ、
// モデルは fake-writer-model・fake-checker-model）。
// - seedSignal: 急上昇の語の候補（candidates の kind 'signal'・extra）と記事への道しるべ（guide_links）を、表に直に入れる（取りに行かない。
//   信号を集める所は W5a）。道しるべの題・社名・URL は Claude に渡らない物で、見張りの文字列のテストに使う
// - beginRun: 同じ Vault で次の回を始める（aiAsOf つき）
// - verifiedWords: 候補と控えを入れ、照合済みの下書きを n 本置く（support/drafts.ts の draftInput・placeVerified）
import type { WordDraftInput } from '../../../src/domain/input'
import type { GuideArticle } from '../../../src/domain/types'
import type { VaultCore } from '../../src/vault/core'
import { AI_AS_OF, draftInput, placeVerified, seedMaterial, trendsPageUrl, WRITER, type draftSetup } from './drafts'
import { drainAlarms } from './harness'

type Setup = Awaited<ReturnType<typeof draftSetup>>
export type Call = Setup['call']

/** 記事への道しるべの見張りの文字列（作り物の題・社名・URL に入れ、どの答えにも出ない事を見る） */
export const GUIDE_SENTINEL = 'SENTINEL-GUIDE-7f3a'

/** 作り物の道しるべ（見張りの文字列入り） */
export const sentinelArticles = (n: number): GuideArticle[] => [
  {
    title: `作り物の記事の題 ${GUIDE_SENTINEL}-${n}`,
    outletName: `作り物の社 ${GUIDE_SENTINEL}`,
    url: `https://example.com/news/${GUIDE_SENTINEL}-${n}`,
  },
]

/**
 * 急上昇の語の候補を表に直に入れる（cid は c0050 から。発表の候補 c000n と重ねない）。extra は配信の pubDate・検索の数の段・geo。
 * 道しるべは guide_links に（入れる時に切る・落とす）
 */
export function seedSignal(
  core: VaultCore,
  runId: string,
  n: number,
  opts: { term: string; articles?: unknown; pubDate?: string | null; traffic?: string; url?: string },
): string {
  const cid = `c${String(50 + n).padStart(4, '0')}`
  core.store.putCandidates([
    {
      runId,
      cid,
      source: 'fake-trends',
      url: opts.url ?? trendsPageUrl(n),
      title: opts.term,
      published: null,
      atMs: core.now() - 3_600_000,
      tags: [],
      readable: true,
      kind: 'signal',
      extra: {
        pubDate: opts.pubDate === undefined ? 'Thu, 19 Nov 2026 00:30:00 +0000' : opts.pubDate,
        traffic: opts.traffic ?? '20000+',
        geo: 'JP',
      },
    },
  ])
  core.store.putGuideLinks(runId, cid, opts.articles ?? sentinelArticles(n))
  return cid
}

/** 同じ Vault で回を始める（runId と、その回の道具を呼ぶ関数） */
export async function beginRun(
  s: Pick<Setup, 'core' | 'clock' | 'grant'>,
  now: number,
  kind: 'edition' | 'trial' | 'correction' = 'edition',
): Promise<{ runId: string; call: Call }> {
  s.clock.now = now
  const begun = await s.core.callTool(
    'topic_begin_run',
    { kind, model: WRITER, ...(kind === 'correction' ? {} : { aiAsOf: AI_AS_OF }) },
    { grant: s.grant },
  )
  const m = /runId: (r\d{12}-[0-9a-z]{4})/.exec(begun.text)
  if (!m) throw new Error(`回を始められません: ${begun.text}`)
  const runId = m[1]
  await drainAlarms(s.core, s.clock)
  s.clock.now = now
  const call: Call = (tool, args = {}) => s.core.callTool(tool, { runId, ...args }, { grant: s.grant })
  return { runId, call }
}

/** 照合済みの下書きを置く（候補と控え c000n を入れてから。inputOf で入力を替えられる）。下書きの id の並び */
export async function verifiedWords(
  s: Pick<Setup, 'core' | 'clock'>,
  runId: string,
  call: Call,
  ns: readonly number[],
  inputOf: (n: number) => WordDraftInput = (n) => draftInput(n),
): Promise<string[]> {
  const ids: string[] = []
  for (const n of ns) {
    seedMaterial(s.core, runId, n)
    ids.push(await placeVerified(call, s.clock, inputOf(n)))
  }
  return ids
}

/** 足す items（順位は並びの順） */
export const itemsOf = (ids: readonly string[]) => ids.map((draft, i) => ({ draft, rank: i + 1 }))
