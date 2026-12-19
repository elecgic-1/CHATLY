import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ChatlyLogo } from '../components/common/ChatlyLogo';
import { logoutCurrentUser } from '../services/auth/authService';

const LandingPage = lazy(() => import('../pages/LandingPage/LandingPage'));
const RegisterPage = lazy(() => import('../pages/Register/RegisterPage'));
const EmailVerificationPage = lazy(() => import('../pages/EmailVerification/EmailVerificationPage'));
const CompleteProfilePage = lazy(() => import('../pages/CompleteProfile/CompleteProfilePage'));
const LoginPage = lazy(() => import('../pages/Login/LoginPage'));
const ForgotPasswordPage = lazy(() => import('../pages/ForgotPassword/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('../pages/ResetPassword/ResetPasswordPage'));
const MainChatPage = lazy(() => import('../pages/MainChat/MainChatPage'));
const ProfilePage = lazy(() => import('../pages/Profile/ProfilePage'));
const UserSearchPage = lazy(() => import('../pages/UserSearch/UserSearchPage'));
const GroupChatPage = lazy(() => import('../pages/GroupChat/GroupChatPage'));
const SettingsPage = lazy(() => import('../pages/Settings/SettingsPage'));
const PrivacySettingsPage = lazy(() => import('../pages/Settings/PrivacySettingsPage'));
const NotificationsPage = lazy(() => import('../pages/Notifications/NotificationsPage'));
const AdminPage = lazy(() => import('../pages/Admin/AdminPage'));
const NotFoundPage = lazy(() => import('../pages/NotFound/NotFoundPage'));

function FullScreenLoader() {
  return (
    <div className="min-h-dvh bg-[#F7F7F5] dark:bg-[#111110] flex flex-col items-center justify-center gap-4">
      <ChatlyLogo size="lg" />
      <div className="w-7 h-7 rounded-full border-2 border-[#2563EB] dark:border-[#60A5FA] border-t-transparent animate-spin" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, needsProfileCompletion, banRecord, isAdmin } = useAuth();
  if (!authReady) return <FullScreenLoader />;
  if (!firebaseUser) return <Navigate to="/login" replace />;
  if (banRecord && !isAdmin) {
    return (
      <div className="min-h-dvh bg-[#ECECE8] dark:bg-[#090908] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-6 text-center space-y-4 shadow-xl">
          <ChatlyLogo size="md" className="mx-auto" />
          <h1 className="font-display text-xl font-semibold text-[#141413] dark:text-[#F5F4F0]">
            Account suspended
          </h1>
          <p className="text-sm text-[#6E6E68] dark:text-[#9A9A92] leading-relaxed">
            {banRecord.reason || 'Your account has been suspended by an administrator.'}
          </p>
          <button
            type="button"
            onClick={() => logoutCurrentUser()}
            className="px-5 py-2.5 rounded-xl bg-[#141413] dark:bg-[#F5F4F0] text-white dark:text-[#141413] text-sm font-semibold cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }
  if (needsProfileCompletion) return <Navigate to="/complete-profile" replace />;
  return <>{children}</>;
}

function GuestOnlyRoute({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, needsProfileCompletion } = useAuth();
  if (!authReady) return <FullScreenLoader />;
  if (firebaseUser) {
    return <Navigate to={needsProfileCompletion ? '/complete-profile' : '/chat'} replace />;
  }
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/register"
          element={
            <GuestOnlyRoute>
              <RegisterPage />
            </GuestOnlyRoute>
          }
        />
        <Route path="/verify-email" element={<EmailVerificationPage />} />
        <Route path="/complete-profile" element={<CompleteProfilePage />} />
        <Route
          path="/login"
          element={
            <GuestOnlyRoute>
              <LoginPage />
            </GuestOnlyRoute>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <GuestOnlyRoute>
              <ForgotPasswordPage />
            </GuestOnlyRoute>
          }
        />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Protected Authenticated Routes */}
        <Route
          path="/chat"
          element={
            <ProtectedRoute>
              <MainChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/chat/:conversationId"
          element={
            <ProtectedRoute>
              <MainChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/search"
          element={
            <ProtectedRoute>
              <UserSearchPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/groups"
          element={
            <ProtectedRoute>
              <GroupChatPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings/privacy"
          element={
            <ProtectedRoute>
              <PrivacySettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <AdminPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
