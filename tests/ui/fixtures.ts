import { readFileSync } from 'node:fs'
import { expect, test as base } from '@playwright/test'
import { KOTLIN_VERSION } from '../../.vitepress/shared/kotlinTooling'

// UI tests exercise the real Playground module without relying on the remote API latency.
// Refresh this public response from https://api.kotlinlang.org/versions on compiler upgrades.
const kotlinVersionsBody = readFileSync(
  new URL('../fixtures/kotlin-versions.json', import.meta.url),
  'utf8'
)
const kotlinVersions = JSON.parse(kotlinVersionsBody) as { version: string }[]
if (!kotlinVersions.some(({ version }) => version === KOTLIN_VERSION)) {
  throw new Error(`Refresh the Kotlin API fixture: version ${KOTLIN_VERSION} is missing`)
}

// Анонс «Предложить правку» привязан к дате и перекрывает шапку; его проверяет отдельный тест.
const componentStorageBaseline = {
  'kpo:playground-mode': '0',
  'kpo:code-language': 'kotlin',
  'kpo:ask-ai-provider': 'chatgpt',
  'kpo:suggest-edit-announcement-seen': '1'
} as const

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('https://api.kotlinlang.org/versions', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: kotlinVersionsBody
      })
    )
    await page.addInitScript((baseline) => {
      for (const [key, value] of Object.entries(baseline)) {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, value)
      }
    }, componentStorageBaseline)
    const pageErrors: string[] = []
    const consoleErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })

    await use(page)

    expect(pageErrors, 'unexpected page errors').toEqual([])
    expect(consoleErrors, 'unexpected browser console errors').toEqual([])
  }
})

export { expect }
