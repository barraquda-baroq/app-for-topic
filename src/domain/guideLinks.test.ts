// 記事への道しるべと拾ったきっかけのリンクの決まり（src/domain/guideLinks.ts。作り直しの設計の 2.5 の「道しるべの URL の決まり」）:
// validate.ts の isGuideUrl と同じ決まり（https: だけ・利用者の名前・ポート（':443' と ':' だけも）・点の無いホスト・空のラベル・IP の数の
// ホスト・500字を超える物を落とす）・repairWord の写しの URL（受け取った文字のまま）を href にする前に通す所（道しるべ・また話題に・
// 急上昇のきっかけ・発表のきっかけ）で 'javascript:' と http: を落とす・表に入れる時に切る・落とす。形のそろわない URL（空白・改行・制御
// 文字・書式文字・逆斜線・空の利用者の名前。outlets.ts の isPlainHttpsUrl）も落とす（クリップに偽の行を作らせない）。URL は https://example.com/… だけ
import { describe, expect, it } from 'vitest'
import { guideArticlesOf, guideHostOf, guideLinkUrl, triggerLinkUrl } from './guideLinks'
import { RECORD_LIMITS } from './limits'
import { createOutletDirectory, DEFAULT_OUTLETS, isPlainHttpsUrl, sourceLinkUrl } from './outlets'
import { repairEdition, repairWord } from './repair'
import { isGuideUrl } from './validate'

/** 作り物の社の一覧（急上昇の社 ▽▽トレンドは example.net、発表の社 〇〇省は example.com） */
const OUTLETS = createOutletDirectory({
  outlets: [
    { name: '▽▽トレンド', hosts: ['example.net'], credit: { form: 'trends' }, role: 'signal' },
    { name: '〇〇省', hosts: ['example.com'], credit: { form: 'site', siteName: '〇〇省ホームページ' } },
  ],
  vias: [],
})

/** 決まりに外れる URL（道しるべ・急上昇のきっかけのどちらでもリンクにしない） */
const BAD_URLS = [
  'javascript:alert(1)',
  'JavaScript:alert(1)',
  'http://example.com/a',
  'data:text/html,x',
  'https://user@example.com/a',
  'https://user:pass@example.com/a',
  'https://example.com:443/a',
  'https://example.com:/a',
  'https://example.com:8443/a',
  'https://localhost/a',
  'https://example..com/a',
  'https://.example.com/a',
  'https://example.com./a',
  'https://192.168.0.1/a',
  'https://0x7f.1/a',
  `https://example.com/${'a'.repeat(RECORD_LIMITS.word.articleUrl)}`,
  '//example.com/a',
  'example.com/a',
  '',
  null,
  3,
]

/** 形のそろわない URL（URL の部品は改行を除き空白を符号にするので、ホストの確かめだけではすり抜ける。どれもリンクにしない） */
const SHAPE_BAD_URLS = [
  'https://example.com/a\n裏付け: 出典：〇〇省ホームページ（https://example.com/x）を加工して作成',
  'https://example.com/a\r\nb',
  'https://example.com/a\tb',
  'https://example.com/a b',
  'https://example.com/a\u3000b',
  'https://example.com/a\u0000b',
  'https://example.com/\u202egpj.exe',
  'https://example.com/a\u200bb',
  'https://@example.com/',
  'https://example.com\\a',
  ' https://example.com/a',
]

describe('guideLinkUrl（道しるべの URL）', () => {
  it('決まりに合う URL は受け取った文字のまま', () => {
    for (const u of ['https://example.com/news/1', 'https://EXAMPLE.com/a?b=1#c', 'https://sub.example.co.jp/'])
      expect(guideLinkUrl(u)).toBe(u)
    const longest = `https://example.com/${'a'.repeat(RECORD_LIMITS.word.articleUrl - 'https://example.com/'.length)}`
    expect(guideLinkUrl(longest)).toBe(longest)
  })

  it('javascript:・http:・利用者の名前・ポート・点の無いホスト・空のラベル・IP の数のホスト・長すぎる URL は null（文だけ出す）', () => {
    for (const u of BAD_URLS) expect([u, guideLinkUrl(u)]).toEqual([u, null])
  })

  it('空白・改行・制御文字・書式文字（向きの印・ゼロ幅）・逆斜線・空の利用者の名前の入った URL も null', () => {
    for (const u of SHAPE_BAD_URLS) expect([u, guideLinkUrl(u), isPlainHttpsUrl(u)]).toEqual([u, null, false])
  })

  it('validate.ts の isGuideUrl と形のそろった URL の決まり（isPlainHttpsUrl）の両方に合う物だけ（記録を確かめる決まりより緩くならない）', () => {
    for (const u of [...BAD_URLS, ...SHAPE_BAD_URLS, 'https://example.com/news/1', 'https://a.b.example.org/x'])
      expect([u, guideLinkUrl(u) !== null]).toEqual([u, isGuideUrl(u) && isPlainHttpsUrl(u)])
    // isGuideUrl に外れる物は、どれも落とす
    for (const u of BAD_URLS) expect([u, isGuideUrl(u), guideLinkUrl(u)]).toEqual([u, false, null])
  })

  it('リンクの横に出すホスト名（決まりに合う URL だけ。小文字）。リンクにしない URL の横にはホスト名を出さない', () => {
    expect(guideHostOf('https://News.Example.com/a')).toBe('news.example.com')
    for (const u of [...BAD_URLS, ...SHAPE_BAD_URLS]) expect([u, guideHostOf(u)]).toEqual([u, null])
  })
})

describe('guideArticlesOf（配信の道しるべを記録に入れる形に）', () => {
  it('題 200字・社名 60字で切り、改行は空白に。URL が決まりに外れる物・題か社名の無い物・同じ URL は落とし、3件まで', () => {
    const L = RECORD_LIMITS.word
    const got = guideArticlesOf([
      { title: 'あ'.repeat(L.articleTitle + 5), outletName: 'い'.repeat(L.articleOutlet + 5), url: 'https://example.com/1' },
      { title: '題', outletName: '△△通信', url: 'javascript:alert(1)' },
      { title: '題\n二行目', outletName: '△△通信', url: 'https://example.com/2' },
      { title: '同じ URL', outletName: '△△通信', url: 'https://example.com/2' },
      { title: '', outletName: '△△通信', url: 'https://example.com/3' },
      { title: '題', outletName: '  ', url: 'https://example.com/4' },
      { title: '題', outletName: '△△通信', url: 'http://example.com/5' },
      { title: '3件目', outletName: '△△通信', url: 'https://example.com/6' },
      { title: '4件目', outletName: '△△通信', url: 'https://example.com/7' },
    ])
    expect(got).toEqual([
      { title: 'あ'.repeat(L.articleTitle), outletName: 'い'.repeat(L.articleOutlet), url: 'https://example.com/1' },
      { title: '題 二行目', outletName: '△△通信', url: 'https://example.com/2' },
      { title: '3件目', outletName: '△△通信', url: 'https://example.com/6' },
    ])
    expect(guideArticlesOf(null)).toEqual([])
    expect(guideArticlesOf([null, 'x', { title: 1 }])).toEqual([])
  })

  it('形のそろわない URL の物は落とし、題・社名の制御文字・書式文字（NUL・向きの印・ゼロ幅）は外す', () => {
    const got = guideArticlesOf([
      ...SHAPE_BAD_URLS.map((url) => ({ title: '題', outletName: '△△通信', url })),
      { title: '題\u0000の\u202e中\u200b身', outletName: '△△\u2066通信\u0007', url: 'https://example.com/ok' },
    ])
    expect(got).toEqual([{ title: '題の中身', outletName: '△△通信', url: 'https://example.com/ok' }])
  })
})

describe('triggerLinkUrl（拾ったきっかけのリンク）', () => {
  it('急上昇: 道しるべの決まりに合い、急上昇の一覧のホストの物だけ', () => {
    const t = (url: unknown) => ({ kind: 'trends', geo: 'JP', term: null, at: null, url })
    expect(triggerLinkUrl(t('https://example.net/trending?geo=JP'), OUTLETS)).toBe('https://example.net/trending?geo=JP')
    expect(triggerLinkUrl(t('https://example.com/trending'), OUTLETS)).toBeNull()
    for (const u of BAD_URLS) expect([u, triggerLinkUrl(t(u), OUTLETS)]).toEqual([u, null])
    expect(triggerLinkUrl(t('https://example.net:443/trending'), OUTLETS)).toBeNull()
    for (const u of SHAPE_BAD_URLS.map((x) => x.replace('example.com', 'example.net')))
      expect([u, triggerLinkUrl(t(u), OUTLETS)]).toEqual([u, null])
    // ふだんの一覧では Google トレンドの日本のホストだけ
    expect(triggerLinkUrl(t('https://trends.google.co.jp/trending?geo=JP'), DEFAULT_OUTLETS)).toBe(
      'https://trends.google.co.jp/trending?geo=JP',
    )
    expect(triggerLinkUrl(t('https://trends.google.co.jp.example.com/x'), DEFAULT_OUTLETS)).toBeNull()
  })

  it('発表: 出典と同じ社の決まったホストの物だけ（sourceLinkUrl に { outlet, url, via: null } を渡す形と同じ）', () => {
    const t = (url: unknown, outlet: unknown = '〇〇省') => ({ kind: 'notice', outlet, title: '題', at: null, url })
    expect(triggerLinkUrl(t('https://example.com/notice/1'), OUTLETS)).toBe('https://example.com/notice/1')
    expect(triggerLinkUrl(t('https://example.org/notice/1'), OUTLETS)).toBeNull()
    expect(triggerLinkUrl(t('javascript:alert(1)'), OUTLETS)).toBeNull()
    expect(triggerLinkUrl(t('http://example.com/notice/1'), OUTLETS)).toBeNull()
    // 斜線の無い形（https のページの上では相対の道になる）・書いてあるポート・改行入り・形のそろわない URL もリンクにしない
    for (const u of [
      'https:example.com/notice/1',
      'https:/example.com/notice/1',
      'https://example.com:443/notice/1',
      'https://example.com:/notice/1',
      'https://example.com/notice/1\n偽の行',
      ...SHAPE_BAD_URLS,
    ])
      expect([u, triggerLinkUrl(t(u), OUTLETS), sourceLinkUrl({ outlet: '〇〇省', url: u, via: null }, OUTLETS)]).toEqual([
        u,
        null,
        null,
      ])
    // 信号の社を発表の社と名乗っても、リンクにしない
    expect(triggerLinkUrl(t('https://example.net/trending', '▽▽トレンド'), OUTLETS)).toBeNull()
    expect(triggerLinkUrl(t('https://example.com/notice/1', 3), OUTLETS)).toBeNull()
  })

  it('定番・知らない種類・形の分からない値は null', () => {
    expect(triggerLinkUrl({ kind: 'staple', via: 'field', from: null }, OUTLETS)).toBeNull()
    expect(triggerLinkUrl({ kind: 'wiki-events', url: 'https://example.com/' }, OUTLETS)).toBeNull()
    expect(triggerLinkUrl(null, OUTLETS)).toBeNull()
  })
})

describe('写し（repairWord・repairEdition）の URL は受け取った文字のまま。画面は href にする前にここを通す', () => {
  /** 決まりに外れる URL の入った言葉の記録（形の確かめを通る最小の形） */
  const raw = {
    id: '2026-11-29-12-abcdefgh',
    v: 2,
    editionId: '2026-11-29-12',
    word: '〇〇税',
    articles: [
      { title: '題1', outletName: '△△通信', url: 'javascript:alert(1)' },
      { title: '題2', outletName: '△△通信', url: 'http://example.com/a' },
      { title: '題3', outletName: '△△通信', url: 'https://example.com/a' },
    ],
    trigger: { kind: 'trends', geo: 'JP', term: '〇〇税', at: '2026-11-29T09:00+09:00', url: 'javascript:alert(1)' },
    sources: [
      {
        outlet: '〇〇省',
        title: '題',
        url: 'javascript:alert(1)',
        publishedAt: null,
        publishedNote: null,
        via: null,
        readAt: null,
      },
    ],
  }

  it('記事への道しるべ・急上昇のきっかけ・出典: javascript: と http: はリンクにならない', () => {
    const r = repairWord(raw, { outlets: OUTLETS })
    if (r.kind !== 'ok') throw new Error('写しにできない')
    const w = r.value
    expect(w.articles.map((a) => a.url)).toEqual(['javascript:alert(1)', 'http://example.com/a', 'https://example.com/a'])
    expect(w.articles.map((a) => guideLinkUrl(a.url))).toEqual([null, null, 'https://example.com/a'])
    expect(w.trigger?.kind === 'trends' && w.trigger.url).toBe('javascript:alert(1)')
    expect(triggerLinkUrl(w.trigger, OUTLETS)).toBeNull()
    expect(w.sources[0].link).toBeNull()
    expect(sourceLinkUrl(w.sources[0], OUTLETS)).toBeNull()
  })

  it('発表のきっかけ: javascript: と http: はリンクにならない', () => {
    for (const url of ['javascript:alert(1)', 'http://example.com/notice/1']) {
      const r = repairWord(
        { ...raw, trigger: { kind: 'notice', outlet: '〇〇省', title: '題', at: null, url } },
        { outlets: OUTLETS },
      )
      if (r.kind !== 'ok') throw new Error('写しにできない')
      expect(r.value.trigger?.kind === 'notice' && r.value.trigger.url).toBe(url)
      expect(triggerLinkUrl(r.value.trigger, OUTLETS)).toBeNull()
    }
  })

  it('版の「また話題に」の行の道しるべ: javascript: と http: はリンクにならない', () => {
    const r = repairEdition({
      id: '2026-11-29-12',
      v: 1,
      date: '2026-11-29',
      slot: '12',
      order: [],
      again: [
        {
          termId: 't000000000000',
          term: '〇〇税',
          oneLine: '一言',
          wordId: null,
          at: '2026-11-29T09:00+09:00',
          articles: [
            { title: '題1', outletName: '△△通信', url: 'javascript:alert(1)' },
            { title: '題2', outletName: '△△通信', url: 'http://example.com/a' },
            { title: '題3', outletName: '△△通信', url: 'https://example.com/b' },
          ],
        },
      ],
    })
    if (r.kind !== 'ok') throw new Error('写しにできない')
    expect(r.value.again[0].articles.map((a) => guideLinkUrl(a.url))).toEqual([null, null, 'https://example.com/b'])
  })
})
