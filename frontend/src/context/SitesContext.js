import React, { createContext, useContext, useState } from 'react';
import { getSitesWithCellules } from '../services/api';

const SitesContext = createContext();

export function SitesProvider({ children }) {
  const [sites,   setSites]   = useState([]);
  const [loading, setLoading] = useState(false);
  const [shown,   setShown]   = useState(false);
  const [dept,    setDept]    = useState('06');
  const [techno,  setTechno]  = useState('');

  async function chargerSites() {
  setLoading(true);
  var params = { limit: 500 };
  if (dept)   params.departement = dept;
  if (techno) params.techno      = techno;
  var resp = await getSitesWithCellules(params);
  var data = Array.isArray(resp.data) ? resp.data : [];

  // Si pas de filtre techno, mélanger 4G et 5G équitablement
  if (!techno) {
    var data4g = data.filter(function(s){ return s.techno === '4G'; }).slice(0, 250);
    var data5g = data.filter(function(s){ return s.techno === '5G'; }).slice(0, 250);
    data = data4g.concat(data5g);
  }

  setSites(data);
  setShown(true);
  setLoading(false);
}

  function masquerSites() {
    setSites([]);
    setShown(false);
  }

  return (
    <SitesContext.Provider value={{
      sites, loading, shown, dept, techno,
      setDept, setTechno, chargerSites, masquerSites
    }}>
      {children}
    </SitesContext.Provider>
  );
}

export function useSites() {
  return useContext(SitesContext);
}