import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatusBadge from '../components/StatusBadge';
import { resolvePhotoUrl, verifyPublicCertificate } from '../services/api';

function extractCertificateId(rawInput) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('/verify/')) {
    const parts = trimmed.split('/verify/');
    return parts[parts.length - 1].split(/[?#]/)[0].trim();
  }
  return trimmed;
}

const CHECK_LABELS = [
  ['existsInDatabase', 'PostgreSQL Record Exists'],
  ['existsOnBlockchain', 'Smart Contract Record Exists'],
  ['statusConfirmed', 'On-Chain Tx Confirmed'],
  ['userAddressMatch', 'User Wallet Address Match'],
  ['categoryMatch', 'Activity Category Match'],
  ['ipfsCidMatch', 'IPFS CID Match'],
  ['metadataHashMatch', 'Metadata Hash Match'],
  ['timestampMatch', 'Verification Timestamp Match'],
  ['contractAddressMatch', 'Contract Address Match'],
];

export default function VerifyCertificatePage() {
  const { certId: paramCertId } = useParams();
  const navigate = useNavigate();

  const [query, setQuery] = useState(paramCertId || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const runVerification = useCallback(async (rawIdentifier) => {
    const cleanId = extractCertificateId(rawIdentifier);
    if (!cleanId) return;

    setLoading(true);
    setError('');
    try {
      const data = await verifyPublicCertificate(cleanId);
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (paramCertId) {
      setQuery(paramCertId);
      runVerification(paramCertId);
    }
  }, [paramCertId, runVerification]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanId = extractCertificateId(query);
    if (!cleanId) return;
    if (cleanId !== paramCertId) {
      navigate(`/verify/${encodeURIComponent(cleanId)}`);
    } else {
      runVerification(cleanId);
    }
  };

  const dbRec = result?.databaseRecord;
  const chainRec = result?.blockchainRecord;
  const txHash = dbRec?.txHash || null;
  const contractAddress = chainRec?.contractAddress || dbRec?.contractAddress || null;
  const sepoliaTxLink =
    result?.explorerTxUrl ||
    (txHash ? `https://sepolia.etherscan.io/tx/${txHash}` : null);
  const sepoliaContractLink =
    result?.explorerContractUrl ||
    (contractAddress ? `https://sepolia.etherscan.io/address/${contractAddress}` : null);

  return (
    <AppLayout>
      <section className="page-section">
        <div className="container" style={{ maxWidth: '920px' }}>
          <div className="page-header">
            <div>
              <h1 className="page-title">Public Certificate Verification</h1>
              <p className="page-subtitle">
                Enter a Certificate ID (e.g., CQ-2026-0001), numeric on-chain ID, or QR verification URL to cross-check PostgreSQL against the Ethereum CarbonQuest contract.
              </p>
            </div>
          </div>

          <div className="card" style={{ marginBottom: '1.5rem' }}>
            <form
              onSubmit={handleSubmit}
              style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}
            >
              <input
                type="text"
                className="form-input mono"
                style={{ flex: '1 1 280px' }}
                placeholder="Enter Certificate ID (e.g., CQ-2026-0001) or paste QR link"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Cross-Checking Blockchain...' : 'Verify Certificate'}
              </button>
            </form>
          </div>

          {error && (
            <div className="alert alert-warning" style={{ marginBottom: '1.25rem' }}>
              {error}
            </div>
          )}

          {loading && (
            <div className="card">
              Querying PostgreSQL and cross-checking the Ethereum CarbonQuest smart contract...
            </div>
          )}

          {!loading && result && (
            <div className={`card ${result.isVerified ? 'cert-card' : ''}`}>
              <div className="card-header">
                <div>
                  <span className="mono nowrap" style={{ fontWeight: 700, color: 'var(--cq-green-800)' }}>
                    Certificate ID: {result.certificateId}
                  </span>
                  <h2 className="card-title" style={{ marginTop: '0.25rem' }}>
                    {dbRec?.activityTitle || 'Verification Result'}
                  </h2>
                </div>
                <StatusBadge status={result.isVerified ? 'Verified' : 'Rejected'} />
              </div>

              <div
                className={`alert ${result.isVerified ? 'alert-success' : 'alert-warning'}`}
                style={{ marginBottom: '1.25rem' }}
              >
                <strong>Verdict: {result.verdict}</strong> — {result.reason}
              </div>

              {result.checks && (
                <div style={{ marginBottom: '1.25rem' }}>
                  <h3 style={{ margin: '0 0 0.65rem', fontSize: '0.98rem', color: 'var(--cq-green-950)' }}>
                    Blockchain &amp; Database Cross-Checks
                  </h3>
                  <div className="grid-3" style={{ gap: '0.55rem' }}>
                    {CHECK_LABELS.filter(([key]) => key in result.checks).map(([key, label]) => {
                      const passed = Boolean(result.checks[key]);
                      return (
                        <div
                          key={key}
                          style={{
                            padding: '0.55rem 0.75rem',
                            borderRadius: 'var(--cq-radius-sm)',
                            border: `1px solid ${passed ? '#bbf7d0' : '#fecaca'}`,
                            background: passed ? 'var(--cq-green-50)' : 'var(--cq-danger-bg)',
                            color: passed ? 'var(--cq-green-900)' : 'var(--cq-danger-text)',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                          }}
                        >
                          {passed ? 'PASS' : 'FAIL'}: {label}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(dbRec || chainRec?.existsOnChain) && (
                <div className="grid-2" style={{ gap: '0.95rem', fontSize: '0.9rem' }}>
                  <div>
                    <strong>Contributor:</strong>
                    <div>{dbRec?.userName || 'N/A'}</div>
                  </div>
                  <div>
                    <strong>Activity Category (On-Chain):</strong>
                    <div>{chainRec?.category || dbRec?.category || 'N/A'}</div>
                  </div>
                  <div>
                    <strong>Activity Date &amp; Location:</strong>
                    <div>
                      {dbRec?.activityDate || 'N/A'}
                      {dbRec?.location ? ` (${dbRec.location})` : ''}
                    </div>
                  </div>
                  <div>
                    <strong>Blockchain Verification Timestamp:</strong>
                    <div>{chainRec?.verifiedAt || dbRec?.verifiedAt || 'N/A'}</div>
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <strong>User Wallet Address (Smart Contract):</strong>
                    <div className="mono mono-break">
                      {chainRec?.userAddress || dbRec?.userWallet || 'N/A'}
                    </div>
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <strong>IPFS Evidence CID (Smart Contract):</strong>
                    <div className="mono mono-break">
                      {chainRec?.ipfsCid || dbRec?.ipfsCid || 'N/A'}
                    </div>
                  </div>

                  {dbRec?.photoUrl && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <strong>IPFS Evidence Photograph:</strong>
                      <img
                        src={resolvePhotoUrl(dbRec.photoUrl)}
                        alt={dbRec.activityTitle || 'Verified activity'}
                        style={{
                          marginTop: '0.45rem',
                          maxHeight: '240px',
                          borderRadius: 'var(--cq-radius-sm)',
                          border: '1px solid var(--cq-border)',
                        }}
                      />
                    </div>
                  )}

                  <div style={{ gridColumn: '1 / -1' }}>
                    <strong>Transaction Hash:</strong>
                    <div className="mono mono-break">{txHash || 'N/A'}</div>
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <strong>Contract Address &amp; Block:</strong>
                    <div className="mono mono-break">
                      {contractAddress || 'N/A'}
                      {dbRec?.blockNumber ? ` (Block #${dbRec.blockNumber}, Chain ${chainRec?.chainId || dbRec?.chainId})` : ''}
                    </div>
                  </div>

                  {(sepoliaTxLink || sepoliaContractLink) && (
                    <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '0.35rem' }}>
                      {sepoliaTxLink && (
                        <a
                          href={sepoliaTxLink}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-primary btn-sm"
                        >
                          View Tx on Sepolia Etherscan
                        </a>
                      )}
                      {sepoliaContractLink && (
                        <a
                          href={sepoliaContractLink}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          View Contract on Sepolia Etherscan
                        </a>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </AppLayout>
  );
}
