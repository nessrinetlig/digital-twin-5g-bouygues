import React, { useState, useRef, useEffect } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.heat';
import { useSites } from '../context/SitesContext';
import { getPopulation, getCouvertureReelle, getCoverageCarte } from '../services/api';
import { MapContainer, TileLayer, useMap, Polygon, Popup, CircleMarker, Marker } from 'react-leaflet';

const BANDE_COLORS = {
  'LTE700':  '#06b6d4', 'LTE800':  '#22c55e', 'IOT800':  '#facc15',
  'LTE1800': '#3b82f6', 'LTE2100': '#a855f7', 'LTE2600': '#f97316',
  'NR2100':  '#ef4444', 'NR3500':  '#ec4899',
};

const FREQ_LABELS = {
  'LTE700': '700 MHz', 'LTE800': '800 MHz', 'IOT800': '800 MHz IoT',
  'LTE1800': '1800 MHz', 'LTE2100': '2100 MHz', 'LTE2600': '2600 MHz',
  'NR2100': '2100 MHz 5G', 'NR3500': '3500 MHz 5G',
};

const ETAT_COLORS = {
  'En exploitation': '#22c55e', 'Non exploité': '#ef4444',
  'Non exploite': '#ef4444', 'Démonté': '#888780',
  'Gelé': '#f97316', 'Inconnu': '#7a8494',
};

const BASEMAPS = {
  'osm':        { url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',             label: 'OpenStreetMap' },
  'carto_dark': { url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',  label: 'CartoDB Dark' },
  'carto_light':{ url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', label: 'CartoDB Light' },
  'satellite':  { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', label: 'Satellite' },
  'topo':       { url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',               label: 'Topographie' },
};

function getCoverageColor(rayon_m) {
  if (rayon_m > 3000) return '#22c55e';
  if (rayon_m > 1500) return '#f97316';
  return '#ef4444';
}

function sectorPolygon(lat, lon, azimuth_deg, rayon_m, spread_deg) {
  const R = 6371000;
  const az = azimuth_deg * Math.PI / 180;
  const spread = spread_deg * Math.PI / 180;
  const d = rayon_m / R;
  const lat1 = lat * Math.PI / 180;
  const lon1 = lon * Math.PI / 180;
  function destPoint(bearing) {
    const lat2 = Math.asin(Math.sin(lat1)*Math.cos(d)+Math.cos(lat1)*Math.sin(d)*Math.cos(bearing));
    const lon2 = lon1 + Math.atan2(Math.sin(bearing)*Math.sin(d)*Math.cos(lat1), Math.cos(d)-Math.sin(lat1)*Math.sin(lat2));
    return [lat2*180/Math.PI, lon2*180/Math.PI];
  }
  const points = [[lat, lon]];
  for (let i = 0; i <= 8; i++) points.push(destPoint(az - spread + (2*spread*i/8)));
  points.push([lat, lon]);
  return points;
}

function createSiteIcon(site, filtre, isSelected) {
  var col = filtre === 'techno'
    ? (site.techno === '5G' ? '#ef4444' : '#3b82f6')
    : filtre === 'etat'
    ? (ETAT_COLORS[site.etat] || '#7a8494')
    : '#3b82f6';

  var cells = site.cellules || [];
  var seen  = new Set();
  var uniqueCells = cells.filter(function(cell) {
    if (cell.azimuth == null) return false;
    var key = Math.round(cell.azimuth / 15) * 15;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 6);

  var size = 70;
  var cx = size / 2;
  var cy = size / 2;

  var sectorPaths = uniqueCells.map(function(cell) {
    var col2   = filtre === 'bande' ? (BANDE_COLORS[cell.bande] || '#7a8494') : col;
    var az     = (cell.azimuth || 0) * Math.PI / 180;
    var r      = cell.bande && cell.bande.startsWith('NR') ? 16 : 22;
    var spread = 30 * Math.PI / 180;
    var x1     = cx + r * Math.sin(az - spread);
    var y1     = cy - r * Math.cos(az - spread);
    var x2     = cx + r * Math.sin(az + spread);
    var y2     = cy - r * Math.cos(az + spread);
    var op     = cell.etat === 'En exploitation' ? 0.7 : 0.2;
    return '<path d="M '+cx+' '+cy+' L '+x1+' '+y1+' A '+r+' '+r+' 0 0 1 '+x2+' '+y2+' Z" fill="'+col2+'" fill-opacity="'+op+'" stroke="'+col2+'" stroke-width="0.8"/>';
  }).join('');

  var selectedRing = isSelected
    ? '<circle cx="'+cx+'" cy="'+cy+'" r="16" fill="none" stroke="#fff" stroke-width="2" opacity="0.8"/>'
    : '';

  var svgHtml = '<svg width="'+size+'" height="'+size+'" viewBox="0 0 '+size+' '+size+'" xmlns="http://www.w3.org/2000/svg">'
    + sectorPaths
    + selectedRing
    + '<ellipse cx="'+cx+'" cy="'+(cy+5)+'" rx="4" ry="1.5" fill="rgba(0,0,0,0.3)"/>'
    + '<path d="M '+cx+' '+(cy+5)+' C '+(cx-2)+' '+cy+' '+(cx-9)+' '+(cy-5)+' '+(cx-9)+' '+(cy-13)+' A 9 9 0 1 1 '+(cx+9)+' '+(cy-13)+' C '+(cx+9)+' '+(cy-5)+' '+(cx+2)+' '+cy+' '+cx+' '+(cy+5)+' Z" fill="'+col+'" stroke="rgba(0,0,0,0.2)" stroke-width="0.8"/>'
    + '<circle cx="'+cx+'" cy="'+(cy-13)+'" r="4.5" fill="#fff" opacity="0.9"/>'
    + '<circle cx="'+cx+'" cy="'+(cy-13)+'" r="2.5" fill="'+col+'"/>'
    + '</svg>';

  return L.divIcon({
    html:       svgHtml,
    className:  '',
    iconSize:   [size, size],
    iconAnchor: [cx, cy + 5],
  });
}

function HeatmapLayer({ data }) {
  const map = useMap();
  useEffect(() => {
    if (!data || data.length === 0) return;
    var heat = L.heatLayer(data.map(function(d){ return [d.lat, d.lon, d.population/10000]; }), {
      radius: 30, blur: 20, maxZoom: 10, max: 1.0,
      gradient: { 0.0:'blue', 0.3:'cyan', 0.5:'lime', 0.7:'yellow', 1.0:'red' }
    }).addTo(map);
    return function() { map.removeLayer(heat); };
  }, [data, map]);
  return null;
}

function FlyToLocation({ lat, lon, trigger }) {
  const map = useMap();
  useEffect(() => {
    if (lat && lon && trigger) {
      map.flyTo([lat, lon], 13, { duration: 1.5 });
    }
  }, [trigger]);
  return null;
}

function Carte() {
  const { sites, loading, shown, dept, techno, setDept, setTechno, chargerSites, masquerSites } = useSites();
  const [filtre,          setFiltre]          = useState('techno');
  const [basemap,         setBasemap]         = useState('osm');
  const [selected,        setSelected]        = useState(null);
  const [heatmap,         setHeatmap]         = useState(false);
  const [popData,         setPopData]         = useState([]);
  const [couverture,      setCouverture]      = useState(null);
  const [showCoverage,    setShowCoverage]    = useState(false);
  const [loadingCov,      setLoadingCov]      = useState(false);
  const [coverageMap,     setCoverageMap]     = useState(null);
  const [showCoverageMap, setShowCoverageMap] = useState(false);
  const [loadingMap,      setLoadingMap]      = useState(false);
  const [panelOpen,       setPanelOpen]       = useState(true);
  const [search,          setSearch]          = useState('');
  const [bandesActives,   setBandesActives]   = useState(new Set(Object.keys(BANDE_COLORS)));
  const [showLegend,      setShowLegend]      = useState(true);
  const [flyTrigger,      setFlyTrigger]      = useState(0);
  const [flyCoords,       setFlyCoords]       = useState(null);
  const selectedRef = useRef(null);

  const departements = ['06','13','30','34','83','84','04','05','11','66'];

  const countByBande = {};
  sites.forEach(function(site) {
    (site.cellules || []).forEach(function(cell) {
      if (cell.bande) countByBande[cell.bande] = (countByBande[cell.bande] || 0) + 1;
    });
  });

  var sitesFiltres = sites.filter(function(site) {
    if (search) {
      var s = search.toLowerCase();
      if (!site.numprj.toLowerCase().includes(s) &&
          !(site.ville && site.ville.toLowerCase().includes(s)) &&
          !(site.bandes && site.bandes.toLowerCase().includes(s))) return false;
    }
    if (bandesActives.size < Object.keys(BANDE_COLORS).length) {
      var siteBandes = (site.bandes || '').split(',');
      if (!siteBandes.some(function(b){ return bandesActives.has(b.trim()); })) return false;
    }
    return true;
  });

  var nb4g     = sitesFiltres.filter(function(s){ return s.techno === '4G'; }).length;
  var nb5g     = sitesFiltres.filter(function(s){ return s.techno === '5G'; }).length;
  var nbActifs = sitesFiltres.filter(function(s){ return s.etat === 'En exploitation'; }).length;

  function toggleBande(bande) {
    setBandesActives(function(prev) {
      var next = new Set(prev);
      if (next.has(bande)) next.delete(bande);
      else next.add(bande);
      return next;
    });
  }

  async function handleSiteClick(site) {
    selectedRef.current = site;
    try {
      var resp = await fetch('http://127.0.0.1:8000/sites/' + site.numprj);
      var data = await resp.json();
      var siteExact = Object.assign({}, site, { latitude: data.latitude, longitude: data.longitude });
      selectedRef.current = siteExact;
      setSelected(siteExact);
    } catch(e) {
      setSelected(Object.assign({}, site));
    }
    setCouverture(null);
    setShowCoverage(false);
    setCoverageMap(null);
    setShowCoverageMap(false);
  }

  async function handleShowCoverage() {
    if (!selected) return;
    if (showCoverage) { setShowCoverage(false); setCouverture(null); return; }
    setLoadingCov(true);
    try {
      var resp = await getCouvertureReelle(selected.numprj);
      setCouverture(resp.data);
      setShowCoverage(true);
    } catch(e) { setCouverture(null); }
    setLoadingCov(false);
  }

  async function handleShowCoverageMap() {
    var site = selectedRef.current;
    if (!site) return;
    if (showCoverageMap) { setShowCoverageMap(false); setCoverageMap(null); return; }
    setLoadingMap(true);
    try {
      var lat  = parseFloat(site.latitude);
      var lon  = parseFloat(site.longitude);
      var resp = await getCoverageCarte(site.numprj, 80, lat, lon);
      setCoverageMap(resp.data);
      setFlyCoords({ lat, lon });
      setFlyTrigger(function(t){ return t + 1; });
      setShowCoverageMap(true);
    } catch(e) { setCoverageMap(null); }
    setLoadingMap(false);
  }

  function handleMasquer() {
    masquerSites();
    setSelected(null);
    setCouverture(null);
    setShowCoverage(false);
    setCoverageMap(null);
    setShowCoverageMap(false);
    selectedRef.current = null;
  }

  async function toggleHeatmap() {
    if (heatmap) { setHeatmap(false); setPopData([]); return; }
    var params = {};
    if (dept) params.departement = dept;
    var resp = await getPopulation(params);
    setPopData(Array.isArray(resp.data) ? resp.data : []);
    setHeatmap(true);
  }

  function getSecteursCouverture() {
    if (!couverture || !couverture.secteurs || !selected) return [];
    var seen = new Set();
    return couverture.secteurs.filter(function(s) {
      var key = Math.round((s.azimuth||0)/15)*15 + '_' + s.bande;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  return (
    <div style={{ display:'flex', height:'calc(100vh - 60px)', position:'relative' }}>

      {/* Panel latéral gauche */}
      <div style={{
        width: panelOpen ? '280px' : '0px', minWidth: panelOpen ? '280px' : '0px',
        backgroundColor:'#0d1117', borderRight:'1px solid #1a2540',
        transition:'all 0.3s', overflow:'hidden',
        display:'flex', flexDirection:'column', zIndex:1000,
      }}>
        {panelOpen && (<>
          <div style={{ padding:'12px 16px', borderBottom:'1px solid #1a2540' }}>
            <div style={{ color:'#fff', fontWeight:'600', fontSize:'14px', marginBottom:'8px' }}>🗼 Réseau</div>
            <input value={search} onChange={function(e){ setSearch(e.target.value); }}
              placeholder="Rechercher site, ville, bande..."
              style={{ width:'100%', padding:'6px 10px', fontSize:'12px', backgroundColor:'#1a2540',
                color:'#fff', border:'1px solid #2a3550', borderRadius:'6px', outline:'none', boxSizing:'border-box' }}/>
          </div>

          <div style={{ padding:'10px 16px', borderBottom:'1px solid #1a2540' }}>
            <div style={{ color:'#7a8494', fontSize:'11px', marginBottom:'6px', fontWeight:'500' }}>DÉPARTEMENT</div>
            <select value={dept} onChange={function(e){ setDept(e.target.value); }}
              style={{ width:'100%', backgroundColor:'#1a2540', color:'#fff', border:'1px solid #2a3550', borderRadius:'6px', padding:'5px 8px', fontSize:'12px' }}>
              <option value="">Tous les départements</option>
              {departements.map(function(d){ return <option key={d} value={d}>Département {d}</option>; })}
            </select>
          </div>

          <div style={{ padding:'10px 16px', borderBottom:'1px solid #1a2540' }}>
            <div style={{ color:'#7a8494', fontSize:'11px', marginBottom:'6px', fontWeight:'500' }}>TECHNOLOGIE</div>
            <div style={{ display:'flex', gap:'6px' }}>
              {['', '4G', '5G'].map(function(t) {
                return (
                  <button key={t} onClick={function(){ setTechno(t); }}
                    style={{ flex:1, padding:'5px', fontSize:'11px', cursor:'pointer',
                      backgroundColor: techno === t ? '#3b82f6' : '#1a2540',
                      color:'#fff', border:'1px solid #2a3550', borderRadius:'6px',
                      fontWeight: techno === t ? '600' : '400' }}>
                    {t || '4G+5G'}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ padding:'10px 16px', borderBottom:'1px solid #1a2540', flex:1, overflowY:'auto' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'8px' }}>
              <div style={{ color:'#7a8494', fontSize:'11px', fontWeight:'500' }}>BANDE DE FRÉQUENCES</div>
              <div style={{ display:'flex', gap:'4px' }}>
                <button onClick={function(){ setBandesActives(new Set(Object.keys(BANDE_COLORS))); }}
                  style={{ fontSize:'10px', padding:'2px 6px', backgroundColor:'#1a2540', color:'#7a8494', border:'1px solid #2a3550', borderRadius:'4px', cursor:'pointer' }}>Tout</button>
                <button onClick={function(){ setBandesActives(new Set()); }}
                  style={{ fontSize:'10px', padding:'2px 6px', backgroundColor:'#1a2540', color:'#7a8494', border:'1px solid #2a3550', borderRadius:'4px', cursor:'pointer' }}>Aucun</button>
              </div>
            </div>
            {Object.entries(BANDE_COLORS).map(function(entry) {
              var bande  = entry[0];
              var color  = entry[1];
              var count  = countByBande[bande] || 0;
              var active = bandesActives.has(bande);
              return (
                <div key={bande} onClick={function(){ toggleBande(bande); }}
                  style={{ display:'flex', alignItems:'center', justifyContent:'space-between',
                    padding:'6px 8px', marginBottom:'3px', borderRadius:'6px', cursor:'pointer',
                    backgroundColor: active ? '#1a2540' : 'transparent',
                    border:'1px solid ' + (active ? '#2a3550' : 'transparent'),
                    opacity: active ? 1 : 0.4 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:'8px' }}>
                    <span style={{ width:'10px', height:'10px', borderRadius:'50%', background: active ? color : '#444', display:'inline-block', flexShrink:0 }}/>
                    <div>
                      <div style={{ color:'#fff', fontSize:'12px', fontWeight:'500' }}>{FREQ_LABELS[bande]}</div>
                      <div style={{ color:'#7a8494', fontSize:'10px' }}>{bande}</div>
                    </div>
                  </div>
                  <span style={{ backgroundColor:'#0d1117', color: active ? color : '#7a8494',
                    fontSize:'11px', fontWeight:'600', padding:'2px 6px', borderRadius:'4px', minWidth:'35px', textAlign:'center' }}>
                    {count.toLocaleString()}
                  </span>
                </div>
              );
            })}
          </div>

          <div style={{ padding:'10px 16px' }}>
            {!shown ? (
              <button onClick={chargerSites} disabled={loading}
                style={{ width:'100%', padding:'8px', fontSize:'12px', cursor:'pointer', backgroundColor:'#3b82f6', color:'#fff', border:'none', borderRadius:'6px', fontWeight:'500' }}>
                {loading ? '⏳ Chargement...' : '📡 Afficher les antennes'}
              </button>
            ) : (
              <button onClick={handleMasquer}
                style={{ width:'100%', padding:'8px', fontSize:'12px', cursor:'pointer', backgroundColor:'#ef4444', color:'#fff', border:'none', borderRadius:'6px', fontWeight:'500' }}>
                🙈 Masquer les antennes
              </button>
            )}
            <button onClick={toggleHeatmap} style={{ width:'100%', marginTop:'6px', padding:'8px', fontSize:'12px', cursor:'pointer',
              backgroundColor: heatmap ? '#f97316' : '#6366f1', color:'#fff', border:'none', borderRadius:'6px', fontWeight:'500' }}>
              {heatmap ? '🌡️ Masquer population' : '🌡️ Afficher population'}
            </button>
          </div>
        </>)}
      </div>

      {/* Toggle panel */}
      <button onClick={function(){ setPanelOpen(!panelOpen); }}
        style={{ position:'absolute', left: panelOpen ? '268px' : '0px', top:'50%', transform:'translateY(-50%)',
          zIndex:1001, backgroundColor:'#1a2540', color:'#7a8494', border:'1px solid #2a3550',
          borderRadius:'0 6px 6px 0', padding:'8px 4px', cursor:'pointer', transition:'left 0.3s', fontSize:'12px' }}>
        {panelOpen ? '◀' : '▶'}
      </button>

      {/* Zone carte */}
      <div style={{ flex:1, position:'relative' }}>

        {/* Barre contrôle */}
        <div style={{ position:'absolute', top:'10px', left:'50%', transform:'translateX(-50%)',
          zIndex:1000, display:'flex', alignItems:'center', gap:'8px',
          backgroundColor:'rgba(13,17,23,0.92)', backdropFilter:'blur(8px)',
          border:'1px solid #1a2540', borderRadius:'10px', padding:'6px 12px',
          boxShadow:'0 4px 20px rgba(0,0,0,0.4)' }}>
          <span style={{ color:'#7a8494', fontSize:'12px' }}>Colorer :</span>
          <select value={filtre} onChange={function(e){ setFiltre(e.target.value); }}
            style={{ backgroundColor:'#1a2540', color:'#fff', border:'1px solid #2a3550', borderRadius:'6px', padding:'3px 6px', fontSize:'12px' }}>
            <option value="techno">Technologie</option>
            <option value="etat">État</option>
            <option value="bande">Bande</option>
          </select>
          <span style={{ color:'#2a3550' }}>|</span>
          <span style={{ color:'#7a8494', fontSize:'12px' }}>Fond :</span>
          <select value={basemap} onChange={function(e){ setBasemap(e.target.value); }}
            style={{ backgroundColor:'#1a2540', color:'#fff', border:'1px solid #2a3550', borderRadius:'6px', padding:'3px 6px', fontSize:'12px' }}>
            {Object.entries(BASEMAPS).map(function(entry){ return <option key={entry[0]} value={entry[0]}>{entry[1].label}</option>; })}
          </select>
          {shown && (<>
            <span style={{ color:'#2a3550' }}>|</span>
            <span style={{ fontSize:'12px', fontWeight:'600' }}>
              📍 <span style={{ color:'#fff' }}>{sitesFiltres.length}/{sites.length}</span> &nbsp;·&nbsp;
              <span style={{ color:'#3b82f6' }}>4G:{nb4g}</span> &nbsp;·&nbsp;
              <span style={{ color:'#ef4444' }}>5G:{nb5g}</span> &nbsp;·&nbsp;
              <span style={{ color:'#22c55e' }}>{nbActifs} actifs</span>
            </span>
          </>)}
        </div>

        <MapContainer center={[43.7, 5.5]} zoom={7} style={{ height:'100%', width:'100%' }}>
          <TileLayer key={basemap} url={BASEMAPS[basemap].url} attribution={'&copy; ' + BASEMAPS[basemap].label}/>

          {flyCoords && <FlyToLocation lat={flyCoords.lat} lon={flyCoords.lon} trigger={flyTrigger}/>}
          {heatmap && popData.length > 0 && <HeatmapLayer data={popData}/>}

          {/* Carte Atoll */}
          {showCoverageMap && coverageMap && coverageMap.points &&
            coverageMap.points.map(function(p, i) {
              return (
                <CircleMarker key={i} center={[p.lat, p.lon]} radius={5}
                  pathOptions={{ color: p.color, fillColor: p.color, fillOpacity: 0.75, weight: 0 }}>
                  <Popup><div style={{ fontSize:'11px' }}>Signal : <b>{p.signal} dBm</b><br/>Niveau : <b style={{ color: p.color }}>{p.niveau}</b></div></Popup>
                </CircleMarker>
              );
            })
          }

          {/* Secteurs couverture */}
          {showCoverage && selected && getSecteursCouverture().map(function(s, i) {
            var col     = getCoverageColor(s.rayon_m);
            var polygon = sectorPolygon(parseFloat(selected.latitude), parseFloat(selected.longitude), s.azimuth||0, s.rayon_m, 35);
            return (
              <Polygon key={s.bande+'_'+s.azimuth+'_'+i} positions={polygon}
                pathOptions={{ color: col, fillColor: col, fillOpacity: 0.25, weight: 1.5 }}>
                <Popup>
                  <div style={{ fontSize:'12px', lineHeight:'1.8' }}>
                    <b style={{ color: col }}>{s.bande}</b><br/>
                    Azimuth : {s.azimuth}°<br/>
                    Portée : <b>{s.rayon_m}m</b><br/>
                    Environnement : {s.environnement}
                  </div>
                </Popup>
              </Polygon>
            );
          })}

          {/* ✅ Sites avec Marker Leaflet — position GPS exacte */}
          {shown && sitesFiltres.map(function(site) {
            if (!site.longitude || !site.latitude) return null;
            var isSelected = selected && selected.numprj === site.numprj;
            var icon = createSiteIcon(site, filtre, isSelected);
            return (
              <Marker
                key={site.numprj + '_' + site.techno}
                position={[parseFloat(site.latitude), parseFloat(site.longitude)]}
                icon={icon}
                eventHandlers={{ click: function() { handleSiteClick(site); } }}
              />
            );
          })}
        </MapContainer>

        {/* Légende */}
        {shown && (
          <div style={{ position:'absolute', bottom:'20px', left:'16px', zIndex:1000,
            backgroundColor:'rgba(13,17,23,0.92)', backdropFilter:'blur(8px)',
            border:'1px solid #1a2540', borderRadius:'8px', padding:'10px 14px', minWidth:'140px' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'6px' }}>
              <span style={{ color:'#fff', fontSize:'11px', fontWeight:'600' }}>LÉGENDE</span>
              <button onClick={function(){ setShowLegend(!showLegend); }}
                style={{ background:'none', border:'none', color:'#7a8494', cursor:'pointer', fontSize:'10px' }}>
                {showLegend ? '−' : '+'}
              </button>
            </div>
            {showLegend && filtre === 'techno' && (<>
              {[['#3b82f6','4G'],['#8b5cf6','4G + 5G'],['#ef4444','5G']].map(function(item){
                return (
                  <div key={item[1]} style={{ display:'flex', alignItems:'center', gap:'6px', marginBottom:'4px' }}>
                    <span style={{ width:'10px', height:'10px', borderRadius:'2px', background:item[0], display:'inline-block' }}/>
                    <span style={{ color:'#c8cdd8', fontSize:'11px' }}>{item[1]}</span>
                  </div>
                );
              })}
            </>)}
            {showLegend && filtre === 'bande' && Object.entries(BANDE_COLORS).filter(function(e){ return bandesActives.has(e[0]); }).map(function(entry){
              return (
                <div key={entry[0]} style={{ display:'flex', alignItems:'center', gap:'6px', marginBottom:'3px' }}>
                  <span style={{ width:'10px', height:'10px', borderRadius:'50%', background:entry[1], display:'inline-block' }}/>
                  <span style={{ color:'#c8cdd8', fontSize:'11px' }}>{entry[0]}</span>
                </div>
              );
            })}
            {showCoverageMap && showLegend && (
              <div style={{ borderTop:'1px solid #1a2540', marginTop:'6px', paddingTop:'6px' }}>
                <div style={{ color:'#7a8494', fontSize:'10px', marginBottom:'4px' }}>SIGNAL</div>
                {[['#ef4444','Fort (> -60 dBm)'],['#f97316','Moyen'],['#facc15','Faible']].map(function(item){
                  return (
                    <div key={item[0]} style={{ display:'flex', alignItems:'center', gap:'6px', marginBottom:'3px' }}>
                      <span style={{ width:'10px', height:'10px', borderRadius:'50%', background:item[0], display:'inline-block' }}/>
                      <span style={{ color:'#c8cdd8', fontSize:'11px' }}>{item[1]}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Panel détail site */}
        {selected && (
          <div style={{ position:'absolute', top:'10px', right:'16px', zIndex:1000,
            backgroundColor:'rgba(13,17,23,0.95)', backdropFilter:'blur(8px)',
            border:'1px solid #1a2540', borderRadius:'12px', padding:'14px',
            width:'270px', boxShadow:'0 4px 20px rgba(0,0,0,0.5)',
            maxHeight:'calc(100vh - 150px)', overflowY:'auto' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'10px' }}>
              <div>
                <div style={{ color:'#fff', fontWeight:'700', fontSize:'14px' }}>{selected.numprj}</div>
                <div style={{ color:'#7a8494', fontSize:'11px' }}>{selected.ville} · Dept. {selected.departement}</div>
              </div>
              <button onClick={function(){ setSelected(null); setCouverture(null); setShowCoverage(false); setCoverageMap(null); setShowCoverageMap(false); }}
                style={{ background:'none', border:'none', color:'#7a8494', cursor:'pointer', fontSize:'18px', lineHeight:1 }}>✕</button>
            </div>

            <div style={{ borderTop:'1px solid #1a2540', paddingTop:'8px', marginBottom:'10px' }}>
              {[['Techno',selected.techno],['État',selected.etat],['Constructeur',selected.constructeur],
                ['Type',selected.type_couverture],['Bandes',selected.bandes],['Nb cellules',selected.nb_cellules]
              ].map(function(row){
                return (
                  <div key={row[0]} style={{ display:'flex', justifyContent:'space-between', padding:'4px 0', borderBottom:'1px solid #1a2540', fontSize:'11px', gap:'8px' }}>
                    <span style={{ color:'#7a8494', flexShrink:0 }}>{row[0]}</span>
                    <span style={{ color: row[0]==='Techno'?(row[1]==='5G'?'#ef4444':'#3b82f6'):row[0]==='État'?(ETAT_COLORS[row[1]]||'#fff'):'#fff',
                      fontWeight: row[0]==='Techno'||row[0]==='État'?'600':'400', textAlign:'right', wordBreak:'break-word' }}>
                      {row[1]}
                    </span>
                  </div>
                );
              })}
            </div>

            <button onClick={handleShowCoverage} disabled={loadingCov} style={{ width:'100%', padding:'7px', fontSize:'11px', cursor:'pointer',
              backgroundColor: showCoverage ? '#ef4444' : '#22c55e', color:'#fff', border:'none', borderRadius:'6px', fontWeight:'500', marginBottom:'6px' }}>
              {loadingCov ? '⏳ Calcul...' : showCoverage ? '🔴 Masquer secteurs' : '🟢 Afficher secteurs couverture'}
            </button>

            <button onClick={handleShowCoverageMap} disabled={loadingMap} style={{ width:'100%', padding:'7px', fontSize:'11px', cursor:'pointer',
              backgroundColor: showCoverageMap ? '#6366f1' : '#0ea5e9', color:'#fff', border:'none', borderRadius:'6px', fontWeight:'500', marginBottom:'10px' }}>
              {loadingMap ? '⏳ Calcul carte...' : showCoverageMap ? '🗺️ Masquer carte Atoll' : '🗺️ Afficher carte Atoll'}
            </button>

            {couverture && showCoverage && (
              <div style={{ backgroundColor:'#0d1117', borderRadius:'6px', padding:'8px', marginBottom:'8px', fontSize:'11px' }}>
                <div style={{ color:'#7a8494', marginBottom:'4px', fontWeight:'600' }}>📡 Couverture réelle</div>
                {[['Rayon moyen',couverture.rayon_moy_m+'m','#22c55e'],['Environnement',couverture.environnement,'#f97316'],
                  ['H. bâtiments',couverture.h_moy_bat+'m','#3b82f6'],['Recommandation',couverture.recommandation,'#facc15']].map(function(item){
                  return (
                    <div key={item[0]} style={{ display:'flex', justifyContent:'space-between', color:'#c8cdd8', padding:'2px 0' }}>
                      <span>{item[0]}</span>
                      <span style={{ color:item[2], fontWeight:'600', textAlign:'right', maxWidth:'130px' }}>{item[1]}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {coverageMap && showCoverageMap && (
              <div style={{ backgroundColor:'#0d1117', borderRadius:'6px', padding:'8px', marginBottom:'8px', fontSize:'11px' }}>
                <div style={{ color:'#7a8494', marginBottom:'4px', fontWeight:'600' }}>🗺️ Carte couverture</div>
                {[['Points calculés',coverageMap.nb_points,'#22c55e'],
                  ['Signal fort',coverageMap.points.filter(function(p){return p.niveau==='fort';}).length,'#ef4444'],
                  ['Signal moyen',coverageMap.points.filter(function(p){return p.niveau==='moyen';}).length,'#f97316']].map(function(item){
                  return (
                    <div key={item[0]} style={{ display:'flex', justifyContent:'space-between', color:'#c8cdd8', padding:'2px 0' }}>
                      <span>{item[0]}</span>
                      <span style={{ color:item[2], fontWeight:'600' }}>{item[1]}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ color:'#7a8494', fontSize:'11px', fontWeight:'600', marginBottom:'5px' }}>
              Secteurs ({(selected.cellules||[]).length}) :
            </div>
            <div style={{ maxHeight:'130px', overflowY:'auto' }}>
              {(selected.cellules||[]).map(function(cell, i){
                return (
                  <div key={i} style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:'4px', fontSize:'10px', padding:'3px 0', borderBottom:'1px solid #1a2540' }}>
                    <span style={{ color: BANDE_COLORS[cell.bande]||'#7a8494', fontWeight:'500' }}>{cell.bande}</span>
                    <span style={{ color:'#c8cdd8' }}>Az: {cell.azimuth}°</span>
                    <span style={{ color:'#c8cdd8' }}>Tilt: {cell.tilt_total}°</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Carte;