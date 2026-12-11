export default function Card({ children, className = '', ...props }) {
  return (
    <div
      className={`bg-[#191B1F] border border-[#2A2E37] rounded-lg p-5 text-[#F5F7FA] ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}
