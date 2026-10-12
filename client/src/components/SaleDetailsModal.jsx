import { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { Check, RotateCcw, X } from 'lucide-react';
import { apiFetch } from '../api';
import { formatCurrency } from '../utils/formatters';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function formatDateTime(value) {
  return new Date(value).toLocaleString();
}

function createRequestId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
}

function getErrorMessage(response, body) {
  if (body?.error) return body.error;
  return `Request failed (${response.status})`;
}

export default function SaleDetails({ sale, onClose, onSaleUpdated }) {
  const [currentSale, setCurrentSale] = useState(sale);
  const [returns, setReturns] = useState([]);
  const [isReturnFormOpen, setReturnFormOpen] = useState(false);
  const [returnQuantities, setReturnQuantities] = useState({});
  const [reason, setReason] = useState('');
  const [isLoadingReturns, setLoadingReturns] = useState(true);
  const [isSubmitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [returnRequestId, setReturnRequestId] = useState(createRequestId);

  useEffect(() => {
    setCurrentSale(sale);
  }, [sale]);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch(`${API_URL}/sales/${sale.saleId}/returns`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(getErrorMessage(response, body));
        return body;
      })
      .then(setReturns)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      })
      .finally(() => setLoadingReturns(false));

    return () => controller.abort();
  }, [sale.saleId]);

  const returnableItems = currentSale.items.map((item) => ({
    ...item,
    returnedQuantity: item.returnedQuantity || 0,
    remainingQuantity: item.quantity - (item.returnedQuantity || 0),
  }));
  const selectedItems = returnableItems.filter((item) => returnQuantities[String(item.productId)] > 0);
  const refundTotal = useMemo(
    () => selectedItems.reduce(
      (total, item) => total + item.unitPrice * returnQuantities[String(item.productId)],
      0,
    ),
    [returnQuantities, selectedItems],
  );
  const hasReturnableItems = returnableItems.some((item) => item.remainingQuantity > 0);

  function openReturnForm() {
    setError('');
    setReason('');
    setReturnQuantities({});
    setReturnFormOpen(true);
  }

  function closeReturnForm() {
    if (!isSubmitting) setReturnFormOpen(false);
  }

  function toggleItem(item) {
    const key = String(item.productId);
    setReturnQuantities((current) => {
      if (current[key]) {
        const next = { ...current };
        delete next[key];
        return next;
      }
      return { ...current, [key]: 1 };
    });
  }

  function updateQuantity(item, value) {
    const quantity = Math.min(item.remainingQuantity, Math.max(1, Number(value) || 1));
    setReturnQuantities((current) => ({ ...current, [String(item.productId)]: quantity }));
  }

  async function submitReturn(event) {
    event.preventDefault();
    if (selectedItems.length === 0) {
      setError('Select at least one item to return.');
      return;
    }
    if (!reason.trim()) {
      setError('Return reason is required.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const response = await apiFetch(`${API_URL}/sales/${currentSale.saleId}/returns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId: returnRequestId,
          reason: reason.trim(),
          items: selectedItems.map((item) => ({
            productId: item.productId,
            quantity: returnQuantities[String(item.productId)],
          })),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      setCurrentSale(body.sale || currentSale);
      onSaleUpdated?.(body.sale || currentSale);
      setReturns((current) => body.duplicate ? current : [body.return, ...current]);
      setReturnFormOpen(false);
      setReturnQuantities({});
      setReason('');
      setReturnRequestId(createRequestId());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="sale-details-backdrop" role="presentation">
      <section className="sale-details-modal" role="dialog" aria-modal="true" aria-labelledby="sale-details-title">
        <div className="sale-details-header">
          <div><span className="eyebrow">Transaction details</span><h2 id="sale-details-title">Sale receipt</h2></div>
          <button className="icon-button" type="button" aria-label="Close sale details" onClick={onClose}><X size={18} /></button>
        </div>
        {error && <div className="status-message status-message--error" role="alert"><X size={15} />{error}</div>}
        <div className="sale-details-meta">
          <div><span>Sale ID</span><strong>{currentSale.saleId}</strong></div>
          <div><span>Date and time</span><strong>{formatDateTime(currentSale.saleDate)}</strong></div>
        </div>
        <div className="sale-details-items">
          {returnableItems.map((item) => (
            <div className="sale-detail-item" key={String(item.productId)}>
              <div>
                <strong>{item.productName}</strong>
                <span>{item.quantity} × {formatCurrency(item.unitPrice)} · Returned {item.returnedQuantity}</span>
              </div>
              <strong>{formatCurrency(item.subtotal)}</strong>
            </div>
          ))}
        </div>
        <div className="sale-details-total"><span>Grand total</span><strong>{formatCurrency(currentSale.grandTotal)}</strong></div>
        {!isReturnFormOpen && hasReturnableItems && (
          <button className="secondary-button sale-return-button" type="button" onClick={openReturnForm}>
            <RotateCcw size={15} /> Return Items
          </button>
        )}

        {isReturnFormOpen && (
          <form className="sale-return-form" onSubmit={submitReturn}>
            <div className="sale-return-heading"><div><h3>Return items</h3><p>Select products and confirm the refund.</p></div></div>
            <div className="sale-return-items">
              {returnableItems.filter((item) => item.remainingQuantity > 0).map((item) => {
                const key = String(item.productId);
                const selected = Boolean(returnQuantities[key]);
                return (
                  <label className="sale-return-item" key={key}>
                    <input type="checkbox" checked={selected} onChange={() => toggleItem(item)} />
                    <span><strong>{item.productName}</strong><small>{item.remainingQuantity} returnable · {formatCurrency(item.unitPrice)} each</small></span>
                    {selected && <input aria-label={`Return quantity for ${item.productName}`} type="number" min="1" max={item.remainingQuantity} value={returnQuantities[key]} onChange={(event) => updateQuantity(item, event.target.value)} />}
                  </label>
                );
              })}
            </div>
            <label className="sale-return-reason">Reason
              <textarea aria-label="Return reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why is the customer returning these items?" required />
            </label>
            <div className="sale-return-total"><span>Refund total</span><strong>{formatCurrency(refundTotal)}</strong></div>
            <div className="sale-return-actions">
              <button className="secondary-button" type="button" onClick={closeReturnForm}>Cancel</button>
              <button className="primary-button" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Processing…' : 'Confirm return'}</button>
            </div>
          </form>
        )}

        <div className="sale-return-history">
          <div className="sale-return-heading"><div><h3>Return history</h3><p>Refunds are shown separately from the original sale total.</p></div></div>
          {isLoadingReturns && <p className="sale-return-muted">Loading returns…</p>}
          {!isLoadingReturns && returns.length === 0 && <p className="sale-return-muted">No returns recorded.</p>}
          {returns.map((saleReturn) => (
            <div className="sale-return-record" key={saleReturn.returnId}>
              <div><strong>{formatCurrency(saleReturn.refundTotal)}</strong><span>{formatDateTime(saleReturn.createdAt)}</span></div>
              <p>{saleReturn.reason}</p>
            </div>
          ))}
        </div>
        <div className="sale-details-footer"><Check size={14} /> Original sale values are preserved.</div>
      </section>
    </div>
  );
}

SaleDetails.propTypes = {
  sale: PropTypes.shape({
    saleId: PropTypes.string.isRequired,
    saleDate: PropTypes.string.isRequired,
    items: PropTypes.arrayOf(PropTypes.shape({
      productId: PropTypes.oneOfType([PropTypes.string, PropTypes.object]).isRequired,
      productName: PropTypes.string.isRequired,
      unitPrice: PropTypes.number.isRequired,
      quantity: PropTypes.number.isRequired,
      returnedQuantity: PropTypes.number,
      subtotal: PropTypes.number.isRequired,
    })).isRequired,
    grandTotal: PropTypes.number.isRequired,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  onSaleUpdated: PropTypes.func,
};
