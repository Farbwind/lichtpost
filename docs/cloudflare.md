# Lichtpost über Cloudflare öffentlich erreichbar machen

Diese Anleitung zeigt, wie du Lichtpost mit einem **Cloudflare Tunnel** ins Internet stellst. Das hat drei Vorteile gegenüber einer klassischen Portfreigabe:

- Du musst im Router **nichts freigeben** und brauchst keine feste IP-Adresse.
- Das HTTPS-Zertifikat gibt es automatisch und kostenlos.
- Dein Heimnetz bleibt von außen unsichtbar. Der Tunnel baut die Verbindung von innen nach außen auf.

Cloudflare ist für diesen Zweck kostenlos.

## Das brauchst du

1. Lichtpost läuft bereits (siehe [Schnellstart](../README.md#schnellstart)).
2. Ein **Cloudflare-Konto** (kostenlos auf cloudflare.com).
3. Eine **eigene Domain**, deren Nameserver bei Cloudflare liegen. Wenn deine Domain noch woanders verwaltet wird, fügst du sie in Cloudflare über „Domain hinzufügen“ hinzu und trägst bei deinem Domainanbieter die beiden Nameserver ein, die Cloudflare anzeigt. Das dauert meist nur einige Minuten, manchmal bis zu einem Tag. E-Mail und Webseite laufen währenddessen weiter, Cloudflare übernimmt alle bestehenden Einträge.

Als Beispiel steht in der Anleitung die Adresse `bilder.beispiel.de`. Nimm deine eigene.

## Weg A: Tunnel zusammen mit Lichtpost starten (empfohlen)

So läuft alles in derselben Compose-Datei. Der Tunnel erreicht Lichtpost direkt im Docker-Netz. Du brauchst keinen offenen Port auf dem Rechner.

### 1. Tunnel in Cloudflare anlegen

1. Melde dich bei Cloudflare an und öffne **Zero Trust** (links in der Seitenleiste). Beim ersten Mal fragt Cloudflare nach einem Teamnamen. Der kostenlose Tarif genügt. Je nach Konto verlangt Cloudflare dafür eine Zahlungsmethode, es entstehen aber keine Kosten.
2. Gehe zu **Netzwerke → Tunnel** und klicke auf **Tunnel erstellen**. Je nach Version der Oberfläche heißt der Menüpunkt englisch *Networks → Tunnels* oder *Networking → Tunnels*.
3. Wähle **Cloudflared** und gib einen Namen ein, zum Beispiel `lichtpost`.
4. Auf der nächsten Seite wählst du **Docker**. Cloudflare zeigt dir einen Befehl, der so beginnt: `docker run cloudflare/cloudflared:latest tunnel --no-autoupdate run --token ...`. **Kopiere nur den langen Token** hinter `--token`. Du brauchst ihn gleich.
5. Klicke auf **Weiter** und trage beim **öffentlichen Hostnamen** ein (englisch *Public Hostname*, in neueren Oberflächen *Published application routes*):
   - **Subdomain:** `bilder`
   - **Domain:** deine Domain, zum Beispiel `beispiel.de`
   - **Pfad:** leer lassen
   - **Diensttyp:** `HTTP`
   - **URL:** `lichtpost:3000`
6. Speichern. Cloudflare legt den passenden DNS-Eintrag selbst an.

Der Token ist wie ein Passwort. Gib ihn nicht weiter und lade ihn nirgends hoch.

### 2. Compose-Datei mit Tunnel

Lege neben deine `.env` eine Datei `compose.tunnel.yaml` mit diesem Inhalt an:

```yaml
services:
  lichtpost:
    image: ghcr.io/farbwind/lichtpost:latest
    container_name: lichtpost
    restart: unless-stopped
    environment:
      ADMIN_PASSWORD: ${ADMIN_PASSWORD:?Bitte ADMIN_PASSWORD in der Datei .env setzen}
      BRAND_NAME: ${BRAND_NAME:-Lichtpost}
      BRAND_URL: ${BRAND_URL:-}
      FOOTER_TEXT: ${FOOTER_TEXT:-}
      ACCENT_COLOR: ${ACCENT_COLOR:-#24406b}
      BASE_URL: ${BASE_URL:-}
      MAX_UPLOAD_MB: ${MAX_UPLOAD_MB:-95}
    volumes:
      - lichtpost-daten:/data

  tunnel:
    image: cloudflare/cloudflared:latest
    container_name: lichtpost-tunnel
    restart: unless-stopped
    command: tunnel --no-autoupdate run
    environment:
      TUNNEL_TOKEN: ${TUNNEL_TOKEN:?Bitte TUNNEL_TOKEN in der Datei .env setzen}
    depends_on:
      - lichtpost

volumes:
  lichtpost-daten:
```

Ergänze in der `.env` zwei Zeilen:

```
TUNNEL_TOKEN=hier-den-langen-token-einfügen
BASE_URL=https://bilder.beispiel.de
MAX_UPLOAD_MB=95
```

`BASE_URL` sorgt dafür, dass der Knopf „Link kopieren“ in der Verwaltung gleich die öffentliche Adresse liefert. `MAX_UPLOAD_MB=95` hat einen Grund, den du unten unter [Gut zu wissen](#gut-zu-wissen) findest.

Hattest du Lichtpost vorher schon mit der normalen `compose.yaml` gestartet, stoppst du diese Variante zuerst mit `docker compose down`. Dein Volume und damit alle Galerien bleiben dabei erhalten, denn beide Dateien nutzen denselben Volume-Namen. Danach startest du die Tunnel-Variante:

```bash
docker compose -f compose.tunnel.yaml up -d
```

### 3. Testen

Öffne `https://bilder.beispiel.de/admin` und melde dich an. Im Cloudflare-Bereich Tunnel muss der Tunnel den Status **Fehlerfrei** zeigen. Beim ersten Start dauert das eine halbe Minute.

## Weg B: Du hast schon einen Tunnel oder einen anderen Rechner im Netz

Läuft `cloudflared` bereits (zum Beispiel auf einem NAS oder Heimserver), brauchst du keinen zweiten Tunnel. Starte Lichtpost mit der normalen `compose.yaml` und ergänze im bestehenden Tunnel unter **Öffentlicher Hostname** einen neuen Eintrag:

- **Subdomain und Domain:** zum Beispiel `bilder.beispiel.de`
- **Diensttyp:** `HTTP`
- **URL:** die Adresse, unter der der Tunnel Lichtpost erreicht, also `IP-des-Rechners:8096`. Läuft `cloudflared` auf demselben Rechner, ist das `localhost:8096`. Läuft es als Container im selben Docker-Netz, genügt `lichtpost:3000`.

## Gut zu wissen

**Upload-Limit.** Cloudflare nimmt im Free- und Pro-Tarif pro Anfrage höchstens 100 MB an. Lichtpost lädt jedes Bild einzeln hoch, ein Bild darf also unter 100 MB bleiben. Setze deshalb `MAX_UPLOAD_MB=95`, dann bekommst du bei einer zu großen Datei eine klare Meldung statt eines Cloudflare-Fehlers. Normale Kamera-JPEGs liegen fast immer weit darunter. Das Limit gilt nur für das Hochladen, ZIP-Downloads sind nicht betroffen.

**Große ZIP-Dateien.** Der Download startet sofort und wird beim Senden zusammengestellt. Auch mehrere Gigabyte laufen deshalb ohne Zeitüberschreitung durch den Tunnel. Weil die Größe vorab nicht feststeht, zeigt der Browser beim Download oft keine Restzeit an. Das ist normal.

**Zwischenspeicher.** Cloudflare legt CSS- und JavaScript-Dateien zwischen. Nach einem Update von Lichtpost hängen deshalb die Dateien einen Versionsparameter an, du musst nichts leeren. Bilder und Galerieseiten sind als privat gekennzeichnet und werden von Cloudflare nicht zwischengespeichert. Passwort-Galerien bleiben also geschützt.

**Suchmaschinen.** Lichtpost sendet in jeder Antwort ein `noindex`. Das reicht, um Galerien aus Google herauszuhalten. Cloudflare kann zusätzlich eine eigene `robots.txt` vor deine Seite hängen (Einstellung „Robots.txt verwalten“ in der Domain). Das ist unkritisch, solange das `noindex` ankommt.

**Verwaltung zusätzlich absichern (optional).** Unter **Zero Trust → Zugriff → Anwendungen** kannst du eine Anwendung für `bilder.beispiel.de/admin` anlegen und festlegen, dass nur deine E-Mail-Adresse hinein darf. Cloudflare schickt dann vor der Lichtpost-Anmeldung einen Code per E-Mail. Die Galerien selbst bleiben für alle mit Link erreichbar, weil die Regel nur den Pfad `/admin` betrifft.

**Falsche Passwörter.** Lichtpost sperrt wiederholte Fehlversuche pro Besucher. Damit die Sperre den richtigen Besucher trifft und nicht alle gemeinsam, liest Lichtpost die echte Adresse aus dem Kopf `CF-Connecting-IP`, den Cloudflare mitschickt. Das klappt ohne Einstellung, solange der Tunnel im selben Docker-Netz oder im Heimnetz sitzt.

## Wenn etwas nicht klappt

| Anzeichen | Ursache und Lösung |
| --- | --- |
| Fehler 502 oder „Bad gateway“ | Der Tunnel erreicht Lichtpost nicht. Prüfe die **URL** im öffentlichen Hostnamen (`lichtpost:3000` bei Weg A) und ob der Container läuft: `docker compose ps` |
| Fehler 1033 | Der Tunnel ist nicht verbunden. Prüfe mit `docker logs lichtpost-tunnel`, ob der Token stimmt |
| Seite lädt nicht, „Server nicht gefunden“ | Der DNS-Eintrag fehlt oder ist noch nicht angekommen. Im Cloudflare-Bereich der Domain unter **DNS** muss ein CNAME `bilder` auf `...cfargotunnel.com` stehen |
| „Anfrage von fremder Seite abgelehnt“ beim Anmelden oder Speichern | Der Host-Header passt nicht zur Adresse im Browser. Im Tunnel darf unter den zusätzlichen Einstellungen des Hostnamens („HTTP-Host-Header“) nichts eingetragen sein. Rufe die Seite außerdem immer über die öffentliche Adresse auf |
| Upload bricht bei großen Dateien ab | Die Datei ist größer als 100 MB. Verkleinere sie oder exportiere sie mit etwas mehr Kompression |
| Link zum Kopieren zeigt `localhost` | `BASE_URL` in der `.env` fehlt. Ergänzen und mit `docker compose up -d` neu starten |
