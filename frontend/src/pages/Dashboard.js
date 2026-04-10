import React, { useEffect, useState } from 'react';
import StatsCards from '../components/StatsCards';
import { getSiteStats, getCellulesStats, getCoverageStats } from '../services/api';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend
} from 'recharts';

const COLORS = ['#3b82f6','#22c55e','#ef4444','#a855f7','#f97316','#06b6d4'];

function Dashboard() {
  const [siteStats,     setSiteStats]     = useState(null);
  const [cellulesStats, setCellulesStats] = useState(null);
  const [coverageStats, setCoverageStats] = useState(null);
  const [loading,       setLoading]       = useState(true);

  useEffect(() => {
    Promise.all([
      getSiteStats(),
      getCellulesStats(),
      getCoverageStats(),
    ]).then(([s, c, cv]) => {
      setSiteStats(s.data);
      setCellulesStats(c.data);
      setCoverageStats(cv.data);
      setLoading(false);
    });
  }, []);

  if (loading) return (
    <div style={styles.loading}>Chargement des données...</div>
  );

  return (
    <div style={styles.page}>
      <h1 style={styles.title}>Dashboard — Réseau 5G Bouygues MED</h1>

      {/* Cartes métriques */}
      <StatsCards stats={siteStats} />

      <div style={styles.grid2}>

        {/* Graphique par département */}
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Sites par département</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={siteStats?.par_departement?.slice(0, 10)}>
              <XAxis dataKey="departement" stroke="#7a8494" fontSize={11} />
              <YAxis stroke="#7a8494" fontSize={11} />
              <Tooltip
                contentStyle={{ backgroundColor:'#111827', border:'1px solid #1a2540' }}
                labelStyle={{ color:'#fff' }}
              />
              <Bar dataKey="nb_sites" fill="#3b82f6" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Graphique par bande */}
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Cellules par bande de fréquence</h3>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={cellulesStats?.par_bande}
                dataKey="nb_cellules"
                nameKey="bande"
                cx="50%"
                cy="50%"
                outerRadius={90}
                label={({ bande, percent }) =>
                  `${bande} ${(percent * 100).toFixed(0)}%`
                }
              >
                {cellulesStats?.par_bande?.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ backgroundColor:'#111827', border:'1px solid #1a2540' }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Tableau couverture */}
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Portée moyenne par bande (km)</h3>
          <table style={styles.table}>
            <thead>
              <tr>
                {['Bande','Portée moy.','Portée max','Tilt moy.','Cellules'].map(h => (
                  <th key={h} style={styles.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {coverageStats?.map((row, i) => (
                <tr key={i} style={i % 2 === 0 ? styles.rowEven : {}}>
                  <td style={styles.td}>
                    <span style={{
                      ...styles.badge,
                      backgroundColor: COLORS[i % COLORS.length] + '22',
                      color: COLORS[i % COLORS.length]
                    }}>
                      {row.bande}
                    </span>
                  </td>
                  <td style={styles.td}>{row.portee_moyenne} km</td>
                  <td style={styles.td}>{row.portee_max} km</td>
                  <td style={styles.td}>{row.tilt_moyen}°</td>
                  <td style={styles.td}>{row.nb_cellules?.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Tableau constructeurs */}
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Répartition constructeurs</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart
              data={siteStats?.par_constructeur}
              layout="vertical"
            >
              <XAxis type="number" stroke="#7a8494" fontSize={11} />
              <YAxis
                type="category"
                dataKey="constructeur"
                stroke="#7a8494"
                fontSize={11}
                width={80}
              />
              <Tooltip
                contentStyle={{ backgroundColor:'#111827', border:'1px solid #1a2540' }}
                labelStyle={{ color:'#fff' }}
              />
              <Bar dataKey="nb" fill="#a855f7" radius={[0,4,4,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

      </div>
    </div>
  );
}

const styles = {
  page:      { padding:'24px', backgroundColor:'#0d1117', minHeight:'100vh' },
  title:     { color:'#fff', fontSize:'20px', fontWeight:'600', marginBottom:'24px' },
  loading:   { color:'#7a8494', padding:'2rem', textAlign:'center' },
  grid2:     { display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(400px, 1fr))', gap:'16px' },
  card:      { backgroundColor:'#111827', borderRadius:'12px', padding:'20px', border:'0.5px solid #1a2540' },
  cardTitle: { color:'#fff', fontSize:'14px', fontWeight:'500', marginBottom:'16px' },
  table:     { width:'100%', borderCollapse:'collapse' },
  th:        { color:'#7a8494', fontSize:'12px', padding:'8px', textAlign:'left', borderBottom:'1px solid #1a2540' },
  td:        { color:'#c8cdd8', fontSize:'13px', padding:'8px' },
  rowEven:   { backgroundColor:'#0d1117' },
  badge:     { padding:'2px 8px', borderRadius:'10px', fontSize:'11px', fontWeight:'500' },
};

export default Dashboard;