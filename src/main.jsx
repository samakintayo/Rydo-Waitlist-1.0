import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { warmLazyImages } from './lib/warm-images.js';
import './styles/global.css';
import './styles/landing.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);

warmLazyImages();
