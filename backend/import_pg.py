import os
import sys
import pandas as pd

os.environ['PGCLIENTENCODING'] = 'UTF8'
os.environ['PYTHONIOENCODING'] = 'utf-8'

import psycopg2
from psycopg2.extras import execute_batch

print("Connexion a PostgreSQL...")
try:
    conn = psycopg2.connect(
        "host=localhost port=5432 dbname=Data_amaris user=postgres password=postgres123"
    )
    print("Connexion OK !")
except Exception as e:
    print(f"Erreur connexion : {e}")
    sys.exit(1)

cur = conn.cursor()

# Lire CSV
print("Lecture du fichier CSV...")
df = pd.read_csv('data/reseau_med_ascii.csv', low_memory=False, encoding='ascii')
print(f"Total lignes : {len(df)}")

# ── SITES ──────────────────────────────────────────────
print("\nImport des sites...")
sites = df.groupby('numprj').agg(
    techno          = ('techno',          'first'),
    ville           = ('ville',           'first'),
    departement     = ('departement',     'first'),
    adresse         = ('adresse',         'first'),
    longitude       = ('longitude',       'first'),
    latitude        = ('latitude',        'first'),
    etat            = ('etat',            'first'),
    constructeur    = ('constructeur',    'first'),
    type_couverture = ('type_couverture', 'first'),
).reset_index()

execute_batch(cur, """
    INSERT INTO sites (numprj, techno, ville, departement, adresse, longitude, latitude, etat, constructeur, type_couverture)
    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
    ON CONFLICT (numprj) DO NOTHING
""", [
    (str(row['numprj']), str(row['techno']), str(row['ville']),
     str(row['departement']), str(row['adresse']),
     float(row['longitude']), float(row['latitude']),
     str(row['etat']), str(row['constructeur']), str(row['type_couverture']))
    for _, row in sites.iterrows()
], page_size=500)
print(f"  Sites importes : {len(sites)}")

# ── CELLULES ───────────────────────────────────────────
print("\nImport des cellules...")
execute_batch(cur, """
    INSERT INTO cellules (numprj, cellname, bande, azimuth, tilt_mec, tilt_elec, tilt_total, HMASol, PuissanceMax)
    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
""", [
    (str(row['numprj']), str(row['cellname']), str(row['bande']),
     float(row['azimuth']), float(row['tilt_mec']), float(row['tilt_elec']),
     float(row['tilt_total']), float(row['HMASol']), float(row['PuissanceMax']))
    for _, row in df.iterrows()
], page_size=1000)
print(f"  Cellules importees : {len(df)}")

conn.commit()
conn.close()
print("\nImport termine avec succes !")