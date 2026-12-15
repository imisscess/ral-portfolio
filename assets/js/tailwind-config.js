// Shared Tailwind config for CDN
tailwind.config = {
  theme: {
    extend: {
      colors: {
        cyber: {
          dark: '#050505',
          darker: '#020202',
          gray: '#111111',
          neonRed: '#FF3333',
          neonOrange: '#FF6B00',
          neonCyan: '#00F3FF',
        },
      },
      fontFamily: {
        display: ['Cabinet Grotesk', 'sans-serif'],
        body: ['Satoshi', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
};
