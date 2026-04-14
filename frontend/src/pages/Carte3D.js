import React, { useEffect, useRef, useState } from 'react';
import { useSites } from '../context/SitesContext';

const ZOOM = {
  '06':{lon:7.2,  lat:43.7},
  '13':{lon:5.4,  lat:43.5},
  '83':{lon:6.1,  lat:43.4},
  '34':{lon:3.9,  lat:43.6},
  '30':{lon:4.4,  lat:43.9},
  '84':{lon:5.0,  lat:44.0},
  '04':{lon:6.2,  lat:44.1},
  '05':{lon:6.3,  lat:44.6},
  '11':{lon:2.5,  lat:43.2},
  '66':{lon:2.8,  lat:42.7},
  '':  {lon:5.5,  lat:43.8},
};

function Carte3D() {
  const ref        = useRef(null);
  const viewerRef  = useRef(null);
  const sitesRef   = useRef([]);
  const lastHeight = useRef(999999);
  const deptRef    = useRef('06');
  const [ready,   setReady]   = useState(false);
  const [shown3d, setShown3d] = useState(false);

  const { sites, loading, shown, dept, techno, setDept, setTechno, chargerSites, masquerSites } = useSites();
  const departements = ['06','13','30','34','83','84','04','05','11','66'];

  // Garder dept à jour dans ref
  useEffect(() => { deptRef.current = dept; }, [dept]);

  useEffect(() => {
    if (!window.Cesium || !ref.current) return;
    window.Cesium.Ion.defaultAccessToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiIyZTgxODRhZS01ODRiLTRmOTYtYTI4Yy0xZmZlNWE1OWU5OTQiLCJpZCI6NDE1ODYyLCJpYXQiOjE3NzU3MjkwNDF9.sTH3cP0SN1SiC0hKGzh8FTWeLx9o-z5fU5wshWhzKBk';

    var viewer = new window.Cesium.Viewer(ref.current, {
      terrainProvider:       new window.Cesium.EllipsoidTerrainProvider(),
      baseLayerPicker:       false,
      navigationHelpButton:  false,
      sceneModePicker:       false,
      homeButton:            false,
      geocoder:              false,
      timeline:              false,
      animation:             false,
      fullscreenButton:      false,
      infoBox:               true,
      selectionIndicator:    false,
    });

    async function init() {
      try {
        viewer.terrainProvider =
          await window.Cesium.CesiumTerrainProvider.fromIonAssetId(1);
      } catch(e) {}
      try {
        var b = await window.Cesium.Cesium3DTileset.fromIonAssetId(2275207);
        viewer.scene.primitives.add(b);
      } catch(e) {}

      viewer.camera.setView({
        destination: window.Cesium.Cartesian3.fromDegrees(5.5, 43.8, 350000),
        orientation: {
          heading: window.Cesium.Math.toRadians(0),
          pitch:   window.Cesium.Math.toRadians(-50),
          roll:    0,
        }
      });

      viewerRef.current = viewer;
      setReady(true);

      viewer.camera.changed.addEventListener(function() {
        if (!viewerRef.current || viewerRef.current.isDestroyed()) return;
        updateSecteurs(viewer.camera.positionCartographic.height);
      });
    }

    init();

    return function() {
      if (viewerRef.current && !viewerRef.current.isDestroyed()) {
        viewerRef.current.destroy();
        viewerRef.current = null;
      }
    };
  }, []);

  function updateSecteurs(height) {
    if (!viewerRef.current || viewerRef.current.isDestroyed()) return;
    var viewer  = viewerRef.current;
    var sites3d = sitesRef.current;
    if (sites3d.length === 0) return;

    var wasClose = lastHeight.current < 5000;
    var isClose  = height < 5000;
    lastHeight.current = height;
    if (isClose === wasClose) return;

    var toRemove = [];
    viewer.entities.values.forEach(function(e) {
      if (e.id && e.id.toString().includes('_sec_')) toRemove.push(e);
    });
    toRemove.forEach(function(e){ viewer.entities.remove(e); });
    if (!isClose) return;

    sites3d.forEach(function(site) {
      if (!site.longitude || !site.latitude) return;
      var cells = site.cellules || [];
      var seen  = new Set();
      cells.forEach(function(cell) {
        if (!cell.azimuth && cell.azimuth !== 0) return;
        var key = Math.round(cell.azimuth / 15) * 15;
        if (seen.has(key)) return;
        seen.add(key);
        var col   = site.techno === '5G' ? '#ef4444' : '#3b82f6';
        var range = cell.bande && cell.bande.startsWith('NR') ? 800 : 1200;
        var h     = 200;
      var az     = (cell.azimuth || 0) * Math.PI / 180;
        var spread = 35 * Math.PI / 180;
        var rang   = cell.bande && cell.bande.startsWith('NR') ? 0.006 : 0.010;
        var lon0   = site.longitude;
        var lat0   = site.latitude;
        var lon1   = lon0 + rang * Math.sin(az - spread);
        var lat1   = lat0 + rang * Math.cos(az - spread);
        var lon2   = lon0 + rang * Math.sin(az + spread);
        var lat2   = lat0 + rang * Math.cos(az + spread);

        viewer.entities.add({
          id: site.numprj + '_sec_' + key + '_' + Math.random(),
          polygon: {
            hierarchy: new window.Cesium.PolygonHierarchy(
              window.Cesium.Cartesian3.fromDegreesArray([
                lon0, lat0,
                lon1, lat1,
                lon2, lat2,
              ])
            ),
            material: window.Cesium.Color.fromCssColorString(col).withAlpha(
              cell.etat === 'En exploitation' ? 0.6 : 0.2
            ),
            outline:      true,
            outlineColor: window.Cesium.Color.fromCssColorString(col),
            heightReference: window.Cesium.HeightReference.CLAMP_TO_GROUND,
          },
        });
      });
    });
  }

  function dessinerSites(sitesData, deptVal) {
    var viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    viewer.entities.removeAll();
    sitesRef.current   = sitesData;
    lastHeight.current = 999999;

    sitesData.forEach(function(site) {
      if (!site.longitude || !site.latitude) return;
      var color = site.techno === '5G' ? '#ef4444' : '#3b82f6';
      viewer.entities.add({
        name: site.numprj,
        position: window.Cesium.Cartesian3.fromDegrees(site.longitude, site.latitude, 10),
        point: {
          pixelSize:                12,
          color:                    window.Cesium.Color.fromCssColorString(color),
          outlineColor:             window.Cesium.Color.WHITE,
          outlineWidth:             2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        description:
          '<b>' + site.numprj + '</b><br/>' +
          'Ville : ' + site.ville + '<br/>' +
          'Adresse : ' + (site.adresse || 'N/A') + '<br/>' +
          'Techno : ' + site.techno + '<br/>' +
          'État : ' + site.etat + '<br/>' +
          'Bandes : ' + site.bandes + '<br/>' +
          'Constructeur : ' + (site.constructeur || 'N/A') + '<br/>' +
          'Nb cellules : ' + site.nb_cellules,
      });
    });

    var c   = ZOOM[deptVal] || ZOOM[''];
    var alt = deptVal ? 50000 : 150000;
    viewer.camera.flyTo({
      destination: window.Cesium.Cartesian3.fromDegrees(c.lon, c.lat, alt),
      orientation: {
        heading: window.Cesium.Math.toRadians(0),
        pitch:   window.Cesium.Math.toRadians(-45),
        roll:    0,
      },
      duration: 2,
    });
    setShown3d(true);
  }

  async function handleAfficher() {
    // Charger les sites puis les afficher directement
    var params = { limit: 500 };
    if (dept)   params.departement = dept;
    if (techno) params.techno      = techno;

    var { getSitesWithCellules } = await import('../services/api');
    var resp  = await getSitesWithCellules(params);
    var data  = Array.isArray(resp.data) ? resp.data : [];

    if (!techno) {
      var d4g  = data.filter(function(s){ return s.techno === '4G'; }).slice(0, 250);
      var d5g  = data.filter(function(s){ return s.techno === '5G'; }).slice(0, 250);
      data = d4g.concat(d5g);
    }

    dessinerSites(data, dept);
    chargerSites(); // Sync le contexte aussi
  }

  function handleMasquer() {
    masquerSites();
    setShown3d(false);
    sitesRef.current = [];
    if (viewerRef.current && !viewerRef.current.isDestroyed()) {
      viewerRef.current.entities.removeAll();
      viewerRef.current.camera.setView({
        destination: window.Cesium.Cartesian3.fromDegrees(5.5, 43.8, 350000),
        orientation: {
          heading: window.Cesium.Math.toRadians(0),
          pitch:   window.Cesium.Math.toRadians(-50),
          roll:    0,
        }
      });
    }
  }

  return (
    <div style={{ position:'relative', height:'calc(100vh - 60px)' }}>
      <div style={{
        display:'flex', alignItems:'center', gap:'12px', flexWrap:'wrap',
        padding:'10px 16px', backgroundColor:'#111827',
        borderBottom:'1px solid #1a2540'
      }}>
        <span style={{ color:'#fff', fontSize:'14px', fontWeight:'500' }}>
          Carte 3D — Région MED
        </span>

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

        {!shown3d ? (
          <button onClick={handleAfficher} disabled={!ready || loading}
            style={{
              padding:'6px 16px', fontSize:'13px', cursor:'pointer',
              backgroundColor: ready ? '#3b82f6' : '#1a2540',
              color:'#fff', border:'none', borderRadius:'6px', fontWeight:'500'
            }}>
            {loading ? 'Chargement...' : 'Afficher les sites Amaris'}
          </button>
        ) : (
          <button onClick={handleMasquer}
            style={{
              padding:'6px 16px', fontSize:'13px', cursor:'pointer',
              backgroundColor:'#ef4444', color:'#fff',
              border:'none', borderRadius:'6px', fontWeight:'500'
            }}>
            Masquer les sites
          </button>
        )}

        <span style={{ color: shown3d ? '#3b82f6' : '#7a8494', fontSize:'13px', marginLeft:'auto' }}>
          {loading ? 'Chargement...' : shown3d
            ? sitesRef.current.length + ' sites · zoom < 5km pour azimuth'
            : ready ? 'Carte prête' : 'Chargement...'}
        </span>
      </div>

      <div style={{
        display:'flex', gap:'12px', padding:'5px 16px',
        backgroundColor:'#0d1117', flexWrap:'wrap'
      }}>
        <span style={{ display:'flex', alignItems:'center', gap:'4px', fontSize:'11px', color:'#7a8494' }}>
          <span style={{ width:'8px', height:'8px', borderRadius:'50%', background:'#3b82f6', display:'inline-block' }}/>
          Sites 4G
        </span>
        <span style={{ display:'flex', alignItems:'center', gap:'4px', fontSize:'11px', color:'#7a8494' }}>
          <span style={{ width:'8px', height:'8px', borderRadius:'50%', background:'#ef4444', display:'inline-block' }}/>
          Sites 5G
        </span>
        <span style={{ fontSize:'11px', color:'#7a8494' }}>
          · Zoomez à moins de 5km pour voir les secteurs
        </span>
      </div>

      <div ref={ref} style={{ height:'calc(100vh - 130px)', width:'100%' }} />
    </div>
  );
}

export default Carte3D;