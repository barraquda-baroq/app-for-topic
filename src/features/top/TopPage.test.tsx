// トップの画面（docs/SPEC.md の 9.・14.5。設計: 段階2の 1.6〜1.8・1.21・2.・作り直しの設計の 3.2）: S・M・L とも1列の一覧（種類ごとの
// 区切り・また話題に・「既読 n件」・この版の選び方は数だけ）。L は右に詳細のパネルの差し込み口（パネルが出ている間は一覧を寄せ、inert に
// しない）。既読を沈めるのは画面を出した時だけ（出した後に読んだ物はその場で淡く・別の端末の既読が届いても沈め直さない）。状態の1行・
// 追いつきの帯・空と待つ間（1行と帯を出さない）・前の版。カードを押すと履歴の state に詳細の印（side 'right'）を積む。ほかの画面から
// 戻った時は、版ごとに覚えた一覧の位置へ戻す
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  repairCorrection,
  repairEdition,
  repairEditionFail,
  repairWord,
  type ShownCorrection,
  type ShownEdition,
  type ShownReadMark,
  type ShownWord,
} from '../../domain/repair'
import { markSeen, resetStoreForTests, useApp, type AppState, type OpenedEdition } from '../../store/appStore'
import { resetTopUiForTests, useTopUi } from '../../store/uiStore'
import { useSyncView } from '../../sync/syncView'
import { makeFakeMonth, type FakeEdition } from '../../test/fixtures/fakeEditions'
import { FAKE_OUTLETS } from '../../test/fixtures/fakeOutlets'
import { setTestWidth, TEST_WIDTHS } from '../../test/width'
import { AppFrame } from '../../ui/Layout'
import { resetSheetsForTests, sheetOf, sheetState, usePanelSlots } from '../topic/sheets'
import { TopPage } from './TopPage'
import type { ReadyView } from './WordList'
import { EMPTY_NOTE, EMPTY_TITLE, PAST_TEXTS, WAITING_TEXT } from './texts'

// ストアの markSeen（見たにする）だけを差し替える（端末に書く決まりはストアのテストで確かめる）。メモリの既読に seen を付けるだけにする
// （追いつきの帯が消える所まで見る）
vi.mock('../../store/appStore', async (importOriginal) => {
  const m = await importOriginal<typeof import('../../store/appStore')>()
  return {
    ...m,
    markSeen: vi.fn((editionId: string) => {
      const s = m.useApp.getState()
      const prev = s.user.reads[editionId]
      const mark = { ...(prev ?? { id: editionId, editionId, topicIds: [] }), seen: true } as ShownReadMark
      m.useApp.setState({ user: { ...s.user, reads: { ...s.user.reads, [editionId]: mark } } })
      return { ok: true, changed: true }
    }),
  }
})

/** 2026-11-15（日）14:10 日本時間（いちばん新しい枠は 12:00） */
const T_1410 = Date.parse('2026-11-15T14:10:00+09:00')
/** 2026-11-15（日）20:40 日本時間（いちばん新しい枠は 20:00） */
const T_2040 = Date.parse('2026-11-15T20:40:00+09:00')

// 11/13 12:00・11/13 20:00・11/14 20:00・11/15 12:00 の4つの版（11/14 12:00 は作れなかった）。failsNext で 11/15 20:00 も作れなかった印
const MONTH = makeFakeMonth({ until: '2026-11-15', untilSlot: '12', days: 3, seed: 'top-page', extras: ['failsNext'] })
const NEWEST = MONTH.editions[MONTH.editions.length - 1]
const PREV = MONTH.editions[MONTH.editions.length - 2]

function ok<T>(r: { kind: string; value?: T }): T {
  if (r.kind !== 'ok') throw new Error('作り物の記録を写しにできません')
  return r.value as T
}

const editionOf = (fe: FakeEdition): ShownEdition => ok<ShownEdition>(repairEdition(fe.edition))
const wordsOf = (fe: FakeEdition): ShownWord[] => fe.topics.map((t) => ok<ShownWord>(repairWord(t, { outlets: FAKE_OUTLETS })))
const EDITIONS = MONTH.editions.map(editionOf)

function readyView(fe: FakeEdition, patch: Partial<ReadyView> = {}): ReadyView {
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
    ...patch,
  }
}

function readMark(editionId: string, topicIds: string[] = [], seen = false): ShownReadMark {
  return { id: editionId, v: 1, createdAt: 1, updatedAt: 1, by: 'user', ai: null, editionId, topicIds, seen } as ShownReadMark
}

/** ストアを、版を読み終えた状態にする（opened を渡さなければ、いちばん新しい版に付いていく） */
function setStore(patch: Partial<AppState> = {}) {
  act(() =>
    useApp.setState({
      status: 'ready',
      user: { knownTerms: {}, reads: {} },
      editions: EDITIONS,
      newerEditions: [],
      editionFails: MONTH.editionFails.map((f) => ok(repairEditionFail(f))),
      opened: { follow: true, view: readyView(NEWEST), waiting: null },
      ...patch,
    }),
  )
}

function setReads(reads: Record<string, ShownReadMark>) {
  act(() => useApp.setState({ user: { knownTerms: {}, reads } }))
}

function renderTop(path = '/') {
  const page = (
    <AppFrame>
      <TopPage />
    </AppFrame>
  )
  const router = createMemoryRouter(
    [
      { path: '/', element: page },
      { path: '/e/:editionId', element: page },
      { path: '/catch-up', element: <p>追いつきの画面</p> },
      { path: '/settings', element: <p>設定の画面</p> },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
  return router
}

const sectionOf = (kind: string) =>
  screen.getByTestId('top-edition').querySelector<HTMLElement>(`[data-testid="word-section"][data-kind="${kind}"]`)
const cardIds = (el: Element | null) =>
  [...(el?.querySelectorAll('[data-testid="word-card"]') ?? [])].map((c) => c.getAttribute('data-word-id'))
/** 区切りに出している（畳んでいない）カード（種類の区切りの順に） */
const openIds = () => [...screen.getByTestId('top-edition').querySelectorAll('[data-testid="word-section"]')].flatMap(cardIds)
/** 「既読 n件」に畳んだカード */
const foldedIds = () => cardIds(screen.queryByTestId('top-read-fold'))
const order = NEWEST.edition.order

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T_1410)
  setTestWidth(TEST_WIDTHS.S)
  vi.mocked(markSeen).mockClear()
})

afterEach(() => {
  cleanup()
  resetStoreForTests()
  resetTopUiForTests()
  resetSheetsForTests()
  usePanelSlots.setState({ right: null })
  useSyncView.setState({ view: null })
  vi.useRealTimers()
})

// 版が1つも無い時は状態の1行を出さない（空の画面の文 = 届く時刻の案内で足りる。最初の版が届く前の日に「まだ届いていません」を並べない。
// docs/SPEC.md の 17.6 の 7。空の時の文は段階3で替えた。段階3の設計の 3.2・3.3）
describe('版が無い時・待つ間', () => {
  it.each(Object.entries(TEST_WIDTHS))(
    '%s: 版が無い時は「まだ版はありません」と届く時期だけ（状態の1行・帯は出さない）',
    (_w, width) => {
      setTestWidth(width)
      vi.setSystemTime(T_2040)
      act(() => useSyncView.setState({ view: { kind: 'synced' } }))
      renderTop()
      const top = screen.getByTestId('top-page')
      expect(within(top).getByTestId('top-empty').textContent).toBe(EMPTY_TITLE + EMPTY_NOTE)
      expect(EMPTY_TITLE).toBe('まだ版はありません')
      expect(EMPTY_NOTE).toBe('12:00版と20:00版が、ここに届きます。')
      expect(screen.queryByTestId('top-edition')).toBeNull()
      expect(screen.queryByTestId('edition-status')).toBeNull()
      expect(screen.queryByTestId('catch-up-band')).toBeNull()
      expect(document.title).toBe('Topic Studio')
    },
  )

  it('出せる版が無く言葉がそろうのを待っている時は「版を受け取っています…」だけ（20:40 で作れなかった印があっても1行・帯は出さない）', () => {
    vi.setSystemTime(T_2040)
    act(() => useSyncView.setState({ view: { kind: 'synced' } }))
    renderTop()
    setStore({
      user: { knownTerms: {}, reads: { [EDITIONS[0].id]: readMark(EDITIONS[0].id, [], true) } },
      opened: { follow: true, view: null, waiting: NEWEST.edition.id },
    })
    expect(screen.getByTestId('top-waiting').textContent).toBe(WAITING_TEXT)
    expect(WAITING_TEXT).toBe('版を受け取っています…')
    expect(screen.queryByTestId('top-empty')).toBeNull()
    expect(screen.queryByTestId('top-edition')).toBeNull()
    expect(screen.queryByTestId('edition-status')).toBeNull()
    expect(screen.queryByTestId('catch-up-band')).toBeNull()
  })

  // 版の記録が新しい形の物だけ（出せる版が無い）の時は、届いているのに「まだ版はありません」「ここに届きます」と言わず、アプリの更新が
  // 要る事を状態の1行で言う（設計: 段階2の 1.7 の 0. と 3.・1.21）
  it.each(Object.entries(TEST_WIDTHS))(
    '%s: 版の記録が新しい形の物だけの時は「まだ版はありません」を出さず、「12:00版は新しい形の記録です（アプリを更新してください）」',
    (_w, width) => {
      setTestWidth(width)
      act(() => useSyncView.setState({ view: { kind: 'synced' } }))
      renderTop()
      setStore({
        editions: [],
        newerEditions: [NEWEST.edition.id],
        editionFails: [],
        opened: { follow: true, view: null, waiting: null },
      })
      expect(screen.queryByTestId('top-empty')).toBeNull()
      expect(screen.queryByTestId('top-waiting')).toBeNull()
      const status = within(screen.getByTestId('top-page')).getByTestId('edition-status')
      expect(status.textContent).toBe('12:00版は新しい形の記録です（アプリを更新してください）')
      expect(status.getAttribute('data-kind')).toBe('newer')
      expect(status.getAttribute('role')).toBeNull()
      expect(screen.queryByTestId('catch-up-band')).toBeNull()
    },
  )
})

describe('1列の一覧（S・M・L。作り直しの設計の 3.2）', () => {
  it.each(Object.entries(TEST_WIDTHS))(
    '%s: 状態の1行の下に、きょうの話題の言葉 → 知っておきたい言葉（区切りの中は order の順）。切り替えの列・2列は無い',
    (w, width) => {
      setTestWidth(width)
      renderTop()
      setStore()
      const edition = screen.getByTestId('top-edition')
      expect(edition.getAttribute('data-edition-id')).toBe(NEWEST.edition.id)
      expect(edition.classList.contains('top-body')).toBe(true)
      const sections = [...edition.querySelectorAll('[data-testid="word-section"]')]
      expect(sections.map((s) => s.getAttribute('data-kind'))).toEqual(['trend', 'staple'])
      expect(sections.map((s) => within(s as HTMLElement).getByRole('heading', { level: 2 }).textContent)).toEqual([
        'きょうの話題の言葉',
        '知っておきたい言葉',
      ])
      expect(openIds()).toEqual(order)
      expect(cardIds(sectionOf('trend'))).toEqual(order.slice(0, 3))
      expect(screen.queryByTestId('top-switcher')).toBeNull()
      // L だけ、右に詳細のパネルの差し込み口（一覧の外枠の兄弟の置き場の中に1つ）
      const slots = screen.queryAllByTestId('panel-slot')
      if (w === 'L') {
        expect(slots.map((s) => s.getAttribute('data-side'))).toEqual(['right'])
        expect(slots[0].parentElement?.classList.contains('top-panel-lane')).toBe(true)
        expect(slots[0].parentElement?.children).toHaveLength(1)
        expect(edition.contains(slots[0])).toBe(false)
        expect(screen.getByTestId('top-page').classList.contains('top-wide')).toBe(true)
      } else {
        expect(slots).toHaveLength(0)
        expect(screen.getByTestId('top-page').classList.contains('top-wide')).toBe(false)
      }
    },
  )

  it.each(Object.entries(TEST_WIDTHS))(
    '%s: カードを押すと、今の行き先のまま履歴の state に詳細の印（side は right）を積む',
    (_w, width) => {
      setTestWidth(width)
      const router = renderTop()
      setStore()
      const id = order[3]
      fireEvent.click(within(sectionOf('staple')!.querySelector(`[data-word-id="${id}"]`) as HTMLElement).getByRole('button'))
      expect(router.state.location.pathname).toBe('/')
      expect(sheetOf(router.state.location.state)).toEqual({ kind: 'topic', id, side: 'right' })
    },
  )

  it('L: パネルが出ている間だけ一覧を左の空きへ寄せる（has-panel）。一覧は inert にしない', async () => {
    setTestWidth(TEST_WIDTHS.L)
    const router = renderTop()
    setStore()
    const page = screen.getByTestId('top-page')
    expect(page.classList.contains('has-panel')).toBe(false)
    await act(() => router.navigate('/', { state: sheetState(order[0], 'right') }))
    expect(page.classList.contains('has-panel')).toBe(true)
    expect(screen.getByTestId('top-edition').closest('[inert]')).toBeNull()
    // 差し込み口の無い詳細（side が null。真ん中の小さな画面）では寄せない
    await act(() => router.navigate('/', { state: sheetState(order[0], null) }))
    expect(page.classList.contains('has-panel')).toBe(false)
  })

  it('また話題に（版の again）は区切りの後ろに出し、前の言葉を出せる行の語を押すとその詳細の印を積む', () => {
    const router = renderTop()
    const again = editionOf(NEWEST).again
    expect(again.length).toBe(2)
    setStore({ opened: { follow: true, view: readyView(NEWEST, { again }), waiting: null } })
    const list = screen.getByTestId('again-list')
    expect(screen.getByTestId('top-edition').contains(list)).toBe(true)
    expect(within(list).getAllByTestId('again-row')).toHaveLength(2)
    fireEvent.click(within(list).getByRole('button', { name: again[0].term }))
    expect(sheetOf(router.state.location.state)).toEqual({ kind: 'topic', id: again[0].wordId, side: 'right' })
  })

  it('ほかの画面から戻ると、版ごとに覚えた一覧の位置（ページのスクロール）へ戻す', async () => {
    // jsdom は動かないので、位置だけを替える
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(((x: number, y: number) => {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
      void x
    }) as typeof window.scrollTo)
    act(() => useTopUi.getState().setPlace(NEWEST.edition.id, { scroll: 640 }))
    const router = renderTop()
    setStore()
    expect(scrollTo).toHaveBeenCalledWith(0, 640)
    // スクロールしてから離れると、その位置を覚える
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 320 })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    await act(() => router.navigate('/settings'))
    expect(useTopUi.getState().places[NEWEST.edition.id]).toEqual({ scroll: 320 })
    scrollTo.mockRestore()
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
  })
})

describe('既読を「既読 n件」に沈める（画面を出した時だけ）', () => {
  const read = order[2]
  const later = order[4]

  it('画面を出した時に既読だった言葉は、一覧の下の「既読 n件」（1つ）に畳む', () => {
    renderTop()
    setStore({ user: { knownTerms: {}, reads: { [NEWEST.edition.id]: readMark(NEWEST.edition.id, [read]) } } })
    expect(openIds()).toEqual(order.filter((id) => id !== read))
    expect(foldedIds()).toEqual([read])
    expect(screen.getAllByTestId('top-read-fold')).toHaveLength(1)
    const folded = screen.getByTestId('top-read-fold').querySelector(`[data-word-id="${read}"]`)!
    expect(folded.getAttribute('data-read')).toBe('true')
    // 畳んで始まり、押すと開く・もう一度押すと畳む（ボタンは aria-expanded）
    const button = screen.getByTestId('top-read-fold').querySelector<HTMLButtonElement>('.top-read-fold-btn')!
    expect(button.textContent).toBe('既読 1件')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    const body = screen.getByTestId('top-read-fold').querySelector('.fold')!
    expect(body.classList.contains('is-closed')).toBe(true)
    expect(button.getAttribute('aria-controls')).toBe(body.id)
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(body.classList.contains('is-closed')).toBe(false)
    expect(useTopUi.getState().openFolds).toEqual({ [`${NEWEST.edition.id}\nall`]: true })
  })

  it('既読が無い時は「既読 n件」を出さない', () => {
    renderTop()
    setStore()
    expect(screen.queryAllByTestId('top-read-fold')).toHaveLength(0)
  })

  it('画面を出した後に読んだ言葉は、その場で淡くするだけで動かさない（別の端末の既読が届いた時も）', () => {
    renderTop()
    setStore({ user: { knownTerms: {}, reads: { [NEWEST.edition.id]: readMark(NEWEST.edition.id, [read]) } } })
    setReads({ [NEWEST.edition.id]: readMark(NEWEST.edition.id, [read, later]) })
    expect(foldedIds()).toEqual([read])
    expect(openIds()).toContain(later)
    const card = screen.getByTestId('top-edition').querySelector(`[data-testid="word-section"] [data-word-id="${later}"]`)!
    expect(card.getAttribute('data-read')).toBe('true')
    expect(card.classList.contains('is-read')).toBe(true)
  })

  it('次にトップを出した時に沈める（ほかの画面から戻った時）', async () => {
    const router = renderTop()
    setStore()
    setReads({ [NEWEST.edition.id]: readMark(NEWEST.edition.id, [later]) })
    expect(foldedIds()).toEqual([])
    await act(() => router.navigate('/settings'))
    await act(() => router.navigate('/'))
    expect(foldedIds()).toEqual([later])
  })

  it('版が替わった時に、その版の既読で沈め直す', () => {
    renderTop()
    setStore({ opened: { follow: true, view: readyView(PREV), waiting: null } })
    expect(screen.queryAllByTestId('top-read-fold')).toHaveLength(0)
    setReads({ [NEWEST.edition.id]: readMark(NEWEST.edition.id, [later]) })
    act(() => useApp.setState({ opened: { follow: true, view: readyView(NEWEST), waiting: null } }))
    expect(screen.getByTestId('top-edition').getAttribute('data-edition-id')).toBe(NEWEST.edition.id)
    expect(foldedIds()).toEqual([later])
  })
})

describe('カードの印', () => {
  it('訂正のある言葉は data-correction と「訂正あり」（開いた版の訂正）', () => {
    renderTop()
    const id = MONTH.scenes.corrections.twice
    const corrections = MONTH.corrections.map((c) => ok<ShownCorrection>(repairCorrection(c))).filter((c) => c.topicId === id)
    expect(corrections.length).toBe(2)
    setStore({ opened: { follow: true, view: readyView(NEWEST, { corrections: { [id]: corrections } }), waiting: null } })
    const cards = screen.getByTestId('top-edition').querySelectorAll('[data-correction="true"]')
    expect([...cards].map((c) => c.getAttribute('data-word-id'))).toEqual([id])
    expect(cards[0].querySelector('.word-card-marks')?.textContent).toContain('訂正あり')
  })

  it('言葉が新しい形の記録の時は、そのほかの言葉の区切りに押せない淡いカード', () => {
    renderTop()
    const view = readyView(NEWEST)
    const newerId = order[4]
    setStore({
      opened: {
        follow: true,
        view: { ...view, words: view.words.filter((w) => w.id !== newerId), newerWords: [newerId] },
        waiting: null,
      },
    })
    expect(cardIds(sectionOf('other'))).toEqual([newerId])
    const card = sectionOf('other')!.querySelector(`[data-word-id="${newerId}"]`)!
    expect(card.textContent).toBe('新しい形の記録（アプリを更新してください）')
    expect(within(card as HTMLElement).queryAllByRole('button')).toHaveLength(0)
  })
})

describe('状態の1行（docs/SPEC.md の 4.7。設計: 段階2の 1.7）', () => {
  it('出している版がいちばん新しい枠の版なら出さない', () => {
    act(() => useSyncView.setState({ view: { kind: 'synced' } }))
    renderTop()
    setStore()
    expect(screen.queryByTestId('edition-status')).toBeNull()
  })

  it.each(Object.entries(TEST_WIDTHS))(
    '%s: いちばん新しい枠が作れなかった時は「20:00版は作れませんでした（使用量の上限）」（一覧の上・静かに）',
    (_w, width) => {
      setTestWidth(width)
      vi.setSystemTime(T_2040)
      renderTop()
      setStore()
      const status = screen.getByTestId('edition-status')
      expect(status.getAttribute('data-kind')).toBe('failed')
      expect(status.textContent).toBe('20:00版は作れませんでした（使用量の上限）')
      expect(status.getAttribute('role')).toBeNull()
      expect(status.classList.contains('is-failed')).toBe(true)
      expect(status.compareDocumentPosition(sectionOf('trend')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(screen.getByTestId('top-edition').contains(status)).toBe(true)
    },
  )

  it('印も版も無いまま30分たつと、同期が落ち着いている時だけ「20:00版はまだ届いていません」', () => {
    vi.setSystemTime(T_2040)
    renderTop()
    setStore({ editionFails: [] })
    expect(screen.queryByTestId('edition-status')).toBeNull()
    act(() => useSyncView.setState({ view: { kind: 'downloading' } }))
    expect(screen.queryByTestId('edition-status')).toBeNull()
    act(() => useSyncView.setState({ view: { kind: 'synced' } }))
    const status = screen.getByTestId('edition-status')
    expect(status.getAttribute('data-kind')).toBe('not-arrived')
    expect(status.textContent).toBe('20:00版はまだ届いていません')
    act(() => useSyncView.setState({ view: { kind: 'offline' } }))
    expect(screen.queryByTestId('edition-status')).toBeNull()
  })

  it('もっと新しい版を待っている時は「11/15（日）20:00版を受け取っています…」', () => {
    vi.setSystemTime(T_2040)
    renderTop()
    setStore({ opened: { follow: true, view: readyView(NEWEST), waiting: '2026-11-15-20' } })
    const status = screen.getByTestId('edition-status')
    expect(status.getAttribute('data-kind')).toBe('waiting')
    expect(status.textContent).toBe('11/15（日）20:00版を受け取っています…')
  })
})

describe('追いつきの帯（■8 の A。設計: 段階2の 1.8）', () => {
  const [ed1312, ed1320, ed1420] = EDITIONS.map((e) => e.id)

  it('最後に見た版の後に見ていない版が2つ以上あると「見ていない版が 2つあります（…から）」と［追いつく］［×］', () => {
    renderTop()
    setStore({ user: { knownTerms: {}, reads: { [ed1312]: readMark(ed1312, [], true) } } })
    const band = screen.getByTestId('catch-up-band')
    expect(band.textContent).toContain('見ていない版が 2つあります（11/13（金）20:00版から）')
    const go = within(band).getByRole('link', { name: '追いつく' })
    expect(go.getAttribute('href')).toBe('/catch-up')
    // 一覧の上
    expect(band.compareDocumentPosition(sectionOf('trend')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('［×］で帯に出した版を全部見たにして、帯が消える（読まずに閉じる）', () => {
    renderTop()
    setStore({ user: { knownTerms: {}, reads: { [ed1312]: readMark(ed1312, [], true) } } })
    fireEvent.click(within(screen.getByTestId('catch-up-band')).getByRole('button', { name: '追いつきの知らせを閉じる' }))
    expect(
      vi
        .mocked(markSeen)
        .mock.calls.map((c) => c[0])
        .sort(),
    ).toEqual([ed1320, ed1420])
    expect(screen.queryByTestId('catch-up-band')).toBeNull()
  })

  it('最後に見た版の後が1つだけ（1日1回、夜だけ開く並び）・初めて使う（見た版が無い）時は出さない', () => {
    renderTop()
    setStore({ user: { knownTerms: {}, reads: { [ed1320]: readMark(ed1320, [], true) } } })
    expect(screen.queryByTestId('catch-up-band')).toBeNull()
    setReads({})
    expect(screen.queryByTestId('catch-up-band')).toBeNull()
  })
})

describe('前の版（#/e/{版の id}。設計: 段階2の 1.8・2.）', () => {
  const prevId = PREV.edition.id

  it('その版の一覧を出し、状態の1行の所に「前の版を見ています ［いちばん新しい版へ］」。追いつきの帯は出さない', () => {
    renderTop(`/e/${prevId}`)
    setStore({
      user: { knownTerms: {}, reads: { [EDITIONS[0].id]: readMark(EDITIONS[0].id, [], true) } },
      opened: { follow: false, view: readyView(PREV), waiting: null },
    })
    expect(screen.getByTestId('top-edition').getAttribute('data-edition-id')).toBe(prevId)
    const status = screen.getByTestId('edition-status')
    expect(status.getAttribute('data-kind')).toBe('past')
    expect(status.textContent).toBe(`${PAST_TEXTS.viewing}${PAST_TEXTS.toNewest}`)
    expect(within(status).getByRole('link').getAttribute('href')).toBe('/')
    expect(screen.queryByTestId('catch-up-band')).toBeNull()
    expect(openIds()).toEqual(PREV.edition.order)
  })

  it('開き終えるまでは、付いていく版を出さない', () => {
    renderTop(`/e/${prevId}`)
    setStore()
    expect(screen.queryByTestId('top-edition')).toBeNull()
    expect(screen.queryByTestId('top-empty')).toBeNull()
    expect(screen.getByTestId('top-page')).toBeTruthy()
  })

  it.each([
    ['none', PAST_TEXTS.notOnDevice],
    ['expired', PAST_TEXTS.notOnDevice],
    ['newer', PAST_TEXTS.newer],
  ] as const)('%s の版は「%s」と［いちばん新しい版へ］', (kind, text) => {
    renderTop(`/e/${prevId}`)
    const view = (
      kind === 'expired' ? { kind, editionId: prevId, edition: editionOf(PREV) } : { kind, editionId: prevId }
    ) as OpenedEdition['view']
    setStore({ opened: { follow: false, view, waiting: null } })
    const status = screen.getByTestId('edition-status')
    expect(status.textContent).toBe(`${text}${PAST_TEXTS.toNewest}`)
    expect(screen.queryByTestId('top-empty')).toBeNull()
  })

  it('言葉がそろうのを待っている版は「版を受け取っています…」', () => {
    renderTop(`/e/${prevId}`)
    setStore({
      opened: {
        follow: false,
        view: { kind: 'waiting', editionId: prevId, edition: editionOf(PREV), missing: [] },
        waiting: null,
      },
    })
    expect(screen.getByTestId('top-waiting').textContent).toBe(WAITING_TEXT)
    expect(screen.getByTestId('edition-status').getAttribute('data-kind')).toBe('past')
  })

  it('版の id が読めない時は「見つかりません」', () => {
    renderTop('/e/2026-13-40-99')
    setStore()
    expect(screen.queryByTestId('top-page')).toBeNull()
    expect(screen.getByText('ページが見つかりません。削除された可能性があります。')).toBeTruthy()
  })
})

describe('この版の選び方（作り直しの設計の 1.5 の 9。数だけ）', () => {
  it('いちばん下に小さな字の1行「この版の選び方: 急上昇の語と発表 n件を見て、いま話題 3語・定番 2語を選びました」', () => {
    renderTop()
    setStore()
    const edition = editionOf(NEWEST)
    expect(edition.candidateCount).not.toBeNull()
    const note = screen.getByTestId('choice-note')
    expect(note.tagName).toBe('P')
    expect(note.textContent).toBe(
      `この版の選び方: 急上昇の語と発表 ${edition.candidateCount}件を見て、いま話題 3語・定番 2語を選びました`,
    )
    expect(screen.getByTestId('top-edition').lastElementChild).toBe(note)
    // 選ばなかった語の一覧は出さない（記録の notChosen があっても）
    expect(note.querySelectorAll('li')).toHaveLength(0)
  })

  it('見た信号の数が分からない時は見た数の所を書かない。数える言葉も無ければ出さない', () => {
    renderTop()
    const view = readyView(NEWEST)
    setStore({ opened: { follow: true, view: { ...view, edition: { ...view.edition, candidateCount: null } }, waiting: null } })
    expect(screen.getByTestId('choice-note').textContent).toBe('この版の選び方: いま話題 3語・定番 2語を選びました')
    act(() =>
      useApp.setState({
        opened: { follow: true, view: { ...view, edition: { ...view.edition, candidateCount: null }, words: [] }, waiting: null },
      }),
    )
    expect(screen.queryByTestId('choice-note')).toBeNull()
  })
})
