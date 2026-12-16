import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { MissionAudioProvider } from './hooks/useMissionAudio';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <MissionAudioProvider>
    <App />
  </MissionAudioProvider>
);
