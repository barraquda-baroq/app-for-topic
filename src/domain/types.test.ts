// 表の並び（docs/SPEC.md の 7.7 の「表の一覧」）: Claude（コネクタ）に読ませる表（CLAUDE_READ_TABLES）が、アクセスルールの records の
// read の `table in [...]` と同じ並びで、Claude が読める置き場（records）の表と同じ物である事。後から表を足した時に、片方だけ直すのを止める
// （段階3の設計の 2.1。ルールの文は firestore.rules をそのまま読む）。
// 言葉の版: 決まった値の並び（NOW_PART_KINDS・TRIGGER_KIND_VALUES）が型の種類と同じ組で、言葉の v が KNOWN_V.topics である事（型で確かめる。
// 種類を足す時に片方だけ替えると、型の確かめ（tsc）で落ちる）。
import { describe, expect, expectTypeOf, it } from 'vitest'
import rules from '../../firestore.rules?raw'
import {
  CLAUDE_READ_TABLES,
  KNOWN_V,
  NOW_PART_KINDS,
  TABLE_NAMES,
  TABLE_PLACE,
  TRIGGER_KIND_VALUES,
  type NowPart,
  type NowPartKind,
  type Trigger,
  type TriggerKind,
  type WordItem,
} from './types'

/** ルールの records の read の式の `table in [...]` の並び（無ければ null） */
function claudeReadTablesInRules(text: string): string[] | null {
  const block = /match \/users\/\{uid\}\/records\/\{docId\}\s*\{([\s\S]*?)\n\s*\}/.exec(text)?.[1]
  if (!block) return null
  const read = /allow read:([\s\S]*?);/.exec(block)?.[1]
  const list = read && /table in \[([^\]]*)\]/.exec(read)?.[1]
  if (!list) return null
  return list
    .split(',')
    .map((s) => s.trim().replace(/^'|'$/g, ''))
    .filter(Boolean)
}

describe('Claude に読ませる表', () => {
  it('Claude が読める置き場（records）の表だけ。既読（private）は入らない', () => {
    expect([...CLAUDE_READ_TABLES].sort()).toEqual(TABLE_NAMES.filter((t) => TABLE_PLACE[t] === 'records').sort())
    expect(CLAUDE_READ_TABLES).not.toContain('reads')
  })

  it('アクセスルールの records の read の並びと同じ（firestore.rules の文を読む）', () => {
    expect(claudeReadTablesInRules(rules)).toEqual([...CLAUDE_READ_TABLES])
  })

  it('並びを取り出す関数: 並びが無いルールは null', () => {
    expect(claudeReadTablesInRules('match /users/{uid}/records/{docId} {\n  allow read: if isOwner(uid);\n}')).toBeNull()
    expect(
      claudeReadTablesInRules(
        "match /users/{uid}/records/{docId} {\n  allow read: if isOwner(uid) || (x && resource.data.table in ['a', 'b']);\n}",
      ),
    ).toEqual(['a', 'b'])
  })
})

describe('決まった値の並びと型（言葉の版）', () => {
  it('いま世界では の文の種類・きっかけの種類の並びは、型の種類と同じ組', () => {
    expectTypeOf<NowPart['t']>().toEqualTypeOf<NowPartKind>()
    expectTypeOf<Trigger['kind']>().toEqualTypeOf<TriggerKind>()
    expect([...NOW_PART_KINDS].sort()).toEqual(['ai', 'checked', 'point'])
    expect([...TRIGGER_KIND_VALUES].sort()).toEqual(['notice', 'staple', 'trends'])
  })

  it('言葉の記録の形の版は KNOWN_V.topics', () => {
    expectTypeOf<WordItem['v']>().toEqualTypeOf<(typeof KNOWN_V)['topics']>()
    expect(KNOWN_V.topics).toBe(2)
  })
})
