// 塊をまたぐ通しの E2E（docs/SPEC.md の 9.・14.5。設計: 段階2の 4.2 の塊 6・作り直しの設計の 3.）。トップ・詳細・版の一覧と追いつき・
// ヘッダーと設定の部品が、つながっているかを、画面の操作だけで確かめる（開発用のフックは、見た版の並びを作る seen と、前の版を待たずに
// 古い言葉を開く所だけに使う）。Firebase 無しで、時刻を決め（2026-11-15（日）14:10）、テスト用のログインと作り物の版（e2e/helpers.ts の
// openTop）で開く。作り物の版はテストの側でも同じ作り方で作って比べる（中身はすべて作り物。docs/SPEC.md の 3.）。
// - カードを押す → 詳細 → 閉じるとカードは淡く（その場では沈めない）、フォーカスはカードへ戻る → 次にトップを出した時に「既読 n件」へ沈む
// - S・M: 開いた詳細を閉じると、そのカードへ戻る（Safari の押し方・クリップの窓を開いたままの戻る・幅の往復でも）
// - L の右のパネル: 幅を変えるとシートと入れ替わる（フォーカスを失わない）・パネルの上のクリップの窓の Esc は窓だけ閉じる・言葉の箱の Esc は
//   箱だけ・閉じずに次のカードへ替えても、前の言葉で押した［知ってる］の語は次の言葉で「知ってる」の印になる
// - 言葉の箱が開いている時の Esc は、フォーカスが中身の外（［クリップ］の後・本文の字を押した後）でも箱だけを閉じる
// - ヘッダーの版の表示 → 版の一覧（行に語の並び）→ 前の版（版の表示が替わる・前の版の言葉の既読はその版に）→［いちばん新しい版へ］
// - 追いつきの帯 →［追いつく］→ 追いつきの画面（「ことば — 一言で」の行。L も真ん中の小さな画面）→ 戻ると帯が消える
// - 文字の大きさ（設定 → トップのカード・詳細の字が替わり、ヘッダーの字は替わらない）
// - ［知ってる］→ 次に開くと「知ってる」の印 → 設定の一覧で［戻す］→ 詳細にまた［知ってる］が出る
// - 時期で変わる語（7.4・D26）: 古い言葉のつながる言葉の行で［知ってる］→ 新しい説明の言葉（見出し）で［知ってる］→［取り消す］→ 古い言葉では
//   「知ってる」の印のまま
// 言葉の版（W3c）で、話題（国内｜世界の2列・ジャンルの区切り・続報・用語の一覧）の通しを、言葉の版（1列の一覧と右のパネル・つながる言葉・
// 言葉の箱・語の並びの版の一覧・一言の行の追いつき）に作り替えた。「知ってる」の語にも本文の印が付く（言葉から言葉へ進めるのは同じ。
// 作り直しの設計の 3.4）ので、段階2の「知ってるにした語の印が消える」は確かめない
import { expect, test, type Locator, type Page } from '@playwright/test'
import { makeFakeMonth, type FakeMonth } from '../src/test/fixtures/fakeEditions'
import { cardOf, collectDiagnosticsOnFailure, openTop, type ResolvedEditions } from './helpers'

collectDiagnosticsOnFailure()

/** テストの側で、端末に入れたのと同じ作り物の版を作る（いちばん新しい版も） */
function monthOf(editions: ResolvedEditions | null) {
  if (!editions) throw new Error('作り物の版を入れていません')
  const month = makeFakeMonth({ ...editions, seed: editions.seed ?? 'fake-month' })
  return { month, newest: month.editions[month.editions.length - 1] }
}

/** 作り物の言葉（記録）を id で（版をまたいで） */
function rawOf(month: FakeMonth, id: string) {
  const w = month.editions.flatMap((e) => e.topics).find((t) => t.id === id)
  if (!w) throw new Error(`作り物の言葉 ${id} がありません`)
  return w
}

/** L（幅 900px から。1列の一覧と右のパネル） */
function isWide(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 900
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

/** ストアの「知ってる」の記録（その語。無ければ null。押す前と後で1字も違わないかを見るため、記録の欄を全部返す） */
function knownRecord(page: Page, termId: string): Promise<Record<string, unknown> | null> {
  return page.evaluate(
    async ({ file, termId }) => {
      const m = (await import(/* @vite-ignore */ file)) as typeof import('../src/store/appStore')
      const r = m.useApp.getState().user.knownTerms[termId]
      return r ? (JSON.parse(JSON.stringify(r)) as Record<string, unknown>) : null
    },
    { file: '/src/store/appStore.ts', termId },
  )
}

/** 履歴の state の詳細の印（React Router のハッシュの履歴は history.state.usr に置く） */
function sheetInHistory(page: Page): Promise<unknown> {
  return page.evaluate(() => (window.history.state as { usr?: { sheet?: unknown } } | null)?.usr?.sheet ?? null)
}

/** 今フォーカスのある所が、その要素の中か */
function focusInside(target: Locator): Promise<boolean> {
  return target.evaluate((el) => el.contains(document.activeElement) && document.activeElement !== document.body)
}

/** カードの見出しの外（一言で）を押して詳細を開き、出るまで待つ（カードのどこを押しても見出しのボタンと同じ） */
async function openFromCard(page: Page, card: Locator, wordId: string): Promise<Locator> {
  await card.locator('.word-card-line').click()
  const detail = page.getByTestId('word-detail')
  await expect(detail).toHaveAttribute('data-word-id', wordId)
  return detail
}

/** 開いている詳細を［×］で閉じる（L のパネルは頭の行の word-close、シート・真ん中の小さな画面は Modal の modal-close） */
async function closeDetail(page: Page): Promise<void> {
  const panel = page.locator('.topic-panel')
  if (await panel.count()) await panel.getByTestId('word-close').click()
  else await page.locator('.modal.topic-sheet').getByTestId('modal-close').click()
  await expect(page.getByTestId('word-detail')).toHaveCount(0)
}

/** 「既読 n件」に沈んだカードを出す（一覧に1つの畳む所を開く） */
async function unfold(page: Page): Promise<void> {
  const button = page.getByTestId('top-read-fold').locator('.top-read-fold-btn')
  if ((await button.getAttribute('aria-expanded')) === 'false') await button.click()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
}

/** 歯車で設定を開き、［‹ 戻る］でトップへ戻る（トップの画面を出し直す） */
async function viaSettings(page: Page, inSettings?: () => Promise<void>): Promise<void> {
  await page.getByTestId('open-settings').click()
  await expect(page.getByTestId('app-settings')).toBeVisible()
  if (inSettings) await inSettings()
  await page.getByTestId('settings-back').click()
  await expect(page.getByTestId('top-edition')).toBeVisible()
}

/** つながる言葉の、その語の行（網を読み終えて行き先の種類が付くまで待つ） */
async function relatedRow(detail: Locator, termId: string): Promise<Locator> {
  const row = detail.locator(`[data-testid="word-related"][data-term-id="${termId}"]`)
  await expect(row).toHaveAttribute('data-dest', /^(word|ledger|note)$/)
  return row
}

/** 書き込みを断るようにする（クリップの窓の道を通す。許可されない・古いブラウザの代わり） */
async function denyClipboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const deny = () => Promise.reject(new DOMException('書き込みは許可されていません', 'NotAllowedError'))
    if (navigator.clipboard) Object.defineProperty(navigator.clipboard, 'writeText', { value: deny, configurable: true })
    else Object.defineProperty(navigator, 'clipboard', { value: { writeText: deny }, configurable: true })
  })
}

test.describe('カード → 詳細 → 既読', { tag: ['@pc', '@s', '@m'] }, () => {
  test('カードを押すと詳細。閉じるとカードは淡くなり（その場では沈めない）、フォーカスはカードへ戻る。次にトップを出した時に「既読 1件」へ沈む', async ({
    page,
  }) => {
    const { editions } = await openTop(page)
    const { newest } = monthOf(editions)
    const wide = isWide(page)
    const word = newest.topics[1]
    const other = newest.topics[2]
    const card = cardOf(page, word.id)

    const detail = await openFromCard(page, card, word.id)
    await expect(detail).toHaveAttribute('data-mode', wide ? 'panel' : 'sheet')
    await expect(detail.locator('.word-title-word')).toHaveText(word.word)
    // 開いた時に、その言葉を既読に・その版を見たにする（1回で書く）
    await expect.poll(() => readOf(page, newest.edition.id)).toEqual({ topicIds: [word.id], seen: true })

    await closeDetail(page)
    await expect(card).toHaveAttribute('data-read', 'true')
    await expect(card).toBeVisible()
    await expect(card.locator('.word-card-open')).toBeFocused()
    await expect(page.getByTestId('top-read-fold')).toHaveCount(0)
    // 見出しは淡い字（読んでいないカードと違う色）
    const headColor = (l: Locator) => l.locator('.word-card-head').evaluate((e) => getComputedStyle(e).color)
    expect(await headColor(card)).not.toBe(await headColor(cardOf(page, other.id)))

    // ほかの画面から戻ると、沈める並びを取り直す（一覧に1つの「既読 n件」）
    await viaSettings(page)
    const fold = page.getByTestId('top-read-fold')
    await expect(fold.getByRole('button', { name: '既読 1件' })).toHaveAttribute('aria-expanded', 'false')
    await expect(fold.locator(`[data-testid="word-card"][data-word-id="${word.id}"]`)).toBeHidden()
    await expect(cardOf(page, other.id)).toBeVisible()
    await unfold(page)
    await expect(cardOf(page, word.id)).toBeVisible()
    // 沈んだカードからも開ける
    await openFromCard(page, cardOf(page, word.id), word.id)
    await closeDetail(page)
    await expect(cardOf(page, word.id).locator('.word-card-open')).toBeFocused()
  })
})

// 閉じた時は開いたカードの見出しのボタンへ戻す（設計: 段階2の 2. の「閉じた時は開いたカードの見出しのボタンへ戻す」）。シートが開いた所へ
// 戻せない道（Safari の押し方・クリップの窓を開いたままの戻る・幅の往復）でも同じ
test.describe('S・M: 開いた詳細を閉じる', { tag: ['@s', '@m'] }, () => {
  /** 一覧の下の方のカード（画面の外から送って押す） */
  async function lowerCard(page: Page): Promise<{ id: string; card: Locator }> {
    const { editions } = await openTop(page)
    const { newest } = monthOf(editions)
    const id = newest.edition.order[newest.edition.order.length - 1]
    const card = cardOf(page, id)
    await expect(card).toHaveCount(1)
    await card.scrollIntoViewIfNeeded()
    return { id, card }
  }
  /** フォーカスがそのカードの見出しのボタンにあり、画面の中に見えている */
  async function expectFocusBack(card: Locator): Promise<void> {
    await expect(card.locator('.word-card-open')).toBeFocused()
    await expect(card.locator('.word-card-open')).toBeInViewport()
  }

  test('Safari のように押したボタンへフォーカスが移らなくても、［×］で閉じるとそのカードへ戻る', async ({ page }) => {
    const { id, card } = await lowerCard(page)
    // Safari は押したボタンへフォーカスを移さない（mousedown の既定の動きを止めると Chromium も同じになる）
    await page.evaluate(() => {
      document.addEventListener(
        'mousedown',
        (e) => {
          if (e.target instanceof Element && e.target.closest('.word-card-open')) e.preventDefault()
        },
        true,
      )
    })
    await card.locator('.word-card-open').click()
    await expect(page.getByTestId('word-detail')).toHaveAttribute('data-word-id', id)
    await closeDetail(page)
    await expectFocusBack(card)
  })

  test('クリップの窓を開いたまま「戻る」で閉じても、そのカードへ戻る', async ({ page }) => {
    await denyClipboard(page)
    const { id, card } = await lowerCard(page)
    await openFromCard(page, card, id)
    await page.locator('.modal.topic-sheet').getByTestId('topic-clip').click()
    await expect(page.getByTestId('clip-dialog')).toBeVisible()
    await page.goBack()
    await expect(page.getByTestId('word-detail')).toHaveCount(0)
    await expect(page.getByTestId('clip-dialog')).toHaveCount(0)
    await expectFocusBack(card)
  })

  test('開いたまま幅を L へ広げて戻してから［×］で閉じても、そのカードへ戻る', async ({ page }) => {
    const { id, card } = await lowerCard(page)
    const size = page.viewportSize()!
    await openFromCard(page, card, id)
    await page.setViewportSize({ width: 1024, height: 768 })
    await expect(page.getByTestId('word-detail')).toHaveAttribute('data-mode', 'panel')
    await page.setViewportSize(size)
    await expect(page.getByTestId('word-detail')).toHaveAttribute('data-mode', 'sheet')
    await card.scrollIntoViewIfNeeded()
    await closeDetail(page)
    await expectFocusBack(card)
  })
})

test.describe('L の右のパネル', { tag: ['@pc'] }, () => {
  test('幅を変えると、同じ詳細のままパネルとシートが入れ替わる（フォーカスは詳細の中のまま）。閉じると同じ言葉のカードへ戻る', async ({
    page,
  }) => {
    const { editions } = await openTop(page)
    const { newest } = monthOf(editions)
    const word = newest.topics[1]
    await openFromCard(page, cardOf(page, word.id), word.id)
    const panel = page.locator('.topic-panel')
    await expect(panel).toBeVisible()

    // M（向きを変えたタブレット）: 下からのシート
    await page.setViewportSize({ width: 800, height: 900 })
    const sheet = page.locator('.modal.topic-sheet')
    await expect(sheet.getByTestId('word-detail')).toHaveAttribute('data-word-id', word.id)
    await expect(sheet.getByTestId('word-detail')).toHaveAttribute('data-mode', 'sheet')
    await expect(panel).toHaveCount(0)
    await expect.poll(() => focusInside(sheet)).toBe(true)
    expect(await sheetInHistory(page)).toEqual({ kind: 'topic', id: word.id, side: 'right' })

    // L へ戻すと、またパネル
    await page.setViewportSize({ width: 1400, height: 900 })
    await expect(panel.getByTestId('word-detail')).toHaveAttribute('data-word-id', word.id)
    await expect(sheet).toHaveCount(0)
    await expect.poll(() => focusInside(panel)).toBe(true)
    expect(await page.evaluate(() => document.getElementById('root')?.inert)).toBe(false)

    await closeDetail(page)
    expect(await sheetInHistory(page)).toBeNull()
    await expect(cardOf(page, word.id).locator('.word-card-open')).toBeFocused()
  })

  test('パネルの上のクリップの窓で Esc を押すと窓だけ閉じ、フォーカスは［クリップ］へ。もう一度 Esc でパネルが閉じる', async ({
    page,
  }) => {
    await denyClipboard(page)
    const { editions } = await openTop(page)
    const { newest } = monthOf(editions)
    const word = newest.topics[2]
    const detail = await openFromCard(page, cardOf(page, word.id), word.id)
    const panel = page.locator('.topic-panel')
    const clip = panel.getByTestId('topic-clip')
    await clip.click()
    const dialog = page.getByTestId('clip-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('textbox')).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(detail).toBeVisible()
    await expect(detail).toHaveAttribute('data-mode', 'panel')
    await expect(clip).toBeFocused()
    expect(await sheetInHistory(page)).toMatchObject({ id: word.id })

    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
    await expect(cardOf(page, word.id).locator('.word-card-open')).toBeFocused()
  })

  test('パネルの中の言葉の箱で Esc を押すと箱だけ閉じ、語のボタンへ戻る', async ({ page }) => {
    const { editions } = await openTop(page)
    const { month } = monthOf(editions)
    const { fromWordId, termId } = month.scenes.net.notYet
    const detail = await openFromCard(page, cardOf(page, fromWordId), fromWordId)
    const row = await relatedRow(detail, termId)
    await expect(row).toHaveAttribute('data-dest', 'note')
    const button = row.locator('button.word-related-term')
    await button.click()
    const box = detail.getByTestId('term-note')
    await expect(box).toBeVisible()
    await expect(box).toHaveAttribute('data-kind', 'note')
    await box.getByTestId('term-known').focus()
    await page.keyboard.press('Escape')
    await expect(box).toHaveCount(0)
    await expect(detail).toBeVisible()
    await expect(button).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
  })

  // 閉じずに次のカードへ替えると、前の言葉で押した［知ってる］は前の言葉の部品が替わる時に書く。次の言葉はその前に描くので、まだ書いていない
  // 押した語も数えて「知ってる」の印にする（設計: 段階2の 1.13・docs/SPEC.md の 5.8・17.6 の 24）
  test('パネルのつながる言葉の行で［知ってる］を押し、閉じずに次のカードを開くと、その語は次の言葉の行でも「知ってる」の印', async ({
    page,
  }) => {
    const { editions } = await openTop(page)
    const { newest } = monthOf(editions)
    // 同じ版の2語で、a で押すと b でも「知ってる」になる語（b の説明の時点が a の時点以前）を持つ組
    let pair: { a: string; b: string; termId: string } | null = null
    for (const a of newest.topics)
      for (const b of newest.topics) {
        if (pair || a.id === b.id) continue
        const r = a.related.find((x) => {
          const br = b.related.find((y) => y.termId === x.termId)
          return br && (br.asOf == null || (x.asOf != null && br.asOf <= x.asOf))
        })
        if (r) pair = { a: a.id, b: b.id, termId: r.termId }
      }
    if (!pair) throw new Error('同じ版に、同じつながる言葉を持つ言葉の組がありません')
    const { a, b, termId } = pair

    // 押す前の b には、その語の［知ってる］が出る
    let detail = await openFromCard(page, cardOf(page, b), b)
    await expect((await relatedRow(detail, termId)).getByTestId('term-known')).toBeVisible()
    detail = await openFromCard(page, cardOf(page, a), a)
    await expect(detail).toHaveAttribute('data-mode', 'panel')
    await (await relatedRow(detail, termId)).getByTestId('term-known').click()
    await expect(await relatedRow(detail, termId)).toContainText('知ってるにしました')
    expect(await knownRecord(page, termId)).toBeNull()

    detail = await openFromCard(page, cardOf(page, b), b)
    await expect.poll(async () => (await knownRecord(page, termId))?.on ?? null).toBe(true)
    // 次の言葉の行は［知ってる］ではなく「知ってる」の印（押す所ではない）
    const row = await relatedRow(detail, termId)
    await expect(row.locator('.term-known-mark')).toHaveText('知ってる')
    await expect(row.getByTestId('term-known')).toHaveCount(0)
  })
})

// 言葉の箱が開いている時の Esc は、フォーカスが詳細の中身の外（シートの下の帯・パネルの頭の行の［クリップ］、本文の字を押した後の
// body）にあっても、箱だけを閉じる（設計: 段階2の 1.12 の「Esc で閉じる」・2. の「先に箱だけを閉じて止める」・作り直しの設計の 3.4）
test.describe('言葉の箱と Esc', { tag: ['@pc', '@s'] }, () => {
  test('［クリップ］の後・本文の字を押した後の Esc は箱だけを閉じて語のボタンへ戻り、次の Esc で詳細を閉じる', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const ok = () => Promise.resolve()
      if (navigator.clipboard) Object.defineProperty(navigator.clipboard, 'writeText', { value: ok, configurable: true })
      else Object.defineProperty(navigator, 'clipboard', { value: { writeText: ok }, configurable: true })
    })
    const { editions } = await openTop(page)
    const { month } = monthOf(editions)
    const { fromWordId, termId } = month.scenes.net.notYet
    const detail = await openFromCard(page, cardOf(page, fromWordId), fromWordId)
    const button = (await relatedRow(detail, termId)).locator('button.word-related-term')
    const box = detail.getByTestId('term-note')

    // ［クリップ］（シートの下の帯・パネルの頭の行。詳細の中身の外）を押した後
    await button.click()
    await expect(box).toBeVisible()
    await page.getByTestId('topic-clip').click()
    await expect(page.getByText('クリップボードにコピーしました')).toBeVisible()
    await expect(page.getByTestId('topic-clip')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(box).toHaveCount(0)
    await expect(detail).toBeVisible()
    await expect(button).toBeFocused()

    // 本文の押せない字（欄の見出し）を押して、フォーカスが body に落ちた後
    await button.click()
    await expect(box).toBeVisible()
    await detail.locator('h4').first().click()
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(box).toHaveCount(0)
    await expect(detail).toBeVisible()
    await expect(button).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(detail).toHaveCount(0)
  })
})

test.describe('ヘッダーの版の表示 → 版の一覧 → 前の版', { tag: ['@pc', '@s', '@m'] }, () => {
  test('版の一覧の行に語の並び。前の版を開くとヘッダーの版の表示がその版に替わり、その版の言葉を読める。［いちばん新しい版へ］で戻る', async ({
    page,
  }) => {
    const { editions } = await openTop(page)
    const { month, newest } = monthOf(editions)
    const label = page.getByTestId('edition-label')
    await expect(label).toHaveText('11/15（日）12:00版')

    await label.click()
    await expect(page).toHaveURL(/#\/editions$/)
    await expect(page.getByTestId('editions-page')).not.toHaveAttribute('aria-busy', 'true')
    // 版の一覧は開いている版を変えない
    await expect(label).toHaveText('11/15（日）12:00版')
    const past = '2026-11-14-20'
    const pastEdition = month.editions.find((e) => e.edition.id === past)!
    const pastRow = page.locator(`[data-testid="editions-row"][data-edition-id="${past}"]`)
    const words = pastEdition.edition.order.map((id) => rawOf(month, id).word)
    await expect(pastRow.locator('.editions-row-words')).toHaveText(`${words.slice(0, 3).join('・')} ほか2語`)
    await pastRow.getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`#/e/${past}$`))
    await expect(page.getByTestId('top-edition')).toHaveAttribute('data-edition-id', past)
    await expect(label).toHaveText('11/14（土）20:00版')
    await expect(label).toHaveAttribute('data-edition-id', past)
    await expect(label).toHaveAttribute('aria-label', '11月14日（土）20:00版（版の一覧へ）')
    await expect(page.getByTestId('edition-status')).toHaveAttribute('data-kind', 'past')
    await expect(page.getByTestId('catch-up-band')).toHaveCount(0)

    // 前の版の言葉を開く（題はその版）。開いた既読はその版に付く
    const word = rawOf(month, pastEdition.edition.order[0])
    const detail = await openFromCard(page, cardOf(page, word.id), word.id)
    await expect(detail.locator('.word-title-word')).toHaveText(word.word)
    await closeDetail(page)
    await expect(page).toHaveURL(new RegExp(`#/e/${past}$`))
    await expect.poll(async () => (await readOf(page, past))?.topicIds ?? []).toContain(word.id)

    // 前の版を見たまま版の一覧へ行っても、その版のまま
    await label.click()
    await expect(page.getByTestId('editions-page')).not.toHaveAttribute('aria-busy', 'true')
    await expect(label).toHaveText('11/14（土）20:00版')
    await page.goBack()
    await expect(page.getByTestId('top-edition')).toHaveAttribute('data-edition-id', past)

    await page.getByTestId('edition-status').getByRole('link', { name: 'いちばん新しい版へ' }).click()
    await expect(page).toHaveURL(/#\/$/)
    await expect(page.getByTestId('top-edition')).toHaveAttribute('data-edition-id', newest.edition.id)
    await expect(label).toHaveText('11/15（日）12:00版')
    await expect(page.getByTestId('edition-status')).toHaveCount(0)
  })
})

test.describe('追いつきの帯 → 追いつき → 戻る', { tag: ['@pc', '@s', '@m'] }, () => {
  test('帯の［追いつく］で追いつきの画面（「ことば — 一言で」の行）。行は真ん中の小さな画面かシートで開き、戻ると帯は消えている', async ({
    page,
  }) => {
    const { editions } = await openTop(page, '/', { seen: ['2026-11-13-12'] })
    const { month } = monthOf(editions)
    const band = page.getByTestId('catch-up-band')
    await expect(band).toContainText('見ていない版が 2つあります（11/13（金）20:00版から）')
    await band.getByRole('link', { name: '追いつく' }).click()
    await expect(page).toHaveURL(/#\/catch-up$/)
    const catchUp = page.getByTestId('catch-up-page')
    await expect(catchUp).toHaveAttribute('data-edition-ids', '2026-11-14-20 2026-11-13-20')
    await expect(catchUp).not.toHaveAttribute('aria-busy', 'true')
    // 追いつきの画面でも、ヘッダーはいちばん新しい版
    await expect(page.getByTestId('edition-label')).toHaveText('11/15（日）12:00版')
    // 並べた後に、追いつく版を見たにする
    for (const id of ['2026-11-14-20', '2026-11-13-20'])
      await expect.poll(async () => (await readOf(page, id))?.seen, id).toBe(true)

    // 版ごとの小見出しの下に、行（「ことば — 一言で」）
    await expect(catchUp.getByTestId('catch-up-edition').first().getByRole('heading', { level: 2 })).toHaveText(
      '11/14（土）20:00版',
    )
    const row = catchUp.getByTestId('catch-up-row').first()
    const id = (await row.getAttribute('data-word-id'))!
    const word = rawOf(month, id)
    await expect(row).toContainText(`${word.word} — ${word.oneLine}`)
    await row.locator('.catch-up-text').click()
    const detail = page.getByTestId('word-detail')
    await expect(detail).toHaveAttribute('data-word-id', id)
    // 列の無い画面なので、L でも真ん中の小さな画面（side は null）
    await expect(page.locator('.modal.topic-sheet')).toBeVisible()
    await expect(detail).toHaveAttribute('data-mode', 'sheet')
    expect(await sheetInHistory(page)).toEqual({ kind: 'topic', id, side: null })
    await closeDetail(page)
    await expect(row.locator('.catch-up-open')).toBeFocused()
    await expect(row).toHaveAttribute('data-read', 'true')

    await page.goBack()
    await expect(page).toHaveURL(/#\/$/)
    await expect(page.getByTestId('top-edition')).toBeVisible()
    await expect(page.getByTestId('word-card').first()).toBeVisible()
    await expect(page.getByTestId('catch-up-band')).toHaveCount(0)
  })
})

test.describe('文字の大きさ', { tag: ['@pc', '@s'] }, () => {
  test('設定で［大］にすると、トップのカードと詳細の字が大きくなり、ヘッダーの字は替わらない。［小］で小さくなる', async ({
    page,
  }) => {
    const { editions } = await openTop(page)
    const { newest } = monthOf(editions)
    const word = newest.topics[1]
    const card = cardOf(page, word.id)
    const size = (l: Locator) => l.evaluate((e) => getComputedStyle(e).fontSize)
    expect([await size(card.locator('.word-card-head')), await size(card.locator('.word-card-line'))]).toEqual(['17px', '16px'])
    const labelSize = await size(page.getByTestId('edition-label'))

    await viaSettings(page, async () => {
      await page.getByTestId('text-size-l').click()
      await expect(page.locator('html')).toHaveAttribute('data-text-size', 'l')
    })
    expect([await size(card.locator('.word-card-head')), await size(card.locator('.word-card-line'))]).toEqual(['19px', '18px'])
    expect(await size(page.getByTestId('edition-label'))).toBe(labelSize)
    const detail = await openFromCard(page, card, word.id)
    expect([await size(detail), await size(detail.locator('.word-title'))]).toEqual(['18px', '22px'])
    await closeDetail(page)

    await viaSettings(page, async () => {
      await page.getByTestId('text-size-s').click()
      await expect(page.locator('html')).toHaveAttribute('data-text-size', 's')
    })
    expect([await size(card.locator('.word-card-head')), await size(card.locator('.word-card-line'))]).toEqual(['16px', '15px'])
    expect(await size(page.getByTestId('edition-label'))).toBe(labelSize)
  })
})

test.describe('「知ってる」', { tag: ['@pc', '@s', '@m'] }, () => {
  test('詳細の見出しで［知ってる］にした言葉は、次に開くと「知ってる」の印。設定の一覧で［戻す］と、次に開いた詳細にまた［知ってる］が出る', async ({
    page,
  }) => {
    const { editions } = await openTop(page)
    const { newest } = monthOf(editions)
    const word = newest.topics[1]
    const card = cardOf(page, word.id)
    const head = () => page.getByTestId('word-detail').locator('.word-head')
    await openFromCard(page, card, word.id)
    await head().getByTestId('term-known').click()
    await expect(head()).toContainText('知ってるにしました')
    // 押しただけでは書かない（閉じた時に書く）
    expect(await knownRecord(page, word.termId)).toBeNull()
    await closeDetail(page)
    await expect.poll(() => knownRecord(page, word.termId)).toMatchObject({ on: true, term: word.word, asOf: word.asOf })

    await openFromCard(page, card, word.id)
    await expect(head().locator('.term-known-mark')).toHaveText('知ってる')
    await expect(head().getByTestId('term-known')).toHaveCount(0)
    await closeDetail(page)

    await viaSettings(page, async () => {
      const list = page.getByTestId('known-terms')
      await expect(list.getByRole('heading', { level: 2 })).toHaveText('「知ってる」にした言葉')
      await expect(list).toContainText('知ってるにした言葉は、次から届けません。')
      const item = list.locator(`[data-term-id="${word.termId}"]`)
      await expect(item).toContainText(word.word)
      await item.getByRole('button', { name: `「${word.word}」を戻す` }).click()
      await expect(item).toHaveCount(0)
      await expect(list.getByTestId('known-terms-empty')).toHaveText('まだありません')
    })
    await expect.poll(() => knownRecord(page, word.termId)).toMatchObject({ on: false })

    // 開いた言葉は既読なので、トップを出し直すと「既読 1件」に沈んでいる
    await unfold(page)
    await openFromCard(page, card, word.id)
    await expect(head().getByTestId('term-known')).toBeVisible()
    await expect(head().locator('.term-known-mark')).toHaveCount(0)
  })

  test('時期で変わる語: 古い言葉のつながる言葉の行で［知ってる］にした後、新しい説明の言葉（見出し）で［知ってる］→［取り消す］しても、古い言葉では「知ってる」の印のまま', async ({
    page,
  }) => {
    const { editions } = await openTop(page)
    const { month, newest } = monthOf(editions)
    const { termId, key, asOfBefore, asOfAfter, changedIn } = month.scenes.changingTerm
    const { fromWordId: oldId, wordId: newId } = month.scenes.net.deepen
    const oldWord = rawOf(month, oldId)
    const newWord = rawOf(month, newId)
    expect(oldWord.editionId < changedIn).toBe(true)
    expect(oldWord.related.find((r) => r.termId === termId)?.asOf).toBe(asOfBefore)
    expect(newWord.termId).toBe(termId)
    expect(newWord.asOf).toBe(asOfAfter)

    // 古い版（前の版）の言葉のつながる言葉の行で［知ってる］→ 閉じると、古い説明の時点で書く
    await page.getByTestId('edition-label').click()
    await page.locator(`[data-testid="editions-row"][data-edition-id="${oldWord.editionId}"]`).getByRole('link').click()
    await expect(page.getByTestId('top-edition')).toHaveAttribute('data-edition-id', oldWord.editionId)
    let detail = await openFromCard(page, cardOf(page, oldId), oldId)
    await (await relatedRow(detail, termId)).getByTestId('term-known').click()
    await closeDetail(page)
    await expect.poll(() => knownRecord(page, termId)).toMatchObject({ on: true, asOf: asOfBefore })
    const before = await knownRecord(page, termId)

    // いちばん新しい版の言葉（新しい説明の見出し）では、［知ってる］がもう一度出る。［知ってる］→［取り消す］→ 閉じても、記録は押す前のまま
    await page.getByTestId('edition-status').getByRole('link', { name: 'いちばん新しい版へ' }).click()
    await expect(page.getByTestId('top-edition')).toHaveAttribute('data-edition-id', newest.edition.id)
    detail = await openFromCard(page, cardOf(page, newId), newId)
    const head = detail.locator('.word-head')
    await head.getByTestId('term-known').click()
    await head.getByRole('button', { name: `「${key}」の知ってるを取り消す` }).click()
    await expect(head.getByTestId('term-known')).toBeVisible()
    await closeDetail(page)
    // 書く時（閉じた時）を過ぎても変わらない
    await page.waitForTimeout(500)
    expect(await knownRecord(page, termId)).toEqual(before)

    // 古い言葉を開き直すと、その行は「知ってる」の印のまま（押す前と同じ）
    expect(await page.evaluate((id) => window.__ts.openTopic(id), oldId)).toBe(true)
    detail = page.getByTestId('word-detail')
    await expect(detail).toHaveAttribute('data-word-id', oldId)
    await expect(detail.locator('.word-title-word')).toHaveText(oldWord.word)
    const row = await relatedRow(detail, termId)
    await expect(row.locator('.term-known-mark')).toHaveText('知ってる')
    await expect(row.getByTestId('term-known')).toHaveCount(0)
    await closeDetail(page)
  })
})
