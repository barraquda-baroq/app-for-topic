// 比べる（equal）と指紋（hash）の確かめ（docs/SPEC.md の 7.7）。hashJson は DS・NS と同じ値になること（段階3のコネクタと同じ計算）、
// 名札の短い指紋（fingerprint）が [0-9a-z] だけの決まった字数で、同じ材料なら同じ・違えば違う値になること。
// 段階3: 指紋と名札の決め打ちの値（fingerprint・termIdOf・topicIdOf ほか）。アプリとコネクタが同じ id を作る事を、計算の中身が変わったら
// 落ちる形で止める（段階3の設計の 6.1 の B1）。出典に著者の欄を書いた言葉だけ指紋が変わる。言葉の版（作り直しの設計の 2.2）で、表 topics の1件を
// 言葉（WordItem）にし、指紋に入れない欄に前に届けた日（prevDate）を足したので、言葉の id の決め打ちの値を作り直した
import { describe, expect, it } from 'vitest'
import { contentEqual, deepEqual, stableStringify } from './equal'
import { cyrb53, fingerprint, hashJson, recordHash } from './hash'
import { correctionIdOf, editionFailIdOf, termIdOf, topicIdOf } from './ids'
import type { WordItem } from './types'

describe('比べる（equal。DS から）', () => {
  it('キーの順と undefined の項目は問わない', () => {
    expect(deepEqual({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true)
    expect(deepEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true)
    expect(deepEqual([1, 2], [2, 1])).toBe(false)
    expect(deepEqual({ a: [] }, { a: {} })).toBe(false)
  })

  it('stableStringify はキーを並べ替え、undefined を書かない', () => {
    expect(stableStringify({ b: 1, a: { d: undefined, c: [undefined, 'x'] } })).toBe('{"a":{"c":[null,"x"]},"b":1}')
    expect(stableStringify(undefined)).toBe('null')
    expect(stableStringify('与党')).toBe('"与党"')
  })

  it('contentEqual は updatedAt を除いて比べる', () => {
    expect(contentEqual({ id: 'a', on: true, updatedAt: 1 }, { id: 'a', on: true, updatedAt: 2 })).toBe(true)
    expect(contentEqual({ id: 'a', on: true }, { id: 'a', on: false })).toBe(false)
    expect(contentEqual(null, undefined)).toBe(true)
  })
})

describe('指紋（hash。DS から）', () => {
  it('DS・NS の hashJson と同じ値（同じ計算を段階3のコネクタでも使う）', () => {
    expect(hashJson('')).toBe('26c8wzs8fs1.kz98hrb9of.0')
    expect(hashJson('{"a":1}')).toBe('17n1rz14gl4.1nu9hiboiee.7')
    expect(hashJson('打ち合わせ')).toBe('xow8mnkvg3.4qwptymhx6.5')
    expect(hashJson(null)).toBe('')
  })

  it('外側の文書の hash はキーの順で変わらない', () => {
    expect(recordHash({ b: 2, a: 1 })).toBe(recordHash({ a: 1, b: 2 }))
    expect(recordHash({ a: 1 })).toBe(hashJson('{"a":1}'))
  })
})

describe('名札の短い指紋（fingerprint）', () => {
  it('[0-9a-z] だけの決まった字数（8字・12字）', () => {
    for (const s of ['', 'a', '{"a":1}', '〇〇市で新しい橋が開通', '𠮷野家'.repeat(50)]) {
      expect(fingerprint(s, 8)).toMatch(/^[0-9a-z]{8}$/)
      expect(fingerprint(s, 12)).toMatch(/^[0-9a-z]{12}$/)
    }
  })

  it('2つの種の cyrb53 の後ろ半分ずつ（hashJson の2つの種と同じ計算）', () => {
    const s = '{"a":1}'
    const a = cyrb53(s, 1).padStart(11, '0')
    const b = cyrb53(s, 2).padStart(11, '0')
    expect(fingerprint(s, 8)).toBe(a.slice(-4) + b.slice(-4))
    expect(fingerprint(s, 12)).toBe(a.slice(-6) + b.slice(-6))
    expect(hashJson(s).startsWith(cyrb53(s, 1))).toBe(true)
  })

  it('同じ材料なら同じ、1字違えば違う。1,000個で重ならない', () => {
    expect(fingerprint('abc', 8)).toBe(fingerprint('abc', 8))
    expect(fingerprint('abc', 8)).not.toBe(fingerprint('abd', 8))
    const seen = new Set<string>()
    for (let i = 0; i < 1000; i++) seen.add(fingerprint(`topic-${i}`, 8))
    expect(seen.size).toBe(1000)
  })

  it('字数が 1〜22 でなければ投げる', () => {
    expect(() => fingerprint('a', 0)).toThrow()
    expect(() => fingerprint('a', 23)).toThrow()
    expect(fingerprint('a', 22)).toMatch(/^[0-9a-z]{22}$/)
  })
})

describe('指紋と名札の決め打ちの値（段階3。アプリとコネクタで同じ値）', () => {
  /** 決め打ちの値を作る、作り物の言葉（中身は作り物。社は作り物の一覧の名前、URL は https://example.com/…。言葉の版の形） */
  const word: WordItem = {
    id: '',
    v: 2,
    createdAt: 0,
    by: 'connector',
    ai: 'claude',
    model: 'fake-writer-model',
    runId: 'r202611151016-abcd',
    editionId: '2026-11-15-12',
    rank: 1,
    kind: 'trend',
    subject: 'term',
    field: 'economy',
    word: '〇〇税',
    termId: termIdOf('〇〇税'),
    reading: 'まるまるぜい',
    aliases: [],
    asOf: null,
    oneLine: '△△市が泊まる人から集める作り物の税。',
    what: '〇〇税は、△△市に泊まる人が払う作り物の税です。',
    why: '集めたお金は観光の案内に使われます。',
    now: [{ t: 'checked', text: '〇〇省は、集め方の見直しを始めたとしている。', refs: [0] }, { t: 'point' }],
    view: { stances: [], split: null, paths: null, note: '数字の読み方に気をつけて読む言葉です。' },
    related: [{ termId: termIdOf('観光'), term: '観光', line: 'ほかの土地を訪ねて楽しむこと。', asOf: null, aliases: [] }],
    trigger: { kind: 'trends', geo: 'JP', term: '〇〇税', at: '2026-11-15T09:00+09:00', url: 'https://example.com/trends' },
    articles: [],
    searchQuery: '〇〇税',
    sources: [
      {
        outlet: '〇〇省',
        title: '作り物の発表',
        url: 'https://example.com/press/1',
        publishedAt: '2026-11-15',
        publishedNote: null,
        via: null,
        readAt: '2026-11-15',
      },
    ],
    basis: { what: { by: 'sources', refs: [0] }, why: { by: 'ai', refs: [] } },
    aiAsOf: '2026-05',
    interest: [],
    prevDate: null,
    check: { claims: 3, fixed: 0, model: 'fake-checker-model' },
  }

  it('fingerprint（8字・12字）', () => {
    expect(fingerprint('〇〇市で新しい橋が開通', 8)).toBe('fca201us')
    expect(fingerprint('〇〇市で新しい橋が開通', 12)).toBe('1hfca29601us')
    expect(fingerprint(stableStringify({ a: 1 }), 8)).toBe('4gl4oiee')
  })

  it('termIdOf（全角と半角・大文字をそろえた key の指紋）', () => {
    expect(termIdOf('与党（日本）')).toBe('tva8w0i6olk75')
    expect(termIdOf('A 党')).toBe('tvvvsr30e4p7r')
    expect(termIdOf('ＡＩ')).toBe('t3z6hb0up5fwd')
    expect(termIdOf('ai')).toBe(termIdOf('ＡＩ'))
  })

  it('topicIdOf（指紋の外の欄（前に届けた日を含む）を変えても同じ。中身・著者の欄を書くと変わる）', () => {
    expect(topicIdOf(word)).toBe('2026-11-15-12-ajzhnl95')
    expect(
      topicIdOf({
        ...word,
        id: '2026-11-15-12-zzzzzzzz',
        model: 'fake-checker-model',
        createdAt: 1,
        runId: 'r202611151816-zzzz',
        prevDate: '2026-10-01',
      }),
    ).toBe('2026-11-15-12-ajzhnl95')
    expect(topicIdOf({ ...word, oneLine: `${word.oneLine}。` })).not.toBe('2026-11-15-12-ajzhnl95')
    expect(topicIdOf({ ...word, sources: [{ ...word.sources[0], author: 'FAKE_著者' }] })).toBe('2026-11-15-12-bxy4oqr3')
  })

  it('訂正・作れなかった印の id', () => {
    expect(correctionIdOf({ topicId: '2026-11-15-12-abcdefgh', text: '作り物の訂正の文' })).toBe(
      '2026-11-15-12-abcdefgh-nvdjvbuu',
    )
    expect(
      editionFailIdOf({ editionId: '2026-11-15-12', runId: 'r202611151016-abcd', reasonKind: 'quota', reason: '作り物の理由' }),
    ).toBe('2026-11-15-12-f2cvhdoq')
  })
})
