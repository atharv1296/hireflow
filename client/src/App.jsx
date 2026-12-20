import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import Layout from './components/Layout';
import PublicLayout from './layouts/PublicLayout';
import CareersLayout from './layouts/CareersLayout';
import EmployeeLayout from './layouts/EmployeeLayout';
import ProtectedRoute from './components/ProtectedRoute';

import Home from './pages/company/Home';
import About from './pages/company/About';
import Services from './pages/company/Services';
import Contact from './pages/company/Contact';
import LegalPage from './pages/company/LegalPage';

import LoginPage from './pages/LoginPage';
import CareersPage from './pages/CareersPage';
import PublicJobDetailsPage from './pages/PublicJobDetailsPage';
import ApplyJobPage from './pages/ApplyJobPage';
import ApplicationSuccess from './pages/careers/ApplicationSuccess';
import VerifyEmailPage from './pages/careers/VerifyEmailPage';
import OfferLetterPage from './pages/careers/OfferLetterPage';
import EmployeeHome from './pages/employee/EmployeeHome';
import EmployeeLoginPage from './pages/employee/EmployeeLoginPage';
import ForgotPasswordPage from './pages/employee/ForgotPasswordPage';
import ResetPasswordPage from './pages/employee/ResetPasswordPage';

import DashboardPage from './pages/DashboardPage';
import JobsListPage from './pages/JobsListPage';
import JobFormPage from './pages/JobFormPage';
import JobDetailsPage from './pages/JobDetailsPage';
import CandidatesListPage from './pages/CandidatesListPage';
import CandidateProfilePage from './pages/CandidateProfilePage';
import CandidateComparisonPage from './pages/CandidateComparisonPage';
import PipelinePage from './pages/PipelinePage';
import InterviewsPage from './pages/InterviewsPage';
import ScheduleInterviewPage from './pages/ScheduleInterviewPage';
import InterviewDetailsPage from './pages/InterviewDetailsPage';
import FeedbackFormPage from './pages/FeedbackFormPage';
import OffersListPage from './pages/OffersListPage';
import OfferDetailsPage from './pages/OfferDetailsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import UsersPage from './pages/UsersPage';
import InquiriesPage from './pages/InquiriesPage';
import EmailsPage from './pages/EmailsPage';
import AuditLogsPage from './pages/AuditLogsPage';
import NotificationsPage from './pages/NotificationsPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Company Website */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<About />} />
              <Route path="/services" element={<Services />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/privacy" element={<LegalPage type="privacy" />} />
              <Route path="/terms" element={<LegalPage type="terms" />} />
            </Route>

            {/* Public Careers Portal */}
            <Route element={<CareersLayout />}>
              <Route path="/careers" element={<CareersPage />} />
              <Route path="/careers/jobs/:id" element={<PublicJobDetailsPage />} />
              <Route path="/careers/apply/:id" element={<ApplyJobPage />} />
              <Route path="/careers/success" element={<ApplicationSuccess />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/offer-letter/:id" element={<OfferLetterPage />} />
              {/* Backward-compatible job/apply aliases */}
              <Route path="/careers/:id" element={<PublicJobDetailsPage />} />
              <Route path="/careers/:id/apply" element={<ApplyJobPage />} />
            </Route>

            {/* Employee Portal Public Entry & Login */}
            <Route element={<EmployeeLayout />}>
              <Route path="/employee" element={<EmployeeHome />} />
              <Route path="/employee/login" element={<EmployeeLoginPage />} />
              <Route path="/employee/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/employee/reset-password" element={<ResetPasswordPage mode="reset" />} />
              <Route path="/employee/accept-invite" element={<ResetPasswordPage mode="invite" />} />
            </Route>
            <Route path="/login" element={<LoginPage />} />

            {/* Authenticated Internal ATS Routes */}
            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/employee/dashboard" element={<DashboardPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />

              <Route path="/jobs" element={<JobsListPage />} />
              <Route
                path="/jobs/new"
                element={
                  <ProtectedRoute roles={['admin', 'hr', 'manager']}>
                    <JobFormPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/jobs/:id/edit"
                element={
                  <ProtectedRoute roles={['admin', 'hr', 'manager']}>
                    <JobFormPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/jobs/:id" element={<JobDetailsPage />} />

              <Route path="/candidates" element={<CandidatesListPage />} />
              <Route
                path="/candidates/compare"
                element={
                  <ProtectedRoute roles={['admin', 'hr', 'manager']}>
                    <CandidateComparisonPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/candidates/:id" element={<CandidateProfilePage />} />

              <Route
                path="/pipeline"
                element={
                  <ProtectedRoute roles={['admin', 'hr', 'manager']}>
                    <PipelinePage />
                  </ProtectedRoute>
                }
              />

              <Route path="/interviews" element={<InterviewsPage />} />
              <Route
                path="/interviews/schedule"
                element={
                  <ProtectedRoute roles={['admin', 'hr']}>
                    <ScheduleInterviewPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/interviews/:id" element={<InterviewDetailsPage />} />
              <Route path="/interviews/:id/feedback" element={<FeedbackFormPage />} />

              <Route
                path="/offers"
                element={
                  <ProtectedRoute roles={['admin', 'hr']}>
                    <OffersListPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/offers/:id"
                element={
                  <ProtectedRoute roles={['admin', 'hr']}>
                    <OfferDetailsPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/analytics"
                element={
                  <ProtectedRoute roles={['admin', 'hr', 'manager']}>
                    <AnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/users"
                element={
                  <ProtectedRoute roles={['admin', 'hr']}>
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/inquiries"
                element={
                  <ProtectedRoute roles={['admin', 'hr']}>
                    <InquiriesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/audit-logs"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AuditLogsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/emails"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <EmailsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
