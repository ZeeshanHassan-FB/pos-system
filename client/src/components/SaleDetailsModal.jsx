import PropTypes from 'prop-types';
import { X } from 'lucide-react';
import { formatCurrency } from '../utils/formatters';

function formatDateTime(value) {
  return new Date(value).toLocaleString();
}

export default function SaleDetails({ sale, onClose }) {
  return (
    <div className="sale-details-backdrop" role="presentation">
      <section className="sale-details-modal" role="dialog" aria-modal="true" aria-labelledby="sale-details-title">
        <div className="sale-details-header">
          <div><span className="eyebrow">Transaction details</span><h2 id="sale-details-title">Sale receipt</h2></div>
          <button className="icon-button" type="button" aria-label="Close sale details" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="sale-details-meta">
          <div><span>Sale ID</span><strong>{sale.saleId}</strong></div>
          <div><span>Date and time</span><strong>{formatDateTime(sale.saleDate)}</strong></div>
        </div>
        <div className="sale-details-items">
          {sale.items.map((item) => (
            <div className="sale-detail-item" key={String(item.productId)}>
              <div><strong>{item.productName}</strong><span>{item.quantity} × {formatCurrency(item.unitPrice)}</span></div>
              <strong>{formatCurrency(item.subtotal)}</strong>
            </div>
          ))}
        </div>
        <div className="sale-details-total"><span>Grand total</span><strong>{formatCurrency(sale.grandTotal)}</strong></div>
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
      subtotal: PropTypes.number.isRequired,
    })).isRequired,
    grandTotal: PropTypes.number.isRequired,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
};
