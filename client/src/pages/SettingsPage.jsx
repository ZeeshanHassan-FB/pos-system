import { useEffect, useState } from 'react';
import { Check, RotateCcw, Save, Settings as SettingsIcon, X } from 'lucide-react';
import { apiFetch } from '../api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const defaultSettings = {
  shopName: 'Spider Sports',
  phoneNumber: '',
  shopAddress: '',
  currency: 'PKR',
  receiptPaperSize: '80mm',
  lowStockThreshold: 5,
};

function getErrorMessage(response, body) {
  if (body?.error) return body.error;
  return `Request failed (${response.status})`;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState(defaultSettings);
  const [savedSettings, setSavedSettings] = useState(defaultSettings);
  const [isLoading, setLoading] = useState(true);
  const [isSaving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiFetch(`${API_URL}/settings`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(getErrorMessage(response, body));
        return { ...defaultSettings, ...body };
      })
      .then((body) => {
        setSettings(body);
        setSavedSettings(body);
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, []);

  function updateField(event) {
    const { name, value } = event.target;
    setSettings((current) => ({ ...current, [name]: value }));
    setNotice('');
    setError('');
  }

  function discardChanges() {
    setSettings(savedSettings);
    setNotice('');
    setError('');
  }

  async function saveSettings(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    const threshold = Number(settings.lowStockThreshold);
    if (!settings.shopName.trim()) {
      setError('Shop name is required.');
      return;
    }
    if (!Number.isInteger(threshold) || threshold < 0) {
      setError('Low-stock threshold must be a non-negative integer.');
      return;
    }

    setSaving(true);
    try {
      const response = await apiFetch(`${API_URL}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, lowStockThreshold: threshold }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(getErrorMessage(response, body));
      const saved = { ...defaultSettings, ...body };
      setSettings(saved);
      setSavedSettings(saved);
      setNotice('Settings saved successfully.');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <header className="topbar products-topbar">
        <div><span className="eyebrow">Workspace</span><h1>Settings</h1><p>Manage your shop information and POS preferences.</p></div>
      </header>
      {notice && <div className="status-message status-message--success" role="status"><Check size={16} />{notice}</div>}
      {error && <div className="status-message status-message--error" role="alert"><X size={16} />{error}</div>}
      {isLoading ? <div className="settings-loading" role="status">Loading settings…</div> : (
        <form onSubmit={saveSettings}>
          <section className="panel settings-panel" aria-labelledby="shop-information-title">
            <div className="panel-heading"><div><h2 id="shop-information-title">Shop information</h2><p>These details can be used on future receipts and store communications.</p></div><SettingsIcon size={20} color="var(--accent-primary)" /></div>
            <div className="settings-form-grid">
              <label>Shop name<input name="shopName" value={settings.shopName} onChange={updateField} required /></label>
              <label>Phone number<input name="phoneNumber" value={settings.phoneNumber} onChange={updateField} placeholder="Optional" /></label>
              <label className="settings-wide-field">Shop address<textarea name="shopAddress" value={settings.shopAddress} onChange={updateField} placeholder="Optional" rows="3" /></label>
            </div>
          </section>
          <section className="panel settings-panel" aria-labelledby="billing-preferences-title">
            <div className="panel-heading"><div><h2 id="billing-preferences-title">Billing preferences</h2><p>Choose the receipt paper format used by your POS workflow.</p></div></div>
            <div className="settings-form-grid settings-form-grid--compact">
              <label>Currency<select name="currency" value={settings.currency} disabled><option value="PKR">PKR (Rs.)</option></select></label>
              <label>Default receipt paper size<select name="receiptPaperSize" value={settings.receiptPaperSize} onChange={updateField}><option value="80mm">80mm thermal</option><option value="A4">A4</option></select></label>
            </div>
          </section>
          <section className="panel settings-panel" aria-labelledby="inventory-settings-title">
            <div className="panel-heading"><div><h2 id="inventory-settings-title">Inventory settings</h2><p>Products at or below this value appear in low-stock alerts.</p></div></div>
            <div className="settings-form-grid settings-form-grid--compact">
              <label>Low-stock threshold<input name="lowStockThreshold" type="number" min="0" step="1" value={settings.lowStockThreshold} onChange={updateField} required /></label>
            </div>
          </section>
          <div className="settings-actions">
            <button className="secondary-button" type="button" onClick={discardChanges} disabled={isSaving}><RotateCcw size={15} /> Discard changes</button>
            <button className="primary-button" type="submit" disabled={isSaving}><Save size={15} />{isSaving ? 'Saving…' : 'Save settings'}</button>
          </div>
        </form>
      )}
    </div>
  );
}
