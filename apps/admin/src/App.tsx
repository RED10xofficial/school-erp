import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { getMe, logout, type MeUser } from './lib/auth-api';
import { AccountPage } from './routes/AccountPage';
import { AuthLoadingPage, DashboardPage } from './routes/DashboardPage';
import { ForgotPasswordPage } from './routes/ForgotPasswordPage';
import { LoginPage } from './routes/LoginPage';
import { ResetPasswordPage } from './routes/ResetPasswordPage';
import { StudentsPage } from './routes/StudentsPage';
import { ContactsPage } from './routes/ContactsPage';
import { ClassesPage } from './routes/ClassesPage';
import { SubjectsPage } from './routes/SubjectsPage';

function isAdminWebUser(user: MeUser): boolean {
  return user.roles.includes('Admin');
}

export function App() {
  const [user, setUser] = useState<MeUser | null>(null);
  const [ready, setReady] = useState(false);

  const refreshSession = useCallback(async () => {
    const result = await getMe();
    if (result.ok && result.body.user && isAdminWebUser(result.body.user)) {
      setUser(result.body.user);
      return true;
    }
    if (result.ok) {
      await logout();
    }
    setUser(null);
    return false;
  }, []);

  useEffect(() => {
    refreshSession().finally(() => setReady(true));
  }, [refreshSession]);

  async function handleLogout() {
    await logout();
    setUser(null);
  }

  if (!ready) {
    return <AuthLoadingPage />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            user ? (
              <Navigate to="/" replace />
            ) : (
              <LoginPage
                onSuccess={async (loggedInUser) => {
                  if (isAdminWebUser(loggedInUser)) {
                    setUser(loggedInUser);
                    return;
                  }
                  await logout();
                  setUser(null);
                }}
              />
            )
          }
        />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route
          path="/"
          element={
            user ? (
              <DashboardPage user={user} onLogout={handleLogout} />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/admin/students"
          element={
            user ? <StudentsPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
          }
        />
        <Route
          path="/admin/contacts"
          element={
            user ? <ContactsPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
          }
        />
        <Route
          path="/admin/classes"
          element={
            user ? <ClassesPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
          }
        />
        <Route
          path="/admin/subjects"
          element={
            user ? <SubjectsPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
          }
        />
        <Route path="/admin/assignments" element={<Navigate to="/admin/classes" replace />} />
        <Route
          path="/admin/profile"
          element={
            user ? (
              <AccountPage user={user} onLogout={handleLogout} pageKey="shell.page.profile" />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route
          path="/admin/settings"
          element={
            user ? (
              <AccountPage user={user} onLogout={handleLogout} pageKey="shell.page.settings" />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        />
        <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
