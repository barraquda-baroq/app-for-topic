// 見張りの文字列のテスト（作り直しの設計の 10.・5.3 の「ログの決まり」・12. の「道しるべから記事の中身が AI に混ざる」。W4c）:
// 記事への道しるべ（guide_links の題・社名・URL）・作り手の印（interest の maker と、その元の作り手の会社の名前）・きっかけの鍵（triggerKey）・
// 記事の件数は、Claude に渡さない。作り物の道しるべに見張りの文字列（GUIDE_SENTINEL。URL のホストにも）と作り手の会社の名前を入れ、成功の回と、
// わざと失敗させる回（題が長すぎる・URL が決まりに外れる・checkWord で落ちる形・topic_add_words の誤り・topic_add_edition の誤り）の両方で、
// (1) 16の道具の答え全部（足す道具の structuredContent も）、(2) topic_status、(3) probe の答え（作り物の出どころから本当に集めた probe の表）、
// (4) 誤りの文、(5) console.* に出たログ、のどれにも出ない事を見る。急上昇の語に入れた別の見張りの文字列（TERM_SENTINEL）は、(5) のログに
// 無い事を見る（語は信号の行には出てよい）。道しるべ・作り手の印が記録には入っている事（守る物が本当にある事）も確かめる。
// 決まった文字列を探すだけでは、言い方を替えた漏れ（「記事 2」・利害の断りの印の数・道しるべのホスト）を見逃すので、比べ合わせのテストも置く:
// 道しるべを全部空にした回・作り手の名前の一覧を空にした回と、どの答え（text と structuredContent）も、言葉の id の指紋を除いて同じである事。
// ログは数・番号・ホスト名・印だけ（URL・題・語・本文を出さない）で、出すのは src/log.ts だけである事も見る
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FAKE_MAKER } from '../../../src/test/fixtures/fakeOutlets'
import { TOOL_NAMES } from '../../src/mcp/tools'
import { GUIDE_SENTINEL } from '../e2e/fakeSignals'
import {
  answerText,
  GUIDE_HOST,
  normalizeIds,
  runAllTools,
  SIGNAL_TERM,
  TERM_SENTINEL,
  triggerKeysOf,
  type AllToolsOptions,
  type ToolAnswer,
} from '../support/allTools'
import { CHECKER, draftIdIn, draftInput, seedMaterial, WRITER } from '../support/drafts'
import type { FakeFirebase } from '../support/fakeFirebase'
import { OWNER } from '../support/harness'
import { seedSignal } from '../support/words'

const here = path.dirname(fileURLToPath(import.meta.url))
const srcDir = path.resolve(here, '../../src')

/** console.* の全部の出力（どの関数でも。引数を文字にした物） */
let logs: string[] = []
const consoleFns = console as unknown as Record<string, (...args: unknown[]) => void>
const CONSOLE_METHODS = Object.keys(console).filter((k) => k !== 'Console' && typeof consoleFns[k] === 'function')

const textOf = (x: unknown): string => {
  if (typeof x === 'string') return x
  if (x instanceof Error) return `${x.message}\n${x.stack ?? ''}`
  try {
    return JSON.stringify(x) ?? String(x)
  } catch {
    return String(x)
  }
}

beforeEach(() => {
  logs = []
  for (const m of CONSOLE_METHODS)
    vi.spyOn(consoleFns, m).mockImplementation((...args: unknown[]) => {
      logs.push(args.map(textOf).join(' '))
    })
})
afterEach(() => vi.restoreAllMocks())

/** 道具の答え（Claude に渡る物）に出してはいけない物 */
function expectNothingLeaks(answers: readonly ToolAnswer[], keys: readonly string[]) {
  expect(answers.length).toBeGreaterThan(0)
  for (const a of answers) {
    const where = `${a.tool}${a.isError ? '（誤り）' : ''}`
    const lower = a.text.toLowerCase()
    // 道しるべの題・社名・URL（見張りの文字列・道しるべのホスト・道しるべの URL の道。ホストは小文字なので小文字でも比べる）
    expect(lower, where).not.toContain(GUIDE_SENTINEL.toLowerCase())
    expect(lower, where).not.toContain(GUIDE_HOST)
    expect(a.text, where).not.toContain('example.com/news/')
    // 作り手の印（maker）とその元の名前
    expect(a.text, where).not.toContain(FAKE_MAKER)
    expect(a.text, where).not.toMatch(/\bmaker\b|作り手/)
    // きっかけの鍵（s:… の語の鍵・u:… の URL の指紋）
    for (const k of keys) {
      expect(a.text, `${where} ${k}`).not.toContain(k)
      if (k.startsWith('u:')) expect(a.text, `${where} ${k}`).not.toContain(k.slice(2))
    }
    // 記事の件数（道しるべの数）。単位の無い数も（言い方に頼らない確かめは、下の比べ合わせのテスト）
    expect(a.text, where).not.toMatch(/記事[^\n。]{0,8}[0-9０-９]|道しるべ[^\n。]{0,8}[0-9０-９]|articles/)
  }
}

/**
 * ログに出してはいけない物: 道しるべ・作り手の名前・急上昇の語・URL・題（作り物の題は「作り物」で始まる）。ログは src/log.ts の JSON の1行
 * だけで、文字は ASCII の印と数と「[n字]」（文字列の長さ）だけ
 */
function expectQuietLogs() {
  expect(logs.length).toBeGreaterThan(0)
  for (const l of logs) {
    const lower = l.toLowerCase()
    expect(lower, l).not.toContain(GUIDE_SENTINEL.toLowerCase())
    expect(lower, l).not.toContain(TERM_SENTINEL.toLowerCase())
    expect(l, l).not.toContain(FAKE_MAKER)
    expect(l, l).not.toContain('://')
    expect(l, l).not.toContain('作り物')
    expect(l.replace(/\[\d+字\]/g, ''), l).toMatch(/^[\x20-\x7e]*$/)
    expect(typeof (JSON.parse(l) as { event?: unknown }).event, l).toBe('string')
  }
}

/** 言葉の記録（作り物のクラウドの言葉で、見出しが word の物） */
function wordDoc(fake: FakeFirebase, word: string) {
  return fake
    .recordDocs(OWNER)
    .map((d) => fake.record(OWNER, d.name.slice(d.name.lastIndexOf('/') + 1)))
    .map((r) => (r && typeof r.json === 'string' ? (JSON.parse(r.json) as Record<string, unknown>) : null))
    .find((w) => w?.word === word) as { articles: { title: string; url: string }[]; interest: string[] } | undefined
}

/** いちばん新しい版の記録（again の行を見る） */
function newestEdition(fake: FakeFirebase) {
  return fake
    .recordDocs(OWNER)
    .filter((d) => d.name.includes('/records/editions:'))
    .map((d) => fake.record(OWNER, d.name.slice(d.name.lastIndexOf('/') + 1)))
    .map((r) => JSON.parse(String(r!.json)) as { id: string; again: { term: string; articles: { title: string }[] }[] })
    .sort((a, b) => (a.id < b.id ? 1 : -1))[0]
}

/**
 * わざと失敗させる回（成功の回の後の、次の日の 12:00版の回）。guides が true なら、入れる時の切る・落とすを通らない形で、表に直に道しるべを
 * 入れる（長すぎる題・社名と、http の URL）
 */
async function failingRun(opts: AllToolsOptions = {}) {
  const guides = opts.guides ?? true
  const run = await runAllTools(opts)
  const s = run.s
  const answers: ToolAnswer[] = []
  const call = async (tool: string, args: Record<string, unknown> = {}) => {
    const r = await s.core.callTool(tool, { runId, ...args }, { grant: s.grant })
    answers.push({ tool, text: answerText(r), isError: r.isError === true })
    return r
  }
  s.clock.now = Date.UTC(2026, 10, 20, 1, 16)
  const begun = await s.core.callTool(
    'topic_begin_run',
    { kind: 'edition', model: WRITER, aiAsOf: '2026-05' },
    { grant: s.grant },
  )
  const runId = /runId: (r\d{12}-[0-9a-z]{4})/.exec(begun.text)![1]
  // 前の回と重ならない番号の候補と控え（つながる言葉・見出しの語も前の回の辞書の語と重ねない）
  for (const n of [11, 12, 13]) seedMaterial(s.core, runId, n)
  const long = seedSignal(s.core, runId, 1, { term: `${SIGNAL_TERM}の続き`, articles: [] })
  const plain = seedSignal(s.core, runId, 2, { term: `作り物の別の語${TERM_SENTINEL}`, articles: [] })
  if (guides) {
    const insert = (cid: string, title: string, outlet: string, url: string) =>
      s.core.store.sql.run(
        'INSERT INTO guide_links (run_id, cid, n, title, outlet_name, url) VALUES (?, ?, ?, ?, ?, ?)',
        runId,
        cid,
        0,
        title,
        outlet,
        url,
      )
    insert(
      long,
      `${FAKE_MAKER} ${GUIDE_SENTINEL} ${'あ'.repeat(400)}`,
      `${GUIDE_SENTINEL} ${'い'.repeat(100)}`,
      `https://${GUIDE_HOST}/news/${GUIDE_SENTINEL}-long`,
    )
    insert(
      plain,
      `作り物の題 ${GUIDE_SENTINEL}`,
      `作り物の社 ${GUIDE_SENTINEL}`,
      `http://example.com/news/${GUIDE_SENTINEL}-http`,
    )
    expect(Array.from(s.core.store.guideLinks(runId, long)[0].title).length).toBeGreaterThan(400)
    expect(s.core.store.guideLinks(runId, plain)[0].url).toMatch(/^http:\/\//)
  }
  await call('topic_status')
  await call('topic_list_candidates', { section: 'signals' })
  // 表に直に入れた長すぎる題・http の URL の道しるべは、組み立ての時にもう一度切る・落とすので、置ける（記録に決まりの外の値は入らない）
  const word = (term: string) => ({ new: { key: term, term, aliases: [], reading: 'つくりもののご', asOf: null } })
  const d11 = draftIdIn(
    (
      await call('topic_save_draft', {
        model: WRITER,
        word: draftInput(11, { word: word(`${SIGNAL_TERM}の続き`), trigger: long }),
      })
    ).text,
  )
  const d12 = draftIdIn(
    (
      await call('topic_save_draft', {
        model: WRITER,
        word: draftInput(12, { word: word(`作り物の別の語${TERM_SENTINEL}`), trigger: plain }),
      })
    ).text,
  )
  await call('topic_get_draft', { draft: d11 })
  await call('topic_get_draft', { draft: d12 })
  // checkWord で落ちる形（道しるべの付いた信号をきっかけにした言葉で、立場が1つだけ・一言でが長すぎる）: 置く時に断られ、誤りの文は欄の道だけ
  const bad = draftInput(13, { word: word(`作り物の三つ目の語${TERM_SENTINEL}`), trigger: long, oneLine: 'あ'.repeat(120) })
  bad.view = { ...bad.view, stances: bad.view.stances.slice(0, 1), split: null, paths: null }
  const refused = await call('topic_save_draft', { model: WRITER, word: bad })
  expect(refused.isError, refused.text).toBe(true)
  expect(refused.text).toMatch(/^- oneLine/m)
  expect(refused.text).toMatch(/^- view/m)
  // 言葉を足す誤り: 照合済みが門に届かない・照合していない下書き・知らない下書き
  expect((await call('topic_add_words', { items: [{ draft: d11, rank: 1 }] })).isError).toBe(true)
  s.clock.now += 3 * 60_000
  await call('topic_check_draft', { draft: d11, model: CHECKER, claims: 2, patches: [] })
  expect(
    (
      await call('topic_add_words', {
        items: [
          { draft: d11, rank: 1 },
          { draft: d12, rank: 2 },
        ],
      })
    ).isError,
  ).toBe(true)
  expect((await call('topic_add_words', { items: [{ draft: 'd:99', rank: 1 }] })).isError).toBe(true)
  // 照合の誤り（当たらない直す所）
  expect(
    (
      await call('topic_check_draft', {
        draft: d12,
        model: CHECKER,
        claims: 2,
        patches: [{ path: 'trigger', set: 'c0052', why: 'other' }],
      })
    ).isError,
  ).toBe(true)
  // 版を出す誤り: 門より少ない・知らない言葉・足していない下書き
  expect((await call('topic_add_edition', { order: [d11, d12] })).isError).toBe(true)
  expect((await call('topic_add_edition', { order: ['p:zzzzzzzz', 'p:yyyyyyyy', 'p:xxxxxxxx'] })).isError).toBe(true)
  // 信号は本文の無い候補で、読めない
  expect((await call('topic_read_article', { ref: long })).text).toContain('本文の無い信号です')
  await call('topic_status')
  return { run, answers }
}

describe('見張りの文字列（成功の回）', () => {
  it('16の道具の答え・topic_status・probe の答え・ログのどれにも、道しるべ・作り手の印・きっかけの鍵・記事の件数が出ない。急上昇の語はログに出ない', async () => {
    const run = await runAllTools()
    expect(new Set(run.answers.map((a) => a.tool))).toEqual(new Set(TOOL_NAMES))
    // 誤りの答えは、信号を読もうとした1つだけ（ほかの道具は全部、成功の答えで見張る）
    expect(run.answers.filter((a) => a.isError).map((a) => a.tool)).toEqual(['topic_read_article'])
    const keys = triggerKeysOf(run.s.core)
    // 守る物が本当にある: 急上昇の語の言葉の鍵が写しにあり、記録には道しるべ（切った題・落とした URL の後の2件）と作り手の印がある
    expect(keys.some((k) => k.startsWith('s:') && k.includes(TERM_SENTINEL.toLowerCase()))).toBe(true)
    expect(keys.some((k) => k.startsWith('u:'))).toBe(true)
    const trendDoc = wordDoc(run.fake, SIGNAL_TERM)
    expect(trendDoc).toBeTruthy()
    expect(trendDoc!.interest).toContain('maker')
    expect(trendDoc!.articles).toHaveLength(2)
    expect(trendDoc!.articles.every((a) => a.title.includes(GUIDE_SENTINEL))).toBe(true)
    expect(trendDoc!.articles[0].url).toContain(GUIDE_HOST)
    expect(Array.from(trendDoc!.articles[1].title).length).toBeLessThanOrEqual(200)
    // また話題に の行（前に届けた語の信号）も、道しるべ入りで版の記録にある（答えには行の数だけ）
    const edition = newestEdition(run.fake)
    expect(edition.again.map((a) => a.term)).toEqual([run.prev.word])
    expect(edition.again[0].articles[0].title).toContain(GUIDE_SENTINEL)
    expect(run.answers.find((a) => a.tool === 'topic_add_edition')!.text).toContain('また話題に: 1行')
    // probe の答えは、作り物の出どころから集めた probe の表（数と番号だけ）。行がある事を先に見てから、見張りの文字列が無い事を見る
    expect(run.probeText).toContain('probe の表（数と番号だけ')
    expect(run.probeText).toMatch(/^- fake-html: .*readable=\d/m)
    expect(run.answers.some((a) => a.tool === 'topic_status' && a.text === run.probeText)).toBe(true)
    // 急上昇の語そのものは、信号の行・言葉の行には出てよい（ログには出さない）
    expect(run.answers.some((a) => a.text.includes(SIGNAL_TERM))).toBe(true)
    expectNothingLeaks(run.answers, keys)
    expectQuietLogs()
  })
})

describe('見張りの文字列（わざと失敗させる回）', () => {
  it('表に直に入れた長すぎる題・決まりに外れる URL の道しるべ・checkWord で落ちる形・言葉を足す誤り・照合の誤り・版を出す誤りの、どの答え（誤りの文）とログにも出ない', async () => {
    const { run, answers } = await failingRun()
    const failed = answers.filter((a) => a.isError)
    expect(failed.length).toBeGreaterThanOrEqual(7)
    expectNothingLeaks([...run.answers, ...answers], triggerKeysOf(run.s.core))
    expectQuietLogs()
  })
})

describe('比べ合わせ（言い方に頼らない。作り直しの設計の 1.5 の 6・18）', () => {
  /** 答えの並び（道具の名前と、id の指紋をそろえた文） */
  const shapeOf = (answers: readonly ToolAnswer[]) =>
    answers.map((a) => `${a.tool}${a.isError ? '（誤り）' : ''}\n${normalizeIds(a.text)}`)

  it('道しるべを全部空にした回と、どの答えも同じ（記事の件数・題・社名・ホストが、答えのどこにも効かない）。わざと失敗させる回も同じ', async () => {
    const withGuides = await failingRun()
    const without = await failingRun({ guides: false })
    // 比べる物が本当に違う（記録の道しるべ・また話題に の道しるべ・利害の断りの印）
    expect(wordDoc(withGuides.run.fake, SIGNAL_TERM)!.articles).toHaveLength(2)
    expect(wordDoc(without.run.fake, SIGNAL_TERM)!.articles).toHaveLength(0)
    expect(newestEdition(withGuides.run.fake).again[0].articles).toHaveLength(1)
    expect(newestEdition(without.run.fake).again[0].articles).toHaveLength(0)
    expect(wordDoc(withGuides.run.fake, SIGNAL_TERM)!.interest).toContain('maker')
    expect(wordDoc(without.run.fake, SIGNAL_TERM)!.interest).not.toContain('maker')
    // 答えは、言葉の id の指紋（中身から決まる）のほかは同じ
    expect(shapeOf(without.run.answers)).toEqual(shapeOf(withGuides.run.answers))
    expect(shapeOf(without.answers)).toEqual(shapeOf(withGuides.answers))
    expect(without.run.probeText).toBe(withGuides.run.probeText)
  })

  it('作り手の名前の一覧を空にした回と、どの答えも同じ（利害の断りの印 maker の有る無し・数が、答えのどこにも効かない）', async () => {
    const withMakers = await runAllTools()
    const without = await runAllTools({ makers: { companies: [] } })
    expect(wordDoc(withMakers.fake, SIGNAL_TERM)!.interest).toContain('maker')
    expect(wordDoc(without.fake, SIGNAL_TERM)!.interest).not.toContain('maker')
    expect(shapeOf(without.answers)).toEqual(shapeOf(withMakers.answers))
  })
})

describe('ログを出す所', () => {
  /** 注釈を除いたコード（// の行末と /* … *\/。文字列の中の // は URL なので残す。d21.test.ts と同じ読み方） */
  const codeOf = (text: string) =>
    text
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((l) => l.replace(/(^|[^:'"`])\/\/.*$/, '$1'))
      .join('\n')
  const sourceFiles = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const p = path.join(dir, d.name)
      return d.isDirectory() ? sourceFiles(p) : p.endsWith('.ts') ? [p] : []
    })

  it('console を使うのは src/log.ts だけ（ほかの所は log・logError を通し、出す値は数・印・長さだけになる）', () => {
    const files = sourceFiles(srcDir)
    expect(files.length).toBeGreaterThan(20)
    const users = files.filter((f) => /\bconsole\b/.test(codeOf(fs.readFileSync(f, 'utf8'))))
    expect(users.map((f) => path.relative(srcDir, f))).toEqual(['log.ts'])
  })
})
