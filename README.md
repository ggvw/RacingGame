# RacingGame · Rondje Zuilen

Rijd in je browser door Utrecht-Zuilen, alleen of met **2 tot 24 deelnemers per online lobby**. De spelwereld en voertuigen staan al in de repository. Voor een normale build hoef je geen geografische gegevens te downloaden.

| Wat wil je doen? | Begin hier |
| --- | --- |
| Alleen spelen of de frontend aanpassen | [Singleplayer starten](#singleplayer-starten) |
| De game op een server zetten | [Bouwen en deployen](#bouwen-en-deployen) |
| Een race organiseren of meedoen | [Online spelen](#online-spelen) |
| Voertuigen, spreuken of de kaart wijzigen | [Spelgegevens genereren](#spelgegevens-genereren) |
| De installatie controleren | [Tests uitvoeren](#tests-uitvoeren) |

Voer de opdrachten uit vanuit de projectroot. De voorbeelden gebruiken Bash. De browser haalt Three.js en het lettertype op via een CDN.

## Singleplayer starten

Start een lokale webserver met Python 3 en open [het spel](http://localhost:8000/).

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Dit serveert alleen de statische bestanden. Voor multiplayer heb je de Tomcat-deployment hieronder nodig. Die biedt ook singleplayer aan.

## Bouwen en deployen

Gebruik **JDK 21** en **Apache Tomcat 10.1** met WebSocket-ondersteuning. De meegeleverde Gradle Wrapper haalt Gradle en de benodigde bibliotheken bij de eerste build op. Op Windows gebruik je `gradlew.bat`.

### 1. Bouw de applicatie

```bash
./gradlew clean build
```

Gradle verwijdert eerdere buildresultaten, compileert de JVM-code, verwerkt de resources, voert de JVM-tests uit en bouwt **`build/libs/zuilen.war`**. Voor alleen het verpakken en de benodigde compilatiestappen volstaat `./gradlew war`. De Node- en browsertests voer je apart uit.

De WAR bevat de frontend, spelwereld, gecompileerde backend en runtimebibliotheken. Deploy alleen de WAR. De losse JAR, Python, Node.js en Gradle heb je op de Tomcat-server niet nodig.

### 2. Installeer de WAR

Pas het installatiepad aan. Bij een afzonderlijke Tomcat-instantie wijst `CATALINA_BASE` naar de map van die instantie.

```bash
export CATALINA_HOME=/opt/tomcat
export CATALINA_BASE="$CATALINA_HOME"
cp build/libs/zuilen.war "$CATALINA_BASE/webapps/"
```

Start Tomcat als deze nog niet draait. De volgende opdracht draait op de voorgrond en toont de serverlog.

```bash
"$CATALINA_HOME/bin/catalina.sh" run
```

Bij de standaardconfiguratie bepaalt de bestandsnaam het contextpad. Kopieer de WAR bijvoorbeeld als `racinggame.war` voor `/racinggame/`. Gebruik in dat geval ook die naam in de controles hieronder.

### 3. Controleer de deployment

Open een tweede terminal. Pas de host, poort en het contextpad zo nodig aan. Behoud de afsluitende slash.

```bash
export GAME_URL=http://localhost:8080/zuilen/
curl -fsS "${GAME_URL}api/status"
curl -fsSI "${GAME_URL}game.js"
```

Verwacht `Zuilen v2` en HTTP 200. Open vervolgens de spel-URL in twee browserprofielen. Maak met het eerste profiel een lobby en join met het tweede. Controleer in de netwerkweergave van de browser of `live` een WebSocket-verbinding opent met HTTP 101.

**Bij een herstart of redeployment vervallen alle lobby’s, races en reconnectreserveringen.** Het spelersprofiel blijft in de lokale browseropslag staan. Plan een update daarom tussen races. Bij automatische deployment volstaat het vervangen van de WAR onder dezelfde naam.

### HTTPS en reverse proxy

Laat bij een TLS-proxy het volledige contextpad en Host en Origin intact. Stuur voor live de HTTP/1.1 Upgrade- en Connection-headers door, zonder buffering, met een leestime-out boven 30 seconden. Zet in CATALINA_OPTS bijvoorbeeld `-Dracing.origin=https://race.example.org` met de externe origin zonder pad of afsluitende slash. De browser kiest dan via HTTPS automatisch WSS. Beperk directe toegang tot de achterliggende connector. De toegangsfilter telt verzoeken per zichtbaar IP-adres. Configureer alleen vertrouwde proxy’s voor het doorgeven van clientadressen. Gebruik geen sessiegegevens in proxylogs.

Zie [NETCODE.md](NETCODE.md) voor protocol, configuratie, meetresultaten, uitbreidingen en resterende beperkingen. Online tijdrit heeft geen opgeslagen persoonlijke schim. Vrij rijden heeft geen automatische finish. De versie is nog niet volledig gevalideerd voor publieke uitrol.

## Online spelen

1. Kies Profiel en geef een naam en helmkleur op. Open Multiplayer en kies Race hosten of Race joinen. Privéraces staan met slot in de lijst.
2. De host kiest maximaal 24 plaatsen, voertuig, rijstijl, wegdek, modus en rondes. Magic Kart gebruikt de kart. De host kan vanaf twee verbonden deelnemers starten. Klaar is informatief. Gewijzigde instellingen wissen alle klaarvinkjes.
3. Na het startbesluit kijken nieuwkomers mee. Wissel van racer via [ en ] of de pijlen in het paneel. Stem als racer met J/N. Een voorstel duurt 15 seconden. Minstens één geldige stem en minstens evenveel voor als tegen betekent herstart, tenzij de host een veto uitspreekt. Na afwijzing geldt 60 seconden wachttijd. Beheer bevat de expliciete herstart en sluitknop.
4. Houd het tabblad open bij verbindingsverlies. De client probeert de bestaande plek automatisch terug te krijgen. Na maximaal 30 seconden vervalt de reservering. De langst aanwezige verbonden racer krijgt voorrang bij hostoverdracht, daarna een kijker. Vertrekken geeft de plaats direct vrij. F8 toont de netwerkmetingen.

De server bepaalt de officiële voertuigposities, botsingen, power-ups, rondes en uitslag. De browser voorspelt de eigen beweging en interpoleert andere voertuigen. Standaard verwerkt de server 60 ticks per seconde, stuurt de client 30 keer per seconde invoer en ontvangt hij 20 wereldbeelden per seconde.

Online kun je de race niet pauzeren. Gebruik in Magic Kart de spatiebalk of de itemknop om een spreuk te gebruiken. De bel, toeter en sirene uit singleplayer zijn online niet volledig beschikbaar.

## Circuit en solobediening

Adriaan van Bergenstraat → Pionstraat → Prinses Irenelaan → J.M. de Muinck Keizerlaan → Prins Bernhardlaan → Burgemeester van Tuyllkade → Berlageplein (ruim 2,4 km). Start en finish liggen precies onder het spandoek in de Adriaan van Bergenstraat. In singleplayer telt een ronde zodra je neus de geblokte lijn raakt, welke kant van een rotonde je onderweg ook neemt. Online gebruikt de server het referentiepunt van het voertuig en controleert hij zestien opeenvolgende passages per ronde.

| Actie | Toetsenbord | Telefoon |
| --- | --- | --- |
| Sturen | pijltjes of A/D | links schuiven, of knoppen |
| Gas en rem | pijltjes of W/S | automatisch gas, rem rechts |
| Handrem, drift, bel, toeter of sirene (per voertuig) | spatie | knop boven de rem |
| Schieten in Magic Kart | spatie, E of Enter | grote ronde knop rechts |
| Driften in Magic Kart | shift | knop Drift |
| Camera, terug op de weg, pauze | C, R, Esc | knoppen rechtsboven |

Een gamepad werkt ook. In het menu kies je je voertuig, Rustig of Sport, en een droog, vochtig of nat wegdek. Er zijn vier spelvormen: Race, Magic Kart, Tijdrit (tegen je eigen schim) en Vrij rijden.

## Magic Kart

In singleplayer race je tegen vijf rivalen op een betoverde avond in Zuilen. Online rijdt iedereen in een kart. Rijd door een zwevend kristal en je krijgt een spreuk. De rivalen doen dat ook, en schieten terug.

| Spreuk | Wat hij doet |
| --- | --- |
| Vonk | zoekt de kart voor je op en laat hem tollen |
| IJspegels | drie schoten rechtuit, wie geraakt wordt bevriest even |
| Stroop | een plas achter je, wie erdoor rijdt plakt vast |
| Schild | vangt de eerstvolgende treffer op, 9 seconden lang |
| Turbo | een speed boost op het moment dat jij kiest |

- Speed boosts: rijd over een lichtgevend vak met pijlen, één wiel erop is genoeg. Er liggen er elf, waarvan twee op de brug in de Prinses Irenelaan, onder de poort. Een boost maakt je ook los uit ijs en stroop, en rivalen vlak voor je gaan opzij.
- Driften: hou een drift even vast, dan krijg je bij het loslaten een extra boost.
- Wie achteraan rijdt krijgt vaker Turbo en Vonk, wie vooraan rijdt vaker Stroop en Schild.

De plekken van kristallen (`RIJEN`) en boosts (`VAKKEN`), de spreuken (`SPR`) en de kansen (`KEUS`) staan bovenin `magie.js`.

## Voertuigen

| Voertuig | Top Rustig / Sport | Bijzonderheden |
| --- | --- | --- |
| Auto | 89 / 134 km/h | elektrische crossover, kan driften |
| Fiets | 34 / 48 km/h | trapt en leunt mee in de bocht, bel |
| Fatbike | 39 / 56 km/h | dikke banden, houdt meer vaart op gras, toeter |
| Quad | 68 / 94 km/h | veel grip naast de weg, kan driften |
| Kart | 61 / 84 km/h | laag en wendbaar, een lange drift geeft een boost |
| Brandweerauto | 68 / 96 km/h | 12,5 ton, breed en traag, zwaailichten en sirene |

In de solorace rijden de drie rivalen in hetzelfde soort voertuig als jij. In Magic Kart zijn het er vijf en rijdt iedereen in een kart. Records en schimmen worden per voertuig bewaard. Alle eigenschappen staan bij elkaar in de tabel `VE` in `game.js`.

## Projectstructuur

- `index.html`: pagina, menu en bediening
- `game.js`: weergave, rijmodel, rivalen en geluid
- `voertuigen.js`: modellen en beweging van fiets, fatbike, quad, kart en brandweerauto
- `magie.js`: Magic Kart, met kristallen, spreuken, speed boosts en effecten
- `voertuigen.json`: rijders, zadels en de kap van quad en kart (gecomprimeerd, wordt pas geladen als je ze kiest)
- `world.json`: de 3D-wereld (gecomprimeerd)
- `ortho.jpg`: luchtfoto, gebruikt voor daken en de verre omgeving
- `gi_a.jpg`, `gi_b.jpg`: vooraf berekend licht (zichtbare hemel, zonschaduw en weerkaatsing per vierkante meter)
- `mat_*`, `fac_*`, `gnd_*`, `leaf.webp`, `gras.webp`, `bark.jpg`, `sky.jpg`, `env.jpg`: gegenereerde texturen
- `tools/`: scripts die de wereld, texturen en rijders opbouwen
- `online.js`, `transport.js`, `prediction.js`, `snapshot.js` en `diagnostics.js` verzorgen het multiplayermenu, de netwerkworker, voorspelling, binaire snapshots en F8-metingen.
- `src/main/kotlin/` bevat de Kotlin-server, lobby’s, simulatie en het protocol. Gradle ondersteunt ook Java-bronnen onder `src/main/java/`.
- `src/main/resources/` bevat de Ktor-configuratie en de gegenereerde registers. `src/main/webapp/WEB-INF/web.xml` koppelt Ktor aan `/api/*`.
- [build.gradle.kts](build.gradle.kts) verpakt de frontend uit de projectroot en de backend in één WAR. Ktor 3.3.3 verzorgt HTTP. Tomcat levert Jakarta Servlet 6.0 en Jakarta WebSocket 2.1.
- `src/test/` bevat JVM-, browser- en netwerktests.

## Spelgegevens genereren

### Voertuigparameters en Magic Kart bijwerken

Na een wijziging in voertuigregister `VE`, de baanlengte of de tabellen `RIJEN`, `VAKKEN` en `KEUS` voer je de export **vóór de Gradle-build** uit met Node.js.

```bash
node tools/export-race.mjs
git diff -- src/main/resources/course.json src/main/resources/magic.json
./gradlew clean build
```

[export-race.mjs](tools/export-race.mjs) leest `game.js`, `world.json` en `magie.js`. Het schrijft de baanlengte en voertuigparameters naar `course.json` en de kristallen, turbovakken en spreukkansen naar `magic.json`. Gradle verpakt de bestaande bestanden zonder de export te starten. Neem gewijzigde registers samen met de bronwijziging op in Git.

### De wereld opnieuw opbouwen

Gebruik dit alleen als je de geografische gegevens, modellen of texturen opnieuw wilt genereren. [bouw.sh](tools/bouw.sh) gebruikt Python 3 met venv en pip, Node.js met npm en een internetverbinding. Het maakt `tools/.venv` aan, installeert de afhankelijkheden en voert de genummerde scripts in volgorde uit.

| Scripts in `tools/` | Wat ze doen |
| --- | --- |
| `1_kaart.py`, `2_hoogte_foto_bag.py` | Halen kaartobjecten, hoogtegegevens, luchtfoto’s en gebouwinformatie op bij PDOK. |
| `3_panden_tegels.py`, `4_panden_uitpakken.mjs`, `5_panden_coordinaten.py` | Downloaden en decoderen 3D-gebouwen en zetten de coördinaten om. Stap 4 gebruikt Node.js. |
| `6_route.py`, `7_wereld.py` | Berekenen het circuit en bouwen de spelwereld met terrein en botsingsgegevens. |
| `8_texturen.py` t/m `11_groen.py` | Genereren texturen, lucht, materialen en begroeiing. |
| `12_licht.py` | Berekent hemellicht, schaduw en weerkaatsingen vooraf. |
| `13_voertuigen.py` | Genereert rijders, zadels en onderdelen van quad en kart voor `voertuigen.json`. |

**Deze stap overschrijft gegenereerde bestanden.** Actuele PDOK-data kan afwijken van de meegeleverde versie. Controleer je lokale wijzigingen voor en na het genereren. Voer daarna ook de multiplayerexport uit.

```bash
git status --short
bash tools/bouw.sh
node tools/export-race.mjs
git diff --stat
./gradlew clean build
```

Voor nieuwe circuits, voertuigtypen, spelmodi en spreuken zijn ook aanpassingen in de spelcode nodig. Zie [Uitbreiden in NETCODE.md](NETCODE.md#uitbreiden).

## Tests uitvoeren

### Lokale tests

Gebruik JDK 21 en Node.js 24. De JVM-tests maken de binaire voorbeeldbestanden voor de JavaScript-controle.

```bash
./gradlew test
node src/test/prediction.mjs
node src/test/fixtures.mjs
```

Het JVM-testrapport staat in `build/reports/tests/test/index.html`.

### Tests tegen Tomcat

Gebruik een aparte testinstantie. Stel `GAME_URL` in zoals bij de deploymentcontrole. De laatste twee argumenten van `load.mjs` zijn het aantal racers en de maximale meetduur in seconden.

```bash
node src/test/access.mjs "$GAME_URL"
node src/test/load.mjs "$GAME_URL" 2 240
MODE=magic node src/test/load.mjs "$GAME_URL" 24 65
LATE=1 node src/test/load.mjs "$GAME_URL" 2 24
MODE=free node src/test/load.mjs "$GAME_URL" 24 1800
```

Voor de optionele Chrome-tests is playwright-core nodig. Het pakket is geen WAR-afhankelijkheid. De tests gebruiken Google Chrome op Linux en de externe CDN-bronnen.

```bash
npm install --no-save --no-package-lock playwright-core@1.55.0
node src/test/single.mjs "$GAME_URL"
node src/test/browser.mjs "$GAME_URL"
```

Zie [de netwerkproeven](NETCODE.md#netwerkproeven) voor Linux-netwerkemulatie met vertraging, pakketverlies, bandbreedtebeperking en tijdelijke uitval.

## Hoe de gevels werken

Vorm, bouwjaar, adressen en huisnummers komen uit open data. Daaruit bepaalt `tools/gevels.py` per pand welke kant de voorgevel is, hoeveel voordeuren er horen en welke gevelindeling past bij straat en bouwjaar. Foto's van Het Utrechts Archief dienden als voorbeeld voor de stijl per straat en voor de herkenbare gebouwen. Ramen, deuren en kleuren per huis zijn dus een goede benadering, geen exacte kopie.

Zonnepanelen worden herkend op de luchtfoto (`tools/zonnepanelen.py`). Straatkolken en putdeksels liggen op hun plek uit de BGT.

## Databronnen

- BGT, BAG en 3D Basisvoorziening: Kadaster, via PDOK
- Voorbeeldfoto's van gevels: Het Utrechts Archief, via Europeana (CC0 en CC BY 4.0). De foto's zelf zitten niet in dit project.
- Hoogte: Actueel Hoogtebestand Nederland (AHN)
- Luchtfoto: Beeldmateriaal Nederland, via PDOK

De bronnen hebben elk hun eigen licentie. Vermeld ze als je dit project verder verspreidt.

Gevels, texturen, voertuigen en spreuken zijn zelf gemaakt en geen kopie van bestaande panden of merken. De brandweerauto heeft bewust een eigen belijning, zonder logo.
