// ［クリップ］の E2E（D10・docs/SPEC.md の 7.6・9.・作り直しの設計の 3.7。設計: 段階2の 4.2 の塊 2）。Firebase 無しで、作り物の版を決めた
// 時刻で入れて開き（e2e/helpers.ts の openTop）、開発用のフック（window.__ts.openTopic）で言葉の詳細を開く。文はテストの側で同じ作り物から
// 作った clipText(word, corrections, outlets)（作り物の社の一覧 FAKE_OUTLETS。詳細と同じ一覧）と1字も違わない事を見る。
// - @pc: クリップボードの許可を与え、訂正が2つある時期で変わる語（いちばん新しい版の4位。ことば（読み）（説明の時点）・訂正を足した順）・
//   別の版の言葉（1つ前の版の3位。訂正1つ。端末から読む）・出典の書き方の形（1位の府省の作り物の社の「…を加工して作成」と CC BY-SA の
//   作り物の辞典）の文がクリップボードに入り、お知らせが出る
// - @pc: つながる言葉で別の言葉へ進んだ後（シートもボタンも同じまま）に押すと進んだ先の言葉の文、「← 戻る」の後は元の言葉の文。押しても
//   ストアのアプリの記録・localStorage・sessionStorage は変わらない（D21。W3c の点検で足した）
// - @s・@ios: writeText を断るようにして、文を選んだ窓の欄にフォーカスがあり、全部が選ばれ、同じ文。Esc で窓だけ閉じ、フォーカスは
//   ［クリップ］へ戻る。
// 言葉の版（W3c）で、話題（repairTopic・続報の鎖・extras の creditSources）から言葉（repairWord・訂正の場面 scenes.corrections・既定の
// 5語の出典の書き方）に作り替えた。中身はすべて作り物
import { expect, test, type Page } from '@playwright/test'
import { clipText } from '../src/domain/clipText'
import { CREDIT_PROCESSOR } from '../src/domain/credit'
import { asOfText } from '../src/domain/fixedTexts'
import { repairWord } from '../src/domain/repair'
import { makeFakeMonth, type FakeMonth } from '../src/test/fixtures/fakeEditions'
import { FAKE_OUTLETS } from '../src/test/fixtures/fakeOutlets'
import { collectDiagnosticsOnFailure, openTop } from './helpers'

collectDiagnosticsOnFailure()

/** 決めた時刻で作り物の版を入れて開き、ストアのいちばん新しい出せる版が開くまで待つ。返り値はテストの側で同じ作り方で作った版 */
async function openMonth(page: Page): Promise<FakeMonth> {
  const r = await openTop(page, '/', { expect: { testId: 'top-page' } })
  if (!r.editions || !r.newestEditionId) throw new Error('作り物の版を入れていません')
  // 端末の中を読み終えて、作り物の版が入るまで待ってから開く（別の版の言葉は、詳細が端末から読む）
  await expect
    .poll(
      () =>
        page.evaluate(async (file) => {
          const m = (await import(/* @vite-ignore */ file)) as typeof import('../src/store/appStore')
          const v = m.useApp.getState().opened.view
          return v?.kind === 'ready' ? v.editionId : null
        }, '/src/store/appStore.ts'),
      { timeout: 15_000 },
    )
    .toBe(r.newestEditionId)
  return makeFakeMonth(r.editions)
}

/** テストの側で作ったクリップの文（その言葉と、その言葉の訂正を足した順で） */
function clipOf(month: FakeMonth, wordId: string): string {
  const raw = month.editions.flatMap((e) => e.topics).find((t) => t.id === wordId)
  const word = repairWord(raw, { outlets: FAKE_OUTLETS })
  if (word.kind !== 'ok') throw new Error('作り物の言葉を写しにできません')
  const corrections = month.corrections.filter((c) => c.topicId === wordId).sort((a, b) => a.createdAt - b.createdAt)
  return clipText(word.value, corrections, FAKE_OUTLETS)
}

/** その言葉の詳細を開き（開発用のフック）、テストの側で作ったクリップの文を返す */
async function openForClip(page: Page, month: FakeMonth, wordId: string): Promise<string> {
  expect(await page.evaluate((id) => window.__ts.openTopic(id), wordId)).toBe(true)
  await expect(page.getByTestId('word-detail')).toHaveAttribute('data-word-id', wordId)
  return clipOf(month, wordId)
}

/** 端末のストアのアプリの記録の全体（保存してから。開発サーバーのモジュールをそのまま読むので、アプリと同じ物）と、端末の保存の印 */
function recordsOf(page: Page): Promise<{ records: string; local: string; session: string }> {
  return page.evaluate(async (file) => {
    const m = (await import(/* @vite-ignore */ file)) as typeof import('../src/store/appStore')
    await m.flushNow()
    return {
      records: JSON.stringify(m.getRawUserRecords()),
      local: JSON.stringify(Object.entries(localStorage).sort()),
      session: JSON.stringify(Object.entries(sessionStorage).sort()),
    }
  }, '/src/store/appStore.ts')
}

/** その版の既読の言葉 */
function readIdsOf(page: Page, editionId: string): Promise<string[]> {
  return page.evaluate(
    async ({ file, id }) => {
      const m = (await import(/* @vite-ignore */ file)) as typeof import('../src/store/appStore')
      return m.useApp.getState().user.reads[id]?.topicIds ?? []
    },
    { file: '/src/store/appStore.ts', id: editionId },
  )
}

/** 書き込みを断るようにする（許可されない・古いブラウザの代わり。どのブラウザでも同じ道を通る） */
async function denyClipboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const deny = () => Promise.reject(new DOMException('書き込みは許可されていません', 'NotAllowedError'))
    if (navigator.clipboard) Object.defineProperty(navigator.clipboard, 'writeText', { value: deny, configurable: true })
    else Object.defineProperty(navigator, 'clipboard', { value: { writeText: deny }, configurable: true })
  })
}

test.describe('［クリップ］（クリップボードを使える時）', { tag: ['@pc'] }, () => {
  test('押すと、ことば（読み）（説明の時点）・版・一言で・どういうもの？・訂正（足した順）・出どころの文がクリップボードに入り、お知らせが出る', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const month = await openMonth(page)
    const newest = month.editions[month.editions.length - 1]
    const wordId = month.scenes.corrections.twice
    const word = newest.topics.find((t) => t.id === wordId)!
    const expected = await openForClip(page, month, wordId)
    // 頭の行に説明の時点（詳細の見出しの横と同じ。D26）
    expect(word.asOf).not.toBeNull()
    await expect(page.getByTestId('word-asof')).toHaveText(asOfText(word.asOf)!)
    expect(expected.split('\n')[0]).toBe(`${word.word}（${word.reading}）（${asOfText(word.asOf)}）`)
    expect(expected.split('\n\n')[3].split('\n')).toHaveLength(2)
    expect(expected).toContain('\n\n出どころ:\n')
    expect(expected).not.toContain(word.why)

    await page.getByTestId('topic-clip').click()
    await expect(page.getByRole('status').filter({ hasText: 'クリップボードにコピーしました' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected)
    await expect(page.getByTestId('clip-dialog')).toHaveCount(0)
  })

  test('別の版の言葉（端末から読む・訂正1つ）と、出典の書き方の形（府省の作り物の社の「…を加工して作成」・CC BY-SA の作り物の辞典）', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const month = await openMonth(page)
    const newest = month.editions[month.editions.length - 1]

    // 1つ前の版の3位（訂正1つ）
    const once = await openForClip(page, month, month.scenes.corrections.once)
    expect(once.split('\n\n').filter((b) => b.startsWith('訂正: '))).toHaveLength(1)
    await page.getByTestId('topic-clip').click()
    await expect(page.getByRole('status').filter({ hasText: 'クリップボードにコピーしました' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(once)

    // いちばん新しい版の1位（府省の作り物の社と、CC BY-SA の作り物の辞典の出典）
    const first = await openForClip(page, month, newest.edition.order[0])
    expect(first).toContain(`を加工して作成（加工: ${CREDIT_PROCESSOR}）`)
    expect(first).toContain('CC BY-SA 4.0')
    expect(first).toContain('\n裏付け: 出典：')
    await page.getByTestId('topic-clip').click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(first)
  })
})

test.describe('［クリップ］（言葉から言葉へ進んだ後）', { tag: ['@pc'] }, () => {
  test('つながる言葉で進んだ先で押すと進んだ先の言葉の文、「← 戻る」で戻ってから押すと元の言葉の文。押しても記録は変わらない（D21）', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const month = await openMonth(page)
    const net = month.scenes.net.toWord
    const fromText = clipOf(month, net.fromWordId)
    const toText = clipOf(month, net.wordId)
    expect(toText).not.toBe(fromText)
    const toEditionId = month.editions.find((e) => e.topics.some((t) => t.id === net.wordId))!.edition.id

    // 元の言葉を開き、つながる言葉の語で進む（同じシートのまま中身を替える）
    await openForClip(page, month, net.fromWordId)
    const detail = page.getByTestId('word-detail')
    const row = detail.locator(`[data-testid="word-related"][data-term-id="${net.termId}"]`)
    await expect(row).toHaveAttribute('data-dest', 'word')
    await row.locator('button.word-related-term').click()
    await expect(detail).toHaveAttribute('data-word-id', net.wordId)
    // 進んだ先を開いた既読（D21 の外の今の決まり）が付き終えてから比べる
    await expect.poll(() => readIdsOf(page, toEditionId)).toContain(net.wordId)
    const before = await recordsOf(page)

    const clip = page.getByTestId('topic-clip')
    const toast = page.getByRole('status').filter({ hasText: 'クリップボードにコピーしました' })
    await clip.click()
    await expect(toast).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(toText)
    expect(await recordsOf(page)).toEqual(before)

    // 「← 〇〇へ戻る」で戻ってから押す
    await detail.getByTestId('word-back').click()
    await expect(detail).toHaveAttribute('data-word-id', net.fromWordId)
    await page.evaluate(() => navigator.clipboard.writeText(''))
    await clip.click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(fromText)
    expect(await recordsOf(page)).toEqual(before)
  })
})

test.describe('［クリップ］（クリップボードに書けない時）', { tag: ['@s', '@ios'] }, () => {
  test('断られると文を選んだ窓を出す（欄にフォーカスし全部を選ぶ・同じ文）。Esc で窓だけ閉じ、［クリップ］へ戻る', async ({
    page,
  }) => {
    await denyClipboard(page)
    const month = await openMonth(page)
    const expected = await openForClip(page, month, month.scenes.corrections.twice)
    const clip = page.getByTestId('topic-clip')
    await clip.click()
    const dialog = page.getByTestId('clip-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('選んでコピーしてください')
    const area = dialog.getByRole('textbox')
    await expect(area).toHaveValue(expected)
    await expect(area).toBeFocused()
    expect(await area.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, expected.length])
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(page.getByTestId('word-detail')).toBeVisible()
    await expect(clip).toBeFocused()
  })
})
