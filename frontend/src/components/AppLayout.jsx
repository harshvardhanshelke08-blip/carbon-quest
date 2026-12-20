import { useState } from 'react';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

export default function AppLayout({ children, showSidebar = false, role = 'USER' }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-shell">
      <Navbar
        hasSidebar={showSidebar}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
      />

      {showSidebar ? (
        <div className="dashboard-body">
          <Sidebar
            role={role}
            isOpen={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
          />
          <main className="dashboard-main">{children}</main>
        </div>
      ) : (
        <main style={{ flex: 1 }}>{children}</main>
      )}

      <footer className="footer">
        Carbon Quest — Blockchain-Verified Green Activity Platform (Sepolia + IPFS Prototype)
      </footer>
    </div>
  );
}
