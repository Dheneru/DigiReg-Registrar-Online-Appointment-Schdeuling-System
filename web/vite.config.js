import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react({
      // Disable react refresh overlay for faster updates
      include: '**/*.{jsx,tsx}',
    }),
    tailwindcss(),
  ],
  server: {
    host: '0.0.0.0',
    open: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
    // Aggressive dev server optimizations
    hmr: {
      overlay: false,
    },
    watch: {
      usePolling: false,
      ignored: ['**/node_modules/**', '**/.git/**'],
    },
    // Faster startup
    warmup: {
      clientFiles: ['./src/main.jsx', './src/App.jsx'],
    },
    // Disable source maps in dev for speed
    sourcemap: false,
  },
  build: {
    // Optimize build performance
    target: 'esnext',
    minify: 'esbuild',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          icons: ['lucide-react'],
          http: ['axios'],
        },
      },
    },
  },
  optimizeDeps: {
    // Pre-bundle all heavy dependencies
    include: [
      'react', 
      'react-dom', 
      'react-router-dom', 
      'lucide-react', 
      'recharts', 
      'axios',
    ],
    esbuildOptions: {
      target: 'esnext',
      treeShaking: true,
    },
    // Force optimization on startup
    force: true,
  },
  esbuild: {
    target: 'esnext',
    format: 'esm',
    // Drop console in production
    drop: ['console', 'debugger'],
    // Faster builds
    legalComments: 'none',
  },
  css: {
    devSourcemap: false,
  },
  // Disable type checking during dev for speed
  clearScreen: false,
  logLevel: 'warn',
})
