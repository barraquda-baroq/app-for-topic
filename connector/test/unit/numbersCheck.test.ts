// 機械の照らし（作り直しの設計の 4.4 の「確かめる所」。vault/numbersCheck.ts）: 全角・半角・桁の区切り・「万」「億」と数字の組み合わせ・和暦と
// 西暦の日付をそろえる。1段目は出典つきの文（いま世界では の checked の文）だけを、その文の refs の控えで照らす（ほかの欄・ほかの控えは
// 見ない）。2段目は AI の知識で書いた欄（by が ai・mixed の どういうもの？・なぜ大事？、いま世界では の ai の文、AI の見方）の数字・日付の
// 一覧。3段目（写しの疑い）は入口だけ（辞典の控えが無い間は何もしない）。直しはしない。作り物の文だけ
import { describe, expect, it, vi } from 'vitest'
import type { WordDraftInput } from '../../../src/domain/input'
import { aiFields, aiNumbers, copySuspects, haystackKeys, missingNumbers, numberTokens } from '../../src/vault/numbersCheck'
import { draftInput, fill } from '../support/drafts'

// support/drafts が読む Vault の部品のうち、決まりの文（guide/select.ts）は W4c まで読み込みで落ちるので差し替える
vi.mock('../../src/guide/select', async () => (await import('../support/guideStub')).selectGuideStub())
const keysOf = (text: string) => numberTokens(text).map((t) => t.need)

describe('数字と日付をそろえる', () => {
  it('全角・半角と桁の区切り（, ，）は同じ数', () => {
    const hay = haystackKeys(['作り物の数は１２，０００人だった'])
    expect(keysOf('作り物の数は12,000人')).toEqual([['n:12000']])
    expect(hay.has('n:12000')).toBe(true)
  })

  it('「万」「億」「兆」と数字の組み合わせは値でそろえる', () => {
    expect(keysOf('3万2,000円')).toEqual([['n:32000']])
    expect(keysOf('1.5億円')).toEqual([['n:150000000']])
    expect(keysOf('1億2000万円')).toEqual([['n:120000000']])
    expect(haystackKeys(['32000円']).has('n:32000')).toBe(true)
  })

  it('和暦と西暦の日付・元年・年月・年・月日・日・月・時刻', () => {
    expect(numberTokens('令和8年11月19日')[0].keys).toContain('d:2026-11-19')
    expect(numberTokens('令和元年5月1日')[0].keys).toContain('d:2019-5-1')
    expect(numberTokens('平成31年4月30日')[0].keys).toContain('d:2019-4-30')
    expect(keysOf('2026/11/19')).toEqual([['d:2026-11-19', 'md:11-19']])
    expect(keysOf('2026-11')).toEqual([['ym:2026-11']])
    expect(keysOf('令和8年')).toEqual([['y:2026']])
    expect(keysOf('11月19日')).toEqual([['md:11-19']])
    expect(keysOf('15日に')).toEqual([['day:15']])
    expect(keysOf('来年3月までに')).toEqual([['mon:3']])
    expect(keysOf('10時30分に発表')).toEqual([['t:10:30']])
    expect(keysOf('10:30に発表')).toEqual([['t:10:30']])
  })

  it('1桁の数は、すぐ後が割・%・倍の時だけ見る（文の中の数でふくらませない）', () => {
    expect(keysOf('3つの点')).toEqual([[]])
    expect(keysOf('2割ほど')).toEqual([['n:2']])
    expect(keysOf('5%増えた')).toEqual([['n:5']])
    expect(keysOf('2.5倍')).toEqual([['n:2.5']])
  })
})

describe('1段目: 出典つきの文の数字と日付で、その文の refs の控えに見当たらない物', () => {
  const body = '〇〇市は令和8年11月15日、作り物の橋の長さを320メートルにすると決めた。費用は3万2,000円。渋滞は2割ほど減る見通し。'
  const other = '△△町は令和8年11月16日、作り物の道の長さを450メートルにすると決めた。'
  const texts = new Map([
    ['c0001', [body]],
    ['c0002', [other]],
  ])
  const textsOf = (ref: string) => texts.get(ref) ?? []

  it('checked の文だけを、その文の refs の控えで照らす（欄の道つき・下書きの文字のまま・同じ欄の同じ文字は1つ）', () => {
    const input = draftInput(1, {
      what: '作り物の橋の長さは330メートルと決まった言葉です。',
      why: '作り物の費用は4万円ほどといわれます。',
      now: [
        {
          t: 'checked',
          text: '〇〇市は2026年11月15日、橋の長さを320メートルにした。費用は32,000円。渋滞は3割、さらに3割ほど減る。',
          refs: ['c0001'],
        },
        { t: 'checked', text: '△△町は11月16日に、作り物の道の長さを320メートルにした。', refs: ['c0002'] },
        { t: 'ai', text: '作り物の橋は999メートルが多いといわれます。' },
        { t: 'point' },
      ],
    })
    expect(missingNumbers(input, textsOf)).toEqual([
      { path: 'now.0.text', text: '3' },
      // 2つ目の文は c0002 だけで照らす（c0001 の 320 は見ない）
      { path: 'now.1.text', text: '320' },
    ])
  })

  it('refs の無い控え・引けない控えは、何も見当たらない', () => {
    const input = draftInput(1, {
      now: [{ t: 'checked', text: '〇〇市は320メートルにした。', refs: ['c0009'] }, { t: 'point' }],
    })
    expect(missingNumbers(input, textsOf)).toEqual([{ path: 'now.0.text', text: '320' }])
  })

  it('下書きが年月日で、資料が月日だけでも、月日が合えば見当たる事にする（年まで確かめるのは照合の係）', () => {
    const at = (text: string): WordDraftInput =>
      draftInput(1, { now: [{ t: 'checked', text: `作り物の会議は${text}に開く。`, refs: ['c0003'] }, { t: 'point' }] })
    const of = (t: string) => (ref: string) => (ref === 'c0003' ? [t] : [])
    expect(missingNumbers(at('2026年11月20日'), of('作り物の会議は11月20日に開く。'))).toEqual([])
    expect(missingNumbers(at('2026年11月20日'), of('作り物の会議は11月21日に開く。'))).toEqual([
      { path: 'now.0.text', text: '2026年11月20日' },
    ])
  })
})

describe('2段目: AI の知識で書いた欄の数字と日付', () => {
  it('by が ai・mixed の欄・ai の文・AI の見方を並べ、by が sources の欄・checked の文・一言で・つながる言葉は並べない', () => {
    const input = draftInput(1, {
      oneLine: fill('作り物の言葉で 11 字', 35),
      what: '作り物の橋は2020年に決まった言葉です。',
      why: '作り物の費用は4万円ほどといわれます。費用は4万円ほど。',
      now: [
        { t: 'checked', text: '〇〇市は320メートルにしたとしています。', refs: ['c0001'] },
        { t: 'ai', text: '作り物の橋は1999年ごろから話し合われてきました。' },
        { t: 'point' },
      ],
      basis: { what: { by: 'sources', refs: ['c0001'] }, why: { by: 'mixed', refs: ['c0001'] } },
    })
    const base = input.view
    input.view = {
      ...base,
      stances: [{ ...base.stances[0], text: '2割の渋滞が減るとみる立場です。' }, base.stances[1]],
      split: '費用が3倍になるかで分かれます。',
      paths: [{ ...base.paths![0], gain: '10分早く着きます。' }, base.paths![1]],
    }
    expect(aiFields(input).map((f) => f.path)).toEqual(
      expect.arrayContaining(['why', 'now.1.text', 'view.split', 'view.paths.0.gain']),
    )
    expect(aiFields(input).map((f) => f.path)).not.toContain('what')
    expect(aiNumbers(input)).toEqual([
      { path: 'why', text: '4万' },
      { path: 'now.1.text', text: '1999年' },
      { path: 'view.stances.0.text', text: '2' },
      { path: 'view.split', text: '3' },
      { path: 'view.paths.0.gain', text: '10' },
    ])
    // what を AI の知識にすると、what の数字も並べる
    expect(aiNumbers({ ...input, basis: { ...input.basis, what: { by: 'ai', refs: [] } } })[0]).toEqual({
      path: 'what',
      text: '2020年',
    })
  })
})

describe('3段目: 写しの疑い（入口だけ）', () => {
  it('辞典の控えが無い間は何もしない（中身は辞典の塊 W5d で足す）', () => {
    expect(copySuspects(draftInput(1), [])).toEqual([])
    expect(copySuspects(draftInput(1), ['作り物の辞典の本文'])).toEqual([])
  })

  it('haystackKeys は控えの数字・日付の鍵を集める', () => {
    expect(haystackKeys(['令和8年11月15日に320メートル']).has('n:320')).toBe(true)
    expect(numberTokens('320メートル')[0].text).toBe('320')
  })
})
