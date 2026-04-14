import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import axios from 'axios';


const API = axios.create({ baseURL: 'http://127.0.0.1:8000' });

function Analyse() {
  const [dept,       setDept]       = useState('06');
  const [couverture, setCouverture] = useState([]);
  const [stats,      setStats]      = useState(null);
  const [loading,    setLoading]    = useState(false);
  const [vue,        setVue]        = useState('carte');

  const departements = ['06','13','30','34','83','84','04','05','11','66'];

  const ZOOM_COORDS = {
    '06':{lat:43.7, lon:7.2},  '13':{lat:43.4, lon:5.4},
    '83':{lat:43.4, lon:6.1},  '34':{lat:43.6, lon:3.9},
    '30':{lat:43.9, lon:4.4},  '84':{lat:44.0, lon:5.0},
    '04':{lat:44.1, lon:6.2},  '05':{lat:44.6, lon:6.3},
    '11':{lat:43.2, lon:2.5},  '66':{lat:42.7, lon:2.8},
  };

  useEffect(() => {
    API.get('/analyse/stats-globales').then(function(r){ setStats(r.data); });
  }, []);

  async function analyser() {
    setLoading(true);
    var r = await API.get('/analyse/couverture', { params: { departement: dept } });
    setCouverture(Array.isArray(r.data) ? r.data : []);
    setLoading(false);
  }

  var center = ZOOM_COORDS[dept] || {lat:43.8, lon:5.5};

  var nbBonne      = couverture.filter(function(c){ return c.niveau === 'Bonne'; }).length;
  var nbPartielle  = couverture.filter(function(c){ return c.niveau === 'Partielle'; }).length;
  var nbInsuff     = couverture.filter(function(c){ return c.niveau === 'Insuffisante'; }).length;
  var popNonCouv   = couverture.filter(function(c){ return c.niveau !== 'Bonne'; }).reduce(function(a,c){ return a + c.population; }, 0);

  return (
    <div style={{ height:'calc(100vh - 60px)', backgroundColor:'#0d1117', overflow:'auto' }}>

      {/* Header */}
      <div style={{ padding:'12px 16px', backgroundColor:'#111827', borderBottom:'1px solid #1a2540', display:'flex', alignItems:'center', gap:'12px', flexWrap:'wrap' }}>
        <span style={{ color:'#fff', fontSize:'14px', fontWeight:'600' }}>🧠 Analyse Intelligence Réseau</span>

        <span style={{ color:'#7a8494', fontSize:'13px' }}>Département :</span>
        <select value={dept} onChange={function(e){ setDept(e.target.value); }}
          style={{ backgroundColor:'#1a2540', color:'#fff', border:'1px solid #2a3550', borderRadius:'6px', padding:'4px 8px', fontSize:'13px' }}>
          {departements.map(function(d){ return <option key={d} value={d}>{d}</option>; })}
        </select>

        <button onClick={analyser} disabled={loading}
          style={{ padding:'6px 16px', fontSize:'13px', cursor:'pointer', backgroundColor:'#6366f1', color:'#fff', border:'none', borderRadius:'6px', fontWeight:'500' }}>
          {loading ? 'Analyse...' : '🔍 Analyser'}
        </button>

        <div style={{ marginLeft:'auto', display:'flex', gap:'8px' }}>
          <button onClick={function(){ setVue('carte'); }}
            style={{ padding:'5px 12px', fontSize:'12px', cursor:'pointer', backgroundColor: vue==='carte' ? '#3b82f6' : '#1a2540', color:'#fff', border:'none', borderRadius:'6px' }}>
            🗺️ Carte
          </button>
          <button onClick={function(){ setVue('tableau'); }}
            style={{ padding:'5px 12px', fontSize:'12px', cursor:'pointer', backgroundColor: vue==='tableau' ? '#3b82f6' : '#1a2540', color:'#fff', border:'none', borderRadius:'6px' }}>
            📊 Tableau
          </button>
        </div>
      </div>

      {/* KPIs globaux */}
      {stats && (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(5, 1fr)', gap:'12px', padding:'12px 16px' }}>
          {[
            { label:'Sites 4G',          value: stats.nb_sites_4g.toLocaleString(),      color:'#3b82f6' },
            { label:'Sites 5G',          value: stats.nb_sites_5g.toLocaleString(),      color:'#ef4444' },
            { label:'Sites 5G actifs',   value: stats.nb_actifs_5g.toLocaleString(),     color:'#22c55e' },
            { label:'Taux déploiement',  value: stats.taux_deploiement_5g + '%',         color:'#f97316' },
            { label:'Population MED',    value: (stats.pop_totale/1000000).toFixed(1)+'M', color:'#a855f7' },
          ].map(function(k) {
            return (
              <div key={k.label} style={{ backgroundColor:'#111827', border:'1px solid #1a2540', borderRadius:'10px', padding:'14px', textAlign:'center' }}>
                <div style={{ color: k.color, fontSize:'22px', fontWeight:'700' }}>{k.value}</div>
                <div style={{ color:'#7a8494', fontSize:'11px', marginTop:'4px' }}>{k.label}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* KPIs analyse département */}
      {couverture.length > 0 && (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(4, 1fr)', gap:'12px', padding:'0 16px 12px' }}>
          {[
            { label:'Communes analysées', value: couverture.length,                  color:'#3b82f6' },
            { label:'Bonne couverture',   value: nbBonne,                            color:'#22c55e' },
            { label:'Couverture partielle',value: nbPartielle,                       color:'#f97316' },
            { label:'Pop. non couverte',  value: popNonCouv.toLocaleString()+' hab', color:'#ef4444' },
          ].map(function(k) {
            return (
              <div key={k.label} style={{ backgroundColor:'#111827', border:'1px solid #1a2540', borderRadius:'10px', padding:'12px', textAlign:'center' }}>
                <div style={{ color: k.color, fontSize:'20px', fontWeight:'700' }}>{k.value}</div>
                <div style={{ color:'#7a8494', fontSize:'11px', marginTop:'4px' }}>{k.label}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Vue Carte */}
      {vue === 'carte' && (
        <div style={{ padding:'0 16px 16px' }}>
          <MapContainer
            center={[center.lat, center.lon]}
            zoom={10}
            style={{ height:'400px', borderRadius:'10px', border:'1px solid #1a2540' }}
          >
            <TileLayer
              url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
              attribution='&copy; CartoDB'
            />
            {couverture.map(function(c) {
              return (
                <CircleMarker
                  key={c.com}
                  center={[c.lat, c.lon]}
                  radius={Math.max(8, Math.min(30, c.population / 5000))}
                  pathOptions={{ color: c.couleur, fillColor: c.couleur, fillOpacity: 0.7, weight: 2 }}
                >
                  <Popup>
                    <div style={{ fontSize:'12px', lineHeight:'1.8' }}>
                      <b>Commune {c.com}</b><br/>
                      Population : {c.population.toLocaleString()}<br/>
                      Sites 5G proches : {c.nb_sites_5g}<br/>
                      Sites actifs : {c.nb_actifs}<br/>
                      Distance min : {c.dist_min_km} km<br/>
                      <span style={{ color: c.couleur, fontWeight:'bold' }}>Couverture : {c.niveau}</span>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
          </MapContainer>

          {/* Légende */}
          <div style={{ display:'flex', gap:'16px', marginTop:'8px', justifyContent:'center' }}>
            {[['#22c55e','Bonne couverture'],['#f97316','Partielle'],['#ef4444','Insuffisante']].map(function(l){
              return (
                <span key={l[1]} style={{ display:'flex', alignItems:'center', gap:'6px', fontSize:'12px', color:'#7a8494' }}>
                  <span style={{ width:'12px', height:'12px', borderRadius:'50%', background:l[0], display:'inline-block' }}/>
                  {l[1]}
                </span>
              );
            })}
            <span style={{ fontSize:'12px', color:'#7a8494' }}>· Taille = population</span>
          </div>
        </div>
      )}

      {/* Vue Tableau */}
      {vue === 'tableau' && couverture.length > 0 && (
        <div style={{ padding:'0 16px 16px' }}>
          <div style={{ backgroundColor:'#111827', border:'1px solid #1a2540', borderRadius:'10px', overflow:'hidden' }}>
            <table style={{ width:'100%', borderCollapse:'collapse', fontSize:'12px' }}>
              <thead>
                <tr style={{ backgroundColor:'#1a2540' }}>
                  {['Commune','Population','Sites 5G','Actifs','Dist. min','Score','Couverture'].map(function(h){
                    return <th key={h} style={{ padding:'10px 12px', color:'#7a8494', textAlign:'left', fontWeight:'500' }}>{h}</th>;
                  })}
                </tr>
              </thead>
              <tbody>
                {couverture.map(function(c, i) {
                  return (
                    <tr key={c.com} style={{ borderTop:'1px solid #1a2540', backgroundColor: i%2===0 ? '#111827' : '#0d1117' }}>
                      <td style={{ padding:'8px 12px', color:'#fff', fontWeight:'500' }}>{c.com}</td>
                      <td style={{ padding:'8px 12px', color:'#c8cdd8' }}>{c.population.toLocaleString()}</td>
                      <td style={{ padding:'8px 12px', color:'#c8cdd8' }}>{c.nb_sites_5g}</td>
                      <td style={{ padding:'8px 12px', color:'#22c55e' }}>{c.nb_actifs}</td>
                      <td style={{ padding:'8px 12px', color:'#c8cdd8' }}>{c.dist_min_km} km</td>
                      <td style={{ padding:'8px 12px' }}>
                        <div style={{ backgroundColor:'#1a2540', borderRadius:'4px', height:'6px', width:'100px' }}>
                          <div style={{ backgroundColor: c.couleur, borderRadius:'4px', height:'6px', width: c.score+'%' }}/>
                        </div>
                      </td>
                      <td style={{ padding:'8px 12px' }}>
                        <span style={{ backgroundColor: c.couleur+'22', color: c.couleur, padding:'2px 8px', borderRadius:'12px', fontWeight:'500' }}>
                          {c.niveau}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default Analyse;