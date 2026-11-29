// 探すリンク（出どころ4つの (3)。作り直しの設計の 2.5・1.5 の 8）。記録には元の語（searchQuery）だけを持ち、アプリが語から URL を作る
// （URL を作り出す道と、確かめる手間を無くすため）。Yahoo!ニュースの検索と Google ニュースの検索の2つ。中は読まない（AI もアプリも
// 取りに行かない。開くのは作者のブラウザ）。形が変わったら、ここの関数を直す。
// 画面は文字だけのリンクにし、アイコン（ファビコン）・先読み（prefetch・preconnect・dns-prefetch）はしない（作り直しの設計の 2.5）。
// この2つのホストはアプリのコードに入ってよい物で、CI のビルドの grep には入れない（作り直しの設計の 9.2 の W1c）
import { RECORD_LIMITS } from './limits'

/** 探すリンクの1つ */
export interface SearchLink {
  /** 決まった印（data-testid などに使う） */
  id: 'yahoo' | 'google'
  /** サイトの名前 */
  site: string
  /** リンクの文字（「Yahoo!ニュースで探す」） */
  label: string
  url: string
}

/** 探すサイト（この順に出す） */
export const SEARCH_SITES: readonly { id: SearchLink['id']; site: string; urlOf: (q: string) => string }[] = [
  { id: 'yahoo', site: 'Yahoo!ニュース', urlOf: (q) => `https://news.yahoo.co.jp/search?p=${q}` },
  { id: 'google', site: 'Google ニュース', urlOf: (q) => `https://news.google.com/search?q=${q}&hl=ja&gl=JP&ceid=JP:ja` },
]

/** 対になっていないサロゲート（壊れた文字。encodeURIComponent が投げるので外す） */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g

/**
 * 探す語をそろえる（前後の空白を除き、続く空白・改行を1つの空白に、壊れた文字を外し、上限 RECORD_LIMITS.word.searchQuery（40字）で
 * 切る）。空になれば null
 */
export function searchQueryOf(query: unknown): string | null {
  if (typeof query !== 'string') return null
  const q = query.replace(LONE_SURROGATE, '').replace(/\s+/g, ' ').trim()
  const cut = Array.from(q).slice(0, RECORD_LIMITS.word.searchQuery).join('').trim()
  return cut ? cut : null
}

/** 探すリンク（語は encodeURIComponent で符号にする。語が無ければ []） */
export function searchLinks(query: unknown): SearchLink[] {
  const q = searchQueryOf(query)
  if (q === null) return []
  const encoded = encodeURIComponent(q)
  return SEARCH_SITES.map((s) => ({ id: s.id, site: s.site, label: `${s.site}で探す`, url: s.urlOf(encoded) }))
}
