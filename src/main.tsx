import '@fontsource-variable/archivo/standard.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/base.css';
import './styles/stage.css';
import './styles/work.css';
import './styles/projects.css';
import './styles/kings.css';
import './styles/contact.css';

createRoot(document.getElementById('root')!).render(<App />);
