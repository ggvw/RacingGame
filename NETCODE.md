## Plan en nulmeting
1. game.js gebruikt loop → sim (120 Hz) → phys, lapLogic en render. VE bevat de voertuigen, world.json de baan, voertuigen.js de modellen, magie.js de spreuken. Controleer met node --check per bestand en handmatig via index.html alle zes voertuigen, Race, Tijdrit, Vrij rijden, Magic Kart, pauze en hervatten.
2. build.gradle.kts en src/main/kotlin. Controleer servletconflicten met GET, asset en echo op Tomcat /zuilen.
3. online.js en Lobby.kt. Test gelijktijdige toegang en hostrechten via twee sockets.
4. game.js en Race.kt. Controleer afstand en grid op de bestaande lijn. Risico is afwijkend rijgevoel door terrein, grip en botsingen.
5. Lobby.kt. Controleer deadlines, rolwissels en oude race-ID’s bij reconnect.
6. src/test en README. Meet verkeer en simulatieduur onder belasting en herhaal nulmeting.

Vooraf geschat bij 24 spelers en compacte JSON met afstand langs de baan, offset, snelheid en bevestiging per voertuig circa 70 bytes per voertuig plus 160 bytes per bericht = 1840 bytes. Bij 20 Hz 36,8 kB/s per speler. Met 4 bytes WS, 22 TLS en tweemaal 40 TCP/IPv4 circa 38,92 kB/s of 934 kB/s per lobby exclusief ACK en retries.

## Uitvoering

Tomcat 10.1.42 leverde zowel Ktor HTTP als de Jakarta WebSocket-endpoint in één WAR onder /zuilen/ en /proef/. De servletbibliotheek bevat een generieke ServletUpgrade. Voor de concrete upgrade, sessielimieten en async sends gebruiken we de standaard Jakarta-implementatie van de container. Het eerste rookexperiment gaf HTTP 200 voor game.js, een statusantwoord en ping → pong. De uiteindelijke versie gebruikt getypeerde JSON en binaire wereldberichten.

[Tomcat WebSocket](https://tomcat.apache.org/tomcat-10.1-doc/web-socket-howto.html), [Servlet 6](https://jakarta.ee/specifications/servlet/6.0/), [WebSocket 2.1](https://jakarta.ee/specifications/websocket/2.1/), [Ktor](https://ktor.io/docs/server-engines.html), [coroutines](https://kotlinlang.org/docs/coroutines-basics.html) en [Three.js](https://threejs.org/docs/pages/Quaternion.html) waren de technische referenties.

De [vaste tijdstap](https://gafferongames.com/post/fix_your_timestep/), [netwerkphysics](https://gafferongames.com/post/networked_physics_2004/), [snapshotinterpolatie](https://gafferongames.com/post/snapshot_interpolation/), [compressie](https://gafferongames.com/post/snapshot_compression/) en [statesynchronisatie](https://gafferongames.com/post/state_synchronization/) motiveren de scheiding van simulatie en beeld. Zie ook Gambetta over [autoriteit](https://www.gabrielgambetta.com/client-server-game-architecture.html), [voorspelling](https://www.gabrielgambetta.com/client-side-prediction-server-reconciliation.html), [interpolatie](https://www.gabrielgambetta.com/entity-interpolation.html) en [lag compensation](https://www.gabrielgambetta.com/lag-compensation.html). De Valve-wiki was ontoegankelijk. Omdat aanvallen bewegende projectielen en plassen gebruiken, beslist de actuele serverwereld over contact. Terugspoelen naar een clienttijd zou inmiddels ontweken treffers kunnen herstellen. Lag compensation is niet geïmplementeerd.

### Wereld en besturing

Server.kt verwerkt opdrachten in een begrensd kanaal van 4096 met één eigenaar voor alle lobby’s. System.nanoTime bepaalt de stappen. Per iteratie maximaal vijf inhaalstappen, daarna vervalt achterstand. Een simulatiefout zet alleen de getroffen lobby terug. Een dure lobby kan wel andere lobby’s vertragen. Per verbinding bestaan een asynchrone verzender, een FIFO voor 64 betrouwbare teksten en één vervangbaar wachtend wereldbeeld. Bij overflow sluit de verbinding. Vervanging verhoogt de drukscore met 10, normale verwerking verlaagt die met 1. Vanaf 60 gaat de frequentie naar de helft totdat de score 0 bereikt. Reeds aangeboden bytes blijven in volgorde staan. Zie [MDN WebSockets](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API) en [head-of-line blocking](https://developer.mozilla.org/en-US/docs/Glossary/Head_of_line_blocking).

Gebruik JVM-properties met prefix racing. De standaardwaarden zijn inputHz 30, snapshotHz 20, catchUp 5, idleMillis 15000, sendMillis 3000, cooldownSeconds 60, reserveSeconds 30, connections 256, rooms 64, messageBytes 2048 en queue 64. De serverphysics ligt vast op 60 Hz. Eén tick bevat twee integratiestappen van 1/120 seconde om de originele banden- en veringsformules te behouden. Alleen de standaardfrequenties zijn getest.

Circuit.kt leest het gecomprimeerde world.json inclusief terrein, wegdek en colliders. Posities in meter, snelheid in m/s, Y omhoog en bron-Y wordt negatieve Z. Voorwaarts is (sin yaw, cos yaw) in XZ. Physics.kt gebruikt dezelfde voertuigparameters als phys in game.js. De server kiest grip, aanrijdingen, reset, volgorde van 16 poorten, rondes, finish en alle magische effecten. De client heeft uitsluitend invloed via bediening en toegestane beheeracties. De server projecteert elke stap op de nabije baanlijn en controleert het doorlopen afstandsinterval. Hij interpoleert de passeertijd binnen de tick. Bij exact gelijke tijden gaat de laagste deelnemer-ID voor. Rangschikking in de UI gebruikt die tijden. De online finish gebruikt het voertuigreferentiepunt. De soloversie gebruikt de neus. Rijhulp, reset buiten de baan, contactvormen, drempelraster en enkele decoratieve palen wijken af. Mobiele automatische gasregeling en nevenfuncties zoals bel of sirene zijn online niet volledig gelijk.

De worker verstuurt continue input los van de renderer. Hij stopt na drie seconden zonder verse bediening. De server remt na 15 ticks zonder verse input. De browser gebruikt de laatste bevestiging en herhaalt nog open invoer voor naar schatting twee ticks per commando bij 30 Hz. De exacte toekomstige toepassingstijd is onbekend. Maximaal 30 stappen per render, 60 inputs en 90 voorspelde posities. Kleine afwijkingen dempen exponentieel, harde correcties vanaf 3 meter (localStorage racingCorrectionMeters). Andere voertuigen gebruiken 32 volledige beelden, lineaire interpolatie en de kortste yaw-hoek. Er zijn geen quaternions op de draad. Extrapolatie stopt na 120 ms. De vertraging begint bij 100 ms en volgt jitter, frequentie en RTT tussen 75 en 250 ms met 4 ms dode zone. Bufferbezetting stuurt deze regeling nog niet. De laagste RTT van twaalf pings levert de klokoffset.

### Protocol v2

GET api/status geeft Zuilen v2. WebSocket live gebruikt UTF-8-JSON met discriminator type. Onbekende velden worden afgewezen. Na connect hoort de socket bij één sessie. Alleen de server koppelt het tijdelijke token aan een plaats. Hervatten vervangt de socket en roteert het token. Lokale profiel-ID’s bewijzen niets. Wachtwoorden gebruiken PBKDF2-HMAC-SHA256 met 600000 iteraties en de willekeurige lobby-ID als salt. Geen geheimen opnemen in logs.

| Naar server | Velden en voorwaarden |
|---|---|
| connect / resume | version 2 met respectievelijk profile {name,color} of token, uitsluitend op een nieuwe verbinding |
| profile / list / ping | profile in menu of lobby, list zonder parameters, ping met time in ms |
| create / join | buiten lobby, settings of lobby-ID in lobby, optioneel password. Settings bevat title, capacity 2–24, vehicle, laps 1–10, mode race/time/magic/free, pace rust/sport, wet 0–2 |
| manage | lobby, race (leeg in lobby), action. leave altijd, ready met value in lobby, reset tijdens race, vote met proposal en value alleen voor stemgerechtigden |
| manage als host | settings met settings of start in lobby, restart/propose in race, veto met proposal vóór deadline, kick met target en close |
| input | alleen racer in actuele race met race, seq oplopend uint32, tick niet-negatief, gas en brake 0–1, steer −1–1, drift boolean. Oude nummers genegeerd |
| use | race en oplopende action per racer. Dubbele acties genegeerd |

Serverteksten bevatten type, version, now in monotone ms. connected geeft id, session, token, inputHz en snapshotHz. pong echoot time. list bevat rooms. room geeft de complete instelling, players met rollen en verbinding, host, phase, race, deadline en eventueel vote met id, deadline, yes, no en remaining. Dit bericht vervangt losse lidmaatschaps-, start-, spectator- en rolberichten. left beëindigt deelname. notice meldt o.a. uitslag of hostwissel. error bevat Nederlandse text. Foutcodes en algemene idempotentiesleutels voor beheer ontbreken. Ongeldige stemherhalingen worden geweigerd. Oude race-input wordt genegeerd. De versie dekt impliciet baan en physics, zonder aparte inhoudshash.

LOBBY → COUNTDOWN (4 s) → RACING → FINISHED (8 s) → LOBBY. RESTARTING maakt een nieuwe race-ID en grid. CLOSED wordt verwijderd. Nieuwe deelnemers na het startbesluit kijken mee. De server wacht een vaste periode zonder laadbevestiging. Stemming bij late deelname duurt 15 s. Alleen bij opening verbonden actieve racers tellen. Identieke stemmen worden niet dubbel geteld. De host kan ook als spectator vetoën. Geen stemmen betekent afwijzing. Een geldige stem blijft bij disconnect staan. Bij akkoord gaan alle verbonden deelnemers mee.

### Binair wereldbeeld

Big-endian, gehele getallen zonder teken tenzij aangegeven. Kop 32 bytes met versie, aantal voertuigen, kristallen en projectielen (ieder 1 byte), race-UUID 16, tick 4 en tijd 8. Tick fungeert ook als volgnummer. Per auto 128 bytes in deze volgorde.

* Zes uint32 voor id, ack, applied, respawnTick, ghostUntil en until. Finish in ticks als float64 met −1 voor onbeëindigd. Afstand en laatste rondetijd in ticks als float32.
* Baanindex uint16, gevolgd door zes bytes voor ronde, checkpoint, item, effect, driftticks en airborne.
* Twintig float32 voor x, y, z, yaw, u, v, r, st, vy, pitch, roll, pv, rv, sp, da, wheel, off, near, gas en rem.
* Bij Magic Kart per racer vier uint32 voor shieldUntil, immuneUntil, drawAt en shots. Per kristal uint32 respawntick. Per projectiel 32 bytes met vier uint32 voor ID, eigenaar, begin en einde, drie float32 voor afstand, offset en snelheid en uint32 voor spreuk.

snapshot.js controleert versie, lengte en capaciteit. online.js verwerpt oude ticks en andere races. Alle berichten zijn zelfstandig decodeerbaar. De basis is 3104 bytes bij 24 racers, of 62,08 kB/s per speler. Met één WS-header van 4 bytes, 22 bytes TLS en drie IPv4/TCP-headers van 40 bytes circa 65 kB/s per speler of 1,56 MB/s per lobby exclusief ACK, retries en opties. Magic Kart met 42 kristallen vergt 3656 bytes plus 32 per projectiel. Volledige JSON met standaardvelden haalde eerder 76,83 kB/s bij 24 racers in de eenvoudigere simulatie. De workloads verschillen. Binair heeft voorspelbare grootte. Delta’s, extra quantization, algemene compressie, interest management en pooling zijn niet toegepast wegens de beschikbare bandbreedtemarge en herstelcomplexiteit.

### Uitbreiden

Pas VE in game.js aan, voeg het model en de helmpositie toe en draai node tools/export-race.mjs. Deze opdracht vernieuwt course.json en magic.json uit de bestaande registers. Controleer de diff en draai alle fixtures opnieuw. Een nieuw circuit vereist synchronisatie van world.json, startboog, grid, botsingsobjecten, kaart en selectie op beide kanten. Momenteel is alleen Zuilen geregistreerd. Voeg spreuken toe in magie.js, Magic.kt en de geordende spellijsten van Snapshot.kt en snapshot.js. Nieuwe modi vereisen Settings-validatie, menu, start-, voortgangs- en finishregels en tests. Verhoog bij incompatibele wijzigingen de handshake- en snapshotversie aan beide kanten.

## Meetverslag

Linux, Intel Core i9-12900H, Azul JDK 21.0.12.1 met standaard heap en GC, Tomcat 10.1.42 NIO op loopback, Node 24.24.0, Chrome headless met SwiftShader. Loadclients en server op dezelfde computer. Bij netem staat de hele keten in een geïsoleerde netwerknamespace. De metingen omvatten gameplay-payload, geen downloads of TCP-headers. Alle fasen zijn ontwikkelmetingen. De volledige acceptatie is open.

| Proef | Tijd | Doel | Waarde |
|---|---:|---|---|
| 24 auto’s, LAN | 20,02 s | 60 Hz | 1200 ticks, 59,95 Hz |
| idem | 20,02 s | 20 snapshots/s | 19,98 |
| idem | 20,02 s | ≤100 kB/s per client | 62,12 in, 3,35 uit, totaal 1,49 MB/s serveruitvoer |
| idem | twee vensters van 10 s | P95 <8 ms, P99 <16,67 ms | hoogste vensterwaarden 0,752 en 1,826 ms |
| 24 karts, LAN | 32,04 s | 60/20 Hz | 1923 ticks, 19,98 snapshots/s, 73,39 in en 3,36 kB/s uit per client, 13 activatieverzoeken, maximaal twee gelijktijdige projectielen |
| Twee auto’s met rijhulp | 163,35 s | gezamenlijke finish | 9798 ticks, twee finishes, 19,99 snapshots/s |

Percentielen meten de geserialiseerde wereldstap inclusief snapshotopbouw, exclusief commandowachttijd en netwerk-I/O. De vensters kunnen opstarttijd omvatten. De 30 Hz inputtimer is ingesteld, de werkelijke frequentie is niet afzonderlijk geteld. De 24-spelertests eindigden tijdens de race. Het grid is voor elk voertuig getest met 24 startplaatsen. Met constante slalominvoer bereikten twee bots na 210 s geen finish. De standaardclient rijdt nu met Rustig en gas. Gebruik WEAVE=1 voor de slalomproef.

De browserproef met twee contexten begon met ongeveer 1 m beweging in 22 s onder zware softwarematige rendering. De worker hield daarna bij dezelfde proef het gas vast en haalde in het eerdere vereenvoudigde model 503 en 424 m. De Kotlin-port reed vervolgens ook een volledige ronde in twee lokale Chrome-contexten. Dit bewijst geen visuele soepelheid of internetspel tussen computers. De singleplayertest gebruikte de bestaande __noloop-ingang en 600 ticks per combinatie voor alle zes voertuigen in Race, Tijdrit en Vrij rijden, plus kart in Magic Kart. De automatische fullscreen-aanvraag zonder gebruikersgebaar werd geblokkeerd. Geen handmatige beeldbeoordeling. De gedeelde fixtures vergelijken per voertuig 180 ticks in Sport met een stuurpuls. Grootste horizontale afwijking 0,00002082 m en grootste snelheidsverschil 0,000000373 m/s. Dit zegt niets over langere drifts of contactsituaties.

### Netwerkproeven

Vereist bash, iproute2, unshare met user/net namespaces, curl en voor TLS openssl. Stel JAVA_HOME en CATALINA_HOME in en zet PORT gelijk aan de connector in server.xml (standaard 8080). Gebruik een ongebruikte testinstallatie.

```bash
TLS_PORT=18943 src/test/netem.sh lan good normal fair poor worst
COUNT=24 MODE=magic SECONDS_PER_TEST=32 src/test/netem.sh lan
for delay in 0.5 2 10; do RATE=1mbit OUTAGE=$delay SECONDS_PER_TEST=30 src/test/netem.sh normal; done
```

Per profiel twee racers gedurende circa 12 s via HTTPS/WSS met een tijdelijke eigen CA/certificaat en de lokale testproxy. Verlies wordt op IP-pakketten toegepast. De jitterinstelling geldt per richting. De drop-tellers van tc zijn cumulatief over de reeks.

| RTT-doel ms | jitter ms | verlies | snapshots/s |
|---:|---:|---:|---:|
| 5 | 0 | 0 | 19,97 |
| 30 | 5 | 0 | 20,04 |
| 60 | 15 | 0,5% | 19,97 |
| 120 | 30 | 1% | 19,77 |
| 200 | 50 | 3% | 19,67 |
| 300 | 100 | 5% | 19,92 |

Gemiddelden verbergen vertraging door TCP-hertransmissies. In een eerdere JSON-versie met gedeelde 1 Mbit/s gaf 500 ms uitval 19,98 snapshots/s over 20 s. Bij 2 s uitval zakte dat naar 5,89. Na begrenzen van opgehoopte input werd dit 19,98 over 30 s. Bij 10 s uitval bleef het 15,05 over 30 s. Herhaal op de nieuwste WAR. De 30-minutenproef met 24 deelnemers liep op de eerdere JSON-versie. De tijdelijke logs verdwenen bij sessieonderbreking en er is geen bevestigd eindresultaat.

### Open controles

* Voer de soak-opdracht uit de README uit met logging naar een blijvende map. Controleer heap na GC, queues, reconnects en tickpercentielen. De huidige tests sluiten leaks niet uit.
* De namespace belast alle clients tegelijk. Voor asymmetrie en één trage speler is een tweede netwerkpad nodig. Koppel één client via een aparte veth, begrens beide richtingen afzonderlijk en vergelijk de overige 23 met LAN. Trage lezers en simultaan gebruik van 24 items zijn niet bewezen.
* Gebruik twee computers op aparte netwerken voor een volledige WSS-race. Beoordeel labels, helmen, botsingen, Magic Kart, spectatorcamera en tabwissels met F8. Test bij 30/60/120/144 fps. Alleen de interpolatierekentest varieerde die frequenties.
* Herhaal stemmingen met een spectator-host, verlies tijdens veto, reconnect tijdens effect en oude pakketten na herstart. De unit- en ketentests bestrijken een deel van deze combinaties. Willekeurige spreuken, timing en camerabewegingen zijn niet volledig gereproduceerd.

Aanvullende LAN-proeven van circa 10 s per groep met de binaire WAR leverden 19,96 Hz en 10,86 kB/s bij vier racers, 19,98 Hz en 21,10 kB/s bij acht en 19,98 Hz en 41,56 kB/s bij zestien. Elke groep had een eigen Tomcat-testinstantie in een eigen namespace. De gelijktijdige lobbyproef op één instantie gebruikte 24 karts naast twee racers met een late kijker, stem en reconnect.

Bij eerdere redeploys waarschuwde Tomcat voor kotlinx.coroutines.DefaultExecutor en een ThreadLocal. Na het wekken van de geparkeerde timer bij het afsluiten van de WAR-eigen runtime en wachten op de JVM in het testscript eindigde een nieuwe stoptest zonder die waarschuwingen. Herhaald hot redeployen onder belasting is nog niet gevalideerd. Reproduceer met PORT ingesteld op de connector en SECONDS_PER_TEST=2 src/test/netem.sh lan. Controleer het afgedrukte server.log tot en met destroy. Voor hot redeploy de WAR tijdens de race opnieuw kopiëren en het Tomcat-log en de sessieafhandeling controleren.
