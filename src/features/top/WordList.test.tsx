// トップの言葉の一覧（src/features/top/WordList.tsx。作り直しの設計の 3.2・2.6）: 種類ごとの2つの区切り（きょうの話題の言葉・知っておきたい
// 言葉。区切りの中は order の順。0語の区切りは出さない）・種類の分からない言葉と新しい形の記録の言葉は「そのほかの言葉」・欠けた言葉は
// 飛ばす・画面を出した時の既読は下の「既読 n件」（1つ）に order の順で畳む・また話題に（前の言葉を出せる時は語を押すとその詳細、出せない
// 時は語を押すと行のすぐ下に言葉の箱（一言の説明と探すリンク。Esc か［×］で閉じて語へフォーカスを戻す。W3b）。今日の道しるべは決まりを
// 通した URL だけをリンクにし、ホスト名を添える。注の決まった文）。作り物の版だけを使う
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FIXED_TEXTS } from '../../domain/fixedTexts'
import { repairEdition, repairWord, type ShownAgainEntry, type ShownEdition, type ShownWord } from '../../domain/repair'
import { searchLinks } from '../../domain/searchLinks'
import { resetTopUiForTests } from '../../store/uiStore'
import { makeFakeMonth, type FakeEdition } from '../../test/fixtures/fakeEditions'
import { FAKE_OUTLETS } from '../../test/fixtures/fakeOutlets'
import { fetchingElements } from '../../test/noFetch'
import { listSections, orderedItems, WordList, type ReadyView, type WordListState } from './WordList'

afterEach(() => {
  cleanup()
  resetTopUiForTests()
})

const MONTH = makeFakeMonth({ until: '2026-11-15', untilSlot: '12', days: 3, seed: 'word-list' })
const NEWEST = MONTH.editions[MONTH.editions.length - 1]

function ok<T>(r: { kind: string; value?: T }): T {
  if (r.kind !== 'ok') throw new Error('作り物の記録を写しにできません')
  return r.value as T
}

const editionOf = (fe: FakeEdition): ShownEdition => ok<ShownEdition>(repairEdition(fe.edition))
const wordsOf = (fe: FakeEdition): ShownWord[] => fe.topics.map((t) => ok<ShownWord>(repairWord(t, { outlets: FAKE_OUTLETS })))

function viewOf(patch: Partial<ReadyView> = {}): ReadyView {
  const edition = editionOf(NEWEST)
  return {
    kind: 'ready',
    editionId: edition.id,
    edition,
    words: wordsOf(NEWEST),
    newerWords: [],
    missing: [],
    corrections: {},
    again: [],
    ...patch,
  }
}

function listOf(patch: Partial<WordListState> = {}): WordListState {
  return { editionId: NEWEST.edition.id, sunk: new Set(), read: new Set(), corrected: new Set(), ...patch }
}

const sections = () => screen.queryAllByTestId('word-section')
const sectionOf = (kind: string) => sections().find((s) => s.getAttribute('data-kind') === kind) ?? null
const idsIn = (el: Element | null) =>
  [...(el?.querySelectorAll('[data-testid="word-card"]') ?? [])].map((c) => c.getAttribute('data-word-id'))
const order = NEWEST.edition.order

describe('種類ごとの区切り', () => {
  it('きょうの話題の言葉（trend）→ 知っておきたい言葉（staple）の順で、区切りの中は order の順', () => {
    render(<WordList view={viewOf()} list={listOf()} onOpen={() => {}} />)
    expect(sections().map((s) => s.getAttribute('data-kind'))).toEqual(['trend', 'staple'])
    expect(sections().map((s) => within(s).getByRole('heading', { level: 2 }).textContent)).toEqual([
      'きょうの話題の言葉',
      '知っておきたい言葉',
    ])
    const words = wordsOf(NEWEST)
    expect(idsIn(sectionOf('trend'))).toEqual(words.filter((w) => w.kind === 'trend').map((w) => w.id))
    expect(idsIn(sectionOf('staple'))).toEqual(words.filter((w) => w.kind === 'staple').map((w) => w.id))
    // 作り物の版は いま話題 3語（1〜3位）・定番 2語（4・5位）
    expect(idsIn(sectionOf('trend'))).toEqual(order.slice(0, 3))
    expect(idsIn(sectionOf('staple'))).toEqual(order.slice(3))
    expect(screen.queryByTestId('top-read-fold')).toBeNull()
    expect(screen.queryByTestId('again-list')).toBeNull()
  })

  it('片方の種類が0語の版は、その区切りを出さない（定番だけの版）', () => {
    const view = viewOf()
    render(
      <WordList view={{ ...view, words: view.words.filter((w) => w.kind === 'staple') }} list={listOf()} onOpen={() => {}} />,
    )
    expect(sections().map((s) => s.getAttribute('data-kind'))).toEqual(['staple'])
  })

  it('種類の分からない言葉（後の版の値）と新しい形の記録の言葉は「そのほかの言葉」に order の順。欠けた言葉は飛ばす', () => {
    const view = viewOf()
    const unknown = { ...view.words[1], kind: 'season' }
    const newerId = view.words[3].id
    const missingId = view.words[4].id
    const words = view.words.map((w, i) => (i === 1 ? unknown : w)).filter((w) => w.id !== newerId && w.id !== missingId)
    const v = { ...view, words, newerWords: [newerId], missing: [missingId] }
    expect(orderedItems(v).map((it) => (it.kind === 'word' ? it.word.id : it.id))).toEqual(order.filter((id) => id !== missingId))
    expect(listSections(v).map((s) => [s.kind, s.items.length])).toEqual([
      ['trend', 2],
      ['staple', 0],
      ['other', 2],
    ])
    render(<WordList view={v} list={listOf()} onOpen={() => {}} />)
    expect(sections().map((s) => s.getAttribute('data-kind'))).toEqual(['trend', 'other'])
    const other = sectionOf('other')!
    expect(within(other).getByRole('heading', { level: 2 }).textContent).toBe('そのほかの言葉')
    expect(idsIn(other)).toEqual([unknown.id, newerId])
    const newer = other.querySelector(`[data-word-id="${newerId}"]`)!
    expect(newer.textContent).toBe('新しい形の記録（アプリを更新してください）')
    expect(newer.querySelector('button')).toBeNull()
    expect(screen.queryAllByTestId('word-card').map((c) => c.getAttribute('data-word-id'))).not.toContain(missingId)
  })

  it('カードを押すと onOpen(言葉の id)。訂正のある言葉は data-correction、今の既読は淡くするだけ（動かさない）', () => {
    const onOpen = vi.fn()
    render(
      <WordList view={viewOf()} list={listOf({ corrected: new Set([order[3]]), read: new Set([order[1]]) })} onOpen={onOpen} />,
    )
    const card = (id: string) => screen.getAllByTestId('word-card').find((c) => c.getAttribute('data-word-id') === id)!
    expect(card(order[3]).getAttribute('data-correction')).toBe('true')
    expect(card(order[1]).getAttribute('data-read')).toBe('true')
    expect(idsIn(sectionOf('trend'))).toEqual(order.slice(0, 3))
    fireEvent.click(within(card(order[4])).getByRole('button'))
    expect(onOpen).toHaveBeenCalledWith(order[4])
  })
})

describe('「既読 n件」（画面を出した時の既読）', () => {
  it('沈めた言葉は区切りから外し、一覧の下の「既読 n件」（1つ）に order の順で畳む', () => {
    render(
      <WordList
        view={viewOf()}
        list={listOf({ sunk: new Set([order[4], order[0]]), read: new Set([order[0], order[4]]) })}
        onOpen={() => {}}
      />,
    )
    expect(idsIn(sectionOf('trend'))).toEqual(order.slice(1, 3))
    expect(idsIn(sectionOf('staple'))).toEqual([order[3]])
    const folds = screen.getAllByTestId('top-read-fold')
    expect(folds).toHaveLength(1)
    expect(within(folds[0]).getByRole('button', { name: '既読 2件' }).getAttribute('aria-expanded')).toBe('false')
    expect(idsIn(folds[0])).toEqual([order[0], order[4]])
    fireEvent.click(within(folds[0]).getByRole('button', { name: '既読 2件' }))
    expect(within(folds[0]).getByRole('button', { name: '既読 2件' }).getAttribute('aria-expanded')).toBe('true')
  })

  it('区切りの言葉を全部沈めた時は、その区切りを出さない（見出しだけを残さない）', () => {
    render(<WordList view={viewOf()} list={listOf({ sunk: new Set(order.slice(3)) })} onOpen={() => {}} />)
    expect(sections().map((s) => s.getAttribute('data-kind'))).toEqual(['trend'])
    expect(idsIn(screen.getByTestId('top-read-fold'))).toEqual(order.slice(3))
  })
})

describe('また話題に（作り直しの設計の 2.6・3.2）', () => {
  const AGAIN: ShownAgainEntry[] = editionOf(NEWEST).again

  it('作り物の版のいちばん新しい版には2行（前の言葉を出せる行と、30日より前に届けた語の行）', () => {
    expect(AGAIN).toHaveLength(2)
    expect(AGAIN[0].wordId).toBe(MONTH.scenes.again.word.wordId)
    expect(AGAIN[1].wordId).toBeNull()
  })

  it('「語 — 決まった文」。前の言葉を出せる時は語のボタンでその詳細（onOpen）、出せない時は語のボタンで言葉の箱（開閉のボタン）', () => {
    const onOpen = vi.fn()
    render(<WordList view={viewOf({ again: AGAIN })} list={listOf()} onOpen={onOpen} />)
    const list = screen.getByTestId('again-list')
    expect(within(list).getByRole('heading', { level: 2 }).textContent).toBe('また話題に')
    // 5語の区切りの後ろ（「既読 n件」の前）
    expect(sections()[sections().length - 1].compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const rows = within(list).getAllByTestId('again-row')
    expect(rows.map((r) => [r.getAttribute('data-term-id'), r.getAttribute('data-word-id')])).toEqual([
      [AGAIN[0].termId, AGAIN[0].wordId],
      [AGAIN[1].termId, null],
    ])
    const line = (i: number) => rows[i].querySelector('.again-line')!.textContent
    expect(line(0)).toMatch(
      new RegExp(`^${AGAIN[0].term} — 前に取り上げた言葉が、また急上昇に出ていました（\\d+月\\d+日 \\d+時台）。$`),
    )
    const open0 = within(rows[0]).getByRole('button', { name: AGAIN[0].term })
    expect(open0.hasAttribute('aria-expanded')).toBe(false)
    fireEvent.click(open0)
    expect(onOpen).toHaveBeenCalledWith(AGAIN[0].wordId)
    expect(screen.queryByTestId('term-note')).toBeNull()
    // 出せない行: 語は言葉の箱を開くボタン（一言の説明は箱の中。行には出さない）
    const open1 = within(rows[1]).getByRole('button', { name: AGAIN[1].term })
    expect(open1.getAttribute('aria-expanded')).toBe('false')
    expect(rows[1].textContent).not.toContain(AGAIN[1].oneLine)
    expect(onOpen).toHaveBeenCalledTimes(1)
  })

  it('前の言葉を出せない行の語を押すと、行のすぐ下に言葉の箱（一言の説明・探すリンク。決まった文「まだ詳しく…」は無い）。何も知らせない', () => {
    const onOpen = vi.fn()
    render(<WordList view={viewOf({ again: AGAIN })} list={listOf()} onOpen={onOpen} />)
    const row = screen.getAllByTestId('again-row')[1]
    const button = within(row).getByRole('button', { name: AGAIN[1].term })
    fireEvent.click(button)
    const box = within(row).getByTestId('term-note')
    expect(box.dataset.kind).toBe('ledger')
    expect(box.dataset.termId).toBe(AGAIN[1].termId)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.getAttribute('aria-controls')).toBe(box.id)
    // 箱は行の線（語 — 決まった文）のすぐ下、道しるべの上
    expect(box.previousElementSibling?.classList.contains('again-line')).toBe(true)
    expect(box.querySelector('.term-note-text')?.textContent).toBe(AGAIN[1].oneLine)
    expect(box.textContent).not.toContain(FIXED_TEXTS.relatedNotYet)
    const links = within(box).getAllByTestId('term-note-search')
    expect(links.map((li) => li.querySelector('a')?.getAttribute('href'))).toEqual(searchLinks(AGAIN[1].term).map((s) => s.url))
    // トップの箱には［知ってる］を置かない（押した語を書く詳細の外なので）
    expect(within(box).queryByTestId('term-known')).toBeNull()
    expect(fetchingElements({ within: '[data-testid="term-note"]', localHost: null })).toEqual([])
    expect(onOpen).not.toHaveBeenCalled()
    // もう一度押すと閉じる
    fireEvent.click(button)
    expect(screen.queryByTestId('term-note')).toBeNull()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)
  })

  it('版が替わって行の語が替わると、開いていた箱は出さない（別の語の行に開かない）', () => {
    const { rerender } = render(<WordList view={viewOf({ again: AGAIN })} list={listOf()} onOpen={() => {}} />)
    const row = screen.getAllByTestId('again-row')[1]
    fireEvent.click(within(row).getByRole('button', { name: AGAIN[1].term }))
    expect(screen.getByTestId('term-note')).toBeTruthy()
    const other: ShownAgainEntry = { ...AGAIN[1], termId: 'tother0000000', term: '□□条約' }
    rerender(<WordList view={viewOf({ again: [AGAIN[0], other] })} list={listOf()} onOpen={() => {}} />)
    expect(screen.queryByTestId('term-note')).toBeNull()
    expect(
      within(screen.getAllByTestId('again-row')[1]).getByRole('button', { name: '□□条約' }).getAttribute('aria-expanded'),
    ).toBe('false')
  })

  it('箱は Esc か［×］で閉じ、語のボタンへフォーカスを戻す。Esc はほかへ届かせない（L の詳細のパネルを閉じない）', () => {
    const outside = vi.fn()
    document.addEventListener('keydown', outside)
    try {
      render(<WordList view={viewOf({ again: AGAIN })} list={listOf()} onOpen={() => {}} />)
      const row = screen.getAllByTestId('again-row')[1]
      const button = within(row).getByRole('button', { name: AGAIN[1].term })
      fireEvent.click(button)
      const box = within(row).getByTestId('term-note')
      const searchLink = box.querySelector('a') as HTMLElement
      searchLink.focus()
      fireEvent.keyDown(searchLink, { key: 'Escape' })
      expect(screen.queryByTestId('term-note')).toBeNull()
      expect(document.activeElement).toBe(button)
      expect(outside).not.toHaveBeenCalled()
      // 日本語の変換を取り消す Esc では閉じない
      fireEvent.click(button)
      fireEvent.keyDown(within(row).getByTestId('term-note'), { key: 'Escape', isComposing: true })
      expect(within(row).getByTestId('term-note')).toBeTruthy()
      outside.mockClear()
      fireEvent.click(within(row).getByRole('button', { name: `「${AGAIN[1].term}」の説明を閉じる` }))
      expect(screen.queryByTestId('term-note')).toBeNull()
      expect(document.activeElement).toBe(button)
      // 箱が無い時の Esc は止めない
      fireEvent.keyDown(button, { key: 'Escape' })
      expect(outside).toHaveBeenCalledTimes(1)
    } finally {
      document.removeEventListener('keydown', outside)
    }
  })

  it('今日の道しるべは、決まりに合う URL だけ新しい窓のリンクとホスト名。javascript: と http: の URL は文だけ。下に注の決まった文', () => {
    const base = AGAIN[0]
    const again: ShownAgainEntry[] = [
      {
        ...base,
        articles: [
          { title: '題その1', outletName: '〇〇通信', url: 'https://example.com/news/again-1' },
          { title: '題その2', outletName: '△△新聞', url: 'javascript:alert(1)' },
          { title: '題その3', outletName: '□□放送', url: 'http://example.com/news/again-3' },
        ],
      },
    ]
    render(<WordList view={viewOf({ again })} list={listOf()} onOpen={() => {}} />)
    const items = screen.getAllByTestId('word-article')
    expect(items.map((i) => i.textContent)).toEqual(['〇〇通信「題その1」example.com', '△△新聞「題その2」', '□□放送「題その3」'])
    const links = screen.getByTestId('again-list').querySelectorAll('a')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('href')).toBe('https://example.com/news/again-1')
    expect(links[0].getAttribute('target')).toBe('_blank')
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer')
    expect(screen.getByTestId('again-list').querySelector('.again-note')?.textContent).toBe(
      '記事の題・社名・リンクは Google トレンドの一覧のままです。AI は記事を開いておらず、解説の材料にもしていません。',
    )
    // アイコン（ファビコン）・画像・SVG の image・use・style の url(…)・a の ping・先読みは無い（src/test/noFetch.ts）
    expect(fetchingElements({ within: '[data-testid="again-list"]', localHost: null })).toEqual([])
    expect(links[0].hasAttribute('ping')).toBe(false)
  })

  it('道しるべの無い行だけなら、注を出さない', () => {
    render(<WordList view={viewOf({ again: [{ ...AGAIN[1], articles: [] }] })} list={listOf()} onOpen={() => {}} />)
    expect(screen.getByTestId('again-list').querySelector('.again-note')).toBeNull()
  })
})
