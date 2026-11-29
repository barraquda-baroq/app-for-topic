// 言葉の下書きの入力から記録を組み立てる（src/domain/assemble.ts。作り直しの設計の 4.4・9.2 の W1b）: 出典は控えから（読んだ日・著者・
// 信号の出どころを断る）・道しるべは候補の表から（同じ決まりで落とす）・決まった文を外す（改行もつなぐ）・急上昇の語は見出しと同じ時だけ・
// 急上昇の時刻は日本時間・立場の並べ替えと paths の添え字・interest の並び（maker → ai。名前の照らし合わせ）・prevDate は「届けた」の表から・
// aiAsOf は回から・check は null にしない・探す語（既定は見出しの語・1〜40字）・別名は5件まで・point は1つまで・kind はきっかけに合わせる・
// 見出しの語の辞書の説明（一言で・読み・時点）と新しい語・欄の道は入力の道で値を引かない。
// 中身は作り物（〇〇税・〇〇省・△△通信・https://example.com/…）だけ。共有の作り物（src/test/fixtures）は使わない
import { describe, expect, it } from 'vitest'
import { assembleWord, makerMentioned, type SourceMaterial, type TriggerCandidate, type WordAssembleContext } from './assemble'
import { FIXED_TEXTS } from './fixedTexts'
import { termIdOf, topicIdOf } from './ids'
import type { WordDraftInput } from './input'
import { RECORD_LIMITS } from './limits'
import { CC_BY_SA_4_NAME, CC_BY_SA_4_URL, createOutletDirectory } from './outlets'
import type { TermEntry } from './types'
import { checkWord } from './validate'

/** 作り物の社の一覧（ホストは example.com・example.net・example.org だけ） */
const OUTLETS = createOutletDirectory({
  outlets: [
    { name: '〇〇省', hosts: ['example.com'], credit: { form: 'site', siteName: '〇〇省ホームページ' } },
    { name: '▽▽トレンド', hosts: ['example.net'], credit: { form: 'trends' }, role: 'signal' },
    {
      name: '〇〇事典',
      hosts: ['example.org'],
      credit: { form: 'cc-by-sa', license: CC_BY_SA_4_NAME, licenseUrl: CC_BY_SA_4_URL },
    },
    {
      name: '□□ボイス',
      hosts: ['www.example.org'],
      credit: { form: 'cc-by', license: 'CC BY 3.0', licenseUrl: 'https://example.org/l' },
    },
    { name: '△△庁', hosts: ['sub.example.com'] },
    { name: '△△協会', hosts: ['sub.example.com'] },
  ],
  vias: [],
})

/** base を繰り返して、ちょうど n字にする（作り物の文の長さをそろえる） */
const fit = (base: string, n: number): string => {
  const cs = Array.from(base)
  return Array.from({ length: n }, (_, i) => cs[i % cs.length]).join('')
}

/** 2026-11-29 10:30（日本時間。回の時刻） */
const NOW = Date.UTC(2026, 10, 29, 1, 30)

const entry = (key: string, explanation: string, extra: Partial<TermEntry> = {}): TermEntry => ({
  termId: termIdOf(key),
  key,
  term: key,
  aliases: [],
  explanation,
  asOf: null,
  rev: 1,
  ...extra,
})

const ONE_LINE = fit('△△市が泊まる人から集める作り物の税。', 35)
/** 辞書（見出しの語は前に見出しにした形。つながる言葉は一行の形） */
const DICT_ENTRIES: TermEntry[] = [
  entry('〇〇税', ONE_LINE, { aliases: ['〇〇の税'], asOf: '2026-11', reading: 'まるまるぜい' }),
  entry('観光', 'ほかの土地を訪ねて楽しむこと。', { aliases: ['ツーリズム'] }),
  entry('地方の税', '市や県が集めて使う税のこと。', {
    aliases: ['地方税', '地税', '県の税', '市の税', '町の税', '村の税', '区の税'],
  }),
  entry('税の決まり', '税の額や集め方を決めた決まり。'),
  entry('市の予算', '市が1年に使うお金の計画のこと。', { asOf: '2026-04' }),
]
const DICT = new Map(DICT_ENTRIES.map((e) => [e.termId, e]))

/** 資料の控え（m1 は〇〇省の発表。m2 は〇〇事典の記事） */
const MATERIALS: Record<string, SourceMaterial> = {
  m1: {
    url: 'https://example.com/notice/1',
    title: '〇〇税の見直しについて',
    published: '2026-11-20',
    bodyChars: 800,
    read: true,
    fetchedAt: Date.UTC(2026, 10, 28, 16, 0),
    body: '〇〇税の見直しを始めます。',
  },
  m2: {
    url: 'https://example.org/wiki/x',
    title: '〇〇税',
    published: null,
    bodyChars: 3000,
    read: true,
    fetchedAt: Date.UTC(2026, 10, 29, 0, 0),
  },
}

/** 候補の控え（c1 は急上昇、c2 は発表） */
const CANDIDATES: Record<string, TriggerCandidate> = {
  c1: {
    kind: 'trends',
    term: '〇〇税',
    at: 'Sun, 29 Nov 2026 00:15:00 +0000',
    url: 'https://example.net/trending?geo=JP',
    articles: [{ title: '〇〇税の見直しが進む', outletName: '△△通信', url: 'https://example.com/a/1' }],
  },
  c2: {
    kind: 'notice',
    outlet: '〇〇省',
    title: '〇〇税の見直しについて',
    published: '2026-11-20',
    url: 'https://example.com/notice/1',
    body: '本文',
  },
}

/** 作り物の下書きの入力（組み立てると、断る物も知らせる物も無い1語。本文 1,351字） */
function makeInput(): WordDraftInput {
  return {
    rank: 1,
    kind: 'trend',
    subject: 'term',
    field: 'economy',
    word: { termId: termIdOf('〇〇税') },
    reading: 'まるまるぜい',
    asOf: '2026-11',
    oneLine: ONE_LINE,
    what: fit('〇〇税は、△△市に泊まる人が宿の代金と一緒に払う作り物の税です。', 220),
    why: fit('集めたお金は観光の案内や道の手入れに使われ、市の予算の組み方に関わります。', 320),
    now: [
      { t: 'checked', text: fit('〇〇省は、〇〇税の集め方の見直しを始めたとしている。', 120), refs: ['m1'] },
      { t: 'ai', text: fit('ほかの市でも、似た作り物の税を考える動きがありました。', 110) },
      { t: 'point' },
    ],
    view: {
      stances: [
        { name: '今の仕組みを保つ立場', lean: 'keep', text: fit('この立場は〇〇税で観光の財源を確かめる。', 120), refs: [] },
        { name: '税を広げる立場', lean: 'change', text: fit('この立場は〇〇税で観光の財源を広げる。', 120), refs: [] },
      ],
      split: fit('観光の財源を誰が負うかで考えが分かれます。', 40),
      paths: [
        { stance: 0, gain: fit('今の負担のままです。', 20), cost: fit('財源が足りなくなりえます。', 20) },
        { stance: 1, gain: fit('観光の財源が増えます。', 20), cost: fit('泊まる人の負担が増えます。', 20) },
      ],
      note: null,
    },
    related: [
      { termId: termIdOf('観光'), line: fit('ほかの土地を訪ねて楽しむこと。', 25) },
      { termId: termIdOf('地方の税'), line: fit('市や県が集めて使う税のこと。', 25) },
      { termId: termIdOf('税の決まり'), line: fit('税の額や集め方を決めた決まり。', 25) },
      { termId: termIdOf('市の予算'), line: fit('市が1年に使うお金の計画のこと。', 25) },
    ],
    trigger: 'c1',
    backing: ['m1'],
    basis: { what: { by: 'sources', refs: ['m1'] }, why: { by: 'ai', refs: [] } },
    aiIsParty: false,
    searchExtra: null,
  }
}

function makeCtx(over: Partial<WordAssembleContext> = {}): WordAssembleContext {
  return {
    editionId: '2026-11-29-12',
    runId: 'r202611291016-ab12',
    model: 'fake-writer-model',
    createdAt: NOW,
    aiAsOf: '2026-05',
    dict: DICT,
    material: (ref) => MATERIALS[ref] ?? null,
    candidate: (ref) => CANDIDATES[ref] ?? null,
    outlets: OUTLETS,
    ...over,
  }
}

/** 入力と手がかりを変えて組み立てる */
function setup(edit: (x: { input: WordDraftInput; ctx: WordAssembleContext }) => void = () => {}) {
  const x = { input: makeInput(), ctx: makeCtx() }
  edit(x)
  return assembleWord(x.input, x.ctx)
}
const codes = (r: { errors: { path: string; code: string }[] }) => r.errors.map((e) => [e.path, e.code])

describe('組み立て: そのまま', () => {
  it('作り物の入力は、断る物も知らせる物も無い記録になる（checkWord を通る・id は中身の指紋・入力は変えない）', () => {
    const input = makeInput()
    const before = JSON.stringify(input)
    const r = assembleWord(input, makeCtx())
    expect(r.errors).toEqual([])
    expect(r.warnings).toEqual([])
    expect(r.word).not.toBeNull()
    const w = r.word!
    expect(w.id).toBe(topicIdOf(w))
    expect(w.v).toBe(2)
    expect(checkWord(w, { outlets: OUTLETS })).toEqual({ errors: [], warnings: [] })
    expect(JSON.stringify(input)).toBe(before)
    expect(r.termEntries).toEqual([])
  })

  it('見出しの語は辞書から（表記・別名）。読み・時点・一言では入力から', () => {
    const w = setup().word!
    expect([w.word, w.termId, w.aliases, w.reading, w.asOf]).toEqual([
      '〇〇税',
      termIdOf('〇〇税'),
      ['〇〇の税'],
      'まるまるぜい',
      '2026-11',
    ])
  })
})

describe('組み立て: 出典は控えから', () => {
  it('URL・題・掲載日時・読んだ日（控えを取った時刻の日本時間の日付）を控えから書く。社は控えのホストから', () => {
    const w = setup().word!
    expect(w.sources).toEqual([
      {
        outlet: '〇〇省',
        title: '〇〇税の見直しについて',
        url: 'https://example.com/notice/1',
        publishedAt: '2026-11-20',
        publishedNote: null,
        via: null,
        readAt: '2026-11-29',
      },
    ])
  })

  it('refs（控えの ref）を sources の添え字に替える。backing に無い控えを指す refs は断る', () => {
    const r = setup((x) => {
      x.input.backing = ['m2', 'm1']
      x.input.now[0] = { t: 'checked', text: 'x'.repeat(120), refs: ['m1', 'm2', 'm1'] }
      x.input.basis.what = { by: 'mixed', refs: ['m2'] }
    })
    expect(r.word?.now[0]).toEqual({ t: 'checked', text: 'x'.repeat(120), refs: [1, 0] })
    expect(r.word?.basis.what).toEqual({ by: 'mixed', refs: [0] })
    expect(r.word?.sources.map((s) => s.outlet)).toEqual(['〇〇事典', '〇〇省'])
    const bad = setup((x) => (x.input.basis.what = { by: 'sources', refs: ['m2'] }))
    expect(codes(bad)).toEqual([['basis.what.refs.0', 'ref-not-backing']])
    expect(bad.word).toBeNull()
  })

  it('読んでいない・本文が短い・この回に無い・同じ資料の控えは裏付けにできない（欄の道は backing.n）', () => {
    const r = setup((x) => {
      const base = x.ctx.material
      x.ctx.material = (ref) =>
        ref === 'm3'
          ? { ...MATERIALS.m1, url: 'https://example.com/3', read: false }
          : ref === 'm4'
            ? { ...MATERIALS.m1, url: 'https://example.com/4', bodyChars: 199 }
            : base(ref)
      x.input.backing = ['m1', 'm3', 'm4', 'm9', 'm1']
    })
    expect(codes(r)).toEqual([
      ['backing.1', 'source-unread'],
      ['backing.2', 'source-short'],
      ['backing.3', 'source-unknown'],
      ['backing.4', 'source-dup'],
    ])
  })

  it('本文の字数の分からない控え（無い・NaN・数でない）は、本文が短い控えと同じく裏付けにできない', () => {
    for (const bodyChars of [undefined, Number.NaN, '800', null]) {
      const r = setup((x) => {
        x.ctx.material = (ref) => (ref === 'm1' ? ({ ...MATERIALS.m1, bodyChars } as unknown as SourceMaterial) : null)
      })
      expect([String(bodyChars), codes(r)]).toEqual([String(bodyChars), [['backing.0', 'source-short']]])
      expect(r.word).toBeNull()
    }
  })

  it('裏付けが外れても、外れた控えと関わりの無い refs の誤り（checked の文の refs が []）は返す', () => {
    const r = setup((x) => {
      const base = x.ctx.material
      x.ctx.material = (ref) => (ref === 'm3' ? { ...MATERIALS.m1, url: 'https://example.com/3', read: false } : base(ref))
      x.input.backing = ['m1', 'm3']
      x.input.now.splice(2, 0, { t: 'checked', text: fit('〇〇省は、別の作り物の見直しも始めたとしている。', 100), refs: [] })
    })
    expect(codes(r)).toEqual([
      ['backing.1', 'source-unread'],
      ['now.2.refs', 'rule'],
    ])
    // 外れた控えだけを指していた refs の欄は、外れた訳で足りる（refs が空の誤りを重ねない）
    const only = setup((x) => {
      x.ctx.material = (ref) => (ref === 'm1' ? { ...MATERIALS.m1, read: false } : null)
    })
    expect(codes(only)).toEqual([['backing.0', 'source-unread']])
  })

  it('資料の題・著者の制御文字・書式文字（NUL・向きの印・ゼロ幅）は外して写す', () => {
    const w = setup((x) => {
      x.ctx.material = (ref) => (ref === 'm1' ? { ...MATERIALS.m1, title: '〇〇税の\u0000見直し\u202eに\u200bついて' } : null)
    }).word!
    expect(w.sources[0].title).toBe('〇〇税の見直しについて')
  })

  it('信号にだけ使う出どころの控えは裏付けにできない。CC BY-SA の控えは読んだ日が要る。CC BY の控えは著者が要る', () => {
    const signal = setup((x) => {
      x.ctx.material = (ref) => (ref === 'm1' ? { ...MATERIALS.m1, url: 'https://example.net/trending' } : null)
    })
    expect(codes(signal)).toEqual([['backing.0', 'source-signal']])
    const noReadAt = setup((x) => {
      x.ctx.material = (ref) => (ref === 'm1' ? { ...MATERIALS.m2, fetchedAt: null } : null)
    })
    expect(codes(noReadAt)).toEqual([['backing.0', 'source-read-at']])
    const noAuthor = setup((x) => {
      x.ctx.material = (ref) => (ref === 'm1' ? { ...MATERIALS.m2, url: 'https://www.example.org/a' } : null)
    })
    expect(codes(noAuthor)).toEqual([['backing.0', 'source-author']])
    const withAuthor = setup((x) => {
      x.ctx.material = (ref) =>
        ref === 'm1' ? { ...MATERIALS.m2, url: 'https://www.example.org/a', author: ' FAKE_著者 ' } : null
    })
    expect(withAuthor.word?.sources[0]).toMatchObject({ outlet: '□□ボイス', author: 'FAKE_著者' })
    // 著者の欄は値がある時だけ（ほかの出典の指紋は変わらない）
    expect('author' in setup().word!.sources[0]).toBe(false)
  })

  it('ホストに社が2つ以上ある時は、控えの社（コネクタが出どころの data から渡す）で決める', () => {
    const ambiguous = setup((x) => {
      x.ctx.material = (ref) => (ref === 'm1' ? { ...MATERIALS.m1, url: 'https://sub.example.com/1' } : null)
    })
    expect(codes(ambiguous)).toEqual([['backing.0', 'source-outlet']])
    const named = setup((x) => {
      x.ctx.material = (ref) => (ref === 'm1' ? { ...MATERIALS.m1, url: 'https://sub.example.com/1', outlet: '△△協会' } : null)
    })
    expect(named.word?.sources[0].outlet).toBe('△△協会')
    const wrong = setup((x) => {
      x.ctx.material = (ref) => (ref === 'm1' ? { ...MATERIALS.m1, outlet: '△△協会' } : null)
    })
    expect(codes(wrong)).toEqual([['backing.0', 'source-outlet']])
  })

  it('裏付けの誤りの文は欄の道だけで、控えの URL・題を引かない', () => {
    const r = setup((x) => {
      x.ctx.material = (ref) => (ref === 'm1' ? { ...MATERIALS.m1, read: false } : null)
    })
    for (const e of r.errors) {
      expect(e.message).not.toContain('example.com')
      expect(e.message).not.toContain('見直しについて')
    }
  })
})

describe('組み立て: 拾ったきっかけと道しるべ（候補の控えから）', () => {
  it('急上昇: 語は見出しと NFKC で同じ時だけ残す。時刻は日本時間の時差つきの日時。道しるべは候補の表から', () => {
    const w = setup().word!
    expect(w.trigger).toEqual({
      kind: 'trends',
      geo: 'JP',
      term: '〇〇税',
      at: '2026-11-29T09:15+09:00',
      url: 'https://example.net/trending?geo=JP',
    })
    expect(w.articles).toEqual(CANDIDATES.c1.kind === 'trends' ? CANDIDATES.c1.articles : [])
    const ms = setup(
      (x) => (x.ctx.candidate = () => ({ ...(CANDIDATES.c1 as object), at: Date.UTC(2026, 10, 28, 23, 0) }) as never),
    )
    expect(ms.word?.trigger).toMatchObject({ at: '2026-11-29T08:00+09:00' })
  })

  it('急上昇の時刻は、ミリ秒で受けても pubDate の文字で受けても同じ形（秒なし）。記録の at と id が渡し方で変わらない', () => {
    const forms: (number | string)[] = [
      Date.UTC(2026, 10, 29, 0, 15),
      Date.UTC(2026, 10, 29, 0, 15, 42),
      'Sun, 29 Nov 2026 00:15:00 +0000',
      'Sun, 29 Nov 2026 09:15:42 +0900',
      '2026-11-29T00:15:00Z',
      '2026-11-29T09:15:00+09:00',
    ]
    const words = forms.map((at) => setup((x) => (x.ctx.candidate = () => ({ ...(CANDIDATES.c1 as object), at }) as never)).word!)
    expect(words.map((w) => w.trigger)).toEqual(words.map(() => ({ ...words[0].trigger, at: '2026-11-29T09:15+09:00' })))
    expect(new Set(words.map((w) => w.id)).size).toBe(1)
    // 日付だけの文字は時刻が読めないので、きっかけにできない
    const dateOnly = setup((x) => (x.ctx.candidate = () => ({ ...(CANDIDATES.c1 as object), at: '2026-11-29' }) as never))
    expect(codes(dateOnly)).toEqual([['trigger', 'trigger-at']])
  })

  it('急上昇の語が見出しの語と違う時は null（記録にも持たない）。全角と半角の違いだけなら同じ', () => {
    const other = setup((x) => (x.ctx.candidate = () => ({ ...(CANDIDATES.c1 as object), term: '〇〇税 見直し' }) as never))
    expect(other.word?.trigger).toMatchObject({ kind: 'trends', term: null })
    expect(JSON.stringify(other.word)).not.toContain('〇〇税 見直し')
    const width = setup((x) => {
      x.ctx.dict = new Map([
        ...DICT,
        [
          termIdOf('AI'),
          entry('AI', fit('人の考えをまねる計算の仕組みの作り物の説明。', 35), { reading: 'えーあい', asOf: '2026-11' }),
        ],
      ])
      x.input.word = { termId: termIdOf('AI') }
      x.input.oneLine = fit('人の考えをまねる計算の仕組みの作り物の説明。', 35)
      x.input.reading = 'えーあい'
      x.ctx.candidate = () => ({ ...(CANDIDATES.c1 as object), term: 'ＡＩ' }) as never
    })
    expect(width.word?.trigger).toMatchObject({ term: 'ＡＩ' })
  })

  it('急上昇の時刻が読めない候補はきっかけにできない', () => {
    const r = setup((x) => (x.ctx.candidate = () => ({ ...(CANDIDATES.c1 as object), at: 'きのう' }) as never))
    expect(codes(r)).toEqual([['trigger', 'trigger-at']])
  })

  it('道しるべは表に入れる時の決まりで、もう一度落とす・切る（決まりに外れる URL・3件より後）', () => {
    const r = setup(
      (x) =>
        (x.ctx.candidate = () =>
          ({
            ...(CANDIDATES.c1 as object),
            articles: [
              { title: '題1', outletName: '△△通信', url: 'javascript:alert(1)' },
              { title: '題2', outletName: '△△通信', url: 'https://example.com/a/2' },
              { title: 'あ'.repeat(300), outletName: '△△通信', url: 'https://example.com/a/3' },
              { title: '題4', outletName: '△△通信', url: 'https://example.com/a/4' },
              { title: '題5', outletName: '△△通信', url: 'https://example.com/a/5' },
            ],
          }) as never),
    )
    expect(r.word?.articles.map((a) => a.url)).toEqual([
      'https://example.com/a/2',
      'https://example.com/a/3',
      'https://example.com/a/4',
    ])
    expect(r.word?.articles[1].title).toBe('あ'.repeat(RECORD_LIMITS.word.articleTitle))
  })

  it('発表: 社・題・日付・URL を候補から。道しるべは無い', () => {
    const w = setup((x) => (x.input.trigger = 'c2')).word!
    expect(w.trigger).toEqual({
      kind: 'notice',
      outlet: '〇〇省',
      title: '〇〇税の見直しについて',
      at: '2026-11-20',
      url: 'https://example.com/notice/1',
    })
    expect(w.articles).toEqual([])
  })

  it('定番: 種類と元の語（deepen は辞書の語の termId。表記は辞書から）。この回の候補に無い c… は断る', () => {
    const w = setup((x) => {
      x.input.kind = 'staple'
      x.input.trigger = { staple: 'deepen', from: termIdOf('観光') }
    }).word!
    expect(w.trigger).toEqual({ kind: 'staple', via: 'deepen', from: { termId: termIdOf('観光'), term: '観光' } })
    expect(w.articles).toEqual([])
    expect(codes(setup((x) => (x.input.trigger = 'c9')))).toEqual([['trigger', 'trigger-unknown']])
    expect(
      codes(
        setup((x) => {
          x.input.kind = 'staple'
          x.input.trigger = { staple: 'deepen', from: 'tzzzzzzzzzzzz' }
        }),
      ),
    ).toEqual([['trigger', 'trigger-from']])
  })

  it('kind はきっかけの種類に合わせる（違えば知らせる）', () => {
    const r = setup((x) => (x.input.kind = 'staple'))
    expect(r.errors).toEqual([])
    expect(r.word?.kind).toBe('trend')
    expect(r.warnings.map((w) => [w.path, w.code])).toEqual([['kind', 'kind-adjusted']])
    const staple = setup((x) => (x.input.trigger = { staple: 'field', from: null }))
    expect(staple.word?.kind).toBe('staple')
  })
})

describe('組み立て: 決まった文を外す・文を整える', () => {
  it('書く係の文に入った決まった文（結び・point・利害の断り・AI の見方の印）と AI の知識の前置きを外す', () => {
    const w = setup((x) => {
      x.input.view.split = `${x.input.view.split}${FIXED_TEXTS.viewClosing}`
      x.input.what = `${FIXED_TEXTS.interestAi}${x.input.what}`
      x.input.now[1] = {
        t: 'ai',
        text: `AI の知識（2026年5月ごろまで）では、${fit('ほかの市でも、似た作り物の税を考える動きがありました。', 110)}`,
      }
    }).word!
    expect(w.view.split).toBe(fit('観光の財源を誰が負うかで考えが分かれます。', 40))
    expect(w.what).toBe(fit('〇〇税は、△△市に泊まる人が宿の代金と一緒に払う作り物の税です。', 220))
    expect(w.now[1]).toEqual({ t: 'ai', text: fit('ほかの市でも、似た作り物の税を考える動きがありました。', 110) })
    // 同じ欄に2回あっても全部外す
    const twice = setup((x) => {
      x.input.what = `AI の知識では、${x.input.what.slice(0, 100)}AI の知識（2026年5月ごろまで）では、${x.input.what.slice(100)}`
    }).word!
    expect(twice.what).toBe(fit('〇〇税は、△△市に泊まる人が宿の代金と一緒に払う作り物の税です。', 220))
  })

  it('決まった文だけだった文は point にし、point は1つまで（2つ目から外す）', () => {
    const w = setup((x) => {
      x.input.now = [
        { t: 'point' },
        { t: 'checked', text: fit('〇〇省は、〇〇税の集め方の見直しを始めたとしている。', 130), refs: ['m1'] },
        { t: 'ai', text: FIXED_TEXTS.nowPointArticles },
        { t: 'ai', text: fit('ほかの市でも、似た作り物の税を考える動きがありました。', 120) },
        { t: 'point' },
      ]
    }).word!
    expect(w.now.map((p) => p.t)).toEqual(['point', 'checked', 'ai'])
  })

  it('AI の書く文に改行を残さない（改行の所をつなぐ。英数字どうしの間は空白）', () => {
    const w = setup((x) => {
      x.input.oneLine = `△△市が泊まる人から\n集める作り物の税。\r\nAI\nmodel の話。`
    }).word!
    expect(w.oneLine).toBe('△△市が泊まる人から集める作り物の税。AI model の話。')
  })

  it('つながる言葉の誤りは入力の番号で返す（前の言葉が外れても。辞書に無い語の一行は related.n.new.line）', () => {
    const r = setup((x) => {
      x.input.related = [
        { termId: 'tzzzzzzzzzzzz', line: '一行' },
        x.input.related[0],
        { termId: termIdOf('地方の税'), line: 'あ'.repeat(200) },
        // 辞書の説明（200字まで）は通り、一行の上限（100字）で checkWord が断る長さ
        { new: { key: '宿の代金', term: '宿の代金', aliases: [], line: 'い'.repeat(150) } },
      ]
    })
    expect(r.termEntries.map((e) => e.key)).toEqual(['宿の代金'])
    const paths = r.errors.map((e) => [e.path, e.code])
    expect(paths).toContainEqual(['related.0', 'term-not-found'])
    expect(paths.filter(([p]) => /^related\.\d/.test(p as string)).map(([p]) => p)).toEqual(
      expect.arrayContaining(['related.0', 'related.2.line']),
    )
    expect(paths.map(([p]) => p)).not.toContain('related.1.line')
    expect(r.errors.map((e) => e.path).filter((p) => p.startsWith('related.3'))).toEqual(['related.3.new.line'])
  })

  it('欄の誤りは入力の道で返す（並べ替えた立場・外した point の後ろの文）', () => {
    const r = setup((x) => {
      x.input.now = [{ t: 'point' }, { t: 'point' }, { t: 'ai', text: 'あ'.repeat(301) }]
      x.input.view.stances[1].text = 'い'.repeat(301)
    })
    const paths = r.errors.map((e) => e.path)
    expect(paths).toContain('now.2.text')
    expect(paths).toContain('view.stances.1.text')
  })
})

describe('組み立て: AI の見方（立場の並べ替えと paths の添え字）', () => {
  it('立場を lean の change → keep → other の順に並べ替え、paths の stance を付け替えて立場の順に並べる', () => {
    const w = setup((x) => {
      x.input.view.stances.push({
        name: 'どちらでもない立場',
        lean: 'other',
        text: fit('この立場は〇〇税の使い道を確かめる。', 120),
        refs: [],
      })
      x.input.view.stances.unshift({
        name: '別の見直しの立場',
        lean: 'other',
        text: fit('この立場は〇〇税を別の形で見直す。', 120),
        refs: [],
      })
      // 入力の並び: 0 other・1 keep・2 change・3 other。paths は入力の stances の添え字
      x.input.view.paths = [
        { stance: 3, gain: 'g3', cost: 'c3' },
        { stance: 0, gain: 'g0', cost: 'c0' },
        { stance: 2, gain: 'g2', cost: 'c2' },
        { stance: 1, gain: 'g1', cost: 'c1' },
      ]
    }).word
    expect(w).not.toBeNull()
    expect(w!.view.stances.map((s) => s.lean)).toEqual(['change', 'keep', 'other', 'other'])
    expect(w!.view.stances.map((s) => s.name)).toEqual([
      '税を広げる立場',
      '今の仕組みを保つ立場',
      '別の見直しの立場',
      'どちらでもない立場',
    ])
    expect(w!.view.paths).toEqual([
      { stance: 0, gain: 'g2', cost: 'c2' },
      { stance: 1, gain: 'g1', cost: 'c1' },
      { stance: 2, gain: 'g0', cost: 'c0' },
      { stance: 3, gain: 'g3', cost: 'c3' },
    ])
  })

  it('立場ごとの refs も控えから添え字に替える', () => {
    const w = setup((x) => (x.input.view.stances[0].refs = ['m1'])).word!
    // 入力の 0 は keep なので、並べ替えた後は 1
    expect(w.view.stances.map((s) => s.refs)).toEqual([[], [0]])
  })
})

describe('組み立て: 利害の断り（interest の並び）', () => {
  const makers = { companies: ['〇〇AI社'], products: ['ロボ太'], aiWords: ['生成 AI'] }

  it('maker（作り手の名前が信号・道しるべ・発表・裏付け・本文に出ている）→ ai（aiIsParty）の順', () => {
    const both = setup((x) => {
      x.ctx.makers = makers
      x.ctx.candidate = () =>
        ({
          ...(CANDIDATES.c1 as object),
          articles: [{ title: '〇〇AI社が発表', outletName: '△△通信', url: 'https://example.com/a/1' }],
        }) as never
      x.input.aiIsParty = true
    })
    expect(both.word?.interest).toEqual(['maker', 'ai'])
    expect(setup((x) => (x.input.aiIsParty = true)).word?.interest).toEqual(['ai'])
    expect(setup((x) => (x.ctx.makers = makers)).word?.interest).toEqual([])
    const inBody = setup((x) => {
      x.ctx.makers = makers
      x.input.why = fit('〇〇ai社の名前が本文に出る作り物の文です。', 320)
    })
    expect(inBody.word?.interest).toEqual(['maker'])
  })

  it('照らし合わせ: 会社の名前はどこに出ても、製品の名前は AI の語と同じ文に出た時だけ。英数字の名前は語の切れ目で', () => {
    expect(makerMentioned(['ロボ太の話。'], makers)).toBe(false)
    expect(makerMentioned(['ロボ太は生成 AI の製品。'], makers)).toBe(true)
    expect(makerMentioned(['ロボ太の話。生成 AI の話。'], makers)).toBe(false)
    expect(makerMentioned(['XYZ が出た'], { companies: ['xyz'] })).toBe(true)
    expect(makerMentioned(['XYZW が出た'], { companies: ['xyz'] })).toBe(false)
    expect(makerMentioned(['ＸＹＺの話'], { companies: ['xyz'] })).toBe(true)
    expect(makerMentioned([null, 3, ''], { companies: ['xyz'] })).toBe(false)
    expect(makerMentioned(['xyz'], undefined)).toBe(false)
  })

  it('AI・デジタルの分野の語で aiIsParty が true でなければ知らせる（断らない）', () => {
    const r = setup((x) => (x.input.field = 'digital'))
    expect(r.errors).toEqual([])
    expect(r.warnings.map((w) => [w.path, w.code])).toEqual([['aiIsParty', 'interest']])
    const party = setup((x) => ((x.input.field = 'digital'), (x.input.aiIsParty = true)))
    expect(party.warnings).toEqual([])
  })

  it('知らせは maker の印で変わらない（道しるべの題に作り手の名前があるかが、書く係に漏れない。設計 5.3）', () => {
    const withMaker = (title: string) =>
      setup((x) => {
        x.input.field = 'digital'
        x.ctx.makers = makers
        x.ctx.candidate = () =>
          ({
            ...(CANDIDATES.c1 as object),
            articles: [{ title, outletName: '△△通信', url: 'https://example.com/a/1' }],
          }) as never
      })
    const named = withMaker('〇〇AI社が発表')
    const plain = withMaker('〇〇税の見直しが進む')
    expect(named.word?.interest).toEqual(['maker'])
    expect(plain.word?.interest).toEqual([])
    expect(named.warnings).toEqual(plain.warnings)
    expect(named.errors).toEqual(plain.errors)
    expect(named.warnings.map((w) => [w.path, w.code])).toEqual([['aiIsParty', 'interest']])
    // 誤りの文・知らせの文に作り手の名前・道しるべの題を引かない
    for (const p of [...named.errors, ...named.warnings]) expect(p.message).not.toMatch(/〇〇AI社|発表/)
  })
})

describe('組み立て: 回と表から作る欄', () => {
  it('aiAsOf は回から、prevDate は「届けた」の表から（無ければ null）、check は照合の前でも null にしない', () => {
    const w = setup().word!
    expect(w.aiAsOf).toBe('2026-05')
    expect(w.prevDate).toBeNull()
    expect(w.check).toEqual({ claims: 0, fixed: 0, model: null })
    const checked = setup((x) => (x.ctx.check = { claims: 5, fixed: 1, model: 'fake-checker-model' })).word!
    expect(checked.check).toEqual({ claims: 5, fixed: 1, model: 'fake-checker-model' })
    const prev = setup((x) => (x.ctx.prevDate = (t) => (t === termIdOf('〇〇税') ? '2026-10-20' : null))).word!
    expect(prev.prevDate).toBe('2026-10-20')
    // 前に届けた日は指紋に入れない（同じ中身は同じ id）
    expect(prev.id).toBe(w.id)
    expect(setup((x) => (x.ctx.aiAsOf = '2026-08')).word!.aiAsOf).toBe('2026-08')
  })

  it('30日の内に届けた語をいま話題で書き直すのは断る（「また話題に」の行にする）', () => {
    const r = setup((x) => (x.ctx.prevDate = () => '2026-11-20'))
    expect(codes(r)).toEqual([['word', 'rule']])
  })

  it('探す語: 既定は見出しの語。足す言葉は「見出しの語（足す言葉）」。40字を超える時は見出しの語だけ（知らせる）', () => {
    expect(setup().word!.searchQuery).toBe('〇〇税')
    expect(setup((x) => (x.input.searchExtra = '法律')).word!.searchQuery).toBe('〇〇税（法律）')
    expect(setup((x) => (x.input.searchExtra = '〇〇税 制度')).word!.searchQuery).toBe('〇〇税 制度')
    const long = setup((x) => (x.input.searchExtra = 'あ'.repeat(40)))
    expect(long.word!.searchQuery).toBe('〇〇税')
    expect(long.warnings.map((w) => [w.path, w.code])).toEqual([['searchExtra', 'search-long']])
  })

  it('別名は5件まで（辞書は10件まで持てるので、写す時に切る）。つながる言葉の時点と別名も辞書から', () => {
    const w = setup().word!
    const local = w.related.find((r) => r.term === '地方の税')!
    expect(local.aliases).toEqual(['地方税', '地税', '県の税', '市の税', '町の税'])
    expect(w.related.find((r) => r.term === '市の予算')).toMatchObject({ asOf: '2026-04', aliases: [] })
    const many = setup((x) => {
      const e = DICT.get(termIdOf('〇〇税'))!
      x.ctx.dict = new Map([...DICT, [e.termId, { ...e, aliases: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'] }]])
    }).word!
    expect(many.aliases).toEqual(['a1', 'a2', 'a3', 'a4', 'a5'])
  })
})

describe('組み立て: 見出しの語・つながる言葉の辞書の語', () => {
  it('辞書の説明が「一言で」・読み・時点と違えば、新しい説明（rev ＋1）を辞書に足す語として返す', () => {
    const r = setup((x) => {
      const e = DICT.get(termIdOf('観光'))!
      x.input.word = { termId: e.termId }
      x.input.reading = 'かんこう'
      x.input.related = x.input.related.filter((y) => !('termId' in y && y.termId === e.termId))
      x.input.related.push({ termId: termIdOf('〇〇税'), line: fit('△△市が泊まる人から集める税。', 25) })
      x.ctx.candidate = () => ({ ...(CANDIDATES.c1 as object), term: '観光' }) as never
    })
    expect(r.errors).toEqual([])
    expect(r.termEntries).toEqual([
      { ...DICT.get(termIdOf('観光')), explanation: ONE_LINE, reading: 'かんこう', asOf: '2026-11', rev: 2 },
    ])
    expect(r.word?.word).toBe('観光')
  })

  it('辞書に無い見出しの語（new）は rev 1 で、説明は「一言で」・読み付きで返す。辞書にある語を new で書くと断る', () => {
    const r = setup((x) => {
      x.input.word = {
        new: { key: '△△条約', term: '△△条約', aliases: ['△△の条約'], reading: 'さんかくさんかくじょうやく', asOf: null },
      }
      x.input.reading = 'さんかくさんかくじょうやく'
      x.input.asOf = null
      x.input.trigger = 'c2'
    })
    expect(r.errors).toEqual([])
    expect(r.termEntries).toEqual([
      {
        termId: termIdOf('△△条約'),
        key: '△△条約',
        term: '△△条約',
        aliases: ['△△の条約'],
        explanation: ONE_LINE,
        asOf: null,
        rev: 1,
        reading: 'さんかくさんかくじょうやく',
      },
    ])
    expect(r.word?.trigger).toMatchObject({ kind: 'notice' })
    const exists = setup(
      (x) => (x.input.word = { new: { key: '〇〇税', term: '〇〇税', aliases: [], reading: 'まるまるぜい', asOf: '2026-11' } }),
    )
    expect(codes(exists)).toEqual([['word', 'term-exists']])
  })

  it('辞書に無いつながる言葉（new）は rev 1 で、説明はその一行。辞書に無い termId は断る', () => {
    const r = setup((x) =>
      x.input.related.push({
        new: { key: '宿の代金', term: '宿の代金', aliases: [], line: fit('泊まる所に払うお金のこと。', 25) },
      }),
    )
    expect(r.errors).toEqual([])
    expect(r.termEntries).toEqual([
      {
        termId: termIdOf('宿の代金'),
        key: '宿の代金',
        term: '宿の代金',
        aliases: [],
        explanation: fit('泊まる所に払うお金のこと。', 25),
        asOf: null,
        rev: 1,
      },
    ])
    expect(r.word?.related.at(-1)).toEqual({
      termId: termIdOf('宿の代金'),
      term: '宿の代金',
      line: fit('泊まる所に払うお金のこと。', 25),
      asOf: null,
      aliases: [],
    })
    expect(codes(setup((x) => x.input.related.push({ termId: 'tzzzzzzzzzzzz', line: '一行' })))).toEqual([
      ['related.4', 'term-not-found'],
    ])
  })

  it('同じ回のほかの下書きがつながる言葉として足した語を見出しにする時は、見出しの説明が勝つ（rev 1）', () => {
    const pending = entry('宿の代金', '泊まる所に払うお金のこと。')
    const r = setup((x) => {
      x.ctx.runEntries = [pending]
      x.input.word = { termId: pending.termId }
      x.input.reading = 'やどのだいきん'
      x.ctx.candidate = () => ({ ...(CANDIDATES.c1 as object), term: '宿の代金' }) as never
    })
    expect(r.errors).toEqual([])
    expect(r.termEntries).toEqual([{ ...pending, explanation: ONE_LINE, reading: 'やどのだいきん', asOf: '2026-11', rev: 1 }])
  })

  it('同じ回のほかの下書きが見出しにした語を、別の説明で見出しにすると断る', () => {
    const pending = entry('宿の代金', '別の一言です。', { reading: 'やどのだいきん' })
    const r = setup((x) => {
      x.ctx.runEntries = [pending]
      x.input.word = { termId: pending.termId }
      x.input.reading = 'やどのだいきん'
    })
    expect(codes(r)).toEqual([['word', 'term-conflict']])
  })
})

describe('組み立て: 壊れた控え・候補・辞書は、例外を投げずに断る', () => {
  const run = (edit: (x: { input: WordDraftInput; ctx: WordAssembleContext }) => void) => {
    let r: ReturnType<typeof assembleWord> | undefined
    expect(() => (r = setup(edit))).not.toThrow()
    return r!
  }

  it('候補の控え: 道しるべの並びに null・道しるべが無い・急上昇の語が無い・発表の題が無い・知らない種類は trigger-broken', () => {
    const c1 = CANDIDATES.c1 as Record<string, unknown>
    const c2 = CANDIDATES.c2 as Record<string, unknown>
    const broken: Record<string, unknown>[] = [
      { ...c1, articles: undefined },
      { ...c1, articles: 'x' },
      { ...c1, term: undefined },
      { ...c1, url: 3 },
      { ...c2, title: undefined },
      { ...c2, outlet: null },
      { ...c2, url: undefined },
      { ...c1, kind: 'wiki-events' },
    ]
    for (const cand of broken) {
      const r = run((x) => (x.ctx.candidate = () => cand as never))
      expect([cand, codes(r)]).toEqual([cand, [['trigger', 'trigger-broken']]])
      expect(r.word).toBeNull()
    }
    // 道しるべの並びの中の壊れた物（null・文字）は、落として組み立てる（maker の照らし合わせも例外を投げない）
    const nulls = run((x) => {
      x.ctx.makers = { companies: ['〇〇AI社'] }
      x.ctx.candidate = () => ({ ...c1, articles: [null, 'x', { title: 1 }, ...(c1.articles as unknown[])] }) as never
    })
    expect(nulls.errors).toEqual([])
    expect(nulls.word?.articles).toEqual(c1.articles)
  })

  it('辞書の語の別名が並びでない・表記が無い（見出し・つながる言葉・定番の元の語）は term-broken・trigger-from', () => {
    const head = DICT.get(termIdOf('〇〇税'))!
    const rel = DICT.get(termIdOf('観光'))!
    for (const bad of [{ aliases: undefined }, { aliases: 'x' }, { aliases: [1] }, { term: undefined }]) {
      const h = run((x) => (x.ctx.dict = new Map([...DICT, [head.termId, { ...head, ...bad } as unknown as TermEntry]])))
      expect([bad, codes(h)]).toEqual([bad, [['word', 'term-broken']]])
      const r = run((x) => (x.ctx.dict = new Map([...DICT, [rel.termId, { ...rel, ...bad } as unknown as TermEntry]])))
      expect([bad, codes(r)]).toEqual([bad, [['related.0', 'term-broken']]])
      const from = run((x) => {
        x.ctx.dict = new Map([...DICT, [rel.termId, { ...rel, ...bad } as unknown as TermEntry]])
        x.input.related = x.input.related.slice(1)
        x.input.related.push({ termId: termIdOf('〇〇税'), line: fit('△△市が泊まる人から集める税。', 25) })
        x.input.kind = 'staple'
        x.input.trigger = { staple: 'deepen', from: rel.termId }
      })
      expect(codes(from)).toContainEqual(['trigger', 'trigger-from'])
    }
  })

  it('辞書のほかの語が壊れていても、新しい語の重なりの見比べで例外を投げない（同じ回のほかの下書きの語が壊れていても）', () => {
    const other = DICT.get(termIdOf('税の決まり'))!
    const r = run((x) => {
      x.ctx.dict = new Map([...DICT, [other.termId, { ...other, aliases: undefined } as unknown as TermEntry]])
      x.input.related = x.input.related.filter((y) => !('termId' in y && y.termId === other.termId))
      x.input.related.push({
        new: { key: '宿の代金', term: '宿の代金', aliases: [], line: fit('泊まる所に払うお金のこと。', 25) },
      })
    })
    expect(r.errors).toEqual([])
    expect(r.termEntries.map((e) => e.key)).toEqual(['宿の代金'])
    const pending = { ...entry('宿の代金', '泊まる所に払うお金のこと。'), aliases: null } as unknown as TermEntry
    const p = run((x) => {
      x.ctx.runEntries = [pending]
      x.input.related.push({
        new: { key: '宿の代金', term: '宿の代金', aliases: [], line: fit('泊まる所に払うお金のこと。', 25) },
      })
    })
    expect(codes(p)).toEqual([['related.4', 'term-broken']])
    // 同じ回のほかの下書きの語が壊れていて、辞書の方が新しい時（見出しの説明を新しくする所で見比べる）
    const head = DICT.get(termIdOf('〇〇税'))!
    const newOneLine = fit('△△市に泊まる人が払う作り物の税の新しい一言。', 35)
    // 別名のほかは見出しの新しい説明と同じ（別名の並びまで見比べが進む）
    const older = { ...head, rev: 0, aliases: null, explanation: newOneLine } as unknown as TermEntry
    const h = run((x) => {
      x.ctx.runEntries = [older]
      x.input.oneLine = newOneLine
    })
    expect(codes(h)).toEqual([['word', 'term-conflict']])
  })

  it('立場の並びに null・文字があっても、checkWord が入力の道で断る', () => {
    const r = run((x) => {
      ;(x.input.view.stances as unknown[]).splice(1, 0, null, 'x')
    })
    const paths = r.errors.map((e) => e.path)
    expect(paths).toContain('view.stances.1')
    expect(paths).toContain('view.stances.2')
    expect(r.word).toBeNull()
  })
})

describe('組み立て: 人の言葉（〔問F〕。checkWord の段の決まり）', () => {
  it('人の言葉は、今の段（1段目）で basis.what.by が ai なら断る', () => {
    const r = setup((x) => {
      x.input.subject = 'person'
      x.input.basis.what = { by: 'ai', refs: [] }
    })
    expect(codes(r)).toContainEqual(['basis.what.by', 'rule'])
    expect(codes(setup((x) => (x.input.subject = 'person')))).toEqual([])
    expect(codes(setup((x) => ((x.input.subject = 'person'), (x.ctx.personStage = 'off'))))).toEqual([['subject', 'rule']])
  })
})
