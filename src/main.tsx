import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

window.addEventListener('error', (e) => {
  const el = document.getElementById('root');
  if (el) el.innerText = 'Error: ' + (e?.error?.stack || e?.message || String(e));
});

window.addEventListener('unhandledrejection', (e) => {
  const el = document.getElementById('root');
  if (el) el.innerText = 'Promise Error: ' + String(e?.reason || '');
});

createRoot(document.getElementById('root')!).render(React.createElement(App));
