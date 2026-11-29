// 照合の直す所を言葉の下書きの入力に当てる（段階3の設計の 1.5 の「照合の直す所の形」・作り直しの設計の 4.4）。照合の係は全文を書き直さず、
// 直す所（src/domain/input.ts の DraftPatch）だけを返し、コネクタがここで入力（組み立ての前）に当ててから組み立て直す（src/domain/assemble.ts）。
// - 全部当たらなければ何も当てない（1つでも当たらない・形が違う物があれば、入力はそのままで、訳を返す）
// - 直してよい欄は、言葉の欄の道の決まった形だけ（PATCH_PATHS）。見出しの語の指し方（word.termId・word.new.key）・順位・種類（kind は
//   きっかけで決まる）・拾ったきっかけ（trigger）は替えない（選ぶ係の決めた事。外す時は reject）
// - find は、その欄の文に1回だけ出る物（0回・2回以上は断る）
// - 並びの番号は、当てる前の入力の番号（消す物は最後にまとめて消すので、前の要素を消しても後ろの番号はずれない）。消す要素を直す物は断る。
//   要素を消す並び（とその親）を、同じ回に set で丸ごと替える物も断る（消す番号は当てる前の並びの番号なので、替えた後の並びに当たらない）
// - いま世界では の文の種類（now.n.t）は 'ai'（checked → ai。資料で確かめられなかった）と 'point' にだけできる。'checked' にする道は無い
//   （ai の文に refs の欄が無く、無い欄は足さないので、組み立てで必ず断られる）。文の無い所（point）は 'ai' にできない
// - つながる言葉の一行（related.n.line）は、辞書に無い語（new）の時は related.n.new.line を直す
// - 立場（view.stances.n）を消すと、その立場の進む先（paths）も消し、ほかの進む先の stance の番号を詰める（paths の stance は当てる前の
//   入力の番号で書く）
// - 裏付け（backing.n）を消すと、その控えを指す refs（now.n.refs・view.stances.n.refs・basis.*.refs）も外す（refs は控えの ref の文字なので）
// fixed = 中身を変えた直す所の数。why は直した訳の種類ごとの数（回の中で数え、版の答えと報告に出す）。誤りの文は欄の道と数だけで、
// 欄の値・find の文を引かない（作り直しの設計の 1.5 の 18。誤りの文に値を出さない）。
// 段階2までの強調の入れ替え（emphasis）・確かめられなかった点を足す（add）・用語の説明を新しくする（revise）は、言葉の形に欄が無いので消した
import { PATCH_WHY_VALUES, PATCHES_MAX, type DraftPatch, type PatchWhy, type WordDraftInput } from './input'
import { BASIS_VALUES, FIELD_VALUES, LEAN_VALUES, WORD_SUBJECT_VALUES } from './types'
import type { Problem } from './validate'

export interface PatchResult {
  /** 全部当たったか（false の時、input は当てる前のまま） */
  ok: boolean
  input: WordDraftInput
  errors: Problem[]
  /** 中身を変えた直す所の数 */
  fixed: number
  /** 直した訳の種類ごとの数 */
  why: Partial<Record<PatchWhy, number>>
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

const N = '(?:0|[1-9][0-9]*)'
const re = (s: string) => new RegExp(`^${s.replaceAll('N', N)}$`)

/** find/to と、文を丸ごと入れ替える set で直せる文の欄 */
const TEXT_PATHS = [
  re('(?:oneLine|what|why|reading|searchExtra)'),
  re('now\\.N\\.text'),
  re('view\\.(?:split|note)'),
  re('view\\.stances\\.N\\.(?:name|text)'),
  re('view\\.paths\\.N\\.(?:gain|cost)'),
  re('related\\.N\\.(?:line|new\\.term|new\\.line)'),
  re('word\\.new\\.(?:term|reading)'),
]

/** set で決まった値にする欄（入れてよい値の並び） */
const VALUE_PATHS: [RegExp, readonly string[]][] = [
  [re('subject'), WORD_SUBJECT_VALUES],
  [re('field'), FIELD_VALUES],
  [re('basis\\.(?:what|why)\\.by'), BASIS_VALUES],
  // checked にはできない（refs の欄を足せないので）。point にするのは now.n に { t: 'point' } を set する形でもよい
  [re('now\\.N\\.t'), ['ai', 'point']],
  [re('view\\.stances\\.N\\.lean'), LEAN_VALUES],
]

/** set で null にもできる欄（文か null） */
const NULLABLE_PATHS = [re('(?:asOf|searchExtra)'), re('view\\.(?:split|note)'), re('word\\.new\\.asOf')]

/** set で null だけにできる欄（立場が無くなった時の進む先） */
const NULL_ONLY_PATHS = [re('view\\.paths')]

/** set で真偽にする欄 */
const BOOL_PATHS = [re('aiIsParty')]

/** set で文字の並びを丸ごと替えられる欄（控えの ref の並びと、辞書に無い語の別名） */
const STRING_LIST_PATHS = [
  re('backing'),
  re('now\\.N\\.refs'),
  re('view\\.stances\\.N\\.refs'),
  re('basis\\.(?:what|why)\\.refs'),
  re('word\\.new\\.aliases'),
  re('related\\.N\\.new\\.aliases'),
]

/** set で { t: 'point' } にできる欄（いま世界では の文を決まった文に替える） */
const POINT_PATHS = [re('now\\.N')]

/** remove で消せる並びの要素 */
const REMOVE_PATHS = [
  re('now\\.N'),
  re('view\\.stances\\.N'),
  re('view\\.paths\\.N'),
  re('related\\.N'),
  re('backing\\.N'),
  re('now\\.N\\.refs\\.N'),
  re('view\\.stances\\.N\\.refs\\.N'),
  re('basis\\.(?:what|why)\\.refs\\.N'),
  re('word\\.new\\.aliases\\.N'),
  re('related\\.N\\.new\\.aliases\\.N'),
]

const matches = (list: readonly RegExp[], path: string) => list.some((r) => r.test(path))

/** 欄の文に、語句が何回出るか（重ならずに数える） */
function occurrences(text: string, find: string): number {
  let n = 0
  for (let at = text.indexOf(find); at >= 0; at = text.indexOf(find, at + find.length)) n += 1
  return n
}

/** 道を区切る（数は並びの番号） */
const segmentsOf = (path: string): (string | number)[] =>
  path.split('.').map((s) => (/^(0|[1-9][0-9]*)$/.test(s) ? Number(s) : s))

/** 道の親と最後の区切り（親が無い・形が違えば null） */
function locate(root: Obj, segs: readonly (string | number)[]): { parent: Obj | unknown[]; key: string | number } | null {
  let cur: unknown = root
  for (const s of segs.slice(0, -1)) {
    if (typeof s === 'number') {
      if (!Array.isArray(cur) || s >= cur.length) return null
      cur = cur[s]
    } else {
      if (!isObj(cur) || !(s in cur)) return null
      cur = cur[s]
    }
  }
  const key = segs[segs.length - 1]
  if (typeof key === 'number') return Array.isArray(cur) && key < cur.length ? { parent: cur, key } : null
  return isObj(cur) ? { parent: cur, key } : null
}

const getAt = (p: { parent: Obj | unknown[]; key: string | number }): unknown =>
  Array.isArray(p.parent) ? p.parent[p.key as number] : (p.parent as Obj)[p.key as string]

function setAt(p: { parent: Obj | unknown[]; key: string | number }, v: unknown): void {
  if (Array.isArray(p.parent)) p.parent[p.key as number] = v
  else (p.parent as Obj)[p.key as string] = v
}

/** set で入れる値が、その欄に入れてよい値か（だめなら訳の文） */
function setProblem(path: string, value: unknown, cur: unknown): string | null {
  for (const [r, values] of VALUE_PATHS)
    if (r.test(path))
      return typeof value === 'string' && values.includes(value) ? null : `${values.join('・')} のどれかにしてください`
  if (matches(NULL_ONLY_PATHS, path)) return value === null ? null : 'null だけにできます'
  if (matches(BOOL_PATHS, path)) return typeof value === 'boolean' ? null : 'true か false にしてください'
  if (matches(STRING_LIST_PATHS, path))
    return Array.isArray(value) && value.every((x) => typeof x === 'string') ? null : '文字の並びにしてください'
  if (matches(POINT_PATHS, path))
    return isObj(value) && value.t === 'point' && Object.keys(value).length === 1 ? null : "{ t: 'point' } だけにできます"
  if (matches(NULLABLE_PATHS, path)) return value === null || typeof value === 'string' ? null : '文か null にしてください'
  if (matches(TEXT_PATHS, path)) return typeof value === 'string' && typeof cur === 'string' ? null : '文の欄は文にしてください'
  return '直せる欄ではありません'
}

/** 照合の直す所を入力に当てる（入力は変えない。全部当たらなければ何も当てない） */
export function applyPatches(input: WordDraftInput, patches: readonly DraftPatch[]): PatchResult {
  const errors: Problem[] = []
  const draft = clone(input)
  const root = draft as unknown as Obj
  const removes = new Map<string, Set<number>>()
  const why: Partial<Record<PatchWhy, number>> = {}
  let fixed = 0
  const fail = (j: number, path: string, code: string, message: string) =>
    errors.push({ path: `patches.${j}`, code: `patch:${code}`, message: `直す所 ${j}（${path}）: ${message}` })

  if (patches.length > PATCHES_MAX)
    errors.push({ path: 'patches', code: 'patch:count', message: `直す所は1回に${PATCHES_MAX}までです（${patches.length}）` })

  /** 消す要素の中か（消す要素そのもの・その中の欄） */
  const insideRemoved = (segs: readonly (string | number)[]): boolean => {
    for (let k = 1; k < segs.length; k++) {
      const idx = segs[k]
      if (typeof idx === 'number' && removes.get(segs.slice(0, k).join('.'))?.has(idx)) return true
    }
    return false
  }

  /** つながる言葉の一行の道を、辞書に無い語の時は new の中の道にする */
  const relatedPath = (path: string): string => {
    const m = /^related\.(\d+)\.line$/.exec(path)
    if (!m) return path
    const el = draft.related[Number(m[1])] as Obj | undefined
    return isObj(el) && isObj(el.new) ? `related.${m[1]}.new.line` : path
  }

  const count = (w: PatchWhy) => {
    fixed += 1
    why[w] = (why[w] ?? 0) + 1
  }
  /** 直す所の欄の道と訳 */
  const head = (patch: DraftPatch, j: number): { p: Obj; path: string } | null => {
    const p = patch as unknown as Obj
    if (!isObj(p)) return (fail(j, '', 'kind', 'find/to・set・remove のどれかにしてください'), null)
    const path = typeof p.path === 'string' ? p.path.trim() : ''
    if (!path) return (fail(j, '', 'path', '欄の道がありません'), null)
    if (!(PATCH_WHY_VALUES as readonly string[]).includes(p.why as string))
      return (fail(j, path, 'why', `直した訳（why）は ${PATCH_WHY_VALUES.join('・')} のどれかにしてください`), null)
    return { p, path }
  }

  // 1回目: 消す物を先に集める（並びの番号は当てる前の入力の番号。消す要素を直す物・消す要素の中を消す物は、直す所の順に関わらず断る）
  const removed: { j: number; path: string; segs: (string | number)[] }[] = []
  patches.forEach((patch, j) => {
    if (!isObj(patch) || !('remove' in patch)) return
    const h = head(patch, j)
    if (!h) return
    const { p, path } = h
    if (p.remove !== true) return fail(j, path, 'value', 'remove は true にしてください')
    if (!matches(REMOVE_PATHS, path)) return fail(j, path, 'path', '消せる並びの要素ではありません')
    const segs = segmentsOf(path)
    const at = locate(root, segs)
    if (!at || !Array.isArray(at.parent)) return fail(j, path, 'path', '欄がありません')
    const listPath = segs.slice(0, -1).join('.')
    const idx = segs[segs.length - 1] as number
    const set = removes.get(listPath) ?? new Set<number>()
    if (set.has(idx)) return fail(j, path, 'conflict', '同じ要素を2回消しています')
    set.add(idx)
    removes.set(listPath, set)
    removed.push({ j, path, segs })
    count(p.why as PatchWhy)
  })
  for (const r of removed) if (insideRemoved(r.segs.slice(0, -1))) fail(r.j, r.path, 'conflict', '消す要素の中は消せません')

  // 2回目: ほかの直す所を、並びの順に当てる
  patches.forEach((patch, j) => {
    if (isObj(patch) && 'remove' in patch) return
    const h = head(patch, j)
    if (!h) return
    const { p } = h
    const path = relatedPath(h.path)
    const segs = segmentsOf(path)
    if (insideRemoved(segs)) return fail(j, h.path, 'conflict', '消す要素の中は直せません')
    if ('find' in p) {
      if (!matches(TEXT_PATHS, path)) return fail(j, h.path, 'path', 'find/to で直せる文の欄ではありません')
      const at = locate(root, segs)
      const cur = at ? getAt(at) : undefined
      if (!at || typeof cur !== 'string') return fail(j, h.path, 'path', '文の欄がありません')
      if (typeof p.find !== 'string' || !p.find) return fail(j, h.path, 'value', 'find が空です')
      if (typeof p.to !== 'string') return fail(j, h.path, 'value', 'to は文にしてください')
      const n = occurrences(cur, p.find)
      if (n !== 1)
        return fail(
          j,
          h.path,
          n === 0 ? 'not-found' : 'ambiguous',
          n === 0 ? 'find の語句が欄の文にありません' : `find の語句が欄の文に${n}回出ます（1回だけ出る長さにしてください）`,
        )
      setAt(
        at,
        cur.replace(p.find, () => p.to as string),
      )
    } else if ('set' in p) {
      const at = locate(root, segs)
      if (!at) return fail(j, h.path, 'path', '欄がありません')
      const cur = getAt(at)
      // 無い欄は足さない（入力の形にある欄だけ）
      if (!Array.isArray(at.parent) && !(at.key in at.parent)) return fail(j, h.path, 'path', '欄がありません')
      // 要素を消す並び・その親を丸ごと替えない（消す番号は当てる前の並びの番号）
      if ([...removes.keys()].some((l) => l === path || l.startsWith(`${path}.`)))
        return fail(j, h.path, 'conflict', '要素を消す並びは、同じ回に丸ごと替えられません')
      const problem = setProblem(path, p.set, cur)
      if (problem !== null) return fail(j, h.path, problem === '直せる欄ではありません' ? 'path' : 'value', problem)
      // 文の無い所（point）を ai にしても文が無い（文を足す道は無い）
      if (/^now\.\d+\.t$/.test(path) && p.set === 'ai' && !(isObj(at.parent) && typeof at.parent.text === 'string'))
        return fail(j, h.path, 'value', "文の無い所は 'ai' にできません")
      setAt(at, clone(p.set))
    } else return fail(j, h.path, 'kind', 'find/to・set・remove のどれかにしてください')
    count(p.why as PatchWhy)
  })

  if (errors.length) return { ok: false, input, errors, fixed: 0, why: {} }

  // 消す前に、消す控えの ref と、消す立場の番号を覚える（当てる前の入力の番号で書いてあるので）
  const removedBacking = new Set(
    [...(removes.get('backing') ?? [])].map((i) => input.backing[i]).filter((r): r is string => typeof r === 'string'),
  )
  const removedStances = removes.get('view.stances') ?? new Set<number>()

  // 消す物（後ろの番号から）
  for (const [listPath, set] of removes) {
    const at = locate(root, [...segmentsOf(listPath), 0])
    const list = at && Array.isArray(at.parent) ? at.parent : null
    if (!list) continue
    for (const idx of [...set].sort((a, b) => b - a)) list.splice(idx, 1)
  }

  // 消した立場の進む先を消し、残る進む先の stance を詰める
  if (removedStances.size && Array.isArray(draft.view?.paths)) {
    const shift = (s: number) => s - [...removedStances].filter((r) => r < s).length
    draft.view.paths = draft.view.paths
      .filter((x) => !(isObj(x) && typeof x.stance === 'number' && removedStances.has(x.stance)))
      .map((x) =>
        isObj(x) && typeof x.stance === 'number' ? { ...x, stance: shift(x.stance) } : x,
      ) as WordDraftInput['view']['paths']
  }

  // 消した控えを指す refs を外す
  if (removedBacking.size) {
    const keep = (refs: unknown) => (Array.isArray(refs) ? refs.filter((r) => !removedBacking.has(r as string)) : refs)
    for (const part of draft.now ?? []) if (isObj(part) && 'refs' in part) (part as Obj).refs = keep((part as Obj).refs)
    for (const s of draft.view?.stances ?? []) if (isObj(s)) s.refs = keep(s.refs) as string[]
    for (const k of ['what', 'why'] as const) {
      const m = draft.basis?.[k]
      if (isObj(m)) m.refs = keep(m.refs) as string[]
    }
  }
  return { ok: true, input: draft, errors: [], fixed, why }
}
