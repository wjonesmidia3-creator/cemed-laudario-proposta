"""Carrega as narrativas (textos de análise) de cada cliente.
Pasta definida por NARR_DIR (padrão: meses/2026-11/narr). Cada arquivo n_*.py define SLUG e N."""
import glob, importlib.util, os
HERE = os.path.dirname(os.path.abspath(__file__))
NARR_DIR = os.environ.get("NARR_DIR") or os.path.join(HERE, "meses", "2026-11", "narr")
NARR = {}
for f in sorted(glob.glob(os.path.join(NARR_DIR, "n_*.py"))):
    spec = importlib.util.spec_from_file_location(os.path.basename(f)[:-3], f)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    NARR[m.SLUG] = m.N
