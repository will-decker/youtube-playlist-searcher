export default function Input({ className = '', ...props }) {
    return (
        <input
            className={`
        w-full
        bg-white border-3 border-black
        px-4 py-3
        font-sans font-medium text-black
        placeholder:text-gray-500
        focus:outline-none focus:ring-0 focus:shadow-neo
        transition-shadow
        ${className}
      `}
            {...props}
        />
    );
}
