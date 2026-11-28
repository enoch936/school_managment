import { expect, test } from '@playwright/test';

test.describe('authentication pages', () => {
  test('login rejects invalid credentials input', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('not-an-email');
    await page.getByLabel('Password').fill('');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(page.getByText('Password is required')).toBeVisible();
  });

  test('forgot password rejects an invalid email', async ({ page }) => {
    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill('invalid');
    await page.getByRole('button', { name: 'Send reset link' }).click();

    await expect(page.getByText('Enter a valid email address')).toBeVisible();
  });

  test('reset password explains a missing token', async ({ page }) => {
    await page.goto('/reset-password');
    await expect(page.getByText('This link is missing a reset token.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Request a new reset link' })).toBeVisible();
  });
});
