// ［クリップ］（D10・docs/SPEC.md の 7.6・9.・作り直しの設計の 3.7）。文は src/domain/clipText.ts の clipText(word, corrections, outlets)
// （ことば・読み・説明の時点・版・一言で・どういうもの？・訂正・出どころ。なぜ大事？・いま世界では・AI の見方は入れない。今の決め方 A。■）。
// 押した処理の中で、文を作ってすぐ navigator.clipboard.writeText を呼ぶ（その前に await を置かない。iPhone の Safari は、待った後の書き込みを
// 断る。言葉と訂正は詳細を開いた時にもう読んである。設計: 段階2の 1.14・8. の 1）。できたらお知らせ「クリップボードにコピーしました」。
// navigator.clipboard が無い・断られた（Promise が拒んだ）時は、文を選んだ窓（ClipDialog）を出す。読み取りの許可は求めない。
// 何も記録しない（クリップした印・回数・時刻を残さない。端末にもストアにも書かない。7.6・D21）。
// DS の browser.ts の copyText（失敗した時に execCommand に落ちる）は写さない（9. の「選んだ状態の窓」と違う）。
// 言葉の版（W3c）で、prop の名前を topic から word に替えた
import { useEffect, useRef, useState, type JSX } from 'react'
import { clipText, type ClipWord } from '../../domain/clipText'
import { topicOutlets } from '../../store/appStore'
import { notify } from '../../store/uiStore'
import { CopyIcon } from '../../ui/icons'
import { testIds } from '../top/testIds'
import { ClipDialog } from './ClipDialog'
import { CLIP_TEXTS } from './wordTexts'

export interface ClipButtonProps {
  /** 言葉の表示用の写し（ShownWord をそのまま渡せる） */
  word: ClipWord
  /** その言葉の訂正（足した順） */
  corrections: readonly { text: string }[]
}

/** クリップボードに書く（書けたら true、使えない・断られたら false）。呼んだ処理の中で writeText まで同期で進む */
function writeClipboard(text: string): Promise<boolean> {
  const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined
  if (!clipboard || typeof clipboard.writeText !== 'function') return Promise.resolve(false)
  try {
    return clipboard.writeText(text).then(
      () => true,
      () => false,
    )
  } catch {
    return Promise.resolve(false)
  }
}

export function ClipButton({ word, corrections }: ClipButtonProps): JSX.Element {
  const [dialog, setDialog] = useState<string | null>(null)
  const ref = useRef<HTMLButtonElement>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  // 窓を閉じたらボタンへフォーカスを戻す（押してもフォーカスの移らないブラウザ（Safari）でも、窓の後に詳細の中へ戻れるように）
  const reopenFocus = useRef(false)
  useEffect(() => {
    if (dialog !== null || !reopenFocus.current) return
    reopenFocus.current = false
    ref.current?.focus()
  }, [dialog])

  const onClick = () => {
    const text = clipText(word, corrections, topicOutlets())
    void writeClipboard(text).then((ok) => {
      if (ok) notify(CLIP_TEXTS.copied)
      else if (mounted.current) setDialog(text)
    })
  }

  return (
    <>
      <button ref={ref} type="button" className="btn btn-sm topic-clip" data-testid={testIds.topicClip} onClick={onClick}>
        <CopyIcon />
        {CLIP_TEXTS.button}
      </button>
      {dialog !== null ? (
        <ClipDialog
          text={dialog}
          onClose={() => {
            reopenFocus.current = true
            setDialog(null)
          }}
        />
      ) : null}
    </>
  )
}
