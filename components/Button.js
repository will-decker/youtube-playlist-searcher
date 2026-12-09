export default function Button({ children, onClick, variant = 'primary', className = '', ...props }) {
    const variants = {
        primary: 'bg-lime-400 hover:bg-lime-500 text-black',
        secondary: 'bg-white hover:bg-gray-50 text-black',
        danger: 'bg-red-400 hover:bg-red-500 text-black',
    };

    return (
        <button
            onClick={onClick}
            className={`
        ${variants[variant]}
        border-3 border-black
        font-bold font-display
        whitespace-nowrap
        px-6 py-3
        shadow-neo active:shadow-none active:translate-x-[3px] active:translate-y-[3px]
        transition-all
        ${className}
      `}
            {...props}
        >
            {children}
        </button>
    );
}
