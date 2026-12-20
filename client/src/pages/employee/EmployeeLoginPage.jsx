import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import PageMeta from '../../components/common/PageMeta';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmployeeLogin from '../../components/employee/EmployeeLogin';

const resolvePostLoginRoute = (user, fromPath) => {
  if (
    fromPath &&
    fromPath.startsWith('/') &&
    fromPath !== '/' &&
    fromPath !== '/login' &&
    fromPath !== '/employee' &&
    fromPath !== '/employee/login'
  ) {
    return fromPath;
  }

  // Role-specific workspace dashboards routed through the role-aware ATS dashboard
  switch (user?.role) {
    case 'admin':
    case 'hr':
    case 'manager':
    case 'interviewer':
    default:
      return '/employee/dashboard';
  }
};

export default function EmployeeLoginPage() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const fromPath = location.state?.from?.pathname;

  if (loading) {
    return <LoadingSpinner label="Verifying workspace session..." fullScreen />;
  }

  if (user) {
    return <Navigate to={resolvePostLoginRoute(user, fromPath)} replace />;
  }

  const handleAuthenticated = (loggedInUser) => {
    navigate(resolvePostLoginRoute(loggedInUser, fromPath), { replace: true });
  };

  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
      <PageMeta
        title="Employee Login"
        description="Sign in with your authorized HireFlow employee credentials to access your role-based recruitment workspace."
      />
      <EmployeeLogin onAuthenticated={handleAuthenticated} />
    </div>
  );
}
