import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  Boxes,
  CircleHelp,
  ClipboardPenLine,
  Tags,
  LayoutDashboard,
  Menu,
  Package,
  ReceiptText,
  Settings,
  ShoppingCart,
  X,
} from 'lucide-react';

const navigation = [
  { label: 'Overview', to: '/', icon: LayoutDashboard },
  { label: 'Products', to: '/products', icon: Package },
  { label: 'Categories', to: '/categories', icon: Tags },
  { label: 'Billing', to: '/billing', icon: ShoppingCart },
  { label: 'Sales history', to: '/sales', icon: ReceiptText },
];

export default function AppLayout() {
  const [isSidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="app-shell">
      <button className="mobile-menu-button" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}>
        <Menu size={20} />
      </button>
      {isSidebarOpen && (
        <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />
      )}
      <aside className={`sidebar ${isSidebarOpen ? 'sidebar--open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><Boxes size={21} strokeWidth={2.4} /></div>
          <div><strong>counterpoint</strong><span>POS workspace</span></div>
          <button className="sidebar-close" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}>
            <X size={19} />
          </button>
        </div>
        <nav className="primary-nav" aria-label="Primary navigation">
          <span className="nav-label">Inventory</span>
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="help-card">
            <CircleHelp size={18} />
            <span><strong>Need a hand?</strong><span>Read the setup guide</span></span>
          </div>
          <NavLink to="/settings" className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`} onClick={() => setSidebarOpen(false)}>
            <Settings size={18} /><span>Settings</span>
          </NavLink>
          <NavLink to="/admin-desk" className={({ isActive }) => `profile profile-link ${isActive ? 'profile--active' : ''}`} onClick={() => setSidebarOpen(false)}>
            <div className="avatar"><ClipboardPenLine size={15} /></div><div><strong>Admin desk</strong><span>Store manager</span></div><span className="status-dot" />
          </NavLink>
        </div>
      </aside>
      <main className="main-content"><Outlet /></main>
    </div>
  );
}
