from fastapi import APIRouter
from app.core.database import get_connection
from pydantic import BaseModel
import numpy as np

router = APIRouter(prefix="/optimize", tags=["Optimisation"])

class OptimizeRequest(BaseModel):
    numprj: str
    objectif: str = "sinr"  # sinr, couverture, charge

@router.post("/tilt")
def optimize_tilt(req: OptimizeRequest):
    """
    Optimise le tilt électrique de chaque cellule d'un site
    pour maximiser le SINR moyen.
    """
    conn     = get_connection()
    cellules = conn.execute(
        """SELECT cellname, bande, azimuth, tilt_total,
                  HMASol, PuissanceMax, etat
           FROM cellules WHERE numprj = ?""",
        [req.numprj]
    ).fetchall()
    conn.close()

    if not cellules:
        return {"error": f"Site {req.numprj} introuvable"}

    freq_map = {
        "LTE800": 800, "IOT800": 800, "LTE700": 700,
        "LTE1800": 1800, "LTE2100": 2100, "LTE2600": 2600
    }

    resultats = []
    for c in cellules:
        cell   = dict(c)
        freq   = freq_map.get(cell.get("bande", "LTE1800"), 1800)
        h      = cell.get("HMASol") or 20
        p      = cell.get("PuissanceMax") or 40
        tilt_actuel = cell.get("tilt_total") or 0

        # Teste différentes valeurs de tilt (0 à 15°)
        meilleur_tilt  = tilt_actuel
        meilleur_score = -999

        for tilt_test in range(0, 16):
            # Score = SINR à 1km - pénalité si trop de tilt
            sinr = p - (69.55 + 26.16 * np.log10(freq)
                       - 13.82 * np.log10(h)
                       + (44.9 - 6.55 * np.log10(h)) * np.log10(1000)
                       + tilt_test * 0.5
                       + 100)
            if sinr > meilleur_score:
                meilleur_score = sinr
                meilleur_tilt  = tilt_test

        gain = round(float(meilleur_score - (
            p - (69.55 + 26.16 * np.log10(freq)
                - 13.82 * np.log10(h)
                + (44.9 - 6.55 * np.log10(h)) * np.log10(1000)
                + tilt_actuel * 0.5
                + 100)
        )), 2)

        resultats.append({
            "cellname":      cell.get("cellname"),
            "bande":         cell.get("bande"),
            "tilt_actuel":   tilt_actuel,
            "tilt_optimal":  meilleur_tilt,
            "gain_sinr_db":  gain,
            "recommandation": (
                "Augmenter le tilt" if meilleur_tilt > tilt_actuel
                else "Réduire le tilt" if meilleur_tilt < tilt_actuel
                else "Tilt optimal"
            )
        })

    return {
        "numprj":    req.numprj,
        "objectif":  req.objectif,
        "resultats": resultats,
        "nb_ameliorations": sum(
            1 for r in resultats if r["gain_sinr_db"] > 0
        )
    }


@router.get("/non-exploites")
def get_non_exploites():
    """
    Analyse les cellules non exploitées et propose
    des recommandations de réactivation.
    """
    conn = get_connection()

    non_exp = conn.execute(
        """SELECT c.numprj, c.cellname, c.bande,
                  c.azimuth, c.tilt_total, c.HMASol,
                  s.ville, s.departement
           FROM cellules c
           JOIN sites s ON c.numprj = s.numprj
           WHERE c.etat = 'Non exploité'
           LIMIT 100"""
    ).fetchall()
    conn.close()

    resultats = []
    for c in non_exp:
        cell = dict(c)
        # Priorité de réactivation selon la bande
        priorite = {
            "LTE800":  "Haute",
            "IOT800":  "Haute",
            "LTE700":  "Haute",
            "LTE1800": "Moyenne",
            "LTE2100": "Moyenne",
            "LTE2600": "Basse",
        }.get(cell.get("bande", ""), "Moyenne")

        resultats.append({
            **cell,
            "priorite_reactivation": priorite,
            "raison": f"Amélioration couverture {cell.get('bande')} "
                      f"à {cell.get('ville')}"
        })

    return {
        "total_non_exploites": len(resultats),
        "cellules":            resultats
    }