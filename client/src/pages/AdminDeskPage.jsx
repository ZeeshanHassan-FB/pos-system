import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Boxes,
  LayoutDashboard,
  Package,
  ReceiptText,
  Settings,
  ShoppingCart,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import PropTypes from 'prop-types';
import { formatCurrency } from '../utils/formatters';
import { apiFetch } from '../api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const DEFAULT_LOW_STOCK_THRESHOLD = 5;

function getErrorMessage(response, body) {
  if (body?.error) return body.error;
  return `Request failed (${response.status})`;
}

function dateKey(value) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isToday(value) {
  return dateKey(value) === dateKey(new Date());
}

function readableSaleId(saleId) {
  return saleId.length > 12 ? `…${saleId.slice(-8)}` : saleId;
}

export default function AdminDeskPage() {
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [lowStockThreshold, setLowStockThreshold] = useState(DEFAULT_LOW_STOCK_THRESHOLD);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiFetch(`${API_URL}/products`, { signal: controller.signal }),
      apiFetch(`${API_URL}/sales`, { signal: controller.signal }),
      apiFetch(`${API_URL}/settings`, { signal: controller.signal }),
    ])
      .then(async ([productsResponse, salesResponse, settingsResponse]) => {
        const [productsBody, salesBody, settingsBody] = await Promise.all([
          productsResponse.json(),
          salesResponse.json(),
          settingsResponse.json(),
        ]);
        if (!productsResponse.ok) throw new Error(getErrorMessage(productsResponse, productsBody));
        if (!salesResponse.ok) throw new Error(getErrorMessage(salesResponse, salesBody));
        if (!settingsResponse.ok) throw new Error(getErrorMessage(settingsResponse, settingsBody));
        return [productsBody, salesBody, settingsBody];
      })
      .then(([productsBody, salesBody, settingsBody]) => {
        setProducts(productsBody);
        setSales(salesBody);
        setLowStockThreshold(Number.isInteger(settingsBody.lowStockThreshold)
          ? settingsBody.lowStockThreshold
          : DEFAULT_LOW_STOCK_THRESHOLD);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  const todaySales = useMemo(() => sales.filter((sale) => isToday(sale.saleDate)), [sales]);
  const todayRevenue = todaySales.reduce((total, sale) => total + sale.grandTotal, 0);
  const lowStockProducts = products.filter((product) => product.stock <= lowStockThreshold);

  return (
    <div className="page">
      <header className="topbar">
        <div>
          <span className="eyebrow">Management</span>
          <h1>Admin desk</h1>
          <p>Manage the store from one place.</p>
        </div>
        <div className="connection-pill connection-pill--online"><Activity size={15} /><span>Store manager</span></div>
      </header>

      {error && <div className="status-message status-message--error" role="alert"><Activity size={16} />{error}</div>}
      {isLoading ? <div className="dashboard-loading" role="status">Loading management overview…</div> : error ? <div className="dashboard-loading">Management overview is unavailable.</div> : (
        <>
          <section className="section-heading">
            <div><h2>Today&apos;s overview</h2><p>Live metrics from your inventory and completed sales.</p></div>
          </section>
          <section className="metrics-grid" aria-label="Admin desk metrics">
            <Metric label="Today&apos;s sales" value={String(todaySales.length)} detail="Completed transactions today" icon={ReceiptText} />
            <Metric label="Today&apos;s revenue" value={formatCurrency(todayRevenue)} detail="Revenue from today&apos;s sales" icon={ShoppingCart} />
            <Metric label="Total products" value={String(products.length)} detail="Products in inventory" icon={Package} />
            <Metric label="Low stock products" value={String(lowStockProducts.length)} detail={`Stock of ${lowStockThreshold} or less`} icon={Boxes} />
          </section>

          <section className="admin-desk-grid">
            <div className="panel">
              <div className="panel-heading"><div><h2>Quick links</h2><p>Jump to a key workspace.</p></div></div>
              <div className="admin-quick-links">
                <QuickLink to="/products" icon={Package} label="Products" />
                <QuickLink to="/billing" icon={ShoppingCart} label="Billing" />
                <QuickLink to="/sales" icon={ReceiptText} label="Sales history" />
                <QuickLink to="/" icon={LayoutDashboard} label="Dashboard" />
                <QuickLink to="/settings" icon={Settings} label="Settings" />
              </div>
            </div>
            <div className="panel">
              <div className="panel-heading"><div><h2>Recent activity</h2><p>Latest completed sales</p></div><NavLink to="/sales" className="text-link">View all <ArrowUpRight size={15} /></NavLink></div>
              {sales.length === 0 ? <div className="admin-empty">No completed sales yet.</div> : (
                <div className="recent-sales-list">
                  {sales.slice(0, 5).map((sale) => (
                    <div className="recent-sale" key={sale.saleId}>
                      <span><strong title={sale.saleId}>{readableSaleId(sale.saleId)}</strong><small>{new Date(sale.saleDate).toLocaleString()}</small></span>
                      <b>{formatCurrency(sale.grandTotal)}</b>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Metric({ label, value, detail, icon: Icon }) {
  return <article className="metric-card"><div className="metric-icon"><Icon size={19} /></div><span className="metric-label">{label}</span><strong className="metric-value">{value}</strong><span className="metric-detail">{detail}</span></article>;
}

function QuickLink({ to, icon: Icon, label }) {
  return <NavLink className="admin-quick-link" to={to}><Icon size={18} /><span>{label}</span><ArrowUpRight size={14} /></NavLink>;
}

Metric.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  detail: PropTypes.string.isRequired,
  icon: PropTypes.elementType.isRequired,
};

QuickLink.propTypes = {
  to: PropTypes.string.isRequired,
  icon: PropTypes.elementType.isRequired,
  label: PropTypes.string.isRequired,
};
