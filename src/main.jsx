import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import './theme-v2.css';
import './photos.css';
import './persona.css';
import './pro.css';
import { installScreenGuard } from './secure.js';

installScreenGuard();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
