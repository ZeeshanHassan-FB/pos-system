import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import {
  Check,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { apiFetch } from '../api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function getErrorMessage(response, body) {
  if (body?.error) return body.error;
  return `Request failed (${response.status})`;
}

export default function BillingPage() {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checkoutMessage, setCheckoutMessage] = useState('');
  const [completedSale, setCompletedSale] = useState(null);
  const [isReceiptOpen, setReceiptOpen] = useState(false);
  const [isCheckingOut, setCheckingOut] = useState(false);
  const [isPrinting, setPrinting] = useState(false);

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
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => (
      (!query || product.name.toLowerCase().includes(query))
      && (!categoryFilter || product.category === categoryFilter)
    ));
  }, [categoryFilter, products, search]);
  const categoryOptions = [...new Set(products.map((product) => product.category).filter(Boolean))].sort();

  const grandTotal = cart.reduce(
    (total, item) => total + Number(item.price) * item.quantity,
    0,
  );

  function cartQuantity(productId) {
    return cart.find((item) => item._id === productId)?.quantity || 0;
  }

  function addToCart(product) {
    setCheckoutMessage('');
    setCart((current) => {
      const existing = current.find((item) => item._id === product._id);
      if (existing && existing.quantity >= product.stock) return current;
      if (existing) {
        return current.map((item) => (
          item._id === product._id ? { ...item, quantity: item.quantity + 1 } : item
        ));
      }
      return [...current, { ...product, quantity: 1 }];
    });
  }

  function changeQuantity(productId, amount) {
    setCart((current) => current.flatMap((item) => {
      if (item._id !== productId) return [item];
      const quantity = Math.min(item.stock, item.quantity + amount);
      return quantity > 0 ? [{ ...item, quantity }] : [];
    }));
  }

  function removeFromCart(productId) {
    setCart((current) => current.filter((item) => item._id !== productId));
  }

  function clearCart() {
    if (cart.length === 0) return;
    if (window.confirm('Clear all items from the cart?')) {
      setCart([]);
      setCheckoutMessage('');
    }
  }

  useEffect(() => {
    if (!isReceiptOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !isPrinting) setReceiptOpen(false);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPrinting, isReceiptOpen]);

  function completeSale() {
    setError('');
    setCheckoutMessage('');
    setCheckingOut(true);

    apiFetch(`${API_URL}/sales`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: cart.map((item) => ({
          productId: item._id,
          quantity: item.quantity,
        })),
      }),
    })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(getErrorMessage(response, body));
        return body;
      })
      .then(async (sale) => {
        setCompletedSale(sale);
        setCart([]);
        setReceiptOpen(true);

        const productsResponse = await apiFetch(`${API_URL}/products`);
        const productsBody = await productsResponse.json();
        if (!productsResponse.ok) {
          throw new Error(getErrorMessage(productsResponse, productsBody));
        }
        setProducts(productsBody);
        setCheckoutMessage('Sale completed successfully.');
      })
      .catch((requestError) => {
        setError(requestError.message);
      })
      .finally(() => setCheckingOut(false));
  }

  function printReceipt() {
    if (isPrinting) return;

    const finishPrinting = () => {
      setPrinting(false);
      window.removeEventListener('afterprint', finishPrinting);
    };

    setPrinting(true);
    window.addEventListener('afterprint', finishPrinting, { once: true });
    try {
      window.print();
    } catch (printError) {
      finishPrinting();
      setError(printError.message);
    }
  }

  return (
    <div className="page">
      <header className="topbar products-topbar">
        <div>
          <span className="eyebrow">Point of sale</span>
          <h1>Billing</h1>
          <p>Build a basket quickly and review it before checkout.</p>
        </div>
        <div className="billing-cart-summary">
          <ShoppingCart size={17} />
          <span>{cart.reduce((total, item) => total + item.quantity, 0)} items</span>
        </div>
      </header>

      {error && (
        <div className="status-message status-message--error" role="alert">
          <X size={16} />{error}
        </div>
      )}
      {checkoutMessage && (
        <div className="status-message status-message--success" role="status">
          <Check size={16} />{checkoutMessage}
          {completedSale && <span>Sale ID: {completedSale.saleId} · {formatCurrency(completedSale.grandTotal)}</span>}
        </div>
      )}
      {completedSale && isReceiptOpen && (
        <ReceiptModal
          sale={completedSale}
          isPrinting={isPrinting}
          onClose={() => {
            if (!isPrinting) setReceiptOpen(false);
          }}
          onPrint={printReceipt}
        />
      )}

      <div className="billing-layout">
        <section className="panel billing-products-panel" aria-labelledby="product-selection-title">
          <div className="panel-heading products-heading">
            <div>
              <h2 id="product-selection-title">Select products</h2>
              <p>Choose items to add to the current cart.</p>
            </div>
            <label className="search-field">
              <Search size={16} />
              <span className="sr-only">Search products by name</span>
              <input
                placeholder="Search by name"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <label className="category-filter">
              <span className="sr-only">Filter by category</span>
              <select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                <option value="">All categories</option>
                {categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
          </div>

          {isLoading && <div className="table-state">Loading products…</div>}
          {!isLoading && !error && visibleProducts.length === 0 && (
            <div className="table-state">
              <div className="empty-icon"><PackageIcon /></div>
              <h3>{search ? 'No products found' : 'No products available'}</h3>
              <p>{search ? 'Try a different product name.' : 'Add products to your catalog before billing.'}</p>
            </div>
          )}
          {!isLoading && visibleProducts.length > 0 && (
            <div className="billing-product-list">
              {visibleProducts.map((product) => {
                const quantity = cartQuantity(product._id);
                const isAtStockLimit = quantity >= product.stock;
                return (
                  <article className="billing-product-card" key={product._id}>
                    <div>
                      <h3>{product.name}</h3>
                      <p>{product.category || 'General'}</p>
                    </div>
                    <div className="billing-product-meta">
                      <strong>{formatCurrency(product.price)}</strong>
                      <span className={product.stock === 0 ? 'stock-text stock-text--empty' : 'stock-text'}>
                        {product.stock} in stock
                      </span>
                    </div>
                    <button
                      className="secondary-button billing-add-button"
                      type="button"
                      disabled={product.stock === 0 || isAtStockLimit}
                      onClick={() => addToCart(product)}
                    >
                      <Plus size={15} />{product.stock === 0 ? 'Out of stock' : isAtStockLimit ? 'Max added' : 'Add'}
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel cart-panel" aria-labelledby="cart-title">
          <div className="panel-heading">
            <div>
              <h2 id="cart-title">Current cart</h2>
              <p>{cart.length === 0 ? 'No items selected' : `${cart.length} ${cart.length === 1 ? 'line item' : 'line items'}`}</p>
            </div>
            <button className="text-button" type="button" onClick={clearCart} disabled={cart.length === 0}>
              Clear cart
            </button>
          </div>

          {cart.length === 0 ? (
            <div className="cart-empty">
              <div className="empty-icon"><ShoppingCart size={21} /></div>
              <h3>Your cart is empty</h3>
              <p>Select a product to begin building this sale.</p>
            </div>
          ) : (
            <div className="cart-items">
              {cart.map((item) => (
                <div className="cart-item" key={item._id}>
                  <div className="cart-item-heading">
                    <div><strong>{item.name}</strong><span>{formatCurrency(item.price)} each</span></div>
                    <button className="table-action table-action--danger" type="button" aria-label={`Remove ${item.name}`} onClick={() => removeFromCart(item._id)}><Trash2 size={14} /></button>
                  </div>
                  <div className="cart-item-footer">
                    <div className="quantity-controls">
                      <button type="button" aria-label={`Decrease ${item.name} quantity`} onClick={() => changeQuantity(item._id, -1)}><Minus size={14} /></button>
                      <span>{item.quantity}</span>
                      <button type="button" aria-label={`Increase ${item.name} quantity`} disabled={item.quantity >= item.stock} onClick={() => changeQuantity(item._id, 1)}><Plus size={14} /></button>
                    </div>
                    <strong>{formatCurrency(Number(item.price) * item.quantity)}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="cart-total">
            <span>Grand total</span>
            <strong>{formatCurrency(grandTotal)}</strong>
          </div>
          <button className="primary-button complete-sale-button" type="button" disabled={cart.length === 0 || isCheckingOut} onClick={completeSale}>
            {isCheckingOut ? 'Completing sale…' : 'Complete sale'}
          </button>
        </section>
      </div>
    </div>
  );
}

function ReceiptModal({ sale, isPrinting, onClose, onPrint }) {
  const subtotal = sale.items.reduce((total, item) => total + item.subtotal, 0);

  return (
    <div className="receipt-modal-backdrop" role="presentation">
      <section className="receipt-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
        <div className="receipt-screen-actions">
          <span className="eyebrow">Completed checkout</span>
          <div className="receipt-actions">
            <button className="secondary-button" type="button" onClick={onPrint} disabled={isPrinting}>
              Print receipt
            </button>
            <button className="icon-button" type="button" aria-label="Close receipt" onClick={onClose} disabled={isPrinting}>
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="receipt-modal-scroll">
          <section className="receipt-print-root" aria-labelledby="receipt-title">
            <div className="receipt-paper">
              <header className="receipt-header">
                <h2 id="receipt-title">SPIDER SPORTS</h2>
                <p>SALES RECEIPT</p>
              </header>
              <div className="receipt-rule" />
              <div className="receipt-transaction">
                <div><span>Receipt / Sale ID</span><strong>{sale.saleId}</strong></div>
                <div><span>Date &amp; time</span><strong>{new Date(sale.saleDate).toLocaleString('en-PK')}</strong></div>
                <div><span>Status</span><strong>PAID</strong></div>
              </div>
              <div className="receipt-rule receipt-rule--dashed" />
              <table className="receipt-items">
                <thead>
                  <tr><th className="receipt-item-column">ITEM</th><th>QTY</th><th className="receipt-money">UNIT</th><th className="receipt-money">AMOUNT</th></tr>
                </thead>
                <tbody>
                  {sale.items.map((item) => (
                    <tr key={String(item.productId)}>
                      <td className="receipt-item-name">{item.productName}</td>
                      <td>{item.quantity}</td>
                      <td className="receipt-money">{formatCurrency(item.unitPrice)}</td>
                      <td className="receipt-money">{formatCurrency(item.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="receipt-rule" />
              <div className="receipt-summary">
                <div><span>Subtotal</span><strong>{formatCurrency(subtotal)}</strong></div>
                <div className="receipt-grand-total"><span>GRAND TOTAL</span><strong>{formatCurrency(sale.grandTotal)}</strong></div>
              </div>
              <div className="receipt-rule receipt-rule--dashed" />
              <footer className="receipt-footer">
                <p>Thank you for shopping with us!</p>
                <p>Please visit again.</p>
              </footer>
            </div>
          </section>
        </div>
        <button className="primary-button receipt-done-button" type="button" onClick={onClose} disabled={isPrinting}>
          Done
        </button>
      </section>
    </div>
  );
}

ReceiptModal.propTypes = {
  sale: PropTypes.shape({
    saleId: PropTypes.string.isRequired,
    saleDate: PropTypes.string.isRequired,
    items: PropTypes.arrayOf(PropTypes.shape({
      productId: PropTypes.oneOfType([PropTypes.string, PropTypes.object]).isRequired,
      productName: PropTypes.string.isRequired,
      unitPrice: PropTypes.number.isRequired,
      quantity: PropTypes.number.isRequired,
      subtotal: PropTypes.number.isRequired,
    })).isRequired,
    grandTotal: PropTypes.number.isRequired,
  }).isRequired,
  isPrinting: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  onPrint: PropTypes.func.isRequired,
};

function PackageIcon() {
  return <ShoppingCart size={21} />;
}
