// 設定の画面（#/settings。別のページ。docs/SPEC.md の 14.5）。DS の段階0の src/features/appSettings/AppSettingsPage.tsx から。
// 上に［‹ 戻る］。段階0の区切りは「表示」（外観4つ・起動アニメーション。src/features/appSettings/DisplaySettings.tsx）、
// 「アカウント」（ログインしているアカウントと［ログアウト］）、「ホーム画面に追加」（src/features/login/InstallHelp.tsx を枠付きで）、
// 「このアプリについて」（版と、同梱する書体のライセンス）。
// 段階2で、「表示」に記事の字の大きさを、その下に「『知ってる』にした語」（src/features/appSettings/KnownTermsSettings.tsx）を足した
// （docs/SPEC.md の 9.・5.8。設計: 段階2の 1.23）。同期の区切りと［今すぐ同期］は作らない（■12 の C）。
// 段階3で、「『知ってる』にした語」の下に「Claude との連携」（コネクタの URL・連携の状態と接続の一覧・書き込みの許可・解除・手順書・
// ツールの許可の案内。src/features/claude/ClaudeSettings.tsx）を足した（段階3の設計の 3.1）。
// 言葉の版（W3c。作り直しの設計の 3.6）で、「『知ってる』にした語」を「『知ってる』にした言葉」に替え、「Claude との連携」にコネクタの
// 説明のページへのリンクを足した
import { useId } from 'react'
import { APP_VERSION } from '../../sync/appVersion'
import { signOut, useSync } from '../../sync/controller'
import { useDocumentTitle } from '../../ui/hooks'
import { AppHeader, useGoBack } from '../../ui/Layout'
import { ClaudeSettings } from '../claude/ClaudeSettings'
import { InstallHelp } from '../login/InstallHelp'
import { DisplaySettings } from './DisplaySettings'
import { KnownTermsSettings } from './KnownTermsSettings'

/** 同梱する書体のライセンスの表示（SIL Open Font License 1.1。全文は public/licenses/RobotoMono-OFL.txt） */
export const FONT_NOTICE = 'Roboto Mono — Copyright 2015 The Roboto Mono Project Authors（SIL Open Font License 1.1）'
/** 書体のライセンスの全文（公開物の中。オフラインでも開ける。vite.config.ts の PWA_WORKBOX） */
export const FONT_LICENSE_URL = './licenses/RobotoMono-OFL.txt'

/** アカウント（ログインしているアカウントと［ログアウト］。ログアウトするとログインの画面に戻る） */
function AccountSection() {
  const id = useId()
  const email = useSync((s) => s.user?.email ?? '')
  const busy = useSync((s) => s.busy)
  return (
    <section className="card aset-card" aria-labelledby={`${id}-title`} data-testid="account-settings">
      <div className="aset-card-head">
        <h2 id={`${id}-title`}>アカウント</h2>
      </div>
      <div className="aset-row">
        <div className="aset-row-label">
          <span>ログインしているアカウント</span>
          {email ? (
            <span className="aset-row-desc" data-testid="account-email">
              {email}
            </span>
          ) : null}
        </div>
        <div className="aset-row-control">
          <button type="button" className="btn" onClick={() => void signOut()} disabled={busy} data-testid="sign-out">
            ログアウト
          </button>
        </div>
      </div>
    </section>
  )
}

/** このアプリについて（版と、同梱する書体のライセンス） */
function AboutSection() {
  const id = useId()
  return (
    <section className="card aset-card" aria-labelledby={`${id}-title`} data-testid="about-app">
      <div className="aset-card-head">
        <h2 id={`${id}-title`}>このアプリについて</h2>
      </div>
      <div className="aset-row">
        <div className="aset-row-label">
          <span>アプリの版</span>
        </div>
        <div className="aset-row-control">
          <span data-testid="about-version">
            Topic Studio <span className="mono">{APP_VERSION}</span>
          </span>
        </div>
      </div>
      <div className="aset-row">
        <div className="aset-row-label">
          <span>書体のライセンス</span>
          <span className="aset-row-desc" data-testid="about-font">
            {FONT_NOTICE}
          </span>
        </div>
        <div className="aset-row-control">
          <a className="btn btn-sm" href={FONT_LICENSE_URL} target="_blank" rel="noopener" data-testid="about-font-license">
            全文を開く
          </a>
        </div>
      </div>
    </section>
  )
}

export function AppSettingsPage() {
  useDocumentTitle('設定')
  const goBack = useGoBack()
  return (
    <>
      <AppHeader />
      <main className="page page-narrow stack" data-testid="app-settings">
        <div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={goBack} data-testid="settings-back">
            ‹ 戻る
          </button>
        </div>
        <h1 className="visually-hidden">設定</h1>
        <DisplaySettings />
        <KnownTermsSettings />
        <ClaudeSettings />
        <AccountSection />
        <InstallHelp />
        <AboutSection />
      </main>
    </>
  )
}
