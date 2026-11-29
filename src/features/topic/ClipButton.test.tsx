// ［クリップ］（D10・docs/SPEC.md の 7.6・9.・作り直しの設計の 3.7。設計: 段階2の 1.14・4.1）: 押した処理の中で（最初の await の前に）
// navigator.clipboard.writeText を呼ぶ・書けたらお知らせ・断られた時と navigator.clipboard が無い時は文を選んだ窓（読むだけの欄に
// フォーカスし、文を全部選ぶ）・文は clipText(word, corrections, outlets)（ことば・読み・説明の時点・版・一言で・どういうもの？・訂正を
// 足した順・出どころ。なぜ大事？・いま世界では・AI の見方は入れない。出典の書き方は詳細と同じ今の社の一覧から）・何も保存しない
// （Dexie・localStorage・sessionStorage に書かず、ストアのアプリの記録（既読・見た・知ってる）も変えない。ストアの書く口を呼ばない。D21）・
// 言葉が替わる（つながる言葉で進む・戻る。シートは同じまま、ボタンも作り直さない）と、押した時の言葉の文を書く。
// 何も記録しない事は、作り物の版を入れた本物の保存先（Dexie。fake-indexeddb）を読み込んだストアで見る（読み込む前のストアは書く口が
// 断るので、比べが空振りになる。W3c の点検で直した）。作り物の版の言葉はすべて作り物
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPersistence, type AnyRecord, type Persistence } from '../../db/persistence'
import { clipText } from '../../domain/clipText'
import { asOfText } from '../../domain/fixedTexts'
import { repairWord, type ShownWord } from '../../domain/repair'
import {
  flushNow,
  getRawUserRecords,
  initStore,
  know,
  markRead,
  markSeen,
  resetStoreForTests,
  setTopicOutlets,
  unknow,
  useApp,
} from '../../store/appStore'
import { useToasts } from '../../store/uiStore'
import { fakeRecordsOf, makeFakeMonth } from '../../test/fixtures/fakeEditions'
import { FAKE_OUTLETS } from '../../test/fixtures/fakeOutlets'
import { ClipButton } from './ClipButton'
import { CLIP_TEXTS } from './wordTexts'

// ストアの書く口（既読・見た・知ってる）を見張る（中身は本物のまま。押した処理から呼ばれない事を見る。D21）
vi.mock('../../store/appStore', async (importOriginal) => {
  const m = await importOriginal<typeof import('../../store/appStore')>()
  return { ...m, markRead: vi.fn(m.markRead), markSeen: vi.fn(m.markSeen), know: vi.fn(m.know), unknow: vi.fn(m.unknow) }
})

// 詳細と同じく、今の社の一覧（作り物の版では作り物の一覧）で出典の書き方を引く
beforeAll(() => setTopicOutlets(FAKE_OUTLETS))
afterAll(() => setTopicOutlets())

afterEach(() => {
  cleanup()
  useToasts.setState({ toasts: [] })
  Reflect.deleteProperty(navigator, 'clipboard')
  vi.restoreAllMocks()
})

const MONTH = makeFakeMonth({ until: '2026-11-15', untilSlot: '12', days: 3, seed: 'clip-button' })

/** 作り物の言葉の表示用の写し（版をまたいで id で） */
function shownOf(id: string): ShownWord {
  const raw = MONTH.editions.flatMap((e) => e.topics).find((t) => t.id === id)
  const r = repairWord(raw, { outlets: FAKE_OUTLETS })
  if (r.kind !== 'ok') throw new Error('作り物の言葉を写しにできません')
  return r.value
}

/** その言葉の訂正（足した順） */
function correctionsOf(id: string): { text: string }[] {
  return MONTH.corrections
    .filter((c) => c.topicId === id)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((c) => ({ text: c.text }))
}

/** 訂正が2つある言葉（いちばん新しい版の4位。説明の時点のある時期で変わる語・▽▽府と〇〇協会の出典） */
const WORD: ShownWord = shownOf(MONTH.scenes.corrections.twice)
const CORRECTIONS = correctionsOf(WORD.id)
const EXPECTED = clipText(WORD, CORRECTIONS, FAKE_OUTLETS)

function setClipboard(writeText: ((text: string) => Promise<void>) | undefined) {
  Object.defineProperty(navigator, 'clipboard', { value: writeText ? { writeText } : undefined, configurable: true })
}

describe('押した処理の中で書く（iPhone の Safari。設計: 段階2の 8. の 1）', () => {
  it('押した処理の中で（最初の await の前に）writeText を呼び、書けたらお知らせ', async () => {
    const writeText = vi.fn((text: string) => {
      void text
      return Promise.resolve()
    })
    setClipboard(writeText)
    render(<ClipButton word={WORD} corrections={CORRECTIONS} />)
    // fireEvent は押した処理をその場で動かす。await の後で呼んでいれば、ここではまだ呼ばれていない
    fireEvent.click(screen.getByTestId('topic-clip'))
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText).toHaveBeenCalledWith(EXPECTED)
    await waitFor(() => expect(useToasts.getState().toasts.map((t) => t.message)).toEqual([CLIP_TEXTS.copied]))
    expect(screen.queryByTestId('clip-dialog')).toBeNull()
  })

  it('文は今の決め方 A（作り直しの設計の 3.7）: ことば（読み）（説明の時点）・版・一言で・どういうもの？・訂正を足した順・出どころ', () => {
    expect(CORRECTIONS).toHaveLength(2)
    expect(WORD.asOf).not.toBeNull()
    const blocks = EXPECTED.split('\n\n')
    // 頭の行の後ろに、詳細の見出しの横と同じ説明の時点（D26）
    expect(blocks[0].split('\n')[0]).toBe(`${WORD.word}（${WORD.reading}）（${asOfText(WORD.asOf)}）`)
    expect(blocks[0].split('\n')[1]).toBe('2026年11月15日（日）12:00版・知っておきたい言葉')
    expect(blocks[1]).toBe(WORD.oneLine)
    expect(blocks[2].split('\n')[1]).toBe(WORD.what)
    expect(blocks[3]).toBe(CORRECTIONS.map((c) => `訂正: ${c.text}`).join('\n'))
    expect(blocks[4].split('\n')[0]).toBe('出どころ:')
    // なぜ大事？・いま世界では・AI の見方は入れない
    expect(EXPECTED).not.toContain(WORD.why)
    for (const p of WORD.now) if ('text' in p && p.text) expect(EXPECTED).not.toContain(p.text)
    if (WORD.view?.note) expect(EXPECTED).not.toContain(WORD.view.note)
    for (const st of WORD.view?.stances ?? []) expect(EXPECTED).not.toContain(st.text)
  })

  it('出典の書き方は、詳細と同じ今の社の一覧（作り物の版では作り物の一覧）から引く', () => {
    const writeText = vi.fn(() => Promise.resolve())
    setClipboard(writeText)
    render(<ClipButton word={WORD} corrections={[]} />)
    fireEvent.click(screen.getByTestId('topic-clip'))
    expect(writeText).toHaveBeenCalledWith(clipText(WORD, [], FAKE_OUTLETS))
    // ふだんの社の一覧で作った文とは違う（作り物の社の出典の書き方が入る）
    expect(clipText(WORD, [], FAKE_OUTLETS)).not.toBe(clipText(WORD, []))
  })
})

describe('使えない時の窓（docs/SPEC.md の 9.）', () => {
  it('断られた（Promise が拒んだ）時は、文を選んだ窓（読むだけの欄にフォーカスし、全部を選ぶ）', async () => {
    setClipboard(vi.fn(() => Promise.reject(new DOMException('拒否', 'NotAllowedError'))))
    render(<ClipButton word={WORD} corrections={CORRECTIONS} />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('topic-clip'))
    })
    const dialog = await screen.findByTestId('clip-dialog')
    const area = within(dialog).getByRole('textbox') as HTMLTextAreaElement
    expect(area.value).toBe(EXPECTED)
    expect(area.readOnly).toBe(true)
    await waitFor(() => expect(document.activeElement).toBe(area))
    expect([area.selectionStart, area.selectionEnd]).toEqual([0, EXPECTED.length])
    expect(dialog.textContent).toContain(CLIP_TEXTS.dialogNote)
    expect(useToasts.getState().toasts).toEqual([])
  })

  it('navigator.clipboard が無い時も窓。閉じるとクリップのボタンへフォーカスを戻す', async () => {
    setClipboard(undefined)
    render(<ClipButton word={WORD} corrections={[]} />)
    const button = screen.getByTestId('topic-clip')
    await act(async () => {
      fireEvent.click(button)
    })
    const dialog = await screen.findByTestId('clip-dialog')
    expect((within(dialog).getByRole('textbox') as HTMLTextAreaElement).value).toBe(clipText(WORD, [], FAKE_OUTLETS))
    fireEvent.click(within(dialog).getByTestId('modal-close'))
    await waitFor(() => expect(screen.queryByTestId('clip-dialog')).toBeNull())
    expect(document.activeElement).toBe(button)
  })

  it('writeText が投げた時も窓', async () => {
    setClipboard(() => {
      throw new Error('使えません')
    })
    render(<ClipButton word={WORD} corrections={CORRECTIONS} />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('topic-clip'))
    })
    expect(await screen.findByTestId('clip-dialog')).toBeTruthy()
  })

  it('窓を出す前にボタンが消えた（詳細を閉じた）時は、窓を出さない', async () => {
    let reject: (e: Error) => void = () => {}
    setClipboard(vi.fn(() => new Promise<void>((_r, j) => (reject = j))))
    const view = render(<ClipButton word={WORD} corrections={CORRECTIONS} />)
    fireEvent.click(screen.getByTestId('topic-clip'))
    view.unmount()
    await act(async () => reject(new Error('拒否')))
    expect(screen.queryByTestId('clip-dialog')).toBeNull()
  })
})

describe('何も記録しない（docs/SPEC.md の 7.6・D21）', () => {
  /** 2026-11-15（日）14:10 日本時間（作り物の版の30日の内。書く口が既読・見た・知ってるを受け付ける時刻） */
  const NOW = Date.parse('2026-11-15T14:10:00+09:00')
  const writers = [markRead, markSeen, know, unknow].map((f) => vi.mocked(f))
  let p: Persistence | null = null

  // 作り物の版を受け取った物として本物の保存先に入れ、ストアを読み込む（書く口が断らない状態で比べる）
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    p = createPersistence(`clip-button-${Math.random().toString(36).slice(2)}`)
    await p.applyRemote(
      fakeRecordsOf(MONTH)
        .filter((r) => r.table !== 'termPacks')
        .map((r) => ({ table: r.table, id: r.record.id, record: r.record as unknown as AnyRecord })),
    )
    await initStore(p)
    setTopicOutlets(FAKE_OUTLETS)
    await flushNow()
    for (const w of writers) w.mockClear()
  })

  afterEach(() => {
    resetStoreForTests()
    setTopicOutlets(FAKE_OUTLETS)
    p?.close()
    p = null
    vi.useRealTimers()
  })

  /** 記録の全体（JSON。時刻の欄も比べる） */
  const records = async () => {
    await flushNow()
    return JSON.stringify(getRawUserRecords())
  }

  it('localStorage・sessionStorage・IndexedDB に書かず、ストアのアプリの記録（既読・見た・知ってる）も変えない。書く口を呼ばない', async () => {
    expect(useApp.getState().status).toBe('ready')
    // 押す言葉はまだ読んでいない・その版も見ていない・語は知ってるでない（クリップが書けば、記録が変わる）
    expect(getRawUserRecords().reads[WORD.editionId]).toBeUndefined()
    expect(getRawUserRecords().knownTerms[WORD.termId]).toBeUndefined()
    const before = await records()
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const openDb = vi.spyOn(indexedDB, 'open')
    setClipboard(vi.fn(() => Promise.resolve()))
    render(<ClipButton word={WORD} corrections={CORRECTIONS} />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('topic-clip'))
    })
    setClipboard(vi.fn(() => Promise.reject(new Error('拒否'))))
    await act(async () => {
      fireEvent.click(screen.getByTestId('topic-clip'))
    })
    await screen.findByTestId('clip-dialog')
    fireEvent.click(within(screen.getByTestId('clip-dialog')).getByTestId('modal-close'))
    await waitFor(() => expect(screen.queryByTestId('clip-dialog')).toBeNull())
    expect(await records()).toBe(before)
    expect(setItem).not.toHaveBeenCalled()
    expect(openDb).not.toHaveBeenCalled()
    for (const w of writers) expect(w).not.toHaveBeenCalled()
    // 比べが空振りでない事: このストアは、その言葉の既読を受け付ける（受け付ければ記録が変わる）
    expect(markRead(WORD.editionId, WORD.id, { seen: true })).toMatchObject({ ok: true, changed: true })
    expect(await records()).not.toBe(before)
  })

  it('言葉が替わる（つながる言葉で進む・戻る。ボタンは作り直さない）と、押した時の言葉の文を書く。どの言葉で押しても記録を変えない', async () => {
    const net = MONTH.scenes.net.toWord
    const from = shownOf(net.fromWordId)
    const to = shownOf(net.wordId)
    expect(to.editionId).not.toBe(from.editionId)
    const fromText = clipText(from, correctionsOf(from.id), FAKE_OUTLETS)
    const toText = clipText(to, correctionsOf(to.id), FAKE_OUTLETS)
    expect(toText).not.toBe(fromText)
    const writeText = vi.fn((text: string) => {
      void text
      return Promise.resolve()
    })
    setClipboard(writeText)
    const before = await records()
    const view = render(<ClipButton word={from} corrections={correctionsOf(from.id)} />)
    const button = screen.getByTestId('topic-clip')
    fireEvent.click(button)
    expect(writeText).toHaveBeenLastCalledWith(fromText)
    // 進んだ先（1つ前の版の言葉）。同じボタンのまま
    view.rerender(<ClipButton word={to} corrections={correctionsOf(to.id)} />)
    expect(screen.getByTestId('topic-clip')).toBe(button)
    fireEvent.click(button)
    expect(writeText).toHaveBeenLastCalledWith(toText)
    // 戻る
    view.rerender(<ClipButton word={from} corrections={correctionsOf(from.id)} />)
    fireEvent.click(button)
    expect(writeText).toHaveBeenLastCalledWith(fromText)
    expect(writeText).toHaveBeenCalledTimes(3)
    await act(async () => {})
    expect(await records()).toBe(before)
    for (const w of writers) expect(w).not.toHaveBeenCalled()
  })
})
