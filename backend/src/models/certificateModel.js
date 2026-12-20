import { query } from '../config/db.js';

const CERTIFICATE_SELECT = `
  SELECT
    c.id,
    c.activity_id,
    c.user_id,
    c.certificate_code,
    c.onchain_certificate_id,
    c.ipfs_cid,
    c.metadata_hash,
    c.pdf_path,
    c.pdf_ipfs_cid,
    (c.pdf_data IS NOT NULL) AS has_persisted_pdf,
    c.issued_at,
    u.full_name AS user_name,
    u.email AS user_email,
    u.wallet_address AS user_wallet,
    a.title AS activity_title,
    a.category,
    a.description AS activity_description,
    TO_CHAR(a.activity_date, 'YYYY-MM-DD') AS activity_date,
    a.location,
    a.status AS activity_status,
    a.metadata_hash AS activity_metadata_hash,
    e.ipfs_cid AS evidence_ipfs_cid,
    e.sha256_hash AS evidence_sha256,
    v.decision AS verification_decision,
    v.admin_wallet_address,
    v.verified_at,
    admin_u.full_name AS verified_by_name,
    bt.tx_hash,
    bt.network,
    bt.chain_id,
    bt.contract_address,
    bt.block_number,
    bt.status AS tx_status
  FROM certificates c
  JOIN activities a ON a.id = c.activity_id
  JOIN users u ON u.id = c.user_id
  LEFT JOIN evidence e ON e.activity_id = a.id
  LEFT JOIN verifications v ON v.activity_id = a.id
  LEFT JOIN users admin_u ON admin_u.id = v.admin_id
  LEFT JOIN blockchain_transactions bt ON bt.certificate_id = c.id
`;

function formatCertificateRow(row) {
  return {
    id: row.id,
    activityId: row.activity_id,
    userId: row.user_id,
    certificateCode: row.certificate_code,
    onchainCertificateId: Number(row.onchain_certificate_id),
    ipfsCid: row.ipfs_cid,
    metadataHash: row.metadata_hash,
    pdfPath: row.pdf_path || null,
    pdfIpfsCid: row.pdf_ipfs_cid || null,
    hasPersistedPdf: Boolean(row.has_persisted_pdf),
    issuedAt: row.issued_at,
    userName: row.user_name,
    userEmail: row.user_email,
    userWallet: row.user_wallet,
    activityTitle: row.activity_title,
    category: row.category,
    activityDescription: row.activity_description || '',
    activityDate: String(row.activity_date).slice(0, 10),
    location: row.location,
    activityStatus: row.activity_status,
    activityMetadataHash: row.activity_metadata_hash || null,
    evidenceIpfsCid: row.evidence_ipfs_cid || null,
    evidenceSha256: row.evidence_sha256 || null,
    verificationDecision: row.verification_decision || null,
    adminWalletAddress: row.admin_wallet_address || null,
    verifiedByName: row.verified_by_name || 'Authorized Admin',
    verifiedAt: row.verified_at || row.issued_at,
    txHash: row.tx_hash || null,
    network: row.network || null,
    chainId: row.chain_id !== undefined && row.chain_id !== null ? Number(row.chain_id) : null,
    contractAddress: row.contract_address || null,
    blockNumber:
      row.block_number !== undefined && row.block_number !== null
        ? Number(row.block_number)
        : null,
    txStatus: row.tx_status || null,
  };
}

export async function findCertificateByCode(certificateCode) {
  const result = await query(
    `${CERTIFICATE_SELECT}
     WHERE UPPER(c.certificate_code) = UPPER($1)
     LIMIT 1`,
    [certificateCode.trim()]
  );
  return result.rows[0] ? formatCertificateRow(result.rows[0]) : null;
}

export async function findCertificateByOnchainId(onchainId) {
  const result = await query(
    `${CERTIFICATE_SELECT}
     WHERE c.onchain_certificate_id = $1
     LIMIT 1`,
    [Number(onchainId)]
  );
  return result.rows[0] ? formatCertificateRow(result.rows[0]) : null;
}

export async function findCertificatesByUserId(userId) {
  const result = await query(
    `${CERTIFICATE_SELECT}
     WHERE c.user_id = $1
       AND a.status IN ('VERIFIED_ON_BLOCKCHAIN', 'APPROVED')
       AND bt.status = 'CONFIRMED'
     ORDER BY c.issued_at DESC`,
    [userId]
  );
  return result.rows.map(formatCertificateRow);
}

export async function updateCertificatePdfPath(certificateId, pdfPath) {
  await query(
    `UPDATE certificates SET pdf_path = $1 WHERE id = $2`,
    [pdfPath, certificateId]
  );
}

export async function updateCertificatePdfStorage(
  certificateId,
  { pdfPath, pdfIpfsCid = null, pdfData = null }
) {
  await query(
    `UPDATE certificates
     SET pdf_path = $1,
         pdf_ipfs_cid = COALESCE($2, pdf_ipfs_cid),
         pdf_data = COALESCE($3, pdf_data)
     WHERE id = $4`,
    [pdfPath, pdfIpfsCid, pdfData, certificateId]
  );
}

export async function findCertificatePdfByCode(certificateCode) {
  const result = await query(
    `SELECT id, certificate_code, pdf_path, pdf_ipfs_cid, pdf_data
     FROM certificates
     WHERE UPPER(certificate_code) = UPPER($1)
     LIMIT 1`,
    [certificateCode.trim()]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    certificateCode: row.certificate_code,
    pdfPath: row.pdf_path || null,
    pdfIpfsCid: row.pdf_ipfs_cid || null,
    pdfData: row.pdf_data || null,
  };
}
