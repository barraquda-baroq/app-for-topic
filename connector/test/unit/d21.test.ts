// D21（個人に合わせない・読み手の情報を出さない。設計の 1.10・1.3・1.6・7.）: コネクタは既読の置き場 private を作らず読まない・
// どの答えにも記録の作った時刻・回・モデルを出さない・枠は数で出さない・回の1日の上限は種類を分けない合計で、断る答えに種類ごとの数が
// 出ない・回の覚え書きは期限で消える・ログに回の種類・回の id・モデルが出ない（event の名前も種類で分けない）。
// 言葉の版（作り直しの設計の 9.2 の W4c）: 16の道具を全部1つの流れで呼び、どの答えにも、記事への道しるべ（題・社名・URL）・知らせの
// 受け口（W8 で足す置き場の作り物）・既読・押した事（「知ってる」を押した時刻）が出ない事を、1つのテストでまとめて見る
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { termIdOf } from '../../../src/domain/ids'
import { fakeRecordsOf, FAKE_MODEL, makeFakeMonth } from '../../../src/test/fixtures/fakeEditions'
import { TOOL_NAMES } from '../../src/mcp/tools'
import { GUIDE_SENTINEL } from '../e2e/fakeSignals'
import { runAllTools } from '../support/allTools'
import { FakeFirebase } from '../support/fakeFirebase'
import { drainAlarms, OWNER, pairedCore, seedRecords } from '../support/harness'

const here = path.dirname(fileURLToPath(import.meta.url))
const srcDir = path.resolve(here, '../../src')

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name)
    return d.isDirectory() ? sourceFiles(p) : p.endsWith('.ts') ? [p] : []
  })
}

/** 注釈を除いたコード（// の行末と /* … *\/。文字列の中の // は URL なので残す） */
const codeOf = (text: string) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((l) => l.replace(/(^|[^:'"`])\/\/.*$/, '$1'))
    .join('\n')

const NOW = Date.UTC(2026, 10, 19, 3, 0, 0)

describe('既読の置き場', () => {
  it('コネクタのコードは private の置き場を作らない・読まない（placePath・/private/ を使わない）', () => {
    const files = sourceFiles(srcDir)
    expect(files.length).toBeGreaterThan(20)
    for (const f of files) {
      const code = codeOf(fs.readFileSync(f, 'utf8'))
      expect(code, f).not.toMatch(/placePath\(/)
      expect(code, f).not.toMatch(/\/private\//)
      expect(code, f).not.toMatch(/['"`]private['"`]/)
    }
  })

  it('写しの問い合わせは records だけを読む（作り物のクラウドに既読があっても届かない）', async () => {
    const fake = new FakeFirebase()
    fake.putRecord(
      OWNER,
      'reads',
      {
        id: '2026-11-19-12',
        v: 1,
        createdAt: 1,
        updatedAt: 1,
        by: 'user',
        ai: null,
        editionId: '2026-11-19-12',
        topicIds: [],
        seen: true,
      } as never,
      { place: 'private' },
    )
    const { core, clock } = await pairedCore(fake, { clock: { now: NOW } })
    await drainAlarms(core, clock)
    expect(core.mirror.warm().done).toBe(true)
    expect(core.mirror.counts().reads).toBeUndefined()
  })
})

describe('答えに出さない物', () => {
  it('前の版の話題・状態・用語の答えに、記録の作った時刻・回・モデルが出ない', async () => {
    const fake = new FakeFirebase()
    const m = makeFakeMonth({ until: '2026-11-19', days: 4, untilSlot: '12' })
    seedRecords(fake, fakeRecordsOf(m))
    const { core, grant, clock } = await pairedCore(fake, { clock: { now: NOW } })
    await drainAlarms(core, clock)
    clock.now = NOW
    const terms = m.editions[0].termPack.entries.slice(0, 5).map((e) => e.term)
    const texts = [
      (await core.callTool('topic_list_recent', {}, { grant })).text,
      (await core.callTool('topic_status', {}, { grant })).text,
      (await core.callTool('topic_lookup_terms', { words: terms }, { grant })).text,
    ]
    const records = [...m.editions.flatMap((e) => [e.edition, e.termPack, ...e.topics]), ...m.corrections, ...m.editionFails]
    for (const t of texts) {
      expect(t).not.toContain(FAKE_MODEL)
      expect(t).not.toContain('fake-checker-model')
      for (const r of records) {
        expect(t).not.toContain(r.runId)
        expect(t).not.toContain(String(r.createdAt))
      }
    }
  })
})

describe('16の道具の答え（全部をまとめて）', () => {
  /** 既読・受け口の見張りの文字列（Claude が読めない置き場の作り物） */
  const READ_SENTINEL = 'SENTINEL-READ-51e8'
  const PUSH_SENTINEL = 'SENTINEL-PUSH-0b72'
  /** 「知ってる」を押した時刻（作り物。記録の createdAt・updatedAt） */
  const PRESSED_AT = Date.UTC(2026, 10, 17, 2, 34, 56, 789)
  const KNOWN = '作り物の知ってる語'

  it('16の道具を全部呼んでも、どの答えにも記事への道しるべ・知らせの受け口・既読・押した事（押した時刻）が出ない', async () => {
    const run = await runAllTools({
      setup: (fake) => {
        // 既読（Claude が読めない置き場）。読んだ言葉の id に見張りの文字列
        fake.putRecord(
          OWNER,
          'reads',
          {
            id: '2026-11-18-20',
            v: 1,
            createdAt: PRESSED_AT,
            updatedAt: PRESSED_AT,
            by: 'user',
            ai: null,
            editionId: '2026-11-18-20',
            topicIds: [READ_SENTINEL],
            seen: true,
          } as never,
          { place: 'private' },
        )
        // 知らせの受け口の作り物（W8 で足す。Claude が読めない置き場に置く物）
        fake.putRecord(
          OWNER,
          'reads',
          {
            id: 'push-device-1',
            v: 1,
            createdAt: PRESSED_AT,
            updatedAt: PRESSED_AT,
            by: 'user',
            ai: null,
            endpoint: `https://push.example.com/${PUSH_SENTINEL}`,
            keys: { p256dh: PUSH_SENTINEL, auth: PUSH_SENTINEL },
          } as never,
          { place: 'private' },
        )
        // 「知ってる」（Claude が読める。語と知ってるかは答えに出てよいが、押した時刻は出さない）
        fake.putRecord(OWNER, 'knownTerms', {
          id: termIdOf(KNOWN),
          v: 1,
          createdAt: PRESSED_AT,
          updatedAt: PRESSED_AT,
          by: 'user',
          ai: null,
          term: KNOWN,
          asOf: null,
          on: true,
        } as never)
      },
    })
    // 16の道具を全部呼んだ（足す道具は成功の答え。断られた答えも含めて見る）
    expect(new Set(run.answers.map((a) => a.tool))).toEqual(new Set(TOOL_NAMES))
    expect(TOOL_NAMES).toHaveLength(16)
    for (const tool of [
      'topic_save_draft',
      'topic_check_draft',
      'topic_add_words',
      'topic_add_edition',
      'topic_add_edition_fail',
      'topic_add_correction',
    ])
      expect(run.answers.filter((a) => a.tool === tool && !a.isError).length, tool).toBeGreaterThan(0)
    // 「知ってる」の語を引いた答えはある（読める物は読める）
    const lookup = await run.s.core.callTool('topic_lookup_terms', { words: [KNOWN] }, { grant: run.s.grant })
    expect(lookup.text).toContain('知ってる')
    const pressed = [String(PRESSED_AT), new Date(PRESSED_AT).toISOString(), '2026-11-17T02:34', '11/17 11:34', '11:34:56']
    for (const a of [...run.answers, { tool: 'topic_lookup_terms', text: lookup.text, isError: false }]) {
      for (const bad of [GUIDE_SENTINEL, 'example.com/news/', READ_SENTINEL, PUSH_SENTINEL, 'push.example.com', ...pressed])
        expect(a.text, `${a.tool}: ${bad}`).not.toContain(bad)
    }
  })
})

describe('回の種類を残さない・分けない', () => {
  let lines: string[] = []
  beforeEach(() => {
    lines = []
    vi.spyOn(console, 'log').mockImplementation((s: unknown) => {
      lines.push(String(s))
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('回を始める答え・ログ: ログに回の種類・回の id・モデルが出ず、event の名前は種類で分けない', async () => {
    const { core, grant, clock } = await pairedCore(new FakeFirebase(), { clock: { now: NOW } })
    await drainAlarms(core, clock)
    const byKind: Record<string, string[]> = {}
    for (const kind of ['edition', 'trial', 'correction']) {
      lines = []
      clock.now += 11 * 60_000
      const r = await core.callTool('topic_begin_run', { kind, model: FAKE_MODEL }, { grant })
      expect(r.isError, kind).toBeUndefined()
      const runId = /runId: (\S+)/.exec(r.text)![1]
      for (const l of lines) {
        expect(l).not.toContain(runId)
        expect(l).not.toContain(FAKE_MODEL)
        expect(l).not.toMatch(/"kind"|edition|trial|correction/)
      }
      byKind[kind] = lines.map((l) => (JSON.parse(l) as { event: string }).event).filter((e) => e.startsWith('run'))
    }
    expect(byKind.edition).toEqual(byKind.correction)
    expect(byKind.trial).toEqual(byKind.correction)
    expect(byKind.correction).toEqual(['run_started'])
  })

  it('回の覚え書きは期限（12時間）で全部消え、どの回が訂正だけの回だったかが残らない', async () => {
    const { core, grant, clock } = await pairedCore(new FakeFirebase(), { clock: { now: NOW } })
    await drainAlarms(core, clock)
    await core.callTool('topic_begin_run', { kind: 'correction', model: FAKE_MODEL }, { grant })
    expect(core.store.runs()).toHaveLength(1)
    // 1日の回の数は種類を分けない合計と候補を集める回の数だけ（種類ごとの数は持たない）
    expect(Object.keys(core.store.getMeta<Record<string, unknown>>('runDaily') ?? {}).sort()).toEqual(['collect', 'day', 'total'])
    clock.now += 12 * 3_600_000
    await drainAlarms(core, clock)
    expect(core.store.runs()).toEqual([])
    // 日が変わったら、前の日の回の数も残さない（合計と候補を集める回の数の差から、訂正だけの回の数が分かるため）
    expect(core.store.getMeta('runDaily')).toBeNull()
  })

  it('連携を外した後も、回の期限の片付けは続く（覚え書き・資料の控えを残さない。クラウド・出どころへは出ない）', async () => {
    const fake = new FakeFirebase()
    let calls = 0
    const counting = ((input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1
      return fake.fetch(input as never, init)
    }) as typeof fetch
    const { core, grant, clock, scheduled } = await pairedCore(fake, { clock: { now: NOW }, fetch: counting })
    await drainAlarms(core, clock)
    const r = await core.callTool('topic_begin_run', { kind: 'correction', model: FAKE_MODEL }, { grant })
    const runId = /runId: (\S+)/.exec(r.text)![1]
    core.store.putMaterial({
      runId,
      url: 'https://example.com/fake',
      source: 'fake',
      title: '作り物の題',
      published: null,
      publishedNote: null,
      author: null,
      via: null,
      body: 'あ'.repeat(300),
      bodyChars: 300,
      cut: false,
      fetched: clock.now,
      readAt: null,
    })
    // ［連携をすべて解除］: 1分後に読み直すと連携を外す。alarm は回の期限の片付けの時刻に置き直す（取り消さない）
    fake.setConnector(null)
    clock.now += 61_000
    expect(await core.checkGrant(grant)).toBe(false)
    expect(core.pairingState()).toBe('unpaired')
    const expireAt = core.store.task('expire')!.at
    expect(scheduled[scheduled.length - 1]).toBe(expireAt)
    // 連携していない間の alarm: 時刻の来た片付けだけをする（ほかのやる事は動かさない）
    const before = calls
    core.store.putTask('mirror', clock.now)
    clock.now = expireAt
    expect(await core.alarm()).toBeNull()
    expect(core.store.runs()).toEqual([])
    expect(core.store.materials(runId)).toEqual([])
    expect(calls).toBe(before)
    // 夜の仕事も、連携していない時は片付けだけ（'skipped'）
    expect(await core.nightly()).toBe('skipped')
  })

  it('連携していない間も、夜の仕事が30日を過ぎた写しの行を消す（クラウドへは出ない。横断の点検）', async () => {
    const fake = new FakeFirebase()
    let calls = 0
    const counting = ((input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1
      return fake.fetch(input as never, init)
    }) as typeof fetch
    const m = makeFakeMonth({ until: '2026-11-19', days: 5, untilSlot: '12' })
    seedRecords(fake, fakeRecordsOf(m))
    const { core, grant, clock } = await pairedCore(fake, { clock: { now: NOW }, fetch: counting })
    await drainAlarms(core, clock)
    const before = core.mirror.counts()
    expect(before.editions ?? 0).toBeGreaterThan(0)
    expect(before.topics ?? 0).toBeGreaterThan(0)
    const packs = before.termPacks ?? 0
    fake.setConnector(null)
    clock.now += 61_000
    expect(await core.checkGrant(grant)).toBe(false)
    expect(core.pairingState()).toBe('unpaired')
    const sent = calls
    clock.now += 40 * 86_400_000
    expect(await core.nightly()).toBe('skipped')
    const after = core.mirror.counts()
    for (const t of ['editions', 'topics', 'corrections', 'editionFails']) expect(after[t] ?? 0, t).toBe(0)
    // 消さない表（辞書の束）はそのまま
    expect(after.termPacks ?? 0).toBe(packs)
    expect(calls).toBe(sent)
  })
})
