from fastapi import APIRouter, Query
from app.routes.population import load_population, COORDS_COMMUNES
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
import math
import requests

router = APIRouter(prefix="/analyse", tags=["Analyse"])

url = URL.create(
    drivername="postgresql+pg8000",
    username="postgres",
    password="postgres123",
    host="localhost",
    port=5432,
    database="Data_amaris "
)
ENGINE = create_engine(url)

def get_pg():
    return ENGINE.connect()

def fetchall_dict(result):
    return [dict(row._mapping) for row in result]

FREQ_MAP = {
    'LTE800':  800,  'LTE700':  700,  'IOT800':  800,
    'LTE1800': 1800, 'LTE2100': 2100, 'LTE2600': 2600,
    'NR2100':  2100, 'NR3500':  3500,
}

def distance_km(lat1, lon1, lat2, lon2):
    R    = 6371
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a    = math.sin(dlat/2)**2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon/2)**2
    return R * 2 * math.asin(math.sqrt(a))

def rayon_couverture(freq, h_ant, h_bat_moy, puissance=43, nb_batiments=0):
    h_mobile = 1.5
    if nb_batiments > 200:
        env            = 'urbain_dense'
        correction_env = 3.0
        rayon_max      = 1500
    elif nb_batiments > 50:
        env            = 'urbain'
        correction_env = 0.0
        rayon_max      = 3000
    elif nb_batiments > 10:
        env            = 'periurbain'
        correction_env = -2.0
        rayon_max      = 8000
    else:
        env            = 'rural'
        correction_env = -5.0
        rayon_max      = 15000

    a_hm      = (1.1*math.log10(freq)-0.7)*h_mobile - (1.56*math.log10(freq)-0.8)
    L_urban   = 69.55 + 26.16*math.log10(freq) - 13.82*math.log10(max(h_ant,1)) - a_hm
    correction = (0.8 * h_bat_moy) + correction_env
    seuil     = -100
    perte_max = puissance - seuil - correction
    exposant  = (perte_max - L_urban) / (44.9 - 6.55*math.log10(max(h_ant,1)))
    rayon_km  = 10 ** (exposant/10)
    return max(100, min(int(rayon_km*1000), rayon_max)), env

def get_hauteurs_osm(lat, lon, rayon=500):
    query = f"""
    [out:json];
    way["building"]["height"](around:{rayon},{lat},{lon});
    out body;>;out skel qt;
    """
    try:
        resp     = requests.post('https://overpass-api.de/api/interpreter', data={'data': query}, timeout=15)
        data     = resp.json()
        hauteurs = []
        for el in data.get('elements', []):
            if el['type'] == 'way' and 'tags' in el:
                tags = el['tags']
                h    = tags.get('height', tags.get('building:height', None))
                n    = tags.get('building:levels', None)
                if h:
                    try: hauteurs.append(float(str(h).replace('m','').strip()))
                    except: pass
                elif n:
                    try: hauteurs.append(float(n) * 3.0)
                    except: pass
        h_moy  = round(sum(hauteurs)/len(hauteurs), 1) if hauteurs else 8.0
        h_max  = max(hauteurs, default=8.0)
        nb_bat = len(hauteurs)
        return h_moy, h_max, nb_bat, hauteurs
    except:
        return 8.0, 15.0, 0, []


@router.get("/couverture")
def get_couverture(departement: str = Query(None)):
    with get_pg() as conn:
        q      = "SELECT numprj, longitude, latitude, etat FROM sites_5g WHERE 1=1"
        params = {}
        if departement:
            q += " AND departement = :dept"
            params['dept'] = departement
        sites5g = fetchall_dict(conn.execute(text(q), params))

    df = load_population()
    if departement:
        df = df[df['dept'] == departement]
    pop = df.groupby('COM').agg(population=('P19_POP','sum'), dept=('dept','first')).reset_index()

    result = []
    for _, row in pop.iterrows():
        com = str(row['COM']).zfill(5)
        if com not in COORDS_COMMUNES:
            continue
        lat0, lon0 = COORDS_COMMUNES[com]
        population = round(row['population'])

        sites_proches = []
        for site in sites5g:
            if site['longitude'] and site['latitude']:
                d = distance_km(lat0, lon0, site['latitude'], site['longitude'])
                if d <= 5.0:
                    sites_proches.append({
                        'numprj':   site['numprj'],
                        'distance': round(d, 2),
                        'etat':     site['etat']
                    })

        nb_sites  = len(sites_proches)
        nb_actifs = len([s for s in sites_proches if s['etat'] == 'En exploitation'])
        dist_min  = min([s['distance'] for s in sites_proches], default=999)

        if nb_sites == 0:
            score = min(100, int(population / 1000))
        else:
            ratio = population / max(nb_sites, 1)
            score = min(100, int(ratio / 5000))

        if nb_actifs >= 3:
            niveau  = 'Bonne'
            couleur = '#22c55e'
        elif nb_actifs >= 1:
            niveau  = 'Partielle'
            couleur = '#f97316'
        else:
            niveau  = 'Insuffisante'
            couleur = '#ef4444'

        result.append({
            'com':         com,
            'dept':        row['dept'],
            'population':  population,
            'lat':         lat0,
            'lon':         lon0,
            'nb_sites_5g': nb_sites,
            'nb_actifs':   nb_actifs,
            'dist_min_km': round(dist_min, 2),
            'score':       score,
            'niveau':      niveau,
            'couleur':     couleur,
        })

    result.sort(key=lambda x: x['score'], reverse=True)
    return result


@router.get("/top-priorites")
def get_top_priorites(departement: str = Query(None), limit: int = Query(10)):
    data = get_couverture(departement=departement)
    return data[:limit]


@router.get("/stats-globales")
def get_stats_globales():
    with get_pg() as conn:
        nb_sites_4g  = conn.execute(text("SELECT COUNT(*) FROM sites_4g")).scalar()
        nb_sites_5g  = conn.execute(text("SELECT COUNT(*) FROM sites_5g")).scalar()
        nb_actifs_5g = conn.execute(text("SELECT COUNT(*) FROM sites_5g WHERE etat='En exploitation'")).scalar()

    df         = load_population()
    pop        = df.groupby('COM').agg(population=('P19_POP','sum')).reset_index()
    pop_totale = int(pop['population'].sum())

    return {
        'nb_sites_4g':         nb_sites_4g,
        'nb_sites_5g':         nb_sites_5g,
        'nb_actifs_5g':        nb_actifs_5g,
        'pop_totale':          pop_totale,
        'taux_deploiement_5g': round(nb_actifs_5g / nb_sites_5g * 100, 1) if nb_sites_5g > 0 else 0,
    }


@router.get("/batiments")
def get_batiments(lat: float, lon: float, rayon: int = Query(500)):
    query = f"""
    [out:json];
    way["building"]["height"](around:{rayon},{lat},{lon});
    out body;>;out skel qt;
    """
    try:
        resp      = requests.post('https://overpass-api.de/api/interpreter', data={'data': query}, timeout=15)
        data      = resp.json()
        batiments = []
        for el in data.get('elements', []):
            if el['type'] == 'way' and 'tags' in el:
                tags    = el['tags']
                hauteur = tags.get('height', tags.get('building:height', None))
                niveaux = tags.get('building:levels', None)
                if hauteur:
                    try: h = float(str(hauteur).replace('m','').strip())
                    except: h = None
                elif niveaux:
                    try: h = float(niveaux) * 3.0
                    except: h = None
                else:
                    h = None
                if h:
                    batiments.append({
                        'id':      el['id'],
                        'hauteur': round(h, 1),
                        'nom':     tags.get('name', ''),
                        'type':    tags.get('building', 'yes'),
                    })

        hauteur_moy = round(sum([b['hauteur'] for b in batiments]) / len(batiments), 1) if batiments else 0
        hauteur_max = max([b['hauteur'] for b in batiments], default=0)

        return {
            'nb_batiments': len(batiments),
            'hauteur_moy':  hauteur_moy,
            'hauteur_max':  hauteur_max,
            'batiments':    batiments[:50],
        }
    except Exception as e:
        return {'error': str(e), 'nb_batiments': 0, 'hauteur_moy': 0, 'hauteur_max': 0}


@router.get("/couverture-reelle/{numprj}")
def get_couverture_reelle(numprj: str):
    with get_pg() as conn:
        result = fetchall_dict(conn.execute(
            text("SELECT * FROM sites WHERE numprj = :numprj"),
            {'numprj': numprj}
        ))
        if not result:
            return {"error": "Site introuvable"}
        site = result[0]

        cells = fetchall_dict(conn.execute(
            text("SELECT * FROM cellules WHERE numprj = :numprj"),
            {'numprj': numprj}
        ))

    h_moy, h_max, nb_bat, _ = get_hauteurs_osm(site['latitude'], site['longitude'])

    secteurs = []
    for c in cells:
        freq          = FREQ_MAP.get(c.get('bande','LTE1800'), 1800)
        h_ant         = float(c.get('hmasol') or 20)
        puiss         = float(c.get('puissancemax') or 43)
        rayon, env    = rayon_couverture(freq, h_ant, h_moy, puiss, nb_bat)
        h_recommandee = max(h_ant, h_moy + 5)

        secteurs.append({
            'cellname':      c.get('cellname'),
            'bande':         c.get('bande'),
            'azimuth':       c.get('azimuth'),
            'tilt':          c.get('tilt_total'),
            'h_antenne':     h_ant,
            'h_recommandee': round(h_recommandee, 1),
            'rayon_m':       rayon,
            'freq_mhz':      freq,
            'environnement': env,
        })

    rayon_moy    = round(sum([s['rayon_m'] for s in secteurs])/len(secteurs)) if secteurs else 0
    envs         = [s['environnement'] for s in secteurs]
    env_dominant = max(set(envs), key=envs.count) if envs else 'inconnu'

    return {
        'numprj':         site['numprj'],
        'ville':          site['ville'],
        'longitude':      site['longitude'],
        'latitude':       site['latitude'],
        'nb_batiments':   nb_bat,
        'h_moy_bat':      h_moy,
        'h_max_bat':      h_max,
        'rayon_moy_m':    rayon_moy,
        'environnement':  env_dominant,
        'secteurs':       secteurs,
        'recommandation': 'Augmenter la hauteur des antennes' if h_moy > max([s['h_antenne'] for s in secteurs], default=0) else 'Hauteur correcte',
    }