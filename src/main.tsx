import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App.tsx';
import { ApkAuthBridgeView } from './components/ApkAuthBridgeView.tsx';
import './index.css';

const isApkAuthBridge =
  !Capacitor.isNativePlatform() &&
  new URLSearchParams(window.location.search).get('apkAuth') === '1';

createRoot(document.getElementById('root')!).render(
  isApkAuthBridge ? <ApkAuthBridgeView /> : <App />
);
