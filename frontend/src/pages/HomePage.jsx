import { Link } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import { ACTIVITY_CATEGORIES } from '../utils/constants';

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Submit Green Activity',
    text: 'Upload activity photographs and metadata (location, date, and category) from your dashboard.',
  },
  {
    step: '02',
    title: 'IPFS & Admin Review',
    text: 'Photos are pinned to IPFS via Kubo while an authorized verifier reviews authenticity.',
  },
  {
    step: '03',
    title: 'Sepolia Blockchain Record',
    text: 'Approved activities are recorded on Ethereum Sepolia via MetaMask and our Solidity contract.',
  },
  {
    step: '04',
    title: 'Verifiable Certificate',
    text: 'Receive a tamper-evident PDF certificate with an embedded QR code anyone can verify.',
  },
];

export default function HomePage() {
  return (
    <AppLayout>
      <section className="hero-section">
        <div className="container hero-grid">
          <div>
            <span className="hero-pill">Ethereum Sepolia + IPFS + PostgreSQL</span>
            <h1 className="hero-title">
              Verify Real-World Green Actions on the Blockchain
            </h1>
            <p className="hero-desc">
              Carbon Quest empowers students, communities, and organizations to document
              environmental activities, undergo transparent admin verification, and earn
              publicly verifiable digital certificates.
            </p>
            <div className="hero-actions">
              <Link to="/register" className="btn btn-primary btn-lg">
                Get Started
              </Link>
              <Link
                to="/verify"
                className="btn btn-outline btn-lg"
                style={{ color: '#ffffff', borderColor: 'rgba(255,255,255,0.55)' }}
              >
                Verify a Certificate
              </Link>
            </div>
          </div>

          <div className="hero-panel">
            <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.15rem' }}>
              Platform Snapshot
            </h2>
            <div className="form-stack" style={{ gap: '0.75rem' }}>
              <div className="card" style={{ padding: '0.9rem', color: 'var(--cq-text)' }}>
                <div style={{ fontWeight: 700, color: 'var(--cq-green-900)' }}>
                  Role-Separated Verification
                </div>
                <div style={{ fontSize: '0.86rem', color: 'var(--cq-text-muted)' }}>
                  Contributors submit evidence; only the authorized admin wallet can mint on-chain approval records.
                </div>
              </div>
              <div className="card" style={{ padding: '0.9rem', color: 'var(--cq-text)' }}>
                <div style={{ fontWeight: 700, color: 'var(--cq-green-900)' }}>
                  Honest Proof Model
                </div>
                <div style={{ fontSize: '0.86rem', color: 'var(--cq-text-muted)' }}>
                  On-chain certificates prove admin-verified authenticity and timestamp integrity without bloated NFTs.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="page-section">
        <div className="container">
          <div className="page-header">
            <div>
              <h2 className="page-title">How Carbon Quest Works</h2>
              <p className="page-subtitle">
                A four-stage pipeline combining off-chain evidence storage with on-chain trust.
              </p>
            </div>
          </div>

          <div className="grid-4">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className="card">
                <div className="badge badge-approved" style={{ marginBottom: '0.75rem' }}>
                  Step {item.step}
                </div>
                <h3 style={{ margin: '0 0 0.45rem', fontSize: '1.05rem', color: 'var(--cq-green-950)' }}>
                  {item.title}
                </h3>
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--cq-text-muted)' }}>
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Supported Green Activity Categories</h2>
                <p className="page-subtitle">
                  Activities eligible for verification and certificate issuance.
                </p>
              </div>
              <Link to="/upload" className="btn btn-secondary btn-sm">
                Submit Green Activity
              </Link>
            </div>
            <div className="grid-4">
              {ACTIVITY_CATEGORIES.map((category) => (
                <div
                  key={category}
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: 'var(--cq-radius-sm)',
                    background: 'var(--cq-green-50)',
                    border: '1px solid var(--cq-border)',
                    fontWeight: 600,
                    fontSize: '0.9rem',
                    color: 'var(--cq-green-900)',
                  }}
                >
                  {category}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </AppLayout>
  );
}
