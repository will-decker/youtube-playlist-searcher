/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-public-sans)', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['var(--font-bricolage)', 'var(--font-public-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        suite: {
          canvas: '#111214',
          sidebar: '#16181D',
          surface: '#191B1F',
          elevated: '#1D2027',
          raised: '#232730',
          subtle: '#22262E',
          hairline: '#2A2E37',
          strong: '#3A404D',
        },
        ink: {
          primary: '#F5F7FA',
          secondary: '#9AA3B2',
          muted: '#7A8496',
        },
        signal: {
          DEFAULT: '#FF4F1F',
          hover: '#E64519',
          tint: '#2B1611',
        },
        triage: {
          keep: '#22C55E',
          'keep-tint': '#0F291E',
          later: '#38BDF8',
          'later-tint': '#0E2433',
          remove: '#F43F5E',
          'remove-tint': '#2E131A',
          warn: '#F59E0B',
          'warn-tint': '#2B200E',
        },
      },
    },
  },
  plugins: [
    require('tailwindcss-animate'),
  ],
}
