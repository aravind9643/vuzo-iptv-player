// UI smoke test: starts the bundled app (out/, from `electron-vite build`) with a fresh profile and a
// playlist file, the way the system opens one, and checks the main screens draw. In CI it runs
// under xvfb on Linux. On a failure it saves a screenshot to e2e/out/.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const shots = join(root, 'e2e', 'out')
const profile = mkdtempSync(join(tmpdir(), 'vuzo-smoke-'))
const playlist = join(root, 'e2e', 'fixture.m3u')

const args = [root, `--user-data-dir=${profile}`, playlist]
// GitHub's Linux runners don't allow Chromium's sandbox
if (process.platform === 'linux') args.unshift('--no-sandbox')

const app = await electron.launch({ args, timeout: 60_000 })
const errors = []
let failed = false
let win

async function step(name, fn) {
  if (failed) return
  try {
    await fn()
    console.log(`  ✓ ${name}`)
  } catch (e) {
    failed = true
    console.log(
      `  ✗ ${name}\n    ${String(e?.message ?? e)
        .split('\n')
        .join('\n    ')}`
    )
    if (win) {
      mkdirSync(shots, { recursive: true })
      await win.screenshot({ path: join(shots, 'failure.png') }).catch(() => {})
    }
  }
}

try {
  await step('opens a window', async () => {
    win = await app.firstWindow()
    win.setDefaultTimeout(20_000)
    win.on('pageerror', (e) => errors.push(String(e)))
    win.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await win.waitForLoadState('domcontentloaded')
    const title = await win.title()
    if (!title.includes('Vuzo')) throw new Error(`title is "${title}"`)
  })

  await step('offers to add the playlist file it was opened with', async () => {
    const dialog = win.getByRole('dialog')
    await dialog.getByText('fixture.m3u').waitFor()
    await dialog.getByText('4 entries').waitFor()
    await dialog.getByRole('button', { name: 'Add playlist' }).click()
    await dialog.waitFor({ state: 'detached' })
  })

  await step('lists the channels in Live TV', async () => {
    await win.keyboard.press('l')
    await win.getByText('Smoke News One').first().waitFor()
    await win.getByText('Smoke Cinema').first().waitFor()
  })

  await step('groups categories that share a prefix', async () => {
    const show = win.getByRole('button', { name: 'Show categories' })
    if (await show.count()) await show.click()
    await win.locator('[data-head="UK"]').waitFor()
  })

  await step('opens Settings and switches to the light theme', async () => {
    await win.getByRole('button', { name: 'Settings' }).click()
    await win.getByRole('radio', { name: 'Light' }).click()
    await win.waitForFunction(() => document.documentElement.classList.contains('light'))
  })

  await step('shows the keyboard shortcuts', async () => {
    await win.locator('body').click({ position: { x: 5, y: 300 } })
    await win.keyboard.press('Shift+Slash')
    await win.getByText('Keyboard shortcuts').waitFor()
    await win.keyboard.press('Escape')
  })

  await step('logs no errors', async () => {
    if (errors.length) throw new Error(errors.join('\n'))
  })
} finally {
  await app.close().catch(() => {})
  rmSync(profile, { recursive: true, force: true })
}

if (failed) process.exit(1)
console.log('UI smoke test passed')
