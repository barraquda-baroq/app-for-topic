// 辞書の今の形（vault/dictionary.ts・設計の 1.5・1.9）: 語ごとに rev の最大・外した語は引けない・束の順に左右されない・表記の索引は
// 外していない語だけ・部分の辞書（subsetFor）が全部の辞書と同じ答え（resolveTermRef・termOverlapProblems。言葉の下書きの入力から作る forInput は
// test/unit/forInput.test.ts が assembleWord で確かめる）・
// 作り直しは別の表で進め、その間は今の表で引ける。
// 言葉の版（W4b。作り直しの設計の 2.7・2.9・4.2）: 語の読みと束に入れた rev・届けた語の表（term_words・term_links・term_deepen）は束の words
// から書き、同じ束を2回当てても同じ形・版を足さずに終わった回の語は次の回で候補に残り prevDate が付かない・束の words は order の言葉だけ・
// entries はまだ束に入っていない語だけ
import { describe, expect, it, vi } from 'vitest'
import { termIdOf } from '../../../src/domain/ids'
import type { TermPack, WordItem } from '../../../src/domain/types'
import { dictionaryOf, liveTerms, resolveTermRef, termOverlapProblems } from '../../../src/domain/terms'
import type { TermEntry } from '../../../src/domain/types'
import { Dictionary } from '../../src/vault/dictionary'
import { MirrorStore } from '../../src/vault/store'
import { draftInput, draftSetup, fill, jst, newTerm } from '../support/drafts'
import { OWNER } from '../support/harness'
import { nodeSql } from '../support/nodeSql'
import { beginRun, itemsOf, verifiedWords } from '../support/words'

// 決まりの文（guide/select.ts）は言葉の版に書き直すまで読み込めないので差し替える（test/support/guideStub.ts。W4c で外す）
vi.mock('../../src/guide/select', async () => (await import('../support/guideStub')).selectGuideStub())

const entry = (key: string, rev: number, over: Partial<TermEntry> = {}): TermEntry => ({
  termId: termIdOf(key),
  key,
  term: key.replace(/（.*）$/, ''),
  aliases: [],
  explanation: `作り物の説明 ${key} ${rev}`,
  asOf: '2026-11',
  rev,
  ...over,
})

function dict() {
  const store = new MirrorStore(nodeSql())
  return { store, d: new Dictionary(store) }
}

describe('束を当てる', () => {
  it('語ごとに rev の最大だけを書く（古い説明で書き直さない）。束の順に左右されない', () => {
    const packs = [
      [entry('〇〇法', 1), entry('△△制度', 1)],
      [entry('〇〇法', 2), entry('□□計画', 1)],
      [entry('〇〇法', 1, { explanation: '古い説明' })],
    ]
    const a = dict()
    for (const p of packs) a.d.apply(p)
    const b = dict()
    for (const p of [...packs].reverse()) b.d.apply(p)
    expect(a.store.allTerms()).toEqual(b.store.allTerms())
    expect(a.d.get(termIdOf('〇〇法'))!.rev).toBe(2)
    // 同じ語を古い rev で当てても書かない（行の数は 0）
    expect(a.d.apply([entry('〇〇法', 1)])).toBe(0)
    expect(a.store.allTerms()).toEqual(
      liveTerms(dictionaryOf(packs.map((entries) => ({ entries })))).sort((x, y) => x.termId.localeCompare(y.termId)),
    )
  })

  it('外した語は表記の索引から外れて引けない（rev の比べのために行は残す）。別名を替えると索引も替わる', () => {
    const { d } = dict()
    d.apply([entry('〇〇法', 1, { aliases: ['〇〇法律'] })])
    expect(d.idsOfForm('〇〇法律')).toEqual([termIdOf('〇〇法')])
    d.apply([entry('〇〇法', 2, { aliases: ['〇〇の法'] })])
    expect(d.idsOfForm('〇〇法律')).toEqual([])
    expect(d.idsOfForm('〇〇の法')).toEqual([termIdOf('〇〇法')])
    d.apply([entry('〇〇法', 3, { retired: true })])
    expect(d.idsOfForm('〇〇法')).toEqual([])
    expect(d.get(termIdOf('〇〇法'))!.retired).toBe(true)
  })

  it('表記はそろえた形で引く（全角・空白・英字の大小）', () => {
    const { d } = dict()
    d.apply([entry('ＡＢＣ 計画', 1, { term: 'ＡＢＣ 計画' })])
    expect(d.idsOfForm('abc  計画')).toEqual([termIdOf('ＡＢＣ 計画')])
  })
})

describe('部分の辞書（全部を読み込まない）', () => {
  it('添え字だけ違う語（作り物の党（〇〇）・作り物の党（△△））: 表記で指すと2つに当たり、termId で指せる。重なりの確かめも同じ', () => {
    const { d } = dict()
    const jp = entry('作り物の党（〇〇）', 1)
    const us = entry('作り物の党（△△）', 1)
    d.apply([jp, us, entry('〇〇法', 1)])
    const full = new Map([jp, us, entry('〇〇法', 1)].map((e) => [e.termId, e]))
    const sub = d.subsetFor({ forms: ['作り物の党'] })
    expect([...sub.keys()].sort()).toEqual([jp.termId, us.termId].sort())
    // 当たった語の並びは辞書の順（部分の辞書は引いた順）なので、並べてから比べる
    const sorted = (r: ReturnType<typeof resolveTermRef>) => (r.ok ? r : { ...r, matches: [...r.matches].sort() })
    expect(sorted(resolveTermRef({ term: '作り物の党' }, sub))).toEqual(sorted(resolveTermRef({ term: '作り物の党' }, full)))
    expect(resolveTermRef({ term: '作り物の党' }, sub)).toMatchObject({ ok: false, reason: 'ambiguous' })
    expect(resolveTermRef({ termId: jp.termId }, d.subsetFor({ termIds: [jp.termId] }))).toEqual(
      resolveTermRef({ termId: jp.termId }, full),
    )
    // 別の語が同じ表記（別名）を持つのは断る（部分の辞書でも同じ）
    const clash = entry('△△協定', 1, { aliases: ['〇〇法'] })
    expect(termOverlapProblems([clash], d.subsetFor({ entries: [clash] }))).toEqual(termOverlapProblems([clash], full))
    expect(termOverlapProblems([clash], d.subsetFor({ entries: [clash] }))).toHaveLength(1)
  })
})

describe('作り直し（別の表。日をまたいで）', () => {
  it('作り直しの間は今の表で引け、届いた束は両方に当てる。終わったら入れ替える', () => {
    const { store, d } = dict()
    d.apply([entry('〇〇法', 1), entry('△△制度', 1)])
    d.startRebuild(1)
    expect(d.rebuilding()).toBe(true)
    expect(store.termCount(true)).toBe(0)
    // 作り直しの1ページ目（△△制度の束は無くなった）
    expect(d.rebuildApply([{ name: 'n1', entries: [entry('〇〇法', 1)] }], 'n1')).toBe(true)
    expect(d.idsOfForm('△△制度')).toEqual([termIdOf('△△制度')])
    // 作り直しの間に届いた束は両方に当たる
    d.apply([entry('□□計画', 1)])
    expect(store.getTerm(termIdOf('□□計画'), true)).not.toBeNull()
    d.finishRebuild()
    expect(d.rebuilding()).toBe(false)
    expect(d.idsOfForm('△△制度')).toEqual([])
    expect(
      store
        .allTerms()
        .map((e) => e.key)
        .sort(),
    ).toEqual(['〇〇法', '□□計画'].sort())
    expect(store.termCount(true)).toBe(0)
  })
})

describe('語の読みと束に入れた rev（terms の reading・packed）', () => {
  it('読みは辞書の今の形に残り（読みの無い語は欄が無い）、束に入れた rev は当てた rev。辞書に無い語は 0', () => {
    const { d } = dict()
    d.apply([entry('〇〇法', 1, { reading: 'まるまるほう' }), entry('△△制度', 1)])
    expect(d.get(termIdOf('〇〇法'))).toMatchObject({ reading: 'まるまるほう', rev: 1 })
    expect(d.get(termIdOf('△△制度'))).not.toHaveProperty('reading')
    expect(d.packedRev(termIdOf('〇〇法'))).toBe(1)
    d.apply([entry('〇〇法', 2, { reading: 'まるまるほう' })])
    expect(d.packedRev(termIdOf('〇〇法'))).toBe(2)
    expect(d.packedRev(termIdOf('□□計画'))).toBe(0)
  })
})

describe('届けた語の表（term_words・term_links・term_deepen）', () => {
  const t = (k: string) => termIdOf(k)
  const word = (
    k: string,
    related: string[],
    over: Partial<{ kind: 'trend' | 'staple'; field: 'economy' | 'society' }> = {},
  ) => ({
    termId: t(k),
    kind: over.kind ?? 'trend',
    field: over.field ?? 'society',
    subject: 'term' as const,
    related: related.map(t),
  })

  it('届けた語・つながり・掘り下げの候補（同じ前の語からは1回・届けた語は候補から消す・同じ束を2回当てても同じ）', () => {
    const { store, d } = dict()
    const w1 = [word('〇〇法', ['△△制度', '□□計画']), word('◇◇税', ['△△制度'], { field: 'economy' })]
    store.transaction(() => d.applyDelivered('2026-11-18-12', '2026-11-18', 100, w1))
    expect(store.deliveredCounts()).toEqual({ words: 2, links: 3, deepen: 2 })
    // △△制度は2つの前の言葉から指されたので先に。□□計画は1つ
    expect(d.deepen().map((r) => [r.termId, r.refs])).toEqual([
      [t('△△制度'), 2],
      [t('□□計画'), 1],
    ])
    expect(d.linkFroms(t('△△制度')).sort()).toEqual([t('〇〇法'), t('◇◇税')].sort())
    // 同じ束を2回当てても同じ
    store.transaction(() => d.applyDelivered('2026-11-18-12', '2026-11-18', 100, w1))
    expect(store.deliveredCounts()).toEqual({ words: 2, links: 3, deepen: 2 })
    // 次の版: 同じ前の語（〇〇法）がまた△△制度を指しても数えない。□□計画を見出しにしたら候補から消す
    store.transaction(() =>
      d.applyDelivered('2026-11-18-20', '2026-11-18', 200, [word('□□計画', ['〇〇法']), word('〇〇法', ['△△制度'])]),
    )
    expect(d.deepen().map((r) => [r.termId, r.refs])).toEqual([[t('△△制度'), 2]])
    // 前に届けた語は候補にしない（〇〇法 → □□計画の逆向きのつながりも、届けた語は候補に入れない）
    expect(d.deepen().map((r) => r.termId)).not.toContain(t('〇〇法'))
    expect(d.delivered(t('〇〇法'))).toMatchObject({ editionId: '2026-11-18-20', date: '2026-11-18' })
    // 版の id で前の版を見る（同じ日の 12:00版も前）。日付なら、その日より前
    expect(d.delivered(t('〇〇法'), '2026-11-18-20')).toMatchObject({ editionId: '2026-11-18-12' })
    expect(d.delivered(t('〇〇法'), '2026-11-18')).toBeNull()
    expect(d.fieldLastDates()).toEqual({ society: '2026-11-18', economy: '2026-11-18' })
    expect(d.deliveredKinds(t('◇◇税'))).toEqual(new Set(['trend']))
  })

  it('同じ版の同じ語をもう一度当てると、人か（subject）だけを人の側に倒して直す（人から語へは戻さない。週の数を少なく数えない）', () => {
    const { store, d } = dict()
    // 写しの取り込みが、その版の言葉の写しが無いまま 'term' で先に書いた形
    const asTerm = { ...word('△△ 太郎', []), field: 'society' as const }
    store.transaction(() => d.applyDelivered('2026-11-18-12', '2026-11-18', 100, [asTerm]))
    expect(store.deliveredCulturePeople('2026-11-12', '2026-11-18')).toBe(0)
    const culture = { ...asTerm, field: 'culture' as const }
    const subjectOf = () =>
      store.sql.all<{ subject: string }>('SELECT subject FROM term_words WHERE term_id = ?', t('△△ 太郎'))[0].subject
    // 足した時の形（人）を当てると人になる。分野などほかの列は先に書いた行のまま
    store.transaction(() => d.applyDelivered('2026-11-18-12', '2026-11-18', 100, [{ ...culture, subject: 'person' }]))
    expect(subjectOf()).toBe('person')
    expect(store.deliveredCounts()).toEqual({ words: 1, links: 0, deepen: 0 })
    // 人から語へは戻さない
    store.transaction(() => d.applyDelivered('2026-11-18-12', '2026-11-18', 100, [asTerm]))
    expect(subjectOf()).toBe('person')
    // 芸能・スポーツの人として先に書いた行を、あとから人として当て直しても数は1人
    const { store: s2, d: d2 } = dict()
    s2.transaction(() => d2.applyDelivered('2026-11-18-12', '2026-11-18', 100, [culture]))
    expect(s2.deliveredCulturePeople('2026-11-12', '2026-11-18')).toBe(0)
    s2.transaction(() => d2.applyDelivered('2026-11-18-12', '2026-11-18', 100, [{ ...culture, subject: 'person' }]))
    expect(s2.deliveredCulturePeople('2026-11-12', '2026-11-18')).toBe(1)
  })

  it('持ち主が変わった時（写しを消す時）は、届けた語の表も消す', () => {
    const { store, d } = dict()
    store.transaction(() => d.applyDelivered('2026-11-18-12', '2026-11-18', 100, [word('〇〇法', ['△△制度'])]))
    store.clearMirror()
    expect(store.deliveredCounts()).toEqual({ words: 0, links: 0, deepen: 0 })
  })
})

describe('届けたは版の時だけ（回の通し）', () => {
  const packOf = (s: Awaited<ReturnType<typeof draftSetup>>, editionId: string): TermPack => {
    const doc = [...s.fake.docs.entries()].find(([k]) => k.includes(`/records/termPacks:${editionId}-`))
    if (!doc) throw new Error(`束がありません: ${editionId}`)
    return JSON.parse((doc[1] as unknown as { fields: { json: { stringValue: string } } }).fields.json.stringValue) as TermPack
  }

  it('版を足さずに終わった回（言葉を足して作れなかった印）の語は、次の回で新しい語として置け、prevDate が付かず、掘り下げの候補にも入らない', async () => {
    const s = await draftSetup()
    const ids = await verifiedWords(s, s.runId, s.call, [1, 2, 3])
    expect((await s.call('topic_add_words', { items: itemsOf(ids) })).isError).toBeUndefined()
    const f = await s.call('topic_add_edition_fail', { reasonKind: 'timeout', reason: '作り物の時間切れ' })
    expect(f.isError, f.text).toBeUndefined()
    expect(s.core.store.deliveredCounts()).toEqual({ words: 0, links: 0, deepen: 0 })
    expect(s.core.dictionary.get(termIdOf('作り物の語1'))).toBeNull()
    // 次の回: 同じ語を新しい語として置ける（辞書に無い）。prevDate は付かない
    const next = await beginRun(s, jst(18, 16))
    const again = await verifiedWords(s, next.runId, next.call, [1, 2, 3])
    await next.call('topic_add_words', { items: itemsOf(again) })
    const words = s.core.store.drafts(next.runId).map((d) => d.topicId!)
    for (const id of words) {
      const w = JSON.parse(String(s.fake.record(OWNER, `topics:${id}`)!.json)) as WordItem
      expect(w.prevDate).toBeNull()
    }
    const e = await next.call('topic_add_edition', { order: again })
    expect(e.isError, e.text).toBeUndefined()
    expect(s.core.dictionary.delivered(termIdOf('作り物の語1'))).toMatchObject({ editionId: '2026-11-19-20' })
    // 版を足した後は、つながる言葉が掘り下げの候補になる（前の回の言葉の分は入っていない）
    expect(s.core.store.deliveredCounts()).toEqual({ words: 3, links: 15, deepen: 15 })
  })

  it('束の words は order の言葉だけ、entries はまだ束に入っていない語だけ（つながる言葉だけだった語を見出しにしたら rev を上げて読みを付ける）', async () => {
    const s = await draftSetup()
    const first = await verifiedWords(s, s.runId, s.call, [1, 2, 3, 4])
    await s.call('topic_add_words', { items: itemsOf(first) })
    await s.call('topic_add_edition', { order: first.slice(0, 3) })
    const p1 = packOf(s, '2026-11-19-12')
    expect(p1.words.map((w) => w.termId)).toEqual([1, 2, 3].map((n) => termIdOf(`作り物の語${n}`)))
    expect(p1.entries.map((e) => e.termId)).not.toContain(termIdOf('作り物の語4'))
    // 次の版: 1位は前の版のつながる言葉だけだった語を見出しに（rev 2・読みつき）、2位は前に束に入れた語をつながる言葉に指す
    const next = await beginRun(s, jst(18, 16))
    const related = termIdOf('作り物の関連1の1')
    const ids = await verifiedWords(s, next.runId, next.call, [11, 12, 13], (n) =>
      n === 11
        ? draftInput(11, {
            word: { termId: termIdOf('作り物の関連1の2') },
            reading: 'つくりもののかんれん',
            kind: 'staple',
            trigger: { staple: 'deepen', from: termIdOf('作り物の語1') },
          })
        : n === 12
          ? draftInput(12, {
              related: [
                { termId: related, line: fill('前に束に入れた語の一行で、', 30) },
                ...[2, 3, 4].map((k) => newTerm(`作り物の関連12の${k}`)),
              ],
            })
          : draftInput(n),
    )
    await next.call('topic_add_words', { items: itemsOf(ids) })
    const e = await next.call('topic_add_edition', { order: ids })
    expect(e.isError, e.text).toBeUndefined()
    const p2 = packOf(s, '2026-11-19-20')
    const ids2 = p2.entries.map((x) => x.termId)
    // 前の束に入れた語（つながる言葉の termId で指した語）は入れない
    expect(ids2).not.toContain(related)
    expect(ids2).not.toContain(termIdOf('作り物の語1'))
    // つながる言葉だけだった語を見出しにした: rev 2 で読みつき
    expect(p2.entries.find((x) => x.termId === termIdOf('作り物の関連1の2'))).toMatchObject({
      rev: 2,
      reading: 'つくりもののかんれん',
    })
    expect(p2.words.map((w) => w.termId)).toEqual([
      termIdOf('作り物の関連1の2'),
      termIdOf('作り物の語12'),
      termIdOf('作り物の語13'),
    ])
    // 定番の掘り下げで届けた語は、掘り下げの候補から消える
    expect(s.core.dictionary.deepen(50).map((r) => r.termId)).not.toContain(termIdOf('作り物の関連1の2'))
    expect(s.core.dictionary.delivered(termIdOf('作り物の関連1の2'))).toMatchObject({ kind: 'staple' })
  })
})
