// 追いつき（#/catch-up。docs/SPEC.md の 9. の「追いつき」。■8 の A。設計: 段階2の 1.8・1.9・作り直しの設計の 3.5）: 付いていく版を開き、
// 出せるようになった所で追いつく版を1回だけ決める（画面の間は変えない）。追いつく版の言葉を「ことば — 一言で」の行だけで、版ごとの小見出しの
// 下に並べ、並べた後に追いつく版を全部見たにする。既読は淡く（沈めない）・訂正あり。読み・印・並べた語の数は出さない（数で急かさない）。
// 0語なら「追いつく版はありません」。行のどこを押しても語のボタンと同じで、列が無いので L でも side は null（真ん中の小さな画面）。
// 追いつく版の決め方（catchUpTargetIds）と並べ方（catchUpItems）は src/domain/catchUp.test.ts、版を読む口（loadCatchUp）は
// src/store/appStore.test.ts で確かめる。作り物の版の言葉はすべて作り物
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { catchUpItems } from '../../domain/catchUp'
import {
  repairCorrection,
  repairEdition,
  repairWord,
  type ShownCorrection,
  type ShownEdition,
  type ShownReadMark,
  type ShownWord,
} from '../../domain/repair'
import {
  loadCatchUp,
  markSeen,
  openEdition,
  resetStoreForTests,
  useApp,
  type AppState,
  type CatchUpEntry,
  type EditionView,
} from '../../store/appStore'
import { makeFakeMonth, type FakeEdition } from '../../test/fixtures/fakeEditions'
import { FAKE_OUTLETS } from '../../test/fixtures/fakeOutlets'
import { setTestWidth, TEST_WIDTHS } from '../../test/width'
import { CATCH_UP_TEXTS, editionNameOfId } from '../top/texts'
import { resetSheetsForTests, sheetOf } from '../topic/sheets'
import { CatchUpPage, catchUpGroups, LOADING_TEXT } from './CatchUpPage'

// ストアの読む口・書く口だけを差し替える（追いつく版を決める catchUpTargets は本物。版の一覧と既読だけで決める純粋な物）
vi.mock('../../store/appStore', async (importOriginal) => {
  const m = await importOriginal<typeof import('../../store/appStore')>()
  return {
    ...m,
    openEdition: vi.fn(async () => {}),
    loadCatchUp: vi.fn(async () => [] as CatchUpEntry[]),
    markSeen: vi.fn(() => ({ ok: true, changed: true })),
  }
})

/** 2026-11-15（日）14:10 日本時間（いちばん新しい枠は 12:00） */
const T_1410 = Date.parse('2026-11-15T14:10:00+09:00')

// 11/13 12:00・11/13 20:00・11/14 20:00・11/15 12:00 の4つの版（11/14 12:00 は作れなかった）。どの版も5語
const MONTH = makeFakeMonth({ until: '2026-11-15', untilSlot: '12', days: 3, seed: 'catch-up-page' })
const NEWEST = MONTH.editions[MONTH.editions.length - 1]
const PREV = MONTH.editions[MONTH.editions.length - 2]

function ok<T>(r: { kind: string; value?: T }): T {
  if (r.kind !== 'ok') throw new Error('作り物の記録を写しにできません')
  return r.value as T
}

const editionOf = (fe: FakeEdition): ShownEdition => ok<ShownEdition>(repairEdition(fe.edition))
const wordsOf = (fe: FakeEdition): ShownWord[] => fe.topics.map((t) => ok<ShownWord>(repairWord(t, { outlets: FAKE_OUTLETS })))
const EDITIONS = MONTH.editions.map(editionOf)
const CORRECTIONS = MONTH.corrections.map((c) => ok<ShownCorrection>(repairCorrection(c)))
const byId = new Map(MONTH.editions.map((fe) => [fe.edition.id, fe]))

function readyView(fe: FakeEdition): EditionView {
  const edition = editionOf(fe)
  return {
    kind: 'ready',
    editionId: edition.id,
    edition,
    words: wordsOf(fe),
    newerWords: [],
    missing: [],
    corrections: {},
    again: [],
  }
}

/** ストアの loadCatchUp と同じ並べ方の写し（作り物の版から。今の版は NEWEST） */
function entriesFor(ids: readonly string[]): CatchUpEntry[] {
  const eds = ids.map((id) => byId.get(id)!)
  const items = catchUpItems(
    eds.map((fe) => ({ editionId: fe.edition.id, order: fe.edition.order, words: wordsOf(fe) })),
    { editionId: NEWEST.edition.id, words: wordsOf(NEWEST) },
  )
  return items.map((it) => ({
    word: it.word,
    edition: editionOf(byId.get(it.editionId)!),
    corrections: CORRECTIONS.filter((c) => c.topicId === it.word.id),
  }))
}

function seenMark(editionId: string, topicIds: string[] = [], seen = true): ShownReadMark {
  return { id: editionId, v: 1, createdAt: 1, updatedAt: 1, by: 'user', ai: null, editionId, topicIds, seen } as ShownReadMark
}

function setStore(patch: Partial<AppState> = {}) {
  act(() =>
    useApp.setState({
      status: 'ready',
      user: { knownTerms: {}, reads: { '2026-11-13-12': seenMark('2026-11-13-12') } },
      editions: EDITIONS,
      newerEditions: [],
      editionFails: [],
      opened: { follow: true, view: readyView(NEWEST), waiting: null },
      ...patch,
    }),
  )
}

function renderPage() {
  const router = createMemoryRouter(
    [
      { path: '/catch-up', element: <CatchUpPage /> },
      { path: '/', element: <p>トップの画面</p> },
    ],
    { initialEntries: ['/catch-up'] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const page = () => screen.getByTestId('catch-up-page')
const rowIds = () => screen.queryAllByTestId('catch-up-row').map((c) => c.getAttribute('data-word-id'))
const rowOf = (wordId: string) => screen.getAllByTestId('catch-up-row').find((c) => c.getAttribute('data-word-id') === wordId)!

/** 最後に見たのが 11/13 12:00版の時の追いつく版（新しい順） */
const TARGETS = ['2026-11-14-20', '2026-11-13-20']

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T_1410)
  setTestWidth(TEST_WIDTHS.S)
  vi.mocked(openEdition).mockReset()
  vi.mocked(openEdition).mockImplementation(async () => {})
  vi.mocked(markSeen).mockClear()
  vi.mocked(loadCatchUp).mockReset()
  vi.mocked(loadCatchUp).mockImplementation(async (ids) => entriesFor(ids))
})

afterEach(() => {
  cleanup()
  resetStoreForTests()
  resetSheetsForTests()
  vi.useRealTimers()
})

describe('追いつく版を決める', () => {
  it('最後に見た版より後の版を決め、その言葉を並べる。並べた後に、追いつく版を全部見たにする', async () => {
    setStore()
    let resolve: () => void = () => {}
    vi.mocked(loadCatchUp).mockImplementation((ids) => new Promise<CatchUpEntry[]>((r) => (resolve = () => r(entriesFor(ids)))))
    renderPage()
    await waitFor(() => expect(loadCatchUp).toHaveBeenCalledTimes(1))
    expect(vi.mocked(loadCatchUp).mock.calls[0][0]).toEqual(TARGETS)
    expect(page().getAttribute('data-edition-ids')).toBe(TARGETS.join(' '))
    // 読み終えるまでは見たにしない
    expect(page().getAttribute('aria-busy')).toBe('true')
    expect(screen.getByText(LOADING_TEXT)).toBeTruthy()
    expect(markSeen).not.toHaveBeenCalled()
    await act(async () => resolve())
    const expected = entriesFor(TARGETS)
    // 2つの版の5語から、今の版にもある語を外した物（同じ語は新しい版の1つ）
    expect(expected.length).toBeGreaterThanOrEqual(5)
    expect(expected.length).toBeLessThanOrEqual(10)
    expect(rowIds()).toEqual(expected.map((e) => e.word.id))
    expect(vi.mocked(markSeen).mock.calls.map((c) => c[0])).toEqual(TARGETS)
    expect(page().getAttribute('aria-busy')).toBeNull()
    expect(screen.getByText(CATCH_UP_TEXTS.note)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('追いつき')
    expect(document.title).toBe('追いつき — Topic Studio')
    // 付いていく版を開く（もう付いていく版を出していても呼ぶ。読み直すだけ）
    expect(vi.mocked(openEdition).mock.calls.every((c) => c[0] === null)).toBe(true)
  })

  it('開いた時に1回だけ決める（見たにした後・ほかの端末の既読が届いた後も、並べた物を変えない）', async () => {
    setStore()
    renderPage()
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0))
    const before = rowIds()
    act(() =>
      useApp.setState({
        user: { knownTerms: {}, reads: Object.fromEntries(TARGETS.map((id) => [id, seenMark(id)])) },
      }),
    )
    act(() => useApp.setState({ opened: { follow: true, view: readyView(NEWEST), waiting: null } }))
    expect(loadCatchUp).toHaveBeenCalledTimes(1)
    expect(rowIds()).toEqual(before)
    expect(page().getAttribute('data-edition-ids')).toBe(TARGETS.join(' '))
  })

  it('前の版を開いていた時は付いていく版を開き、付いていく版が出せるようになってから決める', async () => {
    // openEdition(null) は、付いていく版を読み終えてから終わる（読み終えた時には opened.follow が true）
    let resolve: () => void = () => {}
    vi.mocked(openEdition).mockImplementation(() => new Promise<void>((r) => (resolve = r)))
    setStore({ opened: { follow: false, view: readyView(PREV), waiting: null } })
    renderPage()
    await waitFor(() => expect(openEdition).toHaveBeenCalledWith(null))
    expect(loadCatchUp).not.toHaveBeenCalled()
    expect(page().getAttribute('aria-busy')).toBe('true')
    expect(page().hasAttribute('data-edition-ids')).toBe(false)
    expect(screen.queryByText('追いつく版はありません')).toBeNull()
    setStore()
    await act(async () => resolve())
    await waitFor(() => expect(loadCatchUp).toHaveBeenCalledTimes(1))
    expect(vi.mocked(loadCatchUp).mock.calls[0][0]).toEqual(TARGETS)
  })

  it('端末の中を読み終えるまでは「読み込み中…」。読み終えたら、もう一度付いていく版を開いて待つ', async () => {
    setStore({ status: 'loading', opened: { follow: true, view: null, waiting: null } })
    renderPage()
    expect(screen.getByText(LOADING_TEXT)).toBeTruthy()
    expect(openEdition).toHaveBeenCalledTimes(1)
    let resolve: () => void = () => {}
    vi.mocked(openEdition).mockImplementation(() => new Promise<void>((r) => (resolve = r)))
    act(() => useApp.setState({ status: 'ready' }))
    await waitFor(() => expect(openEdition).toHaveBeenCalledTimes(2))
    // 付いていく版を読み終えるまでは、出せる版が無くても「追いつく版はありません」を出さない
    expect(screen.queryByText('追いつく版はありません')).toBeNull()
    await act(async () => resolve())
    expect(screen.getByText('追いつく版はありません')).toBeTruthy()
    expect(page().getAttribute('aria-busy')).toBeNull()
  })

  it('出せる版が無い時は「追いつく版はありません」（まだ決めない）。後から版が出せるようになった所で決める', async () => {
    setStore({ opened: { follow: true, view: null, waiting: '2026-11-15-12' } })
    renderPage()
    expect(await screen.findByText('追いつく版はありません')).toBeTruthy()
    expect(page().hasAttribute('data-edition-ids')).toBe(false)
    expect(loadCatchUp).not.toHaveBeenCalled()
    expect(markSeen).not.toHaveBeenCalled()
    setStore()
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0))
    expect(page().getAttribute('data-edition-ids')).toBe(TARGETS.join(' '))
    expect(screen.queryByText('追いつく版はありません')).toBeNull()
  })

  it('追いつく版が無ければ「追いつく版はありません」で、見たにしない（最後に見た版の後は今の版だけ）', async () => {
    setStore({ user: { knownTerms: {}, reads: { '2026-11-14-20': seenMark('2026-11-14-20') } } })
    renderPage()
    expect(await screen.findByText('追いつく版はありません')).toBeTruthy()
    expect(page().getAttribute('data-edition-ids')).toBe('')
    expect(markSeen).not.toHaveBeenCalled()
    expect(screen.queryByText(CATCH_UP_TEXTS.note)).toBeNull()
  })

  it('30日の内に見た版が無い（初めて使う）時も「追いつく版はありません」', async () => {
    setStore({ user: { knownTerms: {}, reads: {} } })
    renderPage()
    expect(await screen.findByText('追いつく版はありません')).toBeTruthy()
    expect(page().getAttribute('data-edition-ids')).toBe('')
  })

  it('言葉を読めなかった時は「追いつく版はありません」で、見たにしない', async () => {
    setStore()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(loadCatchUp).mockImplementation(async () => {
      throw new Error('読めない')
    })
    renderPage()
    expect(await screen.findByText('追いつく版はありません')).toBeTruthy()
    expect(markSeen).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('行（「ことば — 一言で」だけ）', () => {
  it('版ごとの小見出し（新しい版から）の下に、順位の順の行。行は「ことば — 一言で」だけで、読み・印・数は出さない', async () => {
    setStore()
    renderPage()
    const expected = entriesFor(TARGETS)
    await waitFor(() => expect(rowIds()).toHaveLength(expected.length))
    const groups = screen.getAllByTestId('catch-up-edition')
    const groupIds = groups.map((g) => g.getAttribute('data-edition-id'))
    expect(groupIds).toEqual([...new Set(expected.map((e) => e.edition.id))])
    expect(groupIds[0]).toBe(TARGETS[0])
    for (const g of groups) {
      const id = g.getAttribute('data-edition-id')!
      // 小見出しは版の名前（h2。区切りの名前にもなる）
      const head = within(g).getByRole('heading', { level: 2 })
      expect(head.textContent).toBe(editionNameOfId(id))
      expect(screen.getByRole('region', { name: editionNameOfId(id)! })).toBe(g)
      const inGroup = expected.filter((e) => e.edition.id === id)
      const rows = within(g).getAllByTestId('catch-up-row')
      expect(rows.map((r) => r.getAttribute('data-word-id'))).toEqual(inGroup.map((e) => e.word.id))
      rows.forEach((r, i) => {
        const { word, corrections } = inGroup[i]
        // 「訂正あり」の前後は読み上げだけの括弧（一言で と「訂正あり」が、つながって1つに読まれないように）
        const tail = corrections.length ? '（訂正あり）' : ''
        expect(r.textContent).toBe(`${word.word} — ${word.oneLine}${tail}`)
        // 読み（読み仮名）・拾ったきっかけ・印（前にも・発表から）は出さない
        if (word.reading) expect(r.textContent).not.toContain(word.reading)
        expect(r.textContent).not.toContain('前にも')
        expect(r.textContent).not.toContain('の発表から')
        expect(within(r).getByRole('button').textContent).toBe(word.word)
      })
    }
    // 並べた語の数・たまった数は出さない（数で急かさない。行の外の数字は版の名前の中だけ）
    const outside = page().cloneNode(true) as HTMLElement
    for (const r of outside.querySelectorAll('[data-testid="catch-up-row"]')) r.remove()
    let rest = outside.textContent ?? ''
    for (const id of groupIds) rest = rest.replace(editionNameOfId(id!)!, '')
    expect(rest).not.toMatch(/[0-9０-９]/)
    expect(page().textContent).not.toMatch(/[0-9０-９]+語/)
    // トップのカード（word-card）は使わない
    expect(screen.queryAllByTestId('word-card')).toHaveLength(0)
  })

  it('既読は淡く（沈めない）。訂正のある言葉は「訂正あり」。詳細を開いて読むと、その場で淡くなる', async () => {
    const entries = entriesFor(TARGETS)
    const [first, second] = entries
    const corrected = entries.find((e) => e.corrections.length > 0)
    // 作り物の版の訂正（2つ目に新しい版の3位）は、追いつく版の中にある
    expect(corrected).toBeTruthy()
    setStore({
      user: {
        knownTerms: {},
        reads: {
          '2026-11-13-12': seenMark('2026-11-13-12'),
          [first.word.editionId]: seenMark(first.word.editionId, [first.word.id], false),
        },
      },
    })
    renderPage()
    await waitFor(() => expect(rowIds()).toHaveLength(entries.length))
    expect(rowIds()[0]).toBe(first.word.id)
    expect(rowOf(first.word.id).getAttribute('data-read')).toBe('true')
    expect(rowOf(first.word.id).className).toBe('catch-up-row is-read')
    expect(rowOf(second.word.id).getAttribute('data-read')).toBeNull()
    expect(rowOf(second.word.id).className).toBe('catch-up-row')
    expect(rowOf(corrected!.word.id).getAttribute('data-correction')).toBe('true')
    expect(within(rowOf(corrected!.word.id)).getByText('訂正あり')).toBeTruthy()
    // 読み上げだけの括弧で前後を分ける（見た目は変えない）
    const mark = rowOf(corrected!.word.id).querySelector('.catch-up-corrected')!
    expect([mark.previousElementSibling, mark.nextElementSibling].map((e) => [e?.className, e?.textContent])).toEqual([
      ['visually-hidden', '（'],
      ['visually-hidden', '）'],
    ])
    for (const e of entries.filter((x) => x.corrections.length === 0)) {
      expect(rowOf(e.word.id).getAttribute('data-correction')).toBeNull()
      expect(within(rowOf(e.word.id)).queryByText('訂正あり')).toBeNull()
      expect(rowOf(e.word.id).querySelector('.visually-hidden')).toBeNull()
    }
    act(() =>
      useApp.setState({
        user: {
          knownTerms: {},
          reads: {
            ...useApp.getState().user.reads,
            [second.word.editionId]: seenMark(second.word.editionId, [second.word.id]),
          },
        },
      }),
    )
    expect(rowOf(second.word.id).getAttribute('data-read')).toBe('true')
    expect(rowIds()[1]).toBe(second.word.id)
  })

  it('一言で が空の言葉は ことば だけ（区切りの「 — 」も書かない）。「訂正あり」は読み上げの括弧で ことば と分ける', async () => {
    const entries = entriesFor(TARGETS)
    const plain = entries.find((e) => e.corrections.length === 0)!
    const corrected = entries.find((e) => e.corrections.length > 0)!
    const blank = (e: CatchUpEntry): CatchUpEntry => ({ ...e, word: { ...e.word, oneLine: '' } })
    vi.mocked(loadCatchUp).mockImplementation(async () => entries.map((e) => (e === plain || e === corrected ? blank(e) : e)))
    setStore()
    renderPage()
    await waitFor(() => expect(rowIds()).toHaveLength(entries.length))
    expect(rowOf(plain.word.id).textContent).toBe(plain.word.word)
    // 「〇〇税訂正あり」と1つながりに読まれない
    expect(rowOf(corrected.word.id).textContent).toBe(`${corrected.word.word}（訂正あり）`)
  })

  it.each(Object.entries(TEST_WIDTHS))(
    '%s: 語のボタンを押すと、今の行き先のまま詳細の印を積む（列が無いので side は null）',
    async (_w, width) => {
      setTestWidth(width)
      setStore()
      const router = renderPage()
      await waitFor(() => expect(rowIds().length).toBeGreaterThan(0))
      const id = rowIds()[2]!
      fireEvent.click(within(rowOf(id)).getByRole('button'))
      expect(router.state.location.pathname).toBe('/catch-up')
      expect(sheetOf(router.state.location.state)).toEqual({ kind: 'topic', id, side: null })
    },
  )

  it('行のどこ（一言で の字）を押しても同じ詳細を開き、開く前に語のボタンへフォーカスを移す（閉じた時にそこへ戻すため）', async () => {
    setStore()
    const router = renderPage()
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0))
    const id = rowIds()[1]!
    const row = rowOf(id)
    fireEvent.click(row.querySelector('.catch-up-text')!)
    expect(sheetOf(router.state.location.state)).toEqual({ kind: 'topic', id, side: null })
    expect(document.activeElement).toBe(within(row).getByRole('button'))
  })

  it('字を選んでいる時に行を押しても開かない（読む人が字を写せるように）', async () => {
    setStore()
    const router = renderPage()
    await waitFor(() => expect(rowIds().length).toBeGreaterThan(0))
    const row = rowOf(rowIds()[0]!)
    const getSelection = vi.spyOn(window, 'getSelection').mockReturnValue({ toString: () => '選んだ字' } as Selection)
    fireEvent.click(row.querySelector('.catch-up-text')!)
    expect(sheetOf(router.state.location.state)).toBeNull()
    getSelection.mockRestore()
  })
})

describe('catchUpGroups（版ごとの区切り）', () => {
  it('並びを変えずに、続く同じ版の言葉をまとめる', () => {
    const entries = entriesFor(TARGETS)
    const groups = catchUpGroups(entries)
    expect(groups.flatMap((g) => g.entries)).toEqual(entries)
    expect(groups.map((g) => g.editionId)).toEqual([...new Set(entries.map((e) => e.edition.id))])
    for (const g of groups) expect(g.entries.every((e) => e.edition.id === g.editionId)).toBe(true)
    expect(catchUpGroups([])).toEqual([])
  })
})
