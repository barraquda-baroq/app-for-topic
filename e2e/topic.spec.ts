// 言葉の詳細の E2E（docs/SPEC.md の 9. の「詳細」・14.5。設計: 段階2の 4.2 の塊 2・作り直しの設計の 3.3・2.5）。Firebase 無しで、テスト用の
// ログインと作り物の版を決めた時刻で入れて開き（e2e/helpers.ts の openTop）、トップのカードを待たずに開発用のフック（window.__ts.openTopic）で
// 詳細を開く（side を渡さないので、L も真ん中の小さな画面。L の右のパネルは e2e/top.spec.ts・e2e/layout.spec.ts）。
// S・M は下からのシート。［×］・Esc・戻るで閉じる・読み込み直すと開き直す・欄の並びと欄の印・いま世界では の AI の知識の文の見た目・
// AI の見方の枠（見出しの印と結びの文も枠の中）・view が null / paths が null の言葉（本物のストアの道で）・［知ってる］→［取り消す］→閉じても
// 記録が変わらない・［知ってる］→閉じると記録が付き、開き直すと「知ってる」の印・訂正が見出しの上に足した順・出どころ4つのリンク（決まりを
// 通した URL だけ・新しい窓）・詳細を開いても外のホストへ何も取りに行かない・上限いっぱいの言葉をシートの中だけで下まで送れる。
// 作り物の版はテストの側でも同じ作り方で作って比べる（中身はすべて作り物）
import { expect, test, type Page } from '@playwright/test'
import { repairWord, type ShownWord } from '../src/domain/repair'
import { searchLinks } from '../src/domain/searchLinks'
import { FAKE_TOPIC_SCENES, makeFakeMonth, type FakeMonth } from '../src/test/fixtures/fakeEditions'
import { FAKE_CREDIT_OUTLETS, FAKE_OUTLETS } from '../src/test/fixtures/fakeOutlets'
import { fetchingElements } from '../src/test/noFetch'
import { collectDiagnosticsOnFailure, noHorizontalScroll, openTop, type OpenTopOptions } from './helpers'

collectDiagnosticsOnFailure()

/** 開いた版の作り物（テストの側で同じ作り方で作った物）と、いちばん新しい版 */
interface Opened {
  month: FakeMonth
  newest: FakeMonth['editions'][number]
}

/**
 * 決めた時刻（既定 2026-11-15 14:10）で作り物の版を入れてトップを開き、ストアのいちばん新しい出せる版が開くまで待つ（トップの画面の
 * カードを待たない。ページの中で開発サーバーのストアのモジュールを読む）
 */
async function openForDetail(page: Page, options: OpenTopOptions = {}): Promise<Opened> {
  const r = await openTop(page, '/', { ...options, expect: { testId: 'top-page' } })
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
  return { month, newest: month.editions[month.editions.length - 1] }
}

/** 開発用のフックで詳細を開き、出るまで待つ（side は渡さない = S・M はシート、L は真ん中の小さな画面） */
async function openDetail(page: Page, wordId: string) {
  expect(await page.evaluate((id) => window.__ts.openTopic(id), wordId)).toBe(true)
  const detail = page.getByTestId('word-detail')
  await expect(detail).toHaveAttribute('data-word-id', wordId)
  return detail
}

/** 履歴の state の詳細の印（React Router の history.state.usr.sheet） */
function sheetInHistory(page: Page) {
  return page.evaluate(() => (window.history.state as { usr?: { sheet?: unknown } } | null)?.usr?.sheet ?? null)
}

/** ストアの「知ってる」の写し（その語。無ければ null） */
function knownRecord(page: Page, termId: string) {
  return page.evaluate(
    async ({ file, termId }) => {
      const m = (await import(/* @vite-ignore */ file)) as typeof import('../src/store/appStore')
      const r = m.useApp.getState().user.knownTerms[termId]
      return r ? { on: r.on, asOf: r.asOf } : null
    },
    { file: '/src/store/appStore.ts', termId },
  )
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

const sheet = (page: Page) => page.locator('.modal.topic-sheet')

test.describe('詳細のシート（作り物の版・Firebase 無し）', { tag: ['@pc', '@s', '@m'] }, () => {
  test(
    '開くとシート（題は版と種類・見出しへフォーカス）。［×］・Esc・戻るのどれでも閉じる',
    { tag: ['@ios'] },
    async ({ page }) => {
      const { newest } = await openForDetail(page)
      const id = newest.topics[0].id
      const url = page.url()

      let detail = await openDetail(page, id)
      await expect(detail).toHaveAttribute('data-mode', 'sheet')
      await expect(sheet(page).getByRole('heading', { level: 2 })).toHaveText('11/15（日）12:00版・きょうの話題')
      await expect(detail.locator('.word-title')).toBeFocused()
      expect(await sheetInHistory(page)).toMatchObject({ kind: 'topic', id, side: null })
      // 詳細は行き先にしない（URL は変わらない）
      expect(page.url()).toBe(url)
      await sheet(page).getByTestId('modal-close').click()
      await expect(detail).toHaveCount(0)
      expect(await sheetInHistory(page)).toBeNull()

      detail = await openDetail(page, id)
      await page.keyboard.press('Escape')
      await expect(detail).toHaveCount(0)

      detail = await openDetail(page, id)
      await page.goBack()
      await expect(detail).toHaveCount(0)
      expect(page.url()).toBe(url)
      await expect(page.getByTestId('top-page')).toBeVisible()
    },
  )

  test('読み込み直すと、開いていた言葉を開き直す', async ({ page }) => {
    const { newest } = await openForDetail(page)
    const id = newest.topics[FAKE_TOPIC_SCENES.person - 1].id
    await openDetail(page, id)
    await page.reload()
    await expect(page.getByTestId('word-detail')).toHaveAttribute('data-word-id', id, { timeout: 15_000 })
    // 開き直した後も、閉じれば印が外れる
    await sheet(page).getByTestId('modal-close').click()
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
    expect(await sheetInHistory(page)).toBeNull()
  })

  test('欄の並び・欄の印（basis ごと）・いま世界では の AI の知識の文の見た目・AI の見方の枠（見出しの印と結びの文も枠の中）', async ({
    page,
  }) => {
    const { newest } = await openForDetail(page)
    const word = shown(newest.topics[0])
    const detail = await openDetail(page, word.id)
    await expect(detail.getByTestId('word-field')).toHaveCount(6)
    expect(await detail.getByTestId('word-field').evaluateAll((els) => els.map((e) => e.getAttribute('data-field')))).toEqual([
      'what',
      'why',
      'now',
      'view',
      'related',
      'origins',
    ])
    await expect(detail.getByTestId('word-basis')).toHaveText(['資料で確かめた', '一部を資料で確かめた'])
    // AI の知識の文は前置きと左の線・地の色で、出典つきの文と見た目でも分ける
    const ai = detail.locator('[data-testid="word-now-part"][data-t="ai"]').first()
    await expect(ai).toContainText(/^AI の知識（2026年5月ごろまで）では、/)
    const looks = await ai.evaluate((e) => {
      const s = getComputedStyle(e)
      const checked = e.parentElement!.querySelector('[data-t="checked"]')!
      return {
        line: s.borderLeftWidth,
        ground: s.backgroundColor,
        checkedLine: getComputedStyle(checked).borderLeftWidth,
        checkedGround: getComputedStyle(checked).backgroundColor,
      }
    })
    expect(looks.line).toBe('3px')
    expect(looks.checkedLine).toBe('0px')
    expect(looks.ground).not.toBe(looks.checkedGround)
    // AI の見方は枠で囲み、見出しの印・利害の断り・結びの文も枠の中
    const view = detail.locator('[data-testid="word-field"][data-field="view"]')
    expect(await view.evaluate((e) => getComputedStyle(e).borderTopStyle)).toBe('solid')
    await expect(view.locator('.word-view-head')).toHaveText('AI の意見の欄です（事実の欄とは分けています）。')
    await expect(view.getByTestId('word-interest')).toHaveAttribute('data-interest', 'maker')
    await expect(view.getByTestId('word-view-closing')).toHaveText(
      'AI の見方です。偏りがありうるので、ほかの見方も確かめてください。',
    )
    await expect(view.getByTestId('word-stance')).toHaveCount(2)
    await noHorizontalScroll(page)
  })

  test('view が null の言葉は AI の見方の所を出さず、paths が null の言葉は進む先だけを出さない（端末のストアを通して）', async ({
    page,
  }) => {
    const { month } = await openForDetail(page, { editions: { extras: ['connectorRejects'] } })
    const { noView, noPaths } = month.scenes.extras!.connectorRejects!
    let detail = await openDetail(page, noView)
    await expect(detail.locator('[data-testid="word-field"][data-field="view"]')).toHaveCount(0)
    await expect(detail.getByTestId('word-view-closing')).toHaveCount(0)
    await expect(detail.getByTestId('word-interest')).toHaveCount(1)
    // 急上昇の語が見出しの語と違うので、きっかけは「急上昇の語から選びました」の形
    await expect(detail.getByTestId('word-trigger')).toContainText('Google トレンドの急上昇（日本）の語から選びました')
    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
    detail = await openDetail(page, noPaths)
    const view = detail.locator('[data-testid="word-field"][data-field="view"]')
    await expect(view.getByTestId('word-stance')).toHaveCount(3)
    await expect(view.locator('.word-split')).toHaveCount(1)
    await expect(view.locator('.word-paths')).toHaveCount(0)
    await expect(view.getByTestId('word-view-closing')).toBeVisible()
  })

  test('［知ってる］→［取り消す］→閉じても記録は変わらない。［知ってる］→閉じると記録が付き、開き直すと「知ってる」の印', async ({
    page,
  }) => {
    const { newest } = await openForDetail(page)
    const word = shown(newest.topics[1])
    let detail = await openDetail(page, word.id)
    const head = () => page.getByTestId('word-detail').locator('.word-head')

    await head().getByTestId('term-known').click()
    await expect(head()).toContainText('知ってるにしました')
    await head().getByRole('button', { name: '取り消す' }).click()
    await expect(head().getByTestId('term-known')).toBeVisible()
    await sheet(page).getByTestId('modal-close').click()
    await expect(detail).toHaveCount(0)
    expect(await knownRecord(page, word.termId)).toBeNull()

    detail = await openDetail(page, word.id)
    await head().getByTestId('term-known').click()
    // 押しただけでは書かない（閉じるまで［取り消す］で戻せる）
    expect(await knownRecord(page, word.termId)).toBeNull()
    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
    await expect.poll(() => knownRecord(page, word.termId)).toEqual({ on: true, asOf: word.asOf })

    detail = await openDetail(page, word.id)
    await expect(head().locator('.term-known-mark')).toHaveText('知ってる')
    await expect(head().getByTestId('term-known')).toHaveCount(0)
  })

  test('訂正は見出しの上に、足した順に「訂正: …」', async ({ page }) => {
    const { month } = await openForDetail(page)
    const id = month.scenes.corrections.twice
    const detail = await openDetail(page, id)
    const texts = month.corrections.filter((c) => c.topicId === id).map((c) => `訂正: ${c.text}`)
    expect(texts).toHaveLength(2)
    await expect(detail.getByTestId('word-correction')).toHaveText(texts)
    const above = await detail.evaluate((root) => {
      const box = root.querySelector('[data-testid="word-correction"]')!
      const title = root.querySelector('.word-title')!
      return Boolean(box.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING)
    })
    expect(above).toBe(true)
  })

  test('出どころ4つ: きっかけ・道しるべ・探す・出典のリンクは決まりを通した URL だけ、新しい窓。リンクにしない社（〇〇協会）は URL を文で', async ({
    page,
  }) => {
    const { newest } = await openForDetail(page)
    const word = shown(newest.topics[0])
    let detail = await openDetail(page, word.id)
    const origins = detail.locator('[data-testid="word-field"][data-field="origins"]')
    await expect(origins.locator('.word-sub')).toHaveText(['拾ったきっかけ', '記事への道しるべ', '探す', '説明の裏付け'])
    await expect(origins.getByTestId('word-article')).toHaveCount(word.articles.length)
    const hrefs = await origins
      .locator('a')
      .evaluateAll((as) =>
        as.map((a) => ({ href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') })),
      )
    expect(hrefs.map((h) => h.href)).toEqual([
      (word.trigger as { url: string }).url,
      ...word.articles.map((a) => a.url),
      ...searchLinks(word.searchQuery).map((l) => l.url),
      ...word.sources.map((s) => s.link),
    ])
    for (const h of hrefs) expect(h).toMatchObject({ target: '_blank', rel: 'noopener noreferrer' })
    // 道しるべの横にホスト名（文字だけ）
    await expect(origins.locator('.origin-host').first()).toHaveText('example.com')
    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
    // リンクにしない社
    const pdl = shown(newest.topics[FAKE_TOPIC_SCENES.pdlAndNoLink - 1])
    detail = await openDetail(page, pdl.id)
    const i = pdl.sources.findIndex((s) => s.outlet === FAKE_CREDIT_OUTLETS.noLink)
    const row = detail.getByTestId('word-source').nth(i)
    await expect(row.locator('a')).toHaveCount(0)
    await expect(row.locator('.word-url')).toHaveText(pdl.sources[i].url)
    await noHorizontalScroll(page)
  })

  test('知らない値・欄のある言葉（後の版のコネクタ）も出し、一覧に無い社の出典はリンクにしない', async ({ page }) => {
    const { month } = await openForDetail(page, { editions: { extras: ['newerValues'] } })
    const word = wordOf(month, month.scenes.extras!.newerValues!)
    const detail = await openDetail(page, word.id)
    await expect(detail.locator('.word-title-word')).toHaveText(word.word)
    await expect(detail.locator('[data-testid="word-field"][data-field="what"]').getByTestId('word-basis')).toHaveText(
      /^AI の知識/,
    )
    const last = detail.getByTestId('word-source').last()
    await expect(last.locator('a')).toHaveCount(0)
    await expect(last.getByTestId('word-credit')).toHaveCount(0)
    await noHorizontalScroll(page)
  })
})

// 端末から記事のホストへ取りに行かない（作り直しの設計の 2.5・9.2 の W3a）: 詳細を開いただけでは、道しるべ・探すリンク・アイコン・画像の
// どのホストへも要求を出さない（リンクは押すまで取りに行かない）。作り物の版の URL は https://example.com/… なので、要求が出ればその
// ホストが記録に残る。要求は2つの所で見張る: page.on('request') と、Chromium の CDP（Network.requestWillBeSent）。わざと壊して分かった
// 事（W3a）: CSS の背景画像・img・fetch は page.on('request') に出るが、SVG の <image href> の読み込みは出ない（CDP には出る）。あわせて
// 文書の要素も見る（a の href のほかに外のホストを指す URL・a の ping・style の url(…)。詳細の中は、取りに行く要素そのものも置かない。
// src/test/noFetch.ts）。文書全体の検査は、詳細を開く前の形と比べて足された物だけを見る（ログインの部品（Firebase Auth）が起動の時に
// 自分の script を head に足すため。詳細とは関わらない）。この端末（@pc・@s）はどちらも Chromium
test.describe('詳細を開いても外のホストへ取りに行かない', { tag: ['@pc', '@s'] }, () => {
  test('S のシート・L の右のパネルを開いた間の要求は、開発サーバーのホストだけ。先読みの link・画像・SVG の image も無い', async ({
    page,
  }) => {
    const { newest } = await openForDetail(page, { editions: { extras: ['newerValues'] } })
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
    // 見張りが効いている事を先に確かめる（開発サーバーへの要求が CDP に出る）
    const probe = `${new URL(page.url()).origin}/?cdp-probe=1`
    expect(await page.evaluate((u) => fetch(u).then((r) => r.ok), probe)).toBe(true)
    await expect.poll(() => seenByCdp.includes(probe)).toBe(true)
    // 詳細を開く前の文書の形（起動の時に足された物が落ち着いてから）
    await page.waitForLoadState('networkidle')
    const before = await page.evaluate(fetchingElements, { within: null, localHost: origin })
    expect(await page.getByTestId('word-detail').count()).toBe(0)
    for (const word of newest.topics) {
      const wide = (page.viewportSize()?.width ?? 0) >= 900
      if (wide) {
        await page.locator(`[data-testid="word-card"][data-word-id="${word.id}"] .word-card-open`).click()
      } else {
        expect(await page.evaluate((id) => window.__ts.openTopic(id), word.id)).toBe(true)
      }
      const detail = page.getByTestId('word-detail')
      await expect(detail).toHaveAttribute('data-word-id', word.id)
      await expect(detail).toHaveAttribute('data-mode', wide ? 'panel' : 'sheet')
      await expect(detail.locator('a').first()).toBeVisible()
      await page.waitForTimeout(300)
      expect(
        await page
          .locator('link[rel~="prefetch"], link[rel~="preconnect"], link[rel~="dns-prefetch"], link[rel~="preload"]')
          .count(),
      ).toBe(0)
      expect(await detail.locator('img, picture, iframe, video, audio').count()).toBe(0)
      // 文書全体: a の href のほかに外のホストを指す URL が無い（a の ping・style の url(…) も）。詳細の中: 取りに行く要素
      // （SVG の image・use・feImage・object・embed など）も置かない
      const now = await page.evaluate(fetchingElements, { within: null, localHost: origin })
      expect(now.filter((f) => !before.includes(f))).toEqual([])
      expect(await page.evaluate(fetchingElements, { within: '[data-testid="word-detail"]', localHost: null })).toEqual([])
      if (!wide) {
        await page.keyboard.press('Escape')
        await expect(detail).toHaveCount(0)
      }
    }
    await page.waitForTimeout(500)
    expect(outside).toEqual([])
  })
})

test.describe('長い言葉（作り物の版・Firebase 無し）', { tag: ['@s'] }, () => {
  test(
    '上限いっぱいの言葉も、シートの中だけで下まで送れる（後ろのページは動かない・横にはみ出さない）',
    { tag: ['@ios'] },
    async ({ page }) => {
      const { month } = await openForDetail(page, { editions: { extras: ['longWord'] } })
      const detail = await openDetail(page, month.scenes.extras!.longWord!)
      const body = sheet(page).locator('.modal-body')
      const before = await page.evaluate(() => window.scrollY)
      await body.evaluate((el) => el.scrollTo({ top: el.scrollHeight }))
      await expect(detail.locator('.word-foot')).toBeInViewport()
      expect(await page.evaluate(() => window.scrollY)).toBe(before)
      await noHorizontalScroll(page)
      const [scroll, width] = await body.evaluate((el) => [el.scrollWidth, el.clientWidth])
      expect(scroll).toBeLessThanOrEqual(width)
    },
  )
})
