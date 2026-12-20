import { query } from '../config/db.js';

const SAFE_USER_COLUMNS =
  'id, full_name, email, role, wallet_address, created_at, updated_at';

export async function findUserByEmail(email) {
  const result = await query(
    `SELECT ${SAFE_USER_COLUMNS} FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
    [email]
  );
  return result.rows[0] || null;
}

export async function findUserWithPasswordByEmail(email) {
  const result = await query(
    `SELECT ${SAFE_USER_COLUMNS}, password_hash FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
    [email]
  );
  return result.rows[0] || null;
}

export async function findUserById(id) {
  const result = await query(
    `SELECT ${SAFE_USER_COLUMNS} FROM users WHERE id = $1 LIMIT 1`,
    [id]
  );
  return result.rows[0] || null;
}

export async function findUserByWallet(walletAddress) {
  const result = await query(
    `SELECT ${SAFE_USER_COLUMNS} FROM users WHERE LOWER(wallet_address) = LOWER($1) LIMIT 1`,
    [walletAddress]
  );
  return result.rows[0] || null;
}

export async function createUser({ fullName, email, passwordHash, walletAddress = null }) {
  // Hardcode role = 'USER' in SQL so public registration can never elevate privileges
  const result = await query(
    `INSERT INTO users (full_name, email, password_hash, role, wallet_address)
     VALUES ($1, LOWER($2), $3, 'USER', $4)
     RETURNING ${SAFE_USER_COLUMNS}`,
    [fullName, email, passwordHash, walletAddress || null]
  );
  return result.rows[0];
}

export async function updateUserWalletAddress(userId, walletAddress) {
  const result = await query(
    `UPDATE users
     SET wallet_address = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING ${SAFE_USER_COLUMNS}`,
    [walletAddress, userId]
  );
  return result.rows[0] || null;
}

export async function upsertAdminUser({ fullName, email, passwordHash, walletAddress = null }) {
  const existing = await findUserByEmail(email);
  if (existing) {
    const result = await query(
      `UPDATE users
       SET full_name = $1,
           password_hash = $2,
           role = 'ADMIN',
           wallet_address = COALESCE($3, wallet_address),
           updated_at = NOW()
       WHERE id = $4
       RETURNING ${SAFE_USER_COLUMNS}`,
      [fullName, passwordHash, walletAddress || null, existing.id]
    );
    return { user: result.rows[0], created: false };
  }

  const result = await query(
    `INSERT INTO users (full_name, email, password_hash, role, wallet_address)
     VALUES ($1, LOWER($2), $3, 'ADMIN', $4)
     RETURNING ${SAFE_USER_COLUMNS}`,
    [fullName, email, passwordHash, walletAddress || null]
  );
  return { user: result.rows[0], created: true };
}

export async function promoteUserToAdminByEmail(email) {
  const result = await query(
    `UPDATE users
     SET role = 'ADMIN',
         updated_at = NOW()
     WHERE LOWER(email) = LOWER($1)
     RETURNING ${SAFE_USER_COLUMNS}`,
    [email]
  );
  return result.rows[0] || null;
}
