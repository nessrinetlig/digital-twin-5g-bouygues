import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import Carte from './pages/Carte';
import Carte3D from './pages/Carte3D';
import { SitesProvider } from './context/SitesContext';
import Analyse from './pages/Analyse';
import './App.css';

function App() {
  return (
    <BrowserRouter>
      <SitesProvider>
        <div style={{ fontFamily: 'Inter, sans-serif' }}>
          <Navbar />
          <Routes>
            <Route path="/"        element={<Dashboard />} />
            <Route path="/carte"   element={<Carte />}     />
            <Route path="/carte3d" element={<Carte3D />}   />
            <Route path="/analyse" element={<Analyse />} />
          </Routes>
        </div>
      </SitesProvider>
    </BrowserRouter>
  );
}

export default App;