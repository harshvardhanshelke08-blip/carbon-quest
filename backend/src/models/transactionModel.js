import { query } from '../config/db.js';

const TRANSACTION_SELECT = `
  SELECT
    bt.id,
    bt.activity_id,
    bt.certificate_id,
    bt.tx_hash,
    bt.network,
    bt.chain_id,
    bt.contract_address,
    bt.block_number,
    bt.gas_used,
    bt.status,
    bt.failure_reason,
    bt.verified_at,
    bt.confirmed_at,
    bt.created_at,
    a.title AS activity_title,
    a.category AS activity_category,
    a.status AS activity_status,
    u.full_name AS contributor_name,
    u.email AS contributor_email,
    u.wallet_address AS contributor_wallet,
    c.certificate_code,
    c.onchain_certificate_id
  FROM blockchain_transactions bt
  JOIN activities a ON a.id = bt.activity_id
  JOIN users u ON u.id = a.user_id
  LEFT JOIN certificates c ON c.id = bt.certificate_id
`;

export function formatTransactionRow(row) {
  return {
    id: row.id,
    activityId: row.activity_id,
    activityTitle: row.activity_title,
    activityCategory: row.activity_category,
    activityStatus: row.activity_status,
    contributorName: row.contributor_name,
    contributorEmail: row.contributor_email,
    contributorWallet: row.contributor_wallet,
    certificateId: row.certificate_id || null,
    certificateCode: row.certificate_code || null,
    onchainCertificateId:
      row.onchain_certificate_id !== undefined && row.onchain_certificate_id !== null
        ? Number(row.onchain_certificate_id)
        : null,
    txHash: row.tx_hash,
    network: row.network,
    chainId: Number(row.chain_id),
    contractAddress: row.contract_address,
    blockNumber:
      row.block_number !== undefined && row.block_number !== null
        ? Number(row.block_number)
        : null,
    gasUsed:
      row.gas_used !== undefined && row.gas_used !== null
        ? Number(row.gas_used)
        : null,
    status: row.status,
    failureReason: row.failure_reason || null,
    verifiedAt: row.verified_at || null,
    confirmedAt: row.confirmed_at || null,
    createdAt: row.created_at,
  };
}

export async function findAllTransactions({ status = null, search = null } = {}) {
  const conditions = [];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`bt.status = $${params.length}`);
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const p = `$${params.length}`;
    conditions.push(
      `(bt.tx_hash ILIKE ${p} OR a.title ILIKE ${p} OR u.full_name ILIKE ${p} OR COALESCE(c.certificate_code, '') ILIKE ${p})`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `${TRANSACTION_SELECT}
     ${whereClause}
     ORDER BY bt.created_at DESC`,
    params
  );

  return result.rows.map(formatTransactionRow);
}

export async function findTransactionByHashDetailed(txHash) {
  const result = await query(
    `${TRANSACTION_SELECT}
     WHERE LOWER(bt.tx_hash) = LOWER($1)
     LIMIT 1`,
    [txHash]
  );
  return result.rows[0] ? formatTransactionRow(result.rows[0]) : null;
}
