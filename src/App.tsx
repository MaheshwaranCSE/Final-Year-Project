import { Routes, Route, Navigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { AuthProvider } from './contexts/AuthContext';
import { AppLayout } from './components/layout/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';

// Forensic Suite Pages
const Dashboard = lazy(() => import('./pages/Dashboard'));
const CasesPage = lazy(() => import('./pages/CasesPage'));
const CaseDetailPage = lazy(() => import('./pages/CaseDetailPage'));
const EvidencePage = lazy(() => import('./pages/EvidencePage'));
const EvidenceDetailPage = lazy(() => import('./pages/EvidenceDetailPage'));
const ChainOfCustodyPage = lazy(() => import('./pages/ChainOfCustodyPage'));
const BlockchainPage = lazy(() => import('./pages/BlockchainPage'));
const AIAnalysisPage = lazy(() => import('./pages/AIAnalysisPage'));
const IntegrityMonitorPage = lazy(() => import('./pages/IntegrityMonitorPage'));
const CameraMonitorPage = lazy(() => import('./pages/CameraMonitorPage'));
const IncidentsPage = lazy(() => import('./pages/IncidentsPage'));
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

// Auth & Security Pages
const Login = lazy(() => import('./pages/Login'));
const PasswordChangePage = lazy(() => import('./pages/PasswordChangePage'));
const Unauthorized403Page = lazy(() => import('./pages/Unauthorized403Page'));
const NotFound404Page = lazy(() => import('./pages/NotFound404Page'));

// Public & Information Pages
const PublicPortal = lazy(() => import('./pages/PublicPortal'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));

function LoadingFallback() {
  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: '#060911',
      }}
    >
      <CircularProgress sx={{ color: '#06B6D4' }} />
    </Box>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          {/* Public Routes */}
          <Route path="/portal" element={<PublicPortal />} />
          <Route path="/about" element={<LandingPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/403" element={<Unauthorized403Page />} />
          <Route path="/404" element={<NotFound404Page />} />

          {/* Forced Password Change Route (Authenticated only) */}
          <Route
            path="/change-password"
            element={
              <ProtectedRoute>
                <PasswordChangePage />
              </ProtectedRoute>
            }
          />

          {/* Protected Forensic Platform Routes with Global AppLayout */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/search" element={<SearchPage />} />

              {/* Granular Permission-Guarded Routes */}
              <Route path="/cases" element={<ProtectedRoute requiredPermission="evidence:read"><CasesPage /></ProtectedRoute>} />
              <Route path="/cases/:id" element={<ProtectedRoute requiredPermission="evidence:read"><CaseDetailPage /></ProtectedRoute>} />
              <Route path="/evidence" element={<ProtectedRoute requiredPermission="evidence:read"><EvidencePage /></ProtectedRoute>} />
              <Route path="/evidence/:id" element={<ProtectedRoute requiredPermission="evidence:read"><EvidenceDetailPage /></ProtectedRoute>} />
              <Route path="/custody" element={<ProtectedRoute requiredPermission="custody:view"><ChainOfCustodyPage /></ProtectedRoute>} />
              <Route path="/blockchain" element={<ProtectedRoute requiredPermission="ledger:view"><BlockchainPage /></ProtectedRoute>} />
              <Route path="/ai-analysis" element={<ProtectedRoute requiredPermission="ai:analyze"><AIAnalysisPage /></ProtectedRoute>} />
              <Route path="/signal-lab" element={<Navigate to="/ai-analysis" replace />} />
              <Route path="/signal-laboratory" element={<Navigate to="/ai-analysis" replace />} />
              <Route path="/signals" element={<Navigate to="/ai-analysis" replace />} />
              <Route path="/integrity" element={<ProtectedRoute requiredPermission="integrity:run"><IntegrityMonitorPage /></ProtectedRoute>} />
              <Route path="/cameras" element={<ProtectedRoute requiredPermission="camera:view"><CameraMonitorPage /></ProtectedRoute>} />
              <Route path="/incidents" element={<ProtectedRoute requiredPermission="camera:view"><IncidentsPage /></ProtectedRoute>} />
              <Route path="/audit" element={<ProtectedRoute requiredPermission="audit:read"><AuditLogsPage /></ProtectedRoute>} />
              <Route path="/reports" element={<ProtectedRoute requiredPermission="dossier:export"><ReportsPage /></ProtectedRoute>} />
              <Route path="/users" element={<ProtectedRoute requiredPermission="iam:users:read"><UsersPage /></ProtectedRoute>} />
              <Route path="/settings" element={<ProtectedRoute requiredPermission="system:settings"><SettingsPage /></ProtectedRoute>} />

              {/* Backward-compatible Role Dashboard redirects */}
              <Route path="/admin/dashboard" element={<Navigate to="/dashboard" replace />} />
              <Route path="/admin-dashboard" element={<Navigate to="/dashboard" replace />} />
              <Route path="/police/dashboard" element={<Navigate to="/dashboard" replace />} />
              <Route path="/investigator-dashboard" element={<Navigate to="/dashboard" replace />} />
              <Route path="/doctor/dashboard" element={<Navigate to="/dashboard" replace />} />
              <Route path="/court/dashboard" element={<Navigate to="/dashboard" replace />} />
              <Route path="/user/dashboard" element={<Navigate to="/dashboard" replace />} />
            </Route>
          </Route>

          {/* Catch-all 404 Route */}
          <Route path="*" element={<NotFound404Page />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
