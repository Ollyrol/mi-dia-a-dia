"""Guarda en cotizaciones.json los cierres del último mes de los fondos de fondos.json (precios públicos)."""
import datetime as dt
import json
import pathlib
import sys
import urllib.request

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "cotizaciones.json"


def cierres(simbolo):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/{simbolo}?range=1mo&interval=1d"
    peticion = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(peticion, timeout=30) as r:
        datos = json.load(r)["chart"]["result"][0]
    hoy = dt.datetime.now(dt.timezone.utc).date().isoformat()
    precios = {}
    for t, c in zip(datos["timestamp"], datos["indicators"]["quote"][0]["close"]):
        dia = dt.datetime.fromtimestamp(t + 7200, dt.timezone.utc).date().isoformat()
        if c and 0 < c < 100000 and dia < hoy:
            precios[dia] = round(c, 3)
    return precios


def main():
    todo = json.loads(SALIDA.read_text()) if SALIDA.exists() else {}
    fallos = 0
    limite = (dt.date.today() - dt.timedelta(days=400)).isoformat()
    for isin, fondo in json.loads((RAIZ / "fondos.json").read_text(encoding="utf-8")).items():
        try:
            nuevos = cierres(fondo["simbolo"])
        except Exception as e:
            print(f"{isin}: {e}", file=sys.stderr)
            nuevos = {}
        if not nuevos:
            fallos += 1
            continue
        serie = {**todo.get(isin, {}).get("p", {}), **nuevos}
        todo[isin] = {"p": {d: serie[d] for d in sorted(serie) if d >= limite}}
    SALIDA.write_text(json.dumps(todo, separators=(",", ":")) + "\n")
    print(f"{len(todo)} fondos guardados, {fallos} con error")
    return 1 if fallos and not todo else 0


if __name__ == "__main__":
    sys.exit(main())
