// 本文の1つの欄の文（docs/SPEC.md の 4.6・7.1・9.）。記録の文は文のまま出し（HTML として読まない。dangerouslySetInnerHTML を使わない）、
// 本文の中の言葉の印は <button class="term-mark">（■2 の A。点線）で包むだけ。区切り方は src/domain/termMarks.ts の linkSegments。
// 言葉の版（作り直しの設計の 1.3 の D24・3.1。W3a）で、段階2までの強調（<strong class="emph">。オレンジの太字）を外した。W3b で、言葉から
// 言葉へ進む印だけを描く LinkedText に作り替える（それまでの間、詳細の本文は素の文で出す。src/features/topic/WordDetail.tsx）。
// 囲む要素を持たない（呼ぶ側が <p> などに入れる）。どの欄の印かは呼ぶ側が渡す（findTermHits のその欄の物）。カードには使わない
// （押し間違えないように。設計: 段階2の 1.12）。クリップの文には使わない。押した時の行き先は呼ぶ側が受け持つ（ここは押した事を知らせる
// だけ）。props の名前に know・markRead・markSeen を使わない（docs/SPEC.md の 16.6 の 59）
import { Fragment, useMemo, type JSX, type MouseEvent } from 'react'
import { linkSegments, type TermHit } from '../../domain/termMarks'
import { testIds } from '../top/testIds'

export interface RichTextProps {
  /** 欄の文（記録のまま） */
  text: string
  /** この欄の言葉の印（findTermHits の結果のうち、この欄の物。hitsOf で絞る） */
  hits?: readonly Pick<TermHit, 'start' | 'end' | 'termId'>[]
  /** 箱が開いている語（その語のボタンを aria-expanded="true" にする） */
  openTermId?: string | null
  /** 箱の要素の id（開いている語のボタンの aria-controls） */
  noteId?: string
  /** 印を押した時（語の id と押したボタン。箱を閉じた後にフォーカスを戻す先） */
  onPressTerm?: (termId: string, button: HTMLButtonElement) => void
}

/** 渡されなかった時の空の並び（描き直すたびに新しい並びを作って、区切りを作り直さないように） */
const NONE: readonly never[] = []

export function RichText({ text, hits = NONE, openTermId = null, noteId, onPressTerm }: RichTextProps): JSX.Element {
  const segments = useMemo(() => linkSegments(text, hits), [text, hits])
  return (
    <>
      {segments.map((s, i) => {
        const termId = s.termId
        if (termId === null) return <Fragment key={i}>{s.text}</Fragment>
        const open = openTermId === termId
        return (
          <button
            key={i}
            type="button"
            className="term-mark"
            data-testid={testIds.termMark}
            data-term-id={termId}
            aria-expanded={open}
            aria-controls={open && noteId ? noteId : undefined}
            onClick={(e: MouseEvent<HTMLButtonElement>) => onPressTerm?.(termId, e.currentTarget)}
          >
            {s.text}
          </button>
        )
      })}
    </>
  )
}
