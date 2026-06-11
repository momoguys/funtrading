import React, { Suspense, lazy } from 'react';
import ReactDOM from 'react-dom/client';

const AdminPage = lazy(() => import('./components/AdminPage'));

const AdminLoader = () => (
  <div style={{
    minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'linear-gradient(135deg, #0a0a1a 0%, #1a0a2e 50%, #0a1628 100%)',
    color: '#888', fontSize: 14, flexDirection: 'column', gap: 12,
  }}>
    <div style={{
      width: 36, height: 36, border: '3px solid rgba(255,255,255,0.06)',
      borderTopColor: '#7c3aed', borderRadius: '50%',
      animation: 'spin 0.7s linear infinite',
    }} />
    Loading Admin...
  </div>
);

ReactDOM.createRoot(document.getElementById('admin-root')).render(
  <React.StrictMode>
    <Suspense fallback={<AdminLoader />}>
      <AdminPage />
    </Suspense>
  </React.StrictMode>
);
