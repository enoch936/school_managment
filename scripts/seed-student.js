const { existsSync } = require('node:fs');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');

const backendRequire = createRequire(resolve(__dirname, '../backend/package.json'));
const { PrismaClient } = backendRequire('@prisma/client');
const argon2 = backendRequire('argon2');

if (typeof process.loadEnvFile === 'function') {
  for (const envPath of [resolve(__dirname, '../.env'), resolve(__dirname, '../backend/.env')]) {
    if (existsSync(envPath)) process.loadEnvFile(envPath);
  }
}

const prisma = new PrismaClient();

function demoPassword() {
  if (process.env.SEED_STUDENT_PASSWORD) return process.env.SEED_STUDENT_PASSWORD;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SEED_STUDENT_PASSWORD must be set in production');
  }
  return 'Student!12345';
}

async function main() {
  const email = process.env.SEED_STUDENT_EMAIL ?? 'student@example.com';
  const password = demoPassword();
  const organizationSlug = process.env.SEED_ORGANIZATION_SLUG ?? 'demo-education-group';
  const schoolCode = process.env.SEED_SCHOOL_CODE ?? 'BFA';
  const studentNumber = process.env.SEED_STUDENT_NUMBER ?? 'STU-2025-0001';
  const roleKey = process.env.SEED_STUDENT_ROLE_KEY ?? 'student';
  const firstName = process.env.SEED_STUDENT_FIRST_NAME ?? 'Abel';
  const lastName = process.env.SEED_STUDENT_LAST_NAME ?? 'Tesfaye';

  const organization = await prisma.organization.findUnique({
    where: { slug: organizationSlug },
    select: { id: true },
  });
  if (!organization) throw new Error(`Organization '${organizationSlug}' was not found`);

  const school = await prisma.school.findFirst({
    where: { organizationId: organization.id, code: schoolCode, deletedAt: null },
    select: { id: true },
  });
  if (!school) throw new Error(`School '${schoolCode}' was not found in '${organizationSlug}'`);

  const student = await prisma.student.findFirst({
    where: { schoolId: school.id, studentNumber, deletedAt: null },
    select: { id: true, userId: true, campusId: true },
  });
  if (!student)
    throw new Error(`Student '${studentNumber}' was not found in school '${schoolCode}'`);

  const role = await prisma.role.findFirst({
    where: { key: roleKey, OR: [{ organizationId: organization.id }, { organizationId: null }] },
    select: { id: true },
  });
  if (!role) throw new Error(`Role '${roleKey}' was not found for this organization`);

  if (student.userId) {
    const linkedUser = await prisma.user.findUnique({
      where: { id: student.userId },
      select: { email: true },
    });
    if (linkedUser && linkedUser.email !== email) {
      throw new Error(`Student '${studentNumber}' is already linked to ${linkedUser.email}`);
    }
  }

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

  if (student.userId !== user.id) {
    await prisma.student.update({
      where: { id: student.id },
      data: { userId: user.id, email },
    });
  }

  await prisma.userOrganization.upsert({
    where: { userId_organizationId: { userId: user.id, organizationId: organization.id } },
    update: {},
    create: { userId: user.id, organizationId: organization.id },
  });

  const membership = await prisma.membership.findFirst({
    where: {
      userId: user.id,
      organizationId: organization.id,
      schoolId: school.id,
      campusId: student.campusId,
      roleId: role.id,
    },
    select: { id: true },
  });
  if (membership) {
    await prisma.membership.update({
      where: { id: membership.id },
      data: { status: 'ACTIVE', isPrimary: true },
    });
  } else {
    await prisma.membership.create({
      data: {
        userId: user.id,
        organizationId: organization.id,
        schoolId: school.id,
        campusId: student.campusId,
        roleId: role.id,
        status: 'ACTIVE',
        isPrimary: true,
      },
    });
  }

  console.log(`Student identity ready for ${email} / ${password}`);
  console.log(`Linked to ${studentNumber} in school ${schoolCode}`);
}

main()
  .catch((error) => {
    console.error('Student seed failed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
