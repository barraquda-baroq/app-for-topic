// 本文の中の「進める言葉」の印（src/domain/termMarks.ts。作り直しの設計の 3.4）: 欄の順（どういうもの？ → なぜ大事？ → いま世界では →
// AI の見方）・語ごとに最初の1か所・見出しの語に付けない（重なりの決めには加わる）・別名でも付く・長い方を採る・知ってるの語にも付ける・
// 区切り（つなぐと元の文・文の外と重なる印を捨てる・HTML として読まない）・印の境が見える1字（書記素）を割らない（結合文字・異体字セレクタ・
// ZWJ の絵文字）・ラテン文字の語が英単語の中に付かない・AI の見方は詳細が描く欄だけ（立場がある時は note を、無い時は分かれ目・進む先を
// 入れない）。語は作り物（〇〇税・△△市）だけ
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
      note: '立場がある時は描かない',
    },
    related: [{ termId: 't1', term: 'つながる言葉', line: '一行には付けない' }],
  }

  it('どういうもの？ → なぜ大事？ → いま世界では（point・知らない種類は入れない）→ 立場の言い分 → 分かれ目 → 進む先（立場がある時は note を入れない）', () => {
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

  it('立場の無い言葉は note だけ（分かれ目・進む先は詳細が描かないので入れない）。AI の見方が無い写し・形の分からない値も読める', () => {
    const noStance = { ...word, view: { ...word.view, stances: [], note: '読み解きの要所' } }
    expect(
      wordTextFields(noStance)
        .map((f) => [f.key, f.text])
        .slice(4),
    ).toEqual([['view.note', '読み解きの要所']])
    expect(
      wordTextFields({ ...word, view: { ...word.view, stances: 'x' } })
        .map((f) => f.key)
        .slice(4),
    ).toEqual(['view.note'])
    expect(wordTextFields({ ...word, view: { stances: [], split: null, paths: null, note: null } }).map((f) => f.key)).toEqual([
      'what',
      'why',
      'now.0',
      'now.2',
    ])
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

  /** Intl.Segmenter の書記素の境（印の端がここに乗るかを、字で見る作りと照らす） */
  const graphemeEdges = (text: string): Set<number> => {
    const seg = new Intl.Segmenter('ja', { granularity: 'grapheme' })
    return new Set([...[...seg.segment(text)].map((s) => s.index), text.length])
  }
  /** 印の端が、どれも書記素の境に乗るか */
  const onEdges = (fields: { key: string; text: string }[], hits: { key: string; start: number; end: number }[]) =>
    hits.every((h) => {
      const edges = graphemeEdges(fields.find((f) => f.key === h.key)!.text)
      return edges.has(h.start) && edges.has(h.end)
    })

  it('印の境が見える1字（書記素）を割らない: 直後が結合文字（か＋濁点・葛＋異体字セレクタ）・ZWJ の所、直前が ZWJ の所には付けない', () => {
    // か＋結合の濁点（U+3099）の「か」には付けず、次の素の「か」に付ける
    const kana = [{ key: 'what', text: 'か\u3099の話と、かの話' }]
    expect(findTermHits(kana, [term('t1', 'か')])).toEqual([{ key: 'what', start: 6, end: 7, termId: 't1' }])
    // 結合文字の濁点ごとの語（か＋U+3099）は、その字の後ろが境なので付く
    expect(findTermHits(kana, [term('t2', 'か\u3099')])).toEqual([{ key: 'what', start: 0, end: 2, termId: 't2' }])
    // 異体字セレクタ（U+FE00〜FE0F・U+E0100〜E01EF）の前の字にも付けない
    const ivs = [{ key: 'why', text: '葛\u{E0100}の根と葛\u{FE00}と葛' }]
    expect(findTermHits(ivs, [term('t3', '葛')])).toEqual([{ key: 'why', start: 9, end: 10, termId: 't3' }])
    expect(findTermHits(ivs, [term('t4', '葛\u{E0100}')])).toEqual([{ key: 'why', start: 0, end: 3, termId: 't4' }])
    // ZWJ でつないだ絵文字（👨‍👩‍👧）の中の1つには、頭（直後が ZWJ）にも途中（直前が ZWJ）にも付けない。素で出た所に付ける
    const family = '\u{1F468}\u200d\u{1F469}\u200d\u{1F467}'
    const emoji = [{ key: 'now.0', text: `${family}の絵と\u{1F469}と\u{1F468}` }]
    expect(findTermHits(emoji, [term('t5', '\u{1F468}'), term('t6', '\u{1F469}'), term('t7', '\u{1F467}')])).toEqual([
      { key: 'now.0', start: family.length + 3, end: family.length + 5, termId: 't6' },
      { key: 'now.0', start: family.length + 6, end: family.length + 8, termId: 't5' },
    ])
    // 肌の色（U+1F3FB〜）の前の字にも付けない
    const skin = [{ key: 'what', text: '\u{1F44D}\u{1F3FB}と\u{1F44D}' }]
    expect(findTermHits(skin, [term('t8', '\u{1F44D}')])).toEqual([{ key: 'what', start: 5, end: 7, termId: 't8' }])
    // Grapheme_Extend の字（結合文字 \p{M} の外の物）の前の字にも付けない: 半角の濁点（U+FF9E）・ZWNJ（U+200C）・タグの字（U+E0020〜E007F。
    // 黒い旗＋タグの字で作る旗）
    const halfDakuten = [{ key: 'what', text: 'ｶﾞとｶ' }]
    expect(findTermHits(halfDakuten, [term('t9', 'ｶ')])).toEqual([{ key: 'what', start: 3, end: 4, termId: 't9' }])
    const zwnj = [{ key: 'why', text: 'か\u200cの話とか' }]
    expect(findTermHits(zwnj, [term('t1', 'か')])).toEqual([{ key: 'why', start: 5, end: 6, termId: 't1' }])
    const flag = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}'
    const tags = [{ key: 'now.0', text: `${flag}と\u{1F3F4}` }]
    expect(findTermHits(tags, [term('t10', '\u{1F3F4}')])).toEqual([
      { key: 'now.0', start: flag.length + 1, end: flag.length + 3, termId: 't10' },
    ])
    // 付いた印の端は、どれも Intl.Segmenter の書記素の境に乗る
    for (const fields of [kana, ivs, emoji, skin, halfDakuten, zwnj, tags]) {
      const hits = findTermHits(fields, [
        term('t1', 'か'),
        term('t3', '葛'),
        term('t5', '\u{1F468}'),
        term('t6', '\u{1F469}'),
        term('t7', '\u{1F467}'),
        term('t8', '\u{1F44D}'),
        term('t9', 'ｶ'),
        term('t10', '\u{1F3F4}'),
      ])
      expect(hits.length).toBeGreaterThan(0)
      expect(onEdges(fields, hits)).toBe(true)
    }
  })

  it('サロゲートの対の間には境を置かない（頭が下位・終わりが上位のサロゲートの壊れた語でも、1字の半分に付けない）', () => {
    // 👨 は \uD83D\uDC68。下位の半分だけの語・上位の半分だけの語は、どちらも付かない
    expect(findTermHits([{ key: 'what', text: '\u{1F468}x' }], [term('t1', '\uDC68')])).toEqual([])
    expect(findTermHits([{ key: 'what', text: 'x\u{1F468}' }], [term('t2', '\uD83D')])).toEqual([])
  })

  it('割る所は重なりの決めにも加わらない（見出しの語が割る所で出ても、ほかの語の印を止めない）', () => {
    const fields = [{ key: 'what', text: '〇〇税\u3099の話' }]
    // 「〇〇税」は直後が結合文字なので出ていないとみる。中の「税」も同じ字を割るので付かない。「〇〇」は付く
    expect(findTermHits(fields, [term('t1', '〇〇'), term('t2', '税')], { termId: 'th', term: '〇〇税', aliases: [] })).toEqual([
      { key: 'what', start: 0, end: 2, termId: 't1' },
    ])
  })

  it('ラテン文字の語は英単語の中に付けない（端と隣がどちらも英数字の所。半角・全角）。隣が日本語・空白・記号なら付く', () => {
    const ai = term('t1', 'AI')
    // EMAIL の中の AI には付けず、後ろの「AI の」に付ける
    expect(findTermHits([{ key: 'what', text: 'EMAIL と AI の話' }], [ai])).toEqual([
      { key: 'what', start: 8, end: 10, termId: 't1' },
    ])
    // 隣が日本語・空白・記号・文の端なら付く
    for (const text of ['AI の話', 'AIの話', '〇〇とAI', '(AI)', 'AI-x', 'AI']) {
      const at = text.indexOf('AI')
      expect(findTermHits([{ key: 'what', text }], [ai])).toEqual([{ key: 'what', start: at, end: at + 2, termId: 't1' }])
    }
    // 前か後ろのどちらかが英数字なら付けない（数字も英数字）
    for (const text of ['MAIL', 'AIR', 'ZZAI', 'AI2', '3AI', 'DETAILS'])
      expect(findTermHits([{ key: 'what', text }], [ai])).toEqual([])
    // 語の端が英数字でない所は、隣が英数字でも付く（x〇〇Ay の〇〇）。英数字の語でも、隣が日本語なら付く（5G通信）
    expect(findTermHits([{ key: 'what', text: 'x〇〇Ay' }], [term('t2', '〇〇')])).toEqual([
      { key: 'what', start: 1, end: 3, termId: 't2' },
    ])
    expect(findTermHits([{ key: 'what', text: '新しい5G通信' }], [term('t3', '5G')])).toEqual([
      { key: 'what', start: 3, end: 5, termId: 't3' },
    ])
    // 英単語の中の所は重なりの決めにも加わらない（長い語の AIR が外れても、外の AI には付く。外れた所の中の短い語にも付けない）
    expect(findTermHits([{ key: 'what', text: 'FAIRS と AI' }], [ai, term('t4', 'AIR')])).toEqual([
      { key: 'what', start: 8, end: 10, termId: 't1' },
    ])
  })

  it('全角の英数字も英数字とみる（文字をそろえないので、全角の語は全角の文に付く。全角の英単語の中・半角と全角の混じりの中には付けない）', () => {
    const fwAi = term('t1', 'ＡＩ')
    // ＥＭＡＩＬ の中の ＡＩ には付けず、後ろの ＡＩ に付ける
    expect(findTermHits([{ key: 'what', text: 'ＥＭＡＩＬとＡＩ' }], [fwAi])).toEqual([
      { key: 'what', start: 6, end: 8, termId: 't1' },
    ])
    // 全角の英数字の隣（全角の数字も）・半角と全角の混じり（ＺAI の AI・ZＡＩ の ＡＩ）には付けない
    for (const text of ['ＭＡＩＬ', 'ＡＩＲ', 'ＡＩ２', '３ＡＩ', 'ZＡＩ', 'ＡＩz'])
      expect(findTermHits([{ key: 'what', text }], [fwAi])).toEqual([])
    expect(findTermHits([{ key: 'what', text: 'ＺAIの話' }], [term('t2', 'AI')])).toEqual([])
    // 隣が日本語・空白・記号・文の端なら付く（全角の1字の語も）
    for (const text of ['ＡＩの話', '〇〇とＡＩ', '（ＡＩ）', 'ＡＩ'])
      expect(findTermHits([{ key: 'what', text }], [fwAi])).toEqual([
        { key: 'what', start: text.indexOf('ＡＩ'), end: text.indexOf('ＡＩ') + 2, termId: 't1' },
      ])
    expect(findTermHits([{ key: 'what', text: 'Ｚ型の話' }], [term('t3', 'Ｚ')])).toEqual([
      { key: 'what', start: 0, end: 1, termId: 't3' },
    ])
    // 文字をそろえないので、半角の語は全角の文に付かない（全角の語も半角の文に付かない）
    expect(findTermHits([{ key: 'what', text: 'ＡＩの話' }], [term('t2', 'AI')])).toEqual([])
    expect(findTermHits([{ key: 'what', text: 'AIの話' }], [fwAi])).toEqual([])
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
