/** Used by `npm run build:css` to generate css/tailwind.css from the classes in index.html. */
module.exports = {
  darkMode: 'class',
  content: ['./index.html'],
  theme: {
    extend: {
      colors: {
        emd: {
          50: '#eff6ff',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          900: '#0f2847'
        }
      },
      animation: { marquee: 'marquee 15s linear infinite' },
      keyframes: { marquee: { '0%': { transform: 'translateX(100%)' }, '100%': { transform: 'translateX(-100%)' } } }
    }
  }
};
