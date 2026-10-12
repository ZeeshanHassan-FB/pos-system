import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, History, X } from 'lucide-react';
import { apiFetch } from '../api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const PAGE_SIZE = 10;

function getErrorMessage(response, body) {
  if (body?.error) return body.error;
  return `Request failed (${response.status})`;
}

function formatDateTime(value) {
  return new Date(value).toLocaleString();
}

function movementLabel(type) {
  return type === 'sale' ? 'Sale' : type === 'purchase' ? 'Purchase' : type === 'return' ? 'Return' : type === 'initial' ? 'Initial stock' : 'Adjustment';
}

function movementClass(movement) {
  if (movement.movementType === 'sale' || movement.quantity < 0) return 'stock-movement-badge--decrease';
  return 'stock-movement-badge--increase';
}

export default function StockMovementsPage() {
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiFetch(`${API_URL}/products`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(getErrorMessage(response, body));
        return body;
      })
      .then(setProducts)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (selectedProduct) params.set('productId', selectedProduct);

    setLoading(true);
    setError('');
    apiFetch(`${API_URL}/stock-movements?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(getErrorMessage(response, body));
        return body;
      })
      .then((body) => {
        setMovements(body.movements);
        setPagination(body.pagination);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [page, selectedProduct]);

  function changeProduct(event) {
    setSelectedProduct(event.target.value);
    setPage(1);
  }

  const productNames = new Map(products.map((product) => [String(product._id), product.name]));
  const hasPages = pagination.totalPages > 1;

  return (
    <div className="page">
      <header className="topbar products-topbar">
        <div>
          <span className="eyebrow">Inventory records</span>
          <h1>Stock movement history</h1>
          <p>Track every initial stock entry, adjustment, and completed sale.</p>
        </div>
        <div className="sales-count">{pagination.total} {pagination.total === 1 ? 'movement' : 'movements'}</div>
      </header>

      {error && <div className="status-message status-message--error" role="alert"><X size={16} />{error}</div>}

      <section className="panel stock-movements-panel">
        <div className="panel-heading stock-movements-heading">
          <div><h2>Inventory activity</h2><p>Showing the latest stock changes first.</p></div>
          <label className="category-filter stock-movement-filter">
            <span>Product</span>
            <select aria-label="Filter stock movements by product" value={selectedProduct} onChange={changeProduct}>
              <option value="">All products</option>
              {products.map((product) => <option key={product._id} value={product._id}>{product.name}</option>)}
            </select>
          </label>
        </div>

        {isLoading && <div className="table-state" role="status">Loading stock movements…</div>}
        {!isLoading && !error && movements.length === 0 && (
          <div className="table-state">
            <div className="empty-icon"><History size={21} /></div>
            <h3>{selectedProduct ? 'No movements for this product' : 'No stock movements yet'}</h3>
            <p>Stock activity will appear here as products are added, adjusted, or sold.</p>
          </div>
        )}
        {!isLoading && !error && movements.length > 0 && (
          <>
            <div className="table-wrapper stock-movements-table-wrapper">
              <table>
                <thead>
                  <tr><th>Product</th><th>Type</th><th>Change</th><th>Before</th><th>After</th><th>Reason</th><th>Date</th></tr>
                </thead>
                <tbody>
                  {movements.map((movement) => (
                    <tr key={movement._id || `${movement.productId}-${movement.createdAt}`}>
                      <td className="product-name">{productNames.get(String(movement.productId)) || 'Unknown product'}</td>
                      <td><span className={`stock-movement-badge ${movementClass(movement)}`}>{movementLabel(movement.movementType)}</span></td>
                      <td className={`stock-movement-change ${movement.quantity < 0 ? 'stock-movement-change--decrease' : 'stock-movement-change--increase'}`}>
                        {movement.quantity > 0 ? '+' : ''}{movement.quantity}
                      </td>
                      <td>{movement.stockBefore}</td>
                      <td>{movement.stockAfter}</td>
                      <td>{movement.reason || '—'}</td>
                      <td>{formatDateTime(movement.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {hasPages && (
              <div className="stock-movement-pagination" aria-label="Stock movement pagination">
                <span>Page {pagination.page} of {pagination.totalPages}</span>
                <div>
                  <button className="secondary-button" type="button" onClick={() => setPage((current) => current - 1)} disabled={page === 1}>
                    <ChevronLeft size={15} /> Previous
                  </button>
                  <button className="secondary-button" type="button" onClick={() => setPage((current) => current + 1)} disabled={page >= pagination.totalPages}>
                    Next <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
