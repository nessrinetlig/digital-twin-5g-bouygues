import sqlite3
import pandas as pd
import os
from app.core.config import CSV_PATH, DB_PATH

CSV_5G_PATH = os.path.join(os.path.dirname(CSV_PATH), "DATA5G.csv")

# Limites géographiques région MED France
LON_MIN, LON_MAX = 1.5, 9.5
LAT_MIN, LAT_MAX = 42.8, 47.0

def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def clean_df(df):
    for col in ['X_SITE_Deg', 'Y_SITE_Deg']:
        df[col] = pd.to_numeric(
            df[col].astype(str).str.replace(',', '.'), errors='coerce'
        )
    df['HMASol']       = pd.to_numeric(df['HMASol'].astype(str).str.replace(',', '.'), errors='coerce')
    df['TiltMec']      = pd.to_numeric(df['TiltMec'],      errors='coerce').fillna(0)
    df['TiltElec']     = pd.to_numeric(df['TiltElec'],     errors='coerce').fillna(0)
    df['PuissanceMax'] = pd.to_numeric(df['PuissanceMax'], errors='coerce').fillna(40)
    df['azimutant']    = pd.to_numeric(df['azimutant'],    errors='coerce')
    etat_map = {
        'En exploitation':        'En exploitation',
        'Non Exploité':           'Non exploité',
        'Non exploité':           'Non exploité',
        'Démonté':                'Démonté',
        'En exploitation - Gelé': 'Gelé',
    }
    df['Etat_Exploitation'] = df['Etat_Exploitation'].map(etat_map).fillna('Inconnu')
    return df

def build_sites(df):
    sites = df.groupby('numprj').agg(
        nename          = ('Nename',               'first'),
        ville           = ('Ville',                'first'),
        departement     = ('Departement',          'first'),
        code_postal     = ('cpostal',              'first'),
        adresse         = ('Adresse',              'first'),
        longitude       = ('X_SITE_Deg',           'first'),
        latitude        = ('Y_SITE_Deg',           'first'),
        constructeur    = ('Constructeur',         'first'),
        type_couverture = ('TypeCouverture_simple','first'),
        etat            = ('Etat_Exploitation',    'first'),
        nb_cellules     = ('cellname',             'count'),
    ).reset_index()

    bandes = (
        df.groupby('numprj')['bandfreq']
          .apply(lambda x: ','.join(sorted(x.dropna().unique())))
          .reset_index()
          .rename(columns={'bandfreq': 'bandes'})
    )
    sites = sites.merge(bandes, on='numprj', how='left')

    # Filtrer les coordonnées hors France MED
    sites = sites[
        (sites['longitude'] >= LON_MIN) & (sites['longitude'] <= LON_MAX) &
        (sites['latitude']  >= LAT_MIN) & (sites['latitude']  <= LAT_MAX)
    ]
    return sites

def build_cellules(df, techno=None):
    cols = [
        'numprj', 'cellname', 'Secteur', 'bandfreq',
        'azimutant', 'TiltMec', 'TiltElec', 'HMASol',
        'PuissanceMax', 'Etat_Exploitation', 'Modele_ANT',
        'X_SITE_Deg', 'Y_SITE_Deg'
    ]
    cols_ok  = [c for c in cols if c in df.columns]
    cellules = df[cols_ok].drop_duplicates(subset=['cellname']).copy()
    cellules['tilt_total'] = cellules['TiltMec'] + cellules['TiltElec']
    cellules = cellules.rename(columns={
        'X_SITE_Deg':        'longitude',
        'Y_SITE_Deg':        'latitude',
        'Etat_Exploitation': 'etat',
        'bandfreq':          'bande',
        'azimutant':         'azimuth',
    })

    # Filtrer les coordonnées hors France MED
    cellules = cellules[
        (cellules['longitude'] >= LON_MIN) & (cellules['longitude'] <= LON_MAX) &
        (cellules['latitude']  >= LAT_MIN) & (cellules['latitude']  <= LAT_MAX)
    ]

    if techno == '4G':
        cellules = cellules[~cellules['bande'].str.startswith('NR', na=False)]
    elif techno == '5G':
        cellules = cellules[cellules['bande'].str.startswith('NR', na=False)]

    return cellules

def init_db():
    if os.path.exists(DB_PATH):
        print("✅ Base de données déjà existante.")
        return

    print("⏳ Création de la base de données 4G + 5G...")

    df4g = pd.read_csv(CSV_PATH, sep=';', encoding='latin-1', low_memory=False)
    df4g = clean_df(df4g)

    df5g = pd.read_csv(CSV_5G_PATH, sep=';', encoding='latin-1', low_memory=False)
    df5g = clean_df(df5g)

    sites4g    = build_sites(df4g)
    sites5g    = build_sites(df5g)
    cellules4g = build_cellules(df4g, techno='4G')
    cellules5g = build_cellules(df5g, techno='5G')

    sites4g['techno']    = '4G'
    sites5g['techno']    = '5G'
    cellules4g['techno'] = '4G'
    cellules5g['techno'] = '5G'

    communs = set(sites4g['numprj']) & set(sites5g['numprj'])
    print(f"✅ Sites communs 4G+5G : {len(communs):,}")

    sites_all    = pd.concat([sites4g, sites5g], ignore_index=True)
    cellules_all = pd.concat([cellules4g, cellules5g], ignore_index=True)

    conn = sqlite3.connect(DB_PATH)
    sites4g.to_sql('sites_4g',       conn, if_exists='replace', index=False)
    sites5g.to_sql('sites_5g',       conn, if_exists='replace', index=False)
    cellules4g.to_sql('cellules_4g', conn, if_exists='replace', index=False)
    cellules5g.to_sql('cellules_5g', conn, if_exists='replace', index=False)
    sites_all.to_sql('sites',        conn, if_exists='replace', index=False)
    cellules_all.to_sql('cellules',  conn, if_exists='replace', index=False)
    conn.close()

    print(f"✅ 4G : {len(sites4g):,} sites · {len(cellules4g):,} cellules")
    print(f"✅ 5G : {len(sites5g):,} sites · {len(cellules5g):,} cellules")
    print(f"✅ Total : {len(sites_all):,} sites · {len(cellules_all):,} cellules")