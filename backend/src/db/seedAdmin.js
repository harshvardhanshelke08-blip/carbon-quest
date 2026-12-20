import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { closePool } from '../config/db.js';
import { upsertAdminUser } from '../models/userModel.js';

async function seedAdmin() {
  const fullName = (process.env.ADMIN_FULL_NAME || '').trim();
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const walletAddress = (process.env.ADMIN_WALLET_ADDRESS || '').trim() || null;

  if (!fullName || !email || !password) {
    throw new Error(
      'ADMIN_FULL_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD must be set in backend/.env before running seed:admin'
    );
  }

  if (password.length < 8 || password.includes('REPLACE_WITH')) {
    throw new Error('ADMIN_PASSWORD must be a strong password (at least 8 characters)');
  }

  if (walletAddress && !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
    throw new Error('ADMIN_WALLET_ADDRESS must be a valid 42-character Ethereum hex address');
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptSaltRounds);
  const { user, created } = await upsertAdminUser({
    fullName,
    email,
    passwordHash,
    walletAddress,
  });

  console.log(
    `${created ? 'Created' : 'Updated'} initial ADMIN account: ${user.email} (id=${user.id}, role=${user.role})`
  );
}

seedAdmin()
  .then(async () => {
    await closePool();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('Admin seed failed:', err.message);
    await closePool();
    process.exit(1);
  });
