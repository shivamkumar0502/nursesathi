import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './lib/auth';
import { SiteProvider } from './lib/site';
import { NotificationProvider } from './lib/notifications';
import './index.css';
import { markDeviceTier } from './lib/motion';
import { startApp } from './lib/pwa';

markDeviceTier();
startApp();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <SiteProvider>
          <NotificationProvider>
            <App />
          </NotificationProvider>
        </SiteProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
