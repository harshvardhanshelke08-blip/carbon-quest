export default function StatusBadge({ status }) {
  const normalized = (status || '').toUpperCase();
  let badgeClass = 'badge-info';
  let label = status;

  if (
    normalized === 'VERIFIED_ON_BLOCKCHAIN' ||
    normalized === 'APPROVED' ||
    normalized === 'VERIFIED'
  ) {
    badgeClass = 'badge-approved';
    if (normalized === 'VERIFIED_ON_BLOCKCHAIN') {
      label = 'Verified On-Chain';
    }
  } else if (normalized === 'APPROVED_PENDING_BLOCKCHAIN') {
    badgeClass = 'badge-info';
    label = 'Approved (Pending Chain)';
  } else if (normalized === 'PENDING') {
    badgeClass = 'badge-pending';
  } else if (normalized === 'REJECTED') {
    badgeClass = 'badge-rejected';
  }

  return <span className={`badge ${badgeClass}`}>{label}</span>;
}
