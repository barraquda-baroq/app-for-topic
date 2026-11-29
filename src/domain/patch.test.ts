// 照合の直す所を言葉の下書きの入力に当てる（src/domain/patch.ts。作り直しの設計の 4.4。段階3の設計の 1.5）: 全部当たるか何も当てない・
// find は1回だけ出る語句・直せる欄の道の決まった形（きっかけ・順位・種類・見出しの語の指し方は替えない）・set の値の形・並びの番号は当てる前の
// 番号・消す要素の中は直せない（順に関わらず）・立場を消すと進む先も消して番号を詰める・裏付けを消すとその控えを指す refs も外す・
// 辞書に無いつながる言葉の一行・訳の数・誤りの文に値を出さない。中身は作り物（〇〇税・〇〇省）だけ
import { describe, expect, it } from 'vitest'
import { PATCHES_MAX, type DraftPatch, type WordDraftInput } from './input'
import { applyPatches } from './patch'

/** 作り物の下書きの入力（字数は見ない。直す所の当て方だけを見る） */
function makeInput(): WordDraftInput {
  return {
    rank: 1,
    kind: 'trend',
    subject: 'term',
    field: 'economy',
    word: { termId: 'tabcdefabcdef' },
    reading: 'まるまるぜい',
    asOf: '2026-11',
    oneLine: '△△市が泊まる人から集める作り物の税。',
    what: '〇〇税は、△△市に泊まる人が払う税です。△△市の税です。',
    why: '観光の財源になります。',
    now: [
      { t: 'checked', text: '〇〇省は見直しを始めたとしている。', refs: ['m1', 'm2'] },
      { t: 'ai', text: 'ほかの市でも似た動きがありました。' },
      { t: 'point' },
    ],
    view: {
      stances: [
        { name: '税を広げる立場', lean: 'change', text: '財源を広げる。', refs: ['m2'] },
        { name: '今の仕組みを保つ立場', lean: 'keep', text: '負担を保つ。', refs: [] },
        { name: '別の立場', lean: 'other', text: '使い道を見直す。', refs: [] },
      ],
      split: '誰が負うかで分かれます。',
      paths: [
        { stance: 0, gain: '財源が増える。', cost: '負担が増える。' },
        { stance: 1, gain: '負担のまま。', cost: '財源が足りない。' },
        { stance: 2, gain: '使い道が分かる。', cost: '手間が増える。' },
      ],
      note: null,
    },
    related: [
      { termId: 'tobservation01', line: 'ほかの土地を訪ねること。' },
      { new: { key: '宿の代金', term: '宿の代金', aliases: [], line: '泊まる所に払うお金。' } },
      { termId: 'tbudgetbudget', line: '市のお金の計画。' },
    ],
    trigger: 'c0001',
    backing: ['m1', 'm2'],
    basis: { what: { by: 'sources', refs: ['m1', 'm2'] }, why: { by: 'ai', refs: [] } },
    aiIsParty: false,
    searchExtra: null,
  }
}

const apply = (patches: unknown[]) => applyPatches(makeInput(), patches as DraftPatch[])
const codes = (r: { errors: { path: string; code: string }[] }) => r.errors.map((e) => [e.path, e.code])

describe('find/to（欄の文の一部を置き換える）', () => {
  it('その欄に1回だけ出る語句を置き換え、直した数と訳を数える', () => {
    const r = apply([
      { path: 'oneLine', find: '作り物の', to: '', why: 'overstate' },
      { path: 'now.0.text', find: '始めた', to: '始める', why: 'date' },
      { path: 'view.stances.1.text', find: '保つ', to: '今のまま保つ', why: 'balance' },
      { path: 'view.paths.2.cost', find: '手間', to: '事務の手間', why: 'balance' },
    ])
    expect(r.ok).toBe(true)
    expect(r.input.oneLine).toBe('△△市が泊まる人から集める税。')
    expect(r.input.now[0]).toMatchObject({ text: '〇〇省は見直しを始めるとしている。' })
    expect(r.input.view.stances[1].text).toBe('負担を今のまま保つ。')
    expect(r.input.view.paths?.[2].cost).toBe('事務の手間が増える。')
    expect(r.fixed).toBe(4)
    expect(r.why).toEqual({ overstate: 1, date: 1, balance: 2 })
  })

  it('0回・2回以上出る語句は断り、何も当てない（誤りの文に語句・欄の値を出さない）', () => {
    const input = makeInput()
    const r = applyPatches(input, [
      { path: 'what', find: '△△市', to: '◇◇市', why: 'name' },
      { path: 'why', find: '無い語句', to: 'x', why: 'name' },
      { path: 'oneLine', find: '作り物の', to: '', why: 'overstate' },
    ])
    expect(r.ok).toBe(false)
    expect(codes(r)).toEqual([
      ['patches.0', 'patch:ambiguous'],
      ['patches.1', 'patch:not-found'],
    ])
    expect(r.input).toBe(input)
    expect(r.fixed).toBe(0)
    for (const e of r.errors) {
      expect(e.message).not.toContain('△△市')
      expect(e.message).not.toContain('無い語句')
    }
  })

  it('つながる言葉の一行: 辞書に無い語（new）の時は new の中の一行を直す', () => {
    const r = apply([
      { path: 'related.1.line', find: 'お金', to: '代金', why: 'term' },
      { path: 'related.0.line', find: 'こと', to: '事', why: 'term' },
    ])
    expect(r.ok).toBe(true)
    expect(r.input.related[1]).toEqual({ new: { key: '宿の代金', term: '宿の代金', aliases: [], line: '泊まる所に払う代金。' } })
    expect(r.input.related[0]).toEqual({ termId: 'tobservation01', line: 'ほかの土地を訪ねる事。' })
  })
})

describe('set（決まった値・文・null・並び・真偽）', () => {
  it('決まった値（subject・field・basis の by・文の種類・立場の向き）は決まった値の並びの中だけ', () => {
    const r = apply([
      { path: 'field', set: 'law', why: 'pick' },
      { path: 'basis.what.by', set: 'mixed', why: 'knowledge' },
      { path: 'now.0.t', set: 'ai', why: 'notInSource' },
      { path: 'view.stances.2.lean', set: 'keep', why: 'balance' },
    ])
    expect(r.ok).toBe(true)
    expect(r.input.field).toBe('law')
    expect(r.input.basis.what.by).toBe('mixed')
    expect(r.input.now[0].t).toBe('ai')
    expect(r.input.view.stances[2].lean).toBe('keep')
    expect(codes(apply([{ path: 'field', set: 'sports', why: 'pick' }]))).toEqual([['patches.0', 'patch:value']])
    expect(codes(apply([{ path: 'subject', set: 3, why: 'pick' }]))).toEqual([['patches.0', 'patch:value']])
  })

  it("文の種類（now.n.t）は 'ai' と 'point' にだけできる（checked にする道は無い・文の無い所は ai にできない）", () => {
    const r = apply([
      { path: 'now.0.t', set: 'point', why: 'notInSource' },
      { path: 'now.1.t', set: 'point', why: 'knowledge' },
    ])
    expect(r.ok).toBe(true)
    expect(r.input.now.map((p) => p.t)).toEqual(['point', 'point', 'point'])
    // ai の文には refs の欄が無いので、checked にしても組み立てで必ず断られる（照合の1回をむだにしない）
    expect(codes(apply([{ path: 'now.1.t', set: 'checked', why: 'notInSource' }]))).toEqual([['patches.0', 'patch:value']])
    expect(codes(apply([{ path: 'now.0.t', set: 'checked', why: 'notInSource' }]))).toEqual([['patches.0', 'patch:value']])
    // point には文が無い
    expect(codes(apply([{ path: 'now.2.t', set: 'ai', why: 'knowledge' }]))).toEqual([['patches.0', 'patch:value']])
  })

  it("いま世界では の文を決まった文（{ t: 'point' }）に替える。ほかの形のまとまりは入れない", () => {
    const r = apply([{ path: 'now.1', set: { t: 'point' }, why: 'knowledge' }])
    expect(r.ok).toBe(true)
    expect(r.input.now[1]).toEqual({ t: 'point' })
    expect(codes(apply([{ path: 'now.1', set: { t: 'ai', text: 'x' }, why: 'knowledge' }]))).toEqual([
      ['patches.0', 'patch:value'],
    ])
  })

  it('控えの ref の並び・別名を丸ごと替える。null にできる欄・真偽の欄', () => {
    const r = apply([
      { path: 'backing', set: ['m1', 'm2', 'm3'], why: 'notInSource' },
      { path: 'now.0.refs', set: ['m3'], why: 'notInSource' },
      { path: 'related.1.new.aliases', set: ['宿代'], why: 'term' },
      { path: 'view.split', set: '負担の分け方で分かれます。', why: 'balance' },
      { path: 'asOf', set: null, why: 'knowledge' },
      { path: 'aiIsParty', set: true, why: 'knowledge' },
    ])
    expect(r.ok).toBe(true)
    expect(r.input.backing).toEqual(['m1', 'm2', 'm3'])
    expect(r.input.now[0]).toMatchObject({ refs: ['m3'] })
    expect(r.input.related[1]).toMatchObject({ new: { aliases: ['宿代'] } })
    expect(r.input.view.split).toBe('負担の分け方で分かれます。')
    expect(r.input.asOf).toBeNull()
    expect(r.input.aiIsParty).toBe(true)
    expect(codes(apply([{ path: 'backing', set: 'm1', why: 'rule' }]))).toEqual([['patches.0', 'patch:value']])
    expect(codes(apply([{ path: 'aiIsParty', set: 'yes', why: 'rule' }]))).toEqual([['patches.0', 'patch:value']])
    expect(codes(apply([{ path: 'what', set: null, why: 'rule' }]))).toEqual([['patches.0', 'patch:value']])
  })

  it('きっかけ・順位・種類・見出しの語の指し方・無い欄は直せない', () => {
    for (const p of [
      { path: 'trigger', set: 'c0002', why: 'pick' },
      { path: 'rank', set: 2, why: 'pick' },
      { path: 'kind', set: 'staple', why: 'pick' },
      { path: 'word.termId', set: 'tzzzzzzzzzzzz', why: 'pick' },
      { path: 'searchQuery', set: 'x', why: 'rule' },
      { path: 'related.0', set: 'x', why: 'term' },
    ])
      expect([p.path, codes(apply([p]))]).toEqual([p.path, [['patches.0', 'patch:path']]])
    // 辞書にある見出しの語に、new の欄は無い
    expect(codes(apply([{ path: 'word.new.term', set: '〇〇', why: 'term' }]))).toEqual([['patches.0', 'patch:path']])
    expect(codes(apply([{ path: 'trigger', find: 'c', to: 'd', why: 'pick' }]))).toEqual([['patches.0', 'patch:path']])
  })
})

describe('remove（並びの要素を消す）', () => {
  it('並びの番号は当てる前の番号（前の要素を消しても、後ろの番号はずれない）', () => {
    const r = apply([
      { path: 'now.0', remove: true, why: 'notInSource' },
      { path: 'now.1.text', find: 'ほかの市', to: 'よその市', why: 'name' },
      { path: 'related.2', remove: true, why: 'term' },
    ])
    expect(r.ok).toBe(true)
    expect(r.input.now).toEqual([{ t: 'ai', text: 'よその市でも似た動きがありました。' }, { t: 'point' }])
    expect(r.input.related.length).toBe(2)
    expect(r.fixed).toBe(3)
  })

  it('消す要素の中は直せない・消せない（直す所の順に関わらず）。同じ要素を2回消すのは断る', () => {
    expect(
      codes(
        apply([
          { path: 'now.0.text', find: '始めた', to: '始める', why: 'date' },
          { path: 'now.0', remove: true, why: 'notInSource' },
        ]),
      ),
    ).toEqual([['patches.0', 'patch:conflict']])
    expect(
      codes(
        apply([
          { path: 'now.0.refs.1', remove: true, why: 'notInSource' },
          { path: 'now.0', remove: true, why: 'notInSource' },
        ]),
      ),
    ).toEqual([['patches.0', 'patch:conflict']])
    expect(
      codes(
        apply([
          { path: 'related.1', remove: true, why: 'term' },
          { path: 'related.1', remove: true, why: 'term' },
        ]),
      ),
    ).toEqual([['patches.1', 'patch:conflict']])
  })

  it('要素を消す並び（とその親）を、同じ回に set で丸ごと替えるのは断る（直す所の順に関わらず）', () => {
    for (const pair of [
      [
        { path: 'backing', set: ['m1', 'm3'], why: 'notInSource' },
        { path: 'backing.1', remove: true, why: 'notInSource' },
      ],
      [
        { path: 'now.0.refs.0', remove: true, why: 'notInSource' },
        { path: 'now.0.refs', set: ['m2'], why: 'notInSource' },
      ],
      [
        { path: 'now.0', set: { t: 'point' }, why: 'notInSource' },
        { path: 'now.0.refs.1', remove: true, why: 'notInSource' },
      ],
      [
        { path: 'view.paths', set: null, why: 'balance' },
        { path: 'view.paths.0', remove: true, why: 'balance' },
      ],
    ]) {
      const r = apply(pair)
      const setAt = pair.findIndex((p) => 'set' in p)
      expect([pair[setAt].path, codes(r)]).toEqual([pair[setAt].path, [[`patches.${setAt}`, 'patch:conflict']]])
      expect(r.input).toEqual(makeInput())
    }
    // 別の並びなら当たる（now.1 の文を point にして、now.0 の refs の1つを消す）
    const ok = apply([
      { path: 'now.1', set: { t: 'point' }, why: 'knowledge' },
      { path: 'now.0.refs.1', remove: true, why: 'notInSource' },
    ])
    expect(ok.ok).toBe(true)
    expect(ok.input.now.slice(0, 2)).toEqual([
      { t: 'checked', text: '〇〇省は見直しを始めたとしている。', refs: ['m1'] },
      { t: 'point' },
    ])
  })

  it('消せない物（並びの要素でない・無い番号・remove が true でない）', () => {
    expect(codes(apply([{ path: 'view.split', remove: true, why: 'rule' }]))).toEqual([['patches.0', 'patch:path']])
    expect(codes(apply([{ path: 'now.9', remove: true, why: 'rule' }]))).toEqual([['patches.0', 'patch:path']])
    expect(codes(apply([{ path: 'now.0', remove: 'yes', why: 'rule' }]))).toEqual([['patches.0', 'patch:value']])
  })

  it('立場を消すと、その立場の進む先も消し、残る進む先の stance の番号を詰める', () => {
    const r = apply([{ path: 'view.stances.0', remove: true, why: 'balance' }])
    expect(r.ok).toBe(true)
    expect(r.input.view.stances.map((s) => s.name)).toEqual(['今の仕組みを保つ立場', '別の立場'])
    expect(r.input.view.paths).toEqual([
      { stance: 0, gain: '負担のまま。', cost: '財源が足りない。' },
      { stance: 1, gain: '使い道が分かる。', cost: '手間が増える。' },
    ])
  })

  it('裏付けを消すと、その控えを指す refs（いま世界では・立場・basis）も外す', () => {
    const r = apply([{ path: 'backing.1', remove: true, why: 'notInSource' }])
    expect(r.ok).toBe(true)
    expect(r.input.backing).toEqual(['m1'])
    expect(r.input.now[0]).toMatchObject({ refs: ['m1'] })
    expect(r.input.view.stances[0].refs).toEqual([])
    expect(r.input.basis.what.refs).toEqual(['m1'])
  })
})

describe('直す所の形', () => {
  it('訳（why）の無い・知らない訳・道の無い・形の分からない直す所は断る', () => {
    expect(codes(apply([{ path: 'oneLine', find: '税', to: '金' }]))).toEqual([['patches.0', 'patch:why']])
    expect(codes(apply([{ path: 'oneLine', find: '税', to: '金', why: 'typo' }]))).toEqual([['patches.0', 'patch:why']])
    expect(codes(apply([{ path: '', set: 1, why: 'rule' }]))).toEqual([['patches.0', 'patch:path']])
    expect(codes(apply([{ path: 'oneLine', why: 'rule' }]))).toEqual([['patches.0', 'patch:kind']])
    expect(codes(apply([null]))).toEqual([['patches.0', 'patch:kind']])
  })

  it('段階2までの強調の入れ替え・確かめられなかった点を足す物は無くした（直せない）', () => {
    expect(codes(apply([{ path: 'emphasis.summary', emphasis: ['税'] }]))).toEqual([['patches.0', 'patch:why']])
    expect(codes(apply([{ path: 'unverified', add: 'x', why: 'rule' }]))).toEqual([['patches.0', 'patch:kind']])
  })

  it(`1回に${PATCHES_MAX}まで`, () => {
    const many = Array.from({ length: PATCHES_MAX + 1 }, () => ({ path: 'aiIsParty', set: true, why: 'knowledge' }))
    expect(codes(apply(many))).toEqual([['patches', 'patch:count']])
  })
})
