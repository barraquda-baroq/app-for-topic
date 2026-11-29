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
// - 開いた時に、その言葉を既読にし、その版を見たにもする（1回で書く。設計: 段階2の 1.6）
// - 読み込み直した後（state.sheet が前のページの物）: 端末の中を読み終えて、その言葉を読めれば開き直し（このページの印に替える）、
//   読めなければ閉じる（DS の SheetHost と同じ。印を外すまでの間に一瞬出さない）
// - ［知ってる］（見出しの語・つながる言葉の行）は閉じた時に書く（src/features/topic/useKnownPresses.ts）。閉じる・ほかの言葉へ替わる・
//   画面が替わると、言葉ごとの部品（OpenWord）が消えて書く
// - 閉じた時のフォーカスは、シートとパネルが開いた所（カードの見出しのボタン）へ戻す。幅の切り替えでカードが描き直されて戻る先が無い
//   時・クリップの窓を開いたまま戻った時（窓が #root を inert にしていてシートが戻せない）は、同じ言葉のカードへ戻す（段階2の通しの
//   確かめで足した。開発）
// - 言葉から言葉へ（つながる言葉・本文の中の言葉を押して進む・来た道・言葉の箱）は W3b（loadWordView の net を使う）
// props・オブジェクトの鍵に know・markRead・markSeen を使わない（docs/SPEC.md の 16.6 の 59）
import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { FIXED_TEXTS, wordKindLabel } from '../../domain/fixedTexts'
import { editionIdOfRecordId } from '../../domain/ids'
import type { ShownCorrection, ShownWord } from '../../domain/repair'
import { loadWordView, markRead, topicOutlets, useApp, type EditionView } from '../../store/appStore'
import { notify } from '../../store/uiStore'
import { useWidthClass } from '../../ui/hooks'
import { testIds } from '../top/testIds'
import { editionNameOfId } from '../top/texts'
import { ClipButton } from './ClipButton'
import { openedOnThisPage, sheetState, usePanelSlots, useCurrentLocation, useTopicSheet, type TopicSheetState } from './sheets'
import { TopicPanel } from './TopicPanel'
import { TopicSheet } from './TopicSheet'
import { isKnownOrPressed, useKnownPresses } from './useKnownPresses'
import { WordDetail } from './WordDetail'
import { DETAIL_TEXTS } from './wordTexts'
import './topic.css'

const NO_CORRECTIONS: readonly ShownCorrection[] = []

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

/**
 * その言葉のカードの見出しのボタンへフォーカスする（無ければ何もしない）。「既読 n件」に畳んだ中の物は見えないので、見えている物
 * （checkVisibility の無いブラウザは offsetParent で見る）を選ぶ
 */
function focusCardOf(wordId: string): void {
  for (const card of document.querySelectorAll<HTMLElement>(`[data-testid="${testIds.wordCard}"]`)) {
    if (card.getAttribute('data-word-id') !== wordId) continue
    const button = card.querySelector<HTMLElement>('.word-card-open')
    if (!button || !(button.checkVisibility?.({ visibilityProperty: true }) ?? button.offsetParent !== null)) continue
    button.focus({ preventScroll: true })
    return
  }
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
  // 言葉ごとに作り直す（ほかの言葉へ替わると、押した［知ってる］を書き、読み直す）
  return <OpenWord key={current.id} sheet={current} fresh={openedOnThisPage(location.state)} />
}

/** 開いている1つの言葉（読んだ写し・押した［知ってる］を持ち、シートかパネルに出す） */
function OpenWord({ sheet, fresh }: { sheet: TopicSheetState; fresh: boolean }): JSX.Element | null {
  const { closeTopic } = useTopicSheet()
  const navigate = useNavigate()
  const currentLocation = useCurrentLocation()
  const id = sheet.id
  const storeReady = useApp((s) => s.status === 'ready')
  const viewWord = useApp((s) => wordInView(s.opened.view, id))
  const viewCorrections = useApp((s) => correctionsInView(s.opened.view, id))

  // 読んだ写し（開いている間は替えない。開いている版にあればそれ、無ければ端末から読んだ物）
  const [shown, setShown] = useState<Shown | null>(null)
  if (shown === null && viewWord) setShown({ kind: 'ready', word: viewWord, corrections: viewCorrections ?? [] })
  useEffect(() => {
    if (shown !== null || viewWord || !storeReady) return
    let alive = true
    void loadWordView(id).then(
      (v) => {
        if (!alive) return
        setShown((prev) => prev ?? (v.kind === 'ready' ? { kind: 'ready', word: v.word, corrections: v.corrections } : v))
      },
      (e: unknown) => {
        // 端末から読めなかった（Dexie の誤り）: 「読み込み中…」のまま止めず、読めない時と同じく閉じる（下の effect が閉じる。
        // 設計: 段階2の 1.9 の「読めない時は閉じる」）。拒否を受けずに放っておくと、閉じもせず ×・Esc・戻るでしか抜けられない
        console.warn('言葉を端末から読めませんでした', e)
        if (alive) setShown((prev) => prev ?? { kind: 'none' })
      },
    )
    return () => {
      alive = false
    }
  }, [id, shown, viewWord, storeReady])

  // 読み込み直した後: 読めれば開き直し（このページの印に替える）、読めなければ閉じる。このページで開いた物は、読めなければ閉じる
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
      { replace: true, state: { ...state, ...sheetState(id, sheet.side) } },
    )
  }, [shown, fresh])

  // 開いた時に、その言葉を既読に・その版を見たに（1回だけ）
  const word = shown?.kind === 'ready' ? shown.word : null
  const readDone = useRef(false)
  useEffect(() => {
    if (!fresh || !word || readDone.current) return
    readDone.current = true
    markRead(word.editionId, word.id, { seen: true })
  }, [fresh, word])

  // 開いた時に「知ってる」だった語（見出しの語・つながる言葉。開いている間は替えない。押した語・裏になって書いた語も、閉じるまで押した
  // 物のまま）。閉じずにほかの言葉から替わった時は、前の言葉で押した語はまだ書いていない（前の部品の後片付けで書くのは、この部品を描いた
  // 後）ので、まだ書いていない押した語も数える（設計: 段階2の 1.13・docs/SPEC.md の 5.8）
  const knownTermIds = useMemo<ReadonlySet<string>>(() => {
    if (!word) return new Set()
    const user = useApp.getState().user
    const terms = [{ termId: word.termId, asOf: word.asOf }, ...word.related.map((r) => ({ termId: r.termId, asOf: r.asOf }))]
    return new Set(terms.filter((t) => t.termId && isKnownOrPressed(user, t.termId, t.asOf)).map((t) => t.termId))
  }, [word])
  const presses = useKnownPresses()

  // 閉じた後にフォーカスがどこにも無い時は、同じ言葉のカードの見出しのボタンへ戻す。開いた所へ戻すのはシート（Modal）とパネルだが、
  // 開いた所のカードが幅の切り替え（パネルとシートの入れ替え）で描き直された時・読み込み直した後に開き直した時は、戻る先が無くなって
  // いる（開発。設計: 段階2の 2. の「閉じた時は開いたカードの見出しのボタンへ」・8. の 8）。この後片付けはシートとパネルが
  // フォーカスを戻した後（useEffect の後片付けは描いた後に動く）なので、戻せた時は何もしない
  useEffect(
    () => () => {
      const active = document.activeElement
      if (!active || active === document.body) focusCardOf(id)
    },
    [id],
  )

  const width = useWidthClass()
  const slot = usePanelSlots((s) => (sheet.side ? s[sheet.side] : null))
  const asPanel = width === 'L' && slot !== null

  if (!fresh || (shown !== null && shown.kind !== 'ready')) return null
  const corrections = shown?.kind === 'ready' ? shown.corrections : NO_CORRECTIONS
  const title = wordTitle(id, word)
  const clip = word ? <ClipButton topic={word} corrections={corrections} /> : null
  const body = word ? (
    <WordDetail
      word={word}
      corrections={corrections}
      mode={asPanel ? 'panel' : 'sheet'}
      knownTermIds={knownTermIds}
      pressed={presses.pressed}
      onPressKnown={presses.press}
      onUndoKnown={presses.undo}
      outlets={topicOutlets()}
    />
  ) : (
    <p className="muted topic-loading" role="status">
      {DETAIL_TEXTS.loading}
    </p>
  )
  if (asPanel)
    return (
      <TopicPanel slot={slot} title={title} actions={clip} onClose={closeTopic}>
        {body}
      </TopicPanel>
    )
  return (
    <TopicSheet title={title} footer={clip} onClose={closeTopic}>
      {body}
    </TopicSheet>
  )
}
