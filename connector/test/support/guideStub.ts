// テスト用（W4a）: 決まりの文（connector/src/guide/select.ts）の差し替え。select.ts は段階3の話題の決まりの数（ジャンルの本数など。
// WORD_NORMS に無い値）を読み込みの時に読むので、言葉の版の決まりの文に書き直す塊（W4c）までは、読み込むだけで落ちる。下書き・照合の
// 道具の確かめに決まりの文の中身は要らないので、その間だけ、ほかの部品が使う名前を同じ形で差し替える
// （vi.mock('../../src/guide/select', async () => (await import('../support/guideStub')).selectGuideStub())）。
// W4c で select.ts が読み込めるようになったら、差し替えを外してよい。
import type { SourceConfig } from '../../src/fetch/sources'

export function selectGuideStub() {
  const namesOf = (sources: readonly SourceConfig[]): string => sources.map((s) => s.outlet).join('・') || '―'
  const namesThen = (sources: readonly SourceConfig[]): string => {
    const n = namesOf(sources)
    return /[A-Za-z0-9]$/.test(n) ? `${n} ` : n
  }
  return {
    READ_LIMITS: { select: { bodies: 5, maxChars: 1_500 }, write: { materials: 3 }, verify: { newMaterials: 1 } },
    PER_SOURCE_MAX: 3,
    FEED_MAX: 2,
    NOT_CHOSEN_MAX: 20,
    namesOf,
    namesThen,
    namesBetween: (sources: readonly SourceConfig[]): string => {
      const n = namesThen(sources)
      return /^[A-Za-z0-9]/.test(n) ? ` ${n}` : n
    },
    feedSources: (sources: readonly SourceConfig[]): SourceConfig[] => sources.filter((s) => s.body.kind === 'feed'),
    selectGuide: () => '（決まりの文の差し替え。W4c で書き直す）',
  }
}
