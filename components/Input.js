export default function Input({ className = '', ...props }) {
  return (
    <input
      className={`w-full min-h-[44px] bg-suite-sidebar border border-suite-hairline rounded-lg px-4 py-2.5 font-sans text-sm sm:text-base text-ink-primary placeholder:text-[#7E889B] transition-colors duration-150 hover:border-suite-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:border-signal disabled:opacity-50 disabled:cursor-not-allowed ${className}`.trim()}
      {...props}
    />
  );
}
