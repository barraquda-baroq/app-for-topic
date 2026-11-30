// ツールの入力の JSON Schema（src/mcp/schemas.gen.ts）が、zod の定義（src/mcp/schemas.ts）を { io: 'input' } で
// 変換したものと同じか。npm run gen-schemas（GEN_SCHEMAS=1）の時は書き出す（NS の connector/test/unit/schemas.test.ts の形）。
// 入力の形の要点（作り直しの設計の 4.1・4.4）: 既定値のある欄は必須にならない・回の種類と probe の決まった値・AI の知識の時点（aiAsOf）・
// 言葉の下書きの入力の形（WordDraftInput の写し。知らない欄は断る）・照合の直す所の形（DraftPatch の写し。why の新しい値）・上限の数が
// RECORD_LIMITS と同じ・入力の欄の説明に上限と null の意味がある。型が domain と同じ事は schemas.ts の InputMatches・PatchMatches が
// 型チェックで確かめる（ここでは、その2つが型として在る事だけを見る）
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as z from 'zod'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { BACKING_MAX, PATCH_WHY_VALUES, PATCHES_MAX, type DraftPatch, type WordDraftInput } from '../../../src/domain/input'
import { RECORD_LIMITS } from '../../../src/domain/limits'
import { FIELD_VALUES, REASON_KIND_VALUES } from '../../../src/domain/types'
import {
  ADD_OUTPUT,
  ADD_WORDS_MAX,
  AI_AS_OF_RE,
  draftPatch,
  PROBE_ENUM,
  RUN_KIND_ENUM,
  SCHEMAS,
  wordDraftInput,
  type InputMatches,
  type PatchMatches,
} from '../../src/mcp/schemas'
import { TOOL_DEFS } from '../../src/mcp/tools'
import { PROBE_KINDS, RUN_KINDS } from '../../src/vault/runs'
import { LOOKUP_MAX_WORDS } from '../../src/vault/tools/read'

const here = path.dirname(fileURLToPath(import.meta.url))
const target = path.resolve(here, '../../src/mcp/schemas.gen.ts')

function jsonSchema(s: z.ZodType): Record<string, unknown> {
  const out = z.toJSONSchema(s, { io: 'input' }) as Record<string, unknown>
  delete out.$schema
  return out
}

export function renderSchemas(): string {
  const tools: Record<string, unknown> = {}
  for (const [name, s] of Object.entries(SCHEMAS as Record<string, z.ZodType>)) tools[name] = jsonSchema(s)
  const names = Object.keys(SCHEMAS)
  // ツールが無い時は never（空の合併の型は書けない）
  const union = names.length ? `\n${names.map((n) => `  | '${n}'`).join('\n')}` : ' never'
  return `// このファイルは npm --prefix connector run gen-schemas（scripts/gen-schemas.mjs）が src/mcp/schemas.ts から作る。手で直さない。
// zod の定義を JSON Schema（{ io: 'input' }）にしたもの。Workers の中で zod から作り直さないように、作った結果を置いておく。

export type ToolName =${union}

export const TOOL_SCHEMAS: Record<ToolName, Record<string, unknown>> = ${JSON.stringify(tools, null, 2)}

export const ADD_OUTPUT_SCHEMA: Record<string, unknown> = ${JSON.stringify(jsonSchema(ADD_OUTPUT), null, 2)}
`
}

describe('ツールの JSON Schema', () => {
  it('schemas.gen.ts は schemas.ts から作ったものと同じ（違えば npm --prefix connector run gen-schemas）', () => {
    const text = renderSchemas()
    if (process.env.GEN_SCHEMAS === '1') fs.writeFileSync(target, text)
    // Windows で改行が CRLF で取り出されていても同じとみなす（書き出すのはいつも LF）
    expect(fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n')).toBe(text)
  })

  it('すべてのツールに入力の形があり、入力の形はどれもツールの一覧にある（16。名前は言葉の版の物）', () => {
    for (const def of TOOL_DEFS) expect((SCHEMAS as Record<string, unknown>)[def.name], def.name).toBeTruthy()
    expect(Object.keys(SCHEMAS).sort()).toEqual(TOOL_DEFS.map((d) => d.name).sort())
    expect(Object.keys(SCHEMAS)).toHaveLength(16)
    expect(Object.keys(SCHEMAS)).toEqual(expect.arrayContaining(['topic_add_words', 'topic_find_words']))
    expect(Object.keys(SCHEMAS).filter((n) => /topic_(add|find)_topics/.test(n))).toEqual([])
  })

  type Prop = {
    type?: unknown
    maxLength?: number
    maxItems?: number
    minItems?: number
    minimum?: number
    maximum?: number
    default?: unknown
    enum?: unknown[]
    const?: unknown
    pattern?: string
    description?: string
    required?: string[]
    properties?: Record<string, Prop>
    additionalProperties?: boolean
    items?: Prop
    anyOf?: Prop[]
  }
  const schema = (name: keyof typeof SCHEMAS) => jsonSchema(SCHEMAS[name]) as Prop

  it('入力の形（io: input）: 既定値のある欄は必須にならない。回の種類・probe・作れなかった訳は決まった値', () => {
    const read = schema('topic_read_article')
    expect(read.required).toEqual(['runId', 'ref'])
    expect(read.properties!.maxChars).toMatchObject({ default: 6_000, minimum: 1_500, maximum: 6_000 })
    const begin = schema('topic_begin_run')
    expect(begin.required).toEqual(['kind', 'model'])
    expect(begin.properties!.kind.enum).toEqual([...RUN_KINDS])
    expect(begin.properties!.probe.enum).toEqual([...PROBE_KINDS])
    expect([...RUN_KIND_ENUM]).toEqual([...RUN_KINDS])
    expect([...PROBE_ENUM]).toEqual([...PROBE_KINDS])
    expect(begin.properties!.model.maxLength).toBe(RECORD_LIMITS.base.model)
    expect(schema('topic_add_edition_fail').properties!.reasonKind.enum).toEqual([...REASON_KIND_VALUES])
    expect(schema('topic_status').required).toBeUndefined()
    expect(schema('topic_list_recent').properties).toEqual({})
  })

  it("topic_begin_run の aiAsOf は 'YYYY-MM'（省ける。下書きを置く回で要る事は説明に書く）", () => {
    const p = schema('topic_begin_run').properties!.aiAsOf
    expect(p.type).toBe('string')
    expect(p.pattern).toBe(AI_AS_OF_RE.source)
    expect(p.description).toContain('YYYY-MM')
    expect(p.description).toContain('下書きを置く回')
    for (const ok of ['2026-05', '1999-12', '2030-01']) expect(AI_AS_OF_RE.test(ok), ok).toBe(true)
    for (const ng of ['2026-5', '2026-13', '2026-00', '202605', '2026-05-01', ' 2026-05'])
      expect(AI_AS_OF_RE.test(ng), ng).toBe(false)
  })

  it('版の道具: topic_add_edition は見た信号の数・選ばなかった候補を受け取らない（コネクタが作る）。足す数は ADD_WORDS_MAX', () => {
    const L = RECORD_LIMITS
    const ed = schema('topic_add_edition')
    expect(ed.required).toEqual(['runId', 'order'])
    expect(Object.keys(ed.properties!).sort()).toEqual(['order', 'runId', 'tokens'])
    expect(ed.properties!.order).toMatchObject({ minItems: L.edition.orderMin, maxItems: L.edition.order })
    expect(schema('topic_add_words').properties!.items).toMatchObject({ minItems: 1, maxItems: ADD_WORDS_MAX })
    expect(ADD_WORDS_MAX).toBe(5)
    expect(schema('topic_lookup_terms').properties!.words.maxItems).toBe(LOOKUP_MAX_WORDS)
    expect(schema('topic_check_draft').properties!.patches.maxItems).toBe(PATCHES_MAX)
    expect(schema('topic_add_correction').properties!.text.maxLength).toBe(L.correction.text)
    expect(schema('topic_list_candidates').properties!.section.enum).toEqual(['signals', 'notices', 'deepen'])
  })

  it('言葉の下書きの入力: WordDraftInput の欄だけ（知らない欄は断る）。段階3の話題の欄・コネクタが作る欄は無い', () => {
    const save = schema('topic_save_draft')
    expect(save.required).toEqual(['runId', 'model', 'word'])
    const w = save.properties!.word
    expect(w.additionalProperties).toBe(false)
    expect(w.required).toEqual([
      'rank',
      'kind',
      'subject',
      'field',
      'word',
      'reading',
      'asOf',
      'oneLine',
      'what',
      'why',
      'now',
      'view',
      'related',
      'trigger',
      'backing',
      'basis',
      'aiIsParty',
      'searchExtra',
    ])
    for (const gone of [
      'headline',
      'summary',
      'terms',
      'sources',
      'emphasis',
      'rankReason',
      'pickReason',
      'articles',
      'interest',
      'aiAsOf',
      'prevDate',
      'termId',
      'aliases',
      'searchQuery',
    ])
      expect(w.properties![gone], gone).toBeUndefined()
    const p = w.properties!
    expect(p.field.enum).toEqual([...FIELD_VALUES])
    expect(p.subject.enum).toEqual(['term', 'person'])
    expect(p.kind.enum).toEqual(['trend', 'staple'])
    expect(p.backing.maxItems).toBe(BACKING_MAX)
    expect(p.now).toMatchObject({ minItems: RECORD_LIMITS.word.nowMin, maxItems: RECORD_LIMITS.word.now })
    expect(p.related).toMatchObject({ minItems: RECORD_LIMITS.word.relatedMin, maxItems: RECORD_LIMITS.word.related })
    expect(p.view.properties!.stances.maxItems).toBe(RECORD_LIMITS.word.stances)
    // 文の字数は組み立てで断るので maxLength を付けず、説明に上限を書く
    expect(p.oneLine.maxLength).toBeUndefined()
    expect(p.oneLine.description).toContain(`${RECORD_LIMITS.word.oneLine}字まで`)
    expect(p.what.description).toContain(`${RECORD_LIMITS.word.what}字まで`)
    expect(p.searchExtra.description).toContain('null = 見出しの語だけで探す')
    // 見出しの語は2つの指し方（termId・new）、つながる言葉も2つ、いま世界では の文は3つ。どれも知らない欄を断る
    for (const u of [p.word.anyOf!, p.related.items!.anyOf!, p.now.items!.anyOf!])
      for (const v of u) expect(v.additionalProperties).toBe(false)
    expect(p.word.anyOf).toHaveLength(2)
    expect(p.related.items!.anyOf).toHaveLength(2)
    expect(p.now.items!.anyOf!.map((v) => v.properties!.t.const)).toEqual(['checked', 'ai', 'point'])
    expect(p.now.items!.anyOf![1].properties!.refs).toBeUndefined()
    // きっかけは候補の c… か定番の種類（deepen の元の語）
    expect(p.trigger.anyOf).toHaveLength(2)
    expect(p.trigger.anyOf![1].required).toEqual(['staple', 'from'])
  })

  it('照合の直す所は3つの形（置き換え・決まった値・消す）。why に言葉の版の5つの値がある', () => {
    const items = schema('topic_check_draft').properties!.patches.items!
    expect(items.anyOf).toHaveLength(3)
    expect(items.anyOf!.map((v) => v.required)).toEqual([
      ['path', 'find', 'to', 'why'],
      ['path', 'set', 'why'],
      ['path', 'remove', 'why'],
    ])
    const why = items.anyOf![0].properties!.why
    expect(why.enum).toEqual([...PATCH_WHY_VALUES])
    for (const v of ['balance', 'verdict', 'knowledge', 'pick', 'copy']) {
      expect(why.enum, v).toContain(v)
      expect(why.description, v).toContain(v)
    }
    for (const v of items.anyOf!) expect(v.additionalProperties).toBe(false)
  })

  it('型の確かめ（InputMatches・PatchMatches）が true で、zod の入力の型が domain の型と同じ', () => {
    expectTypeOf<InputMatches>().toEqualTypeOf<true>()
    expectTypeOf<PatchMatches>().toEqualTypeOf<true>()
    expectTypeOf<z.input<typeof wordDraftInput>>().toEqualTypeOf<WordDraftInput>()
    expectTypeOf<z.input<typeof draftPatch>>().toEqualTypeOf<DraftPatch>()
  })

  it('足す道具の結果の形（created・skipped）', () => {
    expect(jsonSchema(ADD_OUTPUT)).toMatchObject({ required: ['created', 'skipped'] })
  })
})
