export default function Card({ children, className = '', ...props }) {
  return (
    <div
      className={`bg-suite-surface border border-suite-hairline rounded-lg p-5 text-ink-primary ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}
