// 言葉の詳細のパネル（L。docs/SPEC.md の 9. の「詳細」・作り直しの設計の 3.2: トップの右に出す）。トップが右の置き場に置いた差し込み口
// （src/features/topic/sheets.ts の PanelSlot）へ createPortal する（Modal ではない。後ろの一覧は使えるまま。設計: 段階2の 1.4・1.9）。
// - 差し込み口の兄弟（重ねて隠れる物）だけを inert にする（Tab で隠れたカードに入らない。パネルは inert の外）。前から inert だった物は
//   触らない（閉じた時も外さない）。言葉の版のトップは、差し込み口を右の置き場にだけ置き、一覧と重ねないので、一覧は inert にならない
//   （次のカードを続けて開ける）
// - 開いた時は見出し（tabIndex -1）へフォーカスし、閉じた時は開いた所（カードの見出しのボタン）へ戻す。ただし閉じた時にフォーカスが
//   ほかの所（一覧のほかのカードなど）へ移っていれば、そのままにする
// - Esc は document の keydown で受けるが、小さな画面（クリップの窓など。src/ui/Modal.tsx の isModalOpen）が開いている間は何もしない
//   （パネルの方が先に登録しているので、Modal の stopPropagation では止まらず、窓とパネルが両方閉じてフォーカスも失うため。開発。
//   設計: 段階2の 2.）。日本語の変換を取り消す Esc でも閉じない（Modal と同じ）。閉じる前に onEscape を呼び、true なら閉じない（中身の
//   言葉の箱（W3b）が開いていれば、箱だけを閉じて止める。設計: 段階2の 1.12・2.）
// - 出る時は右から 180ms（.panel-in。視差効果を減らす設定では動かさない）
// - 頭の行の題は h2（シートの Modal の題と同じ段。詳細の見出しの h3 が、一覧の区切りの h2 の下に読まれないように）
import { useLayoutEffect, useRef, type JSX, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { XIcon } from '../../ui/icons'
import { isModalOpen } from '../../ui/Modal'
import { testIds } from '../top/testIds'
import { DETAIL_TEXTS } from './wordTexts'

export interface TopicPanelProps {
  /** 差し込み口（usePanelSlots の要素） */
  slot: HTMLElement
  /** 頭の行の題（版の行） */
  title: string
  /** 頭の行の［×］の左（［クリップ］。読む間は無い） */
  actions?: ReactNode
  /** ［×］・Esc（呼ぶ側が履歴を1つ戻す） */
  onClose: () => void
  /** Esc で閉じる前に呼ぶ。true を返すと閉じない（中身の言葉の箱だけを閉じた時。W3b） */
  onEscape?: () => boolean
  children: ReactNode
}

export function TopicPanel({ slot, title, actions, onClose, onEscape, children }: TopicPanelProps): JSX.Element {
  const ref = useRef<HTMLElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const onEscapeRef = useRef(onEscape)
  onEscapeRef.current = onEscape

  useLayoutEffect(() => {
    const panel = ref.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // 重ねて隠れる物（差し込み口の兄弟）を inert に（前から inert の物は触らない）
    const covered = [...(slot.parentElement?.children ?? [])].filter(
      (el): el is HTMLElement => el !== slot && el instanceof HTMLElement && !el.inert,
    )
    for (const el of covered) el.inert = true
    ;(panel?.querySelector<HTMLElement>('.word-title') ?? panel?.querySelector<HTMLElement>('.topic-panel-title'))?.focus({
      preventScroll: true,
    })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229) return
      if (isModalOpen()) return
      if (onEscapeRef.current?.()) return
      onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      for (const el of covered) el.inert = false
      const active = document.activeElement
      const lost = !active || active === document.body || Boolean(panel?.contains(active))
      if (lost && opener && opener !== document.body && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [slot])

  return createPortal(
    <section ref={ref} className="topic-panel panel-in" aria-label={title}>
      <div className="topic-panel-head">
        <h2 className="topic-panel-title" tabIndex={-1}>
          {title}
        </h2>
        {actions}
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label={DETAIL_TEXTS.close}
          data-testid={testIds.wordClose}
        >
          <XIcon />
        </button>
      </div>
      <div className="topic-panel-body">{children}</div>
    </section>,
    slot,
  )
}
