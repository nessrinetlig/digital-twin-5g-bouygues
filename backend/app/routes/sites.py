from fastapi import APIRouter, Query
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL

router = APIRouter(prefix="/sites", tags=["Sites"])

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

@router.get("/stats")
def get_stats():
    with get_pg() as conn:
        total         = conn.execute(text("SELECT COUNT(*) FROM sites")).scalar()
        actifs        = conn.execute(text("SELECT COUNT(*) FROM sites WHERE etat='En exploitation'")).scalar()
        non_exploites = conn.execute(text("SELECT COUNT(*) FROM sites WHERE etat='Non exploite'")).scalar()
        par_dept      = fetchall_dict(conn.execute(text("""
            SELECT departement, COUNT(*) as nb_sites,
                   SUM(CASE WHEN etat='En exploitation' THEN 1 ELSE 0 END) as actifs
            FROM sites GROUP BY departement ORDER BY nb_sites DESC
        """)))
        par_constructeur = fetchall_dict(conn.execute(text("""
            SELECT constructeur, COUNT(*) as nb 
            FROM sites GROUP BY constructeur
        """)))
    return {
        "total_sites":         total,
        "sites_actifs":        actifs,
        "sites_non_exploites": non_exploites,
        "par_departement":     par_dept,
        "par_constructeur":    par_constructeur,
    }


@router.get("/with-cellules")
def get_sites_with_cellules(
    departement: str = Query(None),
    techno:      str = Query(None),
    etat:        str = Query(None),
    limit:       int = Query(500),
):
    CELL_COLS = "numprj, cellname, bande, azimuth, tilt_total, hmasol, puissancemax, techno"

    with get_pg() as conn:
        if not techno:
            q4g    = "SELECT * FROM sites_4g WHERE 1=1"
            q5g    = "SELECT * FROM sites_5g WHERE 1=1"
            params = {}

            if departement:
                q4g += " AND departement = :dept"
                q5g += " AND departement = :dept"
                params['dept'] = departement
            if etat:
                q4g += " AND etat = :etat"
                q5g += " AND etat = :etat"
                params['etat'] = etat

            q4g += " LIMIT 250"
            q5g += " LIMIT 250"

            sites4g = fetchall_dict(conn.execute(text(q4g), params))
            sites5g = fetchall_dict(conn.execute(text(q5g), params))
            sites   = sites4g + sites5g

            if not sites:
                return []

            numprjs4g = [s['numprj'] for s in sites4g]
            numprjs5g = [s['numprj'] for s in sites5g]

            cells4g = []
            if numprjs4g:
                cells4g = fetchall_dict(conn.execute(
                    text(f'SELECT {CELL_COLS} FROM cellules_4g WHERE numprj = ANY(:ids)'),
                    {'ids': numprjs4g}
                ))

            cells5g = []
            if numprjs5g:
                cells5g = fetchall_dict(conn.execute(
                    text(f'SELECT {CELL_COLS} FROM cellules_5g WHERE numprj = ANY(:ids)'),
                    {'ids': numprjs5g}
                ))

            cells_by_site = {}
            for cell in cells4g + cells5g:
                if cell['numprj'] not in cells_by_site:
                    cells_by_site[cell['numprj']] = []
                cells_by_site[cell['numprj']].append(cell)

            for site in sites:
                site['cellules'] = cells_by_site.get(site['numprj'], [])

            return sites

        # Cas techno 4G ou 5G
        table      = 'sites_4g'    if techno == '4G' else 'sites_5g'
        cell_table = 'cellules_4g' if techno == '4G' else 'cellules_5g'

        q      = f"SELECT * FROM {table} WHERE 1=1"
        params = {}

        if departement:
            q += " AND departement = :dept"
            params['dept'] = departement
        if etat:
            q += " AND etat = :etat"
            params['etat'] = etat
        if techno == '5G':
            q += " AND numprj IN (SELECT DISTINCT numprj FROM cellules_5g WHERE bande LIKE 'NR%')"

        q += f" LIMIT {limit}"

        sites = fetchall_dict(conn.execute(text(q), params))

        if not sites:
            return []

        numprjs = [s['numprj'] for s in sites]
        cells   = fetchall_dict(conn.execute(
            text(f'SELECT {CELL_COLS} FROM {cell_table} WHERE numprj = ANY(:ids)'),
            {'ids': numprjs}
        ))

        cells_by_site = {}
        for cell in cells:
            if cell['numprj'] not in cells_by_site:
                cells_by_site[cell['numprj']] = []
            cells_by_site[cell['numprj']].append(cell)

        for site in sites:
            site['cellules'] = cells_by_site.get(site['numprj'], [])

        return sites


@router.get("/")
def get_sites(
    departement:  str = Query(None),
    etat:         str = Query(None),
    constructeur: str = Query(None),
    techno:       str = Query(None),
):
    with get_pg() as conn:
        q      = "SELECT * FROM sites WHERE 1=1"
        params = {}

        if departement:
            q += " AND departement = :dept"
            params['dept'] = departement
        if etat:
            q += " AND etat = :etat"
            params['etat'] = etat
        if constructeur:
            q += " AND constructeur = :constructeur"
            params['constructeur'] = constructeur
        if techno:
            q += " AND techno = :techno"
            params['techno'] = techno

        return fetchall_dict(conn.execute(text(q), params))


@router.get("/{numprj}")
def get_site(numprj: str):
    with get_pg() as conn:
        result = fetchall_dict(conn.execute(
            text("SELECT * FROM sites WHERE numprj = :numprj"),
            {'numprj': numprj}
        ))
    if not result:
        return {"error": f"Site {numprj} introuvable"}
    return result[0]