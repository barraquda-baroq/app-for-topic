// 言葉から言葉へ（src/domain/wordNet.ts。作り直しの設計の 3.4・D35）: つながる言葉の行き先（1. 30日の内の言葉 → 2. 台帳 → 3. 言葉の箱。
// 同じ語が2つあれば新しい版の方）・前の言葉から（前の版だけ・この語を見出しにした言葉は入れない・古い版から）・本文の中の言葉の候補
// （つながる言葉 → 30日の内の語 → 台帳の語。別名を合わせる・見出しの語は入れない）・知ってるで変わらない（D21）。語は作り物だけ
import { describe, expect, it } from 'vitest'
import { backlinksOf, destinationOf, netTermsOf, wordOfTerm, type NetLedger, type NetWord } from './wordNet'

const w = (
  id: string,
  termId: string,
  word: string,
  related: { termId: string; term: string; aliases?: string[] }[] = [],
  aliases: string[] = [],
): NetWord => {
  const editionId = id.slice(0, 13)
  return {
    id,
    editionId,
    rank: Number(id.slice(-1)) || 1,
    termId,
    word,
    aliases,
    related: related.map((r) => ({ termId: r.termId, term: r.term, aliases: r.aliases ?? [] })),
  }
}

/** 30日の内の言葉（作り物）: 11/20 の〇〇税（つながる言葉に観光・地方の税）、11/22 の観光（つながる言葉に地方の税）、11/29 の地方の税 */
const tax = w('2026-11-20-12-aaaaaaa1', 'ttax', '〇〇税', [
  { termId: 'ttour', term: '観光' },
  { termId: 'tlocal', term: '地方の税', aliases: ['地方税'] },
])
const tour = w('2026-11-22-20-bbbbbbb2', 'ttour', '観光', [{ termId: 'tlocal', term: '地方の税' }], ['ツーリズム'])
const local = w('2026-11-29-12-ccccccc1', 'tlocal', '地方の税', [{ termId: 'tbudget', term: '市の予算' }])
const sameDay = w('2026-11-29-12-ddddddd2', 'tother', '△△条約', [{ termId: 'tlocal', term: '地方の税' }])
const WORDS = [local, sameDay, tour, tax]

describe('destinationOf（つながる言葉を押した時の行き先）', () => {
  it('1. その語を見出しにした言葉が30日の内にあれば、その詳細', () => {
    expect(destinationOf('ttour', WORDS)).toEqual({ kind: 'word', wordId: tour.id })
  })

  it('同じ語を見出しにした言葉が2つあれば、新しい版の方（30日あけて書き直したいま話題の語）', () => {
    const older = w('2026-11-01-12-eeeeeee1', 'ttour', '観光')
    expect(destinationOf('ttour', [older, ...WORDS])).toEqual({ kind: 'word', wordId: tour.id })
    expect(wordOfTerm('ttour', [older, tour])?.id).toBe(tour.id)
  })

  it('2. 無くて、言葉の台帳にあれば言葉の箱（台帳〔問J〕）・3. どちらでもなければ一行の説明の箱', () => {
    const ledger: NetLedger = { has: (id) => id === 'told' }
    expect(destinationOf('told', WORDS, ledger)).toEqual({ kind: 'ledger', termId: 'told' })
    expect(destinationOf('tbudget', WORDS, ledger)).toEqual({ kind: 'note', termId: 'tbudget' })
    expect(destinationOf('tbudget', WORDS)).toEqual({ kind: 'note', termId: 'tbudget' })
  })

  it('30日の内の言葉が台帳より先（台帳にもある語でも、解説へ進む）', () => {
    expect(destinationOf('ttax', WORDS, { has: () => true })).toEqual({ kind: 'word', wordId: tax.id })
  })
})

describe('backlinksOf（前の言葉から）', () => {
  it('この語をつながる言葉に持つ、前の版の言葉（古い版から）。同じ版の言葉は入れない', () => {
    expect(backlinksOf(local, WORDS).map((x) => x.word)).toEqual(['〇〇税', '観光'])
  })

  it('この語そのものを見出しにした言葉・自分は入れない。つながりの無い語は []', () => {
    const again = w('2026-11-10-12-fffffff1', 'tlocal', '地方の税', [{ termId: 'tlocal', term: '地方の税' }])
    expect(backlinksOf(local, [again, ...WORDS]).map((x) => x.word)).toEqual(['〇〇税', '観光'])
    expect(backlinksOf(tax, WORDS)).toEqual([])
  })

  it('同じ版の中は順位の順', () => {
    const a = w('2026-11-21-12-aaaaaaa3', 'ta', '甲', [{ termId: 'tlocal', term: '地方の税' }])
    const b = w('2026-11-21-12-aaaaaaa2', 'tb', '乙', [{ termId: 'tlocal', term: '地方の税' }])
    expect(backlinksOf(local, [a, b, ...WORDS]).map((x) => x.word)).toEqual(['〇〇税', '乙', '甲', '観光'])
  })
})

describe('netTermsOf（本文の中の言葉の候補）', () => {
  it('つながる言葉（並びの順）→ 30日の内に見出しにした語（新しい版から）。見出しの語は入れない', () => {
    expect(netTermsOf(local, WORDS).map((t) => [t.termId, t.term])).toEqual([
      ['tbudget', '市の予算'],
      ['tother', '△△条約'],
      ['ttour', '観光'],
      ['ttax', '〇〇税'],
    ])
  })

  it('同じ語は1つにまとめ、別名を合わせる（つながる言葉の別名と、見出しにした言葉の別名）', () => {
    const got = netTermsOf(tax, WORDS)
    expect(got.find((t) => t.termId === 'ttour')).toEqual({ termId: 'ttour', term: '観光', aliases: ['ツーリズム'] })
    expect(got.find((t) => t.termId === 'tlocal')).toEqual({ termId: 'tlocal', term: '地方の税', aliases: ['地方税'] })
    expect(got.map((t) => t.termId)).not.toContain('ttax')
  })

  it('台帳の語（〔問J〕）を最後に足す。空の語・空の別名は入れない', () => {
    const ledger: NetLedger = {
      has: () => true,
      terms: () => [
        { termId: 'tledger', term: '古い言葉', aliases: ['', '古語'] },
        { termId: 'tempty', term: '', aliases: [] },
      ],
    }
    const got = netTermsOf(local, WORDS, ledger)
    expect(got.at(-1)).toEqual({ termId: 'tledger', term: '古い言葉', aliases: ['古語'] })
    expect(got.map((t) => t.termId)).not.toContain('tempty')
  })

  it('読み手の履歴では決めない（同じ言葉と網なら、いつも同じ答え。知ってる・既読を受け取る道が無い）', () => {
    expect(netTermsOf(local, WORDS)).toEqual(netTermsOf(local, [...WORDS].reverse()))
    expect(backlinksOf(local, WORDS)).toEqual(backlinksOf(local, [...WORDS].reverse()))
  })
})
