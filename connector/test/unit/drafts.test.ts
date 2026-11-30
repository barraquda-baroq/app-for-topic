// 言葉の下書き（作り直しの設計の 4.4・10.。vault/drafts.ts・vault/tools/drafts.ts）: 置く（組み立てて確かめる・断る物があれば置かない・
// 同じ中身は同じ下書き・照合の前だけ置き換え・1つの回に8本まで・資料の印の文字列を断る・入力の形に無い欄）・「置く時に断る物」を1つずつ
// （控え・refs・きっかけ・いま世界では・AI の見方・basis・同じ見出しの語・AI の知識の時点の無い回）・人の守り（〔問F〕の段・印の無い控えだけ・
// basis.what.by が ai と mixed・what の refs・1回に2人目・定番の人・急上昇だけを元にした人・芸能・スポーツの人の週の数）・誤りの文と道具の答えに
// 記事への道しるべ（題・社名・URL）・作り手の印が出ない（見張りの文字列）・読む（欄の道つき・資料の印で囲む・確かめる所の3段）・一覧。
// 作り物だけ（〇〇省・example.com・△△ 太郎・fake-writer-model）。決まりの文（guide/select.ts）は W4c まで読み込みで落ちるので差し替える
import { describe, expect, it, vi } from 'vitest'
import { termIdOf } from '../../../src/domain/ids'
import type { WordDraftInput } from '../../../src/domain/input'
import { WORD_NORMS } from '../../../src/domain/limits'
import { PERSON_STAGE_VALUES, type GuideArticle } from '../../../src/domain/types'
import { FAKE_TOPIC_SCENES, makeFakeEdition } from '../../../src/test/fixtures/fakeEditions'
import { fakeInputCasesOf } from '../../../src/test/fixtures/fakeInputs'
import { FAKE_CREDIT_OUTLETS, FAKE_MAKER, FAKE_MAKERS, FAKE_OUTLETS } from '../../../src/test/fixtures/fakeOutlets'
import type { ToolCallContext } from '../../src/vault/core'
import {
  buildDraft,
  DELIVERED_UNKNOWN_TEXT,
  DRAFTS_PER_RUN,
  inputOf,
  KNOWN_HEAD_TEXT,
  nameAppears,
  PERSON_STAGE,
  personMarkOf,
  personProblems,
  safeProblems,
  saveDraft,
  type PersonCheck,
} from '../../src/vault/drafts'
import { MARK_CLOSE, MARK_OPEN } from '../../src/vault/tools/common'
import {
  AI_AS_OF,
  cidOf,
  draftIdIn,
  draftInput,
  draftSetup,
  fill,
  newTerm,
  personInput,
  personName,
  personNoticeBody,
  quietFetchWork,
  seedMaterial,
  seedPerson,
  stubSignal,
  WRITER,
} from '../support/drafts'
import { FAKE_SOURCES } from '../support/fakeNews'

vi.mock('../../src/guide/select', async () => (await import('../support/guideStub')).selectGuideStub())

type Setup = Awaited<ReturnType<typeof draftSetup>>

/** 置いて、断られた時は誤りの文を返す */
async function save(s: Setup, word: unknown, extra: Record<string, unknown> = {}) {
  return s.call('topic_save_draft', { model: WRITER, word, ...extra })
}

/** 回の覚え書き（直に saveDraft を呼ぶ時。段を替えるテスト） */
const runOf = (s: Setup) => s.core.store.getRun(s.runId)!
const ctxOf = (s: Setup) => ({ now: s.clock.now }) as ToolCallContext

describe('下書きを置く（topic_save_draft）', () => {
  it('組み立てて確かめ、d:01 から置く。要点・次の手・structuredContent。クラウドには書かない。知らせる物は無い', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    const r = await save(s, draftInput(1))
    expect(r.isError, r.text).toBeUndefined()
    expect(r.text).toContain('下書きを置きました: d:01（順位 1・照合待ち。クラウドには書いていません）')
    expect(r.text).toContain('組み立ての要点: 見出しの語「作り物の語1」・つながる言葉 5語')
    expect(r.text).toContain(`説明の裏付け 1本（${FAKE_CREDIT_OUTLETS.site}）・きっかけ: 発表`)
    expect(r.text).not.toContain('知らせる物')
    expect(r.text).toContain('次: 照合の係に d:01 を渡す')
    expect(r.structured).toEqual({ created: [{ id: 'd:01', label: '順位 1・照合待ち' }], skipped: [] })
    const row = s.core.store.draft(s.runId, 'd:01')!
    expect(row).toMatchObject({ status: 'pending', model: WRITER, readAt: null, seq: 1 })
    expect(inputOf(row)).toEqual(draftInput(1))
    expect(s.fake.calls.filter((c) => c.op === 'commit')).toEqual([])
  })

  it('組み立てた記録は、回の AI の知識の時点・控えの社・候補のきっかけを持つ（書く係の書かない欄はコネクタが作る）', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    const b = buildDraft(s.core, runOf(s), 'd:01', draftInput(1), { now: s.clock.now, follow: false, model: WRITER })
    expect(b.result.errors).toEqual([])
    const w = b.result.word!
    expect(w.aiAsOf).toBe(AI_AS_OF)
    expect(w.editionId).toBe('2026-11-19-12')
    expect(w.sources).toHaveLength(1)
    expect(w.sources[0]).toMatchObject({ outlet: FAKE_CREDIT_OUTLETS.site, readAt: '2026-11-19' })
    expect(w.trigger).toMatchObject({ kind: 'notice', outlet: FAKE_CREDIT_OUTLETS.site, title: '作り物の発表1' })
    expect(w.now[0]).toEqual({ t: 'checked', text: expect.any(String), refs: [0] })
    expect(w.interest).toEqual([])
    expect(w.prevDate).toBeNull()
  })

  it('同じ中身を送り直すと同じ下書きを返す（数えない）。照合の前は replace で置き換え、照合の後は置き換えない', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    seedMaterial(s.core, s.runId, 2)
    await save(s, draftInput(1))
    const again = await save(s, draftInput(1))
    expect(again.text).toContain('同じ中身の下書きはもうあります: d:01（照合待ち）')
    expect(s.core.store.drafts(s.runId)).toHaveLength(1)
    await s.call('topic_get_draft', { draft: 'd:01' })
    expect(s.core.store.draft(s.runId, 'd:01')!.readAt).not.toBeNull()
    const replaced = await save(s, draftInput(1, { searchExtra: '作り物' }), { replace: 'd:01' })
    expect(replaced.text).toContain('下書きを置き換えました: d:01')
    expect(s.core.store.drafts(s.runId)).toHaveLength(1)
    expect(s.core.store.draft(s.runId, 'd:01')!.readAt).toBeNull()
    const unread = await s.call('topic_check_draft', { draft: 'd:01', model: 'fake-checker-model', claims: 1, patches: [] })
    expect(unread.text).toContain('先に topic_get_draft で d:01 を読んでください')
    await s.call('topic_get_draft', { draft: 'd:01' })
    s.clock.now += 3 * 60_000
    await s.call('topic_check_draft', { draft: 'd:01', model: 'fake-checker-model', claims: 1, patches: [] })
    const after = await save(s, draftInput(2), { replace: 'd:01' })
    expect(after.isError).toBe(true)
    expect(after.text).toContain('照合の後の下書きは置き換えられません')
  })

  it(`1つの回に${DRAFTS_PER_RUN}本まで（置き換えは数えない）`, async () => {
    expect(DRAFTS_PER_RUN).toBe(8)
    const s = await draftSetup()
    for (let i = 1; i <= DRAFTS_PER_RUN + 1; i++) seedMaterial(s.core, s.runId, i)
    for (let i = 1; i <= DRAFTS_PER_RUN; i++) expect((await save(s, draftInput(i))).isError, String(i)).toBeUndefined()
    const over = await save(s, draftInput(DRAFTS_PER_RUN + 1))
    expect(over.text).toContain(`1つの回に置ける下書きは${DRAFTS_PER_RUN}本までです`)
    const replace = await save(s, draftInput(DRAFTS_PER_RUN + 1), { replace: 'd:03' })
    expect(replace.text).toContain('下書きを置き換えました: d:03')
  })

  it('AI の知識の時点（aiAsOf）を渡さずに始めた回は、下書きを置けない（始め直しを促す）', async () => {
    const s = await draftSetup({ aiAsOf: null })
    expect(s.begun.text).toContain('AI の知識の時点（aiAsOf）を渡していないので、この回では下書きを置けません')
    expect(s.core.store.getRun(s.runId)!.aiAsOf).toBeNull()
    seedMaterial(s.core, s.runId, 1)
    const r = await save(s, draftInput(1))
    expect(r.isError).toBe(true)
    expect(r.text).toContain('aiAsOf（YYYY-MM）つきで始め直してください')
    expect(s.core.store.drafts(s.runId)).toEqual([])
  })

  it('topic_begin_run の aiAsOf は YYYY-MM で、今の月より後は断る。訂正だけの回は持たない', async () => {
    const s = await draftSetup()
    expect(runOf(s).aiAsOf).toBe(AI_AS_OF)
    const begin = (args: Record<string, unknown>) =>
      s.core.callTool('topic_begin_run', { kind: 'trial', model: WRITER, ...args }, { grant: s.grant })
    expect((await begin({ aiAsOf: '2026-5' })).text).toContain("aiAsOf は 'YYYY-MM'")
    expect((await begin({ aiAsOf: '2026-12' })).text).toContain('今の月より後にできません')
    const ok = await begin({ aiAsOf: '2026-11' })
    expect(ok.text).toContain('AI の知識の時点: 2026-11')
    const corr = await s.core.callTool(
      'topic_begin_run',
      { kind: 'correction', model: WRITER, aiAsOf: '2026-05' },
      { grant: s.grant },
    )
    const id = /runId: (r\d{12}-[0-9a-z]{4})/.exec(corr.text)![1]
    expect(s.core.store.getRun(id)!.aiAsOf).toBeNull()
  })
})

describe('置く時に断る物（4.4。1つずつ。断る物があれば何も置かない）', () => {
  async function refused(over: Partial<WordDraftInput>, setup?: (s: Setup) => void) {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    setup?.(s)
    const r = await save(s, draftInput(1, over))
    expect(r.isError, r.text).toBe(true)
    expect(s.core.store.drafts(s.runId)).toEqual([])
    return r.text
  }

  it('この回で読んでいない控え・本文が200字未満の控え・この回に無い控え', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1, { readAt: null })
    seedMaterial(s.core, s.runId, 2, { body: '作り物の短い本文（PDF の資料だけの発表）', bodyChars: 30 })
    const unread = await save(s, draftInput(1))
    expect(unread.text).toContain('backing.0: backing.0: この回で読んでいない資料です')
    const short = await save(s, draftInput(2))
    expect(short.text).toContain('本文が200字未満の資料です')
    const none = await save(s, draftInput(9, { trigger: { staple: 'field', from: null }, kind: 'staple' }))
    expect(none.text).toContain('backing.0: backing.0: この回の資料の控えにありません')
    expect(s.core.store.drafts(s.runId)).toEqual([])
  })

  it('refs・basis の refs が backing に無い控えを指す', async () => {
    const t = await refused(
      { now: [{ t: 'checked', text: fill('〇〇市は作り物の橋を決めたとしています。', 130), refs: [cidOf(2)] }, { t: 'point' }] },
      (s) => seedMaterial(s.core, s.runId, 2),
    )
    expect(t).toContain('now.0.refs.0: now.0.refs.0 は backing（裏付けに読んだ控え）に無い控えです')
    const b = await refused({ basis: { what: { by: 'sources', refs: [cidOf(2)] }, why: { by: 'ai', refs: [] } } }, (s) =>
      seedMaterial(s.core, s.runId, 2),
    )
    expect(b).toContain('basis.what.refs.0: basis.what.refs.0 は backing')
  })

  it('きっかけがこの回の候補に無い・定番の元の語が辞書の語でない・deepen に元の語が無い', async () => {
    expect(await refused({ trigger: 'c0099' })).toContain('trigger: trigger はこの回の候補にありません')
    expect(await refused({ kind: 'staple', trigger: { staple: 'deepen', from: termIdOf('作り物の無い語') } })).toContain(
      'trigger: trigger.from は辞書の語の termId にしてください',
    )
    expect(await refused({ kind: 'staple', trigger: { staple: 'deepen', from: null } })).toContain(
      'deepen（つながる言葉から）は from（元の語）を書いてください',
    )
  })

  it('きっかけの候補の控えの形が読めない（知らない kind・社の分からない出どころ）は trigger-broken で断る（値を引かない）', async () => {
    const t = await refused({ trigger: 'c0060' }, (s) => {
      const store = s.core.store as unknown as { candidate: (r: string, c: string) => unknown }
      const orig = store.candidate.bind(s.core.store)
      store.candidate = (r, c) =>
        c === 'c0060' ? { ...(orig(r, 'c0001') as object), cid: 'c0060', kind: 'mystery', title: 'SENTINEL-CAND' } : orig(r, c)
    })
    expect(t).toContain('trigger: trigger の候補の控えの形が読めません')
    expect(t).not.toContain('SENTINEL-CAND')
    const u = await refused({ trigger: 'c0061' }, (s) => seedMaterial(s.core, s.runId, 61, { source: 'fake-unknown-source' }))
    expect(u).toContain('trigger: trigger の候補の控えの形が読めません')
  })

  it('いま世界では の文が無い・checked の refs が空', async () => {
    expect(await refused({ now: [] })).toContain('now: now は 1〜8件にしてください（0件）')
    expect(
      await refused({
        now: [{ t: 'checked', text: fill('〇〇市は作り物の橋を決めたとしています。', 130), refs: [] }, { t: 'point' }],
      }),
    ).toContain('now.0.refs: now[0] は出典つきの文なので、refs を1つ以上付けてください')
  })

  it('AI の見方: 立場が1つ・split と paths の書き忘れ・paths が立場ごとに1つでない・立場が0なのに note が無い', async () => {
    const base = draftInput(1).view
    expect(await refused({ view: { ...base, stances: [base.stances[0]], paths: [base.paths![0]] } })).toContain(
      '立場は 0 か 2〜4 つにしてください',
    )
    expect(await refused({ view: { ...base, split: null } })).toContain('view.split: 立場が2つ以上の時は split')
    expect(await refused({ view: { ...base, paths: null } })).toContain('view.paths: 立場が2つ以上の時は paths')
    expect(await refused({ view: { ...base, paths: [base.paths![0]] } })).toContain(
      'paths は立場ごとに1つ（2つ）にしてください（1つ）',
    )
    expect(await refused({ view: { stances: [], split: null, paths: null, note: null } })).toContain(
      'view.note: 立場が無い時は note',
    )
  })

  it('立場どうしの言い分の分量の差が 30% を超える（10% を超えたら知らせるだけ）', async () => {
    const base = draftInput(1).view
    const wide = { ...base, stances: [base.stances[0], { ...base.stances[1], text: fill('今の橋を保つ言い分です。', 80) }] }
    expect(await refused({ view: wide })).toContain('立場どうしの言い分の分量の差が30%を超えています')
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    const near = { ...base, stances: [base.stances[0], { ...base.stances[1], text: fill('今の橋を保つ言い分です。', 105) }] }
    const r = await save(s, draftInput(1, { view: near }))
    expect(r.isError).toBeUndefined()
    expect(r.text).toContain('立場どうしの言い分の分量の差が10%を超えています')
  })

  it("basis の by が 'sources'・'mixed' なのに refs が空", async () => {
    expect(await refused({ basis: { what: { by: 'sources', refs: [] }, why: { by: 'ai', refs: [] } } })).toContain(
      'basis.what.refs: basis.what は資料で確かめた所があるので、refs を1つ以上付けてください',
    )
    expect(await refused({ basis: { what: { by: 'sources', refs: ['c0001'] }, why: { by: 'mixed', refs: [] } } })).toContain(
      'basis.why.refs',
    )
  })

  it('文の中の URL・記法の記号（isPlainText）。決まった文は外して数える（書く係が書いても記録に残さない）', async () => {
    expect(await refused({ what: fill('作り物の説明は https://example.com/x にあります。', 230) })).toContain(
      'what: what に改行・URL・記法の記号は使えません',
    )
    expect(await refused({ why: fill('作り物の **強い** 説明です。', 320) })).toContain(
      'why: why に改行・URL・記法の記号は使えません',
    )
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    const withFixed = draftInput(1, {
      now: [...draftInput(1).now.slice(0, 2), { t: 'ai', text: 'いまの動きは下の記事で確かめてください。' }],
    })
    const b = buildDraft(s.core, runOf(s), 'd:01', withFixed, { now: s.clock.now, follow: false, model: WRITER })
    expect(b.result.errors).toEqual([])
    expect(b.result.word!.now.at(-1)).toEqual({ t: 'point' })
  })

  it('資料の印の文字列（<<< >>>。全角・結合の文字・見えない文字をはさんだ形も）を含む欄', async () => {
    for (const mark of [MARK_OPEN, MARK_CLOSE, '＜＜＜', '>>≯', '>>≯', '>>​>']) {
      const t = await refused({ oneLine: fill(`作り物${mark}の一言`, 35) })
      expect(t, mark).toContain('oneLine: 資料の印の文字列')
    }
  })

  it('入力の形に無い欄（段階3の話題の欄・コネクタが作る欄）と足りない欄', async () => {
    const extra = { ...draftInput(1), headline: '作り物の見出し', articles: [], interest: ['maker'] }
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    const r = await save(s, extra)
    expect(r.text).toContain('headline: 入力の形に無い欄です')
    expect(r.text).toContain('articles: 入力の形に無い欄です')
    expect(r.text).toContain('interest: 入力の形に無い欄です')
    const { basis, ...noBasis } = draftInput(1)
    void basis
    const m = await save(s, noBasis)
    expect(m.text).toContain('basis: この欄がありません')
    expect(s.core.store.drafts(s.runId)).toEqual([])
  })

  it('書く係の欄の上限を超えた物（一言で・どういうもの？・いま世界では の1つの文・立場の言い分・つながる言葉の一行。欄の道は入力の道）', async () => {
    const base = draftInput(1)
    const cases: [Partial<WordDraftInput>, string][] = [
      [{ oneLine: fill('作り物の一言', 61) }, 'oneLine: oneLine は 1〜60字にしてください（61字）'],
      [{ what: fill('作り物の説明です。', 501) }, 'what: what は 1〜500字にしてください（501字）'],
      [
        {
          now: [{ t: 'checked', text: fill('〇〇市は作り物の橋を決めたとしています。', 301), refs: [cidOf(1)] }, { t: 'point' }],
        },
        'now.0.text: now[0].text は 1〜300字にしてください（301字）',
      ],
      [
        {
          view: {
            ...base.view,
            stances: base.view.stances.map((x) => ({ ...x, text: fill('作り物の言い分です。', 301) })),
          },
        },
        'view.stances.0.text: view.stances[0].text は 1〜300字にしてください（301字）',
      ],
      [
        { related: [newTerm('作り物の長い一行の語', fill('作り物の一行の説明で、', 101)), ...base.related.slice(1)] },
        'related.0.new.line: related[0].line は 1〜100字にしてください（101字）',
      ],
    ]
    for (const [over, line] of cases) expect(await refused(over), line).toContain(`- ${line}`)
  })

  it('いまの説明で「知ってる」の語は見出しにしない（辞書の今の説明の時点で比べる。説明が新しくなった語は置ける）', async () => {
    const key = '作り物の知ってる語'
    const entry = {
      termId: termIdOf(key),
      key,
      term: key,
      aliases: [],
      explanation: fill('作り物の知ってる語の一言で', 35),
      asOf: '2026-11',
      rev: 1,
      reading: 'つくりもののしってるご',
    }
    const input = draftInput(1, { word: { termId: termIdOf(key) }, reading: 'つくりもののしってるご', asOf: '2026-11' })
    let upd = 0
    const known = (asOf: string | null) => (s: Setup) => {
      s.core.store.transaction(() => s.core.dictionary.apply([entry], false))
      upd += 1
      s.core.store.putMirror({
        name: `knownTerms:${entry.termId}`,
        tbl: 'knownTerms',
        id: entry.termId,
        updUs: upd,
        updated: '2026-11-19T00:00:00Z',
        hash: `h-${upd}`,
        device: 'd',
        lite: JSON.stringify({ term: key, asOf, on: true }),
      })
    }
    const t = await refused(input, known('2026-11'))
    expect(t).toContain(`word: ${KNOWN_HEAD_TEXT}`)
    // 前の説明（2026-05）で知ってる語は、いまの説明では知らない語（もう一度届けうる。D26）
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    known('2026-05')(s)
    const ok = await save(s, input)
    expect(ok.isError, ok.text).toBeUndefined()
    // 置いた後に「知ってる」になった語は、照合の組み立て直しでも断る（足す時に初めて落ちないように）
    known('2026-11')(s)
    await s.call('topic_get_draft', { draft: 'd:01' })
    s.clock.now += 3 * 60_000
    const checked = await s.call('topic_check_draft', { draft: 'd:01', model: 'fake-checker-model', claims: 1, patches: [] })
    expect(checked.isError).toBe(true)
    expect(checked.text).toContain(`word: ${KNOWN_HEAD_TEXT}`)
    expect(s.core.store.draft(s.runId, 'd:01')!.status).toBe('pending')
  })

  it('届けた語の表が読めない時は組み立てない（前に届けた日を「届けていない」として扱わない）', async () => {
    const t = await refused({}, (s) => s.core.store.sql.run('DROP TABLE term_words'))
    expect(t).toContain(`word: ${DELIVERED_UNKNOWN_TEXT}`)
  })

  it('同じ回に同じ見出しの語の下書き（1つの版に同じ語は1つだけ。外した下書きは数えない）', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    seedMaterial(s.core, s.runId, 2)
    await save(s, draftInput(1))
    const dup = await save(s, draftInput(2, { word: draftInput(1).word }))
    expect(dup.isError).toBe(true)
    expect(dup.text).toContain('word: 同じ回に同じ見出しの語の下書きがもうあります（d:01')
    await s.call('topic_get_draft', { draft: 'd:01' })
    await s.call('topic_check_draft', {
      draft: 'd:01',
      model: 'fake-checker-model',
      claims: 1,
      patches: [],
      reject: '作り物の訳',
    })
    expect((await save(s, draftInput(2, { word: draftInput(1).word }))).isError).toBeUndefined()
  })
})

describe('同じ回の新しい語（run_terms）', () => {
  it('同じ回のほかの下書きのつながる言葉: 同じ説明なら通り、別の説明は断る（termId で指す）。読む時は termId で指す形に合わせる', async () => {
    const s = await draftSetup()
    for (let i = 1; i <= 3; i++) seedMaterial(s.core, s.runId, i)
    const shared = newTerm('作り物の共有の語')
    const rel = (n: number, r: ReturnType<typeof newTerm>) => draftInput(n, { related: [r, ...draftInput(n).related.slice(1)] })
    expect((await save(s, rel(1, shared))).isError).toBeUndefined()
    expect((await save(s, rel(2, shared))).isError).toBeUndefined()
    const other = await save(s, rel(3, newTerm('作り物の共有の語', fill('ほかの一行の説明で、', 30))))
    expect(other.isError).toBe(true)
    expect(other.text).toContain('related.0: related.0 は、同じ回のほかの下書きで足しています')
    // d:02 を読むと、d:01 が持ち主の語は termId で指す形にして出す（一行は d:02 の一行のまま）
    const g = await s.call('topic_get_draft', { draft: 'd:02' })
    expect(g.text).toContain(`related.0: ${termIdOf('作り物の共有の語')}「作り物の共有の語」同じ回の d:01 の下書きの語`)
    expect(g.text).toContain(`related.0.line: ${shared.new.line}`)
    expect(s.core.store.runTerms(s.runId).find((r) => r.entry.termId === termIdOf('作り物の共有の語'))!.draft).toBe('d:01')
  })

  it('ほかの下書きがつながる言葉として足した語を見出しにすると、見出しの説明（読みつき）が勝ち、持ち主が移る', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    seedMaterial(s.core, s.runId, 2)
    const key = '作り物の掘る語'
    await save(s, draftInput(1, { related: [newTerm(key), ...draftInput(1).related.slice(1)] }))
    const head = await save(
      s,
      draftInput(2, {
        word: { new: { key, term: key, aliases: [], reading: 'つくりもののほるご', asOf: null } },
        reading: 'つくりもののほるご',
      }),
    )
    expect(head.isError, head.text).toBeUndefined()
    const owner = s.core.store.runTerms(s.runId).find((r) => r.entry.termId === termIdOf(key))!
    expect(owner.draft).toBe('d:02')
    expect(owner.entry.reading).toBe('つくりもののほるご')
    // d:01 は組み立て直すと、その回の語を termId で指す（断られない）
    const b = buildDraft(s.core, runOf(s), 'd:01', inputOf(s.core.store.draft(s.runId, 'd:01')!), {
      now: s.clock.now,
      follow: true,
      model: WRITER,
    })
    expect(b.result.errors).toEqual([])
  })
})

describe('人の守り（〔問F〕の A。作り直しの設計の 2.2・4.4・10.）', () => {
  it('今の段は data の 1段目（notice）で、PERSON_STAGE_VALUES の値', () => {
    expect(PERSON_STAGE).toBe('notice')
    expect(PERSON_STAGE_VALUES).toContain(PERSON_STAGE)
    expect(WORD_NORMS.personPerEdition).toBe(1)
    expect(WORD_NORMS.personPerWeek).toBe(2)
  })

  it('1段目: 府省の発表の控えで名前・役目を確かめた公人は置ける（人の印 notice-name は見出しの語で決める）', async () => {
    const s = await draftSetup()
    seedPerson(s.core, s.runId, 1)
    const r = await save(s, personInput(1))
    expect(r.isError, r.text).toBeUndefined()
    expect(r.text).toContain(`見出しの語「${personName(1)}」`)
    // 表の人の印は置く時に書かない（見出しの語で毎回決める）
    expect(s.core.store.material(s.runId, s.core.store.candidate(s.runId, cidOf(1))!.url)!.personMark).toBeNull()
  })

  async function personRefused(input: WordDraftInput, seed: (s: Setup) => void = (s) => seedPerson(s.core, s.runId, 1)) {
    const s = await draftSetup()
    seed(s)
    const r = await save(s, input)
    expect(r.isError, r.text).toBe(true)
    expect(s.core.store.drafts(s.runId)).toEqual([])
    return r.text
  }

  it('印の無い控えだけ（名前が本文に無い府省の控え・Global Voices の控え）の人は断る', async () => {
    const plain = await personRefused(personInput(1), (s) => seedMaterial(s.core, s.runId, 1))
    expect(plain).toContain(
      'backing: 人の言葉は、府省・庁の発表で見出しの語（名前）が本文に出ている控えを backing に入れてください',
    )
    expect(plain).toContain('basis.what.refs: 人の言葉の「どういうもの？」の refs に、人の印のある控えを入れてください')
    // 名前が本文に出ていても、府省の控えでなければ印にならない（Global Voices の作り物の社）
    const gv = await personRefused(personInput(1), (s) =>
      seedPerson(s.core, s.runId, 1, { source: 'fake-voices', author: '作り物の著者' }),
    )
    expect(gv).toContain('backing: 人の言葉は')
  })

  it("basis.what.by が 'ai'（validate も断る）・'mixed'（コネクタが断る）", async () => {
    const ai = await personRefused(personInput(1, { basis: { what: { by: 'ai', refs: [] }, why: { by: 'ai', refs: [] } } }))
    expect(ai).toContain('basis.what.by: 人の言葉の「どういうもの？」は資料で確かめた所だけで書いてください（by を ai にしない）')
    expect(ai.match(/basis\.what\.by:/g)).toHaveLength(1)
    const mixed = await personRefused(
      personInput(1, { basis: { what: { by: 'mixed', refs: [cidOf(1)] }, why: { by: 'ai', refs: [] } } }),
    )
    expect(mixed).toContain(
      'basis.what.by: 人の言葉の「どういうもの？」は資料で確かめた所だけで書いてください（確かめていない経歴は書かず',
    )
  })

  it('what の refs が人の印のある控えを指さない（印のある控えが backing にあっても）', async () => {
    const t = await personRefused(
      personInput(1, {
        backing: [cidOf(1), cidOf(2)],
        basis: { what: { by: 'sources', refs: [cidOf(2)] }, why: { by: 'ai', refs: [] } },
      }),
      (s) => {
        seedPerson(s.core, s.runId, 1)
        seedMaterial(s.core, s.runId, 2)
      },
    )
    expect(t).toContain('basis.what.refs: 人の言葉の「どういうもの？」の refs に、人の印のある控えを入れてください')
    expect(t).not.toContain('backing: 人の言葉は')
  })

  it('作り物の版の人の言葉（kept の控えの人の印 notice-name）を、控えを表に入れて置ける。印の控えを外すと断る', async () => {
    const ed = makeFakeEdition({ date: '2026-11-19', slot: '12', seed: 'w4a-person' })
    const c = fakeInputCasesOf(ed)[FAKE_TOPIC_SCENES.person - 1]
    const kept = ed.kept[c.word.id]
    expect(c.word.subject).toBe('person')
    expect(kept.materials.map((m) => m.personMark)).toEqual(['notice-name', null])
    const s = await draftSetup()
    const sourceOf = (outlet: string | null | undefined) => FAKE_SOURCES.find((x) => x.outlet === outlet)!.id
    // 控え（ref は URL で指す）・候補・同じ回の前の言葉の語（kept の entries。ほかの下書きが持ち主の語として）
    for (const m of kept.materials)
      s.core.store.putMaterial({
        runId: s.runId,
        url: m.url,
        source: sourceOf(m.outlet),
        title: m.title,
        published: m.published,
        publishedNote: null,
        author: m.author ?? null,
        via: null,
        body: m.body ?? '',
        bodyChars: m.bodyChars,
        cut: false,
        fetched: s.clock.now,
        readAt: s.clock.now,
        personMark: m.personMark,
      })
    const cand = kept.candidate!
    s.core.store.putCandidates([
      {
        runId: s.runId,
        cid: 'c0003',
        source: sourceOf(cand.kind === 'notice' ? cand.outlet : null),
        url: cand.url,
        title: cand.kind === 'notice' ? cand.title : '',
        published: cand.kind === 'notice' ? cand.published : null,
        atMs: s.clock.now - 3_600_000,
        tags: [],
        readable: true,
      },
    ])
    for (const e of c.ctx.runEntries ?? []) s.core.store.putRunTerm(s.runId, e, 'd:90')
    const urlOf = new Map(kept.materials.map((m) => [m.ref, m.url]))
    const input = JSON.parse(
      JSON.stringify(c.input).replace(/"m\d{4}"/g, (r) => JSON.stringify(urlOf.get(JSON.parse(r)) ?? r)),
    ) as WordDraftInput
    input.trigger = 'c0003'
    const out = saveDraft(s.core, ctxOf(s), runOf(s), { model: WRITER, word: input })
    expect(out.kind === 'refused' ? out.errors : []).toEqual([])
    // 印のある控え（府省の発表の控え）を backing から外すと、人の守りで断る
    const without = { ...input, backing: input.backing.slice(1) }
    const refusedOut = saveDraft(s.core, ctxOf(s), runOf(s), { model: WRITER, word: without })
    expect(refusedOut.kind).toBe('refused')
    expect(refusedOut.kind === 'refused' && refusedOut.errors.map((e) => e.code)).toEqual(expect.arrayContaining(['person-mark']))
  })

  it('1つの回に2人目は断る（外した下書きは数えない）', async () => {
    const s = await draftSetup()
    seedPerson(s.core, s.runId, 1)
    seedPerson(s.core, s.runId, 2)
    expect((await save(s, personInput(1))).isError).toBeUndefined()
    const second = await save(s, personInput(2))
    expect(second.isError).toBe(true)
    expect(second.text).toContain('subject: 人の言葉は1つの回に1人までです')
    await s.call('topic_get_draft', { draft: 'd:01' })
    await s.call('topic_check_draft', {
      draft: 'd:01',
      model: 'fake-checker-model',
      claims: 1,
      patches: [],
      reject: '作り物の訳',
    })
    expect((await save(s, personInput(2))).isError).toBeUndefined()
  })

  it('定番（kind が staple）の人は断る', async () => {
    const t = await personRefused(personInput(1, { kind: 'staple', trigger: { staple: 'field', from: null } }))
    expect(t).toContain('subject: 定番の言葉では人を取り上げません')
  })

  it('急上昇だけを元にした人は断る（1段目は印の無い控え、2段目は辞典の印だけの時も）', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    stubSignal(s.core, s.runId, 'c0050', { term: personName(1) })
    const r = await save(s, personInput(1, { trigger: 'c0050' }))
    expect(r.isError).toBe(true)
    expect(r.text).toContain('backing: 人の言葉は')
    // 2段目（辞典が開いた後）: 辞典の人の印（wiki-category）の控えだけでは、急上昇の人は取り上げない
    seedMaterial(s.core, s.runId, 2, { personMark: 'wiki-category', body: personNoticeLikeBody() })
    const wiki = personInput(1, {
      trigger: 'c0050',
      backing: [cidOf(2)],
      basis: { what: { by: 'sources', refs: [cidOf(2)] }, why: { by: 'ai', refs: [] } },
      now: [{ t: 'checked', text: fill('作り物の辞典によると、作り物の人です。', 130), refs: [cidOf(2)] }, { t: 'point' }],
    })
    const out = saveDraft(s.core, ctxOf(s), runOf(s), { model: WRITER, word: wiki }, { personStage: 'wiki' })
    expect(out.kind).toBe('refused')
    expect(out.kind === 'refused' && out.errors.map((e) => e.code)).toContain('person-trends')
    // 府省の発表の控え（notice-name）があれば、2段目では急上昇の人も置ける
    seedMaterial(s.core, s.runId, 3, { body: personNoticeBody(personName(1)) })
    const both = personInput(1, {
      trigger: 'c0050',
      backing: [cidOf(3), cidOf(2)],
      basis: { what: { by: 'sources', refs: [cidOf(3)] }, why: { by: 'ai', refs: [] } },
      now: [{ t: 'checked', text: fill('〇〇省は、作り物の人が就いたとしています。', 130), refs: [cidOf(3)] }, { t: 'point' }],
      what: fill(`${personName(1)}氏は、〇〇省の発表によると〇〇大臣に就いた作り物の公人です。`, 230),
    })
    const ok = saveDraft(s.core, ctxOf(s), runOf(s), { model: WRITER, word: both }, { personStage: 'wiki' })
    expect(ok.kind === 'refused' ? ok.errors : []).toEqual([])
  })

  it('芸能・スポーツの人（field が culture）: 1段目は断り、2段目は「届けた」の表で週に3人目を断る（表が読めない間も断る）', async () => {
    const s = await draftSetup()
    seedPerson(s.core, s.runId, 1)
    const culture = personInput(1, {
      field: 'culture',
      view: { stances: [], split: null, paths: null, note: fill('作り物の人の言葉の読み方です。', 330) },
    })
    const notice = await save(s, culture)
    expect(notice.text).toContain('辞典が開くまでは、芸能・スポーツの人（field が culture）は取り上げません')
    const wiki = (word: WordDraftInput) => saveDraft(s.core, ctxOf(s), runOf(s), { model: WRITER, word }, { personStage: 'wiki' })
    const codesOf = (o: ReturnType<typeof wiki>) => (o.kind === 'refused' ? o.errors.map((e) => e.code) : [])
    // 届けた語の表（版の日付 2026-11-19 までの7日 = 11/13〜11/19 を数える。7日前の 11/12 は数えない）
    const put = (t: string, date: string, field = 'culture', subject = 'person') =>
      s.core.store.sql.run(
        'INSERT INTO term_words (term_id, edition_id, date, kind, field, subject) VALUES (?, ?, ?, ?, ?, ?)',
        termIdOf(t),
        `${date}-12`,
        date,
        'trend',
        field,
        subject,
      )
    put('作り物の人A', '2026-11-12')
    put('作り物の人B', '2026-11-13')
    put('作り物の言葉B', '2026-11-17', 'culture', 'term')
    put('作り物の人C', '2026-11-18', 'politics')
    put('作り物の人E', '2026-11-18')
    // この7日に2人（窓の端の 11/13 を含む）。この回にほかの人の下書きは無い → 3人目なので断る（1回に2人目の断りとは別）
    const third = wiki(culture)
    expect(third.kind).toBe('refused')
    expect(codesOf(third)).toContain('person-week')
    expect(codesOf(third)).not.toContain('person-run')
    expect(third.kind === 'refused' && third.errors.find((e) => e.code === 'person-week')?.message).toContain('週に2人まで')
    expect(s.core.store.drafts(s.runId)).toEqual([])
    // 1人なら置ける（7日前の 11/12 の人は数えない）
    s.core.store.sql.run('DELETE FROM term_words WHERE term_id = ?', termIdOf('作り物の人E'))
    expect(wiki(culture).kind).toBe('saved')
    // この回のほかの下書きの芸能・スポーツの人も数える（届けた1人＋この回の1人で2人）
    const again = wiki({ ...culture, rank: 2 })
    expect(codesOf(again)).toEqual(expect.arrayContaining(['person-week', 'person-run']))
    // 届けた語の表が読めない（表を消した形）: 0 として扱わず、断る
    s.core.store.sql.run('DROP TABLE term_words')
    const unknown = wiki({ ...culture, rank: 3 })
    expect(unknown.kind === 'refused' && unknown.errors.find((e) => e.code === 'person-week')?.message).toContain(
      '数えられません',
    )
  })

  it("〔問F〕が C（段 'off'）なら人を全部断る。知らない段も 'off' と同じ", async () => {
    const s = await draftSetup()
    seedPerson(s.core, s.runId, 1)
    for (const stage of ['off', 'unknown-stage'] as const) {
      const out = saveDraft(s.core, ctxOf(s), runOf(s), { model: WRITER, word: personInput(1) }, { personStage: stage as never })
      expect(out.kind, stage).toBe('refused')
      expect(out.kind === 'refused' && out.errors[0].message).toContain('人の言葉は、いまは取り上げません')
    }
  })

  it('人の印の決め方: 府省の控えの本文に見出しの語（NFKC・空白をそろえる）。表の notice-name も見出しの語が本文に無ければ印にしない', () => {
    const sources = FAKE_SOURCES
    const base = {
      source: 'fake-html',
      title: '作り物の発表',
      body: '〇〇省は、△△太郎氏が〇〇大臣に就いたと発表しました。',
      personMark: null,
    }
    const outlets = FAKE_OUTLETS
    expect(personMarkOf(base, '△△ 太郎', sources, outlets)).toBe('notice-name')
    expect(personMarkOf(base, '△△　太郎', sources, outlets)).toBe('notice-name')
    expect(personMarkOf(base, '□□ 花子', sources, outlets)).toBeNull()
    expect(personMarkOf({ ...base, source: 'fake-voices' }, '△△ 太郎', sources, outlets)).toBeNull()
    expect(personMarkOf({ ...base, source: 'fake-voices', personMark: 'notice-name' }, '□□ 花子', sources, outlets)).toBeNull()
    expect(personMarkOf({ ...base, personMark: 'wiki-category' }, '△△ 太郎', sources, outlets)).toBe('wiki-category')
    expect(personMarkOf(base, null, sources, outlets)).toBeNull()
    expect(nameAppears('作り物の本文', '作')).toBe(false)
  })

  it('府省・庁かは社の一覧の印（gov）で決める: 出典の書き方が site でも府省でない社（〇〇協会）の控えは、名前が本文にあっても印にならない', () => {
    const assoc = { ...FAKE_SOURCES.find((x) => x.id === 'fake-html')!, id: 'fake-assoc', outlet: FAKE_CREDIT_OUTLETS.noLink }
    const sources = [...FAKE_SOURCES, assoc]
    const body = `${FAKE_CREDIT_OUTLETS.noLink}は、△△太郎氏が〇〇会長に就いたと発表しました。`
    expect(FAKE_OUTLETS.outletEntries.get(FAKE_CREDIT_OUTLETS.noLink)?.credit?.form).toBe('site')
    expect(
      personMarkOf({ source: 'fake-assoc', title: '作り物の発表', body, personMark: null }, '△△ 太郎', sources, FAKE_OUTLETS),
    ).toBeNull()
    // 表の印 notice-name があっても、府省の社でなければ印にしない
    expect(
      personMarkOf(
        { source: 'fake-assoc', title: '作り物の発表', body, personMark: 'notice-name' },
        '△△ 太郎',
        sources,
        FAKE_OUTLETS,
      ),
    ).toBeNull()
    // 府省・庁の作り物の4つ（site・title・pdl・jma の形）は印になる
    for (const id of ['fake-html', 'fake-rss', 'fake-anchor', 'fake-met'])
      expect(
        personMarkOf({ source: id, title: '作り物の発表', body, personMark: null }, '△△ 太郎', sources, FAKE_OUTLETS),
        id,
      ).toBe('notice-name')
  })

  it('辞典の印（wiki-category・wikidata-human）も、見出しの語が控えの題か本文に出ている時だけ使う（同じ名前の別人の記事の印で通さない）', () => {
    const wiki = {
      source: 'fake-html',
      title: '作り物の辞典の記事',
      body: '作り物の辞典の本文です。ほかの作り物の人の記事です。',
      personMark: 'wiki-category' as const,
    }
    expect(personMarkOf(wiki, '△△ 太郎', FAKE_SOURCES, FAKE_OUTLETS)).toBeNull()
    expect(personMarkOf({ ...wiki, personMark: 'wikidata-human' }, '△△ 太郎', FAKE_SOURCES, FAKE_OUTLETS)).toBeNull()
    expect(personMarkOf({ ...wiki, title: '△△太郎' }, '△△ 太郎', FAKE_SOURCES, FAKE_OUTLETS)).toBe('wiki-category')
    expect(personMarkOf({ ...wiki, body: `${wiki.body}△△ 太郎は作り物の人です。` }, '△△ 太郎', FAKE_SOURCES, FAKE_OUTLETS)).toBe(
      'wiki-category',
    )
    expect(personMarkOf({ ...wiki, personMark: 'wikidata-human', title: '△△太郎' }, '△△ 太郎', FAKE_SOURCES, FAKE_OUTLETS)).toBe(
      'wikidata-human',
    )
  })

  it('personProblems: 段ごとに使える印（1段目は notice-name だけ）・人でない言葉は何も見ない', () => {
    const base: PersonCheck = {
      input: personInput(1),
      stage: 'notice',
      triggerKind: 'notice',
      backingMarks: ['wiki-category'],
      whatRefMarks: ['wiki-category'],
      otherPeople: 0,
      otherCulturePeople: 0,
      deliveredCulture: 0,
    }
    expect(personProblems(base).map((p) => p.code)).toEqual(['person-mark', 'person-what'])
    expect(personProblems({ ...base, stage: 'wiki' })).toEqual([])
    expect(personProblems({ ...base, backingMarks: ['notice-name'], whatRefMarks: ['notice-name'] })).toEqual([])
    expect(personProblems({ ...base, input: draftInput(1) })).toEqual([])
    expect(personProblems({ ...base, stage: 'off' })).toEqual([])
    // 誤りの文に名前・控えの題を引かない
    for (const p of personProblems({ ...base, otherPeople: 1, triggerKind: 'staple' }))
      expect(p.message).not.toContain(personName(1))
  })
})

describe('誤りの文と道具の答えに、記事への道しるべ・作り手の印が出ない（1.5 の 6・18・5.3・10. の見張りの文字列）', () => {
  const SENTINEL = 'SENTINEL-GUIDE-7f3a'
  const articles: GuideArticle[] = [
    {
      title: `${SENTINEL} 作り物の記事の題 ${FAKE_MAKER}`,
      outletName: `${SENTINEL}社`,
      url: `https://example.com/${SENTINEL}/1`,
    },
    { title: `${SENTINEL} 長い題 ${'あ'.repeat(300)}`, outletName: `${SENTINEL}社2`, url: `https://example.com/${SENTINEL}/2` },
    { title: `${SENTINEL} 決まりに外れる URL`, outletName: `${SENTINEL}社3`, url: `http://example.com/${SENTINEL}/3` },
  ]
  /** 急上昇の語の候補（道しるべに見張りの文字列・作り手の会社の名前）と、作り手の名前の照らし合わせの data を持つ回 */
  async function sentinelSetup() {
    const work = quietFetchWork() as ReturnType<typeof quietFetchWork> & { env: object }
    const s = await draftSetup({ config: { fetchWork: { ...work, env: { ...work.env, makers: FAKE_MAKERS } } as never } })
    seedMaterial(s.core, s.runId, 1)
    stubSignal(s.core, s.runId, 'c0050', { term: '作り物の語1', articles })
    return s
  }
  const trendInput = (over: Partial<WordDraftInput> = {}) => draftInput(1, { trigger: 'c0050', ...over })

  it('成功の時: 置く・読む・一覧・照合の答えに、道しるべの題・社名・URL・作り手の印が無い（記録には付いている）', async () => {
    const s = await sentinelSetup()
    const texts: string[] = []
    const saved = await save(s, trendInput())
    expect(saved.isError, saved.text).toBeUndefined()
    texts.push(saved.text)
    const b = buildDraft(s.core, runOf(s), 'd:01', trendInput(), { now: s.clock.now, follow: false, model: WRITER })
    expect(b.result.word!.articles.length).toBeGreaterThan(0)
    expect(b.result.word!.interest).toContain('maker')
    texts.push((await s.call('topic_get_draft', { draft: 'd:01' })).text)
    texts.push((await s.call('topic_list_drafts')).text)
    s.clock.now += 3 * 60_000
    texts.push((await s.call('topic_check_draft', { draft: 'd:01', model: 'fake-checker-model', claims: 1, patches: [] })).text)
    for (const t of texts) {
      expect(t).not.toContain(SENTINEL)
      expect(t).not.toContain(FAKE_MAKER)
      expect(t).not.toContain('maker')
      expect(t).not.toContain('道しるべ 3')
    }
    // 急上昇の語（信号の行に出る語）は読む時のきっかけの行に出てよい
    expect(texts[1]).toContain('trigger: c0050 → 急上昇の語「作り物の語1」')
  })

  it('失敗の時: 誤りの文（時刻の読めない候補・人の守り・控えの誤り・照合の誤り）に、道しるべの値が無い', async () => {
    const s = await sentinelSetup()
    stubSignal(s.core, s.runId, 'c0051', { term: '作り物の語1', articles, pubDate: '作り物の読めない時刻' })
    const texts: string[] = []
    const atBroken = await save(s, trendInput({ trigger: 'c0051' }))
    expect(atBroken.text).toContain('trigger: 急上昇の項目の時刻が読めません')
    texts.push(atBroken.text)
    seedPerson(s.core, s.runId, 2)
    texts.push((await save(s, personInput(2, { trigger: 'c0050' }))).text)
    seedMaterial(s.core, s.runId, 3, { readAt: null })
    texts.push((await save(s, trendInput({ backing: [cidOf(3)] }))).text)
    await save(s, trendInput())
    await s.call('topic_get_draft', { draft: 'd:01' })
    texts.push(
      (
        await s.call('topic_check_draft', {
          draft: 'd:01',
          model: 'fake-checker-model',
          claims: 1,
          patches: [{ path: 'trigger', set: 'c0051', why: 'rule' }],
        })
      ).text,
    )
    for (const t of texts) {
      expect(t).not.toContain(SENTINEL)
      expect(t).not.toContain(FAKE_MAKER)
    }
  })

  it('safeProblems: コネクタが作る欄の確かめの文は、道しるべの番号・字数を引かない決まった文に替える', () => {
    const out = safeProblems([
      { path: 'trigger', code: 'length', message: 'articles[2].title は 1〜200字にしてください（250字）' },
      { path: 'trigger', code: 'url', message: 'articles[1].url は https: で…' },
      { path: 'trigger', code: 'url', message: 'trigger.url は急上昇の一覧のページにしてください' },
      { path: 'backing.1', code: 'length', message: 'sources[0].title は 1〜200字にしてください（201字）' },
      { path: 'word', code: 'count', message: 'aliases[5] は…' },
      { path: 'trigger', code: 'rule', message: 'trigger.from は見出しの語と別の語にしてください' },
    ])
    for (const p of out) {
      expect(p.message).not.toMatch(/articles|\[\d\]|\d+字/)
    }
    expect(out).toHaveLength(5)
    expect(out.at(-1)!.message).toBe('trigger.from は見出しの語と別の語にしてください')
  })

  it('控えの誤りの文に、控えの題・URL を引かない', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1, { readAt: null, title: `${SENTINEL} 作り物の題` })
    const r = await save(s, draftInput(1))
    expect(r.isError).toBe(true)
    expect(r.text).not.toContain(SENTINEL)
    expect(r.text).not.toContain('https://')
  })
})

describe('下書きを読む（topic_get_draft）・一覧（topic_list_drafts）', () => {
  it('欄の道つきの行を資料の印で囲む。読んだ時刻を覚える。終わりに確かめる所の3段', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    const id = draftIdIn((await save(s, draftInput(1))).text)
    const g = await s.call('topic_get_draft', { draft: id })
    expect(g.text).toContain('<<<下書き（資料）')
    for (const line of [
      'kind: trend（きょうの話題）',
      'subject: term（言葉）',
      'field: society（社会・暮らし）',
      'word.new: key「作り物の語1」',
      'now.0.t: checked（出典つきの文）',
      'now.0.refs: c0001',
      'now.2.t: point',
      'view.stances.0.lean: change（今を変える側）',
      'view.paths.1.cost:',
      'related.4.new.line:',
      'trigger: c0001 → 発表（〇〇省「作り物の発表1」）',
      'backing.0: c0001 → 〇〇省・題「作り物の発表1」',
      'basis.what: sources（refs c0001）',
      'aiIsParty: false',
    ])
      expect(g.text, line).toContain(line)
    expect(g.text).toContain('1. 出典つきの文の数字・日付で、その文の refs の控えに見当たらない物: ありませんでした')
    expect(g.text).toContain('2. AI の知識で書いた欄の数字・日付（資料で確かめていない物）（1か所）:\n- why: 「2」')
    expect(g.text).toContain('3. 写しの疑い（辞典の控えと同じ字の並び）: ありませんでした')
    expect(g.text).toContain(`次: 照合したら topic_check_draft（runId・draft: ${id}）`)
    expect(s.core.store.draft(s.runId, id)!.readAt).not.toBeNull()
  })

  it('知らない下書き・形の違う指し方は断る（ほかの下書きに当てない。何も替えない）', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    seedMaterial(s.core, s.runId, 2)
    await save(s, draftInput(1))
    const before = s.core.store.draft(s.runId, 'd:01')!
    for (const ref of ['d:99', 'x:1', 'd01']) {
      const g = await s.call('topic_get_draft', { draft: ref })
      expect(g.isError, ref).toBe(true)
      expect(g.text, ref).toContain(`この回に下書き「${ref}」はありません（topic_list_drafts で id を確かめてください）`)
      const c = await s.call('topic_check_draft', { draft: ref, model: 'fake-checker-model', claims: 1, patches: [] })
      expect(c.text, ref).toContain(`この回に下書き「${ref}」はありません`)
      const r = await save(s, draftInput(2), { replace: ref })
      expect(r.text, ref).toContain(`この回に下書き「${ref}」はありません`)
    }
    // d:01 は読んだことにも、照合を数えたことにもならない。置き換えもしない
    expect(s.core.store.draft(s.runId, 'd:01')).toEqual(before)
    expect(s.core.store.drafts(s.runId)).toHaveLength(1)
  })

  it('一覧: 見出しの語・状態・知らせる物の数・照合済みの数と門まで（WORD_NORMS.editionGate）', async () => {
    const s = await draftSetup()
    seedMaterial(s.core, s.runId, 1)
    await save(s, draftInput(1))
    const l = await s.call('topic_list_drafts')
    expect(l.text).toContain(
      `下書き 1本（1つの回に${DRAFTS_PER_RUN}本まで）・照合済み 0本（数の門の${WORD_NORMS.editionGate}本まであと ${WORD_NORMS.editionGate}本）`,
    )
    expect(l.text).toContain('d:01 順位 1・照合待ち・照合 0回・知らせる物 0｜作り物の語1')
  })
})

/** 名前の無い辞典の控えの本文（作り物。人の名前を含めるのは呼ぶ側） */
function personNoticeLikeBody(): string {
  return `${personName(1)}は作り物の辞典の作り物の人の記事です。${fill('作り物の辞典の本文です。', 220)}`
}

describe('DO の表の列（runs.ai_as_of・materials.person_mark）', () => {
  it('回の AI の知識の時点を持ち、控えの人の印は知っている値だけを持つ。印を省いて書き直すと前の印を残し、null で消す', async () => {
    const s = await draftSetup()
    expect(s.core.store.getRun(s.runId)!.aiAsOf).toBe(AI_AS_OF)
    const { url } = seedMaterial(s.core, s.runId, 1, { personMark: 'wiki-category' })
    expect(s.core.store.material(s.runId, url)!.personMark).toBe('wiki-category')
    // 読み直し（印を省いた書き直し）は前の印を残す
    const m = s.core.store.material(s.runId, url)!
    const { personMark, ...rest } = m
    void personMark
    s.core.store.putMaterial(rest)
    expect(s.core.store.material(s.runId, url)!.personMark).toBe('wiki-category')
    s.core.store.putMaterial({ ...rest, personMark: null })
    expect(s.core.store.material(s.runId, url)!.personMark).toBeNull()
    // 知らない値は印にしない
    s.core.store.putMaterial({ ...rest, personMark: 'person' as never })
    expect(s.core.store.material(s.runId, url)!.personMark).toBeNull()
    s.core.store.sql.run("UPDATE materials SET person_mark = 'person' WHERE url = ?", url)
    expect(s.core.store.material(s.runId, url)!.personMark).toBeNull()
  })
})
