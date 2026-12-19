import React, { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ChatlyLogo } from '../components/common/ChatlyLogo';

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
const NotFoundPage = lazy(() => import('../pages/NotFound/NotFoundPage'));

function FullScreenLoader() {
  return (
    <div className="min-h-screen bg-[#F7F7F5] dark:bg-[#111110] flex flex-col items-center justify-center gap-4">
      <ChatlyLogo size="lg" />
      <div className="w-7 h-7 rounded-full border-2 border-[#E5482E] dark:border-[#F06047] border-t-transparent animate-spin" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, needsProfileCompletion } = useAuth();
  if (!authReady) return <FullScreenLoader />;
  if (!firebaseUser) return <Navigate to="/login" replace />;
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
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
