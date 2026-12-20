import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatusBadge from '../components/StatusBadge';
import { fetchMyActivities, getStoredAuth, resolvePhotoUrl } from '../services/api';

const FILTERS = [
  'ALL',
  'PENDING',
  'APPROVED_PENDING_BLOCKCHAIN',
  'VERIFIED_ON_BLOCKCHAIN',
  'REJECTED',
];

export default function MyActivitiesPage() {
  const auth = getStoredAuth();
  const [filter, setFilter] = useState('ALL');
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(Boolean(auth?.token));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!auth?.token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError('');

    fetchMyActivities(filter)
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
  }, [auth?.token, filter]);

  return (
    <AppLayout showSidebar role="USER">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Activities</h1>
          <p className="page-subtitle">
            View your submitted green activities, uploaded photographs, and verification status.
          </p>
        </div>
        <Link to="/upload" className="btn btn-primary">
          + New Submission
        </Link>
      </div>

      {!auth?.token ? (
        <div className="alert alert-warning">
          Please{' '}
          <Link to="/login" style={{ fontWeight: 700, textDecoration: 'underline' }}>
            Login
          </Link>{' '}
          to view your activity history.
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.25rem' }}>
            {FILTERS.map((tab) => (
              <button
                key={tab}
                type="button"
                className={`btn btn-sm ${filter === tab ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilter(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          {error && (
            <div className="alert alert-warning" style={{ marginBottom: '1rem' }}>
              {error}
            </div>
          )}

          {loading ? (
            <div className="card">Loading your activities...</div>
          ) : activities.length === 0 ? (
            <div className="card">
              <p style={{ margin: '0 0 0.85rem', color: 'var(--cq-text-muted)' }}>
                No activities found for filter <strong>{filter}</strong>.
              </p>
              <Link to="/upload" className="btn btn-primary btn-sm">
                Submit Your First Activity
              </Link>
            </div>
          ) : (
            <div className="grid-2">
              {activities.map((act) => (
                <article key={act.id} className="card">
                  {act.photoUrl && (
                    <img
                      src={resolvePhotoUrl(act.photoUrl)}
                      alt={act.title}
                      style={{
                        width: '100%',
                        height: '180px',
                        objectFit: 'cover',
                        borderRadius: 'var(--cq-radius-sm)',
                        marginBottom: '1rem',
                      }}
                    />
                  )}
                  <div className="card-header" style={{ marginBottom: '0.5rem' }}>
                    <span className="badge badge-info">{act.category}</span>
                    <StatusBadge status={act.status} />
                  </div>
                  <h2 className="card-title" style={{ marginBottom: '0.45rem' }}>
                    {act.title}
                  </h2>
                  <p style={{ margin: '0 0 0.85rem', fontSize: '0.9rem', color: 'var(--cq-text-muted)' }}>
                    {act.description}
                  </p>
                  <div style={{ fontSize: '0.84rem', color: 'var(--cq-text-light)', display: 'grid', gap: '0.3rem' }}>
                    <div>
                      <strong>Date &amp; Location:</strong>{' '}
                      <span className="nowrap">{act.activityDate}</span> &bull; {act.location}
                    </div>
                    <div>
                      <strong>Evidence File:</strong> {act.fileName || 'Uploaded'}
                    </div>
                    <div>
                      <strong>IPFS CID:</strong>{' '}
                      <span className="mono mono-break">
                        {act.ipfsCid || 'Pending IPFS pinning'}
                      </span>
                    </div>
                    {act.txHash && (
                      <div>
                        <strong>Blockchain Tx:</strong>{' '}
                        <span className="mono mono-break">{act.txHash}</span>
                      </div>
                    )}
                  </div>

                  {act.status === 'REJECTED' && act.rejectionReason && (
                    <div className="alert alert-warning" style={{ marginTop: '0.9rem' }}>
                      <strong>Rejection Reason:</strong> {act.rejectionReason}
                    </div>
                  )}

                  {act.status === 'VERIFIED_ON_BLOCKCHAIN' && act.certificateCode && (
                    <div style={{ marginTop: '0.95rem', display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                      <Link to="/my-certificates" className="btn btn-primary btn-sm">
                        View Certificate ({act.certificateCode})
                      </Link>
                      <Link to={`/verify/${act.certificateCode}`} className="btn btn-secondary btn-sm">
                        Verify Link
                      </Link>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </AppLayout>
  );
}
