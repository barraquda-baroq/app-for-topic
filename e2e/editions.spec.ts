// 版の一覧（#/editions）と追いつき（#/catch-up）の E2E（docs/SPEC.md の 9.・4.7。■8 の A。設計: 段階2の 1.8・1.9・4.2・作り直しの設計の
// 3.5）。Firebase 無しで、時刻を決め（既定 2026-11-15（日）14:10）、テスト用のログインと作り物の版（e2e/helpers.ts の openTop）で開く。
// 作り物の版はテストの側でも同じ作り方で作って比べる（中身はすべて作り物。docs/SPEC.md の 3.）。
// - 版の一覧: 枠を新しい順に1行ずつ（作れなかった枠と理由の文・届いていない枠・受け取り中・新しい形の記録）。版の記録がある行は
//   「11/14（土）20:00版　〇〇税・△△条約・□□ ほか2語」（見出しの語を順位の順に3つまで。受け取り中は届いた分だけ）。押せる行を押すと
//   #/e/{版の id} へ移る（前の版の中身はトップの塊、ヘッダーの表示は e2e/flows.spec.ts で確かめる）。記録が1つも無ければ「まだ版はありません」。
//   360px では語の並びと「受け取り中」が名前の次の行へ送られ、山形の左に収まる（上限いっぱいの 40字の見出しの語が語の並びの頭に出る
//   行でも。作り物の版の extras の longWordTop。W3d で足した）
// - 追いつき: 行き先を直に開いた並び（catch-up-row の data-word-id の順を、テストの側で catchUpTargetIds・catchUpItems を同じ作り物で
//   計算して比べる）・「ことば — 一言で」の行だけ（「訂正あり」の前後は読み上げだけの括弧）・版ごとの小見出し・開いた後にその版の seen が
//   付く・0語の時の文・列が無いので L でも詳細は真ん中の小さな画面（履歴の state の side は null）・閉じると行の語のボタンへ戻る（クリップの
//   窓を開いたままの戻るでも。W3c の点検で足した）
// 言葉の版（W3c）で、話題のカード（top-card・続報の鎖）を言葉の行に作り替え、版の一覧の行に語の並びを足した
import { expect, test, type Page } from '@playwright/test'
import { catchUpItems, catchUpTargetIds } from '../src/domain/catchUp'
import { RECORD_LIMITS } from '../src/domain/limits'
import { repairWord } from '../src/domain/repair'
import { CATCH_UP_TEXTS, editionNameOfId, editionRowFailedText, editionWordsText } from '../src/features/top/texts'
import { makeFakeMonth, type FakeEdition } from '../src/test/fixtures/fakeEditions'
import { FAKE_OUTLETS } from '../src/test/fixtures/fakeOutlets'
import { collectDiagnosticsOnFailure, noHorizontalScroll, openTop, setSyncView, type ResolvedEditions } from './helpers'

collectDiagnosticsOnFailure()

/** テストの側で、端末に入れたのと同じ作り物の版を作る */
function monthOf(editions: ResolvedEditions | null) {
  if (!editions) throw new Error('作り物の版を入れていません')
  return makeFakeMonth({ ...editions, seed: editions.seed ?? 'fake-month' })
}

/** 版の一覧の行の [data-edition-id, data-kind] */
function rowsOf(page: Page): Promise<[string | null, string | null][]> {
  return page
    .getByTestId('editions-row')
    .evaluateAll((els) =>
      els.map((e) => [e.getAttribute('data-edition-id'), e.getAttribute('data-kind')] as [string | null, string | null]),
    )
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

/** 追いつきの画面の行の言葉の id（上から） */
function catchUpRowIds(page: Page): Promise<(string | null)[]> {
  return page
    .getByTestId('catch-up-page')
    .getByTestId('catch-up-row')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-word-id')))
}

/** 版の言葉（表示用の写し。order の順） */
function wordsOf(fe: FakeEdition) {
  return fe.topics.map((t) => {
    const r = repairWord(t, { outlets: FAKE_OUTLETS })
    if (r.kind !== 'ok') throw new Error('作り物の言葉を写しにできません')
    return r.value
  })
}

/** 版の一覧の行の文（「11/14（土）20:00版、〇〇税・△△条約・□□ ほか2語」。「、」は読み上げだけの区切り。語が無ければ名前だけ） */
function rowText(editionId: string, words: readonly string[], note = ''): string {
  const w = editionWordsText(words)
  return `${editionNameOfId(editionId)}${w ? `、${w}` : ''}${note}`
}

test.describe('版の一覧', { tag: ['@pc', '@s'] }, () => {
  test('枠を新しい順に1行ずつ（作れなかった枠と理由の文）。押せる行を押すと前の版 #/e/{id}、上の「いちばん新しい版を見る」でトップへ', async ({
    page,
  }) => {
    const { editions } = await openTop(page, '/editions', { expect: { testId: 'editions-page' } })
    const month = monthOf(editions)
    const editionIds = month.editions.map((e) => e.edition.id)
    const failIds = month.editionFails.map((f) => f.editionId)
    // いちばん古い記録の枠（11/13 12:00）から、いちばん新しい枠（11/15 12:00）まで。11/14 12:00 は作れなかった印だけ
    const expected = [...editionIds, ...failIds]
      .sort()
      .reverse()
      .map((id) => [id, failIds.includes(id) ? 'failed' : 'edition'])
    expect(expected.map(([id]) => id)).toEqual([
      '2026-11-15-12',
      '2026-11-14-20',
      '2026-11-14-12',
      '2026-11-13-20',
      '2026-11-13-12',
    ])
    await expect(page.getByTestId('editions-row')).toHaveCount(expected.length)
    expect(await rowsOf(page)).toEqual(expected)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('版の一覧')

    // 作れなかった枠: 理由の種類の言葉と、短い理由の文（記録のまま）。押せない
    const fail = month.editionFails[0]
    const failRow = page.locator(`[data-testid="editions-row"][data-edition-id="${fail.editionId}"]`)
    await expect(failRow).toContainText(`${editionNameOfId(fail.editionId)}${editionRowFailedText(fail.reasonKind)}`)
    await expect(failRow).toContainText(fail.reason)
    await expect(failRow.getByRole('link')).toHaveCount(0)

    // 版の記録がある行は押せて、その版の名前と語の並び（順位の順に3語まで・ほか n語。受け取り中ではない）
    for (const fe of month.editions) {
      const r = page.locator(`[data-testid="editions-row"][data-edition-id="${fe.edition.id}"]`)
      const words = fe.edition.order.map((id) => fe.topics.find((t) => t.id === id)!.word)
      expect(words).toHaveLength(5)
      await expect(r).toHaveText(rowText(fe.edition.id, words))
      await expect(r.locator('.editions-row-words')).toHaveText(`${words.slice(0, 3).join('・')} ほか2語`)
    }
    const target = '2026-11-14-20'
    const row = page.locator(`[data-testid="editions-row"][data-edition-id="${target}"]`)
    await row.getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`#/e/${target}$`))

    await page.goBack()
    await expect(page.getByTestId('editions-page')).toBeVisible()
    await page.getByRole('link', { name: 'いちばん新しい版を見る' }).click()
    await expect(page).toHaveURL(/#\/$/)
  })

  test('言葉がまだそろわない版は「受け取り中」を添え（語の並びは届いた分だけ）、押せる', async ({ page }) => {
    const { editions, newestEditionId } = await openTop(page, '/editions', {
      editions: { withholdNewest: 2 },
      expect: { testId: 'editions-page' },
    })
    const month = monthOf(editions)
    const newest = month.editions[month.editions.length - 1]
    const row = page.locator(`[data-testid="editions-row"][data-edition-id="${newestEditionId}"]`)
    await expect(row).toHaveAttribute('data-kind', 'receiving')
    // order の後ろの2語は端末に無いので、届いた3語だけ（「ほか n語」も付かない）
    const present = newest.edition.order.slice(0, 3).map((id) => newest.topics.find((t) => t.id === id)!.word)
    await expect(row).toHaveText(rowText(newestEditionId!, present, '受け取り中'))
    // ほかの版は受け取り中ではない
    await expect(page.locator('[data-testid="editions-row"][data-kind="receiving"]')).toHaveCount(1)
    await row.getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`#/e/${newestEditionId}$`))
  })

  test('360px でも、語の並びと「受け取り中」は次の行へ送られて山形の左に収まり、横にはみ出さない', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 })
    await openTop(page, '/editions', { editions: { withholdNewest: 2 }, expect: { testId: 'editions-page' } })
    await expect(page.locator('[data-testid="editions-row"][data-kind="receiving"]')).toHaveCount(1)
    await expect(page.locator('[data-testid="editions-row"][data-kind="edition"]').first()).toBeVisible()
    await narrowRowsFit(page)
  })

  test('360px でも、上限いっぱい（40字）の見出しの語が語の並びの頭に出る行（受け取り中も）は、折り返して山形の左に収まり、横にはみ出さない', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 760 })
    const { editions, newestEditionId } = await openTop(page, '/editions', {
      editions: { extras: ['longWordTop'], withholdNewest: 2 },
      expect: { testId: 'editions-page' },
    })
    const month = monthOf(editions)
    const newest = month.editions[month.editions.length - 1]
    const long = newest.topics.find((t) => t.id === month.scenes.extras!.longWordTop)!
    expect([...long.word]).toHaveLength(RECORD_LIMITS.word.word)
    // いちばん新しい版の行は受け取り中で、届いた4語（長い語が頭）のうち3語と「ほか1語」
    const row = page.locator(`[data-testid="editions-row"][data-edition-id="${newestEditionId}"]`)
    await expect(row).toHaveAttribute('data-kind', 'receiving')
    const present = newest.edition.order.slice(0, 4).map((id) => newest.topics.find((t) => t.id === id)!.word)
    expect(present[0]).toBe(long.word)
    await expect(row).toHaveText(rowText(newestEditionId!, present, '受け取り中'))
    await expect(row.locator('.editions-row-words')).toHaveText(`${present.slice(0, 3).join('・')} ほか1語`)
    // 長い語の行は、語の並びが2行より多く折り返す（1行に収まる短い語の行と同じ確かめを通る）
    const lines = await row.locator('.editions-row-words').evaluate((e) => {
      const lh = parseFloat(getComputedStyle(e).lineHeight)
      return e.getBoundingClientRect().height / lh
    })
    expect(lines, '長い語の並びは折り返す').toBeGreaterThan(1.5)
    await narrowRowsFit(page)
  })

  /**
   * 360px の版の一覧の行: 横にはみ出さず、名前・語の並び・受け取り中が山形の左に収まり、語の並びは名前の次の行へ送られる。箱
   * （getBoundingClientRect）だけでなく字そのもの（Range の右の端）も測り、字が箱からはみ出していない（scrollWidth）事も見る
   */
  async function narrowRowsFit(page: Page) {
    await noHorizontalScroll(page)
    const links = await page.locator('.editions-row-link').all()
    expect(links.length).toBeGreaterThan(1)
    for (const link of links) {
      const m = await link.evaluate((e) => {
        const box = (s: string) => e.querySelector(s)?.getBoundingClientRect() ?? null
        const go = box('.editions-row-go')!
        // 見える字（名前・語の並び・受け取り中。読み上げだけの「、」は除く）の、箱と字の右の端
        const parts = [...e.querySelectorAll<HTMLElement>('.editions-row-text > :not(.visually-hidden)')]
        const textRight = (c: HTMLElement) => {
          const range = document.createRange()
          range.selectNodeContents(c)
          return range.getBoundingClientRect().right
        }
        const words = e.querySelector<HTMLElement>('.editions-row-words')
        return {
          right: Math.max(...parts.map((c) => c.getBoundingClientRect().right)),
          text: Math.max(...parts.map(textRight)),
          overflow: parts.filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.className),
          goLeft: go.left,
          linkRight: e.getBoundingClientRect().right,
          width: document.documentElement.clientWidth,
          name: box('.editions-row-name')!.top,
          words: words?.getBoundingClientRect().top ?? null,
        }
      })
      expect(m.right, '語の並びは山形の左').toBeLessThanOrEqual(m.goLeft + 0.5)
      expect(m.text, '語の並びの字は山形の左').toBeLessThanOrEqual(m.goLeft + 0.5)
      expect(m.overflow, '字が箱からはみ出す所').toEqual([])
      expect(m.linkRight, '行は画面の中').toBeLessThanOrEqual(m.width + 0.5)
      // 狭い幅では、語の並びは名前の次の行へ送られる
      if (m.words !== null) expect(m.words, '語の並びは名前の下の行').toBeGreaterThan(m.name)
    }
  }

  test('版の記録が新しい形の枠は「新しい形の記録（アプリを更新してください）」で、押せない', async ({ page }) => {
    const { newestEditionId } = await openTop(page, '/editions', {
      editions: { extras: ['newerEdition'] },
      expect: { testId: 'editions-page' },
    })
    const row = page.locator(`[data-testid="editions-row"][data-edition-id="${newestEditionId}"]`)
    await expect(row).toHaveAttribute('data-kind', 'newer')
    await expect(row).toHaveText(`${editionNameOfId(newestEditionId!)}新しい形の記録（アプリを更新してください）`)
    await expect(row.getByRole('link')).toHaveCount(0)
  })

  test('版も印も無いいちばん新しい枠は、枠の時刻の30分後から、同期が落ち着いている時だけ「届いていません」', async ({ page }) => {
    const editions = { until: '2026-11-15', untilSlot: '12' as const }
    const missing = '[data-testid="editions-row"][data-edition-id="2026-11-15-20"]'
    // 20:20（30分の前）は、同期が済んでいても出さない
    await openTop(page, '/editions', { now: '2026-11-15T20:20:00+09:00', editions, expect: { testId: 'editions-page' } })
    await expect(page.getByTestId('editions-row')).toHaveCount(5)
    await expect(page.locator(missing)).toHaveCount(0)
    // 20:40 でも、受け取り中（落ち着いていない）の間は出さず、済むと出す
    await openTop(page, '/editions', {
      now: '2026-11-15T20:40:00+09:00',
      editions,
      sync: 'downloading',
      expect: { testId: 'editions-page' },
    })
    await expect(page.getByTestId('editions-row')).toHaveCount(5)
    await expect(page.locator(missing)).toHaveCount(0)
    await setSyncView(page, 'synced')
    await expect(page.getByTestId('editions-row')).toHaveCount(6)
    expect((await rowsOf(page))[0]).toEqual(['2026-11-15-20', 'missing'])
    await expect(page.locator(missing)).toHaveText('11/15（日）20:00版届いていません')
    await expect(page.locator(missing).getByRole('link')).toHaveCount(0)
    await setSyncView(page, 'offline')
    await expect(page.locator(missing)).toHaveCount(0)
  })

  test('記録が1つも無ければ「まだ版はありません」。360px で横にはみ出さない', async ({ page }) => {
    await openTop(page, '/editions', { editions: null, expect: { testId: 'editions-page' } })
    await expect(page.getByTestId('editions-page').getByText('まだ版はありません')).toBeVisible()
    await expect(page.getByTestId('editions-row')).toHaveCount(0)
    await page.setViewportSize({ width: 360, height: 760 })
    await noHorizontalScroll(page)
  })
})

test.describe('追いつき', { tag: ['@pc', '@s'] }, () => {
  test('直に開くと、最後に見た版より後の版の言葉を「ことば — 一言で」の行で並べる（新しい版から・版の中は順位の順）。開いた後にその版が見たになる', async ({
    page,
  }) => {
    const seen = ['2026-11-13-12']
    const { now, editions, newestEditionId } = await openTop(page, '/catch-up', {
      seen,
      expect: { testId: 'catch-up-page' },
    })
    const month = monthOf(editions)
    const byId = new Map(month.editions.map((e) => [e.edition.id, e]))
    const newest = byId.get(newestEditionId!)!
    const targets = catchUpTargetIds({
      now,
      editionIds: month.editions.map((e) => e.edition.id),
      seen: Object.fromEntries(seen.map((id) => [id, { seen: true }])),
      shownId: newestEditionId,
    })
    expect(targets).toEqual(['2026-11-14-20', '2026-11-13-20'])
    const items = catchUpItems(
      targets.map((id) => ({ editionId: id, order: byId.get(id)!.edition.order, words: wordsOf(byId.get(id)!) })),
      { editionId: newest.edition.id, words: wordsOf(newest) },
    )
    // 今の版にもある語（同じ termId）を外す事と、同じ語を新しい版の1つにまとめる事は、単体（src/domain/catchUp.test.ts の catchUpItems・
    // src/store/appStore.test.ts の loadCatchUp）が受け持つ。この作り物の版では、追いつく版と今の版の見出しの語は重ならない（30日の内に
    // 同じ語を見出しにしない決まりなので、外す・まとめるは守り。作り直しの設計の 2.9）ので、ここは重ならない事と並びの順だけを見る
    const inNewest = new Set(newest.topics.map((t) => t.termId))
    expect(items.some((it) => inNewest.has(it.word.termId))).toBe(false)
    expect(new Set(items.map((it) => it.word.termId)).size).toBe(items.length)
    expect(items.length).toBeGreaterThan(0)

    const main = page.getByTestId('catch-up-page')
    await expect(main).toHaveAttribute('data-edition-ids', targets.join(' '), { timeout: 15_000 })
    await expect(main.getByTestId('catch-up-row')).toHaveCount(items.length)
    await expect(main).not.toHaveAttribute('aria-busy', 'true')
    expect(await catchUpRowIds(page)).toEqual(items.map((it) => it.word.id))
    // 行は「ことば — 一言で」だけ（訂正のある言葉は「訂正あり」を添える。前後は読み上げだけの括弧）
    const corrected = new Set(month.corrections.map((c) => c.topicId))
    expect(items.some((it) => corrected.has(it.word.id))).toBe(true)
    for (const it of items)
      await expect(main.locator(`[data-testid="catch-up-row"][data-word-id="${it.word.id}"]`)).toHaveText(
        `${it.word.word} — ${it.word.oneLine}${corrected.has(it.word.id) ? '（訂正あり）' : ''}`,
      )
    // 括弧は読み上げだけ（見た目は「訂正あり」だけ）
    const mark = main.locator('[data-testid="catch-up-row"][data-correction="true"]').first()
    await expect(mark.locator('.catch-up-corrected')).toBeVisible()
    await expect(mark.locator('.visually-hidden')).toHaveText(['（', '）'])
    // 版ごとの小見出し（新しい版から。h2）
    const groups = main.getByTestId('catch-up-edition')
    const groupIds = [...new Set(items.map((it) => it.editionId))]
    await expect(groups).toHaveCount(groupIds.length)
    for (const [i, id] of groupIds.entries()) {
      await expect(groups.nth(i)).toHaveAttribute('data-edition-id', id)
      await expect(groups.nth(i).getByRole('heading', { level: 2 })).toHaveText(editionNameOfId(id)!)
    }
    // トップのカードは使わない・並べた語の数を出さない
    await expect(main.getByTestId('word-card')).toHaveCount(0)
    await expect(main).not.toContainText(/[0-9０-９]+語/)
    await expect(main.getByText(CATCH_UP_TEXTS.note)).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('追いつき')
    // 開いた後に、追いつく版が見たになる（今の版と、前から見た版はそのまま）
    for (const id of targets) await expect.poll(async () => (await readOf(page, id))?.seen ?? false, { message: id }).toBe(true)
    expect((await readOf(page, newestEditionId!))?.seen ?? false).toBe(false)
    await noHorizontalScroll(page)
  })

  test('追いつく版が無ければ「追いつく版はありません」（最後に見た版の後は今の版だけ）', async ({ page }) => {
    const { newestEditionId } = await openTop(page, '/catch-up', {
      seen: ['2026-11-14-20'],
      expect: { testId: 'catch-up-page' },
    })
    const main = page.getByTestId('catch-up-page')
    await expect(main).toHaveAttribute('data-edition-ids', '', { timeout: 15_000 })
    await expect(main.getByText('追いつく版はありません')).toBeVisible()
    await expect(main.getByTestId('catch-up-row')).toHaveCount(0)
    expect((await readOf(page, newestEditionId!))?.seen ?? false).toBe(false)
  })

  test('行を押すと詳細。列が無いので、L でも真ん中の小さな画面（履歴の state の side は null）。閉じると行へ戻り、淡くなる', async ({
    page,
  }) => {
    await openTop(page, '/catch-up', { seen: ['2026-11-13-12'], expect: { testId: 'catch-up-page' } })
    const main = page.getByTestId('catch-up-page')
    await expect(main).toHaveAttribute('data-edition-ids', /.+/, { timeout: 15_000 })
    await expect(main).not.toHaveAttribute('aria-busy', 'true')
    const row = main.getByTestId('catch-up-row').nth(1)
    const id = (await row.getAttribute('data-word-id'))!
    // 行の一言で の字を押しても、語のボタンと同じ
    await row.locator('.catch-up-text').click()
    await expect(page).toHaveURL(/#\/catch-up$/)
    expect(await sheetInHistory(page)).toEqual({ kind: 'topic', id, side: null })
    const detail = page.locator('.modal [data-testid="word-detail"]')
    await expect(detail).toBeVisible()
    await expect(detail).toHaveAttribute('data-word-id', id)
    await expect(detail).toHaveAttribute('data-mode', 'sheet')
    await expect(page.getByTestId('panel-slot')).toHaveCount(0)
    // 閉じると、追いつきの画面のまま（並びは変えず、開いた言葉は淡く）。フォーカスはその行の語のボタンへ
    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
    const same = main.locator(`[data-testid="catch-up-row"][data-word-id="${id}"]`)
    await expect(same).toHaveAttribute('data-read', 'true')
    await expect(same.getByRole('button')).toBeFocused()
    expect((await catchUpRowIds(page))[1]).toBe(id)
  })

  test('クリップの窓を開いたまま「戻る」で閉じても（窓が開いた所へ戻せない道）、その行の語のボタンへ戻る', async ({ page }) => {
    // 書き込みを断るようにして、クリップの窓を出す
    await page.addInitScript(() => {
      const deny = () => Promise.reject(new DOMException('書き込みは許可されていません', 'NotAllowedError'))
      if (navigator.clipboard) Object.defineProperty(navigator.clipboard, 'writeText', { value: deny, configurable: true })
      else Object.defineProperty(navigator, 'clipboard', { value: { writeText: deny }, configurable: true })
    })
    await openTop(page, '/catch-up', { seen: ['2026-11-13-12'], expect: { testId: 'catch-up-page' } })
    const main = page.getByTestId('catch-up-page')
    await expect(main).toHaveAttribute('data-edition-ids', /.+/, { timeout: 15_000 })
    await expect(main).not.toHaveAttribute('aria-busy', 'true')
    const row = main.getByTestId('catch-up-row').last()
    const id = (await row.getAttribute('data-word-id'))!
    await row.locator('.catch-up-open').click()
    const sheet = page.locator('.modal.topic-sheet')
    await expect(sheet.getByTestId('word-detail')).toHaveAttribute('data-word-id', id)
    await sheet.getByTestId('topic-clip').click()
    await expect(page.getByTestId('clip-dialog')).toBeVisible()
    await page.goBack()
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
    await expect(page.getByTestId('clip-dialog')).toHaveCount(0)
    await expect(page).toHaveURL(/#\/catch-up$/)
    const same = main.locator(`[data-testid="catch-up-row"][data-word-id="${id}"]`)
    await expect(same.locator('.catch-up-open')).toBeFocused()
    await expect(same.locator('.catch-up-open')).toBeInViewport()
  })
})
