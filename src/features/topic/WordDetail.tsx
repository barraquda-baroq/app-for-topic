// 言葉1つの詳細の中身（作り直しの設計の 3.3。S・M の下からのシートと L の右のパネルで同じ物）。並び（見本の並び）:
//   1. 頭の行（版・種類・［クリップ］・［×］）は、シートの題・パネルの頭に出す（上に固定されるので。ここでは繰り返さない。TopicHost）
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
//      知ってるだった語は「知ってる」の印、ほかは［知ってる］。
//      押した時の行き先（言葉から言葉へ）は W3b（onPressRelated を渡すと語をボタンにする。渡さない間は文だけ）
//  10. 出どころ: (1) 拾ったきっかけ（決まった文＋リンク）→ (2) 記事への道しるべ（社名「題」＋ホスト名。無い時は出さない）＋注 →
//      (3) 探す（Yahoo!ニュースで探す・Google ニュースで探す）＋注 → (4) 説明の裏付け（資料で確かめた所／AI の知識で書いた所の1行 →
//      番号つきの出典。資料が無い時は「資料で確かめた所はありません。」）
//  11. 下の細い字: 照合（主張 n件・直した n件）・書いた AI
// href にする URL は必ず決まりを通す（拾ったきっかけは triggerLinkUrl、道しるべは guideLinkUrl、出典は写しの link、探すリンクは
// searchLinks が語から作る）。外れた物はリンクにせず、文だけ出す。リンクは新しい窓・rel="noopener noreferrer"。アイコン（ファビコン）・
// 画像・先読みは付けない（詳細を開いただけでは外のホストへ何も取りに行かない。作り直しの設計の 2.5）。
// 記録の文は文のまま出す（HTML として読まない。4.6）。本文の中の言葉の印（言葉から言葉へ）は W3b（body の1か所で LinkedText に替える）。
// 読み上げ: 見出しの語と読み、欄の名前と欄の印の間に、見えない「（」「）」を入れる（つながって1語に読まれないように）。欄の中の小見出し
// （出どころ4つ・どこで分かれるか・それぞれの向きへ進むと）は h5（見出しで動ける）。
// 決まった文は src/domain/fixedTexts.ts、この画面の言葉は src/features/topic/wordTexts.ts。props の名前に know・markRead・markSeen を
// 使わない（docs/SPEC.md の 16.6 の 59）。出典の書き方を引く社の一覧は outlets（既定はふだんの一覧。作り物の版では作り物の一覧）
import { useEffect, useRef, type JSX, type MouseEvent, type ReactNode } from 'react'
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
import { INTEREST_VALUES } from '../../domain/types'
import { testIds } from '../top/testIds'
import { ArticleLink, OutLink } from './OriginLinks'
import { KnownControl } from './TermNote'
import type { KnownPress, PressedTerm } from './useKnownPresses'
import {
  checkText,
  KNOWN_TEXTS,
  ORIGIN_HEADS,
  refText,
  TRIGGER_LINK_TEXTS,
  VIEW_TEXTS,
  WORD_HEADS,
  writerText,
} from './wordTexts'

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
  /** つながる言葉を押した時（言葉から言葉へ。W3b が渡す。渡さない間は、つながる言葉の語を文だけで出す） */
  onPressRelated?: (termId: string, button: HTMLButtonElement) => void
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

/**
 * 欄の文（記録のまま。HTML として読まない）。本文の中の言葉の印（言葉から言葉へ）は W3b がここで LinkedText に替える（key は
 * src/domain/termMarks.ts の wordTextFields と同じ欄の道: 'what'・'now.2'・'view.stances.0.text' など）
 */
function body(_key: string, text: string): ReactNode {
  return text
}

export function WordDetail({
  word,
  corrections,
  mode,
  knownTermIds,
  pressed,
  onPressKnown,
  onUndoKnown,
  onPressRelated,
  outlets = DEFAULT_OUTLETS,
}: WordDetailProps): JSX.Element {
  const rootRef = useRef<HTMLElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)

  // 中身が出た時に、フォーカスが中身に無ければ見出しへ（シート・パネルが読む間を先に出して［×］などにフォーカスがあった時。
  // シート・パネルがもう見出しへ移していれば何もしない。設計: 段階2の 2. の「フォーカス」）
  useEffect(() => {
    if (!rootRef.current?.contains(document.activeElement)) titleRef.current?.focus({ preventScroll: true })
  }, [])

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
  const relatedButton = (termId: string, term: string): ReactNode =>
    onPressRelated ? (
      <button
        type="button"
        className="word-related-term is-button"
        onClick={(e: MouseEvent<HTMLButtonElement>) => onPressRelated(termId, e.currentTarget)}
      >
        {term}
      </button>
    ) : (
      <span className="word-related-term">{term}</span>
    )

  return (
    <article ref={rootRef} className="word-detail" data-testid={testIds.wordDetail} data-word-id={word.id} data-mode={mode}>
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

      {word.what ? field('what', basisMark(word.basis.what.by), <p className="word-text">{body('what', word.what)}</p>) : null}
      {word.why ? field('why', basisMark(word.basis.why.by), <p className="word-text">{body('why', word.why)}</p>) : null}

      {word.now.length
        ? field(
            'now',
            null,
            <div className="word-now">
              {word.now.map((p, i) => {
                if (p.t === 'checked')
                  return (
                    <p key={i} className="word-now-part is-checked" data-testid={testIds.wordNowPart} data-t="checked">
                      {body(`now.${i}`, p.text)}
                      {refs(p.refs)}
                    </p>
                  )
                if (p.t === 'ai')
                  return (
                    <p key={i} className="word-now-part is-ai" data-testid={testIds.wordNowPart} data-t="ai">
                      <span className="word-ai-prefix">{nowAiPrefix(word.aiAsOf)}</span>
                      {body(`now.${i}`, p.text)}
                    </p>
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
                    </div>
                  ))}
                </div>
              ) : view.note ? (
                <p className="word-text word-view-note">{body('view.note', view.note)}</p>
              ) : null}
              {view.stances.length > 0 && view.split ? (
                <div className="word-split">
                  <h5 className="word-sub">{VIEW_TEXTS.split}</h5>
                  <p className="word-text">{body('view.split', view.split)}</p>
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
                      <p className="word-text">
                        <span className="word-path-label">{VIEW_TEXTS.cost}: </span>
                        {body(`view.paths.${i}.cost`, p.cost)}
                      </p>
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

      {word.related.length
        ? field(
            'related',
            null,
            <ul className="word-related-list">
              {word.related.map((r, i) => {
                const rAsOf = asOfText(r.asOf)
                return (
                  <li key={`${r.termId}-${i}`} className="word-related" data-testid={testIds.wordRelated} data-term-id={r.termId}>
                    <p className="word-related-text">
                      {relatedButton(r.termId, r.term)}
                      <span className="word-related-line"> — {r.line}</span>
                      {rAsOf ? <span className="word-related-asof">（{rAsOf}）</span> : null}
                    </p>
                    {known({ termId: r.termId, term: r.term, asOf: r.asOf })}
                  </li>
                )
              })}
            </ul>,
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
                            {credit}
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
