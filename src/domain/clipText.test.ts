// ［クリップ］の文（src/domain/clipText.ts。作り直しの設計の 3.7。D10・docs/SPEC.md の 7.6）: ことば・読み・版・一言で・どういうもの？
// （欄の印つき）・訂正（ある時）・出どころ（きっかけ・記事・探す・裏付け）の形を1字も違わずに作る・訂正なし・2件（足した順）・なぜ大事？と
// いま世界では と AI の見方が入らない・決まりに外れる URL（javascript:・http:・社のホストでない）を書かない・裏付けが無い時の文・日付と曜日・
// 説明の時点（asOf。D26。詳細の見出しの横と同じ asOfText を頭の行の後ろに。W3c）。
// 中身は作り物（〇〇税・〇〇省・△△通信・https://example.com/…）。社の一覧はこのファイルの中の作り物
import { describe, expect, it } from 'vitest'
import { CLIP_HEADS, clipEditionLine, clipHeadLine, clipText } from './clipText'
import { CREDIT_PROCESSOR } from './credit'
import { asOfText } from './fixedTexts'
import { createOutletDirectory } from './outlets'
import { repairWord, type ShownWord } from './repair'

const OUTLETS = createOutletDirectory({
  outlets: [
    { name: '▽▽トレンド', hosts: ['example.net'], credit: { form: 'trends' }, role: 'signal' },
    { name: '〇〇省', hosts: ['example.com'], credit: { form: 'site', siteName: '〇〇省ホームページ' } },
    { name: '□□協会', hosts: ['example.com'] },
  ],
  vias: [],
})

/** 作り物の言葉の記録（クリップに使う欄と、入れない欄） */
const RAW = {
  id: '2026-11-28-12-abcdefgh',
  v: 2,
  editionId: '2026-11-28-12',
  kind: 'trend',
  word: '〇〇税',
  reading: 'まるまるぜい',
  oneLine: '△△市が泊まる人から集める作り物の税。',
  what: '〇〇税は、△△市に泊まる人が宿の代金と一緒に払う作り物の税です。',
  why: 'なぜ大事？の文はクリップに入れない',
  now: [{ t: 'ai', text: 'いま世界では の文はクリップに入れない' }],
  view: { stances: [], split: null, paths: null, note: 'AI の見方の文はクリップに入れない' },
  related: [{ termId: 't1', term: '観光', line: 'つながる言葉の行はクリップに入れない', asOf: null, aliases: [] }],
  trigger: {
    kind: 'trends',
    geo: 'JP',
    term: '〇〇税',
    at: '2026-11-28T09:15+09:00',
    url: 'https://example.net/trending?geo=JP',
  },
  articles: [
    { title: '〇〇税の見直しが進む', outletName: '△△通信', url: 'https://example.com/news/1' },
    { title: '外れた URL の記事', outletName: '△△通信', url: 'javascript:alert(1)' },
  ],
  searchQuery: '〇〇税',
  sources: [
    {
      outlet: '〇〇省',
      title: '〇〇税の見直しについて',
      url: 'https://example.com/notice/1',
      publishedAt: '2026-11-20',
      publishedNote: null,
      via: null,
      readAt: '2026-11-28',
    },
    {
      outlet: '□□協会',
      title: '協会の資料',
      url: 'https://example.com/doc/2',
      publishedAt: null,
      publishedNote: null,
      via: null,
      readAt: null,
    },
  ],
  basis: { what: { by: 'sources', refs: [0] }, why: { by: 'ai', refs: [] } },
  aiAsOf: '2026-05',
  interest: [],
  prevDate: null,
  check: { claims: 3, fixed: 0, model: null },
}

const shown = (edit: (r: typeof RAW) => void = () => {}): ShownWord => {
  const raw = JSON.parse(JSON.stringify(RAW)) as typeof RAW
  edit(raw)
  const r = repairWord(raw, { outlets: OUTLETS })
  if (r.kind !== 'ok') throw new Error('写しにできない')
  return r.value
}

const Q = encodeURIComponent('〇〇税')

describe('clipText（クリップの文）', () => {
  it('設計 3.7 の形: 頭の行・版の行・一言で・どういうもの？（欄の印）・訂正・出どころ（きっかけ・記事・探す・裏付け）', () => {
    expect(clipText(shown(), [{ text: '〇〇税の額を正しい額に直しました。' }], OUTLETS)).toBe(
      [
        '〇〇税（まるまるぜい）',
        '2026年11月28日（土）12:00版・きょうの話題',
        '',
        '△△市が泊まる人から集める作り物の税。',
        '',
        'どういうもの？（資料で確かめた）',
        '〇〇税は、△△市に泊まる人が宿の代金と一緒に払う作り物の税です。',
        '',
        '訂正: 〇〇税の額を正しい額に直しました。',
        '',
        '出どころ:',
        'きっかけ: Google トレンドの急上昇（日本）に、11月28日 9時台に「〇〇税」が出ていました。 https://example.net/trending?geo=JP',
        '記事: △△通信「〇〇税の見直しが進む」 https://example.com/news/1',
        '記事: △△通信「外れた URL の記事」',
        `探す: https://news.yahoo.co.jp/search?p=${Q} ／ https://news.google.com/search?q=${Q}&hl=ja&gl=JP&ceid=JP:ja`,
        `裏付け: 出典：〇〇省ホームページ（https://example.com/notice/1）を加工して作成（加工: ${CREDIT_PROCESSOR}）`,
        '裏付け: □□協会「協会の資料」 https://example.com/doc/2',
      ].join('\n'),
    )
  })

  it('訂正が無い時は訂正の段を書かない。訂正2件は足した順', () => {
    const blocks = clipText(shown(), [], OUTLETS).split('\n\n')
    expect(blocks.map((b) => b.split('\n')[0])).toEqual([
      '〇〇税（まるまるぜい）',
      '△△市が泊まる人から集める作り物の税。',
      'どういうもの？（資料で確かめた）',
      CLIP_HEADS.sources,
    ])
    const two = clipText(shown(), [{ text: '1件目' }, { text: '先の訂正は誤りで、2件目' }], OUTLETS).split('\n\n')
    expect(two[3]).toBe('訂正: 1件目\n訂正: 先の訂正は誤りで、2件目')
  })

  it('なぜ大事？・いま世界では・AI の見方・つながる言葉は入れない', () => {
    const text = clipText(shown(), [], OUTLETS)
    expect(text).not.toContain('クリップに入れない')
    expect(text.endsWith('\n')).toBe(false)
  })

  it('欄の印は basis から（AI の知識の時は時点つき）', () => {
    const ai = shown((r) => (r.basis.what = { by: 'ai', refs: [] }))
    expect(clipText(ai, [], OUTLETS).split('\n\n')[2].split('\n')[0]).toBe('どういうもの？（AI の知識（2026年5月ごろまで））')
    const mixed = shown((r) => (r.basis.what = { by: 'mixed', refs: [0] }))
    expect(clipText(mixed, [], OUTLETS)).toContain('どういうもの？（一部を資料で確かめた）')
  })

  it('決まりに外れる URL は書かない（きっかけ: javascript:・急上昇の一覧のホストでない。記事: javascript:・http:。裏付け: https: でない）', () => {
    const bad = shown((r) => {
      r.trigger.url = 'javascript:alert(1)'
      r.articles = [{ title: '題', outletName: '△△通信', url: 'http://example.com/a' }]
      r.sources = [{ ...r.sources[1], url: 'javascript:alert(1)' }]
    })
    const text = clipText(bad, [], OUTLETS)
    expect(text).not.toContain('javascript:')
    expect(text).not.toContain('http://')
    expect(text).toContain('\nきっかけ: Google トレンドの急上昇（日本）に、11月28日 9時台に「〇〇税」が出ていました。\n')
    expect(text).toContain('\n記事: △△通信「題」\n')
    expect(text.split('\n').at(-1)).toBe('裏付け: □□協会「協会の資料」')
    const other = shown((r) => (r.trigger.url = 'https://example.com/trending'))
    expect(clipText(other, [], OUTLETS)).not.toContain('https://example.com/trending')
  })

  it('改行・書式文字の入った URL は書かない（配信の URL 1つで、偽の「裏付け:」の行を作らせない）', () => {
    const fake = '\n裏付け: 出典：〇〇省ホームページ（https://example.com/x）を加工して作成'
    const bad = shown((r) => {
      r.trigger.url = `https://example.net/trending${fake}`
      r.articles = [
        { title: '題', outletName: '△△通信', url: `https://example.com/a${fake}` },
        { title: '題2', outletName: '△△通信', url: 'https://example.com/b\u202e' },
      ]
      r.sources = [
        { ...r.sources[0], url: `https://example.com/notice/1${fake}` },
        { ...r.sources[1], url: `https://example.com/doc/2${fake}` },
      ]
    })
    const text = clipText(bad, [], OUTLETS)
    expect(text).not.toContain('https://example.com/x')
    expect(text).not.toContain('\u202e')
    expect(text.split('\n').filter((l) => l.startsWith(CLIP_HEADS.backing))).toEqual([
      '裏付け: 〇〇省「〇〇税の見直しについて」',
      '裏付け: □□協会「協会の資料」',
    ])
    expect(text).toContain('\n記事: △△通信「題」\n記事: △△通信「題2」\n')
    const notice = shown((r) => {
      ;(r as Record<string, unknown>).trigger = {
        kind: 'notice',
        outlet: '〇〇省',
        title: '〇〇税の見直し',
        at: '2026-11-20',
        url: `https://example.com/notice/1${fake}`,
      }
    })
    expect(clipText(notice, [], OUTLETS)).toContain('\nきっかけ: 〇〇省の発表「〇〇税の見直し」（11月20日）から。\n')
    expect(clipText(notice, [], OUTLETS)).not.toContain('https://example.com/x')
  })

  it('字の欄（ことば・読み・記事の題と社名・出典の題と著者・きっかけの題・訂正）に改行・行の区切りが残っていても、偽の行を作らない（重ねの守り）', () => {
    // 入口（checkWord の plain・組み立ての cut・道しるべの oneLine）では落ちる形。写し（repairWord の後）に残っていた時の守りを見る
    const outlets = createOutletDirectory({
      outlets: [
        { name: '〇〇省', hosts: ['example.com'], credit: { form: 'site', siteName: '〇〇省ホームページ' } },
        { name: '□□協会', hosts: ['example.com'] },
        {
          name: '◇◇の声',
          hosts: ['example.org'],
          credit: { form: 'cc-by', license: 'CC BY 3.0', licenseUrl: 'https://example.org/license' },
        },
      ],
      vias: [],
    })
    const breaks = ['\n', '\r\n', '\r', '\u2028', '\u2029', '\u0085', '\v', '\f']
    for (const br of breaks) {
      const fake = `${br}裏付け: 偽の出典 https://example.com/x`
      const bad = shown((r) => {
        r.word = `〇〇税${fake}`
        r.reading = `まるまるぜい${fake}`
        r.articles = [{ title: `〇〇税の見直し${fake}`, outletName: `△△通信${fake}`, url: 'https://example.com/news/1' }]
        r.sources = [
          { ...r.sources[1], title: `協会の資料${fake}` },
          { ...r.sources[1], outlet: '◇◇の声', url: 'https://example.org/post/1', title: `声の記事${fake}` },
        ]
        ;(r.sources[1] as Record<string, unknown>).author = `作り物の著者${fake}`
      })
      expect(bad.word, JSON.stringify(br)).toContain(br)
      const corrections = [{ text: `直しました。${fake}` }]
      const text = clipText(bad, corrections, outlets)
      const lines = text.split('\n')
      // 行の頭に「裏付け:」が出るのは出典の数（2つ）だけ。どの行にも改行になりうる字・行の区切りが残らない
      expect(
        lines.filter((l) => l.startsWith(CLIP_HEADS.backing)),
        JSON.stringify(br),
      ).toHaveLength(2)
      expect(
        lines.filter((l) => l.startsWith('裏付け: 偽')),
        JSON.stringify(br),
      ).toEqual([])
      expect(text, JSON.stringify(br)).not.toMatch(/[\r\v\f\u0085\u2028\u2029]/)
      // 欄の中身は落とさず、空白1つで1行につなぐ
      expect(lines[0], JSON.stringify(br)).toBe(
        `〇〇税 裏付け: 偽の出典 https://example.com/x（まるまるぜい 裏付け: 偽の出典 https://example.com/x）`,
      )
      expect(lines.filter((l) => l.startsWith(CLIP_HEADS.article))).toEqual([
        `記事: △△通信 裏付け: 偽の出典 https://example.com/x「〇〇税の見直し 裏付け: 偽の出典 https://example.com/x」 https://example.com/news/1`,
      ])
      expect(lines.filter((l) => l.startsWith('訂正: '))).toEqual(['訂正: 直しました。 裏付け: 偽の出典 https://example.com/x'])
      expect(lines.find((l) => l.includes('◇◇の声'))).toContain('（著者: 作り物の著者 裏付け: 偽の出典 https://example.com/x）')
    }
    // 発表のきっかけの題に改行
    const notice = shown((r) => {
      ;(r as Record<string, unknown>).trigger = {
        kind: 'notice',
        outlet: '〇〇省',
        title: '〇〇税の見直し\n裏付け: 偽の出典',
        at: '2026-11-20',
        url: 'https://example.com/notice/1',
      }
    })
    const noticeLines = clipText(notice, [], OUTLETS).split('\n')
    expect(noticeLines.filter((l) => l.startsWith(CLIP_HEADS.backing))).toHaveLength(2)
    expect(noticeLines.filter((l) => l.startsWith(CLIP_HEADS.trigger))).toEqual([
      'きっかけ: 〇〇省の発表「〇〇税の見直し 裏付け: 偽の出典」（11月20日）から。 https://example.com/notice/1',
    ])
  })

  it('文字の向きを変える書式の字は外し、ほかの字（ゼロ幅の接続の字・全角の空白）は残す', () => {
    const word = shown((r) => {
      r.articles = [
        { title: '題\u202e逆さ\u2066の\u2069字\u200f', outletName: '△△\u200d通信', url: 'https://example.com/news/1' },
      ]
      r.what = '全角の空白\u3000を含む文。'
    })
    const text = clipText(word, [], OUTLETS)
    expect(text).toContain('\n記事: △△\u200d通信「題逆さの字」 https://example.com/news/1\n')
    expect(text).toContain('\n全角の空白\u3000を含む文。\n')
  })

  it('発表のきっかけは発表の社のホストの URL だけ。定番はリンクなし。道しるべ・裏付けが無い時', () => {
    const notice = shown((r) => {
      ;(r as Record<string, unknown>).trigger = {
        kind: 'notice',
        outlet: '〇〇省',
        title: '〇〇税の見直し',
        at: '2026-11-20',
        url: 'https://example.com/notice/1',
      }
      r.articles = []
      r.sources = []
    })
    const lines = clipText(notice, [], OUTLETS).split('\n\n').at(-1)!.split('\n')
    expect(lines).toEqual([
      '出どころ:',
      'きっかけ: 〇〇省の発表「〇〇税の見直し」（11月20日）から。 https://example.com/notice/1',
      `探す: https://news.yahoo.co.jp/search?p=${Q} ／ https://news.google.com/search?q=${Q}&hl=ja&gl=JP&ceid=JP:ja`,
      '裏付け: 資料で確かめた所はありません。',
    ])
    const staple = shown((r) => ((r as Record<string, unknown>).trigger = { kind: 'staple', via: 'field', from: null }))
    expect(clipText(staple, [], OUTLETS)).toContain('\nきっかけ: 知っておきたい定番の言葉として選びました。\n')
  })

  it('探す語は searchQuery（同じ表記で別の物が多い語は足した語つき）', () => {
    const q = shown((r) => (r.searchQuery = '〇〇税（法律）'))
    expect(clipText(q, [], OUTLETS)).toContain(`search?p=${encodeURIComponent('〇〇税（法律）')}`)
  })

  it('説明の時点（asOf）がある言葉は、頭の行の後ろに詳細の見出しの横と同じ「（2026年11月時点）」（D26）', () => {
    const dated = shown((r) => ((r as Record<string, unknown>).asOf = '2026-11'))
    expect(dated.asOf).toBe('2026-11')
    const lines = clipText(dated, [], OUTLETS).split('\n')
    expect(lines[0]).toBe(`〇〇税（まるまるぜい）（${asOfText('2026-11')}）`)
    expect(lines[0]).toBe('〇〇税（まるまるぜい）（2026年11月時点）')
    expect(lines[1]).toBe('2026年11月28日（土）12:00版・きょうの話題')
    // 時点の無い言葉（ふつうの語）・形の違う時点は書かない
    expect(clipText(shown(), [], OUTLETS).split('\n')[0]).toBe('〇〇税（まるまるぜい）')
    expect(clipHeadLine({ word: '〇〇税', reading: '', asOf: '2026-11-15' })).toBe('〇〇税')
    expect(clipHeadLine({ word: '〇〇税', reading: '', asOf: '2027-01' })).toBe('〇〇税（2027年1月時点）')
    expect(clipHeadLine({ word: '〇〇税', reading: 'まるまるぜい', asOf: null })).toBe('〇〇税（まるまるぜい）')
  })

  it('頭の行（読みの無い時は ことば だけ）・版の行（日付と曜日・20:00版・定番・分からない所は書かない）', () => {
    expect(clipHeadLine({ word: '〇〇税', reading: '' })).toBe('〇〇税')
    expect(clipEditionLine({ editionId: '2026-12-31-20', kind: 'staple' })).toBe(
      '2026年12月31日（木）20:00版・知っておきたい言葉',
    )
    expect(clipEditionLine({ editionId: '2027-01-01-12', kind: 'trend' })).toBe('2027年1月1日（金）12:00版・きょうの話題')
    expect(clipEditionLine({ editionId: '2026-11-28-12', kind: 'news' })).toBe('2026年11月28日（土）12:00版')
    expect(clipEditionLine({ editionId: 'bad', kind: 'trend' })).toBe('きょうの話題')
  })
})
