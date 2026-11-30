// 機械の照らし（作り直しの設計の 4.4 の「確かめる所」。段階3の設計の 4.7 の「機械の照らし」）: topic_get_draft の答えの終わりに、照合の係が
// 先に見る所を3段で並べる。直しはしない。見当たる事は正しい事の証にならないので、照合の係は全部を照らす決まりのまま（決まりの文 verify）。
// 1. 出典つきの文（いま世界では の checked の文だけ）の数字・日付のうち、その文の refs の控え（題と本文）に見当たらない物（missingNumbers）
// 2. AI の知識で書いた欄（どういうもの？・なぜ大事？ の basis.by が ai・mixed の物、いま世界では の ai の文、AI の見方）の数字・日付の一覧
//    （資料で確かめていない物。aiNumbers）
// 3. 写しの疑い（辞典の控えと 25字以上同じ字の並び。copySuspects。中身は辞典の塊 W5d で足す。辞典の控えが無い間は何もしない）
// - そろえる形: NFKC（全角と半角）・数字の間の桁の区切り（, ，）を除く・「万」「億」「兆」と数字の組み合わせを値にする（3万2,000 = 32000・
//   1.5億 = 150000000）・和暦（令和・平成・昭和。元年も）を西暦に・時刻（10時30分・10:30）
// - 日付は、年月日・年月・年・月日の形で比べる。下書きが年月日で、控えに月日しか無い時は、月日が合えば見当たる事にする（発表の本文は
//   年を書かない事が多いため。年まで確かめるのは照合の係）
// - 1桁の数（単位の倍の語（万など）も小数も無い物）は、すぐ後が「割」「%」「倍」の時だけ見る（「3つの点」のような文の数で、確かめる所が
//   ふくれないように。2段目も同じ）
// - 一言で・つながる言葉の一行・読みは見ない（段階3の用語の説明と同じく、辞書の文の扱い）
// 純粋な関数だけ（コネクタの vault/tools/drafts.ts が控えの本文を渡す）。
import type { WordDraftInput } from '../../../src/domain/input'

/** 確かめる所の1つ（欄の道と、下書きの中の文字のまま） */
export interface MissingNumber {
  path: string
  text: string
}

/** 1回に並べる確かめる所の上限（多い時は「ほか n か所」） */
export const MISSING_MAX = 40

const ERA_BASE: Readonly<Record<string, number>> = { 令和: 2018, 平成: 1988, 昭和: 1925 }
const UNIT: Readonly<Record<string, number>> = { 兆: 1e12, 億: 1e8, 万: 1e4 }

/**
 * 数字の間の桁の区切りを除き、NFKC にそろえる（1字ずつそろえ、そろえた文の位置 → 元の文の位置を持つ。確かめる所に元の文字を出すため）
 */
function normalize(text: string): { s: string; at: number[] } {
  const chars = Array.from(text)
  let s = ''
  const at: number[] = []
  let pos = 0
  chars.forEach((c, i) => {
    const n = c.normalize('NFKC')
    const prev = i > 0 ? chars[i - 1].normalize('NFKC') : ''
    const next = i + 1 < chars.length ? chars[i + 1].normalize('NFKC') : ''
    if ((n === ',' || c === '，') && /\d$/.test(prev) && /^\d/.test(next)) {
      pos += c.length
      return
    }
    for (let k = 0; k < n.length; k++) at.push(pos)
    s += n
    pos += c.length
  })
  at.push(pos)
  return { s, at }
}

const yearOf = (era: string | undefined, y: string): number => (era ? ERA_BASE[era] + (y === '元' ? 1 : Number(y)) : Number(y))

interface Found {
  /** 下書きの中の文字（そろえた形） */
  text: string
  /** 控えの側で探す鍵（どれか1つが当たれば見当たる） */
  need: string[]
  /** 控えの側に置く鍵 */
  keys: string[]
}

// 日付・時刻（長い形から先に当てる。当てた所は空白にしてから数を探す）
const DATE_PATTERNS: readonly { re: RegExp; make: (m: RegExpExecArray) => { need: string[]; keys: string[] } }[] = [
  {
    // 令和8年11月19日・2026年11月19日
    re: /(令和|平成|昭和)?(元|\d{1,4})年(\d{1,2})月(\d{1,2})日/g,
    make: (m) => {
      const y = yearOf(m[1], m[2])
      const md = `md:${Number(m[3])}-${Number(m[4])}`
      return {
        need: [`d:${y}-${md.slice(3)}`, md],
        keys: [`d:${y}-${md.slice(3)}`, md, `ym:${y}-${Number(m[3])}`, `y:${y}`, `mon:${Number(m[3])}`, `day:${Number(m[4])}`],
      }
    },
  },
  {
    // 2026/11/19・2026-11-19・2026.11.19（経緯の日付の形も）
    re: /(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})(?!\d)/g,
    make: (m) => {
      const md = `md:${Number(m[2])}-${Number(m[3])}`
      const full = `d:${Number(m[1])}-${md.slice(3)}`
      return {
        need: [full, md],
        keys: [full, md, `ym:${Number(m[1])}-${Number(m[2])}`, `y:${Number(m[1])}`, `mon:${Number(m[2])}`, `day:${Number(m[3])}`],
      }
    },
  },
  {
    // 令和8年11月・2026年11月
    re: /(令和|平成|昭和)?(元|\d{1,4})年(\d{1,2})月(?!\d)/g,
    make: (m) => {
      const y = yearOf(m[1], m[2])
      return { need: [`ym:${y}-${Number(m[3])}`], keys: [`ym:${y}-${Number(m[3])}`, `y:${y}`, `mon:${Number(m[3])}`] }
    },
  },
  {
    // 2026-11（経緯の日付の形）
    re: /(?<!\d)(\d{4})-(\d{1,2})(?![\d\-])/g,
    make: (m) => ({
      need: [`ym:${Number(m[1])}-${Number(m[2])}`],
      keys: [`ym:${Number(m[1])}-${Number(m[2])}`, `y:${Number(m[1])}`],
    }),
  },
  {
    // 11月19日
    re: /(?<!\d)(\d{1,2})月(\d{1,2})日/g,
    make: (m) => {
      const md = `md:${Number(m[1])}-${Number(m[2])}`
      return { need: [md], keys: [md, `mon:${Number(m[1])}`, `day:${Number(m[2])}`] }
    },
  },
  {
    // 15日（月の無い日）
    re: /(?<![\d月])(\d{1,2})日/g,
    make: (m) => ({ need: [`day:${Number(m[1])}`], keys: [`day:${Number(m[1])}`] }),
  },
  {
    // 3月（年・日の無い月）
    re: /(?<!\d)(\d{1,2})月(?![\d日])/g,
    make: (m) => ({ need: [`mon:${Number(m[1])}`], keys: [`mon:${Number(m[1])}`] }),
  },
  {
    // 令和8年・2026年（年度も）
    re: /(令和|平成|昭和)(元|\d{1,2})年/g,
    make: (m) => {
      const y = `y:${yearOf(m[1], m[2])}`
      return { need: [y], keys: [y] }
    },
  },
  {
    re: /(?<!\d)(\d{4})年/g,
    make: (m) => ({ need: [`y:${Number(m[1])}`], keys: [`y:${Number(m[1])}`] }),
  },
  {
    // 10時30分・10:30
    re: /(?<!\d)(\d{1,2})(?:時(\d{1,2})分|:(\d{2})(?!\d))/g,
    make: (m) => {
      const t = `t:${Number(m[1])}:${Number(m[2] ?? m[3])}`
      return { need: [t], keys: [t] }
    },
  },
]

/** 数（「万」「億」「兆」の組み合わせを値に。3万2000 → 32000） */
const NUMBER_RE = /\d+(?:\.\d+)?(?:[兆億万]\d*(?:\.\d+)?)*[兆億万]?/g

function valueOf(s: string): { value: number; scaled: boolean } {
  let total = 0
  let scaled = false
  for (const part of s.matchAll(/(\d+(?:\.\d+)?)?([兆億万])?/g)) {
    if (!part[0]) continue
    const n = part[1] ? Number(part[1]) : 1
    if (part[2]) {
      total += n * UNIT[part[2]]
      scaled = true
    } else total += n
  }
  return { value: Math.round(total * 1e6) / 1e6, scaled }
}

/** 文の中の日付・時刻・数（そろえた形の鍵つき。text は元の文の文字のまま） */
export function numberTokens(text: string): Found[] {
  const norm = normalize(text)
  let s = norm.s
  const raw = (start: number, end: number) => text.slice(norm.at[start], norm.at[end])
  const out: { found: Found; at: number }[] = []
  for (const p of DATE_PATTERNS) {
    s = s.replace(p.re, (...args) => {
      const m = args.slice(0, -2) as unknown as RegExpExecArray
      const offset = args[args.length - 2] as number
      const hit = args[0] as string
      const { need, keys } = p.make(m)
      out.push({ found: { text: raw(offset, offset + hit.length), need, keys }, at: offset })
      return ' '.repeat(hit.length)
    })
  }
  for (const m of s.matchAll(NUMBER_RE)) {
    const hit = m[0]
    const start = m.index ?? 0
    const { value, scaled } = valueOf(hit)
    const key = `n:${value}`
    const next = s.slice(start + hit.length, start + hit.length + 1)
    const small = !scaled && !hit.includes('.') && value < 10 && !/[割%倍]/.test(next)
    out.push({ found: { text: raw(start, start + hit.length), need: small ? [] : [key], keys: [key] }, at: start })
  }
  return out.sort((a, b) => a.at - b.at).map((x) => x.found)
}

/** 控えの本文の鍵（日付・時刻・数） */
export function haystackKeys(texts: readonly string[]): Set<string> {
  const keys = new Set<string>()
  for (const t of texts) for (const f of numberTokens(t)) for (const k of f.keys) keys.add(k)
  return keys
}

/** 文の欄（欄の道と文。文字で空でない物だけ） */
type Field = { path: string; text: string }

const put = (out: Field[], path: string, v: unknown) => {
  if (typeof v === 'string' && v.trim()) out.push({ path, text: v })
}

/** 出典つきの文（いま世界では の checked の文。欄の道・文・refs） */
export function checkedSentences(input: WordDraftInput): (Field & { refs: string[] })[] {
  const out: (Field & { refs: string[] })[] = []
  ;(Array.isArray(input.now) ? input.now : []).forEach((p, i) => {
    if (!p || typeof p !== 'object' || p.t !== 'checked' || typeof p.text !== 'string' || !p.text.trim()) return
    out.push({
      path: `now.${i}.text`,
      text: p.text,
      refs: Array.isArray(p.refs) ? p.refs.filter((r): r is string => typeof r === 'string') : [],
    })
  })
  return out
}

/** AI の知識で書いた欄（どういうもの？・なぜ大事？ の by が ai・mixed、いま世界では の ai の文、AI の見方の文） */
export function aiFields(input: WordDraftInput): Field[] {
  const out: Field[] = []
  const byOf = (k: 'what' | 'why') => {
    const b = input.basis as unknown
    const m = b && typeof b === 'object' ? (b as Record<string, unknown>)[k] : undefined
    return m && typeof m === 'object' ? (m as { by?: unknown }).by : undefined
  }
  for (const k of ['what', 'why'] as const) if (byOf(k) === 'ai' || byOf(k) === 'mixed') put(out, k, input[k])
  ;(Array.isArray(input.now) ? input.now : []).forEach((p, i) => {
    if (p && typeof p === 'object' && p.t === 'ai') put(out, `now.${i}.text`, p.text)
  })
  const v = input.view
  if (v && typeof v === 'object') {
    ;(Array.isArray(v.stances) ? v.stances : []).forEach((s, i) => {
      put(out, `view.stances.${i}.name`, s?.name)
      put(out, `view.stances.${i}.text`, s?.text)
    })
    put(out, 'view.split', v.split)
    ;(Array.isArray(v.paths) ? v.paths : []).forEach((p, i) => {
      put(out, `view.paths.${i}.gain`, p?.gain)
      put(out, `view.paths.${i}.cost`, p?.cost)
    })
    put(out, 'view.note', v.note)
  }
  return out
}

/** 欄の数字・日付（見る物だけ。同じ欄の同じ文字は1つ）。keep が false の物は並べない */
function tokensOf(f: Field, keep: (t: Found) => boolean): MissingNumber[] {
  const seen = new Set<string>()
  const out: MissingNumber[] = []
  for (const t of numberTokens(f.text)) {
    if (!t.need.length || seen.has(t.text) || !keep(t)) continue
    seen.add(t.text)
    out.push({ path: f.path, text: t.text })
  }
  return out
}

/**
 * 1段目: 出典つきの文の数字と日付のうち、その文の refs の控え（題と本文。textsOf が ref から引く）に見当たらない物（欄の道ごと・同じ欄の
 * 同じ文字は1つ）。並びは文の順
 */
export function missingNumbers(input: WordDraftInput, textsOf: (ref: string) => readonly string[]): MissingNumber[] {
  return checkedSentences(input).flatMap((f) => {
    const hay = haystackKeys(f.refs.flatMap((r) => textsOf(r)))
    return tokensOf(f, (t) => !t.need.some((k) => hay.has(k)))
  })
}

/** 2段目: AI の知識で書いた欄の数字と日付の一覧（資料で確かめていない物。欄の順・文の順） */
export function aiNumbers(input: WordDraftInput): MissingNumber[] {
  return aiFields(input).flatMap((f) => tokensOf(f, () => true))
}

/** 写しの疑いの1つ（欄の道と、辞典の控えと同じ字の並び） */
export interface CopySuspect {
  path: string
  text: string
}

/**
 * 3段目: 写しの疑い（作り直しの設計の 4.4 の copy）。入口だけで、中身（どういうもの？・なぜ大事？・いま世界では の文と辞典の控えの文で、
 * 「」の中と辞書の語の表記を除いてから、同じ字の並びが 25字以上続く所を探す）は辞典の塊（W5d）で足す。辞典の控えが無い間は何もしない
 */
export function copySuspects(_input: WordDraftInput, wikiTexts: readonly string[]): CopySuspect[] {
  if (!wikiTexts.length) return []
  return []
}
