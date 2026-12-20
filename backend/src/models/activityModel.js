import { getClient, query } from '../config/db.js';

export async function findUserActivityByMetadataHash(userId, metadataHash) {
  const result = await query(
    `SELECT id, title, status, created_at
     FROM activities
     WHERE user_id = $1 AND metadata_hash = $2
     LIMIT 1`,
    [userId, metadataHash]
  );
  return result.rows[0] || null;
}

export async function findEvidenceByCid(ipfsCid) {
  const result = await query(
    `SELECT id, activity_id, ipfs_cid, file_name, mime_type, file_size_bytes
     FROM evidence
     WHERE ipfs_cid = $1
     LIMIT 1`,
    [ipfsCid]
  );
  return result.rows[0] || null;
}

export async function createActivityWithEvidence({
  userId,
  title,
  category,
  description,
  activityDate,
  location,
  metadataHash,
  evidence,
}) {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const activityRes = await client.query(
      `INSERT INTO activities (
         user_id, title, category, description, activity_date, location, status, metadata_hash
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', $7)
       RETURNING id, user_id, title, category, description, TO_CHAR(activity_date, 'YYYY-MM-DD') AS activity_date, location, status, metadata_hash, created_at, updated_at`,
      [userId, title, category, description, activityDate, location, metadataHash]
    );
    const activity = activityRes.rows[0];

    const evidenceRes = await client.query(
      `INSERT INTO evidence (
         activity_id, ipfs_cid, local_path, file_name, mime_type, file_size_bytes, sha256_hash
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, activity_id, ipfs_cid, local_path, file_name, mime_type, file_size_bytes, sha256_hash, created_at`,
      [
        activity.id,
        evidence.ipfsCid || null,
        evidence.localPath || null,
        evidence.fileName,
        evidence.mimeType,
        evidence.fileSizeBytes,
        evidence.sha256Hash,
      ]
    );

    await client.query('COMMIT');
    return {
      activity,
      evidence: evidenceRes.rows[0],
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function findActivitiesByUserId(userId, statusFilter = null) {
  const params = [userId];
  let statusClause = '';

  if (statusFilter) {
    params.push(statusFilter);
    statusClause = `AND a.status = $${params.length}`;
  }

  const result = await query(
    `SELECT
       a.id,
       a.user_id,
       a.title,
       a.category,
       a.description,
       TO_CHAR(a.activity_date, 'YYYY-MM-DD') AS activity_date,
       a.location,
       a.status,
       a.metadata_hash,
       a.created_at,
       a.updated_at,
       e.id AS evidence_id,
       e.ipfs_cid,
       e.local_path,
       e.file_name,
       e.mime_type,
       e.file_size_bytes,
       e.sha256_hash,
       v.decision,
       v.rejection_reason,
       v.verified_at,
       c.certificate_code,
       c.onchain_certificate_id,
       bt.tx_hash,
       bt.block_number,
       bt.status AS tx_status,
       bt.network
     FROM activities a
     LEFT JOIN evidence e ON e.activity_id = a.id
     LEFT JOIN verifications v ON v.activity_id = a.id
     LEFT JOIN certificates c ON c.activity_id = a.id
     LEFT JOIN blockchain_transactions bt ON bt.activity_id = a.id
     WHERE a.user_id = $1 ${statusClause}
     ORDER BY a.created_at DESC`,
    params
  );

  return result.rows;
}

export async function findAllActivities({ status = null, category = null } = {}) {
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

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT
       a.id,
       a.user_id,
       u.full_name AS contributor_name,
       u.wallet_address,
       a.title,
       a.category,
       a.description,
       TO_CHAR(a.activity_date, 'YYYY-MM-DD') AS activity_date,
       a.location,
       a.status,
       a.metadata_hash,
       a.created_at,
       e.ipfs_cid,
       e.local_path,
       e.file_name,
       c.certificate_code
     FROM activities a
     JOIN users u ON u.id = a.user_id
     LEFT JOIN evidence e ON e.activity_id = a.id
     LEFT JOIN certificates c ON c.activity_id = a.id
     ${whereClause}
     ORDER BY a.created_at DESC`,
    params
  );

  return result.rows;
}
