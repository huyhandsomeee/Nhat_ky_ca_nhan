import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import SiteLayout from './components/layout/SiteLayout';
import AppRoutes from './routes/AppRoutes';

export default function App() {
  return <BrowserRouter>
    <AuthProvider>
      <SiteLayout><AppRoutes /></SiteLayout>
    </AuthProvider>
  </BrowserRouter>;
}
