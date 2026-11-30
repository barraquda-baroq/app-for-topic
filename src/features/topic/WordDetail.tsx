// 言葉1つの詳細の中身（作り直しの設計の 3.3。S・M の下からのシートと L の右のパネルで同じ物）。並び（見本の並び）:
//   1. 頭の行（版・種類・［クリップ］・［×］）は、シートの題・パネルの頭に出す（上に固定されるので。ここでは繰り返さない。TopicHost）。
//      言葉から進んできた時は、中身の頭に「← 〇〇へ戻る」（来た道の1つ前の言葉。src/features/topic/sheets.ts の stepBack。3.4）
//   2. 訂正の箱（ある時だけ。足した順。見出しの上）
//   3. 見出し: ことば・読み・説明の時点（asOf がある時だけ「2026年11月時点」。時期で変わる語。D26）・［知ってる］。
//      「前にも取り上げました（M/D）。」（prevDate。文だけ。前の日は端末の30日の外なのでリンクにしない）
//   4. 一言で
//   5. どういうもの？ — 見出しの横に欄の印（basis.what の by: 資料で確かめた／AI の知識（YYYY年M月ごろまで）／一部を資料で確かめた）
//   6. なぜ大事？ — 同じく欄の印（basis.why）
//   7. いま世界では — 出典つきの文の後に小さく［1］（説明の裏付けの番号）。AI の知識の文は頭に「AI の知識（…ごろまで）では、」を付け、
//      地の色と左の線で出典つきの文と見た目でも分ける。point は決まった文（道しるべがあれば「下の記事で」、無ければ「下の検索で」）
//   8. AI の見方 — 枠で囲み、見出しの下に「AI の意見の欄です（事実の欄とは分けています）。」。枠の中に、利害の断り（印がある時。maker を
//      先に）→ 立場ごとの段落（立場の名前を頭に）→ どこで分かれるか → それぞれの向きへ進むと（立場ごとに得る物・失う物）（立場の無い言葉は
//      note）→ 結びの決まった文。view が null（記録の形が分からない・立場が2つより少ない）の時は AI の見方の所を出さず、利害の断りだけを
//      同じ所に出す（断りの文を落とさない。開発）。paths が null の時は進む先だけを出さない
//   9. つながる言葉 — 1行に1語（語 — 一行の説明。その語の asOf があれば後ろに「（2026年11月時点）」。D26）。行の右に、開いた時に
//      知ってるだった語は「知ってる」の印、ほかは［知ってる］。行の後ろに「前の言葉から」（この語をつながる言葉に持つ、30日の内の
//      前の言葉。「〇〇（11/20）」を古い版から。押すとその言葉の詳細へ）
//  10. 出どころ: (1) 拾ったきっかけ（決まった文＋リンク）→ (2) 記事への道しるべ（社名「題」＋ホスト名。無い時は出さない）＋注 →
//      (3) 探す（Yahoo!ニュースで探す・Google ニュースで探す）＋注 → (4) 説明の裏付け（資料で確かめた所／AI の知識で書いた所の1行 →
//      番号つきの出典。資料が無い時は「資料で確かめた所はありません。」）。出典の表示の文は、英数字・記号の後ろの閉じ括弧・
//      句読点がその前の1字と1つのまとまりの CreditText で出す（URL の後ろの「）」だけが次の行の頭に来ないように。字は creditText のまま。W3e）
//  11. 下の細い字: 照合（主張 n件・直した n件）・書いた AI
// href にする URL は必ず決まりを通す（拾ったきっかけは triggerLinkUrl、道しるべは guideLinkUrl、出典は写しの link、探すリンクは
// searchLinks が語から作る）。外れた物はリンクにせず、文だけ出す。リンクは新しい窓・rel="noopener noreferrer"。アイコン（ファビコン）・
// 画像・先読みは付けない（詳細を開いただけでは外のホストへ何も取りに行かない。作り直しの設計の 2.5）。
// 記録の文は文のまま出す（HTML として読まない。4.6）。
// 言葉から言葉へ（作り直しの設計の 3.4。D35。W3b）: 網（net。src/store/appStore.ts の loadWordView の net）と onOpenWord を渡すと、
// - 本文（どういうもの？・なぜ大事？・いま世界では・AI の見方の文）の中の言葉に点線の印（src/features/topic/LinkedText.tsx。
//   src/domain/termMarks.ts の wordTextFields（この画面が描く欄と同じ欄）→ findTermHits(欄, net.terms, 見出しの語) → hitsOf。1つの
//   詳細で語ごとに最初の1か所・見出しの語そのものには付けない・「知ってる」の語にも付ける・別名でも付く）を付け、つながる言葉の語を
//   ボタンにし、前の言葉からを出す
// - 押した時の行き先は net.destinations（src/domain/wordNet.ts の destinationOf）: word = 30日の内にその語を見出しにした言葉の詳細へ
//   進む（onOpenWord。同じシート・パネルの中で中身を替える）、ledger（台帳〔問J〕。W7 まで出ない）・note = 押した段落か行のすぐ下に
//   言葉の箱（src/features/topic/TermNote.tsx）を開く（1度に1つ。同じ所をもう一度押すと閉じる。「知ってる」の語・押した語の箱には、
//   取り上げる候補の決まった文を添えない）。箱の Esc はシート・パネルの onEscape（noteCloser。箱が開いていれば箱だけを閉じ、押した
//   ボタンへフォーカスを戻す）
// - 網を渡さない間（読む間・網の無い所）は、本文を素の文で、つながる言葉の語を文だけで出す（W3a の形）
// 押した事・進んだ事・開いた箱は何も記録しない（D21。ストア・端末・localStorage に書かない。既読は TopicHost が詳細を開いた言葉だけに書く）。
// 読み上げ: 見出しの語と読み、欄の名前と欄の印の間に、見えない「（」「）」を入れる（つながって1語に読まれないように）。欄の中の小見出し
// （出どころ4つ・どこで分かれるか・それぞれの向きへ進むと）は h5（見出しで動ける）。
// 決まった文は src/domain/fixedTexts.ts、この画面の言葉は src/features/topic/wordTexts.ts。props の名前に know・markRead・markSeen を
// 使わない（docs/SPEC.md の 16.6 の 59）。出典の書き方を引く社の一覧は outlets（既定はふだんの一覧。作り物の版では作り物の一覧）
import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type JSX,
  type MouseEvent,
  type MutableRefObject,
  type ReactNode,
} from 'react'
import { creditText } from '../../domain/credit'
import {
  asOfText,
  basisLabel,
  basisSummaryText,
  FIXED_TEXTS,
  interestTexts,
  nowAiPrefix,
  nowPointText,
  prevDateText,
  sourceDateText,
  triggerText,
} from '../../domain/fixedTexts'
import { triggerLinkUrl } from '../../domain/guideLinks'
import { DEFAULT_OUTLETS, isPlainHttpsUrl, type OutletDirectory } from '../../domain/outlets'
import type { ShownCorrection, ShownSource, ShownWord } from '../../domain/repair'
import { searchLinks } from '../../domain/searchLinks'
import { findTermHits, headTermOf, wordTextFields, type TermHit } from '../../domain/termMarks'
import { INTEREST_VALUES } from '../../domain/types'
import type { NetDestination, NetTerm } from '../../domain/wordNet'
import { testIds } from '../top/testIds'
import { LinkedText, type MarkDest } from './LinkedText'
import { ArticleLink, CreditText, OutLink } from './OriginLinks'
import { KnownControl, TermNote, type NoteTerm } from './TermNote'
import type { KnownPress, PressedTerm } from './useKnownPresses'
import {
  backlinkText,
  backText,
  checkText,
  KNOWN_TEXTS,
  NET_TEXTS,
  ORIGIN_HEADS,
  refText,
  TRIGGER_LINK_TEXTS,
  VIEW_TEXTS,
  WORD_HEADS,
  writerText,
} from './wordTexts'

/**
 * 言葉から言葉への網（src/store/appStore.ts の loadWordView の net と同じ形。作り直しの設計の 3.3 の 9・3.4）。どれも読み手の履歴では
 * 決めない（D21）
 */
export interface DetailNet {
  /** 本文の中の言葉の印の候補（見出しの語は入らない。src/domain/wordNet.ts の netTermsOf） */
  terms: readonly NetTerm[]
  /** つながる言葉と印の候補の語の行き先（termId → destinationOf） */
  destinations: Readonly<Record<string, NetDestination>>
  /** 前の言葉から（古い版から。src/domain/wordNet.ts の backlinksOf） */
  backlinks: readonly Pick<ShownWord, 'id' | 'word' | 'editionId'>[]
}

/** 来た道の1つ前の言葉（「← 〇〇へ戻る」） */
export interface DetailBack {
  wordId: string
  word: string
  onPress: () => void
}

export interface WordDetailProps {
  word: ShownWord
  /** その言葉の訂正（足した順） */
  corrections: readonly ShownCorrection[]
  /** シート（S・M と、差し込み口の無い画面の真ん中の小さな画面）か L の右のパネルか（data-mode） */
  mode: 'sheet' | 'panel'
  /** 開いた時に「知ってる」だった語（見出しの語・つながる言葉。開いている間は変えない。［知ってる］の代わりに「知ってる」の印） */
  knownTermIds: ReadonlySet<string>
  /** この詳細で［知ってる］を押した語（閉じた時に書く） */
  pressed: Readonly<Record<string, PressedTerm>>
  onPressKnown: (term: KnownPress) => void
  onUndoKnown: (termId: string) => void
  /**
   * 言葉から言葉への網（onOpenWord と一緒に渡すと、本文の中の言葉の印・つながる言葉のボタン・前の言葉からを出す。渡さない間は、本文を
   * 素の文で、つながる言葉の語を文だけで出す）
   */
  net?: DetailNet | null
  /** 30日の内の言葉の詳細へ進む（行き先が word の語・前の言葉から。呼ぶ側が同じシート・パネルの中で中身を替える） */
  onOpenWord?: (wordId: string) => void
  /** 来た道の1つ前の言葉（言葉から進んできた時だけ。詳細の頭に「← 〇〇へ戻る」） */
  back?: DetailBack | null
  /** 言葉の箱を閉じる関数を入れる所（シート・パネルが Esc で閉じる前に呼ぶ。箱が開いていれば箱だけを閉じて true） */
  noteCloser?: MutableRefObject<(() => boolean) | null>
  /** 出典の書き方と、拾ったきっかけ・出典のリンクの決まりを引く社の一覧（既定はふだんの一覧。作り物の版では作り物の一覧） */
  outlets?: OutletDirectory
}

/** 欄の印の見た目のクラス（資料で確かめた・一部・AI の知識。知らない値は AI の知識の側。src/domain/fixedTexts.ts の basisLabel と同じ倒し方） */
function basisClass(by: string): string {
  return by === 'sources' ? 'is-sources' : by === 'mixed' ? 'is-mixed' : 'is-ai'
}

/** 読み上げだけの括弧（見た目は変えない。語と読み・欄の名前と欄の印が、つながって1語に読まれないように） */
const SR_OPEN = <span className="visually-hidden">（</span>
const SR_CLOSE = <span className="visually-hidden">）</span>

/** 出典の名前（「〇〇省「題」」） */
const sourceName = (s: Pick<ShownSource, 'outlet' | 'title'>): string => `${s.outlet}「${s.title}」`

/** 渡されなかった時の空の並び（描き直すたびに新しい並びを作らないように） */
const NO_HITS: readonly TermHit[] = []

/** 詳細を出す入れ物（L の右のパネル・シートと真ん中の小さな画面の Modal） */
const DETAIL_BOX = '.topic-panel, [role="dialog"]'

/** 開いている言葉の箱（語・置いた所（欄の道か related.{行の番号}）・押したボタン） */
interface OpenNote {
  termId: string
  at: string
  button: HTMLButtonElement
}

export function WordDetail({
  word,
  corrections,
  mode,
  knownTermIds,
  pressed,
  onPressKnown,
  onUndoKnown,
  net = null,
  onOpenWord,
  back = null,
  noteCloser,
  outlets = DEFAULT_OUTLETS,
}: WordDetailProps): JSX.Element {
  const rootRef = useRef<HTMLElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const noteId = `${useId()}-term-note`
  const [openNote, setOpenNote] = useState<OpenNote | null>(null)
  /** 言葉から言葉へ（網と、進む先を渡された時だけ） */
  const nav = net && onOpenWord ? { net, onOpenWord } : null

  // 本文の中の言葉の印（欄の道 → その欄の印。言葉と網ごとに1回。描き直すたびに区切りを作り直さない）
  const hitsByKey = useMemo(() => {
    const map = new Map<string, TermHit[]>()
    if (!net) return map
    for (const h of findTermHits(wordTextFields(word), net.terms, headTermOf(word)))
      map.set(h.key, [...(map.get(h.key) ?? []), h])
    return map
  }, [word, net])
  const dests = useMemo<Record<string, MarkDest>>(
    () => Object.fromEntries(Object.entries(net?.destinations ?? {}).map(([termId, d]) => [termId, d.kind])),
    [net],
  )

  // 中身が出た時に、フォーカスが中身に無ければ見出しへ（シート・パネルが読む間を先に出して［×］などにフォーカスがあった時・言葉から進んで
  // 前の中身と一緒にフォーカスが外れた時。シート・パネルがもう見出しへ移していれば何もしない。設計: 段階2の 2. の「フォーカス」）。
  // ただし、フォーカスがシート・パネルの外（L の一覧のほかのカードなど。パネルは一覧を inert にしない）にある時は、読み手が自分で動かした
  // 所なので取らない。進んだ先を読む間・描いてからこの effect が動くまでの間に一覧のカードへ移ったのを、見出しへ引き戻すと、そのカードで
  // 開き直した時に、前のパネルが「フォーカスを失った」と見て最初に開いたカードへ戻し、新しいパネルがそこを開いた所として覚える（閉じた時に
  // 押したカードへ戻らない。W3d で直した。開発）
  useEffect(() => {
    const root = rootRef.current
    const active = document.activeElement
    if (!root || root.contains(active)) return
    if (!active || active === document.body || root.closest(DETAIL_BOX)?.contains(active))
      titleRef.current?.focus({ preventScroll: true })
  }, [])

  /** 言葉の箱を閉じる（押したボタンへフォーカスを戻す） */
  const closeNote = (focus = true) => {
    const button = openNote?.button
    setOpenNote(null)
    if (focus && button?.isConnected) button.focus()
  }
  // シート・パネルが Esc で閉じる前に呼ぶ関数（描くたびに今の箱を見る物に替える。描いた直後に替え、押した Esc を取りこぼさない）
  useLayoutEffect(() => {
    if (!noteCloser) return
    noteCloser.current = () => {
      if (!openNote) return false
      closeNote()
      return true
    }
    return () => {
      noteCloser.current = null
    }
  })

  /**
   * 言葉を押した（本文の中の印・つながる言葉の行の語。at は箱を置く所）。行き先が word ならその言葉の詳細へ進み、ledger・note なら
   * 押した所のすぐ下に言葉の箱を開く（同じ所の同じ語をもう一度押すと閉じる）。何も記録しない（D21）
   */
  const pressTerm = (termId: string, at: string, button: HTMLButtonElement) => {
    if (!nav) return
    const dest: NetDestination = nav.net.destinations[termId] ?? { kind: 'note', termId }
    if (dest.kind === 'word') {
      setOpenNote(null)
      nav.onOpenWord(dest.wordId)
      return
    }
    if (openNote?.termId === termId && openNote.at === at) closeNote()
    else setOpenNote({ termId, at, button })
  }

  /** ［知ってる］か、開いた時に知ってるだった語の「知ってる」の印（押した後は、押した物のまま） */
  const known = (term: KnownPress): ReactNode => {
    if (!term.termId) return null
    if (knownTermIds.has(term.termId) && !pressed[term.termId])
      return (
        <span className="term-known-mark" data-term-id={term.termId}>
          {KNOWN_TEXTS.known}
        </span>
      )
    return <KnownControl term={term} pressed={pressed[term.termId]} onPressKnown={onPressKnown} onUndoKnown={onUndoKnown} />
  }
  /** 言葉の箱の語（つながる言葉の行の語なら一行の説明と時点、印の候補だけの語なら語だけ） */
  const noteTermOf = (termId: string): NoteTerm => {
    const kind = nav?.net.destinations[termId]?.kind === 'ledger' ? 'ledger' : 'note'
    const r = word.related.find((x) => x.termId === termId)
    if (r) return { termId, term: r.term, line: r.line, asOf: r.asOf, kind }
    const t = nav?.net.terms.find((x) => x.termId === termId)
    return { termId, term: t?.term ?? '', line: '', asOf: null, kind }
  }
  /** その所（欄の道か related.{行の番号}）のすぐ下に開いた言葉の箱 */
  const note = (at: string): ReactNode => {
    if (!openNote || openNote.at !== at) return null
    const term = noteTermOf(openNote.termId)
    if (!term.term) return null
    return (
      <TermNote
        term={term}
        id={noteId}
        onClose={() => closeNote()}
        known={known({ termId: term.termId, term: term.term, asOf: term.asOf })}
        knownTerm={knownTermIds.has(term.termId) || Boolean(pressed[term.termId])}
      />
    )
  }
  /** 欄の文（記録のまま。HTML として読まない）。網がある時は本文の中の言葉の印つき（key は wordTextFields と同じ欄の道） */
  const body = (key: string, text: string): ReactNode =>
    nav ? (
      <LinkedText
        text={text}
        hits={hitsByKey.get(key) ?? NO_HITS}
        dests={dests}
        openTermId={openNote?.at === key ? openNote.termId : null}
        noteId={noteId}
        onPressTerm={(termId, button) => pressTerm(termId, key, button)}
      />
    ) : (
      text
    )
  /** 出典の番号（［1］［2］。sources の外を指す番号は出さない） */
  const refs = (list: readonly number[]): ReactNode =>
    list
      .filter((r) => r >= 0 && r < word.sources.length)
      .map((r) => (
        <span key={r} className="word-ref" data-testid={testIds.wordRef} data-ref={r}>
          {refText(r)}
        </span>
      ))
  /** 欄の区切り（見出しと、その横の物） */
  const field = (key: keyof typeof WORD_HEADS, aside: ReactNode, children: ReactNode, className = ''): ReactNode => (
    <section className={['word-field', className].filter(Boolean).join(' ')} data-testid={testIds.wordField} data-field={key}>
      <h4 className="word-field-head">
        <span className="word-field-name">{WORD_HEADS[key]}</span>
        {aside ? (
          <>
            {SR_OPEN}
            {aside}
            {SR_CLOSE}
          </>
        ) : null}
      </h4>
      {children}
    </section>
  )
  /** 欄の印（どういうもの？・なぜ大事？） */
  const basisMark = (by: string): ReactNode => (
    <span className={`word-basis ${basisClass(by)}`} data-testid={testIds.wordBasis} data-by={by}>
      {basisLabel(by, word.aiAsOf)}
    </span>
  )

  const prev = prevDateText(word.prevDate)
  const asOf = asOfText(word.asOf)
  const view = word.view
  const interests = INTEREST_VALUES.filter((k) => word.interest.includes(k)).map((k) => ({
    key: k,
    text: interestTexts([k])[0],
  }))
  const interestBlock = interests.length ? (
    <div className="word-interests">
      {interests.map((x) => (
        <p key={x.key} className="word-interest" data-testid={testIds.wordInterest} data-interest={x.key}>
          {x.text}
        </p>
      ))}
    </div>
  ) : null
  const trigger = triggerText(word.trigger)
  const triggerLink = triggerLinkUrl(word.trigger, outlets)
  const triggerLabel =
    word.trigger?.kind === 'trends' || word.trigger?.kind === 'notice' ? TRIGGER_LINK_TEXTS[word.trigger.kind] : null
  const search = searchLinks(word.searchQuery || word.word)
  /** つながる言葉の行の語（網がある時は押せるボタン。箱を開く語は開閉のボタン） */
  const relatedButton = (termId: string, term: string, i: number): ReactNode => {
    if (!nav) return <span className="word-related-term">{term}</span>
    const at = `related.${i}`
    const box = (dests[termId] ?? 'note') !== 'word'
    const open = box && openNote?.at === at
    return (
      <button
        type="button"
        className="word-related-term is-button"
        aria-expanded={box ? open : undefined}
        aria-controls={open ? noteId : undefined}
        onClick={(e: MouseEvent<HTMLButtonElement>) => pressTerm(termId, at, e.currentTarget)}
      >
        {term}
      </button>
    )
  }
  const backlinks = nav?.net.backlinks ?? []

  return (
    <article ref={rootRef} className="word-detail" data-testid={testIds.wordDetail} data-word-id={word.id} data-mode={mode}>
      {back ? (
        <button
          type="button"
          className="word-back"
          data-testid={testIds.wordBack}
          data-word-id={back.wordId}
          onClick={back.onPress}
        >
          <span className="word-back-arrow" aria-hidden="true">
            ←
          </span>
          {backText(back.word)}
        </button>
      ) : null}
      {corrections.length ? (
        <div className="word-corrections">
          {corrections.map((c) => (
            <p key={c.id} className="word-correction" data-testid={testIds.wordCorrection}>
              {FIXED_TEXTS.correctionPrefix} {c.text}
            </p>
          ))}
        </div>
      ) : null}

      <header className="word-head">
        <div className="word-head-row">
          <h3 ref={titleRef} className="word-title" tabIndex={-1}>
            <span className="word-title-word">{word.word}</span>
            {word.reading ? (
              <>
                {SR_OPEN}
                <span className="word-title-reading">{word.reading}</span>
                {SR_CLOSE}
              </>
            ) : null}
          </h3>
          {asOf ? (
            <span className="word-asof" data-testid={testIds.wordAsOf}>
              {asOf}
            </span>
          ) : null}
          {known({ termId: word.termId, term: word.word, asOf: word.asOf })}
        </div>
        {prev ? (
          <p className="word-prev" data-testid={testIds.wordPrev}>
            {prev}
          </p>
        ) : null}
      </header>

      {word.oneLine ? <p className="word-one-line">{word.oneLine}</p> : null}

      {word.what
        ? field(
            'what',
            basisMark(word.basis.what.by),
            <>
              <p className="word-text">{body('what', word.what)}</p>
              {note('what')}
            </>,
          )
        : null}
      {word.why
        ? field(
            'why',
            basisMark(word.basis.why.by),
            <>
              <p className="word-text">{body('why', word.why)}</p>
              {note('why')}
            </>,
          )
        : null}

      {word.now.length
        ? field(
            'now',
            null,
            <div className="word-now">
              {word.now.map((p, i) => {
                if (p.t === 'checked')
                  return (
                    <Fragment key={i}>
                      <p className="word-now-part is-checked" data-testid={testIds.wordNowPart} data-t="checked">
                        {body(`now.${i}`, p.text)}
                        {refs(p.refs)}
                      </p>
                      {note(`now.${i}`)}
                    </Fragment>
                  )
                if (p.t === 'ai')
                  return (
                    <Fragment key={i}>
                      <p className="word-now-part is-ai" data-testid={testIds.wordNowPart} data-t="ai">
                        <span className="word-ai-prefix">{nowAiPrefix(word.aiAsOf)}</span>
                        {body(`now.${i}`, p.text)}
                      </p>
                      {note(`now.${i}`)}
                    </Fragment>
                  )
                return (
                  <p key={i} className="word-now-part is-point" data-testid={testIds.wordNowPart} data-t="point">
                    {nowPointText(word.articles.length > 0)}
                  </p>
                )
              })}
            </div>,
          )
        : null}

      {view
        ? field(
            'view',
            null,
            <>
              <p className="word-view-head">{FIXED_TEXTS.viewHead}</p>
              {interestBlock}
              {view.stances.length > 0 ? (
                <div className="word-stances">
                  {view.stances.map((s, i) => (
                    <div key={i} className="word-stance" data-testid={testIds.wordStance}>
                      <p className="word-stance-name">{s.name}</p>
                      <p className="word-text">
                        {body(`view.stances.${i}.text`, s.text)}
                        {refs(s.refs)}
                      </p>
                      {note(`view.stances.${i}.text`)}
                    </div>
                  ))}
                </div>
              ) : view.note ? (
                <>
                  <p className="word-text word-view-note">{body('view.note', view.note)}</p>
                  {note('view.note')}
                </>
              ) : null}
              {view.stances.length > 0 && view.split ? (
                <div className="word-split">
                  <h5 className="word-sub">{VIEW_TEXTS.split}</h5>
                  <p className="word-text">{body('view.split', view.split)}</p>
                  {note('view.split')}
                </div>
              ) : null}
              {view.stances.length > 0 && view.paths ? (
                <div className="word-paths">
                  <h5 className="word-sub">{VIEW_TEXTS.paths}</h5>
                  {view.paths.map((p, i) => (
                    <div key={i} className="word-path">
                      <p className="word-path-name">{view.stances[p.stance]?.name}</p>
                      <p className="word-text">
                        <span className="word-path-label">{VIEW_TEXTS.gain}: </span>
                        {body(`view.paths.${i}.gain`, p.gain)}
                      </p>
                      {note(`view.paths.${i}.gain`)}
                      <p className="word-text">
                        <span className="word-path-label">{VIEW_TEXTS.cost}: </span>
                        {body(`view.paths.${i}.cost`, p.cost)}
                      </p>
                      {note(`view.paths.${i}.cost`)}
                    </div>
                  ))}
                </div>
              ) : null}
              <p className="word-view-closing" data-testid={testIds.wordViewClosing}>
                {FIXED_TEXTS.viewClosing}
              </p>
            </>,
            'word-view',
          )
        : interestBlock}

      {word.related.length || backlinks.length
        ? field(
            'related',
            null,
            <>
              {word.related.length ? (
                <ul className="word-related-list">
                  {word.related.map((r, i) => {
                    const rAsOf = asOfText(r.asOf)
                    return (
                      <li
                        key={`${r.termId}-${i}`}
                        className="word-related"
                        data-testid={testIds.wordRelated}
                        data-term-id={r.termId}
                        data-dest={nav ? (dests[r.termId] ?? 'note') : undefined}
                      >
                        <p className="word-related-text">
                          {relatedButton(r.termId, r.term, i)}
                          <span className="word-related-line"> — {r.line}</span>
                          {rAsOf ? <span className="word-related-asof">（{rAsOf}）</span> : null}
                        </p>
                        {known({ termId: r.termId, term: r.term, asOf: r.asOf })}
                        {note(`related.${i}`)}
                      </li>
                    )
                  })}
                </ul>
              ) : null}
              {nav && backlinks.length ? (
                <div className="word-backlinks" data-testid={testIds.wordBacklinks}>
                  <h5 className="word-sub">{NET_TEXTS.backlinks}</h5>
                  <ul className="word-backlink-list">
                    {backlinks.map((b, i) => (
                      <li key={b.id}>
                        {i > 0 ? (
                          <span className="word-backlink-sep" aria-hidden="true">
                            ・
                          </span>
                        ) : null}
                        <button
                          type="button"
                          className="word-backlink"
                          data-testid={testIds.wordBacklink}
                          data-word-id={b.id}
                          onClick={() => nav.onOpenWord(b.id)}
                        >
                          {backlinkText(b.word, b.editionId)}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>,
          )
        : null}

      {field(
        'origins',
        null,
        <div className="word-origins">
          {trigger ? (
            <div className="word-origin">
              <h5 className="word-sub">{ORIGIN_HEADS.trigger}</h5>
              <p className="word-origin-text" data-testid={testIds.wordTrigger}>
                {trigger}
                {triggerLink && triggerLabel ? (
                  <>
                    {' '}
                    <OutLink href={triggerLink}>{triggerLabel}</OutLink>
                  </>
                ) : null}
              </p>
            </div>
          ) : null}
          {word.articles.length ? (
            <div className="word-origin">
              <h5 className="word-sub">{ORIGIN_HEADS.articles}</h5>
              <ul className="word-origin-list">
                {word.articles.map((a, i) => (
                  <li key={i}>
                    <ArticleLink article={a} />
                  </li>
                ))}
              </ul>
              <p className="word-note">{FIXED_TEXTS.guideNote}</p>
            </div>
          ) : null}
          {search.length ? (
            <div className="word-origin">
              <h5 className="word-sub">{ORIGIN_HEADS.search}</h5>
              <ul className="word-origin-list word-search-list">
                {search.map((s) => (
                  <li key={s.id} data-testid={testIds.wordSearch} data-site={s.id}>
                    <OutLink href={s.url}>{s.label}</OutLink>
                  </li>
                ))}
              </ul>
              <p className="word-note">{FIXED_TEXTS.searchNote}</p>
            </div>
          ) : null}
          <div className="word-origin">
            <h5 className="word-sub">{ORIGIN_HEADS.backing}</h5>
            <p className="word-basis-summary">{basisSummaryText(word)}</p>
            {word.sources.length ? (
              <ol className="word-sources">
                {word.sources.map((s, i) => {
                  const credit = creditText(s, outlets)
                  return (
                    <li key={i} className="word-source" data-testid={testIds.wordSource} data-ref={i}>
                      <span className="word-source-num">{refText(i)}</span>
                      <span className="word-source-body">
                        {s.link ? (
                          <OutLink href={s.link} className="word-source-link">
                            {sourceName(s)}
                          </OutLink>
                        ) : (
                          <span className="word-source-name">{sourceName(s)}</span>
                        )}
                        <span className="word-source-meta">{sourceDateText(s)}</span>
                        {credit ? (
                          <span className="word-credit" data-testid={testIds.wordCredit}>
                            <CreditText text={credit} />
                          </span>
                        ) : null}
                        {/* リンクにしない社・一覧に無い社の URL は文で（形のそろった https: だけ。改行・制御文字・書式文字などの入った URL
                            は出さず、社「題」と日時だけにする。src/domain/outlets.ts の isPlainHttpsUrl） */}
                        {!s.link && isPlainHttpsUrl(s.url) ? <span className="word-url">{s.url}</span> : null}
                      </span>
                    </li>
                  )
                })}
              </ol>
            ) : null}
          </div>
        </div>,
      )}

      <footer className="word-foot">
        {word.check ? <p>{checkText(word.check.claims, word.check.fixed)}</p> : null}
        <p>{writerText(word.ai)}</p>
      </footer>
    </article>
  )
}
