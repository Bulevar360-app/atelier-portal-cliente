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
        // Token name kept as `gold` for backwards compat — values are Atelier Digital brand green.
        gold: {
          DEFAULT: '#28A745',
          light: '#61CE70',
          dark: '#1e8035',
          muted: '#3a8a4a',
          subtle: 'rgba(40,167,69,0.1)',
        },
        // Light theme — `dark` token name kept for backwards compat with existing classes.
        // Values are now a light gray scale (was a dark scale before the rebrand).
        dark: {
          DEFAULT: '#ffffff',
          100: '#fafafa',
          200: '#ffffff',
          300: '#f4f4f5',
          400: '#e4e4e7',
          500: '#d4d4d8',
          600: '#a1a1aa',
        },
      },
      fontFamily: {
        serif: ['var(--font-orbitron)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-roboto)', 'system-ui', 'sans-serif'],
        display: ['var(--font-sora)', 'system-ui', 'sans-serif'],
      },
      backgroundImage: {
        'gold-gradient': 'linear-gradient(135deg, #28A745 0%, #34c456 100%)',
        'gold-gradient-v': 'linear-gradient(180deg, #34c456 0%, #28A745 100%)',
        'dark-gradient': 'linear-gradient(180deg, #ffffff 0%, #fafafa 100%)',
        'card-gradient': 'linear-gradient(145deg, #ffffff 0%, #fafafa 100%)',
      },
      boxShadow: {
        gold: '0 2px 12px rgba(40,167,69,0.12)',
        'gold-lg': '0 4px 24px rgba(40,167,69,0.18)',
        'card': '0 4px 24px rgba(0,0,0,0.06)',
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
