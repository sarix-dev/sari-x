import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerSariServiceWorker } from './services/pushNotificationService.ts';

registerSariServiceWorker().catch(() => {});

createRoot(document.getElementById('root')!).render(<App />);

