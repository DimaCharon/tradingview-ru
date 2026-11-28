/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        tv: {
          blue: '#2962ff',
          blueHover: '#1e53e5',
          green: '#089981',
          red: '#f23645',
          dark: '#131722',
          darkPanel: '#1e222d',
          darkBorder: '#2a2e39',
          darkText: '#d1d4dc',
          darkMuted: '#787b86',
          lightSurface: '#f0f3fa',
          lightBorder: '#e0e3eb',
          lightText: '#131722',
          lightMuted: '#6a6d78',
        },
      },
      fontFamily: {
        tv: ['-apple-system', 'BlinkMacSystemFont', '"Trebuchet MS"', 'Roboto', 'Ubuntu', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
