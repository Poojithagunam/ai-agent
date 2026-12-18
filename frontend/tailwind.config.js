/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        lab: {
          bg: '#05070e',
          surface: '#0b101d',
          panel: '#101729',
          border: '#1e293b',
          emerald: '#10b981',
          violet: '#8b5cf6',
          purple: '#a855f7',
          gold: '#d4a853',
          cyan: '#22d3ee',
        },
      },
      boxShadow: {
        'glow-emerald': '0 0 24px -4px rgba(16, 185, 129, 0.35)',
        'glow-violet': '0 0 24px -4px rgba(139, 92, 246, 0.35)',
        'glow-gold': '0 0 24px -4px rgba(212, 168, 83, 0.3)',
        'brutal': '4px 4px 0px 0px rgba(16, 185, 129, 0.25)',
      },
      animation: {
        'float-slow': 'floatSlow 5s ease-in-out infinite',
        'pulse-ring': 'pulseRing 2.6s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'scanline': 'scanline 6s linear infinite',
      },
      keyframes: {
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        pulseRing: {
          '0%, 100%': { opacity: '0.35', transform: 'scale(0.98)' },
          '50%': { opacity: '0.9', transform: 'scale(1.03)' },
        },
        scanline: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(400%)' },
        },
      },
    },
  },
  plugins: [],
};
