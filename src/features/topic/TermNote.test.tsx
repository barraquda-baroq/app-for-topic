// 言葉の箱（src/features/topic/TermNote.tsx の TermNote。作り直しの設計の 3.4 の 2.・3.）: 語・一行の説明と時点・まだ詳しく取り上げて
// いない語（note）だけ決まった文（「知ってる」にした語には添えない）・探すリンク（URL は searchLinks が語から作った物だけ・新しい窓・注）・
// ［知ってる］は呼ぶ側が渡した時だけ・箱の読み上げの名前は頭の語（aria-labelledby）・［×］の読み上げの名前に語・外のホストへ取りに行く
// 要素が無い。語は作り物か一般の語だけ
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FIXED_TEXTS } from '../../domain/fixedTexts'
import { searchLinks } from '../../domain/searchLinks'
import { fetchingElements } from '../../test/noFetch'
import { TermNote, type NoteTerm } from './TermNote'
import { OUT_LINK_TEXTS } from './wordTexts'

afterEach(cleanup)

const NOTE: NoteTerm = {
  termId: 'tfake00000001',
  term: '〇〇税',
  line: '〇〇に掛かる作り物の税。',
  asOf: '2026-11',
  kind: 'note',
}

function renderNote(term: NoteTerm, known?: ReactNode) {
  const onClose = vi.fn()
  render(<TermNote term={term} id="note-1" onClose={onClose} known={known} />)
  return { box: screen.getByTestId('term-note'), onClose }
}

describe('言葉の箱', () => {
  it('note（まだ詳しく取り上げていない語）: 語・一行の説明と時点・決まった文・探すリンク2つと注。id・data-term-id・data-kind・読み上げの名前', () => {
    const { box } = renderNote(NOTE)
    expect(box.id).toBe('note-1')
    expect(box.dataset.termId).toBe(NOTE.termId)
    expect(box.dataset.kind).toBe('note')
    expect(box.getAttribute('role')).toBe('group')
    // 読み上げの名前は箱の頭の語を指す（aria-label に同じ字を置くと、語が2度読まれる）
    expect(screen.getByRole('group', { name: '〇〇税' })).toBe(box)
    expect(box.hasAttribute('aria-label')).toBe(false)
    const head = box.querySelector('.term-note-term')!
    expect(head.textContent).toBe('〇〇税')
    expect(head.id).not.toBe('')
    expect(box.getAttribute('aria-labelledby')).toBe(head.id)
    expect(box.querySelector('.term-note-text')?.textContent).toBe('〇〇に掛かる作り物の税。（2026年11月時点）')
    expect(box.querySelector('.term-note-notyet')?.textContent).toBe(FIXED_TEXTS.relatedNotYet)
    const links = within(box).getAllByTestId('term-note-search')
    const want = searchLinks('〇〇税')
    expect(links.map((li) => li.dataset.site)).toEqual(want.map((s) => s.id))
    expect(links.map((li) => li.querySelector('a')?.getAttribute('href'))).toEqual(want.map((s) => s.url))
    for (const a of box.querySelectorAll('a')) {
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    }
    // 新しい窓で開く事を読み上げの名前でも伝える（jsdom の名前の計算は子の要素の間に空白を入れるので、空白を除いて比べる）
    const want1 = `Yahoo!ニュースで探す${OUT_LINK_TEXTS.newWindow}`
    expect(within(box).getByRole('link', { name: (n) => n.replace(/\s+/g, '') === want1.replace(/\s+/g, '') })).toBeTruthy()
    expect(box.querySelector('.term-note-small')?.textContent).toBe(FIXED_TEXTS.searchNote)
    // ［知ってる］は渡した時だけ
    expect(within(box).queryByTestId('term-known')).toBeNull()
  })

  it('ledger（前に届けた語）は決まった文を添えない。説明の時点の無い語・一行の説明の無い語は、その所を出さない', () => {
    const { box } = renderNote({ ...NOTE, kind: 'ledger', asOf: null })
    expect(box.dataset.kind).toBe('ledger')
    expect(box.querySelector('.term-note-notyet')).toBeNull()
    expect(box.querySelector('.term-note-text')?.textContent).toBe('〇〇に掛かる作り物の税。')
    cleanup()
    const { box: bare } = renderNote({ ...NOTE, line: '' })
    expect(bare.querySelector('.term-note-text')).toBeNull()
    expect(within(bare).getAllByTestId('term-note-search')).toHaveLength(2)
  })

  it('読み手が「知ってる」にした語（knownTerm）は、note でも決まった文（これから取り上げる候補に入っています）を添えない', () => {
    const onClose = vi.fn()
    render(<TermNote term={NOTE} id="note-k" onClose={onClose} knownTerm />)
    const box = screen.getByTestId('term-note')
    expect(box.dataset.kind).toBe('note')
    expect(box.querySelector('.term-note-notyet')).toBeNull()
    expect(box.textContent).not.toContain(FIXED_TEXTS.relatedNotYet)
    // ほかの中身は同じ
    expect(box.querySelector('.term-note-text')?.textContent).toBe('〇〇に掛かる作り物の税。（2026年11月時点）')
    expect(within(box).getAllByTestId('term-note-search')).toHaveLength(2)
  })

  it('［×］の読み上げの名前に語（「「〇〇税」の説明を閉じる」）。押すと onClose', () => {
    const { box, onClose } = renderNote(NOTE)
    fireEvent.click(within(box).getByRole('button', { name: '「〇〇税」の説明を閉じる' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('渡した［知ってる］（か「知ってる」の印）を箱の中に出す', () => {
    const { box } = renderNote(NOTE, <span data-testid="known-slot">知ってる</span>)
    expect(within(box).getByTestId('known-slot')).toBeTruthy()
  })

  it('探すリンクの語は符号にする（記号・空白）。外のホストへ取りに行く要素（画像・先読みなど）を置かない', () => {
    const { box } = renderNote({ ...NOTE, term: 'A&B 〇〇' })
    const hrefs = [...box.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(searchLinks('A&B 〇〇').map((s) => s.url))
    expect(hrefs.every((h) => h?.includes('A%26B%20'))).toBe(true)
    expect(fetchingElements({ within: '[data-testid="term-note"]', localHost: null })).toEqual([])
  })
})
