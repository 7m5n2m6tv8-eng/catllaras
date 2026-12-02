# Fita · Guia de rutes

**L'app del guia de muntanya professional.** Importes el GPX d'una ruta i Fita en prepara la fitxa tècnica sencera i et porta pel camí, també sense cobertura.

Obrir: https://7m5n2m6tv8-eng.github.io/catllaras/ · Instal·lar: iPhone → Safari → Compartir → «Afegir a la pantalla d'inici» · Android → Chrome → «Instal·lar aplicació».

## Què fa

| | |
|---|---|
| **Importar** | GPX o KML de Wikiloc, TwoNav, Garmin, Komoot… Un fitxer per dia o un amb tots els dies, i també plans B i C. Els waypoints s'enganxen al dia que toca. |
| **Fitxa amb IA** | Un botó: cotes (Copernicus) si el GPX no en porta, llocs d'OpenStreetMap (cims, colls, refugis, fonts, pobles, accessos amb vehicle), punts de pas automàtics, horari **MIDE** amb el ritme del grup i les parades, hores límit, punts de decisió, plans B, meteo, riscos, llindars, material, interpretació (Viquipèdia) i briefing. Amb Claude, a més, la redacció professional. |
| **Ara** | Pròxim punt i hora d'arribada, retard, distància i hora al final, llum que queda, pròxima decisió amb el seu límit, alertes, perfil amb la posició, «Hi som» sense GPS. Mode **Preparació** abans del dia (llista «Abans de sortir», sense falses alarmes) i **Real vs previst** després. |
| **Seguiment** | GPS sobre el track, alarma de fora de ruta (vibració i so), arribades marcades soles, gravació de l'activitat (km, desnivell, temps en moviment, VAM) i exportació en GPX. Pantalla sempre encesa. |
| **Mapa** | ICGC topogràfic, IGN MTN, ortofoto PNOA i OpenTopoMap; track per pendent, punts, decisions, plans B, posició i rumb; perfil sincronitzat; descàrrega per anar sense cobertura (ICGC i IGN). |
| **Meteo** | Previsió a l'hora de pas i a la cota de cada punt, meteograma del dia, comparació de 4 models (ECMWF, ICON, GFS, Météo-France) per saber si és fiable, i enllaços a Windy, Meteoblue, Meteocat i AEMET. |
| **112** | Coordenades WGS84 (decimal i GMS) i UTM, punt més proper, text per dictar, SMS i compartir, protocol PAS, telèfons de la ruta. |
| **Assistent** | Pregunta en llenguatge natural («com anem d'hora?», «què fem si plou?», «P3», «posa la sortida a les 8:30»), amb veu. |

## IA integrada, sense subscripció

1. **Assistent local** (sempre, sense connexió i gratis): respon amb les dades de la ruta, el GPS i la meteo desada, i executa ordres senzilles.
2. **IA del dispositiu** (gratis): fa servir el model que porta el navegador (Prompt API de Chrome) quan hi és.
3. **Claude** (opcional): amb la clau d'API del guia, desada només al mòbil. Es paga per ús al compte d'Anthropic, sense subscripció. Redacta la fitxa i respon preguntes lliures; opcionalment cerca a la web telèfons i normativa.

L'assistent porta de base el que s'ha après de la fitxa del Catllaràs i dels criteris de plans B d'en Sergi (2–4 plans bons per dia, només si resolen un problema real, retalls del pla A des de cruïlles clau, cap pla al costat d'un accés, refugis només lluny de tot, dreceres que estalviïn ≥ 30 min, res de pendents > 60 %), més els estàndards MIDE i PAS.

## Fitxers

| Fitxer | Què és |
|---|---|
| `index.html` | Pantalles i disseny |
| `js/app.js` | Interfície: rutes, importació, Ara, Fitxa, Meteo, 112, assistent, impressió, mode prova |
| `js/motor.js` | Anàlisi del track: distàncies, desnivells, pendents, MIDE, horari, límits, punts automàtics, decisions i plans B |
| `js/ia.js` | Assistent (local, dispositiu, Claude) i generador de fitxes |
| `js/osm.js` | OpenStreetMap (Overpass), Viquipèdia i cotes Copernicus |
| `js/meteo.js` | Open-Meteo per punts, multimodel i meteograma |
| `js/mapa.js`, `js/perfil.js` | Mapa i perfil en canvas, sense llibreries |
| `js/seguiment.js` | GPS, alarma, gravació i exportació |
| `js/gpx.js`, `js/db.js`, `js/util.js` | GPX/KML, rutes desades al mòbil (IndexedDB) i utilitats |
| `sw.js` | Funcionament sense cobertura (canvieu `VERSIO` en publicar) |
| `gpx/` | Ruta d'exemple (travessa del Catllaràs, 2 dies, plans B i C) |
| `antiga/` | La primera app, només per al Catllaràs |

## Fonts i llicències

Mapes © ICGC (CC BY 4.0), © IGN/PNOA (CC BY 4.0), OpenTopoMap (CC BY-SA) · © OpenStreetMap contributors (ODbL) · Meteo i cotes: Open-Meteo (CC BY 4.0; l'API gratuïta és per a ús no comercial: per vendre l'app cal el pla comercial d'Open-Meteo) · Viquipèdia (CC BY-SA). Els temps i els traçats proposats són estimacions que el guia valida al terreny.
