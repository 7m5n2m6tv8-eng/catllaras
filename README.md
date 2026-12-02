# Fita · Guia de rutes

**L'app del guia de muntanya professional.** Importes el GPX d'una ruta i Fita en prepara la fitxa tècnica sencera i et porta pel camí, també sense cobertura.

Obrir: https://7m5n2m6tv8-eng.github.io/catllaras/ · Instal·lar: iPhone → Safari → Compartir → «Afegir a la pantalla d'inici» · Android → Chrome → «Instal·lar aplicació».

## Què fa

Li passes un GPX de qualsevol ruta d'Espanya o d'Europa i ho fa tot sol, en **castellà, català, francès, alemany o anglès**:

| | |
|---|---|
| **Importar** | GPX o KML de Wikiloc, TwoNav, Garmin, Komoot… (també des del mòbil). Un fitxer per dia o un amb tots els dies, i plans B i C. |
| **Sistema expert** | Cotes amb el model del terreny si el GPX no en porta, punts de pas automàtics (cims, colls, refugis, fonts, patrimoni, pujades fortes, descansos), horari **MIDE** amb el ritme del grup i les parades, hores límit, punts de decisió, **plans B traçats pels camins reals** (dreceres que tornen al pla A, sortides a carretera, tornada, refugis) amb el desnivell i la pendent del relleu, MIDE estimat, solell i obaga, riscos, llindars, material, telèfons de serveis propers i briefing. |
| **Ara** | Pròxim punt i hora d'arribada, retard, llum, decisió, alertes i **de punt a punt**: de qualsevol punt (o d'on som) a qualsevol altre, distància, desnivell, temps i hora d'arribada, i la taula de tots els punts que queden. |
| **Mapa** | ICGC, IGN, PNOA i OpenTopoMap; **rotació amb dos dits i rumb amunt amb la brúixola** (con de direcció), track per pendent, plans B, cobertura, GPS, descàrrega per anar sense cobertura. |
| **Guia** | Per explicar en ruta: a prop d'on som, per punts, història, llegendes, arqueologia, paleontologia, geologia (mapa geològic real), flora i fauna (espècies observades), natura i paisatge i briefing amb lectura en veu alta. |
| **Meteo** | Mapa del temps d'Espanya i d'Europa estil Windy: vent amb partícules, ratxes, pluja, núvols, temperatura, pressió, isòbares, anticiclons, depressions i fronts estimats, amb línia de temps. I la previsió de la ruta a l'hora de pas per cada punt, meteograma i comparació de 4 models. |
| **112** | Coordenades (decimal, GMS, UTM), SMS, text per dictar, protocol PAS, telèfons i **cobertura mòbil estimada** al llarg de la ruta (antenes reals i línia de visió sobre el relleu), amb els trams sense senyal i el punt amb cobertura més proper. A Catalunya, capa oficial del 112. |
| **Assistent** | Preguntes en llenguatge natural i en qualsevol dels 5 idiomes, també sense connexió. |

## Intel·ligència

1. **Sistema expert de Fita** (sempre, gratis, sense clau): crea la ruta sencera i respon l'assistent. Amb connexió consulta OpenStreetMap, Wikidata, Wikipedia, iNaturalist, Macrostrat, OpenCelliD, el relleu i Open-Meteo; sense connexió treballa amb el que té desat.
2. **IA al mòbil** (opcional, gratis): un model de llenguatge (Qwen3, via WebLLM) que es baixa una vegada (≈1,2 GB) i funciona sense connexió en mòbils amb WebGPU.
3. **IA del navegador** (Chrome), si n'hi ha.
4. **Claude** (opcional): amb clau d'API pròpia, de pagament per ús. No cal per a res.

L'assistent porta de base els criteris de la fitxa del Catllaràs i de l'app d'en Sergi (plans B: 2–4 per dia, només si resolen un problema real, retalls del pla A des de cruïlles clau, cap pla al costat d'un accés, refugis només lluny de tot, dreceres que estalviïn ≥ 30 min i ≥ 20 %, res de pendents > 60 %), més els estàndards MIDE i PAS.

## Fitxers

| Fitxer | Què és |
|---|---|
| `index.html` | Pantalles i disseny |
| `js/app.js` | Interfície: rutes, importació, Ara, Fitxa, Meteo, 112, assistent, impressió, mode prova |
| `js/motor.js` | Anàlisi del track: distàncies, desnivells, pendents, MIDE, horari, límits, punts automàtics, decisions i plans B |
| `js/ia.js` | Assistent (local, dispositiu, Claude) i generador de fitxes |
| `js/osm.js` | OpenStreetMap (Overpass): llocs, camins, espais protegits i serveis |
| `js/expert.js` | Plans B pels camins (Dijkstra + relleu), MIDE estimat, solell i obaga |
| `js/guia.js` | Interpretació: Wikidata, Wikipedia, iNaturalist, Macrostrat, OpenStreetMap |
| `js/cobertura.js` | Antenes OpenCelliD (PMTiles) i línia de visió |
| `js/dem.js` | Model del terreny (Terrarium) |
| `js/temps.js`, `js/costa.js` | Mapa del temps d'Espanya i Europa |
| `js/i18n.js`, `js/i18n-dict.js` | 5 idiomes |
| `js/meteo.js` | Open-Meteo per punts, multimodel i meteograma |
| `js/mapa.js`, `js/perfil.js` | Mapa i perfil en canvas, sense llibreries |
| `js/seguiment.js` | GPS, alarma, gravació i exportació |
| `js/gpx.js`, `js/db.js`, `js/util.js` | GPX/KML, rutes desades al mòbil (IndexedDB) i utilitats |
| `sw.js` | Funcionament sense cobertura (canvieu `VERSIO` en publicar) |
| `gpx/` | Ruta d'exemple (travessa del Catllaràs, 2 dies, plans B i C) |

## Fonts i llicències

Mapes © ICGC (CC BY 4.0), © IGN/PNOA (CC BY 4.0), OpenTopoMap (CC BY-SA) · © OpenStreetMap contributors (ODbL) · Relleu: Terrarium (Mapzen/AWS Open Data) · Antenes: OpenCelliD (CC BY-SA 4.0) · Geologia: Macrostrat (CC BY 4.0) · Wikidata (CC0) · iNaturalist · Costes: Natural Earth · Meteo: Open-Meteo (CC BY 4.0; l'API gratuïta és per a ús no comercial: per vendre l'app cal el pla comercial d'Open-Meteo) · Viquipèdia (CC BY-SA). Els temps i els traçats proposats són estimacions que el guia valida al terreny.
