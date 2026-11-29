// 一覧のカード（作り直しの設計の 3.2。トップ・前の版・追いつきの画面が同じ物を使う）。
// 形: 箱で囲まず、行の下に 1px の線（DS の行の作り。D22）。上から
//   1. 見出し: ことば（太字・記事の字の大きさ --read-head）と読み（小さな字）
//   2. 一言で（記事の字）
//   3. 印（小さな字。ある時だけ）: 「〇〇省の発表から」（拾ったきっかけが府省・GV の発表の時。■ で形を見てもらう）・「訂正あり」・「前にも」。
//      追いつきの画面では、頭に版の名前（「11/14（土）20:00版」）
// 拾ったきっかけの文・分野・順位は出さない（開発。■）。本文の中の言葉の印は付けない（カードは押すと詳細を開く所で、中に小さな押す所が
// あると押し間違えるため。設計: 段階2の 1.12）。
// 押す所は見出しの <h3><button> で、カードのどこを押しても同じ物を開く（カードの onClick は見出しのボタンへ渡すだけ。入れ子のボタンを
// 作らない）。押すと onOpen(word.id) を呼び、呼ぶ側が openTopic(id, { side }) を呼ぶ。
// 既読は data-read と淡い見出し（--read-text）。見た目は is-read などのクラスで分け、data-* を CSS で選ばない（src/screensCss.test.ts）。
// props の名前に know・markRead・markSeen を使わない（ビルドで縮んだ時に CI の grep に当たる。docs/SPEC.md の 16.6 の 59）
import { useRef, type JSX, type MouseEvent } from 'react'
import { noticeMarkText } from '../../domain/fixedTexts'
import type { ShownWord } from '../../domain/repair'
import { CARD_TEXTS, LIST_TEXTS } from './texts'
import { testIds } from './testIds'

/** カードに使う言葉の欄（ShownWord の一部） */
export type CardWord = Pick<ShownWord, 'id' | 'kind' | 'word' | 'reading' | 'oneLine' | 'trigger' | 'prevDate'>

export interface WordCardProps {
  word: CardWord
  /** 訂正がある（「訂正あり」・data-correction） */
  corrected: boolean
  /** 既読（淡い見出し・data-read） */
  read: boolean
  /** 印の頭に出す版の名前（追いつきの画面。「11/14（土）20:00版」） */
  editionName?: string | null
  /** 押した時（呼ぶ側が openTopic(id, { side }) を呼ぶ） */
  onOpen: (wordId: string) => void
}

/** 発表から選んだ言葉の印（「〇〇省の発表から」。きっかけが発表でなければ null） */
export function noticeMarkOf(word: Pick<ShownWord, 'trigger'>): string | null {
  return word.trigger?.kind === 'notice' ? noticeMarkText(word.trigger.outlet) : null
}

export function WordCard({ word, corrected, read, editionName = null, onOpen }: WordCardProps): JSX.Element {
  const button = useRef<HTMLButtonElement>(null)
  const notice = noticeMarkOf(word)
  // カードのどこを押しても見出しのボタンと同じにする（ボタンそのものを押した時はボタンが開く。字を選んでいる時は開かない）。
  // 先にボタンへフォーカスを移しておく（閉じた時に、詳細の部品がフォーカスをこのボタンへ戻すため。設計: 段階2の 2.）
  const onCardClick = (e: MouseEvent<HTMLElement>) => {
    const btn = button.current
    if (!btn || btn.contains(e.target as Node)) return
    if (window.getSelection?.()?.toString()) return
    btn.focus({ preventScroll: true })
    btn.click()
  }
  // 見出しのボタンを直に押した時も、開く前にそのボタンへフォーカスを移す。Safari（iPhone・Mac）は押したボタンへフォーカスを移さない
  // ので、移さないとシート（Modal）とパネルが覚える開いた所が body になり、閉じた時に開いたカードへ戻せない（設計: 段階2の 2.）
  const onButtonClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.focus({ preventScroll: true })
    onOpen(word.id)
  }
  const marks = Boolean(editionName || notice || corrected || word.prevDate)
  return (
    <article
      className={`word-card${read ? ' is-read' : ''}`}
      data-testid={testIds.wordCard}
      data-word-id={word.id}
      data-kind={word.kind}
      data-read={read ? 'true' : undefined}
      data-correction={corrected ? 'true' : undefined}
      onClick={onCardClick}
    >
      <h3 className="word-card-head">
        <button ref={button} type="button" className="word-card-open" onClick={onButtonClick}>
          <span className="word-card-word">{word.word}</span>
          {word.reading ? (
            <>
              {/* 読み上げだけの括弧（語と読みが、つながって1語に読まれないように。見た目は変えない） */}
              <span className="visually-hidden">（</span>
              <span className="word-card-reading">{word.reading}</span>
              <span className="visually-hidden">）</span>
            </>
          ) : null}
        </button>
      </h3>
      {word.oneLine ? <p className="word-card-line">{word.oneLine}</p> : null}
      {marks ? (
        <p className="word-card-marks">
          {editionName ? <span className="word-card-edition">{editionName}</span> : null}
          {notice ? <span>{notice}</span> : null}
          {corrected ? <span className="word-card-corrected">{CARD_TEXTS.corrected}</span> : null}
          {word.prevDate ? <span>{CARD_TEXTS.prevDate}</span> : null}
        </p>
      ) : null}
    </article>
  )
}

/** 言葉が新しい形の記録の時の、押せない淡いカード（その言葉の order の位置に置く。docs/SPEC.md の 7.1。設計: 段階2の 1.21） */
export function NewerWordCard({ wordId }: { wordId: string }): JSX.Element {
  return (
    <article className="word-card is-newer" data-testid={testIds.wordCard} data-word-id={wordId}>
      <p className="word-card-newer">{LIST_TEXTS.newerWord}</p>
    </article>
  )
}
