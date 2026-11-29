// 言葉の版の見本の画面を撮る（作り直しの設計の 3.8・9.2 の W3d。作者に見た目を決めてもらう docs/WORDS-LOOKS.md の ■1〜■15）。段階2の物を
// 写して、言葉の版の画面と場面に作り直した。ふつうの E2E・CI では流さない:
//   E2E_SAMPLES=1 npx playwright test --project=samples   （npm run samples。開発サーバーとテスト用のログインと作り物の版だけを使う）
// 撮る物は e2e/samples/shots.ts、案は e2e/samples/variants.json（node scripts/sample-variants.mjs が作る）、作り物と時刻は
// e2e/samples/sampleEditions.ts。画面ができてから撮るので、探す所が1つでも見つからなければ落ちる。
// 絵は SAMPLES_OUT（無ければ e2e/artifacts/samples。リポジトリに入れない。scripts/lib/samplesOut.mjs の1か所で決め、見本のページを作る
// scripts/sample-sheet.mjs も同じ所を読む）の shots/ に JPEG（品質 85。倍率 2）で書き、見本のページを作るための控え（parts/*.json。order は
// SHOTS・CROPS の中の順で、見本のページはこの順に並べる。now は撮った時の時刻）も残す。見本のページは絵を同じフォルダーの相対の道
// （shots/…）で指す（作者だけが見られるページとして、絵と一緒に送るため）。
// 撮るのは開発サーバーだけ。Firebase・作者のデータ・公開したサイトには触れない（作り物の版を受け取った物として端末に入れる）。
// 1回の撮影で撮る絵の名前のすべて（shots.ts の pictureNames）を見本の置き場の expected.json に書く（見本のページは、これに無い前の控えを
// 出さない）。問いの切り抜きは、見せたい所が画面・シートの見えている所の端で切れたら止める（Box の cut）
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { samplesOutDir, samplesPartsDir, samplesShotsDir } from '../../scripts/lib/samplesOut.mjs'
import { openTop, type OpenTopOptions } from '../helpers'
import { SAMPLE_NOW, sampleEditions, sampleScenes } from './sampleEditions'
import {
  APPEARANCE_NAMES,
  APPEARANCES,
  CROPS,
  SHOTS,
  SIZES,
  TOUCH_SIZES,
  VIEWPORTS,
  cardOf,
  clipOf,
  cropAppearancesOf,
  cropName,
  cropOptionsOf,
  pictureNames,
  settle,
  shotName,
  shotNow,
  shotOf,
  snapToLines,
  type Appearance,
  type Box,
  type Crop,
  type Shot,
  type Size,
} from './shots'

const PARTS = samplesPartsDir()
const SHOTS_DIR = samplesShotsDir()

/** e2e/samples/variants.json の中身（使う所だけ） */
interface Variants {
  questions: Record<
    string,
    {
      title: string
      appearances: Appearance[]
      options: { letter: string; id: string; label: string }[]
    }
  >
  options: Record<string, { css: string; appearances: Appearance[]; tokens: Partial<Record<Appearance, Record<string, string>>> }>
  /** 答えた問いの切り抜きの下に敷く、答える前の値と形（scripts/sample-variants.mjs の askedCss。まだ答えが無いので空） */
  asked: { questions: number[]; tokens: Partial<Record<Appearance, Record<string, string>>>; css: string }
}
const variants = JSON.parse(readFileSync(new URL('./variants.json', import.meta.url), 'utf8')) as Variants

// 撮る絵の名前のすべて（どの worker も同じ中身を書く）
mkdirSync(samplesOutDir(), { recursive: true })
writeFileSync(
  `${samplesOutDir()}/expected.json`,
  `${JSON.stringify({ generatedBy: 'e2e/samples/samples.spec.ts', names: pictureNames(variants) }, null, 2)}\n`,
)

/** 見本のページ（scripts/sample-sheet.mjs）が読む控え（1枚に1つ。file は見本の置き場からの相対の道） */
function record(name: string, entry: Record<string, unknown>): void {
  mkdirSync(PARTS, { recursive: true })
  writeFileSync(`${PARTS}/${name}.json`, `${JSON.stringify({ file: `shots/${name}.jpg`, ...entry }, null, 2)}\n`)
}

/** その撮る物の openTop の渡し方（省いた所は、時刻 SAMPLE_NOW・基本の作り物・字の大きさ 中） */
function openOptions(shot: Shot, appearance: Appearance): OpenTopOptions {
  const o = shot.open?.() ?? {}
  return {
    now: o.now ?? SAMPLE_NOW,
    appearance,
    textSize: o.textSize ?? 'm',
    editions: o.editions === undefined ? sampleEditions() : o.editions,
    seen: o.seen,
    expect: o.expect,
  }
}

/** 見本の状態で開く（作り物の版・決めた時刻・外観・字の大きさ）。中身ができた印が出て、撮る前の操作を終えるまで */
async function openShot(page: Page, shot: Shot, appearance: Appearance): Promise<void> {
  const options = openOptions(shot, appearance)
  const reopen = async () => {
    await openTop(page, shot.hash, options)
  }
  await reopen()
  await expect(shot.ready(page)).toBeVisible()
  if (shot.prepare) await shot.prepare(page, { appearance, reopen })
  await settle(page)
}

async function snap(page: Page, name: string, clip?: Box): Promise<void> {
  mkdirSync(SHOTS_DIR, { recursive: true })
  await page.screenshot({
    path: `${SHOTS_DIR}/${name}.jpg`,
    type: 'jpeg',
    quality: 85,
    animations: 'disabled',
    caret: 'hide',
    clip: clip ? clipOf(clip) : undefined,
  })
}

/** 撮る物を大きさごとに分ける（XS・S・M は指の端末として開く） */
function bySize(size: Size): void {
  test.use({
    viewport: VIEWPORTS[size],
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    ...(TOUCH_SIZES.includes(size) ? { isMobile: true, hasTouch: true } : {}),
  })
}

// 撮る前の確かめ: 見本の作り物を入れると、いちばん新しい版が 11/15 12:00版になり、場面の言葉が一覧にある。案の CSS を差し込むと、
// その形の印に効き、外すと戻る
test('見本の作り物を入れると、いちばん新しい版が 11/15 12:00版で、場面の言葉が一覧にある', async ({ page }) => {
  const scenes = sampleScenes()
  const { newestEditionId } = await openTop(page, '/', { now: SAMPLE_NOW, editions: sampleEditions() })
  expect(newestEditionId).toBe(scenes.newestEditionId)
  for (const id of [scenes.trend, scenes.aiKnowledge, scenes.notice, scenes.staple, scenes.note])
    await expect(cardOf(page, id), id).toBeVisible()
  // 種類ごとの区切りは2つ（きょうの話題の言葉・知っておきたい言葉）。また話題に の行は2つ
  await expect(page.getByTestId('word-section')).toHaveCount(2)
  await expect(page.getByTestId('again-row')).toHaveCount(2)
})

test('形の案の CSS は、その形の印に効き、外すと今の形に戻る（区切りの名前・AI の見方の枠・言葉の版の一覧の語）', async ({
  page,
}) => {
  await openTop(page, '/', { now: SAMPLE_NOW, editions: sampleEditions() })
  const head = page.locator('[data-testid="word-section"] .word-section-head').first()
  await expect(head).toBeVisible()
  const mixed = await page.addStyleTag({ content: variants.options['sections-mixed'].css })
  await expect(head).toBeHidden()
  await mixed.evaluate((e) => (e as Element).remove())
  await expect(head).toBeVisible()

  // AI の見方の枠（1位の詳細。シートの中）
  expect(await page.evaluate((id) => window.__ts.openTopic(id), sampleScenes().trend)).toBe(true)
  const view = page.locator(
    `[data-testid="word-detail"][data-word-id="${sampleScenes().trend}"] [data-testid="word-field"][data-field="view"]`,
  )
  await expect(view).toBeVisible()
  const borderTop = () => view.evaluate((el) => getComputedStyle(el).borderTopWidth)
  const before = await borderTop()
  expect(before).not.toBe('0px')
  const quiet = await page.addStyleTag({ content: variants.options['fields-quiet'].css })
  expect(await borderTop()).toBe('0px')
  await quiet.evaluate((e) => (e as Element).remove())
  expect(await borderTop()).toBe(before)
})

for (const size of SIZES) {
  test.describe(`見本の画面 ${size}`, () => {
    bySize(size)

    // 操作（押す・待つ）は 10秒で諦める（押す所が無い時に待ち続けないように）
    test.beforeEach(({ page }) => page.setDefaultTimeout(10_000))

    for (const shot of SHOTS.filter((s) => s.size === size)) {
      for (const appearance of APPEARANCES) {
        const name = shotName(shot, appearance)
        test(`${name}（${shot.title}・${APPEARANCE_NAMES[appearance]}）`, async ({ page }) => {
          await openShot(page, shot, appearance)
          await snap(page, name)
          record(name, {
            kind: 'shot',
            order: SHOTS.indexOf(shot),
            id: shot.id,
            size,
            part: shot.part ?? null,
            title: shot.title,
            appearance,
            now: shotNow(shot),
          })
        })
      }
    }

    // 問いごとの切り抜き: 同じ状態のまま、案の CSS を差し替えて A・B・C を撮る（今の値の案は差し込まない。その外観を変えない案は撮らない）。
    // 答えた問いは、先に答える前の値（variants.asked）を敷き、見比べてもらった時と同じ絵にする（敷かないと、「今」が選んだ案と同じ絵になる）。
    // 見せたい所が画面より長い切り抜きは、その切り抜きの viewport で開く
    for (const crop of CROPS.filter((c) => c.shot.size === size)) {
      const q = variants.questions[String(crop.question)]
      for (const appearance of cropAppearancesOf(crop, variants)) {
        test(`q${crop.question}-${crop.id}-${appearance}（${q.title}・${crop.title}・${APPEARANCE_NAMES[appearance]}）`, async ({
          page,
        }) => {
          const shot = shotOf(crop)
          if (crop.viewport) await page.setViewportSize(crop.viewport)
          await openShot(page, shot, appearance)
          if (crop.prepare) {
            await crop.prepare(page)
            await settle(page)
          }
          const fixed = crop.fixedArea ? await crop.area(page) : null
          const options = cropOptionsOf(crop, variants, appearance)
          if (!options.length) throw new Error(`${crop.id} の ${appearance} で撮る案がありません`)
          for (const option of options) await shootOption(page, crop, shot, option, appearance, fixed)
        })
      }
    }
  })
}

async function shootOption(
  page: Page,
  crop: Crop,
  shot: Shot,
  option: { letter: string; id: string; label: string },
  appearance: Appearance,
  fixed: Box | null,
): Promise<void> {
  const css = option.id === 'now' ? null : variants.options[option.id]?.css
  if (option.id !== 'now' && !css) throw new Error(`案 ${option.id} が e2e/samples/variants.json にありません`)
  const base = variants.asked.questions.includes(crop.question) ? await page.addStyleTag({ content: variants.asked.css }) : null
  const tag = css ? await page.addStyleTag({ content: css }) : null
  await settle(page)
  const name = cropName(crop, option.letter, appearance)
  // 上から決めた高さだけの切り抜きは、下の端を字の行の間へ上げる（案ごとに。固めた四角でも、案で行の位置が変わる）
  const area = fixed ?? (await crop.area(page))
  const box = area.partial ? await snapToLines(page, area) : area
  if (box.cut)
    throw new Error(
      `${name}: 見せたい所が${box.cut}で切れています（e2e/samples/shots.ts の CROPS の viewport を大きくするか、切り抜く所を見直す）`,
    )
  await snap(page, name, box)
  record(name, {
    kind: 'crop',
    order: CROPS.indexOf(crop),
    question: crop.question,
    id: crop.id,
    title: crop.title,
    letter: option.letter,
    option: option.id,
    label: option.label,
    appearance,
    now: shotNow(shot),
  })
  await tag?.evaluate((e) => (e as Element).remove())
  await base?.evaluate((e) => (e as Element).remove())
}
