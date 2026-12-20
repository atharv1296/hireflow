import { Navigate, useLocation } from 'react-router-dom';

export default function LoginPage() {
  const location = useLocation();
  return <Navigate to="/employee/login" state={location.state} replace />;
}
