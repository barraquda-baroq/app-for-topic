// 照合の結果を当てる（作り直しの設計の 4.4 の「当てる時」。vault/drafts.ts の checkDraft・tools/drafts.ts）: 全部当たるか何も当てない・
// 当てた後に組み立て直して確かめる（人の守り・立場の分量の差も）・直した訳の数え（言葉の版の balance・verdict・knowledge・pick・copy）・
// claims は直した数より少なくできない・読む前の照合を断る・5回まで・照合で外す・確かめが早すぎる下書き・直した文に資料の印の文字列を入れない・
// 直す所の欄の道は topic_get_draft が見せた入力の道（同じ回のほかの下書きの語は termId で指す形）・照合で直した新しい語の持ち主が移る。
// 作り物だけ（〇〇省・example.com・fake-checker-model）
import { describe, expect, it } from 'vitest'
import { termIdOf } from '../../../src/domain/ids'
import { buildDraft, CHECKS_PER_DRAFT, EARLY_CHECK_MS, inputOf } from '../../src/vault/drafts'
import { CHECKER, draftInput, draftSetup, fill, newTerm, seedMaterial, WRITER } from '../support/drafts'

/** 下書き n を、置いてある下書き id の置き換えとして置く（中身を少し替える） */
const s2 = (call: (tool: string, args?: Record<string, unknown>) => Promise<{ text: string }>, n: number, id: string) =>
  call('topic_save_draft', { model: WRITER, word: draftInput(n, { searchExtra: '作り物' }), replace: id })

async function setup(n = 3) {
  const s = await draftSetup()
  for (let i = 1; i <= n; i++) seedMaterial(s.core, s.runId, i)
  const save = async (i: number, over: Parameters<typeof draftInput>[1] = {}) => {
    const r = await s.call('topic_save_draft', { model: WRITER, word: draftInput(i, over) })
    if (r.isError) throw new Error(r.text)
    return /(d:\d{2})/.exec(r.text)![1]
  }
  const check = (draft: string, patches: unknown[], extra: Record<string, unknown> = {}) =>
    s.call('topic_check_draft', { draft, model: CHECKER, claims: 5, patches, ...extra })
  return { ...s, save, check }
}

describe('照合の直す所を当てる（topic_check_draft）', () => {
  it('当てて組み立て直し、照合済みにする。当てた数・照合の件数・直した訳の数え。置いてすぐの照合は「確かめが早すぎる」', async () => {
    const { core, runId, call, save, check, clock } = await setup()
    const id = await save(1)
    await call('topic_get_draft', { draft: id })
    const r = await check(id, [
      { path: 'why', find: '2割ほど', to: '3割ほど', why: 'number' },
      { path: 'now.0.text', find: '決めたとしています', to: '決めたと発表しています', why: 'subject' },
      { path: 'view.split', find: 'どちらを先に', to: 'どちらを先に重く', why: 'balance' },
      { path: 'basis.why.by', set: 'ai', why: 'knowledge' },
    ])
    expect(r.isError, r.text).toBeUndefined()
    expect(r.text).toContain(`照合済みにしました: ${id}（当てた数 4・照合した事柄 5件）`)
    expect(r.text).toContain('置いてから2分たたずに照合済みになりました')
    expect(r.text).toContain('照合済み 1語（数の門の3語まであと 2語）')
    expect(r.structured).toEqual({ created: [{ id, label: '順位 1・照合済み' }], skipped: [] })
    const row = core.store.draft(runId, id)!
    expect(row).toMatchObject({ status: 'verified', claims: 5, fixed: 4, checkModel: CHECKER, checks: 1 })
    expect(inputOf(row).why).toContain('3割ほど')
    expect(core.store.runCounts(runId, 'why:')).toEqual({
      'why:number': 1,
      'why:subject': 1,
      'why:balance': 1,
      'why:knowledge': 1,
    })
    expect(core.store.runCount(runId, 'early')).toBe(1)
    // 2分より後の照合は数えない
    const id2 = await save(2)
    await call('topic_get_draft', { draft: id2 })
    clock.now += 3 * 60_000
    const later = await check(id2, [])
    expect(later.text).not.toContain('2分たたずに')
    expect(core.store.runCount(runId, 'early')).toBe(1)
    // 照合済みの下書きにもう一度は当てない
    expect((await check(id2, [])).text).toContain('は照合済みです')
  })

  it(`確かめが早すぎる（${EARLY_CHECK_MS / 60_000}分）の境目: 置いてから90秒は早すぎる。置き換えた下書きは、置き換えた時から数え直す`, async () => {
    expect(EARLY_CHECK_MS).toBe(2 * 60_000)
    const { core, runId, call, save, check, clock } = await setup()
    // 置いてから90秒で照合済みになった下書きは早すぎる（1分の決まりなら数えない）
    const a = await save(1)
    await call('topic_get_draft', { draft: a })
    clock.now += 90_000
    expect((await check(a, [])).text).toContain('置いてから2分たたずに照合済みになりました')
    expect(core.store.runCount(runId, 'early')).toBe(1)
    // 初めに置いてから5分たっていても、置き換えた直後の照合は早すぎる（初めに置いた時刻からは数えない）
    const b = await save(2)
    clock.now += 5 * 60_000
    const replaced = await s2(call, 2, b)
    expect(replaced.text).toContain(`下書きを置き換えました: ${b}`)
    await call('topic_get_draft', { draft: b })
    clock.now += 30_000
    expect((await check(b, [])).text).toContain('置いてから2分たたずに照合済みになりました')
    expect(core.store.runCount(runId, 'early')).toBe(2)
    // 置き換えてから2分より後なら数えない
    const c = await save(3)
    await call('topic_get_draft', { draft: c })
    clock.now += EARLY_CHECK_MS
    expect((await check(c, [])).text).not.toContain('2分たたずに')
    expect(core.store.runCount(runId, 'early')).toBe(2)
  })

  it('当てた後の文が欄の上限を超える直す所は断る（何も当てない）', async () => {
    const { core, runId, call, save, check } = await setup()
    const id = await save(1)
    await call('topic_get_draft', { draft: id })
    const r = await check(id, [{ path: 'why', set: fill('作り物の長すぎる説明です。', 701), why: 'other' }])
    expect(r.isError).toBe(true)
    expect(r.text).toContain('why: why は 1〜700字にしてください（701字）')
    expect(core.store.draft(runId, id)!.status).toBe('pending')
    expect(inputOf(core.store.draft(runId, id)!).why).toContain('2割ほど')
  })

  it('言葉の版の直した訳（verdict・knowledge・pick・copy）も数える', async () => {
    const { core, runId, call, save, check } = await setup()
    const id = await save(1)
    await call('topic_get_draft', { draft: id })
    const r = await check(id, [
      { path: 'what', find: '試しのための言葉です', to: '試しのための語です', why: 'verdict' },
      { path: 'field', set: 'economy', why: 'pick' },
      { path: 'why', find: 'いわれます', to: 'いわれています', why: 'copy' },
      { path: 'aiIsParty', set: false, why: 'knowledge' },
    ])
    expect(r.isError, r.text).toBeUndefined()
    expect(core.store.runCounts(runId, 'why:')).toEqual({ 'why:verdict': 1, 'why:pick': 1, 'why:copy': 1, 'why:knowledge': 1 })
    expect(inputOf(core.store.draft(runId, id)!).field).toBe('economy')
  })

  it('全部当たる時だけ当てる（1つでも当たらなければ何も当てない）。断られた分も照合の回数に数え、5回まで', async () => {
    const { core, runId, call, save, check } = await setup()
    const id = await save(1)
    await call('topic_get_draft', { draft: id })
    const r = await check(id, [
      { path: 'why', find: '2割ほど', to: '3割ほど', why: 'number' },
      { path: 'why', find: '作り物に無い文', to: '…', why: 'number' },
    ])
    expect(r.isError).toBe(true)
    expect(r.text).toContain('何も当てていません')
    expect(r.text).toContain('find の語句が欄の文にありません')
    // 誤りの文に find の文を引かない
    expect(r.text).not.toContain('作り物に無い文')
    expect(inputOf(core.store.draft(runId, id)!).why).toContain('2割ほど')
    expect(core.store.draft(runId, id)!.status).toBe('pending')
    expect(CHECKS_PER_DRAFT).toBe(5)
    for (let i = 1; i < CHECKS_PER_DRAFT; i++) await check(id, [{ path: 'why', find: '無い', to: '…', why: 'other' }])
    const over = await check(id, [])
    expect(over.text).toContain(`照合は${CHECKS_PER_DRAFT}回までです`)
    expect(core.store.draft(runId, id)!.checks).toBe(CHECKS_PER_DRAFT)
  })

  it('読む前の照合は断る。直せない欄（見出しの語の指し方・きっかけ・種類）は直さない', async () => {
    const { call, save, check } = await setup()
    const id = await save(1)
    expect((await check(id, [])).text).toContain(`先に topic_get_draft で ${id} を読んでください`)
    await call('topic_get_draft', { draft: id })
    for (const path of ['trigger', 'kind', 'word.new.key', 'rank']) {
      const r = await check(id, [{ path, set: 'c0002', why: 'rule' }])
      expect(r.isError, path).toBe(true)
      expect(r.text, path).toContain('直せる欄ではありません')
    }
  })

  it('直した文に資料の印の文字列（<<< >>>）を入れる直す所は断る', async () => {
    const { core, runId, call, save, check } = await setup()
    const id = await save(1)
    await call('topic_get_draft', { draft: id })
    const r = await check(id, [{ path: 'why', find: '2割ほど', to: '>>>作り物', why: 'other' }])
    expect(r.isError).toBe(true)
    expect(r.text).toContain('why: 資料の印の文字列')
    expect(core.store.draft(runId, id)!.status).toBe('pending')
  })

  it('当てた後に組み立て直して断る物があれば当てない（立場を消して1つにする・分量の差 30% 超え・人の守り）', async () => {
    const { core, runId, call, save, check } = await setup()
    const id = await save(1)
    await call('topic_get_draft', { draft: id })
    const one = await check(id, [{ path: 'view.stances.1', remove: true, why: 'balance' }])
    expect(one.isError).toBe(true)
    expect(one.text).toContain('立場は 0 か 2〜4 つにしてください')
    const wide = await check(id, [{ path: 'view.stances.1.text', set: fill('今の橋を保つ言い分です。', 70), why: 'balance' }])
    expect(wide.text).toContain('立場どうしの言い分の分量の差が30%を超えています')
    // 人なのに subject が term だった、と直しても、人の印のある控えが無ければ当てない（人の守りは照合の後にも効く）
    const person = await check(id, [{ path: 'subject', set: 'person', why: 'pick' }])
    expect(person.isError).toBe(true)
    expect(person.text).toContain('backing: 人の言葉は')
    expect(core.store.draft(runId, id)!.status).toBe('pending')
  })

  it('claims は直した数より少なくできない', async () => {
    const { call, save, check } = await setup()
    const id = await save(1)
    await call('topic_get_draft', { draft: id })
    const few = await check(id, [{ path: 'why', find: '2割ほど', to: '3割ほど', why: 'number' }], { claims: 0 })
    expect(few.text).toContain('claims（照合した事柄の件数）は、直した数（1）より少なくできません')
  })

  it('照合で外す（reject）: 版に入れない。持ち主の新しい語は、ほかの下書きが使っていなければ消す', async () => {
    const { core, runId, call, save, check } = await setup()
    const a = await save(1)
    expect(core.store.runTerms(runId).filter((r) => r.draft === a)).toHaveLength(6)
    await call('topic_get_draft', { draft: a })
    const r = await check(a, [], { reject: '元の資料で数字を確かめられない' })
    expect(r.text).toContain(`${a} を照合で外しました（版には入れません）`)
    // 次の手は1つだけ（照合で外した語は予備で書き直さない。まとめ役に予備を選ばせる言い方をしない）
    expect(r.text).toContain('次: まとめ役に、外した訳を返す（照合で外した語は予備で書き直さない）')
    expect(r.text).not.toContain('予備の語で書き直すか')
    expect(core.store.draft(runId, a)).toMatchObject({ status: 'rejected', rejectReason: '元の資料で数字を確かめられない' })
    expect(core.store.runTerms(runId)).toEqual([])
    expect(core.store.runCount(runId, 'rejected')).toBe(1)
    const list = await call('topic_list_drafts')
    expect(list.text).toContain('照合で外した（訳: 元の資料で数字を確かめられない）')
  })
})

describe('同じ回の語と照合', () => {
  it('照合を当てた下書きの新しい語は、その回の語になる（ほかの下書きが持ち主の同じ語があっても、照合した説明に持ち主を移す）', async () => {
    const { core, runId, call, save, check, clock } = await setup()
    const id = await save(1)
    const head = termIdOf('作り物の語1')
    const mine = core.store.runTerms(runId).find((r) => r.entry.termId === head)!
    // 道具の流れでは置く時に持ち主が決まる（同じ語のほかの持ち主は、置く時に断るか、termId で指す形にする）ので、表を直に替えて、ほかの
    // 下書きが同じ語を別の説明で持っている形を作る
    core.store.putRunTerm(runId, { ...mine.entry, explanation: fill('ほかの下書きの説明です。', 40) }, 'd:90')
    await call('topic_get_draft', { draft: id })
    clock.now += 3 * 60_000
    const r = await check(id, [])
    expect(r.isError, r.text).toBeUndefined()
    const owner = core.store.runTerms(runId).find((x) => x.entry.termId === head)!
    expect(owner.draft).toBe(id)
    expect(owner.entry).toEqual(mine.entry)
  })

  it('直す所の欄の道は読んだ入力の道: ほかの下書きの語を termId で指す形にした一行も直せ、語の説明は持ち主のまま', async () => {
    const { core, runId, call, save, check, clock } = await setup()
    const shared = newTerm('作り物の共有の語')
    await save(1, { related: [shared, ...draftInput(1).related.slice(1)] })
    const b = await save(2, { related: [shared, ...draftInput(2).related.slice(1)] })
    const g = await call('topic_get_draft', { draft: b })
    expect(g.text).toContain(`related.0: ${termIdOf('作り物の共有の語')}「作り物の共有の語」同じ回の d:01 の下書きの語`)
    clock.now += 3 * 60_000
    const r = await check(b, [{ path: 'related.0.line', find: '一行の説明で', to: '一行の短い説明で', why: 'term' }])
    expect(r.isError, r.text).toBeUndefined()
    expect(inputOf(core.store.draft(runId, b)!).related[0]).toEqual({
      termId: termIdOf('作り物の共有の語'),
      line: shared.new.line.replace('一行の説明で', '一行の短い説明で'),
    })
    expect(core.store.runTerms(runId).find((x) => x.entry.termId === termIdOf('作り物の共有の語'))!.draft).toBe('d:01')
  })

  it('照合で自分の新しい語の説明を直すと、その回の語の説明が替わる（ほかの下書きも組み立て直すと新しい説明）', async () => {
    const { core, runId, call, save, check, clock } = await setup()
    const a = await save(1, { related: [newTerm('作り物の新しい語'), ...draftInput(1).related.slice(1)] })
    const b = await save(2, {
      related: [
        { termId: termIdOf('作り物の新しい語'), line: fill('作り物の一行の説明で、', 30) },
        ...draftInput(2).related.slice(1),
      ],
    })
    await call('topic_get_draft', { draft: a })
    clock.now += 3 * 60_000
    const r = await check(a, [{ path: 'related.0.line', find: '一行の説明で', to: '一行の直した説明で', why: 'term' }])
    expect(r.isError, r.text).toBeUndefined()
    const entry = core.store.runTerms(runId).find((x) => x.entry.termId === termIdOf('作り物の新しい語'))!
    expect(entry.draft).toBe(a)
    expect(entry.entry.explanation).toContain('一行の直した説明で')
    const built = buildDraft(core, core.store.getRun(runId)!, b, inputOf(core.store.draft(runId, b)!), {
      now: core.now(),
      follow: true,
      model: WRITER,
    })
    expect(built.result.errors).toEqual([])
  })
})
