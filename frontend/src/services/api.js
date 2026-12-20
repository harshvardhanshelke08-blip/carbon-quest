export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5002'
).replace(/\/$/, '');

const AUTH_STORAGE_KEY = 'carbon_quest_auth';

export function getStoredAuth() {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token || !parsed?.user) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredAuth(authData) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authData));
}

export function clearStoredAuth() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

export function resolvePhotoUrl(photoUrl) {
  if (!photoUrl) return '';
  if (photoUrl.startsWith('http://') || photoUrl.startsWith('https://') || photoUrl.startsWith('data:')) {
    return photoUrl;
  }
  return `${API_BASE_URL}${photoUrl.startsWith('/') ? '' : '/'}${photoUrl}`;
}

async function apiRequest(path, { method = 'GET', body, token, isFormData = false } = {}) {
  const headers = {};
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  const authToken = token ?? getStoredAuth()?.token;
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: isFormData ? body : body ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && authToken && !path.startsWith('/api/auth/login')) {
      clearStoredAuth();
    }
    const details = payload?.error?.details;
    const detailMsg = Array.isArray(details)
      ? details.map((d) => d.message).join(' ')
      : '';
    const message =
      detailMsg || payload?.error?.message || `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return payload;
}

export async function registerAccount({ fullName, email, password, walletAddress }) {
  const res = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      fullName,
      email,
      password,
      walletAddress: walletAddress || undefined,
    },
  });
  saveStoredAuth(res.data);
  return res.data;
}

export async function loginAccount({ email, password }) {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  saveStoredAuth(res.data);
  return res.data;
}

export async function fetchCurrentUser() {
  const res = await apiRequest('/api/auth/me');
  return res.data.user;
}

export async function linkAccountWallet(walletAddress) {
  const res = await apiRequest('/api/auth/wallet', {
    method: 'PATCH',
    body: { walletAddress },
  });
  const stored = getStoredAuth();
  if (stored?.token) {
    saveStoredAuth({ token: stored.token, user: res.data.user });
  }
  return res.data.user;
}

export async function submitActivityForm({
  title,
  category,
  description,
  activityDate,
  location,
  photoFile,
}) {
  const formData = new FormData();
  formData.append('title', title);
  formData.append('category', category);
  formData.append('description', description);
  formData.append('activityDate', activityDate);
  formData.append('location', location);
  formData.append('photo', photoFile);

  const res = await apiRequest('/api/activities', {
    method: 'POST',
    body: formData,
    isFormData: true,
  });
  return res.data.activity;
}

export async function fetchMyActivities(status = '') {
  const queryStr = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
  const res = await apiRequest(`/api/activities/my${queryStr}`);
  return res.data.activities;
}

export async function fetchAllActivities({ status = '', category = '' } = {}) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (category) params.set('category', category);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await apiRequest(`/api/activities${qs}`);
  return res.data.activities;
}

export async function fetchAdminOverview() {
  const res = await apiRequest('/api/admin/overview');
  return res.data;
}

export async function fetchAdminActivities({
  status = '',
  category = '',
  search = '',
} = {}) {
  const params = new URLSearchParams();
  if (status && status !== 'ALL') params.set('status', status);
  if (category && category !== 'ALL') params.set('category', category);
  if (search.trim()) params.set('search', search.trim());
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await apiRequest(`/api/admin/activities${qs}`);
  return res.data.activities;
}

export async function fetchAdminActivityDetails(activityId) {
  const res = await apiRequest(
    `/api/admin/activities/${encodeURIComponent(activityId)}`
  );
  return res.data.activity;
}

export async function fetchAdminUserHistory(userId) {
  const res = await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}/activities`);
  return res.data;
}

export async function approveAdminActivity(activityId) {
  const res = await apiRequest(
    `/api/admin/activities/${encodeURIComponent(activityId)}/approve`,
    { method: 'PATCH' }
  );
  return res.data;
}

export async function prepareAdminApproval(activityId) {
  const res = await apiRequest(
    `/api/admin/activities/${encodeURIComponent(activityId)}/prepare-approval`,
    { method: 'POST' }
  );
  return res.data;
}

export async function recordAdminTxPending(activityId, txHash) {
  const res = await apiRequest(
    `/api/admin/activities/${encodeURIComponent(activityId)}/tx-pending`,
    {
      method: 'POST',
      body: { txHash },
    }
  );
  return res.data;
}

export async function confirmAdminBlockchain(activityId, txHash) {
  const res = await apiRequest(
    `/api/admin/activities/${encodeURIComponent(activityId)}/confirm-blockchain`,
    {
      method: 'POST',
      body: { txHash },
    }
  );
  return res.data;
}

export async function rejectAdminActivity(activityId, rejectionReason) {
  const res = await apiRequest(
    `/api/admin/activities/${encodeURIComponent(activityId)}/reject`,
    {
      method: 'PATCH',
      body: { rejectionReason },
    }
  );
  return res.data;
}

export async function fetchAdminTransactions({ status = '', search = '' } = {}) {
  const params = new URLSearchParams();
  if (status && status !== 'ALL') params.set('status', status);
  if (search.trim()) params.set('search', search.trim());
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await apiRequest(`/api/admin/transactions${qs}`);
  return res.data.transactions;
}

export async function verifyAdminTransaction(txHash) {
  const res = await apiRequest(
    `/api/admin/transactions/${encodeURIComponent(txHash)}/verify`,
    { method: 'POST' }
  );
  return res;
}

export async function fetchMyCertificates() {
  const res = await apiRequest('/api/certificates/my');
  return res.data.certificates;
}

export async function verifyPublicCertificate(certificateId) {
  const res = await apiRequest(
    `/api/certificates/verify/${encodeURIComponent(certificateId)}`
  );
  return res.data;
}

export async function downloadCertificatePdf(certificateCode) {
  const authToken = getStoredAuth()?.token;
  const response = await fetch(
    `${API_BASE_URL}/api/certificates/${encodeURIComponent(certificateCode)}/download`,
    {
      method: 'GET',
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
    }
  );

  if (!response.ok) {
    const errPayload = await response.json().catch(() => null);
    throw new Error(
      errPayload?.error?.message || `Failed to download certificate (${response.status})`
    );
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `CarbonQuest-Certificate-${certificateCode}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
