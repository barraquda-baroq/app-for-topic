// 言葉から言葉へ の E2E（作り直しの設計の 3.4・9.2 の W3b。D35。作者がいちばん良いとした所）。Firebase 無しで、テスト用のログインと作り物の
// 版を決めた時刻で入れて開き（e2e/helpers.ts の openTop）、S は開発用のフック（window.__ts.openTopic）でシート、L はトップのカードを押して
// 右のパネルを開く。確かめる事:
// - つながる言葉の語から、30日の内のその語の言葉の詳細へ進み、「← 〇〇へ戻る」で戻る（同じシート・パネルのまま・履歴を増やさない・
//   見出しへフォーカス・中身の頭へ送り直す。［×］・OS の戻るは今のまま閉じる）
// - 本文の中の言葉の印（点線）から進む
// - まだ取り上げていない語の言葉の箱（一行の説明・決まった文・探すリンク。Esc は箱だけを閉じる）と、トップの「また話題に」の前の言葉を
//   出せない行の箱
// - 前の言葉から（「〇〇（M/D）」）で前の版の言葉へ進む
// - 幅が変わっても（パネル ↔ シート）、進んだ先の言葉と押した［知ってる］はそのまま
// - L のパネルを出したまま別のカードで開き直すと、来た道は空に戻り、閉じた時はそのカードへフォーカスが戻る
// - 進んでも箱を開いても、外のホストへ取りに行かない（page.on('request')・CDP・文書の要素。e2e/topic.spec.ts と同じ見張り）
// - 押しても進んでも、既読（詳細を開いた言葉。版を見たにするのは外から開いた言葉の版だけ）と知ってる（押した語）の外で何も書かない
//   （ストアのアプリの記録の全体・localStorage・sessionStorage。D21）
// 作り物の版はテストの側でも同じ作り方で作って比べる（中身はすべて作り物）
import { expect, test, type Locator, type Page } from '@playwright/test'
import { FIXED_TEXTS } from '../src/domain/fixedTexts'
import { repairWord, type ShownWord } from '../src/domain/repair'
import { searchLinks } from '../src/domain/searchLinks'
import { makeFakeMonth, type FakeMonth } from '../src/test/fixtures/fakeEditions'
import { FAKE_OUTLETS } from '../src/test/fixtures/fakeOutlets'
import { fetchingElements } from '../src/test/noFetch'
import { cardOf, collectDiagnosticsOnFailure, noHorizontalScroll, openTop, tapSize, type OpenTopOptions } from './helpers'

collectDiagnosticsOnFailure()

interface Opened {
  month: FakeMonth
  net: FakeMonth['scenes']['net']
}

/** 作り物の版を入れてトップを開き、ストアのいちばん新しい出せる版が開くまで待つ */
async function openNet(page: Page, options: OpenTopOptions = {}): Promise<Opened> {
  const r = await openTop(page, '/', options)
  if (!r.editions || !r.newestEditionId) throw new Error('作り物の版を入れていません')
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
  const month = makeFakeMonth(r.editions)
  return { month, net: month.scenes.net }
}

function shown(raw: unknown): ShownWord {
  const r = repairWord(raw, { outlets: FAKE_OUTLETS })
  if (r.kind !== 'ok') throw new Error('作り物の言葉を写しにできません')
  return r.value
}

/** 作り物の言葉を id で（版をまたいで） */
function wordOf(month: FakeMonth, id: string): ShownWord {
  const raw = month.editions.flatMap((e) => e.topics).find((t) => t.id === id)
  if (!raw) throw new Error(`作り物の言葉 ${id} がありません`)
  return shown(raw)
}

const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 900

/** 詳細を開く（L はトップのカードを押して右のパネル、S・M は開発用のフックで下からのシート） */
async function openDetail(page: Page, wordId: string): Promise<Locator> {
  if (isWide(page)) await cardOf(page, wordId).locator('.word-card-open').click()
  else expect(await page.evaluate((id) => window.__ts.openTopic(id), wordId)).toBe(true)
  const detail = page.getByTestId('word-detail')
  await expect(detail).toHaveAttribute('data-word-id', wordId)
  await expect(detail).toHaveAttribute('data-mode', isWide(page) ? 'panel' : 'sheet')
  return detail
}

/** シートかパネル（中身を替えても同じ物のままかを見る） */
const frameOf = (page: Page) => page.locator(isWide(page) ? '.topic-panel' : '.modal.topic-sheet')
/** シート・パネルの中のスクロールする所 */
const scrollerOf = (page: Page) => page.locator(isWide(page) ? '.topic-panel-body' : '.modal.topic-sheet .modal-body')

/** つながる言葉の、その語の行（網を読み終えて行き先の種類が付くまで待つ） */
async function relatedRow(detail: Locator, termId: string): Promise<Locator> {
  const row = detail.locator(`[data-testid="word-related"][data-term-id="${termId}"]`)
  await expect(row).toHaveAttribute('data-dest', /^(word|ledger|note)$/)
  return row
}

/** 履歴の state の詳細の印 */
function sheetInHistory(page: Page) {
  return page.evaluate(() => (window.history.state as { usr?: { sheet?: unknown } } | null)?.usr?.sheet ?? null)
}

test.describe('つながる言葉・本文の中の言葉から進んで戻る', { tag: ['@pc', '@s', '@m'] }, () => {
  test('つながる言葉の語で、その言葉の詳細へ進み、「← 〇〇へ戻る」で戻る（同じシート・パネル・履歴を増やさない・見出しへ・頭へ送り直す）', async ({
    page,
  }) => {
    const { month, net } = await openNet(page)
    const from = wordOf(month, net.toWord.fromWordId)
    const to = wordOf(month, net.toWord.wordId)
    const url = page.url()
    const detail = await openDetail(page, from.id)
    const historyOpen = await page.evaluate(() => window.history.length)
    // 中身を替えても同じ物かを見る印（シート・パネルの要素に置く）
    await frameOf(page).evaluate((el) => {
      ;(el as HTMLElement & { __w3b?: number }).__w3b = 1
    })
    const row = await relatedRow(detail, net.toWord.termId)
    await expect(row).toHaveAttribute('data-dest', 'word')
    // つながる言葉の欄まで送ってから押す（押した後に中身の頭へ戻る事を見る）
    await row.scrollIntoViewIfNeeded()
    expect(await scrollerOf(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    await row.getByRole('button', { name: from.related.find((r) => r.termId === net.toWord.termId)!.term, exact: true }).click()

    await expect(detail).toHaveAttribute('data-word-id', to.id)
    await expect(detail.locator('.word-title-word')).toHaveText(to.word)
    await expect(detail.locator('.word-title')).toBeFocused()
    await expect.poll(() => scrollerOf(page).evaluate((el) => el.scrollTop)).toBe(0)
    expect(await frameOf(page).evaluate((el) => (el as HTMLElement & { __w3b?: number }).__w3b)).toBe(1)
    expect(await page.evaluate(() => window.history.length)).toBe(historyOpen)
    expect(await sheetInHistory(page)).toMatchObject({ kind: 'topic', id: to.id, trail: [from.id] })
    expect(page.url()).toBe(url)
    // 題は進んだ先の言葉の版
    await expect(frameOf(page).getByRole('heading', { level: 2 })).toHaveText('11/14（土）20:00版・きょうの話題')
    const back = detail.getByTestId('word-back')
    await expect(back).toHaveText(`←${from.word}へ戻る`)
    await expect(detail.getByRole('button', { name: `${from.word}へ戻る` })).toBeVisible()
    await noHorizontalScroll(page)

    await back.click()
    await expect(detail).toHaveAttribute('data-word-id', from.id)
    await expect(detail.getByTestId('word-back')).toHaveCount(0)
    await expect(detail.locator('.word-title')).toBeFocused()
    expect(await frameOf(page).evaluate((el) => (el as HTMLElement & { __w3b?: number }).__w3b)).toBe(1)
    expect(await page.evaluate(() => window.history.length)).toBe(historyOpen)
    expect(await sheetInHistory(page)).toEqual({ kind: 'topic', id: from.id, side: isWide(page) ? 'right' : null })

    // もう一度進んでから、OS の戻るで閉じる（進んだ分の履歴は無いので、開く前のトップへ1つで戻る）
    await (await relatedRow(detail, net.toWord.termId)).locator('button.word-related-term').click()
    await expect(detail).toHaveAttribute('data-word-id', to.id)
    await page.goBack()
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
    expect(page.url()).toBe(url)
    expect(await sheetInHistory(page)).toBeNull()
    expect(await page.evaluate(() => window.history.length)).toBe(historyOpen)
    await expect(page.getByTestId('top-page')).toBeVisible()
  })

  test('本文の中の言葉の印（点線）から進む。［×］で閉じると来た道ごと消える', async ({ page }) => {
    const { month, net } = await openNet(page)
    const detail = await openDetail(page, net.toWord.fromWordId)
    const mark = detail.locator(`[data-testid="term-mark"][data-term-id="${net.toWord.termId}"]`)
    await expect(mark).toHaveAttribute('data-dest', 'word')
    // 点線の印（ボタンの見た目は無く、字は本文のまま）
    expect(await mark.evaluate((el) => getComputedStyle(el).textDecorationStyle)).toBe('dotted')
    await mark.click()
    await expect(detail).toHaveAttribute('data-word-id', net.toWord.wordId)
    await expect(detail.getByTestId('word-back')).toHaveText(`←${wordOf(month, net.toWord.fromWordId).word}へ戻る`)
    await (isWide(page) ? page.getByTestId('word-close') : page.locator('.modal.topic-sheet').getByTestId('modal-close')).click()
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
    expect(await sheetInHistory(page)).toBeNull()
    // 開き直すと来た道は無い
    const again = await openDetail(page, net.toWord.fromWordId)
    await expect(again.getByTestId('word-back')).toHaveCount(0)
  })

  test('前の言葉から（「〇〇（M/D）」）で前の版の言葉へ進み、戻る', async ({ page }) => {
    const { month, net } = await openNet(page)
    const word = wordOf(month, net.deepen.wordId)
    const from = wordOf(month, net.deepen.fromWordId)
    const detail = await openDetail(page, word.id)
    const block = detail.getByTestId('word-backlinks')
    await expect(block.getByRole('heading', { level: 5 })).toHaveText('前の言葉から')
    const link = block.getByTestId('word-backlink')
    await expect(link).toHaveCount(1)
    await expect(link).toHaveText(`${from.word}（11/14）`)
    await link.click()
    await expect(detail).toHaveAttribute('data-word-id', from.id)
    await expect(detail.locator('.word-title')).toBeFocused()
    await detail.getByRole('button', { name: `${word.word}へ戻る` }).click()
    await expect(detail).toHaveAttribute('data-word-id', word.id)
  })
})

test.describe('言葉の箱（まだ詳しく取り上げていない語）', { tag: ['@pc', '@s'] }, () => {
  test('つながる言葉の語と本文の中の言葉の印で、行・段落のすぐ下に箱（一行の説明・決まった文・探すリンク）。Esc は箱だけを閉じる', async ({
    page,
  }) => {
    const { month, net } = await openNet(page)
    const word = wordOf(month, net.notYet.fromWordId)
    const r = word.related.find((x) => x.termId === net.notYet.termId)!
    const detail = await openDetail(page, word.id)
    const row = await relatedRow(detail, r.termId)
    await expect(row).toHaveAttribute('data-dest', 'note')
    const button = row.getByRole('button', { name: r.term, exact: true })
    await button.click()
    const box = row.getByTestId('term-note')
    await expect(box).toBeVisible()
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await expect(box.locator('.term-note-text')).toHaveText(r.line)
    await expect(box.locator('.term-note-notyet')).toHaveText(FIXED_TEXTS.relatedNotYet)
    const links = box.getByTestId('term-note-search').locator('a')
    expect(
      await links.evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')])),
    ).toEqual(searchLinks(r.term).map((s) => [s.url, '_blank', 'noopener noreferrer']))
    // 箱を開いても行き先は替わらない
    expect(await sheetInHistory(page)).toMatchObject({ id: word.id })
    await noHorizontalScroll(page)
    await page.keyboard.press('Escape')
    await expect(box).toHaveCount(0)
    await expect(button).toBeFocused()
    await expect(detail).toHaveAttribute('data-word-id', word.id)

    // 本文の中の印（note）: 段落のすぐ下
    const mark = detail.locator('[data-testid="term-mark"][data-dest="note"]').first()
    const termId = (await mark.getAttribute('data-term-id'))!
    await mark.click()
    const box2 = detail.getByTestId('term-note')
    await expect(box2).toHaveAttribute('data-term-id', termId)
    expect(
      await box2.evaluate((el, id) => Boolean(el.previousElementSibling?.querySelector(`[data-term-id="${id}"]`)), termId),
    ).toBe(true)
    // ［×］で閉じると印へフォーカス
    await box2.getByRole('button', { name: /の説明を閉じる$/ }).click()
    await expect(box2).toHaveCount(0)
    await expect(mark).toBeFocused()
    // 箱が無い時の Esc は今のまま閉じる
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
  })

  test('トップの「また話題に」で前の言葉を出せない行の語は、行のすぐ下に箱（一言の説明・探すリンク）。Esc で閉じる', async ({
    page,
  }) => {
    const { month } = await openNet(page)
    const newest = month.editions[month.editions.length - 1]
    const entry = newest.edition.again.find((a) => a.wordId === null)!
    const row = page.locator(`[data-testid="again-row"][data-term-id="${entry.termId}"]`)
    const button = row.getByRole('button', { name: entry.term, exact: true })
    await button.click()
    const box = row.getByTestId('term-note')
    await expect(box).toHaveAttribute('data-kind', 'ledger')
    await expect(box.locator('.term-note-text')).toHaveText(entry.oneLine)
    await expect(box.locator('.term-note-notyet')).toHaveCount(0)
    await expect(box.getByTestId('term-note-search')).toHaveCount(2)
    // 詳細は開かない
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
    await noHorizontalScroll(page)
    await page.keyboard.press('Escape')
    await expect(box).toHaveCount(0)
    await expect(button).toBeFocused()
  })
})

test.describe('幅が変わっても（L のパネル ↔ シート）', { tag: ['@pc'] }, () => {
  test('進んだ先の言葉・来た道・押した［知ってる］（まだ書いていない）はそのまま', async ({ page }) => {
    const { month, net } = await openNet(page)
    const from = wordOf(month, net.toWord.fromWordId)
    const to = wordOf(month, net.toWord.wordId)
    const detail = await openDetail(page, from.id)
    await (await relatedRow(detail, net.toWord.termId)).locator('button.word-related-term').click()
    await expect(detail).toHaveAttribute('data-word-id', to.id)
    await detail.locator('.word-head').getByTestId('term-known').click()
    await expect(detail.locator('.word-head')).toContainText('知ってるにしました')
    await page.setViewportSize({ width: 412, height: 860 })
    await expect(detail).toHaveAttribute('data-mode', 'sheet')
    await expect(detail).toHaveAttribute('data-word-id', to.id)
    await expect(detail.locator('.word-head')).toContainText('知ってるにしました')
    await expect(detail.locator('.word-head').getByRole('button', { name: `「${to.word}」の知ってるを取り消す` })).toBeVisible()
    await expect(detail.getByTestId('word-back')).toHaveText(`←${from.word}へ戻る`)
    // 書くのは閉じた時（まだ書いていない）
    expect(
      await page.evaluate(
        async ({ file, termId }) => {
          const m = (await import(/* @vite-ignore */ file)) as typeof import('../src/store/appStore')
          return m.getRawUserRecords().knownTerms[termId] ?? null
        },
        { file: '/src/store/appStore.ts', termId: to.termId },
      ),
    ).toBeNull()
  })
})

test.describe('L のパネルを出したまま別のカードで開き直す', { tag: ['@pc'] }, () => {
  test('言葉から進んだ後でも、来た道は空に戻り（パネルは作り直す）、閉じた時はその時に押したカードへフォーカスが戻る', async ({
    page,
  }) => {
    const { month, net } = await openNet(page)
    expect(isWide(page)).toBe(true)
    const detail = await openDetail(page, net.toWord.fromWordId)
    await (await relatedRow(detail, net.toWord.termId)).locator('button.word-related-term').click()
    await expect(detail).toHaveAttribute('data-word-id', net.toWord.wordId)
    const newest = month.editions[month.editions.length - 1]
    const other = newest.topics.find((t) => t.id !== net.toWord.fromWordId)!.id
    const card = cardOf(page, other).locator('.word-card-open')
    await card.click()
    await expect(detail).toHaveAttribute('data-word-id', other)
    await expect(detail.getByTestId('word-back')).toHaveCount(0)
    expect(await sheetInHistory(page)).toEqual({ kind: 'topic', id: other, side: 'right' })
    await expect(detail.locator('.word-title')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
    // 最初に開いたカード（来た道の最初の言葉）ではなく、今の言葉を開いたカードへ
    await expect(card).toBeFocused()
  })
})

test.describe('押す所の大きさ（指の端末）', { tag: ['@s'] }, () => {
  test('つながる言葉の語・「← 〇〇へ戻る」・前の言葉からは 34px 以上の高さ', async ({ page }) => {
    const { net } = await openNet(page)
    const detail = await openDetail(page, net.toWord.fromWordId)
    // 出る動き（シートは下から・少し縮めて）が終わってから測る（e2e/layout.spec.ts と同じ）
    const settled = () => frameOf(page).evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished)))
    await settled()
    const row = await relatedRow(detail, net.toWord.termId)
    await tapSize(row.locator('button.word-related-term'), 'つながる言葉の語', false)
    await row.locator('button.word-related-term').click()
    await tapSize(detail.getByTestId('word-back'), '「← 〇〇へ戻る」', false)
    await detail.getByTestId('word-back').click()
    expect(await page.evaluate((id) => window.__ts.openTopic(id), net.deepen.wordId)).toBe(true)
    await expect(detail).toHaveAttribute('data-word-id', net.deepen.wordId)
    await settled()
    await tapSize(detail.getByTestId('word-backlink'), '前の言葉から', false)
  })
})

// 外のホストへ取りに行かない（作り直しの設計の 2.5。e2e/topic.spec.ts と同じ見張り: page.on('request')・Chromium の CDP の
// Network.requestWillBeSent・文書の要素（src/test/noFetch.ts）。この端末（@pc・@s）はどちらも Chromium）。進んだ先・箱の中の探すリンク・
// 「また話題に」の箱を出しても、取りに行かない（リンクは押すまで取りに行かない）
test.describe('進んでも箱を開いても外のホストへ取りに行かない', { tag: ['@pc', '@s'] }, () => {
  test('つながる言葉・本文の印・前の言葉から・戻る・言葉の箱・また話題に の箱の間の要求は、開発サーバーのホストだけ', async ({
    page,
  }) => {
    const { month, net } = await openNet(page)
    const origin = new URL(page.url()).host
    const outside: string[] = []
    const isOutside = (url: string) =>
      !url.startsWith('data:') && !url.startsWith('blob:') && !url.startsWith('about:') && new URL(url).host !== origin
    page.on('request', (r) => {
      if (isOutside(r.url())) outside.push(r.url())
    })
    const cdp = await page.context().newCDPSession(page)
    const seenByCdp: string[] = []
    cdp.on('Network.requestWillBeSent', (e) => {
      seenByCdp.push(e.request.url)
      if (isOutside(e.request.url)) outside.push(`cdp: ${e.request.url}`)
    })
    await cdp.send('Network.enable')
    // 見張りが効いている事を先に確かめる
    const probe = `${new URL(page.url()).origin}/?cdp-probe=w3b`
    expect(await page.evaluate((u) => fetch(u).then((r) => r.ok), probe)).toBe(true)
    await expect.poll(() => seenByCdp.includes(probe)).toBe(true)
    await page.waitForLoadState('networkidle')
    const before = await page.evaluate(fetchingElements, { within: null, localHost: origin })
    const noFetch = async (label: string) => {
      await page.waitForTimeout(200)
      const now = await page.evaluate(fetchingElements, { within: null, localHost: origin })
      expect(
        now.filter((f) => !before.includes(f)),
        label,
      ).toEqual([])
      if (await page.getByTestId('word-detail').count())
        expect(await page.evaluate(fetchingElements, { within: '[data-testid="word-detail"]', localHost: null }), label).toEqual(
          [],
        )
      expect(
        await page
          .locator('link[rel~="prefetch"], link[rel~="preconnect"], link[rel~="dns-prefetch"], link[rel~="preload"]')
          .count(),
        label,
      ).toBe(0)
    }

    // また話題に の箱（トップ）
    const newest = month.editions[month.editions.length - 1]
    const entry = newest.edition.again.find((a) => a.wordId === null)!
    await page
      .locator(`[data-testid="again-row"][data-term-id="${entry.termId}"]`)
      .getByRole('button', { name: entry.term, exact: true })
      .click()
    await expect(page.getByTestId('term-note')).toBeVisible()
    await noFetch('また話題に の箱')
    await page.keyboard.press('Escape')

    // つながる言葉 → 進む → 戻る
    const detail = await openDetail(page, net.toWord.fromWordId)
    await (await relatedRow(detail, net.toWord.termId)).locator('button.word-related-term').click()
    await expect(detail).toHaveAttribute('data-word-id', net.toWord.wordId)
    await noFetch('つながる言葉から進んだ先')
    await detail.getByTestId('word-back').click()
    await expect(detail).toHaveAttribute('data-word-id', net.toWord.fromWordId)
    // 本文の印から進む（戻ってから、元の言葉で箱を開く）
    await detail.locator(`[data-testid="term-mark"][data-term-id="${net.toWord.termId}"]`).click()
    await expect(detail).toHaveAttribute('data-word-id', net.toWord.wordId)
    await noFetch('本文の印から進んだ先')
    await detail.getByTestId('word-back').click()
    await expect(detail).toHaveAttribute('data-word-id', net.toWord.fromWordId)
    // 言葉の箱（つながる言葉の行・本文の印）
    const noteRow = detail.locator('[data-testid="word-related"][data-dest="note"]').first()
    await noteRow.locator('button.word-related-term').click()
    await expect(detail.getByTestId('term-note')).toBeVisible()
    await noFetch('つながる言葉の箱')
    await page.keyboard.press('Escape')
    await detail.locator('[data-testid="term-mark"][data-dest="note"]').first().click()
    await expect(detail.getByTestId('term-note')).toBeVisible()
    await noFetch('本文の印の箱')
    await page.keyboard.press('Escape')
    // 前の言葉から
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
    const d2 = await openDetail(page, net.deepen.wordId)
    await d2.getByTestId('word-backlink').click()
    await expect(d2).toHaveAttribute('data-word-id', net.deepen.fromWordId)
    await noFetch('前の言葉から進んだ先')

    await page.waitForTimeout(500)
    expect(outside).toEqual([])
  })
})

test.describe('押しても進んでも何も書かない（D21）', { tag: ['@pc', '@s'] }, () => {
  test('箱・本文の印・つながる言葉・前の言葉から・戻るで、書くのは詳細を開いた言葉の既読（外から開いた言葉の版は見た）だけ', async ({
    page,
  }) => {
    const { month, net } = await openNet(page)
    type Raw = ReturnType<typeof import('../src/store/appStore').getRawUserRecords>
    const records = () =>
      page.evaluate(async (file) => {
        const m = (await import(/* @vite-ignore */ file)) as typeof import('../src/store/appStore')
        await m.flushNow()
        return JSON.parse(JSON.stringify(m.getRawUserRecords())) as Raw
      }, '/src/store/appStore.ts')
    const storages = () =>
      page.evaluate(() => ({
        local: JSON.stringify(Object.entries(localStorage).sort()),
        session: JSON.stringify(Object.entries(sessionStorage).sort()),
      }))
    /** 既読の形（版の id → 読んだ言葉（並べ替え）と見た。時刻の欄は比べない） */
    const readsShape = (r: Raw) =>
      Object.fromEntries(
        Object.entries(r.reads).map(([id, m]) => {
          const mark = m as unknown as { topicIds: string[]; seen: boolean }
          return [id, { topicIds: [...mark.topicIds].sort(), seen: mark.seen }]
        }),
      )

    // トップに出ている版（いちばん新しい版）は、一覧を見た・押した所で見たになる（src/features/top/useSeenMark.ts。D21 の外の今の決まり）。
    // 比べる前に見たにしておき、ここで比べるのを「詳細・言葉の箱・進む・戻る」が書く物だけにする
    const newestId = month.editions[month.editions.length - 1].edition.id
    await expect.poll(() => page.evaluate((id) => window.__ts.markSeen(id).ok, newestId)).toBe(true)
    const before = await records()
    expect(before.reads[newestId]).toMatchObject({ seen: true })
    const storageBefore = await storages()
    /** 詳細を開いた言葉（outside = カード・開発用のフックなど詳細の外から開いた。false = 言葉から進んだ先） */
    const opened: { id: string; outside: boolean }[] = []
    /** 今までに開いた言葉から、書いてよい既読の形（外から開いた言葉の版だけ見たにする。docs/SPEC.md の 7.4） */
    const expectedReads = () => {
      const want = readsShape(before)
      for (const o of opened) {
        const editionId = wordOf(month, o.id).editionId
        const mark = (want[editionId] ??= { topicIds: [], seen: false })
        if (!mark.topicIds.includes(o.id)) mark.topicIds = [...mark.topicIds, o.id].sort()
        if (o.outside) mark.seen = true
      }
      return want
    }
    /** 記録の全体（知ってる・既読のどちらも。触っていない版の既読は時刻まで前のまま） */
    const expectRecords = async (label: string) => {
      const now = await records()
      expect(Object.keys(now).sort(), label).toEqual(Object.keys(before).sort())
      expect(now.knownTerms, label).toEqual(before.knownTerms)
      expect(readsShape(now), label).toEqual(expectedReads())
      const touched = new Set(opened.map((o) => wordOf(month, o.id).editionId))
      for (const [id, rec] of Object.entries(before.reads))
        if (!touched.has(id)) expect(now.reads[id], `${label}: ${id}`).toEqual(rec)
      expect(await storages(), label).toEqual(storageBefore)
    }

    // 箱を開く・閉じる（また話題に・つながる言葉の行・本文の印）
    const newest = month.editions[month.editions.length - 1]
    const entry = newest.edition.again.find((a) => a.wordId === null)!
    await page
      .locator(`[data-testid="again-row"][data-term-id="${entry.termId}"]`)
      .getByRole('button', { name: entry.term, exact: true })
      .click()
    await page.keyboard.press('Escape')
    await expectRecords('また話題に の箱')
    const detail = await openDetail(page, net.notYet.fromWordId)
    opened.push({ id: net.notYet.fromWordId, outside: true })
    await (await relatedRow(detail, net.notYet.termId)).locator('button.word-related-term').click()
    await expect(detail.getByTestId('term-note')).toBeVisible()
    await page.keyboard.press('Escape')
    await detail.locator('[data-testid="term-mark"][data-dest="note"]').first().click()
    await page.keyboard.press('Escape')
    await expect(detail.getByTestId('term-note')).toHaveCount(0)
    await expectRecords('言葉の箱')

    // 進む・戻る（つながる言葉・本文の印・前の言葉から）。進んだ先（1つ前の版の言葉）は既読だけで、その版は見たにしない
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
    const d = await openDetail(page, net.toWord.fromWordId)
    opened.push({ id: net.toWord.fromWordId, outside: true })
    await (await relatedRow(d, net.toWord.termId)).locator('button.word-related-term').click()
    await expect(d).toHaveAttribute('data-word-id', net.toWord.wordId)
    opened.push({ id: net.toWord.wordId, outside: false })
    await d.getByTestId('word-back').click()
    await expect(d).toHaveAttribute('data-word-id', net.toWord.fromWordId)
    await d.locator(`[data-testid="term-mark"][data-term-id="${net.toWord.termId}"]`).click()
    await expect(d).toHaveAttribute('data-word-id', net.toWord.wordId)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
    await expectRecords('つながる言葉・本文の印から進む・戻る')
    const d2 = await openDetail(page, net.deepen.wordId)
    opened.push({ id: net.deepen.wordId, outside: true })
    await d2.getByTestId('word-backlink').click()
    await expect(d2).toHaveAttribute('data-word-id', net.deepen.fromWordId)
    opened.push({ id: net.deepen.fromWordId, outside: false })
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
    await expectRecords('前の言葉から')
    // 進んだ先の版（1つ前の版）は見ていないまま（前から見ていなければ）
    const prevEdition = wordOf(month, net.toWord.wordId).editionId
    expect(readsShape(await records())[prevEdition]?.seen).toBe(readsShape(before)[prevEdition]?.seen ?? false)
  })
})
