#!/usr/bin/env bash
# Bouwt world.json, ortho.jpg en de texturen opnieuw op uit open data, en de rijders uit de beschrijving in 13_voertuigen.py.
set -euo pipefail
cd "$(dirname "$0")"
[ -d .venv ] || python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
npm install
python3 1_kaart.py
python3 2_hoogte_foto_bag.py
python3 3_panden_tegels.py
node 4_panden_uitpakken.mjs
python3 5_panden_coordinaten.py
python3 6_route.py
python3 7_wereld.py
python3 8_texturen.py
python3 9_lucht.py
python3 10_materialen.py
python3 11_groen.py
python3 12_licht.py
python3 13_voertuigen.py
