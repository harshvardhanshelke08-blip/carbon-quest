import { NavLink } from 'react-router-dom';
import { getStoredAuth } from '../services/api';
import { shortenAddress } from '../utils/constants';

const USER_LINKS = [
  { to: '/dashboard', label: 'Dashboard Overview' },
  { to: '/upload', label: 'Upload Activity' },
  { to: '/my-activities', label: 'My Activities' },
  { to: '/my-certificates', label: 'My Certificates' },
  { to: '/verify', label: 'Verify Certificate' },
];

const ADMIN_LINKS = [
  { to: '/admin', label: 'Admin Overview' },
  { to: '/verify', label: 'Public Verification' },
  { to: '/dashboard', label: 'Switch to User View' },
];

export default function Sidebar({ role = 'USER', isOpen = false, onClose }) {
  const isAdmin = role === 'ADMIN';
  const links = isAdmin ? ADMIN_LINKS : USER_LINKS;
  const currentUser = getStoredAuth()?.user;

  const displayName = currentUser?.fullName || (isAdmin ? 'Carbon Quest Admin' : 'Guest User');
  const displayRole = currentUser?.role || role;
  const displayWallet = currentUser?.walletAddress || null;

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Workspace sidebar">
      <div>
        <div className="sidebar-section-label">
          {isAdmin ? 'Admin Portal' : 'Contributor Portal'}
        </div>
        <nav className="sidebar-nav">
          {links.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end
              className="sidebar-link"
              onClick={onClose}
            >
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="sidebar-footer-card">
        <div style={{ fontWeight: 700, color: 'var(--cq-green-900)', marginBottom: '0.25rem' }}>
          {displayName}
        </div>
        <div>Role: {displayRole}</div>
        <div className="mono" style={{ marginTop: '0.25rem', color: 'var(--cq-green-800)' }}>
          Wallet: {displayWallet ? shortenAddress(displayWallet) : 'Not linked'}
        </div>
        <div style={{ marginTop: '0.35rem', fontSize: '0.75rem', color: 'var(--cq-text-light)' }}>
          {currentUser ? 'Authenticated Session' : 'Sign in to sync data'}
        </div>
      </div>
    </aside>
  );
}
