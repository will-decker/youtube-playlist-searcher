const VARIANTS = {
  primary:
    'bg-[#FF4F1F] hover:bg-[#E64519] text-[#111214] border border-[#FF6B42]/40',
  secondary:
    'bg-[#191B1F] hover:bg-[#22262E] text-[#F5F7FA] border border-[#2A2E37] hover:border-[#3A404D]',
  danger:
    'bg-[#2E131A] hover:bg-[#3F1A23] text-[#FDA4AF] border border-[#F43F5E]/50 hover:border-[#F43F5E]',
  ghost:
    'bg-transparent hover:bg-[#22262E] text-[#9AA3B2] hover:text-[#F5F7FA] border border-transparent',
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
      className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg font-sans font-semibold text-sm tracking-[-0.01em] whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111214] disabled:opacity-50 disabled:cursor-not-allowed active:translate-x-0 active:translate-y-0 ${variantClasses} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}
