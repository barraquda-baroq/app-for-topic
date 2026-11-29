// 本文の1つの欄の文（src/features/topic/RichText.tsx。docs/SPEC.md の 4.6・7.1。設計: 段階2の 1.11・1.12）: 言葉の印のボタン（testid
// term-mark・data-term-id・aria-expanded・aria-controls・押した時）・記録の文を HTML として読まない。言葉の版（W3a）で強調を外したので、
// <strong> を作らない事も確かめる（W3b で LinkedText に作り替える）
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RichText } from './RichText'

afterEach(cleanup)

function renderIn(el: ReactElement) {
  const { container } = render(<p data-testid="field">{el}</p>)
  return container.querySelector('p')!
}

describe('RichText', () => {
  it('印が無ければ文だけ（囲む要素・強調を足さない）', () => {
    const p = renderIn(<RichText text="ふつうの文" />)
    expect(p.innerHTML).toBe('ふつうの文')
  })

  it('言葉の印はボタン（term-mark・data-term-id・aria-expanded）。押すと語の id とボタンを知らせる。強調（<strong>）は作らない', () => {
    const onPressTerm = vi.fn()
    const p = renderIn(
      <RichText
        text="市議会の議決で決まる"
        hits={[
          { start: 0, end: 3, termId: 't1' },
          { start: 4, end: 6, termId: 't2' },
        ]}
        openTermId="t2"
        noteId="note-1"
        onPressTerm={onPressTerm}
      />,
    )
    const marks = screen.getAllByTestId('term-mark')
    expect(marks.map((b) => [b.tagName, b.className, b.getAttribute('type'), b.dataset.termId, b.textContent])).toEqual([
      ['BUTTON', 'term-mark', 'button', 't1', '市議会'],
      ['BUTTON', 'term-mark', 'button', 't2', '議決'],
    ])
    expect(marks.map((b) => b.getAttribute('aria-expanded'))).toEqual(['false', 'true'])
    // aria-controls は開いている語のボタンだけ
    expect(marks.map((b) => b.getAttribute('aria-controls'))).toEqual([null, 'note-1'])
    fireEvent.click(marks[0])
    expect(onPressTerm).toHaveBeenCalledWith('t1', marks[0])
    expect(p.querySelector('strong')).toBeNull()
    expect(p.textContent).toBe('市議会の議決で決まる')
  })

  it('記録の文を HTML として読まない（<b>・<script>・<img> は字のまま）', () => {
    const text = '<b>太字</b>と<img src=x onerror=alert(1)>と<script>x</script>'
    const p = renderIn(<RichText text={text} hits={[{ start: 11, end: 16, termId: 't' }]} />)
    expect(p.textContent).toBe(text)
    expect(p.querySelector('b')).toBeNull()
    expect(p.querySelector('img')).toBeNull()
    expect(p.querySelector('script')).toBeNull()
    expect(p.querySelector('strong')).toBeNull()
  })
})
