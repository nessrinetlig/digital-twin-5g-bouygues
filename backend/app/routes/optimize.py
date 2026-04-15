from fastapi import APIRouter
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
from pydantic import BaseModel
import numpy as np

router = APIRouter(prefix="/optimize", tags=["Optimisation"])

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

class OptimizeRequest(BaseModel):
    numprj:   str
    objectif: str = "sinr"

FREQ_MAP = {
    "LTE800": 800, "IOT800": 800, "LTE700": 700,
    "LTE1800": 1800, "LTE2100": 2100, "LTE2600": 2600,
    "NR2100": 2100, "NR3500": 3500,
}

@router.post("/tilt")
def optimize_tilt(req: OptimizeRequest):
    with get_pg() as conn:
        cellules = fetchall_dict(conn.execute(
            text("""SELECT cellname, bande, azimuth, tilt_total,
                           hmasol, puissancemax
                    FROM cellules WHERE numprj = :numprj"""),
            {'numprj': req.numprj}
        ))

    if not cellules:
        return {"error": f"Site {req.numprj} introuvable"}

    resultats = []
    for cell in cellules:
        freq        = FREQ_MAP.get(cell.get('bande', 'LTE1800'), 1800)
        h           = float(cell.get('hmasol') or 20)
        p           = float(cell.get('puissancemax') or 40)
        tilt_actuel = float(cell.get('tilt_total') or 0)

        meilleur_tilt  = tilt_actuel
        meilleur_score = -999

        for tilt_test in range(0, 16):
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
            'cellname':       cell.get('cellname'),
            'bande':          cell.get('bande'),
            'tilt_actuel':    tilt_actuel,
            'tilt_optimal':   meilleur_tilt,
            'gain_sinr_db':   gain,
            'recommandation': (
                'Augmenter le tilt' if meilleur_tilt > tilt_actuel
                else 'Reduire le tilt' if meilleur_tilt < tilt_actuel
                else 'Tilt optimal'
            )
        })

    return {
        'numprj':            req.numprj,
        'objectif':          req.objectif,
        'resultats':         resultats,
        'nb_ameliorations':  sum(1 for r in resultats if r['gain_sinr_db'] > 0)
    }


@router.get("/non-exploites")
def get_non_exploites():
    with get_pg() as conn:
        non_exp = fetchall_dict(conn.execute(text("""
           SELECT DISTINCT ON (c.cellname) 
    c.numprj, c.cellname, c.bande,
    c.azimuth, c.tilt_total, c.hmasol,
    s.ville, s.departement
FROM cellules c
JOIN sites s ON c.numprj = s.numprj
WHERE s.etat = 'Non exploite'
LIMIT 100
        """)))

    resultats = []
    for cell in non_exp:
        priorite = {
            'LTE800':  'Haute',
            'IOT800':  'Haute',
            'LTE700':  'Haute',
            'LTE1800': 'Moyenne',
            'LTE2100': 'Moyenne',
            'LTE2600': 'Basse',
            'NR2100':  'Haute',
            'NR3500':  'Haute',
        }.get(cell.get('bande', ''), 'Moyenne')

        resultats.append({
            **cell,
            'priorite_reactivation': priorite,
            'raison': f"Amelioration couverture {cell.get('bande')} a {cell.get('ville')}"
        })

    return {
        'total_non_exploites': len(resultats),
        'cellules':            resultats
    }