import { Navigate } from 'react-router-dom';

const ProtectedRoute = ({ allowedRoles, children }) => {
  const user = JSON.parse(localStorage.getItem('digireg_session') || '{}');
  if (!user || !user.id) return <Navigate to="/" replace />;
  if (user.must_change_password) {
    return <Navigate to="/profile" replace state={{ user, forcePasswordChange: true }} />;
  }
  if (!allowedRoles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
};

export default ProtectedRoute;
