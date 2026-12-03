import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Villains from './pages/Villains';
import VillainDetail from './pages/VillainDetail';
import Incidents from './pages/Incidents';
import Network from './pages/Network';
import ThreatMap from './pages/ThreatMap';
import Admin from './pages/Admin';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster position="top-right" toastOptions={{ style: { background: '#1a1511', color: '#e7e5e4', border: '1px solid #ff7a0d55' }, success: { iconTheme: { primary: '#ff7a0d', secondary: '#120f0c' } } }} />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="villains" element={<Villains />} />
              <Route path="villains/:id" element={<VillainDetail />} />
              <Route path="incidents" element={<Incidents />} />
              <Route path="network" element={<Network />} />
              <Route path="map" element={<ThreatMap />} />
              <Route element={<ProtectedRoute adminOnly />}>
                <Route path="admin" element={<Admin />} />
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
