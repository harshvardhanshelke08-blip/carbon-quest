import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import { getStoredAuth, submitActivityForm } from '../services/api';
import { ACTIVITY_CATEGORIES } from '../utils/constants';

export default function UploadActivityPage() {
  const fileInputRef = useRef(null);
  const auth = getStoredAuth();

  const [form, setForm] = useState({
    title: '',
    category: ACTIVITY_CATEGORIES[0],
    description: '',
    activityDate: '',
    location: '',
  });
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedActivity, setSubmittedActivity] = useState(null);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleFileChange = (e) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) {
      setPhotoFile(null);
      setPhotoPreview('');
      return;
    }

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setError('Only JPG, PNG, and WebP photographs are allowed.');
      setPhotoFile(null);
      setPhotoPreview('');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Photograph size must be 5 MB or less.');
      setPhotoFile(null);
      setPhotoPreview('');
      return;
    }

    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmittedActivity(null);

    if (!auth?.token) {
      setError('Please sign in before submitting a green activity.');
      return;
    }

    if (form.title.trim().length < 5) {
      setError('Activity title must be at least 5 characters.');
      return;
    }

    if (form.description.trim().length < 15) {
      setError('Description must be at least 15 characters.');
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    if (!form.activityDate || form.activityDate > today) {
      setError('Activity date is required and cannot be in the future.');
      return;
    }

    if (!photoFile) {
      setError('Please attach an activity photograph before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const activity = await submitActivityForm({
        title: form.title.trim(),
        category: form.category,
        description: form.description.trim(),
        activityDate: form.activityDate,
        location: form.location.trim(),
        photoFile,
      });

      setSubmittedActivity(activity);
      setForm({
        title: '',
        category: ACTIVITY_CATEGORIES[0],
        description: '',
        activityDate: '',
        location: '',
      });
      setPhotoFile(null);
      setPhotoPreview('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout showSidebar role="USER">
      <div className="page-header">
        <div>
          <h1 className="page-title">Upload Green Activity</h1>
          <p className="page-subtitle">
            Submit evidence of your environmental contribution for admin review.
          </p>
        </div>
      </div>

      {!auth?.token && (
        <div className="alert alert-warning" style={{ marginBottom: '1.25rem' }}>
          You are not signed in. Please{' '}
          <Link to="/login" style={{ fontWeight: 700, textDecoration: 'underline' }}>
            Login
          </Link>{' '}
          or{' '}
          <Link to="/register" style={{ fontWeight: 700, textDecoration: 'underline' }}>
            Create an account
          </Link>{' '}
          to submit activities.
        </div>
      )}

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: '1rem' }}>
            Activity Submission Form
          </h2>

          {error && (
            <div className="alert alert-warning" style={{ marginBottom: '1rem' }}>
              {error}
            </div>
          )}

          {submittedActivity && (
            <div className="alert alert-success" style={{ marginBottom: '1rem' }}>
              <div>
                <strong>Activity Submitted:</strong> &ldquo;{submittedActivity.title}&rdquo; ({submittedActivity.category}) saved with status{' '}
                <strong>{submittedActivity.status}</strong>.
              </div>
              {submittedActivity.ipfsCid && (
                <div style={{ marginTop: '0.35rem', fontSize: '0.84rem' }}>
                  <strong>IPFS CID:</strong>{' '}
                  <span className="mono mono-break">{submittedActivity.ipfsCid}</span>
                </div>
              )}
              <div style={{ marginTop: '0.45rem' }}>
                <Link to="/my-activities" className="btn btn-primary btn-sm">
                  View in My Activities
                </Link>
              </div>
            </div>
          )}

          <form className="form-stack" onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="act-title">Activity Title</label>
              <input
                id="act-title"
                name="title"
                type="text"
                className="form-input"
                placeholder="e.g., 25 Mangroves Planted at Creek"
                value={form.title}
                onChange={handleChange}
                minLength={5}
                maxLength={180}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="act-category">Category</label>
              <select
                id="act-category"
                name="category"
                className="form-select"
                value={form.category}
                onChange={handleChange}
              >
                {ACTIVITY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor="act-date">Activity Date</label>
                <input
                  id="act-date"
                  name="activityDate"
                  type="date"
                  className="form-input"
                  value={form.activityDate}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="act-location">Location</label>
                <input
                  id="act-location"
                  name="location"
                  type="text"
                  className="form-input"
                  placeholder="City, State"
                  value={form.location}
                  onChange={handleChange}
                  minLength={2}
                  maxLength={180}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="act-desc">Description</label>
              <textarea
                id="act-desc"
                name="description"
                rows={4}
                className="form-textarea"
                placeholder="Describe what you did, number of items/trees, participants, and measurable outcome..."
                value={form.description}
                onChange={handleChange}
                minLength={15}
                maxLength={2000}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="act-photo">Activity Photograph</label>
              <input
                ref={fileInputRef}
                id="act-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="form-input"
                onChange={handleFileChange}
              />
              <span className="form-helper">
                Accepted formats: JPG, PNG, WebP (Max 5 MB). Pinned to local Kubo IPFS via Express.
              </span>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Submitting Activity...' : 'Submit Activity'}
            </button>
          </form>
        </div>

        <div className="card">
          <h2 className="card-title" style={{ marginBottom: '0.85rem' }}>
            Photo &amp; Verification Preview
          </h2>
          {photoPreview ? (
            <img
              src={photoPreview}
              alt="Selected activity preview"
              style={{
                width: '100%',
                maxHeight: '280px',
                objectFit: 'cover',
                borderRadius: 'var(--cq-radius-sm)',
                border: '1px solid var(--cq-border)',
                marginBottom: '1rem',
              }}
            />
          ) : (
            <div
              style={{
                height: '200px',
                borderRadius: 'var(--cq-radius-sm)',
                border: '2px dashed var(--cq-border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--cq-text-light)',
                marginBottom: '1rem',
                padding: '1rem',
                textAlign: 'center',
              }}
            >
              Select an image file to preview it here before upload.
            </div>
          )}

          <div className="alert alert-info">
            <strong>Checklist for Faster Approval:</strong>
            <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem' }}>
              <li>Ensure the photograph is clear and authentic (validated by file signature).</li>
              <li>Include accurate location and date matching your activity.</li>
              <li>All new submissions start with <strong>PENDING</strong> status until reviewed by an admin.</li>
            </ul>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
