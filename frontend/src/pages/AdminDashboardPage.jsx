import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import WalletPanel from '../components/WalletPanel';
import {
  confirmAdminBlockchain,
  downloadCertificatePdf,
  fetchAdminActivities,
  fetchAdminActivityDetails,
  fetchAdminOverview,
  fetchAdminTransactions,
  fetchAdminUserHistory,
  getStoredAuth,
  prepareAdminApproval,
  recordAdminTxPending,
  rejectAdminActivity,
  resolvePhotoUrl,
  verifyAdminTransaction,
} from '../services/api';
import {
  getConfiguredAdminAddress,
  getConfiguredContractAddress,
  isAuthorizedAdminWallet,
  isSepoliaChain,
  sendAdminVerificationTx,
  verifyAdminApprovalPrerequisites,
} from '../services/walletService';
import { ACTIVITY_CATEGORIES, shortenAddress } from '../utils/constants';

const STATUS_TABS = [
  'ALL',
  'PENDING',
  'APPROVED_PENDING_BLOCKCHAIN',
  'VERIFIED_ON_BLOCKCHAIN',
  'REJECTED',
];

export default function AdminDashboardPage() {
  const auth = getStoredAuth();
  const isAuthorizedAdmin = Boolean(auth?.token && auth?.user?.role === 'ADMIN');

  const [stats, setStats] = useState({
    totalSubmissions: 0,
    pendingCount: 0,
    approvedPendingBlockchainCount: 0,
    approvedCount: 0,
    rejectedCount: 0,
  });
  const [activities, setActivities] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [loading, setLoading] = useState(isAuthorizedAdmin);
  const [error, setError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [blockchainProgress, setBlockchainProgress] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const [rejectingId, setRejectingId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const [inspectedActivity, setInspectedActivity] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState('');
  const [photoLoadError, setPhotoLoadError] = useState(false);
  const [userHistory, setUserHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [verifyingTxHash, setVerifyingTxHash] = useState(null);
  const [connectedWallet, setConnectedWallet] = useState(null);

  const expectedAdminWallet = auth?.user?.walletAddress || getConfiguredAdminAddress();
  const canExecuteBlockchainApproval = Boolean(
    connectedWallet?.address &&
      isSepoliaChain(connectedWallet.chainId) &&
      connectedWallet.networkVerified &&
      isAuthorizedAdminWallet(connectedWallet.address, expectedAdminWallet) &&
      BigInt(connectedWallet.balanceWei || '0') > 0n
  );

  const loadDashboardData = useCallback(async () => {
    if (!isAuthorizedAdmin) return;
    setLoading(true);
    setError('');

    try {
      const [overviewData, listData, txList] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminActivities({
          status: statusFilter,
          category: categoryFilter,
          search: appliedSearch,
        }),
        fetchAdminTransactions(),
      ]);
      setStats(overviewData.stats);
      setActivities(listData);
      setTransactions(txList);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [isAuthorizedAdmin, statusFilter, categoryFilter, appliedSearch]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const handleResetFilters = () => {
    setStatusFilter('ALL');
    setCategoryFilter('ALL');
    setSearchInput('');
    setAppliedSearch('');
  };

  const handleOpenDetails = async (item) => {
    setDetailsOpen(true);
    setDetailsLoading(true);
    setDetailsError('');
    setPhotoLoadError(false);
    setInspectedActivity(item);

    try {
      const freshDetails = await fetchAdminActivityDetails(item.id);
      setInspectedActivity(freshDetails);
    } catch (err) {
      setDetailsError(err.message || 'Failed to load full activity details.');
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleCloseDetails = () => {
    setDetailsOpen(false);
    setDetailsLoading(false);
    setDetailsError('');
    setPhotoLoadError(false);
    setInspectedActivity(null);
  };

  const handleApproveOnBlockchain = async (item) => {
    const activityId = item.id;
    const isPendingTxResume =
      item.status === 'APPROVED_PENDING_BLOCKCHAIN' &&
      Boolean(item.txHash) &&
      item.txStatus === 'PENDING';

    setBusyId(activityId);
    setError('');
    setActionNotice('');
    setBlockchainProgress({
      state: 'validating',
      message: 'Checking Admin MetaMask wallet, Sepolia network, and activity eligibility...',
    });

    try {
      if (!isAuthorizedAdmin) {
        throw new Error('Only authorized ADMIN accounts can approve activities.');
      }

      if (!isPendingTxResume) {
        await verifyAdminApprovalPrerequisites({
          wallet: connectedWallet,
          expectedAdminAddress: expectedAdminWallet,
          contractAddress: getConfiguredContractAddress(),
        });
      }

      // 1. Validate activity & fetch contract params from backend
      const prep = await prepareAdminApproval(activityId);

      let txHashToVerify = prep.pendingTxHash;

      // 2. If no pending tx exists yet, ask Admin MetaMask to execute recordVerifiedActivity()
      if (!txHashToVerify) {
        const txResult = await sendAdminVerificationTx({
          contractAddress: prep.contractAddress || getConfiguredContractAddress(),
          expectedAdminAddress: expectedAdminWallet,
          userAddress: prep.userAddress,
          ipfsCid: prep.ipfsCid,
          category: prep.category,
          metadataHash: prep.metadataHash,
          activityRef: prep.activityRef,
          onTxBroadcast: async (broadcastHash) => {
            await recordAdminTxPending(activityId, broadcastHash);
          },
          onStatus: (statusObj) => {
            setBlockchainProgress(statusObj);
          },
        });
        txHashToVerify = txResult.txHash;
      } else {
        setBlockchainProgress({
          state: 'pending_confirmation',
          message: 'Found existing pending transaction. Verifying receipt & event on-chain...',
          txHash: txHashToVerify,
        });
      }

      // 3. Backend verifies transaction receipt + ActivityVerified event + stores certificate
      setBlockchainProgress({
        state: 'verifying_event',
        message: 'Verifying ActivityVerified event and saving certificate in PostgreSQL...',
        txHash: txHashToVerify,
      });

      const confirmed = await confirmAdminBlockchain(activityId, txHashToVerify);
      const updated = confirmed.activity;

      setRejectingId(null);
      setRejectReason('');
      setBlockchainProgress({
        state: 'confirmed',
        message: `Verified on-chain! Certificate ${updated.certificateCode} issued at block #${updated.blockNumber}.`,
        txHash: updated.txHash,
      });
      setActionNotice(
        `Activity "${updated.title}" is now VERIFIED_ON_BLOCKCHAIN (Certificate ${updated.certificateCode}).`
      );
      if (inspectedActivity?.id === activityId) {
        setInspectedActivity(updated);
      }
      await loadDashboardData();
    } catch (err) {
      if (err.txHash) {
        await confirmAdminBlockchain(activityId, err.txHash).catch(() => {});
      }
      setError(err.message);
      setBlockchainProgress((prev) =>
        prev?.state === 'rejected'
          ? prev
          : { state: 'failed', message: err.message, txHash: err.txHash || prev?.txHash }
      );
      await loadDashboardData();
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (activityId) => {
    const trimmed = rejectReason.trim();
    if (trimmed.length < 5) {
      setError('Rejection reason must be at least 5 characters.');
      return;
    }

    setBusyId(activityId);
    setError('');
    setActionNotice('');
    setBlockchainProgress(null);
    try {
      const res = await rejectAdminActivity(activityId, trimmed);
      setRejectingId(null);
      setRejectReason('');
      setActionNotice(
        `Rejected "${res.activity.title}" in PostgreSQL. Smart contract was not called and no certificate was issued.`
      );
      if (inspectedActivity?.id === activityId) {
        setInspectedActivity(res.activity);
      }
      await loadDashboardData();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleViewUserHistory = async (userId) => {
    setHistoryLoading(true);
    setError('');
    try {
      const data = await fetchAdminUserHistory(userId);
      setUserHistory(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleRecheckTransaction = async (txHash) => {
    setVerifyingTxHash(txHash);
    setError('');
    setActionNotice('');
    try {
      const res = await verifyAdminTransaction(txHash);
      setActionNotice(res.message);
      await loadDashboardData();
    } catch (err) {
      setError(err.message);
      await loadDashboardData();
    } finally {
      setVerifyingTxHash(null);
    }
  };

  if (!auth?.token) {
    return (
      <AppLayout showSidebar role="ADMIN">
        <div className="card">
          <h1 className="page-title" style={{ marginBottom: '0.5rem' }}>
            Admin Authentication Required
          </h1>
          <p className="page-subtitle" style={{ marginBottom: '1rem' }}>
            Sign in with an authorized ADMIN account to review activity submissions.
          </p>
          <Link to="/login" className="btn btn-primary">
            Sign In as Admin
          </Link>
        </div>
      </AppLayout>
    );
  }

  if (!isAuthorizedAdmin) {
    return (
      <AppLayout showSidebar role="USER">
        <div className="card">
          <h1 className="page-title" style={{ marginBottom: '0.5rem' }}>
            Admin Access Restricted (403)
          </h1>
          <p className="page-subtitle" style={{ marginBottom: '1rem' }}>
            You are signed in as <strong>{auth.user.email}</strong> (role:{' '}
            <strong>{auth.user.role}</strong>). Only ADMIN accounts can review or approve activities.
          </p>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link to="/dashboard" className="btn btn-secondary">
              Back to User Dashboard
            </Link>
            <Link to="/login" className="btn btn-primary">
              Switch Account
            </Link>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout showSidebar role="ADMIN">
      <div className="page-header">
        <div>
          <h1 className="page-title">Admin Verification Dashboard</h1>
          <p className="page-subtitle">
            Signed in as {auth.user.fullName} ({auth.user.email}) &bull; Admin Wallet:{' '}
            <span className="mono">
              {auth.user.walletAddress ? shortenAddress(auth.user.walletAddress) : 'Not set'}
            </span>
          </p>
        </div>
        <span className="badge badge-approved">Blockchain Approval Enabled</span>
      </div>

      <div className="grid-4" style={{ marginBottom: '1.5rem' }}>
        <StatCard
          label="Total Submissions"
          value={stats.totalSubmissions}
          hint="All activities in PostgreSQL"
        />
        <StatCard
          label="Pending Review"
          value={stats.pendingCount}
          hint={`${stats.approvedPendingBlockchainCount} tx pending`}
        />
        <StatCard
          label="Verified On-Chain"
          value={stats.approvedCount}
          hint="Confirmed + certificates issued"
        />
        <StatCard
          label="Rejected Submissions"
          value={stats.rejectedCount}
          hint="Stored off-chain only"
        />
      </div>

      {error && (
        <div className="alert alert-warning" style={{ marginBottom: '1rem' }}>
          {error}
        </div>
      )}

      {actionNotice && (
        <div className="alert alert-success" style={{ marginBottom: '1rem' }}>
          {actionNotice}
        </div>
      )}

      {blockchainProgress && (
        <div
          className={`alert ${
            blockchainProgress.state === 'confirmed'
              ? 'alert-success'
              : blockchainProgress.state === 'rejected' || blockchainProgress.state === 'failed'
                ? 'alert-warning'
                : 'alert-info'
          }`}
          style={{ marginBottom: '1rem' }}
        >
          <div>
            <strong>Blockchain Workflow ({blockchainProgress.state}):</strong>{' '}
            {blockchainProgress.message}
          </div>
          {blockchainProgress.txHash && (
            <div className="mono mono-break" style={{ marginTop: '0.25rem', fontSize: '0.82rem' }}>
              Tx Hash: {blockchainProgress.txHash}
            </div>
          )}
        </div>
      )}

      <WalletPanel
        mode="admin"
        expectedAdminAddress={expectedAdminWallet}
        onWalletChange={setConnectedWallet}
      />

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <h2 className="card-title">Search &amp; Filters</h2>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleResetFilters}
          >
            Reset Filters
          </button>
        </div>

        <form
          onSubmit={handleSearchSubmit}
          style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}
        >
          <input
            type="text"
            className="form-input"
            style={{ flex: '1 1 260px' }}
            placeholder="Search by title, location, contributor name, email, or ID..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <select
            className="form-select"
            style={{ flex: '0 1 220px' }}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="ALL">All Categories</option>
            {ACTIVITY_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-primary">
            Search
          </button>
        </form>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          {STATUS_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              className={`btn btn-sm ${statusFilter === tab ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setStatusFilter(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header">
          <h2 className="card-title">
            Submitted Activities Queue ({activities.length})
          </h2>
        </div>

        {(blockchainProgress || error || actionNotice) && (
          <div style={{ marginBottom: '1rem', display: 'grid', gap: '0.5rem' }}>
            {error && <div className="alert alert-warning">{error}</div>}
            {actionNotice && <div className="alert alert-success">{actionNotice}</div>}
            {blockchainProgress && (
              <div
                className={`alert ${
                  blockchainProgress.state === 'confirmed'
                    ? 'alert-success'
                    : blockchainProgress.state === 'rejected' ||
                        blockchainProgress.state === 'failed'
                      ? 'alert-warning'
                      : 'alert-info'
                }`}
              >
                <strong>Blockchain Status ({blockchainProgress.state}):</strong>{' '}
                {blockchainProgress.message}
              </div>
            )}
          </div>
        )}

        {loading ? (
          <div>Loading submissions from PostgreSQL...</div>
        ) : activities.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--cq-text-muted)' }}>
            No activity submissions match the current filters.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>IPFS Photo</th>
                  <th>Activity Details</th>
                  <th>Contributor</th>
                  <th>IPFS CID</th>
                  <th>Status</th>
                  <th>Review Actions</th>
                </tr>
              </thead>
              <tbody>
                {activities.map((item) => {
                  const canApprove =
                    item.status === 'PENDING' ||
                    item.status === 'APPROVED_PENDING_BLOCKCHAIN';
                  const hasPendingTx =
                    item.status === 'APPROVED_PENDING_BLOCKCHAIN' &&
                    Boolean(item.txHash) &&
                    item.txStatus === 'PENDING';

                  return (
                    <tr key={item.id}>
                      <td style={{ width: '110px' }}>
                        {item.photoUrl ? (
                          <img
                            src={resolvePhotoUrl(item.photoUrl)}
                            alt={item.title}
                            style={{
                              width: '96px',
                              height: '62px',
                              objectFit: 'cover',
                              borderRadius: '6px',
                              border: '1px solid var(--cq-border)',
                            }}
                          />
                        ) : (
                          <span style={{ fontSize: '0.8rem', color: 'var(--cq-text-light)' }}>
                            No image
                          </span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--cq-green-950)' }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--cq-text-muted)' }}>
                          {item.category} &bull; <span className="nowrap">{item.activityDate}</span> &bull; {item.location}
                        </div>
                        {item.certificateCode && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--cq-green-800)', marginTop: '0.25rem' }}>
                            Cert: <span className="mono">{item.certificateCode}</span> (Block #{item.blockNumber})
                          </div>
                        )}
                        {item.rejectionReason && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--cq-danger-text)', marginTop: '0.25rem' }}>
                            Reason: {item.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.contributorName}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--cq-text-light)' }}>
                          {item.contributorEmail}
                        </div>
                        <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--cq-green-800)' }}>
                          {item.walletAddress ? shortenAddress(item.walletAddress) : 'No wallet linked'}
                        </div>
                        <div style={{ marginTop: '0.35rem' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleViewUserHistory(item.userId)}
                          >
                            User History
                          </button>
                        </div>
                      </td>
                      <td className="mono nowrap" style={{ fontSize: '0.78rem' }}>
                        {item.ipfsCid ? `${item.ipfsCid.slice(0, 16)}...` : 'N/A'}
                      </td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td style={{ minWidth: '230px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleOpenDetails(item)}
                            >
                              Details
                            </button>
                            {canApprove && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={busyId === item.id}
                                title={
                                  hasPendingTx
                                    ? 'Verify pending transaction receipt on-chain'
                                    : canExecuteBlockchainApproval
                                      ? 'Approve & record on CarbonQuest contract'
                                      : 'Click to run Sepolia & Admin wallet approval checks'
                                }
                                onClick={() => handleApproveOnBlockchain(item)}
                              >
                                {busyId === item.id
                                  ? 'Processing...'
                                  : hasPendingTx
                                    ? 'Verify Pending Tx'
                                    : 'Approve On-Chain'}
                              </button>
                            )}
                            {item.status === 'PENDING' && (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                disabled={busyId === item.id}
                                onClick={() => {
                                  setRejectingId(item.id);
                                  setRejectReason('');
                                }}
                              >
                                Reject
                              </button>
                            )}
                          </div>

                          {rejectingId === item.id && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                              <input
                                type="text"
                                className="form-input"
                                style={{ padding: '0.4rem 0.6rem', fontSize: '0.82rem', minWidth: '190px' }}
                                placeholder="Enter rejection reason (min 5 chars)"
                                value={rejectReason}
                                onChange={(e) => setRejectReason(e.target.value)}
                              />
                              <div style={{ display: 'flex', gap: '0.35rem' }}>
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  disabled={busyId === item.id}
                                  onClick={() => handleConfirmReject(item.id)}
                                >
                                  Confirm Reject
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setRejectingId(null);
                                    setRejectReason('');
                                  }}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detailsOpen && (
        <div
          className="cq-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="activity-details-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleCloseDetails();
          }}
        >
          <div className="cq-modal-card">
            <div className="card-header">
              <div>
                <h2 id="activity-details-modal-title" className="card-title">
                  Activity Details &amp; IPFS Photograph Preview
                </h2>
                {inspectedActivity?.id && (
                  <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--cq-text-light)' }}>
                    Activity ID: {inspectedActivity.id}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleCloseDetails}
              >
                Close Details
              </button>
            </div>

            {detailsLoading && (
              <div className="alert alert-info" style={{ marginBottom: '1rem' }}>
                Loading full activity record and IPFS photograph details...
              </div>
            )}

            {detailsError && (
              <div className="alert alert-warning" style={{ marginBottom: '1rem' }}>
                {detailsError}
              </div>
            )}

            {inspectedActivity && (
              <div className="grid-2" style={{ alignItems: 'start' }}>
                <div>
                  {(inspectedActivity.photoUrl || inspectedActivity.ipfsCid) && !photoLoadError ? (
                    <img
                      src={resolvePhotoUrl(
                        inspectedActivity.photoUrl ||
                          `/api/activities/evidence/${inspectedActivity.ipfsCid}`
                      )}
                      alt={inspectedActivity.title}
                      onError={() => setPhotoLoadError(true)}
                      style={{
                        width: '100%',
                        maxHeight: '340px',
                        objectFit: 'cover',
                        borderRadius: 'var(--cq-radius-sm)',
                        border: '1px solid var(--cq-border)',
                      }}
                    />
                  ) : (
                    <div className="alert alert-warning">
                      {photoLoadError
                        ? 'Unable to load uploaded photograph from IPFS/backend proxy. Confirm Kubo daemon is running.'
                        : 'No photograph URL or IPFS CID is attached to this submission.'}
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gap: '0.55rem', fontSize: '0.9rem' }}>
                  <div>
                    <strong>Status:</strong>{' '}
                    <StatusBadge status={inspectedActivity.status} />
                  </div>
                  <h3 style={{ margin: '0.2rem 0 0', color: 'var(--cq-green-950)' }}>
                    {inspectedActivity.title}
                  </h3>
                  <p style={{ margin: 0, color: 'var(--cq-text-muted)' }}>
                    {inspectedActivity.description || 'No description provided.'}
                  </p>
                  <div>
                    <strong>Category:</strong> {inspectedActivity.category}
                  </div>
                  <div>
                    <strong>Activity Date:</strong>{' '}
                    <span className="nowrap">{inspectedActivity.activityDate}</span>
                  </div>
                  <div>
                    <strong>Location:</strong> {inspectedActivity.location}
                  </div>
                  <div>
                    <strong>Contributor Name:</strong>{' '}
                    {inspectedActivity.contributorName || 'Unknown'}
                  </div>
                  <div>
                    <strong>Contributor Email:</strong>{' '}
                    {inspectedActivity.contributorEmail || 'Not available'}
                  </div>
                  <div>
                    <strong>Contributor Wallet:</strong>{' '}
                    <span className="mono mono-break">
                      {inspectedActivity.walletAddress || 'Not linked'}
                    </span>
                  </div>
                  <div>
                    <strong>IPFS CID:</strong>{' '}
                    <span className="mono mono-break">
                      {inspectedActivity.ipfsCid || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <strong>Metadata Hash:</strong>{' '}
                    <span className="mono mono-break">
                      {inspectedActivity.metadataHash || 'N/A'}
                    </span>
                  </div>
                  {inspectedActivity.txHash && (
                    <div>
                      <strong>Blockchain Tx Hash:</strong>{' '}
                      <span className="mono mono-break">{inspectedActivity.txHash}</span>
                    </div>
                  )}
                  {inspectedActivity.certificateCode && (
                    <div>
                      <strong>Certificate:</strong>{' '}
                      <span className="mono">
                        {inspectedActivity.certificateCode} (#{inspectedActivity.onchainCertificateId})
                      </span>
                    </div>
                  )}
                  {inspectedActivity.rejectionReason && (
                    <div className="alert alert-warning">
                      <strong>Rejection Reason:</strong> {inspectedActivity.rejectionReason}
                    </div>
                  )}

                  {(inspectedActivity.status === 'PENDING' ||
                    inspectedActivity.status === 'APPROVED_PENDING_BLOCKCHAIN') && (
                    <div style={{ display: 'grid', gap: '0.5rem', marginTop: '0.5rem' }}>
                      {blockchainProgress && (
                        <div
                          className={`alert ${
                            blockchainProgress.state === 'confirmed'
                              ? 'alert-success'
                              : blockchainProgress.state === 'rejected' ||
                                  blockchainProgress.state === 'failed'
                                ? 'alert-warning'
                                : 'alert-info'
                          }`}
                        >
                          <strong>Blockchain Status ({blockchainProgress.state}):</strong>{' '}
                          {blockchainProgress.message}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busyId === inspectedActivity.id}
                          onClick={() => handleApproveOnBlockchain(inspectedActivity)}
                        >
                          {busyId === inspectedActivity.id
                            ? 'Processing...'
                            : inspectedActivity.status === 'APPROVED_PENDING_BLOCKCHAIN' &&
                                inspectedActivity.txHash &&
                                inspectedActivity.txStatus === 'PENDING'
                              ? 'Verify Pending Tx'
                              : 'Approve On-Chain'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={handleCloseDetails}
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {(historyLoading || userHistory) && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              {userHistory
                ? `Contributor History: ${userHistory.user.fullName} (${userHistory.activities.length})`
                : 'Loading Contributor History...'}
            </h2>
            {userHistory && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setUserHistory(null)}
              >
                Close History
              </button>
            )}
          </div>

          {historyLoading ? (
            <div>Fetching user activity history...</div>
          ) : (
            <>
              <div style={{ fontSize: '0.88rem', color: 'var(--cq-text-muted)', marginBottom: '0.9rem' }}>
                <strong>Email:</strong> {userHistory.user.email} &bull;{' '}
                <strong>Wallet:</strong>{' '}
                <span className="mono">
                  {userHistory.user.walletAddress || 'Not linked'}
                </span>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Date</th>
                      <th>Location</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {userHistory.activities.map((hist) => (
                      <tr key={hist.id}>
                        <td>{hist.title}</td>
                        <td>{hist.category}</td>
                        <td className="nowrap">{hist.activityDate}</td>
                        <td>{hist.location}</td>
                        <td>
                          <StatusBadge status={hist.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      <div className="card" style={{ marginTop: '1.5rem' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">
              Blockchain Transaction History ({transactions.length})
            </h2>
            <p className="page-subtitle">
              PostgreSQL audit log linked to Ethereum receipts and CarbonQuest contract events.
            </p>
          </div>
        </div>

        {transactions.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--cq-text-muted)' }}>
            No blockchain transactions recorded yet. Approved activities appear here once submitted on-chain.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Activity &amp; Cert</th>
                  <th>Transaction Hash</th>
                  <th>Chain / Block</th>
                  <th>Contract</th>
                  <th>Status</th>
                  <th>Verified At</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{tx.activityTitle}</div>
                      <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--cq-green-800)' }}>
                        {tx.certificateCode
                          ? `${tx.certificateCode} (#${tx.onchainCertificateId})`
                          : 'No cert yet'}
                      </div>
                    </td>
                    <td className="mono nowrap" style={{ fontSize: '0.78rem' }}>
                      {tx.chainId === 11155111 ? (
                        <a
                          href={`https://sepolia.etherscan.io/tx/${tx.txHash}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: 'var(--cq-green-700)', textDecoration: 'underline' }}
                        >
                          {tx.txHash.slice(0, 18)}...
                        </a>
                      ) : (
                        `${tx.txHash.slice(0, 18)}...`
                      )}
                    </td>
                    <td className="mono nowrap" style={{ fontSize: '0.78rem' }}>
                      <div>Chain {tx.chainId}</div>
                      <div>{tx.blockNumber !== null ? `Block #${tx.blockNumber}` : 'Unmined'}</div>
                    </td>
                    <td className="mono nowrap" style={{ fontSize: '0.78rem' }}>
                      {shortenAddress(tx.contractAddress)}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          tx.status === 'CONFIRMED'
                            ? 'badge-approved'
                            : tx.status === 'PENDING'
                              ? 'badge-pending'
                              : 'badge-rejected'
                        }`}
                      >
                        {tx.status}
                      </span>
                      {tx.failureReason && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--cq-danger-text)', marginTop: '0.2rem' }}>
                          {tx.failureReason}
                        </div>
                      )}
                    </td>
                    <td className="nowrap" style={{ fontSize: '0.8rem' }}>
                      {tx.verifiedAt ? new Date(tx.verifiedAt).toLocaleString() : 'Pending'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={verifyingTxHash === tx.txHash}
                          onClick={() => handleRecheckTransaction(tx.txHash)}
                        >
                          {verifyingTxHash === tx.txHash ? 'Checking...' : 'Re-verify Receipt'}
                        </button>
                        {tx.certificateCode && tx.status === 'CONFIRMED' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => downloadCertificatePdf(tx.certificateCode)}
                          >
                            Download PDF
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
