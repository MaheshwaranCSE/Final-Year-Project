import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Box, CircularProgress } from '@mui/material';

interface ProtectedRouteProps {
  requiredPermission?: string;
  allowedRoles?: string[];
  children?: React.ReactNode;
}

export default function ProtectedRoute({ requiredPermission, allowedRoles, children }: ProtectedRouteProps) {
  const { user, loading, hasPermission, hasRole } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', bgcolor: '#060911' }}>
        <CircularProgress sx={{ color: '#06B6D4' }} />
      </Box>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Mandatory first-run or administrative password change redirect
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }

  // Granular permission check
  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <Navigate to="/403" state={{ deniedPermission: requiredPermission }} replace />;
  }

  // Role-based check (if specified)
  if (allowedRoles && allowedRoles.length > 0) {
    const hasAnyRole = allowedRoles.some(r => hasRole(r));
    if (!hasAnyRole) {
      return <Navigate to="/403" state={{ requiredRoles: allowedRoles }} replace />;
    }
  }

  return children ? <>{children}</> : <Outlet />;
}
