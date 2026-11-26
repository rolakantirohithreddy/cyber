import { test, expect, type Page } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const API_BASE = process.env.KRONOS_API_BASE_URL || 'http://127.0.0.1:8000'

const faultLog = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const errors: string[] = []
  faultLog.set(page, errors)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (event) => {
    if (event.type() === 'error') errors.push(event.text())
  })
})
test.afterEach(async ({ page }) => {
  expect(
    faultLog.get(page),
    'Uncaught application or browser console errors',
  ).toEqual([])
})

async function go(page: Page, url: string) {
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
}

async function signInAs(
  page: Page,
  email: string,
  password: string,
) {
  await go(page, '/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/?$/)
  await expect(
    page.getByRole('button', { name: 'Open AI assistant' }),
  ).toBeVisible()
}

async function image(page: Page, name: string, fullPage = false) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(
      [...document.images]
        .filter((img) => img.loading !== 'lazy')
        .map((img) => img.decode().catch(() => {})),
    )
  })
  await page.mouse.move(0, 0)
  const directory = path.join(process.cwd(), 'screenshots', 'integrated')
  await mkdir(directory, { recursive: true })
  await page.screenshot({
    path: path.join(directory, name + '.png'),
    fullPage,
    animations: 'disabled',
    caret: 'hide',
  })
}

async function noOverflow(page: Page) {
  const sizes = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }))
  expect(sizes.doc, 'Page body should fit its viewport').toBeLessThanOrEqual(
    sizes.viewport + 1,
  )
}

async function checkedPdf(page: Page, buttonName: RegExp) {
  const waiting = page.waitForEvent('download')
  await page.getByRole('button', { name: buttonName }).first().click()
  const download = await waiting
  expect(download.suggestedFilename()).toMatch(/\.pdf$/i)
  const local = await download.path()
  expect(local).toBeTruthy()
  const contents = await readFile(local!)
  expect(contents.subarray(0, 5).toString()).toBe('%PDF-')
  expect(contents.toString('latin1')).toContain('%%EOF')
}

function buildMinimalTcpPcap(): Buffer {
  // Valid 24B PCAP header + 16B packet header + 54B Ethernet+IPv4+TCP SYN frame
  const buf = Buffer.alloc(24 + 16 + 54)
  // Global header (little-endian microsecond PCAP)
  buf.writeUInt32LE(0xa1b2c3d4, 0)
  buf.writeUInt16LE(2, 4)
  buf.writeUInt16LE(4, 6)
  buf.writeUInt32LE(0, 8)
  buf.writeUInt32LE(0, 12)
  buf.writeUInt32LE(65535, 16)
  buf.writeUInt32LE(1, 20)
  // Packet record header
  buf.writeUInt32LE(1764000000, 24)
  buf.writeUInt32LE(0, 28)
  buf.writeUInt32LE(54, 32)
  buf.writeUInt32LE(54, 36)
  // Ethernet frame (offset 40)
  buf[40 + 12] = 0x08
  buf[40 + 13] = 0x00 // IPv4
  // IPv4 header (offset 54)
  buf[54] = 0x45
  buf.writeUInt16BE(40, 56) // total len 40
  buf[62] = 64 // TTL
  buf[63] = 6 // TCP
  // src 192.168.1.99 -> dst 192.168.1.10
  buf[66] = 192; buf[67] = 168; buf[68] = 1; buf[69] = 99
  buf[70] = 192; buf[71] = 168; buf[72] = 1; buf[73] = 10
  // TCP header (offset 74)
  buf.writeUInt16BE(44321, 74)
  buf.writeUInt16BE(80, 76)
  buf[86] = 0x50 // data offset = 5 (20B)
  buf[87] = 0x02 // SYN
  buf.writeUInt16BE(64240, 88)
  return buf
}

test('public website preserves KRONOS storytelling, removes PRISM branding and disables preview mode', async ({
  page,
}) => {
  await go(page, '/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    /Intelligence.*beyond.*threats/i,
  )
  await expect(
    page.getByRole('button', { name: 'Open Preview Workspace' }),
  ).toHaveCount(0)
  await expect(page.locator('body')).not.toContainText(/\bPRISM\b/)
  await expect(page.getByRole('link', { name: 'Launch Console' })).toHaveAttribute(
    'href',
    '/login',
  )
  await expect(page.getByRole('link', { name: 'Get Started' })).toHaveAttribute(
    'href',
    '/register',
  )

  await page.getByRole('button', { name: 'Signal intake' }).click()
  await expect(page.locator('figcaption')).toContainText(
    'Connected devices provide',
  )

  for (const [name, url] of [
    ['Technology', '/technology'],
    ['Research', '/research'],
    ['Documentation', '/documentation'],
  ]) {
    await page
      .getByRole('navigation', { name: 'Public navigation' })
      .getByRole('link', { name, exact: true })
      .click()
    await expect(page).toHaveURL(new RegExp(url + '$'))
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('body')).not.toContainText(/\bPRISM\b/)
  }

  await go(page, '/project')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('About KRONOS')
  await expect(page.locator('body')).not.toContainText(/\bPRISM\b/)
})

test('connected registration onboarding, OTP verification, login and Launch Console route guard', async ({
  page,
  request,
}) => {
  await page.goto('/app/network')
  await expect(page).toHaveURL(/\/login$/)
  await expect(
    page.getByRole('button', { name: 'Preview Workspace' }),
  ).toHaveCount(0)

  await go(page, '/register')
  await expect(
    page.getByRole('heading', { name: 'Create your KRONOS account.' }),
  ).toBeVisible()
  await expect(page.getByLabel('Account setup progress')).toContainText(
    'Create account',
  )
  await expect(
    page.getByRole('button', { name: 'Preview Workspace' }),
  ).toHaveCount(0)

  const uniqueEmail = `e2e.operator.${Date.now()}@kronos.local`
  await page.getByLabel('Full name (optional)').fill('Nadia Patel')
  await page.getByLabel('Email address').fill(uniqueEmail)
  await page.getByLabel('Password', { exact: true }).fill('Kronos!E2E2026')
  await expect(page.getByText('Strong')).toBeVisible()
  await page.getByLabel('Confirm password', { exact: true }).fill('Kronos!E2E2026')
  await page.getByRole('button', { name: 'Create Account', exact: true }).click()

  await expect(page).toHaveURL(/\/verify-otp$/)
  const otpResp = await request.get(
    `${API_BASE}/__e2e__/otp?email=${encodeURIComponent(uniqueEmail)}`,
  )
  expect(otpResp.ok()).toBe(true)
  const otpJson = (await otpResp.json()) as { otp_code: string }
  expect(otpJson.otp_code).toMatch(/^\d{6}$/)

  for (let i = 0; i < 6; i++) {
    await page.getByLabel(`Code digit ${i + 1} of 6`).fill(otpJson.otp_code[i])
  }
  await page.getByRole('button', { name: 'Verify email' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('status')).toContainText(/Email verified/i)

  await page.getByLabel('Email address').fill(uniqueEmail)
  await page.getByLabel('Password', { exact: true }).fill('Kronos!E2E2026')
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/?$/)

  // Public homepage Launch Console now points straight to /app while authenticated
  await go(page, '/')
  await expect(page.getByRole('link', { name: 'Launch Console' })).toHaveAttribute(
    'href',
    '/app',
  )
})

test('full connected dashboard, investigation, mitigation, AI assistant, virtual camera lab, replay and PCAP flow', async ({
  page,
}) => {
  await signInAs(page, 'e2e.admin@kronos.local', 'KronosAdmin!2026')

  // Incidents + Investigation + SHAP + Agent findings + PDF + Response Center approve -> mitigate -> rollback
  await go(page, '/app/incidents')
  await expect(page.locator('.case-table tbody tr').first()).toBeVisible()
  await page.locator('.case-table tbody tr a').first().click()
  await expect(page).toHaveURL(/\/app\/incidents\/\d+$/)
  await expect(page.locator('body')).not.toContainText(/\bPRISM\b/)

  await page
    .getByRole('button', { name: 'Agent findings', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Agent findings' }),
  ).toBeVisible()
  await checkedPdf(page, /Export incident PDF/i)

  await page.getByRole('link', { name: 'Review mitigation' }).click()
  await expect(page).toHaveURL(/\/app\/response/)
  for (const action of ['Approve', 'Execute authorized action', 'Rollback']) {
    await page.getByRole('button', { name: action, exact: true }).click()
    const confirmation = page.getByRole('dialog')
    await confirmation.getByRole('button', { name: action, exact: true }).click()
    await expect(confirmation).toHaveCount(0)
  }
  await expect(page.locator('.case-response-detail')).toContainText('Rolled back')

  // KRONOS AI Assistant connected chat
  await page.getByRole('button', { name: 'Open AI assistant' }).click()
  const panel = page.getByRole('dialog', { name: 'KRONOS Assistant' })
  await expect(panel).toBeVisible()
  await panel.getByLabel('Message the assistant').fill('Explain this attack.')
  await panel.getByRole('button', { name: 'Send message' }).click()
  await expect(panel.locator('.pa-message.assistant').first()).toBeVisible()
  await page.keyboard.press('Escape')

  // Settings: toggle Dark KRONOS theme & Admin Developer Tools
  await go(page, '/app/settings')
  await page.getByRole('button', { name: 'Dark KRONOS' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Light KRONOS' }).click()

  await page
    .getByRole('navigation', { name: 'Settings sections' })
    .getByRole('button', { name: 'Administration', exact: true })
    .click()
  const labToggle = page.getByRole('switch', { name: 'Toggle Developer Tools access' })
  if ((await labToggle.getAttribute('aria-checked')) !== 'true') {
    await labToggle.click()
  }
  await page
    .locator('#main-content')
    .getByRole('link', { name: 'Developer Tools', exact: true })
    .click()
  await expect(page).toHaveURL(/\/app\/developer$/)

  // Virtual IP Camera Lab (iot-cam-01)
  const devNav = page.getByRole('navigation', { name: 'Developer tools' })
  await devNav.getByRole('link', { name: 'Virtual IoT lab', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/developer\/lab$/)
  await page.getByRole('button', { name: 'Start Camera', exact: true }).click()
  await expect(page.locator('.lab-equipment')).toContainText('Running')
  await expect(page.locator('.lab-cam-feed img')).toBeVisible()
  await page
    .getByLabel('Allowlisted kronos-lab command')
    .fill('kronos-lab status')
  await page.getByRole('button', { name: 'Execute', exact: true }).click()
  await page.getByRole('button', { name: 'Stop Camera', exact: true }).click()

  // Dataset Replay
  await devNav.getByRole('link', { name: 'Dataset replay', exact: true }).click()
  await page.getByRole('button', { name: 'Start replay', exact: true }).click()
  await expect(page.locator('.lab-playback')).toBeVisible()
  const stopReplay = page.getByRole('button', { name: 'Stop replay', exact: true })
  if (await stopReplay.isVisible()) await stopReplay.click()

  // Capture review (PCAP field 'file')
  await devNav.getByRole('link', { name: 'Capture review', exact: true }).click()
  const file = page.getByLabel('Choose a packet capture', { exact: true })
  await file.setInputFiles({
    name: 'e2e-syn.pcap',
    mimeType: 'application/vnd.tcpdump.pcap',
    buffer: buildMinimalTcpPcap(),
  })
  await expect(page.getByText('94 bytes', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Upload and analyze' }).click()
  await expect(page.getByRole('heading', { name: 'Capture analysis' })).toBeVisible()

  // Sign out and verify auth guard
  await page.getByRole('button', { name: 'User profile menu' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/app')
  await expect(page).toHaveURL(/\/login$/)
})

test('capture all 18 integrated screenshots across public, auth, connected desktop and mobile views', async ({
  page,
}) => {
  test.setTimeout(150_000)
  await go(page, '/')
  await noOverflow(page)
  await image(page, '01-homepage-hero')
  for (const part of await page.locator('main section').all())
    await part.scrollIntoViewIfNeeded()
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await image(page, '02-full-landing', true)

  for (const [url, filename] of [
    ['/login', '03-sign-in'],
    ['/register', '04-registration'],
    ['/verify-otp', '05-otp'],
  ]) {
    await go(page, url)
    await noOverflow(page)
    await image(page, filename)
  }

  await signInAs(page, 'e2e.admin@kronos.local', 'KronosAdmin!2026')
  await noOverflow(page)
  await image(page, '06-dashboard-light')

  await go(page, '/app/settings')
  await page.getByRole('button', { name: 'Dark KRONOS' }).click()
  await go(page, '/app')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await image(page, '07-dashboard-dark')

  await go(page, '/app/settings')
  await page.getByRole('button', { name: 'Light KRONOS' }).click()

  // Navigate to first live backend incident dynamically
  await go(page, '/app/incidents')
  const firstIncHref = await page
    .locator('.case-table tbody tr a')
    .first()
    .getAttribute('href')
  const firstIncPath = firstIncHref || '/app/incidents/1'

  for (const [url, filename] of [
    ['/app/network', '08-network-topology'],
    ['/app/monitoring', '09-live-monitoring'],
    [firstIncPath, '10-threat-investigation'],
    ['/app/response', '11-response-center'],
    ['/app/intelligence', '12-ai-intelligence'],
    ['/app/reports', '13-reports-history'],
    ['/app/settings', '14-settings'],
  ]) {
    await go(page, url)
    await noOverflow(page)
    await image(page, filename)
  }

  // Enable Developer Tools via Admin settings & capture Virtual IP Camera Lab
  await go(page, '/app/settings?tab=administration')
  const labSwitch = page.getByRole('switch', { name: 'Toggle Developer Tools access' })
  if ((await labSwitch.getAttribute('aria-checked')) !== 'true') {
    await labSwitch.click()
  }
  await page
    .locator('#main-content')
    .getByRole('link', { name: 'Developer Tools', exact: true })
    .click()
  await page
    .getByRole('navigation', { name: 'Developer tools' })
    .getByRole('link', { name: 'Virtual IoT lab', exact: true })
    .click()
  await page.getByRole('button', { name: 'Start Camera', exact: true }).click()
  await expect(page.locator('.lab-cam-feed img')).toBeVisible()
  await image(page, '15-virtual-iot-lab')
  await page.getByRole('button', { name: 'Stop Camera', exact: true }).click()

  // AI Assistant on real incident
  await go(page, firstIncPath)
  await page.getByRole('button', { name: 'Open AI assistant' }).click()
  const assistant = page.getByRole('dialog', { name: 'KRONOS Assistant' })
  await assistant.getByLabel('Message the assistant').fill('Explain this attack.')
  await assistant.getByRole('button', { name: 'Send message' }).click()
  await expect(assistant.locator('.pa-message.assistant').first()).toBeVisible()
  await image(page, '16-ai-assistant')
  await page.keyboard.press('Escape')

  // Mobile views (390x844)
  await page.setViewportSize({ width: 390, height: 844 })
  await go(page, '/')
  await noOverflow(page)
  await image(page, '17-mobile-homepage')
  await go(page, '/app')
  await noOverflow(page)
  await image(page, '18-mobile-dashboard')
})
