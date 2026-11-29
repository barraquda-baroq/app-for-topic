// 画面だけの言葉（src/features/top/texts.ts。設計: 段階2の 1.5・1.8・1.20・作り直しの設計の 1.5 の 9・3.2）: 追いつきの帯の文・既読 n件・
// この版の選び方（数だけ。見た信号の数が分からない時）・版の一覧の作れなかった枠・空の時の文（段階3で替えた。Q8 の A）と待つ間の文・
// 一覧の区切りと カードの印の言葉
import { describe, expect, it } from 'vitest'
import {
  CARD_TEXTS,
  catchUpBandText,
  CHOICE_TEXTS,
  choiceText,
  editionNameOfId,
  editionRowFailedText,
  EMPTY_NOTE,
  EMPTY_TITLE,
  LIST_TEXTS,
  readFoldText,
  waitingEditionText,
  WAITING_TEXT,
} from './texts'

describe('画面の言葉', () => {
  it('追いつきの帯（版の数は字で・いちばん古い版から）', () => {
    expect(catchUpBandText(2, '2026-11-13-20')).toBe('見ていない版が 2つあります（11/13（金）20:00版から）')
    expect(catchUpBandText(3, null)).toBe('見ていない版が 3つあります')
    expect(catchUpBandText(2, 'broken')).toBe('見ていない版が 2つあります')
  })

  it('既読 n件・この版の選び方・版の一覧の作れなかった枠・版の名前', () => {
    expect(readFoldText(5)).toBe('既読 5件')
    expect(CHOICE_TEXTS.title).toBe('この版の選び方')
    expect(choiceText(34, 3, 2)).toBe('急上昇の語と発表 34件を見て、いま話題 3語・定番 2語を選びました')
    // 見た信号の数が分からない時は、見た数の所を書かない
    expect(choiceText(null, 0, 5)).toBe('いま話題 0語・定番 5語を選びました')
    expect(editionRowFailedText('quota')).toBe('作れませんでした（使用量の上限）')
    expect(editionRowFailedText('bug')).toBe('作れませんでした（そのほか）')
    expect(editionNameOfId('2026-11-15-12')).toBe('11/15（日）12:00版')
    expect(editionNameOfId('2026-11-15')).toBeNull()
    expect(waitingEditionText('2026-11-15-20')).toBe('11/15（日）20:00版を受け取っています…')
  })

  it('空の時は届く時刻の案内（段階3で替えた）、待つ間は段階0・1の文のまま', () => {
    expect(EMPTY_TITLE).toBe('まだ版はありません')
    expect(EMPTY_NOTE).toBe('12:00版と20:00版が、ここに届きます。')
    expect(WAITING_TEXT).toBe('版を受け取っています…')
  })

  it('一覧の区切り・また話題に・カードの印（作り直しの設計の 3.2）', () => {
    expect(LIST_TEXTS).toEqual({
      other: 'そのほかの言葉',
      newerWord: '新しい形の記録（アプリを更新してください）',
      again: 'また話題に',
    })
    expect(CARD_TEXTS).toEqual({ corrected: '訂正あり', prevDate: '前にも' })
  })
})
