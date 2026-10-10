import PropTypes from 'prop-types';

export default function ModulePlaceholder({ eyebrow, title, description, icon: Icon }) {
  return (
    <div className="page">
      <header className="topbar">
        <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
      </header>
      <section className="module-placeholder panel">
        <div className="empty-icon"><Icon size={24} /></div>
        <h2>{title} is not implemented yet</h2>
        <p>This page is ready for the next development stage. No business data or actions are available here yet.</p>
        <span className="data-badge"><span className="data-badge-dot" />Coming in a later stage</span>
      </section>
    </div>
  );
}

ModulePlaceholder.propTypes = {
  eyebrow: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
  icon: PropTypes.elementType.isRequired,
};
