// アプリの版（DS の src/sync/syncParts.test.ts の「package.json の version の x.y と揃っている」から。言葉の版で 0.2）とデータの形の版（言葉の版で 3）
import { describe, expect, it } from 'vitest'
import pkg from '../../package.json?raw'
import { APP_VERSION, DATA_MODEL } from './appVersion'

describe('アプリの版', () => {
  it('package.json の version の x.y と揃っている', () => {
    const version = (JSON.parse(pkg) as { version: string }).version
    expect(version.split('.').slice(0, 2).join('.')).toBe(APP_VERSION)
  })

  it('言葉の版で 0.1 → 0.2 に上げた（package-lock.json の版も同じ）', async () => {
    expect(APP_VERSION).toBe('0.2')
    const lock = (await import('../../package-lock.json?raw')).default
    const parsed = JSON.parse(lock) as { version: string; packages: Record<string, { version?: string }> }
    expect(parsed.version).toBe((JSON.parse(pkg) as { version: string }).version)
    expect(parsed.packages[''].version).toBe(parsed.version)
  })

  it('データの形の版は 3（言葉の版で、表 topics の1件が言葉1つになったため。公開していない 2 を飛ばす。コネクタも同じ値を持つ）', () => {
    expect(DATA_MODEL).toBe(3)
  })
})
