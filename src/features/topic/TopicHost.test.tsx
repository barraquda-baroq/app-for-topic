// 言葉の詳細を出す所（docs/SPEC.md の 9. の「詳細」・14.5。設計: 段階2の 1.9・1.13・2.・4.1・作り直しの設計の 3.1〜3.3・3.6）: 履歴の
// state.sheet を見て、S・M は下からのシート、L はトップの右の差し込み口があれば右のパネル（一覧は inert にしない）・無ければ真ん中の小さな画面。
// 開いた版の言葉はすぐ、ほかの版の言葉は端末から読んで出す（読めなければ閉じる・新しい形の記録は知らせて閉じる）。開いた時に既読と見たを
// 1回で書く。読み込み直した後は、読めれば開き直し、読めなければ閉じる。［知ってる］（見出しの語・つながる言葉の行）は閉じた時に書き、
// ［取り消す］は書かない（前が on: true の古い asOf の語でも、記録は押す前のまま）。ページが裏になると書き、その後は［取り消す］を出さない。
// 閉じずにほかの言葉へ替えると、前の言葉で押した語は次の言葉で「知ってる」の印。クリップは何も記録しない。
// 端末の中の保存先（Dexie。fake-indexeddb）とストアは本物。作り物の版だけを使う（中身はすべて作り物）
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { JSX } from 'react'
import { createMemoryRouter, RouterProvider, type InitialEntry } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPersistence, type AnyRecord, type Persistence } from '../../db/persistence'
import { FIXED_TEXTS } from '../../domain/fixedTexts'
import { editionIdOfRecordId } from '../../domain/ids'
import {
  flushNow,
  getRawUserRecords,
  initStore,
  know,
  openEdition,
  resetStoreForTests,
  setTopicOutlets,
  useApp,
} from '../../store/appStore'
import { openTopicSheet, type SheetRouter } from '../../store/devActions'
import { markDraftClean, markDraftDirty } from '../../store/draftRegistry'
import { installLeaveHandlers } from '../../store/lifecycle'
import { useToasts } from '../../store/uiStore'
import { fakeRecordsOf, makeFakeMonth, type FakeMonth } from '../../test/fixtures/fakeEditions'
import { FAKE_OUTLETS } from '../../test/fixtures/fakeOutlets'
import { setTestWidth, TEST_WIDTHS } from '../../test/width'
import { PAGE_ID, PanelSlot, resetSheetsForTests, sheetOf, usePanelSlots, type PanelSide } from './sheets'
import { TopicHost, wordTitle } from './TopicHost'
import { DETAIL_TEXTS, KNOWN_TEXTS, knownUndoLabel } from './wordTexts'

/** 2026-11-15（日）14:10 日本時間（いちばん新しい版は 11/15 12:00版。その訂正の後） */
const NOW = Date.parse('2026-11-15T14:10:00+09:00')
const MONTH = makeFakeMonth({ until: '2026-11-15', untilSlot: '12', days: 3, seed: 'topic-host', extras: ['newerTopic'] })
const NEWEST = MONTH.editions[MONTH.editions.length - 1]
/** 1つ前の版（11/14 20:00版） */
const PREV = MONTH.editions[MONTH.editions.length - 2]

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
  vi.useRealTimers()
})

/** 作り物の版を受け取った物として端末に入れ、ストアを始めてトップ（いちばん新しい出せる版）を開く */
async function startStore(month: FakeMonth = MONTH): Promise<Persistence> {
  const p = createPersistence(`topic-host-${Math.random().toString(36).slice(2)}`)
  stores.push(p)
  await p.applyRemote(
    fakeRecordsOf(month)
      .filter((r) => r.table !== 'termPacks')
      .map((r) => ({ table: r.table, id: r.record.id, record: r.record as unknown as AnyRecord })),
  )
  setTopicOutlets(FAKE_OUTLETS)
  await initStore(p)
  await openEdition(null)
  return p
}

/** L のトップの形: 一覧と、右の置き場の差し込み口（作り直しの設計の 3.2） */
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
  return screen.findByTestId('word-detail')
}

const wordIdAt = (rank: number) => NEWEST.topics[rank - 1].id
const detailId = () => screen.getByTestId('word-detail').getAttribute('data-word-id')

describe('出し方と開け閉め（設計: 段階2の 1.9・2.・作り直しの設計の 3.2）', () => {
  it('S: 開いた版の言葉は下からのシート（題は版と種類・見出しへフォーカス・下の帯に［クリップ］）。［×］で閉じると1つ戻る', async () => {
    await startStore()
    const router = renderHost()
    const id = wordIdAt(1)
    const detail = await open(router, id)
    expect(detail.getAttribute('data-mode')).toBe('sheet')
    const sheet = detail.closest('.modal') as HTMLElement
    expect(sheet.classList.contains('topic-sheet')).toBe(true)
    expect(within(sheet).getByRole('heading', { level: 2 }).textContent).toBe('11/15（日）12:00版・きょうの話題')
    expect(document.activeElement).toBe(within(detail).getByRole('heading', { level: 3 }))
    expect(within(sheet.querySelector('.modal-foot') as HTMLElement).getByTestId('topic-clip')).toBeTruthy()
    fireEvent.click(within(sheet).getByTestId('modal-close'))
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
    expect(sheetOf(router.state.location.state)).toBeNull()
    expect(router.state.historyAction).toBe('POP')
  })

  it('題は「版・種類」（定番は「知っておきたい言葉」。読む間は版だけ）', () => {
    expect(wordTitle(wordIdAt(4), { editionId: NEWEST.edition.id, kind: 'staple' })).toBe(
      '11/15（日）12:00版・知っておきたい言葉',
    )
    expect(wordTitle(wordIdAt(4), null)).toBe('11/15（日）12:00版')
    expect(wordTitle(wordIdAt(4), { editionId: NEWEST.edition.id, kind: 'season' })).toBe('11/15（日）12:00版')
  })

  it('開いた時に、その言葉を既読にし、その版を見たにする（1回で書く）', async () => {
    await startStore()
    const router = renderHost()
    const id = wordIdAt(4)
    await open(router, id)
    await waitFor(() => expect(useApp.getState().user.reads[NEWEST.edition.id]).toMatchObject({ topicIds: [id], seen: true }))
  })

  it('L で右の差し込み口があれば右のパネル（一覧は inert にしない）。Esc で閉じる', async () => {
    setTestWidth(TEST_WIDTHS.L)
    await startStore()
    const router = renderHost(['/'], { lane: true })
    const detail = await open(router, wordIdAt(1), 'right')
    expect(detail.getAttribute('data-mode')).toBe('panel')
    expect(detail.closest('[data-testid="panel-slot"]')?.getAttribute('data-side')).toBe('right')
    expect(document.querySelector('.modal')).toBeNull()
    expect(screen.getByTestId('list').inert).toBeFalsy()
    expect(screen.getByTestId('word-close')).toBeTruthy()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
  })

  it('L で side が null（差し込み口の無い画面）は真ん中の小さな画面。S・M は差し込み口があってもシート', async () => {
    setTestWidth(TEST_WIDTHS.L)
    await startStore()
    const router = renderHost(['/'], { lane: true })
    const detail = await open(router, wordIdAt(2), null)
    expect(detail.getAttribute('data-mode')).toBe('sheet')
    expect(detail.closest('.modal')).toBeTruthy()
    cleanup()
    setTestWidth(TEST_WIDTHS.M)
    const r2 = renderHost(['/'], { lane: true })
    const d2 = await open(r2, wordIdAt(2), 'right')
    expect(d2.getAttribute('data-mode')).toBe('sheet')
  })

  it('ほかの版の言葉は端末から読む（訂正もその言葉の分）。読めない言葉は開かずに閉じる', async () => {
    await startStore()
    const router = renderHost()
    const id = MONTH.scenes.corrections.once
    expect(editionIdOfRecordId(id)).not.toBe(NEWEST.edition.id)
    const detail = await open(router, id)
    expect(detail.getAttribute('data-word-id')).toBe(id)
    expect(
      within(detail)
        .getAllByTestId('word-correction')
        .map((e) => e.textContent),
    ).toEqual(MONTH.corrections.filter((c) => c.topicId === id).map((c) => `訂正: ${c.text}`))
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(
      /^11\/1[45]（.）\d\d:00版・(きょうの話題|知っておきたい言葉)$/,
    )
    await act(async () => {
      router.navigate(-1)
    })
    const missing = `${NEWEST.edition.id}-zzzzzzzz`
    await act(async () => {
      openTopicSheet(router, missing, null)
    })
    await waitFor(() => expect(sheetOf(router.state.location.state)).toBeNull())
    expect(screen.queryByTestId('word-detail')).toBeNull()
  })

  it('新しい形の記録（v: 3）の言葉は「新しい形の記録（アプリを更新してください）」と知らせて閉じる', async () => {
    await startStore()
    const router = renderHost()
    const id = MONTH.scenes.extras!.newerTopic!
    await act(async () => {
      openTopicSheet(router, id, null)
    })
    await waitFor(() => expect(sheetOf(router.state.location.state)).toBeNull())
    expect(screen.queryByTestId('word-detail')).toBeNull()
    expect(useToasts.getState().toasts.map((t) => t.message)).toEqual([FIXED_TEXTS.newerRecord])
  })

  // 端末の保存先が誤りを返す時（iPhone で裏から戻った直後の IndexedDB の接続切れなど）も、読めない時と同じく閉じる（設計: 段階2の 1.9）。
  // 拒否を受けないと「読み込み中…」のまま止まる
  it('端末から言葉を読めない（保存先が誤りを返す）時は、「読み込み中…」のまま止めずに閉じる', async () => {
    const p = await startStore()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      vi.spyOn(p, 'getTopics').mockRejectedValue(new Error('端末の保存先を読めません（作り物の誤り）'))
      const router = renderHost()
      // ほかの版の言葉（開いた版に無いので、端末から読む）
      await act(async () => {
        openTopicSheet(router, PREV.topics[0].id, null)
      })
      await waitFor(() => expect(sheetOf(router.state.location.state)).toBeNull())
      expect(document.querySelector('.modal.topic-sheet')).toBeNull()
      expect(screen.queryByText(DETAIL_TEXTS.loading)).toBeNull()
      expect(warn).toHaveBeenCalledWith('言葉を端末から読めませんでした', expect.any(Error))
    } finally {
      warn.mockRestore()
    }
  })

  it('閉じた時に開いた所へ戻せない（フォーカスがどこにも無い）時は、同じ言葉の見えているカードの見出しのボタンへ戻す', async () => {
    // jsdom は checkVisibility を持たないので、見えるかどうかを data-shown で決める（src/ui/Modal.test.tsx と同じ）
    const before = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'checkVisibility')
    Object.defineProperty(HTMLElement.prototype, 'checkVisibility', {
      value(this: HTMLElement) {
        return this.closest('[data-shown="false"]') === null
      },
      configurable: true,
    })
    try {
      await startStore()
      const id = wordIdAt(4)
      // 同じ言葉のカードが追いつきの画面などで2つあり、1つ目は「既読 n件」に畳んでいて見えない
      const card = (shown: boolean, label: string) => (
        <article data-testid="word-card" data-word-id={id} data-shown={String(shown)}>
          <h3>
            <button type="button" className="word-card-open">
              {label}
            </button>
          </h3>
        </article>
      )
      const router = createMemoryRouter(
        [
          {
            path: '*',
            element: (
              <>
                {card(false, '畳んだカード')}
                {card(true, '見えるカード')}
                <TopicHost />
              </>
            ),
          },
        ],
        { initialEntries: ['/'] },
      )
      render(<RouterProvider router={router} />)
      // 開発用のフックで開く（カードを押していないので、開いた所はどこにも無い）
      ;(document.activeElement as HTMLElement | null)?.blur()
      await open(router as unknown as SheetRouter, id)
      fireEvent.click(screen.getByTestId('modal-close'))
      await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: '見えるカード' })))
    } finally {
      if (before) Object.defineProperty(HTMLElement.prototype, 'checkVisibility', before)
      else Reflect.deleteProperty(HTMLElement.prototype, 'checkVisibility')
    }
  })

  it('もう開いている時に別の言葉を開くと、同じシートの中身を替える（置き換え。履歴を増やさない）', async () => {
    await startStore()
    const router = renderHost()
    await open(router, wordIdAt(1))
    await act(async () => {
      openTopicSheet(router, wordIdAt(3), null)
    })
    await waitFor(() => expect(detailId()).toBe(wordIdAt(3)))
    expect(router.state.historyAction).toBe('REPLACE')
  })
})

describe('読み込み直した後（設計: 段階2の 2.）', () => {
  it('前のページの state.sheet は、端末の中を読み終えて言葉を読めれば開き直す（このページの印に替える）', async () => {
    const id = wordIdAt(3)
    const router = renderHost([{ pathname: '/', state: { sheet: { kind: 'topic', id, side: null }, sheetPage: 'old-page' } }])
    expect(screen.queryByTestId('word-detail')).toBeNull()
    await act(async () => {
      await startStore()
    })
    expect((await screen.findByTestId('word-detail')).getAttribute('data-word-id')).toBe(id)
    expect((router.state.location.state as { sheetPage?: string }).sheetPage).toBe(PAGE_ID)
  })

  it('読めない言葉（端末に無い）なら開かずに印を外す', async () => {
    const id = `${NEWEST.edition.id}-zzzzzzzz`
    const router = renderHost([{ pathname: '/', state: { sheet: { kind: 'topic', id, side: null }, sheetPage: 'old-page' } }])
    await act(async () => {
      await startStore()
    })
    await waitFor(() => expect(sheetOf(router.state.location.state)).toBeNull())
    expect(screen.queryByTestId('word-detail')).toBeNull()
  })
})

describe('［知ってる］は閉じた時に書く（設計: 段階2の 1.13・作り直しの設計の 3.6）', () => {
  const word = NEWEST.topics[1]
  /** 見出しの所 */
  const head = () => screen.getByTestId('word-detail').querySelector('.word-head') as HTMLElement
  /** つながる言葉の、その語の行 */
  const rowOf = (termId: string) =>
    screen.getByTestId('word-detail').querySelector(`[data-testid="word-related"][data-term-id="${termId}"]`) as HTMLElement

  it('見出しの［知ってる］は押しても書かず、閉じた時に書く。開き直すと「知ってる」の印（押す所ではない）', async () => {
    await startStore()
    const router = renderHost()
    await open(router, word.id)
    fireEvent.click(within(head()).getByTestId('term-known'))
    expect(head().textContent).toContain(KNOWN_TEXTS.pressed)
    expect(useApp.getState().user.knownTerms[word.termId]).toBeUndefined()
    fireEvent.click(screen.getByTestId('modal-close'))
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
    expect(useApp.getState().user.knownTerms[word.termId]).toMatchObject({ on: true, term: word.word, asOf: word.asOf })
    await open(router, word.id)
    expect(head().querySelector('.term-known-mark')?.textContent).toBe(KNOWN_TEXTS.known)
    expect(within(head()).queryByTestId('term-known')).toBeNull()
  })

  it('つながる言葉の行の［知ってる］は、その語の今の asOf（RelatedWord.asOf）で書く。［取り消す］は書かない', async () => {
    await startStore()
    const router = renderHost()
    await open(router, word.id)
    const [r0, r1] = word.related
    fireEvent.click(within(rowOf(r0.termId)).getByTestId('term-known'))
    fireEvent.click(within(rowOf(r1.termId)).getByTestId('term-known'))
    fireEvent.click(within(rowOf(r1.termId)).getByRole('button', { name: knownUndoLabel(r1.term) }))
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
    expect(useApp.getState().user.knownTerms[r0.termId]).toMatchObject({ on: true, term: r0.term, asOf: r0.asOf })
    expect(useApp.getState().user.knownTerms[r1.termId]).toBeUndefined()
  })

  it('前が on: true（古い asOf）の時期で変わる語を新しい言葉で押して取り消すと、記録は押す前のまま', async () => {
    await startStore()
    const { termId, key, asOfBefore, asOfAfter } = MONTH.scenes.changingTerm
    expect(know({ termId, term: key, asOf: asOfBefore }).ok).toBe(true)
    await flushNow()
    const before = getRawUserRecords().knownTerms[termId]
    expect(before).toMatchObject({ on: true, asOf: asOfBefore })
    const router = renderHost()
    // いちばん新しい版の4位は、その語を見出しにして説明が新しい（asOfAfter）ので、知ってるにしていても、もう一度［知ってる］が出る
    const changed = NEWEST.topics.find((t) => t.termId === termId)!
    expect(changed.asOf).toBe(asOfAfter)
    await open(router, changed.id)
    fireEvent.click(within(head()).getByTestId('term-known'))
    fireEvent.click(within(head()).getByRole('button', { name: knownUndoLabel(changed.word) }))
    fireEvent.click(screen.getByTestId('modal-close'))
    await waitFor(() => expect(screen.queryByTestId('word-detail')).toBeNull())
    await flushNow()
    expect(getRawUserRecords().knownTerms[termId]).toEqual(before)
  })

  it('ページが裏になると書き、その後は「知ってるにしました」だけ（［取り消す］を出さない）', async () => {
    await startStore()
    const router = renderHost()
    await open(router, word.id)
    fireEvent.click(within(head()).getByTestId('term-known'))
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    visibility.mockRestore()
    expect(useApp.getState().user.knownTerms[word.termId]).toMatchObject({ on: true })
    expect(head().textContent).toContain(KNOWN_TEXTS.pressed)
    expect(within(head()).queryByRole('button', { name: /取り消す/ })).toBeNull()
  })

  // iPhone の Safari はページを離れる時に visibilitychange を送らず pagehide だけの事がある（設計: 段階2の 1.13・8. の 17）。
  // 押した分を失わないよう、pagehide でも書き、端末にも保存する。アプリの保存（src/store/lifecycle.ts の saveBeforeLeave。起動の時に
  // 付ける）より先に書く（capture）ので、saveBeforeLeave が下書きを反映して保存・送信を始める時には、もうストアに入っている
  it('pagehide でも書いて端末に保存し、その後は「知ってるにしました」だけ。アプリの保存（saveBeforeLeave）より先に書く', async () => {
    installLeaveHandlers()
    await startStore()
    const router = renderHost()
    await open(router, word.id)
    fireEvent.click(within(head()).getByTestId('term-known'))
    const atLeave: (boolean | null)[] = []
    const key = Symbol('pagehide-test')
    markDraftDirty(key, () => atLeave.push(useApp.getState().user.knownTerms[word.termId]?.on ?? null))
    try {
      act(() => {
        window.dispatchEvent(new Event('pagehide'))
      })
    } finally {
      markDraftClean(key)
    }
    expect(atLeave).toEqual([true])
    await flushNow()
    expect(getRawUserRecords().knownTerms[word.termId]).toMatchObject({ on: true })
    expect(within(head()).queryByRole('button', { name: /取り消す/ })).toBeNull()
  })

  it('閉じずにほかの言葉へ替えた時も書き、次の言葉では前の言葉で押した語に「知ってる」の印（［取り消す］した語は［知ってる］のまま）', async () => {
    setTestWidth(TEST_WIDTHS.L)
    await startStore()
    const router = renderHost(['/'], { lane: true })
    // 1位と前の版の1位は、同じ一般の語（株価など）をつながる言葉に持つ
    const a = NEWEST.topics[0]
    const b = PREV.topics[0]
    const [shared, other] = a.related.filter((r) => b.related.some((x) => x.termId === r.termId))
    expect(shared && other).toBeTruthy()
    expect((await open(router, a.id, 'right')).getAttribute('data-mode')).toBe('panel')
    fireEvent.click(within(rowOf(shared.termId)).getByTestId('term-known'))
    fireEvent.click(within(rowOf(other.termId)).getByTestId('term-known'))
    fireEvent.click(within(rowOf(other.termId)).getByRole('button', { name: knownUndoLabel(other.term) }))
    await act(async () => {
      openTopicSheet(router, b.id, 'right')
    })
    await waitFor(() => expect(detailId()).toBe(b.id))
    expect(router.state.historyAction).toBe('REPLACE')
    expect(useApp.getState().user.knownTerms[shared.termId]).toMatchObject({ on: true })
    expect(rowOf(shared.termId).querySelector('.term-known-mark')?.textContent).toBe(KNOWN_TEXTS.known)
    expect(within(rowOf(other.termId)).getByTestId('term-known')).toBeTruthy()
    expect(useApp.getState().user.knownTerms[other.termId]).toBeUndefined()
  })
})

describe('クリップは何も記録しない（docs/SPEC.md の 7.6）', () => {
  it('［クリップ］を押しても、ストアのアプリの記録も localStorage も変わらない', async () => {
    await startStore()
    const router = renderHost()
    // 5位は newerTopic の場面で新しい形の記録なので、4位で
    await open(router, wordIdAt(4))
    await flushNow()
    const before = JSON.stringify(getRawUserRecords())
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    try {
      await act(async () => {
        fireEvent.click(screen.getByTestId('topic-clip'))
      })
      expect(writeText).toHaveBeenCalledTimes(1)
      await flushNow()
      expect(JSON.stringify(getRawUserRecords())).toBe(before)
      expect(setItem).not.toHaveBeenCalled()
    } finally {
      setItem.mockRestore()
      Reflect.deleteProperty(navigator, 'clipboard')
    }
  })
})
