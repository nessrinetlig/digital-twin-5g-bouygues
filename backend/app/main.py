from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.database import init_db
from app.routes import sites, cellules, coverage, optimize

app = FastAPI(
    title="Digital Twin 5G — Bouygues MED",
    description="API de planification et optimisation réseau 5G",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Enregistrement des routes
app.include_router(sites.router)
app.include_router(cellules.router)
app.include_router(coverage.router)
app.include_router(optimize.router)

@app.on_event("startup")
def startup():
    init_db()

@app.get("/")
def root():
    return {
        "message": "Digital Twin 5G API",
        "status":  "running",
        "version": "1.0.0"
    }

@app.get("/health")
def health():
    return {"status": "ok"}