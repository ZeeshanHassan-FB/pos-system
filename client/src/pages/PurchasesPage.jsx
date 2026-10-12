import { useCallback, useEffect, useState } from 'react';
import { Check, ClipboardList, Edit2, Plus, Trash2, X } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { apiFetch } from '../api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const emptyForm = { supplierId: '', items: [{ productId: '', quantity: '1', unitCost: '' }] };

function getErrorMessage(response, body) {
  if (body?.error) return body.error;
  return `Request failed (${response.status})`;
}

function calculateTotal(items) {
  return items.reduce((total, item) => {
    const quantity = Number(item.quantity);
    const unitCost = Number(item.unitCost);
    if (!Number.isFinite(quantity) || !Number.isFinite(unitCost)) return total;
    return total + Math.round(quantity * unitCost * 100);
  }, 0) / 100;
}

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [isFormOpen, setFormOpen] = useState(false);
  const [isLoading, setLoading] = useState(true);
  const [isSaving, setSaving] = useState(false);
  const [receivingId, setReceivingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadPurchases = useCallback(async (signal) => {
    setLoading(true);
    try {
      const response = await apiFetch(`${API_URL}/purchases`, { signal });
      const body = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      if (!Array.isArray(body)) throw new Error('The purchases response was invalid.');
      setPurchases(body);
      setError('');
      return true;
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message);
      return false;
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      loadPurchases(controller.signal),
      apiFetch(`${API_URL}/suppliers`, { signal: controller.signal }).then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(getErrorMessage(response, body));
        return body;
      }),
      apiFetch(`${API_URL}/products`, { signal: controller.signal }).then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(getErrorMessage(response, body));
        return body;
      }),
    ])
      .then(([, supplierBody, productBody]) => {
        setSuppliers(supplierBody);
        setProducts(productBody);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      });
    return () => controller.abort();
  }, [loadPurchases]);

  function openAddForm() {
    setEditingPurchase(null);
    setForm({ supplierId: '', items: [{ productId: '', quantity: '1', unitCost: '' }] });
    setFormOpen(true);
    setError('');
    setNotice('');
  }

  function openEditForm(purchase) {
    setEditingPurchase(purchase);
    setForm({
      supplierId: String(purchase.supplierId),
      items: purchase.items.map((item) => ({
        productId: String(item.productId),
        quantity: String(item.quantity),
        unitCost: String(item.unitCost),
      })),
    });
    setFormOpen(true);
    setError('');
    setNotice('');
  }

  function updateItem(index, field, value) {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [field]: value } : item
      )),
    }));
  }

  function addItem() {
    setForm((current) => ({
      ...current,
      items: [...current.items, { productId: '', quantity: '1', unitCost: '' }],
    }));
  }

  function removeItem(index) {
    setForm((current) => ({
      ...current,
      items: current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  async function submitForm(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const payload = {
      supplierId: form.supplierId,
      items: form.items.map((item) => ({
        productId: item.productId,
        quantity: Number(item.quantity),
        unitCost: Number(item.unitCost),
      })),
    };
    try {
      const response = await apiFetch(
        `${API_URL}/purchases${editingPurchase ? `/${editingPurchase._id}` : ''}`,
        {
          method: editingPurchase ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      const refreshed = await loadPurchases();
      if (!refreshed) return;
      setFormOpen(false);
      setNotice(editingPurchase ? 'Purchase updated successfully.' : 'Purchase draft created successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function receivePurchase(purchase) {
    setReceivingId(purchase._id);
    setError('');
    setNotice('');
    try {
      const response = await apiFetch(`${API_URL}/purchases/${purchase._id}/receive`, { method: 'POST' });
      const body = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      setPurchases((current) => current.map((item) => item._id === body._id ? body : item));
      setNotice('Purchase received and stock updated successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setReceivingId('');
    }
  }

  return (
    <div className="page">
      <header className="topbar products-topbar">
        <div><span className="eyebrow">Purchasing</span><h1>Purchase history</h1><p>Record supplier purchases and receive stock into inventory.</p></div>
        <button className="primary-button" type="button" onClick={openAddForm}><Plus size={16} /> New purchase</button>
      </header>
      {notice && <div className="status-message status-message--success" role="status"><Check size={16} />{notice}</div>}
      {error && <div className="status-message status-message--error" role="alert"><X size={16} />{error}</div>}
      {isFormOpen && (
        <section className="panel purchase-form-panel" aria-labelledby="purchase-form-title">
          <div className="panel-heading"><div><h2 id="purchase-form-title">{editingPurchase ? 'Edit purchase draft' : 'New purchase draft'}</h2><p>Inventory changes only after you receive the draft.</p></div><button className="icon-button" type="button" aria-label="Close purchase form" onClick={() => setFormOpen(false)}><X size={18} /></button></div>
          <form className="purchase-form" onSubmit={submitForm}>
            <label htmlFor="purchase-supplier">Supplier<select id="purchase-supplier" value={form.supplierId} onChange={(event) => setForm((current) => ({ ...current, supplierId: event.target.value }))} required><option value="">Select a supplier</option>{suppliers.map((supplier) => <option key={supplier._id} value={supplier._id}>{supplier.name}</option>)}</select></label>
            <div className="purchase-items" aria-label="Purchase items">
              {form.items.map((item, index) => (
                <div className="purchase-item" key={`${index}-${item.productId}`}>
                  <label>Product<select aria-label={`Product ${index + 1}`} value={item.productId} onChange={(event) => updateItem(index, 'productId', event.target.value)} required><option value="">Select a product</option>{products.map((product) => <option key={product._id} value={product._id}>{product.name}</option>)}</select></label>
                  <label>Quantity<input aria-label={`Quantity ${index + 1}`} type="number" min="1" step="1" value={item.quantity} onChange={(event) => updateItem(index, 'quantity', event.target.value)} required /></label>
                  <label>Unit cost<input aria-label={`Unit cost ${index + 1}`} type="number" min="0" step="0.01" value={item.unitCost} onChange={(event) => updateItem(index, 'unitCost', event.target.value)} required /></label>
                  <span className="purchase-line-total">{formatCurrency(Number(item.quantity || 0) * Number(item.unitCost || 0))}</span>
                  <button className="table-action table-action--danger" type="button" aria-label={`Remove item ${index + 1}`} onClick={() => removeItem(index)} disabled={form.items.length === 1}><Trash2 size={14} /></button>
                </div>
              ))}
              <button className="secondary-button" type="button" onClick={addItem}><Plus size={15} /> Add item</button>
            </div>
            <div className="purchase-total"><span>Total</span><strong>{formatCurrency(calculateTotal(form.items))}</strong></div>
            <div className="purchase-form-actions"><button className="secondary-button" type="button" onClick={() => setFormOpen(false)}>Cancel</button><button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : editingPurchase ? 'Save draft' : 'Create draft'}</button></div>
          </form>
        </section>
      )}
      <section className="panel products-panel">
        <div className="panel-heading"><div><h2>Purchases</h2><p>{isLoading ? 'Loading purchases…' : error ? 'Unable to load purchases' : `${purchases.length} ${purchases.length === 1 ? 'purchase' : 'purchases'} recorded`}</p></div></div>
        {isLoading && <div className="table-state" role="status">Loading purchases…</div>}
        {!isLoading && !error && purchases.length === 0 && <div className="table-state"><div className="empty-icon"><ClipboardList size={21} /></div><h3>No purchases yet</h3><p>Create a purchase draft to begin recording stock purchases.</p></div>}
        {!isLoading && !error && purchases.length > 0 && <div className="table-wrapper purchase-table-wrapper"><table><thead><tr><th>Supplier</th><th>Items</th><th>Total</th><th>Status</th><th>Date</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{purchases.map((purchase) => <tr key={purchase._id}><td><strong>{purchase.supplierName}</strong></td><td>{purchase.items.length}</td><td className="sale-total">{formatCurrency(purchase.total)}</td><td><span className={`purchase-status purchase-status--${purchase.status}`}>{purchase.status}</span></td><td>{new Date(purchase.receivedAt || purchase.createdAt).toLocaleDateString()}</td><td><div className="table-actions">{purchase.status === 'draft' && <><button className="table-action" type="button" aria-label={`Edit purchase from ${purchase.supplierName}`} onClick={() => openEditForm(purchase)}><Edit2 size={14} /></button><button className="secondary-button purchase-receive-button" type="button" onClick={() => receivePurchase(purchase)} disabled={receivingId === purchase._id}>{receivingId === purchase._id ? 'Receiving…' : 'Receive'}</button></>}</div></td></tr>)}</tbody></table></div>}
      </section>
    </div>
  );
}
