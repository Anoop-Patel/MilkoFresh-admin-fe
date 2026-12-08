import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/Login';
import { DashboardPage } from './pages/Dashboard';
import { DeliveriesPage } from './pages/Deliveries';
import { DemandPage } from './pages/Demand';
import { CustomersPage } from './pages/Customers';
import { CustomerDetailPage } from './pages/CustomerDetail';
import { ProductsPage } from './pages/Products';
import { RidersPage } from './pages/Riders';
import { OffersPage } from './pages/Offers';
import { ComplaintsPage } from './pages/Complaints';
import { ReportsPage } from './pages/Reports';
import { FinancePage } from './pages/Finance';
import { SettingsPage } from './pages/Settings';
import { RiderOpsPage } from './pages/RiderOps';
import { LoyaltyPage } from './pages/Loyalty';
import { AuditPage } from './pages/Audit';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="deliveries" element={<DeliveriesPage />} />
          <Route path="demand" element={<DemandPage />} />
          <Route path="customers" element={<CustomersPage />} />
          <Route path="customers/:id" element={<CustomerDetailPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="riders" element={<RidersPage />} />
          <Route path="offers" element={<OffersPage />} />
          <Route path="complaints" element={<ComplaintsPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="finance" element={<FinancePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="rider-performance" element={<RiderOpsPage />} />
          <Route path="loyalty" element={<LoyaltyPage />} />
          <Route path="audit" element={<AuditPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
