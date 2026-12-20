import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import HomePage from './pages/HomePage';
import RegisterPage from './pages/RegisterPage';
import LoginPage from './pages/LoginPage';
import UserDashboardPage from './pages/UserDashboardPage';
import UploadActivityPage from './pages/UploadActivityPage';
import MyActivitiesPage from './pages/MyActivitiesPage';
import MyCertificatesPage from './pages/MyCertificatesPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import VerifyCertificatePage from './pages/VerifyCertificatePage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<UserDashboardPage />} />
        <Route path="/upload" element={<UploadActivityPage />} />
        <Route path="/my-activities" element={<MyActivitiesPage />} />
        <Route path="/my-certificates" element={<MyCertificatesPage />} />
        <Route path="/admin" element={<AdminDashboardPage />} />
        <Route path="/verify" element={<VerifyCertificatePage />} />
        <Route path="/verify/:certId" element={<VerifyCertificatePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
