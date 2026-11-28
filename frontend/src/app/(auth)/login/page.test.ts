import { describe, expect, it } from 'vitest';
import { loginSchema } from '@/features/auth/schemas';

describe('login form validation', () => {
  it('rejects invalid email and empty password', () => {
    const result = loginSchema.safeParse({ email: 'not-an-email', password: '', mfaCode: '' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path[0])).toEqual(
        expect.arrayContaining(['email', 'password']),
      );
    }
  });

  it('accepts a valid email and password', () => {
    expect(
      loginSchema.safeParse({ email: 'user@school.example', password: 'secret', mfaCode: '' })
        .success,
    ).toBe(true);
  });
});
