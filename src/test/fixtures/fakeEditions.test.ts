// 作り物の版（docs/SPEC.md の 16.3 の「作り物の版」・作り直しの設計の 9.2 の W1c）を確かめる: 5つの言葉の版で、場面が全部ある・id がコネクタと
// 同じ作り方・回の id の形（src/domain/ids.test.ts から移した）・同じ種からは同じ物・中身が作り物だけ（URL は https://example.com/…、社は作り物の
// 一覧、人は記号の名字）・字数が決まりの範囲（WORD_NORMS。本文 1,300〜1,500字）・どの記録も送る直前の確かめ（checkWord・checkEdition・
// checkEditionNorms・checkTermPack・checkCorrection）で断る物も知らせる物も無い・何日分かの版で見出しの語を2度使わない・30日の網・
// また話題に・訂正・作れなかった枠・extras（いちばん新しい枠の作れなかった印・新しい形の言葉 v: 3・新しい形の版 v: 2・上限いっぱいの言葉
// （控えから組み立てても同じ記録）・知らない値と欄のある言葉・コネクタなら断る形の言葉）
import { afterEach, describe, expect, it, vi } from 'vitest'
import { assembleWord } from '../../domain/assemble'
import { deepEqual, stableStringify } from '../../domain/equal'
import { triggerLinkUrl } from '../../domain/guideLinks'
import {
  correctionIdOf,
  editionFailIdOf,
  editionIdOf,
  isRecordIdFor,
  normalizeIdText,
  RUN_ID_RE,
  termIdOf,
  termPackIdOf,
  topicIdOf,
} from '../../domain/ids'
import {
  addDaysToDate,
  firstSyncSinceMs,
  isJstDateTime,
  isPublishedAt,
  isWithinRetention,
  jstStartOfDayMs,
  PUBLISHED_UNKNOWN_NOTE,
  RETENTION_DAYS,
} from '../../domain/jst'
import { isKnownTerm } from '../../domain/known'
import { countChars, RECORD_LIMITS, WORD_NORMS } from '../../domain/limits'
import { DEFAULT_OUTLET_LIST } from '../../domain/outlets'
import { repairEdition, repairWord, type RepairOutcome, type ShownWord } from '../../domain/repair'
import { applyPack, dictionaryOf } from '../../domain/terms'
import { KNOWN_V, type TermEntry, type WordItem } from '../../domain/types'
import {
  checkCorrection,
  checkEdition,
  checkEditionFail,
  checkEditionNorms,
  checkRecord,
  checkTermPack,
  checkWord,
  isPlainText,
  wordChars,
} from '../../domain/validate'
import { backlinksOf, destinationOf } from '../../domain/wordNet'
import {
  FAKE_AGAIN_LEDGER,
  FAKE_CHECK_MODEL,
  FAKE_CREDIT_AUTHOR,
  FAKE_MODEL,
  FAKE_MONTH_EXTRAS,
  FAKE_MONTH_MAX_DAYS,
  FAKE_NAME_TOKENS,
  FAKE_TOPIC_SCENES,
  FAKE_URL_PREFIX,
  fakeRecordsOf,
  makeFakeEdition,
  makeFakeMonth,
  type FakeEdition,
  type FakeMonth,
  type FakeTopicScene,
} from './fakeEditions'
import { fakeInputCasesOf } from './fakeInputs'
import {
  FAKE_ARTICLE_OUTLETS,
  FAKE_CREDIT_OUTLETS,
  FAKE_MAKER,
  FAKE_MAKER_PRODUCT,
  FAKE_OUTLET_NAMES,
  FAKE_OUTLETS,
} from './fakeOutlets'

const opts = { outlets: FAKE_OUTLETS }
const ED_OPTS = { date: '2026-11-15', slot: '12', seed: 'test' } as const
const ed = makeFakeEdition(ED_OPTS)
const ed20 = makeFakeEdition({ ...ED_OPTS, slot: '20' })
const MONTH_OPTS = { until: '2026-11-15', days: 35 } as const
const month = makeFakeMonth(MONTH_OPTS)

const scene = (e: FakeEdition, s: FakeTopicScene): WordItem => {
  const w = e.topics.find((x) => x.id === e.scenes[s])
  if (!w) throw new Error(`場面 ${s} の言葉がありません`)
  return w
}
const keptOf = (e: FakeEdition, s: FakeTopicScene) => e.kept[e.scenes[s]]
const allWords = (m: FakeMonth) => m.editions.flatMap((e) => e.topics)
/** 本文に見出しの語が NFKC で出ているか（人の印 notice-name の決まり。作り直しの設計の 4.4） */
const bodyNames = (body: string | null | undefined, word: string): boolean =>
  normalizeIdText(body ?? '').includes(normalizeIdText(word))
/** 人の言葉の、人の印のある資料の控えと候補の控え（発表）の本文に、見出しの語が出ているか */
const personMarked = (e: FakeEdition, w: WordItem): boolean => {
  const k = e.kept[w.id]
  return (
    k.materials.some((m) => m.personMark === 'notice-name' && bodyNames(m.body, w.word)) &&
    k.candidate?.kind === 'notice' &&
    bodyNames(k.candidate.body, w.word)
  )
}

function ok<T>(r: RepairOutcome<T>): T {
  if (r.kind !== 'ok') throw new Error(`ok ではない: ${r.kind}`)
  return r.value
}

/** 受け取った記録（JSON から読んだ形） */
const received = (v: unknown) => JSON.parse(JSON.stringify(v)) as Record<string, unknown>

/** AI が書く文の欄（改行・URL・記法の記号を入れない欄） */
const writtenTexts = (w: WordItem): string[] => [
  w.word,
  w.reading,
  w.oneLine,
  w.what,
  w.why,
  ...w.now.flatMap((p) => (p.t === 'point' ? [] : [p.text])),
  ...w.view.stances.flatMap((s) => [s.name, s.text]),
  ...(w.view.split === null ? [] : [w.view.split]),
  ...(w.view.paths ?? []).flatMap((p) => [p.gain, p.cost]),
  ...(w.view.note === null ? [] : [w.view.note]),
  ...w.related.flatMap((r) => [r.term, r.line]),
]

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('作り直しの設計 9.2 の W1c の場面の一覧が全部ある', () => {
  const extrasMonth = makeFakeMonth({ until: '2026-11-15', days: 3, extras: [...FAKE_MONTH_EXTRAS] })
  const words = ed.topics
  const scenes: Record<string, boolean> = {
    'いま話題 2〜3': [2, 3].includes(words.filter((w) => w.kind === 'trend').length),
    '定番 2〜3': [2, 3].includes(words.filter((w) => w.kind === 'staple').length),
    'AI の知識の所': words.some((w) => w.basis.what.by === 'ai' && w.basis.why.by === 'ai' && w.sources.length === 0),
    '利害の断り maker だけ': words.some((w) => deepEqual(w.interest, ['maker'])),
    '利害の断り ai だけ': words.some((w) => deepEqual(w.interest, ['ai'])),
    '利害の断り 両方': words.some((w) => deepEqual(w.interest, ['maker', 'ai'])),
    道しるべあり: words.some((w) => w.articles.length > 0),
    '道しるべなし（急上昇から選んだ語）': words.some((w) => w.trigger.kind === 'trends' && w.articles.length === 0),
    急上昇の語が見出しと違う時: words.some((w) => w.trigger.kind === 'trends' && w.trigger.term === null),
    '人の言葉（1段目の印つき）': words.some(
      (w) => w.subject === 'person' && w.field !== 'culture' && w.basis.what.by === 'sources' && personMarked(ed, w),
    ),
    '前にも（prevDate）': words.some((w) => w.kind === 'trend' && w.prevDate !== null),
    'また話題に（30日の内の前の言葉）': month.editions.at(-1)!.edition.again.some((a) => a.wordId !== null),
    'また話題に（30日より前の語）': ed.edition.again.some((a) => a.wordId === null),
    訂正: month.corrections.length > 0,
    作れなかった枠: month.editionFails.length > 0,
    '新しい形の言葉 v: 3': extrasMonth.editions.at(-1)!.topics.some((w) => (w.v as number) === 3),
    '30日の網（つながる言葉で前の版の言葉どうしがつながる）':
      backlinksOf(month.editions.at(-1)!.topics[FAKE_TOPIC_SCENES.deepen - 1], allWords(month)).length > 0,
    '辞書の束の words': ed.termPack.words.length === 5,
  }

  it('どの場面もある', () => {
    for (const [name, has] of Object.entries(scenes)) expect([name, has]).toEqual([name, true])
  })
})

describe('makeFakeEdition: 版の形', () => {
  it('5語（いま話題3・定番2。順位の順）。版の決まりの範囲（語の数・混ぜ方・分野・人）で知らせる物が無い', () => {
    expect(ed.topics.map((w) => w.rank)).toEqual([1, 2, 3, 4, 5])
    expect(ed.topics.map((w) => w.kind)).toEqual(['trend', 'trend', 'trend', 'staple', 'staple'])
    expect(ed.topics.map((w) => w.field)).toEqual(['economy', 'digital', 'politics', 'economy', 'digital'])
    expect(ed.topics.filter((w) => w.subject === 'person')).toHaveLength(1)
    expect(ed.edition.order).toHaveLength(WORD_NORMS.editionWords)
    expect(checkEditionNorms(ed.edition, ed.topics)).toEqual([])
    expect(checkEditionNorms(ed20.edition, ed20.topics)).toEqual([])
  })

  it('id はコネクタと同じ作り方（版は枠・言葉は中身の指紋・束は entries の指紋・語は key の指紋）', () => {
    expect(ed.edition.id).toBe(editionIdOf('2026-11-15', '12'))
    expect(ed.edition.order).toEqual(ed.topics.map((w) => w.id))
    expect(new Set(ed.edition.order).size).toBe(5)
    for (const w of ed.topics) {
      expect(w.id).toBe(topicIdOf(w))
      expect(w.id.startsWith(`${ed.edition.id}-`)).toBe(true)
      expect(isRecordIdFor('topics', w.id)).toBe(true)
      expect(w.editionId).toBe(ed.edition.id)
      expect(w.termId).toBe(termIdOf(w.word))
      for (const r of w.related) expect(r.termId).toBe(termIdOf(r.term))
    }
    expect(ed.termPack.id).toBe(termPackIdOf(ed.edition.id, ed.termPack.entries))
    for (const e of ed.termPack.entries) expect(e.termId).toBe(termIdOf(e.key))
  })

  it('記録の形の版は、言葉が KNOWN_V の 2、版と辞書の束が 1。model は作り物の名前', () => {
    for (const w of ed.topics) expect([w.v, w.model, w.check.model]).toEqual([KNOWN_V.topics, FAKE_MODEL, FAKE_CHECK_MODEL])
    expect([ed.edition.v, ed.termPack.v]).toEqual([1, 1])
  })

  it('回の id は回の id の形（RUN_ID_RE。版・言葉・束・作れなかった印・訂正。src/domain/ids.test.ts から移した）', () => {
    const short = makeFakeMonth({ until: '2026-11-15', days: 3 })
    const runIds = [
      ed.edition,
      ed.termPack,
      ...ed.topics,
      ...short.editions.flatMap((e) => [e.edition, e.termPack, ...e.topics]),
      ...short.editionFails,
      ...short.corrections,
    ].map((r) => r.runId)
    for (const r of runIds) expect([r, RUN_ID_RE.test(r)]).toEqual([r, true])
    // 回は 10:16（12:00版）・18:16（20:00版）に始まる。同じ回の記録は同じ runId
    expect(ed.edition.runId.slice(0, 13)).toBe('r202611151016')
    expect(ed20.edition.runId.slice(0, 13)).toBe('r202611151816')
    for (const w of ed.topics) expect(w.runId).toBe(ed.edition.runId)
    expect(ed.termPack.runId).toBe(ed.edition.runId)
  })

  it('場面の名前は、決めた順位の言葉を指す', () => {
    for (const [s, rank] of Object.entries(FAKE_TOPIC_SCENES)) expect(ed.scenes[s as FakeTopicScene]).toBe(ed.topics[rank - 1].id)
  })

  it('作った時刻の順: 言葉 → 辞書の束と版（同じ commit なので同じ時刻。枠の時刻より前）。候補を集めた窓は日本時間', () => {
    const slotAt = jstStartOfDayMs('2026-11-15') + 12 * 60 * 60 * 1000
    for (const w of ed.topics) expect(w.createdAt).toBeLessThan(ed.termPack.createdAt)
    expect(ed.termPack.createdAt).toBe(ed.edition.createdAt)
    expect(ed.edition.createdAt).toBeLessThan(slotAt)
    expect(ed.edition.window).toEqual({ since: '2026-11-14T20:00+09:00', until: '2026-11-15T10:16+09:00' })
    expect(ed20.edition.window?.since).toBe('2026-11-15T12:00+09:00')
    for (const w of ed.topics) {
      for (const s of w.sources) {
        if (s.publishedAt !== null) expect(isPublishedAt(s.publishedAt)).toBe(true)
        // 読んだ日は控えを取った日（その回の日）
        expect(s.readAt).toBe('2026-11-15')
      }
      if (w.trigger.kind === 'trends') expect(isJstDateTime(w.trigger.at)).toBe(true)
    }
    expect(ed.edition.notChosen).toEqual([])
  })

  it('日付の形が違えば投げる', () => {
    expect(() => makeFakeEdition({ ...ED_OPTS, date: '2026-02-30' })).toThrow(RangeError)
  })
})

describe('makeFakeEdition: 同じ種からは同じ物', () => {
  it('同じ種・日付・枠からは同じ物、種が違えば違う物（場面の順位は同じ）', () => {
    expect(deepEqual(makeFakeEdition(ED_OPTS), ed)).toBe(true)
    const other = makeFakeEdition({ ...ED_OPTS, seed: 'other' })
    expect(other.edition.order).not.toEqual(ed.edition.order)
    expect(other.topics.map((w) => w.word)).toEqual(ed.topics.map((w) => w.word))
    expect(other.scenes.person).toBe(other.topics[FAKE_TOPIC_SCENES.person - 1].id)
  })

  it('Math.random・Date.now・今の時刻を使わない', () => {
    vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Math.random を使った')
    })
    vi.useFakeTimers({ now: Date.UTC(2030, 0, 1) })
    vi.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('Date.now を使った')
    })
    expect(deepEqual(makeFakeEdition(ED_OPTS), ed)).toBe(true)
    expect(deepEqual(makeFakeMonth(MONTH_OPTS), month)).toBe(true)
  })
})

describe('中身はすべて作り物（docs/SPEC.md の 3.・16.3）', () => {
  const everything = [ed, ed20, makeFakeEdition({ ...ED_OPTS, slot: '20', seed: 'x' })]
  const json = stableStringify({ everything, month })

  it('URL は https://example.com/ で始まる物だけ（記録の URL も、控えの URL も、文の中も）', () => {
    const urls = json.match(/[a-z]+:\/\/[^"\s\\]*/gi) ?? []
    expect(urls.length).toBeGreaterThan(0)
    for (const u of urls) expect(u.startsWith(FAKE_URL_PREFIX)).toBe(true)
    for (const w of [...ed.topics, ...allWords(month)]) {
      for (const s of w.sources) expect(s.url.startsWith(FAKE_URL_PREFIX)).toBe(true)
      for (const a of w.articles) expect(a.url.startsWith(FAKE_URL_PREFIX)).toBe(true)
      if (w.trigger.kind !== 'staple') expect(w.trigger.url.startsWith(FAKE_URL_PREFIX)).toBe(true)
    }
  })

  it('社の名前は作り物の一覧だけ（出典・発表の社・道しるべの社名）。読んだ所は通さない', () => {
    for (const e of [...everything, ...month.editions]) {
      for (const w of e.topics) {
        for (const s of w.sources) {
          expect(FAKE_OUTLET_NAMES).toContain(s.outlet)
          expect(s.via).toBeNull()
        }
        if (w.trigger.kind === 'notice') expect(FAKE_OUTLET_NAMES).toContain(w.trigger.outlet)
        for (const a of w.articles) expect(FAKE_ARTICLE_OUTLETS).toContain(a.outletName)
      }
      for (const a of e.edition.again.flatMap((x) => x.articles)) expect(FAKE_ARTICLE_OUTLETS).toContain(a.outletName)
    }
  })

  it('本物の社・出どころ（Google トレンド・Wikipedia 日本語版・Wikidata を含む）の名前・別の名前・ホストを含まない', () => {
    for (const e of [...DEFAULT_OUTLET_LIST.outlets, ...DEFAULT_OUTLET_LIST.vias]) {
      for (const name of [e.name, ...(e.aliases ?? [])]) expect([name, json.includes(name)]).toEqual([name, false])
      for (const h of e.hosts) expect([h, json.includes(h)]).toEqual([h, false])
    }
    expect(json).not.toMatch(/yahoo|google|wiki(?:pedia|data)/i)
  })

  it('作り手の会社の名前は作り物（◆◆ラボ）で、道しるべの題と急上昇の語の控えにだけ出る。製品の名前は出ない', () => {
    expect(json).not.toContain(FAKE_MAKER_PRODUCT)
    for (const w of [...ed.topics, ...allWords(month)]) {
      const record = JSON.stringify({ ...w, articles: [] })
      expect([w.id, record.includes(FAKE_MAKER)]).toEqual([w.id, false])
    }
  })

  it('人の言葉は記号の名字の作り物の人だけ', () => {
    for (const w of [...ed.topics, ...allWords(month)].filter((x) => x.subject === 'person'))
      expect(w.word).toMatch(/^[〇△□▽◇×▲■●☆★]{2,3} \S+$/u)
  })
})

describe('決まりの範囲と上限（作り直しの設計の 2.3）', () => {
  const editions = [ed, ed20, ...month.editions]

  it('どの言葉も checkWord で断る物も知らせる物も無い。版・辞書の束・版の決まりの範囲も同じ', () => {
    for (const e of editions) {
      for (const w of e.topics) expect([w.id, checkWord(w, opts)]).toEqual([w.id, { errors: [], warnings: [] }])
      expect([e.edition.id, checkEdition(e.edition)]).toEqual([e.edition.id, { errors: [], warnings: [] }])
      expect([e.edition.id, checkTermPack(e.termPack)]).toEqual([e.edition.id, { errors: [], warnings: [] }])
      expect([e.edition.id, checkEditionNorms(e.edition, e.topics)]).toEqual([e.edition.id, []])
    }
  })

  it('字数は決まりの範囲の中（wordChars で数える。本文は 1,300〜1,500字）', () => {
    const N = WORD_NORMS
    const within = (n: number, r: { min: number; max: number }) => n >= r.min && n <= r.max
    for (const w of editions.flatMap((e) => e.topics)) {
      const c = wordChars(w)
      expect([w.id, c.body >= N.body.min && c.body <= N.body.max]).toEqual([w.id, true])
      for (const k of ['oneLine', 'what', 'why', 'now', 'view'] as const)
        expect([w.id, k, within(c[k], N[k])]).toEqual([w.id, k, true])
      expect(within(w.related.length, N.related)).toBe(true)
      for (const r of w.related) expect([r.term, within(countChars(r.line), N.relatedLine)]).toEqual([r.term, true])
      expect(w.view.stances.length === 0 || within(w.view.stances.length, N.stances)).toBe(true)
      expect(w.sources.length).toBeLessThanOrEqual(N.sources.max)
    }
  })

  it('立場どうしの言い分の分量の差は 10% まで（立場の並びは change → keep → other、進む先は立場ごとに1つ）', () => {
    for (const w of editions.flatMap((e) => e.topics)) {
      const ns = w.view.stances.map((s) => countChars(s.text))
      if (ns.length) expect((Math.max(...ns) - Math.min(...ns)) * 100).toBeLessThanOrEqual(Math.max(...ns) * 10)
      const order = ['change', 'keep', 'other']
      expect(w.view.stances.map((s) => order.indexOf(s.lean))).toEqual(
        [...w.view.stances.map((s) => order.indexOf(s.lean))].sort(),
      )
      if (ns.length) expect(w.view.paths?.map((p) => p.stance)).toEqual(ns.map((_, i) => i))
    }
  })

  it('AI が書く文の欄に改行・URL・記法の記号が無い', () => {
    for (const w of editions.flatMap((e) => e.topics))
      for (const t of writtenTexts(w)) expect([t, isPlainText(t), t.trim() === t]).toEqual([t, true, true])
  })

  it('記録の json は表ごとの上限の内', () => {
    for (const e of editions) {
      for (const w of e.topics) expect(stableStringify(w).length).toBeLessThanOrEqual(RECORD_LIMITS.json.topics)
      expect(stableStringify(e.edition).length).toBeLessThanOrEqual(RECORD_LIMITS.json.editions)
      expect(stableStringify(e.termPack).length).toBeLessThanOrEqual(RECORD_LIMITS.json.termPacks)
    }
  })
})

describe('言葉の場面（FAKE_TOPIC_SCENES）', () => {
  it('1位: いま話題・急上昇の語が見出しと同じ・道しるべ3件・maker（道しるべの題に作り手の会社の名前）・前にも', () => {
    const w = scene(ed, 'trendSame')
    expect(w.trigger).toMatchObject({ kind: 'trends', geo: 'JP', term: w.word })
    expect(w.articles).toHaveLength(3)
    expect(w.articles.some((a) => a.title.includes(FAKE_MAKER))).toBe(true)
    expect(w.interest).toEqual(['maker'])
    expect(w.prevDate).toBe(addDaysToDate(ED_OPTS.date, -40))
    expect(w.prevDate! <= addDaysToDate(ED_OPTS.date, -RETENTION_DAYS)).toBe(true)
    expect(w.now.map((p) => p.t)).toEqual(['checked', 'checked', 'ai', 'ai', 'point'])
    // CC BY-SA の作り物の辞典の出典（読んだ日つき）を、どういうもの？・なぜ大事？の欄の印に使う
    const dict = w.sources.findIndex((s) => s.outlet === FAKE_CREDIT_OUTLETS.ccBySa)
    expect(w.sources[dict].readAt).toBe(ED_OPTS.date)
    expect(w.basis).toEqual({ what: { by: 'sources', refs: [dict] }, why: { by: 'mixed', refs: [dict] } })
  })

  it('2位: 急上昇の語が見出しと違う（記録の term は null。作り手の会社の名前は急上昇の語の控えにだけ）・道しるべなし・AI の知識の所・maker と ai', () => {
    const w = scene(ed, 'trendOther')
    expect(w.trigger).toMatchObject({ kind: 'trends', term: null })
    const cand = keptOf(ed, 'trendOther').candidate
    expect(cand?.kind === 'trends' && cand.term !== w.word && cand.term.includes(FAKE_MAKER)).toBe(true)
    expect(JSON.stringify(w)).not.toContain(cand?.kind === 'trends' ? cand.term : '?')
    expect([w.articles, w.sources]).toEqual([[], []])
    expect(w.basis).toEqual({ what: { by: 'ai', refs: [] }, why: { by: 'ai', refs: [] } })
    expect(new Set(w.now.map((p) => p.t))).toEqual(new Set(['ai', 'point']))
    expect(w.interest).toEqual(['maker', 'ai'])
    expect(w.field).toBe('digital')
  })

  it('3位: 府省の発表から・人の言葉の1段目（人の印のある控え・field は politics・どういうもの？は資料で確かめた）・探す語に足した言葉', () => {
    const w = scene(ed, 'person')
    expect(w.subject).toBe('person')
    expect(w.field).toBe('politics')
    expect(w.trigger).toMatchObject({ kind: 'notice', outlet: FAKE_CREDIT_OUTLETS.site })
    expect(w.basis.what.by).toBe('sources')
    const marked = keptOf(ed, 'person').materials.filter((m) => m.personMark === 'notice-name')
    expect(marked).toHaveLength(1)
    expect(w.basis.what.refs.map((i) => w.sources[i].url)).toContain(marked[0].url)
    expect(w.trigger.kind === 'notice' && w.trigger.url).toBe(marked[0].url)
    // 人の印は「府省の発表の控えで、見出しの語が本文に NFKC で出ている」物（作り直しの設計の 4.4）。発表の候補の控えの本文にも出ている。
    // 印の無い控えの本文には出ない
    expect(bodyNames(marked[0].body, w.word)).toBe(true)
    expect(marked[0].body).toContain('〇〇大臣')
    expect(personMarked(ed, w)).toBe(true)
    for (const m of keptOf(ed, 'person').materials.filter((x) => x.personMark === null))
      expect(bodyNames(m.body, w.word)).toBe(false)
    for (const e of [ed20, ...month.editions])
      for (const p of e.topics.filter((x) => x.subject === 'person')) expect([p.id, personMarked(e, p)]).toEqual([p.id, true])
    expect(w.searchQuery).toBe(`${w.word}（〇〇大臣）`)
    // 人を取り上げない段・芸能・スポーツの人なら断る（人の言葉の場面である事の確かめ）
    expect(checkWord(w, { ...opts, personStage: 'off' }).errors.map((e) => e.path)).toEqual(['subject'])
  })

  it('4位: 定番・前の言葉のつながる言葉から（1つの版だけの時は同じ版の1位）・立場3つ・PDL とリンクにしない社の出典', () => {
    const w = scene(ed, 'deepen')
    const index = scene(ed, 'trendSame')
    expect(w.trigger).toEqual({ kind: 'staple', via: 'deepen', from: { termId: index.termId, term: index.word } })
    expect(index.related.map((r) => r.termId)).toContain(w.termId)
    expect(w.prevDate).toBeNull()
    expect(w.view.stances.map((s) => s.lean)).toEqual(['change', 'keep', 'other'])
    expect(w.sources.map((s) => s.outlet)).toEqual([FAKE_CREDIT_OUTLETS.pdl, FAKE_CREDIT_OUTLETS.noLink])
    expect(ok(repairWord(received(w), opts)).sources.map((s) => s.link === null)).toEqual([false, true])
  })

  it('5位: 定番（12:00版は分野の巡り・20:00版は基本の言葉）・note の見方・ai だけ・CC0 と CC BY（著者つき）・掲載日時の無い出典', () => {
    const w = scene(ed, 'staple')
    expect(w.trigger).toEqual({ kind: 'staple', via: 'field', from: null })
    expect(scene(ed20, 'staple').trigger).toEqual({ kind: 'staple', via: 'basic', from: null })
    expect(w.view).toMatchObject({ stances: [], split: null, paths: null })
    expect(typeof w.view.note).toBe('string')
    expect(w.interest).toEqual(['ai'])
    expect(w.sources.map((s) => [s.outlet, s.author])).toEqual([
      [FAKE_CREDIT_OUTLETS.cc0, undefined],
      [FAKE_CREDIT_OUTLETS.ccBy, FAKE_CREDIT_AUTHOR],
    ])
    expect(w.sources[0]).toMatchObject({ publishedAt: null, publishedNote: PUBLISHED_UNKNOWN_NOTE })
    expect('author' in w.sources[0]).toBe(false)
  })

  it('repairWord で読める。出典はリンクにしない社のほかはリンクになり、拾ったきっかけのリンクは急上昇の一覧・発表の社のホスト', () => {
    for (const w of [...ed.topics, ...ed20.topics]) {
      const shown: ShownWord = ok(repairWord(received(w), opts))
      expect(shown.word).toBe(w.word)
      for (const s of shown.sources)
        expect([s.outlet, s.link === null]).toEqual([s.outlet, s.outlet === FAKE_CREDIT_OUTLETS.noLink])
      if (w.trigger.kind !== 'staple') expect(triggerLinkUrl(w.trigger, FAKE_OUTLETS)).toBe(w.trigger.url)
    }
  })

  it('また話題に: 30日より前に届けた語の行（前の言葉は30日の内に無いので wordId は null。この版の言葉の外の語）', () => {
    expect(ed.edition.again).toHaveLength(1)
    const a = ed.edition.again[0]
    expect(a).toMatchObject({ term: FAKE_AGAIN_LEDGER.term, oneLine: FAKE_AGAIN_LEDGER.oneLine, wordId: null })
    expect(a.termId).toBe(termIdOf(FAKE_AGAIN_LEDGER.term))
    expect(ed.topics.map((w) => w.termId)).not.toContain(a.termId)
    expect(isJstDateTime(a.at)).toBe(true)
  })
})

describe('辞書の束（作り直しの設計の 2.7）', () => {
  it('words はこの版の言葉（order の順）の termId・種類・分野・つながる言葉', () => {
    expect(ed.termPack.words).toEqual(
      ed.topics.map((w) => ({ termId: w.termId, kind: w.kind, field: w.field, related: w.related.map((r) => r.termId) })),
    )
  })

  it('辞書が空の時は、見出しとつながる言葉の全部が束に入る（同じ語は1つ。見出しにした語は「一言で」・読み・時点）', () => {
    const byId = new Map(ed.termPack.entries.map((e) => [e.termId, e]))
    expect(byId.size).toBe(ed.termPack.entries.length)
    for (const w of ed.topics) {
      expect(byId.get(w.termId)).toMatchObject({ term: w.word, explanation: w.oneLine, reading: w.reading, asOf: w.asOf, rev: 1 })
      for (const r of w.related) expect(byId.has(r.termId)).toBe(true)
    }
    // つながる言葉だけの語は、読みが無く、説明は最初に使った言葉の一行
    const index = scene(ed, 'trendSame')
    const stock = byId.get(index.related[0].termId)
    expect(stock).toMatchObject({ explanation: index.related[0].line, asOf: null })
    expect(stock?.reading).toBeUndefined()
  })

  it('言葉の表記・別名・時点は、その時の辞書の写し（束を重ねた辞書と同じ）', () => {
    let dict = new Map<string, TermEntry>()
    for (const e of month.editions) {
      const before = dict
      dict = applyPack(dict, e.termPack.entries)
      for (const w of e.topics) {
        expect(dict.get(w.termId)).toMatchObject({ term: w.word, aliases: w.aliases, reading: w.reading })
        for (const r of w.related) {
          const entry = before.get(r.termId) ?? e.kept[w.id].entries.find((x) => x.termId === r.termId) ?? dict.get(r.termId)
          expect([r.term, r.aliases]).toEqual([entry?.term, entry?.aliases])
        }
      }
    }
  })
})

describe('makeFakeMonth（何日分かの版）', () => {
  const editionIds = month.editions.map((e) => e.edition.id)
  const words = allWords(month)
  const wordById = new Map(words.map((w) => [w.id, w]))
  const editionById = new Map(month.editions.map((e) => [e.edition.id, e]))
  const newest = month.editions.at(-1)!
  const second = month.editions.at(-2)!

  it('35日分の枠（作れなかった枠を除く）を古い順に。どの版も5語', () => {
    expect(month.editions).toHaveLength(35 * 2 - 1)
    expect(editionIds).toEqual([...editionIds].sort())
    expect(editionIds[0]).toBe('2026-10-12-12')
    expect(editionIds.at(-1)).toBe('2026-11-15-20')
    for (const e of month.editions) expect(e.topics).toHaveLength(5)
  })

  it('作れなかった枠を1つ（reasonKind: quota。版の記録は無く、印だけ）', () => {
    expect(month.editionFails).toHaveLength(1)
    const f = month.editionFails[0]
    expect(f.editionId).toBe(month.scenes.failedEditionId)
    expect(f.reasonKind).toBe('quota')
    expect(f.id).toBe(editionFailIdOf(f))
    expect(checkEditionFail(f)).toEqual({ errors: [], warnings: [] })
    expect(editionIds).not.toContain(f.editionId)
  })

  it('見出しの語を2度使わない（定番を繰り返さない・いま話題を30日の内に書き直さない。〔問I〕の A）。名前の札は足りる', () => {
    expect(new Set(words.map((w) => w.termId)).size).toBe(words.length)
    expect(month.editions.length + 4).toBeLessThanOrEqual(FAKE_NAME_TOKENS)
    for (const w of words) {
      if (w.kind === 'staple') expect(w.prevDate).toBeNull()
      if (w.prevDate !== null) expect(w.prevDate <= addDaysToDate(w.editionId.slice(0, 10), -RETENTION_DAYS)).toBe(true)
      // 前に届けた日は作り物の範囲より前（その日の版は作り物に無いので、作り物の中で食い違わない）
      if (w.prevDate !== null) expect(w.prevDate < month.editions[0].edition.date).toBe(true)
    }
  })

  it('日数が多くても（seed:emu の --days の上限 366日まで）見出しの語を2度使わず、前にも は範囲より前。FAKE_MONTH_MAX_DAYS を超えると投げる', () => {
    expect(FAKE_MONTH_MAX_DAYS).toBeGreaterThanOrEqual(366)
    for (const [days, untilSlot] of [
      [41, '20'],
      [61, '20'],
      [366, '12'],
    ] as const) {
      const long = makeFakeMonth({ until: '2026-11-15', days, untilSlot })
      const all = allWords(long)
      const first = long.editions[0].edition.date
      expect([days, new Set(all.map((w) => w.termId)).size]).toEqual([days, all.length])
      expect(long.editions.length + 4).toBeLessThanOrEqual(FAKE_NAME_TOKENS)
      for (const w of all.filter((x) => x.prevDate !== null)) {
        expect([w.id, w.prevDate! < first]).toEqual([w.id, true])
        expect(w.prevDate! <= addDaysToDate(w.editionId.slice(0, 10), -RETENTION_DAYS)).toBe(true)
      }
      // 記号2つの札（121個）が尽きた古い版は、記号3つの札の名前（いちばん古い版の1位は、新しい版から数えた番号の札）
      if (long.editions.length - 1 >= 121) expect(long.editions[0].topics[0].word).toMatch(/^[〇△□▽◇×▲■●☆★]{3}指数$/u)
      // まだ見出しにしていないつながる言葉（言葉の箱）の場面も残る
      expect(destinationOf(long.scenes.net.notYet.termId, all)).toEqual({ kind: 'note', termId: long.scenes.net.notYet.termId })
      // 記号3つの札の言葉（古い版）も、送る直前の確かめで断る物も知らせる物も無く、人の印の本文の決まりに合う
      for (const e of [long.editions[0], long.editions[1]]) {
        for (const w of e.topics) expect([w.id, checkWord(w, opts)]).toEqual([w.id, { errors: [], warnings: [] }])
        expect(checkTermPack(e.termPack)).toEqual({ errors: [], warnings: [] })
        expect(personMarked(e, e.topics[FAKE_TOPIC_SCENES.person - 1])).toBe(true)
      }
    }
    expect(() => makeFakeMonth({ until: '2026-11-15', days: FAKE_MONTH_MAX_DAYS + 1 })).toThrow(
      new RangeError(
        `days は3〜${FAKE_MONTH_MAX_DAYS}の整数にしてください（${FAKE_MONTH_MAX_DAYS + 1}。名前の札が足りる日数まで）`,
      ),
    )
  })

  it('辞書の束は、その版で新しく足した語と rev を上げた語だけ（words はその版の言葉）', () => {
    let dict = new Map<string, TermEntry>()
    for (const e of month.editions) {
      expect(e.termPack.entries.length).toBeGreaterThan(0)
      for (const entry of e.termPack.entries) {
        const had = dict.get(entry.termId)
        if (had) expect(entry.rev).toBeGreaterThan(had.rev)
      }
      dict = applyPack(dict, e.termPack.entries)
      expect(e.termPack.words.map((x) => x.termId)).toEqual(e.topics.map((w) => w.termId))
    }
    expect(dictionaryOf(month.editions.map((e) => e.termPack))).toEqual(dict)
  })

  it('30日の網: 4位は1つ前の版の1位のつながる言葉を掘り下げ、5位のつながる言葉は1つ前の版の2位の語', () => {
    month.editions.forEach((e, i) => {
      const prev = month.editions[Math.max(0, i - 1)]
      const deepen = e.topics[FAKE_TOPIC_SCENES.deepen - 1]
      const from = prev.topics[FAKE_TOPIC_SCENES.trendSame - 1]
      expect(deepen.trigger).toEqual({ kind: 'staple', via: 'deepen', from: { termId: from.termId, term: from.word } })
      expect(from.related.map((r) => r.termId)).toContain(deepen.termId)
      const mark = e.topics[FAKE_TOPIC_SCENES.staple - 1]
      expect(mark.related.map((r) => r.termId)).toContain(prev.topics[FAKE_TOPIC_SCENES.trendOther - 1].termId)
    })
    const { deepen, toWord, notYet } = month.scenes.net
    // 前の言葉から（この語を「つながる言葉」に持つ、前の版の言葉）
    expect(backlinksOf(wordById.get(deepen.wordId)!, words).map((w) => w.id)).toEqual([deepen.fromWordId])
    expect(wordById.get(deepen.fromWordId)?.editionId).toBe(second.edition.id)
    // つながる言葉を押した時の行き先: 30日の内に見出しにした語はその言葉の詳細、まだ見出しにしていない語は言葉の箱
    expect(wordById.get(toWord.fromWordId)?.related.map((r) => r.termId)).toContain(toWord.termId)
    expect(destinationOf(toWord.termId, words)).toEqual({ kind: 'word', wordId: toWord.wordId })
    expect(wordById.get(notYet.fromWordId)?.related.map((r) => r.termId)).toContain(notYet.termId)
    expect(destinationOf(notYet.termId, words)).toEqual({ kind: 'note', termId: notYet.termId })
  })

  it('説明が新しくなった語: 1つ前の版のつながる言葉（時点 null・一行・読み無しの rev 1）→ いちばん新しい版の見出し（rev 2）', () => {
    const { termId, asOfBefore, asOfAfter, changedIn } = month.scenes.changingTerm
    expect(changedIn).toBe(newest.edition.id)
    expect(asOfBefore).toBeNull()
    expect(asOfAfter).toBe('2026-11')
    const before = dictionaryOf(month.editions.slice(0, -1).map((e) => e.termPack)).get(termId)
    expect(before).toMatchObject({ rev: 1, asOf: null })
    expect(before?.reading).toBeUndefined()
    const after = newest.termPack.entries.find((e) => e.termId === termId)
    expect(after).toMatchObject({ rev: 2, asOf: asOfAfter, explanation: wordById.get(month.scenes.net.deepen.wordId)?.oneLine })
    // つながる言葉の行で古い時点のまま「知ってる」を押していても、新しい時点の見出しではもう一度届く（docs/SPEC.md の 7.4）
    expect(isKnownTerm({ on: true, asOf: asOfBefore }, asOfBefore)).toBe(true)
    expect(isKnownTerm({ on: true, asOf: asOfBefore }, asOfAfter)).toBe(false)
  })

  it('また話題に: いちばん新しい版に2行（2つ前の版の1位の語と、30日より前に届けた語）。ほかの版は無い', () => {
    const { editionId, word, ledgerTermId } = month.scenes.again
    expect(editionId).toBe(newest.edition.id)
    const [a, b] = newest.edition.again
    const back = wordById.get(word.wordId)!
    expect(back.editionId).toBe(month.editions.at(-3)?.edition.id)
    expect(a).toMatchObject({ termId: back.termId, term: back.word, oneLine: back.oneLine, wordId: back.id })
    expect(b).toMatchObject({ termId: ledgerTermId, wordId: null })
    for (const e of month.editions.slice(0, -1)) expect(e.edition.again).toEqual([])
  })

  it('訂正: 1つ前の版の3位に1つ（いちばん新しい版の回の中で）・いちばん新しい版の4位に2つ・いちばん古い（30日の境の外の）版の1位に1つ', () => {
    const cs = month.corrections
    expect(cs).toHaveLength(4)
    expect(cs.map((c) => c.createdAt)).toEqual([...cs.map((c) => c.createdAt)].sort((x, y) => x - y))
    const perWord = new Map<string, number>()
    for (const c of cs) {
      expect(c.id).toBe(correctionIdOf(c))
      expect(c.editionId).toBe(c.topicId.slice(0, 13))
      const w = wordById.get(c.topicId)!
      expect(w).toBeDefined()
      // 足せるのは版の記録がある版の言葉だけ（版の記録の後に足す）
      expect(c.createdAt).toBeGreaterThan(editionById.get(w.editionId)?.edition.createdAt ?? Infinity)
      expect(checkCorrection(c, { existingForTopic: perWord.get(c.topicId) ?? 0 })).toEqual({ errors: [], warnings: [] })
      expect(c.text).toContain(w.word)
      perWord.set(c.topicId, (perWord.get(c.topicId) ?? 0) + 1)
    }
    const { once, twice, oldest } = month.scenes.corrections
    expect([perWord.get(once), perWord.get(twice), perWord.get(oldest)]).toEqual([1, 2, 1])
    expect(wordById.get(once)?.editionId).toBe(second.edition.id)
    const onceC = cs.find((c) => c.topicId === once)!
    expect(onceC.runId).toBe(newest.edition.runId)
    expect(onceC.createdAt).toBeLessThan(newest.edition.createdAt)
    expect(wordById.get(twice)?.editionId).toBe(newest.edition.id)
    expect(wordById.get(oldest)?.editionId).toBe(month.editions[0].edition.id)
    const now = jstStartOfDayMs(MONTH_OPTS.until) + 21 * 60 * 60 * 1000
    expect(isWithinRetention(oldest.slice(0, 10), now)).toBe(false)
    expect(isWithinRetention(twice.slice(0, 10), now)).toBe(true)
  })

  it('30日の境の外の版と、32日より前の版を含む（新しい端末が受け取らない物）', () => {
    const now = jstStartOfDayMs(MONTH_OPTS.until) + 21 * 60 * 60 * 1000
    expect(month.editions.filter((e) => !isWithinRetention(e.edition.date, now)).length).toBe(10)
    expect(month.editions.some((e) => e.edition.createdAt < firstSyncSinceMs(now))).toBe(true)
  })

  it('同じ引数からは同じ物、種が違えば違う物', () => {
    expect(deepEqual(makeFakeMonth(MONTH_OPTS), month)).toBe(true)
    expect(makeFakeMonth({ ...MONTH_OPTS, seed: 'other' }).scenes.corrections).not.toEqual(month.scenes.corrections)
  })

  it('until の日を 12:00版で終える・3日の短い月・引数が違えば投げる', () => {
    const short = makeFakeMonth({ until: '2026-11-15', days: 3, untilSlot: '12' })
    expect(short.editions.map((e) => e.edition.id)).toEqual(['2026-11-13-12', '2026-11-13-20', '2026-11-14-20', '2026-11-15-12'])
    expect(short.scenes.changingTerm.changedIn).toBe('2026-11-15-12')
    expect(short.corrections).toHaveLength(4)
    for (const e of short.editions) {
      expect(checkTermPack(e.termPack)).toEqual({ errors: [], warnings: [] })
      for (const w of e.topics) expect(checkWord(w, opts)).toEqual({ errors: [], warnings: [] })
    }
    expect(() => makeFakeMonth({ until: '2026-11-15', days: 2 })).toThrow(RangeError)
    expect(() => makeFakeMonth({ until: '2026/11/15', days: 5 })).toThrow(RangeError)
  })
})

describe('fakeRecordsOf（コネクタが足す順）', () => {
  it('言葉 → 辞書の束 → 版の順に、作った時刻の順で並ぶ。どの記録も表の確かめで形が合う', () => {
    const recs = fakeRecordsOf(month)
    const counts = { termPacks: 0, topics: 0, editions: 0, editionFails: 0, corrections: 0 }
    for (const r of recs) counts[r.table] += 1
    expect(counts).toEqual({
      termPacks: month.editions.length,
      topics: month.editions.length * 5,
      editions: month.editions.length,
      editionFails: 1,
      corrections: 4,
    })
    expect(recs.map((r) => r.record.createdAt)).toEqual([...recs.map((r) => r.record.createdAt)].sort((a, b) => a - b))
    const at = new Map(recs.map((r, i) => [r.record.id, i]))
    for (const e of month.editions) {
      for (const w of e.topics) expect(at.get(w.id)!).toBeLessThan(at.get(e.termPack.id)!)
      expect(at.get(e.termPack.id)!).toBeLessThan(at.get(e.edition.id)!)
    }
    for (const r of recs)
      if (r.table !== 'corrections') expect([r.record.id, checkRecord(r.table, r.record, opts).errors]).toEqual([r.record.id, []])
    expect(fakeRecordsOf(ed).map((r) => r.table)).toEqual([
      'topics',
      'topics',
      'topics',
      'topics',
      'topics',
      'termPacks',
      'editions',
    ])
  })
})

describe('makeFakeMonth の extras（画面の見本と E2E の場面）', () => {
  const BASE = { until: '2026-11-15', untilSlot: '12', days: 7, seed: 'samples' } as const
  const plain = makeFakeMonth(BASE)
  const all = makeFakeMonth({ ...BASE, extras: [...FAKE_MONTH_EXTRAS] })
  const recordsById = (m: FakeMonth) => new Map(fakeRecordsOf(m).map((r) => [r.record.id, r]))
  /** newerValues の言葉を checkWord が断る道（知らない決まった値・知らない種類の文・一覧に無い社の出典。知らない欄は断らない） */
  const NEWER_VALUES_ERRORS = [
    'kind',
    'field',
    'sources[2].url',
    'now[5].t',
    'view.stances[1].lean',
    'basis.what.by',
    'interest[1]',
  ]

  it('既定は何も足さない（extras を省いた時・空の時は同じ物。場面にも extras が無い）。知らない場面は投げる', () => {
    expect([...FAKE_MONTH_EXTRAS]).toEqual([
      'failsNext',
      'newerTopic',
      'newerEdition',
      'longWord',
      'newerValues',
      'connectorRejects',
      'longWordTop',
    ])
    expect(deepEqual(makeFakeMonth({ ...BASE, extras: [] }), plain)).toBe(true)
    expect(plain.scenes.extras).toBeUndefined()
    expect(() => makeFakeMonth({ ...BASE, extras: ['nope' as never] })).toThrow(RangeError)
  })

  it('足しても、既定の記録の id・数・中身は同じ（v・order を替えた2つの記録と、足した作れなかった印・言葉5つのほか）', () => {
    const a = recordsById(plain)
    const b = recordsById(all)
    const changed = new Set([all.scenes.extras?.newerTopic, all.scenes.extras?.newerEdition])
    for (const [id, r] of a) {
      expect(b.has(id)).toBe(true)
      if (!changed.has(id)) expect([id, deepEqual(b.get(id), r)]).toEqual([id, true])
    }
    const x = all.scenes.extras!
    expect([...b.keys()].filter((id) => !a.has(id)).sort()).toEqual(
      [
        all.editionFails.at(-1)!.id,
        x.longWord!,
        x.newerValues!,
        x.connectorRejects!.noView,
        x.connectorRejects!.noPaths,
        x.longWordTop!,
      ].sort(),
    )
    // 控えは既定の言葉と longWord・longWordTop の分だけ（既定の言葉の控えは同じ）
    const kept = all.editions.at(-1)!.kept
    expect(Object.keys(kept).sort()).toEqual([...plain.editions.at(-1)!.edition.order, x.longWord!, x.longWordTop!].sort())
    for (const [id, k] of Object.entries(plain.editions.at(-1)!.kept)) expect(kept[id]).toEqual(k)
    expect(all.scenes.corrections).toEqual(plain.scenes.corrections)
    expect(all.scenes.net).toEqual(plain.scenes.net)
  })

  it('failsNext: untilSlot の次の枠に作れなかった印だけ（版は作らない）', () => {
    const m = makeFakeMonth({ ...BASE, extras: ['failsNext'] })
    expect(m.scenes.extras?.failsNext).toBe('2026-11-15-20')
    const f = m.editionFails.find((x) => x.editionId === '2026-11-15-20')!
    expect(f).toMatchObject({
      reasonKind: 'quota',
      createdAt: jstStartOfDayMs('2026-11-15') + 20 * 60 * 60 * 1000 - 2 * 60 * 1000,
    })
    expect(f.id).toBe(editionFailIdOf(f))
    expect(checkEditionFail(f)).toEqual({ errors: [], warnings: [] })
    expect(m.editions.map((e) => e.edition.id)).not.toContain('2026-11-15-20')
    const late = makeFakeMonth({ until: '2026-11-15', days: 3, extras: ['failsNext'] })
    expect(late.scenes.extras?.failsNext).toBe('2026-11-16-12')
  })

  it('newerTopic・newerEdition: いちばん新しい版の5位の言葉を v: 3・版の記録を v: 2 に（id は同じ。v の誤りだけで断られ、アプリは新しい形の記録として読む）', () => {
    const newest = all.editions.at(-1)!
    const before = plain.editions.at(-1)!
    expect(all.scenes.extras?.newerTopic).toBe(before.topics[4].id)
    // longWordTop を頭に足したので、5位の言葉は topics の6つ目
    const fifth = newest.topics.find((t) => t.id === before.topics[4].id)!
    expect(newest.topics.indexOf(fifth)).toBe(5)
    expect(fifth).toEqual({ ...before.topics[4], v: 3 })
    expect(all.scenes.extras?.newerEdition).toBe(before.edition.id)
    // longWord・newerValues・connectorRejects の言葉も足したので order の後ろに4つ、longWordTop は頭に1つ
    const x = all.scenes.extras!
    expect(newest.edition).toEqual({
      ...before.edition,
      v: 2,
      order: [
        x.longWordTop,
        ...before.edition.order,
        x.longWord,
        x.newerValues,
        x.connectorRejects?.noView,
        x.connectorRejects?.noPaths,
      ],
    })
    expect(checkWord(fifth, opts).errors).toEqual([expect.objectContaining({ path: 'v', code: 'value' })])
    expect(checkEdition(newest.edition).errors).toEqual([expect.objectContaining({ path: 'v', code: 'value' })])
    expect(repairWord(received(fifth), opts)).toEqual({ kind: 'newer', id: before.topics[4].id, v: 3 })
    expect(repairEdition(received(newest.edition))).toEqual({ kind: 'newer', id: before.edition.id, v: 2 })
  })

  it('longWord: いちばん新しい版の order の後ろに、どの欄も上限の境目ちょうどの言葉を1つ足す（checkWord で断る物は無い）', () => {
    const m = makeFakeMonth({ ...BASE, extras: ['longWord'] })
    const newest = m.editions.at(-1)!
    const before = plain.editions.at(-1)!
    const id = m.scenes.extras!.longWord!
    expect(newest.edition.order).toEqual([...before.edition.order, id])
    expect(newest.topics.slice(0, 5)).toEqual(before.topics)
    const w = newest.topics[5]
    expect(w.id).toBe(id)
    expect(w.id).toBe(topicIdOf(w))
    expect(w.rank).toBe(6)
    const L = RECORD_LIMITS.word
    const len = (t: string) => countChars(t)
    expect([len(w.word), len(w.reading), len(w.oneLine), len(w.what), len(w.why), len(w.searchQuery)]).toEqual([
      L.word,
      L.reading,
      L.oneLine,
      L.what,
      L.why,
      L.searchQuery,
    ])
    expect(w.aliases.map(len)).toEqual(Array(L.aliases).fill(L.alias))
    expect(w.now).toHaveLength(L.now)
    expect(wordChars(w).now).toBe(L.nowTotal)
    expect(w.view.stances).toHaveLength(L.stances)
    expect(w.view.stances.map((x) => len(x.name))).toEqual(Array(L.stances).fill(L.stanceName))
    expect(wordChars(w).view).toBe(L.viewTotal)
    expect(w.related.map((r) => [len(r.term), len(r.line)])).toEqual(Array(L.related).fill([L.relatedTerm, L.relatedLine]))
    expect(w.articles.map((a) => [len(a.title), a.url.length])).toEqual(Array(L.articles).fill([L.articleTitle, L.articleUrl]))
    expect(w.sources.map((s) => [len(s.title), s.url.length])).toEqual(Array(L.sources).fill([L.sourceTitle, L.url]))
    expect(w.sources.some((s) => s.publishedNote !== null && len(s.publishedNote) === L.publishedNote)).toBe(true)
    expect(w.interest).toEqual(['maker', 'ai'])
    expect(w.trigger).toMatchObject({ kind: 'trends', term: w.word })
    // 断る物は無く、決まりの範囲の外は知らせるだけ
    expect(checkWord(w, opts).errors).toEqual([])
    expect(checkWord(w, opts).warnings.length).toBeGreaterThan(0)
    expect(stableStringify(w).length).toBeLessThanOrEqual(RECORD_LIMITS.json.topics)
    expect(checkEdition(newest.edition).errors).toEqual([])
    // ほかの作り物の語と重ならない（見出しもつながる言葉も、作り物の語として新しい）
    const others = new Set(allWords(plain).flatMap((x) => [x.termId, ...x.related.map((r) => r.termId)]))
    expect([w.termId, ...w.related.map((r) => r.termId)].filter((t) => others.has(t))).toEqual([])
    // 中身は作り物だけ（URL は example.com）
    for (const u of [...w.articles.map((a) => a.url), ...w.sources.map((s) => s.url)])
      expect(u.startsWith(FAKE_URL_PREFIX)).toBe(true)
    // アプリは長いまま写しにする
    expect(ok(repairWord(received(w), opts)).what).toBe(w.what)
  })

  it('longWord: 控えから書く係の入力に戻して組み立てると、境目ちょうどの字数の文を切らず、同じ記録・同じ辞書に足す語に戻る', () => {
    const m = makeFakeMonth({ ...BASE, extras: ['longWord'] })
    const id = m.scenes.extras!.longWord!
    const cases = fakeInputCasesOf(m)
    expect(cases).toHaveLength(m.editions.length * 5 + 1)
    const c = cases.find((x) => x.word.id === id)!
    expect(c.word.rank).toBe(6)
    const r = assembleWord(c.input, c.ctx)
    expect(r.errors).toEqual([])
    expect(r.warnings.length).toBeGreaterThan(0)
    expect(deepEqual(r.word, c.word)).toBe(true)
    expect(r.word?.id).toBe(id)
    expect(r.termEntries).toEqual(c.entries)
    // 見出しの語もつながる言葉も、辞書に無い語として足す
    expect(c.entries.map((e) => e.termId)).toEqual([c.word.termId, ...c.word.related.map((x) => x.termId)])
  })

  it('longWordTop: いちばん新しい版の order と topics の頭（上の3語）に、見出しの語が上限の境目ちょうどの言葉を1つ足す（ほかの言葉の id・中身・順位は同じ）', () => {
    const m = makeFakeMonth({ ...BASE, extras: ['longWordTop'] })
    const newest = m.editions.at(-1)!
    const before = plain.editions.at(-1)!
    const id = m.scenes.extras!.longWordTop!
    expect(newest.edition.order).toEqual([id, ...before.edition.order])
    expect(newest.topics.slice(1)).toEqual(before.topics)
    expect(newest.topics.map((t) => t.id)).toEqual(newest.edition.order)
    const w = newest.topics[0]
    expect(w.id).toBe(id)
    expect(w.id).toBe(topicIdOf(w))
    // 順位の数は足した言葉の後ろの番号（ほかの言葉と重ねない）
    expect(w.rank).toBe(6)
    expect(new Set(newest.topics.map((t) => t.rank)).size).toBe(newest.topics.length)
    const L = RECORD_LIMITS.word
    const len = (t: string) => countChars(t)
    // 見出しの語は 40字（版の一覧の行の語の並びの頭に出る）。ほかの欄も longWord と同じく境目ちょうど
    expect(len(w.word)).toBe(L.word)
    expect([len(w.reading), len(w.oneLine), len(w.what), len(w.why), len(w.searchQuery)]).toEqual([
      L.reading,
      L.oneLine,
      L.what,
      L.why,
      L.searchQuery,
    ])
    expect(w.aliases.map(len)).toEqual(Array(L.aliases).fill(L.alias))
    expect(wordChars(w).view).toBe(L.viewTotal)
    expect(w.related.map((r) => [len(r.term), len(r.line)])).toEqual(Array(L.related).fill([L.relatedTerm, L.relatedLine]))
    expect(w.trigger).toMatchObject({ kind: 'trends', term: w.word })
    expect(checkWord(w, opts).errors).toEqual([])
    expect(stableStringify(w).length).toBeLessThanOrEqual(RECORD_LIMITS.json.topics)
    expect(checkEdition(newest.edition).errors).toEqual([])
    // 版の一覧の行の語（order の順に3つまで）の頭に出る
    expect(newest.edition.order.slice(0, 3)).toContain(id)
    // ほかの作り物の語とも、longWord とも重ならない（見出し・別名・つながる言葉・URL）
    const withLong = makeFakeMonth({ ...BASE, extras: ['longWord', 'longWordTop'] })
    const both = withLong.editions.at(-1)!
    const long = both.topics.find((t) => t.id === withLong.scenes.extras!.longWord)!
    const top = both.topics.find((t) => t.id === withLong.scenes.extras!.longWordTop)!
    expect(top).toEqual({ ...w, rank: 7, id: top.id })
    expect(long).toEqual(makeFakeMonth({ ...BASE, extras: ['longWord'] }).editions.at(-1)!.topics[5])
    const termsOf = (x: WordItem) => [x.termId, ...x.aliases, ...x.related.map((r) => r.termId)]
    const others = new Set([...allWords(plain).flatMap(termsOf), ...termsOf(long)])
    expect(termsOf(top).filter((t) => others.has(t))).toEqual([])
    const urlsOf = (x: WordItem) => [...x.articles.map((a) => a.url), ...x.sources.map((s) => s.url)]
    expect(urlsOf(top).filter((u) => urlsOf(long).includes(u))).toEqual([])
    for (const u of urlsOf(top)) expect(u.startsWith(FAKE_URL_PREFIX)).toBe(true)
    expect(checkEditionNorms(both.edition, both.topics).map((x) => x.message)).not.toContain('同じ語の言葉が2つあります')
  })

  it('longWordTop: 控えから書く係の入力に戻して組み立てると、同じ記録・同じ辞書に足す語に戻る（頭に足しても、既定の言葉も同じに戻る）', () => {
    const m = makeFakeMonth({ ...BASE, extras: ['longWordTop'] })
    const id = m.scenes.extras!.longWordTop!
    const cases = fakeInputCasesOf(m)
    expect(cases).toHaveLength(m.editions.length * 5 + 1)
    for (const c of cases.filter((x) => x.word.editionId === m.editions.at(-1)!.edition.id)) {
      const r = assembleWord(c.input, c.ctx)
      expect([c.word.id, r.errors]).toEqual([c.word.id, []])
      expect(deepEqual(r.word, c.word)).toBe(true)
      expect(r.termEntries).toEqual(c.entries)
    }
    expect(cases.find((x) => x.word.id === id)?.word.rank).toBe(6)
  })

  it('newerValues: 知らない決まった値・知らない欄の言葉を足す（checkWord は断り、アプリの repairWord は知らない値を残して出す）', () => {
    const m = makeFakeMonth({ ...BASE, extras: ['newerValues'] })
    const newest = m.editions.at(-1)!
    const id = m.scenes.extras!.newerValues!
    expect(newest.edition.order).toEqual([...plain.editions.at(-1)!.edition.order, id])
    const w = newest.topics[5]
    expect(w.id).toBe(id)
    expect(w.id).toBe(topicIdOf(w))
    expect(w.v).toBe(2)
    // 断るのは知らない値・知らない種類の文・一覧に無い社の出典だけ（知らない欄は断らない）
    expect(checkWord(w, opts).errors.map((e) => e.path)).toEqual(NEWER_VALUES_ERRORS)
    const shown = ok(repairWord(received(w), opts)) as ShownWord & Record<string, unknown>
    expect(shown).toMatchObject({ kind: 'glossary', field: 'space', interest: ['maker', 'sponsor'], layout: 'future' })
    expect(shown.basis.what.by).toBe('wiki')
    expect(shown.view?.stances.map((s) => s.lean)).toEqual(['change', 'neutral'])
    expect(shown.related[0]).toMatchObject({ pronunciation: 'かぶか' })
    // 知らない種類の「いま世界では」の文は出さない
    expect(shown.now).toHaveLength(w.now.length - 1)
    // 一覧に無い社で、読んだ所の無い出典はリンクにならない（ほかの出典はリンク）
    expect(shown.sources.map((s) => s.link === null)).toEqual([false, false, true])
    expect(shown.sources[2]).toMatchObject({ license: 'future-license' })
  })

  it('connectorRejects: コネクタなら断る形の言葉を2つ足す（checkWord は断り、アプリの repairWord は直して出す。受け取った記録は変えない）', () => {
    const m = makeFakeMonth({ ...BASE, extras: ['connectorRejects'] })
    const newest = m.editions.at(-1)!
    const before = plain.editions.at(-1)!
    const { noView, noPaths } = m.scenes.extras!.connectorRejects!
    expect(newest.edition.order).toEqual([...before.edition.order, noView, noPaths])
    expect(newest.topics.slice(0, 5)).toEqual(before.topics)
    const [a, b] = newest.topics.slice(5)
    expect([a.id, b.id, a.rank, b.rank, a.v, b.v]).toEqual([noView, noPaths, 6, 7, 2, 2])
    for (const w of [a, b]) expect(w.id).toBe(topicIdOf(w))
    expect(checkEdition(newest.edition).errors).toEqual([])
    // ほかの作り物の語と重ならない
    const others = new Set(allWords(plain).map((x) => x.termId))
    expect([a.termId, b.termId].filter((t) => others.has(t))).toEqual([])
    // noView: 立場が1つ・無い出典を指す refs・急上昇の語が見出しの語と違う
    expect(checkWord(a, opts).errors.map((e) => [e.path, e.code])).toEqual([
      ['now[0].refs[1]', 'ref'],
      ['view.stances', 'rule'],
      ['trigger.term', 'rule'],
    ])
    const rawA = received(a)
    const jsonA = JSON.stringify(rawA)
    const shownA = ok(repairWord(rawA, opts))
    expect(JSON.stringify(rawA)).toBe(jsonA)
    expect(shownA.view).toBeNull()
    expect(shownA.trigger).toMatchObject({ kind: 'trends', term: null })
    const refsOf = (p: unknown) => (p as { refs: number[] }).refs
    expect(refsOf(a.now[0]).at(-1)).toBe(a.sources.length + 2)
    expect(refsOf(shownA.now[0])).toEqual(refsOf(a.now[0]).slice(0, -1))
    expect(shownA.sources).toHaveLength(a.sources.length)
    // noPaths: 立場3つに、進む先が2つ（進む先だけを出さない）
    expect(checkWord(b, opts).errors.map((e) => [e.path, e.code])).toEqual([['view.paths', 'rule']])
    const rawB = received(b)
    const jsonB = JSON.stringify(rawB)
    const shownB = ok(repairWord(rawB, opts))
    expect(JSON.stringify(rawB)).toBe(jsonB)
    expect(b.view.stances).toHaveLength(3)
    expect(shownB.view).toMatchObject({ stances: b.view.stances, split: b.view.split, paths: null })
  })
})
