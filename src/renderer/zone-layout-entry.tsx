import React from 'react';
import ReactDOM from 'react-dom/client';
import { ZoneLayoutPage } from './pages/ZoneLayoutPage';

const root = document.getElementById('root');
if (!root) throw new Error('Zone Layout root was not found');
ReactDOM.createRoot(root).render(<React.StrictMode><ZoneLayoutPage /></React.StrictMode>);
