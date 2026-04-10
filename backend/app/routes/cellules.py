from fastapi import APIRouter, Query
from app.core.database import get_connection

router = APIRouter(prefix="/cellules", tags=["Cellules"])

@router.get("/")
def get_cellules(
    numprj: str = Query(None),
    bande:  str = Query(None),
    etat:   str = Query(None),
    techno: str = Query(None),
):
    """Retourne la liste des cellules RF."""
    conn   = get_connection()

    if techno:
        # Filtre par techno via jointure avec sites
        query = """
            SELECT c.* FROM cellules c
            JOIN sites s ON c.numprj = s.numprj
            WHERE 1=1
        """
        params = []
        if techno == '5G':
            query += " AND c.bande LIKE 'NR%'"
        elif techno == '4G':
            query += " AND c.bande NOT LIKE 'NR%'"
        if numprj:
            query += " AND c.numprj = ?"
            params.append(numprj)
        if bande:
            query += " AND c.bande = ?"
            params.append(bande)
        if etat:
            query += " AND c.etat = ?"
            params.append(etat)
    else:
        query  = "SELECT * FROM cellules WHERE 1=1"
        params = []
        if numprj:
            query += " AND numprj = ?"
            params.append(numprj)
        if bande:
            query += " AND bande = ?"
            params.append(bande)
        if etat:
            query += " AND etat = ?"
            params.append(etat)

    rows = conn.execute(query, params).fetchall()
    conn.close()
    return [dict(row) for row in rows]


@router.get("/stats")
def get_stats_cellules():
    """Statistiques des cellules par bande de fréquence."""
    conn = get_connection()

    stats = {}

    stats["par_bande"] = [
        dict(row) for row in conn.execute(
            """SELECT bande,
                      COUNT(*) as nb_cellules,
                      SUM(CASE WHEN etat='En exploitation' THEN 1 ELSE 0 END) as actives,
                      ROUND(AVG(tilt_total), 1) as tilt_moyen,
                      ROUND(AVG(HMASol), 1)     as hauteur_moyenne,
                      ROUND(AVG(PuissanceMax), 1) as puissance_moyenne
               FROM cellules
               GROUP BY bande
               ORDER BY nb_cellules DESC"""
        ).fetchall()
    ]

    stats["par_techno"] = [
        dict(row) for row in conn.execute(
            """SELECT
                CASE WHEN bande LIKE 'NR%' THEN '5G' ELSE '4G' END as techno,
                COUNT(*) as nb_cellules,
                SUM(CASE WHEN etat='En exploitation' THEN 1 ELSE 0 END) as actives
               FROM cellules
               GROUP BY techno"""
        ).fetchall()
    ]

    conn.close()
    return stats


@router.get("/{cellname}")
def get_cellule(cellname: str):
    """Retourne les détails d'une cellule par son nom."""
    conn = get_connection()
    row  = conn.execute(
        "SELECT * FROM cellules WHERE cellname = ?", [cellname]
    ).fetchone()
    conn.close()
    if not row:
        return {"error": f"Cellule {cellname} introuvable"}
    return dict(row)