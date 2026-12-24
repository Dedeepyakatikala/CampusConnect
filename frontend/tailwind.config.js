/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: { hyundai: '#002c5f', accent: '#00aad2' },
      boxShadow: { panel: '0 12px 32px rgba(15, 23, 42, 0.08)' },
    },
  },
  plugins: [],
}
