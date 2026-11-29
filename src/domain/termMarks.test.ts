// 本文の中の「進める言葉」の印（src/domain/termMarks.ts。作り直しの設計の 3.4）: 欄の順（どういうもの？ → なぜ大事？ → いま世界では →
// AI の見方）・語ごとに最初の1か所・見出しの語に付けない（重なりの決めには加わる）・別名でも付く・長い方を採る・知ってるの語にも付ける・
// 区切り（つなぐと元の文・文の外と重なる印を捨てる・HTML として読まない）。語は作り物（〇〇税・△△市）だけ
import { describe, expect, it } from 'vitest'
import { findTermHits, headTermOf, hitsOf, linkSegments, wordTextFields, type HeadTerm } from './termMarks'
import { netTermsOf, type NetTerm, type NetWord } from './wordNet'

const term = (termId: string, t: string, aliases: string[] = []): NetTerm => ({ termId, term: t, aliases })

describe('wordTextFields（印を付ける欄。詳細に出す順）', () => {
  const word = {
    word: '見出しには付けない',
    oneLine: '一言でには付けない',
    what: 'どういうもの',
    why: 'なぜ大事',
    now: [
      { t: 'checked', text: '出典つきの文', refs: [0] },
      { t: 'point' },
      { t: 'ai', text: 'AI の知識の文' },
      { t: 'x', text: '知らない' },
    ],
    view: {
      stances: [
        { name: '名前には付けない', lean: 'change', text: '言い分1', refs: [] },
        { name: '名前', lean: 'keep', text: '言い分2', refs: [] },
      ],
      split: '分かれ目',
      paths: [
        { stance: 0, gain: '得る物1', cost: '失う物1' },
        { stance: 1, gain: '得る物2', cost: '失う物2' },
      ],
      note: null,
    },
    related: [{ termId: 't1', term: 'つながる言葉', line: '一行には付けない' }],
  }

  it('どういうもの？ → なぜ大事？ → いま世界では（point・知らない種類は入れない）→ 立場の言い分 → 分かれ目 → 進む先 → note', () => {
    expect(wordTextFields(word).map((f) => [f.key, f.text])).toEqual([
      ['what', 'どういうもの'],
      ['why', 'なぜ大事'],
      ['now.0', '出典つきの文'],
      ['now.2', 'AI の知識の文'],
      ['view.stances.0.text', '言い分1'],
      ['view.stances.1.text', '言い分2'],
      ['view.split', '分かれ目'],
      ['view.paths.0.gain', '得る物1'],
      ['view.paths.0.cost', '失う物1'],
      ['view.paths.1.gain', '得る物2'],
      ['view.paths.1.cost', '失う物2'],
    ])
  })

  it('立場の無い言葉は note。AI の見方が無い写し・形の分からない値も読める', () => {
    const noStance = { ...word, view: { stances: [], split: null, paths: null, note: '読み解きの要所' } }
    expect(wordTextFields(noStance).map((f) => f.key)).toEqual(['what', 'why', 'now.0', 'now.2', 'view.note'])
    expect(wordTextFields({ ...word, view: null }).map((f) => f.key)).toEqual(['what', 'why', 'now.0', 'now.2'])
    expect(wordTextFields(null)).toEqual([])
    expect(wordTextFields({ what: 3, now: 'x' })).toEqual([])
  })
})

describe('findTermHits（本文の中の言葉の印）', () => {
  const head: HeadTerm = { termId: 'th', term: '〇〇税', aliases: ['〇〇の税'] }

  it('1つの詳細で、語ごとに最初に出る1か所だけ（ほかの欄・同じ欄の2回目には付けない）', () => {
    const fields = [
      { key: 'what', text: '△△市の観光の話' },
      { key: 'why', text: '観光と△△市と財源' },
      { key: 'now.0', text: '財源の見直し' },
    ]
    expect(findTermHits(fields, [term('t1', '△△市'), term('t2', '観光'), term('t3', '財源')])).toEqual([
      { key: 'what', start: 0, end: 3, termId: 't1' },
      { key: 'what', start: 4, end: 6, termId: 't2' },
      { key: 'why', start: 7, end: 9, termId: 't3' },
    ])
  })

  it('見出しの語（表記と別名）には付けない。見出しの語の所に重なる短い語にも付けない', () => {
    const fields = [{ key: 'what', text: '〇〇税は税の一つで、〇〇の税とも言う' }]
    const hits = findTermHits(fields, [term('t1', '税'), term('th', '〇〇税')], head)
    // 「〇〇税」の中の「税」・「〇〇の税」の中の「税」には付けず、ほかの所の「税」に付ける。見出しの語そのもの（th）には付けない
    expect(hits).toEqual([{ key: 'what', start: 4, end: 5, termId: 't1' }])
  })

  it('別名でも付く（そのままの文字で照らす。大きさ・幅をそろえない）。別名と表記のどちらが先でも、最初に出る所', () => {
    const hits = findTermHits(
      [{ key: 'what', text: '地方税が増えた。ＡＩも' }],
      [term('t1', '地方の税', ['地方税']), term('t2', 'AI')],
    )
    expect(hits).toEqual([{ key: 'what', start: 0, end: 3, termId: 't1' }])
    expect(findTermHits([{ key: 'why', text: 'AB を使う。ABCD も' }], [term('t1', 'ABCD', ['AB'])])).toEqual([
      { key: 'why', start: 0, end: 2, termId: 't1' },
    ])
  })

  it('重なる時は長い方を採り、短い方はその所に付けない（前の欄でもう付けた語も重なりの決めに加わる）', () => {
    const terms = [term('t1', '国際'), term('t2', '国際連合')]
    expect(findTermHits([{ key: 'what', text: '国際連合の会議で、国際的な話し合い' }], terms)).toEqual([
      { key: 'what', start: 0, end: 4, termId: 't2' },
      { key: 'what', start: 9, end: 11, termId: 't1' },
    ])
    const hits = findTermHits(
      [
        { key: 'what', text: '国際連合' },
        { key: 'why', text: '国際連合の国際' },
      ],
      terms,
    )
    expect(hits).toEqual([
      { key: 'what', start: 0, end: 4, termId: 't2' },
      { key: 'why', start: 5, end: 7, termId: 't1' },
    ])
    expect(hitsOf(hits, 'why')).toEqual([{ key: 'why', start: 5, end: 7, termId: 't1' }])
  })

  it('「知ってる」の語にも付ける（知ってるかを渡す道が無い。進めるのは同じ）', () => {
    expect(findTermHits([{ key: 'what', text: '観光' }], [term('known', '観光')])).toEqual([
      { key: 'what', start: 0, end: 2, termId: 'known' },
    ])
  })

  it('候補の一覧（netTermsOf）と合わせて: つながる言葉と30日の内の語に付き、見出しの語には付かない', () => {
    const me: NetWord = {
      id: '2026-11-29-12-aaaaaaaa',
      editionId: '2026-11-29-12',
      rank: 1,
      termId: 'th',
      word: '〇〇税',
      aliases: ['〇〇の税'],
      related: [{ termId: 't1', term: '観光', aliases: [] }],
    }
    const other: NetWord = {
      id: '2026-11-20-12-bbbbbbbb',
      editionId: '2026-11-20-12',
      rank: 2,
      termId: 't2',
      word: '市の予算',
      aliases: ['予算'],
      related: [],
    }
    const candidates = netTermsOf(me, [me, other])
    const fields = wordTextFields({ what: '〇〇税は観光の財源で、市の予算に入る', why: '予算と観光' })
    expect(findTermHits(fields, candidates, headTermOf(me))).toEqual([
      { key: 'what', start: 4, end: 6, termId: 't1' },
      { key: 'what', start: 11, end: 15, termId: 't2' },
    ])
  })
})

describe('linkSegments（印の区切り）', () => {
  it('つなぐと元の文になり、印の所だけ termId がある', () => {
    const text = '△△市は観光の財源を増やす'
    const segs = linkSegments(text, [
      { start: 4, end: 6, termId: 't1' },
      { start: 0, end: 3, termId: 't0' },
    ])
    expect(segs.map((s) => s.text).join('')).toBe(text)
    expect(segs).toEqual([
      { text: '△△市', termId: 't0' },
      { text: 'は', termId: null },
      { text: '観光', termId: 't1' },
      { text: 'の財源を増やす', termId: null },
    ])
  })

  it('文の外・重なる印は捨てる（前の方を採る）。印が無ければ1つの区切り、空の文は []', () => {
    const segs = linkSegments('あいうえお', [
      { start: 1, end: 3, termId: 'a' },
      { start: 2, end: 4, termId: 'b' },
      { start: 4, end: 9, termId: 'c' },
      { start: 3, end: 3, termId: 'd' },
    ])
    expect(segs.filter((s) => s.termId).map((s) => [s.text, s.termId])).toEqual([['いう', 'a']])
    expect(linkSegments('あい')).toEqual([{ text: 'あい', termId: null }])
    expect(linkSegments('')).toEqual([])
  })

  it('記録の文に <b> などがあっても文のまま（HTML として読まない）', () => {
    const text = '<b>太字</b>と<script>x</script>'
    expect(linkSegments(text, [{ start: 0, end: 3, termId: 't1' }]).map((s) => s.text)).toEqual([
      '<b>',
      '太字</b>と<script>x</script>',
    ])
  })
})
