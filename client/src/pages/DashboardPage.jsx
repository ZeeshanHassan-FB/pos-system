import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import PropTypes from 'prop-types';
import { Activity, ArrowUpRight, BarChart3, Boxes, Package, ReceiptText, Settings, ShoppingCart } from 'lucide-react';
import EmptyState from '../components/EmptyState';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export default function DashboardPage() {
  const [apiStatus, setApiStatus] = useState('checking');

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/health`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Health check failed');
        return response.json();
      })
      .then(() => setApiStatus('online'))
      .catch((error) => {
        if (error.name !== 'AbortError') setApiStatus('offline');
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="page">
      <header className="topbar">
        <div><span className="eyebrow">Workspace</span><h1>Good morning</h1><p>Here is what is happening in your store today.</p></div>
        <div className="topbar-actions"><div className={`connection-pill connection-pill--${apiStatus}`}><Activity size={15} /><span>{apiStatus === 'online' ? 'API connected' : apiStatus === 'offline' ? 'API unavailable' : 'Checking API'}</span></div><NavLink className="icon-button" aria-label="Open settings" to="/settings"><Settings size={19} /></NavLink></div>
      </header>
      <section className="welcome-banner" aria-label="Getting started">
        <div><span className="banner-kicker">Your workspace is ready</span><h2>A clear view of every sale starts here.</h2><p>Connect your catalog and start building a reliable checkout flow.</p></div>
        <div className="banner-illustration"><ShoppingCart size={42} strokeWidth={1.2} /><span /></div>
      </section>
      <section className="section-heading"><div><h2>Store overview</h2><p>Live business metrics will appear once your catalog is connected.</p></div><span className="data-badge"><span className="data-badge-dot" />No data yet</span></section>
      <section className="metrics-grid" aria-label="Store metrics">
        <MetricCard label="Today's sales" value="—" detail="No transactions recorded" icon={BarChart3} />
        <MetricCard label="Transactions" value="—" detail="No transactions recorded" icon={ReceiptText} />
        <MetricCard label="Products" value="—" detail="Catalog not connected" icon={Package} />
        <MetricCard label="Low stock items" value="—" detail="Catalog not connected" icon={Boxes} />
      </section>
      <section className="content-grid">
        <div className="panel"><div className="panel-heading"><div><h2>Recent sales</h2><p>Your latest completed transactions</p></div><NavLink to="/sales" className="text-link">View all <ArrowUpRight size={15} /></NavLink></div><EmptyState icon={ReceiptText} title="No sales to show" description="Completed sales will appear here once your checkout is connected." /></div>
        <div className="panel"><div className="panel-heading"><div><h2>Inventory attention</h2><p>Products that need a restock</p></div><NavLink to="/products" className="text-link">View products <ArrowUpRight size={15} /></NavLink></div><EmptyState icon={Package} title="No inventory data" description="Low-stock alerts will appear here when products are added." /></div>
      </section>
    </div>
  );
}

function MetricCard({ label, value, detail, icon: Icon }) {
  return <article className="metric-card"><div className="metric-icon"><Icon size={19} /></div><span className="metric-label">{label}</span><strong className="metric-value">{value}</strong><span className="metric-detail">{detail}</span></article>;
}

MetricCard.propTypes = {
  label: PropTypes.string.isRequired,
  value: PropTypes.string.isRequired,
  detail: PropTypes.string.isRequired,
  icon: PropTypes.elementType.isRequired,
};
