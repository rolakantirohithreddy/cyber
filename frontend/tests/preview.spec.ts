import { expect, test } from '@playwright/test'

test('preview opens a fictional workspace without credentials or API calls', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => {
    if (['xhr', 'fetch'].includes(request.resourceType())) requests.push(request.url())
  })
  await page.goto('/login')
  await expect(page.locator('input[type=password]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Open preview workspace' }).click()
  await expect(page).toHaveURL(/\/app\/?$/)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  await expect(page).toHaveURL(/\/app\/?$/)
  expect(requests).toEqual([])
})
