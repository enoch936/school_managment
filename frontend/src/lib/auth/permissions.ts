import type { Principal } from '@/lib/api/domain';

export function hasPermission(
  principal: Principal | null | undefined,
  permission: string,
): boolean {
  if (!principal) return false;
  if (principal.isPlatformAdmin) return true;
  return principal.permissions.includes(permission);
}
