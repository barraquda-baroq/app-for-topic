// テスト用（W4c）: 作り物の急上昇の語の信号（candidates の kind 'signal'・extra）と記事への道しるべ（guide_links）を、表に直に入れる部品。
// 信号を集める所（急上昇の一覧を読む信号の段）は W5a なので、それまでは単体・エミュレーターのテスト（test/support/words.ts の seedSignal）と
// E2E のテストの入口（test/e2e/worker.ts の withFakeSignals）が、この部品で信号の行を作る。W5a で FAKE_SOURCES の ▽▽トレンド に急上昇の
// 一覧の取り方を足したら、E2E の入口の withFakeSignals は外し、作り物の一覧（FakeNews）から集める形にする。
// エミュレーターの結合テストと E2E のテストの入口（workerd）の両方で使うので、Node だけの部品を読み込まない（test/e2e/freshNews.ts と同じ）。
// 作り物だけ（語は作り物の語、社は作り物の社、URL は https://example.com/… だけ）。道しるべの題・社名・URL は Claude に渡らない物で、
// 見張りの文字列（GUIDE_SENTINEL）を入れて、どの道具の答え・誤りの文・ログにも出ない事を見る（作り直しの設計の 10.）
import type { GuideArticle } from '../../../src/domain/types'
import type { VaultCore } from '../../src/vault/core'
import type { FetchWork } from '../../src/vault/runs'

/** 記事への道しるべの見張りの文字列（作り物の題・社名・URL に入れ、どの答えにも出ない事を見る） */
export const GUIDE_SENTINEL = 'SENTINEL-GUIDE-7f3a'

/** 急上昇の一覧のページの作り物の URL（作り物の急上昇の社 ▽▽トレンド のホスト） */
export const trendsPageUrl = (n: number) => `https://example.com/fake-trends/trending?n=${n}`

/** 作り物の道しるべ（見張りの文字列入り） */
export const sentinelArticles = (n: number): GuideArticle[] => [
  {
    title: `作り物の記事の題 ${GUIDE_SENTINEL}-${n}`,
    outletName: `作り物の社 ${GUIDE_SENTINEL}`,
    url: `https://example.com/news/${GUIDE_SENTINEL}-${n}`,
  },
]

/** 信号の候補の id（c0050 の次から。候補集めが作る発表の候補 c000n と重ねない） */
export const signalCidOf = (n: number) => `c${String(50 + n).padStart(4, '0')}`

export interface FakeSignal {
  /** 急上昇の語 */
  term: string
  /** 道しるべ（入れる時に切る・落とす。省くと見張りの文字列入りの1件） */
  articles?: unknown
  /** 配信の pubDate（null は無い。省くと作り物の日時） */
  pubDate?: string | null
  /** 検索の数の段（省くと 20000+） */
  traffic?: string
  /** 急上昇の一覧のページ（省くと trendsPageUrl(n)） */
  url?: string
}

/**
 * 急上昇の語の候補を表に直に入れる（cid は signalCidOf(n)）。extra は配信の pubDate・検索の数の段・geo。道しるべは guide_links に
 * （store.putGuideLinks が、入れる時に題・社名を切り、決まりに外れる URL を落とす）
 */
export function putFakeSignal(core: VaultCore, runId: string, n: number, opts: FakeSignal): string {
  const cid = signalCidOf(n)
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

/**
 * E2E のテストの入口の信号の段（W5a の信号の段の代わり）: 候補集めの1歩（本番の collectStep）が終わった時に、版の回・probe の無い試しの回へ
 * 作り物の急上昇の語の信号を1回だけ入れる（topic_status が「終わりました」と言う前に入る）。ほかの欄（出どころの data・取りに行く部品の
 * env・決まりの読み・気象庁の見張り）は、受け取った本番の物のまま（env は src/fetch/article.ts の envOf が読む）
 */
export function withFakeSignals<W extends FetchWork>(work: W, signals: readonly FakeSignal[]): W {
  return {
    ...work,
    async collectStep(core, runId, now) {
      const step = await work.collectStep(core, runId, now)
      const run = core.store.getRun(runId)
      if (step.done && run && (run.kind === 'edition' || (run.kind === 'trial' && run.probe === null)))
        signals.forEach((s, i) => {
          if (!core.store.candidate(runId, signalCidOf(i + 1))) putFakeSignal(core, runId, i + 1, s)
        })
      return step
    },
  }
}

/** E2E のテストの入口が入れる信号（1つ目は版の言葉の見出しにする語。2つ目は題が長すぎる道しるべと、決まりに外れる URL の道しるべ） */
export const E2E_SIGNALS: readonly FakeSignal[] = [
  { term: '作り物の急上昇の語' },
  {
    term: '作り物の別の急上昇の語',
    articles: [
      { title: `長い題 ${GUIDE_SENTINEL} ${'あ'.repeat(300)}`, outletName: '作り物の社', url: 'https://example.com/news/long' },
      { title: `作り物の題 ${GUIDE_SENTINEL}`, outletName: '作り物の社', url: `http://example.com/news/${GUIDE_SENTINEL}` },
    ],
  },
]
