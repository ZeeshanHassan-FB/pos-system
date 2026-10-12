import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Edit2, Package, Plus, Search, Trash2, X } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';
import { apiFetch } from '../api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const emptyForm = { name: '', price: '', stock: '', category: '', barcode: '' };

function getErrorMessage(response, body) {
  if (body?.error) return body.error;
  return `Request failed (${response.status})`;
}

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isFormOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [isSaving, setSaving] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiFetch(`${API_URL}/products`, { signal: controller.signal }),
      apiFetch(`${API_URL}/categories`, { signal: controller.signal }),
    ])
      .then(async ([productsResponse, categoriesResponse]) => {
        const [productsBody, categoriesBody] = await Promise.all([
          productsResponse.json(),
          categoriesResponse.json(),
        ]);
        if (!productsResponse.ok) throw new Error(getErrorMessage(productsResponse, productsBody));
        if (!categoriesResponse.ok) throw new Error(getErrorMessage(categoriesResponse, categoriesBody));
        return [productsBody, categoriesBody];
      })
      .then(([productsBody, categoriesBody]) => {
        setProducts(productsBody);
        setCategories(categoriesBody);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      })
      .finally(() => setIsLoading(false));

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (isLoading) return;
    if (searchParams.get('add') === 'true') {
      openAddForm();
      return;
    }
    const requestedProduct = products.find((product) => product._id === searchParams.get('edit'));
    if (requestedProduct) openEditForm(requestedProduct);
  }, [isLoading, products, searchParams]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const selectedCategoryName = categories.find(
      (category) => category._id === selectedCategory,
    )?.name.trim().toLowerCase();
    return products.filter((product) => {
      const matchesSearch = !query || product.name.toLowerCase().includes(query);
      const matchesCategory = !selectedCategory
        || product.categoryId === selectedCategory
        || product.category?.trim().toLowerCase() === selectedCategoryName;
      return matchesSearch && matchesCategory;
    });
  }, [categories, products, search, selectedCategory]);

  function openAddForm() {
    setEditingProduct(null);
    setForm(emptyForm);
    setNotice('');
    setError('');
    setFormOpen(true);
    setSearchParams({}, { replace: true });
  }

  function openEditForm(product) {
    setEditingProduct(product);
    setForm({
      name: product.name,
      price: String(product.price),
      stock: String(product.stock),
      category: product.category || '',
      categoryId: product.categoryId || (product.category ? `legacy:${product.category}` : ''),
      barcode: product.barcode || '',
    });
    setNotice('');
    setError('');
    setFormOpen(true);
    setSearchParams({}, { replace: true });
  }

  function closeForm() {
    if (!isSaving) setFormOpen(false);
  }

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function submitForm(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);

    const payload = {
      name: form.name.trim(),
      price: Number(form.price),
      stock: Number(form.stock),
      category: form.category.trim(),
      categoryId: form.categoryId && !form.categoryId.startsWith('legacy:') ? form.categoryId : null,
      barcode: form.barcode.trim(),
    };
    const endpoint = editingProduct
      ? `${API_URL}/products/${editingProduct._id}`
      : `${API_URL}/products`;

    try {
      const response = await apiFetch(endpoint, {
        method: editingProduct ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));

      setProducts((current) => (
        editingProduct
          ? current.map((product) => (product._id === body._id ? body : product))
          : [body, ...current]
      ));
      setFormOpen(false);
      setNotice(editingProduct ? 'Product updated successfully.' : 'Product added successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteProduct(product) {
    if (!window.confirm(`Delete ${product.name}? This cannot be undone.`)) return;

    setError('');
    setNotice('');
    try {
      const response = await apiFetch(`${API_URL}/products/${product._id}`, { method: 'DELETE' });
      const body = response.status === 204 ? null : await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      setProducts((current) => current.filter((item) => item._id !== product._id));
      setNotice('Product deleted successfully.');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  return (
    <div className="page">
      <header className="topbar products-topbar">
        <div>
          <span className="eyebrow">Catalog</span>
          <h1>Products</h1>
          <p>Manage the products available in your store.</p>
        </div>
        <button className="primary-button" type="button" onClick={openAddForm}>
          <Plus size={16} /> Add product
        </button>
      </header>

      {notice && <div className="status-message status-message--success" role="status"><Check size={16} />{notice}</div>}
      {error && <div className="status-message status-message--error" role="alert"><X size={16} />{error}</div>}

      {isFormOpen && (
        <section className="panel product-form-panel" aria-labelledby="product-form-title">
          <div className="panel-heading">
            <div>
              <h2 id="product-form-title">{editingProduct ? 'Edit product' : 'Add product'}</h2>
              <p>Keep your catalog details accurate and easy to find.</p>
            </div>
            <button className="icon-button" type="button" aria-label="Close product form" onClick={closeForm}>
              <X size={18} />
            </button>
          </div>
          <form className="product-form" onSubmit={submitForm}>
            <label>Product name<input name="name" value={form.name} onChange={updateField} placeholder="e.g. Match football" required /></label>
            <label>Price<input name="price" type="number" min="0" step="0.01" value={form.price} onChange={updateField} placeholder="0.00" required /></label>
            <label>Stock<input name="stock" type="number" min="0" step="1" value={form.stock} onChange={updateField} placeholder="0" required /></label>
            <label>Category
              <select name="categoryId" value={form.categoryId || ''} onChange={(event) => {
                const selected = categories.find((category) => category._id === event.target.value);
                setForm((current) => ({ ...current, categoryId: event.target.value, category: selected?.name || '' }));
              }}>
                <option value="">Uncategorized</option>
                {form.categoryId?.startsWith('legacy:') && <option value={form.categoryId}>{form.category}</option>}
                {categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}
              </select>
            </label>
            <label>Barcode<input name="barcode" value={form.barcode} onChange={updateField} placeholder="Optional" /></label>
            <div className="product-form-actions">
              <button className="secondary-button" type="button" onClick={closeForm}>Cancel</button>
              <button className="primary-button" type="submit" disabled={isSaving}>
                {isSaving ? 'Saving…' : editingProduct ? 'Save changes' : 'Add product'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel products-panel">
        <div className="panel-heading products-heading">
          <div><h2>Product catalog</h2><p>{products.length} {products.length === 1 ? 'product' : 'products'} in your catalog</p></div>
          <label className="search-field">
            <Search size={16} />
            <span className="sr-only">Search products by name</span>
            <input placeholder="Search by name" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <label className="category-filter">
            <span>Category</span>
            <select aria-label="Filter by category" value={selectedCategory} onChange={(event) => setSelectedCategory(event.target.value)}>
              <option value="">All Categories</option>
              {categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}
            </select>
          </label>
        </div>

        {isLoading && <div className="table-state">Loading products…</div>}
        {!isLoading && !error && filteredProducts.length === 0 && (
          <div className="table-state">
            <div className="empty-icon"><Package size={21} /></div>
            <h3>{search || selectedCategory ? 'No products found' : 'No products yet'}</h3>
            <p>{search || selectedCategory ? 'Try a different search or category.' : 'Add your first product to start building the catalog.'}</p>
          </div>
        )}
        {!isLoading && filteredProducts.length > 0 && (
          <div className="table-wrapper">
            <table>
              <thead><tr><th>Name</th><th>Price</th><th>Stock</th><th>Category</th><th>Barcode</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {filteredProducts.map((product) => (
                  <tr key={product._id}>
                    <td className="product-name">{product.name}</td>
                    <td>{formatCurrency(product.price)}</td>
                    <td><span className={`stock-badge ${product.stock === 0 ? 'stock-badge--empty' : product.stock < 5 ? 'stock-badge--low' : ''}`}>{product.stock}</span></td>
                    <td>{product.category || categories.find((category) => category._id === product.categoryId)?.name || 'Uncategorized'}</td>
                    <td>{product.barcode || '—'}</td>
                    <td><div className="table-actions"><button className="table-action" type="button" aria-label={`Edit ${product.name}`} onClick={() => openEditForm(product)}><Edit2 size={15} /></button><button className="table-action table-action--danger" type="button" aria-label={`Delete ${product.name}`} onClick={() => deleteProduct(product)}><Trash2 size={15} /></button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
