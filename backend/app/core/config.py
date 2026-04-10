import os

# Chemins des fichiers
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))

DATA_DIR = os.path.join(BASE_DIR, "data")
CSV_PATH = os.path.join(DATA_DIR, "Data_1446.csv")
DB_PATH  = os.path.join(DATA_DIR, "reseau_med.db")

# Paramètres serveur
API_HOST = "127.0.0.1"
API_PORT = 8000

# Paramètres radio (modèle propagation 3GPP)
FREQ_BANDS = {
    "LTE800":  800,
    "LTE1800": 1800,
    "LTE2100": 2100,
    "LTE2600": 2600,
    "LTE700":  700,
    "IOT800":  800,
}

# Puissance par défaut (dBm)
DEFAULT_POWER = 40

# Hauteur antenne par défaut (m)
DEFAULT_HEIGHT = 20