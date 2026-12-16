const VARIANTS = {
  primary:
    'bg-signal hover:bg-signal-hover text-suite-canvas border border-[#FF6B42]/40',
  secondary:
    'bg-suite-surface hover:bg-suite-subtle text-ink-primary border border-suite-hairline hover:border-suite-strong',
  danger:
    'bg-triage-remove-tint hover:bg-[#3F1A23] text-[#FDA4AF] border border-triage-remove/50 hover:border-triage-remove',
  ghost:
    'bg-transparent hover:bg-suite-subtle text-ink-secondary hover:text-ink-primary border border-transparent',
};

export default function Button({
  children,
  onClick,
  variant = 'primary',
  className = '',
  ...props
}) {
  const variantClasses = VARIANTS[variant] || VARIANTS.primary;

  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg font-sans font-semibold text-sm tracking-[-0.01em] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 focus-visible:ring-offset-suite-canvas disabled:opacity-50 disabled:cursor-not-allowed active:translate-x-0 active:translate-y-0 ${variantClasses} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}
