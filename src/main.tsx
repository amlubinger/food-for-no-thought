import { createRoot } from 'react-dom/client';
import { App } from './App';
import { seedDemo } from './demo';
import { DEMO } from './store';
import './styles.css';

if (DEMO) seedDemo();
createRoot(document.getElementById('root')!).render(<App />);

// Ask the browser not to clear saved places when storage runs low.
void navigator.storage?.persist?.();
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js');
