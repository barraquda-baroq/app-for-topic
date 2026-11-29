// 読み取りの確かめ（表示用の写し。docs/SPEC.md の 7.1・7.8・16.3。作り直しの設計の 2.1・2.11）: 知らない値・知らない欄を消さない・書き戻さない
// （受け取った記録は変えない）、表ごとの知っている版（KNOWN_V。topics は 2）より新しい記録は「新しい形の記録」、段階2までの話題（v: 1）は
// 言葉の形の確かめで落とす、壊れた要素を出さない時も refs・paths の番号は同じ要素を指す、知らないホストの URL はリンクにしない。
// 言葉の見本はこのファイルの中の作り物（〇〇税・〇〇省・△△通信・https://example.com/… だけ）
import { describe, expect, it } from 'vitest'
import { correctionIdOf, termIdOf, topicIdOf } from './ids'
import { createOutletDirectory } from './outlets'
import {
  repairCorrection,
  repairEdition,
  repairEditionFail,
  repairKnownTerm,
  repairReadMark,
  repairWord,
  type RepairOutcome,
  type ShownWord,
} from './repair'
import { KNOWN_V, type WordItem } from './types'

const OUTLETS = createOutletDirectory({
  outlets: [
    { name: '〇〇省', hosts: ['example.com'] },
    { name: '△△通信', hosts: ['example.com'] },
    { name: '〇〇協会', hosts: ['example.com'], linkOpen: 'no-link' },
  ],
  vias: [],
})
const opts = { outlets: OUTLETS }

function deepFreeze<T>(v: T): T {
  if (v && typeof v === 'object') {
    for (const x of Object.values(v)) deepFreeze(x)
    Object.freeze(v)
  }
  return v
}

function ok<T>(r: RepairOutcome<T>): T {
  if (r.kind !== 'ok') throw new Error(`ok ではない: ${r.kind}`)
  return r.value
}

/** 受け取った記録（JSON から読んだ形。凍らせて、変えていない事を確かめる） */
const received = (v: unknown) => deepFreeze(JSON.parse(JSON.stringify(v)) as Record<string, unknown>)

const source = (title: string, url: string, outlet = '〇〇省') => ({
  outlet,
  title,
  url,
  publishedAt: '2026-11-20',
  publishedNote: null,
  via: null,
  readAt: '2026-11-29',
})

/** 作り物の言葉（形だけ。字数の決まりは validate.test.ts の見本で見る） */
function makeWord(edit?: (w: WordItem) => void): WordItem {
  const w: WordItem = {
    id: '',
    v: 2,
    createdAt: Date.UTC(2026, 10, 29, 2, 0),
    by: 'connector',
    ai: 'claude',
    model: 'test-model',
    runId: 'r202611291016-ab12',
    editionId: '2026-11-29-12',
    rank: 1,
    kind: 'trend',
    subject: 'term',
    field: 'economy',
    word: '〇〇税',
    termId: termIdOf('〇〇税'),
    reading: 'まるまるぜい',
    aliases: ['〇〇の税'],
    asOf: '2026-11',
    oneLine: '△△市が泊まる人から集める作り物の税です。',
    what: '〇〇税は、△△市に泊まる人が宿の代金と一緒に払う作り物の税です。',
    why: '集めたお金は観光の案内や道の手入れに使われます。',
    now: [
      { t: 'checked', text: '〇〇省は、集め方の見直しを始めたとしている。', refs: [1] },
      { t: 'ai', text: 'ほかの市でも似た税を考える動きがありました。' },
      { t: 'point' },
    ],
    view: {
      stances: [
        { name: '税を広げる立場', lean: 'change', text: '観光の財源を増やすべきだという考えです。', refs: [0] },
        { name: '今の仕組みを保つ立場', lean: 'keep', text: '泊まる人の負担を増やすべきでないという考えです。', refs: [] },
      ],
      split: '財源を誰が負うかで分かれます。',
      paths: [
        { stance: 0, gain: '財源が増えます。', cost: '負担が増えます。' },
        { stance: 1, gain: '負担は今のままです。', cost: '財源が足りなくなりえます。' },
      ],
      note: null,
    },
    related: [
      { termId: termIdOf('観光'), term: '観光', line: 'ほかの土地を訪ねて楽しむこと。', asOf: null, aliases: [] },
      { termId: termIdOf('地方の税'), term: '地方の税', line: '市や県が集めて使う税。', asOf: '2026-11', aliases: ['地方税'] },
    ],
    trigger: { kind: 'trends', geo: 'JP', term: '〇〇税', at: '2026-11-29T09:00+09:00', url: 'https://example.com/trends/jp' },
    articles: [{ title: '〇〇税の見直しが進む', outletName: '△△通信', url: 'https://example.com/a/1' }],
    searchQuery: '〇〇税',
    sources: [source('〇〇税の見直しについて', 'https://example.com/n/1'), source('〇〇税の集め方', 'https://example.com/n/2')],
    basis: { what: { by: 'sources', refs: [0, 1] }, why: { by: 'ai', refs: [] } },
    aiAsOf: '2026-05',
    interest: ['ai'],
    prevDate: '2026-10-20',
    check: { claims: 6, fixed: 1, model: 'test-model' },
  }
  edit?.(w)
  w.id = topicIdOf(w)
  return w
}

describe('言葉の写し', () => {
  it('ふつうの言葉は、そのままの中身と、出典のリンク', () => {
    const w = makeWord()
    const shown = ok(repairWord(received(w), opts))
    const { sources, ...rest } = shown
    const { sources: rawSources, ...rawRest } = w
    expect(rest).toEqual(rawRest)
    expect(sources).toEqual(rawSources.map((s) => ({ ...s, link: s.url })))
  })

  it('知らない値・知らない欄を消さない。受け取った記録は変えない', () => {
    const raw = received({
      ...makeWord(),
      kind: 'hot',
      field: 'space',
      subject: 'group',
      futureField: { a: 1 },
      interest: ['ai', 'party', 'ai'],
      view: {
        stances: [
          { name: '立場', lean: 'left', text: '言い分', refs: [], weight: 2 },
          { name: '別の立場', lean: 'keep', text: '別の言い分', refs: [] },
        ],
        split: '分かれ目',
        paths: null,
        note: null,
        tone: 'calm',
      },
      basis: { what: { by: 'partial', refs: [0] }, why: { by: 'ai', refs: [] }, view: 'ai' },
      trigger: { kind: 'staple', via: 'season', from: null, extra: 1 },
      now: [
        { t: 'checked', text: '文', refs: [0], lang: 'ja' },
        { t: 'point', variant: 'search' },
      ],
    })
    const before = structuredClone(raw)
    const shown = ok(repairWord(raw, opts)) as ShownWord & Record<string, unknown>
    expect(shown).toMatchObject({ kind: 'hot', field: 'space', subject: 'group', futureField: { a: 1 } })
    expect(shown.interest).toEqual(['ai', 'party'])
    expect(shown.view).toMatchObject({ tone: 'calm', stances: [{ lean: 'left', weight: 2 }, { lean: 'keep' }] })
    expect(shown.basis).toMatchObject({ what: { by: 'partial', refs: [0] }, view: 'ai' })
    expect(shown.trigger).toEqual({ kind: 'staple', via: 'season', from: null, extra: 1 })
    expect(shown.now).toEqual([
      { t: 'checked', text: '文', refs: [0], lang: 'ja' },
      { t: 'point', variant: 'search' },
    ])
    expect(raw).toEqual(before)
  })

  it('open() は表ごとの知っている版で比べる: topics の 1 は形の確かめで落ち、2 は読み、3 は「新しい形の記録」', () => {
    expect(KNOWN_V.topics).toBe(2)
    const w = makeWord()
    // 段階2までの話題（v: 1。見出しの語 word が無い）
    const oldTopic = received({ ...w, v: 1, word: undefined, headline: '〇〇市の新しい橋が開通', summary: '要約' })
    expect(repairWord(oldTopic, opts)).toEqual({ kind: 'broken' })
    // v: 1 なら、word があっても言葉の形としては読まない（欄の意味が違う）
    expect(repairWord(received({ ...w, v: 1 }), opts)).toEqual({ kind: 'broken' })
    expect(repairWord(received({ ...w, v: undefined }), opts)).toEqual({ kind: 'broken' })
    expect(repairWord(received(w), opts).kind).toBe('ok')
    const raw = received({ ...w, v: 3, word: { parts: ['新しい形'] } })
    const before = structuredClone(raw)
    expect(repairWord(raw, opts)).toEqual({ kind: 'newer', id: w.id, v: 3 })
    expect(raw).toEqual(before)
  })

  it('形の分からない物（オブジェクトでない・id が無い・見出しの語が無い）は出さない', () => {
    expect(repairWord(null)).toEqual({ kind: 'broken' })
    expect(repairWord('word')).toEqual({ kind: 'broken' })
    expect(repairWord({ v: 2, word: '〇〇税' })).toEqual({ kind: 'broken' })
    expect(repairWord({ id: '2026-11-29-12-abcdefgh', v: 2, word: '  ' })).toEqual({ kind: 'broken' })
    expect(repairWord({ id: '2026-11-29-12-abcdefgh', v: 2, word: 3 })).toEqual({ kind: 'broken' })
  })

  it('欠けた欄・形の分からない欄は決まった空の値にする（壊れた要素は出さない）', () => {
    const shown = ok(repairWord(received({ id: '2026-11-29-12-abcdefgh', v: 2, word: '〇〇税' }), opts))
    expect(shown).toEqual({
      id: '2026-11-29-12-abcdefgh',
      v: 2,
      createdAt: 0,
      by: '',
      ai: '',
      model: '',
      runId: '',
      editionId: '2026-11-29-12',
      rank: 0,
      kind: '',
      subject: '',
      field: '',
      word: '〇〇税',
      termId: '',
      reading: '',
      aliases: [],
      asOf: null,
      oneLine: '',
      what: '',
      why: '',
      now: [],
      view: null,
      related: [],
      trigger: null,
      articles: [],
      searchQuery: '〇〇税',
      sources: [],
      basis: { what: { by: 'ai', refs: [] }, why: { by: 'ai', refs: [] } },
      aiAsOf: null,
      interest: [],
      prevDate: null,
      check: null,
    })
    const messy = ok(
      repairWord(
        received({
          id: '2026-11-29-12-abcdefgh',
          v: 2,
          word: '〇〇税',
          editionId: 12,
          asOf: '2026/11',
          aliases: ['別名', 3],
          oneLine: 5,
          now: [null, { t: 'checked', text: 3 }, { t: 'quote', text: '引用' }, { t: 'ai', text: '文' }],
          view: 'なし',
          related: [{ term: '観光' }, { term: '観光', line: '一行', asOf: '2026-11-01', aliases: 'x' }],
          trigger: { kind: 'notice', title: '題' },
          articles: [{ title: '題' }, { title: '題', url: 'https://example.com/a', outletName: 7 }],
          sources: [{ outlet: '〇〇省', title: '題', url: 'http://example.com/a', publishedAt: '昨日', readAt: '昨日' }, 'x'],
          basis: { what: 'sources' },
          aiAsOf: '2026',
          prevDate: '2026-10',
          searchQuery: '',
          check: 'yes',
        }),
        opts,
      ),
    )
    expect(messy).toMatchObject({
      editionId: '2026-11-29-12',
      asOf: null,
      aliases: ['別名'],
      oneLine: '',
      now: [{ t: 'ai', text: '文' }],
      view: null,
      related: [{ termId: '', term: '観光', line: '一行', asOf: null, aliases: [] }],
      trigger: null,
      articles: [{ title: '題', outletName: '', url: 'https://example.com/a' }],
      sources: [
        {
          outlet: '〇〇省',
          title: '題',
          url: 'http://example.com/a',
          publishedAt: null,
          publishedNote: null,
          via: null,
          readAt: null,
          link: null,
        },
      ],
      basis: { what: { by: 'ai', refs: [] }, why: { by: 'ai', refs: [] } },
      aiAsOf: null,
      prevDate: null,
      searchQuery: '〇〇税',
      check: null,
    })
  })

  it('壊れた出典を出さない時も、refs は同じ出典を指す（番号を詰めて別の出典を指さない。壊れた出典を指す番号は捨てる）', () => {
    const raw = received(
      makeWord((w) => {
        ;(w.sources as unknown[]).unshift('こわれた出典')
        // 受け取った記録の番号: 0 = こわれた出典、1 = 見直しについて、2 = 集め方
        w.now[0] = { t: 'checked', text: '文', refs: [2, 0] }
        w.view.stances[0].refs = [1, 1, 5]
        w.basis.what = { by: 'sources', refs: [0, 2] }
      }),
    )
    const shown = ok(repairWord(raw, opts))
    expect(shown.sources.map((s) => s.title)).toEqual(['〇〇税の見直しについて', '〇〇税の集め方'])
    expect(shown.now[0]).toEqual({ t: 'checked', text: '文', refs: [1] })
    expect(shown.view?.stances[0].refs).toEqual([0])
    expect(shown.basis.what).toEqual({ by: 'sources', refs: [1] })
  })

  it('壊れた立場を出さない時も、paths の stance は同じ立場を指す（壊れた立場を指す進む先は出さない）', () => {
    const raw = received(
      makeWord((w) => {
        ;(w.view.stances as unknown[]).unshift({ name: 3 })
        w.view.paths = [
          { stance: 0, gain: 'こわれた立場の得る物', cost: '失う物' },
          { stance: 2, gain: '保つ側の得る物', cost: '保つ側の失う物' },
          { stance: 1, gain: '広げる側の得る物', cost: '広げる側の失う物' },
        ]
      }),
    )
    const shown = ok(repairWord(raw, opts))
    expect(shown.view?.stances.map((s) => s.name)).toEqual(['税を広げる立場', '今の仕組みを保つ立場'])
    expect(shown.view?.paths).toEqual([
      { stance: 1, gain: '保つ側の得る物', cost: '保つ側の失う物' },
      { stance: 0, gain: '広げる側の得る物', cost: '広げる側の失う物' },
    ])
  })

  it('欄を書いた元の by が無い・文字でない時は ai（refs は写しの番号のまま）', () => {
    const basisOf = (basis: unknown) => ok(repairWord(received({ ...makeWord(), basis }), opts)).basis
    expect(basisOf({ what: { refs: [0] }, why: { by: 3, refs: [] } })).toEqual({
      what: { by: 'ai', refs: [0] },
      why: { by: 'ai', refs: [] },
    })
    expect(basisOf({ what: { by: 'sources', refs: [1] } }).why).toEqual({ by: 'ai', refs: [] })
  })

  it('片側だけの見方を出さない: 立場を並べた記録で、出せる立場が2つより少なければ AI の見方の所を出さない', () => {
    const viewOf = (edit: (w: WordItem) => void) => ok(repairWord(received(makeWord(edit)), opts)).view
    // 2つのうち1つが壊れている
    expect(viewOf((w) => ((w.view.stances as unknown[])[1] = { name: '名前だけ' }))).toBeNull()
    // 立場が1つだけの記録（確かめでは断る形）
    expect(viewOf((w) => (w.view.stances = [w.view.stances[0]]))).toBeNull()
    // 2つとも壊れている（split だけを出さない）
    expect(viewOf((w) => (w.view.stances = ['x', 'y'] as unknown as WordItem['view']['stances']))).toBeNull()
    // 立場の無い言葉の note はそのまま出す
    expect(viewOf((w) => (w.view = { stances: [], split: null, paths: null, note: '読み解きの要所' }))).toEqual({
      stances: [],
      split: null,
      paths: null,
      note: '読み解きの要所',
    })
    // 3つのうち1つが壊れても、2つ残れば出す
    const three = viewOf((w) => {
      w.view.stances.push({ name: '別の立場', lean: 'other', text: '別の考えです。', refs: [] })
      ;(w.view.stances as unknown[])[0] = { text: '名前が無い' }
      w.view.paths!.push({ stance: 2, gain: '別の得る物', cost: '別の失う物' })
    })
    expect(three?.stances.map((s) => s.name)).toEqual(['今の仕組みを保つ立場', '別の立場'])
    expect(three?.paths?.map((p) => p.stance)).toEqual([0, 1])
  })

  it('進む先が出す立場ごとに1つずつでない時は、進む先だけを出さない（片側の得る物と失う物だけを出さない）', () => {
    const viewOf = (edit: (w: WordItem) => void) => ok(repairWord(received(makeWord(edit)), opts)).view
    // 進む先の1つが壊れている
    const broken = viewOf((w) => ((w.view.paths as unknown[])[1] = { stance: 1, gain: '得る物だけ' }))
    expect(broken?.stances).toHaveLength(2)
    expect(broken?.split).toBe('財源を誰が負うかで分かれます。')
    expect(broken?.paths).toBeNull()
    // 同じ立場の進む先が2つ
    expect(viewOf((w) => (w.view.paths![1].stance = 0))?.paths).toBeNull()
    // 立場ごとに1つずつなら、そのまま
    expect(viewOf(() => {})?.paths).toHaveLength(2)
  })

  it('急上昇の語は、見出しの語と同じ時だけ出す（NFKC でそろえて比べる。違えば null）', () => {
    const termOf = (word: string, term: unknown) =>
      (
        ok(
          repairWord(
            received({
              ...makeWord(),
              word,
              trigger: { kind: 'trends', geo: 'JP', term, at: '2026-11-29T09:00+09:00', url: 'https://example.com/t' },
            }),
            opts,
          ),
        ).trigger as { term: string | null }
      ).term
    expect(termOf('〇〇税', '〇〇税')).toBe('〇〇税')
    expect(termOf('ＡＩ税', 'ai税')).toBe('ai税')
    expect(termOf('AI 税', 'ai　税')).toBe('ai　税')
    expect(termOf('〇〇税', '別の語')).toBeNull()
    expect(termOf('〇〇税', null)).toBeNull()
  })

  it('拾ったきっかけ: 知らない種類・形の分からない値は null（出さない）。急上昇の時刻が形に合わなければ null', () => {
    const t = (trigger: unknown) => ok(repairWord(received({ ...makeWord(), trigger }), opts)).trigger
    expect(t({ kind: 'wiki-events', page: 'x' })).toBeNull()
    expect(t('trends')).toBeNull()
    expect(t({ kind: 'trends', geo: 'US', term: 5, at: '昨日', url: 'https://example.com/t' })).toEqual({
      kind: 'trends',
      geo: 'US',
      term: null,
      at: null,
      url: 'https://example.com/t',
    })
    expect(
      t({ kind: 'notice', outlet: '〇〇省', title: '題', at: '2026-11-20T10:00+09:00', url: 'https://example.com/n' }),
    ).toEqual({
      kind: 'notice',
      outlet: '〇〇省',
      title: '題',
      at: '2026-11-20T10:00+09:00',
      url: 'https://example.com/n',
    })
    expect(t({ kind: 'staple', via: 'deepen', from: { termId: 't1', term: '観光' } })).toEqual({
      kind: 'staple',
      via: 'deepen',
      from: { termId: 't1', term: '観光' },
    })
    expect(t({ kind: 'staple', via: 'deepen', from: { termId: 't1' } })).toEqual({ kind: 'staple', via: 'deepen', from: null })
  })

  it('知らないホスト・一覧に無い社・リンクにしない社の出典の URL はリンクにしない（文として出す）。読んだ日', () => {
    const shown = ok(
      repairWord(
        received(
          makeWord((w) => {
            w.sources = [
              source('題1', 'https://example.com/n/1'),
              source('題2', 'https://example.org/n/2'),
              source('題3', 'https://example.com/n/3', '一覧に無い社'),
              source('題4', 'https://example.com/n/4', '〇〇協会'),
            ]
            w.basis.what.refs = [0]
            w.now[0] = { t: 'checked', text: '文', refs: [0] }
          }),
        ),
        opts,
      ),
    )
    expect(shown.sources.map((s) => s.link)).toEqual(['https://example.com/n/1', null, null, null])
    expect(shown.sources[0].readAt).toBe('2026-11-29')
    // ふだんの一覧（作り物の社が無い）では、リンクにしない
    expect(ok(repairWord(received(makeWord()))).sources.map((s) => s.link)).toEqual([null, null])
  })

  it('出典の著者は文字ならそのまま、文字でない時は null、欄の無い出典は欄の無いまま', () => {
    const withAuthor = (author: unknown) =>
      received(makeWord((w) => (w.sources = [{ ...w.sources[0], author } as never, w.sources[1]])))
    for (const [author, want] of [
      ['FAKE_作り物の著者', 'FAKE_作り物の著者'],
      [null, null],
      [42, null],
    ] as const) {
      const raw = withAuthor(author)
      const before = structuredClone(raw)
      expect(ok(repairWord(raw, opts)).sources[0].author).toBe(want)
      expect(raw).toEqual(before)
    }
    expect('author' in ok(repairWord(received(makeWord()), opts)).sources[0]).toBe(false)
  })
})

describe('版・作れなかった印・訂正の写し', () => {
  const base = { v: 1, createdAt: 1, by: 'connector', ai: 'claude', model: 'm', runId: 'r1' }

  it('版: date・slot が壊れていれば id から。知らない枠は残す（画面は版として出さない）。order は重なりを除く', () => {
    const shown = ok(
      repairEdition(
        received({
          ...base,
          id: '2026-11-29-20',
          date: 'きょう',
          order: ['a', 'a', 3, 'b'],
          notChosen: 'x',
          window: { since: '昨日' },
          usage: { tokens: 5, minutes: 'x' },
        }),
      ),
    )
    expect(shown).toMatchObject({
      date: '2026-11-29',
      slot: '20',
      order: ['a', 'b'],
      notChosen: [],
      window: null,
      usage: { tokens: 5 },
      again: [],
    })
    expect(shown.usage).toEqual({ tokens: 5 })
    expect(ok(repairEdition(received({ ...base, id: '2026-11-29-12', date: '2026-11-29', slot: '08' }))).slot).toBe('08')
  })

  it('版は v: 1 まで読み、v: 2 は「新しい形の記録」（版の知っている版は 1 のまま）', () => {
    expect(KNOWN_V.editions).toBe(1)
    expect(repairEdition(received({ ...base, id: '2026-11-29-12', v: 2 }))).toEqual({ kind: 'newer', id: '2026-11-29-12', v: 2 })
    expect(repairEditionFail(received({ ...base, id: '2026-11-29-12-abcdefgh', v: 2 }))).toMatchObject({ kind: 'newer' })
  })

  it('版の「また話題に」: 語と一言の無い行は出さない。前の言葉の id・時刻は形に合う時だけ。道しるべは題と URL のある物だけ', () => {
    const shown = ok(
      repairEdition(
        received({
          ...base,
          id: '2026-11-29-12',
          date: '2026-11-29',
          slot: '12',
          order: [],
          again: [
            {
              termId: termIdOf('△△制度'),
              term: '△△制度',
              oneLine: '作り物の決まり。',
              wordId: '2026-11-20-12-abcdefgh',
              at: '2026-11-29T09:00+09:00',
              articles: [{ title: '題', outletName: '△△通信', url: 'https://example.com/a' }, { url: 'x' }],
              extra: 1,
            },
            { termId: 't1', term: '□□法', oneLine: '一言。', wordId: 'p:abcdefgh', at: '昨日', articles: 'x' },
            { term: '語だけ' },
          ],
        }),
      ),
    )
    expect(shown.again).toEqual([
      {
        termId: termIdOf('△△制度'),
        term: '△△制度',
        oneLine: '作り物の決まり。',
        wordId: '2026-11-20-12-abcdefgh',
        at: '2026-11-29T09:00+09:00',
        articles: [{ title: '題', outletName: '△△通信', url: 'https://example.com/a' }],
        extra: 1,
      },
      { termId: 't1', term: '□□法', oneLine: '一言。', wordId: null, at: null, articles: [] },
    ])
  })

  it('作れなかった印: 知らない理由の種類も残す', () => {
    const shown = ok(
      repairEditionFail(received({ ...base, id: '2026-11-29-20-abcdefgh', reasonKind: 'bug', reason: '理由', extra: 1 })),
    )
    expect(shown).toMatchObject({ editionId: '2026-11-29-20', reasonKind: 'bug', reason: '理由', extra: 1 })
  })

  it('訂正: 付ける言葉が分からない訂正は出さない', () => {
    const topicId = '2026-11-29-12-k3f9a2bq'
    const id = correctionIdOf({ topicId, text: '訂正の文' })
    expect(ok(repairCorrection(received({ ...base, id, topicId, editionId: '2026-11-29-12', text: '訂正の文' })))).toMatchObject({
      topicId,
      text: '訂正の文',
    })
    expect(ok(repairCorrection(received({ ...base, id, text: '訂正の文' })))).toMatchObject({
      topicId,
      editionId: '2026-11-29-12',
    })
    expect(repairCorrection(received({ ...base, id: 'x', text: '訂正の文' }))).toEqual({ kind: 'broken' })
    expect(repairCorrection(received({ ...base, id, topicId }))).toEqual({ kind: 'broken' })
  })
})

describe('アプリの記録の写し', () => {
  const user = { v: 1, createdAt: 1, updatedAt: 2, by: 'user', ai: null }

  it('知ってる: 知らない欄を残し、形の分からない値は決まった値に。受け取った記録は変えない。v: 2 は新しい形', () => {
    const raw = received({ ...user, id: termIdOf('与党'), term: '与党', asOf: '2026-11', on: true, device: 'phone' })
    const before = structuredClone(raw)
    expect(ok(repairKnownTerm(raw))).toEqual(raw)
    expect(raw).toEqual(before)
    expect(ok(repairKnownTerm(received({ ...user, id: 't1', asOf: 202611, on: 'yes' })))).toMatchObject({
      term: '',
      asOf: null,
      on: false,
    })
    expect(repairKnownTerm(received({ ...user, id: 't1', v: 2 }))).toMatchObject({ kind: 'newer' })
  })

  it('既読: 読んだ言葉は重なりを除き、editionId が壊れていれば id から', () => {
    const shown = ok(repairReadMark(received({ ...user, id: '2026-11-29-12', topicIds: ['a', 'a', 'b', 1], seen: 1 })))
    expect(shown).toMatchObject({ editionId: '2026-11-29-12', topicIds: ['a', 'b'], seen: false })
    expect(repairReadMark(received({ ...user, id: '2026-11-29-12', v: 2 }))).toMatchObject({ kind: 'newer' })
  })
})
