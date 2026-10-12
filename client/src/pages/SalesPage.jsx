import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Eye, ReceiptText, Search, X } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import SaleDetails from '../components/SaleDetailsModal';
import { apiFetch } from '../api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function getErrorMessage(response, body) {
  if (body?.error) return body.error;
  return `Request failed (${response.status})`;
}

function formatDateTime(value) {
  return new Date(value).toLocaleString();
}

function localDateValue(value) {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function SalesPage() {
  const [sales, setSales] = useState([]);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedSale, setSelectedSale] = useState(null);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiFetch(`${API_URL}/sales`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(getErrorMessage(response, body));
        return body;
      })
      .then(setSales)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  const filteredSales = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sales.filter((sale) => {
      const matchesSearch = !query || sale.saleId.toLowerCase().includes(query);
      const saleDate = localDateValue(sale.saleDate);
      const matchesFrom = !fromDate || saleDate >= fromDate;
      const matchesTo = !toDate || saleDate <= toDate;
      return matchesSearch && matchesFrom && matchesTo;
    });
  }, [fromDate, sales, search, toDate]);

  function clearFilters() {
    setSearch('');
    setFromDate('');
    setToDate('');
  }

  return (
    <div className="page">
      <header className="topbar products-topbar">
        <div>
          <span className="eyebrow">Records</span>
          <h1>Sales history</h1>
          <p>Review completed transactions and receipts.</p>
        </div>
        <div className="sales-count">{filteredSales.length} {filteredSales.length === 1 ? 'sale' : 'sales'}</div>
      </header>

      {error && <div className="status-message status-message--error" role="alert"><X size={16} />{error}</div>}

      <section className="panel sales-panel">
        <div className="panel-heading sales-heading">
          <div><h2>Completed sales</h2><p>Prices and totals are saved from the time of checkout.</p></div>
          <div className="sales-filters">
            <label className="search-field">
              <Search size={16} />
              <span className="sr-only">Search by sale ID</span>
              <input aria-label="Search by sale ID" placeholder="Search sale ID" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <label className="date-field">
              <CalendarDays size={15} />
              <span className="sr-only">From date</span>
              <input aria-label="From date" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
            </label>
            <label className="date-field">
              <CalendarDays size={15} />
              <span className="sr-only">To date</span>
              <input aria-label="To date" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
            </label>
            <button className="secondary-button" type="button" onClick={clearFilters} disabled={!search && !fromDate && !toDate}>Clear</button>
          </div>
        </div>

        {isLoading && <div className="table-state">Loading sales…</div>}
        {!isLoading && !error && filteredSales.length === 0 && (
          <div className="table-state">
            <div className="empty-icon"><ReceiptText size={21} /></div>
            <h3>{sales.length === 0 ? 'No sales yet' : 'No matching sales'}</h3>
            <p>{sales.length === 0 ? 'Completed checkouts will appear here.' : 'Try changing your search or date filters.'}</p>
          </div>
        )}
        {!isLoading && !error && filteredSales.length > 0 && (
          <div className="table-wrapper sales-table-wrapper">
            <table>
              <thead><tr><th>Sale ID</th><th>Date and time</th><th>Items</th><th>Quantity</th><th>Grand total</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {filteredSales.map((sale) => {
                  const totalQuantity = sale.items.reduce((total, item) => total + item.quantity, 0);
                  return (
                    <tr key={sale.saleId}>
                      <td className="sale-id">{sale.saleId}</td>
                      <td>{formatDateTime(sale.saleDate)}</td>
                      <td>{sale.items.length}</td>
                      <td>{totalQuantity}</td>
                      <td className="sale-total">{formatCurrency(sale.grandTotal)}</td>
                      <td><button className="table-action" type="button" aria-label={`View details for sale ${sale.saleId}`} onClick={() => setSelectedSale(sale)}><Eye size={14} /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedSale && (
        <SaleDetails
          sale={selectedSale}
          onClose={() => setSelectedSale(null)}
          onSaleUpdated={setSelectedSale}
        />
      )}
    </div>
  );
}
