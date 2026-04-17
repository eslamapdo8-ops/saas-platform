/**
 * Database Seed Script
 * =====================
 * Populates the database with a default tenant, admin user, and sample tasks.
 *
 * Usage:
 *   npx tsx src/db/seed.ts
 *
 * This script is idempotent — it uses upsert patterns so it can be run
 * multiple times without creating duplicates.
 */

import { hash } from 'argon2';
import { db } from '../config/database';
import { tenants, users, tasks } from '../db/schema';
import { eq } from 'drizzle-orm';

/**
 * Seeds the database with initial data for development and testing.
 *
 * Creates:
 *   1. A default tenant — "Acme Corp" on the Pro plan.
 *   2. An admin user — admin@acme.com with password "Admin@123".
 *   3. Three sample tasks assigned to the admin user.
 */
async function seed(): Promise<void> {
  console.log('[seed] Starting database seed...\n');

  // =========================================================================
  // 1. Seed Default Tenant
  // =========================================================================
  console.log('[seed] Creating default tenant...');

  const [tenant] = await db
    .insert(tenants)
    .values({
      name: 'Acme Corp',
      slug: 'acme-corp',
      plan: 'pro',
      maxUsers: 50,
    })
    .onConflictDoNothing({ target: tenants.slug })
    .returning();

  // If the tenant already existed, fetch it so we have the ID.
  const tenantId =
    tenant?.id ??
    (
      await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.slug, 'acme-corp'))
    )[0].id;

  console.log(`[seed] Tenant ready — id: ${tenantId}, slug: acme-corp\n`);

  // =========================================================================
  // 2. Seed Default Admin User
  // =========================================================================
  console.log('[seed] Creating default admin user...');

  const hashedPassword = await hash('Admin@123');

  const [adminUser] = await db
    .insert(users)
    .values({
      tenantId,
      email: 'admin@acme.com',
      firstName: 'Admin',
      lastName: 'User',
      passwordHash: hashedPassword,
      role: 'owner',
      isActive: true,
    })
    .onConflictDoNothing({ target: users.email })
    .returning();

  // If the user already existed, fetch the record.
  const adminId =
    adminUser?.id ??
    (
      await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, 'admin@acme.com'))
    )[0].id;

  console.log(`[seed] Admin user ready — id: ${adminId}, email: admin@acme.com\n`);

  // =========================================================================
  // 3. Seed Sample Tasks
  // =========================================================================
  console.log('[seed] Creating sample tasks...');

  const sampleTasks = [
    {
      tenantId,
      title: 'Set up CI/CD pipeline',
      description:
        'Configure GitHub Actions for automated testing, linting, and deployment to staging and production environments.',
      status: 'todo' as const,
      priority: 'high' as const,
      createdBy: adminId,
      assignedTo: adminId,
    },
    {
      tenantId,
      title: 'Design system documentation',
      description:
        'Create comprehensive documentation for the component library including usage guidelines, prop tables, and accessibility notes.',
      status: 'in_progress' as const,
      priority: 'medium' as const,
      createdBy: adminId,
      assignedTo: adminId,
    },
    {
      tenantId,
      title: 'Implement role-based access control',
      description:
        'Build out granular permissions for owner, admin, and member roles across all API endpoints and UI views.',
      status: 'todo' as const,
      priority: 'high' as const,
      createdBy: adminId,
      assignedTo: adminId,
    },
  ];

  const insertedTasks = await db
    .insert(tasks)
    .values(sampleTasks)
    .onConflictDoNothing({ target: tasks.title })
    .returning();

  console.log(
    `[seed] Inserted ${insertedTasks.length} sample task(s) (${
      sampleTasks.length - insertedTasks.length
    } already existed)\n`
  );

  // =========================================================================
  // Done
  // =========================================================================
  console.log('============================================');
  console.log('  Seed completed successfully.');
  console.log('============================================');
  console.log();
  console.log('  Tenant:  Acme Corp (acme-corp)');
  console.log('  Admin:   admin@acme.com / Admin@123');
  console.log('  Tasks:   3 sample tasks created');
  console.log();
}

// ---------------------------------------------------------------------------
// Execute
// ---------------------------------------------------------------------------
seed()
  .then(() => {
    console.log('[seed] Done.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('[seed] Fatal error during seed:');
    if (err instanceof Error) {
      console.error(`  Message: ${err.message}`);
      console.error(`  Stack:   ${err.stack}`);
    } else {
      console.error(err);
    }
    process.exit(1);
  });
