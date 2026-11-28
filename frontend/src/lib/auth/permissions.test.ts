import { describe, expect, it } from 'vitest';
import type { Principal } from '@/lib/api/domain';
import { hasPermission } from '@/lib/auth/permissions';

const principal = (overrides: Partial<Principal> = {}): Principal => ({
  userId: 'user-1',
  email: 'user@example.com',
  isPlatformAdmin: false,
  permissions: ['student:read'],
  memberships: [],
  activeOrganizationId: null,
  activeSchoolId: null,
  activeCampusId: null,
  activeAcademicYearId: null,
  activeAcademicYearStatus: null,
  activeRoleKey: null,
  ...overrides,
});

describe('hasPermission', () => {
  it('denies when there is no principal', () => {
    expect(hasPermission(null, 'student:read')).toBe(false);
    expect(hasPermission(undefined, 'student:read')).toBe(false);
  });

  it('grants everything to platform admins', () => {
    expect(hasPermission(principal({ isPlatformAdmin: true }), 'finance:manage')).toBe(true);
  });

  it('checks the principal permission list', () => {
    expect(hasPermission(principal(), 'student:read')).toBe(true);
    expect(hasPermission(principal(), 'student:manage')).toBe(false);
  });
});
