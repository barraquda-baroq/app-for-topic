// 追いつき（src/domain/catchUp.ts。docs/SPEC.md の 9.・作り直しの設計の 3.5。設計: 段階2の 1.8）:
// 追いつく版（最後に見た版より後だけ・6版より前は入れない・今の版を入れない・30日の内に見た版が無ければ出さない・夜の 20:00版だけを毎日
// 見る並びでは帯の数に届かない・まる1日開かなかった並びでは届く）と、並べ方（渡した版だけ・今の版を入れない・同じ語（termId）は新しい版の
// 1つ・今の版にもある語は外す・新しい版から → order の位置の順・重大印で並べ替えない・知らない値の言葉も残す）
import { describe, expect, it } from 'vitest'
import { CATCH_UP_MIN, CATCH_UP_SCAN, catchUpItems, catchUpTargetIds, type CatchUpEdition } from './catchUp'
import { slotTimeMs } from './jst'

/** 2026-11-15 20:40（日本時間） */
const NOW = slotTimeMs('2026-11-15', '20') + 40 * 60 * 1000
/** 11/10 12:00版〜11/15 20:00版の12版 */
const EDITIONS = ['10', '11', '12', '13', '14', '15'].flatMap((d) => [`2026-11-${d}-12`, `2026-11-${d}-20`])
const seenOf = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, { seen: true }]))

describe('catchUpTargetIds（追いつく版）', () => {
  it('6版（3日分）の中で、出している版より前で、最後に見た版より後の版（新しい順）', () => {
    expect(CATCH_UP_SCAN).toBe(6)
    expect(CATCH_UP_MIN).toBe(2)
    const ids = catchUpTargetIds({ now: NOW, editionIds: EDITIONS, seen: seenOf('2026-11-13-20'), shownId: '2026-11-15-20' })
    expect(ids).toEqual(['2026-11-15-12', '2026-11-14-20', '2026-11-14-12'])
  })

  it('最後に見た版が6版より前なら、6版の中の出している版より前の版全部（6版より前はさかのぼらない）', () => {
    const ids = catchUpTargetIds({ now: NOW, editionIds: EDITIONS, seen: seenOf('2026-11-10-20'), shownId: '2026-11-15-20' })
    expect(ids).toEqual(['2026-11-15-12', '2026-11-14-20', '2026-11-14-12', '2026-11-13-20', '2026-11-13-12'])
  })

  it('見た版のうち、いちばん新しい物の後だけ（それより前の見ていない版は入れない）', () => {
    const ids = catchUpTargetIds({
      now: NOW,
      editionIds: EDITIONS,
      seen: { ...seenOf('2026-11-13-12', '2026-11-14-12'), '2026-11-14-20': { seen: false } },
      shownId: '2026-11-15-20',
    })
    expect(ids).toEqual(['2026-11-15-12', '2026-11-14-20'])
  })

  it('今の版・今の版より新しい版は入れない。今の版を見ただけでは「見た版」にならない', () => {
    const ids = catchUpTargetIds({
      now: NOW,
      editionIds: EDITIONS,
      seen: seenOf('2026-11-14-12', '2026-11-15-12'),
      shownId: '2026-11-15-12',
    })
    expect(ids).toEqual(['2026-11-14-20'])
    expect(catchUpTargetIds({ now: NOW, editionIds: EDITIONS, seen: seenOf('2026-11-15-12'), shownId: '2026-11-15-12' })).toEqual(
      [],
    )
  })

  it('30日の内に見た版が1つも無い時（初めて使う時）・出している版が無い時は出さない', () => {
    expect(catchUpTargetIds({ now: NOW, editionIds: EDITIONS, seen: {}, shownId: '2026-11-15-20' })).toEqual([])
    // 30日の外の見た版は数えない
    expect(catchUpTargetIds({ now: NOW, editionIds: EDITIONS, seen: seenOf('2026-10-01-20'), shownId: '2026-11-15-20' })).toEqual(
      [],
    )
    expect(catchUpTargetIds({ now: NOW, editionIds: EDITIONS, seen: seenOf('2026-11-14-20'), shownId: null })).toEqual([])
  })

  it('夜の 20:00版だけを毎日見る並びでは、帯の数（2つ）に届かない', () => {
    const ids = catchUpTargetIds({
      now: NOW,
      editionIds: EDITIONS,
      seen: seenOf('2026-11-12-20', '2026-11-13-20', '2026-11-14-20'),
      shownId: '2026-11-15-20',
    })
    expect(ids).toEqual(['2026-11-15-12'])
    expect(ids.length >= CATCH_UP_MIN).toBe(false)
  })

  it('まる1日開かなかった並びでは届く', () => {
    const ids = catchUpTargetIds({
      now: NOW,
      editionIds: EDITIONS,
      seen: seenOf('2026-11-13-20'),
      shownId: '2026-11-15-12',
    })
    expect(ids).toEqual(['2026-11-14-20', '2026-11-14-12'])
    expect(ids.length >= CATCH_UP_MIN).toBe(true)
  })

  it('版の記録の無い枠（作れなかった枠）は数えない・30日の外の版は入れない', () => {
    const editionIds = EDITIONS.filter((id) => id !== '2026-11-14-12')
    expect(catchUpTargetIds({ now: NOW, editionIds, seen: seenOf('2026-11-13-12'), shownId: '2026-11-15-20' })).toEqual([
      '2026-11-15-12',
      '2026-11-14-20',
      '2026-11-13-20',
    ])
    const late = slotTimeMs('2026-12-10', '20')
    expect(
      catchUpTargetIds({ now: late, editionIds: EDITIONS, seen: seenOf('2026-11-12-12'), shownId: '2026-12-10-20' }),
    ).toEqual(['2026-11-15-20', '2026-11-15-12', '2026-11-14-20', '2026-11-14-12', '2026-11-13-20', '2026-11-13-12'])
  })
})

interface W {
  id: string
  termId: string
  kind?: string
}
const w = (id: string, termId = `t-${id}`, kind?: string): W => ({ id, termId, kind })
const ed = (editionId: string, words: W[], order = words.map((x) => x.id)): CatchUpEdition<W> => ({
  editionId,
  order,
  words,
})

describe('catchUpItems（追いつきの並び）', () => {
  it('渡した版の言葉だけ・今の版は入れない', () => {
    const a = ed('2026-11-14-12', [w('a1'), w('a2')])
    const cur = ed('2026-11-15-12', [w('c1')])
    const items = catchUpItems([a, cur], cur)
    expect(items.map((i) => i.word.id)).toEqual(['a1', 'a2'])
    expect(items.map((i) => i.editionId)).toEqual(['2026-11-14-12', '2026-11-14-12'])
  })

  it('同じ語（termId）は新しい版の1つ。今の版にもある語は外す', () => {
    const older = ed('2026-11-13-12', [w('x1', 'tx'), w('y1', 'ty'), w('z1', 'tz')])
    const newer = ed('2026-11-14-20', [w('x2', 'tx'), w('v', 'tv')])
    const cur = ed('2026-11-15-12', [w('y3', 'ty')])
    const items = catchUpItems([older, newer], cur)
    expect(items.map((i) => i.word.id)).toEqual(['x2', 'v', 'z1'])
  })

  it('新しい版から、版の中は order の位置の順（重大印のような並べ替えは無い）', () => {
    const e1 = ed('2026-11-13-20', [w('p0'), w('p1'), w('p2')])
    const e2 = ed('2026-11-14-20', [w('q0'), w('q1')])
    const items = catchUpItems([e1, e2], null)
    expect(items.map((i) => [i.word.id, i.position])).toEqual([
      ['q0', 0],
      ['q1', 1],
      ['p0', 0],
      ['p1', 1],
      ['p2', 2],
    ])
  })

  it('正は order（言葉の並びではなく order の位置で並べる。order に無い言葉は後ろ）', () => {
    const e1 = ed('2026-11-14-12', [w('a'), w('b'), w('c')], ['b', 'a'])
    expect(catchUpItems([e1], null).map((i) => i.word.id)).toEqual(['b', 'a', 'c'])
  })

  it('同じ版に同じ語が2つあれば order の前の方', () => {
    const e1 = ed('2026-11-14-12', [w('a', 'tx'), w('b', 'tx')], ['b', 'a'])
    expect(catchUpItems([e1], null).map((i) => i.word.id)).toEqual(['b'])
  })

  it('知らない値の言葉（後の版の種類など）も残す（選ぶ言葉は変えない）', () => {
    const e1 = ed('2026-11-14-12', [w('n', 'tn', 'news'), w('s', 'ts', 'staple')])
    expect(catchUpItems([e1], null).map((i) => i.word.kind)).toEqual(['news', 'staple'])
  })

  it('版が無ければ空', () => {
    expect(catchUpItems([], null)).toEqual([])
  })
})
