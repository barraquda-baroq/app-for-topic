// 言葉の下書きの入力の形（作り直しの設計の 4.4）と照合の直す訳の種類。型の形は下の見本が型の確かめ（tsc）を通る事で見る
// （作り物の語だけ。〇〇税・〇〇省）。connector の zod の写しと合うかは connector/src/mcp/schemas.ts の InputMatches が見る
import { describe, expect, it } from 'vitest'
import { PATCH_WHY_VALUES, PATCHES_MAX, type DraftPatch, type WordDraftInput } from './input'

/** 書く係が書く欄だけの見本（id・版・回・aiAsOf・出典の URL・道しるべ・前に届けた日は入力に無い） */
const sample: WordDraftInput = {
  rank: 1,
  kind: 'trend',
  subject: 'term',
  field: 'economy',
  word: { new: { key: '〇〇税', term: '〇〇税', aliases: ['〇〇の税'], reading: 'まるまるぜい', asOf: '2026-11' } },
  reading: 'まるまるぜい',
  asOf: '2026-11',
  oneLine: '△△市が泊まる人から集める作り物の税です。',
  what: '〇〇税は、△△市に泊まる人が払う作り物の税です。',
  why: '集めたお金は観光の案内に使われます。',
  now: [
    { t: 'checked', text: '〇〇省は見直しを始めたとしている。', refs: ['m0001'] },
    { t: 'ai', text: 'ほかの市でも似た税を考える動きがありました。' },
    { t: 'point' },
  ],
  view: {
    stances: [
      { name: '税を広げる立場', lean: 'change', text: '財源を増やすべきだ。', refs: [] },
      { name: '今の仕組みを保つ立場', lean: 'keep', text: '負担を増やすべきでない。', refs: ['m0001'] },
    ],
    split: '財源を誰が負うかで分かれます。',
    paths: [
      { stance: 0, gain: '財源が増える', cost: '負担が増える' },
      { stance: 1, gain: '負担は今のまま', cost: '財源が足りなくなりうる' },
    ],
    note: null,
  },
  related: [
    { termId: 't0123456789ab', line: 'ほかの土地を訪ねて楽しむこと。' },
    { new: { key: '地方の税', term: '地方の税', aliases: ['地方税'], line: '市や県が集めて使う税。' } },
  ],
  trigger: 'c0001',
  backing: ['m0001'],
  basis: { what: { by: 'sources', refs: ['m0001'] }, why: { by: 'ai', refs: [] } },
  aiIsParty: false,
  searchExtra: null,
}

describe('言葉の下書きの入力', () => {
  it('見本は書く係が書く欄だけを持つ', () => {
    expect(Object.keys(sample).sort()).toEqual(
      [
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
      ].sort(),
    )
    // 定番の指し方（deepen は元の語が要る。形は型で見る）
    const staple: WordDraftInput = { ...sample, kind: 'staple', trigger: { staple: 'deepen', from: 't0123456789ab' } }
    expect(staple.trigger).toEqual({ staple: 'deepen', from: 't0123456789ab' })
  })

  it('照合の直す訳に、言葉の版の種類（balance・verdict・knowledge・pick・copy）がある。other は最後', () => {
    for (const why of ['balance', 'verdict', 'knowledge', 'pick', 'copy'] as const) expect(PATCH_WHY_VALUES).toContain(why)
    expect(PATCH_WHY_VALUES.at(-1)).toBe('other')
    expect(new Set(PATCH_WHY_VALUES).size).toBe(PATCH_WHY_VALUES.length)
    expect(PATCHES_MAX).toBe(60)
    const patches: DraftPatch[] = [
      { path: 'oneLine', find: '作り物の', to: '', why: 'overstate' },
      { path: 'now.0', set: { t: 'point' }, why: 'notInSource' },
      { path: 'related.1', remove: true, why: 'pick' },
    ]
    expect(patches).toHaveLength(3)
  })
})
