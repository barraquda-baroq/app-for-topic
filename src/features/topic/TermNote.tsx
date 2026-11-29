// 言葉の箱と［知ってる］（作り直しの設計の 3.4 の 2.・3.・3.6。docs/SPEC.md の 5.8・7.4。段階2の用語の説明の箱を作り替えた）。
// 言葉の箱は、本文の中の言葉の印・つながる言葉の行の語・「また話題に」の前の言葉を出せない行の語を押した時に、その段落か行のすぐ下に開く
// （浮く吹き出しにしない。シートの中のスクロール・360px・読み上げで、位置の計算が要らないように。開発。設計: 段階2の 1.12）。1度に1つだけ。
// 中身（作り直しの設計の 3.4）:
// - 語・一行の説明（つながる言葉の line・また話題に の oneLine）と、その説明の時点（時期で変わる語。「（2026年11月時点）」。D26）
// - kind が note（3.: まだ詳しく取り上げていない語）なら決まった文「この言葉は、まだ詳しく取り上げていません。…」（FIXED_TEXTS.relatedNotYet）。
//   ただし読み手が「知ってる」にした語（開いた時に知ってる・この詳細で押した。呼ぶ側が knownTerm に渡す）には添えない（「知ってる」の語は
//   取り上げる候補にしないので、文が事実と違う）。ledger（2.: 前に届けた語。30日の内に見出しの言葉が無い）は添えない（読み・届けた日・
//   その語のつながる言葉は、言葉の台帳〔問J〕を受け取る W7 で足す）
// - 箱の読み上げの名前は、箱の頭の語（aria-labelledby。同じ字を aria-label にも置くと、語が2度読まれる）
// - 探すリンク（Yahoo!ニュースで探す・Google ニュースで探す。URL は src/domain/searchLinks.ts が語から作る物だけ。新しい窓）と注
// - ［知ってる］（詳細の中だけ。呼ぶ側が known に渡す。トップの「また話題に」の箱には無い）と［×］
// 開け閉め（押した語のボタンへフォーカスを戻す）と Esc は呼ぶ側が受け持つ（詳細はシート・パネルの onEscape、トップは「また話題に」の区切り）。
// 箱を開いた事は何も記録しない（既読にもしない。D21）。
// ［知ってる］は押した後も語を消さずに「知ってるにしました ［取り消す］」に替える（その場で消すと一覧が動き、押し間違いを戻せない。
// 書くのは詳細を閉じた時。src/features/topic/useKnownPresses.ts）。詳細には見出しとつながる言葉の行ごとに［知ってる］が並ぶので、ボタンの
// 読み上げの名前に語を入れる（「「〇〇」を知ってる」。見える字はそのまま。src/features/topic/wordTexts.ts の knownPressLabel・knownUndoLabel）。
// アイコン（ファビコン）・画像・先読みは付けない（箱を開いただけでは外のホストへ何も取りに行かない。作り直しの設計の 2.5）。
// props の名前に know を使わない（docs/SPEC.md の 16.6 の 59）
import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react'
import { asOfText, FIXED_TEXTS } from '../../domain/fixedTexts'
import { searchLinks } from '../../domain/searchLinks'
import { XIcon } from '../../ui/icons'
import { testIds } from '../top/testIds'
import { OutLink } from './OriginLinks'
import { KNOWN_TEXTS, knownPressLabel, knownUndoLabel, termNoteCloseLabel } from './wordTexts'
import type { KnownPress, PressedTerm } from './useKnownPresses'

/**
 * 言葉の箱の語（作り直しの設計の 3.4）。kind: note = まだ詳しく取り上げていない語（3.。決まった文を添える）、ledger = 前に届けた語
 * （2.。30日の内に見出しの言葉が無い語。「また話題に」の前の言葉を出せない行も。読み・届けた日・つながる言葉は W7 で足す）
 */
export interface NoteTerm {
  termId: string
  term: string
  /** 一行の説明（無ければ ''） */
  line: string
  /** 説明の時点（'YYYY-MM'。無ければ null） */
  asOf: string | null
  kind: 'note' | 'ledger'
}

export interface KnownControlProps {
  term: KnownPress
  /** 押した語（まだ押していなければ undefined） */
  pressed: PressedTerm | undefined
  onPressKnown: (term: KnownPress) => void
  onUndoKnown: (termId: string) => void
}

/**
 * ［知ってる］（押した後は「知ってるにしました ［取り消す］」。書いた後は［取り消す］を出さない）。押した・取り消した後は、替わった
 * ボタンへフォーカスを移す（押したボタンが消えて、フォーカスが外へ落ちないように）
 */
export function KnownControl({ term, pressed, onPressKnown, onUndoKnown }: KnownControlProps): JSX.Element {
  const pressRef = useRef<HTMLButtonElement>(null)
  const undoRef = useRef<HTMLButtonElement>(null)
  const [focusNext, setFocusNext] = useState<'press' | 'undo' | null>(null)
  useEffect(() => {
    if (focusNext === null) return
    ;(focusNext === 'undo' ? undoRef : pressRef).current?.focus()
    setFocusNext(null)
  }, [focusNext, pressed])
  if (!pressed)
    return (
      <button
        ref={pressRef}
        type="button"
        className="btn btn-sm term-known"
        data-testid={testIds.termKnown}
        data-term-id={term.termId}
        aria-label={knownPressLabel(term.term)}
        onClick={() => {
          onPressKnown({ termId: term.termId, term: term.term, asOf: term.asOf })
          setFocusNext('undo')
        }}
      >
        {KNOWN_TEXTS.press}
      </button>
    )
  return (
    <span className="term-known-done" data-term-id={term.termId}>
      <span>{KNOWN_TEXTS.pressed}</span>
      {pressed.written ? null : (
        <button
          ref={undoRef}
          type="button"
          className="btn btn-sm btn-ghost term-known-undo"
          aria-label={knownUndoLabel(term.term)}
          onClick={() => {
            onUndoKnown(term.termId)
            setFocusNext('press')
          }}
        >
          {KNOWN_TEXTS.undo}
        </button>
      )}
    </span>
  )
}

export interface TermNoteProps {
  term: NoteTerm
  /** 箱の要素の id（語のボタンの aria-controls） */
  id: string
  /** ［×］（箱を閉じて、語のボタンへフォーカスを戻す） */
  onClose: () => void
  /** ［知ってる］か「知ってる」の印（詳細の中だけ。無ければ出さない） */
  known?: ReactNode
  /**
   * 読み手が「知ってる」にした語か（開いた時に知ってるだった語・この詳細で［知ってる］を押した語）。そうなら、note でも決まった文
   * relatedNotYet（「…これから取り上げる候補に入っています。」）を添えない（「知ってる」の語は見出しにも掘り下げの候補にもしない。
   * docs/SPEC.md の用語。W3b の点検で直した）
   */
  knownTerm?: boolean
}

/** 言葉の箱（testid term-note・data-term-id・data-kind。読み上げの名前は箱の頭の語を指す） */
export function TermNote({ term, id, onClose, known, knownTerm = false }: TermNoteProps): JSX.Element {
  const asOf = asOfText(term.asOf)
  const search = searchLinks(term.term)
  const termId = `${id}-term`
  return (
    <div
      className="term-note"
      id={id}
      data-testid={testIds.termNote}
      data-term-id={term.termId}
      data-kind={term.kind}
      role="group"
      aria-labelledby={termId}
    >
      <div className="term-note-head">
        <p className="term-note-term" id={termId}>
          {term.term}
        </p>
        <button type="button" className="icon-btn" aria-label={termNoteCloseLabel(term.term)} onClick={onClose}>
          <XIcon />
        </button>
      </div>
      {term.line ? (
        <p className="term-note-text">
          {term.line}
          {asOf ? <span className="term-asof">（{asOf}）</span> : null}
        </p>
      ) : null}
      {term.kind === 'note' && !knownTerm ? <p className="term-note-notyet">{FIXED_TEXTS.relatedNotYet}</p> : null}
      {search.length ? (
        <>
          <ul className="term-note-search">
            {search.map((s) => (
              <li key={s.id} data-testid={testIds.termNoteSearch} data-site={s.id}>
                <OutLink href={s.url}>{s.label}</OutLink>
              </li>
            ))}
          </ul>
          <p className="term-note-small">{FIXED_TEXTS.searchNote}</p>
        </>
      ) : null}
      {known ?? null}
    </div>
  )
}
