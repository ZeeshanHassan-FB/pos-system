import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SettingsPage from './SettingsPage';

const savedSettings = {
  shopName: 'Arena Sports',
  phoneNumber: '',
  shopAddress: 'Main Street',
  currency: 'PKR',
  receiptPaperSize: 'A4',
  lowStockThreshold: 8,
};

function apiResponse(body, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

describe('SettingsPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => apiResponse(savedSettings)));
  });

  it('loads saved settings and allows editing and saving', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    expect(await screen.findByDisplayValue('Arena Sports')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Shop name'));
    await user.type(screen.getByLabelText('Shop name'), 'New Sports');
    await user.selectOptions(screen.getByLabelText('Default receipt paper size'), '80mm');
    await user.click(screen.getByRole('button', { name: /save settings/i }));

    expect(fetch).toHaveBeenLastCalledWith('http://localhost:5000/api/settings', expect.objectContaining({
      method: 'PUT',
      body: expect.stringContaining('New Sports'),
    }));
    expect(await screen.findByRole('status')).toHaveTextContent('Settings saved successfully.');
  });

  it('shows defaults when the API returns an empty settings object', async () => {
    vi.stubGlobal('fetch', vi.fn(() => apiResponse({})));
    render(<SettingsPage />);

    expect(await screen.findByDisplayValue('Falcon Sports')).toBeInTheDocument();
    expect(screen.getByDisplayValue('5')).toBeInTheDocument();
    expect(screen.getByDisplayValue('80mm thermal')).toBeInTheDocument();
  });

  it('shows validation and API errors', async () => {
    const user = userEvent.setup();
    const firstRender = render(<SettingsPage />);
    await screen.findByDisplayValue('Arena Sports');
    await user.clear(screen.getByLabelText('Shop name'));
    await user.type(screen.getByLabelText('Shop name'), ' ');
    await user.click(screen.getByRole('button', { name: /save settings/i }));
    expect(screen.getByRole('alert')).toHaveTextContent('Shop name is required');
    firstRender.unmount();

    vi.stubGlobal('fetch', vi.fn()
      .mockImplementationOnce(() => apiResponse(savedSettings))
      .mockImplementationOnce(() => apiResponse({ error: 'Settings unavailable' }, false, 503)));
    render(<SettingsPage />);
    await screen.findByDisplayValue('Arena Sports');
    await user.click(screen.getByRole('button', { name: /save settings/i }));
    expect(await screen.findAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent('Settings unavailable');
  });
});
