import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { getMe, logout, type MeUser } from './lib/auth-api';
import { AuthLoadingPage } from './components/AuthLoadingPage';

const DashboardPage = lazy(() =>
  import('./routes/DashboardPage').then((module) => ({ default: module.DashboardPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('./routes/ForgotPasswordPage').then((module) => ({ default: module.ForgotPasswordPage })),
);
const LoginPage = lazy(() =>
  import('./routes/LoginPage').then((module) => ({ default: module.LoginPage })),
);
const ResetPasswordPage = lazy(() =>
  import('./routes/ResetPasswordPage').then((module) => ({ default: module.ResetPasswordPage })),
);
const StudentsPage = lazy(() =>
  import('./routes/StudentsPage').then((module) => ({ default: module.StudentsPage })),
);
const StudentDetailPage = lazy(() =>
  import('./routes/StudentDetailPage').then((module) => ({ default: module.StudentDetailPage })),
);
const ImportPage = lazy(() =>
  import('./routes/ImportPage').then((module) => ({ default: module.ImportPage })),
);
const ContactsPage = lazy(() =>
  import('./routes/ContactsPage').then((module) => ({ default: module.ContactsPage })),
);
const ClassesPage = lazy(() =>
  import('./routes/ClassesPage').then((module) => ({ default: module.ClassesPage })),
);
const SubjectsPage = lazy(() =>
  import('./routes/SubjectsPage').then((module) => ({ default: module.SubjectsPage })),
);
const AttendancePage = lazy(() =>
  import('./routes/AttendancePage').then((module) => ({ default: module.AttendancePage })),
);
const AnnouncementsPage = lazy(() =>
  import('./routes/AnnouncementsPage').then((module) => ({ default: module.AnnouncementsPage })),
);
const LeavePage = lazy(() =>
  import('./routes/LeavePage').then((module) => ({ default: module.LeavePage })),
);
const CalendarPage = lazy(() =>
  import('./routes/CalendarPage').then((module) => ({ default: module.CalendarPage })),
);
const ServicesPage = lazy(() =>
  import('./routes/ServicesPage').then((module) => ({ default: module.ServicesPage })),
);
const ExamsPage = lazy(() =>
  import('./routes/ExamsPage').then((module) => ({ default: module.ExamsPage })),
);
const ExamTimetablePage = lazy(() =>
  import('./routes/ExamTimetablePage').then((module) => ({ default: module.ExamTimetablePage })),
);
const ReportCardsPage = lazy(() =>
  import('./routes/ReportCardsPage').then((module) => ({ default: module.ReportCardsPage })),
);
const ReportCardsClassPage = lazy(() =>
  import('./routes/ReportCardsClassPage').then((module) => ({ default: module.ReportCardsClassPage })),
);
const TimetablePage = lazy(() =>
  import('./routes/TimetablePage').then((module) => ({ default: module.TimetablePage })),
);
const LowAttendancePage = lazy(() =>
  import('./routes/LowAttendancePage').then((module) => ({ default: module.LowAttendancePage })),
);
const CertificatesPage = lazy(() =>
  import('./routes/CertificatesPage').then((module) => ({ default: module.CertificatesPage })),
);
const DocumentsPage = lazy(() =>
  import('./routes/DocumentsPage').then((module) => ({ default: module.DocumentsPage })),
);
const SchoolYearPage = lazy(() =>
  import('./routes/SchoolYearPage').then((module) => ({ default: module.SchoolYearPage })),
);
const StaffLeavePage = lazy(() =>
  import('./routes/StaffLeavePage').then((module) => ({ default: module.StaffLeavePage })),
);
const HealthPage = lazy(() =>
  import('./routes/HealthPage').then((module) => ({ default: module.HealthPage })),
);
const PickupsPage = lazy(() =>
  import('./routes/PickupsPage').then((module) => ({ default: module.PickupsPage })),
);
const MeetingsPage = lazy(() =>
  import('./routes/MeetingsPage').then((module) => ({ default: module.MeetingsPage })),
);
const MeetingDetailPage = lazy(() =>
  import('./routes/MeetingDetailPage').then((module) => ({ default: module.MeetingDetailPage })),
);
const BusPage = lazy(() =>
  import('./routes/BusPage').then((module) => ({ default: module.BusPage })),
);
const DriverPage = lazy(() =>
  import('./routes/DriverPage').then((module) => ({ default: module.DriverPage })),
);
const AiHelperPage = lazy(() =>
  import('./routes/AiHelperPage').then((module) => ({ default: module.AiHelperPage })),
);
const SafetyPage = lazy(() => import('./routes/SafetyPage').then((module) => ({ default: module.SafetyPage })));
const EmergencyPage = lazy(() =>
  import('./routes/EmergencyPage').then((module) => ({ default: module.EmergencyPage })),
);
const CopilotPage = lazy(() =>
  import('./routes/CopilotPage').then((module) => ({ default: module.CopilotPage })),
);
const PrivacyPage = lazy(() =>
  import('./routes/PrivacyPage').then((module) => ({ default: module.PrivacyPage })),
);
const FeesPage = lazy(() =>
  import('./routes/FeesPage').then((module) => ({ default: module.FeesPage })),
);
const FeesCollectionPage = lazy(() =>
  import('./routes/FeesCollectionPage').then((module) => ({ default: module.FeesCollectionPage })),
);
const SettingsPage = lazy(() =>
  import('./routes/SettingsPage').then((module) => ({ default: module.SettingsPage })),
);
const AccountPage = lazy(() =>
  import('./routes/AccountPage').then((module) => ({ default: module.AccountPage })),
);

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
      <Suspense fallback={<AuthLoadingPage />}>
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
          <Route path="/driver" element={<DriverPage />} />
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
            path="/admin/students/:studentId"
            element={
              user ? <StudentDetailPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/contacts"
            element={
              user ? <ContactsPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/import"
            element={
              user ? <ImportPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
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
          <Route
            path="/admin/attendance"
            element={
              user ? <AttendancePage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/announcements"
            element={
              user ? (
                <AnnouncementsPage user={user} onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/admin/leave"
            element={
              user ? <LeavePage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/calendar"
            element={
              user ? <CalendarPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/services"
            element={
              user ? <ServicesPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/timetable"
            element={
              user ? <TimetablePage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/low-attendance"
            element={
              user ? <LowAttendancePage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/certificates"
            element={user ? <CertificatesPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/admin/documents"
            element={user ? <DocumentsPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/admin/school-year"
            element={user ? <SchoolYearPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/admin/staff-leave"
            element={user ? <StaffLeavePage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/admin/health"
            element={user ? <HealthPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />}
          />
          <Route
            path="/admin/pickups"
            element={
              user ? <PickupsPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/meetings"
            element={
              user ? <MeetingsPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/meetings/:meetingId"
            element={
              user ? <MeetingDetailPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/exams"
            element={
              user ? <ExamsPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/exams/:examId/timetable"
            element={
              user ? <ExamTimetablePage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/exams/:examId/report-cards"
            element={
              user ? <ReportCardsPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/exams/:examId/report-cards/:divisionId"
            element={
              user ? <ReportCardsClassPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/fees"
            element={
              user ? <FeesPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/fees/collection"
            element={
              user ? <FeesCollectionPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/bus"
            element={
              user ? <BusPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/ai"
            element={
              user ? <AiHelperPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/safety"
            element={
              user ? <SafetyPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/emergency"
            element={
              user ? <EmergencyPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/copilot"
            element={
              user ? <CopilotPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/admin/privacy"
            element={
              user ? <PrivacyPage user={user} onLogout={handleLogout} /> : <Navigate to="/login" replace />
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
                <SettingsPage user={user} onLogout={handleLogout} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
