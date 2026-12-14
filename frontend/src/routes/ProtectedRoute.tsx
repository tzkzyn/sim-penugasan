import { Navigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from '@/hooks/useAuth';

type RequiredRole = 'super-admin' | 'admin';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredRole?: RequiredRole;
}

export const ProtectedRoute = ({ children, requiredRole }: ProtectedRouteProps) => {
  const { user, isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/auth/login" replace />;
  }

  const normalizedRole = user?.role?.toUpperCase() || '';
  const isSuperAdmin = normalizedRole === 'SUPER_ADMIN';
  const isAdmin = normalizedRole === 'ADMIN';

  if (!isSuperAdmin && !isAdmin) {
    return <Navigate to="/auth/login" replace />;
  }

  const getRoleDashboard = () => {
    if (isSuperAdmin) return '/super-admin/dashboard';
    return '/admin/dashboard';
  };

  if (requiredRole === 'super-admin' && !isSuperAdmin) {
    return <Navigate to={getRoleDashboard()} replace />;
  }

  if (requiredRole === 'admin' && !isAdmin) {
    return <Navigate to={getRoleDashboard()} replace />;
  }

  return <>{children}</>;
};
