# Angular-Portierung

## Backend-Kompatibilität

- `supabase/` enthält weiterhin dieselben Tabellen-/Schema-Definitionen,
  Migrationen, SQL-Funktionen und Edge Functions der React-Quelle.
- Die vorhandenen Services und Domain-Utilities wurden nach `src/services/`,
  `src/lib/` und `src/types/` übernommen. RPC- und Edge-Function-Aufrufe werden
  durch die Angular-Oberfläche weiterverwendet; es wurde kein Datenbankschema
  für den Port geändert.
- Die Angular-App lädt URL und Publishable Key aus
  `public/supabase-config.json`. Diese Datei ist lokal und git-ignoriert; keine
  Service-Role- oder Secret-Keys eintragen.

## Angular-Routen und übertragene Abläufe

- `/auth`, `/recovery`: Anmeldung, Registrierung, Magic Link und
  Passwort-Wiederherstellung.
- `/`: Gruppenübersicht, Erstellen und nutzerspezifisches Sortieren per
  Drag-and-drop oder Pfeiltasten am Sortiergriff.
- `/groups/:groupId/admin`: Gruppenname, Mitglieder/Rollen, Rechte,
  Kontakt hinzufügen und Archivieren.
- `/groups/:groupId`: Listen, Statuswechsel, Wiederholungslisten und Filter
  bezahlter Listen.
- `/groups/:groupId/lists/:listId`: Positionen, Bearbeiten/Löschen, Beleg-Upload
  (Bild/PDF), Wiederholungsverarbeitung, manuelle Betragseingabe und
  Erstattungsbestätigung. Positionsbearbeitung und Übertragung laufen im
  zentrierten Dialog; mobil nutzt dieser den ganzen Bildschirm. Der Datum-/Uhrzeit-Picker
  ist eine eigene Kalender-/Uhr-Komponente. Bei gleichmäßiger Verteilung kann
  der Gesamtbetrag einer einzelnen Person zugeordnet werden. Bons/Überpositionen
  zeigen ihre Unterpositionen aufklappbar; Einzelpositionen können in Bons
  umgewandelt und Positionen
  in andere offene Listen derselben Gruppe übertragen werden. Der Restbetrag
  eines Bons ist bereits im geschlossenen Zustand sichtbar. Die Suche markiert
  Treffer, die Gesamtsumme umfasst unabhängig davon die gesamte Liste.
  Der Löschmodus blendet die Löschaktionen ein; für Belege stehen Kamera und
  Dateiauswahl sowie bei offenem Verarbeitungsstatus ein erneuter Upload bereit.
- `/contacts`: private Kontakte.

Das Farbschema kann in der Kopfzeile zwischen Teal, DVAG und Zelda gewechselt werden.
Die Auswahl wird lokal im Browser gespeichert; Teal ist die Voreinstellung.

Die UI verwendet weiterhin die bestehenden Supabase-RPCs, Storage-Bucket-
Operationen und Edge Functions für Authentifizierung, Gruppen, Listen,
Aufteilungen, Zahlungen und Belege. Serverseitige RLS- und Berechtigungsregeln
bleiben maßgeblich.

## Noch nicht vollständig portierte UI-Funktionen

Die React-Quelle enthält weitere Oberflächenabläufe, die noch nicht in Angular
nachgebildet sind: Bon-Vorschau mit ausdrücklicher KI-Vorschlagsbestätigung,
Überträge in neu anzulegende Listen, PDF-Export, ein vollständiger Editor für
prozentuale/feste Aufteilungen sowie die Annahme alter Einladungslinks. Die
zugehörigen Services, Typen und Supabase-/Edge-Function-Dateien bleiben
erhalten.
