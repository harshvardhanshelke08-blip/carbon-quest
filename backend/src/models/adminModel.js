import { getClient, query } from '../config/db.js';
import AppError from '../utils/AppError.js';

const ADMIN_ACTIVITY_SELECT = `
  SELECT
    a.id,
    a.user_id,
    u.full_name AS contributor_name,
    u.email AS contributor_email,
    u.wallet_address,
    a.title,
    a.category,
    a.description,
    TO_CHAR(a.activity_date, 'YYYY-MM-DD') AS activity_date,
    a.location,
    a.status,
    a.metadata_hash,
    a.created_at,
    a.updated_at,
    e.ipfs_cid,
    e.local_path,
    e.file_name,
    e.mime_type,
    e.file_size_bytes,
    v.decision,
    v.rejection_reason,
    v.verified_at,
    admin_u.full_name AS reviewed_by_name,
    c.certificate_code,
    c.onchain_certificate_id,
    bt.tx_hash,
    bt.block_number,
    bt.gas_used,
    bt.chain_id,
    bt.status AS tx_status,
    bt.failure_reason AS tx_failure_reason,
    bt.verified_at AS tx_verified_at,
    bt.network
  FROM activities a
  JOIN users u ON u.id = a.user_id
  LEFT JOIN evidence e ON e.activity_id = a.id
  LEFT JOIN verifications v ON v.activity_id = a.id
  LEFT JOIN users admin_u ON admin_u.id = v.admin_id
  LEFT JOIN certificates c ON c.activity_id = a.id
  LEFT JOIN blockchain_transactions bt ON bt.activity_id = a.id
`;

export async function getAdminSubmissionStats() {
  const result = await query(`
    SELECT
      COUNT(*)::INTEGER AS total_submissions,
      COUNT(*) FILTER (WHERE status = 'PENDING')::INTEGER AS pending_count,
      COUNT(*) FILTER (WHERE status = 'APPROVED_PENDING_BLOCKCHAIN')::INTEGER AS approved_pending_blockchain_count,
      COUNT(*) FILTER (WHERE status IN ('VERIFIED_ON_BLOCKCHAIN', 'APPROVED'))::INTEGER AS approved_count,
      COUNT(*) FILTER (WHERE status = 'REJECTED')::INTEGER AS rejected_count
    FROM activities
  `);
  return result.rows[0];
}

export async function findActivitiesForAdmin({
  status = null,
  category = null,
  search = null,
  userId = null,
} = {}) {
  const conditions = [];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`a.status = $${params.length}`);
  }

  if (category) {
    params.push(category);
    conditions.push(`a.category = $${params.length}`);
  }

  if (userId) {
    params.push(userId);
    conditions.push(`a.user_id = $${params.length}`);
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(a.title ILIKE ${p} OR a.location ILIKE ${p} OR u.full_name ILIKE ${p} OR u.email ILIKE ${p} OR CAST(a.id AS TEXT) ILIKE ${p})`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `${ADMIN_ACTIVITY_SELECT}
     ${whereClause}
     ORDER BY a.created_at DESC`,
    params
  );

  return result.rows;
}

export async function findActivityForApproval(activityId) {
  const result = await query(
    `${ADMIN_ACTIVITY_SELECT}
     WHERE a.id = $1
     LIMIT 1`,
    [activityId]
  );
  return result.rows[0] || null;
}

export async function findBlockchainTxByHash(txHash) {
  const result = await query(
    `SELECT id, activity_id, certificate_id, tx_hash, status
     FROM blockchain_transactions
     WHERE LOWER(tx_hash) = LOWER($1)
     LIMIT 1`,
    [txHash]
  );
  return result.rows[0] || null;
}

export async function upsertPendingBlockchainTx({
  activityId,
  txHash,
  network,
  chainId,
  contractAddress,
}) {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const lockRes = await client.query(
      `SELECT id, status FROM activities WHERE id = $1 FOR UPDATE`,
      [activityId]
    );
    if (lockRes.rowCount === 0) {
      throw new AppError('Activity not found.', 404);
    }

    const currentStatus = lockRes.rows[0].status;
    if (
      currentStatus === 'VERIFIED_ON_BLOCKCHAIN' ||
      currentStatus === 'APPROVED' ||
      currentStatus === 'REJECTED'
    ) {
      throw new AppError(
        `Cannot record pending transaction for activity in ${currentStatus} state.`,
        409
      );
    }

    await client.query(
      `UPDATE activities
       SET status = 'APPROVED_PENDING_BLOCKCHAIN', updated_at = NOW()
       WHERE id = $1`,
      [activityId]
    );

    await client.query(
      `INSERT INTO blockchain_transactions (
         activity_id, tx_hash, network, chain_id, contract_address, status, failure_reason
       )
       VALUES ($1, $2, $3, $4, $5, 'PENDING', NULL)
       ON CONFLICT (activity_id) DO UPDATE
       SET tx_hash = EXCLUDED.tx_hash,
           network = EXCLUDED.network,
           chain_id = EXCLUDED.chain_id,
           contract_address = EXCLUDED.contract_address,
           status = 'PENDING',
           failure_reason = NULL`,
      [activityId, txHash, network, chainId, contractAddress]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      throw new AppError(
        'This transaction hash is already linked to another activity.',
        409
      );
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function markBlockchainTxFailed({
  activityId,
  txHash,
  network,
  chainId,
  contractAddress,
  failureReason = 'Transaction reverted on-chain',
}) {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO blockchain_transactions (
         activity_id, tx_hash, network, chain_id, contract_address, status, failure_reason
       )
       VALUES ($1, $2, $3, $4, $5, 'FAILED', $6)
       ON CONFLICT (activity_id) DO UPDATE
       SET tx_hash = EXCLUDED.tx_hash,
           network = EXCLUDED.network,
           chain_id = EXCLUDED.chain_id,
           contract_address = EXCLUDED.contract_address,
           status = 'FAILED',
           failure_reason = EXCLUDED.failure_reason`,
      [activityId, txHash, network, chainId, contractAddress, failureReason]
    );

    // Restore PENDING status so a failed on-chain tx never leaves the activity stuck
    await client.query(
      `UPDATE activities
       SET status = 'PENDING', updated_at = NOW()
       WHERE id = $1 AND status = 'APPROVED_PENDING_BLOCKCHAIN'`,
      [activityId]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function finalizeBlockchainVerificationInDb({
  activityId,
  adminId,
  adminWalletAddress,
  certificateCode,
  onchainCertificateId,
  ipfsCid,
  metadataHash,
  txHash,
  network,
  chainId,
  contractAddress,
  blockNumber,
  gasUsed,
  verifiedAtUnix,
}) {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const lockRes = await client.query(
      `SELECT id, user_id, status FROM activities WHERE id = $1 FOR UPDATE`,
      [activityId]
    );
    if (lockRes.rowCount === 0) {
      throw new AppError('Activity not found.', 404);
    }

    const row = lockRes.rows[0];
    if (row.status === 'VERIFIED_ON_BLOCKCHAIN' || row.status === 'APPROVED') {
      throw new AppError('Activity is already verified on-chain.', 409);
    }
    if (row.status === 'REJECTED') {
      throw new AppError('Rejected activities cannot be verified on-chain.', 409);
    }

    const certRes = await client.query(
      `INSERT INTO certificates (
         activity_id, user_id, certificate_code, onchain_certificate_id, ipfs_cid, metadata_hash, issued_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, to_timestamp($7))
       RETURNING id, certificate_code, onchain_certificate_id, issued_at`,
      [
        activityId,
        row.user_id,
        certificateCode,
        onchainCertificateId,
        ipfsCid,
        metadataHash,
        verifiedAtUnix,
      ]
    );
    const cert = certRes.rows[0];

    await client.query(
      `INSERT INTO blockchain_transactions (
         activity_id, certificate_id, tx_hash, network, chain_id, contract_address, block_number, gas_used, status, failure_reason, verified_at, confirmed_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'CONFIRMED', NULL, to_timestamp($9), NOW())
       ON CONFLICT (activity_id) DO UPDATE
       SET certificate_id = EXCLUDED.certificate_id,
           tx_hash = EXCLUDED.tx_hash,
           network = EXCLUDED.network,
           chain_id = EXCLUDED.chain_id,
           contract_address = EXCLUDED.contract_address,
           block_number = EXCLUDED.block_number,
           gas_used = EXCLUDED.gas_used,
           status = 'CONFIRMED',
           failure_reason = NULL,
           verified_at = EXCLUDED.verified_at,
           confirmed_at = NOW()`,
      [
        activityId,
        cert.id,
        txHash,
        network,
        chainId,
        contractAddress,
        blockNumber,
        gasUsed,
        verifiedAtUnix,
      ]
    );

    await client.query(
      `INSERT INTO verifications (
         activity_id, admin_id, decision, rejection_reason, admin_wallet_address, verified_at
       )
       VALUES ($1, $2, 'VERIFIED_ON_BLOCKCHAIN', NULL, $3, to_timestamp($4))
       ON CONFLICT (activity_id) DO UPDATE
       SET admin_id = EXCLUDED.admin_id,
           decision = 'VERIFIED_ON_BLOCKCHAIN',
           rejection_reason = NULL,
           admin_wallet_address = EXCLUDED.admin_wallet_address,
           verified_at = EXCLUDED.verified_at`,
      [activityId, adminId, adminWalletAddress, verifiedAtUnix]
    );

    await client.query(
      `UPDATE activities
       SET status = 'VERIFIED_ON_BLOCKCHAIN', updated_at = NOW()
       WHERE id = $1`,
      [activityId]
    );

    const updatedRes = await client.query(
      `${ADMIN_ACTIVITY_SELECT}
       WHERE a.id = $1`,
      [activityId]
    );

    await client.query('COMMIT');
    return updatedRes.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      throw new AppError(
        'Duplicate certificate or transaction hash conflict detected.',
        409
      );
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function reviewActivityInDb({
  activityId,
  adminId,
  adminWalletAddress = null,
  decision,
  rejectionReason = null,
}) {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Lock the activity row so concurrent approvals/rejections cannot race
    const lockRes = await client.query(
      `SELECT id, status FROM activities WHERE id = $1 FOR UPDATE`,
      [activityId]
    );

    if (lockRes.rowCount === 0) {
      throw new AppError('Activity not found.', 404);
    }

    const currentStatus = lockRes.rows[0].status;
    if (currentStatus !== 'PENDING') {
      throw new AppError(
        `Activity has already been reviewed (current status: ${currentStatus}). Duplicate review is not allowed.`,
        409
      );
    }

    await client.query(
      `UPDATE activities
       SET status = $1, updated_at = NOW()
       WHERE id = $2`,
      [decision, activityId]
    );

    await client.query(
      `INSERT INTO verifications (
         activity_id, admin_id, decision, rejection_reason, admin_wallet_address, verified_at
       )
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [activityId, adminId, decision, rejectionReason, adminWalletAddress]
    );

    const updatedRes = await client.query(
      `${ADMIN_ACTIVITY_SELECT}
       WHERE a.id = $1`,
      [activityId]
    );

    await client.query('COMMIT');
    return updatedRes.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
