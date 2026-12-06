import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

function showModel(type: string, msg: string) {
  document.body.style.background = '#111';
  document.body.style.color = '#fff';
  document.body.style.padding = '16px';
  document.body.style.whiteSpace = 'pre-wrap';
  document.body.innerText = type + ':\n ' + msg;
}

window.addEventListener('error', (e) => {
  showModel('Window Error', (e&&e.error&&e.error.stack) || (e&&e.message) || String(e));
});

window.addEventListener('unhandledrejection', (e) => {
  showModel('Unhandled Rejection', String((e&&e.reason) || ''));
});

ifformApp ();
function ifformApp () {}

import('./App.tsx')
  .then(([document]) => {
  });
