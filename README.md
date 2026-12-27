# RacingGame

**Rondje Zuilen**: een 3D-racegame in de browser over een echt rondje door Utrecht-Zuilen.

Route: Adriaan van Bergenstraat → Pionstraat → Prinses Irenelaan → J.M. de Muinck Keizerlaan → Prins Bernhardlaan → Burgemeester van Tuyllkade → Berlageplein (ruim 2,4 km).

## Spelen

De game bestaat uit losse bestanden zonder bouwstap, maar heeft wel een webserver nodig:

```bash
python3 -m http.server 8000
```

Open daarna http://localhost:8000. Three.js en het lettertype komen van een CDN, dus internet is nodig.

| Actie | Toetsenbord | Telefoon |
| --- | --- | --- |
| Sturen | pijltjes of A/D | links schuiven, of knoppen |
| Gas en rem | pijltjes of W/S | automatisch gas, rem rechts |
| Handrem | spatie | Drift |
| Camera, terug op de weg, pauze | C, R, Esc | knoppen rechtsboven |

Een gamepad werkt ook. In het menu kies je onder meer Rustig of Sport, en een droog, vochtig of nat wegdek.

## Bestanden

- `index.html`: pagina, menu en bediening
- `game.js`: weergave, rijmodel, rivalen en geluid
- `world.json`: de 3D-wereld (gecomprimeerd)
- `ortho.jpg`: luchtfoto, gebruikt voor daken en de verre omgeving
- `fac_*`, `gnd_*`, `leaf.webp`, `bark.jpg`, `sky.jpg`, `env.jpg`: gegenereerde texturen
- `tools/`: scripts die de wereld en texturen opbouwen

## Wereld opnieuw opbouwen

Nodig: Python 3 en Node.js.

```bash
bash tools/bouw.sh
```

Dit haalt de nieuwste data op bij PDOK. Het resultaat kan dus iets afwijken van de versie in deze repository.

## Databronnen

- BGT, BAG en 3D Basisvoorziening: Kadaster, via PDOK
- Hoogte: Actueel Hoogtebestand Nederland (AHN)
- Luchtfoto: Beeldmateriaal Nederland, via PDOK

De bronnen hebben elk hun eigen licentie. Vermeld ze als je dit project verder verspreidt.

Gevels, texturen en auto's zijn zelf gemaakt en geen kopie van bestaande panden of merken.
