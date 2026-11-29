// トップの言葉の一覧（docs/SPEC.md の 6.6・作り直しの設計の 3.2。S・M・L とも1列）。上から
//   1. 種類ごとの区切り: 「きょうの話題の言葉」（kind: trend）→「知っておきたい言葉」（staple）。区切りの中は版の order の順（順位の順。
//      画面に順位は出さない）。言葉が0語の区切りは出さない（定番だけの版〔問G〕など）。区切りの名前を「いま話題」にしないのは、府省の発表から
//      選んだ語が世の中で話題とは限らないため（名前は src/domain/fixedTexts.ts の WORD_KIND_SECTION_LABELS）
//   2. 種類の分からない言葉（後の版の値）と新しい形の記録の言葉は、その後ろの「そのほかの言葉」に order の順で（落とさずに出す所。開発。■）
//   3. また話題に（版の again。前に届けた語が、また急上昇に出た時。2つまで。〔問I〕）: 「語 — 決まった文」。前の言葉を端末の30日の内に
//      出せる時（wordId がある）は語を押すとその詳細、出せない時（30日より前に届けた語）は語を押すと、その行のすぐ下に言葉の箱
//      （一言の説明と探すリンク。src/features/topic/TermNote.tsx の kind ledger。作り直しの設計の 2.6・3.4 の 2.。1度に1つ。Esc か［×］で
//      閉じ、語のボタンへフォーカスを戻す。箱を開いた事は何も記録しない: D21）。今日の道しるべ（記事の題・社名・リンク）を下に。
//      5語の札とは見た目を分け、数で急かさない
//   4. 「既読 n件」: 画面を出した時に既読だった言葉は、ここに order の順で畳む（沈める並びは呼ぶ側が画面を出した時に決め、その画面の間は
//      変えない。画面を出した後に読んだ言葉は、その場で淡くするだけ。設計: 段階2の 1.6）。開け閉めの鍵は区切りの名前 'all'
//      （src/store/uiStore.ts の foldKey）
// 端末にもクラウドにも無いと分かった言葉（missing）は飛ばす。testid は word-section（data-kind）・word-card・again-list・again-row
import { useId, useState, type JSX, type KeyboardEvent } from 'react'
import { againText, FIXED_TEXTS, WORD_KIND_SECTION_LABELS } from '../../domain/fixedTexts'
import type { ShownAgainEntry, ShownWord } from '../../domain/repair'
import type { EditionView } from '../../store/appStore'
import { ArticleLink } from '../topic/OriginLinks'
import { TermNote } from '../topic/TermNote'
import { ReadFold } from './ReadFold'
import { NewerWordCard, WordCard } from './WordCard'
import { LIST_TEXTS } from './texts'
import { testIds } from './testIds'

/** 出している版（ストアの opened.view が ready の物） */
export type ReadyView = Extract<EditionView, { kind: 'ready' }>

/** 一覧に並べる物（言葉か、新しい形の記録の言葉の id） */
export type ListItem = { kind: 'word'; word: ShownWord } | { kind: 'newer'; id: string }

/** 区切りの種類（言葉の種類と、そのほか） */
export type SectionKind = 'trend' | 'staple' | 'other'

/** 区切り1つ */
export interface ListSection {
  kind: SectionKind
  title: string
  items: ListItem[]
}

/** 「既読 n件」の開け閉めの鍵の区切りの名前（一覧に1つ） */
export const FOLD_SECTION = 'all'

/** 版の order の順に並べた物（新しい形の記録の言葉はその位置に置き、端末にもクラウドにも無いと分かった言葉は飛ばす） */
export function orderedItems(view: Pick<ReadyView, 'edition' | 'words' | 'newerWords'>): ListItem[] {
  const words = new Map(view.words.map((w) => [w.id, w]))
  const newer = new Set(view.newerWords)
  const out: ListItem[] = []
  for (const id of view.edition.order) {
    const word = words.get(id)
    if (word) out.push({ kind: 'word', word })
    else if (newer.has(id)) out.push({ kind: 'newer', id })
  }
  return out
}

/** 言葉の区切り（きょうの話題の言葉 → 知っておきたい言葉 → そのほかの言葉。言葉が0語の区切りも返す。出すかは呼ぶ側） */
export function listSections(view: Pick<ReadyView, 'edition' | 'words' | 'newerWords'>): ListSection[] {
  const items = orderedItems(view)
  const kindOf = (it: ListItem): SectionKind =>
    it.kind === 'word' && (it.word.kind === 'trend' || it.word.kind === 'staple') ? it.word.kind : 'other'
  return [
    { kind: 'trend', title: WORD_KIND_SECTION_LABELS.trend, items: items.filter((it) => kindOf(it) === 'trend') },
    { kind: 'staple', title: WORD_KIND_SECTION_LABELS.staple, items: items.filter((it) => kindOf(it) === 'staple') },
    { kind: 'other', title: LIST_TEXTS.other, items: items.filter((it) => kindOf(it) === 'other') },
  ]
}

/** 一覧の並べ方に要る物（TopPage が決めて渡す） */
export interface WordListState {
  editionId: string
  /** 画面を出した時に既読だった言葉（「既読 n件」に畳む。画面の間は変えない） */
  sunk: ReadonlySet<string>
  /** 今の既読（淡い見出し） */
  read: ReadonlySet<string>
  /** 訂正のある言葉 */
  corrected: ReadonlySet<string>
}

export interface WordListProps {
  view: Pick<ReadyView, 'edition' | 'words' | 'newerWords' | 'again'>
  list: WordListState
  /** カード・また話題に の語を押した時（呼ぶ側が openTopic(id, { side }) を呼ぶ） */
  onOpen: (wordId: string) => void
}

export function WordList({ view, list, onOpen }: WordListProps): JSX.Element {
  const baseId = useId()
  const sections = listSections(view)
  const isSunk = (it: ListItem) => it.kind === 'word' && list.sunk.has(it.word.id)
  const folded = orderedItems(view).filter(isSunk)
  const card = (it: ListItem) =>
    it.kind === 'newer' ? (
      <li key={it.id}>
        <NewerWordCard wordId={it.id} />
      </li>
    ) : (
      <li key={it.word.id}>
        <WordCard word={it.word} corrected={list.corrected.has(it.word.id)} read={list.read.has(it.word.id)} onOpen={onOpen} />
      </li>
    )
  return (
    <div className="word-list">
      {sections.map((s) => {
        const shown = s.items.filter((it) => !isSunk(it))
        if (!shown.length) return null
        const headId = `${baseId}-${s.kind}`
        return (
          <section
            key={s.kind}
            className="word-section"
            aria-labelledby={headId}
            data-testid={testIds.wordSection}
            data-kind={s.kind}
          >
            <h2 id={headId} className="word-section-head">
              {s.title}
            </h2>
            <ol className="word-cards">{shown.map(card)}</ol>
          </section>
        )
      })}
      <AgainList again={view.again} onOpen={onOpen} />
      <ReadFold editionId={list.editionId} section={FOLD_SECTION} count={folded.length}>
        <ol className="word-cards">{folded.map(card)}</ol>
      </ReadFold>
    </div>
  )
}

/** また話題に の区切り（again が無ければ出さない） */
export function AgainList({
  again,
  onOpen,
}: {
  again: readonly ShownAgainEntry[]
  onOpen: (wordId: string) => void
}): JSX.Element | null {
  const headId = useId()
  const noteId = `${headId}-term-note`
  // 開いている言葉の箱（行の番号と語・押した語のボタン。閉じた時にフォーカスを戻す。版が替わって行が替われば開いていない物にする）
  const [open, setOpen] = useState<{ index: number; termId: string; button: HTMLButtonElement } | null>(null)
  if (!again.length) return null
  const anyArticles = again.some((a) => a.articles.length > 0)
  const closeNote = () => {
    const button = open?.button
    setOpen(null)
    if (button?.isConnected) button.focus()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape' || !open || again[open.index]?.termId !== open.termId) return
    // 日本語の変換を取り消す Esc では閉じない（src/ui/Modal.tsx と同じ）。箱だけを閉じ、L の詳細のパネルまで届かせない
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    e.stopPropagation()
    closeNote()
  }
  return (
    <section className="again-list" aria-labelledby={headId} data-testid={testIds.againList} onKeyDown={onKeyDown}>
      <h2 id={headId} className="again-head">
        {LIST_TEXTS.again}
      </h2>
      <ul className="again-rows">
        {again.map((a, i) => {
          const wordId = a.wordId
          const isOpen = open?.index === i && open.termId === a.termId
          return (
            <li
              key={`${a.termId}-${i}`}
              className="again-row"
              data-testid={testIds.againRow}
              data-term-id={a.termId}
              data-word-id={wordId ?? undefined}
            >
              <p className="again-line">
                {wordId ? (
                  <button type="button" className="again-open" onClick={() => onOpen(wordId)}>
                    {a.term}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="again-open"
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? noteId : undefined}
                    onClick={(e) => {
                      if (isOpen) closeNote()
                      else setOpen({ index: i, termId: a.termId, button: e.currentTarget })
                    }}
                  >
                    {a.term}
                  </button>
                )}
                <span className="again-text"> — {againText(a.at)}</span>
              </p>
              {!wordId && isOpen ? (
                <TermNote
                  term={{ termId: a.termId, term: a.term, line: a.oneLine, asOf: null, kind: 'ledger' }}
                  id={noteId}
                  onClose={closeNote}
                />
              ) : null}
              {a.articles.length ? (
                <ul className="again-articles">
                  {a.articles.map((x, j) => (
                    <li key={j}>
                      <ArticleLink article={x} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          )
        })}
      </ul>
      {anyArticles ? <p className="again-note">{FIXED_TEXTS.guideNote}</p> : null}
    </section>
  )
}
