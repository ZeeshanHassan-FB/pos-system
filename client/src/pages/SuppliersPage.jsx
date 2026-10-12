import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Edit2, Plus, Search, Store, Trash2, X } from 'lucide-react';
import { apiFetch } from '../api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const emptyForm = { name: '', phone: '', email: '', address: '', notes: '' };

function getErrorMessage(response, body) {
  if (body?.error) return body.error;
  return `Request failed (${response.status})`;
}

export default function SuppliersPage() {
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [isFormOpen, setFormOpen] = useState(false);
  const [isLoading, setLoading] = useState(true);
  const [isSaving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadSuppliers = useCallback(async (signal) => {
    setLoading(true);
    try {
      const response = await apiFetch(`${API_URL}/suppliers`, { signal });
      const body = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      if (!Array.isArray(body)) throw new Error('The suppliers response was invalid.');
      setSuppliers(body);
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
    loadSuppliers(controller.signal);
    return () => controller.abort();
  }, [loadSuppliers]);

  const filteredSuppliers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query
      ? suppliers.filter((supplier) => supplier.name.toLowerCase().includes(query))
      : suppliers;
  }, [search, suppliers]);

  function openAddForm() {
    setEditingSupplier(null);
    setForm(emptyForm);
    setFormOpen(true);
    setNotice('');
    setError('');
  }

  function openEditForm(supplier) {
    setEditingSupplier(supplier);
    setForm({
      name: supplier.name,
      phone: supplier.phone || '',
      email: supplier.email || '',
      address: supplier.address || '',
      notes: supplier.notes || '',
    });
    setFormOpen(true);
    setNotice('');
    setError('');
  }

  async function submitForm(event) {
    event.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const response = await apiFetch(
        `${API_URL}/suppliers${editingSupplier ? `/${editingSupplier._id}` : ''}`,
        {
          method: editingSupplier ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.fromEntries(
            Object.entries(form).map(([field, value]) => [field, value.trim()]),
          )),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      const refreshed = await loadSuppliers();
      if (!refreshed) return;
      setFormOpen(false);
      setNotice(editingSupplier ? 'Supplier updated successfully.' : 'Supplier added successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteSupplier(supplier) {
    if (!window.confirm(`Delete ${supplier.name}? This cannot be undone.`)) return;
    setError('');
    setNotice('');
    try {
      const response = await apiFetch(`${API_URL}/suppliers/${supplier._id}`, { method: 'DELETE' });
      const body = response.status === 204 ? null : await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      const refreshed = await loadSuppliers();
      if (!refreshed) return;
      setNotice('Supplier deleted successfully.');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  return (
    <div className="page">
      <header className="topbar products-topbar">
        <div><span className="eyebrow">Purchasing</span><h1>Suppliers</h1><p>Keep your supplier contacts organized and easy to find.</p></div>
        <button className="primary-button" type="button" onClick={openAddForm}><Plus size={16} /> Add supplier</button>
      </header>
      {notice && <div className="status-message status-message--success" role="status"><Check size={16} />{notice}</div>}
      {error && <div className="status-message status-message--error" role="alert"><X size={16} />{error}</div>}
      {isFormOpen && (
        <section className="panel supplier-form-panel" aria-labelledby="supplier-form-title">
          <div className="panel-heading"><div><h2 id="supplier-form-title">{editingSupplier ? 'Edit supplier' : 'Add supplier'}</h2><p>Save the contact details you use when working with this supplier.</p></div><button className="icon-button" type="button" aria-label="Close supplier form" onClick={() => setFormOpen(false)}><X size={18} /></button></div>
          <form className="supplier-form" aria-labelledby="supplier-form-title" onSubmit={submitForm}>
            <label htmlFor="supplier-name">Supplier name<input id="supplier-name" name="name" value={form.name} onChange={updateField} required /></label>
            <label htmlFor="supplier-phone">Phone<input id="supplier-phone" name="phone" value={form.phone} onChange={updateField} /></label>
            <label htmlFor="supplier-email">Email<input id="supplier-email" name="email" type="email" value={form.email} onChange={updateField} /></label>
            <label htmlFor="supplier-address">Address<input id="supplier-address" name="address" value={form.address} onChange={updateField} /></label>
            <label className="supplier-form-wide" htmlFor="supplier-notes">Notes<textarea id="supplier-notes" name="notes" value={form.notes} onChange={updateField} rows="3" /></label>
            <div className="supplier-form-actions"><button className="secondary-button" type="button" onClick={() => setFormOpen(false)}>Cancel</button><button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : editingSupplier ? 'Save changes' : 'Add supplier'}</button></div>
          </form>
        </section>
      )}
      <section className="panel products-panel">
        <div className="panel-heading products-heading"><div><h2>Supplier directory</h2><p>{isLoading ? 'Loading suppliers…' : error ? 'Unable to load suppliers' : `${suppliers.length} ${suppliers.length === 1 ? 'supplier' : 'suppliers'} available`}</p></div><label className="search-field"><Search size={16} /><span className="sr-only">Search suppliers by name</span><input placeholder="Search by name" value={search} onChange={(event) => setSearch(event.target.value)} /></label></div>
        {isLoading && <div className="table-state">Loading suppliers…</div>}
        {!isLoading && !error && filteredSuppliers.length === 0 && <div className="table-state"><div className="empty-icon"><Store size={21} /></div><h3>{search ? 'No suppliers found' : 'No suppliers yet'}</h3><p>{search ? 'Try a different supplier name.' : 'Add a supplier to keep your contacts organized.'}</p></div>}
        {!isLoading && !error && filteredSuppliers.length > 0 && <div className="table-wrapper supplier-table-wrapper"><table><thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Address</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{filteredSuppliers.map((supplier) => <tr key={supplier._id}><td><strong>{supplier.name}</strong></td><td>{supplier.phone || '—'}</td><td>{supplier.email || '—'}</td><td>{supplier.address || '—'}</td><td>{new Date(supplier.createdAt).toLocaleDateString()}</td><td><div className="table-actions"><button className="table-action" type="button" aria-label={`Edit ${supplier.name}`} onClick={() => openEditForm(supplier)}><Edit2 size={14} /></button><button className="table-action table-action--danger" type="button" aria-label={`Delete ${supplier.name}`} onClick={() => deleteSupplier(supplier)}><Trash2 size={14} /></button></div></td></tr>)}</tbody></table></div>}
      </section>
    </div>
  );
}
