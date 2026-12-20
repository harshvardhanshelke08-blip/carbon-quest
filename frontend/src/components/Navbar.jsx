import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { clearStoredAuth, getStoredAuth } from '../services/api';

export default function Navbar({ hasSidebar = false, onToggleSidebar }) {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const auth = getStoredAuth();
  const currentUser = auth?.user || null;

  const closeMenu = () => setMobileMenuOpen(false);

  const handleLogout = () => {
    clearStoredAuth();
    closeMenu();
    navigate('/login');
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <div className="navbar-left">
          {hasSidebar && (
            <button
              type="button"
              className="menu-toggle-btn"
              onClick={onToggleSidebar}
              aria-label="Toggle dashboard sidebar"
            >
              Sidebar
            </button>
          )}
          <Link to="/" className="brand-link" onClick={closeMenu}>
            <span className="brand-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
              </svg>
            </span>
            <span>Carbon Quest</span>
          </Link>
        </div>

        <nav className={`nav-links ${mobileMenuOpen ? 'open' : ''}`} aria-label="Main navigation">
          <NavLink to="/" end className="nav-link" onClick={closeMenu}>
            Home
          </NavLink>
          <NavLink to="/dashboard" className="nav-link" onClick={closeMenu}>
            User Dashboard
          </NavLink>
          <NavLink to="/admin" className="nav-link" onClick={closeMenu}>
            Admin Panel
          </NavLink>
          <NavLink to="/verify" className="nav-link" onClick={closeMenu}>
            Verify Certificate
          </NavLink>
          {currentUser ? (
            <button
              type="button"
              className="nav-link nav-link-mobile-only"
              style={{ border: 'none', background: 'transparent', textAlign: 'left', cursor: 'pointer' }}
              onClick={handleLogout}
            >
              Logout ({currentUser.fullName})
            </button>
          ) : (
            <NavLink to="/login" className="nav-link nav-link-mobile-only" onClick={closeMenu}>
              Login
            </NavLink>
          )}
        </nav>

        <div className="nav-actions">
          {currentUser ? (
            <>
              <span className="btn-hide-mobile" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--cq-green-900)' }}>
                {currentUser.fullName}
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-secondary btn-sm btn-hide-mobile">
                Login
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Register
              </Link>
            </>
          )}
          <button
            type="button"
            className="menu-toggle-btn"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>
    </header>
  );
}
