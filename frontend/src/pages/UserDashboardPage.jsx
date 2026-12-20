import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import WalletPanel from '../components/WalletPanel';
import {
  fetchMyActivities,
  getStoredAuth,
  linkAccountWallet,
} from '../services/api';
import { shortenAddress } from '../utils/constants';

export default function UserDashboardPage() {
  const auth = getStoredAuth();
  const [user, setUser] = useState(auth?.user || null);
  const [connectedWallet, setConnectedWallet] = useState(null);
  const [linkingWallet, setLinkingWallet] = useState(false);
  const [walletNotice, setWalletNotice] = useState('');

  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(Boolean(auth?.token));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!auth?.token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    fetchMyActivities()
      .then((list) => {
        if (!cancelled) setActivities(list);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [auth?.token]);

  const approvedCount = activities.filter(
    (a) => a.status === 'VERIFIED_ON_BLOCKCHAIN' || a.status === 'APPROVED'
  ).length;
  const pendingCount = activities.filter(
    (a) => a.status === 'PENDING' || a.status === 'APPROVED_PENDING_BLOCKCHAIN'
  ).length;

  const handleSaveWallet = async () => {
    if (!connectedWallet?.address) return;
    setLinkingWallet(true);
    setWalletNotice('');
    setError('');
    try {
      const updatedUser = await linkAccountWallet(connectedWallet.address);
      setUser(updatedUser);
      setWalletNotice(`Linked wallet ${shortenAddress(updatedUser.walletAddress)} to your profile.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLinkingWallet(false);
    }
  };

  const canSaveWallet = Boolean(
    connectedWallet?.address &&
      (!user?.walletAddress ||
        user.walletAddress.toLowerCase() !== connectedWallet.address.toLowerCase())
  );

  return (
    <AppLayout showSidebar role="USER">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {user ? `Welcome back, ${user.fullName}` : 'Contributor Dashboard'}
          </h1>
          <p className="page-subtitle">
            Track your green activity submissions, wallet link, and verification status.
          </p>
        </div>
        <Link to="/upload" className="btn btn-primary">
          + Upload New Activity
        </Link>
      </div>

      {!user ? (
        <div className="alert alert-warning" style={{ marginBottom: '1.5rem' }}>
          Please{' '}
          <Link to="/login" style={{ fontWeight: 700, textDecoration: 'underline' }}>
            Login
          </Link>{' '}
          or{' '}
          <Link to="/register" style={{ fontWeight: 700, textDecoration: 'underline' }}>
            Register
          </Link>{' '}
          to view your PostgreSQL submissions and submit activities.
        </div>
      ) : (
        <>
          <div className="grid-4" style={{ marginBottom: '1.5rem' }}>
            <StatCard
              label="Total Submissions"
              value={activities.length}
              hint="All uploaded activities"
            />
            <StatCard
              label="Verified On-Chain"
              value={approvedCount}
              hint="Confirmed on Sepolia"
            />
            <StatCard
              label="Pending Review"
              value={pendingCount}
              hint="Awaiting review or chain tx"
            />
            <StatCard
              label="Certificates Earned"
              value={approvedCount}
              hint="Issued after confirmation"
            />
          </div>

          <WalletPanel mode="user" onWalletChange={setConnectedWallet} />

          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <div className="card-header">
              <div>
                <h2 className="card-title">Registered Profile Wallet</h2>
                <p className="page-subtitle">
                  Required before an admin can issue a blockchain certificate to your address.
                </p>
              </div>
              {canSaveWallet && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={linkingWallet}
                  onClick={handleSaveWallet}
                >
                  {linkingWallet ? 'Saving...' : 'Save Connected Wallet to Profile'}
                </button>
              )}
            </div>
            {walletNotice && (
              <div className="alert alert-success" style={{ marginBottom: '0.75rem' }}>
                {walletNotice}
              </div>
            )}
            <div className="alert alert-info">
              {user.walletAddress ? (
                <>
                  <strong>Profile Wallet:</strong>{' '}
                  <span className="mono">{user.walletAddress}</span> (
                  {shortenAddress(user.walletAddress)})
                </>
              ) : (
                'No wallet address saved on your profile yet. Connect MetaMask above and click "Save Connected Wallet to Profile".'
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Recent Submissions</h2>
              <Link to="/my-activities" className="btn btn-secondary btn-sm">
                View All Activities
              </Link>
            </div>

            {error && (
              <div className="alert alert-warning" style={{ marginBottom: '1rem' }}>
                {error}
              </div>
            )}

            {loading ? (
              <div>Loading submissions...</div>
            ) : activities.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--cq-text-muted)' }}>
                You haven&apos;t submitted any green activities yet. Click &ldquo;+ Upload New Activity&rdquo; to submit one.
              </p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Activity</th>
                      <th>Category</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Certificate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activities.slice(0, 5).map((act) => (
                      <tr key={act.id}>
                        <td className="mono nowrap">{act.id.slice(0, 8)}...</td>
                        <td>{act.title}</td>
                        <td>{act.category}</td>
                        <td className="nowrap">{act.activityDate}</td>
                        <td>
                          <StatusBadge status={act.status} />
                        </td>
                        <td className="nowrap">
                          {act.certificateCode ? (
                            <Link
                              to={`/verify/${act.certificateCode}`}
                              className="mono nowrap"
                              style={{ color: 'var(--cq-green-700)', fontWeight: 600 }}
                            >
                              {act.certificateCode}
                            </Link>
                          ) : (
                            <span style={{ color: 'var(--cq-text-light)' }}>Pending</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </AppLayout>
  );
}
