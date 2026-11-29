// クリップボードを使えない時の、文を選んだ窓（src/features/topic/ClipDialog.tsx。docs/SPEC.md の 9. の［クリップ］・7.6。設計: 段階2の
// 1.14・8. の 1）: 題と添え書き・読むだけの文の欄（読み上げの名前つき）・開いたら欄にフォーカスして全部を選ぶ（iPhone の Safari の
// select() の代わりの setSelectionRange）・欄へ戻った時も全部を選び直す・欄の行の数（6〜14）・［×］と Esc で閉じる。何も記録しない
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ClipDialog } from './ClipDialog'
import { CLIP_TEXTS } from './wordTexts'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

/** 作り物のクリップの文（n 行） */
const textOf = (lines: number) => Array.from({ length: lines }, (_, i) => `〇〇税の作り物の行 ${i + 1}`).join('\n')

describe('ClipDialog', () => {
  it('題・添え書き・読むだけの文の欄（名前つき）。開いたら欄にフォーカスし、文を全部選ぶ', async () => {
    const text = textOf(4)
    render(<ClipDialog text={text} onClose={() => {}} />)
    const dialog = screen.getByTestId('clip-dialog')
    expect(within(dialog).getByRole('heading', { name: CLIP_TEXTS.dialogTitle })).toBeTruthy()
    expect(dialog.textContent).toContain(CLIP_TEXTS.dialogNote)
    const area = within(dialog).getByRole('textbox', { name: CLIP_TEXTS.textLabel }) as HTMLTextAreaElement
    expect(area.readOnly).toBe(true)
    expect(area.value).toBe(text)
    await waitFor(() => expect(document.activeElement).toBe(area))
    expect([area.selectionStart, area.selectionEnd]).toEqual([0, text.length])
  })

  it('欄へ戻った時も全部を選び直す（一部だけを選んだまま写さないように）', async () => {
    const text = textOf(3)
    render(<ClipDialog text={text} onClose={() => {}} />)
    const area = screen.getByRole('textbox', { name: CLIP_TEXTS.textLabel }) as HTMLTextAreaElement
    await waitFor(() => expect(document.activeElement).toBe(area))
    area.setSelectionRange(2, 4)
    fireEvent.focus(area)
    expect([area.selectionStart, area.selectionEnd]).toEqual([0, text.length])
  })

  it('欄の行の数は文の行の数＋1（6〜14の間）', () => {
    const rowsOf = (lines: number) => {
      const view = render(<ClipDialog text={textOf(lines)} onClose={() => {}} />)
      const rows = (screen.getByRole('textbox') as HTMLTextAreaElement).rows
      view.unmount()
      return rows
    }
    expect(rowsOf(1)).toBe(6)
    expect(rowsOf(8)).toBe(9)
    expect(rowsOf(30)).toBe(14)
  })

  it('［×］と Esc で閉じる（onClose）', () => {
    const onClose = vi.fn()
    render(<ClipDialog text={textOf(2)} onClose={onClose} />)
    fireEvent.click(within(screen.getByTestId('clip-dialog')).getByTestId('modal-close'))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('何も記録しない（localStorage・IndexedDB に書かない）', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const openDb = vi.spyOn(indexedDB, 'open')
    render(<ClipDialog text={textOf(2)} onClose={() => {}} />)
    expect(setItem).not.toHaveBeenCalled()
    expect(openDb).not.toHaveBeenCalled()
  })
})
