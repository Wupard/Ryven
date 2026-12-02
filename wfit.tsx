// @ts-ignore
import React from 'react';
// @ts-ignore
import ReactDOM from 'react-dom/client';
import './wfit.css';
import App from './App';
import { registerSW } from 'virtual:pwa-register';

if (import.meta.env.MODE !== 'android' && 'serviceWorker' in navigator) {
  registerSW({ immediate: true });
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  // @ts-ignore
  <React.StrictMode>
    <App />
  </React.StrictMode>
);