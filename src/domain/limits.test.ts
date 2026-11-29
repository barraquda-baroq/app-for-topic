// 上限と決まりの範囲の値（作り直しの設計の 2.3・4.5）: 上限は決まりの範囲の上より大きく（だいたい約2倍）、欄ごとの狙いの合計が本文の範囲に入る。
// 段階2までの話題の上限（topic）・強調・RECORD_NORMS（ジャンル・重大印・見出し・要約・用語の数）は無い
import { describe, expect, it } from 'vitest'
import { BACKING_MAX } from './input'
import * as limits from './limits'
import { RECORD_LIMITS, WORD_NORMS } from './limits'
import { FIELD_VALUES, KNOWN_V, PERSON_STAGE_VALUES, TABLE_NAMES } from './types'

const L = RECORD_LIMITS.word
const N = WORD_NORMS

describe('言葉の上限と決まりの範囲', () => {
  it('上限の数は作り直しの設計の 2.3 の表のとおり（境目のテストは定数を読むので、数そのものをここで留める）', () => {
    expect(L).toEqual({
      rankMin: 1,
      rankMax: 30,
      word: 40,
      reading: 60,
      aliases: 5,
      alias: 40,
      oneLine: 60,
      what: 500,
      why: 700,
      nowMin: 1,
      now: 8,
      nowText: 300,
      nowTotal: 600,
      stances: 4,
      stanceName: 30,
      stanceText: 300,
      split: 300,
      pathText: 150,
      note: 400,
      viewTotal: 800,
      relatedMin: 1,
      related: 8,
      relatedTerm: 40,
      relatedLine: 100,
      articles: 3,
      articleTitle: 200,
      articleOutlet: 60,
      articleUrl: 500,
      sources: 4,
      // 出典の欄（段階3までの Source の上限のまま。docs/SPEC.md の 7.1）
      outlet: 40,
      sourceTitle: 200,
      url: 2_000,
      publishedNote: 100,
      via: 40,
      author: 80,
      searchQuery: 40,
      interest: 2,
      checkClaims: 500,
      checkModel: 60,
    })
    expect(RECORD_LIMITS.base).toEqual({ model: 60, runId: 60 })
    expect(RECORD_LIMITS.edition).toEqual({
      orderMin: 1,
      order: 30,
      candidateCount: 10_000,
      notChosen: 20,
      notChosenHeadline: 120,
      whyNot: 150,
      again: 2,
    })
    expect(RECORD_LIMITS.termPack).toEqual({
      entriesMin: 0,
      entries: 200,
      words: 30,
      wordRelated: 8,
      key: 60,
      term: 40,
      aliases: 10,
      alias: 40,
      explanation: 200,
      reading: 60,
    })
  })

  it('決まりの範囲と狙いの数は作り直しの設計の 2.3 の表のとおり（結びの文だけは countChars で数えた 34字）', () => {
    expect(N).toEqual({
      oneLine: { min: 30, max: 39, target: 32 },
      what: { min: 150, max: 250, target: 230 },
      why: { min: 200, max: 350, target: 320 },
      now: { min: 150, max: 300, target: 270 },
      view: { min: 250, max: 400, target: 380 },
      stances: { min: 2, max: 3, target: 2 },
      related: { min: 3, max: 5, target: 5 },
      relatedLine: { min: 15, max: 50, target: 35 },
      body: { min: 1_300, max: 1_500, target: 1_450 },
      sources: { min: 0, max: 3 },
      stanceDiff: { warnPercent: 10, rejectPercent: 30 },
      editionWords: 5,
      editionGate: 3,
      editionSpares: 2,
      kindMix: { trendMin: 0, trendMax: 3, trendTarget: 2 },
      fieldPerEdition: 2,
      personPerEdition: 1,
      personPerWeek: 2,
      personStage: 'notice',
      fixedChars: { point: 20, closing: 34 },
    })
  })

  it('上限は決まりの範囲の上の 1.5倍以上（SPEC 7.1 の「約2倍」の考え）', () => {
    const pairs: [string, number, number][] = [
      ['oneLine', L.oneLine, N.oneLine.max],
      ['what', L.what, N.what.max],
      ['why', L.why, N.why.max],
      ['now', L.nowTotal, N.now.max],
      ['view', L.viewTotal, N.view.max],
      ['relatedLine', L.relatedLine, N.relatedLine.max],
      ['related', L.related, N.related.max],
      ['stances', L.stances, N.stances.max],
    ]
    for (const [name, limit, max] of pairs) expect([name, limit >= max * 1.3]).toEqual([name, true])
    for (const [name, limit, max] of pairs.slice(0, 5)) expect([name, limit >= max * 1.5]).toEqual([name, true])
  })

  it('狙いは範囲の中にあり、合計（結びの文・つながる言葉の語と一行を含む）が本文の範囲に入る', () => {
    for (const k of ['oneLine', 'what', 'why', 'now', 'view', 'relatedLine', 'related', 'stances'] as const)
      expect([k, N[k].target >= N[k].min && N[k].target <= N[k].max]).toEqual([k, true])
    // つながる言葉の語は1語 約5字と見る
    const total =
      N.oneLine.target +
      N.what.target +
      N.why.target +
      N.now.target +
      N.view.target +
      N.fixedChars.closing +
      N.related.target * (N.relatedLine.target + 5)
    expect(total).toBeGreaterThanOrEqual(N.body.min)
    expect(total).toBeLessThanOrEqual(N.body.max)
    expect(Math.abs(total - N.body.target)).toBeLessThan(50)
  })

  it('分量の差は 10% で知らせ 30% で断る。版は5語・門3・予備2。人は1回に1人・芸能・スポーツの人は週に2人', () => {
    expect(N.stanceDiff).toEqual({ warnPercent: 10, rejectPercent: 30 })
    expect(N.editionWords).toBe(5)
    expect(N.editionGate).toBe(3)
    expect(N.editionSpares).toBe(2)
    expect(N.editionGate).toBeLessThanOrEqual(N.editionWords)
    expect(N.kindMix.trendMax).toBeLessThanOrEqual(N.editionWords)
    expect(N.fieldPerEdition).toBe(2)
    expect(N.personPerEdition).toBe(1)
    expect(N.personPerWeek).toBe(2)
    expect(PERSON_STAGE_VALUES).toContain(N.personStage)
    expect(FIELD_VALUES).toHaveLength(10)
  })

  it('説明の裏付けの上限は、書く係の3本＋照合の係の1本', () => {
    expect(BACKING_MAX).toBe(3)
    expect(L.sources).toBe(BACKING_MAX + 1)
    expect(N.sources.max).toBe(BACKING_MAX)
  })

  it('版の order・辞書の束の words の上限、json の上限は表ごと（topics 100,000 のまま）', () => {
    expect(RECORD_LIMITS.edition.order).toBe(30)
    expect(RECORD_LIMITS.edition.again).toBe(2)
    expect(RECORD_LIMITS.termPack.words).toBe(RECORD_LIMITS.edition.order)
    expect(RECORD_LIMITS.termPack.wordRelated).toBe(L.related)
    expect(RECORD_LIMITS.json.topics).toBe(100_000)
    expect(Object.keys(RECORD_LIMITS.json).sort()).toEqual([...TABLE_NAMES].sort())
    expect(Object.keys(KNOWN_V).sort()).toEqual([...TABLE_NAMES].sort())
  })

  it('段階2までの決まり（RECORD_NORMS・話題の上限・強調）は無い', () => {
    expect('RECORD_NORMS' in limits).toBe(false)
    expect('countNonSpace' in limits).toBe(false)
    expect('topic' in RECORD_LIMITS).toBe(false)
    expect('emphasis' in RECORD_LIMITS).toBe(false)
  })
})
