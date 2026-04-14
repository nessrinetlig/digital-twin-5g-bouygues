import React from 'react';
import { Link, useLocation } from 'react-router-dom';

function Navbar() {
  const location = useLocation();

  const links = [
  { path: '/',        label: 'Dashboard' },
  { path: '/carte',   label: 'Carte 2D'  },
  { path: '/carte3d', label: 'Carte 3D'  },
  { path: '/analyse', label: 'Analyse'  },
];

  return (
    <nav style={styles.nav}>
      <div style={styles.brand}>
        Digital Twin 5G — Bouygues MED
      </div>
      <div style={styles.links}>
        {links.map(link => (
          <Link
            key={link.path}
            to={link.path}
            style={{
              ...styles.link,
              ...(location.pathname === link.path ? styles.active : {})
            }}
          >
            {link.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

const styles = {
  nav: {
    display:         'flex',
    alignItems:      'center',
    justifyContent:  'space-between',
    backgroundColor: '#0a0f1a',
    padding:         '0 2rem',
    height:          '60px',
    borderBottom:    '1px solid #1a2540',
  },
  brand: {
    color:      '#fff',
    fontWeight: '600',
    fontSize:   '16px',
  },
  links: {
    display: 'flex',
    gap:     '1.5rem',
  },
  link: {
    color:          '#7a8494',
    textDecoration: 'none',
    fontSize:       '14px',
    padding:        '4px 10px',
    borderRadius:   '6px',
  },
  active: {
    color:           '#3b82f6',
    backgroundColor: '#1a2540',
  },
};

export default Navbar;