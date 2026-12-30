/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: {
          main: '#07141A',
          secondary: '#0B1E27',
          card: '#122C38',
        },
        accent: {
          cyan: '#22D3EE',
          'cyan-hover': '#67E8F9',
          'cyan-deep': '#06B6D4',
        },
        role: {
          owner: '#60A5FA',
          member: '#38BDF8',
          trial: '#FACC15',
        },
        text: {
          primary: '#EEF6F8',
          secondary: '#B3C7CE',
          muted: '#93AAB3',
        },
        border: {
          subtle: 'rgba(255, 255, 255, 0.08)',
          hover: 'rgba(255, 255, 255, 0.16)',
        }
      },
      fontFamily: {
        heading: ['"Archivo"', 'sans-serif'],
        sans: ['"Archivo"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
        pixel: ['"Silkscreen"', 'monospace'],
      },
      // Near-square corners everywhere: the shapes on this site are blocks.
      borderRadius: {
        md: '3px',
        lg: '3px',
        xl: '4px',
        '2xl': '6px',
        '3xl': '8px',
      },
      boxShadow: {
        'glass': '0 16px 40px -16px rgba(0, 8, 12, 0.7)',
        'glass-sm': '0 8px 20px -10px rgba(0, 8, 12, 0.6)',
        'glow-cyan': '0 0 0 1px rgba(34, 211, 238, 0.35)',
        'glow-owner': '0 0 28px -4px rgba(96, 165, 250, 0.35)',
        'glow-member': '0 0 28px -4px rgba(56, 189, 248, 0.35)',
        'glow-trial': '0 0 28px -4px rgba(250, 204, 21, 0.35)',
      },
      transitionTimingFunction: {
        'out-Quart': 'cubic-bezier(0.23, 1, 0.32, 1)',
      }
    },
  },
  plugins: [],
}
