import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import Spaces from './spaces/Spaces.tsx';
import './index.css';
import './spaces/finish.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div className="brand-opening" aria-hidden="true" onAnimationEnd={e=>{if(e.target===e.currentTarget)e.currentTarget.hidden=true}}>
      <div>{[..."BBTV."].map((letter,i)=><b key={i} style={{animationDelay:i*75+"ms"}}>{letter}</b>)}</div>
    </div>
    {location.pathname === "/classic" || new URLSearchParams(location.search).has("room") ? <App /> : <Spaces />}
  </StrictMode>,
);
