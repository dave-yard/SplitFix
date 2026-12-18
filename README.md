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

## Prüfungen

```bash
npm run build
npm test
```

Weitere Details und der Stand der Portierung: [Angular-Migration](./docs/ANGULAR-MIGRATION.md).
Die übernommenen Anforderungen, Designvorgaben und das ursprüngliche
Architekturdokument liegen unter [React-Referenz](./docs/reference-react/).
