/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: '#F5F3EE',
          dark: '#0B0A0F',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          dark: '#16141C',
        },
        ink: {
          DEFAULT: '#141218',
          muted: '#6E697A',
          dark: '#FFFFFF',
          darkMuted: '#A7A0B5',
        },
        accent: {
          DEFAULT: '#C084FC',
          hover: '#A855F7',
          lime: '#D5F45A',
          plum: '#CFA8FA',
          soft: '#F2E8FF',
          darkSoft: '#251D35',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
