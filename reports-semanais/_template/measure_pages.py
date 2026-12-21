"""Mostra a altura dos blocos por página (para ajustar textos quando sobra uma página quase vazia)."""
import sys
from pathlib import Path
import build
from jinja2 import Environment, FileSystemLoader
env = Environment(loader=FileSystemLoader(str(Path(__file__).parent)), autoescape=False)
env.filters["markup"] = build.markup
orig = build.paginate
for slug in sys.argv[2:]:
    cap = {}
    def p(blocks):
        r = orig(blocks); cap["pages"] = [[(b["type"], b["h"]) for b in pg] for pg in r]; return r
    build.paginate = p
    build.build_client(Path(sys.argv[1]).resolve(), slug, env)
    print(slug)
    for i, pg in enumerate(cap["pages"]):
        print("  ", i + 2, pg, sum(h for _, h in pg), "/", build.PAGE_CONTENT_H)
