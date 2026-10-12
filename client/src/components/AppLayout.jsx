import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  CircleHelp,
  ClipboardPenLine,
  Tags,
  LayoutDashboard,
  Menu,
  Package,
  ReceiptText,
  History,
  Settings,
  ShoppingCart,
  Store,
  ClipboardList,
  X,
} from 'lucide-react';
import { apiFetch } from '../api';
import { useAuth } from '../auth/useAuth';
import SpiderMark from './SpiderMark';

const DEFAULT_SHOP_NAME = 'Spider Sports';

const navigation = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Products', to: '/products', icon: Package },
  { label: 'Categories', to: '/categories', icon: Tags },
  { label: 'Billing', to: '/billing', icon: ShoppingCart },
  { label: 'Sales history', to: '/sales', icon: ReceiptText },
];

export default function AppLayout() {
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [isGuideOpen, setGuideOpen] = useState(false);
  const [shopName, setShopName] = useState(DEFAULT_SHOP_NAME);
  const [logoutError, setLogoutError] = useState('');
  const { user, logout } = useAuth();
  const visibleNavigation = user?.role === 'admin'
    ? [...navigation, { label: 'Stock movements', to: '/stock-movements', icon: History }, { label: 'Suppliers', to: '/suppliers', icon: Store }, { label: 'Purchases', to: '/purchases', icon: ClipboardList }]
    : navigation;

  useEffect(() => {
    const controller = new AbortController();
    apiFetch('/settings', { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body?.error || `Request failed (${response.status})`);
        return body;
      })
      .then((settings) => {
        if (typeof settings.shopName === 'string' && settings.shopName.trim()) {
          setShopName(settings.shopName.trim());
        }
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          // Keep the default brand visible while the rest of the application reports API failures.
        }
      });

    return () => controller.abort();
  }, []);

  async function handleLogout() {
    setLogoutError('');
    try {
      await logout();
    } catch (error) {
      setLogoutError(error.message);
    }
  }

  useEffect(() => {
    if (!isGuideOpen) return undefined;
    function closeOnEscape(event) {
      if (event.key === 'Escape') setGuideOpen(false);
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [isGuideOpen]);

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
          <div className="brand-mark"><SpiderMark size={22} /></div>
          <div className="brand-copy"><strong>{shopName}</strong><span>POS workspace</span></div>
          <button className="sidebar-close" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}>
            <X size={19} />
          </button>
        </div>
        <nav className="primary-nav" aria-label="Primary navigation">
          <span className="nav-label">Inventory</span>
          {visibleNavigation.map(({ label, to, icon: Icon }) => (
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
          <button className="help-card" type="button" onClick={() => setGuideOpen(true)}>
            <CircleHelp size={18} />
            <span><strong>Need a hand?</strong><span>Read the setup guide</span></span>
          </button>
          {user?.role === 'admin' && <NavLink to="/settings" className={({ isActive }) => `nav-link ${isActive ? 'nav-link--active' : ''}`} onClick={() => setSidebarOpen(false)}>
            <Settings size={18} /><span>Settings</span>
          </NavLink>}
          {user?.role === 'admin' && <NavLink to="/admin-desk" className={({ isActive }) => `profile profile-link ${isActive ? 'profile--active' : ''}`} onClick={() => setSidebarOpen(false)}>
            <div className="avatar"><ClipboardPenLine size={15} /></div><div><strong>{user.displayName}</strong><span>{user.role}</span></div><span className="status-dot" />
          </NavLink>}
          <button type="button" className="logout-button" onClick={handleLogout}>Sign out</button>
        </div>
      </aside>
      <main className="main-content">{logoutError && <div className="status-message status-message--error" role="alert">{logoutError}</div>}<Outlet /></main>
      {isGuideOpen && (
        <div className="guide-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setGuideOpen(false);
        }}>
          <section className="guide-modal" role="dialog" aria-modal="true" aria-labelledby="setup-guide-title">
            <div className="guide-header">
              <div><span className="eyebrow">Getting started</span><h2 id="setup-guide-title">Setup guide</h2><p>Follow these steps to get your sports shop ready.</p></div>
              <button className="icon-button" type="button" aria-label="Close setup guide" onClick={() => setGuideOpen(false)}><X size={18} /></button>
            </div>
            <ol className="guide-steps">
              <li><strong>Add categories</strong><span>Create product groups such as Football, Apparel, or Equipment.</span><NavLink to="/categories" onClick={() => setGuideOpen(false)}>Open Categories</NavLink></li>
              <li><strong>Add products and assign categories</strong><span>Enter the name, price, stock, and choose a category when creating a product.</span><NavLink to="/products?add=true" onClick={() => setGuideOpen(false)}>Add a product</NavLink></li>
              <li><strong>Manage product stock</strong><span>Edit a product whenever stock or pricing changes; low and empty stock badges are shown in the catalog.</span><NavLink to="/products" onClick={() => setGuideOpen(false)}>Manage Products</NavLink></li>
              <li><strong>Create a bill and complete checkout</strong><span>Find products in Billing, add them to the cart, adjust quantities, and complete the sale.</span><NavLink to="/billing" onClick={() => setGuideOpen(false)}>Open Billing</NavLink></li>
              <li><strong>View sales history</strong><span>Review completed transactions and open a sale for its details.</span><NavLink to="/sales" onClick={() => setGuideOpen(false)}>View Sales history</NavLink></li>
              <li><strong>Configure shop details</strong><span>Update your shop name, contact information, receipt currency, and paper size.</span><NavLink to="/settings" onClick={() => setGuideOpen(false)}>Open Settings</NavLink></li>
            </ol>
            <button className="secondary-button guide-close-button" type="button" onClick={() => setGuideOpen(false)}>Close guide</button>
          </section>
        </div>
      )}
    </div>
  );
}
