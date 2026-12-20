import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import { loginAccount } from '../services/api';

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const data = await loginAccount({ email, password });
      navigate(data.user.role === 'ADMIN' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout>
      <div className="auth-wrapper">
        <div className="auth-card">
          <h1 className="page-title" style={{ fontSize: '1.5rem' }}>
            Sign In to Carbon Quest
          </h1>
          <p className="page-subtitle" style={{ marginBottom: '1.25rem' }}>
            Access your contributor dashboard or authorized admin verifier portal.
          </p>

          {error && (
            <div className="alert alert-warning" style={{ marginBottom: '1rem' }}>
              {error}
            </div>
          )}

          <form className="form-stack" onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="login-email">Email Address</label>
              <input
                id="login-email"
                type="email"
                className="form-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="login-password">Password</label>
              <input
                id="login-password"
                type="password"
                className="form-input"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={submitting}
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>

          <p style={{ marginTop: '1.15rem', marginBottom: 0, fontSize: '0.9rem', textAlign: 'center', color: 'var(--cq-text-muted)' }}>
            New to Carbon Quest?{' '}
            <Link to="/register" style={{ color: 'var(--cq-green-700)', fontWeight: 600 }}>
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </AppLayout>
  );
}
