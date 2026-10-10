import { Link } from 'react-router-dom';
import { CircleHelp } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="page">
      <section className="module-placeholder panel">
        <div className="empty-icon"><CircleHelp size={24} /></div>
        <span className="eyebrow">404 error</span>
        <h1>Page not found</h1>
        <p>The page you requested does not exist. Use the dashboard to continue.</p>
        <Link className="primary-link" to="/">Back to dashboard</Link>
      </section>
    </div>
  );
}
