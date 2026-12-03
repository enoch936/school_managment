import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const REVIEW_PERMISSION = 'safeguarding:review';
const MESSAGE_PERMISSIONS = ['message:read', 'message:send', 'message:report'];
const REVIEW_ROLES = [
  'school_admin',
  'campus_admin',
  'principal',
  'vice_principal',
  'counselor',
];
const MESSAGE_ROLES = ['teacher', 'assistant_teacher'];

async function grant(roleKey: string, permissionKeys: string[]) {
  const roles = await prisma.role.findMany({
    where: { key: roleKey, isSystem: true },
    select: { id: true },
  });
  const permissions = await prisma.permission.findMany({
    where: { key: { in: permissionKeys } },
    select: { id: true },
  });
  if (!roles.length || !permissions.length) return 0;
  const data = roles.flatMap((role) =>
    permissions.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
  );
  const result = await prisma.rolePermission.createMany({ data, skipDuplicates: true });
  return result.count;
}

async function main() {
  await prisma.permission.upsert({
    where: { key: REVIEW_PERMISSION },
    update: {},
    create: { key: REVIEW_PERMISSION, category: 'safeguarding' },
  });

  let inserted = 0;
  for (const roleKey of REVIEW_ROLES) {
    inserted += await grant(roleKey, [REVIEW_PERMISSION]);
  }
  for (const roleKey of MESSAGE_ROLES) {
    inserted += await grant(roleKey, MESSAGE_PERMISSIONS);
  }
  console.log(`Synced communication permissions (${inserted} new role grants).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
