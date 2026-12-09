export default function Card({ children, className = '' }) {
    return (
        <div className={`
      bg-white border-3 border-black shadow-neo
      p-4
      ${className}
    `}>
            {children}
        </div>
    );
}
