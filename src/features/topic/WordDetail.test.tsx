// 言葉1つの詳細の中身（src/features/topic/WordDetail.tsx。作り直しの設計の 3.3・2.4・2.5）: 欄の並び（1〜11）・決まった文・欄の印が basis
// ごとに正しい・いま世界では の出典の番号と AI の知識の文（前置きと見た目）・AI の見方が枠の中で、見出しの印・利害の断り（3つの形）・
// 結びの文も枠の中・立場3つ・note・view が null・paths が null・前にも・つながる言葉と［知ってる］・出どころ4つ（きっかけと決まりを通した
// リンク・道しるべとホスト名・探すリンク・裏付けの頭の1行と番号つきの出典の書き方）・決まりに外れた URL はリンクにしない・新しい値の記録・
// 外のホストへ取りに行く要素（画像・SVG の image・use・style の url(…)・a の ping・先読み）が無い・説明の時点（D26）・読み上げの名前
// （語と読み・欄の名前と印の区切り・語ごとの［知ってる］・新しい窓）・小見出しの段。
// 言葉から言葉へ（W3b。作り直しの設計の 3.4）: 網（net）が無い間は印もボタンも無い・本文の印は findTermHits のとおり（語ごとに最初の1か所・
// 見出しの語と別名には付けない・見出しの語の中に出る短い語にも付けない・別名でも付く・知ってるの語にも付ける・描かない欄に最初の1か所を
// 取られない）・行き先 word は onOpenWord・note と ledger は押した所のすぐ下に言葉の箱（1度に1つ・もう一度押すと閉じる・［×］と noteCloser で
// 閉じて押したボタンへフォーカス・知ってるの語と押した語の箱は決まった文を添えない）・前の言葉から・来た道の「← 〇〇へ戻る」。
// 作り物の版の言葉だけを使う（中身はすべて作り物）
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { creditText } from '../../domain/credit'
import { asOfText, basisSummaryText, FIXED_TEXTS, prevDateText, triggerText } from '../../domain/fixedTexts'
import { repairCorrection, repairWord, type ShownCorrection, type ShownWord } from '../../domain/repair'
import { parseEditionId } from '../../domain/ids'
import { searchLinks } from '../../domain/searchLinks'
import { findTermHits, headTermOf, wordTextFields } from '../../domain/termMarks'
import type { WordItem } from '../../domain/types'
import { backlinksOf, destinationOf, netTermsOf, type NetDestination } from '../../domain/wordNet'
import { FAKE_TOPIC_SCENES, makeFakeMonth } from '../../test/fixtures/fakeEditions'
import { FAKE_CREDIT_OUTLETS, FAKE_OUTLETS, FAKE_UNLISTED_OUTLET } from '../../test/fixtures/fakeOutlets'
import { makeSampleWord } from '../../test/fixtures/sampleWord'
import { fetchingElements } from '../../test/noFetch'
import type { PressedTerm } from './useKnownPresses'
import { WordDetail, type DetailNet, type WordDetailProps } from './WordDetail'
import { knownPressLabel, knownUndoLabel, OUT_LINK_TEXTS } from './wordTexts'

afterEach(cleanup)

const MONTH = makeFakeMonth({
  until: '2026-11-15',
  untilSlot: '12',
  days: 3,
  seed: 'word-detail',
  extras: ['newerValues', 'connectorRejects'],
})
const NEWEST = MONTH.editions[MONTH.editions.length - 1]
const EXTRAS = MONTH.scenes.extras!

function shown(raw: unknown): ShownWord {
  const r = repairWord(raw, { outlets: FAKE_OUTLETS })
  if (r.kind !== 'ok') throw new Error('作り物の言葉を写しにできません')
  return r.value
}

const rawOf = (id: string): WordItem => {
  const w = NEWEST.topics.find((t) => t.id === id)
  if (!w) throw new Error(`作り物の言葉 ${id} がありません`)
  return w
}
const wordAt = (rank: number): ShownWord => shown(NEWEST.topics[rank - 1])

function renderDetail(word: ShownWord, props: Partial<WordDetailProps> = {}) {
  const onPressKnown = vi.fn()
  const onUndoKnown = vi.fn()
  render(
    <WordDetail
      word={word}
      corrections={[]}
      mode="sheet"
      knownTermIds={new Set()}
      pressed={{}}
      onPressKnown={onPressKnown}
      onUndoKnown={onUndoKnown}
      outlets={FAKE_OUTLETS}
      {...props}
    />,
  )
  return { detail: screen.getByTestId('word-detail'), onPressKnown, onUndoKnown }
}

const fieldOf = (key: string) => screen.queryAllByTestId('word-field').find((f) => f.getAttribute('data-field') === key) ?? null
const fields = () => screen.queryAllByTestId('word-field').map((f) => f.getAttribute('data-field'))
const texts = (els: Iterable<Element>) => [...els].map((e) => e.textContent)
/**
 * 読み上げの名前が want と同じか（空白を除いて比べる。jsdom の名前の計算は子の要素の間に空白を入れるが、ブラウザは inline の要素の間に
 * 入れないので、空白の有無では比べない）
 */
const nameIs = (want: string) => (name: string) => name.replace(/\s+/g, '') === want.replace(/\s+/g, '')

describe('欄の並び（作り直しの設計の 3.3 の 1〜11）', () => {
  it('訂正 → 見出し（ことば・読み）→ 一言で → どういうもの？ → なぜ大事？ → いま世界では → AI の見方 → つながる言葉 → 出どころ → 下の細い字', () => {
    const word = wordAt(1)
    const corrections: ShownCorrection[] = MONTH.corrections
      .filter((c) => c.topicId === MONTH.scenes.corrections.twice)
      .map((c) => {
        const r = repairCorrection(c)
        if (r.kind !== 'ok') throw new Error('作り物の訂正を写しにできません')
        return r.value
      })
    expect(corrections).toHaveLength(2)
    const { detail } = renderDetail(word, { corrections })
    expect(detail.getAttribute('data-word-id')).toBe(word.id)
    expect(detail.getAttribute('data-mode')).toBe('sheet')
    const order = [...detail.children].map((c) => c.getAttribute('data-field') ?? c.className)
    expect(order).toEqual([
      'word-corrections',
      'word-head',
      'word-one-line',
      'what',
      'why',
      'now',
      'view',
      'related',
      'origins',
      'word-foot',
    ])
    expect(texts(screen.getAllByTestId('word-correction'))).toEqual(corrections.map((c) => `訂正: ${c.text}`))
    const title = screen.getByRole('heading', { level: 3 })
    expect(title.className).toBe('word-title')
    expect(title.querySelector('.word-title-word')?.textContent).toBe(word.word)
    expect(title.querySelector('.word-title-reading')?.textContent).toBe(word.reading)
    // 読み上げでは語と読みの間を「（」「）」で区切る（見えない字。つながって1語に読まれないように）
    expect(screen.getByRole('heading', { level: 3, name: nameIs(`${word.word}（${word.reading}）`) })).toBe(title)
    expect([...title.querySelectorAll('.visually-hidden')].map((e) => e.textContent)).toEqual(['（', '）'])
    // 開いた時は見出しへフォーカス（フォーカスが中身に無かった時）
    expect(document.activeElement).toBe(title)
    expect(detail.querySelector('.word-one-line')?.textContent).toBe(word.oneLine)
    expect(within(fieldOf('what')!).getByRole('heading', { level: 4 }).querySelector('.word-field-name')?.textContent).toBe(
      'どういうもの？',
    )
    expect(fieldOf('what')!.querySelector('.word-text')?.textContent).toBe(word.what)
    expect(fieldOf('why')!.querySelector('.word-text')?.textContent).toBe(word.why)
    expect(
      ['now', 'view', 'related', 'origins'].map(
        (k) => within(fieldOf(k)!).getAllByRole('heading', { level: 4 })[0].querySelector('.word-field-name')?.textContent,
      ),
    ).toEqual(['いま世界では', 'AI の見方', 'つながる言葉', '出どころ'])
    expect(texts(detail.querySelectorAll('.word-foot p'))).toEqual([
      `照合: ${word.check!.claims}件を資料と照らし、${word.check!.fixed}件を直しました`,
      '書いた AI: Claude',
    ])
  })

  it('訂正の無い言葉は訂正の箱を出さない。記録の文は HTML として読まない', () => {
    const word = shown(makeSampleWord((w) => (w.what = '<b>太字</b>と<img src=x onerror=alert(1)>の説明')))
    const { detail } = renderDetail(word)
    expect(detail.querySelector('.word-corrections')).toBeNull()
    expect(fieldOf('what')!.querySelector('.word-text')?.textContent).toBe('<b>太字</b>と<img src=x onerror=alert(1)>の説明')
    expect(detail.querySelector('b, img')).toBeNull()
  })
})

describe('欄の印（basis ごと。作り直しの設計の 2.4・3.3 の 5・6）', () => {
  const marks = () =>
    ['what', 'why'].map((k) => {
      const m = within(fieldOf(k)!).getByTestId('word-basis')
      return [m.getAttribute('data-by'), m.textContent, m.className]
    })

  it('1位: どういうもの？は「資料で確かめた」、なぜ大事？は「一部を資料で確かめた」（見出しの横）', () => {
    renderDetail(wordAt(FAKE_TOPIC_SCENES.ccBySa))
    expect(marks()).toEqual([
      ['sources', '資料で確かめた', 'word-basis is-sources'],
      ['mixed', '一部を資料で確かめた', 'word-basis is-mixed'],
    ])
    expect(within(fieldOf('what')!).getByTestId('word-basis').closest('h4')).toBeTruthy()
    // 読み上げでは欄の名前と印の間を「（」「）」で区切る
    expect(
      within(fieldOf('what')!).getByRole('heading', { level: 4, name: nameIs('どういうもの？（資料で確かめた）') }),
    ).toBeTruthy()
    expect(
      within(fieldOf('why')!).getByRole('heading', { level: 4, name: nameIs('なぜ大事？（一部を資料で確かめた）') }),
    ).toBeTruthy()
    // 印の無い欄の見出しは名前だけ
    expect(within(fieldOf('now')!).getByRole('heading', { level: 4, name: nameIs('いま世界では') })).toBeTruthy()
  })

  it('2位: どちらも「AI の知識（2026年5月ごろまで）」（時点は回の aiAsOf）', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.aiKnowledge)
    expect(word.aiAsOf).toBe('2026-05')
    renderDetail(word)
    expect(marks()).toEqual([
      ['ai', 'AI の知識（2026年5月ごろまで）', 'word-basis is-ai'],
      ['ai', 'AI の知識（2026年5月ごろまで）', 'word-basis is-ai'],
    ])
  })

  it('4位・5位の組み合わせ（mixed と ai・sources と ai）', () => {
    renderDetail(wordAt(4))
    expect(marks().map((m) => m[0])).toEqual(['mixed', 'ai'])
    cleanup()
    renderDetail(wordAt(5))
    expect(marks().map((m) => m[0])).toEqual(['sources', 'ai'])
  })

  it('知らない by（後の版の値）・時点の分からない言葉は AI の知識の側に倒す（資料で確かめたと言い過ぎない）', () => {
    const word = shown(rawOf(EXTRAS.newerValues!))
    expect(word.basis.what.by).toBe('wiki')
    renderDetail({ ...word, aiAsOf: null })
    expect(marks()[0]).toEqual(['wiki', 'AI の知識', 'word-basis is-ai'])
  })
})

describe('いま世界では（作り直しの設計の 3.3 の 7）', () => {
  it('出典つきの文の後に［n］（説明の裏付けの番号）。AI の知識の文は頭に前置きを付けて見た目を分ける。point は「下の記事で」', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.nowMixed)
    expect(word.articles.length).toBeGreaterThan(0)
    renderDetail(word)
    const parts = within(fieldOf('now')!).getAllByTestId('word-now-part')
    expect(parts.map((p) => p.getAttribute('data-t'))).toEqual(word.now.map((p) => p.t))
    word.now.forEach((p, i) => {
      const el = parts[i]
      if (p.t === 'checked') {
        expect(el.classList.contains('is-checked')).toBe(true)
        expect(texts(within(el).getAllByTestId('word-ref'))).toEqual(p.refs.map((r) => `［${r + 1}］`))
        expect(el.textContent).toBe(p.text + p.refs.map((r) => `［${r + 1}］`).join(''))
      } else if (p.t === 'ai') {
        expect(el.classList.contains('is-ai')).toBe(true)
        expect(el.querySelector('.word-ai-prefix')?.textContent).toBe('AI の知識（2026年5月ごろまで）では、')
        expect(el.textContent).toBe(`AI の知識（2026年5月ごろまで）では、${p.text}`)
        expect(within(el).queryAllByTestId('word-ref')).toHaveLength(0)
      } else {
        expect(el.textContent).toBe('いまの動きは下の記事で確かめてください。')
      }
    })
  })

  it('道しるべの無い言葉の point は「下の検索で」', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.noArticles)
    expect(word.articles).toEqual([])
    renderDetail(word)
    const point = within(fieldOf('now')!)
      .getAllByTestId('word-now-part')
      .find((p) => p.getAttribute('data-t') === 'point')!
    expect(point.textContent).toBe('いまの動きは下の検索で確かめてください。')
  })

  it('知らない種類の文（後の版の t）は出さない。無い出典を指す番号は出さない', () => {
    const word = shown(rawOf(EXTRAS.newerValues!))
    const raw = rawOf(EXTRAS.newerValues!)
    expect(raw.now.length).toBe(word.now.length + 1)
    renderDetail(word)
    expect(within(fieldOf('now')!).getAllByTestId('word-now-part')).toHaveLength(word.now.length)
    cleanup()
    const noView = shown(rawOf(EXTRAS.connectorRejects!.noView))
    renderDetail(noView)
    for (const r of within(fieldOf('now')!).queryAllByTestId('word-ref'))
      expect(Number(r.getAttribute('data-ref'))).toBeLessThan(noView.sources.length)
  })

  it('画面の部品も、sources の外を指す番号（負の数・数の外）は出さない（写しの直しを通らずに渡された時の守り）', () => {
    const base = wordAt(FAKE_TOPIC_SCENES.ccBySa)
    expect(base.sources).toHaveLength(2)
    const view = base.view!
    const word: ShownWord = {
      ...base,
      now: [{ t: 'checked', text: '作り物の出典つきの文。', refs: [0, 99, -1, 2] }],
      view: { ...view, stances: view.stances.map((st, i) => (i === 0 ? { ...st, refs: [99, 1] } : { ...st, refs: [-1] })) },
    }
    renderDetail(word)
    const nowRefs = within(fieldOf('now')!).getAllByTestId('word-ref')
    expect(texts(nowRefs)).toEqual(['［1］'])
    const stances = within(fieldOf('view')!).getAllByTestId('word-stance')
    expect(texts(within(stances[0]).getAllByTestId('word-ref'))).toEqual(['［2］'])
    expect(within(stances[1]).queryAllByTestId('word-ref')).toHaveLength(0)
  })
})

describe('AI の見方（枠の中。作り直しの設計の 3.3 の 8・2.4）', () => {
  it('枠の中に、見出しの印 → 利害の断り → 立場ごとの段落 → どこで分かれるか → それぞれの向きへ進むと → 結びの文（いちばん後ろ）', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.maker)
    renderDetail(word)
    const view = fieldOf('view')!
    expect(view.classList.contains('word-view')).toBe(true)
    const kids = [...view.children].map((c) => c.className.split(' ')[0])
    expect(kids).toEqual([
      'word-field-head',
      'word-view-head',
      'word-interests',
      'word-stances',
      'word-split',
      'word-paths',
      'word-view-closing',
    ])
    expect(view.querySelector('.word-view-head')?.textContent).toBe('AI の意見の欄です（事実の欄とは分けています）。')
    expect(within(view).getByTestId('word-view-closing').textContent).toBe(
      'AI の見方です。偏りがありうるので、ほかの見方も確かめてください。',
    )
    expect(view.lastElementChild).toBe(within(view).getByTestId('word-view-closing'))
    const stances = within(view).getAllByTestId('word-stance')
    expect(stances.map((s) => s.querySelector('.word-stance-name')?.textContent)).toEqual(word.view!.stances.map((s) => s.name))
    expect(stances.map((s) => s.querySelector('.word-text')?.textContent)).toEqual(word.view!.stances.map((s) => s.text))
    expect(view.querySelector('.word-split .word-sub')?.textContent).toBe('どこで分かれるか')
    // 枠の中の小見出しは h5（見出しで動ける）
    expect(
      within(view)
        .getAllByRole('heading', { level: 5 })
        .map((h) => h.textContent),
    ).toEqual(['どこで分かれるか', 'それぞれの向きへ進むと'])
    expect(view.querySelector('.word-split .word-text')?.textContent).toBe(word.view!.split)
    const paths = [...view.querySelectorAll('.word-path')]
    expect(paths.map((p) => p.querySelector('.word-path-name')?.textContent)).toEqual(
      word.view!.paths!.map((p) => word.view!.stances[p.stance].name),
    )
    expect(paths.map((p) => texts(p.querySelectorAll('.word-text')))).toEqual(
      word.view!.paths!.map((p) => [`得る物: ${p.gain}`, `失う物: ${p.cost}`]),
    )
    // 事実の欄（いま世界では）には、AI の見方の決まった文を出さない
    expect(fieldOf('now')!.textContent).not.toContain(FIXED_TEXTS.viewClosing)
  })

  it('立場3つ（4位）は3つの段落と3つの進む先。利害の断りの無い言葉は断りを出さない', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.threeStances)
    expect(word.view!.stances).toHaveLength(3)
    expect(word.interest).toEqual([])
    renderDetail(word)
    const view = fieldOf('view')!
    expect(within(view).getAllByTestId('word-stance')).toHaveLength(3)
    expect(view.querySelectorAll('.word-path')).toHaveLength(3)
    expect(screen.queryAllByTestId('word-interest')).toHaveLength(0)
  })

  it('立場の分かれない言葉（5位）は note を出し、立場・分かれ目・進む先は出さない。結びの文は出す', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.noteView)
    expect(word.view!.stances).toEqual([])
    renderDetail(word)
    const view = fieldOf('view')!
    expect(view.querySelector('.word-view-note')?.textContent).toBe(word.view!.note)
    expect(within(view).queryAllByTestId('word-stance')).toHaveLength(0)
    expect(view.querySelector('.word-split, .word-paths')).toBeNull()
    expect(view.lastElementChild?.getAttribute('data-testid')).toBe('word-view-closing')
    // 0 などの数を字として出さない
    expect(view.textContent).not.toMatch(/^0|>0</)
  })

  it('view が null（立場が1つの記録）なら AI の見方の所を出さない。利害の断りは同じ所に出す（落とさない）', () => {
    const word = shown(rawOf(EXTRAS.connectorRejects!.noView))
    expect(word.view).toBeNull()
    expect(word.interest).toEqual(['maker'])
    const { detail } = renderDetail(word)
    expect(fieldOf('view')).toBeNull()
    expect(detail.textContent).not.toContain(FIXED_TEXTS.viewClosing)
    expect(detail.textContent).not.toContain(FIXED_TEXTS.viewHead)
    const interest = screen.getByTestId('word-interest')
    expect(interest.textContent).toBe(FIXED_TEXTS.interestMaker)
    // いま世界では と つながる言葉の間
    expect(fields()).toEqual(['what', 'why', 'now', 'related', 'origins'])
    const block = interest.closest('.word-interests')!
    expect(fieldOf('now')!.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(block.compareDocumentPosition(fieldOf('related')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('paths が null（進む先が立場の数より少ない記録）なら進む先だけを出さない（立場3つと分かれ目は出す）', () => {
    const word = shown(rawOf(EXTRAS.connectorRejects!.noPaths))
    expect(word.view?.paths).toBeNull()
    renderDetail(word)
    const view = fieldOf('view')!
    expect(within(view).getAllByTestId('word-stance')).toHaveLength(3)
    expect(view.querySelector('.word-split .word-text')?.textContent).toBe(word.view!.split)
    expect(view.querySelector('.word-paths')).toBeNull()
    expect(view.textContent).not.toContain('それぞれの向きへ進むと')
  })
})

describe('利害の断り（3つの形。AI の見方の頭）', () => {
  it.each([
    ['maker だけ（1位）', FAKE_TOPIC_SCENES.maker, ['maker']],
    ['maker と ai の両方（2位。maker を先に）', FAKE_TOPIC_SCENES.makerAndAi, ['maker', 'ai']],
    ['ai だけ（5位）', FAKE_TOPIC_SCENES.aiOnly, ['ai']],
  ])('%s', (_label, rank, keys) => {
    renderDetail(wordAt(rank))
    const found = within(fieldOf('view')!).getAllByTestId('word-interest')
    expect(found.map((e) => e.getAttribute('data-interest'))).toEqual(keys)
    expect(texts(found)).toEqual(keys.map((k) => (k === 'maker' ? FIXED_TEXTS.interestMaker : FIXED_TEXTS.interestAi)))
  })

  it('知らない印（後の版の値）は出さない', () => {
    const word = shown(rawOf(EXTRAS.newerValues!))
    expect(word.interest).toEqual(['maker', 'sponsor'])
    renderDetail(word)
    expect(screen.getAllByTestId('word-interest').map((e) => e.getAttribute('data-interest'))).toEqual(['maker'])
  })
})

describe('見出しの下の「前にも」（作り直しの設計の 3.3 の 3）', () => {
  it('prevDate のある言葉（1位）は「前にも取り上げました（M/D）。」を文だけで（リンクにしない）', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.prevDate)
    renderDetail(word)
    const prev = screen.getByTestId('word-prev')
    expect(prev.textContent).toBe(prevDateText(word.prevDate))
    expect(prev.textContent).toMatch(/^前にも取り上げました（\d+\/\d+）。$/)
    expect(prev.querySelector('a, button')).toBeNull()
  })

  it('prevDate の無い言葉には出さない', () => {
    renderDetail(wordAt(2))
    expect(screen.queryByTestId('word-prev')).toBeNull()
  })
})

describe('説明の時点（D26: 時期で変わる語には、いつの時点の説明かを添える）', () => {
  it('asOf のある言葉（2位）は見出しの横（見出しの外）に「YYYY年M月時点」', () => {
    const word = wordAt(2)
    expect(word.asOf).toMatch(/^\d{4}-\d{2}$/)
    const { detail } = renderDetail(word)
    const asOf = screen.getByTestId('word-asof')
    expect(asOf.textContent).toBe(asOfText(word.asOf))
    expect(asOf.textContent).toMatch(/^\d{4}年\d+月時点$/)
    expect(asOf.closest('.word-head-row')).toBe(detail.querySelector('.word-head-row'))
    expect(asOf.closest('h3')).toBeNull()
  })

  it('asOf の無い言葉（1位）には出さない', () => {
    const word = wordAt(1)
    expect(word.asOf).toBeNull()
    renderDetail(word)
    expect(screen.queryByTestId('word-asof')).toBeNull()
  })

  it('つながる言葉の行は、その語の asOf（RelatedWord.asOf）がある時だけ、一行の説明の後ろに「（YYYY年M月時点）」', () => {
    const word = wordAt(5)
    const withAsOf = word.related.filter((r) => r.asOf)
    expect(withAsOf.length).toBeGreaterThan(0)
    expect(word.related.some((r) => !r.asOf)).toBe(true)
    renderDetail(word)
    const rows = within(fieldOf('related')!).getAllByTestId('word-related')
    word.related.forEach((r, i) => {
      const mark = rows[i].querySelector('.word-related-asof')
      if (r.asOf) {
        expect(mark?.textContent).toBe(`（${asOfText(r.asOf)}）`)
        expect(rows[i].querySelector('.word-related-text')?.textContent).toBe(`${r.term} — ${r.line}（${asOfText(r.asOf)}）`)
      } else expect(mark).toBeNull()
    })
  })
})

describe('［知ってる］（見出しの語・つながる言葉の行。作り直しの設計の 3.6）', () => {
  it('見出しとつながる言葉の行ごとに［知ってる］。押すとその語（見出しは word・asOf、行は term・RelatedWord.asOf）を知らせる', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.notice)
    const { detail, onPressKnown } = renderDetail(word)
    const head = detail.querySelector('.word-head')!
    // ボタンの読み上げの名前は語ごと（見える字は「知ってる」のまま）
    const headButton = within(head as HTMLElement).getByTestId('term-known')
    expect(headButton.textContent).toBe('知ってる')
    expect(within(head as HTMLElement).getByRole('button', { name: knownPressLabel(word.word) })).toBe(headButton)
    expect(knownPressLabel(word.word)).toBe(`「${word.word}」を知ってる`)
    const names = screen.getAllByTestId('term-known').map((b) => b.getAttribute('aria-label'))
    expect(names).toEqual([word.word, ...word.related.map((r) => r.term)].map(knownPressLabel))
    expect(new Set(names).size).toBe(names.length)
    fireEvent.click(headButton)
    expect(onPressKnown).toHaveBeenLastCalledWith({ termId: word.termId, term: word.word, asOf: word.asOf })
    const rows = within(fieldOf('related')!).getAllByTestId('word-related')
    expect(rows.map((r) => r.getAttribute('data-term-id'))).toEqual(word.related.map((r) => r.termId))
    expect(rows.map((r) => r.querySelector('.word-related-text')?.textContent)).toEqual(
      word.related.map((r) => `${r.term} — ${r.line}${r.asOf ? `（${asOfText(r.asOf)}）` : ''}`),
    )
    fireEvent.click(within(rows[1]).getByTestId('term-known'))
    const r1 = word.related[1]
    expect(onPressKnown).toHaveBeenLastCalledWith({ termId: r1.termId, term: r1.term, asOf: r1.asOf })
  })

  it('開いた時に知ってるだった語は「知ってる」の印（押す所ではない）。押した語は「知ってるにしました ［取り消す］」', () => {
    const word = wordAt(4)
    const pressed: Record<string, PressedTerm> = {
      [word.related[0].termId]: { termId: word.related[0].termId, term: word.related[0].term, asOf: null, written: false },
    }
    const { detail, onUndoKnown } = renderDetail(word, { knownTermIds: new Set([word.termId, word.related[1].termId]), pressed })
    const head = detail.querySelector('.word-head') as HTMLElement
    expect(head.querySelector('.term-known-mark')?.textContent).toBe('知ってる')
    expect(within(head).queryByTestId('term-known')).toBeNull()
    const rows = within(fieldOf('related')!).getAllByTestId('word-related')
    expect(rows[1].querySelector('.term-known-mark')?.textContent).toBe('知ってる')
    expect(rows[0].textContent).toContain('知ってるにしました')
    const undo = within(rows[0]).getByRole('button', { name: knownUndoLabel(word.related[0].term) })
    expect(undo.textContent).toBe('取り消す')
    expect(knownUndoLabel(word.related[0].term)).toBe(`「${word.related[0].term}」の知ってるを取り消す`)
    fireEvent.click(undo)
    expect(onUndoKnown).toHaveBeenCalledWith(word.related[0].termId)
    expect(within(rows[2]).getByTestId('term-known')).toBeTruthy()
  })

  it('網（net）を渡さない間は、つながる言葉の語は文だけ（ボタンにしない）。本文に印を付けず、前の言葉からも出さない', () => {
    const word = wordAt(5)
    const { detail } = renderDetail(word)
    expect(fieldOf('related')!.querySelectorAll('.word-related-term.is-button')).toHaveLength(0)
    expect(detail.querySelectorAll('[data-testid="term-mark"]')).toHaveLength(0)
    expect(screen.queryByTestId('word-backlinks')).toBeNull()
    expect(screen.getAllByTestId('word-related').every((li) => !li.hasAttribute('data-dest'))).toBe(true)
  })
})

describe('言葉から言葉へ（作り直しの設計の 3.4。D35）', () => {
  /** 作り物の版の全部の言葉（端末の30日の内の言葉の代わり） */
  const ALL = MONTH.editions.flatMap((e) => e.topics).map(shown)
  /** ストアの loadWordView の net と同じ作り方（src/store/appStore.ts） */
  function netOf(word: ShownWord, words: readonly ShownWord[] = ALL): DetailNet {
    const terms = netTermsOf(word, words)
    const destinations: Record<string, NetDestination> = {}
    for (const termId of [...word.related.map((r) => r.termId), ...terms.map((t) => t.termId)])
      if (termId && termId !== word.termId && !(termId in destinations)) destinations[termId] = destinationOf(termId, words)
    return { terms, destinations, backlinks: backlinksOf(word, words) }
  }
  function renderNet(word: ShownWord, props: Partial<WordDetailProps> = {}) {
    const onOpenWord = vi.fn()
    const r = renderDetail(word, { net: netOf(word), onOpenWord, ...props })
    return { ...r, onOpenWord }
  }
  const marks = (root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>('[data-testid="term-mark"]')]
  const relatedRow = (termId: string) =>
    within(fieldOf('related')!)
      .getAllByTestId('word-related')
      .find((li) => li.dataset.termId === termId)!

  it('本文の印は findTermHits のとおり（語ごとに最初の1か所・欄の順）。見出しの語・一言で・つながる言葉の行・出どころには付けない', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.person)
    const net = netOf(word)
    const hits = findTermHits(wordTextFields(word), net.terms, headTermOf(word))
    expect(hits.length).toBeGreaterThanOrEqual(3)
    const { detail } = renderNet(word)
    const found = marks(detail)
    expect(found.map((m) => m.dataset.termId)).toEqual(hits.map((h) => h.termId))
    // 語ごとに1か所
    expect(new Set(found.map((m) => m.dataset.termId)).size).toBe(found.length)
    // 印の字は、その欄の文のその所
    const fieldText = new Map(wordTextFields(word).map((f) => [f.key, f.text]))
    expect(found.map((m) => m.textContent)).toEqual(hits.map((h) => fieldText.get(h.key)!.slice(h.start, h.end)))
    // 本文の欄の中だけ（見出し・一言で・つながる言葉・出どころの中には無い）
    for (const m of found)
      expect(m.closest('[data-field="what"], [data-field="why"], [data-field="now"], [data-field="view"]')).not.toBeNull()
    expect(detail.querySelector('.word-head [data-testid="term-mark"], .word-one-line [data-testid="term-mark"]')).toBeNull()
  })

  it('見出しの語（と別名）には付けない。つながる言葉の別名でも付く。同じ語の2つ目には付けない。「知ってる」の語にも付ける', () => {
    const base = shown(makeSampleWord())
    const r0 = base.related[0]
    const ra = base.related.find((r, i) => i > 0 && r.aliases.length > 0)!
    expect(ra).toBeTruthy()
    const word = shown(
      makeSampleWord((w) => {
        w.what = `${w.word}は${r0.term}を見る指数。${r0.term}がまた出る。`
        w.why = `${ra.aliases[0]}が動くと響く。${w.aliases[0]}とも言う。`
      }),
    )
    const { detail } = renderDetail(word, {
      net: netOf(word, []),
      onOpenWord: vi.fn(),
      knownTermIds: new Set([r0.termId]),
    })
    const what = fieldOf('what')!
    expect(marks(what).map((m) => [m.dataset.termId, m.textContent])).toEqual([[r0.termId, r0.term]])
    const why = fieldOf('why')!
    expect(marks(why).map((m) => [m.dataset.termId, m.textContent])).toEqual([[ra.termId, ra.aliases[0]]])
    // 見出しの語と別名は印の外
    expect(marks(detail).some((m) => m.textContent === word.word || word.aliases.includes(m.textContent ?? ''))).toBe(false)
    expect(what.querySelector('.word-text')?.textContent).toBe(word.what)
  })

  it('見出しの語の所は重なりの決めに加わる（見出しの語の中に出る短い語には印を付けない。外に出た所に付ける）', () => {
    const base = shown(makeSampleWord())
    const inner = [...base.word].slice(1).join('')
    expect(inner.length).toBeGreaterThan(0)
    const word = shown(
      makeSampleWord((w) => {
        w.what = `${w.word}を見る。`
        w.why = `ここでは${inner}だけが出る。`
      }),
    )
    // 見出しの語の一部と同じ表記の、作り物の候補の語（つながる言葉の外。端末の30日の内に見出しにした語の代わり）
    const net: DetailNet = { terms: [{ termId: 'tfakeinner01', term: inner, aliases: [] }], destinations: {}, backlinks: [] }
    const { detail } = renderDetail(word, { net, onOpenWord: vi.fn() })
    // どういうもの？ の「見出しの語」の中には付けない
    expect(marks(fieldOf('what')!)).toHaveLength(0)
    expect(fieldOf('what')!.querySelector('.word-text')?.textContent).toBe(word.what)
    // 見出しの語の外（なぜ大事？）に出た所に付く（語ごとに最初の1か所）
    expect(marks(fieldOf('why')!).map((m) => [m.dataset.termId, m.textContent])).toEqual([['tfakeinner01', inner]])
    expect(marks(detail)).toHaveLength(1)
  })

  it('描かない欄（立場の無い記録の分かれ目・進む先）に語の最初の1か所を取られない（描く note の所に付ける）', () => {
    const base = shown(makeSampleWord())
    const r0 = base.related[0]
    const word = shown(
      makeSampleWord((w) => {
        w.what = 'ほかの文。'
        w.why = 'ほかの文。'
        w.now = []
        if (!w.view) throw new Error('作り物の言葉に AI の見方がありません')
        w.view = { ...w.view, stances: [], split: `${r0.term}で分かれる。`, paths: null, note: `${r0.term}を見る。` }
      }),
    )
    expect(word.view?.stances).toEqual([])
    expect(word.view?.split).toBe(`${r0.term}で分かれる。`)
    const { detail } = renderNet(word, { net: netOf(word, []) })
    // 分かれ目は描かない（立場が無い）
    expect(detail.querySelector('.word-split')).toBeNull()
    const noteText = detail.querySelector('.word-view-note')!
    expect(noteText.textContent).toBe(word.view?.note)
    expect(marks(noteText).map((m) => [m.dataset.termId, m.textContent])).toEqual([[r0.termId, r0.term]])
  })

  it('行き先が word（30日の内にその語を見出しにした言葉）: つながる言葉の語も本文の印も、押すと onOpenWord(その言葉の id)。開閉のボタンにしない', () => {
    const { toWord } = MONTH.scenes.net
    const word = shown(rawOf(toWord.fromWordId))
    const { onOpenWord, onPressKnown } = renderNet(word)
    const row = relatedRow(toWord.termId)
    expect(row.dataset.dest).toBe('word')
    const button = within(row).getByRole('button', { name: word.related.find((r) => r.termId === toWord.termId)!.term })
    expect(button.hasAttribute('aria-expanded')).toBe(false)
    fireEvent.click(button)
    expect(onOpenWord).toHaveBeenLastCalledWith(toWord.wordId)
    const mark = marks().find((m) => m.dataset.termId === toWord.termId)!
    expect(mark.dataset.dest).toBe('word')
    expect(mark.hasAttribute('aria-expanded')).toBe(false)
    fireEvent.click(mark)
    expect(onOpenWord).toHaveBeenCalledTimes(2)
    expect(onOpenWord).toHaveBeenLastCalledWith(toWord.wordId)
    expect(screen.queryByTestId('term-note')).toBeNull()
    expect(onPressKnown).not.toHaveBeenCalled()
  })

  it('行き先が note（まだ詳しく取り上げていない語）: 押した行のすぐ下に言葉の箱（一行の説明・決まった文・探すリンク・［知ってる］）。もう一度押すと閉じる', () => {
    const { notYet } = MONTH.scenes.net
    const word = shown(rawOf(notYet.fromWordId))
    const r = word.related.find((x) => x.termId === notYet.termId)!
    const { onOpenWord, onPressKnown } = renderNet(word)
    const row = relatedRow(notYet.termId)
    expect(row.dataset.dest).toBe('note')
    const button = within(row).getByRole('button', { name: r.term })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(button)
    const box = within(row).getByTestId('term-note')
    expect(box.dataset.kind).toBe('note')
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.getAttribute('aria-controls')).toBe(box.id)
    expect(box.querySelector('.term-note-text')?.textContent).toBe(`${r.line}${r.asOf ? `（${asOfText(r.asOf)}）` : ''}`)
    expect(box.querySelector('.term-note-notyet')?.textContent).toBe(FIXED_TEXTS.relatedNotYet)
    expect(
      within(box)
        .getAllByTestId('term-note-search')
        .map((li) => li.querySelector('a')?.getAttribute('href')),
    ).toEqual(searchLinks(r.term).map((s) => s.url))
    // 箱の中の［知ってる］も語の名前つき（今の KnownControl の形）
    fireEvent.click(within(box).getByRole('button', { name: knownPressLabel(r.term) }))
    expect(onPressKnown).toHaveBeenLastCalledWith({ termId: r.termId, term: r.term, asOf: r.asOf })
    expect(fetchingElements({ within: '[data-testid="word-detail"]', localHost: null })).toEqual([])
    // もう一度押すと閉じ、押したボタンへフォーカスを戻す
    fireEvent.click(button)
    expect(screen.queryByTestId('term-note')).toBeNull()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button)
    expect(onOpenWord).not.toHaveBeenCalled()
  })

  it('本文の印（note）は、その段落のすぐ下に箱を開く。箱は1度に1つ（別の所を押すと移る）。［×］で閉じて印へフォーカスを戻す', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.person)
    const { detail } = renderNet(word)
    const [first, second] = marks(detail)
    expect(first.dataset.dest).toBe('note')
    fireEvent.click(first)
    let box = screen.getByTestId('term-note')
    expect(box.dataset.termId).toBe(first.dataset.termId)
    // 印のある段落のすぐ後ろ
    expect(box.previousElementSibling?.contains(first)).toBe(true)
    expect(first.getAttribute('aria-expanded')).toBe('true')
    expect(first.getAttribute('aria-controls')).toBe(box.id)
    fireEvent.click(second)
    expect(screen.getAllByTestId('term-note')).toHaveLength(1)
    box = screen.getByTestId('term-note')
    expect(box.dataset.termId).toBe(second.dataset.termId)
    expect(first.getAttribute('aria-expanded')).toBe('false')
    const term = netOf(word).terms.find((t) => t.termId === second.dataset.termId)!.term
    fireEvent.click(within(box).getByRole('button', { name: `「${term}」の説明を閉じる` }))
    expect(screen.queryByTestId('term-note')).toBeNull()
    expect(document.activeElement).toBe(second)
  })

  it('「知ってる」の語の印・行も同じ行き先。箱の中は「知ってる」の印（押す所ではない）で、決まった文（取り上げる候補）を添えない', () => {
    const { notYet } = MONTH.scenes.net
    const word = shown(rawOf(notYet.fromWordId))
    const markTerm = findTermHits(wordTextFields(word), netOf(word).terms, headTermOf(word))[0].termId
    renderNet(word, { knownTermIds: new Set([markTerm, notYet.termId]) })
    const mark = marks().find((m) => m.dataset.termId === markTerm)!
    fireEvent.click(mark)
    const box = screen.getByTestId('term-note')
    expect(box.dataset.kind).toBe('note')
    expect(box.querySelector('.term-known-mark')?.textContent).toBe('知ってる')
    expect(within(box).queryByTestId('term-known')).toBeNull()
    // 「知ってる」の語は取り上げる候補にしない（docs/SPEC.md の用語）ので、「これから取り上げる候補に入っています」と言わない
    expect(box.querySelector('.term-note-notyet')).toBeNull()
    fireEvent.click(within(relatedRow(notYet.termId)).getByRole('button', { name: /./, expanded: false }))
    const rowBox = screen.getByTestId('term-note')
    expect(rowBox.dataset.termId).toBe(notYet.termId)
    expect(rowBox.querySelector('.term-note-notyet')).toBeNull()
  })

  it('この詳細で［知ってる］を押した語（まだ書いていない）の箱も、決まった文を添えない。押していない語の箱は添える', () => {
    const { notYet } = MONTH.scenes.net
    const word = shown(rawOf(notYet.fromWordId))
    const r = word.related.find((x) => x.termId === notYet.termId)!
    const pressed: Record<string, PressedTerm> = {
      [r.termId]: { termId: r.termId, term: r.term, asOf: r.asOf, written: false },
    }
    renderNet(word, { pressed })
    fireEvent.click(within(relatedRow(notYet.termId)).getByRole('button', { name: r.term }))
    const box = within(relatedRow(notYet.termId)).getByTestId('term-note')
    expect(box.textContent).toContain('知ってるにしました')
    expect(box.querySelector('.term-note-notyet')).toBeNull()
    // 押していない語（本文の印の note）の箱は今のまま添える
    const other = marks().find((m) => m.dataset.dest === 'note' && m.dataset.termId !== r.termId)!
    fireEvent.click(other)
    expect(screen.getByTestId('term-note').querySelector('.term-note-notyet')?.textContent).toBe(FIXED_TEXTS.relatedNotYet)
  })

  it('行き先が ledger（言葉の台帳〔問J〕。W7 まで出ないが、型の上で扱える）: 箱を開き、決まった文は添えない', () => {
    const { notYet } = MONTH.scenes.net
    const word = shown(rawOf(notYet.fromWordId))
    const base = netOf(word)
    const net: DetailNet = {
      ...base,
      destinations: { ...base.destinations, [notYet.termId]: { kind: 'ledger', termId: notYet.termId } },
    }
    const { onOpenWord } = renderNet(word, { net })
    const row = relatedRow(notYet.termId)
    expect(row.dataset.dest).toBe('ledger')
    fireEvent.click(within(row).getByRole('button', { name: word.related.find((r) => r.termId === notYet.termId)!.term }))
    const box = within(row).getByTestId('term-note')
    expect(box.dataset.kind).toBe('ledger')
    expect(box.querySelector('.term-note-notyet')).toBeNull()
    expect(within(box).getAllByTestId('term-note-search')).toHaveLength(2)
    expect(onOpenWord).not.toHaveBeenCalled()
  })

  it('noteCloser（シート・パネルの Esc）: 箱が開いていれば箱だけを閉じて true（押したボタンへフォーカス）、無ければ false', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.person)
    const noteCloser: { current: (() => boolean) | null } = { current: null }
    renderNet(word, { noteCloser })
    expect(noteCloser.current?.()).toBe(false)
    const mark = marks()[0]
    fireEvent.click(mark)
    expect(screen.getByTestId('term-note')).toBeTruthy()
    let closed = false
    act(() => {
      closed = noteCloser.current!()
    })
    expect(closed).toBe(true)
    expect(screen.queryByTestId('term-note')).toBeNull()
    expect(document.activeElement).toBe(mark)
    expect(noteCloser.current?.()).toBe(false)
  })

  it('前の言葉から: つながる言葉の行の後ろに「〇〇（M/D）」を古い版から（h5 の小見出し）。押すと onOpenWord(その言葉の id)', () => {
    const { deepen } = MONTH.scenes.net
    const word = shown(rawOf(deepen.wordId))
    const from = ALL.find((w) => w.id === deepen.fromWordId)!
    const { onOpenWord } = renderNet(word)
    const block = within(fieldOf('related')!).getByTestId('word-backlinks')
    expect(block.previousElementSibling?.classList.contains('word-related-list')).toBe(true)
    expect(within(block).getByRole('heading', { level: 5 }).textContent).toBe('前の言葉から')
    const buttons = within(block).getAllByTestId('word-backlink')
    expect(buttons.map((b) => b.dataset.wordId)).toEqual(netOf(word).backlinks.map((b) => b.id))
    expect(buttons[0].dataset.wordId).toBe(deepen.fromWordId)
    const p = parseEditionId(from.editionId)!
    expect(buttons[0].textContent).toBe(`${from.word}（${Number(p.date.slice(5, 7))}/${Number(p.date.slice(8, 10))}）`)
    fireEvent.click(buttons[0])
    expect(onOpenWord).toHaveBeenCalledWith(deepen.fromWordId)
  })

  it('つながる言葉が無くても、前の言葉があれば つながる言葉の欄を出す（行は無く、前の言葉からだけ）', () => {
    const { deepen } = MONTH.scenes.net
    const word = { ...shown(rawOf(deepen.wordId)), related: [] }
    renderDetail(word, { net: { ...netOf(shown(rawOf(deepen.wordId))), terms: [] }, onOpenWord: vi.fn() })
    const field = fieldOf('related')!
    expect(within(field).queryAllByTestId('word-related')).toHaveLength(0)
    expect(within(field).getAllByTestId('word-backlink')).toHaveLength(1)
  })

  it('来た道: back を渡すと詳細の頭に「← 〇〇へ戻る」（矢印は飾りで、読み上げの名前は「〇〇へ戻る」）。押すと onPress', () => {
    const word = wordAt(2)
    const onPress = vi.fn()
    const { detail } = renderNet(word, { back: { wordId: 'w-prev', word: '△△指数', onPress } })
    const back = screen.getByTestId('word-back')
    expect(detail.firstElementChild).toBe(back)
    expect(back.dataset.wordId).toBe('w-prev')
    expect(back.textContent).toBe('←△△指数へ戻る')
    expect(screen.getByRole('button', { name: '△△指数へ戻る' })).toBe(back)
    fireEvent.click(back)
    expect(onPress).toHaveBeenCalledTimes(1)
    cleanup()
    renderNet(word)
    expect(screen.queryByTestId('word-back')).toBeNull()
  })
})

describe('出どころ4つ（作り直しの設計の 2.5・3.3 の 10）', () => {
  const origins = () => fieldOf('origins')!
  const subs = () => {
    const found = texts(origins().querySelectorAll('.word-sub'))
    // 小見出しは h5（欄の見出し h4 の下。見出しで動ける）
    expect(
      within(origins())
        .getAllByRole('heading', { level: 5 })
        .map((h) => h.textContent),
    ).toEqual(found)
    return found
  }

  it('急上昇（1位）: きっかけの決まった文と急上昇の一覧のリンク → 道しるべ3件（社名「題」とホスト名）と注 → 探す2つと注 → 裏付け', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.articles)
    renderDetail(word)
    expect(subs()).toEqual(['拾ったきっかけ', '記事への道しるべ', '探す', '説明の裏付け'])
    const trigger = screen.getByTestId('word-trigger')
    expect(trigger.textContent).toBe(`${triggerText(word.trigger)} 急上昇の一覧`)
    expect(trigger.textContent).toMatch(/^Google トレンドの急上昇（日本）に、\d+月\d+日 \d+時台に「.+」が出ていました。/)
    const tl = within(trigger).getByRole('link')
    expect(tl.getAttribute('href')).toBe((word.trigger as { url: string }).url)
    const articles = screen.getAllByTestId('word-article')
    expect(texts(articles)).toEqual(word.articles.map((a) => `${a.outletName}「${a.title}」example.com`))
    expect(articles.map((a) => a.querySelector('a')?.getAttribute('href'))).toEqual(word.articles.map((a) => a.url))
    const notes = texts(origins().querySelectorAll('.word-note'))
    expect(notes).toEqual([FIXED_TEXTS.guideNote, FIXED_TEXTS.searchNote])
    const search = screen.getAllByTestId('word-search')
    expect(search.map((s) => s.getAttribute('data-site'))).toEqual(['yahoo', 'google'])
    expect(texts(search)).toEqual(['Yahoo!ニュースで探す', 'Google ニュースで探す'])
    expect(search.map((s) => s.querySelector('a')?.getAttribute('href'))).toEqual(searchLinks(word.searchQuery).map((l) => l.url))
    expect(origins().querySelector('.word-basis-summary')?.textContent).toBe(basisSummaryText(word))
  })

  it('探す語に足した言葉（3位）は、探すリンクも足した語で作る。発表のきっかけは発表のページのリンク', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.searchExtra)
    expect(word.searchQuery).toBe(`${word.word}（〇〇大臣）`)
    renderDetail(word)
    expect(screen.getAllByTestId('word-search').map((s) => s.querySelector('a')?.getAttribute('href'))).toEqual([
      `https://news.yahoo.co.jp/search?p=${encodeURIComponent(word.searchQuery)}`,
      `https://news.google.com/search?q=${encodeURIComponent(word.searchQuery)}&hl=ja&gl=JP&ceid=JP:ja`,
    ])
    const trigger = screen.getByTestId('word-trigger')
    expect(trigger.textContent).toMatch(
      new RegExp(`^${FAKE_CREDIT_OUTLETS.site}の発表「.+」（\\d+月\\d+日）から。 発表のページ$`),
    )
    expect(within(trigger).getByRole('link').getAttribute('href')).toBe((word.trigger as { url: string }).url)
  })

  it('定番（4位の掘り下げ）はきっかけの文だけ（リンクなし）。道しるべの無い言葉（2位）は道しるべの区切りを出さない', () => {
    const deepen = wordAt(FAKE_TOPIC_SCENES.deepen)
    renderDetail(deepen)
    expect(screen.getByTestId('word-trigger').textContent).toMatch(/^前に取り上げた「.+」のつながる言葉から選びました。$/)
    expect(within(screen.getByTestId('word-trigger')).queryByRole('link')).toBeNull()
    cleanup()
    renderDetail(wordAt(FAKE_TOPIC_SCENES.noArticles))
    expect(subs()).toEqual(['拾ったきっかけ', '探す', '説明の裏付け'])
    expect(screen.queryAllByTestId('word-article')).toHaveLength(0)
    expect(screen.getByTestId('word-trigger').textContent).toMatch(/^Google トレンドの急上昇（日本）の語から選びました/)
  })

  it('裏付け: 番号つきの出典（社「題」のリンク・日時・出典の書き方。CC BY-SA は読んだ日入り）。資料の無い言葉は「資料で確かめた所はありません。」', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.ccBySa)
    renderDetail(word)
    const rows = screen.getAllByTestId('word-source')
    expect(rows.map((r) => r.querySelector('.word-source-num')?.textContent)).toEqual(word.sources.map((_, i) => `［${i + 1}］`))
    word.sources.forEach((s, i) => {
      expect(rows[i].querySelector('a')?.getAttribute('href')).toBe(s.link)
      expect(rows[i].querySelector('a')?.textContent).toBe(`${s.outlet}「${s.title}」`)
      expect(within(rows[i]).getByTestId('word-credit').textContent).toBe(creditText(s, FAKE_OUTLETS))
    })
    const sa = word.sources.findIndex((s) => s.outlet === FAKE_CREDIT_OUTLETS.ccBySa)
    expect(within(rows[sa]).getByTestId('word-credit').textContent).toMatch(/・\d{4}年\d+月\d+日に読んだ）、CC BY-SA 4\.0/)
    cleanup()
    const none = wordAt(FAKE_TOPIC_SCENES.aiKnowledge)
    renderDetail(none)
    expect(fieldOf('origins')!.querySelector('.word-basis-summary')?.textContent).toMatch(/^資料で確かめた所はありません。/)
    expect(screen.queryAllByTestId('word-source')).toHaveLength(0)
  })

  it('リンクにしない社（4位の〇〇協会）は社「題」と URL を文で。一覧に無い社（◇◇日報）は出典の書き方が無いので社「題」だけ', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.pdlAndNoLink)
    renderDetail(word)
    const rows = screen.getAllByTestId('word-source')
    const i = word.sources.findIndex((s) => s.outlet === FAKE_CREDIT_OUTLETS.noLink)
    expect(word.sources[i].link).toBeNull()
    expect(rows[i].querySelector('a')).toBeNull()
    expect(rows[i].querySelector('.word-source-name')?.textContent).toBe(`${word.sources[i].outlet}「${word.sources[i].title}」`)
    expect(rows[i].querySelector('.word-url')?.textContent).toBe(word.sources[i].url)
    cleanup()
    const newer = shown(rawOf(EXTRAS.newerValues!))
    renderDetail(newer)
    const rows2 = screen.getAllByTestId('word-source')
    const j = newer.sources.findIndex((s) => s.outlet === FAKE_UNLISTED_OUTLET)
    expect(creditText(newer.sources[j], FAKE_OUTLETS)).toBeNull()
    expect(rows2[j].querySelector('a')).toBeNull()
    expect(within(rows2[j]).queryByTestId('word-credit')).toBeNull()
    expect(rows2[j].querySelector('.word-source-name')?.textContent).toBe(`${FAKE_UNLISTED_OUTLET}「${newer.sources[j].title}」`)
  })

  it('決まりに外れた URL（javascript:・http:）はリンクにせず文だけ（道しるべはホスト名も出さない・きっかけはリンクを出さない・出典は URL を文で）', () => {
    const word = shown(
      makeSampleWord((w) => {
        w.articles = [
          { title: '題その1', outletName: '〇〇通信', url: 'javascript:alert(1)' },
          { title: '題その2', outletName: '△△新聞', url: 'http://example.com/news/2' },
          { title: '題その3', outletName: '□□放送', url: 'https://example.com/news/3' },
        ]
        if (w.trigger.kind === 'trends') w.trigger.url = 'javascript:alert(2)'
        w.sources[0].url = 'javascript:alert(3)'
        w.sources[1].url = 'http://example.com/dict/x'
      }),
    )
    const { detail } = renderDetail(word)
    expect(texts(screen.getAllByTestId('word-article'))).toEqual([
      '〇〇通信「題その1」',
      '△△新聞「題その2」',
      '□□放送「題その3」example.com',
    ])
    expect(within(screen.getByTestId('word-trigger')).queryByRole('link')).toBeNull()
    const rows = screen.getAllByTestId('word-source')
    expect(rows[0].querySelector('a')).toBeNull()
    expect(rows[1].querySelector('a')).toBeNull()
    // 出典の書き方の文も作らない（URL の形がそろわない出典。社「題」だけ）
    expect(within(rows[0]).queryByTestId('word-credit')).toBeNull()
    expect(within(rows[1]).queryByTestId('word-credit')).toBeNull()
    // 形のそろわない URL は文でも出さない（社「題」と日時だけ）
    expect(rows[0].querySelector('.word-url')).toBeNull()
    expect(rows[1].querySelector('.word-url')).toBeNull()
    expect(rows[0].textContent).not.toContain('javascript:')
    expect(rows[1].textContent).not.toContain('http://')
    const hrefs = [...detail.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['https://example.com/news/3', ...searchLinks(word.searchQuery).map((l) => l.url)])
  })

  it('リンクにしない社の出典でも、URL に改行・書式文字（向きの印）・空白・利用者の名前がある時は URL を文で出さない', () => {
    const base = wordAt(FAKE_TOPIC_SCENES.pdlAndNoLink)
    const i = base.sources.findIndex((s) => s.outlet === FAKE_CREDIT_OUTLETS.noLink)
    const good = base.sources[i].url
    expect(good).toMatch(/^https:\/\/[^\s]+$/)
    for (const bad of [`${good}\n偽の行`, `https://example.com/\u202Efdp.x`, `${good} 空白`, 'https://user@example.com/x']) {
      const sources = base.sources.map((s, j) => (j === i ? { ...s, url: bad } : s))
      renderDetail({ ...base, sources })
      const row = screen.getAllByTestId('word-source')[i]
      expect(row.querySelector('a')).toBeNull()
      expect(row.querySelector('.word-url')).toBeNull()
      expect(row.querySelector('.word-source-name')?.textContent).toBe(`${base.sources[i].outlet}「${base.sources[i].title}」`)
      cleanup()
    }
  })
})

describe('発表のきっかけのリンク（出典と同じ社の決まったホストだけ）', () => {
  it.each([
    ['http:', 'http://example.com/notice/x'],
    ['javascript:', 'javascript:alert(1)'],
    ['社の決まったホストでない https:', 'https://news.example.com/notice/x'],
  ])('%s の URL はリンクにせず、決まった文だけ', (_label, url) => {
    const raw = NEWEST.topics[FAKE_TOPIC_SCENES.notice - 1]
    expect(raw.trigger.kind).toBe('notice')
    const word = shown({ ...raw, trigger: { ...raw.trigger, url } })
    renderDetail(word)
    const trigger = screen.getByTestId('word-trigger')
    expect(trigger.textContent).toBe(triggerText(word.trigger))
    expect(within(trigger).queryByRole('link')).toBeNull()
  })
})

describe('外のホストへ取りに行かない（作り直しの設計の 2.5）', () => {
  const allWords = (): [string, ShownWord][] => [
    ...NEWEST.topics.map((t): [string, ShownWord] => [`${t.rank}位`, shown(t)]),
    ['新しい値の記録', shown(rawOf(EXTRAS.newerValues!))],
    ['view が null', shown(rawOf(EXTRAS.connectorRejects!.noView))],
  ]

  it.each(allWords())(
    '%s: リンクは新しい窓・rel="noopener noreferrer" の https: だけ。取りに行く要素・属性（画像・SVG の image・use・style の url(…)・a の ping・先読み）は無い',
    (_label, word) => {
      const { detail } = renderDetail(word)
      const links = [...detail.querySelectorAll('a')]
      expect(links.length).toBeGreaterThanOrEqual(2)
      for (const a of links) {
        expect(a.getAttribute('href')).toMatch(/^https:\/\//)
        expect(a.getAttribute('target')).toBe('_blank')
        expect(a.getAttribute('rel')).toBe('noopener noreferrer')
        expect(a.hasAttribute('ping')).toBe(false)
      }
      expect(fetchingElements({ within: '[data-testid="word-detail"]', localHost: null })).toEqual([])
    },
  )

  it('検査そのものが、SVG の image・use・feImage・style の url(…)・a の ping・img・先読みの link を見つける（わざと置いて確かめる）', () => {
    const { detail } = renderDetail(wordAt(1))
    expect(fetchingElements({ within: '[data-testid="word-detail"]', localHost: null })).toEqual([])
    const host = detail.querySelector('.word-foot')!
    host.innerHTML = [
      '<svg><image href="https://example.com/favicon.ico" width="1" height="1"></image></svg>',
      '<svg><use xlink:href="https://example.com/s.svg#i"></use></svg>',
      '<svg><filter><feImage href="https://example.com/f.png"></feImage></filter></svg>',
      '<span style="background-image: url(https://example.com/bg.png)"></span>',
      '<a href="https://example.com/" ping="https://example.com/ping">x</a>',
      '<img alt="" src="https://example.com/i.png">',
      '<link rel="preconnect" href="https://example.com">',
    ].join('')
    const found = fetchingElements({ within: '[data-testid="word-detail"]', localHost: null })
    for (const want of ['image[href=', 'use[xlink:href=', 'feimage[href=', 'span[style=', 'a[ping=', 'img[src=', 'link[href='])
      expect(found.some((f) => f.startsWith(want))).toBe(true)
  })

  it('外へのリンクは、新しい窓で開く事を読み上げの名前でも伝える（見える字は変えない）', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.articles)
    renderDetail(word)
    const search = screen.getAllByTestId('word-search')[0]
    expect(search.textContent).toBe('Yahoo!ニュースで探す')
    expect(within(search).getByRole('link', { name: nameIs(`Yahoo!ニュースで探す${OUT_LINK_TEXTS.newWindow}`) })).toBeTruthy()
    const article = screen.getAllByTestId('word-article')[0]
    const a = word.articles[0]
    expect(
      within(article).getByRole('link', { name: nameIs(`${a.outletName}「${a.title}」${OUT_LINK_TEXTS.newWindow}`) }),
    ).toBeTruthy()
    for (const link of screen.getByTestId('word-detail').querySelectorAll('a'))
      expect(link.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe(OUT_LINK_TEXTS.newWindow)
  })
})

describe('新しい値の記録（後の版のコネクタ。記録の形の版は 2 のまま）', () => {
  it('知らない kind・field・lean・欄があっても出す（立場は名前と言い分。知らない値の言葉を作らない）', () => {
    const word = shown(rawOf(EXTRAS.newerValues!))
    expect(word.kind).toBe('glossary')
    const { detail } = renderDetail(word)
    expect(screen.getByRole('heading', { level: 3 }).querySelector('.word-title-word')?.textContent).toBe(word.word)
    expect(within(fieldOf('view')!).getAllByTestId('word-stance')).toHaveLength(2)
    expect(detail.textContent).not.toContain('neutral')
    expect(detail.textContent).not.toContain('glossary')
    expect(detail.textContent).not.toContain('space')
  })
})
