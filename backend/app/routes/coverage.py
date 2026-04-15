from fastapi import APIRouter, Query
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
import numpy as np
import math
import requests as req

router = APIRouter(prefix="/coverage", tags=["Coverage"])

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

def calc_sinr(distance_km, freq_mhz, hauteur_m, puissance_dbm, tilt_total):
    if distance_km <= 0:
        distance_km = 0.001
    path_loss = (
        69.55
        + 26.16 * np.log10(freq_mhz)
        - 13.82 * np.log10(hauteur_m)
        + (44.9 - 6.55 * np.log10(hauteur_m))
        * np.log10(distance_km * 1000)
    )
    tilt_correction = tilt_total * 0.5
    bruit_dbm = -100
    sinr = puissance_dbm - path_loss - tilt_correction - bruit_dbm
    return round(float(sinr), 2)

def calc_portee(freq_mhz, hauteur_m, puissance_dbm, tilt_total):
    if freq_mhz <= 800:
        base_range = 8.0
    elif freq_mhz <= 1800:
        base_range = 4.0
    elif freq_mhz <= 2100:
        base_range = 3.0
    else:
        base_range = 2.0
    h_factor    = np.log10(hauteur_m / 20 + 1) + 0.5
    tilt_factor = max(0.3, 1 - tilt_total * 0.04)
    portee = base_range * h_factor * tilt_factor
    return round(float(portee), 2)

FREQ_MAP = {
    "LTE800": 800, "IOT800": 800, "LTE700": 700,
    "LTE1800": 1800, "LTE2100": 2100, "LTE2600": 2600,
    "NR2100": 2100, "NR3500": 3500,
}

@router.get("/site/{numprj}")
def get_coverage_site(numprj: str):
    with get_pg() as conn:
        site = fetchall_dict(conn.execute(
            text("SELECT longitude, latitude FROM sites WHERE numprj = :numprj"),
            {'numprj': numprj}
        ))
        if not site:
            return {"error": f"Site {numprj} introuvable"}
        lon = site[0]['longitude']
        lat = site[0]['latitude']

        cellules = fetchall_dict(conn.execute(
            text("""SELECT cellname, bande, azimuth, tilt_total,
                           hmasol, puissancemax, techno
                    FROM cellules WHERE numprj = :numprj"""),
            {'numprj': numprj}
        ))

    result = []
    for cell in cellules:
        freq     = FREQ_MAP.get(cell.get('bande', 'LTE1800'), 1800)
        hauteur  = float(cell.get('hmasol') or 20)
        pmax     = float(cell.get('puissancemax') or 40)
        tilt     = float(cell.get('tilt_total') or 0)
        portee   = calc_portee(freq, hauteur, pmax, tilt)
        sinr_1km = calc_sinr(1.0, freq, hauteur, pmax, tilt)

        result.append({
            'cellname':   cell.get('cellname'),
            'bande':      cell.get('bande'),
            'azimuth':    cell.get('azimuth'),
            'tilt_total': tilt,
            'hauteur':    hauteur,
            'puissance':  pmax,
            'longitude':  lon,
            'latitude':   lat,
            'portee_km':  portee,
            'sinr_1km':   sinr_1km,
        })

    return {
        'numprj':      numprj,
        'nb_cellules': len(result),
        'cellules':    result
    }


@router.get("/stats")
def get_coverage_stats():
    with get_pg() as conn:
        cellules = fetchall_dict(conn.execute(text("""
            SELECT bande, tilt_total, hmasol, puissancemax
            FROM cellules
            LIMIT 10000
        """)))

    stats_bande = {}
    for cell in cellules:
        bande  = cell.get('bande', 'Inconnu')
        freq   = FREQ_MAP.get(bande, 1800)
        h      = float(cell.get('hmasol') or 20)
        p      = float(cell.get('puissancemax') or 40)
        t      = float(cell.get('tilt_total') or 0)
        portee = calc_portee(freq, h, p, t)

        if bande not in stats_bande:
            stats_bande[bande] = {'portees': [], 'tilts': []}
        stats_bande[bande]['portees'].append(portee)
        stats_bande[bande]['tilts'].append(t)

    result = []
    for bande, data in stats_bande.items():
        result.append({
            'bande':          bande,
            'portee_moyenne': round(np.mean(data['portees']), 2),
            'portee_max':     round(np.max(data['portees']),  2),
            'tilt_moyen':     round(np.mean(data['tilts']),   2),
            'nb_cellules':    len(data['portees']),
        })

    return sorted(result, key=lambda x: x['nb_cellules'], reverse=True)


@router.get("/carte/{numprj}")
def get_coverage_carte(
    numprj:     str,
    resolution: int   = Query(100),
    lat:        float = Query(None),
    lon:        float = Query(None)
):
    with get_pg() as conn:
        site = fetchall_dict(conn.execute(
            text("SELECT longitude, latitude FROM sites WHERE numprj = :n"),
            {'n': numprj}
        ))
        if not site:
            return {"error": "Site introuvable"}

        cells = fetchall_dict(conn.execute(
            text("""SELECT DISTINCT ON (cellname)
                    cellname, bande, azimuth, tilt_total, hmasol, puissancemax
                    FROM cellules WHERE numprj = :n
                    ORDER BY cellname"""),
            {'n': numprj}
        ))

    lat0 = lat if lat is not None else site[0]['latitude']
    lon0 = lon if lon is not None else site[0]['longitude']
    R    = 6371000

    # Récupérer bâtiments OSM
    batiments = []
    try:
        query_osm = f"""
        [out:json];
        way["building"](around:2000,{lat0},{lon0});
        out body;>;out skel qt;
        """
        resp     = req.post('https://overpass-api.de/api/interpreter',
                            data={'data': query_osm}, timeout=20)
        data_osm = resp.json()
        for el in data_osm.get('elements', []):
            if el['type'] == 'node':
                batiments.append({
                    'lat': el['lat'],
                    'lon': el['lon'],
                    'h':   float(el.get('tags', {}).get('height', 8))
                })
    except:
        pass

    def calc_signal(lat_p, lon_p, cell):
        dlat = math.radians(lat_p - lat0)
        dlon = math.radians(lon_p - lon0)
        a    = (math.sin(dlat/2)**2 +
                math.cos(math.radians(lat0)) *
                math.cos(math.radians(lat_p)) *
                math.sin(dlon/2)**2)
        dist = R * 2 * math.asin(math.sqrt(a))
        if dist < 1:
            dist = 1

        freq  = FREQ_MAP.get(cell.get('bande', 'LTE1800'), 1800)
        h_ant = float(cell.get('hmasol') or 20)
        pmax  = float(cell.get('puissancemax') or 40)
        tilt  = float(cell.get('tilt_total') or 0)

        path_loss = (69.55 + 26.16 * math.log10(freq)
                    - 13.82 * math.log10(h_ant)
                    + (44.9 - 6.55 * math.log10(h_ant))
                    * math.log10(dist / 1000 + 0.001)
                    + tilt * 0.5)

        correction = 0
        for bat in batiments[:50]:
            d_bat = math.sqrt(
                (bat['lat'] - lat_p)**2 +
                (bat['lon'] - lon_p)**2
            ) * 111000
            if d_bat < 100:
                correction += bat['h'] * 0.3

        az_cell = float(cell.get('azimuth') or 0)
        bearing = math.degrees(math.atan2(
            math.sin(math.radians(lon_p - lon0)) * math.cos(math.radians(lat_p)),
            math.cos(math.radians(lat0)) * math.sin(math.radians(lat_p)) -
            math.sin(math.radians(lat0)) * math.cos(math.radians(lat_p)) *
            math.cos(math.radians(lon_p - lon0))
        )) % 360

        diff_az = abs(bearing - az_cell)
        if diff_az > 180:
            diff_az = 360 - diff_az
        if diff_az > 65:
            return None

        return pmax - path_loss - correction

    # Grille centrée exactement sur le site
    rayon_max     = 3000
    points        = []
    step          = resolution
    nb_steps      = rayon_max // step
    lat_deg_per_m = 1.0 / 111320.0
    lon_deg_per_m = 1.0 / (111320.0 * math.cos(math.radians(lat0)))

    for ix in range(-nb_steps, nb_steps + 1):
        for iy in range(-nb_steps, nb_steps + 1):
            dx = ix * step
            dy = iy * step
            if dx*dx + dy*dy > rayon_max * rayon_max:
                continue

            lat_p = round(lat0 + dy * lat_deg_per_m, 6)
            lon_p = round(lon0 + dx * lon_deg_per_m, 6)

            sig_max = None
            for cell in cells:
                sig = calc_signal(lat_p, lon_p, cell)
                if sig is not None:
                    if sig_max is None or sig > sig_max:
                        sig_max = sig

            if sig_max is None:
                continue

            if sig_max > -60:
                niveau = 'fort'
                color  = '#ef4444'
            elif sig_max > -75:
                niveau = 'moyen'
                color  = '#f97316'
            elif sig_max > -95:
                niveau = 'faible'
                color  = '#facc15'
            else:
                continue

            points.append({
                'lat':    lat_p,
                'lon':    lon_p,
                'signal': round(sig_max, 1),
                'niveau': niveau,
                'color':  color,
            })

    return {
        'numprj':    numprj,
        'latitude':  lat0,
        'longitude': lon0,
        'nb_points': len(points),
        'points':    points,
    }