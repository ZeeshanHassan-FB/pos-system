import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Edit2, FolderTree, Plus, Search, Trash2, X } from 'lucide-react';
import { apiFetch } from '../api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const emptyForm = { name: '', description: '' };

function getErrorMessage(response, body) {
  if (body?.error) return body.error;
  return `Request failed (${response.status})`;
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingCategory, setEditingCategory] = useState(null);
  const [isFormOpen, setFormOpen] = useState(false);
  const [isLoading, setLoading] = useState(true);
  const [isSaving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadCategories = useCallback(async (signal) => {
    setLoading(true);
    try {
      const response = await apiFetch(`${API_URL}/categories`, { signal });
      const body = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      if (!Array.isArray(body)) throw new Error('The categories response was invalid.');
      setCategories(body);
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
    loadCategories(controller.signal);
    return () => controller.abort();
  }, [loadCategories]);

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query
      ? categories.filter((category) => category.name.toLowerCase().includes(query))
      : categories;
  }, [categories, search]);

  function openAddForm() {
    setEditingCategory(null);
    setForm(emptyForm);
    setFormOpen(true);
    setNotice('');
    setError('');
  }

  function openEditForm(category) {
    setEditingCategory(category);
    setForm({ name: category.name, description: category.description || '' });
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
        `${API_URL}/categories${editingCategory ? `/${editingCategory._id}` : ''}`,
        {
          method: editingCategory ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: form.name.trim(), description: form.description.trim() }),
        },
      );
      const body = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      const refreshed = await loadCategories();
      if (!refreshed) return;
      setFormOpen(false);
      setNotice(editingCategory ? 'Category updated successfully.' : 'Category added successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteCategory(category) {
    if (!window.confirm(`Delete ${category.name}? This cannot be undone.`)) return;
    setError('');
    setNotice('');
    try {
      const response = await apiFetch(`${API_URL}/categories/${category._id}`, { method: 'DELETE' });
      const body = response.status === 204 ? null : await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      const refreshed = await loadCategories();
      if (!refreshed) return;
      setNotice('Category deleted successfully.');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <div className="page">
      <header className="topbar products-topbar">
        <div><span className="eyebrow">Inventory</span><h1>Categories</h1><p>Organize products into clear, manageable groups.</p></div>
        <button className="primary-button" type="button" onClick={openAddForm}><Plus size={16} /> Add category</button>
      </header>
      {notice && <div className="status-message status-message--success" role="status"><Check size={16} />{notice}</div>}
      {error && <div className="status-message status-message--error" role="alert"><X size={16} />{error}</div>}
      {isFormOpen && (
        <section className="panel category-form-panel" aria-labelledby="category-form-title">
          <div className="panel-heading"><div><h2 id="category-form-title">{editingCategory ? 'Edit category' : 'Add category'}</h2><p>Use a clear name so products are easy to find.</p></div><button className="icon-button" type="button" aria-label="Close category form" onClick={() => setFormOpen(false)}><X size={18} /></button></div>
          <form className="category-form" aria-labelledby="category-form-title" onSubmit={submitForm}>
            <label htmlFor="category-name">Category name<input id="category-name" name="name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required /></label>
            <label htmlFor="category-description">Description<textarea id="category-description" name="description" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} rows="4" placeholder="Optional description" /></label>
            <div className="category-form-actions"><button className="secondary-button" type="button" onClick={() => setFormOpen(false)}>Cancel</button><button className="primary-button" type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : editingCategory ? 'Save changes' : 'Add category'}</button></div>
          </form>
        </section>
      )}
      <section className="panel products-panel">
        <div className="panel-heading products-heading"><div><h2>Category catalog</h2><p>{isLoading ? 'Loading categories…' : error ? 'Unable to load categories' : `${categories.length} ${categories.length === 1 ? 'category' : 'categories'} available`}</p></div><label className="search-field"><Search size={16} /><span className="sr-only">Search categories by name</span><input placeholder="Search by name" value={search} onChange={(event) => setSearch(event.target.value)} /></label></div>
        {isLoading && <div className="table-state">Loading categories…</div>}
        {!isLoading && !error && filteredCategories.length === 0 && <div className="table-state"><div className="empty-icon"><FolderTree size={21} /></div><h3>{search ? 'No categories found' : 'No categories yet'}</h3><p>{search ? 'Try a different category name.' : 'Add a category to organize your products.'}</p></div>}
        {!isLoading && !error && filteredCategories.length > 0 && <div className="table-wrapper"><table><thead><tr><th>Name</th><th>Description</th><th>Created</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{filteredCategories.map((category) => <tr key={category._id}><td><strong>{category.name}</strong></td><td>{category.description || '—'}</td><td>{new Date(category.createdAt).toLocaleDateString()}</td><td><div className="table-actions"><button className="table-action" type="button" aria-label={`Edit ${category.name}`} onClick={() => openEditForm(category)}><Edit2 size={14} /></button><button className="table-action table-action--danger" type="button" aria-label={`Delete ${category.name}`} onClick={() => deleteCategory(category)}><Trash2 size={14} /></button></div></td></tr>)}</tbody></table></div>}
      </section>
    </div>
  );
}
