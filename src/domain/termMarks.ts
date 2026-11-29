// 本文の中の「進める言葉」の印（作り直しの設計の 3.4 の「本文の中の言葉から進む」。D35）。記録には位置を持たず、候補の語（この言葉の
// つながる言葉と、端末の30日の内に見出しにした語。表記と別名。src/domain/wordNet.ts の netTermsOf）を欄の文にそのままの文字で照らして付ける
// （文字をそろえない）。重なる時は長い方。記録の文は文のまま区切るだけで、HTML として読まない（4.6）。
// 付け方（開発。作り直しの設計の 3.4）:
// - 付ける欄は、詳細に出す順（wordTextFields）: どういうもの？ → なぜ大事？ → いま世界では の文 → AI の見方（立場の言い分 → 分かれ目 →
//   進む先の得る物と失う物 → note）。見出し・一言で・読み・つながる言葉の行・出どころ・決まった文・カードには付けない
// - 1つの詳細の中で、語ごとに最初に出る1か所だけ（全部に付けると本文が印だらけになる）
// - 見出しの語そのもの（この言葉の表記と別名）には付けない。見出しの語の所は重なりの決めには加わる（「〇〇税」の中の「税」に、別の語の印を
//   付けない）
// - 「知ってる」の語にも付ける（進めるのは同じ。段階2の用語の印と違う所）
// 段階2までの強調（オレンジの太字）は言葉の版で使わない（D24）ので、区切りは印だけ（linkSegments。src/features/topic の LinkedText が描く）
import type { NetTerm } from './wordNet'

/** 印を付ける欄（key は欄の道。'what'・'now.2'・'view.stances.0.text'・'view.paths.1.gain' など） */
export interface MarkField {
  key: string
  text: string
}

/** 本文の中の言葉の印1つ（その欄の文の、JS の文字列の位置。start 以上 end 未満） */
export interface TermHit {
  key: string
  start: number
  end: number
  termId: string
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const strOf = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

/**
 * 印を付ける欄を、詳細に出す順に並べる（作り直しの設計の 3.3 の 5〜8）。null・空の欄・point（決まった文）は入れない。word は言葉の写し
 * （ShownWord）。いま世界では の AI の知識の文は、前置き（アプリが付ける決まった文）を含めない文だけ
 */
export function wordTextFields(word: unknown): MarkField[] {
  const out: MarkField[] = []
  if (!isObj(word)) return out
  const push = (key: string, v: unknown) => {
    const text = strOf(v)
    if (text !== null) out.push({ key, text })
  }
  push('what', word.what)
  push('why', word.why)
  if (Array.isArray(word.now))
    word.now.forEach((p, i) => {
      if (isObj(p) && (p.t === 'checked' || p.t === 'ai')) push(`now.${i}`, p.text)
    })
  const view = isObj(word.view) ? word.view : null
  if (view) {
    if (Array.isArray(view.stances)) view.stances.forEach((s, i) => push(`view.stances.${i}.text`, isObj(s) ? s.text : null))
    push('view.split', view.split)
    if (Array.isArray(view.paths))
      view.paths.forEach((p, i) => {
        if (!isObj(p)) return
        push(`view.paths.${i}.gain`, p.gain)
        push(`view.paths.${i}.cost`, p.cost)
      })
    push('view.note', view.note)
  }
  return out
}

/** 語の表記と別名（空・重なりを除く） */
function surfacesOf(t: { term: string; aliases: readonly string[] }): string[] {
  return [...new Set([t.term, ...t.aliases].filter((s): s is string => typeof s === 'string' && s !== ''))]
}

/** 文の中の、語の表記のすべての所（重なってもよい） */
function occurrencesOf(text: string, surface: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = []
  for (let i = text.indexOf(surface); i >= 0; i = text.indexOf(surface, i + 1)) out.push({ start: i, end: i + surface.length })
  return out
}

/** 2つの範囲が重なるか */
const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }): boolean =>
  a.start < b.end && b.start < a.end

/** 見出しの語（印を付けないが、重なりの決めには加わる） */
export interface HeadTerm {
  termId: string
  term: string
  aliases: readonly string[]
}

/** 言葉の写し（ShownWord・NetWord）の見出しの語 */
export function headTermOf(word: { termId: string; word: string; aliases: readonly string[] }): HeadTerm {
  return { termId: word.termId, term: word.word, aliases: word.aliases }
}

/**
 * 欄の文の中の言葉の印（fields の順・欄の中は前から）。語ごとに、最初に印の付く1か所だけ。欄の中の重なりは、長い方を採る（同じ長さなら
 * 前の方、それも同じなら見出しの語 → terms の並びの前の語）。見出しの語（head）の所には印を付けず、そこに重なる短い語にも付けない。
 * 前の欄でもう付けた語も重なりの決めには加わり、その所には印を付けない
 */
export function findTermHits(fields: readonly MarkField[], terms: readonly NetTerm[], head?: HeadTerm | null): TermHit[] {
  const headId = head?.termId ?? null
  const all: { termId: string; term: string; aliases: readonly string[] }[] = [
    ...(head ? [head] : []),
    ...terms.filter((t) => t.termId !== headId),
  ]
  const done = new Set<string>()
  const out: TermHit[] = []
  for (const field of fields) {
    const candidates: { start: number; end: number; termId: string; order: number }[] = []
    all.forEach((t, order) => {
      for (const s of surfacesOf(t))
        for (const at of occurrencesOf(field.text, s)) candidates.push({ ...at, termId: t.termId, order })
    })
    candidates.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start || a.order - b.order)
    const won: typeof candidates = []
    for (const c of candidates) if (!won.some((w) => overlaps(w, c))) won.push(c)
    won.sort((a, b) => a.start - b.start)
    const inField = new Set<string>()
    for (const w of won) {
      if (w.termId === headId || done.has(w.termId) || inField.has(w.termId)) continue
      inField.add(w.termId)
      out.push({ key: field.key, start: w.start, end: w.end, termId: w.termId })
    }
    for (const id of inField) done.add(id)
  }
  return out
}

/** その欄の印だけ（findTermHits の結果から） */
export function hitsOf(hits: readonly TermHit[], key: string): TermHit[] {
  return hits.filter((h) => h.key === key)
}

/** 欄の文の区切り（termId = 印の語（無ければ null）） */
export interface LinkSegment {
  text: string
  termId: string | null
}

/**
 * 欄の文を、印の境で区切る（つなぐと元の文になる）。hits はその欄の物（重なる印・文の外の印は捨てる。前の方を採る）。印の区切りは1つの
 * 印に1つ（強調が無くなったので、印の中で区切らない）
 */
export function linkSegments(text: string, hits: readonly { start: number; end: number; termId: string }[] = []): LinkSegment[] {
  const marks: { start: number; end: number; termId: string }[] = []
  for (const h of [...hits].sort((a, b) => a.start - b.start)) {
    if (!(h.start >= 0 && h.end <= text.length && h.start < h.end)) continue
    if (!marks.some((m) => overlaps(m, h))) marks.push({ start: h.start, end: h.end, termId: h.termId })
  }
  const out: LinkSegment[] = []
  let at = 0
  for (const m of marks) {
    if (m.start > at) out.push({ text: text.slice(at, m.start), termId: null })
    out.push({ text: text.slice(m.start, m.end), termId: m.termId })
    at = m.end
  }
  if (at < text.length) out.push({ text: text.slice(at), termId: null })
  return out
}
