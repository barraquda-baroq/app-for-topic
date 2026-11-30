// 同意の画面（GET /authorize）。claude.ai で「接続」を押した直後にだけ出る（NS の connector/src/auth/consentPage.ts を写し、名前と
// 「できる事・できない事」の文を TS の物にした）。
// クライアントの名前・確かめた公開元・戻り先は、クライアントが決めた文字なので必ずエスケープする。
// できる事・できない事の文（CONSENT_CAN・CONSENT_CANNOT）は、アプリの連携の画面（src/features/claude/claudeUi.ts の CLAUDE_CAN・
// CLAUDE_CANNOT）と同じ文にする（設計の 3.1。テストで比べる）。資料の出どころの1行（CONSENT_SOURCES）は手順書 docs/CONNECTOR.md と同じ文
// （NS に無い1行。作者がどこから資料を取るかを、同意の前に見られるように）
import type { ConsentDescription } from '@cloudflare/workers-oauth-provider'
import { escapeHtml, page } from '../http'

/** Claude ができる事（足すだけ。読むのは版の記録の一部） */
export const CONSENT_CAN: readonly string[] = [
  '版・言葉・辞書・作れなかった印・訂正を足す',
  '前の版の言葉・辞書・「知ってる」語を読む',
]

/** Claude ができない事 */
export const CONSENT_CANNOT: readonly string[] = ['消す・直す', '既読など読み手の記録を読む', 'アプリの設定を変える']

/**
 * 資料の出どころの1行（サーバーの説明の1行目と同じ文。作り直しの設計の 4.7。手順書 docs/CONNECTOR.md の頭と 1-A の手順 8 にも同じ文を書く。
 * connector/test/unit/scripts.test.ts と test/unit/mcp.test.ts が比べる）
 */
export const CONSENT_SOURCES =
  '資料は、作者が許した出どころ（府省・庁の発表・Global Voices・Google トレンドの急上昇の一覧）だけを、コネクタが取りに行きます。急上昇の一覧に付く記事は、コネクタが版に付ける物で、Claude には渡しません。'

export function consentPage(details: ConsentDescription, handle: string, appOrigin: string, headers: Headers): Response {
  const name = escapeHtml(details.clientName || 'Claude')
  const domain = details.clientDomain
    ? `公開元（確かめ済み）: <strong>${escapeHtml(details.clientDomain)}</strong>`
    : '<span class="warn">公開元を確かめられないクライアントです（自分で登録したもの）。</span>'
  const app = escapeHtml(new URL(appOrigin).host)
  const items = (list: readonly string[]) => list.map((t) => escapeHtml(t)).join('・')
  const body = `
<h1>Topic Studio コネクタ</h1>
<div class="card">
  <p><strong>${name}</strong>（claude.ai）が Topic Studio への接続を求めています。</p>
  <p class="muted">${domain}<br>許可した後の戻り先: <strong>${escapeHtml(details.redirectHost)}</strong></p>
  ${details.redirectIsLoopback ? '<p class="warn">この接続はこのパソコンのアプリ（Claude Code など）に渡されます。いま自分で接続を始めた時だけ続けてください。</p>' : ''}
</div>
<div class="card">
  <p>次の画面（Topic Studio: ${app}）で、書き込みを許可するかと接続の名前を選んで許可します。</p>
  <ul>
    <li data-testid="consent-can">Claude ができること: ${items(CONSENT_CAN)}</li>
    <li data-testid="consent-cannot">Claude ができないこと: ${items(CONSENT_CANNOT)}</li>
  </ul>
  <p class="muted">${escapeHtml(CONSENT_SOURCES)}</p>
  <p class="warn">この画面は claude.ai で「接続」を押した直後にだけ出ます。心当たりがなければ［やめる］を押してください。</p>
</div>
<form method="post" action="/authorize">
  <input type="hidden" name="handle" value="${escapeHtml(handle)}">
  <div class="buttons">
    <button class="primary" type="submit" name="decision" value="approve" data-testid="consent-approve">Topic Studio で確認する</button>
    <button type="submit" name="decision" value="deny" data-testid="consent-deny">やめる</button>
  </div>
</form>`
  // ［Topic Studio で確認する］はアプリへ、［やめる］は claude.ai へ転送される
  return page('Topic Studio への接続', body, {}, headers, [new URL(appOrigin).origin, 'https://claude.ai', 'https://claude.com'])
}
