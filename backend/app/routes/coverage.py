from fastapi import APIRouter, Query
from app.core.database import get_connection
import numpy as np

router = APIRouter(prefix="/coverage", tags=["Coverage"])

def calc_sinr(distance_km: float, freq_mhz: float,
              hauteur_m: float, puissance_dbm: float,
              tilt_total: float) -> float:
    """
    Calcul SINR simplifié — modèle 3GPP UMa.
    Retourne le SINR estimé en dB.
    """
    if distance_km <= 0:
        distance_km = 0.001

    # Modèle Okumura-Hata (urbain)
    path_loss = (
        69.55
        + 26.16 * np.log10(freq_mhz)
        - 13.82 * np.log10(hauteur_m)
        + (44.9 - 6.55 * np.log10(hauteur_m))
        * np.log10(distance_km * 1000)
    )

    # Correction tilt (chaque degré de tilt réduit la portée)
    tilt_correction = tilt_total * 0.5

    # SINR = Puissance - Path Loss - Bruit
    bruit_dbm = -100
    sinr = puissance_dbm - path_loss - tilt_correction - bruit_dbm

    return round(float(sinr), 2)


def calc_portee(freq_mhz: float, hauteur_m: float,
                puissance_dbm: float, tilt_total: float) -> float:
    """Estime la portée maximale d'une cellule en km."""
    seuil_min = -10  # SINR minimum acceptable en dB

    # Portée approximative selon la bande
    if freq_mhz <= 800:
        base_range = 8.0
    elif freq_mhz <= 1800:
        base_range = 4.0
    elif freq_mhz <= 2100:
        base_range = 3.0
    else:
        base_range = 2.0

    # Correction hauteur et tilt
    h_factor    = np.log10(hauteur_m / 20 + 1) + 0.5
    tilt_factor = max(0.3, 1 - tilt_total * 0.04)

    portee = base_range * h_factor * tilt_factor
    return round(float(portee), 2)


@router.get("/site/{numprj}")
def get_coverage_site(numprj: str):
    """
    Retourne la couverture estimée de chaque cellule d'un site.
    Utilisé pour la visualisation 3D des lobes d'antennes.
    """
    conn     = get_connection()
    cellules = conn.execute(
        """SELECT cellname, bande, azimuth, tilt_total,
                  HMASol, PuissanceMax, etat, longitude, latitude
           FROM cellules
           WHERE numprj = ?""",
        [numprj]
    ).fetchall()
    conn.close()

    if not cellules:
        return {"error": f"Site {numprj} introuvable"}

    freq_map = {
        "LTE800": 800, "IOT800": 800, "LTE700": 700,
        "LTE1800": 1800, "LTE2100": 2100, "LTE2600": 2600
    }

    result = []
    for c in cellules:
        cell   = dict(c)
        freq   = freq_map.get(cell.get("bande", "LTE1800"), 1800)
        hauteur= cell.get("HMASol") or 20
        pmax   = cell.get("PuissanceMax") or 40
        tilt   = cell.get("tilt_total") or 0

        portee = calc_portee(freq, hauteur, pmax, tilt)
        sinr_1km = calc_sinr(1.0, freq, hauteur, pmax, tilt)

        result.append({
            "cellname":  cell.get("cellname"),
            "bande":     cell.get("bande"),
            "azimuth":   cell.get("azimuth"),
            "tilt_total":tilt,
            "hauteur":   hauteur,
            "puissance": pmax,
            "longitude": cell.get("longitude"),
            "latitude":  cell.get("latitude"),
            "etat":      cell.get("etat"),
            "portee_km": portee,
            "sinr_1km":  sinr_1km,
        })

    return {
        "numprj":   numprj,
        "nb_cellules": len(result),
        "cellules": result
    }


@router.get("/stats")
def get_coverage_stats():
    """Statistiques de couverture globales par bande."""
    conn     = get_connection()
    cellules = conn.execute(
        """SELECT bande, tilt_total, HMASol, PuissanceMax
           FROM cellules
           WHERE etat = 'En exploitation'"""
    ).fetchall()
    conn.close()

    freq_map = {
        "LTE800": 800, "IOT800": 800, "LTE700": 700,
        "LTE1800": 1800, "LTE2100": 2100, "LTE2600": 2600
    }

    stats_bande = {}
    for c in cellules:
        cell  = dict(c)
        bande = cell.get("bande", "Inconnu")
        freq  = freq_map.get(bande, 1800)
        h     = cell.get("HMASol") or 20
        p     = cell.get("PuissanceMax") or 40
        t     = cell.get("tilt_total") or 0
        portee= calc_portee(freq, h, p, t)

        if bande not in stats_bande:
            stats_bande[bande] = {"portees": [], "tilts": []}
        stats_bande[bande]["portees"].append(portee)
        stats_bande[bande]["tilts"].append(t)

    result = []
    for bande, data in stats_bande.items():
        result.append({
            "bande":          bande,
            "portee_moyenne": round(np.mean(data["portees"]), 2),
            "portee_max":     round(np.max(data["portees"]),  2),
            "tilt_moyen":     round(np.mean(data["tilts"]),   2),
            "nb_cellules":    len(data["portees"]),
        })

    return sorted(result, key=lambda x: x["nb_cellules"], reverse=True)