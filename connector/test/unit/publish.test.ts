// 足す（作り直しの設計の 2.6・2.7・2.9・4.1・4.5。vault/tools/write.ts）: 数の門 3（〔問G〕）・topic_add_words は言葉だけを書き、辞書の束は
// 書かない・5語ずつ・1つの回に7語・順位の付け替え・「もうある」の送り直し・版の order の確かめ（d:… と p:…。この回で足した言葉だけ）・
// 版と同じ commit の頭に辞書の束（words は order の言葉だけ・entries はまだ束に入っていない語だけ・同じ語は読みのある方）・届けた語の表は
// 版を足せた時だけ・また話題に（コネクタが信号から作る。2つまで）・見た信号の数・AI の知識で書いた所の数・版の後に回の物が消える・
// 作れなかった印・試しの回は書かない・書き込みの許可と日枠。道しるべ（題・社名・URL）は答えに出ない。作り物だけ（〇〇省・example.com・
// fake-writer-model）
import { describe, expect, it } from 'vitest'
import { editionFailIdOf, termIdOf, topicShortId } from '../../../src/domain/ids'
import { RETENTION_DAYS } from '../../../src/domain/jst'
import { WORD_NORMS } from '../../../src/domain/limits'
import type { Edition, TermPack, WordItem } from '../../../src/domain/types'
import { fakeRecordsOf, makeFakeEdition } from '../../../src/test/fixtures/fakeEditions'
import { WRITE_RESERVE as CORE_WRITE_RESERVE } from '../../src/vault/core'
import { PREV_DATE_TEXT, STAPLE_AGAIN_TEXT } from '../../src/vault/drafts'
import { WRITE_RESERVE } from '../../src/vault/quota'
import { RequestTimeout } from '../../src/vault/timeout'
import { ADD_WORDS_MAX, againErrorRows, packFor, WORDS_PER_RUN } from '../../src/vault/tools/write'
import { ADD_WORDS_MAX as SCHEMA_ADD_WORDS_MAX } from '../../src/mcp/schemas'
import { FakeFirebase } from '../support/fakeFirebase'
import { CHECKER, draftInput, draftSetup, fill, jst, newTerm, placeVerified, seedMaterial, WRITER } from '../support/drafts'
import { drainAlarms, OWNER, seedRecords } from '../support/harness'
import { beginRun, GUIDE_SENTINEL, itemsOf, seedSignal, verifiedWords } from '../support/words'

/** commit の書き込みの名前の並び（表:id）を覚える fetch */
function recordingFake() {
  const fake = new FakeFirebase()
  const commits: string[][] = []
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input)
    if (url.includes(':commit') && typeof init?.body === 'string') {
      const body = JSON.parse(init.body) as { writes: { update: { name: string } }[] }
      commits.push(body.writes.map((w) => w.update.name.slice(w.update.name.indexOf('/records/') + 9)))
    }
    return fake.fetch(input as never, init)
  }) as typeof globalThis.fetch
  return { fake, commits, fetch }
}

async function verifiedRun(n: number, opts: { kind?: 'edition' | 'trial'; now?: number } = {}) {
  const rec = recordingFake()
  const s = await draftSetup({ kind: opts.kind, fake: rec.fake, now: opts.now, config: { fetch: rec.fetch } })
  const ids = await verifiedWords(
    s,
    s.runId,
    s.call,
    Array.from({ length: n }, (_, i) => i + 1),
  )
  return { ...s, ...rec, ids }
}

const recordOf = <T>(fake: FakeFirebase, name: string): T => JSON.parse(String(fake.record(OWNER, name)!.json)) as T
const packsIn = (fake: FakeFirebase) => [...fake.docs.keys()].filter((k) => k.includes('/records/termPacks:'))

describe('言葉を足す（topic_add_words）', () => {
  it('数の門: 照合済みが2本では断り、何も書かない。3本で通り、言葉だけを書く（辞書の束は書かない。届けた語の表も書かない）', async () => {
    expect(WORD_NORMS.editionGate).toBe(3)
    const two = await verifiedRun(2)
    const refused = await two.call('topic_add_words', { items: itemsOf(two.ids) })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain(
      '照合済みの下書きが3語そろうまで、言葉は足せません（照合済み 2語（数の門は3語）。何も書いていません）',
    )
    expect(two.commits).toEqual([])

    const three = await verifiedRun(3)
    const r = await three.call('topic_add_words', { items: itemsOf(three.ids) })
    expect(r.isError, r.text).toBeUndefined()
    expect(r.text).toContain('言葉を足しました: 3語')
    expect(r.text).toContain('照合済みの下書きは全部足しました。次: topic_add_edition')
    expect(three.commits).toHaveLength(1)
    expect(three.commits[0].every((n) => n.startsWith('topics:2026-11-19-12-'))).toBe(true)
    expect(three.commits[0]).toHaveLength(3)
    // 辞書の束は書かない（版を足す時に書く）。辞書にも届けた語の表にも入らない
    expect(packsIn(three.fake)).toEqual([])
    expect(three.core.dictionary.get(termIdOf('作り物の語1'))).toBeNull()
    expect(three.core.store.deliveredCounts()).toEqual({ words: 0, links: 0, deepen: 0 })
    // 足した言葉の id（p:…）・下書きに覚える
    const rows = three.core.store.drafts(three.runId)
    for (const d of rows) expect(r.text).toContain(`${topicShortId(d.topicId!)}（${d.draftId}・順位 ${d.rank}）`)
    expect((r.structured!.created as { id: string }[]).map((c) => c.id)).toEqual(rows.map((d) => topicShortId(d.topicId!)))
    // 言葉の記録は照合の数え・書いた係のモデル・回の AI の知識の時点
    const word = recordOf<WordItem>(three.fake, `topics:${rows[0].topicId}`)
    expect(word).toMatchObject({
      model: 'fake-writer-model',
      check: { claims: 4, fixed: 0, model: 'fake-checker-model' },
      by: 'connector',
      aiAsOf: '2026-05',
      prevDate: null,
    })
    // 送り直しは「もう足してあります」（書かない）
    const again = await three.call('topic_add_words', { items: itemsOf(three.ids) })
    expect(again.isError).toBeUndefined()
    expect(again.text).toContain('どの下書きも、もう足してあります')
    expect(three.commits).toHaveLength(1)
  })

  it(`1回に${ADD_WORDS_MAX}語まで（入力の形と同じ）。1つの回に${WORDS_PER_RUN}語まで`, async () => {
    expect(ADD_WORDS_MAX).toBe(SCHEMA_ADD_WORDS_MAX)
    expect(WORDS_PER_RUN).toBe(7)
    const s = await verifiedRun(8)
    const six = await s.call('topic_add_words', { items: itemsOf(s.ids.slice(0, 6)) })
    expect(six.isError).toBe(true)
    expect(six.text).toContain('1〜5件')
    await s.call('topic_add_words', { items: itemsOf(s.ids.slice(0, 5)) })
    const r = await s.call('topic_add_words', { items: s.ids.slice(5).map((draft, i) => ({ draft, rank: 6 + i })) })
    expect(r.text).toContain('言葉を足しました: 2語')
    expect(r.structured!.skipped).toContainEqual({ ref: 'd:08', reason: '1つの回に足せる言葉は7語までです' })
  })

  it('順位を付け替えて足す（言葉の rank は items の rank）', async () => {
    const s = await verifiedRun(3)
    await s.call('topic_add_words', { items: s.ids.map((draft, i) => ({ draft, rank: 10 - i })) })
    expect(s.core.store.drafts(s.runId).map((d) => d.rank)).toEqual([10, 9, 8])
    for (const d of s.core.store.drafts(s.runId)) expect(recordOf<WordItem>(s.fake, `topics:${d.topicId}`).rank).toBe(d.rank)
  })

  it('commit は届いたのに答えが待ち切りで失敗し、順位を替えて送り直しても、2つ目の言葉を書かない（横断の点検）', async () => {
    const fake = new FakeFirebase()
    let timeoutNext = false
    const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input)
      const res = await fake.fetch(input as never, init)
      if (timeoutNext && url.includes(':commit')) {
        timeoutNext = false
        throw new RequestTimeout(1)
      }
      return res
    }) as typeof globalThis.fetch
    const s = await draftSetup({ fake, config: { fetch } })
    const ids = await verifiedWords(s, s.runId, s.call, [1, 2, 3])
    const wordsInCloud = () => [...fake.docs.keys()].filter((k) => k.includes('/records/topics:')).length
    timeoutNext = true
    const first = await s.call('topic_add_words', { items: itemsOf(ids) })
    expect(first.isError).toBe(true)
    expect(wordsInCloud()).toBe(3)
    expect(s.core.store.drafts(s.runId).every((d) => d.topicId === null)).toBe(true)
    // 並べ替えて送り直す
    const again = await s.call('topic_add_words', { items: ids.map((draft, i) => ({ draft, rank: 10 - i })) })
    expect(again.isError, again.text).toBeUndefined()
    expect(again.text).toContain('もう足してありました。順位は前の 1 のまま')
    expect(wordsInCloud()).toBe(3)
    const rows = s.core.store.drafts(s.runId)
    expect(rows.map((d) => d.rank)).toEqual([1, 2, 3])
    for (const d of rows) expect(fake.docs.has(`${fake.root}/users/${OWNER}/records/topics:${d.topicId}`)).toBe(true)
    // 前の言葉の形を覚えていて、版を出せる
    const e = await s.call('topic_add_edition', { order: ids })
    expect(e.isError, e.text).toBeUndefined()
  })

  it('照合待ち・照合で外した・この回に無い下書きはとばす（訳を返す）', async () => {
    const s = await verifiedRun(3)
    seedMaterial(s.core, s.runId, 6)
    await s.call('topic_save_draft', { model: 'fake-writer-model', word: draftInput(6) })
    const r = await s.call('topic_add_words', {
      items: [
        { draft: s.ids[0], rank: 1 },
        { draft: 'd:04', rank: 2 },
        { draft: 'd:09', rank: 3 },
      ],
    })
    expect(r.text).toContain('言葉を足しました: 1語')
    expect(r.structured!.skipped).toEqual([
      { ref: 'd:04', reason: '照合待ちの下書きは足しません' },
      { ref: 'd:09', reason: 'この回に無い下書きです' },
    ])
  })

  it('書き込みの許可がオフなら断る（何も書かない）', async () => {
    const s = await verifiedRun(3)
    s.fake.setWrites(false)
    s.clock.now += 2 * 60_000
    const r = await s.call('topic_add_words', { items: itemsOf(s.ids) })
    expect(r.isError).toBe(true)
    expect(r.text).toContain('書き込みは停止中です')
    expect(s.commits).toEqual([])
  })
})

describe('版を出す（topic_add_edition）', () => {
  it('order は d:… と p:…。3語未満は断り（束も書かない）、3語で束を版と同じ commit の頭に入れ、届けた語の表を書き、回の物を消す', async () => {
    const s = await verifiedRun(3)
    await s.call('topic_add_words', { items: itemsOf(s.ids) })
    const short = await s.call('topic_add_edition', { order: s.ids.slice(0, 2) })
    expect(short.isError).toBe(true)
    expect(short.text).toContain('版の言葉は3語から出せます（order 2語）')
    expect(short.text).toContain('辞書の束も書いていません')
    expect(s.commits).toHaveLength(1)
    const rows = s.core.store.drafts(s.runId)
    const order = [topicShortId(rows[0].topicId!), ...s.ids.slice(1)]
    const r = await s.call('topic_add_edition', { order, tokens: 1234 })
    expect(r.isError, r.text).toBeUndefined()
    expect(r.text).toContain(
      '版を出しました: e:2026-11-19-12（11/19 12:00版。言葉 3語・辞書の束（語 18・届けた言葉 3）を版と同じ commit で）',
    )
    expect(r.text).toContain('言葉が 3語です（目安は 5語）')
    expect(r.text).toContain('照合のまとめ: 主張 12件・直した 0件・照合で外した 0本')
    expect(r.text).toContain('確かめが早すぎる下書き: 0本')
    expect(r.text).toContain('この回で足した訂正: 0件')
    expect(r.text).toContain('また話題に: 0行')
    expect(r.text).toContain('見た信号の数: 3（急上昇の語と読める発表）')
    expect(r.text).toContain(
      'AI の知識で書いた所: 3語（どういうもの？ 0・なぜ大事？ 3・いま世界では 3。AI の見方は3語とも AI の知識）',
    )
    expect(r.text).toMatch(/かかった分: \d+分（道具の呼び出し \d+回）/)
    expect(r.text).toContain('この回の作業は終わりです（報告を書く）')
    expect(r.structured).toEqual({ created: [{ id: 'e:2026-11-19-12', label: '11/19 12:00版' }], skipped: [] })
    // 束が版より先・同じ commit
    expect(s.commits).toHaveLength(2)
    expect(s.commits[1][0]).toMatch(/^termPacks:2026-11-19-12-[0-9a-z]{8}$/)
    expect(s.commits[1].slice(1)).toEqual(['editions:2026-11-19-12'])
    const edition = recordOf<Edition>(s.fake, 'editions:2026-11-19-12')
    expect(edition).toMatchObject({
      order: rows.map((d) => d.topicId),
      candidateCount: 3,
      notChosen: [],
      again: [],
      model: 'fake-writer-model',
      window: { since: '2026-11-18T18:00:00+09:00', until: '2026-11-19T10:16:00+09:00' },
      usage: { tokens: 1234, toolCalls: expect.any(Number) },
    })
    const calls = (edition.usage as { toolCalls: number }).toolCalls
    expect(r.text).toContain(`道具の呼び出し ${calls}回`)
    // 束: words は order の言葉（見出しの語・種類・分野・つながる言葉）、entries は見出しの語（読みつき）とつながる言葉の新しい語
    const pack = recordOf<TermPack>(s.fake, s.commits[1][0])
    const words = rows.map((d) => recordOf<WordItem>(s.fake, `topics:${d.topicId}`))
    expect(pack.words).toEqual(
      words.map((w) => ({ termId: w.termId, kind: w.kind, field: w.field, related: w.related.map((x) => x.termId) })),
    )
    expect(pack.entries.map((e) => e.termId)).toEqual(
      [...words.flatMap((w) => [w.termId, ...w.related.map((x) => x.termId)])].sort(),
    )
    for (const w of words) expect(pack.entries.find((e) => e.termId === w.termId)!.reading).toBe(w.reading)
    // 束の語は辞書の今の形に入り、届けた語の表も書く（見出しの3語・つながり15・掘り下げの候補15）
    expect(s.core.dictionary.get(termIdOf('作り物の語1'))).toMatchObject({ rev: 1, reading: 'つくりもののご' })
    expect(s.core.store.deliveredCounts()).toEqual({ words: 3, links: 15, deepen: 15 })
    expect(s.core.dictionary.delivered(termIdOf('作り物の語1'))).toMatchObject({
      editionId: '2026-11-19-12',
      date: '2026-11-19',
      kind: 'trend',
      field: 'society',
      subject: 'term',
    })
    // 版の後: 候補・控え・下書き・数え・新しい語を消し、回は終わり
    expect(s.core.store.drafts(s.runId)).toEqual([])
    expect(s.core.store.materials(s.runId)).toEqual([])
    expect(s.core.store.candidates(s.runId)).toEqual([])
    expect(s.core.store.runCounts(s.runId)).toEqual({})
    expect(s.core.store.runTerms(s.runId)).toEqual([])
    expect(s.core.store.getRun(s.runId)!.done).toBe(true)
    expect((await s.call('topic_list_drafts')).text).toContain('この回は終わりました')
  })

  it('版の送り直しは「もう出してあります」（束を2つ書かない。束は版の commit で1回だけ）', async () => {
    const fake = new FakeFirebase()
    let failNext = false
    const commits: string[][] = []
    const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input)
      if (url.includes(':commit') && typeof init?.body === 'string') {
        const body = JSON.parse(init.body) as { writes: { update: { name: string } }[] }
        commits.push(body.writes.map((w) => w.update.name.slice(w.update.name.indexOf('/records/') + 9)))
      }
      const res = await fake.fetch(input as never, init)
      if (failNext && url.includes(':commit')) {
        failNext = false
        throw new RequestTimeout(1)
      }
      return res
    }) as typeof globalThis.fetch
    const s = await draftSetup({ fake, config: { fetch } })
    const ids = await verifiedWords(s, s.runId, s.call, [1, 2, 3])
    await s.call('topic_add_words', { items: itemsOf(ids) })
    failNext = true
    const first = await s.call('topic_add_edition', { order: ids })
    expect(first.isError).toBe(true)
    expect(packsIn(fake)).toHaveLength(1)
    const again = await s.call('topic_add_edition', { order: ids })
    expect(again.isError, again.text).toBeUndefined()
    expect(again.text).toContain('この版はもう出してあります: e:2026-11-19-12')
    expect(packsIn(fake)).toHaveLength(1)
    expect(commits.filter((c) => c.some((n) => n.startsWith('termPacks:')))).toHaveLength(1)
    // 届けた語の表は1つの版の分だけ（2回書いても同じ）
    expect(s.core.store.deliveredCounts()).toEqual({ words: 3, links: 15, deepen: 15 })
  })

  it('束の words は order の言葉だけ。order に入れなかった言葉の語は束にも届けた語の表にも入らない', async () => {
    const s = await verifiedRun(4)
    await s.call('topic_add_words', { items: itemsOf(s.ids) })
    const r = await s.call('topic_add_edition', { order: s.ids.slice(0, 3) })
    expect(r.isError, r.text).toBeUndefined()
    const pack = recordOf<TermPack>(s.fake, s.commits[1][0])
    expect(pack.words.map((w) => w.termId)).toEqual([1, 2, 3].map((n) => termIdOf(`作り物の語${n}`)))
    expect(pack.entries.map((e) => e.termId)).not.toContain(termIdOf('作り物の語4'))
    expect(pack.entries.map((e) => e.termId)).not.toContain(termIdOf('作り物の関連4の1'))
    expect(s.core.dictionary.get(termIdOf('作り物の語4'))).toBeNull()
    expect(s.core.dictionary.delivered(termIdOf('作り物の語4'))).toBeNull()
  })

  it('同じ回でつながる言葉に足した語を見出しにした時、束の語は1つで、読みのある方（頼み10。照合の順はどちらでも）', async () => {
    const shared = '作り物の共通の語'
    const relatedFirst = draftInput(1, {
      related: [newTerm(shared), ...[2, 3, 4, 5].map((k) => newTerm(`作り物の関連1の${k}`))],
    })
    const headLater = draftInput(2, {
      word: { new: { key: shared, term: shared, aliases: [], reading: 'つくりもののきょうつうのご', asOf: null } },
      reading: 'つくりもののきょうつうのご',
    })
    // checkOrder: 照合を当てる下書きの順（つながる言葉の下書き a を後に照合すると、同じ回の語は a の読みの無い説明に移る）
    for (const checkOrder of [
      ['d:01', 'd:02'],
      ['d:02', 'd:01'],
    ]) {
      const s = await draftSetup()
      for (const n of [1, 2, 3]) seedMaterial(s.core, s.runId, n)
      for (const word of [relatedFirst, headLater]) {
        const saved = await s.call('topic_save_draft', { model: WRITER, word })
        expect(saved.isError, saved.text).toBeUndefined()
      }
      for (const d of checkOrder) await s.call('topic_get_draft', { draft: d })
      s.clock.now += 3 * 60_000
      for (const d of checkOrder) {
        const checked = await s.call('topic_check_draft', { draft: d, model: CHECKER, claims: 2, patches: [] })
        expect(checked.isError, checked.text).toBeUndefined()
      }
      const c = await placeVerified(s.call, s.clock, draftInput(3))
      const order = ['d:01', 'd:02', c]
      await s.call('topic_add_words', { items: itemsOf(order) })
      const r = await s.call('topic_add_edition', { order })
      expect(r.isError, `${checkOrder.join('→')}: ${r.text}`).toBeUndefined()
      const pack = Object.values(Object.fromEntries(s.fake.docs))
        .map((d) => d as { fields?: { table?: { stringValue?: string }; json?: { stringValue?: string } } })
        .filter((d) => d.fields?.table?.stringValue === 'termPacks')
        .map((d) => JSON.parse(d.fields!.json!.stringValue!) as TermPack)[0]
      const hits = pack.entries.filter((e) => e.termId === termIdOf(shared))
      expect(hits, checkOrder.join('→')).toHaveLength(1)
      expect(hits[0].reading).toBe('つくりもののきょうつうのご')
      expect(s.core.dictionary.get(termIdOf(shared))!.reading).toBe('つくりもののきょうつうのご')
    }
  })

  it('束の語の選び方（packFor）: 同じ回の語の表が読みの無い説明でも、足した言葉の見出しの語は読みのある方。束に入れた rev 以下の語は入れない', async () => {
    const s = await draftSetup()
    const run = s.core.store.getRun(s.runId)!
    const key = '作り物の取り合う語'
    const plain = { termId: termIdOf(key), key, term: key, aliases: [], explanation: '一行の説明', asOf: null, rev: 1 }
    const withReading = { ...plain, explanation: '一言での説明', reading: 'とりあうご' }
    s.core.store.putRunTerm(s.runId, plain, 'd:01')
    const old = {
      termId: termIdOf('作り物の古い語'),
      key: '作り物の古い語',
      term: '作り物の古い語',
      aliases: [],
      explanation: '前の説明',
      asOf: null,
      rev: 1,
    }
    // 束に入れた語（辞書の今の形は束からだけ作るので、当てた rev が束に入れた rev）。説明を新しくした語は rev 2
    const revised = { ...old, termId: termIdOf('作り物の直す語'), key: '作り物の直す語', term: '作り物の直す語' }
    s.core.dictionary.apply([old, revised], false)
    expect(s.core.dictionary.packedRev(old.termId)).toBe(1)
    const revisedNew = { ...revised, explanation: '新しい説明', rev: 2 }
    // 同じ回の語の表にも、束に入れた rev と同じ語を置く（つながる言葉で指した語の道）
    s.core.store.putRunTerm(s.runId, old, 'd:02')
    const words = [
      {
        id: 'w1',
        termId: termIdOf('作り物の別の語'),
        kind: 'trend' as const,
        field: 'society' as const,
        subject: 'term' as const,
        related: [plain.termId, old.termId],
        // 足した時の語に、束に入れた rev と同じ語（入れない）と、rev を上げた語（入れる）
        entries: [old, revisedNew],
        basis: { what: 'ai' as const, why: 'ai' as const, nowAi: false },
      },
      {
        id: 'w2',
        termId: plain.termId,
        kind: 'trend' as const,
        field: 'society' as const,
        subject: 'term' as const,
        related: [],
        entries: [withReading],
        basis: { what: 'ai' as const, why: 'ai' as const, nowAi: false },
      },
    ]
    const pack = packFor(s.core, run, words, s.clock.now)
    expect(pack.entries).toEqual([withReading, revisedNew].sort((a, b) => (a.termId < b.termId ? -1 : 1)))
    expect(pack.entries.map((e) => e.termId)).not.toContain(old.termId)
    expect(pack.words.map((w) => w.termId)).toEqual([termIdOf('作り物の別の語'), plain.termId])
  })

  it('置いてすぐ照合済みになった下書き（2分未満）の数と、直した訳の種類を版の答えに出す', async () => {
    const s = await verifiedRun(2)
    seedMaterial(s.core, s.runId, 3)
    const saved = await s.call('topic_save_draft', { model: 'fake-writer-model', word: draftInput(3) })
    expect(saved.isError, saved.text).toBeUndefined()
    await s.call('topic_get_draft', { draft: 'd:03' })
    const checked = await s.call('topic_check_draft', {
      draft: 'd:03',
      model: 'fake-checker-model',
      claims: 3,
      patches: [{ path: 'why', find: '2割ほど', to: '3割ほど', why: 'number' }],
    })
    expect(checked.isError, checked.text).toBeUndefined()
    const ids = [...s.ids, 'd:03']
    await s.call('topic_add_words', { items: itemsOf(ids) })
    const r = await s.call('topic_add_edition', { order: ids })
    expect(r.text).toContain('確かめが早すぎる下書き: 1本')
    expect(r.text).toContain('照合のまとめ: 主張 11件・直した 1件（数字 1）・照合で外した 0本')
  })

  it('足していない下書き・この回で足していない言葉・同じ言葉の2回は断る。言葉が写しに無ければ断る', async () => {
    const s = await verifiedRun(4)
    await s.call('topic_add_words', { items: itemsOf(s.ids.slice(0, 3)) })
    const r = await s.call('topic_add_edition', { order: [...s.ids.slice(0, 2), s.ids[3], 'p:zzzzzzzz', s.ids[0]] })
    expect(r.isError).toBe(true)
    expect(r.text).toContain('order.2（d:04）: まだ足していない下書きです（先に topic_add_words）')
    expect(r.text).toContain('order.3（p:zzzzzzzz）: この回で足した言葉にありません')
    expect(r.text).toContain('order.4（d:01）: 同じ言葉が2回あります')
    expect(s.fake.record(OWNER, 'editions:2026-11-19-12')).toBeNull()
    // 下書きに覚えた言葉がクラウドに無い（書けたか分からないまま止まった時など）: 版も束も書かない
    const third = s.core.store.draft(s.runId, s.ids[2])!
    s.core.store.putDraft({
      ...third,
      topicId: '2026-11-19-12-zzzzzzzz',
      added: third.added!.replace(third.topicId!, '2026-11-19-12-zzzzzzzz'),
    })
    const gone = await s.call('topic_add_edition', { order: s.ids.slice(0, 3) })
    expect(gone.isError).toBe(true)
    expect(gone.text).toContain('order の言葉がクラウドにありません（p:zzzzzzzz）')
    expect(s.fake.record(OWNER, 'editions:2026-11-19-12')).toBeNull()
    expect(packsIn(s.fake)).toEqual([])
    expect(s.core.store.getRun(s.runId)!.done).toBe(false)
  })

  it('その枠の版がもうあれば（別の回が出した版）、版も束も足さない', async () => {
    const s = await verifiedRun(3)
    await s.call('topic_add_words', { items: itemsOf(s.ids) })
    const other = makeFakeEdition({ date: '2026-11-19', slot: '12', seed: 'other-run' })
    seedRecords(s.fake, fakeRecordsOf(other))
    s.core.store.putTask('mirror', s.core.now())
    await drainAlarms(s.core, s.clock)
    const before = packsIn(s.fake).length
    const r = await s.call('topic_add_edition', { order: s.ids })
    expect(r.isError).toBe(true)
    expect(r.text).toContain('この枠の版はもうあります（e:2026-11-19-12。11/19 12:00版）')
    expect(packsIn(s.fake)).toHaveLength(before)
  })
})

describe('また話題に（〔問I〕の A。コネクタが信号から作る）', () => {
  it('前に届けた語と同じ急上昇の語は、この版の言葉の外に「また話題に」の行（2つまで）。道しるべは表の物で、答えに出さない', async () => {
    const s = await verifiedRun(3)
    await s.call('topic_add_words', { items: itemsOf(s.ids) })
    await s.call('topic_add_edition', { order: s.ids })
    const firstIds = s.core.store
      .mirrorRows('topics')
      .map((r) => r.id)
      .sort()
    // 次の回（20:00版）: 前に届けた3語が急上昇に出た。知らない語の信号は入らない
    const next = await beginRun(s, jst(18, 16))
    for (const [i, term] of ['作り物の語1', '作り物の語2', '作り物の語3', '作り物の知らない語'].entries())
      seedSignal(s.core, next.runId, i + 1, { term })
    const ids = await verifiedWords(s, next.runId, next.call, [11, 12, 13])
    await next.call('topic_add_words', { items: itemsOf(ids) })
    const r = await next.call('topic_add_edition', { order: ids })
    expect(r.isError, r.text).toBeUndefined()
    expect(r.text).toContain('また話題に: 2行')
    expect(r.text).toContain('見た信号の数: 7（急上昇の語と読める発表）')
    expect(r.text).not.toContain(GUIDE_SENTINEL)
    expect(r.text).not.toContain('example.com/news')
    const edition = recordOf<Edition>(s.fake, 'editions:2026-11-19-20')
    expect(edition.again).toHaveLength(2)
    const [a0, a1] = edition.again
    expect(a0).toMatchObject({
      termId: termIdOf('作り物の語1'),
      term: '作り物の語1',
      at: '2026-11-19T09:30+09:00',
      articles: [
        {
          title: `作り物の記事の題 ${GUIDE_SENTINEL}-1`,
          outletName: `作り物の社 ${GUIDE_SENTINEL}`,
          url: `https://example.com/news/${GUIDE_SENTINEL}-1`,
        },
      ],
    })
    expect(a1.termId).toBe(termIdOf('作り物の語2'))
    // 一言は辞書の説明（前の言葉の一言で）、前の言葉は30日の内の版の言葉
    expect(Array.from(a0.oneLine).length).toBeLessThanOrEqual(60)
    expect(firstIds).toContain(a0.wordId)
    expect(edition.order.length).toBe(3)
  })

  it('知ってる語の信号は また話題に にしない。同じ日の前の版の語は書き直せない。道しるべの題が長すぎても切って入れ、URL の決まりに外れる物は落とす', async () => {
    const s = await verifiedRun(3)
    await s.call('topic_add_words', { items: itemsOf(s.ids) })
    await s.call('topic_add_edition', { order: s.ids })
    s.fake.putRecord(OWNER, 'knownTerms', {
      id: termIdOf('作り物の語2'),
      v: 1,
      createdAt: s.clock.now,
      updatedAt: s.clock.now,
      by: 'user',
      ai: null,
      term: '作り物の語2',
      asOf: null,
      on: true,
    } as never)
    s.core.store.putTask('mirror', s.core.now())
    await drainAlarms(s.core, s.clock)
    const next = await beginRun(s, jst(18, 16))
    seedSignal(s.core, next.runId, 1, {
      term: '作り物の語1',
      articles: [
        { title: `長い題 ${GUIDE_SENTINEL} ${'あ'.repeat(300)}`, outletName: '作り物の社', url: 'https://example.com/n/ok' },
        { title: '作り物の題', outletName: '作り物の社', url: 'http://example.com/n/plain-http' },
      ],
    })
    seedSignal(s.core, next.runId, 2, { term: '作り物の語2' })
    seedSignal(s.core, next.runId, 3, { term: '作り物の語3' })
    // 同じ日の 12:00版で届けた語の いま話題 の書き直しは、置く時に断る（版の また話題に の行にする）。前に届けた日は、日付ではなく版の id で
    // 前の版を見るので、同じ日の 12:00版の語も前に届けた語になる
    seedMaterial(s.core, next.runId, 13)
    const rewrite = await next.call('topic_save_draft', {
      model: 'fake-writer-model',
      word: draftInput(13, { word: { termId: termIdOf('作り物の語3') }, reading: 'つくりもののご' }),
    })
    expect(rewrite.isError).toBe(true)
    // 誤りの文は、書く係が書かない欄（prevDate）の名前を引かず、することを返す
    expect(rewrite.text).toContain(`- word: ${PREV_DATE_TEXT}`)
    expect(rewrite.text).not.toContain('prevDate')
    const ids = await verifiedWords(s, next.runId, next.call, [11, 12, 14])
    await next.call('topic_add_words', { items: itemsOf(ids) })
    const r = await next.call('topic_add_edition', { order: ids })
    expect(r.isError, r.text).toBeUndefined()
    const edition = recordOf<Edition>(s.fake, 'editions:2026-11-19-20')
    // 見た信号の数は、知ってる語の信号を落とした後の数（急上昇 2語＋読める発表 4件。知ってる語の信号も数えると、落とした数が答えと版に出る）
    expect(r.text).toContain('見た信号の数: 6（急上昇の語と読める発表）')
    expect(edition.candidateCount).toBe(6)
    expect(edition.again.map((a) => a.term)).toEqual(['作り物の語1', '作り物の語3'])
    expect(edition.again[0].articles).toHaveLength(1)
    expect(Array.from(edition.again[0].articles[0].title).length).toBe(200)
    expect(edition.again[0].articles[0].url).toBe('https://example.com/n/ok')
    expect(r.text).not.toContain(GUIDE_SENTINEL)
  })

  it('次の日の版の回で、前の日に いま話題 で届けた語を置くと、30日の決まりを言う決まった文（PREV_DATE_TEXT）で断る', async () => {
    const s = await verifiedRun(3)
    await s.call('topic_add_words', { items: itemsOf(s.ids) })
    await s.call('topic_add_edition', { order: s.ids })
    // 次の日（11/20）の 12:00版の回
    const next = await beginRun(s, jst(10, 16, 20))
    seedMaterial(s.core, next.runId, 13)
    const rewrite = await next.call('topic_save_draft', {
      model: 'fake-writer-model',
      word: draftInput(13, { word: { termId: termIdOf('作り物の語3') }, reading: 'つくりもののご' }),
    })
    expect(rewrite.isError).toBe(true)
    expect(rewrite.text).toContain(`- word: ${PREV_DATE_TEXT}`)
    expect(PREV_DATE_TEXT).toContain(`前に届けた日から${RETENTION_DAYS}日あけた時だけ書き直します`)
    expect(PREV_DATE_TEXT).toContain('定番の言葉としては書き直しません')
    expect(rewrite.text).not.toContain('prevDate')
  })

  it('30日あけて再び急上昇した いま話題 の語は書き直せて（前にも の日が付く）、この版で書き直した語は また話題に にしない', async () => {
    const s = await verifiedRun(3)
    await s.call('topic_add_words', { items: itemsOf(s.ids) })
    await s.call('topic_add_edition', { order: s.ids })
    // 31日後の 12:00版（前の版は写しの30日の外。届けた語の表は消えない）
    const later = await beginRun(s, jst(10, 16, 50))
    seedSignal(s.core, later.runId, 1, { term: '作り物の語1', pubDate: 'Sat, 19 Dec 2026 00:30:00 +0000' })
    seedSignal(s.core, later.runId, 2, { term: '作り物の語2', pubDate: 'Sat, 19 Dec 2026 00:40:00 +0000' })
    const ids = await verifiedWords(s, later.runId, later.call, [21, 22, 1], (n) =>
      n === 1
        ? draftInput(1, {
            word: { termId: termIdOf('作り物の語1') },
            trigger: 'c0051',
            related: [1, 2, 3, 4, 5].map((k) => ({
              termId: termIdOf(`作り物の関連1の${k}`),
              line: fill('作り物の一行の説明で、', 30),
            })),
          })
        : draftInput(n),
    )
    await later.call('topic_add_words', { items: itemsOf(ids) })
    const r = await later.call('topic_add_edition', { order: ids })
    expect(r.isError, r.text).toBeUndefined()
    const edition = recordOf<Edition>(s.fake, 'editions:2026-12-20-12')
    expect(edition.again.map((a) => a.term)).toEqual(['作り物の語2'])
    expect(edition.again[0]).toMatchObject({ wordId: null, at: '2026-12-19T09:40+09:00' })
    const word = s.core.store
      .mirrorRows('topics')
      .map((row) => recordOf<WordItem>(s.fake, row.name))
      .find((w) => w.termId === termIdOf('作り物の語1') && w.editionId === '2026-12-20-12')!
    expect(word.prevDate).toBe('2026-11-19')
    // 書き直した語の届けた日は新しくなる
    expect(s.core.dictionary.delivered(termIdOf('作り物の語1'))!.date).toBe('2026-12-20')
  })

  it('定番で届けた語は、30日より前でも いま話題 として書き直さない（届けた語の表の種類で見る。頼み5。置く・照合・足すのどこでも断る）', async () => {
    const s = await draftSetup()
    const staple = (n: number) => draftInput(n, { kind: 'staple', trigger: { staple: 'field', from: null } })
    const ids = await verifiedWords(s, s.runId, s.call, [1, 2, 3], (n) => (n === 1 ? staple(1) : draftInput(n)))
    await s.call('topic_add_words', { items: itemsOf(ids) })
    const e = await s.call('topic_add_edition', { order: ids })
    expect(e.isError, e.text).toBeUndefined()
    expect(s.core.dictionary.deliveredKinds(termIdOf('作り物の語1'))).toEqual(new Set(['staple']))
    const rewrite = (n: number) =>
      draftInput(n, {
        word: { termId: termIdOf(`作り物の語${n}`) },
        related: [1, 2, 3, 4, 5].map((k) => ({
          termId: termIdOf(`作り物の関連${n}の${k}`),
          line: fill('作り物の一行の説明で、', 30),
        })),
      })
    // 31日後の回: 定番で届けた語の いま話題 の書き直しは、置く時に断る（照合・足す時まで残さない）
    const later = await beginRun(s, jst(10, 16, 50))
    seedMaterial(s.core, later.runId, 1)
    const saved = await later.call('topic_save_draft', { model: WRITER, word: rewrite(1) })
    expect(saved.isError).toBe(true)
    expect(saved.text).toContain(`- word: ${STAPLE_AGAIN_TEXT}`)
    expect(s.core.store.drafts(later.runId)).toEqual([])
    // いま話題で届けた語は、30日あければ書き直せる（同じ回の語2）
    const words = await verifiedWords(s, later.runId, later.call, [21, 22, 2], (n) => (n === 2 ? rewrite(2) : draftInput(n)))
    // 照合の後に、定番で届けた語になった（ほかの回が届けた形を、表に直に書く）: 足す時の組み立て直しでも同じに断る
    s.core.store.transaction(() =>
      s.core.dictionary.applyDelivered('2026-11-20-12', '2026-11-20', 1, [
        { termId: termIdOf('作り物の語2'), kind: 'staple', field: 'society', subject: 'term', related: [] },
      ]),
    )
    const r = await later.call('topic_add_words', { items: itemsOf(words) })
    expect(r.text).toContain('言葉を足しました: 2語')
    expect(r.text).toContain('d:03: 定番で届けた語は、いま話題としても書き直しません')
    expect(r.text).toContain(`word: ${STAPLE_AGAIN_TEXT}`)
  })

  it('また話題に の行は、表の道しるべをもう一度決まりに通し（壊れた行も切る・落とす）、版の決まりに合わない行だけを外す（ほかの行は残す）', async () => {
    const s = await verifiedRun(3)
    await s.call('topic_add_words', { items: itemsOf(s.ids) })
    await s.call('topic_add_edition', { order: s.ids })
    const next = await beginRun(s, jst(18, 16))
    const c1 = seedSignal(s.core, next.runId, 1, { term: '作り物の語1' })
    seedSignal(s.core, next.runId, 2, { term: '作り物の語2' })
    // 入れる時の決まり（putGuideLinks）を通らずに表へ入った道しるべ（長い題・http の URL・題の無い物）
    const raw = (n: number, title: string, url: string) =>
      s.core.store.sql.run(
        'INSERT INTO guide_links (run_id, cid, n, title, outlet_name, url) VALUES (?, ?, ?, ?, ?, ?)',
        next.runId,
        c1,
        n,
        title,
        '作り物の社',
        url,
      )
    raw(5, `壊れた題 ${GUIDE_SENTINEL} ${'あ'.repeat(260)}`, 'https://example.com/n/long')
    raw(6, '作り物の題', 'http://example.com/n/plain-http')
    raw(7, '', 'https://example.com/n/no-title')
    const ids = await verifiedWords(s, next.runId, next.call, [11, 12, 13])
    await next.call('topic_add_words', { items: itemsOf(ids) })
    const r = await next.call('topic_add_edition', { order: ids })
    expect(r.isError, r.text).toBeUndefined()
    expect(r.text).toContain('また話題に: 2行')
    expect(r.text).not.toContain(GUIDE_SENTINEL)
    const edition = recordOf<Edition>(s.fake, 'editions:2026-11-19-20')
    expect(edition.again.map((a) => a.term)).toEqual(['作り物の語1', '作り物の語2'])
    // 入れた時の道しるべ1件と、長い題を切った1件（http の URL・題の無い物は落とす）
    const arts = edition.again[0].articles
    expect(arts.map((a) => a.url)).toEqual([`https://example.com/news/${GUIDE_SENTINEL}-1`, 'https://example.com/n/long'])
    expect(Array.from(arts[1].title).length).toBe(200)
  })

  it('againErrorRows: また話題に の行の誤りは行の番号だけを返し（外すのはその行だけ）、並びそのものの誤りは全部', () => {
    expect(againErrorRows([{ path: 'order', code: 'rule', message: '…' }])).toBeNull()
    expect(
      againErrorRows([
        { path: 'again[1].oneLine', code: 'plain', message: '…' },
        { path: 'again[1].term', code: 'plain', message: '…' },
        { path: 'order', code: 'rule', message: '…' },
      ]),
    ).toEqual(new Set([1]))
    expect(againErrorRows([{ path: 'again', code: 'count', message: '…' }])).toBe('all')
  })

  it('また話題に の1行が版の決まりに合わなくても、その行だけを外して版を出す（ほかの行は残す）', async () => {
    const s = await verifiedRun(3)
    await s.call('topic_add_words', { items: itemsOf(s.ids) })
    await s.call('topic_add_edition', { order: s.ids })
    const next = await beginRun(s, jst(18, 16))
    seedSignal(s.core, next.runId, 1, { term: '作り物の語1' })
    seedSignal(s.core, next.runId, 2, { term: '作り物の語2' })
    // 辞書の説明に URL が入った形（辞書は当てる時に確かめるので、引く所を直に替える）: その語の行の一言が決まりに合わない
    const get = s.core.dictionary.get.bind(s.core.dictionary)
    s.core.dictionary.get = (id: string) => {
      const e = get(id)
      return e && id === termIdOf('作り物の語1') ? { ...e, explanation: '作り物の説明 https://example.com/x' } : e
    }
    const ids = await verifiedWords(s, next.runId, next.call, [11, 12, 13])
    await next.call('topic_add_words', { items: itemsOf(ids) })
    const r = await next.call('topic_add_edition', { order: ids })
    expect(r.isError, r.text).toBeUndefined()
    expect(r.text).toContain('また話題に: 1行')
    expect(r.text).not.toContain('example.com/x')
    const edition = recordOf<Edition>(s.fake, 'editions:2026-11-19-20')
    expect(edition.again.map((a) => a.term)).toEqual(['作り物の語2'])
  })
})

describe('作れなかった印（topic_add_edition_fail）', () => {
  it('印を足し、回の物を消す。同じ枠の版があれば断る', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    const r = await s.call('topic_add_edition_fail', { reasonKind: 'no-sources', reason: '読める資料が足りない' })
    expect(r.isError, r.text).toBeUndefined()
    const id = editionFailIdOf({
      editionId: '2026-11-19-12',
      runId: s.runId,
      reasonKind: 'no-sources',
      reason: '読める資料が足りない',
    })
    expect(r.text).toContain(`作れなかった印を足しました: ${id}`)
    expect(r.text).toContain('この回で足した訂正: 0件')
    expect(s.fake.record(OWNER, `editionFails:${id}`)).not.toBeNull()
    expect(s.core.store.materials(s.runId)).toEqual([])
    expect(s.core.store.getRun(s.runId)!.done).toBe(true)

    const t = await draftSetup({ now: s.clock.now + 60_000, fake: new FakeFirebase() })
    const e = makeFakeEdition({ date: '2026-11-19', slot: '12', seed: 'taken' })
    seedRecords(t.fake, fakeRecordsOf(e))
    t.core.store.putTask('mirror', t.core.now())
    await drainAlarms(t.core, t.clock)
    const refused = await t.call('topic_add_edition_fail', { reasonKind: 'timeout', reason: '作り物の時間切れ' })
    expect(refused.isError).toBe(true)
    expect(refused.text).toContain('この枠の版はもうあります（e:2026-11-19-12）')
  })
})

describe('試しの回（足す道具は確かめだけ）', () => {
  it('言葉も版も束もクラウドに書かず、足すと何件かを返す。門に届かなくても知らせるだけ。届けた語の表も書かない。版の確かめの後に回の物を消す', async () => {
    const s = await verifiedRun(2, { kind: 'trial' })
    const r = await s.call('topic_add_words', { items: itemsOf(s.ids) })
    expect(r.isError, r.text).toBeUndefined()
    expect(r.text).toContain('試しの回なので、クラウドには何も書きません（足すと: 言葉 2語）')
    expect(r.text).toContain('版の回なら断ります: 照合済み 2語（数の門は3語）')
    const e = await s.call('topic_add_edition', { order: s.ids })
    expect(e.isError, e.text).toBeUndefined()
    expect(e.text).toContain(
      '試しの回なので、クラウドには何も書きません（出すと: e:2026-11-19-12（11/19 12:00版）・言葉 2語・辞書の束（語 12・届けた言葉 2））',
    )
    expect(e.text).toContain('版の回なら断ります（版の言葉は3語から出せます（order 2語））')
    expect(s.commits).toEqual([])
    expect(s.core.store.deliveredCounts()).toEqual({ words: 0, links: 0, deepen: 0 })
    expect(s.core.dictionary.get(termIdOf('作り物の語1'))).toBeNull()
    expect(s.core.store.getRun(s.runId)!.done).toBe(true)
    expect(s.core.store.drafts(s.runId)).toEqual([])
    expect((await s.call('topic_add_edition_fail', { reasonKind: 'other', reason: '作り物' })).text).toContain(
      'この回は終わりました',
    )
  })
})

describe('書き込みの日枠の残し', () => {
  it('言葉・版・辞書の束が残す日枠は quota.ts の WRITE_RESERVE の1か所（core.ts も同じ値を出す。作れなかった印と訂正の分）', () => {
    expect(CORE_WRITE_RESERVE).toBe(WRITE_RESERVE)
    expect(WRITE_RESERVE).toBe(30)
  })

  it('日枠の残りが少ない時、言葉は断り、作れなかった印は足せる', async () => {
    const rec = recordingFake()
    const s = await draftSetup({ fake: rec.fake, config: { fetch: rec.fetch, config: { dailyWriteBudget: 32 } } })
    const ids = await verifiedWords(s, s.runId, s.call, [1, 2, 3])
    const r = await s.call('topic_add_words', { items: itemsOf(ids) })
    expect(r.isError).toBe(true)
    expect(r.text).toContain('書き込み枠が足りません')
    expect(rec.commits).toEqual([])
    const f = await s.call('topic_add_edition_fail', { reasonKind: 'quota', reason: '作り物の枠の不足' })
    expect(f.isError, f.text).toBeUndefined()
    expect(rec.commits).toHaveLength(1)
  })
})
