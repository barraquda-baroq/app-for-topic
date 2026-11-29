// 追いつき（#/catch-up。docs/SPEC.md の 9. の「追いつき」・7.4 の reads.seen。■8 の A。設計: 段階2の 1.8・作り直しの設計の 3.5）:
// しばらく開かなかった後に、見ていない版の言葉を「ことば — 一言で」の行だけで並べ、押すと詳細へ（言葉の版。W3c）。同じ語（termId）は
// 新しい版の1つにまとめ、新しい版から順・版の中は順位（order の位置）の順。今の版にもある語は並べない（トップで読める）。どの版を見て
// いないかで出し方を変えるだけで、選ぶ言葉は変えない（D21）。トップの追いつきの帯から来た時も、行き先を直に開いた時も同じ。
// - 追いつく版はストアの catchUpTargets（新しい方から6版の中で、出している版より前で、最後に見た版より後の版）。catchUpTargets は
//   いちばん新しい出せる版に付いていく時の版を「出している版」にするので、開いた時に付いていく版を開き（openEdition(null)。前の版
//   #/e/{id} から来た時も。トップへ戻れば TopPage がその行き先の版を開き直す）、付いていく版が出せるようになった所で1回だけ決める。
//   決めた後は、見たにした・ほかの端末から既読が届いた、でも変えない（設計: 段階2の 1.8 の「開いた時に決めて画面の間は変えない」）。
//   出せる版がまだ無い間（版が届く前）は「追いつく版はありません」を出し、出せる版が届いた所で決める
// - 言葉は loadCatchUp で、追いつく版だけを Dexie から読む（多くて5版・25語。30日分を読まない。16.6 の 56）。読み終えて並べたら、
//   追いつく版を全部「見た」にする（帯にも、次からこの画面にも出なくなる）
// - 並べ方: 版ごとに小見出し（「11/14（土）20:00版」。h2）を置き、その下に行（「ことば — 一言で」と、訂正のある言葉は「訂正あり」。
//   「訂正あり」の前後に読み上げだけの括弧）。読み（読み仮名）・拾ったきっかけ・印（前にも・発表から）・続報は出さない（最大30語に
//   なるので、まず一言だけを並べる）。並べた語の数・たまった数は出さない（数で急かさない。■ で見てもらう）。既読（詳細を開いた言葉）は
//   淡くするだけで沈めない
// - 行のどこを押しても語のボタンと同じ（トップのカードと同じ作り。押す前にボタンへフォーカスを移し、閉じた時にそこへ戻す。Safari は
//   押したボタンへフォーカスを移さないため）。L も1列（page-narrow）。列の差し込み口（PanelSlot）が無いので、詳細は L でも真ん中の
//   小さな画面（TopicHost が TopicSheet を出す。side は null。DS の 3.8 と同じ。設計: 段階2の 1.9）
// - 0語なら「追いつく版はありません」だけ。並べた時は、行の下に CATCH_UP_TEXTS.note
// testid catch-up-page の data-edition-ids（決めた追いつく版の id。新しい順・空白で区切る。決める前は無い）と aria-busy は、E2E と
// 見本が「決め終えた」を待つための物（CSS では選ばない）。版の区切り catch-up-edition（data-edition-id）と行 catch-up-row（data-word-id・
// data-read・data-correction）も探すためだけの物。props・オブジェクトの鍵に know・markRead・markSeen を使わない（16.6 の 59）
import { memo, useCallback, useEffect, useId, useRef, useState, type JSX, type MouseEvent } from 'react'
import type { ShownWord } from '../../domain/repair'
import { catchUpTargets, loadCatchUp, markSeen, openEdition, useApp, type CatchUpEntry } from '../../store/appStore'
import { useDocumentTitle } from '../../ui/hooks'
import { AppHeader } from '../../ui/Layout'
import { CARD_TEXTS, CATCH_UP_LINE_SEP, CATCH_UP_TEXTS, editionNameOfId } from '../top/texts'
import { testIds } from '../top/testIds'
import { useTopicSheet } from '../topic/sheets'
import './editions.css'

/** 読み込む間の言葉（ほかの画面の読み込みと同じ） */
export const LOADING_TEXT = '読み込み中…'

/** 版ごとの区切り（並びのまま、続く同じ版の言葉をまとめる。loadCatchUp の並びは新しい版から・版の中は順位の順） */
export interface CatchUpGroup {
  editionId: string
  entries: CatchUpEntry[]
}

/** 並べた言葉を版ごとの区切りにする（順は変えない） */
export function catchUpGroups(entries: readonly CatchUpEntry[]): CatchUpGroup[] {
  const groups: CatchUpGroup[] = []
  for (const e of entries) {
    const last = groups[groups.length - 1]
    if (last && last.editionId === e.edition.id) last.entries.push(e)
    else groups.push({ editionId: e.edition.id, entries: [e] })
  }
  return groups
}

/** 行に使う言葉の欄（ShownWord の一部） */
export type CatchUpRowWord = Pick<ShownWord, 'id' | 'word' | 'oneLine'>

export interface CatchUpRowProps {
  word: CatchUpRowWord
  /** 訂正がある（「訂正あり」・data-correction） */
  corrected: boolean
  /** 既読（淡い字・data-read） */
  read: boolean
  /** 押した時（呼ぶ側が openTopic(id, { side: null }) を呼ぶ） */
  onOpen: (wordId: string) => void
}

/** 追いつきの1行（「ことば — 一言で」。行のどこを押しても語のボタンと同じ） */
export const CatchUpRow = memo(function CatchUpRow({ word, corrected, read, onOpen }: CatchUpRowProps): JSX.Element {
  const button = useRef<HTMLButtonElement>(null)
  // 行のどこを押しても語のボタンと同じにする（ボタンそのものを押した時はボタンが開く。字を選んでいる時は開かない。WordCard と同じ）
  const onRowClick = (e: MouseEvent<HTMLElement>) => {
    const btn = button.current
    if (!btn || btn.contains(e.target as Node)) return
    if (window.getSelection?.()?.toString()) return
    btn.focus({ preventScroll: true })
    btn.click()
  }
  // 開く前にボタンへフォーカスを移す（Safari は押したボタンへフォーカスを移さないので、閉じた時にこの行へ戻せなくなる）
  const onButtonClick = (e: MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.focus({ preventScroll: true })
    onOpen(word.id)
  }
  return (
    <li
      className={`catch-up-row${read ? ' is-read' : ''}`}
      data-testid={testIds.catchUpRow}
      data-word-id={word.id}
      data-read={read ? 'true' : undefined}
      data-correction={corrected ? 'true' : undefined}
      onClick={onRowClick}
    >
      <p className="catch-up-line">
        <button ref={button} type="button" className="catch-up-open" onClick={onButtonClick}>
          {word.word}
        </button>
        {word.oneLine ? (
          <span className="catch-up-text">
            {CATCH_UP_LINE_SEP}
            {word.oneLine}
          </span>
        ) : null}
        {corrected ? (
          <>
            {/* 読み上げだけの括弧（一言で・語と「訂正あり」が、つながって1つに読まれないように。見た目は間を空けるだけ。W3c の点検で足した） */}
            <span className="visually-hidden">（</span>
            <span className="catch-up-corrected">{CARD_TEXTS.corrected}</span>
            <span className="visually-hidden">）</span>
          </>
        ) : null}
      </p>
    </li>
  )
})

export function CatchUpPage(): JSX.Element {
  useDocumentTitle(CATCH_UP_TEXTS.title)
  const { openTopic } = useTopicSheet()
  const storeReady = useApp((s) => s.status === 'ready')
  const followReady = useApp((s) => s.opened.follow && s.opened.view?.kind === 'ready')
  const reads = useApp((s) => s.user.reads)
  /** 付いていく版を読み終えた（端末の中を読み終えた後に1回。それでも出せる版が無ければ「追いつく版はありません」） */
  const [followed, setFollowed] = useState(false)
  /** 追いつく版（開いた時に1回だけ決める。決める前は null） */
  const [targets, setTargets] = useState<readonly string[] | null>(null)
  /** 並べた言葉（読み終えるまでは null） */
  const [entries, setEntries] = useState<readonly CatchUpEntry[] | null>(null)

  // 付いていく版を開く（端末の中を読み終える前に呼んでも読まないので、読み終えた時にもう一度呼んで、読み終えるのを待つ）
  useEffect(() => {
    let alive = true
    const done = openEdition(null)
    if (storeReady)
      void done.then(() => {
        if (alive) setFollowed(true)
      })
    return () => {
      alive = false
    }
  }, [storeReady])

  // 付いていく版が出せるようになった所で、追いつく版を1回だけ決める
  useEffect(() => {
    if (targets === null && followReady) setTargets(catchUpTargets(useApp.getState(), Date.now()))
  }, [targets, followReady])

  // 追いつく版の言葉を読んで並べ、並べたら追いつく版を全部「見た」にする（読めなかった時は付けない）
  useEffect(() => {
    if (targets === null) return
    let alive = true
    loadCatchUp(targets).then(
      (list) => {
        if (!alive) return
        setEntries(list)
        for (const id of targets) markSeen(id)
      },
      (e: unknown) => {
        console.warn('追いつきの言葉を読めませんでした', e)
        if (alive) setEntries([])
      },
    )
    return () => {
      alive = false
    }
  }, [targets])

  // 列の無い画面なので、L でも真ん中の小さな画面（side は null）
  const onOpen = useCallback((wordId: string) => openTopic(wordId, { side: null }), [openTopic])
  const busy = targets === null ? !(followed && !followReady) : entries === null
  const baseId = useId()

  return (
    <>
      <AppHeader />
      <main
        className="page page-narrow catch-up"
        data-testid={testIds.catchUpPage}
        data-edition-ids={targets?.join(' ')}
        aria-busy={busy || undefined}
      >
        <h1 className="editions-head">{CATCH_UP_TEXTS.title}</h1>
        {busy ? (
          <p className="muted editions-loading" role="status">
            {LOADING_TEXT}
          </p>
        ) : entries?.length ? (
          <>
            <div className="catch-up-list">
              {catchUpGroups(entries).map((g, gi) => {
                const headId = `${baseId}-${gi}`
                return (
                  <section
                    key={g.editionId}
                    className="catch-up-edition"
                    aria-labelledby={headId}
                    data-testid={testIds.catchUpEdition}
                    data-edition-id={g.editionId}
                  >
                    <h2 id={headId} className="catch-up-edition-head">
                      {editionNameOfId(g.editionId) ?? g.editionId}
                    </h2>
                    <ol className="catch-up-rows">
                      {g.entries.map(({ word, corrections }) => (
                        <CatchUpRow
                          key={word.id}
                          word={word}
                          corrected={corrections.length > 0}
                          read={reads[word.editionId]?.topicIds.includes(word.id) ?? false}
                          onOpen={onOpen}
                        />
                      ))}
                    </ol>
                  </section>
                )
              })}
            </div>
            <p className="catch-up-note">{CATCH_UP_TEXTS.note}</p>
          </>
        ) : (
          <p className="empty catch-up-empty">{CATCH_UP_TEXTS.empty}</p>
        )}
      </main>
    </>
  )
}
