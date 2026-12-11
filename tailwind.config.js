/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class', // <-- НОВОЕ
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      screens: {
        // Кликбельные устройства: только там прячем действия до наведения. На тач-экранах
        // hover-подсказки не работают, поэтому кнопки должны быть видны сразу.
        hoverable: { raw: '(hover: hover) and (pointer: fine)' },
      },
      colors: {
        cream: '#faf6f0',
        sage: '#8ba888',
        sageDark: '#6b8a68',
        terra: '#c1785a',
        terraDark: '#a86045',
        bark: '#3f342c',
        barkLight: '#6b5d50',
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        warm: '0 10px 40px -12px rgba(63,52,44,0.18)',
        'warm-lg': '0 20px 60px -20px rgba(63,52,44,0.28)',
        'glow-green': '0 0 12px rgba(34,197,94,0.8)', // Для онлайн-точки
      },
      animation: {
        'fade-in': 'fadeIn 0.4s ease-out',
        'slide-up': 'slideUp 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)',
        'slide-in-right': 'slideInRight 0.4s ease-out',
        'pulse-ring': 'pulseRing 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'float': 'float 3s ease-in-out infinite',
        'shimmer': 'shimmer 2s linear infinite',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(20px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        pulseRing: {
          '0%': { transform: 'scale(0.95)', boxShadow: '0 0 0 0 rgba(34,197,94,0.7)' },
          '70%': { transform: 'scale(1)', boxShadow: '0 0 0 10px rgba(34,197,94,0)' },
          '100%': { transform: 'scale(0.95)', boxShadow: '0 0 0 0 rgba(34,197,94,0)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
};