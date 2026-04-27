import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        gold: {
          DEFAULT: '#c9a84c',
          light: '#e0c96a',
          dark: '#a07830',
          muted: '#8a6f3a',
          subtle: 'rgba(201,168,76,0.1)',
        },
        dark: {
          DEFAULT: '#080808',
          100: '#0f0f0f',
          200: '#141414',
          300: '#1a1a1a',
          400: '#222222',
          500: '#2d2d2d',
          600: '#3a3a3a',
        },
      },
      fontFamily: {
        serif: ['var(--font-playfair)', 'Georgia', 'serif'],
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
      },
      backgroundImage: {
        'gold-gradient': 'linear-gradient(135deg, #c9a84c 0%, #e0c96a 50%, #c9a84c 100%)',
        'gold-gradient-v': 'linear-gradient(180deg, #e0c96a 0%, #c9a84c 100%)',
        'dark-gradient': 'linear-gradient(180deg, #0f0f0f 0%, #080808 100%)',
        'card-gradient': 'linear-gradient(145deg, #141414 0%, #0f0f0f 100%)',
      },
      boxShadow: {
        gold: '0 0 20px rgba(201,168,76,0.15)',
        'gold-lg': '0 0 40px rgba(201,168,76,0.2)',
        'card': '0 4px 24px rgba(0,0,0,0.4)',
      },
      animation: {
        'fade-in': 'fadeIn 0.4s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'shimmer': 'shimmer 2s linear infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
}

export default config
