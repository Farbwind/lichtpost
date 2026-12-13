# Lichtpost

Deine Bilder an Kund/innen, Familie und Freunde ausliefern, auf deinem eigenen Server. Du lädst die Fotos in eine Galerie hoch und schickst einen Link. Die anderen sehen eine schöne Bildwand, laden einzelne Bilder oder alles als ZIP herunter und können sogar eine Vorauswahl treffen. Kein Konto, keine Werbung, keine Cloud eines Fremdanbieters: Alles läuft in einem einzigen Docker-Container, die Bilder bleiben bei dir.

*English in short: a self-hosted photo delivery tool in the spirit of Picdrop or Scrapbook. Galleries with a justified grid, lightbox with zoom, picking favourites, star ratings for pre-selection, single downloads and one-click ZIP of the originals. One small Docker container, no database. The interface is in German.*

![Galerie am Computer](docs/galerie.jpg)

## Das kann Lichtpost

**Für die, die Bilder bekommen**

- Bildwand in echtem Seitenverhältnis, Hoch- und Querformate passen sauber zusammen
- Große Ansicht zum Durchblättern mit Pfeiltasten oder Wischen
- Zoom mit Mausrad, Doppelklick oder zwei Fingern, beim Hineinzoomen wird das Original nachgeladen
- Einzelne Bilder im Original herunterladen oder alle Bilder mit einem Klick als ZIP
- Bilder mit einem Kreis auswählen und **nur die Auswahl** als ZIP laden
- Optional Sterne vergeben (1 bis 5), zum Beispiel als Vorauswahl für die Bildbearbeitung
- Funktioniert auf Handy, Tablet und Computer

![Große Ansicht mit Sternen, Zoom und Download](docs/grossansicht.jpg)

**Für dich als Fotograf/in**

- Beliebig viele Galerien, jede mit Titel, Untertitel, Datum, persönlicher Nachricht und Titelbild
- Optional Passwort pro Galerie und Ablaufdatum („Online bis“)
- Download pro Galerie abschaltbar, dann gibt es nur die verkleinerte Ansicht
- Bewertung pro Galerie ein- und ausschaltbar
- Bilder per Drag & Drop hochladen, mehrere gleichzeitig. Jede Datei wird beim Hochladen per Prüfsumme kontrolliert, bei Übertragungsfehlern sendet die Seite automatisch neu
- Nach der Vorauswahl: Sterne in der Verwaltung ansehen, nach „ab 3 Sternen“ filtern, Dateinamen kopieren, Liste als Textdatei laden oder die bewerteten Originale als ZIP holen
- Zähler für ZIP- und Einzeldownloads
- Eigener Name, eigene Akzentfarbe, eigenes Logo und eigenes CSS
- Suchmaschinen bleiben draußen (`noindex` und `robots.txt`)

![Verwaltung mit Bewertungen](docs/verwaltung.jpg)

## Schnellstart

Du brauchst nur Docker. Am einfachsten geht es mit Docker Compose:

```bash
git clone https://github.com/Farbwind/lichtpost.git
cd lichtpost
cp .env.example .env
```

Öffne die Datei `.env` und trage bei `ADMIN_PASSWORD` ein eigenes Passwort ein. Danach:

```bash
docker compose up -d
```

Lichtpost läuft jetzt unter `http://localhost:8096`. Die Verwaltung erreichst du unter `http://localhost:8096/admin`.

Ganz ohne Repository geht es auch mit einem einzigen Befehl (das Passwort vorher ändern):

```bash
docker run -d --name lichtpost --restart unless-stopped -p 8096:3000 -e ADMIN_PASSWORD=bitte-aendern -v lichtpost-daten:/data ghcr.io/farbwind/lichtpost:latest
```

Das Image gibt es für Intel/AMD (amd64) und für ARM (arm64, zum Beispiel Raspberry Pi und Apple Silicon). Ein `docker pull ghcr.io/farbwind/lichtpost:latest` genügt, ein Konto brauchst du dafür nicht.

## Die erste Galerie

1. `/admin` aufrufen und mit dem Passwort aus der `.env` anmelden.
2. Einen Titel eintragen und auf „Galerie anlegen“ klicken.
3. Bilder in das gestrichelte Feld ziehen. Das zuerst hochgeladene Bild wird zum Titelbild, ein anderes wählst du an dessen Kachel in der Verwaltung.
4. Titel, Datum, Nachricht, Passwort und Ablaufdatum in den Einstellungen anpassen und speichern.
5. Oben auf „Link kopieren“ klicken und den Link verschicken.

Soll sich jemand eine Vorauswahl treffen, setze in den Einstellungen das Häkchen bei „Bewertung mit Sternen erlauben“. Die Person vergibt in der großen Ansicht Sterne (oder drückt die Tasten 1 bis 5). Du siehst die Sterne danach in der Verwaltung und kannst die Auswahl als Liste oder ZIP holen. Es gibt eine gemeinsame Bewertung pro Galerie ohne Anmeldung, also am besten einer Person den Link geben.

## Einstellungen

Alles Wichtige steht in der Datei `.env` (oder als Umgebungsvariablen bei `docker run`).

| Variable | Bedeutung | Standard |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Passwort für `/admin`. **Pflicht**, ohne bleibt die Verwaltung gesperrt | |
| `BRAND_NAME` | Name oben links und im Browser-Tab | `Lichtpost` |
| `BRAND_URL` | Ziel beim Klick auf den Namen, auch die Startseite leitet dorthin | leer |
| `FOOTER_TEXT` | Text links im Fuß der Galerie | leer |
| `ACCENT_COLOR` | Akzentfarbe als Hex-Wert | `#24406b` |
| `BASE_URL` | Öffentliche Adresse ohne `/` am Ende, daraus entsteht der Link zum Kopieren | Adresse des Aufrufs |
| `MAX_UPLOAD_MB` | Größte erlaubte Bilddatei | `300` |
| `LICHTPOST_PORT` | Port auf deinem Rechner (nur Compose) | `8096` |
| `SECRET` | Schlüssel für Anmelde-Cookies, wird sonst einmalig erzeugt und im Datenordner gespeichert | automatisch |

Nach einer Änderung an der `.env` startest du mit `docker compose up -d` neu.

### Eigenes Logo und eigenes Aussehen

Im Datenordner (Volume `lichtpost-daten`) gibt es einen Ordner `brand`:

- `brand/logo.svg` (oder `logo.png`, `logo.webp`) ersetzt den Namen oben links durch dein Logo
- `brand/custom.css` wird nach dem Standard-CSS geladen, damit kannst du Farben, Schriften und Abstände überschreiben

Die Dateien kopierst du zum Beispiel so in den Container und startest ihn danach einmal neu:

```bash
docker cp logo.svg lichtpost:/data/brand/logo.svg
docker restart lichtpost
```

## Im Internet erreichbar machen

Damit du Links an Kund/innen schicken kannst, muss Lichtpost aus dem Internet erreichbar sein. Die Anleitung dazu, **kostenlos und ohne Router-Einstellungen über Cloudflare**, steht in **[docs/cloudflare.md](docs/cloudflare.md)**. Dort findest du auch eine fertige Compose-Datei mit Tunnel.

## Aktualisieren

```bash
docker compose pull
docker compose up -d
```

Deine Galerien bleiben dabei erhalten, sie liegen im Volume `lichtpost-daten`.

## Sicherung

Alle Daten liegen im Volume `lichtpost-daten`. Jede Galerie ist ein Ordner mit `gallery.json` (Einstellungen und Bewertungen) und den Unterordnern `original/`, `preview/` und `thumb/`. Eine Datenbank gibt es nicht. Eine Sicherung als Archiv legst du so an:

```bash
docker run --rm -v lichtpost-daten:/data -v "$PWD":/backup alpine tar czf /backup/lichtpost-sicherung.tar.gz -C /data .
```

Zurückspielen:

```bash
docker run --rm -v lichtpost-daten:/data -v "$PWD":/backup alpine tar xzf /backup/lichtpost-sicherung.tar.gz -C /data
```

## Datenschutz und Sicherheit

- Galerie-Links bestehen aus zufälligen Zeichen und sind nirgends verlinkt. Wer den Link nicht kennt, findet die Galerie nicht. Für mehr Schutz setzt du ein Passwort.
- Passwörter werden mit scrypt gespeichert, Anmeldungen mit signierten Cookies geführt. Wiederholte falsche Passwörter werden für eine Weile gesperrt.
- Alle Antworten tragen `X-Robots-Tag: noindex`, die `robots.txt` verbietet das Crawlen. Galerien tauchen also nicht in Suchmaschinen auf.
- Die Anwendung setzt nur die Cookies, die für die Anmeldung nötig sind. Es gibt keine Tracker und keine externen Schriften oder Skripte.
- Die Verwaltung ist durch ein Passwort geschützt. Wer sie zusätzlich absichern will, setzt in Cloudflare eine Zugriffsregel davor (siehe [docs/cloudflare.md](docs/cloudflare.md)).

## Technik

Node.js 22 mit Express, `sharp` für Vorschaubilder (WebP), `archiver` für ZIP-Dateien ohne Zwischenspeicher (der Download startet sofort und wächst beim Senden), keine Datenbank. Das Image ist gut 300 MB groß und läuft als normaler Benutzer ohne Root-Rechte.

Selbst bauen:

```bash
docker compose build
```

Ohne Docker zum Entwickeln (Node 22 oder neuer):

```bash
npm install
ADMIN_PASSWORD=test DATA_DIR=./data npm start
```

## Lizenz

MIT, siehe [LICENSE](LICENSE). Die Schriften Bodoni Moda und Schibsted Grotesk stehen unter der SIL Open Font License und werden aus den `@fontsource`-Paketen ausgeliefert, nicht von einem fremden Server geladen.
