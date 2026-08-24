import React, { useContext } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import ZingBiteInlineLoader from './loader/ZingBiteInlineLoader';

const ProtectedRoute = ({ 
  children, 
  allowedRoles = [],
  redirectTo = '/login'
}) => {
  const { user, loading } = useContext(AuthContext);
  const location = useLocation();

  if (loading) {
    return <ZingBiteInlineLoader minHeight="300px" />;
  }

  if (!user) {
    return <Navigate to={redirectTo} state={{ from: location }} replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return <Navigate to="/login" state={{ from: location, error: 'unauthorized_role' }} replace />;
  }

  return children;
};

export default React.memo(ProtectedRoute);