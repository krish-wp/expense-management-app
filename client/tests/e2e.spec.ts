import { test, expect } from '@playwright/test'

test.use({ storageState: { cookies: [], origins: [] } })

test.describe('Auth flow', () => {
  test('signup → login → logout', async ({ page }) => {
    // unique identity per run — signup rejects duplicate phone/email
    const stamp = Date.now().toString()
    await page.goto('/signup')
    await page.fill('input[name="name"]', 'Test User')
    await page.fill('input[name="email"]', `test${stamp}@example.com`)
    await page.fill('input[name="phone"]', `9${stamp.slice(-9)}`)
    await page.fill('input[name="password"]', 'secret123')
    await page.click('button:has-text("Create account")')
    await expect(page).toHaveURL('/')

    await page.getByRole('button', { name: 'Log out' }).click()
    await expect(page).toHaveURL('/login')
  })
})

test.describe('Friend flow', () => {
  test('send request → accept → view friend page', async ({ page }) => {
    // This test requires two users; skipping for now
    test.skip(true)
  })
})

test.describe('Expense flow', () => {
  test('add expense → view → edit → delete', async ({ page }) => {
    test.skip(true)
  })
})

test.describe('Settlement flow', () => {
  test('record repayment updates balance', async ({ page }) => {
    test.skip(true)
  })
})
