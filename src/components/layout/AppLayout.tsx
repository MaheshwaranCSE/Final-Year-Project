import React, { useState, useEffect } from 'react';
import {
  Alert,
  Button,
} from '@mui/material';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { useForensicStore } from '../../stores/useForensicStore';
import { useAuth } from '../../contexts/AuthContext';
import { AlertOctagon, ArrowRight } from 'lucide-react';
import { UserRole } from '../../types';
import { IncidentAlertToast } from '../incidents/IncidentAlertToast';

export const AppLayout: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { evidence, registerUser, initializeLedger, users, currentUser, switchUser } = useForensicStore();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    initializeLedger();
  }, [initializeLedger]);

  // Synchronize authenticated backend user into forensic store for case binding
  useEffect(() => {
    if (user) {
      const existing = users.find((u) => u.email.toLowerCase() === user.email.toLowerCase());
      if (existing) {
        if (currentUser.id !== existing.id) {
          switchUser(existing.id);
        }
      } else {
        registerUser(
          {
            name: user.name || user.email,
            email: user.email,
            badgeNumber: user.badgeNumber || 'BV-OP',
            department: user.department || 'Digital Forensics Unit',
            role: (user.roles?.[0] as UserRole) || (user.role as UserRole) || 'INVESTIGATOR',
          },
          true
        );
      }
    }
  }, [user, users, currentUser, registerUser, switchUser]);

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const tamperedCount = evidence.filter((e) => e.integrityStatus === 'TAMPERED').length;
  const isIntegrityPage = location.pathname.includes('/integrity');

  return (
    <div className="min-h-screen bg-[#060911] text-[#E6EAF2] flex w-full overflow-x-hidden">
      {/* Sidebar */}
      <Sidebar open={mobileOpen} onClose={() => setMobileOpen(false)} />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 main-shell-padding transition-[padding] duration-200">
        <Header onToggleSidebar={handleDrawerToggle} />

        {/* Global Security Alert Banner if any evidence failed verification */}
        {tamperedCount > 0 && !isIntegrityPage && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4">
            <div className="max-w-7xl mx-auto">
              <Alert
                severity="error"
                icon={<AlertOctagon size={20} color="#EF4444" />}
                action={
                  <Button
                    color="inherit"
                    size="small"
                    onClick={() => navigate('/integrity')}
                    endIcon={<ArrowRight size={14} />}
                    sx={{ fontWeight: 600, textTransform: 'none', borderRadius: 1.5 }}
                  >
                    Open Integrity Workbench
                  </Button>
                }
                sx={{
                  bgcolor: 'rgba(239, 68, 68, 0.1)',
                  color: '#FCA5A5',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  borderRadius: 2,
                  fontWeight: 600,
                  '& .MuiAlert-icon': { alignItems: 'center' },
                }}
              >
                CRYPTOGRAPHIC INTEGRITY ALERT: {tamperedCount} evidence record(s) reported a SHA-256 verification mismatch.
              </Alert>
            </div>
          </div>
        )}

        {/* Content Outlet */}
        <main className="flex-1 flex flex-col bg-[#060911]">
          <Outlet />
        </main>
      </div>
      <IncidentAlertToast />
    </div>
  );
};
