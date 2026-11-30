// 言葉の下書きの入力から作る部分の辞書（vault/dictionary.ts の forInput。作り直しの設計の 4.4・頼みの W1b:fix）: 見出しの語・つながる言葉
// （termId と new の key・表記・別名）・定番の元の語（trigger.from）・同じ回の新しい語を入れた部分の辞書で組み立てると、全部の辞書で組み立てた
// 時と同じ答えになる（assembleWord は、指した語とその表記に当たる語しか見ない）。作り物の何日分かの版（fakeInputCasesOf）と、外した語・
// 定番の元の語の場面で確かめる。作り物だけ
import { describe, expect, it } from 'vitest'
import { assembleWord } from '../../../src/domain/assemble'
import { termIdOf } from '../../../src/domain/ids'
import type { WordDraftInput } from '../../../src/domain/input'
import type { TermEntry } from '../../../src/domain/types'
import { makeFakeMonth } from '../../../src/test/fixtures/fakeEditions'
import { fakeInputCasesOf } from '../../../src/test/fixtures/fakeInputs'
import { Dictionary } from '../../src/vault/dictionary'
import { MirrorStore } from '../../src/vault/store'
import { nodeSql } from '../support/nodeSql'

const entry = (key: string, rev = 1, over: Partial<TermEntry> = {}): TermEntry => ({
  termId: termIdOf(key),
  key,
  term: key.replace(/（.*）$/, ''),
  aliases: [],
  explanation: `作り物の説明 ${key} ${rev}`,
  asOf: null,
  rev,
  ...over,
})

function dict(entries: readonly TermEntry[]) {
  const store = new MirrorStore(nodeSql())
  const d = new Dictionary(store)
  d.apply(entries, false)
  return { store, d }
}

describe('forInput（言葉の下書きの入力から作る部分の辞書）', () => {
  it('作り物の何日分かの入力で、部分の辞書は全部の辞書（同じ表から読んだ物）と同じ組み立ての答えになる', () => {
    const m = makeFakeMonth({ until: '2026-11-19', days: 6, untilSlot: '12' })
    const cases = fakeInputCasesOf(m)
    expect(cases.length).toBeGreaterThan(20)
    const made = new Map<unknown, ReturnType<typeof dict>>()
    let checked = 0
    for (const c of cases) {
      let x = made.get(c.ctx.dict)
      if (!x) {
        x = dict([...c.ctx.dict.values()])
        made.set(c.ctx.dict, x)
      }
      const full = new Map(x.store.allTerms().map((e) => [e.termId, e]))
      const part = x.d.forInput(c.input, c.ctx.runEntries ?? [])
      expect(part.size).toBeLessThanOrEqual(full.size)
      const a = assembleWord(c.input, { ...c.ctx, dict: full })
      const b = assembleWord(c.input, { ...c.ctx, dict: part })
      expect(b).toEqual(a)
      checked += 1
    }
    expect(checked).toBe(cases.length)
  })

  it('入れる物: 見出しの語・つながる言葉の termId と new の key の termId・定番の元の語・新しい語の表記に当たる語（外した語も）', () => {
    const head = entry('作り物の見出し')
    const rel = entry('作り物のつながる語')
    const from = entry('作り物の元の語')
    const clash = entry('作り物の重なる語', 1, { aliases: ['作り物の新しい語'] })
    const retired = entry('作り物の外した語', 2, { retired: true })
    const other = entry('作り物のほかの語')
    const { d } = dict([head, rel, from, clash, retired, other])
    const input = {
      word: { termId: head.termId },
      related: [
        { termId: rel.termId, line: '作り物の一行' },
        { new: { key: '作り物の新しい語', term: '作り物の新しい語', aliases: [], line: '作り物の一行' } },
        { termId: retired.termId, line: '作り物の一行' },
      ],
      trigger: { staple: 'deepen', from: from.termId },
    } as unknown as WordDraftInput
    const part = d.forInput(input)
    expect([...part.keys()].sort()).toEqual([head.termId, rel.termId, from.termId, clash.termId, retired.termId].sort())
    expect(part.get(retired.termId)!.retired).toBe(true)
    expect(part.has(other.termId)).toBe(false)
    // 見出しの new: key の termId と、key の添え字を除いた形・表記・別名に当たる語
    const asNew = d.forInput({
      word: { new: { key: '作り物のほかの語（作り物）', term: '作り物の見出し', aliases: ['作り物の元の語'] } },
    })
    expect([...asNew.keys()].sort()).toEqual([head.termId, from.termId, other.termId].sort())
    // 同じ回の新しい語の表記に当たる語も入れる
    const run = d.forInput({ related: [] }, [entry('作り物の回の語', 1, { aliases: ['作り物のつながる語'] })])
    expect([...run.keys()]).toContain(rel.termId)
    // 形の違う入力でも投げない
    expect(d.forInput({ word: 'x', related: 'y', trigger: 3 }).size).toBe(0)
  })
})
