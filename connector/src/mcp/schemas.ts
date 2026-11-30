// ツールの入力の形（zod）。実行時は使わず、scripts/gen-schemas.mjs が JSON Schema（{ io: 'input' }）にして
// schemas.gen.ts に書き出す（Workers で zod から作り直すと CPU を使うため。ajv は eval を使うので Workers では動かない。NS と同じ）。
// test/unit/schemas.test.ts が一致を確かめる。道具は16（作り直しの設計の 4.1。記事を探す道具は作らない）。
// - 入力の欄の説明（description）: 上限（src/domain/limits.ts の RECORD_LIMITS から作る）・決まった値・null の意味・指し方。書き方の決まりは
//   入れない（全部の係が読み込むツールの定義を重くしない。決まりの文は topic_get_guide。段階3の設計の 1.4）
// - 形（型・決まった値・並びの数・回の id などの短い欄）は MCP の層で断る（Vault を呼ばない）。言葉の文の字数は、コネクタが組み立てる時に
//   欄の道つきの日本語で断る（src/domain/validate.ts の checkWord）ので、ここでは maxLength を付けず説明に上限を書く
// - 言葉の下書きの入力（topic_save_draft の word）は src/domain/input.ts の WordDraftInput の写し、照合の直す所（patches）は DraftPatch の写し。
//   型が同じかを下の InputMatches・PatchMatches で確かめる（違えば型チェックで落ちる）。入力の欄は strictObject（知らない欄を断る。段階3の
//   話題の欄・コネクタが作る欄（articles・trigger の記録・sources・interest・aiAsOf）を書く係が送れないように）
// - 段階3の話題の形（見出し・要約・結論・当事者・経緯・用語・強調）は消した。道具の名前は topic_add_words・topic_find_words（作り直しの設計の
//   1.5 の 5）。数は WORD_NORMS・RECORD_LIMITS.word（作り直しの設計の 2.3・4.5）
import * as z from 'zod'
import { BACKING_MAX, PATCH_WHY_VALUES, PATCHES_MAX, type DraftPatch, type WordDraftInput } from '../../../src/domain/input'
import { RECORD_LIMITS } from '../../../src/domain/limits'
import {
  FIELD_VALUES,
  LEAN_VALUES,
  BASIS_VALUES,
  REASON_KIND_VALUES,
  SLOT_VALUES,
  STAPLE_VIA_VALUES,
  WORD_KIND_VALUES,
  WORD_SUBJECT_VALUES,
} from '../../../src/domain/types'

const L = RECORD_LIMITS
const W = RECORD_LIMITS.word
const TP = RECORD_LIMITS.termPack

/** 回の種類・probe（vault/runs.ts の RUN_KINDS・PROBE_KINDS と同じ並び。test/unit/schemas.test.ts で確かめる） */
export const RUN_KIND_ENUM = ['edition', 'trial', 'correction'] as const
export const PROBE_ENUM = ['sources', 'hosts', 'terms'] as const
/** 決まりの文の係（topic_get_guide） */
export const GUIDE_ROLES = ['select', 'write', 'verify', 'correct'] as const
/** 候補の一覧の段（topic_list_candidates。作り直しの設計の 4.1） */
export const CANDIDATE_SECTIONS = ['signals', 'notices', 'deepen'] as const

/** 1回に引ける語の数（vault/tools/read.ts の LOOKUP_MAX_WORDS と同じ） */
export const LOOKUP_WORDS_MAX = 40
/** 1回に足せる言葉の数（作り直しの設計の 4.5。段階3の ADD_TOPICS_MAX） */
export const ADD_WORDS_MAX = 5
/** 資料を1回に読む字数（段階3の設計の 1.6。既定 6,000） */
export const READ_CHARS = { min: 1_500, max: 6_000 } as const
/** AI の知識の時点の形（'YYYY-MM'。topic_begin_run の aiAsOf） */
export const AI_AS_OF_RE = /^\d{4}-(?:0[1-9]|1[0-2])$/

const runId = z.string().min(1).max(L.base.runId).describe('topic_begin_run が返した回の id（r202611191016-ab12 の形）')
const model = z.string().min(1).max(L.base.model).describe(`使っているモデルの名前（${L.base.model}字まで。記録の model に入る）`)
const cursor = z.string().min(1).max(40).describe('前の答えの最後にある「続きがあります（cursor: …）」の値をそのまま渡す')
const draftId = z
  .string()
  .min(1)
  .max(20)
  .describe('下書きの id（d:01 の形。topic_save_draft の答え・topic_list_drafts で分かる）')
const wordRef = z.string().min(1).max(60).describe('言葉の指し方（p:＋8字の短い id か、言葉の id そのもの）')

const chars = (max: number, what: string) => z.string().describe(`${what}（${max.toLocaleString('ja-JP')}字まで）`)
const orNull = (max: number, what: string, none: string) =>
  z
    .string()
    .nullable()
    .describe(`${what}（${max.toLocaleString('ja-JP')}字まで。null = ${none}）`)
const ym = (none: string) => z.string().nullable().describe(`説明の時点（YYYY-MM。null = ${none}）`)
const termIdField = z.string().min(1).max(20).describe('辞書の語の id（t＋12字。topic_lookup_terms で引いた物）')
const refList = (what: string, max: number = BACKING_MAX) =>
  z
    .array(z.string().min(1).max(W.url))
    .max(max)
    .describe(
      `${what}（この回に読んだ資料の控えの ref。候補の c0012 か、topic_read_article が読んだ資料の URL。backing にある物だけ）`,
    )

const valuesText = (values: readonly string[]) => values.join('・')

// ---------- 言葉の下書きの入力（src/domain/input.ts の WordDraftInput） ----------

const newWordTerm = z.strictObject({
  key: chars(TP.key, '照らすための形（国などで中身の違う語は括弧の添え字を付ける。例「〇〇（日本）」）'),
  term: chars(TP.term, '見出しの表記'),
  aliases: z
    .array(z.string())
    .max(TP.aliases)
    .describe(`別の言い方（略語・英字の言い方・言い換え。無ければ []。${TP.aliases}件まで・各 ${TP.alias}字まで）`),
  reading: chars(TP.reading, '読み（reading と同じ値）'),
  asOf: ym('時期で変わらない語（asOf と同じ値）'),
})

const wordTerm = z
  .union([
    z.strictObject({ termId: termIdField }),
    z.strictObject({ new: newWordTerm.describe('辞書に無い語（辞書の束はコネクタが版を足す時に書く）') }),
  ])
  .describe('見出しの語（辞書にある語は termId、辞書に無い語は new）')

const newRelatedTerm = z.strictObject({
  key: chars(TP.key, '照らすための形'),
  term: chars(W.relatedTerm, '表記'),
  aliases: z.array(z.string()).max(TP.aliases).describe(`別の言い方（無ければ []。${TP.aliases}件まで・各 ${TP.alias}字まで）`),
  line: chars(W.relatedLine, '一行の説明'),
})

const related = z.union([
  z.strictObject({ termId: termIdField, line: chars(W.relatedLine, '一行の説明') }),
  z.strictObject({ new: newRelatedTerm.describe('辞書に無いつながる言葉') }),
])

const nowPart = z.union([
  z.strictObject({
    t: z.literal('checked').describe('出典つきの文（この回に読んだ資料で確かめた事だけ）'),
    text: chars(W.nowText, '文'),
    refs: refList('確かめた控え（1つ以上）'),
  }),
  z.strictObject({ t: z.literal('ai').describe('AI の知識の文（前置きはアプリが付ける）'), text: chars(W.nowText, '文') }),
  z.strictObject({ t: z.literal('point').describe('決まった文「いまの動きは下の記事で確かめてください。」') }),
])

const stance = z.strictObject({
  name: chars(W.stanceName, '立場の名前（考えの中身の名前）'),
  lean: z.enum(LEAN_VALUES).describe('向き（change 今を変える側・keep 今を保つ側・other どちらでもない。並べ替えはコネクタ）'),
  text: chars(W.stanceText, 'いちばん強い形の言い分'),
  refs: refList('持ち主や言い分の中の事実を確かめた控え（無ければ []）'),
})

const viewPath = z.strictObject({
  stance: z
    .number()
    .int()
    .min(0)
    .max(W.stances - 1)
    .describe('stances の添え字（この入力の並びの番号）'),
  gain: chars(W.pathText, 'その向きへ進むと得る物'),
  cost: chars(W.pathText, 'その向きへ進むと失う物'),
})

const view = z
  .strictObject({
    stances: z.array(stance).max(W.stances).describe(`立場（0 か 2〜${W.stances}つ。1つは断る）`),
    split: orNull(W.split, 'どこで分かれるか', '立場が無い'),
    paths: z.array(viewPath).max(W.stances).nullable().describe('立場ごとに1つの進む先（null = 立場が無い）'),
    note: orNull(W.note, '立場の分かれない言葉の見方', '立場がある'),
  })
  .describe(`AI の見方（合計 ${W.viewTotal}字まで。結びの文・利害の断りはアプリが付ける）`)

const basisMark = (what: string) =>
  z
    .strictObject({
      by: z.enum(BASIS_VALUES).describe('書いた元（sources 資料で確かめた・ai AI の知識・mixed 一部を資料で確かめた）'),
      refs: refList('確かめた控え（sources・mixed は1つ以上、ai は []）'),
    })
    .describe(`${what}を書いた元`)

const trigger = z
  .union([
    z.string().min(1).max(20).describe('いま話題: 候補の c0012（急上昇の語か発表）'),
    z.strictObject({
      staple: z
        .enum(STAPLE_VIA_VALUES)
        .describe('定番の種類（deepen 前の言葉のつながる言葉から・field 分野の巡り・basic その日の発表に出る基本の言葉）'),
      from: termIdField.nullable().describe('deepen の元の語の termId（ほかは null）'),
    }),
  ])
  .describe('拾ったきっかけ（記録のきっかけ・記事への道しるべはコネクタが控えから作る）')

export const wordDraftInput = z
  .strictObject({
    rank: z.number().int().min(W.rankMin).max(W.rankMax).describe(`版の中の順位（${W.rankMin}〜${W.rankMax}）`),
    kind: z.enum(WORD_KIND_VALUES).describe('種類（trend いま話題・staple 定番。きっかけの種類に合わせる）'),
    subject: z.enum(WORD_SUBJECT_VALUES).describe('term 言葉・person 人（グループ・チーム・芸名も person）'),
    field: z.enum(FIELD_VALUES).describe(`分野（${valuesText(FIELD_VALUES)}）`),
    word: wordTerm,
    reading: chars(W.reading, '読み（ひらがな。英字の語はカタカナ）'),
    asOf: ym('時期で変わらない語'),
    oneLine: chars(W.oneLine, '一言で'),
    what: chars(W.what, 'どういうもの？'),
    why: chars(W.why, 'なぜ大事？'),
    now: z
      .array(nowPart)
      .min(W.nowMin)
      .max(W.now)
      .describe(`いま世界では（${W.nowMin}〜${W.now}個・1つの文 ${W.nowText}字まで・合計 ${W.nowTotal}字まで。point は1つまで）`),
    view,
    related: z
      .array(related)
      .min(W.relatedMin)
      .max(W.related)
      .describe(`つながる言葉（${W.relatedMin}〜${W.related}語。語 ${W.relatedTerm}字・一行 ${W.relatedLine}字まで）`),
    trigger,
    backing: refList('裏付けに読んだ控え（0〜3。説明の裏付けの URL・題・日時はコネクタが控えから書く）'),
    basis: z
      .strictObject({ what: basisMark('どういうもの？'), why: basisMark('なぜ大事？') })
      .describe('AI の知識で書いた所の記録（いま世界では は文の種類から、AI の見方はいつも AI の知識）'),
    aiIsParty: z.boolean().describe('AI に関わる言葉か（利害の断りの印）'),
    searchExtra: orNull(W.searchQuery, '探す語に足す言葉（同じ表記で別の物が多い語だけ）', '見出しの語だけで探す'),
  })
  .describe('言葉の下書き（欄の名前は記録と同じ。AI の知識の時点は回から）')

// ---------- 照合の直す所（src/domain/input.ts の DraftPatch） ----------

const patchPath = z
  .string()
  .min(1)
  .max(80)
  .describe('入力の欄の道（. でつなぎ、並びは 0 から。例 oneLine・now.1.text・view.stances.0.text・related.2・basis.what.by）')
const why = z
  .enum(PATCH_WHY_VALUES)
  .describe(
    '直した訳（name 固有名・date 日付・number 数字・quote 引用・reason 理由・overstate 言い過ぎ・notInSource 資料に無い・rule 決まり・term 言葉・subject 主体・area 区域や対象・balance 立場の並べ方・verdict 評価や判定・knowledge AI の知識・pick 選び方・copy 写し・other）',
  )
export const draftPatch = z.union([
  z.strictObject({
    path: patchPath,
    find: z.string().min(1).describe('置き換える文の一部（その欄に1回だけ出る文）'),
    to: z.string().describe('置き換えた後の文'),
    why,
  }),
  z.strictObject({
    path: patchPath,
    set: z
      .unknown()
      .describe(
        "決まった値・null・文にする（例 basis.what.by・subject・field・now.2 を { t: 'point' } に・now.2.t を ai に・searchExtra を null に。丸ごと替えられる並びは refs・backing・別名だけ）",
      ),
    why,
  }),
  z.strictObject({
    path: patchPath,
    remove: z.literal(true).describe('並びの要素を消す（now.2・related.4・backing.1・view.stances.2 など）'),
    why,
  }),
])

// ---------- 道具ごとの入力 ----------

export const SCHEMAS = {
  topic_status: z.object({
    runId: runId
      .optional()
      .describe('版の回・試しの回の id（渡すと、その回の候補集めが終わったかと信号・発表の数。試しの回は probe の表も）'),
  }),
  topic_get_guide: z.object({
    role: z.enum(GUIDE_ROLES).describe('係（select 選ぶ・write 書く・verify 照合・correct 訂正）'),
  }),
  topic_list_candidates: z.object({
    runId,
    section: z
      .enum(CANDIDATE_SECTIONS)
      .optional()
      .describe('見る段（signals 急上昇の語・notices 府省と Global Voices の発表・deepen 掘り下げの候補）'),
    cursor: cursor.optional(),
  }),
  topic_read_article: z.object({
    runId,
    ref: z.string().min(1).max(W.url).describe('読む資料（候補の c0012 か、許した出どころの https:// の URL。前の版の出典など）'),
    maxChars: z
      .number()
      .int()
      .min(READ_CHARS.min)
      .max(READ_CHARS.max)
      .default(READ_CHARS.max)
      .describe(
        `1回に返す本文の字数（${READ_CHARS.min.toLocaleString('ja-JP')}〜${READ_CHARS.max.toLocaleString('ja-JP')}。既定 ${READ_CHARS.max.toLocaleString('ja-JP')}）`,
      ),
    cursor: cursor.optional(),
  }),
  topic_list_recent: z.object({}),
  topic_lookup_terms: z.object({
    words: z
      .array(z.string().min(1).max(W.word))
      .min(1)
      .max(LOOKUP_WORDS_MAX)
      .describe(`引く語（1〜${LOOKUP_WORDS_MAX}語。各 ${W.word}字まで）`),
    runId: runId.optional().describe('渡すと、同じ回のほかの下書きで足す語も返す'),
  }),
  topic_find_words: z.object({
    edition: z.string().min(1).max(20).optional().describe('版（e:2026-11-15-12 の形か版の id）'),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe('版の日付（YYYY-MM-DD。日本時間）'),
    slot: z.enum(SLOT_VALUES).optional().describe('版の枠（12 か 20）'),
    words: z.array(z.string().min(1).max(W.word)).min(1).max(5).optional().describe('見出しの語・一言で に含む語（5語まで）'),
  }),
  topic_list_drafts: z.object({ runId }),
  topic_get_draft: z.object({ runId, draft: draftId, cursor: cursor.optional() }),
  topic_begin_run: z.object({
    kind: z
      .enum(RUN_KIND_ENUM)
      .describe('回の種類（edition 版の回＝定期実行の依頼だけ・trial 試しの回＝クラウドに書かない・correction 訂正だけの回）'),
    model,
    aiAsOf: z
      .string()
      .regex(AI_AS_OF_RE)
      .optional()
      .describe(
        'AI の知識の時点（YYYY-MM。まとめ役の知識がいつまでの物か。回に1つで、この回の言葉の記録に入る。下書きを置く回（版の回・試しの回）は要る）',
      ),
    probe: z
      .enum(PROBE_ENUM)
      .optional()
      .describe('試しの回だけ（sources 出どころごとの数・hosts 今は取らない府省の robots.txt の番号・terms 規約のページ）'),
    skip: z.array(z.string().min(1).max(40)).max(20).optional().describe('試しの回だけ。probe から外す出どころの id'),
  }),
  topic_save_draft: z.object({
    runId,
    model,
    replace: draftId.optional().describe('照合の前の下書きを置き換える時、その下書きの id'),
    word: wordDraftInput,
  }),
  topic_check_draft: z.object({
    runId,
    draft: draftId,
    model,
    claims: z.number().int().min(0).max(W.checkClaims).describe(`照合した事柄の件数（0〜${W.checkClaims}）`),
    patches: z.array(draftPatch).max(PATCHES_MAX).describe(`直す所（${PATCHES_MAX}まで。全部当たるか、何も当てない）`),
    reject: z.string().min(1).max(200).optional().describe('元の資料で確かめられず版に入れない時の短い訳（200字まで）'),
  }),
  topic_add_words: z.object({
    runId,
    items: z
      .array(
        z.object({
          draft: draftId,
          rank: z.number().int().min(W.rankMin).max(W.rankMax).describe(`版の中の順位（${W.rankMin}〜${W.rankMax}）`),
        }),
      )
      .min(1)
      .max(ADD_WORDS_MAX)
      .describe(`足す照合済みの下書き（1〜${ADD_WORDS_MAX}件）`),
  }),
  topic_add_edition: z.object({
    runId,
    order: z
      .array(z.string().min(1).max(60))
      .min(L.edition.orderMin)
      .max(L.edition.order)
      .describe(
        `版の言葉の並び（${L.edition.orderMin}〜${L.edition.order}件。p:… か、足した下書きの d:…。見た信号の数・また話題に はコネクタが作る）`,
      ),
    tokens: z.number().int().min(0).optional().describe('使用量（分かる時だけ）'),
  }),
  topic_add_edition_fail: z.object({
    runId,
    reasonKind: z
      .enum(REASON_KIND_VALUES)
      .describe(
        '作れなかった訳の種類（quota 使用量の上限・outage 障害・timeout 時間切れ・no-sources 確かめの済んだ言葉が足りない・other）',
      ),
    reason: z.string().min(1).max(L.editionFail.reason).describe(`画面に出す短い訳（${L.editionFail.reason}字まで）`),
  }),
  topic_add_correction: z.object({
    runId,
    model,
    topic: wordRef,
    text: z
      .string()
      .min(1)
      .max(L.correction.text)
      .describe(`何がどう誤りで、正しくは何か（ふつうの文。${L.correction.text}字まで）`),
  }),
} as const

export type ToolName = keyof typeof SCHEMAS

/** 足すツールの結果（structuredContent）の形（vault/tools/common.ts の AddStructured と同じ） */
export const ADD_OUTPUT = z.object({
  created: z.array(z.object({ id: z.string(), label: z.string() })),
  skipped: z.array(z.object({ ref: z.string(), reason: z.string() })),
})

// ---------- 型の確かめ（zod の入力の形が domain の型と同じか） ----------

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type Assert<T extends true> = T

/** 言葉の下書きの入力の形が WordDraftInput と同じ（型チェックで確かめる） */
export type InputMatches = Assert<Same<z.input<typeof wordDraftInput>, WordDraftInput>>
/** 照合の直す所の形が DraftPatch と同じ */
export type PatchMatches = Assert<Same<z.input<typeof draftPatch>, DraftPatch>>
