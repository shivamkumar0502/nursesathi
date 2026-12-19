/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        nurse: {
          50: '#eef3ff',
          100: '#dce6ff',
          200: '#bfd0ff',
          300: '#93b0fb',
          400: '#5f86f3',
          500: '#3563e3',
          600: '#2049c4',
          700: '#1a3a9e',
          800: '#172f7a',
          900: '#102660',
          950: '#0a1a44',
          navy: '#0a192f',
          accent: '#d71920',
          gold: '#f5b81b',
          emerald: '#10b981',
          lightYellow: '#fef9c3',
          lightGreen: '#ecfdf5',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Inter', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
