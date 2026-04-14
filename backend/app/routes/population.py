from fastapi import APIRouter, Query
from app.core.config import DB_PATH
import pandas as pd
import os

router = APIRouter(prefix="/population", tags=["Population"])

DEPTS_MED = ['04', '05', '06', '11', '13', '30', '34', '66', '83', '84']

CSV_POP  = os.path.join(os.path.dirname(DB_PATH), 'base-ic-evol-struct-pop-2019.csv')

# Coordonnées GPS des communes région MED
COORDS_COMMUNES = {
    "06088": (43.7102, 7.2620),   # Nice
    "06029": (43.5528, 7.0174),   # Cannes
    "06004": (43.5804, 7.1283),   # Antibes
    "06069": (43.6584, 6.9238),   # Grasse
    "06083": (43.7750, 7.5000),   # Menton
    "06027": (43.6636, 7.1489),   # Cagnes-sur-Mer
    "06123": (43.6667, 7.1833),   # Saint-Laurent-du-Var
    "06155": (43.5800, 7.0533),   # Vallauris
    "06085": (43.6000, 6.9833),   # Mougins
    "06157": (43.6417, 7.0083),   # Valbonne
    "06104": (43.7667, 7.4667),   # Roquebrune-Cap-Martin
    "06161": (43.6583, 7.1167),   # Villeneuve-Loubet
    "06030": (43.5750, 7.0167),   # Le Cannet
    "06079": (43.5478, 6.9378),   # Mandelieu-la-Napoule
    "13055": (43.2965, 5.3698),   # Marseille
    "13001": (43.5297, 5.4474),   # Aix-en-Provence
    "13004": (43.6767, 4.6278),   # Arles
    "13005": (43.2933, 5.5717),   # Aubagne
    "13056": (43.4053, 5.0494),   # Martigues
    "13047": (43.5133, 4.9878),   # Istres
    "13103": (43.6406, 5.0972),   # Salon-de-Provence
    "13117": (43.4617, 5.2483),   # Vitrolles
    "13028": (43.1742, 5.6058),   # La Ciotat
    "83137": (43.1242, 5.9280),   # Toulon
    "83069": (43.1200, 6.1283),   # Hyères
    "83061": (43.4328, 6.7369),   # Fréjus
    "83050": (43.5378, 6.4650),   # Draguignan
    "83126": (43.1019, 5.8800),   # La Seyne-sur-Mer
    "83129": (43.1000, 5.8167),   # Six-Fours-les-Plages
    "83118": (43.4253, 6.7681),   # Saint-Raphaël
    "34172": (43.6108, 3.8767),   # Montpellier
    "34032": (43.3442, 3.2150),   # Béziers
    "34129": (43.4028, 3.6972),   # Sète
    "34003": (43.3100, 3.4750),   # Agde
    "30189": (43.8367, 4.3600),   # Nîmes
    "30007": (44.1256, 4.0817),   # Alès
    "84007": (43.9493, 4.8055),   # Avignon
    "84031": (44.0553, 5.0483),   # Carpentras
    "84087": (44.1369, 4.8097),   # Orange
    "04070": (44.0917, 6.2361),   # Digne-les-Bains
    "04112": (43.8317, 5.7878),   # Manosque
    "05061": (44.5594, 6.0786),   # Gap
    "11069": (43.2119, 2.3536),   # Carcassonne
    "11262": (43.1839, 3.0036),   # Narbonne
    "66136": (42.6986, 2.8956),   # Perpignan
}

def load_population():
    df = pd.read_csv(CSV_POP, sep=';', encoding='latin-1', low_memory=False)
    df['dept'] = df['COM'].astype(str).str.zfill(5).str[:2]
    df = df[df['dept'].isin(DEPTS_MED)]
    df = df[['IRIS', 'COM', 'dept', 'LAB_IRIS', 'P19_POP']].copy()
    df = df.dropna(subset=['P19_POP'])
    df['P19_POP'] = df['P19_POP'].astype(float)
    df['COM'] = df['COM'].astype(str).str.zfill(5)
    return df

@router.get("/communes")
def get_population(departement: str = Query(None)):
    df = load_population()
    if departement:
        df = df[df['dept'] == departement]

    result = df.groupby('COM').agg(
        population = ('P19_POP', 'sum'),
        dept       = ('dept',    'first'),
    ).reset_index()

    # Ajouter coordonnées GPS
    data = []
    for _, row in result.iterrows():
        com = str(row['COM']).zfill(5)
        if com in COORDS_COMMUNES:
            lat, lon = COORDS_COMMUNES[com]
            data.append({
                'com':        com,
                'dept':       row['dept'],
                'population': round(row['population']),
                'lat':        lat,
                'lon':        lon,
            })

    return data

@router.get("/all")
def get_all_population():
    df = load_population()
    result = df.groupby(['COM', 'dept']).agg(
        population = ('P19_POP', 'sum'),
    ).reset_index()

    data = []
    for _, row in result.iterrows():
        com = str(row['COM']).zfill(5)
        if com in COORDS_COMMUNES:
            lat, lon = COORDS_COMMUNES[com]
            data.append({
                'com':        com,
                'dept':       row['dept'],
                'population': round(row['population']),
                'lat':        lat,
                'lon':        lon,
            })
    return data

@router.get("/stats")
def get_stats_population():
    df = load_population()
    stats = df.groupby('dept').agg(
        population_totale = ('P19_POP', 'sum'),
        nb_iris           = ('IRIS',    'count'),
    ).reset_index()
    return stats.to_dict(orient='records')