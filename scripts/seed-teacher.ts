import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const backendRequire = createRequire(resolve(__dirname, '../backend/package.json'));
const { PrismaClient } = backendRequire('@prisma/client');
const argon2 = backendRequire('argon2');

const prisma = new PrismaClient();

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set`);
  return value;
}

async function main(): Promise<void> {
  const email = required('SEED_TEACHER_EMAIL');
  const password = required('SEED_TEACHER_PASSWORD');
  const organizationId = required('SEED_ORGANIZATION_ID');
  const schoolId = required('SEED_SCHOOL_ID');
  const employeeCode = required('SEED_TEACHER_EMPLOYEE_CODE');
  const roleKey = process.env.SEED_TEACHER_ROLE_KEY || 'teacher';
  const firstName = process.env.SEED_TEACHER_FIRST_NAME || 'Demo';
  const lastName = process.env.SEED_TEACHER_LAST_NAME || 'Teacher';

  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true },
  });
  if (!organization) throw new Error('SEED_ORGANIZATION_ID does not exist');

  const school = await prisma.school.findFirst({
    where: { id: schoolId, organizationId, deletedAt: null },
    select: { id: true },
  });
  if (!school) throw new Error('SEED_SCHOOL_ID does not belong to SEED_ORGANIZATION_ID');

  const role = await prisma.role.findFirst({
    where: { key: roleKey, OR: [{ organizationId }, { organizationId: null }] },
    select: { id: true },
  });
  if (!role) throw new Error(`Role '${roleKey}' was not found for this organization`);

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  const user = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, firstName, lastName, emailVerifiedAt: new Date(), isActive: true },
    create: {
      email,
      passwordHash,
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
      isPlatformAdmin: false,
      isActive: true,
    },
  });

  await prisma.userOrganization.upsert({
    where: { userId_organizationId: { userId: user.id, organizationId } },
    update: {},
    create: { userId: user.id, organizationId },
  });

  const membership = await prisma.membership.findFirst({
    where: {
      userId: user.id,
      organizationId,
      schoolId,
      campusId: null,
      roleId: role.id,
    },
    select: { id: true },
  });
  if (membership) {
    await prisma.membership.update({
      where: { id: membership.id },
      data: { status: 'ACTIVE' },
    });
  } else {
    await prisma.membership.create({
      data: {
        userId: user.id,
        organizationId,
        schoolId,
        roleId: role.id,
        status: 'ACTIVE',
      },
    });
  }

  await prisma.teacher.upsert({
    where: { schoolId_employeeCode: { schoolId, employeeCode } },
    update: { userId: user.id, firstName, lastName, email },
    create: { schoolId, employeeCode, userId: user.id, firstName, lastName, email },
  });

  console.log(`Teacher identity ready for ${email} in school ${schoolId}`);
}

main()
  .catch((error) => {
    console.error('Teacher seed failed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
