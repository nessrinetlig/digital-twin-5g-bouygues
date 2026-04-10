import React, { useState, useRef } from 'react';
import { MapContainer, TileLayer, SVGOverlay } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { useSites } from '../context/SitesContext';

const BANDE_COLORS = {
  'LTE800':  '#22c55e',
  'LTE1800': '#3b82f6',
  'LTE2100': '#a855f7',
  'LTE2600': '#f97316',
  'LTE700':  '#06b6d4',
  'IOT800':  '#facc15',
  'NR2100':  '#ef4444',
  'NR3500':  '#ec4899',
};

const ETAT_COLORS = {
  'En exploitation': '#22c55e',
  'Non exploité':    '#ef4444',
  'Démonté':         '#888780',
  'Gelé':            '#f97316',
  'Inconnu':         '#7a8494',
};

function Carte() {
  const { sites, loading, shown, dept, techno, setDept, setTechno, chargerSites, masquerSites } = useSites();
  const [filtre,   setFiltre]   = useState('techno');
  const [selected, setSelected] = useState(null);
  const selectedRef = useRef(null);

  const departements = ['06','13','30','34','83','84','04','05','11','66'];

  function handleSiteClick(site) {
    selectedRef.current = site;
    setSelected(Object.assign({}, site));
  }

  function handleMasquer() {
    masquerSites();
    setSelected(null);
    selectedRef.current = null;
  }

  var allLons = sites.map(function(s){ return s.longitude; }).filter(Boolean);
  var allLats = sites.map(function(s){ return s.latitude;  }).filter(Boolean);
  var bounds = allLons.length > 0 ? [
    [Math.min.apply(null, allLats) - 0.1, Math.min.apply(null, allLons) - 0.1],
    [Math.max.apply(null, allLats) + 0.1, Math.max.apply(null, allLons) + 0.1],
  ] : [[43.0, 1.0], [45.0, 9.0]];

  var lonMin = bounds[0][1], latMin = bounds[0][0];
  var lonMax = bounds[1][1], latMax = bounds[1][0];
  var W = 1000, H = 800;

  function toXY(lon, lat) {
    return {
      x: ((lon - lonMin) / (lonMax - lonMin)) * W,
      y: H - ((lat - latMin) / (latMax - latMin)) * H,
    };
  }

  return (
    <div style={{ position:'relative', height:'calc(100vh - 60px)' }}>

      <div style={{
        display:'flex', alignItems:'center', gap:'12px',
        padding:'10px 16px', backgroundColor:'#111827',
        borderBottom:'1px solid #1a2540', flexWrap:'wrap'
      }}>
        <span style={{ color:'#7a8494', fontSize:'13px' }}>Colorer par :</span>
        <select value={filtre} onChange={function(e){ setFiltre(e.target.value); }}
          style={{ backgroundColor:'#1a2540', color:'#fff', border:'1px solid #2a3550', borderRadius:'6px', padding:'4px 8px', fontSize:'13px' }}>
          <option value="techno">4G / 5G</option>
          <option value="etat">État exploitation</option>
          <option value="bande">Bande fréquence</option>
        </select>

        <span style={{ color:'#7a8494', fontSize:'13px' }}>Département :</span>
        <select value={dept} onChange={function(e){ setDept(e.target.value); }}
          style={{ backgroundColor:'#1a2540', color:'#fff', border:'1px solid #2a3550', borderRadius:'6px', padding:'4px 8px', fontSize:'13px' }}>
          <option value="">Tous</option>
          {departements.map(function(d){ return <option key={d} value={d}>{d}</option>; })}
        </select>

        <span style={{ color:'#7a8494', fontSize:'13px' }}>Techno :</span>
        <select value={techno} onChange={function(e){ setTechno(e.target.value); }}
          style={{ backgroundColor:'#1a2540', color:'#fff', border:'1px solid #2a3550', borderRadius:'6px', padding:'4px 8px', fontSize:'13px' }}>
          <option value="">4G + 5G</option>
          <option value="4G">4G</option>
          <option value="5G">5G</option>
        </select>

        {!shown ? (
          <button onClick={chargerSites} disabled={loading}
            style={{ padding:'6px 16px', fontSize:'13px', cursor:'pointer', backgroundColor:'#3b82f6', color:'#fff', border:'none', borderRadius:'6px', fontWeight:'500' }}>
            {loading ? 'Chargement...' : 'Afficher les antennes'}
          </button>
        ) : (
          <button onClick={handleMasquer}
            style={{ padding:'6px 16px', fontSize:'13px', cursor:'pointer', backgroundColor:'#ef4444', color:'#fff', border:'none', borderRadius:'6px', fontWeight:'500' }}>
            Masquer
          </button>
        )}

        <span style={{ color:'#3b82f6', fontSize:'13px', marginLeft:'auto' }}>
          {shown ? sites.length + ' sites' : ''}
        </span>
      </div>

      <div style={{ display:'flex', gap:'12px', padding:'5px 16px', backgroundColor:'#0d1117', flexWrap:'wrap' }}>
        {filtre === 'techno' && (
          <>
            <span style={{ display:'flex', alignItems:'center', gap:'4px', fontSize:'11px', color:'#7a8494' }}>
              <span style={{ width:'8px', height:'8px', borderRadius:'50%', background:'#3b82f6', display:'inline-block' }}/> 4G
            </span>
            <span style={{ display:'flex', alignItems:'center', gap:'4px', fontSize:'11px', color:'#7a8494' }}>
              <span style={{ width:'8px', height:'8px', borderRadius:'50%', background:'#ef4444', display:'inline-block' }}/> 5G
            </span>
          </>
        )}
        {filtre === 'etat' && Object.entries(ETAT_COLORS).map(function(entry){
          return (
            <span key={entry[0]} style={{ display:'flex', alignItems:'center', gap:'4px', fontSize:'11px', color:'#7a8494' }}>
              <span style={{ width:'8px', height:'8px', borderRadius:'50%', background:entry[1], display:'inline-block' }}/> {entry[0]}
            </span>
          );
        })}
        {filtre === 'bande' && Object.entries(BANDE_COLORS).map(function(entry){
          return (
            <span key={entry[0]} style={{ display:'flex', alignItems:'center', gap:'4px', fontSize:'11px', color:'#7a8494' }}>
              <span style={{ width:'8px', height:'8px', borderRadius:'50%', background:entry[1], display:'inline-block' }}/> {entry[0]}
            </span>
          );
        })}
      </div>

      <MapContainer
        center={[43.7, 7.2]}
        zoom={11}
        style={{ height:'calc(100vh - 130px)', width:'100%' }}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; CartoDB'
        />

        {shown && sites.length > 0 && (
          <SVGOverlay
            bounds={bounds}
            attributes={{ viewBox: '0 0 ' + W + ' ' + H, style: 'pointer-events: all;' }}
          >
            {sites.map(function(site) {
              if (!site.longitude || !site.latitude) return null;
              var p0    = toXY(site.longitude, site.latitude);
              var cells = site.cellules || [];
              var seen  = new Set();
              var uniqueCells = cells.filter(function(cell) {
                if (cell.azimuth == null) return false;
                var key = Math.round(cell.azimuth / 15) * 15;
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
              });

              return (
                <g
                  key={site.numprj + site.techno}
                  style={{ cursor:'pointer', pointerEvents:'all' }}
                  onClick={function(e) {
                    e.stopPropagation();
                    handleSiteClick(site);
                  }}
                >
                  {uniqueCells.slice(0, 6).map(function(cell, i) {
                    var az     = (cell.azimuth || 0) * Math.PI / 180;
                    var col    = filtre === 'techno'
                      ? (site.techno === '5G' ? '#ef4444' : '#3b82f6')
                      : filtre === 'etat'
                      ? (ETAT_COLORS[site.etat] || '#7a8494')
                      : (BANDE_COLORS[cell.bande] || '#7a8494');
                    var r      = cell.bande && cell.bande.startsWith('NR') ? 8 : 12;
                    var spread = 30 * Math.PI / 180;
                    var x1 = p0.x + r * Math.sin(az - spread);
                    var y1 = p0.y - r * Math.cos(az - spread);
                    var x2 = p0.x + r * Math.sin(az + spread);
                    var y2 = p0.y - r * Math.cos(az + spread);
                    return (
                      <path
                        key={i}
                        d={'M ' + p0.x + ' ' + p0.y + ' L ' + x1 + ' ' + y1 + ' A ' + r + ' ' + r + ' 0 0 1 ' + x2 + ' ' + y2 + ' Z'}
                        fill={col}
                        fillOpacity={cell.etat === 'En exploitation' ? 0.55 : 0.15}
                        stroke={col}
                        strokeWidth={0.8}
                        style={{ pointerEvents:'all' }}
                      />
                    );
                  })}
                  <g transform={'translate(' + p0.x + ',' + p0.y + ')'} style={{ pointerEvents:'all' }}>
  {/* Base/socle */}
  <rect x={-2} y={2} width={4} height={4}
    fill={site.techno === '5G' ? '#ef4444' : '#3b82f6'}
  />
  {/* Mât */}
  <rect x={-1} y={-8} width={2} height={10}
    fill={site.techno === '5G' ? '#ef4444' : '#3b82f6'}
  />
  {/* Panneau antenne gauche */}
  <rect x={-6} y={-10} width={3} height={7} rx={1}
    fill={site.techno === '5G' ? '#ef4444' : '#3b82f6'}
    opacity={0.9}
  />
  {/* Panneau antenne droite */}
  <rect x={3} y={-10} width={3} height={7} rx={1}
    fill={site.techno === '5G' ? '#ef4444' : '#3b82f6'}
    opacity={0.9}
  />
  {/* Bras gauche */}
  <line x1={-3} y1={-7} x2={-6} y2={-7}
    stroke={site.techno === '5G' ? '#ef4444' : '#3b82f6'}
    strokeWidth={1}
  />
  {/* Bras droite */}
  <line x1={3} y1={-7} x2={6} y2={-7}
    stroke={site.techno === '5G' ? '#ef4444' : '#3b82f6'}
    strokeWidth={1}
  />
  {/* Cercle cliquable invisible */}
  <circle cx={0} cy={0} r={10}
    fill="transparent"
    style={{ pointerEvents:'all' }}
  />
</g>
                </g>
              );
            })}
          </SVGOverlay>
        )}
      </MapContainer>

      {selected && (
        <div style={{
          position:'absolute', top:'60px', right:'16px', zIndex:9999,
          backgroundColor:'#111827', border:'1px solid #1a2540',
          borderRadius:'12px', padding:'16px', width:'280px',
          boxShadow:'0 4px 20px rgba(0,0,0,0.5)'
        }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'12px' }}>
            <div>
              <div style={{ color:'#fff', fontWeight:'600', fontSize:'15px' }}>{selected.numprj}</div>
              <div style={{ color:'#7a8494', fontSize:'11px', marginTop:'2px' }}>{selected.ville} · {selected.departement}</div>
            </div>
            <button onClick={function(){ setSelected(null); }}
              style={{ background:'none', border:'none', color:'#7a8494', cursor:'pointer', fontSize:'18px' }}>✕</button>
          </div>

          <div style={{ borderTop:'1px solid #1a2540', paddingTop:'10px', marginBottom:'10px' }}>
            {[
              ['Techno',       selected.techno],
              ['État',         selected.etat],
              ['Constructeur', selected.constructeur],
              ['Type',         selected.type_couverture],
              ['Bandes',       selected.bandes],
              ['Nb cellules',  selected.nb_cellules],
              ['Adresse',      selected.adresse],
            ].map(function(row) {
              return (
                <div key={row[0]} style={{
                  display:'flex', justifyContent:'space-between', alignItems:'flex-start',
                  padding:'5px 0', borderBottom:'1px solid #1a2540', fontSize:'12px', gap:'8px'
                }}>
                  <span style={{ color:'#7a8494', flexShrink:0 }}>{row[0]}</span>
                  <span style={{
                    color: row[0] === 'Techno' ? (row[1] === '5G' ? '#ef4444' : '#3b82f6')
                         : row[0] === 'État'   ? (ETAT_COLORS[row[1]] || '#fff')
                         : '#fff',
                    fontWeight: row[0] === 'Techno' || row[0] === 'État' ? '600' : '400',
                    textAlign:'right', wordBreak:'break-word'
                  }}>{row[1]}</span>
                </div>
              );
            })}
          </div>

          <div>
            <div style={{ color:'#7a8494', fontSize:'11px', fontWeight:'500', marginBottom:'6px' }}>
              Secteurs ({(selected.cellules || []).length}) :
            </div>
            <div style={{ maxHeight:'160px', overflowY:'auto' }}>
              {(selected.cellules || []).map(function(cell, i) {
                return (
                  <div key={i} style={{
                    display:'grid', gridTemplateColumns:'1fr 1fr 1fr',
                    gap:'4px', fontSize:'11px', padding:'4px 0',
                    borderBottom:'1px solid #1a2540'
                  }}>
                    <span style={{ color: BANDE_COLORS[cell.bande] || '#7a8494', fontWeight:'500' }}>{cell.bande}</span>
                    <span style={{ color:'#c8cdd8' }}>Az: {cell.azimuth}°</span>
                    <span style={{ color:'#c8cdd8' }}>Tilt: {cell.tilt_total}°</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Carte;