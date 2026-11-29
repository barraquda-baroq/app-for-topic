// 言葉から言葉へ（作り直しの設計の 3.4。D35。作者がいちばん良いとした所）。画面とストアが読む、純粋な関数だけを置く:
// - destinationOf: つながる言葉・本文の中の言葉を押した時の行き先（1. 端末の30日の内にその語を見出しにした言葉があれば、その詳細 →
//   2. 言葉の台帳〔問J〕にあれば言葉の箱 → 3. どちらでもなければ、一行の説明と「まだ詳しく取り上げていません」の言葉の箱）
// - backlinksOf: 前の言葉から（この語を「つながる言葉」に持つ、30日の内の前の版の言葉）
// - netTermsOf: 本文の中の言葉の印の候補の一覧（この言葉のつながる言葉と、30日の内に見出しにした語（と台帳の語）。表記と別名）。
//   印の付け方は src/domain/termMarks.ts
// どれも読み手の履歴（既読・押した回数・知ってる）では決めない（D21）。押した事も記録しない。「知ってる」の語にも同じ行き先と印を付ける
// （進めるのは同じ）。30日の内の言葉は端末にある写しで、多くて約300件なので、毎回全部を見てよい（台帳の索引は W7。作り直しの設計の 2.12）
import { editionIdOfRecordId } from './ids'

/** 網に使う言葉の欄（言葉の写し ShownWord の一部） */
export interface NetWord {
  id: string
  editionId: string
  rank: number
  termId: string
  word: string
  aliases: readonly string[]
  related: readonly NetRelated[]
}

/** 網に使うつながる言葉の欄（RelatedWord の一部） */
export interface NetRelated {
  termId: string
  term: string
  aliases: readonly string[]
}

/** 本文の中の言葉の印の候補（語ごとに1つ。表記と別名） */
export interface NetTerm {
  termId: string
  term: string
  aliases: readonly string[]
}

/** 言葉の台帳（〔問J〕。W7 で束を受け取ってから。今は無い）の語を引く形 */
export interface NetLedger {
  /** その語が台帳にあるか（30日より前に届けた語・つながる言葉） */
  has(termId: string): boolean
  /** 本文の中の言葉の印の候補にする台帳の語（無ければ []） */
  terms?(): readonly NetTerm[]
}

/** 押した時の行き先 */
export type NetDestination =
  /** 1. 端末の30日の内に、その語を見出しにした言葉の詳細（同じシート・パネルの中で中身を替える） */
  | { kind: 'word'; wordId: string }
  /** 2. 言葉の台帳の言葉の箱（読み・一言の説明・届けた日・その語のつながる言葉） */
  | { kind: 'ledger'; termId: string }
  /** 3. 一行の説明と「まだ詳しく取り上げていません」の言葉の箱（と探すリンク） */
  | { kind: 'note'; termId: string }

/** 言葉の版の id（欄が壊れていれば、言葉の id の頭から） */
const editionOf = (w: Pick<NetWord, 'id' | 'editionId'>): string => w.editionId || (editionIdOfRecordId(w.id) ?? '')

/** 新しい版から、同じ版の中は順位の順（同じなら id の順） */
function newerFirst(a: NetWord, b: NetWord): number {
  const ea = editionOf(a)
  const eb = editionOf(b)
  if (ea !== eb) return ea < eb ? 1 : -1
  return a.rank - b.rank || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/** その語を見出しにした、30日の内のいちばん新しい言葉（無ければ null） */
export function wordOfTerm<T extends NetWord>(termId: string, words: readonly T[]): T | null {
  let best: T | null = null
  for (const w of words) if (w.termId === termId && (best === null || newerFirst(w, best) < 0)) best = w
  return best
}

/**
 * つながる言葉・本文の中の言葉を押した時の行き先（作り直しの設計の 3.4 の 1〜3）。words は端末の30日の内の言葉の写し、ledger は言葉の
 * 台帳（〔問J〕。W7 の前は渡さない）
 */
export function destinationOf(termId: string, words: readonly NetWord[], ledger?: NetLedger): NetDestination {
  const w = wordOfTerm(termId, words)
  if (w) return { kind: 'word', wordId: w.id }
  if (ledger?.has(termId)) return { kind: 'ledger', termId }
  return { kind: 'note', termId }
}

/**
 * 前の言葉から（この語を「つながる言葉」に持つ、30日の内の前の版の言葉。同じ版の言葉・この語そのものを見出しにした言葉は入れない）。
 * 並びは古い版から（同じ版の中は順位の順。「前の言葉から: 〇〇（11/20）・△△（11/22）」）
 */
export function backlinksOf<T extends NetWord>(word: Pick<NetWord, 'id' | 'editionId' | 'termId'>, words: readonly T[]): T[] {
  const edition = editionOf({ id: word.id, editionId: word.editionId })
  return words
    .filter(
      (w) =>
        w.id !== word.id && w.termId !== word.termId && editionOf(w) < edition && w.related.some((r) => r.termId === word.termId),
    )
    .sort((a, b) => {
      const ea = editionOf(a)
      const eb = editionOf(b)
      return ea !== eb ? (ea < eb ? -1 : 1) : newerFirst(a, b)
    })
}

/** 空・重なりを除いた別名 */
const aliasesOf = (term: string, aliases: readonly string[]): string[] => [
  ...new Set(aliases.filter((a) => typeof a === 'string' && a !== '' && a !== term)),
]

/**
 * 本文の中の言葉の印の候補の一覧（作り直しの設計の 3.4 の「本文の中の言葉から進む」）。並びは (a) この言葉のつながる言葉（並びの順）→
 * (b) 端末の30日の内に見出しにした語（新しい版から）→ 台帳の語（〔問J〕）。語ごとに1つにまとめ、別名は合わせる。見出しの語そのもの
 * （この言葉の termId）は入れない（印の付け方の側で、見出しの語の表記の所には印を付けない。src/domain/termMarks.ts）
 */
export function netTermsOf(word: Pick<NetWord, 'termId' | 'related'>, words: readonly NetWord[], ledger?: NetLedger): NetTerm[] {
  const byId = new Map<string, { termId: string; term: string; aliases: string[] }>()
  const add = (termId: string, term: string, aliases: readonly string[]) => {
    if (!termId || termId === word.termId || typeof term !== 'string' || !term) return
    const had = byId.get(termId)
    if (had) had.aliases = aliasesOf(had.term, [...had.aliases, term, ...aliases])
    else byId.set(termId, { termId, term, aliases: aliasesOf(term, aliases) })
  }
  for (const r of word.related) add(r.termId, r.term, r.aliases)
  for (const w of [...words].sort(newerFirst)) add(w.termId, w.word, w.aliases)
  for (const t of ledger?.terms?.() ?? []) add(t.termId, t.term, t.aliases)
  return [...byId.values()]
}
