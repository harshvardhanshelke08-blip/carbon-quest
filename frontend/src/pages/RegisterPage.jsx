import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import { registerAccount } from '../services/api';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    walletAddress: '',
    password: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (form.password !== form.confirmPassword) {
      setFeedback({ type: 'warning', message: 'Passwords do not match. Please recheck.' });
      return;
    }

    if (form.walletAddress.trim() && !/^0x[a-fA-F0-9]{40}$/.test(form.walletAddress.trim())) {
      setFeedback({
        type: 'warning',
        message: 'Wallet address must be a valid 42-character Ethereum address (0x...).',
      });
      return;
    }

    setSubmitting(true);
    try {
      await registerAccount({
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        walletAddress: form.walletAddress.trim(),
      });
      navigate('/dashboard');
    } catch (err) {
      setFeedback({ type: 'warning', message: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout>
      <div className="auth-wrapper">
        <div className="auth-card">
          <h1 className="page-title" style={{ fontSize: '1.5rem' }}>
            Create Carbon Quest Account
          </h1>
          <p className="page-subtitle" style={{ marginBottom: '1.25rem' }}>
            Register to submit green activities and earn verified certificates.
          </p>

          {feedback && (
            <div
              className={`alert ${feedback.type === 'success' ? 'alert-success' : 'alert-warning'}`}
              style={{ marginBottom: '1rem' }}
            >
              {feedback.message}
            </div>
          )}

          <form className="form-stack" onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="reg-name">Full Name</label>
              <input
                id="reg-name"
                name="fullName"
                type="text"
                className="form-input"
                placeholder="e.g., Aarav Sharma"
                value={form.fullName}
                onChange={handleChange}
                minLength={2}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-email">Email Address</label>
              <input
                id="reg-email"
                name="email"
                type="email"
                className="form-input"
                placeholder="you@example.com"
                value={form.email}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-wallet">
                Ethereum Wallet Address (Optional)
              </label>
              <input
                id="reg-wallet"
                name="walletAddress"
                type="text"
                className="form-input mono"
                placeholder="0x..."
                value={form.walletAddress}
                onChange={handleChange}
              />
              <span className="form-helper">
                You can also connect MetaMask later from your dashboard.
              </span>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-password">Password</label>
              <input
                id="reg-password"
                name="password"
                type="password"
                className="form-input"
                placeholder="Minimum 8 characters"
                minLength={8}
                value={form.password}
                onChange={handleChange}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-confirm">Confirm Password</label>
              <input
                id="reg-confirm"
                name="confirmPassword"
                type="password"
                className="form-input"
                placeholder="Re-enter password"
                minLength={8}
                value={form.confirmPassword}
                onChange={handleChange}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={submitting}
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>

          <p style={{ marginTop: '1.15rem', marginBottom: 0, fontSize: '0.9rem', textAlign: 'center', color: 'var(--cq-text-muted)' }}>
            Already registered?{' '}
            <Link to="/login" style={{ color: 'var(--cq-green-700)', fontWeight: 600 }}>
              Login here
            </Link>
          </p>
        </div>
      </div>
    </AppLayout>
  );
}
