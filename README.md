# SplitFix / Kostenteiler (Angular)

## Lokal starten

1. Abhängigkeiten installieren:

   ```bash
   npm install
   ```

2. `public/supabase-config.example.json` nach
   `public/supabase-config.json` kopieren und Projekt-URL sowie
   Publishable Key eintragen. Die echte Konfigurationsdatei ist
   git-ignoriert. Verwende niemals einen `service_role`- oder Secret-Key im
   Frontend.

3. Entwicklungsserver starten:

   ```bash
   npm start
   ```

Beim Öffnen einer Gruppe werden fällige monatliche Listenperioden nachgeholt.
Dabei bestimmt der Periodenmonat im Listennamen die nächste Fälligkeit, auch
wenn eine frühere Liste verspätet erstellt wurde.

## GitHub Pages

Der Workflow [deploy-pages.yml](./.github/workflows/deploy-pages.yml) erstellt
bei einem Push auf `main` die Anwendung und veröffentlicht sie unter
<https://dave-yard.github.io/SplitFix/>. Der Workflow kann auch unter
**Actions → Deploy to GitHub Pages → Run workflow** manuell gestartet werden.

Einmalige Einrichtung:

1. Im GitHub-Repository unter **Settings → Pages → Build and deployment**
   als Source **GitHub Actions** auswählen.
2. Unter **Settings → Secrets and variables → Actions** anlegen:
   - Unter **Variables** die Repository-Variable `SUPABASE_URL` mit der
     Projekt-URL aus Supabase.
   - Unter **Secrets** das Repository-Secret `SUPABASE_PUBLISHABLE_KEY` mit
     dem Publishable Key oder dem älteren `anon`-Key aus Supabase. Alternativ
     kann der Schlüssel unter demselben Namen als Variable hinterlegt werden;
     falls beides existiert, wird das Secret verwendet.
3. In Supabase unter **Authentication → URL Configuration** die Site URL auf
   `https://dave-yard.github.io/SplitFix/` setzen und diese Adresse zu den
   Redirect URLs hinzufügen. Die bisherige localhost-Adresse für die lokale
   Entwicklung ebenfalls in den Redirect URLs belassen.
4. Die Änderungen nach `main` pushen und unter **Actions** das Deployment
   überprüfen. Anschließend Anmeldung, E-Mail-Links und direkte Links zu
   Unterseiten einschließlich Neuladen testen.

Der Workflow schreibt diese Werte in die veröffentlichte
`supabase-config.json`; sie sind für alle Besucher sichtbar. Niemals einen
Secret- oder `service_role`-Key verwenden. Der Schutz der Daten muss über die
Supabase-Berechtigungen und Row Level Security erfolgen.

Für direkte Links dient eine Kopie der Anwendung als GitHub-Pages-404-Seite.
Angular kann so die ursprüngliche Route anzeigen, auch wenn GitHub Pages bei
diesem ersten Aufruf weiterhin HTTP 404 zurückgibt. Dies ist kein vollständiger
Server-Rewrite; Dienste, die einen erfolgreichen HTTP-Status erwarten, können
die URL deshalb trotzdem als Fehler behandeln.

GitHub Pages ist öffentlich erreichbar. Ob Pages für ein privates Repository
verfügbar ist, hängt vom GitHub-Tarif ab.

## Prüfungen

```bash
npm run build
npm test
```

Weitere Details und der Stand der Portierung: [Angular-Migration](./docs/ANGULAR-MIGRATION.md).
Die übernommenen Anforderungen, Designvorgaben und das ursprüngliche
Architekturdokument liegen unter [React-Referenz](./docs/reference-react/).
