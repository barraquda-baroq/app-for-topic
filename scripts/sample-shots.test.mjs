// @vitest-environment node
// 言葉の版の見本で撮る物の一覧（e2e/samples/shots.ts）と作り物（e2e/samples/sampleEditions.ts）が、作り直しの設計の 3.8 の画面・場面・
// 問いの切り抜きをすべて持ち、場面の言葉が見せたい形の作り物で、切り抜きの四角が見せたい所を囲むかを、ブラウザを使わずに確かめる
// （9.2 の W3d。段階2の scripts/sample-shots.test.mjs から）。切り抜きの四角は、セレクタごとに箱を決めた作り物のページで計算する
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CATCH_UP_MIN, catchUpTargetIds } from '../src/domain/catchUp.ts'
import { latestSlotAt } from '../src/domain/jst.ts'
import { repairWord } from '../src/domain/repair.ts'
import { findTermHits, headTermOf, wordTextFields } from '../src/domain/termMarks.ts'
import { destinationOf, netTermsOf } from '../src/domain/wordNet.ts'
import { testIds } from '../src/features/top/testIds.ts'
import { FAKE_OUTLETS } from '../src/test/fixtures/fakeOutlets.ts'
import { SAMPLE_LATE, SAMPLE_NOW, sampleEditions, sampleMonth, sampleScenes } from '../e2e/samples/sampleEditions.ts'
import {
  CROPS,
  DETAIL_SCROLLER,
  SAMPLE_ATTRS,
  SHOTS,
  SIZES,
  TOUCH_SIZES,
  VIEWPORTS,
  clipOf,
  cropAppearancesOf,
  cropName,
  cropOptionsOf,
  fieldSelector,
  pictureNames,
  shotName,
  shotNow,
  shotOf,
  topOf,
  triggerLabelOf,
  unionBox,
} from '../e2e/samples/shots.ts'

const variants = JSON.parse(readFileSync(new URL('../e2e/samples/variants.json', import.meta.url), 'utf8'))
const APPEARANCES = ['white', 'dark', 'deep-dark']

/**
 * セレクタの文字ごとの箱（{ x, y, width, height } の並び）を持つ作り物のページ。page.locator・getByTestId と、その先の locator・getByTestId・
 * and・first を、セレクタの文字をつないだ物にする（getByTestId(x) は [data-testid="x"]）。探したセレクタを asked に残す
 */
function fakePage(boxes, viewport = VIEWPORTS.L) {
  const asked = []
  const loc = (sel) => {
    asked.push(sel)
    return {
      sel,
      locator: (s) => loc(`${sel} ${s}`),
      getByTestId: (id) => loc(`${sel} [data-testid="${id}"]`),
      and: (other) => loc(`${sel}&${other.sel}`),
      first: () => loc(sel),
      count: async () => (boxes[sel] ?? []).length,
      all: async () => (boxes[sel] ?? []).map((b) => ({ boundingBox: async () => b })),
    }
  }
  return {
    asked,
    viewportSize: () => viewport,
    locator: (s) => loc(s),
    getByTestId: (id) => loc(`[data-testid="${id}"]`),
  }
}

const scenes = sampleScenes()
const month = sampleMonth()
const newest = month.editions.at(-1)
const shown = (raw) => {
  const r = repairWord(raw, { outlets: FAKE_OUTLETS })
  if (r.kind !== 'ok') throw new Error('作り物の言葉を写しにできません')
  return r.value
}
const allWords = month.editions.flatMap((e) => e.topics).map(shown)
const wordOf = (id, from = allWords) => {
  const w = from.find((x) => x.id === id)
  if (!w) throw new Error(`作り物の言葉 ${id} がありません`)
  return w
}
/** 詳細に出る本文の中の言葉の印（欄の道・語・行き先。アプリの WordDetail と同じ作り方） */
const marksOf = (word, words = allWords) =>
  findTermHits(wordTextFields(word), netTermsOf(word, words), headTermOf(word)).map((h) => ({
    key: h.key,
    termId: h.termId,
    dest: destinationOf(h.termId, words).kind,
  }))
const detail = (id) => `[data-testid="word-detail"][data-word-id="${id}"]`
/** その id の切り抜き */
const crop = (id) => CROPS.find((c) => c.id === id)

describe('撮る画面（作り直しの設計の 3.8）', () => {
  it('言葉の版の画面と場面を、決めた行き先と大きさで撮る（主な画面は 360px も）', () => {
    const rows = SHOTS.map((s) => [s.id, s.size, s.part ?? null, s.hash])
    expect(rows).toEqual([
      ['top', 'L', null, '/'],
      ['top', 'M', null, '/'],
      ['top', 'S', null, '/'],
      ['top', 'XS', null, '/'],
      ['top-bottom', 'S', null, '/'],
      ['top-read', 'S', null, '/'],
      ['top-read', 'L', null, '/'],
      ['top-long', 'XS', null, '/'],
      ['again-note', 'S', null, '/'],
      ['newer', 'S', null, '/'],
      ['detail-trend', 'L', null, '/'],
      ['detail-trend', 'M', null, '/'],
      ['detail-trend', 'S', 'top', '/'],
      ['detail-trend', 'S', 'now', '/'],
      ['detail-trend', 'S', 'view', '/'],
      ['detail-trend', 'S', 'related', '/'],
      ['detail-trend', 'S', 'origins', '/'],
      ['detail-trend', 'XS', 'top', '/'],
      ['detail-ai', 'S', 'top', '/'],
      ['detail-ai', 'S', 'view', '/'],
      ['detail-notice', 'S', 'top', '/'],
      ['detail-notice', 'S', 'origins', '/'],
      ['detail-staple', 'L', null, '/'],
      ['detail-staple', 'S', 'top', '/'],
      ['detail-staple', 'S', 'view', '/'],
      ['detail-staple', 'S', 'related', '/'],
      ['detail-staple', 'S', 'origins', '/'],
      ['detail-note', 'S', 'now', '/'],
      ['detail-note', 'S', 'view', '/'],
      ['detail-note', 'S', 'related', '/'],
      ['detail-note', 'S', 'origins', '/'],
      ['detail-noview', 'S', null, '/'],
      ['detail-long', 'S', 'top', '/'],
      ['detail-long', 'XS', 'top', '/'],
      ['term-note', 'S', null, '/'],
      ['term-note', 'L', null, '/'],
      ['term-mark', 'S', null, '/'],
      ['net-step', 'S', null, '/'],
      ['net-step', 'L', null, '/'],
      ['clip-dialog', 'S', null, '/'],
      ['clip-dialog', 'S', 'end', '/'],
      ['catch-up', 'S', 'band', '/'],
      ['catch-up', 'S', 'page', '/catch-up'],
      ['catch-up', 'L', 'page', '/catch-up'],
      ['editions', 'S', null, '/editions'],
      ['editions', 'XS', 'long', '/editions'],
      ['editions', 'S', 'receiving', '/editions'],
      ['status-failed', 'S', null, '/'],
      ['status-not-arrived', 'S', null, '/'],
      ['status-waiting', 'S', null, '/'],
      ['status-receiving', 'S', null, '/'],
      ['status-newer', 'S', null, '/'],
      ['empty', 'S', null, '/'],
      ['settings', 'S', 'known', '/'],
      ['settings', 'S', 'claude', '/'],
    ])
    expect(VIEWPORTS).toEqual({
      XS: { width: 360, height: 780 },
      S: { width: 390, height: 844 },
      M: { width: 768, height: 1024 },
      L: { width: 1400, height: 900 },
    })
    expect(SIZES).toEqual(['L', 'M', 'S', 'XS'])
    expect(TOUCH_SIZES).toEqual(['XS', 'S', 'M'])
    // 主な画面（トップ・1位の詳細・上限いっぱいの語・版の一覧）は 360px でも撮る
    for (const id of ['top', 'detail-trend', 'detail-long', 'editions', 'top-long'])
      expect(
        SHOTS.some((s) => s.id === id && s.size === 'XS'),
        id,
      ).toBe(true)
    // 3つの外観で撮る。ファイルの名前は重ならない
    const names = SHOTS.flatMap((s) => APPEARANCES.map((a) => shotName(s, a)))
    expect(names).toHaveLength(SHOTS.length * 3)
    expect(new Set(names).size).toBe(names.length)
  })

  it('追いつきの画面の題は、作れなかった版（11/14 12:00版）が並ばない事を言う（追いつきの画面は版の言葉だけを並べ、作れなかった枠を出さない）', () => {
    for (const s of SHOTS.filter((x) => x.id === 'catch-up' && x.part === 'page')) {
      expect(s.title).toContain('作れなかったので並ばない')
      expect(s.title).not.toContain('作れなかった枠')
    }
  })

  it('時刻: いつもは 14:10、20:00版の場面（作れなかった・まだ届いていない・待っている・新しい形）は 20:40', () => {
    const late = SHOTS.filter((s) => shotNow(s) === SAMPLE_LATE).map((s) => s.id)
    expect(late).toEqual(['status-failed', 'status-not-arrived', 'status-waiting', 'status-newer'])
    expect(SHOTS.filter((s) => shotNow(s) !== SAMPLE_LATE).every((s) => shotNow(s) === SAMPLE_NOW)).toBe(true)
    expect(SAMPLE_NOW).toBe('2026-11-15T14:10:00+09:00')
    expect(latestSlotAt(new Date(SAMPLE_NOW).getTime())).toEqual({ date: '2026-11-15', slot: '12' })
    expect(latestSlotAt(new Date(SAMPLE_LATE).getTime())).toEqual({ date: '2026-11-15', slot: '20' })
  })

  it('作り物は、版なし（empty）のほかはどれも基本の作り物（種 samples・7日分）に場面を足した物。段階2の消えた場面（correctsEmphasis）は使わない', () => {
    for (const s of SHOTS) {
      const editions = s.open?.().editions
      if (s.id === 'empty') {
        expect(editions).toBeNull()
        continue
      }
      const e = editions ?? sampleEditions()
      expect(e, s.id).toMatchObject({ until: '2026-11-15', days: 7, seed: 'samples' })
      expect(e.extras ?? [], s.id).not.toContain('correctsEmphasis')
    }
    const open = (id, part = undefined) => SHOTS.find((s) => s.id === id && s.part === part).open()
    expect(open('status-failed').editions.extras).toEqual(['failsNext'])
    expect(open('status-waiting').editions).toMatchObject({ untilSlot: '20', withholdNewest: 2 })
    expect(open('status-receiving').editions).toMatchObject({ onlyNewest: true, withholdNewest: 5 })
    expect(open('status-newer').editions).toMatchObject({ untilSlot: '20', extras: ['newerEdition'] })
    expect(open('newer').editions.extras).toEqual(['newerTopic'])
    expect(open('top-long').editions.extras).toEqual(['longWordTop'])
    expect(open('detail-noview').editions.extras).toEqual(['connectorRejects'])
    expect(open('editions', 'long').editions.extras).toEqual(['longWordTop'])
    expect(open('editions', 'receiving').editions).toMatchObject({ withholdNewest: 2 })
  })

  it('撮る前に探す部品のクラスは、今の部品にある（名前が替わったら、ここで分かる）', () => {
    const src = new URL('../src/features/', import.meta.url)
    const tsx = readdirSync(src, { recursive: true })
      .map(String)
      .filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))
      .map((f) => readFileSync(new URL(f, src), 'utf8'))
      .join('\n')
    for (const cls of ['word-head', 'word-one-line', 'word-related-term', 'again-open', 'word-interests'])
      expect(tsx, cls).toMatch(new RegExp(`className=[^>]*[\\s"'\`{]${cls}(?![\\w-])`))
    expect(tsx).toMatch(/<h3 className="word-card-head">\s*<button/)
    expect(SAMPLE_ATTRS).toEqual(['data-sample-trigger', 'data-sample-notice', 'data-sample-interest'])
    expect(fieldSelector('now')).toBe('[data-testid="word-field"][data-field="now"]')
  })
})

describe('見本の作り物（場面の言葉が、見せたい形の作り物）', () => {
  it('11/09 12:00〜11/15 12:00 の 12版で、いちばん新しい版は 11/15 12:00版、11/14 12:00 は作れなかった印だけ', () => {
    const ids = month.editions.map((e) => e.edition.id)
    expect(ids).toHaveLength(12)
    expect(ids[0]).toBe('2026-11-09-12')
    expect(ids.at(-1)).toBe('2026-11-15-12')
    expect(scenes.newestEditionId).toBe('2026-11-15-12')
    expect(month.scenes.failedEditionId).toBe('2026-11-14-12')
    expect(month.editionFails.map((f) => f.editionId)).toEqual(['2026-11-14-12'])
    expect([1, 2, 3, 4, 5].map(scenes.rank)).toEqual(newest.edition.order)
  })

  it('1位: きょうの話題の言葉（急上昇の語が見出しと同じ・道しるべ3件・利害の断り maker・前にも・出典つきの文と AI の知識の文・本文の中の箱を開く印）', () => {
    const w = wordOf(scenes.trend)
    expect(w).toMatchObject({ kind: 'trend', interest: ['maker'] })
    expect(w.trigger).toMatchObject({ kind: 'trends', term: w.word })
    expect(w.articles).toHaveLength(3)
    expect(w.prevDate).toBeTruthy()
    expect(new Set(w.now.map((p) => p.t))).toEqual(new Set(['checked', 'ai', 'point']))
    expect(w.related.some((r) => r.termId === scenes.net.notYet.termId)).toBe(true)
    expect(destinationOf(scenes.net.notYet.termId, allWords).kind).toBe('note')
    expect(scenes.knownTermIds).toEqual(w.related.slice(0, 3).map((r) => r.termId))
  })

  it('2位は AI の知識で書いた言葉（欄の印が両方 AI の知識・利害の断り maker と ai・説明の時点）、3位は府省の発表から選んだ人の言葉', () => {
    const ai = wordOf(scenes.aiKnowledge)
    expect(ai).toMatchObject({ kind: 'trend', interest: ['maker', 'ai'], asOf: '2026-11' })
    expect([ai.basis.what.by, ai.basis.why.by]).toEqual(['ai', 'ai'])
    const notice = wordOf(scenes.notice)
    expect(notice.trigger.kind).toBe('notice')
    expect(triggerLabelOf(newest.topics.find((t) => t.id === scenes.notice).trigger)).toMatch(/の発表から$/)
  })

  it('4位: 知っておきたい言葉（立場3つ・訂正2件・説明の時点・前の言葉から）', () => {
    const w = wordOf(scenes.staple)
    expect(w).toMatchObject({ kind: 'staple', asOf: '2026-11' })
    expect(w.view.stances).toHaveLength(3)
    expect(month.scenes.corrections.twice).toBe(scenes.staple)
    expect(month.corrections.filter((c) => c.topicId === scenes.staple)).toHaveLength(2)
    expect(scenes.net.deepen.wordId).toBe(scenes.staple)
    // 作り物の訂正は、どれも見本の時刻より前に足した物（この先の時刻の訂正を出さない）
    expect(month.corrections.every((c) => c.createdAt <= new Date(SAMPLE_NOW).getTime())).toBe(true)
  })

  it('5位: 立場の分かれない言葉（note）・利害の断り ai。「なぜ大事？」に箱を開く印、「いま世界では」に詳細へ進む印、時点のあるつながる言葉', () => {
    const w = wordOf(scenes.note)
    expect(w.view).toMatchObject({ stances: [] })
    expect(w.view.note).toBeTruthy()
    expect(w.interest).toEqual(['ai'])
    const marks = marksOf(w)
    expect(marks.some((m) => m.key === 'why' && m.dest === 'note')).toBe(true)
    expect(marks.some((m) => m.key.startsWith('now.') && m.dest === 'word')).toBe(true)
    expect(w.related.some((r) => r.asOf)).toBe(true)
    // 進む先（net-step）は、5位のつながる言葉から1つ前の版の言葉へ
    expect(scenes.net.toWord.fromWordId).toBe(scenes.note)
    expect(destinationOf(scenes.net.toWord.termId, allWords)).toEqual({ kind: 'word', wordId: scenes.net.toWord.wordId })
  })

  it('既読にする2語は、きょうの話題の言葉と知っておきたい言葉から1語ずつ（どちらの区切りも残る）', () => {
    expect(scenes.readWordIds.map((id) => wordOf(id).kind)).toEqual(['trend', 'staple'])
  })

  it('また話題に: 30日より前に届けた語の行（前の言葉を出せない行）がある', () => {
    const entry = newest.edition.again.find((a) => a.termId === scenes.again.ledgerTermId)
    expect(entry).toBeTruthy()
    expect(entry.wordId).toBeNull()
  })

  it('足した場面: AI の見方が null の言葉（利害の断りは残る）・上限いっぱいの語（順位の頭・40字）', () => {
    const rejects = sampleMonth(sampleEditions({ extras: ['connectorRejects'] }))
    const noView = wordOf(scenes.noView, rejects.editions.at(-1).topics.map(shown))
    expect(noView.view).toBeNull()
    expect(noView.interest.length).toBeGreaterThan(0)
    const long = sampleMonth(sampleEditions({ extras: ['longWordTop'] })).editions.at(-1)
    expect(long.edition.order[0]).toBe(scenes.longTop)
    expect([...long.topics.find((t) => t.id === scenes.longTop).word]).toHaveLength(40)
  })

  it('追いつき: 11/13 12:00版までを見た並びは、見ていない版が2つ（帯が出る）', () => {
    const editionIds = month.editions.map((e) => e.edition.id)
    const now = new Date(SAMPLE_NOW).getTime()
    const targets = catchUpTargetIds({
      now,
      editionIds,
      seen: { [scenes.catchUpSeen]: { seen: true } },
      shownId: scenes.newestEditionId,
    })
    expect(targets).toEqual(['2026-11-14-20', '2026-11-13-20'])
    expect(targets.length).toBeGreaterThanOrEqual(CATCH_UP_MIN)
  })

  it('■2 の C の見本だけの言葉: 急上昇・府省の発表・定番の3つの種類（知らない種類は出さない）', () => {
    expect(triggerLabelOf({ kind: 'trends' })).toBe('急上昇の語から')
    expect(triggerLabelOf({ kind: 'notice', outlet: '〇〇省' })).toBe('〇〇省の発表から')
    expect(triggerLabelOf({ kind: 'staple', via: 'deepen' })).toBe('定番（前の言葉のつながりから）')
    expect(triggerLabelOf({ kind: 'staple', via: 'basic' })).toBe('定番（発表に出てくる基本の言葉）')
    expect(triggerLabelOf({ kind: 'staple', via: 'field' })).toBe('定番（分野の巡りから）')
    expect(triggerLabelOf({ kind: 'later' })).toBeNull()
    expect(triggerLabelOf(null)).toBeNull()
  })
})

describe('問いごとの切り抜き', () => {
  /** 撮る切り抜きの名前（案 × 外観。その外観を変えない案は撮らない） */
  const cropNames = () =>
    CROPS.flatMap((c) =>
      cropAppearancesOf(c, variants).flatMap((a) => cropOptionsOf(c, variants, a).map((o) => cropName(c, o.letter, a))),
    )

  it('どの切り抜きにも撮る画面があり、問いは variants.json にあり、撮る案の字と外観はその問いの物', () => {
    const byQuestion = {}
    for (const c of CROPS) {
      expect(() => shotOf(c), c.id).not.toThrow()
      const q = variants.questions[String(c.question)]
      expect(q, `■${c.question}`).toBeTruthy()
      for (const l of c.letters ?? [])
        expect(
          q.options.map((o) => o.letter),
          c.id,
        ).toContain(l)
      for (const a of c.appearances ?? []) expect(q.appearances, c.id).toContain(a)
      byQuestion[c.question] = [...(byQuestion[c.question] ?? []), c.id]
    }
    expect(byQuestion).toEqual({
      1: ['sections'],
      2: ['cards'],
      4: ['layout'],
      5: ['basis', 'now', 'view'],
      6: ['interest-head', 'interest-view'],
      7: ['term-box', 'term-word'],
      9: ['origins'],
      10: ['asof-head', 'asof-head-pc', 'asof-related'],
      11: ['known-related'],
      13: ['catch-up'],
      14: ['editions'],
      15: ['claude'],
    })
    // 案のある問いには、どれも切り抜きがある
    expect(Object.keys(variants.questions).map(Number)).toEqual(Object.keys(byQuestion).map(Number))
  })

  it('撮る切り抜きの数と、名前が重ならないこと。画面の一覧（3外観）＋切り抜き＋見本のページが1回の公開（255 ファイル）に収まる', () => {
    const names = cropNames()
    // ■1 2・■2 3・■4 3・■5 3か所 × 3案 × 3外観・■6 3 + 2・■7（箱 A・C と進む印 A・B）× 3外観・■9 3・■10 2 + 2 + 2・■11 2・■13 3・
    // ■14 2・■15 2
    expect(names).toHaveLength(2 + 3 + 3 + 27 + 5 + 12 + 3 + 6 + 2 + 3 + 2 + 2)
    expect(new Set(names).size).toBe(names.length)
    expect(names).toContain('q5-view-C-deep-dark')
    expect(names).toContain('q7-term-word-B-dark')
    expect(names).toContain('q10-asof-head-pc-B-white')
    expect(names).not.toContain('q6-interest-view-B-white')
    // ■7 の B（詳細へ進む印だけを替える）は、箱を開く印だけが写る term-box では撮らない（A と同じ絵になるので）
    for (const a of APPEARANCES) expect(names).not.toContain(`q7-term-box-B-${a}`)
    expect(SHOTS.length * 3 + names.length + 1).toBeLessThanOrEqual(255)
    // 撮る側が expected.json に書く名前のすべて（見本のページは、これに無い前の控えを出さない）
    const all = pictureNames(variants)
    expect(all).toEqual([...SHOTS.flatMap((s) => APPEARANCES.map((a) => shotName(s, a))), ...names])
    expect(new Set(all).size).toBe(all.length)
  })

  it('見せたい所が撮る画面より長い切り抜き（■2・■9・■13・■14・■15）は、その切り抜きだけ画面を縦に大きくして撮る（幅は撮る画面のまま）', () => {
    const tall = CROPS.filter((c) => c.viewport).map((c) => c.id)
    expect(tall).toEqual(['cards', 'origins', 'catch-up', 'editions', 'claude'])
    for (const c of CROPS.filter((c) => c.viewport)) {
      expect(c.viewport.width, c.id).toBe(VIEWPORTS[c.shot.size].width)
      expect(c.viewport.height, c.id).toBeGreaterThan(VIEWPORTS[c.shot.size].height)
    }
    // ■11 は B で行が短くなるので、案ごとに欄の箱で切る（固めた四角だと、次の欄が写る）
    expect(crop('known-related').fixedArea).toBeFalsy()
  })
})

describe('切り抜きの四角', () => {
  it('unionBox: 見えている箱を合わせ、pad だけ広げて画面の中に収める（見えない箱は飛ばし、無ければ止める）。画面の外へはみ出した要素があれば cut', async () => {
    const page = fakePage({
      a: [{ x: 10, y: 20, width: 100, height: 50 }],
      b: [
        { x: 300, y: 5, width: 0, height: 0 },
        { x: 1350, y: 800, width: 100, height: 200 },
      ],
    })
    const box = await unionBox(page, [page.locator('a'), page.locator('b')], 8)
    expect(box).toEqual({ x: 2, y: 12, width: 1398, height: 888, cut: '画面の端' })
    // 余白だけが画面の外へ出るのは、切れたとしない
    expect(await unionBox(page, [page.locator('a')], 30)).toEqual({ x: 0, y: 0, width: 140, height: 100 })
    await expect(unionBox(page, [page.locator('none')])).rejects.toThrow()
    // 上から決めた高さだけの切り抜きは、わざと下を切るので cut を外し、partial（撮る前に下の端を字の行の間へ上げる）を付ける
    expect(topOf({ x: 0, y: 700, width: 390, height: 900, cut: '画面の端' }, 460, VIEWPORTS.S)).toEqual({
      x: 0,
      y: 700,
      width: 390,
      height: 144,
      partial: true,
    })
    // 撮る時の clip は四角だけ
    expect(clipOf({ x: 1, y: 2, width: 3, height: 4, cut: 'x', partial: true })).toEqual({ x: 1, y: 2, width: 3, height: 4 })
  })

  it('■1・■2: 種類の区切りを合わせた所。■4: PC の画面の全部', async () => {
    const page = fakePage(
      {
        '[data-testid="word-section"]': [
          { x: 16, y: 80, width: 358, height: 300 },
          { x: 16, y: 412, width: 358, height: 200 },
        ],
      },
      VIEWPORTS.S,
    )
    expect(await crop('sections').area(page)).toEqual({ x: 8, y: 72, width: 374, height: 548 })
    expect(await crop('cards').area(page)).toEqual({ x: 8, y: 72, width: 374, height: 548 })
    expect(crop('cards').prepare).toBeTypeOf('function')
    expect(await crop('layout').area(fakePage({}))).toEqual({ x: 0, y: 0, width: 1400, height: 900 })
  })

  it('■5: 欄の箱（いま世界では は欄の全部、AI の見方は上の 560px、欄の印は詳細の上の 460px）', async () => {
    const trend = detail(scenes.trend)
    const page = fakePage(
      {
        [`${trend} ${fieldSelector('now')}`]: [{ x: 16, y: 100, width: 358, height: 400 }],
        [`${trend} ${fieldSelector('view')}`]: [{ x: 16, y: 60, width: 358, height: 1400 }],
        [detail(scenes.aiKnowledge)]: [{ x: 0, y: 60, width: 390, height: 3000 }],
      },
      VIEWPORTS.S,
    )
    expect(await crop('now').area(page)).toEqual({ x: 8, y: 92, width: 374, height: 416 })
    expect(await crop('view').area(page)).toEqual({ x: 8, y: 52, width: 374, height: 560, partial: true })
    expect(await crop('basis').area(page)).toEqual({ x: 0, y: 52, width: 390, height: 460, partial: true })
  })

  it('■6: 見出しと一言で（案ごとに差し込んだ後に決める）と、AI の見方の頭（差し込む前に1回だけ決める）', async () => {
    const trend = detail(scenes.trend)
    const page = fakePage(
      {
        [`${trend} .word-head`]: [{ x: 16, y: 120, width: 358, height: 80 }],
        [`${trend} .word-one-line`]: [{ x: 16, y: 210, width: 358, height: 48 }],
        [`${trend} ${fieldSelector('view')}`]: [{ x: 16, y: 60, width: 358, height: 1400 }],
      },
      VIEWPORTS.S,
    )
    expect(crop('interest-head').fixedArea).toBeFalsy()
    expect(crop('interest-head').prepare).toBeTypeOf('function')
    expect(await crop('interest-head').area(page)).toEqual({ x: 8, y: 112, width: 374, height: 154 })
    expect(crop('interest-view').fixedArea).toBe(true)
    expect(await crop('interest-view').area(page)).toEqual({ x: 8, y: 52, width: 374, height: 360, partial: true })
  })

  it('■7・■9・■10・■11: その言葉のその欄（箱を開いた「なぜ大事？」・いま世界では・出どころ・見出し・つながる言葉）', async () => {
    const box = { x: 16, y: 100, width: 358, height: 300 }
    const want = { x: 8, y: 92, width: 374, height: 316 }
    const cases = [
      ['term-word', `${detail(scenes.note)} ${fieldSelector('now')}`],
      ['origins', `${detail(scenes.trend)} ${fieldSelector('origins')}`],
      ['asof-related', `${detail(scenes.note)} ${fieldSelector('related')}`],
      ['known-related', `${detail(scenes.trend)} ${fieldSelector('related')}`],
    ]
    for (const [id, sel] of cases) {
      const page = fakePage({ [sel]: [box] }, VIEWPORTS.S)
      expect(await crop(id).area(page), id).toEqual(want)
      expect(page.asked, id).toContain(sel)
    }
    const head = fakePage({ [`${detail(scenes.staple)} .word-head`]: [box] }, VIEWPORTS.S)
    expect(await crop('asof-head').area(head)).toEqual(want)
    // PC の右のパネルの見出し（読みの長い語でも時点が見出しの横に入る幅）
    expect(crop('asof-head-pc').shot).toEqual({ id: 'detail-staple', size: 'L' })
    const pc = fakePage({ [`${detail(scenes.staple)} .word-head`]: [{ x: 820, y: 260, width: 560, height: 40 }] })
    expect(await crop('asof-head-pc').area(pc)).toEqual({ x: 812, y: 252, width: 576, height: 56 })
  })

  it('■7 の箱: 押した印の上（行の高さが読めない作り物のページでは 8px 上。欄の上の端より上には出ない）から、開いた箱の下の端まで（欄の幅）', async () => {
    const why = `${detail(scenes.note)} ${fieldSelector('why')}`
    const page = fakePage(
      {
        [why]: [{ x: 16, y: 100, width: 358, height: 600 }],
        [`${why} [data-testid="term-mark"][aria-expanded="true"]`]: [{ x: 120, y: 400, width: 60, height: 24 }],
        [`${why} [data-testid="term-note"]`]: [{ x: 16, y: 430, width: 358, height: 200 }],
      },
      VIEWPORTS.S,
    )
    expect(await crop('term-box').area(page)).toEqual({ x: 8, y: 392, width: 374, height: 246 })
    // 印が欄の頭の近くなら、欄の上の端（pad 8）から
    const near = fakePage(
      {
        [why]: [{ x: 16, y: 100, width: 358, height: 600 }],
        [`${why} [data-testid="term-mark"][aria-expanded="true"]`]: [{ x: 120, y: 96, width: 60, height: 24 }],
        [`${why} [data-testid="term-note"]`]: [{ x: 16, y: 180, width: 358, height: 200 }],
      },
      VIEWPORTS.S,
    )
    expect(await crop('term-box').area(near)).toEqual({ x: 8, y: 92, width: 374, height: 296 })
  })

  it('シート・パネルの中の欄は、シート・パネルの中のスクロールする所（シートの下の［クリップ］の帯の上）に収め、欄がその外へはみ出したら cut', async () => {
    const sel = `${detail(scenes.trend)} ${fieldSelector('origins')}`
    const page = fakePage(
      {
        [sel]: [{ x: 16, y: 100, width: 358, height: 600 }],
        [DETAIL_SCROLLER]: [{ x: 0, y: 140, width: 390, height: 620 }],
      },
      VIEWPORTS.S,
    )
    expect(await crop('origins').area(page)).toEqual({
      x: 8,
      y: 140,
      width: 374,
      height: 568,
      cut: 'シート・パネルの見えている所の端',
    })
    // 欄の全部が見えている所に入れば、余白がはみ出すだけでは cut にしない
    const inside = fakePage(
      {
        [sel]: [{ x: 16, y: 144, width: 358, height: 610 }],
        [DETAIL_SCROLLER]: [{ x: 0, y: 140, width: 390, height: 620 }],
      },
      VIEWPORTS.S,
    )
    expect(await crop('origins').area(inside)).toEqual({ x: 8, y: 140, width: 374, height: 620 })
    // 上から決めた高さだけの切り抜き（AI の見方の上）は、下がシートの帯にかかっても cut にしない
    const view = fakePage(
      {
        [`${detail(scenes.trend)} ${fieldSelector('view')}`]: [{ x: 16, y: 400, width: 358, height: 1400 }],
        [DETAIL_SCROLLER]: [{ x: 0, y: 140, width: 390, height: 620 }],
      },
      VIEWPORTS.S,
    )
    expect(await crop('view').area(view)).toEqual({ x: 8, y: 392, width: 374, height: 368, partial: true })
    expect(DETAIL_SCROLLER).toBe('.modal.topic-sheet .modal-body, .topic-panel-body')
  })

  it('■13・■14・■15: 追いつきの画面・版の一覧の行・「Claude との連携」の区切り（画面の中に収め、画面より長ければ cut）', async () => {
    const tall = { x: 16, y: 60, width: 358, height: 2000 }
    for (const [id, sel] of [
      ['catch-up', `[data-testid="${testIds.catchUpPage}"]`],
      ['editions', `[data-testid="${testIds.editionsRow}"]`],
      ['claude', '[data-testid="claude-settings"]'],
    ]) {
      const page = fakePage({ [sel]: [tall] }, VIEWPORTS.S)
      expect(await crop(id).area(page), id).toEqual({ x: 8, y: 52, width: 374, height: 792, cut: '画面の端' })
      // 縦に大きくした画面（切り抜きの viewport）に入る長さなら、切らずに全部
      const vp = crop(id).viewport ?? VIEWPORTS[crop(id).shot.size]
      const fits = fakePage({ [sel]: [{ x: 16, y: 60, width: vp.width - 32, height: vp.height - 100 }] }, vp)
      expect(await crop(id).area(fits), id).toEqual({ x: 8, y: 52, width: vp.width - 16, height: vp.height - 100 + 16 })
    }
  })
})
