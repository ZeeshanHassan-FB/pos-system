import PropTypes from 'prop-types';

export default function SpiderMark({ size = 22, className = '', title = '' }) {
  const hasLabel = Boolean(title && title.trim());

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className ? `spider-mark ${className}` : 'spider-mark'}
      role={hasLabel ? 'img' : undefined}
      aria-label={hasLabel ? title : undefined}
      aria-hidden={hasLabel ? undefined : 'true'}
      focusable="false"
    >
      {hasLabel && <title>{title}</title>}
      {/* Symmetrical geometric legs and pedipalps */}
      <path
        d="M10.9 5.6L10.2 3.8M13.1 5.6L13.8 3.8M10.1 7.3L6.8 5.2L4.6 1.8M13.9 7.3L17.2 5.2L19.4 1.8M9.7 8.6L4.8 7.6L2 5.2M14.3 8.6L19.2 7.6L22 5.2M9.9 9.8L4.8 11.4L2.2 14.8M14.1 9.8L19.2 11.4L21.8 14.8M10.4 11.2L6.4 14.6L4.8 19.8M13.6 11.2L17.6 14.6L19.2 19.8"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Angular cephalothorax shield */}
      <path
        d="M12 5L14.4 7.2L13.5 10.2H10.5L9.6 7.2L12 5Z"
        fill="currentColor"
      />
      {/* Faceted abdomen with geometric dorsal crest */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M10.6 11.4H13.4L15.2 14.8L12 20.6L8.8 14.8L10.6 11.4ZM12 13.2L13.3 15.1L12 17.6L10.7 15.1L12 13.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

SpiderMark.propTypes = {
  size: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  className: PropTypes.string,
  title: PropTypes.string,
};

