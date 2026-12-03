/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#0b0907', 900: '#120f0c', 800: '#1a1511', 700: '#251e18', 600: '#3a2e24' },
        flame: { 300: '#ffb066', 400: '#ff9433', 500: '#ff7a0d', 600: '#e65f00' },
        gold: { 400: '#ffc233', 500: '#f5a700' },
        threat: { Low: '#4ade80', Medium: '#facc15', High: '#fb923c', Critical: '#ef4444' },
      },
      fontFamily: {
        display: ['Cinzel', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        fadeUp: { '0%': { opacity: 0, transform: 'translateY(10px)' }, '100%': { opacity: 1, transform: 'none' } },
        pulseGlow: { '0%,100%': { boxShadow: '0 0 0 0 rgba(239,68,68,.5)' }, '50%': { boxShadow: '0 0 0 8px rgba(239,68,68,0)' } },
        slideIn: { '0%': { transform: 'translateX(100%)' }, '100%': { transform: 'none' } },
      },
      animation: { fadeUp: 'fadeUp .4s ease both', pulseGlow: 'pulseGlow 2s infinite', slideIn: 'slideIn .25s ease both' },
    },
  },
  plugins: [],
};
