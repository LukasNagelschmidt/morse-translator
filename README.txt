Morse Translator – Website für GitHub Pages

Dateien:
- index.html: Startseite mit WLAN- und Bluetooth-Verbindung
- .nojekyll: verhindert Jekyll-Verarbeitung

Veröffentlichung:
1. Auf GitHub ein neues Repository erstellen, z. B. morse-translator.
2. Repository öffentlich stellen (GitHub Free benötigt für Pages normalerweise ein öffentliches Repository).
3. Add file -> Upload files wählen und index.html sowie .nojekyll hochladen.
4. Commit changes.
5. Settings -> Pages -> Build and deployment -> Deploy from a branch.
6. Branch main und Ordner /(root) wählen, Save.
7. Nach der Veröffentlichung wird die Website unter https://DEIN-BENUTZERNAME.github.io/morse-translator/ erreichbar.

Hinweis:
GitHub Pages-Websites sind öffentlich. Keine WLAN-Passwörter oder sonstigen Geheimnisse in diese Dateien eintragen.
WLAN-Verbindung: Handy und ESP32 müssen im selben Heimnetz sein. Chrome kann bei HTTPS-Seiten zusätzlich eine Berechtigung für lokale Netzwerkzugriffe verlangen bzw. den Zugriff je nach Browser-Version einschränken.
Bluetooth: Web Bluetooth benötigt eine sichere HTTPS-Seite und einen unterstützten Browser (z. B. Chrome auf Android).
BLE-Service-UUID: 7c2e0001-7d7a-4b2a-9c2a-6b6f4a1a0001
BLE-Characteristic-UUID: 7c2e0002-7d7a-4b2a-9c2a-6b6f4a1a0001
