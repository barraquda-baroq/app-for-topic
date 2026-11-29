// 言葉の詳細の開け閉めと履歴（docs/SPEC.md の 9.・14.5。設計: 段階2の 2.）: 開くと同じ行き先を state.sheet 付きで積み、閉じると1つ戻る。
// もう開いている時は置き換え（履歴を増やさない。side を渡さなければ開いていた側のまま）。L のパネルの側は 'right' の1つ（作り直しの設計の
// 3.1。段階2の列の 'jp'・'world' は知らない側として null に読む）。同じ所で2回閉じても2つ戻らない。読み込み直した後の
// state.sheet は残して読め（TopicHost が開き直す）、戻る物が無ければ印を外して置き換える。差し込み口は出ている間だけ usePanelSlots に入る。
// 言葉から言葉へ（作り直しの設計の 3.4。W3b）: 詳細の中から進む（stepTo）と置き換えで来た道（trail）に今の言葉を足し（10まで。あふれたら
// 古い方から）、戻る（stepBack）と最後の言葉を開いて来た道から外す。カードなどから開く（openTopic）と来た道は空。閉じると来た道ごと消える
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { createElement, type JSX } from 'react'
import { createHashRouter, createMemoryRouter, RouterProvider, type InitialEntry } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  openedOnThisPage,
  PAGE_ID,
  TRAIL_MAX,
  PanelSlot,
  resetSheetsForTests,
  sheetOf,
  sheetState,
  usePanelSlots,
  useTopicSheet,
  type PanelSide,
  type TopicSheetApi,
} from './sheets'

afterEach(() => {
  cleanup()
  resetSheetsForTests()
  usePanelSlots.setState({ right: null })
})

/** 最後に描いた時の useTopicSheet の返り値 */
let latest: TopicSheetApi | null = null

function Harness(): JSX.Element | null {
  latest = useTopicSheet()
  return null
}

const ROUTES = ['/', '/e/:editionId', '/catch-up'].map((path) => ({ path, element: createElement(Harness) }))

function renderAt(initialEntries: InitialEntry[], initialIndex?: number) {
  latest = null
  const router = createMemoryRouter(ROUTES, { initialEntries, initialIndex })
  render(createElement(RouterProvider, { router }))
  return router
}

const api = () => {
  if (!latest) throw new Error('まだ描いていません')
  return latest
}

describe('開く・閉じる（履歴）', () => {
  it('開くと同じ行き先を state.sheet 付きで積み、閉じると1つ戻る（URL に話題の id を出さない）', async () => {
    const router = renderAt(['/e/2026-11-14-20'])
    expect(api().current).toBeNull()
    await act(async () => api().openTopic('topic-a', { side: 'right' }))
    expect(router.state.historyAction).toBe('PUSH')
    expect(router.state.location.pathname).toBe('/e/2026-11-14-20')
    expect(sheetOf(router.state.location.state)).toEqual({ kind: 'topic', id: 'topic-a', side: 'right' })
    expect(openedOnThisPage(router.state.location.state)).toBe(true)
    expect(api().current).toEqual({ kind: 'topic', id: 'topic-a', side: 'right' })

    await act(async () => api().closeTopic())
    expect(router.state.historyAction).toBe('POP')
    expect(router.state.location.pathname).toBe('/e/2026-11-14-20')
    expect(sheetOf(router.state.location.state)).toBeNull()
    expect(api().current).toBeNull()
  })

  it('side を渡さずに開くと null（S・M・列の無い画面）', async () => {
    const router = renderAt(['/catch-up'])
    await act(async () => api().openTopic('topic-a'))
    expect(sheetOf(router.state.location.state)).toEqual({ kind: 'topic', id: 'topic-a', side: null })
  })

  it('もう開いている時は置き換え（履歴を増やさない）。side を渡さなければ、開いていた列のまま', async () => {
    const router = renderAt(['/'])
    await act(async () => api().openTopic('topic-a', { side: 'right' }))
    await act(async () => api().openTopic('topic-b'))
    expect(router.state.historyAction).toBe('REPLACE')
    expect(api().current).toEqual({ kind: 'topic', id: 'topic-b', side: 'right' })
    // side を渡せば、その列にする（null も渡せる）
    await act(async () => api().openTopic('topic-c', { side: null }))
    expect(api().current).toEqual({ kind: 'topic', id: 'topic-c', side: null })
    // 閉じると、開く前の一覧へ1つだけ戻る
    await act(async () => api().closeTopic())
    expect(router.state.location.pathname).toBe('/')
    expect(sheetOf(router.state.location.state)).toBeNull()
    expect(router.state.location.key).toBe('default')
  })

  it('開いていない時に閉じても何もしない', async () => {
    const router = renderAt(['/', '/catch-up'], 1)
    await act(async () => api().closeTopic())
    expect(router.state.location.pathname).toBe('/catch-up')
  })

  it('開く・閉じるは描き直しても同じ物。current は中身が同じなら同じ物', async () => {
    renderAt(['/'])
    const first = api()
    await act(async () => api().openTopic('topic-a', { side: 'right' }))
    const opened = api()
    expect(opened.openTopic).toBe(first.openTopic)
    expect(opened.closeTopic).toBe(first.closeTopic)
    // 同じ話題・同じ列で置き換えても、current は同じ物
    await act(async () => api().openTopic('topic-a', { side: 'right' }))
    expect(api().current).toBe(opened.current)
  })
})

describe('来た道（言葉から言葉へ。作り直しの設計の 3.4）', () => {
  it('詳細の中から進む（stepTo）と置き換え（履歴を増やさない）で、来た道に今の言葉を足す。側はそのまま。戻る（stepBack）と最後の言葉へ', async () => {
    const router = renderAt(['/'])
    await act(async () => api().openTopic('w-a', { side: 'right' }))
    expect(api().current).toEqual({ kind: 'topic', id: 'w-a', side: 'right' })
    await act(async () => api().stepTo('w-b'))
    expect(router.state.historyAction).toBe('REPLACE')
    expect(api().current).toEqual({ kind: 'topic', id: 'w-b', side: 'right', trail: ['w-a'] })
    expect(openedOnThisPage(router.state.location.state)).toBe(true)
    await act(async () => api().stepTo('w-c'))
    expect(api().current).toEqual({ kind: 'topic', id: 'w-c', side: 'right', trail: ['w-a', 'w-b'] })
    await act(async () => api().stepBack())
    expect(router.state.historyAction).toBe('REPLACE')
    expect(api().current).toEqual({ kind: 'topic', id: 'w-b', side: 'right', trail: ['w-a'] })
    await act(async () => api().stepBack())
    // 来た道が空になると、state に trail を置かない（段階2からの形）
    expect(sheetOf(router.state.location.state)).toEqual({ kind: 'topic', id: 'w-a', side: 'right' })
    // 来た道が無い時の stepBack は何もしない
    const key = router.state.location.key
    await act(async () => api().stepBack())
    expect(router.state.location.key).toBe(key)
    // ［×］・Esc（closeTopic）は今のまま1つ戻る: 開く前の一覧へ（進んだ分の履歴は無い）
    await act(async () => api().closeTopic())
    expect(router.state.location.key).toBe('default')
    expect(sheetOf(router.state.location.state)).toBeNull()
  })

  it('来た道は10まで（あふれたら古い方から捨てる）。同じ言葉へは進まない', async () => {
    renderAt(['/'])
    await act(async () => api().openTopic('w-0', { side: null }))
    for (let i = 1; i <= TRAIL_MAX + 2; i++) await act(async () => api().stepTo(`w-${i}`))
    expect(TRAIL_MAX).toBe(10)
    const now = api().current!
    expect(now.id).toBe(`w-${TRAIL_MAX + 2}`)
    expect(now.trail).toEqual(Array.from({ length: TRAIL_MAX }, (_, i) => `w-${i + 2}`))
    await act(async () => api().stepTo(now.id))
    expect(api().current).toBe(now)
  })

  it('カードなど詳細の外から開く（openTopic）と、来た道は空に戻る。閉じると来た道ごと消え、OS の戻るでも閉じる', async () => {
    const router = renderAt(['/'])
    await act(async () => api().openTopic('w-a', { side: 'right' }))
    await act(async () => api().stepTo('w-b'))
    await act(async () => api().openTopic('w-c'))
    expect(api().current).toEqual({ kind: 'topic', id: 'w-c', side: 'right' })
    await act(async () => api().stepTo('w-d'))
    expect(api().current?.trail).toEqual(['w-c'])
    await act(async () => router.navigate(-1))
    expect(api().current).toBeNull()
    expect(router.state.location.key).toBe('default')
  })

  it('詳細が開いていない時の stepTo は、開くのと同じ（来た道は空）', async () => {
    const router = renderAt(['/catch-up'])
    await act(async () => api().stepTo('w-a'))
    expect(router.state.historyAction).toBe('PUSH')
    expect(api().current).toEqual({ kind: 'topic', id: 'w-a', side: null })
  })

  it('来た道の形をそろえる（文字の id だけ・空を除く・後ろから10まで。形の違う物は無い物）。sheetState に来た道を渡せる', () => {
    expect(sheetOf({ sheet: { kind: 'topic', id: 'a', side: null, trail: ['x', '', 3, null, 'y'] } })).toEqual({
      kind: 'topic',
      id: 'a',
      side: null,
      trail: ['x', 'y'],
    })
    expect(sheetOf({ sheet: { kind: 'topic', id: 'a', side: null, trail: 'x' } })).toEqual({ kind: 'topic', id: 'a', side: null })
    const long = Array.from({ length: 15 }, (_, i) => `t${i}`)
    expect(sheetOf({ sheet: { kind: 'topic', id: 'a', side: null, trail: long } })?.trail).toEqual(long.slice(-10))
    expect(sheetState('a', 'right', ['x'])).toEqual({
      sheet: { kind: 'topic', id: 'a', side: 'right', trail: ['x'] },
      sheetPage: PAGE_ID,
    })
    expect(sheetState('a', 'right', [])).toEqual({ sheet: { kind: 'topic', id: 'a', side: 'right' }, sheetPage: PAGE_ID })
  })

  it('stepTo・stepBack も描き直しても同じ物。来た道が同じなら current は同じ物', async () => {
    renderAt(['/'])
    const first = api()
    await act(async () => api().openTopic('w-a'))
    await act(async () => api().stepTo('w-b'))
    const stepped = api()
    expect(stepped.stepTo).toBe(first.stepTo)
    expect(stepped.stepBack).toBe(first.stepBack)
    // 同じ言葉・同じ来た道で置き換えても、current は同じ物
    await act(async () => api().openTopic('w-b'))
    await act(async () => api().openTopic('w-a'))
    await act(async () => api().stepTo('w-b'))
    expect(api().current).toEqual(stepped.current)
  })
})

describe('ブラウザの履歴（createHashRouter。戻るのは少し後に届く）', () => {
  let hash: ReturnType<typeof createHashRouter> | null = null
  afterEach(() => {
    cleanup()
    hash?.dispose()
    hash = null
  })

  function renderHash() {
    latest = null
    // 前のテストの履歴の番号を残さない（ルーターが番号 0 から数え直す）
    window.history.replaceState(null, '', '/#/')
    hash = createHashRouter(ROUTES)
    render(createElement(RouterProvider, { router: hash }))
    return hash
  }

  it('同じ所で続けて閉じても、2つ戻らない（押した直後のもう一押し・Esc と背景が重なった時）', async () => {
    const router = renderHash()
    await act(() => router.navigate('/catch-up'))
    await act(async () => api().openTopic('topic-a'))
    const go = vi.spyOn(window.history, 'go')
    act(() => {
      api().closeTopic()
      api().closeTopic()
    })
    // ブラウザの「戻る」は少し後に届くので、2回目の時はまだ印が残っている。それでも戻るのは1回だけ
    expect(go).toHaveBeenCalledTimes(1)
    expect(go).toHaveBeenCalledWith(-1)
    go.mockRestore()
    await waitFor(() => expect(sheetOf(router.state.location.state)).toBeNull())
    // もう1つ戻る知らせが後から届かない
    await act(() => new Promise((r) => setTimeout(r, 50)))
    expect(router.state.location.pathname).toBe('/catch-up')
  })

  it('アプリの履歴の最初の項目に印がある時は、戻らずに（アプリの外へ出ずに）印を外して置き換える', async () => {
    const router = renderHash()
    await act(() => router.navigate('/', { state: sheetState('topic-a', null), replace: true }))
    expect(router.state.location.key).not.toBe('default')
    expect(api().current?.id).toBe('topic-a')
    await act(async () => api().closeTopic())
    expect(router.state.historyAction).toBe('REPLACE')
    expect(sheetOf(router.state.location.state)).toBeNull()
    expect((window.history.state as { idx?: number }).idx).toBe(0)
  })
})

describe('読み込み直した後', () => {
  it('前のページで開いた state.sheet も読め（TopicHost が開き直す）、戻る物が無ければ印を外して置き換える', async () => {
    const old = { sheet: { kind: 'topic', id: 'topic-a', side: 'right' }, sheetPage: 'p-before-reload', other: 1 }
    const router = renderAt([{ pathname: '/', state: old }])
    expect(api().current).toEqual({ kind: 'topic', id: 'topic-a', side: 'right' })
    expect(openedOnThisPage(router.state.location.state)).toBe(false)
    await act(async () => api().closeTopic())
    expect(router.state.historyAction).toBe('REPLACE')
    expect(router.state.location.pathname).toBe('/')
    // ほかの物は残す
    expect(router.state.location.state).toEqual({ other: 1 })
  })

  it('形の違う state.sheet は開いていない物にする（知らない側・段階2の列は null）', () => {
    expect(sheetOf(null)).toBeNull()
    expect(sheetOf({ sheet: { kind: 'detail', id: 'a' } })).toBeNull()
    expect(sheetOf({ sheet: { kind: 'topic', id: '' } })).toBeNull()
    expect(sheetOf({ sheet: { kind: 'topic', id: 'a', side: 'left' } })).toEqual({ kind: 'topic', id: 'a', side: null })
    expect(sheetOf({ sheet: { kind: 'topic', id: 'a', side: 'world' } })).toEqual({ kind: 'topic', id: 'a', side: null })
    expect(sheetOf({ sheet: { kind: 'topic', id: 'a', side: 'jp' } })).toEqual({ kind: 'topic', id: 'a', side: null })
    expect(sheetOf({ sheet: { kind: 'topic', id: 'a', side: 'right' } })).toEqual({ kind: 'topic', id: 'a', side: 'right' })
  })

  it('sheetState は navigate の state にそのまま渡せる形（このページの印つき）', () => {
    expect(sheetState('topic-a', 'right')).toEqual({ sheet: { kind: 'topic', id: 'topic-a', side: 'right' }, sheetPage: PAGE_ID })
    expect(openedOnThisPage(sheetState('topic-a', null))).toBe(true)
  })
})

describe('差し込み口（PanelSlot・usePanelSlots）', () => {
  function Slots({ sides }: { sides: PanelSide[] }) {
    return createElement(
      'div',
      null,
      sides.map((side) => createElement(PanelSlot, { key: side, side })),
    )
  }

  it('出ている間だけ usePanelSlots に入り、外すと消える。testid panel-slot・data-side="right"', () => {
    const { rerender, container } = render(createElement(Slots, { sides: ['right'] }))
    const right = usePanelSlots.getState().right
    expect(right?.getAttribute('data-testid')).toBe('panel-slot')
    expect(right?.getAttribute('data-side')).toBe('right')
    expect(right?.classList.contains('panel-slot')).toBe(true)
    expect(container.contains(right ?? null)).toBe(true)

    rerender(createElement(Slots, { sides: [] }))
    expect(usePanelSlots.getState()).toEqual({ right: null })
  })

  it('同じ側の差し込み口が置き替わった時は、新しい方を残す', () => {
    const { rerender } = render(createElement('div', null, createElement(PanelSlot, { key: 'a', side: 'right' })))
    const before = usePanelSlots.getState().right
    rerender(createElement('div', null, createElement(PanelSlot, { key: 'b', side: 'right' })))
    const after = usePanelSlots.getState().right
    expect(after).not.toBeNull()
    expect(after).not.toBe(before)
    expect(after?.isConnected).toBe(true)
  })
})
