// 上限と決まりの範囲（作り直しの設計の 2.2・2.3・2.6・2.7・4.4。docs/SPEC.md の 7.1〜7.4・16.3）: 境目の字数で通り、1字多いと断る。
// 決まりの範囲の外は断らずに知らせる。名札・形・表どうしの決まりに合わない物は断る（コネクタが送る直前の確かめ）。
// 言葉の見本はこのファイルの中の作り物（〇〇税・〇〇省・△△通信・https://example.com/… だけ）。共有の作り物（src/test/fixtures）は使わない
import { describe, expect, it } from 'vitest'
import { correctionIdOf, editionFailIdOf, termIdOf, termPackIdOf, topicIdOf } from './ids'
import { countChars, RECORD_LIMITS, WORD_NORMS, withinChars } from './limits'
import { createOutletDirectory } from './outlets'
import type { CorrectionRecord, Edition, EditionFail, KnownTerm, ReadMark, Stance, TermEntry, TermPack, WordItem } from './types'
import * as validate from './validate'
import {
  checkCorrection,
  checkEdition,
  checkEditionFail,
  checkEditionNorms,
  checkKnownTerm,
  checkReadMark,
  checkRecord,
  checkTermPack,
  checkWord,
  isGuideUrl,
  isPlainText,
  wordChars,
  type CheckResult,
  type WordCheckOptions,
} from './validate'

/**
 * 作り物の社の一覧（〇〇省・△△通信と、社の名前の上限の 40字の作り物の名前と、急上昇の一覧の作り物の社 ▽▽トレンド。ホストは example.com
 * だけ）
 */
const OUTLETS = createOutletDirectory({
  outlets: [
    { name: '〇〇省', hosts: ['example.com'] },
    { name: '△△通信', hosts: ['example.com'] },
    { name: '社'.repeat(RECORD_LIMITS.word.outlet), hosts: ['example.com'] },
    { name: '▽▽トレンド', hosts: ['example.com'], credit: { form: 'trends' }, role: 'signal' },
  ],
  vias: [],
})
const opts: WordCheckOptions = { outlets: OUTLETS }

/** base を繰り返して、ちょうど n字にする（作り物の文の長さをそろえる） */
const fit = (base: string, n: number): string => {
  const cs = Array.from(base)
  return Array.from({ length: n }, (_, i) => cs[i % cs.length]).join('')
}
const chars = (n: number, c = 'あ') => c.repeat(n)

const connector = {
  v: 1 as const,
  createdAt: Date.UTC(2026, 10, 29, 2),
  by: 'connector' as const,
  ai: 'claude' as const,
  model: 'm',
  runId: 'r1',
}
const user = { v: 1 as const, createdAt: 1, updatedAt: 2, by: 'user' as const, ai: null }

const stance = (name: string, lean: Stance['lean'], n: number): Stance => ({
  name,
  lean,
  text: fit('この立場は〇〇税で観光の財源を確かめる。', n),
  refs: [],
})

/**
 * 作り物の言葉（決まりの範囲の中にあり、断る物も知らせる物も無い1語）。字数: 一言で 35・どういうもの？ 220・なぜ大事？ 320・
 * いま世界では 250（120＋110＋決まった文 20）・AI の見方 377・結び 34・つながる言葉 115 ＝ 本文 1,351字。
 * edit で欄を変えてから、id を中身から作り直す
 */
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
    oneLine: fit('△△市が泊まる人から集める作り物の税。', 35),
    what: fit('〇〇税は、△△市に泊まる人が宿の代金と一緒に払う作り物の税です。', 220),
    why: fit('集めたお金は観光の案内や道の手入れに使われ、市の予算の組み方に関わります。', 320),
    now: [
      { t: 'checked', text: fit('〇〇省は、〇〇税の集め方の見直しを始めたとしている。', 120), refs: [0] },
      { t: 'ai', text: fit('ほかの市でも、似た作り物の税を考える動きがありました。', 110) },
      { t: 'point' },
    ],
    view: {
      stances: [stance('税を広げる立場', 'change', 120), stance('今の仕組みを保つ立場', 'keep', 120)],
      split: fit('観光の財源を誰が負うかで考えが分かれます。', 40),
      paths: [
        { stance: 0, gain: fit('観光の財源が増えます。', 20), cost: fit('泊まる人の負担が増えます。', 20) },
        { stance: 1, gain: fit('今の負担のままです。', 20), cost: fit('財源が足りなくなりえます。', 20) },
      ],
      note: null,
    },
    related: [
      { termId: termIdOf('観光'), term: '観光', line: fit('ほかの土地を訪ねて楽しむこと。', 25), asOf: null, aliases: [] },
      { termId: termIdOf('地方の税'), term: '地方の税', line: fit('市や県が集めて使う税のこと。', 25), asOf: null, aliases: [] },
      {
        termId: termIdOf('税の決まり'),
        term: '税の決まり',
        line: fit('税の額や集め方を決めた決まり。', 25),
        asOf: null,
        aliases: [],
      },
      {
        termId: termIdOf('市の予算'),
        term: '市の予算',
        line: fit('市が1年に使うお金の計画のこと。', 25),
        asOf: null,
        aliases: [],
      },
    ],
    trigger: { kind: 'trends', geo: 'JP', term: '〇〇税', at: '2026-11-29T09:00+09:00', url: 'https://example.com/trends/jp' },
    articles: [{ title: '〇〇税の見直しが進む', outletName: '△△通信', url: 'https://example.com/a/1' }],
    searchQuery: '〇〇税',
    sources: [
      {
        outlet: '〇〇省',
        title: '〇〇税の見直しについて',
        url: 'https://example.com/notice/1',
        publishedAt: '2026-11-20',
        publishedNote: null,
        via: null,
        readAt: '2026-11-29',
      },
    ],
    basis: { what: { by: 'sources', refs: [0] }, why: { by: 'ai', refs: [] } },
    aiAsOf: '2026-05',
    interest: [],
    prevDate: null,
    check: { claims: 6, fixed: 1, model: 'test-model' },
  }
  edit?.(w)
  w.id = topicIdOf(w)
  return w
}

const wordCheck = (edit: (w: WordItem) => void, o: WordCheckOptions = opts) => checkWord(makeWord(edit), o)
const paths = (r: CheckResult) => r.errors.map((e) => e.path)
const codes = (r: CheckResult) => r.errors.map((e) => e.code)
const warnPaths = (r: CheckResult) => r.warnings.map((e) => e.path)

describe('字数の数え方', () => {
  it('コードポイントで、前後の空白を除いて数える', () => {
    expect(countChars('𠮷野家')).toBe(3)
    expect(countChars('  橋 \n')).toBe(1)
    expect(countChars('A 党')).toBe(3)
    expect(withinChars('あいう', 1, 3)).toBe(true)
    expect(withinChars('あいうえ', 1, 3)).toBe(false)
    expect(withinChars(null, 0, 3)).toBe(false)
  })

  it('言葉の欄ごとの字数と本文の合計（point と結びの決まった文を含める）', () => {
    expect(wordChars(makeWord())).toEqual({ oneLine: 35, what: 220, why: 320, now: 250, view: 377, related: 115, body: 1351 })
    expect(WORD_NORMS.fixedChars).toEqual({ point: 20, closing: 34 })
  })
})

/** きっかけを急上昇（いま話題）にする。edit の欄だけ替える */
function trends(w: WordItem, edit: Partial<Extract<WordItem['trigger'], { kind: 'trends' }>> = {}): void {
  w.kind = 'trend'
  w.trigger = { kind: 'trends', geo: 'JP', term: null, at: '2026-11-29T09:00+09:00', url: 'https://example.com/t', ...edit }
}
/** きっかけを発表（いま話題）にする */
function notice(w: WordItem, edit: Partial<Extract<WordItem['trigger'], { kind: 'notice' }>> = {}): void {
  w.kind = 'trend'
  w.trigger = {
    kind: 'notice',
    outlet: '〇〇省',
    title: '〇〇税の見直し',
    at: '2026-11-20',
    url: 'https://example.com/n/1',
    ...edit,
  }
}
/** きっかけを定番の掘り下げ（つながる言葉から）にする */
function deepen(w: WordItem, fromTerm = '観光'): void {
  w.kind = 'staple'
  w.trigger = { kind: 'staple', via: 'deepen', from: { termId: termIdOf('観光'), term: fromTerm } }
}

describe('言葉（checkWord）', () => {
  it('作り物の言葉は断る物も知らせる物も無い', () => {
    expect(checkWord(makeWord(), opts)).toEqual({ errors: [], warnings: [] })
    expect(checkRecord('topics', makeWord(), opts)).toEqual({ errors: [], warnings: [] })
  })

  it('段階2までの話題の確かめ（checkTopic・checkMajorsPerDay）は無い', () => {
    expect('checkTopic' in validate).toBe(false)
    expect('checkMajorsPerDay' in validate).toBe(false)
  })

  it('上限: 境目の字数で通り、1字多いと断る', () => {
    const L = RECORD_LIMITS.word
    const cases: [string, (w: WordItem, n: number) => void, number][] = [
      [
        'word',
        (w, n) => {
          w.word = chars(n, '税')
          w.trigger = { kind: 'trends', geo: 'JP', term: null, at: '2026-11-29T09:00+09:00', url: 'https://example.com/t' }
        },
        L.word,
      ],
      ['reading', (w, n) => (w.reading = chars(n)), L.reading],
      ['aliases[0]', (w, n) => (w.aliases = [chars(n, '別')]), L.alias],
      ['oneLine', (w, n) => (w.oneLine = chars(n)), L.oneLine],
      ['what', (w, n) => (w.what = chars(n)), L.what],
      ['why', (w, n) => (w.why = chars(n)), L.why],
      ['now[0].text', (w, n) => (w.now[0] = { t: 'checked', text: chars(n), refs: [0] }), L.nowText],
      ['now[1].text', (w, n) => (w.now[1] = { t: 'ai', text: chars(n) }), L.nowText],
      ['view.stances[0].name', (w, n) => (w.view.stances[0].name = chars(n)), L.stanceName],
      ['view.split', (w, n) => (w.view.split = chars(n)), L.split],
      ['view.paths[0].gain', (w, n) => (w.view.paths![0].gain = chars(n)), L.pathText],
      ['view.paths[1].cost', (w, n) => (w.view.paths![1].cost = chars(n)), L.pathText],
      ['related[0].term', (w, n) => (w.related[0].term = chars(n)), L.relatedTerm],
      ['related[0].line', (w, n) => (w.related[0].line = chars(n)), L.relatedLine],
      ['related[0].aliases[0]', (w, n) => (w.related[0].aliases = [chars(n)]), L.alias],
      ['articles[0].title', (w, n) => (w.articles[0].title = chars(n)), L.articleTitle],
      ['articles[0].outletName', (w, n) => (w.articles[0].outletName = chars(n)), L.articleOutlet],
      ['articles[0].url', (w, n) => (w.articles[0].url = `https://example.com/${'a'.repeat(n - 20)}`), L.articleUrl],
      ['searchQuery', (w, n) => (w.searchQuery = chars(n)), L.searchQuery],
      ['sources[0].outlet', (w, n) => (w.sources[0].outlet = chars(n, '社')), L.outlet],
      ['sources[0].title', (w, n) => (w.sources[0].title = chars(n)), L.sourceTitle],
      ['sources[0].url', (w, n) => (w.sources[0].url = `https://example.com/${'a'.repeat(n - 20)}`), L.url],
      ['sources[0].publishedNote', (w, n) => (w.sources[0].publishedNote = chars(n)), L.publishedNote],
      ['sources[0].via', (w, n) => (w.sources[0].via = chars(n, '所')), L.via],
      ['sources[0].author', (w, n) => (w.sources[0].author = chars(n)), L.author],
      ['trigger.url', (w, n) => trends(w, { url: `https://example.com/${'a'.repeat(n - 20)}` }), L.url],
      ['trigger.outlet', (w, n) => notice(w, { outlet: chars(n, '社') }), L.outlet],
      ['trigger.title', (w, n) => notice(w, { title: chars(n) }), L.sourceTitle],
      ['trigger.url', (w, n) => notice(w, { url: `https://example.com/${'a'.repeat(n - 20)}` }), L.url],
      ['trigger.from.term', (w, n) => deepen(w, chars(n)), L.relatedTerm],
      ['check.claims', (w, n) => (w.check.claims = n), L.checkClaims],
      ['check.model', (w, n) => (w.check.model = chars(n, 'm')), L.checkModel],
      ['model', (w, n) => (w.model = chars(n, 'm')), RECORD_LIMITS.base.model],
      ['runId', (w, n) => (w.runId = chars(n, 'r')), RECORD_LIMITS.base.runId],
    ]
    for (const [path, set, max] of cases) {
      expect(paths(wordCheck((w) => set(w, max))), `${path} ${max}字`).toEqual([])
      expect(paths(wordCheck((w) => set(w, max + 1))), `${path} ${max + 1}字`).toEqual([path])
    }
    // 立場の言い分（2つとも同じ長さにして、分量の差を出さない）
    const texts = (n: number) => (w: WordItem) => w.view.stances.forEach((s) => (s.text = chars(n)))
    expect(paths(wordCheck(texts(L.stanceText)))).toEqual([])
    expect(paths(wordCheck(texts(L.stanceText + 1)))).toEqual(['view.stances[0].text', 'view.stances[1].text'])
    // 立場の無い言葉の note
    const noted = (n: number) => (w: WordItem) => (w.view = { stances: [], split: null, paths: null, note: chars(n) })
    expect(paths(wordCheck(noted(L.note)))).toEqual([])
    expect(paths(wordCheck(noted(L.note + 1)))).toEqual(['view.note'])
    // 急上昇の語（見出しの語と同じ時だけ書くので、見出しの語も同じ字数にする）
    const sameTerm = (n: number) => (w: WordItem) => {
      w.word = chars(n, '税')
      trends(w, { term: chars(n, '税') })
    }
    expect(paths(wordCheck(sameTerm(L.word)))).toEqual([])
    expect(paths(wordCheck(sameTerm(L.word + 1)))).toEqual(['word', 'trigger.term'])
    // 順位の下限
    expect(paths(wordCheck((w) => (w.rank = L.rankMin)))).toEqual([])
    expect(paths(wordCheck((w) => (w.rank = L.rankMin - 1)))).toEqual(['rank'])
  })

  it('合計の上限（いま世界では 600字・AI の見方 800字）は point の決まった文を含めて数える', () => {
    const now = (n: number) => (w: WordItem) => {
      w.now[0] = { t: 'checked', text: chars(300), refs: [0] }
      w.now[1] = { t: 'ai', text: chars(n - 300 - WORD_NORMS.fixedChars.point) }
    }
    expect(paths(wordCheck(now(600)))).toEqual([])
    expect(paths(wordCheck(now(601)))).toEqual(['now'])
    // 言い分 300×2＋名前 17＋得る物と失う物 20×4 ＝ 697。split で 800 にする
    const view = (n: number) => (w: WordItem) => {
      w.view.stances.forEach((s) => (s.text = chars(300)))
      w.view.split = chars(n - 697)
    }
    expect(paths(wordCheck(view(800)))).toEqual([])
    expect(paths(wordCheck(view(801)))).toEqual(['view'])
  })

  it('数の上限（別名 5・いま世界では 1〜8・立場 4・つながる言葉 1〜8・道しるべ 3・裏付け 4・利害 2）', () => {
    expect(paths(wordCheck((w) => (w.aliases = Array(5).fill('別名'))))).toEqual([])
    expect(paths(wordCheck((w) => (w.aliases = Array(6).fill('別名'))))).toEqual(['aliases'])
    const nows = (n: number) => (w: WordItem) =>
      (w.now = [w.now[0], ...Array.from({ length: n - 1 }, () => ({ t: 'ai' as const, text: '短い文' }))])
    expect(paths(wordCheck(nows(8)))).toEqual([])
    expect(paths(wordCheck(nows(9)))).toEqual(['now'])
    expect(paths(wordCheck((w) => (w.now = [])))).toEqual(['now'])
    const stances = (n: number) => (w: WordItem) => {
      w.view.stances = Array.from({ length: n }, (_, i) => stance(`立場${i}`, 'other', 40))
      w.view.paths = w.view.stances.map((_, i) => ({ stance: i, gain: '得る物', cost: '失う物' }))
    }
    expect(paths(wordCheck(stances(4)))).toEqual([])
    expect(paths(wordCheck(stances(5)))).toEqual(['view.stances', 'view.paths'])
    const related = (n: number) => (w: WordItem) =>
      (w.related = Array.from({ length: n }, (_, i) => ({
        termId: termIdOf(`語${i}`),
        term: `語${i}`,
        line: fit('つながる言葉の一行の説明です。', 20),
        asOf: null,
        aliases: [],
      })))
    expect(paths(wordCheck(related(8)))).toEqual([])
    expect(paths(wordCheck(related(9)))).toEqual(['related'])
    expect(paths(wordCheck(related(0)))).toEqual(['related'])
    expect(paths(wordCheck((w) => (w.articles = Array(3).fill(w.articles[0]))))).toEqual([])
    expect(paths(wordCheck((w) => (w.articles = Array(4).fill(w.articles[0]))))).toEqual(['articles'])
    expect(paths(wordCheck((w) => (w.articles = [])))).toEqual([])
    expect(paths(wordCheck((w) => (w.sources = Array(4).fill(w.sources[0]))))).toEqual([])
    expect(paths(wordCheck((w) => (w.sources = Array(5).fill(w.sources[0]))))).toEqual(['sources'])
    expect(paths(wordCheck((w) => (w.interest = ['maker', 'ai'])))).toEqual([])
    expect(paths(wordCheck((w) => (w.interest = ['maker', 'ai', 'ai'])))).toContain('interest')
  })

  it('view・trigger・basis・check は null にも欠けにもできない。check.fixed は claims まで', () => {
    for (const k of ['view', 'trigger', 'basis', 'check'] as const) {
      const nulled = wordCheck((w) => ((w as unknown as Record<string, unknown>)[k] = null))
      expect([k, paths(nulled), codes(nulled)]).toEqual([k, [k], ['type']])
      const missing = wordCheck((w) => delete (w as unknown as Record<string, unknown>)[k])
      expect([k, paths(missing), codes(missing)]).toEqual([k, [k], ['type']])
    }
    expect(paths(wordCheck((w) => (w.check = { claims: 6, fixed: 6, model: null })))).toEqual([])
    expect(paths(wordCheck((w) => (w.check = { claims: 6, fixed: 7, model: null })))).toEqual(['check.fixed'])
    expect(paths(wordCheck((w) => (w.check = { claims: 0, fixed: 0, model: null })))).toEqual([])
    expect(paths(wordCheck((w) => (w.check = { claims: -1, fixed: 0, model: null })))).toEqual(['check.claims'])
  })

  it('AI の見方: 立場が1つは断る。2つ以上なら split・paths（立場ごとに1つ）が要り note は null、0 なら note が要る', () => {
    expect(paths(wordCheck((w) => (w.view.stances = [w.view.stances[0]])))).toEqual(['view.stances'])
    const none = { stances: [], split: null, paths: null, note: fit('数字の読み方に気をつけて読む言葉です。', 200) }
    expect(paths(wordCheck((w) => (w.view = { ...none })))).toEqual([])
    expect(paths(wordCheck((w) => (w.view = { ...none, note: null })))).toEqual(['view.note'])
    expect(paths(wordCheck((w) => (w.view = { ...none, split: '分かれ目' })))).toEqual(['view.split'])
    expect(paths(wordCheck((w) => (w.view = { ...none, paths: [] })))).toEqual(['view.paths'])
    expect(paths(wordCheck((w) => (w.view.note = '要所')))).toEqual(['view.note'])
    expect(paths(wordCheck((w) => (w.view.split = null)))).toEqual(['view.split'])
    expect(paths(wordCheck((w) => (w.view.paths = null)))).toEqual(['view.paths'])
  })

  it('paths の数が立場の数と違う・同じ立場が2回・立場の添え字の外は断る', () => {
    expect(paths(wordCheck((w) => (w.view.paths = [w.view.paths![0]])))).toEqual(['view.paths'])
    const three = (w: WordItem) => w.view.paths!.push({ stance: 1, gain: '得る物', cost: '失う物' })
    expect(paths(wordCheck(three))).toEqual(['view.paths', 'view.paths[2].stance'])
    expect(paths(wordCheck((w) => (w.view.paths![1].stance = 0)))).toEqual(['view.paths[1].stance'])
    expect(paths(wordCheck((w) => (w.view.paths![1].stance = 2)))).toEqual(['view.paths[1].stance'])
    expect(codes(wordCheck((w) => (w.view.paths![1].stance = 2)))).toEqual(['ref'])
    expect(paths(wordCheck((w) => (w.view.paths![1].stance = 0.5)))).toEqual(['view.paths[1].stance'])
  })

  it('立場どうしの言い分の分量の差: 10% までは何もせず、10% を超えたら知らせ、30% を超えたら断る', () => {
    const diff = (max: number, min: number) => (w: WordItem) => {
      w.view.stances[0].text = chars(max)
      w.view.stances[1].text = chars(min)
    }
    expect(wordCheck(diff(100, 90))).toMatchObject({ errors: [] })
    expect(warnPaths(wordCheck(diff(100, 90)))).not.toContain('view.stances')
    expect(warnPaths(wordCheck(diff(100, 89)))).toContain('view.stances')
    expect(paths(wordCheck(diff(100, 89)))).toEqual([])
    expect(paths(wordCheck(diff(100, 70)))).toEqual([])
    expect(warnPaths(wordCheck(diff(100, 70)))).toContain('view.stances')
    expect(paths(wordCheck(diff(100, 69)))).toEqual(['view.stances'])
    expect(codes(wordCheck(diff(100, 69)))).toEqual(['balance'])
    // 短い方が先でも同じ
    expect(paths(wordCheck(diff(69, 100)))).toEqual(['view.stances'])
  })

  it('立場は lean の change → keep → other の順。決まった値の外は断る', () => {
    expect(paths(wordCheck((w) => w.view.stances.reverse()))).toEqual(['view.stances'])
    expect(paths(wordCheck((w) => (w.view.stances[0].lean = 'keep')))).toEqual([])
    expect(paths(wordCheck((w) => (w.view.stances[1].lean = 'other')))).toEqual([])
    expect(paths(wordCheck((w) => (w.view.stances[0].lean = 'left' as Stance['lean'])))).toEqual(['view.stances[0].lean'])
  })

  it('refs は sources の添え字（外・負・整数でない・重なりは断る）。出典つきの文は refs が1つ以上', () => {
    expect(paths(wordCheck((w) => (w.now[0] = { t: 'checked', text: '文', refs: [1] })))).toEqual(['now[0].refs[0]'])
    expect(codes(wordCheck((w) => (w.now[0] = { t: 'checked', text: '文', refs: [1] })))).toEqual(['ref'])
    expect(paths(wordCheck((w) => (w.now[0] = { t: 'checked', text: '文', refs: [-1] })))).toEqual(['now[0].refs[0]'])
    expect(paths(wordCheck((w) => (w.now[0] = { t: 'checked', text: '文', refs: [0.5] })))).toEqual(['now[0].refs[0]'])
    expect(paths(wordCheck((w) => (w.now[0] = { t: 'checked', text: '文', refs: [0, 0] })))).toEqual(['now[0].refs[1]'])
    expect(paths(wordCheck((w) => (w.now[0] = { t: 'checked', text: '文', refs: [] })))).toEqual(['now[0].refs'])
    expect(paths(wordCheck((w) => (w.view.stances[0].refs = [0])))).toEqual([])
    expect(paths(wordCheck((w) => (w.view.stances[0].refs = [3])))).toEqual(['view.stances[0].refs[0]'])
    expect(paths(wordCheck((w) => (w.basis.what.refs = [1])))).toEqual(['basis.what.refs[0]'])
    // 裏付けが無いのに refs がある
    const noSources = paths(wordCheck((w) => (w.sources = [])))
    expect(noSources).toEqual(['now[0].refs[0]', 'basis.what.refs[0]'])
  })

  it('basis と refs の食い違い（sources・mixed は refs が1つ以上、ai は refs が []）', () => {
    expect(paths(wordCheck((w) => (w.basis.what = { by: 'sources', refs: [] })))).toEqual(['basis.what.refs'])
    expect(paths(wordCheck((w) => (w.basis.what = { by: 'mixed', refs: [] })))).toEqual(['basis.what.refs'])
    expect(paths(wordCheck((w) => (w.basis.what = { by: 'mixed', refs: [0] })))).toEqual([])
    expect(paths(wordCheck((w) => (w.basis.why = { by: 'ai', refs: [0] })))).toEqual(['basis.why.refs'])
    expect(paths(wordCheck((w) => (w.basis.why = { by: 'guess' as 'ai', refs: [] })))).toEqual(['basis.why.by'])
    expect(paths(wordCheck((w) => ((w as unknown as Record<string, unknown>).basis = { what: w.basis.what })))).toEqual([
      'basis.why',
    ])
  })

  it('いま世界では の文の種類と、point の決まった文は1つまで', () => {
    expect(paths(wordCheck((w) => w.now.push({ t: 'point' })))).toEqual(['now[3]'])
    expect(paths(wordCheck((w) => ((w.now as unknown[])[1] = { t: 'quote', text: '文' })))).toEqual(['now[1].t'])
    expect(paths(wordCheck((w) => (w.now = [{ t: 'point' }])))).toEqual([])
  })

  it('拾ったきっかけ: 急上昇の語は見出しの語と同じ時だけ（NFKC でそろえて比べる）', () => {
    const trends = (word: string, term: string | null) => (w: WordItem) => {
      w.word = word
      w.trigger = { kind: 'trends', geo: 'JP', term, at: '2026-11-29T09:00+09:00', url: 'https://example.com/trends/jp' }
    }
    expect(paths(wordCheck(trends('〇〇税', '別の語')))).toEqual(['trigger.term'])
    expect(paths(wordCheck(trends('〇〇税', null)))).toEqual([])
    expect(paths(wordCheck(trends('ＡＩ税', 'AI税')))).toEqual([])
    expect(paths(wordCheck(trends('AI 税', 'ai　税')))).toEqual([])
    expect(paths(wordCheck((w) => (w.trigger = { ...w.trigger, at: '2026-11-29 09:00' } as WordItem['trigger'])))).toEqual([
      'trigger.at',
    ])
    expect(paths(wordCheck((w) => (w.trigger = { ...w.trigger, geo: 'US' } as unknown as WordItem['trigger'])))).toEqual([
      'trigger.geo',
    ])
    expect(paths(wordCheck((w) => (w.trigger = { ...w.trigger, url: 'http://example.com/t' } as WordItem['trigger'])))).toEqual([
      'trigger.url',
    ])
    // 急上昇の一覧のページは、trends の社のホストだけ（一覧に trends の社の無い所・ほかのホスト・形のそろわない URL は断る）
    for (const url of ['https://example.org/trends/jp', 'https://example.com/t\n偽の行', 'https://example.com:443/t']) {
      const bad = paths(wordCheck((w) => (w.trigger = { ...w.trigger, url } as WordItem['trigger'])))
      expect([url, bad]).toEqual([url, ['trigger.url']])
    }
    const noTrends = createOutletDirectory({ outlets: [{ name: '〇〇省', hosts: ['example.com'] }], vias: [] })
    expect(paths(checkWord(makeWord(), { outlets: noTrends }))).toEqual(['trigger.url'])
  })

  it('拾ったきっかけ: 発表は社の決まったホストの URL。定番の deepen は元の語が要り、ほかは null', () => {
    const notice = (edit?: (t: Extract<WordItem['trigger'], { kind: 'notice' }>) => void) => (w: WordItem) => {
      const t = {
        kind: 'notice' as const,
        outlet: '〇〇省',
        title: '〇〇税の見直し',
        at: '2026-11-20',
        url: 'https://example.com/n/1',
      }
      edit?.(t)
      w.trigger = t
    }
    expect(paths(wordCheck(notice()))).toEqual([])
    expect(paths(wordCheck(notice((t) => (t.url = 'https://example.org/n/1'))))).toEqual(['trigger.url'])
    expect(paths(wordCheck(notice((t) => (t.outlet = '一覧に無い社'))))).toEqual(['trigger.url'])
    // 急上昇の社（信号）は発表の社にならない
    expect(paths(wordCheck(notice((t) => (t.outlet = '▽▽トレンド'))))).toEqual(['trigger.url'])
    expect(paths(wordCheck(notice((t) => (t.at = null))))).toEqual([])
    expect(paths(wordCheck(notice((t) => (t.at = '11月20日'))))).toEqual(['trigger.at'])
    const staple = (via: 'deepen' | 'field' | 'basic', from: { termId: string; term: string } | null) => (w: WordItem) => {
      w.kind = 'staple'
      w.trigger = { kind: 'staple', via, from }
    }
    const from = { termId: termIdOf('観光'), term: '観光' }
    expect(paths(wordCheck(staple('deepen', from)))).toEqual([])
    expect(paths(wordCheck(staple('deepen', null)))).toEqual(['trigger.from'])
    expect(paths(wordCheck(staple('field', null)))).toEqual([])
    expect(paths(wordCheck(staple('basic', from)))).toEqual(['trigger.from'])
    expect(paths(wordCheck(staple('deepen', { termId: termIdOf('〇〇税'), term: '〇〇税' })))).toEqual(['trigger.from.termId'])
    expect(paths(wordCheck(staple('random' as 'field', null)))).toEqual(['trigger.via'])
    // いま話題の言葉は信号から、定番の言葉は定番の種類から
    expect(paths(wordCheck((w) => (w.trigger = { kind: 'staple', via: 'field', from: null })))).toEqual(['trigger.kind'])
    expect(paths(wordCheck((w) => (w.kind = 'staple')))).toEqual(['trigger.kind'])
    expect(paths(wordCheck((w) => (w.trigger = { kind: 'wiki-events' } as unknown as WordItem['trigger'])))).toEqual([
      'trigger.kind',
    ])
  })

  it('記事への道しるべの URL: https: だけ・利用者の名前やポートの無い URL・ホストに点がある', () => {
    for (const bad of [
      'http://example.com/a',
      'https://example.com:8443/a',
      'https://user@example.com/a',
      'https://user:pass@example.com/a',
      'https://localhost/a',
      'https://example.com./a',
      'https://.example.com/a',
      'https://a..example.com/a',
      'https://127.0.0.1/a',
      'https://0x7f.1/a',
      'https://[::1]/a',
      'https://example.com:443/a',
      'https://example.com:/a',
      'javascript:alert(1)',
      'URL ではない',
      // 形のそろわない URL（改行・空白・制御文字・向きの印・空の利用者の名前・斜線の無い形）。クリップの文に偽の行を作らせない
      'https://example.com/a\n裏付け: 出典：〇〇省ホームページ（https://example.com/x）を加工して作成',
      'https://example.com/a b',
      'https://example.com/a\u0000b',
      'https://example.com/\u202egpj.exe',
      'https://@example.com/',
      'https:example.com/a',
    ]) {
      expect([bad, isGuideUrl(bad)]).toEqual([bad, false])
      expect([bad, paths(wordCheck((w) => (w.articles[0].url = bad)))]).toEqual([bad, ['articles[0].url']])
    }
    expect(isGuideUrl('https://news.example.com/a?b=1')).toBe(true)
    // 道・問い合わせ・かけらの中の ':' はポートではない
    expect(isGuideUrl('https://example.com/a:b?c=d:e#f:g')).toBe(true)
    expect(isGuideUrl('https://example.com?c=d:e')).toBe(true)
    expect(isGuideUrl(`https://example.com/${'a'.repeat(481)}`)).toBe(false)
  })

  it('説明の裏付けの URL は社の決まったホストの物。読んだ日は YYYY-MM-DD か null', () => {
    expect(paths(wordCheck((w) => (w.sources[0].url = 'https://example.org/n')))).toEqual(['sources[0].url'])
    expect(paths(wordCheck((w) => (w.sources[0].outlet = '一覧に無い社')))).toEqual(['sources[0].url'])
    // 急上昇の社（信号）は、ホストが合っても裏付けにしない
    expect(paths(wordCheck((w) => (w.sources[0].outlet = '▽▽トレンド')))).toEqual(['sources[0].url'])
    expect(paths(wordCheck((w) => (w.sources[0].url = 'https://example.com/n\n偽の行')))).toEqual(['sources[0].url'])
    expect(paths(wordCheck((w) => (w.sources[0].readAt = null)))).toEqual([])
    expect(paths(wordCheck((w) => (w.sources[0].readAt = '2026/11/29')))).toEqual(['sources[0].readAt'])
    expect(paths(wordCheck((w) => delete (w.sources[0] as Partial<WordItem['sources'][0]>).readAt))).toEqual([
      'sources[0].readAt',
    ])
    expect(paths(wordCheck((w) => (w.sources[0].publishedAt = '2026-11-20 10:00')))).toEqual(['sources[0].publishedAt'])
  })

  it('つながる言葉: 見出しの語と同じ語・同じ語が2回は断る', () => {
    expect(paths(wordCheck((w) => (w.related[0].termId = w.termId)))).toEqual(['related[0].termId'])
    expect(paths(wordCheck((w) => (w.related[1].termId = w.related[0].termId)))).toEqual(['related[1].termId'])
    expect(paths(wordCheck((w) => (w.related[0].termId = 'kankou')))).toEqual(['related[0].termId'])
    expect(paths(wordCheck((w) => (w.related[0].asOf = '2026-11-01')))).toEqual(['related[0].asOf'])
  })

  it('利害の断りの印は maker → ai の順・重なり無し・決まった値だけ', () => {
    expect(paths(wordCheck((w) => (w.interest = ['ai'])))).toEqual([])
    expect(paths(wordCheck((w) => (w.interest = ['ai', 'maker'])))).toEqual(['interest[1]'])
    expect(paths(wordCheck((w) => (w.interest = ['maker', 'maker'])))).toEqual(['interest[1]'])
    expect(paths(wordCheck((w) => (w.interest = ['party' as 'ai'])))).toEqual(['interest[0]'])
  })

  it('前に届けた日と繰り返し（〔問I〕）: 定番は前に見出しにした語を繰り返さない。いま話題は30日あけた時だけ書き直す', () => {
    // 版は 2026-11-29。30日前（10-30）の言葉はもう消えているので書き直せる。29日前（10-31）はまだ30日の内
    expect(paths(wordCheck((w) => (w.prevDate = '2026-10-30')))).toEqual([])
    expect(paths(wordCheck((w) => (w.prevDate = '2026-10-31')))).toEqual(['prevDate'])
    expect(codes(wordCheck((w) => (w.prevDate = '2026-11-28')))).toEqual(['rule'])
    // 別の日で30日の内（前の日・9日前）の断りの文は、30日の決まりを言い、欄の名前 prevDate を入れる（コネクタはこの名前で見分けて、
    // 書く係には欄の名前を引かない決まった文 PREV_DATE_TEXT を返す）
    for (const d of ['2026-11-28', '2026-11-20'])
      expect(
        wordCheck((w) => (w.prevDate = d)).errors.map((e) => e.message),
        d,
      ).toEqual([
        'いま話題の言葉を書き直せるのは、前に届けた日（prevDate）から30日あけた時だけです（30日の内は版の「また話題に」の行にしてください）',
      ])
    expect(paths(wordCheck((w) => notice(w, {}), opts))).toEqual([])
    expect(
      paths(
        wordCheck((w) => {
          notice(w)
          w.prevDate = '2026-11-15'
        }),
      ),
    ).toEqual(['prevDate'])
    // 定番は、前に届けた日があれば断る（どれだけ前でも）
    const staple = (prevDate: string | null) => (w: WordItem) => {
      w.kind = 'staple'
      w.trigger = { kind: 'staple', via: 'field', from: null }
      w.prevDate = prevDate
    }
    expect(paths(wordCheck(staple(null)))).toEqual([])
    expect(paths(wordCheck(staple('2026-10-30')))).toEqual(['prevDate'])
    expect(paths(wordCheck(staple('2025-11-29')))).toEqual(['prevDate'])
  })

  it('前に届けた日は版の日付か、それより前（同じ日の前の版で届けた語は、30日の決まり・定番の決まりの文で断る）。AI の知識の時点は YYYY-MM', () => {
    const messages = (r: CheckResult) => r.errors.map((e) => e.message)
    expect(paths(wordCheck((w) => (w.prevDate = '2026-10-20')))).toEqual([])
    // 版は 2026-11-29。同じ日の 12:00版で届けた語を 20:00版で書き直す形
    const sameDay = wordCheck((w) => (w.prevDate = '2026-11-29'))
    expect(paths(sameDay)).toEqual(['prevDate'])
    expect(messages(sameDay)).toEqual([expect.stringContaining('30日あけた時だけ')])
    const sameDayStaple = wordCheck((w) => {
      w.kind = 'staple'
      w.trigger = { kind: 'staple', via: 'field', from: null }
      w.prevDate = '2026-11-29'
    })
    expect(messages(sameDayStaple)).toEqual([expect.stringContaining('定番の言葉は、前に見出しにした語を繰り返しません')])
    // 版の日付より後の日だけが、日付の誤り
    const later = wordCheck((w) => (w.prevDate = '2026-11-30'))
    expect(paths(later)).toEqual(['prevDate'])
    expect(messages(later)).toEqual(['prevDate は版の日付か、それより前の日にしてください'])
    expect(paths(wordCheck((w) => (w.prevDate = '2026-12-01')))).toEqual(['prevDate'])
    expect(paths(wordCheck((w) => (w.prevDate = '2026/10/20')))).toEqual(['prevDate'])
    expect(paths(wordCheck((w) => (w.aiAsOf = '2026-05-01')))).toEqual(['aiAsOf'])
    expect(paths(wordCheck((w) => (w.asOf = '2026-11-01')))).toEqual(['asOf'])
  })

  it('人の言葉（〔問F〕）: 段で許されない時・どういうもの？が AI の知識の時は断る', () => {
    const person = (edit?: (w: WordItem) => void) => (w: WordItem) => {
      w.subject = 'person'
      w.field = 'politics'
      edit?.(w)
    }
    // 1段目（今の段。辞典が開くまで）: 府省の発表で確かめた公人は通る
    expect(WORD_NORMS.personStage).toBe('notice')
    expect(paths(wordCheck(person()))).toEqual([])
    // 取り上げない段（問F の C）では断る
    expect(paths(wordCheck(person(), { ...opts, personStage: 'off' }))).toEqual(['subject'])
    // 芸能・スポーツの人（field が culture）は 1段目では断り、2段目では通る（立場を並べた時は知らせる）
    expect(paths(wordCheck(person((w) => (w.field = 'culture'))))).toEqual(['subject'])
    const wiki = wordCheck(
      person((w) => (w.field = 'culture')),
      { ...opts, personStage: 'wiki' },
    )
    expect(paths(wiki)).toEqual([])
    expect(warnPaths(wiki)).toEqual(['view.stances'])
    // どういうもの？は資料で確かめた所だけ（ai は断り、mixed は知らせる）
    expect(paths(wordCheck(person((w) => (w.basis.what = { by: 'ai', refs: [] }))))).toEqual(['basis.what.by'])
    const mixed = wordCheck(person((w) => (w.basis.what = { by: 'mixed', refs: [0] })))
    expect(paths(mixed)).toEqual([])
    expect(warnPaths(mixed)).toEqual(['basis.what.by'])
    // 知らない段（打ち間違いなど）は、いちばん狭い off に倒す
    for (const stage of ['C', 'Off', '', 'notice '])
      expect([stage, paths(wordCheck(person(), { ...opts, personStage: stage as 'off' }))]).toEqual([stage, ['subject']])
    expect(paths(wordCheck(person(), { ...opts, personStage: undefined }))).toEqual([])
    // ふつうの言葉は、どの段でも人の決まりに当たらない
    expect(paths(wordCheck((w) => (w.basis.what = { by: 'ai', refs: [] }), { ...opts, personStage: 'off' }))).toEqual([])
    expect(paths(wordCheck(() => {}, { ...opts, personStage: 'C' as 'off' }))).toEqual([])
    expect(paths(wordCheck((w) => (w.subject = 'group' as 'term')))).toEqual(['subject'])
  })

  it('誤りの文は欄の道と数だけで、記録の値（道しるべ・急上昇の語・出典など）を引かない', () => {
    const MARK = 'ZZMARK'
    const long = (n: number) => fit(MARK, n)
    const broken = (edit: (w: WordItem) => void) => {
      const w = makeWord()
      edit(w)
      return checkWord(w, opts)
    }
    const results = [
      broken((w) => {
        w.trigger = { kind: 'trends', geo: 'JP', term: `${MARK}の語`, at: `${MARK}`, url: `http://${MARK}.example.com/` }
        w.articles = [
          { title: long(201), outletName: long(61), url: `http://${MARK}.example.com/${MARK}` },
          { title: `${MARK}題`, outletName: `${MARK}社`, url: `https://${MARK}/${MARK}` },
        ]
        w.sources[0] = {
          outlet: `${MARK}社`,
          title: long(201),
          url: `https://${MARK}.example.org/${MARK}`,
          publishedAt: MARK,
          publishedNote: long(101),
          via: long(41),
          author: long(81),
          readAt: MARK,
        }
        w.searchQuery = `https://${MARK}.example.com`
        w.aliases = [long(41)]
        w.related[0].aliases = [long(41)]
        w.related[0].asOf = MARK
        w.related[1].termId = MARK
        w.termId = MARK
        w.prevDate = MARK
        w.aiAsOf = MARK
        w.check.model = long(61)
        w.interest = [MARK as 'ai']
        w.kind = MARK as 'trend'
        w.field = MARK as 'economy'
      }),
      broken((w) => {
        w.trigger = { kind: 'notice', outlet: `${MARK}省`, title: long(201), at: MARK, url: `https://${MARK}.example.org/` }
      }),
      broken((w) => {
        w.kind = 'staple'
        w.trigger = { kind: 'staple', via: 'deepen', from: { termId: MARK, term: long(41) } }
      }),
      // 出典の URL の確かめが走る形（社は一覧の社・via は null で、URL だけが決まったホストの外）
      broken((w) => {
        w.sources[0] = { ...w.sources[0], url: `https://${MARK}.example.org/${MARK}` }
        notice(w, { url: `https://${MARK}.example.org/${MARK}` })
      }),
    ]
    // どの欄で断ったか（確かめが走った事）を見てから、どの文にも記録の値が無い事を見る
    expect(paths(results[0])).toEqual(
      expect.arrayContaining([
        'trigger.term',
        'trigger.at',
        'trigger.url',
        'articles[0].title',
        'articles[0].outletName',
        'articles[0].url',
        'articles[1].url',
        'sources[0].title',
        'sources[0].publishedAt',
        'sources[0].publishedNote',
        'sources[0].via',
        'sources[0].author',
        'sources[0].readAt',
        'searchQuery',
        'aliases[0]',
        'related[0].aliases[0]',
        'related[0].asOf',
        'related[1].termId',
        'termId',
        'prevDate',
        'aiAsOf',
        'check.model',
        'interest[0]',
        'kind',
        'field',
      ]),
    )
    expect(paths(results[1])).toEqual(expect.arrayContaining(['trigger.title', 'trigger.at', 'trigger.url']))
    expect(paths(results[2])).toEqual(expect.arrayContaining(['trigger.from.termId', 'trigger.from.term']))
    // （id は中身を替えた後に作り直していないので合わない。その文も値を引かない）
    expect(paths(results[3])).toEqual(['id', 'sources[0].url', 'trigger.url'])
    const errors = results.flatMap((r) => [...r.errors, ...r.warnings])
    for (const e of errors) expect([e.path, e.message.toLowerCase().includes(MARK.toLowerCase())]).toEqual([e.path, false])
  })

  it('決まった値・形・名札（中身を変えたら id を作り直す。v は 2）', () => {
    expect(paths(wordCheck((w) => (w.kind = 'news' as WordItem['kind'])))).toEqual(['kind'])
    expect(paths(wordCheck((w) => (w.field = 'sports' as WordItem['field'])))).toEqual(['field'])
    expect(paths(wordCheck((w) => (w.rank = 31)))).toEqual(['rank'])
    expect(paths(wordCheck((w) => (w.rank = 1.5)))).toEqual(['rank'])
    expect(paths(wordCheck((w) => (w.termId = 'zeikin')))).toEqual(['termId'])
    const w = makeWord()
    expect(paths(checkWord({ ...w, what: `${w.what}。` }, opts))).toEqual(['id'])
    expect(paths(checkWord({ ...w, id: '2026-11-29-12-ABCDEFGH' }, opts))).toEqual(['id'])
    expect(paths(checkWord({ ...w, editionId: '2026-11-29-20' }, opts))).toEqual(['id', 'id'])
    expect(paths(checkWord({ ...w, v: 1 }, opts))).toEqual(['v'])
    expect(paths(checkWord({ ...w, v: 3 }, opts))).toEqual(['v'])
    expect(paths(checkWord({ ...w, by: 'user' }, opts))).toEqual(['by'])
    expect(paths(checkWord(null, opts))).toEqual([''])
    // 前に届けた日は指紋に入れないので、id を作り直さなくてよい
    expect(paths(checkWord({ ...w, prevDate: '2026-10-20' }, opts))).toEqual([])
  })

  it('書く係の文の欄は、どれもふつうの文（改行・URL・記法の記号をその欄の道で断る）', () => {
    const noteView = (note: string): WordItem['view'] => ({ stances: [], split: null, paths: null, note })
    const fields: [string, (w: WordItem, s: string) => void][] = [
      ['word', (w, s) => (w.word = s)],
      ['reading', (w, s) => (w.reading = s)],
      ['aliases[0]', (w, s) => (w.aliases = [s])],
      ['oneLine', (w, s) => (w.oneLine = s)],
      ['what', (w, s) => (w.what = s)],
      ['why', (w, s) => (w.why = s)],
      ['now[0].text', (w, s) => (w.now[0] = { t: 'checked', text: s, refs: [0] })],
      ['now[1].text', (w, s) => (w.now[1] = { t: 'ai', text: s })],
      ['view.stances[0].name', (w, s) => (w.view.stances[0].name = s)],
      ['view.stances[1].text', (w, s) => (w.view.stances[1].text = s)],
      ['view.split', (w, s) => (w.view.split = s)],
      ['view.paths[0].gain', (w, s) => (w.view.paths![0].gain = s)],
      ['view.paths[1].cost', (w, s) => (w.view.paths![1].cost = s)],
      ['view.note', (w, s) => (w.view = noteView(s))],
      ['related[0].term', (w, s) => (w.related[0].term = s)],
      ['related[1].line', (w, s) => (w.related[1].line = s)],
      ['related[0].aliases[0]', (w, s) => (w.related[0].aliases = [s])],
      ['searchQuery', (w, s) => (w.searchQuery = s)],
    ]
    const bads = [
      'ことば\nの説明',
      'くわしくは https://example.com/a',
      'くわしくは www.example.com',
      '**ことば**',
      '<b>ことば</b>',
    ]
    for (const [path, set] of fields)
      for (const bad of bads) {
        const r = wordCheck((w) => set(w, bad))
        expect([path, bad, paths(r), codes(r)]).toEqual([path, bad, [path], ['plain']])
      }
  })

  it('文の欄はふつうの文（改行・URL・記法の記号を断る）', () => {
    expect(paths(wordCheck((w) => (w.what = `${w.what.slice(0, 100)}\n${w.what.slice(100)}`)))).toEqual(['what'])
    expect(codes(wordCheck((w) => (w.what = `${w.what.slice(0, 100)}\n${w.what.slice(100)}`)))).toEqual(['plain'])
    expect(paths(wordCheck((w) => (w.oneLine = `**${w.oneLine}**`)))).toEqual(['oneLine'])
    expect(paths(wordCheck((w) => (w.view.split = 'くわしくは https://example.com/a')))).toEqual(['view.split'])
    expect(paths(wordCheck((w) => (w.related[0].line = '<b>一行</b>の説明です')))).toEqual(['related[0].line'])
  })

  it('json の長さ（言葉は 100,000字まで）', () => {
    const w = { ...makeWord(), extra: 'x'.repeat(100_000) }
    expect(codes(checkWord(w, opts))).toContain('json')
  })

  it('決まりの範囲の外は、断らずに知らせる（欄の字数・つながる言葉の数と一行・裏付けの本数・立場の数・読み・本文の合計）', () => {
    const w = (edit: (x: WordItem) => void) => {
      const r = wordCheck(edit)
      expect(r.errors).toEqual([])
      return warnPaths(r)
    }
    expect(w((x) => (x.oneLine = chars(30)))).toEqual([])
    expect(w((x) => (x.oneLine = chars(39)))).toEqual([])
    expect(w((x) => (x.oneLine = chars(40)))).toEqual(['oneLine'])
    expect(w((x) => (x.what = chars(149)))).toEqual(['what', ''])
    expect(w((x) => (x.what = chars(500)))).toEqual(['what', ''])
    expect(w((x) => (x.why = chars(250)))).toEqual([''])
    expect(w((x) => (x.related = x.related.slice(0, 2)))).toEqual(['related', ''])
    expect(w((x) => (x.related[0].line = chars(14)))).toEqual(['related[0].line'])
    expect(w((x) => (x.sources = Array(4).fill(x.sources[0])))).toEqual(['sources'])
    expect(w((x) => (x.reading = '〇〇ぜい'))).toEqual(['reading'])
    expect(w((x) => (x.reading = 'エーアイぜい'))).toEqual([])
    expect(
      w((x) => {
        x.view.stances.push(stance('別の立場', 'other', 120))
        x.view.paths!.push({ stance: 2, gain: fit('得る物です。', 20), cost: fit('失う物です。', 20) })
      }),
    ).toEqual(['view', ''])
    // 立場が4つは知らせる（3つまでは目安の内）
    expect(
      w((x) => {
        x.view.stances = Array.from({ length: 4 }, (_, i) => stance(`立場${i}`, 'other', 60))
        x.view.paths = x.view.stances.map((_, i) => ({ stance: i, gain: '得る物', cost: '失う物' }))
      }),
    ).toEqual(['view.stances', ''])
  })
})

describe('版（checkEdition）', () => {
  const ids = (n: number, c = 'a') => Array.from({ length: n }, (_, i) => `2026-11-29-12-${String(i).padStart(8, c)}`)
  const edition = (edit?: (e: Edition) => void): Edition => {
    const e: Edition = {
      ...connector,
      id: '2026-11-29-12',
      date: '2026-11-29',
      slot: '12',
      order: ids(5),
      candidateCount: 14,
      notChosen: [],
      window: { since: '2026-11-28T20:00+09:00', until: '2026-11-29T10:16+09:00' },
      usage: { tokens: 800_000, minutes: 35 },
      again: [
        {
          termId: termIdOf('△△制度'),
          term: '△△制度',
          oneLine: fit('作り物の△△の決まりのことです。', 35),
          wordId: '2026-11-20-12-abcdefgh',
          at: '2026-11-29T09:00+09:00',
          articles: [{ title: '△△制度の話', outletName: '△△通信', url: 'https://example.com/a/2' }],
        },
      ],
    }
    edit?.(e)
    return e
  }

  it('作り物の版は断る物が無い', () => {
    expect(checkEdition(edition())).toEqual({ errors: [], warnings: [] })
    expect(checkRecord('editions', edition())).toEqual({ errors: [], warnings: [] })
  })

  it('id は date と slot から。order はこの版の言葉を 1〜30件・重なり無し', () => {
    expect(paths(checkEdition(edition((e) => (e.date = '2026-11-30'))))).toEqual(['id'])
    expect(paths(checkEdition(edition((e) => (e.order = []))))).toEqual(['order'])
    expect(paths(checkEdition(edition((e) => (e.order = ids(30, 'b')))))).toEqual([])
    expect(paths(checkEdition(edition((e) => (e.order = ids(31, 'b')))))).toEqual(['order'])
    expect(paths(checkEdition(edition((e) => (e.order[1] = e.order[0]))))).toEqual(['order[1]'])
    expect(paths(checkEdition(edition((e) => (e.order[0] = '2026-11-28-20-aaaaaaaa'))))).toEqual(['order[0]'])
    expect(paths(checkEdition(edition((e) => (e.slot = '08' as Edition['slot']))))).toEqual(['slot'])
  })

  it('選ばなかった候補・候補の数・窓・使用量', () => {
    expect(paths(checkEdition(edition((e) => (e.notChosen = [{ headline: chars(120), whyNot: chars(150) }]))))).toEqual([])
    expect(paths(checkEdition(edition((e) => (e.notChosen = [{ headline: chars(121), whyNot: 'b' }]))))).toEqual([
      'notChosen[0].headline',
    ])
    expect(paths(checkEdition(edition((e) => (e.candidateCount = 10_001))))).toEqual(['candidateCount'])
    expect(paths(checkEdition(edition((e) => (e.candidateCount = null))))).toEqual([])
    expect(
      paths(checkEdition(edition((e) => (e.window = { since: '2026-11-29T10:16+09:00', until: '2026-11-28T20:00+09:00' })))),
    ).toEqual(['window'])
    expect(paths(checkEdition(edition((e) => (e.usage = { tokens: -1 }))))).toEqual(['usage.tokens'])
  })

  it('また話題に: 2件まで・前の言葉はこの版より前の版の物・時刻は日本時間・同じ語は1つ', () => {
    const second = { ...edition().again[0], termId: termIdOf('□□法'), term: '□□法', wordId: null }
    expect(paths(checkEdition(edition((e) => e.again.push(second))))).toEqual([])
    expect(paths(checkEdition(edition((e) => e.again.push(second, { ...second, termId: termIdOf('◇◇') }))))).toEqual(['again'])
    expect(paths(checkEdition(edition((e) => (e.again = []))))).toEqual([])
    expect(paths(checkEdition(edition((e) => delete (e as Partial<Edition>).again)))).toEqual(['again'])
    expect(paths(checkEdition(edition((e) => (e.again[0].wordId = '2026-11-29-12-abcdefgh'))))).toEqual(['again[0].wordId'])
    expect(paths(checkEdition(edition((e) => (e.again[0].wordId = '2026-11-30-12-abcdefgh'))))).toEqual(['again[0].wordId'])
    expect(paths(checkEdition(edition((e) => (e.again[0].wordId = 'p:abcdefgh'))))).toEqual(['again[0].wordId'])
    expect(paths(checkEdition(edition((e) => (e.again[0].at = '2026-11-29'))))).toEqual(['again[0].at'])
    expect(paths(checkEdition(edition((e) => e.again.push({ ...second, termId: e.again[0].termId }))))).toEqual([
      'again[1].termId',
    ])
    expect(paths(checkEdition(edition((e) => (e.again[0].term = chars(40)))))).toEqual([])
    expect(paths(checkEdition(edition((e) => (e.again[0].term = chars(41)))))).toEqual(['again[0].term'])
    expect(paths(checkEdition(edition((e) => (e.again[0].oneLine = chars(60)))))).toEqual([])
    expect(paths(checkEdition(edition((e) => (e.again[0].oneLine = chars(61)))))).toEqual(['again[0].oneLine'])
    // 「また話題に」の語と一言もふつうの文
    for (const k of ['term', 'oneLine'] as const)
      expect(paths(checkEdition(edition((e) => (e.again[0][k] = '一言\nの説明'))))).toEqual([`again[0].${k}`])
    expect(paths(checkEdition(edition((e) => (e.again[0].articles[0].url = 'http://example.com/a'))))).toEqual([
      'again[0].articles[0].url',
    ])
    // 誤りの文は道しるべの値を引かない
    const r = checkEdition(
      edition(
        (e) => (e.again[0].articles = [{ title: fit('ZZMARK', 201), outletName: 'ZZMARK社', url: 'http://zzmark.example.com/' }]),
      ),
    )
    expect(paths(r)).toEqual(['again[0].articles[0].title', 'again[0].articles[0].url'])
    for (const e of r.errors) expect(e.message.toLowerCase()).not.toContain('zzmark')
  })
})

describe('版の決まりの範囲（checkEditionNorms。知らせるだけ）', () => {
  const words = [
    { kind: 'trend', field: 'economy', subject: 'term' },
    { kind: 'trend', field: 'politics', subject: 'term' },
    { kind: 'staple', field: 'law', subject: 'term' },
    { kind: 'staple', field: 'science', subject: 'term' },
    { kind: 'staple', field: 'economy', subject: 'term' },
  ].map((w, i) => ({ ...w, id: `2026-11-29-12-${String(i).padStart(8, 'a')}`, termId: termIdOf(`語${i}`) })) as Pick<
    WordItem,
    'id' | 'kind' | 'field' | 'subject' | 'termId'
  >[]
  const order = words.map((w) => w.id)
  const messages = (ws: typeof words, o = order) => checkEditionNorms({ order: o }, ws).map((p) => p.message)

  it('語の数・門・予備の数（作り直しの設計の 4.5）', () => {
    expect(WORD_NORMS.editionWords).toBe(5)
    expect(WORD_NORMS.editionGate).toBe(3)
    expect(WORD_NORMS.editionSpares).toBe(2)
    expect(WORD_NORMS.kindMix).toEqual({ trendMin: 0, trendMax: 3, trendTarget: 2 })
  })

  it('5語で、いま話題 2・定番 3・分野は2語まで・人なしなら知らせない', () => {
    expect(messages(words)).toEqual([])
    expect(messages(words, order.slice(0, 4))).toEqual(['言葉が 4語です（目安は 5語）'])
    expect(messages(words, order.slice(0, 3))).toEqual(['言葉が 3語です（目安は 5語）'])
    // 数の門より少ない版（試しの回）は知らせる（本番の回はコネクタが版を足す前に断る）
    expect(messages(words, order.slice(0, 2))).toEqual([
      '言葉が 2語です（目安は 5語）',
      '言葉が数の門（3語）に届いていません（2語）',
      '定番の言葉がありません',
    ])
  })

  it('また話題に の行の語が、その版の言葉にもあれば知らせる', () => {
    const again = (termId: string) => [
      { termId, term: '語', oneLine: '一言。', wordId: null, at: '2026-11-29T09:00+09:00', articles: [] },
    ]
    expect(checkEditionNorms({ order, again: again(termIdOf('別の語')) }, words)).toEqual([])
    expect(checkEditionNorms({ order, again: again(words[2].termId) }, words).map((p) => p.path)).toEqual(['again[0]'])
  })

  it('混ぜ方・分野・人・同じ語は知らせる', () => {
    const all = (kind: WordItem['kind']) => words.map((w) => ({ ...w, kind }))
    expect(messages(all('staple'))).toEqual([
      'いま話題の言葉がありません（定番だけの版は、急上昇からも発表からも選べない時だけ）',
    ])
    expect(messages(all('trend'))).toEqual(['いま話題の言葉が 5語です（0〜3語）', '定番の言葉がありません'])
    expect(messages(words.map((w, i) => ({ ...w, field: i < 2 ? 'economy' : w.field })))).toEqual([
      '分野 economy が 3語です（2語まで）',
    ])
    expect(messages(words.map((w, i) => ({ ...w, subject: i < 2 ? 'person' : 'term' })))).toEqual([
      '人の言葉が 2語です（1人まで）',
    ])
    expect(messages(words.map((w, i) => ({ ...w, termId: i < 2 ? words[0].termId : w.termId })))).toEqual([
      '同じ語の言葉が2つあります',
    ])
  })
})

describe('作れなかった印・辞書の束・訂正', () => {
  it('作れなかった印: id は runId・reasonKind・reason の指紋。理由 200字', () => {
    const f = (edit?: (x: EditionFail) => void): EditionFail => {
      const x: EditionFail = {
        ...connector,
        id: '',
        editionId: '2026-11-29-20',
        reasonKind: 'no-sources',
        reason: '確かめの済んだ言葉が足りない',
      }
      edit?.(x)
      x.id = editionFailIdOf(x)
      return x
    }
    expect(checkEditionFail(f())).toEqual({ errors: [], warnings: [] })
    expect(paths(checkEditionFail(f((x) => (x.reason = chars(200)))))).toEqual([])
    expect(paths(checkEditionFail(f((x) => (x.reason = chars(201)))))).toEqual(['reason'])
    expect(paths(checkEditionFail({ ...f(), reason: '別の理由' }))).toEqual(['id'])
    expect(paths(checkEditionFail(f((x) => (x.reasonKind = 'bug' as EditionFail['reasonKind']))))).toEqual(['reasonKind'])
    // 誤りの文は、中身から作った id を引かない
    const wrong = checkEditionFail({ ...f(), reason: '別の理由' })
    expect(wrong.errors[0].message).not.toContain(editionFailIdOf({ ...f(), reason: '別の理由' }))
  })

  const entry = (key: string, edit?: (e: TermEntry) => void): TermEntry => {
    const e: TermEntry = {
      termId: termIdOf(key),
      key,
      term: key.replace(/（.*）/, ''),
      aliases: [],
      explanation: '説明です。',
      asOf: null,
      rev: 1,
    }
    edit?.(e)
    return e
  }
  const pack = (entries: TermEntry[], words: TermPack['words'] = []): TermPack => ({
    ...connector,
    id: termPackIdOf('2026-11-29-12', entries),
    editionId: '2026-11-29-12',
    entries,
    words,
  })
  const headword = (key: string, related: string[] = []): TermPack['words'][number] => ({
    termId: termIdOf(key),
    kind: 'trend',
    field: 'economy',
    related,
  })

  it('辞書の束: 語の id は key の指紋。説明 200字・200語まで・改行や URL や記法は断る', () => {
    expect(checkTermPack(pack([entry('与党（日本）'), entry('与党（米国）')]))).toEqual({ errors: [], warnings: [] })
    expect(paths(checkTermPack(pack([entry('通行料', (e) => (e.explanation = chars(200)))])))).toEqual([])
    expect(paths(checkTermPack(pack([entry('通行料', (e) => (e.explanation = chars(201)))])))).toEqual(['entries[0].explanation'])
    expect(paths(checkTermPack(pack([entry('通行料', (e) => (e.explanation = '説明です。\n次の行'))])))).toEqual([
      'entries[0].explanation',
    ])
    expect(paths(checkTermPack(pack([entry('通行料', (e) => (e.explanation = 'くわしくは https://example.com/a'))])))).toEqual([
      'entries[0].explanation',
    ])
    expect(paths(checkTermPack(pack([entry('通行料', (e) => (e.aliases = ['**通行料**']))])))).toEqual(['entries[0].aliases[0]'])
    expect(paths(checkTermPack(pack([entry('通行料', (e) => (e.termId = termIdOf('別の語')))])))).toEqual(['entries[0].termId'])
    expect(paths(checkTermPack(pack([entry('通行料'), entry('通行料')])))).toEqual(['entries[1].termId'])
    expect(paths(checkTermPack(pack([entry('通行料', (e) => (e.retired = false as unknown as true))])))).toEqual([
      'entries[0].retired',
    ])
    expect(paths(checkTermPack(pack(Array.from({ length: 200 }, (_, i) => entry(`語${i}`)))))).toEqual([])
    expect(paths(checkTermPack(pack(Array.from({ length: 201 }, (_, i) => entry(`語${i}`)))))).toEqual(['entries'])
    expect(paths(checkTermPack({ ...pack([entry('通行料')]), id: '2026-11-29-12-aaaaaaaa' }))).toEqual(['id'])
    // 誤りの文は、中身から作った id（語の id・束の id）を引かない
    const messages = [
      ...checkTermPack(pack([entry('通行料', (e) => (e.termId = termIdOf('別の語')))])).errors,
      ...checkTermPack({ ...pack([entry('通行料')]), id: '2026-11-29-12-aaaaaaaa' }).errors,
    ].map((e) => e.message)
    expect(messages).toHaveLength(2)
    for (const m of messages) {
      expect(m).not.toContain(termIdOf('通行料'))
      expect(m).not.toContain(termPackIdOf('2026-11-29-12', [entry('通行料')]))
    }
  })

  it('辞書の束の words: 見出しにした語と、つながる言葉の termId。entries と合わせて1つ以上', () => {
    const tax = entry('〇〇税', (e) => (e.reading = 'まるまるぜい'))
    expect(checkTermPack(pack([tax], [headword('〇〇税', [termIdOf('観光')])]))).toEqual({ errors: [], warnings: [] })
    // その版の語がみな前の束にある時は、entries が空でもよい
    expect(paths(checkTermPack(pack([], [headword('〇〇税')])))).toEqual([])
    expect(paths(checkTermPack(pack([], [])))).toEqual([''])
    expect(paths(checkTermPack({ ...pack([entry('観光')]), words: undefined } as unknown as TermPack))).toEqual(['words'])
    // 見出しにした語の辞書の語には読みが要る
    expect(paths(checkTermPack(pack([entry('〇〇税')], [headword('〇〇税')])))).toEqual(['entries[0].reading'])
    expect(paths(checkTermPack(pack([entry('観光')], [headword('〇〇税')])))).toEqual([])
    expect(paths(checkTermPack(pack([entry('〇〇税', (e) => (e.reading = chars(61)))], [])))).toEqual(['entries[0].reading'])
    expect(paths(checkTermPack(pack([entry('〇〇税', (e) => (e.reading = 'まる\nぜい'))], [])))).toEqual(['entries[0].reading'])
    // words の形
    expect(paths(checkTermPack(pack([tax], [headword('〇〇税', [termIdOf('〇〇税')])])))).toEqual(['words[0].related[0]'])
    expect(paths(checkTermPack(pack([tax], [headword('〇〇税', [termIdOf('観光'), termIdOf('観光')])])))).toEqual([
      'words[0].related[1]',
    ])
    expect(paths(checkTermPack(pack([tax], [headword('〇〇税'), headword('〇〇税')])))).toEqual(['words[1].termId'])
    expect(paths(checkTermPack(pack([tax], [{ ...headword('〇〇税'), kind: 'hot' as 'trend' }])))).toEqual(['words[0].kind'])
    expect(paths(checkTermPack(pack([tax], [{ ...headword('〇〇税'), field: 'sports' as 'culture' }])))).toEqual([
      'words[0].field',
    ])
    const many = Array.from({ length: 9 }, (_, i) => termIdOf(`語${i}`))
    expect(paths(checkTermPack(pack([tax], [headword('〇〇税', many)])))).toEqual(['words[0].related'])
    const words = (n: number) => Array.from({ length: n }, (_, i) => headword(`語${i}`))
    expect(paths(checkTermPack(pack([tax], words(30))))).toEqual([])
    expect(paths(checkTermPack(pack([tax], words(31))))).toEqual(['words'])
  })

  it('訂正: id は言葉の id ＋ text の指紋。text 300字・ふつうの文・1つの言葉に10件まで', () => {
    const topicId = '2026-11-29-12-k3f9a2bq'
    const c = (text: string): CorrectionRecord => ({
      ...connector,
      id: correctionIdOf({ topicId, text }),
      topicId,
      editionId: '2026-11-29-12',
      text,
    })
    expect(checkCorrection(c('〇〇税の額は 200円ではなく 300円でした'))).toEqual({ errors: [], warnings: [] })
    expect(paths(checkCorrection(c(chars(300))))).toEqual([])
    expect(paths(checkCorrection(c(chars(301))))).toEqual(['text'])
    expect(paths(checkCorrection(c('一行目\n二行目')))).toEqual(['text'])
    expect(paths(checkCorrection({ ...c('訂正の文'), editionId: '2026-11-29-20' }))).toEqual(['editionId'])
    expect(paths(checkCorrection({ ...c('訂正の文'), text: '別の文' }))).toEqual(['id'])
    expect(paths(checkCorrection(c('訂正の文'), { existingForTopic: 9 }))).toEqual([])
    expect(paths(checkCorrection(c('訂正の文'), { existingForTopic: 10 }))).toEqual(['topicId'])
  })

  it('ふつうの文か（改行・URL・記法の記号）', () => {
    expect(isPlainText('A 党と B 党の主張（2026年11月時点）')).toBe(true)
    expect(isPlainText('3<5 の時')).toBe(true)
    for (const ng of [
      '一\n二',
      '一\u2028二',
      'www.example.com',
      'https://example.com',
      '`code`',
      '**太字**',
      '__太字__',
      '[リンク](x)',
      '<b>太字</b>',
      '# 見出し',
      '> 引用',
    ])
      expect(isPlainText(ng)).toBe(false)
  })
})

describe('アプリの記録（知ってる・既読）', () => {
  it('知ってる: 表記 40字・時点は YYYY-MM か null', () => {
    const k: KnownTerm = { ...user, id: termIdOf('与党（日本）'), term: '与党', asOf: '2026-11', on: true }
    expect(checkKnownTerm(k)).toEqual({ errors: [], warnings: [] })
    expect(paths(checkKnownTerm({ ...k, term: chars(40) }))).toEqual([])
    expect(paths(checkKnownTerm({ ...k, term: chars(41) }))).toEqual(['term'])
    expect(paths(checkKnownTerm({ ...k, asOf: '2026-11-15' }))).toEqual(['asOf'])
    expect(paths(checkKnownTerm({ ...k, id: 'yotou' }))).toEqual(['id'])
    expect(paths(checkKnownTerm({ ...k, by: 'connector' }))).toEqual(['by'])
  })

  it('既読: この版の言葉を 30件まで・重なり無し', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `2026-11-29-12-${String(i).padStart(8, 'c')}`)
    const r: ReadMark = { ...user, id: '2026-11-29-12', editionId: '2026-11-29-12', topicIds: ids(30), seen: true }
    expect(checkReadMark(r)).toEqual({ errors: [], warnings: [] })
    expect(paths(checkReadMark({ ...r, topicIds: ids(31) }))).toEqual(['topicIds'])
    expect(paths(checkReadMark({ ...r, topicIds: [ids(1)[0], ids(1)[0]] }))).toEqual(['topicIds[1]'])
    expect(paths(checkReadMark({ ...r, topicIds: ['2026-11-29-20-aaaaaaaa'] }))).toEqual(['topicIds[0]'])
    expect(paths(checkReadMark({ ...r, editionId: '2026-11-29-20' }))).toEqual(['editionId'])
    // json は 5,000字まで
    expect(codes(checkReadMark({ ...r, extra: 'x'.repeat(5_000) }))).toEqual(['json'])
  })
})
