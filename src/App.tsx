import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { BookingsProvider } from './lib/bookings';
import { Layout } from './components/Layout';
import { Spinner, ToastProvider } from './components/ui';
import { Background } from './components/Background';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { CalendarPage } from './pages/CalendarPage';
import { StaysPage } from './pages/StaysPage';
import { AccountPage } from './pages/AccountPage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { UsersPage } from './pages/admin/UsersPage';
import { RecipientsPage } from './pages/admin/RecipientsPage';
import { SettingsPage } from './pages/admin/SettingsPage';
import { EmailLogPage } from './pages/admin/EmailLogPage';
import { HistoryPage } from './pages/admin/HistoryPage';
import { TaxListPage } from './pages/admin/TaxListPage';
import { DocumentsPage } from './pages/admin/DocumentsPage';

function Gate() {
  const { loading, session, profile, isAdmin } = useAuth();

  if (loading || (session && !profile)) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-ice-100">
        <Background name="login" intensity="strong" />
        <Spinner className="h-7 w-7" label="Wird geladen …" />
      </div>
    );
  }

  // Ohne gültige Anmeldung ist ausschließlich die Anmeldemaske erreichbar.
  if (!session || !profile) return <LoginPage />;

  return (
    <BookingsProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="kalender" element={<CalendarPage />} />
          <Route path="aufenthalte" element={<StaysPage />} />
          <Route path="konto" element={<AccountPage />} />
          {isAdmin && (
            <Route path="verwaltung" element={<AdminLayout />}>
              <Route index element={<Navigate to="benutzer" replace />} />
              <Route path="benutzer" element={<UsersPage />} />
              <Route path="empfaenger" element={<RecipientsPage />} />
              <Route path="einstellungen" element={<SettingsPage />} />
              <Route path="versandprotokoll" element={<EmailLogPage />} />
              <Route path="verlauf" element={<HistoryPage />} />
              <Route path="zweitwohnungssteuer" element={<TaxListPage />} />
              <Route path="dokumente" element={<DocumentsPage />} />
            </Route>
          )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BookingsProvider>
  );
}

export default function App() {
  return (
    <HashRouter>
      <ToastProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </ToastProvider>
    </HashRouter>
  );
}
