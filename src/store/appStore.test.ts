// 端末の中のデータの入れ物（docs/SPEC.md の 7.8 の「端末の表」・「画面の状態の持ち方」・7.4・16.2 の 7）: 起動の時にアプリの記録と版の
// 一覧だけを読む・既読と「知ってる」を付ける関数（重なり無し・30件まで・その版の言葉だけ・30日の外の版・新しい形の記録・上限を超える
// 記録は書かない・知らない欄を残す）・端末への書き込みと送信待ちが一緒・3層（保存の前も画面に出す・保存中の変更を重ねる・届いた変更と
// 3者マージ）・期限で消した物をメモリからも外す・版を開く（言葉は版ごとに読む・そろうまで前の版・欠けた言葉を直接読む・訂正を言葉に付ける・
// 出典の社の一覧の差し替え・直せない言葉（段階2までの話題 v: 1）は落として版を出す・また話題に の前の言葉）・別のタブの書き込みを読み直す・
// 保存できない時。保存先（Dexie。fake-indexeddb）は本物。1つの版は5語（作り物の版 src/test/fixtures/fakeEditions.ts）。
// 画面の読む口（作り直しの設計の 3.1・3.4・3.5）: loadWordView（網つき）・wordsByTerm・catchUpTargets・loadCatchUp・editionRows（語の並び）
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPersistence, type AnyRecord, type Change, type Persistence } from '../db/persistence'
import { correctionIdOf, termIdOf } from '../domain/ids'
import { pressKnownTerm } from '../domain/known'
import type { CorrectionRecord, EditionFail, KnownTerm, ReadMark, WordItem } from '../domain/types'
import { FAKE_OUTLETS } from '../test/fixtures/fakeOutlets'
import { fakeRecordsOf, makeFakeEdition, makeFakeMonth, type FakeEdition, type FakeMonth } from '../test/fixtures/fakeEditions'
import {
  applyRemoteChanges,
  catchUpTargets,
  editionRows,
  expireLocalRecords,
  flushNow,
  getRawUserRecords,
  initStore,
  isKnown,
  know,
  loadCatchUp,
  loadEditionView,
  loadWordView,
  markRead,
  markSeen,
  noteSyncDownloaded,
  onExternalSave,
  openEdition,
  reloadFromDisk,
  resetStoreForTests,
  setTopicFetcher,
  setTopicOutlets,
  unknow,
  useApp,
  wordsByTerm,
  type EditionRow,
  type EditionView,
} from './appStore'

/** 2026-11-15 12:00（日本時間） */
const T0 = Date.UTC(2026, 10, 15, 3, 0)
const TODAY = makeFakeEdition({ date: '2026-11-15', slot: '12', seed: 'store-today' })
const YESTERDAY = makeFakeEdition({ date: '2026-11-14', slot: '20', seed: 'store-yesterday' })

let stores: Persistence[] = []

beforeEach(() => {
  // 時計だけを止める（端末の中の保存 fake-indexeddb は setImmediate・setTimeout で進むので、本物のまま）
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0)
})

afterEach(() => {
  resetStoreForTests()
  for (const p of stores) p.close()
  stores = []
  vi.useRealTimers()
})

function newDb(name = `store-${Math.random().toString(36).slice(2)}`): Persistence {
  const p = createPersistence(name)
  stores.push(p)
  return p
}

const asChange = (table: Change['table'], record: unknown): Change => ({
  table,
  id: (record as { id: string }).id,
  record: record as AnyRecord,
})

/** 版をクラウドから受け取った物として端末に入れる（辞書の束は端末に入らない） */
async function receive(p: Persistence, ...eds: FakeEdition[]): Promise<void> {
  await p.applyRemote(eds.flatMap((e) => fakeRecordsOf(e).map((r) => asChange(r.table, r.record))))
}

async function started(prepare?: (p: Persistence) => Promise<void>): Promise<Persistence> {
  const p = newDb()
  await prepare?.(p)
  await initStore(p)
  await openEdition(null)
  return p
}

function readMark(editionId: string, patch: Partial<ReadMark> & Record<string, unknown> = {}): ReadMark {
  return {
    id: editionId,
    v: 1,
    createdAt: T0 - 1000,
    updatedAt: T0 - 1000,
    by: 'user',
    ai: null,
    editionId,
    topicIds: [],
    seen: false,
    ...patch,
  }
}

const press = (key: string, asOf: string | null = '2026-11') => ({ termId: termIdOf(key), term: key, asOf })

function correction(topicId: string, text: string, createdAt: number): CorrectionRecord {
  return {
    id: correctionIdOf({ topicId, text }),
    v: 1,
    createdAt,
    by: 'connector',
    ai: 'claude',
    model: 'fake-writer-model',
    runId: 'r-fake-correction',
    topicId,
    editionId: topicId.slice(0, 13),
    text,
  }
}

const ready = (v: EditionView | null) => {
  if (v?.kind !== 'ready') throw new Error(`版を出せません: ${v?.kind ?? 'null'}`)
  return v
}

describe('起動（端末の中のアプリの記録と版の一覧だけを読む）', () => {
  it('アプリの記録・版の一覧・作れなかった印を表示用に直して持つ。端末の記録は受け取ったまま（知らない欄・新しい形の版も消さない）', async () => {
    const known = { ...pressKnownTerm(null, press('〇〇法'), T0 - 5000), note: '新しい版のアプリが足した欄' }
    const fail: EditionFail = {
      id: '2026-11-14-12-abcdefgh',
      v: 1,
      createdAt: T0 - 9000,
      by: 'connector',
      ai: 'claude',
      model: 'fake-writer-model',
      runId: 'r-fake',
      editionId: '2026-11-14-12',
      reasonKind: 'quota',
      reason: '使用量の上限に届きました',
    }
    const newer = { ...YESTERDAY.edition, id: '2026-11-13-20', date: '2026-11-13', v: 2 }
    await started(async (p) => {
      await receive(p, TODAY, YESTERDAY)
      await p.applyRemote([asChange('editionFails', fail), asChange('editions', newer), asChange('knownTerms', known)])
    })
    const s = useApp.getState()
    expect(s.status).toBe('ready')
    expect(s.editions.map((e) => e.id)).toEqual([YESTERDAY.edition.id, TODAY.edition.id])
    expect(s.newerEditions).toEqual(['2026-11-13-20'])
    expect(s.editionFails.map((f) => f.reasonKind)).toEqual(['quota'])
    expect(s.user.knownTerms[known.id]).toMatchObject({ term: '〇〇法', on: true, asOf: '2026-11' })
    expect(getRawUserRecords().knownTerms[known.id]).toEqual(known)
  })
})

describe('既読・「知ってる」を付ける（docs/SPEC.md の 7.4）', () => {
  it('言葉を読んだ: 重なり無しで足し、端末への書き込みと送信待ちへの積み込みは一緒（保存の前も画面に出す）', async () => {
    const p = await started()
    const [a, b] = TODAY.edition.order
    const r1 = markRead(TODAY.edition.id, a)
    expect(r1).toMatchObject({ ok: true, changed: true })
    // 保存の前: 画面には出ていて、端末と送信待ちにはまだ無い
    expect(useApp.getState()).toMatchObject({ saveStatus: 'pending' })
    expect(useApp.getState().user.reads[TODAY.edition.id].topicIds).toEqual([a])
    expect(await p.outboxCount()).toBe(0)
    expect(await flushNow()).toBe(true)
    expect(useApp.getState().saveStatus).toBe('saved')
    expect((await p.loadUserRecords()).reads[TODAY.edition.id]).toMatchObject({ topicIds: [a], seen: false, by: 'user' })
    expect([...(await p.outboxKeys())]).toEqual([`reads/${TODAY.edition.id}`])
    // 同じ言葉をもう一度: 書かない
    expect(markRead(TODAY.edition.id, a)).toMatchObject({ ok: true, changed: false })
    expect(useApp.getState().saveStatus).toBe('saved')
    // 別の言葉・版の一覧を見た
    markRead(TODAY.edition.id, b)
    markSeen(TODAY.edition.id)
    await flushNow()
    expect((await p.loadUserRecords()).reads[TODAY.edition.id]).toMatchObject({ topicIds: [a, b], seen: true })
    // 見た版は戻さない（seen を付けない呼び方でも true のまま）
    markRead(TODAY.edition.id, TODAY.edition.order[2])
    expect(useApp.getState().user.reads[TODAY.edition.id].seen).toBe(true)
  })

  it('起動の前は付けない', () => {
    expect(markRead(TODAY.edition.id, null)).toEqual({ ok: false, reason: 'not-ready' })
    expect(know(press('〇〇法'))).toEqual({ ok: false, reason: 'not-ready' })
  })

  it('ほかの版の言葉・形の違う版・30日の外の版・新しい形の既読には付けない', async () => {
    const newer = readMark(YESTERDAY.edition.id, { v: 2 as 1 })
    await started((p) =>
      p.save({ knownTerms: {}, reads: {} }, { knownTerms: {}, reads: { [newer.id]: newer } }).then(() => undefined),
    )
    expect(markRead(TODAY.edition.id, YESTERDAY.edition.order[0])).toEqual({ ok: false, reason: 'invalid' })
    expect(markRead('2026-11-15', null)).toEqual({ ok: false, reason: 'invalid' })
    // 2026-10-16 の版は、2026-11-15 には30日の外（11/15 の 0時から 10/16 の版が消える）
    expect(markRead('2026-10-16-20', null, { seen: true })).toEqual({ ok: false, reason: 'expired' })
    expect(markRead('2026-10-17-12', null, { seen: true })).toMatchObject({ ok: true })
    expect(markRead(YESTERDAY.edition.id, YESTERDAY.edition.order[0])).toEqual({ ok: false, reason: 'newer' })
  })

  it('読んだ言葉は30件まで（ルールの上限。それより多くは足さない）', async () => {
    const ids = Array.from({ length: 30 }, (_, i) => `${TODAY.edition.id}-${String(i).padStart(8, 'a')}`)
    await started(async (p) => {
      await p.save(
        { knownTerms: {}, reads: {} },
        { knownTerms: {}, reads: { [TODAY.edition.id]: readMark(TODAY.edition.id, { topicIds: ids }) } },
      )
    })
    expect(markRead(TODAY.edition.id, `${TODAY.edition.id}-zzzzzzzz`)).toMatchObject({ ok: true, changed: false })
    expect(useApp.getState().user.reads[TODAY.edition.id].topicIds).toHaveLength(30)
  })

  it('「知ってる」を押す・外す: asOf は新しい方のまま（古い言葉で押しても戻らない）、外しても記録は消さない、知らない欄は残す', async () => {
    const law = press('〇〇法', '2026-12')
    const p = await started(async (db) => {
      const prev = { ...pressKnownTerm(null, { ...law, asOf: '2026-10' }, T0 - 5000), on: false, note: '知らない欄' }
      await db.save({ knownTerms: {}, reads: {} }, { knownTerms: { [law.termId]: prev }, reads: {} })
    })
    expect(know(law)).toMatchObject({ ok: true, changed: true, record: { on: true, asOf: '2026-12' } })
    // 古い言葉（2026-11 の説明）で押しても、2026-12 のまま。中身が同じなので書かない
    expect(know({ ...law, asOf: '2026-11' })).toMatchObject({ ok: true, changed: false })
    const user = useApp.getState().user
    expect(isKnown(user, law.termId, '2026-11')).toBe(true)
    expect(isKnown(user, law.termId, '2027-01')).toBe(false)
    expect(unknow(law.termId)).toMatchObject({ ok: true, changed: true, record: { on: false, asOf: '2026-12' } })
    expect(isKnown(useApp.getState().user, law.termId, null)).toBe(false)
    expect(unknow(law.termId)).toMatchObject({ ok: true, changed: false })
    await flushNow()
    const disk = (await p.loadUserRecords()).knownTerms[law.termId] as KnownTerm & { note?: string }
    expect(disk).toMatchObject({ on: false, asOf: '2026-12', term: '〇〇法', note: '知らない欄' })
    expect([...(await p.outboxKeys())]).toEqual([`knownTerms/${law.termId}`])
  })

  it('「知ってる」も、上限を超える記録・新しい形の記録・無い記録は書かない', async () => {
    const newer = { ...pressKnownTerm(null, press('〇〇市'), T0 - 5000), v: 2 }
    await started(async (db) => {
      await db.save({ knownTerms: {}, reads: {} }, { knownTerms: { [newer.id]: newer as unknown as KnownTerm }, reads: {} })
    })
    const long = 'あ'.repeat(41)
    expect(know({ termId: termIdOf(long), term: long, asOf: null })).toMatchObject({ ok: false, reason: 'invalid' })
    expect(know({ termId: 'x', term: '〇〇', asOf: null })).toMatchObject({ ok: false, reason: 'invalid' })
    expect(know(press('〇〇市'))).toEqual({ ok: false, reason: 'newer' })
    expect(unknow(termIdOf('△△県'))).toEqual({ ok: false, reason: 'missing' })
    expect(useApp.getState().saveStatus).toBe('saved')
  })
})

describe('3層（端末の記録・まだ保存していない変更・表示用の写し）', () => {
  it('保存している間に付けた既読は、保存の後に重ねて、もう一度保存する', async () => {
    const p = await started()
    const [a, b] = TODAY.edition.order
    markRead(TODAY.edition.id, a)
    const saving = flushNow()
    // 保存が端末の中の記録を書いている間に、もう1つ読む
    await Promise.resolve()
    await Promise.resolve()
    markRead(TODAY.edition.id, b)
    expect(await saving).toBe(true)
    expect(useApp.getState().user.reads[TODAY.edition.id].topicIds).toEqual([a, b])
    expect(useApp.getState().saveStatus).toBe('pending')
    await flushNow()
    expect(useApp.getState().saveStatus).toBe('saved')
    expect((await p.loadUserRecords()).reads[TODAY.edition.id]).toMatchObject({ topicIds: [a, b] })
  })

  it('クラウドの変更が届いたら、先にこのタブの変更を保存してから3者マージする（既読の seen はどちらかが true・topicIds は足し合わせ）', async () => {
    const p = await started()
    const [a, b] = TODAY.edition.order
    markRead(TODAY.edition.id, a)
    const cloud = readMark(TODAY.edition.id, { topicIds: [b], seen: true, updatedAt: T0 - 10 })
    const written = await applyRemoteChanges([asChange('reads', cloud)])
    expect(written).toHaveLength(1)
    // 並びの順は 3者マージ（src/sync/merge.ts の mergeList）の決まりのまま
    const shown = useApp.getState().user.reads[TODAY.edition.id]
    expect([...shown.topicIds].sort()).toEqual([a, b].sort())
    expect(shown.seen).toBe(true)
    expect(useApp.getState().saveStatus).toBe('saved')
    // 合わせた中身はクラウドと違うので、送信待ちに残る（base はクラウドの内容）。画面と端末は同じ中身
    const [row] = await p.readOutbox(10)
    expect(row).toMatchObject({ table: 'reads', base: cloud, local: { topicIds: shown.topicIds, seen: true } })
  })

  it('クラウドの変更で、表示している版の一覧・作れなかった印も替わる（版の記録が届くと版を出す）', async () => {
    await started()
    expect(useApp.getState().opened).toEqual({ follow: true, view: null, waiting: null })
    await applyRemoteChanges(fakeRecordsOf(TODAY).map((r) => asChange(r.table, r.record)))
    await openEdition(null)
    expect(useApp.getState().editions.map((e) => e.id)).toEqual([TODAY.edition.id])
    expect(ready(useApp.getState().opened.view).words).toHaveLength(5)
  })
})

describe('期限で消す（docs/SPEC.md の 7.8 の「端末の中で消す」）', () => {
  it('30日の外の版・既読を、端末（送信待ちも）とメモリから一緒に外す', async () => {
    const old = makeFakeEdition({ date: '2026-10-15', slot: '20', seed: 'store-old' })
    const p = await started(async (db) => {
      await receive(db, old, TODAY)
      await db.save({ knownTerms: {}, reads: {} }, { knownTerms: {}, reads: { [old.edition.id]: readMark(old.edition.id) } })
    })
    expect(useApp.getState().user.reads[old.edition.id]).toBeTruthy()
    expect(await p.outboxCount()).toBe(1)
    const out = await expireLocalRecords('2026-10-17')
    expect(out.outbox).toEqual([`reads/${old.edition.id}`])
    expect(useApp.getState().user.reads[old.edition.id]).toBeUndefined()
    expect(useApp.getState().editions.map((e) => e.id)).toEqual([TODAY.edition.id])
    expect(await p.outboxCount()).toBe(0)
    expect(await p.topicsOfEdition(old.edition.id)).toEqual([])
  })
})

describe('版を開く（言葉は版ごとに読む。docs/SPEC.md の 7.8 の「版を出す条件」）', () => {
  it('トップはいちばん新しい出せる版。言葉は order の順で、訂正はその言葉に足された順で付く', async () => {
    const first = TODAY.edition.order[0]
    const c1 = correction(first, '基準の日の値は 100 ではなく 1,000 でした', T0 - 2000)
    const c2 = correction(first, '発表の日は 15日ではなく 14日でした', T0 - 1000)
    await started(async (p) => {
      await receive(p, YESTERDAY, TODAY)
      await p.applyRemote([asChange('corrections', c2), asChange('corrections', c1)])
    })
    const opened = useApp.getState().opened
    expect(opened.follow).toBe(true)
    const view = ready(opened.view)
    expect(view.editionId).toBe(TODAY.edition.id)
    expect(view.words.map((w) => w.id)).toEqual(TODAY.edition.order)
    expect(view.words.map((w) => w.word)).toEqual(TODAY.topics.map((t) => t.word))
    expect(view.newerWords).toEqual([])
    expect(view.corrections[first].map((c) => c.text)).toEqual([c1.text, c2.text])
    expect(view.corrections[TODAY.edition.order[1]]).toEqual([])
    expect(opened.waiting).toBeNull()
  })

  it('いちばん新しい版の言葉がそろうまでは前の版を出したまま（待っている版を知らせる）。そろったら替える', async () => {
    const late = TODAY.topics.slice(3)
    await started(async (p) => {
      await receive(p, YESTERDAY)
      await p.applyRemote([...TODAY.topics.slice(0, 3).map((t) => asChange('topics', t)), asChange('editions', TODAY.edition)])
    })
    let opened = useApp.getState().opened
    expect(ready(opened.view).editionId).toBe(YESTERDAY.edition.id)
    expect(opened.waiting).toBe(TODAY.edition.id)
    await applyRemoteChanges(late.map((t) => asChange('topics', t)))
    await openEdition(null)
    opened = useApp.getState().opened
    expect(ready(opened.view).editionId).toBe(TODAY.edition.id)
    expect(opened.waiting).toBeNull()
  })

  it('最初の受け取りが終わっても欠けている言葉は、直接読む（版ごとに1回）。クラウドにも無ければ、そろっている言葉だけで出す', async () => {
    const lost = TODAY.edition.order.slice(3)
    await started(async (p) => {
      await p.applyRemote([...TODAY.topics.slice(0, 3).map((t) => asChange('topics', t)), asChange('editions', TODAY.edition)])
    })
    const fetch = vi.fn(async (ids: readonly string[]) => ({ found: [], missing: [...ids] }))
    setTopicFetcher(fetch)
    await openEdition(null)
    // 最初の受け取りが終わるまでは読まない
    expect(fetch).not.toHaveBeenCalled()
    expect(useApp.getState().opened).toMatchObject({ view: null, waiting: TODAY.edition.id })
    noteSyncDownloaded(true)
    await vi.waitFor(() => expect(useApp.getState().opened.view?.kind).toBe('ready'))
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(lost)
    const view = ready(useApp.getState().opened.view)
    expect(view.words).toHaveLength(3)
    expect(view.missing).toEqual(lost)
    await openEdition(null)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('選んだ版を開く: 無い版・30日の外の版・新しい形の版はそう返す', async () => {
    const old = makeFakeEdition({ date: '2026-10-16', slot: '12', seed: 'store-expired' })
    const newer = { ...YESTERDAY.edition, id: '2026-11-13-12', date: '2026-11-13', slot: '12', v: 2 }
    await started(async (p) => {
      await receive(p, old, YESTERDAY)
      await p.applyRemote([asChange('editions', newer)])
    })
    await openEdition(YESTERDAY.edition.id)
    expect(useApp.getState().opened.follow).toBe(false)
    expect(ready(useApp.getState().opened.view).editionId).toBe(YESTERDAY.edition.id)
    expect((await loadEditionView(old.edition.id)).kind).toBe('expired')
    expect((await loadEditionView('2026-11-12-20')).kind).toBe('none')
    expect((await loadEditionView(newer.id)).kind).toBe('newer')
    // トップに戻す（付いていく）
    await openEdition(null)
    expect(useApp.getState().opened).toMatchObject({ follow: true, view: { editionId: YESTERDAY.edition.id } })
  })

  it('出典の社の一覧を作り物に差し替えると、example.com の出典がリンクになる（ふだんの一覧ではリンクにしない）', async () => {
    await started((p) => receive(p, TODAY))
    const links = () =>
      ready(useApp.getState().opened.view)
        .words.flatMap((w) => w.sources)
        .map((s) => s.link)
    expect(links().every((l) => l === null)).toBe(true)
    setTopicOutlets(FAKE_OUTLETS)
    await openEdition(null)
    expect(links().some((l) => l?.startsWith('https://example.com/'))).toBe(true)
    // 受け取った記録は変えない
    const raw = await stores[0].getTopics(TODAY.edition.order)
    expect(raw).toEqual(TODAY.topics)
  })

  it('直せない言葉（段階2までの話題 v: 1・見出しの語の無い記録）は落として版を出す。新しい形の言葉（v: 3）は newerWords に id だけ', async () => {
    const [w1, w2, w3, w4, w5] = TODAY.topics
    // 段階2までの話題の形（v: 1。見出しの語 word が無く、headline・summary を持つ）。本番には無いが、端末に残っていても版を出す
    const stage2 = {
      id: w2.id,
      v: 1,
      createdAt: w2.createdAt,
      by: 'connector',
      ai: 'claude',
      model: 'fake-writer-model',
      runId: w2.runId,
      editionId: w2.editionId,
      rank: 2,
      headline: '〇〇市の新しい橋が開通',
      summary: '作り物の段階2の話題です。',
      threadId: w2.id,
    }
    const noWord = { ...w3, word: '' }
    const newer = { ...w5, v: 3 }
    const p = await started(async (db) => {
      await receive(db, TODAY)
      await db.applyRemote([asChange('topics', stage2), asChange('topics', noWord), asChange('topics', newer)])
    })
    const view = ready(useApp.getState().opened.view)
    expect(view.editionId).toBe(TODAY.edition.id)
    expect(view.words.map((w) => w.id)).toEqual([w1.id, w4.id])
    expect(view.newerWords).toEqual([w5.id])
    expect(view.missing).toEqual([])
    // 1本ずつ読んでも同じ（段階2までの話題・見出しの語の無い記録は none、新しい形は newer）
    expect(await loadWordView(w2.id)).toEqual({ kind: 'none' })
    expect(await loadWordView(w3.id)).toEqual({ kind: 'none' })
    expect(await loadWordView(w5.id)).toEqual({ kind: 'newer' })
    // 受け取った記録は変えない（端末には段階2の形のまま）
    expect((await p.getTopics([w2.id]))[0]).toEqual(stage2)
  })

  it('言葉が全部直せない版も、版としては出す（言葉は0語）', async () => {
    await started(async (db) => {
      await receive(db, TODAY)
      await db.applyRemote(TODAY.topics.map((t) => asChange('topics', { ...t, v: 1 })))
    })
    const view = ready(useApp.getState().opened.view)
    expect(view.words).toEqual([])
    expect(view.newerWords).toEqual([])
  })
})

describe('別のタブ・アカウントの切り替え・保存できない時', () => {
  it('別のタブが書いた既読・届いた版を、読み直して出す（中身が同じ記録は前の参照のまま。30日の言葉の写しは作り直す）', async () => {
    const name = `store-tabs-${Math.random().toString(36).slice(2)}`
    const p = newDb(name)
    await initStore(p)
    know(press('〇〇法'))
    await flushNow()
    const before = useApp.getState().user.knownTerms
    // 30日の内の言葉の写しを、版の無い時に一度作っておく
    const head = TODAY.topics[0]
    expect(await wordsByTerm([head.termId])).toEqual({ [head.termId]: null })
    // 別のタブ（同じ端末の DB）
    const other = newDb(name)
    const prev = await other.loadUserRecords()
    await other.save(prev, { ...prev, reads: { [TODAY.edition.id]: readMark(TODAY.edition.id, { seen: true }) } })
    await receive(other, TODAY)
    expect(await reloadFromDisk()).toBe(true)
    const s = useApp.getState()
    expect(s.user.reads[TODAY.edition.id].seen).toBe(true)
    expect(s.user.knownTerms).toBe(before)
    expect(ready(s.opened.view).editionId).toBe(TODAY.edition.id)
    // 読み直すと、覚えた写しを捨てる（別のタブが受け取った言葉が、網・wordsByTerm・版の一覧の語の並びに出る）
    expect((await wordsByTerm([head.termId]))[head.termId]?.id).toBe(head.id)
    expect((await editionRows(T0, true))[0]).toMatchObject({ kind: 'edition', words: TODAY.topics.map((t) => t.word) })
  })

  it('別のタブの知らせ（BroadcastChannel の topic-studio-sync）で、送るきっかけを知らせ、端末の中を読み直す（自分の知らせでは読まない）', async () => {
    const name = `store-channel-${Math.random().toString(36).slice(2)}`
    const p = newDb(name)
    await initStore(p)
    const external = vi.fn()
    onExternalSave(external)
    // 別のタブ（同じ端末の DB）が既読を書いて知らせる
    const other = newDb(name)
    const prev = await other.loadUserRecords()
    await other.save(prev, { ...prev, reads: { [TODAY.edition.id]: readMark(TODAY.edition.id, { seen: true }) } })
    const tab = new BroadcastChannel('topic-studio-sync')
    const heard: unknown[] = []
    tab.onmessage = (ev: MessageEvent) => heard.push(ev.data)
    try {
      tab.postMessage({ from: '別のタブ' })
      await vi.waitFor(() => expect(useApp.getState().user.reads[TODAY.edition.id]?.seen).toBe(true))
      expect(external).toHaveBeenCalledTimes(1)
      // このタブが書いた時は、別のタブへ知らせる（中身はこのタブの印だけ）
      know(press('〇〇法'))
      await flushNow()
      await vi.waitFor(() => expect(heard).toHaveLength(1))
      expect(Object.keys(heard[0] as object)).toEqual(['from'])
      expect(external).toHaveBeenCalledTimes(1)
    } finally {
      tab.close()
    }
  })

  it('アカウントを切り替えて Claude の記録の写しを消したら、版の一覧・30日の言葉の写しも空にする（アプリの記録は残す）', async () => {
    const p = await started((db) => receive(db, TODAY))
    know(press('〇〇法'))
    await flushNow()
    const head = TODAY.topics[0]
    expect((await wordsByTerm([head.termId]))[head.termId]?.id).toBe(head.id)
    await p.markAllDirty()
    await reloadFromDisk()
    expect(useApp.getState().editions).toEqual([])
    expect(useApp.getState().opened.view).toBeNull()
    expect(Object.keys(useApp.getState().user.knownTerms)).toEqual([termIdOf('〇〇法')])
    // 前のアカウントの言葉を、網・wordsByTerm に残さない（覚えた30日の言葉の写しも捨てる）
    expect(await wordsByTerm([head.termId])).toEqual({ [head.termId]: null })
  })

  it('端末に書けない時は false で終わり、少し後で書き直す。クラウドの変更も反映しない（エンジンが後でやり直す）', async () => {
    const real = newDb()
    let fails = true
    const p: Persistence = {
      ...real,
      save: (prev, next) => (fails ? Promise.reject(new Error('容量が足りません')) : real.save(prev, next)),
    }
    await initStore(p)
    markRead(TODAY.edition.id, TODAY.edition.order[0])
    expect(await flushNow()).toBe(false)
    expect(useApp.getState()).toMatchObject({ saveStatus: 'error', saveError: '容量が足りません' })
    await expect(applyRemoteChanges([asChange('reads', readMark(TODAY.edition.id, { seen: true }))])).rejects.toThrow(
      '保存できないため',
    )
    // 書けるようになれば保存する（画面の既読は消えていない）
    fails = false
    expect(useApp.getState().user.reads[TODAY.edition.id].topicIds).toEqual([TODAY.edition.order[0]])
    expect(await flushNow()).toBe(true)
    expect(useApp.getState().saveStatus).toBe('saved')
  })
})

// ---------- 画面の読む口（作り直しの設計の 3.1・3.3・3.4・3.5。段階2の 1.8・1.9・4.1） ----------

/** 2026-11-15 14:10（日本時間。E2E・見本の時刻） */
const T_1410 = Date.UTC(2026, 10, 15, 5, 10)
/** 2026-11-15 20:00（日本時間）から m 分 */
const at20 = (m: number) => Date.UTC(2026, 10, 15, 11, m)
/** 2026-12-13 14:00（日本時間）。11/13 の版が30日の外、11/14 からは30日の内 */
const LATE = Date.UTC(2026, 11, 13, 5, 0)
/**
 * 11/13 12:00版〜11/15 12:00版（11/14 12:00版は作れなかった印だけ）。30日の網: 11/15 12:00版の4位は 11/14 20:00版の1位のつながる言葉を
 * 掘り下げた語、5位のつながる言葉に 11/14 20:00版の2位の語、1位のつながる言葉に、まだ見出しにしていない語。また話題に は 11/13 20:00版の1位
 */
const MONTH = makeFakeMonth({ until: '2026-11-15', untilSlot: '12', days: 3, seed: 'store-stage2' })

async function receiveMonth(p: Persistence, month: FakeMonth = MONTH): Promise<void> {
  await p.applyRemote(
    fakeRecordsOf(month)
      .filter((r) => r.table !== 'termPacks')
      .map((r) => asChange(r.table, r.record)),
  )
}

async function startedWithMonth(prepare?: (p: Persistence) => Promise<void>): Promise<Persistence> {
  vi.setSystemTime(T_1410)
  const p = await started(async (db) => {
    await receiveMonth(db)
    await prepare?.(db)
  })
  setTopicOutlets(FAKE_OUTLETS)
  await openEdition(null)
  return p
}

const editionOf = (id: string) => MONTH.editions.find((e) => e.edition.id === id)!
const wordOf = (id: string): WordItem => MONTH.editions.flatMap((e) => e.topics).find((t) => t.id === id)!
const NEWEST = editionOf('2026-11-15-12')
const SECOND = editionOf('2026-11-14-20')

const readyWord = async (id: string, opts: { now?: number } = {}) => {
  const v = await loadWordView(id, opts)
  if (v.kind !== 'ready') throw new Error(`言葉を出せません: ${v.kind}`)
  return v
}

describe('loadWordView（1つの言葉を id で読む）', () => {
  it('版の記録があり30日の内の言葉を、写し・その版・足された順の訂正で返す', async () => {
    await startedWithMonth()
    const twice = await readyWord(MONTH.scenes.corrections.twice)
    expect(twice.word.id).toBe(MONTH.scenes.corrections.twice)
    expect(twice.word.word).toBe(wordOf(MONTH.scenes.corrections.twice).word)
    expect(twice.edition.id).toBe(NEWEST.edition.id)
    expect(twice.corrections).toHaveLength(2)
    expect(twice.corrections[0].createdAt).toBeLessThan(twice.corrections[1].createdAt)
    const once = await readyWord(MONTH.scenes.corrections.once)
    expect(once.edition.id).toBe(SECOND.edition.id)
    expect(once.corrections.map((c) => c.text)).toEqual(
      MONTH.corrections.filter((c) => c.topicId === MONTH.scenes.corrections.once).map((c) => c.text),
    )
    // 出典のリンクは、今の社の一覧（作り物）で決める
    const first = await readyWord(NEWEST.topics[0].id)
    expect(first.word.sources.some((src) => src.link?.startsWith('https://example.com/'))).toBe(true)
    expect(first.corrections).toEqual([])
  })

  it('30日の外・端末に無い・版の記録の無い・order に無い言葉は none。言葉か版の記録が新しい形なら newer', async () => {
    const stray = { ...NEWEST.topics[3], id: '2026-11-15-12-zzzzzzzz' }
    const newerWord = { ...NEWEST.topics[4], v: 3 }
    const newerEdition = { ...SECOND.edition, v: 2 }
    await startedWithMonth(async (p) => {
      await p.applyRemote([asChange('topics', stray), asChange('topics', newerWord), asChange('editions', newerEdition)])
    })
    const oldest = MONTH.scenes.corrections.oldest
    expect((await loadWordView(oldest)).kind).toBe('ready')
    expect(await loadWordView(oldest, { now: LATE })).toEqual({ kind: 'none' })
    expect(await loadWordView('2026-11-15-12-aaaaaaaa')).toEqual({ kind: 'none' })
    expect(await loadWordView('2026-11-12-12-aaaaaaaa')).toEqual({ kind: 'none' })
    expect(await loadWordView(stray.id)).toEqual({ kind: 'none' })
    expect(await loadWordView('not-a-word')).toEqual({ kind: 'none' })
    expect(await loadWordView(newerWord.id)).toEqual({ kind: 'newer' })
    expect(await loadWordView(SECOND.topics[0].id)).toEqual({ kind: 'newer' })
  })

  it('端末の中を読む前は none', async () => {
    expect(await loadWordView(NEWEST.topics[0].id)).toEqual({ kind: 'none' })
  })

  it('コネクタなら断る形の言葉（作り物の extras の connectorRejects）も、落とさずに直して出す（AI の見方・進む先・きっかけの語を出さない）', async () => {
    const month = makeFakeMonth({
      until: '2026-11-15',
      untilSlot: '12',
      days: 3,
      seed: 'store-stage2',
      extras: ['connectorRejects'],
    })
    const { noView, noPaths } = month.scenes.extras!.connectorRejects!
    vi.setSystemTime(T_1410)
    await started((db) => receiveMonth(db, month))
    setTopicOutlets(FAKE_OUTLETS)
    await openEdition(null)
    const view = ready(useApp.getState().opened.view)
    expect(view.editionId).toBe(NEWEST.edition.id)
    expect(view.words.map((w) => w.id)).toEqual([...NEWEST.edition.order, noView, noPaths])
    expect(view.newerWords).toEqual([])
    const a = await readyWord(noView)
    expect(a.word.view).toBeNull()
    expect(a.word.trigger).toMatchObject({ kind: 'trends', term: null })
    const b = await readyWord(noPaths)
    expect(b.word.view?.stances).toHaveLength(3)
    expect(b.word.view?.paths).toBeNull()
    expect(view.words.at(-2)).toEqual(a.word)
    expect(view.words.at(-1)).toEqual(b.word)
  })
})

describe('言葉から言葉へ（loadWordView の網・wordsByTerm。作り直しの設計の 3.4）', () => {
  const { deepen, toWord, notYet } = MONTH.scenes.net

  it('前の言葉から: この語をつながる言葉に持つ、30日の内の前の版の言葉（古い版から）', async () => {
    await startedWithMonth()
    const v = await readyWord(deepen.wordId)
    expect(v.word.termId).toBe(deepen.termId)
    expect(v.net.backlinks.map((w) => w.id)).toEqual([deepen.fromWordId])
    expect(v.net.backlinks[0].word).toBe(wordOf(deepen.fromWordId).word)
    // 後の版の言葉は「前の言葉から」に入らない（11/14 20:00版の2位は、いちばん新しい版の5位のつながる言葉）
    const target = await readyWord(toWord.wordId)
    expect(wordOf(toWord.fromWordId).related.map((r) => r.termId)).toContain(target.word.termId)
    expect(target.net.backlinks.map((w) => w.id)).not.toContain(toWord.fromWordId)
    expect(target.net.backlinks.every((w) => w.editionId < target.word.editionId)).toBe(true)
    // 同じ版の言葉も「前の言葉から」に入らない（いちばん古い版の5位のつながる言葉に、同じ版の2位の語がある）
    const oldest = MONTH.editions[0]
    expect(oldest.topics[4].related.map((r) => r.termId)).toContain(oldest.topics[1].termId)
    expect((await readyWord(oldest.topics[1].id)).net.backlinks.map((w) => w.id)).not.toContain(oldest.topics[4].id)
  })

  it('つながる言葉の行き先: 30日の内にその語を見出しにした言葉があれば word、無ければ note（台帳は W7 まで無い）', async () => {
    await startedWithMonth()
    const mark = await readyWord(toWord.fromWordId)
    expect(mark.net.destinations[toWord.termId]).toEqual({ kind: 'word', wordId: toWord.wordId })
    const index = await readyWord(notYet.fromWordId)
    expect(index.net.destinations[notYet.termId]).toEqual({ kind: 'note', termId: notYet.termId })
    // つながる言葉は全部に行き先がある。見出しの語そのものは入れない
    for (const v of [mark, index]) {
      for (const r of v.word.related) expect(v.net.destinations[r.termId]).toBeDefined()
      expect(v.net.destinations[v.word.termId]).toBeUndefined()
    }
    // 掘り下げた語は、前の版の1位から見ると、いちばん新しい版の4位の詳細へ進む（新しい版の言葉でも、30日の内なら進む）
    const from = await readyWord(deepen.fromWordId)
    expect(from.net.destinations[deepen.termId]).toEqual({ kind: 'word', wordId: deepen.wordId })
  })

  it('本文の中の言葉の印の候補: つながる言葉 → 30日の内に見出しにした語（見出しの語そのものは入れない）。どれにも行き先がある', async () => {
    await startedWithMonth()
    const v = await readyWord(NEWEST.topics[0].id)
    const ids = v.net.terms.map((t) => t.termId)
    expect(ids.slice(0, v.word.related.length)).toEqual(v.word.related.map((r) => r.termId))
    expect(ids).not.toContain(v.word.termId)
    // 30日の内の版の見出しの語（作れた4版の5語。この語を除く）は全部入る
    for (const e of MONTH.editions) for (const t of e.topics) if (t.termId !== v.word.termId) expect(ids).toContain(t.termId)
    for (const id of ids) expect(v.net.destinations[id]).toBeDefined()
    // 見出しの語の印の候補は、30日の内の言葉の詳細へ進む
    const head = SECOND.topics[2]
    expect(v.net.destinations[head.termId]).toEqual({ kind: 'word', wordId: head.id })
  })

  it('30日の外の版・新しい形の版・新しい形の言葉は網に入れない', async () => {
    await startedWithMonth(async (p) => {
      await p.applyRemote([asChange('editions', { ...SECOND.edition, v: 2 })])
    })
    const mark = await readyWord(toWord.fromWordId)
    // 11/14 20:00版が新しい形の記録になったので、その版の2位の語へは進まない
    expect(mark.net.destinations[toWord.termId]).toEqual({ kind: 'note', termId: toWord.termId })
    expect((await readyWord(deepen.wordId)).net.backlinks).toEqual([])
    // 12/13 には 11/13 の版が30日の外
    const late = await readyWord(NEWEST.topics[0].id, { now: LATE })
    const oldest = MONTH.editions[0].topics[0]
    expect(late.net.terms.map((t) => t.termId)).not.toContain(oldest.termId)
    expect(late.net.destinations[oldest.termId]).toBeUndefined()
  })

  it('言葉が届く・消えると、網も読み直す（届いた言葉で、まだ見出しにしていない語が言葉の詳細へ進むようになる）', async () => {
    await startedWithMonth()
    expect((await readyWord(notYet.fromWordId)).net.destinations[notYet.termId]).toEqual({ kind: 'note', termId: notYet.termId })
    // 次の版（11/15 20:00版）で、その語を見出しにした言葉が届いた
    const next = makeFakeEdition({ date: '2026-11-15', slot: '20', seed: 'store-next' })
    const deepened = { ...next.topics[3], termId: notYet.termId }
    await applyRemoteChanges([asChange('topics', deepened), asChange('editions', next.edition)])
    expect((await readyWord(notYet.fromWordId)).net.destinations[notYet.termId]).toEqual({
      kind: 'word',
      wordId: deepened.id,
    })
    expect(await wordsByTerm([notYet.termId])).toMatchObject({ [notYet.termId]: { id: deepened.id } })
    // 端末の中で消すと（同じ時刻でも）、網からも外れる
    const oldest = MONTH.editions[0].topics[0]
    expect((await wordsByTerm([oldest.termId]))[oldest.termId]?.id).toBe(oldest.id)
    await expireLocalRecords('2026-11-14')
    expect(await wordsByTerm([oldest.termId])).toEqual({ [oldest.termId]: null })
    expect((await readyWord(notYet.fromWordId)).net.terms.map((t) => t.termId)).not.toContain(oldest.termId)
  })

  it('wordsByTerm: 語ごとに、30日の内にその語を見出しにしたいちばん新しい言葉（無い語は null）', async () => {
    await startedWithMonth()
    const head = NEWEST.topics[1]
    const byTerm = await wordsByTerm([head.termId, toWord.termId, notYet.termId, 't000000000000'])
    expect(Object.keys(byTerm)).toEqual([head.termId, toWord.termId, notYet.termId, 't000000000000'])
    expect(byTerm[head.termId]?.id).toBe(head.id)
    expect(byTerm[toWord.termId]?.id).toBe(toWord.wordId)
    expect(byTerm[notYet.termId]).toBeNull()
    expect(byTerm.t000000000000).toBeNull()
    // 端末の中を読む前は、どの語も null
    resetStoreForTests()
    expect(await wordsByTerm([head.termId])).toEqual({ [head.termId]: null })
  })

  it('同じ語が30日の内の2つの版にある時は新しい版の言葉: wordsByTerm・ほかの言葉からの行き先。古い方の網に自分の語は入らない', async () => {
    // 11/13 12:00版の3位の語を、11/14 20:00版の3位と同じ語にする（作り物の記録の語だけを替える）
    const newer = SECOND.topics[2]
    const older = { ...MONTH.editions[0].topics[2], termId: newer.termId }
    await startedWithMonth(async (p) => {
      await p.applyRemote([asChange('topics', older)])
    })
    expect((await wordsByTerm([newer.termId]))[newer.termId]?.id).toBe(newer.id)
    // ほかの言葉（いちばん新しい版の1位）から見ると、その語は新しい版の言葉へ進む（印の候補も1つ）
    const other = await readyWord(NEWEST.topics[0].id)
    expect(other.net.destinations[newer.termId]).toEqual({ kind: 'word', wordId: newer.id })
    expect(other.net.terms.filter((t) => t.termId === newer.termId)).toHaveLength(1)
    // 古い方の言葉の網には、自分の語（行き先・印の候補）を入れない。新しい方の「前の言葉から」にも古い方を入れない
    const old = await readyWord(older.id)
    expect(old.net.destinations[newer.termId]).toBeUndefined()
    expect(old.net.terms.map((t) => t.termId)).not.toContain(newer.termId)
    expect((await readyWord(newer.id)).net.backlinks.map((w) => w.id)).not.toContain(older.id)
  })

  it('網を作っても何も書かない（押した事・読んだ事は記録しない。D21）', async () => {
    const p = await startedWithMonth()
    await readyWord(toWord.fromWordId)
    await wordsByTerm([toWord.termId])
    expect(useApp.getState().saveStatus).toBe('saved')
    expect(await p.outboxCount()).toBe(0)
    expect(getRawUserRecords()).toEqual({ knownTerms: {}, reads: {} })
  })
})

describe('また話題に（EditionView の again。作り直しの設計の 2.6・3.2）', () => {
  it('前の言葉が30日の内に出せる行は wordId を残し、30日より前に届けた語の行は null のまま', async () => {
    await startedWithMonth()
    const view = ready(useApp.getState().opened.view)
    expect(view.editionId).toBe(MONTH.scenes.again.editionId)
    expect(view.again.map((a) => [a.termId, a.wordId])).toEqual([
      [MONTH.scenes.again.word.termId, MONTH.scenes.again.word.wordId],
      [MONTH.scenes.again.ledgerTermId, null],
    ])
    expect(view.again[0].oneLine).toBe(wordOf(MONTH.scenes.again.word.wordId).oneLine)
    expect(view.again[0].articles).toHaveLength(1)
    // 版の記録の写しは変えない
    expect(view.edition.again[0].wordId).toBe(MONTH.scenes.again.word.wordId)
  })

  it('前の言葉を出せない時（その版が新しい形・30日の外・端末に無い）は wordId を null にする（画面は言葉の箱）', async () => {
    const againId = MONTH.scenes.again.word.wordId
    const againEdition = editionOf(againId.slice(0, 13))
    await startedWithMonth(async (p) => {
      await p.applyRemote([asChange('editions', { ...againEdition.edition, v: 2 })])
    })
    expect(ready(useApp.getState().opened.view).again.map((a) => a.wordId)).toEqual([null, null])
    resetStoreForTests()
    await startedWithMonth()
    // 12/13 には前の言葉（11/13 の版）が30日の外
    const late = await loadEditionView(MONTH.scenes.again.editionId, { now: LATE })
    expect(late.kind === 'ready' && late.again.map((a) => a.wordId)).toEqual([null, null])
    // 前の言葉が端末に無い（版の記録はあるが、その言葉をまだ受け取っていない）
    resetStoreForTests()
    await startedWithMonth(async (p) => {
      await p.applyRemote([{ table: 'topics', id: againId, record: null }])
    })
    expect(await loadWordView(againId)).toEqual({ kind: 'none' })
    expect(ready(useApp.getState().opened.view).again.map((a) => a.wordId)).toEqual([null, null])
    // 前の言葉の版の記録が無い（期限で消した）
    resetStoreForTests()
    await startedWithMonth(async (p) => {
      await p.expireBefore('2026-11-14')
    })
    expect(ready(useApp.getState().opened.view).again.map((a) => a.wordId)).toEqual([null, null])
  })
})

describe('catchUpTargets・loadCatchUp（追いつき）', () => {
  it('最後に見た版より後で、出している版より前の版（新しい順）。付いていかない時・見た版が無い時は []', async () => {
    await startedWithMonth()
    const now = Date.now()
    expect(catchUpTargets(useApp.getState(), now)).toEqual([])
    expect(markSeen('2026-11-13-12').ok).toBe(true)
    // 作れなかった枠（11/14 12:00）は数えない
    expect(catchUpTargets(useApp.getState(), now)).toEqual(['2026-11-14-20', '2026-11-13-20'])
    expect(markSeen('2026-11-13-20').ok).toBe(true)
    expect(catchUpTargets(useApp.getState(), now)).toEqual(['2026-11-14-20'])
    await openEdition('2026-11-14-20')
    expect(catchUpTargets(useApp.getState(), now)).toEqual([])
  })

  it('loadCatchUp: 版ごとに読み、新しい版から・版の中は order の順。訂正を付ける。今の版・出せない版は飛ばす', async () => {
    await startedWithMonth()
    const ids = ['2026-11-14-20', '2026-11-13-20', '2026-11-13-12']
    const items = await loadCatchUp(ids)
    // 3版 × 5語（同じ語は無い）
    expect(items.map((i) => i.word.id)).toEqual(ids.flatMap((id) => editionOf(id).edition.order))
    expect(items.map((i) => i.edition.id)).toEqual(ids.flatMap((id) => Array(5).fill(id)))
    expect(items.filter((i) => i.corrections.length).map((i) => i.word.id)).toEqual([
      MONTH.scenes.corrections.once,
      MONTH.scenes.corrections.oldest,
    ])
    expect(await loadCatchUp(['2026-11-15-12', '2026-11-14-12', '2026-11-01-12'])).toEqual([])
  })

  it('同じ語（termId）は新しい版の1つ。今出している版にもある語は外す（作り直しの設計の 3.5）', async () => {
    const current = NEWEST.topics[0]
    const later = SECOND.topics[1]
    const older = editionOf('2026-11-13-20')
    await startedWithMonth(async (p) => {
      await p.applyRemote([
        // 11/13 20:00版の2位は今の版の1位と同じ語、3位は 11/14 20:00版の2位と同じ語（作り物の記録の語だけを替える）
        asChange('topics', { ...older.topics[1], termId: current.termId }),
        asChange('topics', { ...older.topics[2], termId: later.termId }),
      ])
    })
    const items = await loadCatchUp(['2026-11-14-20', '2026-11-13-20'])
    const got = items.map((i) => i.word.id)
    expect(got).toHaveLength(8)
    expect(got).not.toContain(older.topics[1].id)
    expect(got).not.toContain(older.topics[2].id)
    expect(got).toContain(later.id)
  })
})

describe('editionRows（版の一覧の行）', () => {
  const kinds = (rows: EditionRow[]) =>
    rows.map((r) => `${r.date}-${r.slot}:${r.kind}${r.kind === 'edition' && r.receiving ? '(受け取り中)' : ''}`)

  it('いちばん古い記録の枠から、時刻の上でいちばん新しい枠まで（新しい順）。作れなかった枠は理由と文。版の行は語の並び', async () => {
    await startedWithMonth()
    const rows = await editionRows(T_1410, true)
    expect(kinds(rows)).toEqual([
      '2026-11-15-12:edition',
      '2026-11-14-20:edition',
      '2026-11-14-12:failed',
      '2026-11-13-20:edition',
      '2026-11-13-12:edition',
    ])
    expect(rows[2]).toEqual({
      date: '2026-11-14',
      slot: '12',
      kind: 'failed',
      reasonKind: 'quota',
      reason: MONTH.editionFails[0].reason,
    })
    // 版の行は、見出しの語を order の順に（作り直しの設計の 3.5）
    expect(rows[0]).toEqual({
      date: '2026-11-15',
      slot: '12',
      kind: 'edition',
      editionId: '2026-11-15-12',
      receiving: false,
      words: NEWEST.topics.map((t) => t.word),
    })
    expect(rows[1]).toMatchObject({ kind: 'edition', words: SECOND.topics.map((t) => t.word) })
  })

  it('いちばん新しい枠に何も無い時は、30分たって同期が落ち着いてから「届いていません」。前の枠の抜けはすぐ', async () => {
    await startedWithMonth()
    expect(kinds(await editionRows(at20(29), true))[0]).toBe('2026-11-15-12:edition')
    expect(kinds(await editionRows(at20(40), false))[0]).toBe('2026-11-15-12:edition')
    expect(kinds(await editionRows(at20(30), true))[0]).toBe('2026-11-15-20:missing')
    // 次の日の 12:40 では、11/15 20:00 はもう前の枠（すぐ「届いていません」）、11/16 12:00 は30分たっている
    expect(kinds(await editionRows(Date.UTC(2026, 10, 16, 3, 40), false)).slice(0, 2)).toEqual([
      '2026-11-15-20:missing',
      '2026-11-15-12:edition',
    ])
  })

  it('新しい形の版・いちばん新しい枠の作れなかった印・言葉がそろわない版（受け取り中。語の並びは端末にある言葉だけ）', async () => {
    const newerWord = { ...NEWEST.topics[4], v: 3 }
    const p = await startedWithMonth(async (db) => {
      await db.applyRemote([
        asChange('editions', { ...editionOf('2026-11-13-20').edition, v: 2 }),
        asChange('editionFails', {
          ...MONTH.editionFails[0],
          id: '2026-11-15-20-ffffffff',
          editionId: '2026-11-15-20',
          reason: '',
        }),
      ])
    })
    // いちばん新しい版の言葉を2つ欠けさせて、受け取り中にする（端末の中だけ。受け取る前の形）。5位は新しい形の記録にする
    const stored = await p.getTopics(NEWEST.edition.order)
    expect(stored.every(Boolean)).toBe(true)
    const partial = {
      ...NEWEST.edition,
      order: [...NEWEST.edition.order.slice(0, 3), '2026-11-15-12-xxxxxxx1', NEWEST.edition.order[4], '2026-11-15-12-xxxxxxx2'],
    }
    await applyRemoteChanges([asChange('editions', partial), asChange('topics', newerWord)])
    const rows = await editionRows(at20(10), false)
    expect(kinds(rows)).toEqual([
      '2026-11-15-20:failed',
      '2026-11-15-12:edition(受け取り中)',
      '2026-11-14-20:edition',
      '2026-11-14-12:failed',
      '2026-11-13-20:newer',
      '2026-11-13-12:edition',
    ])
    expect(rows[0]).toMatchObject({ kind: 'failed', reason: null })
    // 新しい形の言葉の語は出さない
    expect(rows[1]).toMatchObject({ words: NEWEST.topics.slice(0, 3).map((t) => t.word) })
  })

  it('クラウドにも無いと分かった言葉は欠けに数えない', async () => {
    await startedWithMonth(async (db) => {
      await db.applyRemote([
        asChange('editions', { ...NEWEST.edition, order: [...NEWEST.edition.order, '2026-11-15-12-xxxxxxx1'] }),
      ])
    })
    expect(kinds(await editionRows(T_1410, true))[0]).toBe('2026-11-15-12:edition(受け取り中)')
    setTopicFetcher(async (ids) => ({ found: [], missing: [...ids] }))
    noteSyncDownloaded(true)
    await vi.waitFor(() => expect(ready(useApp.getState().opened.view).editionId).toBe('2026-11-15-12'))
    expect(kinds(await editionRows(T_1410, true))[0]).toBe('2026-11-15-12:edition')
  })

  it('言葉が届くと、行の語の並びも替わる（読んだ物を覚えたままにしない）', async () => {
    await startedWithMonth()
    expect((await editionRows(T_1410, true))[0]).toMatchObject({ words: NEWEST.topics.map((t) => t.word) })
    const renamed = { ...NEWEST.topics[0], word: '〇〇税' }
    await applyRemoteChanges([asChange('topics', renamed)])
    expect((await editionRows(T_1410, true))[0]).toMatchObject({
      words: ['〇〇税', ...NEWEST.topics.slice(1).map((t) => t.word)],
    })
    // 社の一覧を差し替えると、写しを作り直す（語の並びは同じ。wordsByTerm・網の言葉の出典のリンクは新しい一覧で決まる）
    const head = NEWEST.topics[0]
    const linked = async () =>
      ((await wordsByTerm([head.termId]))[head.termId]?.sources ?? []).some((src) => src.link?.startsWith('https://example.com/'))
    expect(await linked()).toBe(true)
    setTopicOutlets()
    expect((await editionRows(T_1410, true))[0]).toMatchObject({
      words: ['〇〇税', ...NEWEST.topics.slice(1).map((t) => t.word)],
    })
    expect(await linked()).toBe(false)
  })

  it('記録が1つも無ければ []。30日の外の記録は数えない', async () => {
    await started()
    expect(await editionRows(T_1410, true)).toEqual([])
    resetStoreForTests()
    await startedWithMonth()
    const rows = await editionRows(LATE, true)
    // 12/13 からは 11/13 の版が30日の外。11/14 12:00 の作れなかった印から 12/13 12:00 まで
    expect(rows.at(-1)).toMatchObject({ date: '2026-11-14', slot: '12', kind: 'failed' })
    expect(rows[0]).toMatchObject({ date: '2026-12-13', slot: '12', kind: 'missing' })
  })
})
