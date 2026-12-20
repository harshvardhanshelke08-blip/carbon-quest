import {
  getBlockchainStatus,
} from '../services/blockchainService.js';
import {
  approveActivityDatabaseOnly,
  confirmBlockchainApproval,
  getAdminActivitiesList,
  getAdminActivityById,
  getAdminOverviewData,
  getAdminTransactionsList,
  getContributorActivityHistory,
  independentlyVerifyStoredTransaction,
  prepareBlockchainApproval,
  recordPendingBlockchainTx,
  rejectActivityDatabaseOnly,
} from '../services/adminService.js';

export async function getAdminBlockchainStatus(req, res, next) {
  try {
    const status = await getBlockchainStatus(req.user.walletAddress);
    res.status(200).json({
      success: true,
      data: status,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAdminOverview(req, res, next) {
  try {
    const data = await getAdminOverviewData(req.user);
    res.status(200).json({
      success: true,
      message: 'Authorized admin access confirmed',
      data: {
        ...data,
        adminId: req.user.id,
        email: req.user.email,
        role: req.user.role,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listAdminActivities(req, res, next) {
  try {
    const status = req.query.status ? String(req.query.status).toUpperCase() : null;
    const category = req.query.category ? String(req.query.category).trim() : null;
    const search = req.query.search ? String(req.query.search).trim() : null;

    const activities = await getAdminActivitiesList({
      status,
      category,
      search,
    });

    res.status(200).json({
      success: true,
      data: {
        count: activities.length,
        activities,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getAdminActivityDetails(req, res, next) {
  try {
    const activity = await getAdminActivityById(req.params.activityId);
    res.status(200).json({
      success: true,
      data: { activity },
    });
  } catch (err) {
    next(err);
  }
}

export async function getUserActivityHistory(req, res, next) {
  try {
    const data = await getContributorActivityHistory(req.params.userId);
    res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function approveActivity(req, res, next) {
  try {
    const activity = await approveActivityDatabaseOnly({
      activityId: req.params.activityId,
      admin: req.user,
    });

    res.status(200).json({
      success: true,
      message:
        'Activity marked APPROVED_PENDING_BLOCKCHAIN in database (awaiting blockchain confirmation).',
      data: { activity },
    });
  } catch (err) {
    next(err);
  }
}

export async function prepareApproval(req, res, next) {
  try {
    const payload = await prepareBlockchainApproval(req.params.activityId);
    res.status(200).json({
      success: true,
      message: 'Activity validated and ready for MetaMask contract execution.',
      data: payload,
    });
  } catch (err) {
    next(err);
  }
}

export async function markTxPending(req, res, next) {
  try {
    const data = await recordPendingBlockchainTx({
      activityId: req.params.activityId,
      txHash: req.body.txHash,
    });
    res.status(200).json({
      success: true,
      message: 'Pending blockchain transaction recorded.',
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function confirmBlockchain(req, res, next) {
  try {
    const result = await confirmBlockchainApproval({
      activityId: req.params.activityId,
      txHash: req.body.txHash,
      admin: req.user,
    });

    if (result.pending) {
      return res.status(202).json({
        success: true,
        message: 'Transaction is still pending confirmation on-chain.',
        data: result,
      });
    }

    return res.status(200).json({
      success: true,
      message: result.alreadyConfirmed
        ? 'Transaction was already confirmed on-chain.'
        : 'Blockchain transaction & ActivityVerified event verified. Activity marked VERIFIED_ON_BLOCKCHAIN and certificate issued.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function listTransactions(req, res, next) {
  try {
    const status = req.query.status ? String(req.query.status).toUpperCase() : null;
    const search = req.query.search ? String(req.query.search).trim() : null;
    const transactions = await getAdminTransactionsList({ status, search });

    res.status(200).json({
      success: true,
      data: {
        count: transactions.length,
        transactions,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyStoredTransaction(req, res, next) {
  try {
    const result = await independentlyVerifyStoredTransaction({
      txHash: req.params.txHash,
      admin: req.user,
    });

    if (result.pending) {
      return res.status(202).json({
        success: true,
        message: 'Transaction is still pending on Ethereum.',
        data: result,
      });
    }

    return res.status(200).json({
      success: true,
      message: result.alreadyConfirmed
        ? 'Independent RPC check passed: transaction and ActivityVerified event match PostgreSQL.'
        : 'Pending transaction confirmed on-chain and PostgreSQL updated.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function rejectActivity(req, res, next) {
  try {
    const activity = await rejectActivityDatabaseOnly({
      activityId: req.params.activityId,
      admin: req.user,
      rejectionReason: req.body.rejectionReason,
    });

    res.status(200).json({
      success: true,
      message: 'Activity rejected and stored in PostgreSQL.',
      data: { activity },
    });
  } catch (err) {
    next(err);
  }
}
