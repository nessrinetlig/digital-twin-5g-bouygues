import React from 'react';

function StatCard({ label, value, color }) {
  return (
    <div style={{ ...styles.card, borderTop: `3px solid ${color}` }}>
      <div style={styles.label}>{label}</div>
      <div style={{ ...styles.value, color }}>{value}</div>
    </div>
  );
}

function StatsCards({ stats }) {
  if (!stats) return null;

  const cards = [
    {
      label: 'Sites totaux',
      value: stats.total_sites?.toLocaleString(),
      color: '#3b82f6',
    },
    {
      label: 'Sites actifs',
      value: stats.sites_actifs?.toLocaleString(),
      color: '#22c55e',
    },
    {
      label: 'Non exploités',
      value: stats.sites_non_exploites?.toLocaleString(),
      color: '#ef4444',
    },
    {
      label: 'Départements',
      value: stats.par_departement?.length,
      color: '#a855f7',
    },
  ];

  return (
    <div style={styles.grid}>
      {cards.map((card, i) => (
        <StatCard key={i} {...card} />
      ))}
    </div>
  );
}

const styles = {
  grid: {
    display:             'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
    gap:                 '16px',
    marginBottom:        '24px',
  },
  card: {
    backgroundColor: '#111827',
    borderRadius:    '10px',
    padding:         '16px 20px',
    border:          '0.5px solid #1a2540',
  },
  label: {
    fontSize:     '12px',
    color:        '#7a8494',
    marginBottom: '8px',
  },
  value: {
    fontSize:   '26px',
    fontWeight: '600',
  },
};

export default StatsCards;