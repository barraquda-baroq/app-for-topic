// 設定の「『知ってる』にした言葉」（docs/SPEC.md の 5.8・7.4・14.5。設計: 段階2の 1.13・1.23・作り直しの設計の 2.8・3.6）: 知ってる
// （knownTerms）のうち on の語を語の順に並べ、［戻す］で外す（ストアの unknow。記録は消さず on を false にする）。0語なら「まだありません」。
// この端末だけでなく同期する記録なので、ほかの端末にも届く（7.4）。
// 押した意味（今の決め方 A。■ で見てもらう）: 「知ってる」にした言葉は、コネクタが次の版から見出しにも掘り下げの候補にもしない（次から届け
// ない）。時期で変わる言葉は、説明が新しくなるともう一度届きうる（語の asOf と押した時の asOf を比べる。D26）。本文の中の言葉の印は
// 「知ってる」の語にも付く（言葉から言葉へ進めるのは同じ。作り直しの設計の 3.4）ので、印の事は書かない。
// 言葉の版（W3c）で、区切りの名前と説明の文を言葉の名前に替えた（段階2の「詳細の用語の一覧と本文の印に出なくなる」は言葉の版では違う）。
// 外した語は一覧から消えるので、フォーカスは次の語の［戻す］（無ければ前の語、それも無ければ区切りの見出し）へ移す（読み上げ・キーで続けて
// 操作できるように。開発）。押した後に取り消す操作は作らない（詳細で［知ってる］を押せば戻る。シンプル。D22）
import { useId, useLayoutEffect, useMemo, useRef } from 'react'
import { unknow, useApp } from '../../store/appStore'
import { notifyError } from '../../store/uiStore'

/** 区切りの名前 */
export const KNOWN_TERMS_TITLE = '「知ってる」にした言葉'

/** 押した意味の文（設定の一覧の説明。今の決め方 A。■ で見てもらう。作り直しの設計の 3.6） */
export const KNOWN_MEANING_TEXT = '知ってるにした言葉は、次から届けません。'

/** 区切りの頭の説明（押した意味の文の後に、［戻す］と時期で変わる言葉の事。JSX の折り返しで日本語の間に空白が入らないように1つの文に） */
export const KNOWN_TERMS_LEAD = `${KNOWN_MEANING_TEXT}［戻す］を押すと、また届けることがあります。時期で変わる言葉は、説明が新しくなると、もう一度届けることがあります。`

/** 一覧の1語（termId と押した時の表記） */
interface KnownRow {
  termId: string
  term: string
}

/** 語の順（日本語の並び。同じ表記は termId の順） */
function byTerm(a: KnownRow, b: KnownRow): number {
  return a.term.localeCompare(b.term, 'ja') || (a.termId < b.termId ? -1 : a.termId > b.termId ? 1 : 0)
}

export function KnownTermsSettings() {
  const id = useId()
  const ready = useApp((s) => s.status === 'ready')
  const knownTerms = useApp((s) => s.user.knownTerms)
  const rows = useMemo(
    () =>
      Object.entries(knownTerms)
        .filter(([, k]) => k.on)
        // 表記が壊れていた記録（repair で空になった物）は termId で出す（無くさずに戻せるように）
        .map(([termId, k]): KnownRow => ({ termId, term: k.term || termId }))
        .sort(byTerm),
    [knownTerms],
  )
  const sectionRef = useRef<HTMLElement>(null)
  // 外した後にフォーカスを移す先（termId。null は見出し。undefined は移さない）
  const focusNext = useRef<string | null | undefined>(undefined)

  useLayoutEffect(() => {
    const target = focusNext.current
    if (target === undefined) return
    focusNext.current = undefined
    const section = sectionRef.current
    if (!section) return
    const button = target === null ? null : section.querySelector<HTMLButtonElement>(`[data-term-id="${target}"] button`)
    ;(button ?? section.querySelector<HTMLElement>('h2'))?.focus()
  }, [rows])

  const undo = (row: KnownRow, index: number) => {
    const r = unknow(row.termId)
    if (!r.ok) {
      notifyError('「知ってる」を戻せませんでした。少し待ってからもう一度押してください。')
      return
    }
    if (!r.changed) return
    focusNext.current = (rows[index + 1] ?? rows[index - 1])?.termId ?? null
  }

  return (
    <section className="card aset-card" aria-labelledby={`${id}-title`} data-testid="known-terms" ref={sectionRef}>
      <div className="aset-card-head">
        <h2 id={`${id}-title`} tabIndex={-1}>
          {KNOWN_TERMS_TITLE}
        </h2>
        <p className="aset-card-lead">{KNOWN_TERMS_LEAD}</p>
      </div>
      {!ready ? (
        <div className="aset-row">
          <span className="aset-row-desc">読み込み中…</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="aset-row">
          <span className="aset-row-desc" data-testid="known-terms-empty">
            まだありません
          </span>
        </div>
      ) : (
        <ul className="list">
          {rows.map((row, i) => (
            <li key={row.termId} className="aset-row" data-term-id={row.termId}>
              <span className="grow">{row.term}</span>
              <button type="button" className="btn btn-sm" aria-label={`「${row.term}」を戻す`} onClick={() => undo(row, i)}>
                戻す
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
