import { useState, useEffect } from 'react';

export default function ToggleSwitch() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    if (isDark) {
      document.body.classList.add('dark', 'bg-gray-800', 'text-white');
      document.body.classList.remove('bg-white', 'text-gray-800');
    } else {
      document.body.classList.remove('dark', 'bg-gray-800', 'text-white');
      document.body.classList.add('bg-white', 'text-gray-800');
    }
  }, [isDark]);

  return (
    <input
      type="checkbox"
      id="toggle"
      checked={isDark}
      onChange={() => setIsDark(!isDark)}
      className="toggle-checkbox absolute block w-6 h-6 rounded-full bg-white border-4 appearance-none cursor-pointer"
    />
  );
}
