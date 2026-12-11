import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
    <Toaster
      position="top-right"
      toastOptions={{
        style: {
          fontFamily: "'Inter', sans-serif",
          fontSize: '0.85rem',
          borderRadius: '10px',
          background: '#162338',
          color: '#F8FAFC',
          border: '1px solid rgba(148, 163, 184, 0.25)',
          boxShadow: '0 12px 28px rgba(2, 6, 23, 0.45)'
        }
      }}
    />
  </BrowserRouter>
);
