import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

function showErr(title: string, msg: string) {
  const el = document.getElementById('root');
  if (el) {
    el.style.background = '#111';
    el.style.color = '#fff';
    el.style.padding = '16px';
    el.style.whiteSpace = 'pre-wrap';
    el.innerText = title + ':\n' + msg;
  }
}

window.addEventListener('error', (e) => {
  const err = (e as ErrorEvent).error;
  showErr('Window Error', (err && err.stack) || (e as ErrorEvent).message || String(e));
});

window.addEventListener('unhandledrejection', (e) => {
  const reason = (e as PromiseRejectionEvent).reason;
  showErr('Promise Error', (reason && (reason.stack || reason.message)) || String(reason || ''));
});

import('./App.tsx')
  .then((m) => {
    createRoot(document.getElementById('root')!).render(React.createElement(m.default));
  })
  .catch((err) => {
    showErr('App Load Error', (err && err.stack) || String(err));
  });
