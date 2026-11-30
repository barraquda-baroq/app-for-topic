// 出どころのリンクの部品（src/features/topic/OriginLinks.tsx）の折り返しの形（W3e）: 外へのリンクは、字の終わりの1字（書記素）とアイコンを
// 折り返さない1つのまとまり（.out-link-tail）にする。textContent と読み上げの名前（「…（新しい窓で開きます）」）は今のまま。字でない子でも
// 壊れない。道しるべはリンクとホスト名を1つの行の箱に並べる。出典の表示の文は、閉じ括弧・句読点をその前の1字と1つのまとまりにし、
// textContent は creditText のまま（見えない字を足さない）。例の語・社・URL は作り物だけ
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { creditText, type CreditSource } from '../../domain/credit'
import { FAKE_CREDIT_OUTLETS, FAKE_OUTLETS } from '../../test/fixtures/fakeOutlets'
import { LINE_HEAD_AVOID, lastGrapheme } from '../../ui/lineBreak'
import { ArticleLink, CreditText, OutLink } from './OriginLinks'
import { OUT_LINK_TEXTS } from './wordTexts'

afterEach(cleanup)

/** jsdom の名前の計算は子の要素の間に空白を入れるので、空白を除いて比べる（WordDetail.test.tsx と同じ） */
const nameIs = (want: string) => (name: string) => name.replace(/\s+/g, '') === want.replace(/\s+/g, '')

const FAMILY = '\u{1F468}\u200d\u{1F469}\u200d\u{1F467}'
const KA_DAKUTEN = 'か\u3099'
const KUZU_IVS = '葛\u{E0100}'
/** 見えない字（足していない事を見る）: 語をつなぐ字・幅の無い空白・ZWNJ・ソフトハイフン */
const INVISIBLE = /[\u2060\u200b\u200c\ufeff\u00ad]/

function renderLink(children: ReactNode) {
  render(
    <div data-testid="box">
      <OutLink href="https://example.com/news/1">{children}</OutLink>
    </div>,
  )
  return screen.getByTestId('box').querySelector('a')!
}

describe('外へのリンク（OutLink）の終わりのまとまり', () => {
  it.each([
    ['ふつうの字', 'Yahoo!ニュースで探す', 'す'],
    ['「」で終わる（前の1字から）', '〇〇通信「〇〇指数、また上がる」', 'る」'],
    ['絵文字の ZWJ の並び', `家族の絵文字${FAMILY}`, FAMILY],
    ['か＋結合の濁点', `ひら${KA_DAKUTEN}`, KA_DAKUTEN],
    ['葛＋異体字セレクタ', `〇〇${KUZU_IVS}`, KUZU_IVS],
    ['1字だけ', 'あ', 'あ'],
  ])('%s: textContent と読み上げの名前は今のまま、終わりのまとまりにアイコン', (_, text, tail) => {
    const a = renderLink(text)
    expect(a.textContent).toBe(text)
    expect(screen.getByRole('link', { name: nameIs(`${text}${OUT_LINK_TEXTS.newWindow}`) })).toBe(a)
    const t = a.querySelector('.out-link-tail')!
    expect(t.textContent).toBe(tail)
    expect(t.textContent!.endsWith(lastGrapheme(text))).toBe(true)
    // アイコンはまとまりの中の終わり（字の後ろ）。読み上げの名前は「（新しい窓で開きます）」
    const svg = t.lastElementChild!
    expect(svg.tagName.toLowerCase()).toBe('svg')
    expect(svg.getAttribute('role')).toBe('img')
    expect(svg.getAttribute('aria-label')).toBe(OUT_LINK_TEXTS.newWindow)
    expect(a.querySelectorAll('svg')).toHaveLength(1)
    // 字を足さない（見えない字も）
    expect(INVISIBLE.test(a.textContent!)).toBe(false)
    // リンクの形は今のまま（新しい窓・rel・中の span）
    expect(a.className).toBe('out-link')
    expect(a.getAttribute('target')).toBe('_blank')
    expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    expect(a.firstElementChild?.className).toBe('out-link-label')
  })

  it('空の字でも壊れない（アイコンだけのまとまり）', () => {
    const a = renderLink('')
    expect(a.textContent).toBe('')
    expect(a.querySelector('.out-link-tail svg')).not.toBeNull()
  })

  it('字の並び（配列）・数は、終わりの字だけをまとまりにする', () => {
    const a = renderLink(['〇〇', 'で探す'])
    expect(a.textContent).toBe('〇〇で探す')
    expect(a.querySelector('.out-link-tail')!.textContent).toBe('す')
    cleanup()
    const b = renderLink(2026)
    expect(b.textContent).toBe('2026')
    expect(b.querySelector('.out-link-tail')!.textContent).toBe('6')
  })

  it('字でない子（要素）で終わる時は、子をそのまま出し、アイコンだけをまとまりにする', () => {
    const a = renderLink(
      <>
        前の字<b>太字の終わり</b>
      </>,
    )
    expect(a.textContent).toBe('前の字太字の終わり')
    expect(a.querySelector('b')?.textContent).toBe('太字の終わり')
    const t = a.querySelector('.out-link-tail')!
    expect(t.textContent).toBe('')
    expect(t.querySelector('svg')).not.toBeNull()
    expect(screen.getByRole('link', { name: nameIs(`前の字太字の終わり${OUT_LINK_TEXTS.newWindow}`) })).toBe(a)
    cleanup()
    const b = renderLink([<i key="x">斜めの字</i>, '後ろの字'])
    expect(b.textContent).toBe('斜めの字後ろの字')
    expect(b.querySelector('.out-link-tail')!.textContent).toBe('字')
  })

  it('className を足せる（出典のリンク）', () => {
    render(
      <OutLink href="https://example.com/s" className="word-source-link">
        〇〇省「題」
      </OutLink>,
    )
    expect(screen.getByRole('link').className).toBe('out-link word-source-link')
  })
})

describe('記事への道しるべ（ArticleLink）', () => {
  it('リンクとホスト名を1つの行の箱に並べる（ホスト名はリンクの後ろ。textContent は今のまま）', () => {
    render(<ArticleLink article={{ outletName: '□□放送', title: '△△条約の話し合い', url: 'https://example.com/news/1' }} />)
    const row = screen.getByTestId('word-article')
    expect(row.textContent).toBe('□□放送「△△条約の話し合い」example.com')
    expect(row.className).toBe('origin-article origin-article-linked')
    const line = row.querySelector(':scope > .origin-article-line')!
    expect([...line.children].map((c) => c.className)).toEqual(['out-link', 'origin-host'])
    expect(line.querySelector('.out-link-tail')!.textContent).toBe('い」')
    expect(screen.getByRole('link', { name: nameIs(`□□放送「△△条約の話し合い」${OUT_LINK_TEXTS.newWindow}`) })).toBeTruthy()
  })

  it('リンクにできない URL は文だけ（行の箱の形も付けない）', () => {
    render(<ArticleLink article={{ outletName: '△△新聞', title: '題', url: 'javascript:alert(1)' }} />)
    const row = screen.getByTestId('word-article')
    expect(row.textContent).toBe('△△新聞「題」')
    expect(row.className).toBe('origin-article')
    expect(row.querySelector('a, .origin-host, .origin-article-line')).toBeNull()
  })
})

describe('出典の表示の文（CreditText）', () => {
  const sources: CreditSource[] = [
    { outlet: FAKE_CREDIT_OUTLETS.site, title: '題', url: 'https://example.com/ministry/a' },
    { outlet: FAKE_CREDIT_OUTLETS.pdl, title: '題', url: 'https://example.com/office/b/' },
    { outlet: FAKE_CREDIT_OUTLETS.jma, title: '題', url: 'https://example.com/weather/c.html' },
    {
      outlet: FAKE_CREDIT_OUTLETS.ccBy,
      title: 'AI の作った絵に印を入れる取り組み',
      url: 'https://example.com/voices/2026-11-15-12/05-2',
      author: 'FAKE_作り物の著者',
    },
    { outlet: FAKE_CREDIT_OUTLETS.ccBySa, title: '〇〇指数', url: 'https://example.com/wiki/x', readAt: '2026-11-15' },
    { outlet: FAKE_CREDIT_OUTLETS.cc0, title: 'Q1004', url: `https://example.com/data/${'q'.repeat(2000)}` },
  ]

  it('textContent は creditText のまま（字を足さない・替えない。見えない字も足さない）', () => {
    for (const s of sources) {
      const text = creditText(s, FAKE_OUTLETS)!
      expect(text).toBeTruthy()
      render(
        <span data-testid="credit">
          <CreditText text={text} />
        </span>,
      )
      const el = screen.getByTestId('credit')
      expect(el.textContent).toBe(text)
      expect(INVISIBLE.test(el.textContent!)).toBe(false)
      // まとまりは「前の1字＋閉じ括弧・句読点」。英数字・記号の後ろの閉じ括弧・句読点は、どれもまとまりの中（前の1字と一緒。漢字・かなの
      // 後ろは、ふつうの禁則に任せる）
      for (const k of el.querySelectorAll('.keep-together')) {
        expect(LINE_HEAD_AVOID.test(k.textContent!), k.textContent!).toBe(false)
        expect(LINE_HEAD_AVOID.test([...k.textContent!].at(-1)!), k.textContent!).toBe(true)
      }
      let at = 0
      for (const n of el.childNodes) {
        const t = n.textContent!
        const kept = n.nodeType === Node.ELEMENT_NODE
        for (let k = 0; k < t.length; k++) {
          const prev = text[at + k - 1] ?? ''
          if (LINE_HEAD_AVOID.test(t[k]) && /[ -~]/.test(prev)) expect(kept && k > 0, `${prev}${t[k]}`).toBe(true)
        }
        at += t.length
      }
      // URL の終わりの字と、後ろの閉じ括弧（CC BY-SA は「・」）は1つのまとまり
      const end = text.indexOf(s.url) + s.url.length
      expect('）・'.includes(text[end]), text.slice(end)).toBe(true)
      const keeps = [...el.querySelectorAll('.keep-together')].map((k) => k.textContent!)
      expect(keeps.some((k) => k.startsWith(`${s.url.slice(-1)}${text[end]}`))).toBe(true)
      cleanup()
    }
  })
})
