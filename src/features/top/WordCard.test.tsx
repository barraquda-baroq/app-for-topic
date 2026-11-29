// 一覧のカード（src/features/top/WordCard.tsx。作り直しの設計の 3.2）: ことば・読み・一言で・印（発表から・訂正あり・前にも。追いつきの
// 画面では版の名前）・押すと onOpen（カードのどこを押しても見出しのボタンと同じ）・既読の淡い見出し・新しい形の記録の押せない淡いカード。
// 作り物の版の言葉だけを使う（中身はすべて作り物）
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { repairWord, type ShownWord } from '../../domain/repair'
import { FAKE_TOPIC_SCENES, makeFakeEdition } from '../../test/fixtures/fakeEditions'
import { FAKE_CREDIT_OUTLETS, FAKE_OUTLETS } from '../../test/fixtures/fakeOutlets'
import { NewerWordCard, noticeMarkOf, WordCard } from './WordCard'

afterEach(cleanup)

const EDITION = makeFakeEdition({ date: '2026-11-15', slot: '12', seed: 'word-card' })

function wordAt(rank: number): ShownWord {
  const r = repairWord(EDITION.topics[rank - 1], { outlets: FAKE_OUTLETS })
  if (r.kind !== 'ok') throw new Error('作り物の言葉を写しにできません')
  return r.value
}

const card = () => screen.getByTestId('word-card')
const marks = () => card().querySelector('.word-card-marks')

describe('カードの中身', () => {
  it('ことば・読み（見出しのボタンの中）・一言で。印は前にも（1位は prevDate がある）', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.prevDate)
    expect(word.prevDate).not.toBeNull()
    render(<WordCard word={word} corrected={false} read={false} onOpen={() => {}} />)
    const button = within(card()).getByRole('button')
    expect(button.closest('h3')).toBeTruthy()
    expect(button.querySelector('.word-card-word')?.textContent).toBe(word.word)
    expect(button.querySelector('.word-card-reading')?.textContent).toBe(word.reading)
    // 読み上げでは語と読みの間を「（」「）」で区切る（見えない字。つながって1語に読まれないように）
    // （jsdom の名前の計算は子の要素の間に空白を入れるので、空白を除いて比べる）
    const name = (n: string) => n.replace(/\s+/g, '') === `${word.word}（${word.reading}）`.replace(/\s+/g, '')
    expect(within(card()).getByRole('button', { name })).toBe(button)
    expect([...button.querySelectorAll('.visually-hidden')].map((e) => e.textContent)).toEqual(['（', '）'])
    expect(card().querySelector('.word-card-line')?.textContent).toBe(word.oneLine)
    expect(marks()?.textContent).toBe('前にも')
    expect(card().getAttribute('data-word-id')).toBe(word.id)
    expect(card().getAttribute('data-kind')).toBe('trend')
    expect(card().getAttribute('data-read')).toBeNull()
    expect(card().getAttribute('data-correction')).toBeNull()
    // 拾ったきっかけの文・分野・順位は出さない。本文の中の言葉の印・外へのリンクも無い
    expect(card().textContent).not.toContain('Google トレンド')
    expect(card().querySelectorAll('a, [data-testid="term-mark"]')).toHaveLength(0)
  })

  it('府省・GV の発表から選んだ言葉は「〇〇省の発表から」（3位）。急上昇・定番の言葉には出さない', () => {
    const notice = wordAt(FAKE_TOPIC_SCENES.notice)
    expect(noticeMarkOf(notice)).toBe(`${FAKE_CREDIT_OUTLETS.site}の発表から`)
    expect(noticeMarkOf(wordAt(FAKE_TOPIC_SCENES.trendOther))).toBeNull()
    expect(noticeMarkOf(wordAt(FAKE_TOPIC_SCENES.deepen))).toBeNull()
    render(<WordCard word={notice} corrected read={false} onOpen={() => {}} />)
    expect([...marks()!.children].map((c) => c.textContent)).toEqual([`${FAKE_CREDIT_OUTLETS.site}の発表から`, '訂正あり'])
    expect(card().getAttribute('data-correction')).toBe('true')
  })

  it('追いつきの画面では、印の頭に版の名前', () => {
    render(
      <WordCard
        word={wordAt(FAKE_TOPIC_SCENES.staple)}
        corrected={false}
        read={false}
        editionName="11/14（土）20:00版"
        onOpen={() => {}}
      />,
    )
    expect([...marks()!.children].map((c) => c.textContent)).toEqual(['11/14（土）20:00版'])
  })

  it('印が1つも無い時は、印の行を出さない', () => {
    const word = wordAt(FAKE_TOPIC_SCENES.staple)
    expect(word.prevDate).toBeNull()
    render(<WordCard word={word} corrected={false} read={false} onOpen={() => {}} />)
    expect(marks()).toBeNull()
  })

  it('既読は data-read と淡い見出し（is-read）', () => {
    render(<WordCard word={wordAt(2)} corrected={false} read onOpen={() => {}} />)
    expect(card().getAttribute('data-read')).toBe('true')
    expect(card().classList.contains('is-read')).toBe(true)
  })
})

describe('押す', () => {
  it('見出しのボタンを押すと、ボタンへフォーカスを移してから onOpen(言葉の id)', () => {
    const onOpen = vi.fn()
    const word = wordAt(4)
    render(<WordCard word={word} corrected={false} read={false} onOpen={onOpen} />)
    const button = within(card()).getByRole('button')
    fireEvent.click(button)
    expect(onOpen).toHaveBeenCalledWith(word.id)
    expect(document.activeElement).toBe(button)
  })

  it('カードのどこを押しても同じ（一言で を押しても開く）。1回だけ', () => {
    const onOpen = vi.fn()
    const word = wordAt(5)
    render(<WordCard word={word} corrected={false} read={false} onOpen={onOpen} />)
    fireEvent.click(card().querySelector('.word-card-line')!)
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onOpen).toHaveBeenCalledWith(word.id)
  })
})

describe('新しい形の記録の言葉', () => {
  it('押せない淡いカード（「新しい形の記録（アプリを更新してください）」）', () => {
    render(<NewerWordCard wordId="2026-11-15-12-abcdefgh" />)
    expect(card().getAttribute('data-word-id')).toBe('2026-11-15-12-abcdefgh')
    expect(card().textContent).toBe('新しい形の記録（アプリを更新してください）')
    expect(card().querySelector('button')).toBeNull()
    expect(card().classList.contains('is-newer')).toBe(true)
  })
})
