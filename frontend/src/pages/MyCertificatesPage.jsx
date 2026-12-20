import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import StatusBadge from '../components/StatusBadge';
import {
  downloadCertificatePdf,
  fetchMyCertificates,
  getStoredAuth,
} from '../services/api';
import { shortenAddress } from '../utils/constants';

export default function MyCertificatesPage() {
  const auth = getStoredAuth();
  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(Boolean(auth?.token));
  const [error, setError] = useState('');
  const [downloadingCode, setDownloadingCode] = useState(null);

  useEffect(() => {
    if (!auth?.token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    fetchMyCertificates()
      .then((list) => {
        if (!cancelled) setCertificates(list);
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

  const handleDownloadPdf = async (certCode) => {
    setDownloadingCode(certCode);
    setError('');
    try {
      await downloadCertificatePdf(certCode);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloadingCode(null);
    }
  };

  return (
    <AppLayout showSidebar role="USER">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Blockchain Certificates</h1>
          <p className="page-subtitle">
            Certificates issued only after admin review and Ethereum blockchain confirmation.
          </p>
        </div>
      </div>

      {!auth?.token ? (
        <div className="alert alert-warning">
          Please{' '}
          <Link to="/login" style={{ fontWeight: 700, textDecoration: 'underline' }}>
            Login
          </Link>{' '}
          to view and download your verified certificates.
        </div>
      ) : (
        <>
          {error && (
            <div className="alert alert-warning" style={{ marginBottom: '1rem' }}>
              {error}
            </div>
          )}

          {loading ? (
            <div className="card">Loading your blockchain certificates...</div>
          ) : certificates.length === 0 ? (
            <div className="card">
              <p style={{ margin: '0 0 0.85rem', color: 'var(--cq-text-muted)' }}>
                You do not have any blockchain-verified certificates yet. Certificates appear here after admin approval and on-chain confirmation.
              </p>
              <Link to="/my-activities" className="btn btn-secondary btn-sm">
                Check My Activities
              </Link>
            </div>
          ) : (
            <div className="grid-2">
              {certificates.map((cert) => (
                <div key={cert.id} className="card cert-card">
                  <div className="card-header">
                    <div>
                      <div className="mono" style={{ fontWeight: 700, color: 'var(--cq-green-800)' }}>
                        {cert.certificateCode} (On-Chain ID #{cert.onchainCertificateId})
                      </div>
                      <h2 className="card-title" style={{ marginTop: '0.2rem' }}>
                        {cert.activityTitle}
                      </h2>
                    </div>
                    <StatusBadge status="Verified" />
                  </div>

                  <div style={{ display: 'grid', gap: '0.45rem', fontSize: '0.88rem', color: 'var(--cq-text-muted)', marginBottom: '1rem' }}>
                    <div>
                      <strong>Recipient:</strong> {cert.userName} (
                      {shortenAddress(cert.userWallet)})
                    </div>
                    <div><strong>Category:</strong> {cert.category} &bull; <span className="nowrap">{cert.activityDate}</span></div>
                    <div><strong>Network:</strong> Ethereum Sepolia (Chain {cert.chainId})</div>
                    <div><strong>Block Number:</strong> #{cert.blockNumber}</div>
                    <div><strong>Contract:</strong> <span className="mono mono-break">{cert.contractAddress}</span></div>
                    <div><strong>IPFS CID:</strong> <span className="mono mono-break">{cert.ipfsCid}</span></div>
                    <div><strong>Tx Hash:</strong> <span className="mono mono-break">{cert.txHash}</span></div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '1rem',
                      padding: '0.85rem',
                      background: '#ffffff',
                      border: '1px solid var(--cq-border)',
                      borderRadius: 'var(--cq-radius-sm)',
                      marginBottom: '1rem',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--cq-green-900)' }}>
                        Scannable Verification QR
                      </div>
                      <div className="mono mono-break" style={{ fontSize: '0.76rem', color: 'var(--cq-text-light)' }}>
                        {cert.verificationUrl}
                      </div>
                    </div>
                    {cert.qrDataUrl && (
                      <img
                        src={cert.qrDataUrl}
                        alt={`QR code for ${cert.certificateCode}`}
                        style={{ width: '76px', height: '76px', flexShrink: 0 }}
                      />
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={downloadingCode === cert.certificateCode}
                      onClick={() => handleDownloadPdf(cert.certificateCode)}
                    >
                      {downloadingCode === cert.certificateCode
                        ? 'Preparing PDF...'
                        : 'Download PDF Certificate'}
                    </button>
                    <Link
                      to={`/verify/${cert.certificateCode}`}
                      className="btn btn-secondary btn-sm"
                    >
                      Open Public Verification
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </AppLayout>
  );
}
