from fastapi import APIRouter, Query
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL

router = APIRouter(prefix="/cellules", tags=["Cellules"])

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
def get_stats_cellules():
    with get_pg() as conn:
        par_bande = fetchall_dict(conn.execute(text("""
            SELECT bande,
                   COUNT(*) as nb_cellules,
                   ROUND(AVG(tilt_total)::numeric, 1) as tilt_moyen,
                   ROUND(AVG(hmasol)::numeric, 1)     as hauteur_moyenne,
                   ROUND(AVG(puissancemax)::numeric, 1) as puissance_moyenne
            FROM cellules
            GROUP BY bande
            ORDER BY nb_cellules DESC
        """)))

        par_techno = fetchall_dict(conn.execute(text("""
            SELECT
                CASE WHEN bande LIKE 'NR%' THEN '5G' ELSE '4G' END as techno,
                COUNT(*) as nb_cellules
            FROM cellules
            GROUP BY techno
        """)))

    return {
        "par_bande":  par_bande,
        "par_techno": par_techno,
    }


@router.get("/")
def get_cellules(
    numprj: str = Query(None),
    bande:  str = Query(None),
    techno: str = Query(None),
):
    with get_pg() as conn:
        q      = "SELECT * FROM cellules WHERE 1=1"
        params = {}

        if techno == '5G':
            q += " AND bande LIKE 'NR%'"
        elif techno == '4G':
            q += " AND bande NOT LIKE 'NR%'"
        if numprj:
            q += " AND numprj = :numprj"
            params['numprj'] = numprj
        if bande:
            q += " AND bande = :bande"
            params['bande'] = bande

        q += " LIMIT 500"
        return fetchall_dict(conn.execute(text(q), params))


@router.get("/{cellname}")
def get_cellule(cellname: str):
    with get_pg() as conn:
        result = fetchall_dict(conn.execute(
            text("SELECT * FROM cellules WHERE cellname = :cellname"),
            {'cellname': cellname}
        ))
    if not result:
        return {"error": f"Cellule {cellname} introuvable"}
    return result[0]