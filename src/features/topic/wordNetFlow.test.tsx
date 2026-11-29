// 言葉から言葉へ（作り直しの設計の 3.4。D35。W3b）を、詳細を出す所（src/features/topic/TopicHost.tsx）・本物のストア・端末の中の保存先
// （Dexie。fake-indexeddb）で通して確かめる: つながる言葉・本文の中の言葉・前の言葉からで同じシート・パネルの中身を替える（シート・パネルは
// 同じ物のまま・履歴を増やさない・来た道と「← 〇〇へ戻る」・見出しへフォーカス）、まだ取り上げていない語の言葉の箱（Esc はシート・パネルの
// onEscape で箱だけを閉じる）、閉じると来た道ごと消える、読み込み直した後も来た道で戻れる。閉じた時のフォーカス（L のパネルを出したまま
// 別のカードで開き直すと、そのカードへ戻す・進んだ先を読む間に一覧のカードへ移ったフォーカスを見出しへ引き戻さない（W3d）・開いた所も
// 今の言葉のカードも無い時は来た道の最初の言葉のカードへ）。押した事・進んだ事・開いた
// 箱は何も記録しない（D21: ストアの書く関数（markRead・markSeen・know・unknow）を見張り、既読は詳細を開いた言葉だけ・版を見たにするのは
// 外から開いた言葉の版だけ・知ってるは押した物だけ・localStorage にも書かない）。作り物の版だけを使う（中身はすべて作り物）
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { JSX } from 'react'
import { createMemoryRouter, RouterProvider, type InitialEntry } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPersistence, type AnyRecord, type Persistence } from '../../db/persistence'
import { FIXED_TEXTS } from '../../domain/fixedTexts'
import {
  flushNow,
  getRawUserRecords,
  initStore,
  know,
  markRead,
  markSeen,
  openEdition,
  resetStoreForTests,
  setTopicOutlets,
  unknow,
  useApp,
} from '../../store/appStore'
import { openTopicSheet, type SheetRouter } from '../../store/devActions'
import { useToasts } from '../../store/uiStore'
import { fakeRecordsOf, makeFakeMonth } from '../../test/fixtures/fakeEditions'
import { FAKE_OUTLETS } from '../../test/fixtures/fakeOutlets'
import { setTestWidth, TEST_WIDTHS } from '../../test/width'
import { PanelSlot, resetSheetsForTests, sheetOf, usePanelSlots, useTopicSheet, type PanelSide } from './sheets'
import { TopicHost } from './TopicHost'
import { knownPressLabel } from './wordTexts'

// ストアの書く関数を見張る（中身は本物のまま。押した事・進んだ事・開いた箱で呼ばれない事を確かめる。D21）
vi.mock('../../store/appStore', async (importOriginal) => {
  const m = await importOriginal<typeof import('../../store/appStore')>()
  return { ...m, markRead: vi.fn(m.markRead), markSeen: vi.fn(m.markSeen), know: vi.fn(m.know), unknow: vi.fn(m.unknow) }
})

/** 2026-11-15（日）14:10 日本時間（いちばん新しい版は 11/15 12:00版） */
const NOW = Date.parse('2026-11-15T14:10:00+09:00')
const MONTH = makeFakeMonth({ until: '2026-11-15', untilSlot: '12', days: 3, seed: 'word-net' })
const NET = MONTH.scenes.net
const ALL = MONTH.editions.flatMap((e) => e.topics)
const wordOf = (id: string) => ALL.find((t) => t.id === id)!

let stores: Persistence[] = []

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  setTestWidth(TEST_WIDTHS.S)
})

afterEach(() => {
  cleanup()
  resetStoreForTests()
  resetSheetsForTests()
  usePanelSlots.setState({ right: null })
  useToasts.setState({ toasts: [] })
  for (const p of stores) p.close()
  stores = []
  vi.mocked(markRead).mockClear()
  vi.mocked(markSeen).mockClear()
  vi.mocked(know).mockClear()
  vi.mocked(unknow).mockClear()
  vi.useRealTimers()
})

/** 作り物の版を受け取った物として端末に入れ、ストアを始めてトップ（いちばん新しい出せる版）を開く */
async function startStore(): Promise<Persistence> {
  const p = createPersistence(`word-net-${Math.random().toString(36).slice(2)}`)
  stores.push(p)
  await p.applyRemote(
    fakeRecordsOf(MONTH)
      .filter((r) => r.table !== 'termPacks')
      .map((r) => ({ table: r.table, id: r.record.id, record: r.record as unknown as AnyRecord })),
  )
  setTopicOutlets(FAKE_OUTLETS)
  await initStore(p)
  await openEdition(null)
  return p
}

/** L のトップの形: 一覧と、右の置き場の差し込み口 */
function TopLike(): JSX.Element {
  return (
    <div data-testid="top-like">
      <div data-testid="list">
        <button type="button">カード</button>
      </div>
      <div className="top-panel-lane">
        <PanelSlot side="right" />
      </div>
    </div>
  )
}

function renderHost(entries: InitialEntry[] = ['/'], { lane = false }: { lane?: boolean } = {}): SheetRouter {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <>
            {lane ? <TopLike /> : null}
            <TopicHost />
          </>
        ),
      },
    ],
    { initialEntries: entries },
  )
  render(<RouterProvider router={router} />)
  return router as unknown as SheetRouter
}

async function open(router: SheetRouter, wordId: string, side: PanelSide | null = null): Promise<HTMLElement> {
  await act(async () => {
    openTopicSheet(router, wordId, side)
  })
  const detail = await screen.findByTestId('word-detail')
  await waitFor(() => expect(detail.getAttribute('data-word-id')).toBe(wordId))
  return detail
}

const detail = () => screen.getByTestId('word-detail')
/** 網を読み終えるまで待つ（つながる言葉の行に行き先の種類が付く） */
const netReady = () =>
  waitFor(() => expect(within(detail()).getAllByTestId('word-related')[0].getAttribute('data-dest')).not.toBeNull())
const rowOf = (termId: string) => detail().querySelector(`[data-testid="word-related"][data-term-id="${termId}"]`) as HTMLElement
const termOf = (wordId: string, termId: string) => wordOf(wordId).related.find((r) => r.termId === termId)!.term
const waitWord = (wordId: string) => waitFor(() => expect(detail().getAttribute('data-word-id')).toBe(wordId))

describe('つながる言葉・本文の中の言葉から進む（同じシート・パネルの中で中身を替える）', () => {
  it('S: つながる言葉の語を押すと、その言葉の詳細に替わる（置き換え・来た道・「← 〇〇へ戻る」・見出しへフォーカス）。シートは同じ物のまま', async () => {
    await startStore()
    const router = renderHost()
    await open(router, NET.toWord.fromWordId)
    await netReady()
    const sheet = detail().closest('.modal') as HTMLElement
    expect(screen.queryByTestId('word-back')).toBeNull()
    fireEvent.click(
      within(rowOf(NET.toWord.termId)).getByRole('button', { name: termOf(NET.toWord.fromWordId, NET.toWord.termId) }),
    )
    await waitWord(NET.toWord.wordId)
    expect(router.state.historyAction).toBe('REPLACE')
    expect(sheetOf(router.state.location.state)).toEqual({
      kind: 'topic',
      id: NET.toWord.wordId,
      side: null,
      trail: [NET.toWord.fromWordId],
    })
    // シート（Modal）は作り直さない
    expect(detail().closest('.modal')).toBe(sheet)
    expect(sheet.isConnected).toBe(true)
    // 題は進んだ先の言葉の版（1つ前の版）
    expect(within(sheet).getByRole('heading', { level: 2 }).textContent).toBe('11/14（土）20:00版・きょうの話題')
    await waitFor(() => expect(document.activeElement).toBe(within(detail()).getByRole('heading', { level: 3 })))
    const back = await screen.findByTestId('word-back')
    expect(back.dataset.wordId).toBe(NET.toWord.fromWordId)
    expect(screen.getByRole('button', { name: `${wordOf(NET.toWord.fromWordId).word}へ戻る` })).toBe(back)

    // 戻る: 来た道の言葉へ（置き換え）。来た道が空になると「戻る」は出ない
    fireEvent.click(back)
    await waitWord(NET.toWord.fromWordId)
    expect(router.state.historyAction).toBe('REPLACE')
    expect(sheetOf(router.state.location.state)).toEqual({ kind: 'topic', id: NET.toWord.fromWordId, side: null })
    expect(screen.queryByTestId('word-back')).toBeNull()
    expect(detail().closest('.modal')).toBe(sheet)

    // ［×］は今のまま1つ戻る（開く前の所へ。進んだ分の履歴は無い）
    fireEvent.click(within(sheet).getByTestId('modal-close'))
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
    expect(router.state.location.key).toBe('default')
    expect(sheetOf(router.state.location.state)).toBeNull()
  })

  it('本文の中の言葉の印（行き先 word）を押しても、その言葉の詳細へ進む', async () => {
    await startStore()
    const router = renderHost()
    await open(router, NET.toWord.fromWordId)
    const mark = await waitFor(() => {
      const m = detail().querySelector<HTMLElement>(`[data-testid="term-mark"][data-term-id="${NET.toWord.termId}"]`)
      expect(m).not.toBeNull()
      return m!
    })
    expect(mark.dataset.dest).toBe('word')
    fireEvent.click(mark)
    await waitWord(NET.toWord.wordId)
    expect(sheetOf(router.state.location.state)?.trail).toEqual([NET.toWord.fromWordId])
  })

  it('前の言葉から（「〇〇（M/D）」）を押すと、その前の版の言葉の詳細へ進み、戻ると元の言葉', async () => {
    await startStore()
    const router = renderHost()
    await open(router, NET.deepen.wordId)
    const link = await screen.findByTestId('word-backlink')
    expect(link.dataset.wordId).toBe(NET.deepen.fromWordId)
    expect(link.textContent).toBe(`${wordOf(NET.deepen.fromWordId).word}（11/14）`)
    fireEvent.click(link)
    await waitWord(NET.deepen.fromWordId)
    expect(sheetOf(router.state.location.state)?.trail).toEqual([NET.deepen.wordId])
    fireEvent.click(await screen.findByRole('button', { name: `${wordOf(NET.deepen.wordId).word}へ戻る` }))
    await waitWord(NET.deepen.wordId)
  })

  it('L のパネルでも同じ（パネルは同じ物のまま・一覧は inert にしない）。Esc は今のまま閉じる', async () => {
    setTestWidth(TEST_WIDTHS.L)
    await startStore()
    const router = renderHost(['/'], { lane: true })
    await open(router, NET.toWord.fromWordId, 'right')
    await netReady()
    expect(detail().getAttribute('data-mode')).toBe('panel')
    const panel = detail().closest('.topic-panel') as HTMLElement
    fireEvent.click(
      within(rowOf(NET.toWord.termId)).getByRole('button', { name: termOf(NET.toWord.fromWordId, NET.toWord.termId) }),
    )
    await waitWord(NET.toWord.wordId)
    expect(detail().getAttribute('data-mode')).toBe('panel')
    expect(detail().closest('.topic-panel')).toBe(panel)
    expect(sheetOf(router.state.location.state)).toMatchObject({ side: 'right', trail: [NET.toWord.fromWordId] })
    expect(screen.getByTestId('list').inert).toBeFalsy()
    await waitFor(() => expect(document.activeElement).toBe(within(detail()).getByRole('heading', { level: 3 })))
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
    expect(router.state.location.key).toBe('default')
  })

  it('読み込み直した後も、来た道の言葉の名前を端末から読んで「← 〇〇へ戻る」を出し、戻れる', async () => {
    await startStore()
    const old = {
      sheet: { kind: 'topic', id: NET.toWord.wordId, side: null, trail: [NET.toWord.fromWordId] },
      sheetPage: 'old-page',
    }
    const router = renderHost([{ pathname: '/', state: old }])
    await waitFor(() => expect(screen.getByTestId('word-detail').getAttribute('data-word-id')).toBe(NET.toWord.wordId))
    // 開き直した印にも来た道を残す
    expect(sheetOf(router.state.location.state)?.trail).toEqual([NET.toWord.fromWordId])
    const back = await screen.findByRole('button', { name: `${wordOf(NET.toWord.fromWordId).word}へ戻る` })
    fireEvent.click(back)
    await waitWord(NET.toWord.fromWordId)
  })

  it('来た道の言葉が端末で出せない（30日の外・無い）時は「戻る」を出さない', async () => {
    await startStore()
    const router = renderHost()
    await open(router, NET.toWord.fromWordId)
    await act(async () => {
      void router.navigate('/', {
        replace: true,
        state: {
          ...(router.state.location.state as object),
          sheet: { kind: 'topic', id: NET.toWord.fromWordId, side: null, trail: ['2026-10-01-12-zzzzzzzz'] },
        },
      })
    })
    await netReady()
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(screen.queryByTestId('word-back')).toBeNull()
  })
})

/** トップのカードの形（押すと openTopic(id, { side: 'right' })。今のトップ src/features/top/TopPage.tsx と同じ）と、右の置き場の差し込み口 */
function CardsLike({ ids }: { ids: readonly string[] }): JSX.Element {
  const { openTopic } = useTopicSheet()
  return (
    <div data-testid="top-like">
      <ol data-testid="list">
        {ids.map((id) => (
          <li key={id} data-testid="word-card" data-word-id={id}>
            <button type="button" className="word-card-open" onClick={() => openTopic(id, { side: 'right' })}>
              {id}
            </button>
          </li>
        ))}
      </ol>
      <div className="top-panel-lane">
        <PanelSlot side="right" />
      </div>
    </div>
  )
}

function renderCards(ids: readonly string[]): SheetRouter {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: (
          <>
            <CardsLike ids={ids} />
            <TopicHost />
          </>
        ),
      },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
  return router as unknown as SheetRouter
}

const cardButton = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="word-card"][data-word-id="${id}"] .word-card-open`)!

/** カードを押す（ブラウザと同じく、押したボタンにフォーカスを置いてから） */
async function pressCard(id: string) {
  cardButton(id).focus()
  await act(async () => {
    fireEvent.click(cardButton(id))
  })
  await waitWord(id)
  // 中身が出ると見出しへ（フォーカスはパネルの中）
  await waitFor(() => expect(document.activeElement).toBe(within(detail()).getByRole('heading', { level: 3 })))
}

describe('閉じた時のフォーカス（外から開き直した時・来た道。設計: 段階2の 2. の「閉じた時は開いたカードの見出しのボタンへ」）', () => {
  const NEWEST_IDS = MONTH.editions[MONTH.editions.length - 1].topics.map((t) => t.id)

  it('L: パネルを出したまま別のカードで開き直すと、閉じた時はその時に押したカードへ戻す（最初に開いたカードではない）', async () => {
    setTestWidth(TEST_WIDTHS.L)
    await startStore()
    renderCards(NEWEST_IDS)
    const [a, , c] = NEWEST_IDS
    await pressCard(a)
    await pressCard(c)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
    expect(document.activeElement).toBe(cardButton(c))
  })

  it('L: 言葉から進んだ後に別のカードで開き直す（来た道は空に戻る）と、パネルを作り直し、閉じた時はそのカードへ戻す', async () => {
    setTestWidth(TEST_WIDTHS.L)
    await startStore()
    const router = renderCards(NEWEST_IDS)
    const start = NET.toWord.fromWordId
    const other = NEWEST_IDS.find((id) => id !== start)!
    await pressCard(start)
    await netReady()
    const panel = detail().closest('.topic-panel') as HTMLElement
    fireEvent.click(within(rowOf(NET.toWord.termId)).getByRole('button', { name: termOf(start, NET.toWord.termId) }))
    await waitWord(NET.toWord.wordId)
    // 進む間は同じパネル
    expect(detail().closest('.topic-panel')).toBe(panel)
    // 進んだ先の見出しへフォーカスが移るのを待ってから、別のカードを押す（移るのは描いた後の effect。読み手がその間に一覧へ移った時は、
    // 下のテストで見る）
    await waitFor(() => expect(document.activeElement).toBe(within(detail()).getByRole('heading', { level: 3 })))
    await pressCard(other)
    expect(sheetOf(router.state.location.state)).toEqual({ kind: 'topic', id: other, side: 'right' })
    expect(screen.queryByTestId('word-back')).toBeNull()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
    expect(document.activeElement).toBe(cardButton(other))
  })

  it('L: 言葉から進んだ先を読む間に一覧のカードへフォーカスを移すと、読み終えても見出しへ引き戻さない。そのカードで開き直すと、閉じた時はそのカードへ戻す', async () => {
    setTestWidth(TEST_WIDTHS.L)
    await startStore()
    const router = renderCards(NEWEST_IDS)
    const start = NET.toWord.fromWordId
    const other = NEWEST_IDS.find((id) => id !== start)!
    await pressCard(start)
    await netReady()
    fireEvent.click(within(rowOf(NET.toWord.termId)).getByRole('button', { name: termOf(start, NET.toWord.termId) }))
    // 進んだ先は1つ前の版の言葉なので、端末から読む間は中身が無い（「読み込み中…」）。その間に読み手が一覧のカードへ移る
    expect(screen.queryByTestId('word-detail')).toBeNull()
    cardButton(other).focus()
    await waitWord(NET.toWord.wordId)
    // 描いた後の effect が動き終えた後も、フォーカスは読み手が移したカードのまま（パネルの見出しへ引き戻さない）
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
    expect(document.activeElement).toBe(cardButton(other))
    // そのカードで開き直す（パネルを作り直す）と、閉じた時はそのカードへ戻す（最初に開いたカードではない）
    await pressCard(other)
    expect(sheetOf(router.state.location.state)).toEqual({ kind: 'topic', id: other, side: 'right' })
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
    expect(document.activeElement).toBe(cardButton(other))
  })

  it('閉じた時に開いた所へ戻せず、今の言葉のカードも無い（進んだ先の前の版の言葉）時は、来た道の最初の言葉のカードへ戻す', async () => {
    // jsdom は checkVisibility を持たないので、どれも見えている物にする（src/features/topic/TopicHost.test.tsx と同じ）
    const had = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'checkVisibility')
    Object.defineProperty(HTMLElement.prototype, 'checkVisibility', { value: () => true, configurable: true })
    try {
      await startStore()
      const start = NET.toWord.fromWordId
      // カードは今の版の言葉だけ（進んだ先の1つ前の版の言葉のカードは無い）
      const router = renderCards(NEWEST_IDS)
      expect(NEWEST_IDS).not.toContain(NET.toWord.wordId)
      // 開発用のフックで開く（カードを押していないので、シートが戻す開いた所は無い）
      ;(document.activeElement as HTMLElement | null)?.blur()
      await open(router, start)
      await netReady()
      fireEvent.click(within(rowOf(NET.toWord.termId)).getByRole('button', { name: termOf(start, NET.toWord.termId) }))
      await waitWord(NET.toWord.wordId)
      fireEvent.click(screen.getByTestId('modal-close'))
      await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
      await waitFor(() => expect(document.activeElement).toBe(cardButton(start)))
    } finally {
      if (had) Object.defineProperty(HTMLElement.prototype, 'checkVisibility', had)
      else Reflect.deleteProperty(HTMLElement.prototype, 'checkVisibility')
    }
  })
})

describe('見た版（追いつき。docs/SPEC.md の 7.4 の reads.seen）', () => {
  it('外から開いた言葉は、その版も見たにする。言葉から前の版の言葉へ進んでも、その版は見たにしない（既読だけ）', async () => {
    await startStore()
    const router = renderHost()
    const start = wordOf(NET.toWord.fromWordId)
    const target = wordOf(NET.toWord.wordId)
    expect(target.editionId).not.toBe(start.editionId)
    await open(router, start.id)
    await netReady()
    await waitFor(() => expect(useApp.getState().user.reads[start.editionId]).toMatchObject({ seen: true }))
    expect(useApp.getState().user.reads[target.editionId]).toBeUndefined()
    fireEvent.click(within(rowOf(NET.toWord.termId)).getByRole('button', { name: termOf(start.id, NET.toWord.termId) }))
    await waitWord(target.id)
    await waitFor(() =>
      expect(useApp.getState().user.reads[target.editionId]).toMatchObject({ topicIds: [target.id], seen: false }),
    )
    // 前の言葉から（いちばん新しい版の4位 → 1つ前の版の1位）も同じ
    fireEvent.click(screen.getByTestId('modal-close'))
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
    await open(router, NET.deepen.wordId)
    fireEvent.click(await screen.findByTestId('word-backlink'))
    await waitWord(NET.deepen.fromWordId)
    await waitFor(() => expect(useApp.getState().user.reads[target.editionId]?.topicIds).toContain(NET.deepen.fromWordId))
    expect(useApp.getState().user.reads[target.editionId]?.seen).toBe(false)
  })
})

describe('言葉の箱（まだ詳しく取り上げていない語。作り直しの設計の 3.4 の 3.）', () => {
  it('S: つながる言葉の語で箱を開く（一行の説明・決まった文・探すリンク）。Esc は箱だけを閉じ（シートは閉じない）、語へフォーカスを戻す', async () => {
    await startStore()
    const router = renderHost()
    await open(router, NET.notYet.fromWordId)
    await netReady()
    const term = termOf(NET.notYet.fromWordId, NET.notYet.termId)
    const button = within(rowOf(NET.notYet.termId)).getByRole('button', { name: term })
    fireEvent.click(button)
    const box = within(rowOf(NET.notYet.termId)).getByTestId('term-note')
    expect(box.textContent).toContain(FIXED_TEXTS.relatedNotYet)
    expect(within(box).getAllByTestId('term-note-search')).toHaveLength(2)
    // 箱を開いても行き先は替わらない
    expect(sheetOf(router.state.location.state)).toEqual({ kind: 'topic', id: NET.notYet.fromWordId, side: null })
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('term-note')).toBeNull())
    expect(screen.getByTestId('word-detail')).toBeTruthy()
    expect(document.activeElement).toBe(button)
    // 箱が無い時の Esc はシートを閉じる
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
  })

  it('L のパネル: 本文の中の言葉の印（note）で箱を開き、Esc は箱だけを閉じる', async () => {
    setTestWidth(TEST_WIDTHS.L)
    await startStore()
    const router = renderHost(['/'], { lane: true })
    await open(router, NET.notYet.fromWordId, 'right')
    const mark = await waitFor(() => {
      const m = detail().querySelector<HTMLElement>('[data-testid="term-mark"][data-dest="note"]')
      expect(m).not.toBeNull()
      return m!
    })
    fireEvent.click(mark)
    expect(screen.getByTestId('term-note').dataset.termId).toBe(mark.dataset.termId)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('term-note')).toBeNull())
    expect(detail().getAttribute('data-mode')).toBe('panel')
    expect(document.activeElement).toBe(mark)
  })
})

describe('押した事・進んだ事・開いた箱は何も記録しない（D21）', () => {
  it('箱を開く・閉じる・本文の印・つながる言葉・前の言葉から・戻るで、書くのは「詳細を開いた言葉の既読」だけ。知ってる・localStorage は書かない', async () => {
    await startStore()
    const router = renderHost()
    const start = NET.toWord.fromWordId
    await open(router, start)
    await netReady()
    await waitFor(() => expect(vi.mocked(markRead)).toHaveBeenCalledTimes(1))
    expect(vi.mocked(markRead)).toHaveBeenLastCalledWith(wordOf(start).editionId, start, { seen: true })
    await flushNow()
    const recordsAt = () => JSON.parse(JSON.stringify(getRawUserRecords())) as ReturnType<typeof getRawUserRecords>
    const before = recordsAt()
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    try {
      // 箱を開く・閉じる（つながる言葉の行・本文の中の印）
      const notes = [...detail().querySelectorAll<HTMLElement>('[data-testid="word-related"][data-dest="note"]')]
      expect(notes.length).toBeGreaterThan(0)
      const relatedButton = notes[0].querySelector('button.word-related-term') as HTMLElement
      fireEvent.click(relatedButton)
      expect(screen.getByTestId('term-note')).toBeTruthy()
      fireEvent.click(relatedButton)
      const noteMark = detail().querySelector<HTMLElement>('[data-testid="term-mark"][data-dest="note"]')!
      fireEvent.click(noteMark)
      fireEvent.keyDown(document.body, { key: 'Escape' })
      await waitFor(() => expect(screen.queryByTestId('term-note')).toBeNull())
      await flushNow()
      expect(vi.mocked(markRead)).toHaveBeenCalledTimes(1)
      expect(recordsAt()).toEqual(before)

      // 進む（本文の印 → 前の版の言葉）: 書くのはその言葉の既読（詳細を開いた言葉）だけ
      fireEvent.click(detail().querySelector<HTMLElement>(`[data-testid="term-mark"][data-term-id="${NET.toWord.termId}"]`)!)
      await waitWord(NET.toWord.wordId)
      const target = wordOf(NET.toWord.wordId)
      await waitFor(() => expect(vi.mocked(markRead)).toHaveBeenCalledTimes(2))
      // 進んだ先の版は見たにしない（見たは「その版の一覧を見たか」。docs/SPEC.md の 7.4）
      expect(vi.mocked(markRead)).toHaveBeenLastCalledWith(target.editionId, target.id, { seen: false })
      // 戻る（もう既読の言葉）
      fireEvent.click(await screen.findByTestId('word-back'))
      await waitWord(start)
      await flushNow()
      const after = recordsAt()
      expect(after.knownTerms).toEqual(before.knownTerms)
      // 進んだ先の版（1つ前の版）は、その言葉の既読だけ（見たにしない）
      expect(after.reads[target.editionId]).toMatchObject({ topicIds: [target.id], seen: false })
      // 既読は、詳細を開いた2つの言葉の分だけ
      const readIds = (r: typeof before) =>
        Object.values(r.reads)
          .flatMap((m) => (m as unknown as { topicIds: string[] }).topicIds)
          .sort()
      expect(readIds(after)).toEqual([...readIds(before), target.id].sort())
      expect(vi.mocked(markRead).mock.calls.every(([, id]) => id === start || id === target.id)).toBe(true)
      expect(vi.mocked(markSeen)).not.toHaveBeenCalled()
      expect(vi.mocked(know)).not.toHaveBeenCalled()
      expect(vi.mocked(unknow)).not.toHaveBeenCalled()
      expect(setItem).not.toHaveBeenCalled()
      // 閉じても（押した［知ってる］が無いので）何も足さない
      fireEvent.click(screen.getByTestId('modal-close'))
      await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
      await flushNow()
      expect(vi.mocked(know)).not.toHaveBeenCalled()
      expect(recordsAt().knownTerms).toEqual(before.knownTerms)
      expect(setItem).not.toHaveBeenCalled()
    } finally {
      setItem.mockRestore()
    }
  })

  it('箱の中の［知ってる］は、ほかの［知ってる］と同じく閉じた時に書く（押した語だけ。進んだ先の言葉では「知ってる」の印）', async () => {
    await startStore()
    const router = renderHost()
    await open(router, NET.notYet.fromWordId)
    await netReady()
    const term = termOf(NET.notYet.fromWordId, NET.notYet.termId)
    fireEvent.click(within(rowOf(NET.notYet.termId)).getByRole('button', { name: term }))
    const box = screen.getByTestId('term-note')
    // 箱の中と行の［知ってる］は同じ語（どちらを押しても同じ）
    fireEvent.click(within(box).getByRole('button', { name: knownPressLabel(term) }))
    expect(rowOf(NET.notYet.termId).querySelectorAll('.term-known-done').length).toBeGreaterThanOrEqual(1)
    expect(vi.mocked(know)).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('modal-close'))
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
    expect(vi.mocked(know)).toHaveBeenCalledTimes(1)
    expect(useApp.getState().user.knownTerms[NET.notYet.termId]).toMatchObject({ on: true, term })
  })

  it('進むと、前の言葉で押した［知ってる］を書く（言葉ごとの部品が替わる）。進んだ先でその語は「知ってる」の印', async () => {
    await startStore()
    const router = renderHost()
    // 進む前の言葉と進んだ先の言葉は、同じつながる言葉を1つ持つ（作り物の版の AI・デジタルの語どうし）
    await open(router, NET.toWord.fromWordId)
    await netReady()
    const shared = wordOf(NET.toWord.fromWordId).related.find((r) =>
      wordOf(NET.toWord.wordId).related.some((x) => x.termId === r.termId),
    )!
    expect(shared).toBeTruthy()
    fireEvent.click(within(rowOf(shared.termId)).getByTestId('term-known'))
    expect(vi.mocked(know)).not.toHaveBeenCalled()
    fireEvent.click(
      within(rowOf(NET.toWord.termId)).getByRole('button', { name: termOf(NET.toWord.fromWordId, NET.toWord.termId) }),
    )
    await waitWord(NET.toWord.wordId)
    await waitFor(() => expect(vi.mocked(know)).toHaveBeenCalledTimes(1))
    expect(vi.mocked(know)).toHaveBeenLastCalledWith({ termId: shared.termId, term: shared.term, asOf: shared.asOf })
    expect(rowOf(shared.termId).querySelector('.term-known-mark')).not.toBeNull()
  })
})
