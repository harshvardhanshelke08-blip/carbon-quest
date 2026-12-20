import { env } from '../config/env.js';
import { closePool } from '../config/db.js';
import {
  findUserByEmail,
  promoteUserToAdminByEmail,
} from '../models/userModel.js';

async function promoteAdmin() {
  // Reference env so DATABASE_URL and environment validation are guaranteed loaded
  void env.nodeEnv;

  const targetEmail = (
    process.argv[2] ||
    process.env.PROMOTE_ADMIN_EMAIL ||
    ''
  )
    .trim()
    .toLowerCase();

  if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
    throw new Error(
      'Provide an existing user email: npm run promote:admin -- <user@example.com>'
    );
  }

  const existing = await findUserByEmail(targetEmail);
  if (!existing) {
    throw new Error(
      `No registered user found with email "${targetEmail}". Register the user first before promoting.`
    );
  }

  if (existing.role === 'ADMIN') {
    console.log(
      `Account "${existing.email}" (id=${existing.id}) already has role ADMIN. No changes made.`
    );
    return;
  }

  const updated = await promoteUserToAdminByEmail(targetEmail);
  console.log(
    `Promoted account "${updated.email}" (id=${updated.id}) from ${existing.role} -> ${updated.role}.`
  );
}

promoteAdmin()
  .then(async () => {
    await closePool();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('Admin promotion failed:', err.message);
    await closePool();
    process.exit(1);
  });
