// テスト用（W4b）: 言葉を足す・版を出す道具の用意。作り物だけ（社は作り物の一覧 FAKE_OUTLETS、URL は https://example.com/… だけ、
// モデルは fake-writer-model・fake-checker-model）。
// - seedSignal: 急上昇の語の候補（candidates の kind 'signal'・extra）と記事への道しるべ（guide_links）を、表に直に入れる（取りに行かない。
//   信号を集める所は W5a）。道しるべの題・社名・URL は Claude に渡らない物で、見張りの文字列のテストに使う
// - beginRun: 同じ Vault で次の回を始める（aiAsOf つき）
// - verifiedWords: 候補と控えを入れ、照合済みの下書きを n 本置く（support/drafts.ts の draftInput・placeVerified）
import type { WordDraftInput } from '../../../src/domain/input'
import type { VaultCore } from '../../src/vault/core'
import { putFakeSignal, type FakeSignal } from '../e2e/fakeSignals'
import { AI_AS_OF, draftInput, placeVerified, seedMaterial, WRITER, type draftSetup } from './drafts'
import { drainAlarms } from './harness'

export { GUIDE_SENTINEL, sentinelArticles } from '../e2e/fakeSignals'

type Setup = Awaited<ReturnType<typeof draftSetup>>
export type Call = Setup['call']

/**
 * 急上昇の語の候補を表に直に入れる（cid は c0050 の次から。発表の候補 c000n と重ねない）。extra は配信の pubDate・検索の数の段・geo。
 * 道しるべは guide_links に（入れる時に切る・落とす）。中身は E2E のテストの入口と同じ部品（test/e2e/fakeSignals.ts の putFakeSignal）
 */
export const seedSignal = (core: VaultCore, runId: string, n: number, opts: FakeSignal): string =>
  putFakeSignal(core, runId, n, opts)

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
