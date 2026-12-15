import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import SiteLayout from '../components/layout/SiteLayout';
import { Loading, NotFound } from '../components/ui';
import AdminUsersPage from '../pages/AdminUsersPage';
import BlockedUsersPage from '../pages/BlockedUsersPage';
import EntryDetailPage from '../pages/EntryDetailPage';
import EntryFormPage from '../pages/EntryFormPage';
import ExplorePage from '../pages/ExplorePage';
import LoginPage from '../pages/LoginPage';
import MyDiaryPage from '../pages/MyDiaryPage';
import MyProfilePage from '../pages/MyProfilePage';
import PublicProfilePage from '../pages/PublicProfilePage';
import ProfileSetupPage from '../pages/ProfileSetupPage';
import SavedEntriesPage from '../pages/SavedEntriesPage';
import WritersPage from '../pages/WritersPage';

export default function AppRoutes() {
  const { user, loading } = useAuth();

  return <Routes>
    <Route path="/admin" element={<AdminUsersPage />} />
    <Route element={<SiteLayout><Outlet /></SiteLayout>}>
      <Route path="/" element={loading ? <Loading /> : <Navigate to={user ? (user.role === 'admin' ? '/admin' : '/my-diary') : '/explore'} replace />} />
      <Route path="/explore" element={<ExplorePage />} />
      <Route path="/writers" element={<WritersPage />} />
      <Route path="/explore/:id" element={<EntryDetailPage publicPage />} />
      <Route path="/people/:id" element={<PublicProfilePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/setup-profile" element={<PrivateRoute><ProfileSetupPage /></PrivateRoute>} />
      <Route path="/profile" element={<PrivateRoute><MyProfilePage /></PrivateRoute>} />
      <Route path="/blocked" element={<PrivateRoute><BlockedUsersPage /></PrivateRoute>} />
      <Route path="/my-diary" element={<PrivateRoute><MyDiaryPage /></PrivateRoute>} />
      <Route path="/saved" element={<PrivateRoute><SavedEntriesPage /></PrivateRoute>} />
      <Route path="/entries/new" element={<PrivateRoute><EntryFormPage /></PrivateRoute>} />
      <Route path="/entries/:id/edit" element={<PrivateRoute><EntryFormPage /></PrivateRoute>} />
      <Route path="/entries/:id" element={<PrivateRoute><EntryDetailPage /></PrivateRoute>} />
      <Route path="*" element={<NotFound />} />
    </Route>
  </Routes>;
}

function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (user.needsProfileSetup && location.pathname !== '/setup-profile') {
    return <Navigate to="/setup-profile" replace />;
  }
  return children;
}
