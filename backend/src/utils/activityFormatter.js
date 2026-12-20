import path from 'path';

export function formatActivityRow(row) {
  const storedFile = row.local_path ? path.basename(row.local_path) : null;
  const photoUrl = row.ipfs_cid
    ? `/api/activities/evidence/${row.ipfs_cid}`
    : storedFile
      ? `/uploads/${storedFile}`
      : null;

  return {
    id: row.id,
    userId: row.user_id,
    contributorName: row.contributor_name || undefined,
    contributorEmail: row.contributor_email || undefined,
    walletAddress: row.wallet_address || undefined,
    title: row.title,
    category: row.category,
    description: row.description,
    activityDate: String(row.activity_date).slice(0, 10),
    location: row.location,
    status: row.status,
    metadataHash: row.metadata_hash,
    ipfsCid: row.ipfs_cid || null,
    photoUrl,
    fileName: row.file_name || null,
    mimeType: row.mime_type || undefined,
    fileSizeBytes: row.file_size_bytes || undefined,
    decision: row.decision || null,
    rejectionReason: row.rejection_reason || null,
    verifiedAt: row.verified_at || null,
    reviewedByName: row.reviewed_by_name || null,
    certificateCode: row.certificate_code || null,
    onchainCertificateId:
      row.onchain_certificate_id !== undefined && row.onchain_certificate_id !== null
        ? Number(row.onchain_certificate_id)
        : null,
    txHash: row.tx_hash || null,
    blockNumber:
      row.block_number !== undefined && row.block_number !== null
        ? Number(row.block_number)
        : null,
    chainId:
      row.chain_id !== undefined && row.chain_id !== null
        ? Number(row.chain_id)
        : null,
    txStatus: row.tx_status || null,
    txFailureReason: row.tx_failure_reason || null,
    txVerifiedAt: row.tx_verified_at || null,
    network: row.network || null,
    createdAt: row.created_at,
  };
}
