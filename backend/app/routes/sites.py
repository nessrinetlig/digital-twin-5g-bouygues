from fastapi import APIRouter, Query
from app.core.database import get_connection

router = APIRouter(prefix="/sites", tags=["Sites"])

@router.get("/")
def get_sites(
    departement:  str = Query(None),
    etat:         str = Query(None),
    constructeur: str = Query(None),
    techno:       str = Query(None),
):
    conn   = get_connection()
    query  = "SELECT * FROM sites WHERE 1=1"
    params = []
    if departement:
        query += " AND departement = ?"
        params.append(departement)
    if etat:
        query += " AND etat = ?"
        params.append(etat)
    if constructeur:
        query += " AND constructeur = ?"
        params.append(constructeur)
    if techno:
        query += " AND techno = ?"
        params.append(techno)
    rows = conn.execute(query, params).fetchall()
    conn.close()
    return [dict(row) for row in rows]


@router.get("/stats")
def get_stats():
    conn  = get_connection()
    stats = {}
    stats["total_sites"] = conn.execute(
        "SELECT COUNT(*) FROM sites"
    ).fetchone()[0]
    stats["sites_actifs"] = conn.execute(
        "SELECT COUNT(*) FROM sites WHERE etat='En exploitation'"
    ).fetchone()[0]
    stats["sites_non_exploites"] = conn.execute(
        "SELECT COUNT(*) FROM sites WHERE etat='Non exploité'"
    ).fetchone()[0]
    stats["par_departement"] = [dict(row) for row in conn.execute(
        """SELECT departement, COUNT(*) as nb_sites,
           SUM(CASE WHEN etat='En exploitation' THEN 1 ELSE 0 END) as actifs
           FROM sites GROUP BY departement ORDER BY nb_sites DESC"""
    ).fetchall()]
    stats["par_constructeur"] = [dict(row) for row in conn.execute(
        "SELECT constructeur, COUNT(*) as nb FROM sites GROUP BY constructeur"
    ).fetchall()]
    conn.close()
    return stats


@router.get("/with-cellules")
def get_sites_with_cellules(
    departement: str = Query(None),
    techno:      str = Query(None),
    etat:        str = Query(None),
    limit:       int = Query(500),
):
    conn = get_connection()

    # Cas 4G+5G mélangés — prendre 250 de chaque
    if not techno:
        site_params = []
        q4g = "SELECT * FROM sites_4g WHERE 1=1"
        q5g = "SELECT * FROM sites_5g WHERE 1=1"

        if departement:
            q4g += " AND departement = ?"
            q5g += " AND departement = ?"
            site_params.append(departement)

        if etat:
            q4g += " AND etat = ?"
            q5g += " AND etat = ?"
            site_params.append(etat)

        q4g += " LIMIT 250"
        q5g += " LIMIT 250"

        sites4g = conn.execute(q4g, site_params).fetchall()
        sites5g = conn.execute(q5g, site_params).fetchall()
        sites   = list(sites4g) + list(sites5g)

        if not sites:
            conn.close()
            return []

        numprjs      = [s['numprj'] for s in sites]
        placeholders = ','.join(['?' for _ in numprjs])

        # Cellules 4G pour sites 4G
        numprjs4g    = [s['numprj'] for s in sites4g]
        numprjs5g    = [s['numprj'] for s in sites5g]
        ph4g         = ','.join(['?' for _ in numprjs4g])
        ph5g         = ','.join(['?' for _ in numprjs5g])

        cells4g = conn.execute(
            f"SELECT numprj, cellname, bande, azimuth, tilt_total, HMASol, PuissanceMax, etat FROM cellules_4g WHERE numprj IN ({ph4g})",
            numprjs4g
        ).fetchall() if numprjs4g else []

        cells5g = conn.execute(
            f"SELECT numprj, cellname, bande, azimuth, tilt_total, HMASol, PuissanceMax, etat FROM cellules_5g WHERE numprj IN ({ph5g})",
            numprjs5g
        ).fetchall() if numprjs5g else []

        conn.close()

        cells_by_site = {}
        for cell in list(cells4g) + list(cells5g):
            c = dict(cell)
            if c['numprj'] not in cells_by_site:
                cells_by_site[c['numprj']] = []
            cells_by_site[c['numprj']].append(c)

        result = []
        for site in sites:
            s = dict(site)
            s['cellules'] = cells_by_site.get(s['numprj'], [])
            result.append(s)

        return result

    # Cas filtre techno 4G ou 5G
    if techno == '4G':
        table      = 'sites_4g'
        cell_table = 'cellules_4g'
    else:
        table      = 'sites_5g'
        cell_table = 'cellules_5g'

    site_query  = f"SELECT * FROM {table} WHERE 1=1"
    site_params = []

    if departement:
        site_query += " AND departement = ?"
        site_params.append(departement)
    if etat:
        site_query += " AND etat = ?"
        site_params.append(etat)

    if techno == '5G':
        site_query += """
            AND numprj IN (
                SELECT DISTINCT numprj FROM cellules_5g
                WHERE bande LIKE 'NR%'
            )
        """

    site_query += f" LIMIT {limit}"

    sites = conn.execute(site_query, site_params).fetchall()
    if not sites:
        conn.close()
        return []

    numprjs      = [s['numprj'] for s in sites]
    placeholders = ','.join(['?' for _ in numprjs])

    cell_query = f"""
        SELECT numprj, cellname, bande, azimuth,
               tilt_total, HMASol, PuissanceMax, etat
        FROM {cell_table}
        WHERE numprj IN ({placeholders})
    """

    cells = conn.execute(cell_query, numprjs).fetchall()
    conn.close()

    cells_by_site = {}
    for cell in cells:
        c = dict(cell)
        if c['numprj'] not in cells_by_site:
            cells_by_site[c['numprj']] = []
        cells_by_site[c['numprj']].append(c)

    result = []
    for site in sites:
        s = dict(site)
        s['cellules'] = cells_by_site.get(s['numprj'], [])
        result.append(s)

    return result


@router.get("/{numprj}")
def get_site(numprj: str):
    conn = get_connection()
    row  = conn.execute(
        "SELECT * FROM sites WHERE numprj = ?", [numprj]
    ).fetchone()
    conn.close()
    if not row:
        return {"error": f"Site {numprj} introuvable"}
    return dict(row)