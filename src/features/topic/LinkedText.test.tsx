// 本文の1つの欄の文と「進める言葉」の印（src/features/topic/LinkedText.tsx。作り直しの設計の 3.4。段階2の RichText を作り替えた）:
// 印はボタン（testid term-mark・data-term-id・data-dest）。行き先が言葉の箱（ledger・note）の印だけが開閉のボタン（aria-expanded・開いて
// いる語だけ aria-controls）、詳細へ進む印（word）には aria-expanded を付けない。押すと語の id とボタンを知らせる。記録の文を HTML として
// 読まない・強調（<strong>）を作らない。印の付け方そのもの（最初の1か所・見出しの語・別名）は src/domain/termMarks.test.ts と
// WordDetail.test.tsx
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LinkedText } from './LinkedText'

afterEach(cleanup)

function renderIn(el: ReactElement) {
  const { container } = render(<p data-testid="field">{el}</p>)
  return container.querySelector('p')!
}

describe('LinkedText', () => {
  it('印が無ければ文だけ（囲む要素・強調を足さない）', () => {
    const p = renderIn(<LinkedText text="ふつうの文" />)
    expect(p.innerHTML).toBe('ふつうの文')
  })

  it('印はボタン（term-mark・data-term-id・data-dest）。押すと語の id とボタンを知らせる。強調（<strong>）は作らない', () => {
    const onPressTerm = vi.fn()
    const p = renderIn(
      <LinkedText
        text="市議会の議決で決まる〇〇税"
        hits={[
          { start: 0, end: 3, termId: 't1' },
          { start: 4, end: 6, termId: 't2' },
          { start: 10, end: 13, termId: 't3' },
        ]}
        dests={{ t1: 'word', t2: 'note', t3: 'ledger' }}
        onPressTerm={onPressTerm}
      />,
    )
    const marks = screen.getAllByTestId('term-mark')
    expect(
      marks.map((b) => [b.tagName, b.className, b.getAttribute('type'), b.dataset.termId, b.dataset.dest, b.textContent]),
    ).toEqual([
      ['BUTTON', 'term-mark', 'button', 't1', 'word', '市議会'],
      ['BUTTON', 'term-mark', 'button', 't2', 'note', '議決'],
      ['BUTTON', 'term-mark', 'button', 't3', 'ledger', '〇〇税'],
    ])
    fireEvent.click(marks[0])
    expect(onPressTerm).toHaveBeenCalledWith('t1', marks[0])
    fireEvent.click(marks[1])
    expect(onPressTerm).toHaveBeenLastCalledWith('t2', marks[1])
    expect(p.querySelector('strong')).toBeNull()
    expect(p.textContent).toBe('市議会の議決で決まる〇〇税')
  })

  it('言葉の箱を開く印（ledger・note）だけが開閉のボタン。詳細へ進む印（word）には aria-expanded を付けない。aria-controls は開いている語だけ', () => {
    renderIn(
      <LinkedText
        text="市議会の議決で決まる〇〇税"
        hits={[
          { start: 0, end: 3, termId: 't1' },
          { start: 4, end: 6, termId: 't2' },
          { start: 10, end: 13, termId: 't3' },
        ]}
        dests={{ t1: 'word', t2: 'note', t3: 'ledger' }}
        openTermId="t2"
        noteId="note-1"
      />,
    )
    const marks = screen.getAllByTestId('term-mark')
    expect(marks.map((b) => b.getAttribute('aria-expanded'))).toEqual([null, 'true', 'false'])
    expect(marks.map((b) => b.getAttribute('aria-controls'))).toEqual([null, 'note-1', null])
  })

  it('詳細へ進む語の id が openTermId でも開閉のボタンにしない。行き先の分からない語は言葉の箱（note）の側', () => {
    renderIn(
      <LinkedText
        text="市議会の議決"
        hits={[
          { start: 0, end: 3, termId: 't1' },
          { start: 4, end: 6, termId: 'tx' },
        ]}
        dests={{ t1: 'word' }}
        openTermId="t1"
        noteId="note-1"
      />,
    )
    const marks = screen.getAllByTestId('term-mark')
    expect(marks.map((b) => [b.dataset.dest, b.getAttribute('aria-expanded'), b.getAttribute('aria-controls')])).toEqual([
      ['word', null, null],
      ['note', 'false', null],
    ])
  })

  it('記録の文を HTML として読まない（<b>・<script>・<img> は字のまま）。重なる印・文の外の印は捨てる', () => {
    const text = '<b>太字</b>と<img src=x onerror=alert(1)>と<script>x</script>'
    const p = renderIn(
      <LinkedText
        text={text}
        hits={[
          { start: 11, end: 16, termId: 't' },
          { start: 12, end: 14, termId: 'overlap' },
          { start: 40, end: 200, termId: 'outside' },
        ]}
      />,
    )
    expect(p.textContent).toBe(text)
    expect(screen.getAllByTestId('term-mark').map((b) => b.dataset.termId)).toEqual(['t'])
    expect(p.querySelector('b')).toBeNull()
    expect(p.querySelector('img')).toBeNull()
    expect(p.querySelector('script')).toBeNull()
    expect(p.querySelector('strong')).toBeNull()
  })
})
