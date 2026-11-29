// 言葉の詳細を出す所（docs/SPEC.md の 9. の「詳細」・14.5・作り直しの設計の 3.3）。src/App.tsx の RootLayout（ログインの関所の中・画面の後）に
// 1つだけ置く（画面ごとに置かない。どの画面から開いても、履歴の state.sheet を見てここが出す。設計: 段階2の 1.9）。
// - 出し方: S・M は下からのシート（TopicSheet = 今の Modal）。L は state.sheet.side（いつも 'right'）の差し込み口（トップの右の PanelSlot）が
//   出ていれば右のパネル（TopicPanel）、出ていなければ（追いつきの画面・side が null）真ん中の小さな画面（TopicSheet）。L で開いた詳細は、
//   幅が変わる（向きを変える）と、同じ state のままシートとパネルが入れ替わる（読んだ言葉・押した［知ってる］は替わらない。docs/SPEC.md の 17.6）
// - 言葉と訂正: 開いている版（useApp の opened.view が ready）にその言葉があればそれ（描画と同じ時にそろう。シートが空で開かない）、
//   無い時（追いつきの画面・また話題に の前の言葉・読み込み直した後にほかの版の言葉を開いていた）は loadWordView で端末から読む（読む間は
//   「読み込み中…」）。読めない（30日で消えた・端末に無い）時は閉じ、新しい形の記録（v: 3 以上）は「新しい形の記録（アプリを更新して
//   ください）」と知らせて閉じる。端末の保存先が誤りを返した時（iPhone で裏から戻った直後の IndexedDB の接続切れなど）も、読み込み中の
//   まま止めずに同じく閉じる。開いている間は、版が替わっても読んだ写しのまま出す
// - 開いた時に、その言葉を既読にし、その版を見たにもする（1回で書く。設計: 段階2の 1.6）。言葉から進んだ先（来た道がある）は既読だけに
//   する（その版は見たにしない。W3b の点検で直した。開発）
// - 読み込み直した後（state.sheet が前のページの物）: 端末の中を読み終えて、その言葉を読めれば開き直し（このページの印に替える）、
//   読めなければ閉じる（DS の SheetHost と同じ。印を外すまでの間に一瞬出さない）
// - ［知ってる］（見出しの語・つながる言葉の行）は閉じた時に書く（src/features/topic/useKnownPresses.ts）。閉じる・ほかの言葉へ替わる・
//   画面が替わると、言葉ごとの部品（WordSession）が消えて書く
// - 閉じた時のフォーカスは、シートとパネルが開いた所（カードの見出しのボタン）へ戻す。幅の切り替えでカードが描き直されて戻る先が無い
//   時・クリップの窓を開いたまま戻った時（窓が #root を inert にしていてシートが戻せない）は、同じ言葉のカード（無ければ来た道の最初の
//   言葉のカード。追いつきの画面では行の語のボタン）へ戻す（段階2の通しの確かめで足した。開発）
// - 言葉から言葉へ（作り直しの設計の 3.4。D35。W3b）: 言葉ごとに loadWordView の net（前の言葉から・本文の中の言葉の印の候補・行き先）を
//   読み足して詳細に渡す（開いている版の言葉も。網を読む間は、本文を素の文で出す）。行き先が word の語・前の言葉からを押すと、
//   src/features/topic/sheets.ts の stepTo で同じシート・パネルの中身をその言葉に替え（履歴を増やさない。来た道に今の言葉を足す）、
//   詳細の頭に「← 〇〇へ戻る」（stepBack）を出す。中身を替えた時は、中身の頭へ送り直し、見出しへフォーカスを移す（WordDetail）。
//   シート・パネルは、言葉から言葉へ進む・戻る間は同じ物のまま（出る動きを繰り返さない・後ろの画面へフォーカスが戻らない。鍵は来た道の
//   最初の言葉。カードなど詳細の外から開き直すと作り直し、閉じた時はその時に押したカードへフォーカスを戻す）にし、言葉ごとの部品
//   （WordSession。押した［知ってる］・開いた時に知ってるだった語）は、シート・パネルの中の差し込み口へ createPortal する（幅の切り替えで
//   シートとパネルが入れ替わっても、押した［知ってる］が消えない）。言葉の箱の Esc はシート・パネルの onEscape で、箱だけを閉じる。
//   来た道の言葉の名前は、このシートで出した言葉から引き（読み込み直した後は端末から読む）、出せない言葉なら「戻る」を出さない。
//   押した事・進んだ事・開いた箱は何も記録しない（D21。既読は今のまま、詳細を開いた言葉だけ。進んだ先の版は見たにしない）
// props・オブジェクトの鍵に know・markRead・markSeen を使わない（docs/SPEC.md の 16.6 の 59）
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX, type MutableRefObject } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { FIXED_TEXTS, wordKindLabel } from '../../domain/fixedTexts'
import { editionIdOfRecordId } from '../../domain/ids'
import type { ShownCorrection, ShownWord } from '../../domain/repair'
import { loadWordView, markRead, topicOutlets, useApp, type EditionView, type WordNetView } from '../../store/appStore'
import { notify } from '../../store/uiStore'
import { useWidthClass } from '../../ui/hooks'
import { testIds } from '../top/testIds'
import { editionNameOfId } from '../top/texts'
import { ClipButton } from './ClipButton'
import { openedOnThisPage, sheetState, usePanelSlots, useCurrentLocation, useTopicSheet, type TopicSheetState } from './sheets'
import { TopicPanel } from './TopicPanel'
import { TopicSheet } from './TopicSheet'
import { isKnownOrPressed, useKnownPresses } from './useKnownPresses'
import { WordDetail, type DetailBack } from './WordDetail'
import { DETAIL_TEXTS } from './wordTexts'
import './topic.css'

const NO_CORRECTIONS: readonly ShownCorrection[] = []
const NO_TRAIL: readonly string[] = []

/** 開いた言葉（読んだ写しと訂正）か、出せない（none = 端末に無い・読めない、newer = 新しい形の記録） */
type Shown = { kind: 'ready'; word: ShownWord; corrections: readonly ShownCorrection[] } | { kind: 'newer' } | { kind: 'none' }

/** 開いている版（ready）の中の、その言葉（無ければ null） */
function wordInView(view: EditionView | null, id: string): ShownWord | null {
  return view?.kind === 'ready' ? (view.words.find((w) => w.id === id) ?? null) : null
}

/** 開いている版（ready）の中の、その言葉の訂正（無ければ undefined） */
function correctionsInView(view: EditionView | null, id: string): ShownCorrection[] | undefined {
  return view?.kind === 'ready' ? view.corrections[id] : undefined
}

/** 閉じた時にフォーカスを戻す先（トップのカードの見出しのボタンと、追いつきの画面の行の語のボタン。W3c の点検で行を足した。開発） */
const FOCUS_BACK_TARGETS = [
  { testId: testIds.wordCard, button: '.word-card-open' },
  { testId: testIds.catchUpRow, button: '.catch-up-open' },
] as const

/**
 * その言葉のカード（追いつきの画面では行）の語のボタンへフォーカスする（無ければ何もせず false）。「既読 n件」に畳んだ中の物は見えない
 * ので、見えている物（checkVisibility の無いブラウザは offsetParent で見る）を選ぶ
 */
function focusCardOf(wordId: string): boolean {
  for (const target of FOCUS_BACK_TARGETS)
    for (const card of document.querySelectorAll<HTMLElement>(`[data-testid="${target.testId}"]`)) {
      if (card.getAttribute('data-word-id') !== wordId) continue
      const button = card.querySelector<HTMLElement>(target.button)
      if (!button || !(button.checkVisibility?.({ visibilityProperty: true }) ?? button.offsetParent !== null)) continue
      button.focus({ preventScroll: true })
      return true
    }
  return false
}

/**
 * 詳細の題（頭の行「11/28（土）12:00版・きょうの話題」。分からない所は書かない。読む間は言葉の id の頭の版だけ）。
 * 作り直しの設計の 3.3 の 1.
 */
export function wordTitle(wordId: string, word: Pick<ShownWord, 'editionId' | 'kind'> | null): string {
  const editionId = word?.editionId ?? editionIdOfRecordId(wordId)
  const parts = [editionId ? editionNameOfId(editionId) : null]
  if (word) parts.push(wordKindLabel(word.kind))
  return parts.filter((s): s is string => Boolean(s)).join('・')
}

export function TopicHost(): JSX.Element | null {
  const { current } = useTopicSheet()
  const location = useLocation()
  if (!current) return null
  // 鍵は来た道の最初の言葉（来た道が無ければ今の言葉）: 言葉から言葉へ進む・戻る（stepTo・stepBack）の間は最初の言葉が替わらないので、
  // シート・パネルは同じ物のまま（言葉ごとの部品は WordSession。言葉が替わると作り直す）。カードなど詳細の外から開き直す（openTopic。
  // 来た道は空に戻る）と作り直し、その時に押した所（カードの見出しのボタン）を、閉じた時にフォーカスを戻す先にする（L のパネルは一覧を
  // inert にしないので、パネルを出したまま別のカードを押せる。設計: 段階2の 2. の「閉じた時は開いたカードの見出しのボタンへ」）
  return <OpenSheet key={current.trail?.[0] ?? current.id} sheet={current} fresh={openedOnThisPage(location.state)} />
}

/**
 * 来た道の1つ前の言葉の名前（このシートで出した言葉 → 開いている版 → 端末から読む。読む間は undefined、出せない言葉は null）。
 * 名前はこの部品の中だけに持ち、どこにも書かない（D21）
 */
function usePrevName(prevId: string | null, shownNames: MutableRefObject<Map<string, string>>, storeReady: boolean) {
  const inView = useApp((s) => (prevId ? (wordInView(s.opened.view, prevId)?.word ?? null) : null))
  const [fetched, setFetched] = useState<{ id: string; name: string | null } | null>(null)
  const known = prevId ? (shownNames.current.get(prevId) ?? inView) : null
  useEffect(() => {
    if (prevId === null || known !== null || !storeReady) return
    let alive = true
    void loadWordView(prevId).then(
      (v) => {
        if (alive) setFetched({ id: prevId, name: v.kind === 'ready' ? v.word.word : null })
      },
      () => {
        if (alive) setFetched({ id: prevId, name: null })
      },
    )
    return () => {
      alive = false
    }
  }, [prevId, known, storeReady])
  if (prevId === null) return null
  if (known !== null) return known
  return fetched?.id === prevId ? fetched.name : undefined
}

/** 開いている詳細（シートかパネル。言葉ごとに読んだ写し・網を持ち、中身は言葉ごとの WordSession） */
function OpenSheet({ sheet, fresh }: { sheet: TopicSheetState; fresh: boolean }): JSX.Element | null {
  const { closeTopic, stepTo, stepBack } = useTopicSheet()
  const navigate = useNavigate()
  const currentLocation = useCurrentLocation()
  const id = sheet.id
  const trail = sheet.trail ?? NO_TRAIL
  const storeReady = useApp((s) => s.status === 'ready')
  const viewWord = useApp((s) => wordInView(s.opened.view, id))
  const viewCorrections = useApp((s) => correctionsInView(s.opened.view, id))

  // 読んだ写し（言葉ごと。開いている間は替えない。開いている版にあればそれ、無ければ端末から読んだ物）
  const [loaded, setLoaded] = useState<{ id: string; shown: Shown } | null>(null)
  let shown = loaded?.id === id ? loaded.shown : null
  if (shown === null && viewWord) {
    shown = { kind: 'ready', word: viewWord, corrections: viewCorrections ?? [] }
    setLoaded({ id, shown })
  }
  // 言葉から言葉への網（言葉ごと。読む間は null）
  const [netOf, setNetOf] = useState<{ id: string; net: WordNetView } | null>(null)
  const net = netOf?.id === id ? netOf.net : null
  useEffect(() => {
    if (!storeReady) return
    let alive = true
    void loadWordView(id).then(
      (v) => {
        if (!alive) return
        if (v.kind === 'ready') setNetOf({ id, net: v.net })
        setLoaded((prev) =>
          prev?.id === id
            ? prev
            : { id, shown: v.kind === 'ready' ? { kind: 'ready', word: v.word, corrections: v.corrections } : v },
        )
      },
      (e: unknown) => {
        // 端末から読めなかった（Dexie の誤り）: 「読み込み中…」のまま止めず、読めない時と同じく閉じる（下の effect が閉じる。
        // 設計: 段階2の 1.9 の「読めない時は閉じる」）。開いている版の言葉は、網だけを出さずにそのまま出す
        console.warn('言葉を端末から読めませんでした', e)
        if (alive) setLoaded((prev) => (prev?.id === id ? prev : { id, shown: { kind: 'none' } }))
      },
    )
    return () => {
      alive = false
    }
  }, [id, storeReady])

  // 読み込み直した後: 読めれば開き直し（このページの印に替える。来た道もそのまま）、読めなければ閉じる。このページで開いた物
  // （言葉から進んだ先も）は、読めなければ閉じる
  useEffect(() => {
    if (shown === null) return
    if (shown.kind !== 'ready') {
      if (fresh && shown.kind === 'newer') notify(FIXED_TEXTS.newerRecord)
      closeTopic()
      return
    }
    if (fresh) return
    const loc = currentLocation()
    const state = loc.state && typeof loc.state === 'object' ? (loc.state as Record<string, unknown>) : {}
    void navigate(
      { pathname: loc.pathname, search: loc.search },
      { replace: true, state: { ...state, ...sheetState(id, sheet.side, trail) } },
    )
  }, [shown, fresh])

  // 開いた時に、その言葉を既読に（言葉ごとに1回。言葉から進んだ先も「詳細を開いた言葉」なので既読にする。言葉の箱は既読にしない）。
  // その版を見たにするのは、詳細の外（一覧のカード・追いつき・また話題に）から開いた言葉（来た道が空）だけ。言葉から進んだ先
  // （来た道がある）の版は見たにしない（見たは「その版の一覧を見たか」。docs/SPEC.md の 7.4。前の版の言葉へ1つ進んだだけで、追いつきの
  // 最後に見た版がその版へ跳び、見ていない版の帯が消えたり数が減ったりしないように。src/domain/catchUp.ts）
  const word = shown?.kind === 'ready' ? shown.word : null
  const fromOutside = trail.length === 0
  const readDone = useRef<string | null>(null)
  useEffect(() => {
    if (!fresh || !word || readDone.current === word.id) return
    readDone.current = word.id
    markRead(word.editionId, word.id, { seen: fromOutside })
  }, [fresh, word, fromOutside])

  // このシートで出した言葉の名前（来た道の「〇〇へ戻る」に使う。この部品の中だけ）
  const shownNames = useRef(new Map<string, string>())
  useEffect(() => {
    if (word) shownNames.current.set(word.id, word.word)
  }, [word])
  const prevId = trail.length ? trail[trail.length - 1] : null
  const prevName = usePrevName(prevId, shownNames, storeReady)
  const back = useMemo<DetailBack | null>(
    () => (prevId && prevName ? { wordId: prevId, word: prevName, onPress: stepBack } : null),
    [prevId, prevName, stepBack],
  )

  // 閉じた後にフォーカスがどこにも無い時は、同じ言葉（無ければ来た道の最初の言葉）のカードの見出しのボタンへ戻す。開いた所へ戻すのは
  // シート（Modal）とパネルだが、開いた所のカードが幅の切り替え（パネルとシートの入れ替え）で描き直された時・読み込み直した後に開き直した
  // 時は、戻る先が無くなっている（開発。設計: 段階2の 2. の「閉じた時は開いたカードの見出しのボタンへ」・8. の 8）。この後片付けは
  // シートとパネルがフォーカスを戻した後（useEffect の後片付けは描いた後に動く）なので、戻せた時は何もしない
  const cardIds = useRef<readonly string[]>([id])
  useEffect(() => {
    cardIds.current = [id, ...trail]
  })
  useEffect(
    () => () => {
      const active = document.activeElement
      if (!active || active === document.body) for (const w of cardIds.current) if (focusCardOf(w)) break
    },
    [],
  )

  // 言葉の箱の Esc（シート・パネルが閉じる前に呼ぶ。箱が開いていれば箱だけを閉じて止める）
  const noteCloser = useRef<(() => boolean) | null>(null)
  const onEscape = useCallback(() => noteCloser.current?.() ?? false, [])

  // 言葉ごとの中身の差し込み口（シート・パネルの中。中身を替えた時は頭へ送り直す）
  const [target, setTarget] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const scroller = target?.closest<HTMLElement>('.modal-body, .topic-panel-body')
    if (scroller) scroller.scrollTop = 0
  }, [id, target])

  const width = useWidthClass()
  const slot = usePanelSlots((s) => (sheet.side ? s[sheet.side] : null))
  const asPanel = width === 'L' && slot !== null

  if (!fresh || (shown !== null && shown.kind !== 'ready')) return null
  const corrections = shown?.kind === 'ready' ? shown.corrections : NO_CORRECTIONS
  const title = wordTitle(id, word)
  const clip = word ? <ClipButton word={word} corrections={corrections} /> : null
  // シート・パネルの中身は、差し込み口と「読み込み中…」だけ。言葉ごとの部品（WordSession）はシート・パネルの外に置き（シートとパネルが
  // 入れ替わっても作り直さない）、差し込み口へ createPortal する
  const body = (
    <>
      <div ref={setTarget} className="topic-body" />
      {word ? null : (
        <p className="muted topic-loading" role="status">
          {DETAIL_TEXTS.loading}
        </p>
      )}
    </>
  )
  const session = word ? (
    <WordSession
      key={word.id}
      word={word}
      corrections={corrections}
      mode={asPanel ? 'panel' : 'sheet'}
      net={net}
      back={back}
      onOpenWord={stepTo}
      noteCloser={noteCloser}
      target={target}
    />
  ) : null
  return (
    <>
      {asPanel ? (
        <TopicPanel slot={slot} title={title} actions={clip} onClose={closeTopic} onEscape={onEscape}>
          {body}
        </TopicPanel>
      ) : (
        <TopicSheet title={title} footer={clip} onClose={closeTopic} onEscape={onEscape}>
          {body}
        </TopicSheet>
      )}
      {session}
    </>
  )
}

interface WordSessionProps {
  word: ShownWord
  corrections: readonly ShownCorrection[]
  mode: 'sheet' | 'panel'
  net: WordNetView | null
  back: DetailBack | null
  onOpenWord: (wordId: string) => void
  noteCloser: MutableRefObject<(() => boolean) | null>
  /** シート・パネルの中の差し込み口（まだ無ければ何も出さない） */
  target: HTMLElement | null
}

/**
 * 言葉ごとの中身（言葉が替わると作り直す: 押した［知ってる］を書き、開いた時に知ってるだった語を決め直す。シートとパネルが入れ替わっても
 * 作り直さない）
 */
function WordSession({
  word,
  corrections,
  mode,
  net,
  back,
  onOpenWord,
  noteCloser,
  target,
}: WordSessionProps): JSX.Element | null {
  // 開いた時に「知ってる」だった語（見出しの語・つながる言葉。開いている間は替えない。押した語・裏になって書いた語も、閉じるまで押した
  // 物のまま）。閉じずにほかの言葉から替わった時は、前の言葉で押した語はまだ書いていない（前の部品の後片付けで書くのは、この部品を描いた
  // 後）ので、まだ書いていない押した語も数える（設計: 段階2の 1.13・docs/SPEC.md の 5.8）
  const knownTermIds = useMemo<ReadonlySet<string>>(() => {
    const user = useApp.getState().user
    const terms = [{ termId: word.termId, asOf: word.asOf }, ...word.related.map((r) => ({ termId: r.termId, asOf: r.asOf }))]
    return new Set(terms.filter((t) => t.termId && isKnownOrPressed(user, t.termId, t.asOf)).map((t) => t.termId))
  }, [word])
  const presses = useKnownPresses()
  if (!target) return null
  return createPortal(
    <WordDetail
      word={word}
      corrections={corrections}
      mode={mode}
      knownTermIds={knownTermIds}
      pressed={presses.pressed}
      onPressKnown={presses.press}
      onUndoKnown={presses.undo}
      net={net}
      onOpenWord={onOpenWord}
      back={back}
      noteCloser={noteCloser}
      outlets={topicOutlets()}
    />,
    target,
  )
}
