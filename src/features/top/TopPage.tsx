// トップの画面（docs/SPEC.md の 9.・14.5）と前の版（#/e/{版の id}。同じ画面で開く。設計: 段階2の 1.3〜1.8・2.・作り直しの設計の 3.2）。
// - #/ はいちばん新しい出せる版に付いていく（ストアの openEdition(null)）。#/e/{id} はその版を開く（openEdition(id)。id が読めない時は
//   「見つかりません」）。ほかの画面（版の一覧・設定）へ移っても開いた版は変えない（版の一覧・ヘッダーの版の表示がその版のまま）
// - 並べ方は S・M・L とも1列（src/features/top/WordList.tsx。最大幅 約720px で真ん中）。上から状態の1行・追いつきの帯 → 言葉の一覧
//   （種類ごとの区切り・また話題に・「既読 n件」）→ この版の選び方
// - L は詳細を右のパネルに出す（右の置き場 .top-panel-lane に差し込み口 PanelSlot を1つ置く。パネルが出ている間は、一覧を左の空きの
//   真ん中へ寄せ、パネルと重ねない。一覧は使えるまま（inert にしない）で、次のカードを続けて開ける。■ で並べ方を見てもらう）
// - カードを押すと、S・M・L とも side 'right' で詳細を開く（S・M はシート。開いたまま L へ広げるとパネルに替わる。どこに出すかは
//   src/features/topic/TopicHost.tsx）
// - 既読を沈める並びは画面を出した時（この画面を開いた時・版が替わった時）に決め、その画面の間は変えない（詳細を閉じるたびにカードが動くと、
//   指の下で一覧がずれる。その場では淡くするだけ。設計: 段階2の 1.6）。別の端末の既読が届いても沈め直さない
// - 版を見たにするのは、同期が落ち着いた後に 3秒出ていた時か、一覧を操作した時だけ（src/features/top/useSeenMark.ts）
// - ほかの画面から戻った時は、版ごとに覚えた一覧の位置（ページのスクロール）へ戻す（src/store/uiStore.ts の useTopUi。読み込み直した・
//   開き直した時は先頭から。設計: 段階2の 2.）
// - 版がまだ無い時は「まだ版はありません」と届く時期（top-empty。届く時刻の案内で足りる。docs/SPEC.md の 17.6 の 7・8）、出せる版が
//   無く言葉がそろうのを待っている時は「版を受け取っています…」（top-waiting）。どちらの時も状態の1行・追いつきの帯は出さない（1.7・1.21）。
//   版の記録が新しい形の物だけで出せる版が無い時は、top-empty を出さず、状態の1行（新しい形の記録です…）を出す（届いているのに
//   「まだ版はありません」とは言わない。設計: 段階2の 1.7 の 0. と 3.）
// 言葉は src/features/top/texts.ts、testid は src/features/top/testIds.ts
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type JSX } from 'react'
import { useParams } from 'react-router-dom'
import { parseEditionId } from '../../domain/ids'
import { openEdition, useApp, type OpenedEdition } from '../../store/appStore'
import { useTopUi } from '../../store/uiStore'
import { useDocumentTitle, useWidthClass } from '../../ui/hooks'
import { AppHeader } from '../../ui/Layout'
import { NotFound } from '../../ui/NotFound'
import { PanelSlot, useTopicSheet } from '../topic/sheets'
import { CatchUpBand } from './CatchUpBand'
import { ChoiceNote } from './ChoiceNote'
import { EditionStatus, NewerOnlyStatus, PastEditionStatus } from './EditionStatus'
import { WordList, type ReadyView, type WordListState } from './WordList'
import { EMPTY_NOTE, EMPTY_TITLE, PAST_TEXTS, WAITING_TEXT } from './texts'
import { testIds } from './testIds'
import { useSeenMark } from './useSeenMark'
import './top.css'

const NONE: readonly string[] = []

/**
 * 画面を出した時の既読（沈める並び）。出している版が替わった時だけ取り直す（その画面の間は、既読が増えても変えない）。
 * editionId が null（まだ出していない）の間は空
 */
function useSunkIds(editionId: string | null, readIds: readonly string[]): ReadonlySet<string> {
  const [snap, setSnap] = useState<{ editionId: string | null; ids: ReadonlySet<string> }>(() => ({
    editionId,
    ids: new Set(editionId === null ? NONE : readIds),
  }))
  if (snap.editionId !== editionId) {
    const next = { editionId, ids: new Set(editionId === null ? NONE : readIds) }
    setSnap(next)
    return next.ids
  }
  return snap.ids
}

/**
 * 今の行き先で出す物。前の版（target が id）は、その版を開き終えるまで出さない（付いていく版が一瞬出ないように）。トップ（target が null）も、
 * 前の版から戻って付いていく版を読み終えるまで出さない
 */
function viewFor(opened: OpenedEdition, target: string | null): OpenedEdition | null {
  if (target === null) return opened.follow ? opened : null
  return !opened.follow && opened.view?.editionId === target ? opened : null
}

export function TopPage(): JSX.Element {
  const { editionId: param } = useParams()
  const target = param === undefined ? null : param
  const valid = target === null || parseEditionId(target) !== null
  useDocumentTitle(undefined)

  const opened = useApp((s) => s.opened)
  const reads = useApp((s) => s.user.reads)
  const shown = valid ? viewFor(opened, target) : null

  // 開く版（読めない id の時は開かない。その画面を離れても開いた版は変えない）。開いた後に、ほかの所（版の一覧・追いつきの画面・
  // 作り物の版を入れ終えた時）がトップに付いていく版へ戻した時も、この行き先の版を開き直す（開き終えて合えば、もう呼ばない）
  const matched = shown !== null
  useEffect(() => {
    if (valid) void openEdition(target)
  }, [target, valid])
  useEffect(() => {
    if (valid && !matched) void openEdition(target)
  }, [target, valid, matched, opened])
  const past = target !== null
  const view = shown?.view?.kind === 'ready' ? shown.view : null
  const editionId = view?.editionId ?? null
  const readIds = editionId === null ? NONE : (reads[editionId]?.topicIds ?? NONE)
  const sunk = useSunkIds(editionId, readIds)
  const corrections = view?.corrections
  const list = useMemo<WordListState | null>(
    () =>
      editionId === null
        ? null
        : {
            editionId,
            sunk,
            read: new Set(readIds),
            corrected: new Set(Object.entries(corrections ?? {}).flatMap(([id, cs]) => (cs.length ? [id] : []))),
          },
    [editionId, sunk, readIds, corrections],
  )
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  useSeenMark(editionId, root)
  const wide = useWidthClass() === 'L'
  const { current, openTopic } = useTopicSheet()
  const onOpen = useCallback((wordId: string) => openTopic(wordId, { side: 'right' }), [openTopic])
  // L でパネルが出ている間（一覧を左の空きへ寄せる）
  const withPanel = wide && current?.side === 'right'

  if (!valid) return <NotFound />
  return (
    <>
      <AppHeader />
      {view && list ? (
        <main className={`top${wide ? ' top-wide' : ''}${withPanel ? ' has-panel' : ''}`} data-testid={testIds.topPage}>
          <h1 className="visually-hidden">トップ</h1>
          <TopEdition view={view} list={list} past={past} rootRef={setRoot} onOpen={onOpen} />
          {wide ? (
            <div className="top-panel-lane">
              <PanelSlot side="right" />
            </div>
          ) : null}
        </main>
      ) : (
        <main className="page page-narrow top" data-testid={testIds.topPage}>
          <h1 className="visually-hidden">トップ</h1>
          {shown ? <TopBlank opened={shown} past={past} /> : null}
        </main>
      )}
    </>
  )
}

/** 状態の1行と追いつきの帯（一覧の上。前の版では「前の版を見ています」だけで、追いつきの帯は出さない） */
export function TopNotes({ past }: { past: boolean }): JSX.Element {
  return (
    <div className="top-notes">
      {past ? (
        <PastEditionStatus />
      ) : (
        <>
          <EditionStatus />
          <CatchUpBand />
        </>
      )}
    </div>
  )
}

interface TopEditionProps {
  view: ReadyView
  list: WordListState
  past: boolean
  /** 一覧の外枠（top-edition）を受け取る（その中の操作で版を見たにする。src/features/top/useSeenMark.ts） */
  rootRef: (el: HTMLDivElement | null) => void
  onOpen: (wordId: string) => void
}

/** 出している版の一覧（外枠 top-edition の data-edition-id は出している版の id） */
function TopEdition({ view, list, past, rootRef, onOpen }: TopEditionProps): JSX.Element {
  const editionId = view.editionId
  // ほかの画面から戻った時は、前の一覧の位置へ戻す（ヘッダーの外枠が先頭へ戻した後に動く）。離れる時・版が替わる時に覚える
  useLayoutEffect(() => {
    const place = useTopUi.getState().places[editionId]
    if (place) window.scrollTo(0, place.scroll)
    let last = window.scrollY
    const onScroll = () => {
      last = window.scrollY
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      useTopUi.getState().setPlace(editionId, { scroll: last })
    }
  }, [editionId])

  return (
    <div ref={rootRef} className="top-edition top-body" data-testid={testIds.topEdition} data-edition-id={editionId}>
      <TopNotes past={past} />
      <WordList view={view} list={list} onOpen={onOpen} />
      <ChoiceNote edition={view.edition} words={view.words} />
    </div>
  )
}

/** 出せる版が無い時（前の版を開けない時・待つ間・版がまだ無い時） */
function TopBlank({ opened, past }: { opened: OpenedEdition; past: boolean }): JSX.Element {
  const kind = opened.view?.kind ?? null
  const hasNewer = useApp((s) => s.newerEditions.length > 0)
  if (past) {
    // 前の版: 言葉がそろうのを待っている版は「版を受け取っています…」、新しい形の記録はそう言い、ほか（端末に無い・30日の外・出せない）は
    // 「この版は端末にありません」。どれも［いちばん新しい版へ］を添える
    if (kind === 'waiting')
      return (
        <>
          <p className="top-waiting" data-testid={testIds.topWaiting} role="status">
            {WAITING_TEXT}
          </p>
          <PastEditionStatus />
        </>
      )
    return <PastEditionStatus text={kind === 'newer' ? PAST_TEXTS.newer : PAST_TEXTS.notOnDevice} />
  }
  if (opened.waiting)
    return (
      <p className="top-waiting" data-testid={testIds.topWaiting} role="status">
        {WAITING_TEXT}
      </p>
    )
  // 新しい形の版の記録が届いている（出せる版は無い）: 「まだ版はありません」ではなく、アプリの更新が要る事を言う（設計: 段階2の 1.7 の 0.）
  if (hasNewer)
    return (
      <div className="top-notes">
        <NewerOnlyStatus />
      </div>
    )
  return (
    <div className="top-empty" data-testid={testIds.topEmpty}>
      <p className="top-empty-title">{EMPTY_TITLE}</p>
      <p className="top-empty-note">{EMPTY_NOTE}</p>
    </div>
  )
}
