import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<>
    <p style={{margin:0,padding:'4px',textAlign:'center',fontSize:12}}>18+ only · Virtual chips with no cash value</p>
    <App />
    </>);
