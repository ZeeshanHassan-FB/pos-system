import { Route, Routes } from 'react-router-dom';
import { Package, ReceiptText, Settings, ShoppingCart } from 'lucide-react';
import AppLayout from './components/AppLayout';
import DashboardPage from './pages/DashboardPage';
import ModulePlaceholder from './components/ModulePlaceholder';
import NotFoundPage from './pages/NotFoundPage';

function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/products" element={<ModulePlaceholder eyebrow="Catalog" title="Products" description="Manage the products available in your store." icon={Package} />} />
        <Route path="/billing" element={<ModulePlaceholder eyebrow="Point of sale" title="Billing" description="Build a fast, focused checkout workflow." icon={ShoppingCart} />} />
        <Route path="/sales" element={<ModulePlaceholder eyebrow="Records" title="Sales history" description="Review completed transactions and receipts." icon={ReceiptText} />} />
        <Route path="/settings" element={<ModulePlaceholder eyebrow="Workspace" title="Settings" description="Configure store preferences and workspace options." icon={Settings} />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default App;
