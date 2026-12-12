import { test, expect } from '@playwright/test'

test.use({ storageState: { cookies: [], origins: [] } })

test.describe('Auth flow', () => {
  test('signup → login → logout', async ({ page }) => {
    await page.goto('/signup')
    await page.fill('input[name="name"]', 'Test User')
    await page.fill('input[name="email"]', 'test@example.com')
    await page.fill('input[name="phone"]', '9876543210')
    await page.fill('input[name="password"]', 'secret1')
    await page.click('button:has-text("Create account")')
    await expect(page).toHaveURL('/')

    await page.click('button:has-text("Log out")')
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
