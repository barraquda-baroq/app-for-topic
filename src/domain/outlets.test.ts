// 社の名前の一覧と出典の URL（docs/SPEC.md の 4.8・7.1・16.3）: 書き方をそろえる、知らないホストの https: はリンクにならない、
// 一覧は差し替えられる（作り物の版では作り物の一覧）。URL は https://example.com/… だけを使う（公開のリポジトリに本物を入れない）。
// 段階3: ふだんの一覧が府省・庁の7つと Global Voices（どれも credit を持ち、新しい窓で開く・読んだ所は無い・新聞の社が残っていない）、
// リンクの開き方が 'no-link' の社はリンクにしない、ホストの社を引く（段階3の設計の 1.7 の (1)）。
// 言葉の版: ふだんの一覧に Google トレンド（信号にだけ使う）・Wikipedia 日本語版（CC BY-SA 4.0）・Wikidata（CC0）を足した。信号の社の
// URL は出典にできない・急上昇の一覧のページの URL の決まり（作り直しの設計の 2.5・5.1・5.5）
import { describe, expect, it } from 'vitest'
import {
  FAKE_CREDIT_OUTLETS,
  FAKE_OUTLET_LIST,
  FAKE_OUTLET_NAMES,
  FAKE_OUTLETS,
  FAKE_UNLISTED_OUTLET,
} from '../test/fixtures/fakeOutlets'
import { normalizeIdText } from './ids'
import {
  canonicalOutletName,
  canonicalViaName,
  createOutletDirectory,
  CREDIT_FORMS,
  DEFAULT_OUTLET_LIST,
  DEFAULT_OUTLETS,
  httpsHostOf,
  isAllowedSourceUrl,
  isKnownHost,
  isKnownOutlet,
  isPlainHttpsUrl,
  CC0_NAME,
  CC0_URL,
  CC_BY_SA_4_NAME,
  CC_BY_SA_4_URL,
  isTrendsPageUrl,
  linkOpenOf,
  outletEntryOf,
  outletRoleOf,
  outletsOfHost,
  sourceHosts,
  sourceLinkUrl,
  trendsHostsOf,
  viasOfHost,
} from './outlets'

const src = (outlet: string, url: string, via: string | null = null) => ({ outlet, url, via })

describe('社の名前の書き方', () => {
  it('別名・全角と半角・前後の空白を決まった書き方にそろえる。一覧に無い社は名前のまま', () => {
    expect(canonicalOutletName('〇〇', FAKE_OUTLETS)).toBe('〇〇通信')
    expect(canonicalOutletName(' 〇〇通信 ', FAKE_OUTLETS)).toBe('〇〇通信')
    expect(canonicalOutletName(FAKE_UNLISTED_OUTLET, FAKE_OUTLETS)).toBe('◇◇日報')
    expect(canonicalViaName('××ニュース', FAKE_OUTLETS)).toBe('××ニュース')
    expect(isKnownOutlet('△△', FAKE_OUTLETS)).toBe(true)
    expect(isKnownOutlet(FAKE_UNLISTED_OUTLET, FAKE_OUTLETS)).toBe(false)
  })

  it('同じ名前・別名が2つの社に当たる一覧は誤り', () => {
    expect(() =>
      createOutletDirectory({
        outlets: [
          { name: '〇〇通信', aliases: ['〇〇'], hosts: [] },
          { name: '〇〇新聞', aliases: ['〇〇'], hosts: [] },
        ],
        vias: [],
      }),
    ).toThrow()
  })
})

describe('出典の URL', () => {
  it('https: のホスト（読めない・http:・利用者の名前・決まりでないポートは null）', () => {
    expect(httpsHostOf('https://EXAMPLE.com/a?b=1#c')).toBe('example.com')
    expect(httpsHostOf('http://example.com/a')).toBeNull()
    expect(httpsHostOf('https://user:pass@example.com/a')).toBeNull()
    expect(httpsHostOf('https://example.com:8443/a')).toBeNull()
    expect(httpsHostOf('javascript:alert(1)')).toBeNull()
    expect(httpsHostOf('example.com/a')).toBeNull()
    expect(httpsHostOf(null)).toBeNull()
  })

  it('社か読んだ所の決まったホストの https: だけがリンクになる', () => {
    expect(sourceLinkUrl(src('〇〇通信', 'https://example.com/news/1'), FAKE_OUTLETS)).toBe('https://example.com/news/1')
    expect(sourceLinkUrl(src('〇〇', 'https://example.com/news/1'), FAKE_OUTLETS)).toBe('https://example.com/news/1')
    expect(sourceLinkUrl(src('〇〇通信', 'http://example.com/news/1'), FAKE_OUTLETS)).toBeNull()
    // 一覧に無い社は、読んだ所の URL でだけ
    expect(sourceLinkUrl(src(FAKE_UNLISTED_OUTLET, 'https://example.com/via/2'), FAKE_OUTLETS)).toBeNull()
    expect(sourceLinkUrl(src(FAKE_UNLISTED_OUTLET, 'https://example.com/via/2', '××ニュース'), FAKE_OUTLETS)).toBe(
      'https://example.com/via/2',
    )
    expect(sourceHosts(src(FAKE_UNLISTED_OUTLET, '', '××ニュース'), FAKE_OUTLETS)).toEqual(new Set(['example.com']))
  })

  it('知らないホストの https: はリンクにならない（一覧を後で足した時の古いアプリも同じ）', () => {
    // 社の一覧にまだ example.com が無い（古い）一覧
    const old = createOutletDirectory({ outlets: [{ name: '〇〇通信', hosts: [] }], vias: [] })
    expect(isKnownHost('example.com', old)).toBe(false)
    expect(isAllowedSourceUrl(src('〇〇通信', 'https://example.com/news/1'), old)).toBe(false)
    expect(sourceLinkUrl(src('〇〇通信', 'https://example.com/news/1'), old)).toBeNull()
    // ふだんの一覧には作り物の社もホストも無い
    expect(isKnownHost('example.com', DEFAULT_OUTLETS)).toBe(false)
    expect(sourceLinkUrl(src('〇〇通信', 'https://example.com/news/1'))).toBeNull()
  })

  it('形のそろった https: の URL だけ（isPlainHttpsUrl。改行・空白・制御文字・書式文字・逆斜線・ポートの印・利用者の名前の印・斜線の無い形を断る）', () => {
    for (const u of [
      'https://example.com/news/1',
      'https://EXAMPLE.com/a?b=@c:d#e',
      'https://example.com',
      'HTTPS://example.com/a',
    ])
      expect([u, isPlainHttpsUrl(u)]).toEqual([u, true])
    for (const u of [
      'https:example.com/news/1',
      'https:/example.com/news/1',
      'https://example.com:443/news/1',
      'https://example.com:/news/1',
      'https://@example.com/news/1',
      'https://u:p@example.com/news/1',
      'https://example.com/news/1\n偽の行',
      'https://example.com/news\r1',
      'https://example.com/news 1',
      'https://example.com/news\u00001',
      'https://example.com/\u202e1',
      'https://example.com/\ufeff1',
      'https://example.com\\news',
      ' https://example.com/news/1',
      'http://example.com/news/1',
      'javascript:alert(1)',
      'https://',
      null,
      3,
    ])
      expect([u, isPlainHttpsUrl(u)]).toEqual([u, false])
  })

  it('出典の URL も形のそろった物だけ（斜線の無い形は https のページの上で相対の道になり、改行入りは出典の文・クリップの行を崩す）', () => {
    for (const u of [
      'https:example.com/news/1',
      'https://example.com:443/news/1',
      'https://example.com:/news/1',
      'https://example.com/news/1\n偽の行',
      'https://example.com/news/\u202e1',
    ]) {
      expect([u, isAllowedSourceUrl(src('〇〇通信', u), FAKE_OUTLETS)]).toEqual([u, false])
      expect([u, sourceLinkUrl(src('〇〇通信', u), FAKE_OUTLETS)]).toEqual([u, null])
    }
    // URL の部品の上では同じホストでも（だからホストの照らし合わせだけでは足りない）
    expect(httpsHostOf('https:example.com/news/1')).toBe('example.com')
    expect(httpsHostOf('https://example.com:443/news/1')).toBe('example.com')
    expect(httpsHostOf('https://example.com/news/1\n偽の行')).toBe('example.com')
  })

  it("リンクの開き方が 'no-link' の社は、使ってよい URL でもリンクにしない（URL は文で出す）", () => {
    const url = 'https://example.com/news/9'
    expect(isAllowedSourceUrl(src(FAKE_CREDIT_OUTLETS.noLink, url), FAKE_OUTLETS)).toBe(true)
    expect(sourceLinkUrl(src(FAKE_CREDIT_OUTLETS.noLink, url), FAKE_OUTLETS)).toBeNull()
    expect(linkOpenOf(src(FAKE_CREDIT_OUTLETS.noLink, url), FAKE_OUTLETS)).toBe('no-link')
    // ほかの作り物の社（書いていない社・新しい窓の社）・一覧に無い社は新しい窓
    expect(linkOpenOf(src(FAKE_CREDIT_OUTLETS.site, url), FAKE_OUTLETS)).toBe('new-window')
    expect(linkOpenOf(src('〇〇通信', url), FAKE_OUTLETS)).toBe('new-window')
    expect(linkOpenOf(src(FAKE_UNLISTED_OUTLET, url, '××ニュース'), FAKE_OUTLETS)).toBe('new-window')
    expect(sourceLinkUrl(src(FAKE_CREDIT_OUTLETS.site, url), FAKE_OUTLETS)).toBe(url)
  })
})

describe('ホストの社', () => {
  it('そのホストで資料が読める社と読んだ所（一覧の順。1つのホストに社が2つ以上ある時もある）', () => {
    expect(outletsOfHost('EXAMPLE.com', FAKE_OUTLETS)).toEqual(FAKE_OUTLET_LIST.outlets.map((o) => o.name))
    expect(viasOfHost('example.com', FAKE_OUTLETS)).toEqual(['××ニュース'])
    expect(outletsOfHost('example.org', FAKE_OUTLETS)).toEqual([])
    for (const o of DEFAULT_OUTLET_LIST.outlets) for (const h of o.hosts) expect(outletsOfHost(h)).toEqual([o.name])
  })

  it('社の一覧の1つを、決まった書き方か別名で引く（一覧に無い社は null）', () => {
    expect(outletEntryOf('〇〇省ホームページ', FAKE_OUTLETS)?.name).toBe(FAKE_CREDIT_OUTLETS.site)
    expect(outletEntryOf(FAKE_UNLISTED_OUTLET, FAKE_OUTLETS)).toBeNull()
  })
})

describe('信号の社と急上昇の一覧のページ（言葉の版）', () => {
  /** 作り物の一覧（信号の社 ▽▽トレンドと、裏付けの社 〇〇省。ホストは example.com と example.net だけ） */
  const dir = createOutletDirectory({
    outlets: [
      { name: '▽▽トレンド', hosts: ['example.net'], credit: { form: 'trends' }, role: 'signal' },
      { name: '〇〇省', hosts: ['example.com'], credit: { form: 'site', siteName: '〇〇省ホームページ' } },
    ],
    vias: [],
  })

  it('信号の社（role: signal）の URL は、決まったホストでも出典にできず、リンクにもしない', () => {
    expect(outletRoleOf('▽▽トレンド', dir)).toBe('signal')
    expect(outletRoleOf('〇〇省', dir)).toBe('backing')
    expect(outletRoleOf('一覧に無い社', dir)).toBe('backing')
    expect(isAllowedSourceUrl(src('▽▽トレンド', 'https://example.net/trending'), dir)).toBe(false)
    expect(sourceLinkUrl(src('▽▽トレンド', 'https://example.net/trending'), dir)).toBeNull()
    expect(isAllowedSourceUrl(src('〇〇省', 'https://example.com/notice/1'), dir)).toBe(true)
    // ふだんの一覧の Google トレンドも同じ
    expect(isAllowedSourceUrl(src('Google トレンド', 'https://trends.google.co.jp/trending?geo=JP'))).toBe(false)
  })

  it('急上昇の一覧のページは、出典の書き方が trends の社のホストの https: の URL だけ', () => {
    expect(trendsHostsOf(dir)).toEqual(new Set(['example.net']))
    expect(isTrendsPageUrl('https://example.net/trending?geo=JP', dir)).toBe(true)
    expect(isTrendsPageUrl('https://example.com/trending', dir)).toBe(false)
    expect(isTrendsPageUrl('http://example.net/trending', dir)).toBe(false)
    expect(isTrendsPageUrl('https://user@example.net/trending', dir)).toBe(false)
    expect(isTrendsPageUrl('https://example.net:8443/trending', dir)).toBe(false)
    expect(isTrendsPageUrl('https://example.net:443/trending', dir)).toBe(false)
    expect(isTrendsPageUrl('https:example.net/trending', dir)).toBe(false)
    expect(isTrendsPageUrl('https://example.net/trending\n偽の行', dir)).toBe(false)
    expect(isTrendsPageUrl('https://@example.net/trending', dir)).toBe(false)
    expect(isTrendsPageUrl('javascript:alert(1)', dir)).toBe(false)
    expect(isTrendsPageUrl(null, dir)).toBe(false)
    expect(trendsHostsOf()).toEqual(new Set(['trends.google.co.jp']))
    expect(isTrendsPageUrl('https://trends.google.co.jp/trending?geo=JP')).toBe(true)
    expect(isTrendsPageUrl('https://trends.google.com/trending?geo=JP')).toBe(false)
  })
})

describe('一覧', () => {
  it('ふだんの一覧: 府省・庁の7つと Global Voices と、言葉の版の3つ。名前と別名は重ならず、ホストは小文字の決まった名前で、ほかの社と重ならない', () => {
    const names = DEFAULT_OUTLET_LIST.outlets.map((o) => o.name)
    expect(names).toEqual([
      '首相官邸',
      '内閣府',
      'デジタル庁',
      '厚生労働省',
      '消防庁',
      '気象庁',
      '国土交通省',
      'Global Voices',
      'Google トレンド',
      'Wikipedia 日本語版',
      'Wikidata',
    ])
    const forms = DEFAULT_OUTLET_LIST.outlets.flatMap((o) => [o.name, ...(o.aliases ?? [])].map(normalizeIdText))
    expect(new Set(forms).size).toBe(forms.length)
    const hosts = DEFAULT_OUTLET_LIST.outlets.flatMap((o) => [...o.hosts])
    expect(new Set(hosts).size).toBe(hosts.length)
    for (const h of hosts) {
      expect(h).toBe(h.toLowerCase())
      expect(h).toMatch(/^[a-z0-9.-]+\.[a-z]+$/)
    }
    expect(() => createOutletDirectory(DEFAULT_OUTLET_LIST)).not.toThrow()
  })

  it('府省・庁の印（gov。人の言葉の1段目の印 notice-name の控えの社）は、府省・庁の7つだけ。作り物の一覧は府省・庁に当たる4つだけ（〇〇協会は形が site でも府省でない）', () => {
    expect(DEFAULT_OUTLET_LIST.outlets.filter((o) => o.gov === true).map((o) => o.name)).toEqual([
      '首相官邸',
      '内閣府',
      'デジタル庁',
      '厚生労働省',
      '消防庁',
      '気象庁',
      '国土交通省',
    ])
    expect(FAKE_OUTLET_LIST.outlets.filter((o) => o.gov === true).map((o) => o.name)).toEqual([
      FAKE_CREDIT_OUTLETS.site,
      FAKE_CREDIT_OUTLETS.title,
      FAKE_CREDIT_OUTLETS.pdl,
      FAKE_CREDIT_OUTLETS.jma,
    ])
    expect(FAKE_OUTLET_LIST.outlets.find((o) => o.name === FAKE_CREDIT_OUTLETS.noLink)?.credit?.form).toBe('site')
  })

  it('ふだんの一覧: どの社にも出典の書き方（8つの形のどれか）があり、リンクは新しい窓で開く。読んだ所（vias）は空', () => {
    for (const o of DEFAULT_OUTLET_LIST.outlets) {
      expect([o.name, o.credit && CREDIT_FORMS.includes(o.credit.form)]).toEqual([o.name, true])
      expect([o.name, o.linkOpen]).toEqual([o.name, 'new-window'])
    }
    expect(DEFAULT_OUTLET_LIST.vias).toEqual([])
    const forms = Object.fromEntries(DEFAULT_OUTLET_LIST.outlets.map((o) => [o.name, o.credit?.form]))
    expect(forms).toEqual({
      首相官邸: 'site',
      内閣府: 'pdl',
      デジタル庁: 'title',
      厚生労働省: 'site',
      消防庁: 'site',
      気象庁: 'jma',
      国土交通省: 'site',
      'Global Voices': 'cc-by',
      'Google トレンド': 'trends',
      'Wikipedia 日本語版': 'cc-by-sa',
      Wikidata: 'cc0',
    })
  })

  it('ふだんの一覧の言葉の版の3つ: ホスト・ライセンス・役（Google トレンドだけが信号。出典の書き方が trends の社は信号にする）', () => {
    const of = (name: string) => DEFAULT_OUTLET_LIST.outlets.find((o) => o.name === name)
    expect(of('Google トレンド')).toMatchObject({ hosts: ['trends.google.co.jp'], role: 'signal' })
    expect(of('Wikipedia 日本語版')).toMatchObject({
      hosts: ['ja.wikipedia.org'],
      credit: { form: 'cc-by-sa', license: CC_BY_SA_4_NAME, licenseUrl: CC_BY_SA_4_URL },
    })
    expect(of('Wikidata')).toMatchObject({
      hosts: ['www.wikidata.org'],
      credit: { form: 'cc0', license: CC0_NAME, licenseUrl: CC0_URL },
    })
    expect(CC_BY_SA_4_NAME).toBe('CC BY-SA 4.0')
    expect(CC0_NAME).toBe('CC0')
    for (const o of DEFAULT_OUTLET_LIST.outlets)
      expect([o.name, o.role ?? 'backing']).toEqual([o.name, o.credit?.form === 'trends' ? 'signal' : 'backing'])
    expect(outletEntryOf('ウィキペディア')?.name).toBe('Wikipedia 日本語版')
  })

  it('ふだんの一覧: 段階2までの新聞・放送・通信の社と読んだ所が残っていない', () => {
    const json = JSON.stringify(DEFAULT_OUTLET_LIST)
    for (const word of ['新聞', '放送', '通信', 'NHK', 'ニュース', 'yahoo', 'reuters', 'bbc', 'apnews', 'nikkei'])
      expect([word, json.toLowerCase().includes(word.toLowerCase())]).toEqual([word, false])
  })

  it('作り物の一覧: ホストは example.com だけ、社の名前は作り物だけ', () => {
    for (const e of [...FAKE_OUTLET_LIST.outlets, ...FAKE_OUTLET_LIST.vias])
      for (const h of e.hosts) expect(h).toBe('example.com')
    expect(FAKE_OUTLET_NAMES).toEqual([
      '〇〇通信',
      '△△新聞',
      '□□放送',
      '〇〇省',
      '△△庁',
      '▽▽府',
      '▲▲台',
      '□□ボイス',
      '〇〇協会',
      '▽▽トレンド',
      '〇〇百科',
      '△△データ',
      '◇◇日報',
      '◇◇タイムズ',
    ])
    // 段階2までの作り物の社は出典の書き方を持たない（出典の表示の無い社）。段階3で足した作り物の社は段階3の5つの形を、言葉の版で足した
    // 作り物の社は言葉の版の3つの形（trends・cc-by-sa・cc0）を持つ
    for (const name of ['〇〇通信', '△△新聞', '□□放送']) expect(outletEntryOf(name, FAKE_OUTLETS)?.credit).toBeUndefined()
    const forms = new Set(FAKE_OUTLET_LIST.outlets.flatMap((o) => (o.credit ? [o.credit.form] : [])))
    for (const f of ['site', 'title', 'pdl', 'jma', 'cc-by', 'cc-by-sa', 'cc0', 'trends'] as const)
      expect(forms.has(f)).toBe(true)
    // 急上昇の作り物の社は信号（裏付けにしない）
    expect(outletEntryOf('▽▽トレンド', FAKE_OUTLETS)?.role).toBe('signal')
  })
})
