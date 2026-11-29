// 探すリンク（src/domain/searchLinks.ts。作り直しの設計の 2.5 の「探すリンクの形」）: Yahoo!ニュースと Google ニュースの検索の URL の形・
// 語の符号（空白・記号・絵文字・壊れた文字）・空の語・40字で切る。語は作り物（〇〇税）だけ
import { describe, expect, it } from 'vitest'
import { searchLinks, searchQueryOf } from './searchLinks'

const urls = (q: unknown) => searchLinks(q).map((l) => l.url)

describe('探すリンク', () => {
  it('Yahoo!ニュースの検索・Google ニュースの検索の2つ（この順。文字は「…で探す」）', () => {
    const links = searchLinks('〇〇税')
    expect(links.map((l) => [l.id, l.site, l.label])).toEqual([
      ['yahoo', 'Yahoo!ニュース', 'Yahoo!ニュースで探す'],
      ['google', 'Google ニュース', 'Google ニュースで探す'],
    ])
    const q = encodeURIComponent('〇〇税')
    expect(links.map((l) => l.url)).toEqual([
      `https://news.yahoo.co.jp/search?p=${q}`,
      `https://news.google.com/search?q=${q}&hl=ja&gl=JP&ceid=JP:ja`,
    ])
  })

  it('空白は %20（前後は除き、続く空白・改行は1つに）', () => {
    expect(urls(' 〇〇税　見直し \n 案 ')[0]).toBe(`https://news.yahoo.co.jp/search?p=${encodeURIComponent('〇〇税 見直し 案')}`)
    expect(urls('a b')[0]).toBe('https://news.yahoo.co.jp/search?p=a%20b')
  })

  it('記号は符号にして、URL の区切り（& # ? + = / %）を語の外に出さない', () => {
    const [yahoo, google] = urls('A&B #1 ?x=+/%')
    expect(yahoo).toBe('https://news.yahoo.co.jp/search?p=A%26B%20%231%20%3Fx%3D%2B%2F%25')
    expect(google).toBe('https://news.google.com/search?q=A%26B%20%231%20%3Fx%3D%2B%2F%25&hl=ja&gl=JP&ceid=JP:ja')
    for (const u of [yahoo, google]) {
      const parsed = new URL(u)
      expect(parsed.hash).toBe('')
      expect(parsed.searchParams.get(parsed.hostname.startsWith('news.yahoo') ? 'p' : 'q')).toBe('A&B #1 ?x=+/%')
    }
    expect(new URL(google).searchParams.get('hl')).toBe('ja')
  })

  it('絵文字・全角の文字はそのまま UTF-8 の符号に（壊れた文字は外して投げない）', () => {
    expect(urls('税🎉')[0]).toBe('https://news.yahoo.co.jp/search?p=%E7%A8%8E%F0%9F%8E%89')
    expect(new URL(urls('税🎉')[1]).searchParams.get('q')).toBe('税🎉')
    expect(() => searchLinks('税\uD800')).not.toThrow()
    expect(searchQueryOf('税\uD800')).toBe('税')
    expect(searchQueryOf('\uDC00税')).toBe('税')
  })

  it('語が無い・空白だけ・文字でない時は出さない', () => {
    expect(searchLinks('')).toEqual([])
    expect(searchLinks('   ')).toEqual([])
    expect(searchLinks(null)).toEqual([])
    expect(searchLinks(3)).toEqual([])
  })

  it('探す語の上限（40字）で切る', () => {
    expect(searchQueryOf('あ'.repeat(41))).toBe('あ'.repeat(40))
    expect(searchQueryOf('〇〇税（法律）')).toBe('〇〇税（法律）')
  })

  it('どのリンクも https: で、探すサイトの決まったホストだけ（javascript: などにならない）', () => {
    for (const q of ['javascript:alert(1)', '//evil.example', 'https://example.com/'])
      for (const u of urls(q)) {
        const parsed = new URL(u)
        expect(parsed.protocol).toBe('https:')
        expect(['news.yahoo.co.jp', 'news.google.com']).toContain(parsed.hostname)
      }
  })
})
