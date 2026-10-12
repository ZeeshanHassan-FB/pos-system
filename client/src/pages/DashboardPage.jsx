import { useEffect, useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import PropTypes from 'prop-types';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Edit2,
  Package,
  ReceiptText,
  Settings,
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { getGreeting } from '../utils/dashboard';
import SaleDetails from '../components/SaleDetailsModal';
import { apiFetch } from '../api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const DEFAULT_LOW_STOCK_THRESHOLD = 5;
const DEFAULT_SHOP_NAME = 'Spider Sports';

function getErrorMessage(response, body) {
  if (body?.error) return body.error;
  return `Request failed (${response.status})`;
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDayLabel(date) {
  return date.toLocaleDateString(undefined, { weekday: 'short' });
}

function getLastSevenDays(today = new Date()) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    return { key: dateKey(date), label: formatDayLabel(date), date };
  });
}

function isToday(value, today = new Date()) {
  return dateKey(new Date(value)) === dateKey(today);
}

function readableSaleId(saleId) {
  return saleId.length > 12 ? `…${saleId.slice(-8)}` : saleId;
}

export default function DashboardPage() {
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [lowStockThreshold, setLowStockThreshold] = useState(DEFAULT_LOW_STOCK_THRESHOLD);
  const [apiStatus, setApiStatus] = useState('checking');
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedSale, setSelectedSale] = useState(null);
  const [shopName, setShopName] = useState(DEFAULT_SHOP_NAME);
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const interval = window.setInterval(() => setCurrentTime(new Date()), 60000);
    return () => window.clearInterval(interval);
  }, []);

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
        setLowStockThreshold(settingsBody.lowStockThreshold);
        if (typeof settingsBody.shopName === 'string' && settingsBody.shopName.trim()) {
          setShopName(settingsBody.shopName.trim());
        }
        setApiStatus('online');
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setError(requestError.message);
          setApiStatus('offline');
        }
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  const todaySales = useMemo(() => sales.filter((sale) => isToday(sale.saleDate)), [sales]);
  const lowStockProducts = useMemo(
    () => products.filter((product) => product.stock <= lowStockThreshold),
    [lowStockThreshold, products],
  );
  const dailyRevenue = useMemo(() => {
    const days = getLastSevenDays();
    const revenueByDate = new Map(days.map((day) => [day.key, 0]));
    sales.forEach((sale) => {
      const key = dateKey(new Date(sale.saleDate));
      if (revenueByDate.has(key)) revenueByDate.set(key, revenueByDate.get(key) + sale.grandTotal);
    });
    return days.map((day) => ({ ...day, revenue: revenueByDate.get(day.key) }));
  }, [sales]);
  const maxRevenue = Math.max(...dailyRevenue.map((day) => day.revenue), 1);

  return (
    <div className="page">
      <header className="topbar">
        <div><span className="eyebrow">{shopName} workspace</span><h1>{getGreeting(currentTime)}, {shopName}</h1><p>Review sales, inventory, and store activity to keep your shop moving.</p></div>
        <div className="topbar-actions"><div className={`connection-pill connection-pill--${apiStatus}`}><Activity size={15} /><span>{apiStatus === 'online' ? 'Data connected' : apiStatus === 'offline' ? 'Data unavailable' : 'Loading data'}</span></div><NavLink className="icon-button" aria-label="Open settings" to="/settings"><Settings size={19} /></NavLink></div>
      </header>

      <section className="quick-actions" aria-label="Quick actions">
        <div><span className="eyebrow">Quick actions</span><h2>Move through your busiest tasks quickly.</h2></div>
        <div className="quick-actions-list">
          <NavLink className="primary-button" to="/billing"><BarChart3 size={16} /> New sale</NavLink>
          <NavLink className="secondary-button" to="/products?add=true"><Package size={16} /> Add product</NavLink>
          <NavLink className="secondary-button" to="/sales"><ReceiptText size={16} /> View sales</NavLink>
        </div>
      </section>

      {error && <div className="status-message status-message--error" role="alert"><Activity size={16} />{error}</div>}
      {isLoading ? <div className="dashboard-loading" role="status">Loading dashboard data…</div> : (
        <>
          <section className="section-heading"><div><h2>Store overview</h2><p>Live metrics from your products and completed sales.</p></div><span className="data-badge"><span className="data-badge-dot" />Live data</span></section>
          <section className="metrics-grid" aria-label="Store metrics">
            <MetricCard label="Today&apos;s sales" value={String(todaySales.length)} detail="Completed transactions today" icon={BarChart3} />
            <MetricCard label="Today&apos;s revenue" value={formatCurrency(todaySales.reduce((total, sale) => total + sale.grandTotal, 0))} detail="Revenue from today&apos;s sales" icon={ReceiptText} />
            <MetricCard label="Total products" value={String(products.length)} detail="Products in inventory" icon={Package} />
            <MetricCard label="Low stock products" value={String(lowStockProducts.length)} detail={`Stock of ${lowStockThreshold} or less`} icon={Boxes} />
          </section>

          <section className="dashboard-grid">
            <div className="panel dashboard-chart-panel">
              <div className="panel-heading"><div><h2>Revenue overview</h2><p>Daily revenue for the last 7 days</p></div></div>
              <div className="revenue-chart" aria-label="Daily revenue chart">
                {dailyRevenue.map((day) => (
                  <div className="revenue-bar-group" key={day.key}>
                    <span className="revenue-bar-value">{day.revenue ? formatCurrency(day.revenue) : ''}</span>
                    <div className="revenue-bar-track" role="img" tabIndex="0" title={`${day.label}: ${formatCurrency(day.revenue)}`} aria-label={`${day.label}: ${formatCurrency(day.revenue)}`}><div className="revenue-bar" style={{ height: `${Math.max((day.revenue / maxRevenue) * 100, day.revenue ? 8 : 0)}%` }} /></div>
                    <span className="revenue-bar-label">{day.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="panel recent-sales-panel">
              <div className="panel-heading"><div><h2>Recent sales</h2><p>Your latest completed transactions</p></div><NavLink to="/sales" className="text-link">View all <ArrowUpRight size={15} /></NavLink></div>
              {sales.length === 0 ? <DashboardEmpty icon={ReceiptText} title="No sales to show" description="Completed sales will appear here after checkout." /> : (
                <div className="recent-sales-list">
                  {sales.slice(0, 5).map((sale) => <button className="recent-sale" type="button" key={sale.saleId} onClick={() => setSelectedSale(sale)}><span><strong title={sale.saleId}>{readableSaleId(sale.saleId)}</strong><small>{new Date(sale.saleDate).toLocaleString()}</small></span><b>{formatCurrency(sale.grandTotal)}</b></button>)}
                </div>
              )}
            </div>
          </section>

          <section className="panel low-stock-panel">
            <div className="panel-heading"><div><h2>Inventory attention</h2><p>Products that need a restock</p></div><NavLink to="/products" className="text-link">View products <ArrowUpRight size={15} /></NavLink></div>
            {lowStockProducts.length === 0 ? <DashboardEmpty icon={Package} title="Inventory looks healthy" description="No products are currently at or below the low-stock threshold." /> : (
              <div className="low-stock-list">{lowStockProducts.map((product) => <div className="low-stock-item" key={product._id}><span><strong>{product.name}</strong><small>Restock soon</small></span><b>{product.stock} left</b><NavLink className="table-action" aria-label={`Edit ${product.name}`} to={`/products?edit=${product._id}`}><Edit2 size={14} /></NavLink></div>)}</div>
            )}
          </section>
        </>
      )}

      {selectedSale && <SaleDetails sale={selectedSale} onClose={() => setSelectedSale(null)} />}
    </div>
  );
}

function MetricCard({ label, value, detail, icon: Icon }) {
  return <article className="metric-card"><div className="metric-icon"><Icon size={19} /></div><span className="metric-label">{label}</span><strong className="metric-value">{value}</strong><span className="metric-detail">{detail}</span></article>;
}

function DashboardEmpty({ icon: Icon, title, description }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={21} /></div><h3>{title}</h3><p>{description}</p></div>;
}

MetricCard.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  detail: PropTypes.string.isRequired,
  icon: PropTypes.elementType.isRequired,
};

DashboardEmpty.propTypes = {
  icon: PropTypes.elementType.isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
};
