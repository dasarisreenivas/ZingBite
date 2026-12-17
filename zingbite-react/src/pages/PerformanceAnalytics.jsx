import { Navigate } from 'react-router-dom';

export default function PerformanceAnalytics() {
  return <Navigate to="/restaurant-admin?tab=analytics" replace />;
}
