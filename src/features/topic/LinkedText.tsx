// 本文の1つの欄の文と、その中の「進める言葉」の印（作り直しの設計の 3.4 の「本文の中の言葉から進む」。D35。段階2の RichText を作り替えた）。
// 記録の文は文のまま出し（HTML として読まない。dangerouslySetInnerHTML を使わない。4.6）、印の所だけを <button class="term-mark">（■2 の A。
// 語の下に細い点線）で包む。区切り方は src/domain/termMarks.ts の linkSegments（印は wordTextFields → findTermHits → hitsOf で、1つの詳細で
// 語ごとに最初の1か所・見出しの語そのものには付けない・「知ってる」の語にも付ける・別名でも付く）。段階2までの強調（<strong class="emph">）は
// 言葉の版で使わない（D24）。
// 押した時の行き先（src/domain/wordNet.ts の destinationOf）は呼ぶ側（src/features/topic/WordDetail.tsx）が受け持ち、ここは押した事を
// 知らせるだけ。印に行き先の種類を data-dest で付け（word = 30日の内のその語の詳細へ進む、ledger・note = 段落のすぐ下に言葉の箱を開く）、
// 箱を開く印だけを開閉のボタンにする（aria-expanded。開いている語は aria-controls で箱を指す）。詳細へ進む印には aria-expanded を付けない
// （開く物が無いので）。
// 囲む要素を持たない（呼ぶ側が <p> などに入れる）。カード・見出し・一言で・クリップの文には使わない（押し間違えないように。設計: 段階2の
// 1.12）。押した事は何も記録しない（D21）。props の名前に know・markRead・markSeen を使わない（docs/SPEC.md の 16.6 の 59）
import { Fragment, useMemo, type JSX, type MouseEvent } from 'react'
import { linkSegments, type TermHit } from '../../domain/termMarks'
import type { NetDestination } from '../../domain/wordNet'
import { testIds } from '../top/testIds'

/** 印の行き先の種類 */
export type MarkDest = NetDestination['kind']

export interface LinkedTextProps {
  /** 欄の文（記録のまま） */
  text: string
  /** この欄の言葉の印（findTermHits の結果のうち、この欄の物。hitsOf で絞る） */
  hits?: readonly Pick<TermHit, 'start' | 'end' | 'termId'>[]
  /** 印の語の行き先の種類（termId → word・ledger・note。無い語は note = 言葉の箱） */
  dests?: Readonly<Record<string, MarkDest>>
  /** 箱が開いている語（この欄の中で。その語の印を aria-expanded="true" にする） */
  openTermId?: string | null
  /** 箱の要素の id（開いている語の印の aria-controls） */
  noteId?: string
  /** 印を押した時（語の id と押したボタン。箱を閉じた後にフォーカスを戻す先） */
  onPressTerm?: (termId: string, button: HTMLButtonElement) => void
}

/** 渡されなかった時の空の並び（描き直すたびに新しい並びを作って、区切りを作り直さないように） */
const NONE: readonly never[] = []
const NO_DESTS: Readonly<Record<string, MarkDest>> = {}

export function LinkedText({
  text,
  hits = NONE,
  dests = NO_DESTS,
  openTermId = null,
  noteId,
  onPressTerm,
}: LinkedTextProps): JSX.Element {
  const segments = useMemo(() => linkSegments(text, hits), [text, hits])
  return (
    <>
      {segments.map((s, i) => {
        const termId = s.termId
        if (termId === null) return <Fragment key={i}>{s.text}</Fragment>
        const dest: MarkDest = dests[termId] ?? 'note'
        const box = dest !== 'word'
        const open = box && openTermId === termId
        return (
          <button
            key={i}
            type="button"
            className="term-mark"
            data-testid={testIds.termMark}
            data-term-id={termId}
            data-dest={dest}
            aria-expanded={box ? open : undefined}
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
