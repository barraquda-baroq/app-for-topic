// 作り物の版の言葉 → 書く係の入力 → 組み立て（作り直しの設計の 4.4・9.2 の W1c・10. の「単体」）: 作り物の版の言葉を、記録と控えから
// 言葉の下書き（WordDraftInput）と組み立ての手がかり（WordAssembleContext）に戻して組み立てる（src/domain/assemble.ts の assembleWord）と、
// 作り物と同じ id・同じ記録・同じ辞書に足す語になる（コネクタの組み立て・作り物の版・アプリの3つの形が1つの所で合う）。
// 何日分かの版では、前の版までの辞書（termId で指す語・掘り下げで rev を上げる語）と、同じ回の前の下書きで足した語（runEntries）も同じになる。
import { describe, expect, it } from 'vitest'
import { assembleWord } from '../../domain/assemble'
import { deepEqual } from '../../domain/equal'
import { termIdOf } from '../../domain/ids'
import { dictionaryOf } from '../../domain/terms'
import type { TermEntry } from '../../domain/types'
import { FAKE_TOPIC_SCENES, makeFakeEdition, makeFakeMonth } from './fakeEditions'
import {
  FAKE_BODY_CHARS,
  fakeAssembleContextOf,
  fakeCandidateRefOf,
  fakeInputCasesOf,
  fakeInputOf,
  fakeMaterialRefOf,
  type FakeInputCase,
} from './fakeInputs'
import { FAKE_CREDIT_OUTLETS, FAKE_MAKER } from './fakeOutlets'
import { makeSampleWord, sampleWordKept } from './sampleWord'

const ed = makeFakeEdition({ date: '2026-11-15', slot: '12', seed: 'test' })
const ed20 = makeFakeEdition({ date: '2026-11-15', slot: '20', seed: 'test' })
const month = makeFakeMonth({ until: '2026-11-15', days: 8 })

const roundTrip = (c: FakeInputCase) => assembleWord(c.input, c.ctx)

/** 同じ語の entry を1つにする（見出しにした語の、読みのある物を選ぶ。コネクタが辞書の束を作る時と同じ） */
function merged(list: readonly TermEntry[]): TermEntry[] {
  const out = new Map<string, TermEntry>()
  for (const e of list) {
    const had = out.get(e.termId)
    if (!had || (had.reading === undefined && e.reading !== undefined)) out.set(e.termId, e)
  }
  return [...out.values()].sort((a, b) => (a.termId < b.termId ? -1 : 1))
}

describe('作り物の版の言葉 → 入力 → 組み立て', () => {
  it('1つの版の5語: 断る物も知らせる物も無く、作り物と同じ記録・同じ辞書に足す語になる（12:00版と20:00版）', () => {
    for (const src of [ed, ed20]) {
      const cases = fakeInputCasesOf(src)
      expect(cases.map((c) => c.word.rank)).toEqual([1, 2, 3, 4, 5])
      for (const c of cases) {
        const r = roundTrip(c)
        expect([c.word.id, r.errors, r.warnings]).toEqual([c.word.id, [], []])
        expect([c.word.id, deepEqual(r.word, c.word)]).toEqual([c.word.id, true])
        expect(r.word?.id).toBe(c.word.id)
        expect(r.termEntries).toEqual(c.entries)
      }
    }
  })

  it('何日分かの版も同じ（前の版の語を termId で指す・掘り下げで辞書の rev を上げる・同じ回の前の下書きの語を重ねる）', () => {
    const cases = fakeInputCasesOf(month)
    expect(cases).toHaveLength(month.editions.length * 5)
    for (const c of cases) {
      const r = roundTrip(c)
      expect([c.word.id, r.errors, r.warnings]).toEqual([c.word.id, [], []])
      expect([c.word.id, deepEqual(r.word, c.word)]).toEqual([c.word.id, true])
      expect(r.termEntries).toEqual(c.entries)
    }
    // 前の版の語は termId で指す（掘り下げの見出し・1つ前の版の2位のつながる言葉・一般の語）
    const newest = cases.slice(-5)
    expect(newest[FAKE_TOPIC_SCENES.deepen - 1].input.word).toEqual({ termId: newest[FAKE_TOPIC_SCENES.deepen - 1].word.termId })
    const deepenEntry = newest[FAKE_TOPIC_SCENES.deepen - 1].entries.find((e) => e.termId === month.scenes.changingTerm.termId)
    expect(deepenEntry?.rev).toBe(2)
    expect(
      newest[FAKE_TOPIC_SCENES.staple - 1].input.related.some(
        (r) => 'termId' in r && r.termId === month.scenes.net.toWord.termId,
      ),
    ).toBe(true)
  })

  it('版ごとに組み立ての辞書に足す語を1つにすると、辞書の束の語と同じ（同じ回でつながる言葉に足した語を見出しにした時は、読みのある方）', () => {
    for (const src of [ed, month]) {
      const editions = 'editions' in src ? src.editions : [src]
      const cases = fakeInputCasesOf(src)
      for (const e of editions) {
        const terms = cases.filter((c) => c.word.editionId === e.edition.id).flatMap((c) => roundTrip(c).termEntries)
        expect(merged(terms)).toEqual(merged(e.termPack.entries))
      }
    }
    // いちばん古い版（と1つの版だけの時）は、1位のつながる言葉で足した語を、同じ回の4位で見出しにする（どちらも rev 1）
    const own = ed.topics[FAKE_TOPIC_SCENES.deepen - 1].termId
    const both = fakeInputCasesOf(ed).flatMap((c) => c.entries.filter((x) => x.termId === own))
    expect(both.map((x) => [x.rev, x.reading !== undefined])).toEqual([
      [1, false],
      [1, true],
    ])
    expect(ed.termPack.entries.find((x) => x.termId === own)?.reading).toBe(ed.topics[FAKE_TOPIC_SCENES.deepen - 1].reading)
  })

  it('入力に、記録にしか無い物（URL・id・版・回・model・道しるべ・急上昇の語・前に届けた日・AI の知識の時点・照合の数）が入っていない', () => {
    for (const c of [...fakeInputCasesOf(ed), ...fakeInputCasesOf(month)]) {
      const json = JSON.stringify(c.input)
      expect(json).not.toContain('https://')
      expect(json).not.toContain(FAKE_MAKER)
      for (const k of ['id', 'editionId', 'runId', 'model', 'articles', 'sources', 'prevDate', 'aiAsOf', 'check', 'interest'])
        expect([c.word.id, k, json.includes(`"${k}":`)]).toEqual([c.word.id, k, false])
    }
  })

  it('利害の断りの maker は、作り手の名前の照らし合わせの一覧を渡した時だけ付く（急上昇の語・道しるべの題から。書く係の入力には無い）', () => {
    const [first, second] = fakeInputCasesOf(ed)
    for (const c of [first, second]) {
      const r = assembleWord(c.input, { ...c.ctx, makers: undefined })
      expect(r.errors).toEqual([])
      expect(r.word?.interest).toEqual(c.word.interest.filter((x) => x !== 'maker'))
    }
  })

  it('控えが無いと断る（資料の控え・候補の控え。値を引かない）', () => {
    const c = fakeInputCasesOf(ed)[0]
    const noMaterial = assembleWord(c.input, { ...c.ctx, material: () => null })
    expect(noMaterial.word).toBeNull()
    expect(noMaterial.errors.map((e) => [e.path, e.code])).toEqual(
      expect.arrayContaining([
        ['backing.0', 'source-unknown'],
        ['backing.1', 'source-unknown'],
      ]),
    )
    const noCandidate = assembleWord(c.input, { ...c.ctx, candidate: () => null })
    expect(noCandidate.errors.map((e) => [e.path, e.code])).toEqual([['trigger', 'trigger-unknown']])
  })
})

describe('入力の作り方（見本の言葉）', () => {
  const w = makeSampleWord()
  const kept = sampleWordKept()

  it('辞書が空の時は、見出しの語・つながる言葉を辞書に無い語（new）で指す。辞書にあれば termId', () => {
    const { input } = fakeInputOf(w, kept, new Map())
    expect(input.word).toEqual({ new: { key: w.word, term: w.word, aliases: w.aliases, reading: w.reading, asOf: w.asOf } })
    expect(input.related.map((r) => ('new' in r ? r.new.term : null))).toEqual(w.related.map((r) => r.term))
    const dict = dictionaryOf([{ entries: kept.entries }])
    const again = fakeInputOf(w, kept, dict).input
    expect(again.word).toEqual({ termId: w.termId })
    expect(again.related).toEqual(w.related.map((r) => ({ termId: r.termId, line: r.line })))
  })

  it('裏付け・いま世界では・basis の refs は資料の控えの ref、拾ったきっかけは候補の控えの ref。控えは記録の出典から', () => {
    const { input, materials, candidates } = fakeInputOf(w, kept, new Map())
    expect(input.backing).toEqual([fakeMaterialRefOf(1, 0), fakeMaterialRefOf(1, 1)])
    expect(input.now[0]).toMatchObject({ t: 'checked', refs: [fakeMaterialRefOf(1, 0)] })
    expect(input.basis.what).toEqual({ by: 'sources', refs: [fakeMaterialRefOf(1, 1)] })
    expect(input.trigger).toBe(fakeCandidateRefOf(1))
    expect(input.aiIsParty).toBe(false)
    expect(input.searchExtra).toBeNull()
    expect(materials.get('m0101')).toEqual({
      url: w.sources[0].url,
      title: w.sources[0].title,
      published: w.sources[0].publishedAt,
      bodyChars: FAKE_BODY_CHARS,
      read: true,
      outlet: FAKE_CREDIT_OUTLETS.site,
      fetchedAt: expect.any(Number),
      body: expect.any(String),
    })
    const cand = candidates.get('c01')
    expect(cand).toMatchObject({ kind: 'trends', term: w.word, url: w.trigger.kind === 'trends' ? w.trigger.url : '' })
    expect(cand && 'articles' in cand ? cand.articles : []).toEqual(w.articles)
  })

  it('急上昇の時刻は、控えがミリ秒でも配信の pubDate の文字でも、記録は日本時間の秒なしの形', () => {
    const [first, second] = fakeInputCasesOf(ed)
    const at = (c: FakeInputCase) => (c.ctx.candidate(fakeCandidateRefOf(c.word.rank)) as { at: unknown }).at
    expect(typeof at(first)).toBe('number')
    expect(at(second)).toMatch(/ GMT$/)
    for (const c of [first, second]) expect(roundTrip(c).word?.trigger).toEqual(c.word.trigger)
  })

  it('探す語に足した言葉は searchExtra に戻る。定番は種類と元の語の termId', () => {
    const cases = fakeInputCasesOf(ed)
    const person = cases[FAKE_TOPIC_SCENES.person - 1]
    expect(person.input.searchExtra).toBe('〇〇大臣')
    expect(person.input.trigger).toBe(fakeCandidateRefOf(FAKE_TOPIC_SCENES.person))
    const deepen = cases[FAKE_TOPIC_SCENES.deepen - 1]
    expect(deepen.input.trigger).toEqual({ staple: 'deepen', from: ed.topics[0].termId })
    expect(cases[FAKE_TOPIC_SCENES.staple - 1].input.trigger).toEqual({ staple: 'field', from: null })
  })

  it('見本の言葉は、edit で欄を変えると id を中身から作り直す（毎回新しい写し）', () => {
    const changed = makeSampleWord((x) => {
      x.oneLine = `${x.oneLine.slice(0, -1)}です。`
    })
    expect(changed.id).not.toBe(w.id)
    expect(makeSampleWord()).toEqual(w)
    expect(w.termId).toBe(termIdOf(w.word))
    const fi = fakeInputOf(changed, kept, new Map())
    const r = assembleWord(fi.input, fakeAssembleContextOf(changed, fi, { dict: new Map() }))
    expect(r.errors).toEqual([])
    expect(r.word?.id).toBe(changed.id)
  })
})
