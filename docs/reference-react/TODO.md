# Umsetzungsstand und offene Aufgaben

Stand: 1. Dezember 2026

Grundlage: [Anwendungs-Regelwerk](./APP_REQUIREMENT.md),
[Architektur](./ARCHITEKTUR.md), [Design](./DESIGN.md),
[README](./README.md) und [CLAUDE.md](./CLAUDE.md).

## Einordnung

- `[x]` bedeutet: Der beschriebene **Teilumfang** ist im Repository erkennbar;
  dies ist keine Bestätigung der gesamten Anforderung einschließlich Backend.
- `[ ]` bedeutet: offen, teilweise umgesetzt oder noch zu überprüfen.
- Die Prüfung umfasst Quellcode, Dokumente, automatisierte Prüfungen und einen
  begrenzten Browser-Smoke-Test. Ein verbundenes Supabase-Projekt sowie ein
  vollständiger manueller Browser- und Accessibility-Test standen nicht zur
  Verfügung.
- „Nice to Have“ ist ausdrücklich kein MVP-Blocker; die übrigen Punkte aus
  FR-1 bis FR-5 gehören laut Anwendungs-Regelwerk zum MVP.

## Bereits erkennbar umgesetzt

### Anmeldung und Gruppen

- [x] Registrierung mit Pflicht-Anzeigenamen, E-Mail/Passwort, Magic Link und
      Passwort-Recovery sind im Frontend und Auth-Service vorhanden.
      ([AuthScreen](./src/components/AuthScreen.tsx),
      [Auth-Service](./src/services/authService.ts),
      [Passwort-Recovery](./src/pages/PasswordRecovery/PasswordRecovery.tsx))
- [x] Gruppenübersicht, Gruppenerstellung, persönliche Sortierung per Drag-and-drop
      einschließlich Tastaturbedienung sowie Speichern über eine RPC sind vorhanden.
      ([Gruppenübersicht](./src/pages/GroupOverview/GroupOverview.tsx),
      [Gruppen-Service](./src/services/groupService.ts))
- [x] Hauptnavigation mit „Gruppen“ und unabhängig erreichbarer Freundesliste,
      Kontaktverwaltung sowie Mitgliederverwaltung mit Kontaktvorschlägen sind
      im Frontend vorhanden.
      ([App](./src/App.tsx), [Kontakte](./src/pages/PersonalContacts/PersonalContacts.tsx),
      [Gruppenverwaltung](./src/pages/GroupAdmin/GroupAdmin.tsx))
- [x] Anbindung für Hinzufügen von Mitgliedern, Verknüpfen ausstehender Mitglieder
      und Annahme bestehender Einladungen ist vorhanden.
      ([Gruppen-Service](./src/services/groupService.ts),
      [Einladung](./src/pages/GroupInvitation/GroupInvitation.tsx))
- [x] UI für Gruppenarchivierung, getrennte Mitgliederrechte und
      Gruppenstandard-Verteilung ist vorhanden.
      ([Gruppenverwaltung](./src/pages/GroupAdmin/GroupAdmin.tsx))

### Listen, Positionen und Abrechnung

- [x] Listen werden standardmäßig mit Filter `open` geladen; erledigte Listen
      können eingeblendet werden. Erstellung und Statusaktionen sind an Services
      und RPCs angebunden.
      ([Listen-Service](./src/services/listService.ts),
      [Listenansicht](./src/pages/ExpenseLists/ExpenseLists.tsx))
- [x] Manuelles Anlegen, Bearbeiten und bestätigtes Löschen von Positionen,
      Zahlerauswahl, Cent-Eingabe und UI-Berechtigungsprüfungen sind vorhanden.
      ([Listendetail](./src/pages/ExpenseListDetail/ExpenseListDetail.tsx),
      [Betragslogik](./src/lib/money.ts),
      [Positions-Service](./src/services/itemService.ts))
- [x] Bons und Unterpositionen können manuell erfasst und hierarchisch
      angezeigt werden. Die Listensumme zählt die oberste Ebene; der Bon-Rest wird
      separat verrechnet und eine Überschreitung blockiert die Detail-Abrechnung.
      ([Hierarchie](./src/lib/itemHierarchy.ts),
      [Listendetail](./src/pages/ExpenseListDetail/ExpenseListDetail.tsx))
- [x] Gleichmäßige, vollständige, prozentuale und feste Aufteilungen sowie
      Parent- und Gruppenstandard sind in der Berechnungslogik enthalten;
      Rundung und Validierung sind durch Unit-Tests abgedeckt.
      ([Aufteilungslogik](./src/lib/expenseSplit.ts),
      [Tests](./src/lib/expenseSplit.test.ts))
- [x] Nettosalden und Erstattungsvorschläge werden berechnet und im
      ausklappbaren Abrechnungsbereich angezeigt.
      ([Abrechnung](./src/lib/settlement.ts),
      [Tests](./src/lib/settlement.test.ts),
      [Listendetail](./src/pages/ExpenseListDetail/ExpenseListDetail.tsx))
- [x] Eine Textsuche durchsucht auch Beträge und Unterpositionen und behält bei
      Unterpositions-Treffern den Parent in der Ergebnisliste.
      ([Listendetail](./src/pages/ExpenseListDetail/ExpenseListDetail.tsx))

### Technische Grundlage

- [x] React, TypeScript, Vite, Tailwind, zentraler Supabase-Client, fachliche
      Services und Contexts sind vorhanden.
      ([Paketdefinition](./package.json), [App](./src/App.tsx),
      [Supabase-Client](./src/lib/supabase.ts))
- [x] Geist Variable und gemeinsame UI-Bausteine für Button, Input, Checkbox
      und Toast sind eingebunden.
      ([Styles](./src/index.css), [UI-Komponenten](./src/components/ui/))
- [x] `npm test` bestanden (23 Dateien, 265 Tests), `npm run lint` ohne Fehler
      und `npm run build` erfolgreich. Der größte JavaScript-Chunk ist
      340,83 kB; es gibt keine Chunk-Warnung über 500 kB.

### Listen und Automatisierung

- [x] Listentyp und Konfiguration für einmalige und wiederkehrende Listen sind
      im Listenmodell und in Erstellung/Umwandlung enthalten. (FR-2.3;
      [Typen](./src/types/group.ts), [Listen-Service](./src/services/listService.ts))
- [x] Automatische Periodenerzeugung für monatliche, quartalsweise und jährliche
      Intervalle einschließlich Monatsende/Schaltjahr implementieren; Positionen,
      Beträge und Verteilungen aus der Vorperiode übernehmen und anpassbar halten.
      (FR-5.2)
- [x] Manuellen und automatischen Abschluss für wiederkehrende Listen
      konfigurieren; bei automatischem Abschluss Salden und Vorschläge berechnen,
      ohne Zahlungen vorzeitig als bezahlt zu markieren. (FR-5.3)
- [x] Erstellungs-, Abschluss- und Bezahlzeitpunkt sowie handelnde Nutzer sind
      im Listenmodell und den Datenbankabläufen abgebildet. (MVP-Umfang;
      [Typen](./src/types/group.ts), [Datenbankinformationen](./supabase/DatabaseInformations.md))

### Abschluss und Zahlungen

- [x] Erstattungsvorschläge beim Kassenabschluss dauerhaft speichern und für
      jedes Gruppenmitglied anzeigen; einzelnen Zahlungen einen eigenen Status
      geben. Die Vorschläge werden beim Abschluss atomar gespeichert und in der
      Listenabrechnung mit ihrem Zahlungsstatus angezeigt. (FR-5.1/5.4;
      [Listenansicht](./src/pages/ExpenseLists/ExpenseLists.tsx),
      [Listen-Service](./src/services/listService.ts))
- [x] Zahlungsbestätigung auf Empfänger oder Gruppen-Admin begrenzen und die
      Liste erst nach Bestätigung aller Vorschläge bzw. bei null Vorschlägen sofort
      nach Abschluss automatisch auf `isPaid` setzen. Der direkte Listen-Status-
      Button ist dafür entfallen. (FR-5.4)

- [x] Abschluss über Listenübersicht und Listendetail gegen ungültige
      Abrechnungsdaten absichern; die Abrechnungs-RPC prüft die Werte zusätzlich
      serverseitig. (FR-3.4.1/FR-5.1;
      [Listenansicht](./src/pages/ExpenseLists/ExpenseLists.tsx),
      [Datenbankinformationen](./supabase/DatabaseInformations.md))

## Architektur, Design und Dokumentation

- [x] Auswahlfelder einschließlich Optionslisten, Radio-Gruppe, Dialoge,
      Bestätigungen, Menü, Popover und Kontaktvorschläge auf gemeinsame
      shadcn-/Base-UI-Bausteine umgestellt; Fachseiten verwenden für Buttons
      und Eingabefelder die gemeinsamen Komponenten.
      ([UI-Komponenten](./src/components/ui/),
      [Gruppenverwaltung](./src/pages/GroupAdmin/GroupAdmin.tsx),
      [Listendetail](./src/pages/ExpenseListDetail/ExpenseListDetail.tsx))
- [x] Türkisfarbene Markenpalette mit dem Design-Regelwerk abgleichen:
      `--brand-primary` ist `#0f766e`, der Hintergrund `#f5f6f2` und Karten
      sind weiß.
      ([Styles](./src/index.css), [Design](./DESIGN.md))
- [x] Begrenzter Browser-Smoke-Test bei 375 × 667: Login und Registrierung
      ohne horizontales Überlaufen, vertikales Scrollen möglich; Primärbutton-
      Kontrast im dunklen Theme 5,47:1. Dialogfokus beim Öffnen und Rückkehr zum
      Auslöser nach Escape sind automatisiert geprüft.
- [ ] Vollständige manuelle Responsive- und Accessibility-Abnahme aller
      geschützten Ansichten, Zustände und Themes. Ohne verbundenes Supabase-
      Projekt konnten diese Flows im Browser nicht geprüft werden. (NFR-3.1,
      Design)
- [x] Fehler beim Laden von Aufteilungsregeln sichtbar machen, ohne die
      Positionsliste zu blockieren.
      ([Listendetail](./src/pages/ExpenseListDetail/ExpenseListDetail.tsx))
- [x] Fehler der Berechtigungsabfrage in der Listenansicht werden sichtbar
      angezeigt; bei einem Fehler bleibt der Abschluss gesperrt.
      ([Listenansicht](./src/pages/ExpenseLists/ExpenseLists.tsx))
- [x] Architektur-Dokumentation an die tatsächlichen Kostenteiler-Routen und
      Provider angepasst; veraltete Routing-Annahmen entfernt.
      ([Architektur](./ARCHITEKTUR.md), [App](./src/App.tsx))
- [x] Passwort-Recovery verwendet denselben Redirect-Helper wie die anderen
      Auth-Flows und berücksichtigt den GitHub-Pages-Basispfad.
      ([Auth-Service](./src/services/authService.ts))
- [x] Lint-Fehler behoben und Build-Chunks aufgeteilt; keine Chunk-Warnung über
      500 kB mehr.
- [x] UI- und Integrationstests für Gruppenverwaltung, Kontakte, Einladungen,
      Rechte, Fehlerfälle und Fokusverhalten ergänzt.

## Nice to Have

- [x] Benutzeroberfläche zum Übertragen von Positionen in eine andere offene
      Liste derselben Gruppe einschließlich Admin-Erstellung einer Einmalliste,
      Anzeige und Sperre der verknüpften Gegenpositionen über die Datenbank-RPC.
- [x] Frontend-Anbindung für Bon-Upload, Verarbeitung, Abweichungswarnung und
      Bild-/PDF-Vorschau ist vorhanden; Backend und produktiver Ablauf sind damit
      noch nicht nachgewiesen.
      ([Positions-Service](./src/services/itemService.ts),
      [Belegvorschau](./src/pages/ExpenseListDetail/ReceiptPreview.tsx))
- [x] Dateitypen zwischen Auswahl und Upload abstimmen: Beide akzeptieren
      PNG, JPEG und WebP; PDF wird nicht zum Upload angeboten.
      ([Listendetail](./src/pages/ExpenseListDetail/ExpenseListDetail.tsx),
      [Positions-Service](./src/services/itemService.ts))
- [x] Ladefehler der Belegvorschau von „keine Datei vorhanden“ unterscheiden:
      Ladefehler werden angezeigt; fehlende Dateien (404) gelten als nicht
      vorhanden. ([Positions-Service](./src/services/itemService.ts),
      [Belegvorschau](./src/pages/ExpenseListDetail/ReceiptPreview.tsx))
- [x] Verständliche Meldungen für bekannte Datenbankfehler, die das Entfernen
      eines Mitglieds wegen bestehender Positionen verhindern, ergänzt und
      getestet. ([Fehlermeldungen](./src/lib/errorMessage.ts),
      [Gruppenverwaltungstests](./src/pages/GroupAdmin/GroupAdmin.test.tsx))
- [x] Weitere bekannte Fehler aus Listen-, Positions-, Abrechnungs- und
      Belegabläufen auf deutsche Meldungen abgebildet und getestet.
      Unbekannte Backend-Fehler bleiben zur Diagnose unverändert sichtbar.
      ([Fehlermeldungen](./src/lib/errorMessage.ts))
