import type { Config } from 'tailwindcss'
import defaultTheme from 'tailwindcss/defaultTheme'
import colors from 'tailwindcss/colors'
import forms from '@tailwindcss/forms'
import typography from '@tailwindcss/typography'

const config: Config = {
  darkMode: 'class',
  content: [
    './index.html',
    './src/**/*.{vue,js,ts,jsx,tsx}',
    './api/**/*.{js,ts}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Noto Sans TC', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', ...defaultTheme.fontFamily.mono],
      },
      colors: {
        brand: colors.emerald,
        ink: colors.slate,
        accent: colors.sky,
        sanctuary: {
          bg: '#07110E',
          surface: '#0C1A16',
          elevated: '#11241E',
          line: 'rgba(167, 243, 208, 0.14)',
          text: '#F2F7F4',
          secondary: '#9AB0A6',
          muted: '#667D73',
          jade: '#34D399',
        },
        paper: {
          bg: '#F7F6F2',
          surface: '#FFFFFF',
          soft: '#FCFBF8',
          muted: '#F1EFE9',
          line: '#E5E7E2',
          ink: '#14201B',
          secondary: '#4B5C55',
          subtle: '#687871',
          pine: '#0F5E4D',
          'pine-hover': '#0B4A3C',
          mist: '#EAF4F0',
          'mist-line': '#CBE3DA',
        },
      },
      borderRadius: {
        DEFAULT: defaultTheme.borderRadius['2xl'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15, 23, 42, 0.04), 0 8px 24px -12px rgba(15, 23, 42, 0.06)',
        paper: '0 1px 2px rgba(20, 32, 27, 0.04), 0 10px 28px -16px rgba(20, 32, 27, 0.09)',
        float: '0 14px 32px -12px rgba(7, 17, 14, 0.22)',
      },
      container: {
        center: true,
        padding: '1rem',
        screens: {
          sm: '640px',
          md: '768px',
          lg: '1024px',
          xl: '1200px',
          '2xl': '1440px',
        },
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-scale': {
          '0%': { opacity: '0', transform: 'scale(0.985)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'fade-scale': 'fade-scale 0.45s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [forms, typography],
}

export default config
