import assert from 'assert';
import { getClient, testDbConnection, closePool } from '../config/db.js';
import { runSchema } from './initDb.js';

async function expectPgError(fn, expectedCode, label) {
  let caught = null;
  try {
    await fn();
  } catch (err) {
    caught = err;
  }
  assert(caught, `Expected ${label} to fail with code ${expectedCode}, but it succeeded.`);
  assert.strictEqual(
    caught.code,
    expectedCode,
    `Expected ${label} error code ${expectedCode}, got ${caught.code}: ${caught.message}`
  );
  console.log(`PASS: ${label} rejected with PostgreSQL code ${expectedCode}`);
}

async function main() {
  // 1. Ensure database and schema exist
  await runSchema();

  // 2. Test basic database connection
  const connInfo = await testDbConnection();
  assert(connInfo?.database_name, 'Expected database_name from testDbConnection()');
  console.log(`PASS: Connected to PostgreSQL database "${connInfo.database_name}"`);

  const client = await getClient();
  try {
    // 3. Verify all 6 tables exist
    const tablesRes = await client.query(`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `);
    const tableNames = tablesRes.rows.map((r) => r.tablename);
    const expectedTables = [
      'activities',
      'blockchain_transactions',
      'certificates',
      'evidence',
      'users',
      'verifications',
    ];
    for (const tbl of expectedTables) {
      assert(tableNames.includes(tbl), `Missing expected table: ${tbl}`);
    }
    console.log('PASS: All 6 tables exist:', expectedTables.join(', '));

    // Use a transaction that rolls back at the end so test rows do not pollute the DB,
    // while using SAVEPOINTs to verify constraint errors cleanly.
    await client.query('BEGIN');

    // 4. Insert sample user & admin
    const userRes = await client.query(
      `INSERT INTO users (full_name, email, password_hash, role, wallet_address)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, wallet_address`,
      [
        'Test Contributor',
        'test.user@carbonquest.local',
        'placeholder_hash_phase4',
        'USER',
        '0x1111111111111111111111111111111111111111',
      ]
    );
    const userId = userRes.rows[0].id;

    const adminRes = await client.query(
      `INSERT INTO users (full_name, email, password_hash, role, wallet_address)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        'Test Admin',
        'test.admin@carbonquest.local',
        'placeholder_hash_phase4',
        'ADMIN',
        '0x2222222222222222222222222222222222222222',
      ]
    );
    const adminId = adminRes.rows[0].id;

    // 5. Insert sample activity
    const activityRes = await client.query(
      `INSERT INTO activities (user_id, title, category, description, activity_date, location, status, metadata_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        userId,
        '25 Neem Trees Planted',
        'Tree Plantation',
        'Planted 25 saplings along campus boundary.',
        '2026-12-15',
        'Pune, Maharashtra',
        'APPROVED',
        '0x' + 'a'.repeat(64),
      ]
    );
    const activityId = activityRes.rows[0].id;

    // 6. Insert sample evidence
    await client.query(
      `INSERT INTO evidence (activity_id, ipfs_cid, file_name, mime_type, file_size_bytes, sha256_hash)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        activityId,
        'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi',
        'neem_saplings.jpg',
        'image/jpeg',
        204800,
        'b'.repeat(64),
      ]
    );

    // 7. Insert sample verification
    await client.query(
      `INSERT INTO verifications (activity_id, admin_id, decision, admin_wallet_address)
       VALUES ($1, $2, $3, $4)`,
      [
        activityId,
        adminId,
        'APPROVED',
        '0x2222222222222222222222222222222222222222',
      ]
    );

    // 8. Insert sample certificate
    const certRes = await client.query(
      `INSERT INTO certificates (activity_id, user_id, certificate_code, onchain_certificate_id, ipfs_cid, metadata_hash)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        activityId,
        userId,
        'CQ-2026-TEST-0001',
        999999001,
        'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi',
        '0x' + 'a'.repeat(64),
      ]
    );
    const certificateId = certRes.rows[0].id;

    // 9. Insert sample blockchain transaction
    await client.query(
      `INSERT INTO blockchain_transactions (activity_id, certificate_id, tx_hash, network, chain_id, contract_address, block_number, gas_used, status, verified_at, confirmed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())`,
      [
        activityId,
        certificateId,
        '0x' + '1'.repeat(64),
        'sepolia',
        11155111,
        '0x' + '2'.repeat(40),
        7123456,
        142500,
        'CONFIRMED',
      ]
    );

    // 10. Retrieve joined data across all 6 tables
    const joinRes = await client.query(
      `SELECT u.email, a.title, a.status, e.ipfs_cid, v.decision, c.certificate_code, bt.tx_hash
       FROM activities a
       JOIN users u ON u.id = a.user_id
       JOIN evidence e ON e.activity_id = a.id
       JOIN verifications v ON v.activity_id = a.id
       JOIN certificates c ON c.activity_id = a.id
       JOIN blockchain_transactions bt ON bt.certificate_id = c.id
       WHERE a.id = $1`,
      [activityId]
    );
    assert.strictEqual(joinRes.rowCount, 1, 'Expected 1 joined record across all 6 tables');
    assert.strictEqual(joinRes.rows[0].certificate_code, 'CQ-2026-TEST-0001');
    console.log('PASS: Inserted and retrieved joined sample data across all 6 tables');

    // 11. Foreign-key constraint check (invalid user_id -> 23503)
    await client.query('SAVEPOINT fk_test');
    await expectPgError(
      () =>
        client.query(
          `INSERT INTO activities (user_id, title, category, description, activity_date, location)
           VALUES ($1, 'Orphan Activity', 'Tree Plantation', 'Should fail', '2026-12-15', 'Pune')`,
          ['00000000-0000-0000-0000-000000000000']
        ),
      '23503',
      'Foreign key violation on activities.user_id'
    );
    await client.query('ROLLBACK TO SAVEPOINT fk_test');

    // 12. Duplicate email constraint check (23505)
    await client.query('SAVEPOINT dup_email_test');
    await expectPgError(
      () =>
        client.query(
          `INSERT INTO users (full_name, email, password_hash)
           VALUES ('Dup Email', 'TEST.USER@carbonquest.local', 'hash')`
        ),
      '23505',
      'Case-insensitive unique email constraint'
    );
    await client.query('ROLLBACK TO SAVEPOINT dup_email_test');

    // 13. Duplicate wallet constraint check (23505)
    await client.query('SAVEPOINT dup_wallet_test');
    await expectPgError(
      () =>
        client.query(
          `INSERT INTO users (full_name, email, password_hash, wallet_address)
           VALUES ('Dup Wallet', 'other@carbonquest.local', 'hash', '0x1111111111111111111111111111111111111111')`
        ),
      '23505',
      'Case-insensitive unique wallet constraint'
    );
    await client.query('ROLLBACK TO SAVEPOINT dup_wallet_test');

    // 14. Activity status check constraint (23514)
    await client.query('SAVEPOINT status_check_test');
    await expectPgError(
      () =>
        client.query(
          `INSERT INTO activities (user_id, title, category, description, activity_date, location, status)
           VALUES ($1, 'Bad Status', 'Tree Plantation', 'Should fail', '2026-12-15', 'Pune', 'UNKNOWN')`,
          [userId]
        ),
      '23514',
      'Activity status CHECK constraint'
    );
    await client.query('ROLLBACK TO SAVEPOINT status_check_test');

    await client.query('ROLLBACK');
    console.log('ALL PHASE 4 DATABASE TESTS PASSED!');
  } finally {
    client.release();
    await closePool();
  }
}

main().catch(async (err) => {
  console.error('Database test suite FAILED:', err);
  await closePool();
  process.exit(1);
});
