// トップの E2E（docs/SPEC.md の 9.。設計: 段階2の 1.6〜1.8・4.2・作り直しの設計の 3.2）。Firebase 無しで、時刻を決め（2026-11-15（日）14:10）、
// テスト用のログインと作り物の版（e2e/helpers.ts の openTop）で開く。作り物の版はテストの側でも同じ作り方で作って比べる（中身はすべて作り物。
// docs/SPEC.md の 3.）。
// - S・M・L とも1列の一覧: 種類ごとの区切り（きょうの話題の言葉・知っておきたい言葉。中は order の順）・また話題に・この版の選び方
// - カードを押すと、今の行き先のまま履歴の state に詳細の印（sheet の id と side 'right'）が積まれる。L は右のパネルに出て、一覧と重ならない
// - 既読は開発用のフック（window.__ts.markRead）で付け、その場では淡くするだけ。読み込み直すと「既読 n件」に沈み、開くと出る
// - 見たにする: 同期の表示が受け取り中（downloading）の間は3秒たっても seen が付かず、落ち着いて（synced）から3秒で付く
// - 追いつきの帯（seen で作った並び。最後に見た版の後が1版だけの並びでは出ない）・［×］で消える・［追いつく］の行き先が #/catch-up
import { expect, test, type Page } from '@playwright/test'
import { makeFakeMonth } from '../src/test/fixtures/fakeEditions'
import { cardOf, collectDiagnosticsOnFailure, noHorizontalScroll, openTop, setSyncView, type ResolvedEditions } from './helpers'

collectDiagnosticsOnFailure()

/** テストの側で、端末に入れたのと同じ作り物の版を作る（いちばん新しい版） */
function newestOf(editions: ResolvedEditions | null) {
  if (!editions) throw new Error('作り物の版を入れていません')
  const month = makeFakeMonth({ ...editions, seed: editions.seed ?? 'fake-month' })
  return { month, newest: month.editions[month.editions.length - 1] }
}

/** 種類の区切り（data-kind）の中のカードの言葉の id */
function sectionIds(page: Page, kind: string) {
  return page
    .locator(`[data-testid="word-section"][data-kind="${kind}"] [data-testid="word-card"]`)
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-word-id')))
}

/** 端末のストアの、その版の既読の記録（開発サーバーのモジュールをそのまま読むので、アプリと同じ物） */
function readOf(page: Page, editionId: string): Promise<{ topicIds: string[]; seen: boolean } | null> {
  return page.evaluate(
    async ({ file, id }) => {
      const m = (await import(/* @vite-ignore */ file)) as typeof import('../src/store/appStore')
      const r = m.useApp.getState().user.reads[id]
      return r ? { topicIds: r.topicIds, seen: r.seen } : null
    },
    { file: '/src/store/appStore.ts', id: editionId },
  )
}

/** 履歴の state の詳細の印（React Router のハッシュの履歴は history.state.usr に置く） */
function sheetInHistory(page: Page): Promise<unknown> {
  return page.evaluate(() => (window.history.state as { usr?: { sheet?: unknown } } | null)?.usr?.sheet ?? null)
}

test.describe('1列の一覧（S・M）', { tag: ['@s', '@m'] }, () => {
  test('きょうの話題の言葉 → 知っておきたい言葉（区切りの中は order の順）・また話題に・この版の選び方。横にはみ出さない', async ({
    page,
  }) => {
    const { editions } = await openTop(page)
    const { newest } = newestOf(editions)
    await expect(page.getByTestId('word-section')).toHaveCount(2)
    await expect(page.getByTestId('word-section').getByRole('heading', { level: 2 })).toHaveText([
      'きょうの話題の言葉',
      '知っておきたい言葉',
    ])
    expect(await sectionIds(page, 'trend')).toEqual(newest.topics.filter((t) => t.kind === 'trend').map((t) => t.id))
    expect(await sectionIds(page, 'staple')).toEqual(newest.topics.filter((t) => t.kind === 'staple').map((t) => t.id))
    // カードは ことば・読み・一言で
    const first = cardOf(page, newest.edition.order[0])
    await expect(first.locator('.word-card-word')).toHaveText(newest.topics[0].word)
    await expect(first.locator('.word-card-reading')).toHaveText(newest.topics[0].reading)
    await expect(first.locator('.word-card-line')).toHaveText(newest.topics[0].oneLine)
    // また話題に（いちばん新しい版に2行）とこの版の選び方
    await expect(page.getByTestId('again-row')).toHaveCount(newest.edition.again.length)
    await expect(page.getByTestId('choice-note')).toContainText('この版の選び方: 急上昇の語と発表')
    await expect(page.getByTestId('choice-note')).toContainText('いま話題 3語・定番 2語を選びました')
    await expect(page.getByTestId('panel-slot')).toHaveCount(0)
    await noHorizontalScroll(page)
    await page.setViewportSize({ width: 360, height: 760 })
    await noHorizontalScroll(page)
  })

  test('カードを押すと、今の行き先のまま履歴の state に詳細の印（side は right）が積まれ、下からのシートが出る', async ({
    page,
  }) => {
    const { editions } = await openTop(page)
    const { newest } = newestOf(editions)
    const id = newest.edition.order[3]
    await cardOf(page, id).getByRole('button').click()
    await expect.poll(() => sheetInHistory(page)).toEqual({ kind: 'topic', id, side: 'right' })
    expect(await page.evaluate(() => window.location.hash)).toBe('#/')
    await expect(page.getByTestId('word-detail')).toHaveAttribute('data-mode', 'sheet')
  })

  test('また話題に の前の言葉を出せる行の語を押すと、その言葉の詳細が開く', async ({ page }) => {
    const { editions } = await openTop(page)
    const { month } = newestOf(editions)
    const { wordId } = month.scenes.again.word
    const row = page.locator(`[data-testid="again-row"][data-word-id="${wordId}"]`)
    await row.getByRole('button').click()
    await expect(page.getByTestId('word-detail')).toHaveAttribute('data-word-id', wordId)
  })
})

test.describe('1列の一覧と右のパネル（L）', { tag: ['@pc'] }, () => {
  test('一覧は最大 720px の1列で真ん中。右の差し込み口は空のまま。切り替えの列・2列は無い', async ({ page }) => {
    const { editions } = await openTop(page)
    const { newest } = newestOf(editions)
    expect([...(await sectionIds(page, 'trend')), ...(await sectionIds(page, 'staple'))]).toEqual(newest.edition.order)
    const box = (await page.getByTestId('top-edition').boundingBox())!
    const width = page.viewportSize()!.width
    expect(box.width).toBeLessThanOrEqual(720)
    expect(Math.abs(box.x - (width - box.x - box.width))).toBeLessThanOrEqual(2)
    await expect(page.getByTestId('panel-slot')).toHaveCount(1)
    await expect(page.getByTestId('panel-slot')).toHaveAttribute('data-side', 'right')
    await expect(page.getByTestId('panel-slot')).toBeEmpty()
    await expect(page.getByTestId('top-switcher')).toHaveCount(0)
    await noHorizontalScroll(page)
  })

  test('カードを押すと右のパネル（画面の右の端まで・一覧と重ならない）。一覧は使えるまま、次のカードで中身を替える（履歴を増やさない）', async ({
    page,
  }) => {
    const { editions } = await openTop(page)
    const { newest } = newestOf(editions)
    const [a, b] = newest.edition.order
    await cardOf(page, a).getByRole('button').click()
    await expect.poll(() => sheetInHistory(page)).toEqual({ kind: 'topic', id: a, side: 'right' })
    const detail = page.getByTestId('word-detail')
    await expect(detail).toHaveAttribute('data-mode', 'panel')
    const panel = page.locator('.topic-panel')
    await panel.evaluate((e) => Promise.all(e.getAnimations().map((x) => x.finished)))
    const p = (await panel.boundingBox())!
    const list = (await page.getByTestId('top-edition').boundingBox())!
    const width = page.viewportSize()!.width
    expect(Math.abs(p.x + p.width - width)).toBeLessThanOrEqual(1)
    expect(list.x + list.width).toBeLessThanOrEqual(p.x + 0.5)
    await expect(page.locator('.modal')).toHaveCount(0)
    expect(await page.getByTestId('top-edition').evaluate((e) => e.closest('[inert]') === null)).toBe(true)
    await noHorizontalScroll(page)
    // 一覧の次のカードを押すと、同じパネルの中身を替える
    const length = await page.evaluate(() => window.history.length)
    await cardOf(page, b).getByRole('button').click()
    await expect(detail).toHaveAttribute('data-word-id', b)
    expect(await page.evaluate(() => window.history.length)).toBe(length)
    // 閉じると一覧は真ん中に戻る
    await page.getByTestId('word-close').click()
    await expect(detail).toHaveCount(0)
    await expect(page.getByTestId('panel-slot')).toBeEmpty()
    const back = (await page.getByTestId('top-edition').boundingBox())!
    expect(Math.abs(back.x - (width - back.x - back.width))).toBeLessThanOrEqual(2)
  })
})

test.describe('既読・見た版・追いつきの帯', { tag: ['@pc', '@s', '@m'] }, () => {
  test('既読はその場では淡くするだけで、読み込み直すと「既読 n件」に沈み、開くと出る', async ({ page }) => {
    const { editions } = await openTop(page)
    const { newest } = newestOf(editions)
    const word = newest.topics[4]
    expect(await page.evaluate((id) => window.__ts.markRead(id), word.id)).toMatchObject({ ok: true, changed: true })
    const card = cardOf(page, word.id)
    await expect(card).toHaveAttribute('data-read', 'true')
    await expect(card).toBeVisible()
    await expect(page.getByTestId('top-read-fold')).toHaveCount(0)

    // 端末に保存してから開き直す（作り物の版は同じ物を入れ直すだけ）
    expect(await page.evaluate(async (f) => (await import(/* @vite-ignore */ f)).flushNow(), '/src/store/appStore.ts')).toBe(true)
    await openTop(page)
    const fold = page.getByTestId('top-read-fold')
    await expect(fold).toHaveCount(1)
    await expect(fold.getByRole('button', { name: '既読 1件' })).toHaveAttribute('aria-expanded', 'false')
    await expect(cardOf(page, word.id)).toBeHidden()
    expect(await sectionIds(page, 'staple')).not.toContain(word.id)
    await fold.getByRole('button', { name: '既読 1件' }).click()
    await expect(fold.getByRole('button', { name: '既読 1件' })).toHaveAttribute('aria-expanded', 'true')
    await expect(cardOf(page, word.id)).toBeVisible()
    await expect(cardOf(page, word.id)).toHaveAttribute('data-read', 'true')
  })

  test('受け取りの途中（downloading）は3秒たっても見たにならず、落ち着いて（synced）から3秒で見たになる', async ({ page }) => {
    const { newestEditionId } = await openTop(page, '/', { sync: 'downloading' })
    const id = newestEditionId!
    await page.waitForTimeout(4000)
    expect(await readOf(page, id)).toBeNull()
    await setSyncView(page, 'synced')
    await page.waitForTimeout(1500)
    expect(await readOf(page, id)).toBeNull()
    await expect.poll(() => readOf(page, id), { timeout: 5000 }).toEqual({ topicIds: [], seen: true })
  })

  test('一覧を操作すると、落ち着く前でもすぐ見たになる', async ({ page }) => {
    const { newestEditionId } = await openTop(page, '/', { sync: null })
    await page.getByTestId('top-edition').getByRole('heading', { level: 2 }).first().click()
    await expect.poll(() => readOf(page, newestEditionId!), { timeout: 3000 }).toEqual({ topicIds: [], seen: true })
  })

  test('最後に見た版の後に2つ見ていない版があると追いつきの帯。［×］で消え、版を見たにする', async ({ page }) => {
    await openTop(page, '/', { seen: ['2026-11-13-12'] })
    const band = page.getByTestId('catch-up-band')
    await expect(band).toContainText('見ていない版が 2つあります（11/13（金）20:00版から）')
    await band.getByRole('button', { name: '追いつきの知らせを閉じる' }).click()
    await expect(band).toHaveCount(0)
    for (const id of ['2026-11-13-20', '2026-11-14-20']) expect((await readOf(page, id))?.seen, id).toBe(true)
  })

  test('［追いつく］は #/catch-up へ', async ({ page }) => {
    await openTop(page, '/', { seen: ['2026-11-13-12'] })
    await page.getByTestId('catch-up-band').getByRole('link', { name: '追いつく' }).click()
    await expect(page).toHaveURL(/#\/catch-up$/)
  })

  test('最後に見た版の後が1版だけ（夜だけ開く並び）は、帯を出さない', async ({ page }) => {
    await openTop(page, '/', { seen: ['2026-11-13-20'] })
    await expect(page.getByTestId('word-card').first()).toBeVisible()
    await expect(page.getByTestId('catch-up-band')).toHaveCount(0)
  })

  // 見た版が1つも無い（初めて使う端末）場面は、別のテストにする（同じページで開き直すと、前の seen が端末（Dexie）に残り、
  // 「見た版が無い時」にならない。Playwright はテストごとに新しい文脈を作るので、ここでは端末が空。設計: 段階2の 1.8 の
  // 「30日の内に見た版が1つも無い時（初めて使う時）は出さない」）
  test('見た版が無い時（初めて使う端末）は、帯を出さない', async ({ page }) => {
    const { editions, newestEditionId } = await openTop(page)
    const { month } = newestOf(editions)
    await expect(page.getByTestId('word-card').first()).toBeVisible()
    await expect(page.getByTestId('catch-up-band')).toHaveCount(0)
    // 前提: 出している版より前の版は、どれも見たになっていない（出している版は 3秒で見たになるので見ない）
    for (const e of month.editions) {
      if (e.edition.id === newestEditionId) continue
      expect((await readOf(page, e.edition.id))?.seen ?? false, e.edition.id).toBe(false)
    }
  })
})

test.describe('前の版', { tag: ['@pc', '@s'] }, () => {
  test('#/e/{id} はその版の一覧と「前の版を見ています ［いちばん新しい版へ］」。押すとトップへ戻り、いちばん新しい版に付いていく', async ({
    page,
  }) => {
    const { editions } = await openTop(page, '/e/2026-11-14-20', { expect: 'shown' })
    const { newest } = newestOf(editions)
    await expect(page.getByTestId('top-edition')).toHaveAttribute('data-edition-id', '2026-11-14-20')
    const status = page.getByTestId('edition-status')
    await expect(status).toHaveAttribute('data-kind', 'past')
    await expect(status).toContainText('前の版を見ています')
    await status.getByRole('link', { name: 'いちばん新しい版へ' }).click()
    await expect(page).toHaveURL(/#\/$/)
    await expect(page.getByTestId('top-edition')).toHaveAttribute('data-edition-id', newest.edition.id)
    await expect(page.getByTestId('edition-status')).toHaveCount(0)
  })
})
