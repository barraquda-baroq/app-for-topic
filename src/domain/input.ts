// 言葉の下書きの入力の形と、照合の直す所の形（作り直しの設計の 2.2 の「書く係が書く欄」・4.4。docs/SPEC.md の 7.8 の「コネクタの足す順」の 3.）。
// 書く係は topic_save_draft でこの形を渡し、コネクタが資料の控え・候補の控え・辞書・回から記録（WordItem）を組み立てる（src/domain/assemble.ts の
// assembleWord）。照合の係は全文を書き直さず、直す所（DraftPatch）だけを topic_check_draft で返し、コネクタが入力に当てて組み立て直す
// （src/domain/patch.ts）。欄の名前は記録と同じ camelCase（16.6 の 14）。記録と違う所:
// - 見出しの語・つながる言葉は termId か、辞書に無い語（new）で指す（termId・別名・時点はコネクタが辞書から写す）
// - refs・backing・basis の refs は、この回に読んだ資料の控えの ref（m…）。コネクタが sources の添え字に替える
// - trigger は候補の控えの id（c…）か、定番の種類（deepen は元の語の termId が要る）。拾ったきっかけの記録はコネクタが控えから作る
// - aiIsParty は利害の断りの 'ai'（'maker' はコネクタの名前の照らし合わせ）。searchExtra は探す語に足す言葉
// - 記事への道しるべ・説明の裏付けの URL と題・前に届けた日・AI の知識の時点（aiAsOf。回に1つ）・id・版・回・model・作った時刻・照合の
//   件数は入力に無い。選んだ訳の文（段階2までの rankReason・pickReason）も無い（作り直しの設計の 1.5 の 7）
// connector の zod の入力の形が、この型に合うかを型で確かめる（connector/src/mcp/schemas.ts の InputMatches）。
import type { BasisBy, Field, Lean, StapleVia, WordKind, WordSubject } from './types'

/** 辞書に無い見出しの語（下書きの中で書く。辞書の説明は「一言で」。辞書の束はコネクタが版を足す時に書く） */
export interface NewWordTermInput {
  /** 照らすための形（国などで中身の違う語は括弧の添え字を付けてよい） */
  key: string
  term: string
  /** 別の言い方（略語・英字の言い方・言い換え。無ければ []） */
  aliases: string[]
  reading: string
  asOf: string | null
}

/** 辞書に無いつながる言葉（辞書の説明は一行） */
export interface NewRelatedTermInput {
  key: string
  term: string
  aliases: string[]
  line: string
}

/** 見出しの語の指し方（辞書にある語・辞書に無い語） */
export type WordTermInput = { termId: string } | { new: NewWordTermInput }

/** つながる言葉の指し方（辞書にある語と一行・辞書に無い語） */
export type RelatedInput = { termId: string; line: string } | { new: NewRelatedTermInput }

/** いま世界では の文の入力（refs は控えの ref。checked は1つ以上） */
export type NowPartInput = { t: 'checked'; text: string; refs: string[] } | { t: 'ai'; text: string } | { t: 'point' }

/** AI の見方の立場の入力（refs は持ち主や言い分の中の事実を確かめた控えの ref。無ければ []） */
export interface StanceInput {
  name: string
  lean: Lean
  text: string
  refs: string[]
}

/** AI の見方の入力（並べ替えはコネクタ。paths の stance は、この入力の stances の添え字） */
export interface WordViewInput {
  stances: StanceInput[]
  split: string | null
  paths: { stance: number; gain: string; cost: string }[] | null
  note: string | null
}

/** 欄を書いた元の入力（'sources'・'mixed' は refs が1つ以上。refs は控えの ref） */
export interface BasisMarkInput {
  by: BasisBy
  refs: string[]
}

/** 拾ったきっかけの入力: 候補の控えの id（c…）か、定番の種類（deepen は from に元の語の termId が要る。ほかは null） */
export type TriggerInput = string | { staple: StapleVia; from: string | null }

/** 裏付けに読んだ控えの ref の数の上限（記録の sources は、照合の係が読んだ1本を足して4本まで） */
export const BACKING_MAX = 3

/** 言葉の下書きの入力（topic_save_draft の word） */
export interface WordDraftInput {
  rank: number
  kind: WordKind
  subject: WordSubject
  field: Field
  word: WordTermInput
  reading: string
  asOf: string | null
  oneLine: string
  what: string
  why: string
  now: NowPartInput[]
  view: WordViewInput
  related: RelatedInput[]
  trigger: TriggerInput
  /** 裏付けに読んだ控えの ref（0〜3。BACKING_MAX） */
  backing: string[]
  basis: { what: BasisMarkInput; why: BasisMarkInput }
  /** AI に関わる言葉か（利害の断りの 'ai'） */
  aiIsParty: boolean
  /** 探す語に足す言葉（同じ表記で別の物が多い語だけ。例「法律」→「〇〇（法律）」で探す） */
  searchExtra: string | null
}

// ---------- 照合の直す所（段階3の設計の 1.5 の DraftPatch。言葉の版で why を足した） ----------

/** 直した訳の種類（回の中で数え、版の答えと報告に出す。言葉には件数だけ） */
export const PATCH_WHY_VALUES = [
  'name',
  'date',
  'number',
  'quote',
  'reason',
  'overstate',
  'notInSource',
  'rule',
  'term',
  /** 主体・誰の言い分か・決定の段階（発表の言い分を事実として書いた など） */
  'subject',
  /** 区域・対象 */
  'area',
  /** 立場の並べ方・いちばん強い形でない・分量の偏り・進む先の書き方が片寄る */
  'balance',
  /** どちらが正しいかを言った・事実の欄に評価の言葉や立場の分かれる見込みがある・確かめられた事を立場にした */
  'verdict',
  /** AI の知識の誤り・時点の誤り・印の付け忘れ・確かめていない党や団体を立場の持ち主にした・aiIsParty の付け忘れ */
  'knowledge',
  /** 選び方の決まりに外れる（外す物に当たる・人なのに subject が term・分野の付け方・難しさの目安から外れる） */
  'pick',
  /** 写し（辞典の控えと同じ文字の並びが続く） */
  'copy',
  'other',
] as const
export type PatchWhy = (typeof PATCH_WHY_VALUES)[number]

/**
 * 照合の直す所（path は入力の欄の道。'.' でつなぎ、並びは 0 から数える。例 'oneLine'・'now.1.text'・'view.stances.0.text'・'related.2'・
 * 'basis.what.by'）:
 * - find/to: 欄の文の一部を置き換える（find はその欄に1回だけ出る）
 * - set: 決まった値・null・形の決まった値にする（例 basis.what.by・now.2（{ t: 'point' } に）・subject・field）
 * - remove: 並びの要素を消す（now.2・related.4・backing.1・view.stances.2 など）
 * 段階2までの強調の入れ替え（emphasis）と確かめられなかった点を足す（add）は、言葉の形に欄が無いので消した
 */
export type DraftPatch =
  | { path: string; find: string; to: string; why: PatchWhy }
  | { path: string; set: unknown; why: PatchWhy }
  | { path: string; remove: true; why: PatchWhy }

/** 1回の照合で当てられる直す所の数（topic_check_draft の patches） */
export const PATCHES_MAX = 60
