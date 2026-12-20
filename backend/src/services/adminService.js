import { env } from '../config/env.js';
import AppError from '../utils/AppError.js';
import { formatActivityRow } from '../utils/activityFormatter.js';
import { findUserById } from '../models/userModel.js';
import {
  findActivitiesForAdmin,
  findActivityForApproval,
  findBlockchainTxByHash,
  finalizeBlockchainVerificationInDb,
  getAdminSubmissionStats,
  markBlockchainTxFailed,
  reviewActivityInDb,
  upsertPendingBlockchainTx,
} from '../models/adminModel.js';
import {
  findAllTransactions,
  findTransactionByHashDetailed,
} from '../models/transactionModel.js';
import {
  checkActivityEligibilityOnChain,
  computeActivityRef,
  resolveContractAddress,
  verifyActivityTransactionOnChain,
} from './blockchainService.js';
import { generateAndStoreCertificatePdf } from './certificateService.js';

export async function getAdminOverviewData(adminUser) {
  const stats = await getAdminSubmissionStats();
  return {
    admin: {
      id: adminUser.id,
      fullName: adminUser.fullName,
      email: adminUser.email,
      role: adminUser.role,
      walletAddress: adminUser.walletAddress,
    },
    stats: {
      totalSubmissions: stats.total_submissions,
      pendingCount: stats.pending_count,
      approvedPendingBlockchainCount: stats.approved_pending_blockchain_count,
      approvedCount: stats.approved_count,
      rejectedCount: stats.rejected_count,
    },
  };
}

export async function getAdminActivitiesList(filters) {
  const rows = await findActivitiesForAdmin(filters);
  return rows.map(formatActivityRow);
}

export async function getAdminActivityById(activityId) {
  const row = await findActivityForApproval(activityId);
  if (!row) {
    throw new AppError('Activity not found.', 404);
  }
  return formatActivityRow(row);
}

export async function getContributorActivityHistory(userId) {
  const user = await findUserById(userId);
  if (!user) {
    throw new AppError('Contributor account not found.', 404);
  }

  const rows = await findActivitiesForAdmin({ userId });
  return {
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      walletAddress: user.wallet_address,
      createdAt: user.created_at,
    },
    activities: rows.map(formatActivityRow),
  };
}

export async function approveActivityDatabaseOnly({ activityId, admin }) {
  const updatedRow = await reviewActivityInDb({
    activityId,
    adminId: admin.id,
    adminWalletAddress: admin.walletAddress || null,
    decision: 'APPROVED_PENDING_BLOCKCHAIN',
    rejectionReason: null,
  });

  return formatActivityRow(updatedRow);
}

export async function prepareBlockchainApproval(activityId) {
  const activity = await findActivityForApproval(activityId);
  if (!activity) {
    throw new AppError('Activity not found.', 404);
  }

  if (
    activity.status === 'VERIFIED_ON_BLOCKCHAIN' ||
    activity.status === 'APPROVED'
  ) {
    throw new AppError(
      'This activity is already verified on the blockchain.',
      409
    );
  }

  if (activity.status === 'REJECTED') {
    throw new AppError(
      'Rejected activities cannot be approved on the blockchain.',
      409
    );
  }

  if (!activity.wallet_address) {
    throw new AppError(
      'Contributor has not linked an Ethereum wallet address yet. Ask the contributor to link MetaMask on their dashboard first.',
      400
    );
  }

  if (!activity.ipfs_cid) {
    throw new AppError(
      'Activity photograph does not have an IPFS CID yet.',
      400
    );
  }

  const contractAddress = resolveContractAddress();
  if (!contractAddress) {
    throw new AppError(
      'CarbonQuest contract address is not configured in the backend (set CARBON_QUEST_CONTRACT_ADDRESS in backend/.env).',
      503
    );
  }

  if (!env.blockchainRpcUrl) {
    throw new AppError(
      'Ethereum RPC URL is not configured in the backend (set BLOCKCHAIN_RPC_URL in backend/.env).',
      503
    );
  }

  const activityRef = computeActivityRef(activity.id);
  const onChainCheck = await checkActivityEligibilityOnChain(activityRef);

  return {
    activityId: activity.id,
    userAddress: activity.wallet_address,
    ipfsCid: activity.ipfs_cid,
    category: activity.category,
    metadataHash: activity.metadata_hash,
    activityRef,
    contractAddress,
    contractOwner: onChainCheck.contractOwner,
    network: env.blockchainNetwork,
    chainId: env.blockchainChainId,
    pendingTxHash:
      activity.tx_status === 'PENDING' ? activity.tx_hash : null,
  };
}

export async function recordPendingBlockchainTx({ activityId, txHash }) {
  const existingTx = await findBlockchainTxByHash(txHash);
  if (existingTx && existingTx.activity_id !== activityId) {
    throw new AppError(
      'This transaction hash is already associated with another activity.',
      409
    );
  }

  const contractAddress = resolveContractAddress();
  if (!contractAddress) {
    throw new AppError(
      'CarbonQuest contract address is not configured in the backend.',
      503
    );
  }

  await upsertPendingBlockchainTx({
    activityId,
    txHash,
    network: env.blockchainNetwork,
    chainId: env.blockchainChainId,
    contractAddress,
  });

  return {
    activityId,
    txHash,
    chainId: env.blockchainChainId,
    status: 'PENDING',
  };
}

export async function confirmBlockchainApproval({
  activityId,
  txHash,
  admin,
}) {
  const activity = await findActivityForApproval(activityId);
  if (!activity) {
    throw new AppError('Activity not found.', 404);
  }

  const existingTx = await findBlockchainTxByHash(txHash);
  if (existingTx && existingTx.activity_id !== activityId) {
    throw new AppError(
      'Replay detected: this transaction hash belongs to another activity.',
      409
    );
  }

  if (
    activity.status === 'VERIFIED_ON_BLOCKCHAIN' ||
    activity.status === 'APPROVED'
  ) {
    if (
      activity.tx_hash &&
      activity.tx_hash.toLowerCase() === txHash.toLowerCase()
    ) {
      return {
        alreadyConfirmed: true,
        pending: false,
        activity: formatActivityRow(activity),
      };
    }
    throw new AppError(
      'Activity is already verified on the blockchain with another transaction.',
      409
    );
  }

  if (activity.status === 'REJECTED') {
    throw new AppError(
      'Rejected activities cannot be verified on the blockchain.',
      409
    );
  }

  if (!activity.wallet_address || !activity.ipfs_cid || !activity.metadata_hash) {
    throw new AppError(
      'Activity is missing required wallet address, IPFS CID, or metadata hash.',
      400
    );
  }

  const expectedActivityRef = computeActivityRef(activity.id);
  const contractAddress = resolveContractAddress();

  let verified;
  try {
    verified = await verifyActivityTransactionOnChain({
      txHash,
      expectedUserAddress: activity.wallet_address,
      expectedIpfsCid: activity.ipfs_cid,
      expectedCategory: activity.category,
      expectedMetadataHash: activity.metadata_hash,
      expectedActivityRef,
    });
  } catch (err) {
    if (err.isRevertedOnChain && contractAddress) {
      await markBlockchainTxFailed({
        activityId,
        txHash,
        network: env.blockchainNetwork,
        chainId: err.chainId || env.blockchainChainId,
        contractAddress,
        failureReason: err.message,
      });
    }
    throw err;
  }

  if (verified.txState === 'PENDING') {
    await upsertPendingBlockchainTx({
      activityId,
      txHash,
      network: env.blockchainNetwork,
      chainId: verified.chainId,
      contractAddress: verified.contractAddress,
    });
    return {
      alreadyConfirmed: false,
      pending: true,
      txHash,
      chainId: verified.chainId,
    };
  }

  const year = new Date(verified.verifiedAtUnix * 1000).getUTCFullYear();
  const certificateCode = `CQ-${year}-${String(verified.certificateId).padStart(4, '0')}`;

  const updatedRow = await finalizeBlockchainVerificationInDb({
    activityId,
    adminId: admin.id,
    adminWalletAddress: verified.fromAddress || admin.walletAddress || null,
    certificateCode,
    onchainCertificateId: verified.certificateId,
    ipfsCid: activity.ipfs_cid,
    metadataHash: activity.metadata_hash,
    txHash: verified.txHash,
    network: env.blockchainNetwork,
    chainId: verified.chainId,
    contractAddress: verified.contractAddress,
    blockNumber: verified.blockNumber,
    gasUsed: verified.gasUsed,
    verifiedAtUnix: verified.verifiedAtUnix,
  });

  await generateAndStoreCertificatePdf(certificateCode);

  const refreshed = await findActivityForApproval(activityId);
  return {
    alreadyConfirmed: false,
    pending: false,
    activity: formatActivityRow(refreshed || updatedRow),
  };
}

export async function getAdminTransactionsList(filters = {}) {
  return findAllTransactions(filters);
}

export async function independentlyVerifyStoredTransaction({ txHash, admin }) {
  const txRecord = await findTransactionByHashDetailed(txHash);
  if (!txRecord) {
    throw new AppError('Transaction record not found in PostgreSQL.', 404);
  }

  // Re-run full receipt + ActivityVerified verification against Ethereum RPC
  if (txRecord.status === 'CONFIRMED') {
    const activity = await findActivityForApproval(txRecord.activityId);
    const verified = await verifyActivityTransactionOnChain({
      txHash: txRecord.txHash,
      expectedUserAddress: activity.wallet_address,
      expectedIpfsCid: activity.ipfs_cid,
      expectedCategory: activity.category,
      expectedMetadataHash: activity.metadata_hash,
      expectedActivityRef: computeActivityRef(activity.id),
    });

    if (verified.txState !== 'CONFIRMED') {
      throw new AppError('On-chain receipt no longer matches CONFIRMED state.', 409);
    }

    return {
      alreadyConfirmed: true,
      pending: false,
      verifiedOnChain: true,
      transaction: txRecord,
    };
  }

  const outcome = await confirmBlockchainApproval({
    activityId: txRecord.activityId,
    txHash: txRecord.txHash,
    admin,
  });
  const refreshed = await findTransactionByHashDetailed(txRecord.txHash);
  return {
    ...outcome,
    verifiedOnChain: !outcome.pending,
    transaction: refreshed,
  };
}

export async function rejectActivityDatabaseOnly({
  activityId,
  admin,
  rejectionReason,
}) {
  const updatedRow = await reviewActivityInDb({
    activityId,
    adminId: admin.id,
    adminWalletAddress: admin.walletAddress || null,
    decision: 'REJECTED',
    rejectionReason: rejectionReason.trim(),
  });

  return formatActivityRow(updatedRow);
}
