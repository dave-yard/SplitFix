# SPlitFix / Kostenteiler Applikation – Anwendungs-Regelwerk & Spezifikation

**Autor:** David Weber  
**Rechteinhaber:**  
**Version:** 1.0  
**Stand:** 23. Oktober 2026

---

## 1. Vision & Problemstellung (Ideenphase)

### 1.1 Problemstellung

1. **Unübersichtlichkeit:** Die Abrechnung von gemeinsamen Ausgaben, Einkäufen und Bons in WGs, Urlauben oder Freundesgruppen erfolgt oft über unübersichtliche Notizen oder Chat-Verläufe, wodurch man schnell den Überblick darüber verliert, wer welche Beträge bereits ausgelegt hat und welche Kosten noch offen sind.
2. **Komplexe Aufteilung / Virtuelle Nutzer:** Unterschiedliche Aufteilungsmodelle (z. B. ungleiche Prozentanteile, feste Beträge oder die Einbindung von Personen ohne eigenen App-Account) lassen sich mit Standardmitteln nur sehr kompliziert und fehleranfällig abbilden.
3. **Manueller Aufwand bei Fixkosten:** Wiederkehrende Fixkosten (wie Miete und Nebenkosten) müssen jeden Monat manuell neu angelegt und berechnet werden, was zeitaufwändig ist und im Alltag leicht zu Fehlern oder Vergesslichkeit führt.

### 1.2 Lösungsansatz

1. **Zentrales Listen- & Bon-System:** Eine Applikation für Gruppen, die offene und erledigte Ausgaben übersichtlich filtert und per Kassensturz exakt berechnet, wer wem wie viel erstatten muss.
2. **Flexible Aufteilung & sichere Einladungen:** Feingranulare Zuordnung pro Position (Gleichmäßig, Prozentual, Fester Betrag) sowie Einladungen für Personen ohne App-Konto mit bestätigter Verknüpfung nach Registrierung.
3. **Automatisierung:** Automatisierte Generierung von wiederkehrenden Listen in einstellbaren Intervallen mit optionalem automatischen oder manuellen Abschluss.

---

## 2. Funktionale Anforderungen (Functional Requirements)

### 2.1 Benutzer-, Gruppen- und Einladungsmanagement

- **FR-1.1 (Gruppen erstellen):** Registrierte Benutzer können neue Gruppen erstellen. Der Ersteller wird automatisch als Administrator der Gruppe definiert.
- **FR-1.1.1 (Registrierung):** Bei der Registrierung mit E-Mail-Adresse und Passwort ist ein Anzeigename mit 1 bis 80 Zeichen erforderlich.
- **FR-1.2 (Gruppenübersicht):** Benutzer können eine Übersicht aller Gruppen einsehen, denen sie fest zugeordnet sind.
- **FR-1.2.1 (Gruppen sortieren):** Benutzer können die Reihenfolge ihrer Gruppenübersicht per Drag-and-drop anpassen. Die Sortierung ist pro Benutzer gespeichert und beeinflusst nicht die Ansicht anderer Gruppenmitglieder.
- **FR-1.2.2 (Persönliche Freundesliste):** Benutzer können Kontakte mit Namen und E-Mail-Adresse in einer privaten, gruppenübergreifend verfügbaren Freundesliste speichern. Beim Hinzufügen eines Gruppenmitglieds werden passende eigene Kontakte vorgeschlagen. Neue Kontakte werden zuerst in der privaten Freundesliste angelegt; nur die für die Gruppe nötigen Kontaktangaben werden als Gruppenmitglied gespeichert. Die Freundesliste bleibt privat.
- **FR-1.2.3 (Hauptnavigation):** Ein Klick auf den Markennamen „Kostenteiler“ öffnet ein Menü. Der erste Menüpunkt ist „Gruppen“ mit Home-Symbol und führt zur Gruppenübersicht. Ein weiterer Menüpunkt öffnet die private Freundesliste unabhängig davon, ob der Benutzer einer Gruppe angehört oder Gruppen-Admin ist.
- **FR-1.3 (Gruppenmitglieder hinzufügen):** Gruppen-Admins können Personen aus ihrer privaten Freundesliste direkt als Gruppenmitglied hinzufügen. Wird eine neue E-Mail-Adresse eingegeben, wird dafür zunächst ein Kontakt in der privaten Freundesliste angelegt. Bis zur Registrierung mit bestätigter, übereinstimmender E-Mail-Adresse bleibt das Gruppenmitglied ausstehend. Es wird kein Einladungslink erzeugt und keine E-Mail versendet; die App-Adresse kann separat kopiert und selbst geteilt werden. Bei der Registrierung wird das bestehende Gruppenmitglied anhand der bestätigten E-Mail-Adresse mit dem Konto verknüpft.
- **FR-1.4.1 (Bestehende Einladungslinks):** Bereits erzeugte Einladungslinks bleiben einmalig, laufen nach 14 Tagen ab und können nur mit dem registrierten und bestätigten Konto der eingeladenen E-Mail-Adresse angenommen werden. Für neu hinzugefügte Gruppenmitglieder werden keine Einladungslinks mehr erstellt.
- **FR-1.4.2 (Konto verknüpfen):** Ein ausstehendes Gruppenmitglied wird nach bestätigter Registrierung automatisch mit dem Konto derselben E-Mail-Adresse verknüpft. Die Gruppenmitglied-ID bleibt erhalten, sodass zugehörige Positionen, Aufteilungen und Ausgleichsdaten bestehen bleiben. Bereits bestehende Einladungslinks behalten ihre ausdrückliche Annahme. Es werden keine Kontakte oder Daten aus anderen Gruppen geteilt.

### 2.2 Listen- und Statusmanagement

- **FR-2.1 (Listen-Filterung):** Jede Gruppe kann diverse Listen enthalten. Standardmäßig werden beim Öffnen der Gruppe offene und abgeschlossene Listen geladen. Der Filter „Bezahlte anzeigen“ zeigt ausschließlich Listen mit Status `isPaid`.
- **FR-2.2 (Admin-Rechte für Listen):** Neue Listen dürfen nur Gruppen-Admins erstellen. Ein Kassenabschluss ist standardmäßig Admins vorbehalten; Admins können diese Berechtigung gemäß FR-2.4 an normale Mitglieder vergeben.
- **FR-2.3 (Listentypen):** Listen müssen beim Erstellen als Typ klassifiziert werden:
  - **Einmalige Listen** (z. B. für spontane Einkäufe oder Urlaube).
  - **Wiederkehrende Listen** (z. B. für monatliche Miete und Nebenkosten, inkl. definierbarer Default-Aufteilungen). Unterstützte Intervalle sind monatlich an einem konfigurierbaren Kalendertag, quartalsweise und jährlich.
- **FR-2.4 (Gruppenverwaltung und Mitgliederrechte):** Nur Gruppen-Admins dürfen Gruppendaten und Gruppenmitglieder verwalten. Neue Gruppen verwenden standardmäßig eine gleichmäßige Aufteilung auf alle Gruppenmitglieder. Admins können für normale Mitglieder separat freigeben, Positionen anzulegen, Positionen zu bearbeiten, Positionen zu löschen, Aufteilungen zu bearbeiten und einen Kassensturz durchzuführen. Nicht ausdrücklich freigegebene Aktionen bleiben Admins vorbehalten; der Kassensturz ist standardmäßig Admins vorbehalten.
- **FR-2.4.1 (Gruppe archivieren):** Gruppen-Admins können eine Gruppe archivieren. Sie bleibt danach für alle bisherigen Mitglieder sechs Monate lesbar und ist nicht mehr bearbeitbar. Danach werden die Gruppe und alle zugehörigen Daten automatisch endgültig gelöscht.
- **FR-2.5 (Suche, Betragsfilter und Druckbild):** Nutzer können Positionen nach Bezeichnung durchsuchen und nach Betrag filtern. Die Volltextsuche ist direkt auf der Detailseite erreichbar. Suchergebnisse für Unterpositionen zeigen zusätzlich den zugehörigen Bon/Positionsparent, damit die Herkunft der Position erkennbar bleibt. Hauptpositionen können als PDF nach Datum oder alphabetisch sortiert ausgegeben werden; die Tabelle zeigt je Gruppenmitglied dessen Kostenanteil in einer eigenen Spalte. Bei Datumssortierung werden Zwischensummen je ISO-Kalenderwoche ausgegeben. Bei alphabetischer Sortierung erhalten Namen mit mindestens fünf Hauptpositionen eine eigene Summe; Groß- und Kleinschreibung werden dabei ignoriert. Für die übrigen Hauptpositionen werden jeweils nach zehn Positionen und für den verbleibenden Rest Zwischensummen gebildet, auch über Namensgruppen hinweg.

#### Umsetzungsumfang: Funktionaler MVP

Alle in den funktionalen Anforderungen FR-1 bis FR-5 beschriebenen Funktionen gehören zum MVP. Dazu zählen Listen, manuell erfasste Positionen, deren Aufteilung auf Gruppenmitglieder, Kassensturz und Abrechnung sowie der wiederholbare Bon-Upload mit KI-Erkennung und manueller Betragseingabe.

**Enthalten:**

- Eine Liste gehört genau zu einer bestehenden Gruppe und hat einen Namen mit 1 bis 80 Zeichen. Sie kann einmalig oder wiederkehrend sein; wiederkehrende Listen unterstützen die in FR-2.3 definierten Intervalle.
- Eine Liste hat genau einen Status: `open`, `completed` oder `isPaid`. Der erlaubte Ablauf ist ausschließlich `open` → `completed` → `isPaid`; neu erstellte Listen sind `open`.
- „Bezahlt“ ist ein Listenstatus und kein separates Ja/Nein-Feld. Eine Liste darf erst als `isPaid` markiert werden, wenn sie den Status `completed` hat.
- Gruppenmitglieder können die Listen ihrer Gruppe sehen.
- Offene und abgeschlossene Listen werden standardmäßig angezeigt. Der Filter „Bezahlte anzeigen“ zeigt ausschließlich Listen mit Status `isPaid`.
- Gruppen-Admins können neue Listen erstellen.
- Gruppen-Admins sowie Mitglieder mit der Berechtigung `can_close_lists` können Listen abschließen. Nur Gruppen-Admins können eine abgeschlossene Liste direkt vollständig als bezahlt markieren; dadurch werden auch alle offenen Erstattungen als bezahlt bestätigt. Mitglieder ohne Admin-Rolle können nur die ihnen zustehenden Erstattungen einzeln bestätigen. Sind alle Erstattungen bestätigt, wechselt die Liste automatisch zu `isPaid`.
- Erstellungs-, Abschluss- und Bezahlzeitpunkt sowie der jeweils handelnde Nutzer werden zur Liste gespeichert.
- Einzelpositionen können in offenen Listen angelegt, bearbeitet und gelöscht werden. Dafür gelten die in FR-2.4 beschriebenen Rechte für das jeweilige Anlegen, Bearbeiten und Löschen.
- Eine normale Einzelposition enthält eine Bezeichnung, einen von null verschiedenen Betrag in ganzen Cent und ein Gruppenmitglied als Zahler. Negative Beträge sind für Überträge möglich. Ausschließlich ein Bon-Kopf mit offenem Verarbeitungsstatus darf vorläufig `amount_cents = 0` haben. Beim Anlegen ist der aktuelle Benutzer vorausgewählt, sofern er Gruppenmitglied ist; die Auswahl kann geändert werden.
- Positionen können über `public.transfer_expense_item_to_list` in eine andere offene Liste derselben Gruppe übertragen werden; Admins können dabei eine neue offene Einmalliste anlegen. Die erzeugte Gegenposition und Kopie werden über `expense_item_transfer_pairs` verknüpft, nicht über `parent_item_id`, und sind bis zu einer atomaren Transferänderung einzeln gesperrt.
- Beträge akzeptieren die in FR-3.1 beschriebenen Komma- und Punktschreibweisen. Ungültige oder mehrdeutige Beträge werden vor dem Speichern abgelehnt.
- Eine Position kann nur geändert werden, solange ihre Liste offen und ihre Gruppe nicht archiviert ist. Die Datenbank setzt diese Regeln und Rechte unabhängig von der Oberfläche durch.
- Einzelpositionen können gemäß FR-4 aufgeteilt werden. Unterstützt werden die Modi „Komplett“, „Prozentual“ und „Fester Betrag“, einschließlich der jeweils beschriebenen Validierung und des Gruppen- bzw. Parent-Standards.
- Manuell erfasste Bons/Positionsparents und ihre Positionen folgen den in FR-3 beschriebenen Regeln. Bons können zusätzlich als offener Bon-Kopf angelegt, mit einem Belegbild oder einer PDF-Datei mit bis zu drei Seiten hochgeladen und durch eine KI verarbeitet werden. PDF-Seiten werden für die Erkennung in Bilder umgewandelt; die PDF-Datei bleibt als Beleg erhalten. Verarbeitung und Upload sind wiederholbar, ohne einen zweiten Bon anzulegen. Wird der Gesamtbetrag erkannt, werden Bon und erkannte Unterpositionen auch bei abweichenden Summen gespeichert; die Abweichung wird angezeigt. Eine manuelle Betragseingabe ist nur nötig, wenn kein verlässlicher Gesamtbetrag erkannt werden konnte. Ein späterer KI-Vorschlag darf einen manuell gespeicherten Betrag nur nach Vorschau und ausdrücklicher Bestätigung ersetzen.
- Offene Bons werden sichtbar mit Status und Belegdatei dargestellt, aber nicht als abgeschlossene Ausgaben, Aufteilungen oder Transferquellen behandelt. Eine Liste mit offenen Bons kann nicht abgeschlossen werden.
- Suche, Betragsfilter, Kassensturz, Salden, Erstattungen und wiederkehrende Listen gehören zum MVP, soweit sie in den funktionalen Anforderungen beschrieben sind.
- Laden, Speichern und Statusänderungen von Listen und Positionen zeigen verständliche Lade-, Fehler-, Leer- und Erfolgszustände.
- Die Gruppen- und Rollenberechtigungen werden beim Datenzugriff serverseitig durchgesetzt; UI-Steuerelemente allein gelten nicht als Zugriffsschutz.

**Abnahmekriterien für diese Ausbaustufe:**

1. Ein berechtigter Admin kann in einer Gruppe eine benannte Liste erstellen und sie anschließend in der Liste der offenen Listen sehen.
2. Ein Gruppenmitglied ohne Admin-Rolle kann Listen ansehen, aber keine Liste erstellen.
3. Nur Admins und Mitglieder mit `can_close_lists` können eine Liste als erledigt markieren.
4. Abgeschlossene Listen werden standardmäßig angezeigt; vollständig bezahlte Listen sind nur nach Aktivierung des Filters sichtbar.
5. Nur Gruppen-Admins können eine erledigte Liste direkt vollständig als bezahlt markieren; dabei werden alle offenen Erstattungen ebenfalls als bezahlt markiert. Nicht-Admins können nur Erstattungen bestätigen, deren Empfänger sie sind. Nach der letzten Bestätigung wechselt die Liste automatisch zu `isPaid`.
6. Nicht-Mitglieder können weder Gruppenlisten lesen noch verändern; Berechtigungen werden auch bei direkten Datenbankaufrufen geprüft.
7. Admins und Mitglieder mit `can_create_items` können in einer offenen Liste Positionen erfassen; Bezeichnung, Betrag und Zahler werden korrekt gespeichert, der aktuelle Benutzer ist standardmäßig als Zahler ausgewählt.
8. Admins und Mitglieder mit `can_edit_items` können Bezeichnung, Betrag und Zahler einer Position in einer offenen Liste ändern.
9. Admins und Mitglieder mit `can_delete_items` können eine Position nach Bestätigung löschen.
10. In erledigten Listen und archivierten Gruppen sind Positionsänderungen nicht möglich; die Datenbank weist unberechtigte direkte Aufrufe ebenfalls zurück.

```
+---------------------------------------------------+
|  [≡] SplitFix                          ( 👤 ) | <- Header mit Menü & Profil
+---------------------------------------------------+
|                                                   |
|   Deine Gruppen                                   |
|                                                   |
|   +---------------------------------------------+ |
|   | 🏠 WG Hauptstraße                           | |
|   | 4 Mitglieder · 2 offene Listen              | |
|   | Offen: 120,50 €                             | |
|   | [ Gruppe öffnen > ]                         | |
|   | [ ⚙️ Admin-Settings ]*  [ 👥 Mitglieder ]*   | |
|   +---------------------------------------------+ |
|                                                   |
|   +---------------------------------------------+ |
|   | ✈️ Italien Urlaub 2026                      | |
|   | 3 Mitglieder · 1 offene Liste               | |
|   | Offen: 450,00 €                             | |
|   | [ Gruppe öffnen > ]                         | |
|   | [ ⚙️ Admin-Settings ]*  [ 👥 Mitglieder ]*   | |
|   +---------------------------------------------+ |
|                                                   |
|         [ + Neue Gruppe erstellen ]               |
|                                                   |
+---------------------------------------------------+
|  🏠 Gruppen  |  🔔 Aktiv  |  ⚙️ Settings          | <- Feste untere Navigationsleiste
+---------------------------------------------------+


* Admin-Aktionen: Die Buttons für Administration und Mitgliederverwaltung (⚙️ Admin-Settings, 👥 Mitglieder) werden ausschließlich für Gruppen-Admins auf der Karte eingeblendet. Standard-Mitglieder sehen nur den Button zum Öffnen der Gruppe.
```

Nach click auf Bearbeiten

```
+---------------------------------------------------+
|  [<] Admin: WG Hauptstraße                        |
+---------------------------------------------------+
|                                                   |
|  ⚙️ **Allgemeine Einstellungen**                    |
|  Gruppenname:                                     |
|  [ WG Hauptstraße                               ] |
|  [ Name speichern ]                               |
|                                                   |
|  ------------------------------------------------ |
|                                                   |
|  👥 **Mitgliederverwaltung**                      |
|                                                   |
|  +---------------------------------------------+  |
|  | 👤 Alex (Admin)                             |  |
|  | 📧 alex@wg.de                               |  |
|  | Status: Registriert                         |  |
|  | [ Zum Mitglied machen ]*                    |  |
|  +---------------------------------------------+  |
|                                                   |
|  +---------------------------------------------+  |
|  | 👤 John Wayne                               |  |
|  | 📧 john@beispiel.de                         |  |
|  | Status: Registrierung ausstehend             |  |
|  +---------------------------------------------+  |
|                                                   |
|  ------------------------------------------------ |
|                                                   |
|  ➕ **Person hinzufügen**                          |
|  Name (optional): [ John Wayne                 ] |
|  E-Mail: [ john@beispiel.de ] [ App-Link kopieren]|
|  [ + Person hinzufügen ]                          |
|                                                   |
|  ------------------------------------------------ |
+---------------------------------------------------+


* Rollen-Button: Sichtbar für Gruppen-Admins; wird nur bei registrierten Nutzern angezeigt, um deren Admin-Status zu verwalten.
```

### 2.3 Positionen, Bons und Hierarchiestruktur

- **FR-3.1 (Einzelpositionen):** Benutzer können manuell Einzelpositionen zu einer Liste hinzufügen. Dabei wird standardmäßig der Ersteller als „Bereits bezahlt von“ eingetragen, was jedoch manuell geändert werden kann. Unterpositionen eines Bons haben jeweils einen eigenen Zahler. Der Zahler des Parent-Bons gilt für den nicht durch Unterpositionen belegten Restbetrag; er wird nicht zusätzlich für die Unterpositionen angerechnet.
  - **Umsetzungsstand (Einzelpositionen):** Eine Position hat Bezeichnung (1–120 Zeichen), einen von null verschiedenen Betrag (positiv oder negativ, intern in ganzen Cent) und einen Zahler aus den Mitgliedern der Gruppe. Negative Beträge sind für Überträge möglich. Positionen lassen sich nur in offenen Listen und nicht in archivierten Gruppen ändern. Anlegen, Bearbeiten und Löschen sind Admins und Mitgliedern mit der jeweiligen Freigabe aus FR-2.4 erlaubt; die Prüfung erfolgt in der Datenbank. Ein Mitglied, das als Zahler einer Position eingetragen ist, kann nicht entfernt werden, solange die Position existiert.
  - **Kommentare:** Positionen können beim Bearbeiten einen mehrzeiligen Kommentar erhalten. Ein nicht leerer Kommentar wird in der Listenansicht durch ein Symbol gekennzeichnet und über eine autorisierte Datenbankfunktion gespeichert. Hat eine Unterposition einen Kommentar, wird der Bon zusätzlich mit einem gestrichelten Symbol markiert.
  - **Betragseingabe:** Das Komma ist der Dezimaltrenner. Ein Punkt wird als Dezimaltrenner gelesen, wenn er allein steht und 1–2 Ziffern folgen (`12.5`, `1234.50`), sonst als Tausendertrenner in Dreiergruppen (`1.234`, `1.234.567`, `1.234,50`). Mehrdeutige oder fehlerhafte Eingaben (`1,234.50`, `1.23,50`, mehr als zwei Nachkommastellen, höchstens sieben Ziffern vor dem Dezimaltrenner) werden mit einer Meldung abgelehnt.
- **FR-3.2 (Bon / Positionsparent):** Ein Bon/Positionsparent kann manuell mit Geschäftsname, Datum und Gesamtsumme oder durch einen Bon-Upload angelegt werden. Ein Upload legt zuerst einen offenen Bon-Kopf an; ausschließlich dieser darf solange `amount_cents = 0` führen. Der Nutzer sieht Status und Belegdatei. Unterstützt werden Bilddateien sowie PDFs mit höchstens drei Seiten; PDF-Seiten werden für die KI-Erkennung in Bilder gerendert, während das Original-PDF als Beleg gespeichert bleibt. Die KI-Erkennung kann für dieselbe Position und Datei wiederholt werden. Wird ein verlässlicher Gesamtbetrag erkannt, werden der Bon und alle erkannten Unterpositionen auch bei einer Abweichung zwischen ihren Summen gespeichert; die Abweichung wird als Hinweis angezeigt und setzt den Bon nicht auf manuelle Betragseingabe. Nur wenn kein verlässlicher Gesamtbetrag erkannt werden konnte, bleibt der Bon offen und kann manuell abgeschlossen werden. Ein späterer KI-Vorschlag wird vor dem Ersetzen eines manuell erfassten Betrags angezeigt und muss ausdrücklich bestätigt werden. Einzelpositionen können manuell oder nach erfolgreicher KI-Erkennung zugeordnet werden. Der Parent wird als Summen-Bon oder Positions-Bon gekennzeichnet. Beim Summen-Bon werden keine Unterpositionen angelegt; beim Positions-Bon werden die Positionen erfasst und ihre Summe mit der Parent-Gesamtsumme verglichen.
- **FR-3.3 (Unterpositionen & Rekursive Ansicht):** Ein Bon („Positionparent“) kann Unterpositionen (Einzelposten des Bons) beinhalten. Die Benutzeroberfläche stellt dies als aufklappbare, hierarchische Struktur (Accordion / Card-In-Card) dar.
  - **Umsetzungsstand (Bons):** Beim Anlegen und Bearbeiten wählt man die „Art der Position“: Einzelposition oder Bon (Summe mit Unterpositionen). Beides liegt in derselben Tabelle `expense_items` (`is_receipt`, `parent_item_id`). Ein Bon zeigt eingeklappt Anzahl der Unterpositionen und den Rest; ausgeklappt erscheinen seine Unterpositionen samt „Unterposition hinzufügen“. Unterpositionen haben eigenen Zahler und Verteilung; es gibt nur eine Ebene. Jede Position hat ein anpassbares Datum (`expense_items.item_date`, Standard heute), das in Klammern hinter dem Namen steht; bei Unterpositionen wird es weder angezeigt noch abgefragt. Ein Bon mit Unterpositionen kann nicht zur Einzelposition werden; Löschen eines Bons löscht seine Unterpositionen. Die Listensumme zählt nur die oberste Ebene. In der Abrechnung läuft der Rest (Bon-Summe minus Unterpositionen) mit Zahler und Verteilung des Bons. Übersteigen die Unterpositionen die Bon-Summe, wird eine Warnung gezeigt und die Abrechnung ist blockiert. Ein Bon mit `pending_upload`, `uploaded`, `processing`, `retry_required` oder `needs_review` bleibt als offener Bon sichtbar, wird nicht abgerechnet und blockiert den Listenabschluss. Offene Status erlauben den Nullbetrag ausschließlich am Bon-Kopf. Noch offen: Gruppe „Sonstiges“ (FR-3.5).
  - **Datum-/Uhrzeitauswahl:** Das Feld öffnet einen eigenen Popup-Picker mit Kalender und analogem 24-Stunden-Ziffernblatt; Stunden werden über den äußeren/inneren Ring gewählt. Minuten lassen sich per Antippen in Fünferschritten oder durch Ziehen minutengenau einstellen. Nach Loslassen bei der Minutenwahl wird Datum und Uhrzeit direkt übernommen. Der stets sichtbare „Übernehmen“-Button erlaubt auch reine Datumsänderungen. Ein Tastatursymbol wechselt zur manuellen Uhrzeiteingabe im Popup.
- **FR-3.4.1 (Summen-Kumulierung):** Bei manuell bearbeiteten Positionen eines Positions-Bons wird eine Abweichung zwischen Unterpositionssumme und Parent-Gesamtsumme angezeigt. Liegt die Unterpositionssumme darunter, kann der Nutzer die Abweichung nach Warnung ausdrücklich bestätigen; der positive Restbetrag wird gemäß FR-3.4.2 über den Parent-Aufteilungsschlüssel verrechnet. Liegt die Unterpositionssumme darüber, fragt die App, ob die Parent-Gesamtsumme auf die Positionssumme erhöht werden soll. Wird dies abgelehnt, bleibt die Abweichung sichtbar und der Kassensturz ist blockiert, bis die Positionen oder die Parent-Summe korrigiert sind. Bei einem KI-Scan werden erkannter Gesamtbetrag und erkannte Unterpositionen dagegen auch bei Abweichung gespeichert und die Abweichung nur angezeigt; eine manuelle Betragseingabe ist nur nötig, wenn kein verlässlicher Gesamtbetrag erkannt wurde. Bei manuell nur teilweise erfassten Unterpositionen wird ein positiver Restbetrag ausgewiesen und gemäß FR-3.4.2 verteilt.
- **FR-3.4.2 (Differenzierung / Manuelle Restwerterfassung):**
  Wird ein Bon mit einer Gesamtsumme erfasst, ohne alle Einzelpositionen aufzulisten, darf der Nutzer nicht gezwungen werden, jede einzelne Position manuell hinzuzufügen. Fügt der Nutzer eine spezifische Position hinzu und stellt deren Verteilungsschlüssel ein, muss der Rest des Bons automatisch nach dem Standard-Schlüssel des „Positionsparents“ verrechnet werden.

  - **Beispiel / Szenario:**
    1. Ein Bon über **50 €** wird als Positionsparent angelegt.
    2. Es wird eine einzelne Unterposition (_„Socken“_) für **5 €** erfasst mit dem Schlüssel: _„Wird komplett von John Wayne bezahlt“_.
    3. **Ergebnis:** **5 €** werden direkt und ausschließlich dem Soll-Konto von John Wayne angerechnet. Die verbleibende Differenz von **45 €** wird automatisch ermittelt und gemäß der Standard-Aufteilung des Positionsparents auf die Gruppe verteilt.

- **FR-3.5 (Einzelpositionen ohne Bon):** Einzelpositionen, die keinem Bon/Positionsparent zugeordnet sind, werden in der Listenansicht unter der aufklappbaren Gruppe „Sonstiges“ zusammengefasst.

```
+---------------------------------------------------+
|  [<] Wocheneinkauf REWE                     (⚙️)   |
+---------------------------------------------------+
| Filter: [ Offene (Standard) v ]                   |
|                                                   |
| [+ Einzelpos]  [+ Bon hochladen]                  |
| ------------------------------------------------- |
|                                                   |
| 📦 **Bon: REWE Einkauf** (21.10.)                  |
| Ziel: 84,50 €  |  Zahler: Alex                    |
| [▶] Unterpositionen anzeigen (2)                  | <- Default zugeklappt (Klick öffnet Accordion)
|                                                   |
|   +-- Bio-Milch (2,50 €)                          |
|       [✏️ Edit]  [👥 Aufteilung]                  |
|                                                   |
|   +-- Socken (5,00 €)                             |
|       [✏️ Edit]  [👥 Aufteilung]                  |
|                                                   |
|   +-- *(Rest: 77,00 € geteilt)*                   |
|                                                   |
|   [ + Unterposition hinzufügen ]                  |
|                                                   |
| ------------------------------------------------- |
| 🧀 **Käse & Brot**                                |
| Betrag: 12,30 €  |  Zahler: Sam                   |
| [✏️ Edit]  [👥 Aufteilung]                        |
| ------------------------------------------------- |
|                                                   |
| **Gesamtsumme:** 96,80 €                          |
|                                                   |
| [ 🎯 Kassensturz durchführen ]*                   | <- *Nur für Admins der Gruppe sichtbar oder berechtige Personen
|                                                   |
+---------------------------------------------------+
|  🏠 Gruppen  |  🔔 Aktiv  |  ⚙️ Settings          |
+---------------------------------------------------+
```

Popup Anpassen , nach click auf [✏️ Edit]

```
+---------------------------------------------------+
| _________________________________                 | <- Griffleiste (Sheet)
| **Position bearbeiten / neu**                     |
+---------------------------------------------------+
|                                                   |
| Bezeichnung / Name:                               |
| [ Bio-Milch                                     ] |
|                                                   |
| Betrag (€):                                       |
| [ 2,50                                          ] |
|                                                   |
| Datum:                                            |
| [ 23.10.2026                                 📅 ] |
|                                                   |
| ------------------------------------------------- |
| Typ:                                              |
| [ Select: Unterposition                         v ] |
| (Auswahl: Unterposition / Bon-Rechnung)           |
|                                                   |
| ------------------------------------------------- |
| *Verhalten bei Unterpositionen:*                  |
| (•) Teil der aktuellen Summe                      |
|     (Der Betrag wird automatisch vom              |
|      Restbetrag des Bons abgezogen)*              |
| ( ) Bon-Summe erhöhen                             |
|                                                   |
| ------------------------------------------------- |
| [ Abbrechen ]              [ 💾 Speichern ]       |
+---------------------------------------------------+

* Radiobutton-Auswahl: Diese Optionen und die dazugehörige Erklärung werden dynamisch nur dann eingeblendet, wenn als Typ Unterposition ausgewählt ist und die Position zu einem übergeordneten Bon gehört.
```

### 2.4 Flexible Kostenzuordnung (Aufteilungs-Pop-up)

- **FR-4.1 (Pop-up-Trigger):** Durch das Auswählen einer Position öffnet sich ein modaler Dialog (Pop-up / Bottom-Sheet) zur detaillierten Kosteneinstellung.
- **FR-4.2 (Zahlungsquelle):** Das Pop-up enthält ein Select-Feld („Bereits bezahlt von“), um den tatsächlichen Zahler anzupassen.
- **FR-4.3 (Aufteilungsmodi):** Für die Schuldenverteilung stehen drei flexible Modi zur Verfügung:
  - **Komplett:** Ein ausgewählter Nutzer übernimmt den gesamten Betrag der Position; alle anderen Nutzer tragen 0 € bei.
  - **Prozentual:** Manuelle Anpassung von Prozentwerten pro Person mit bis zu zwei Nachkommastellen (0,01 %). Die Anteile müssen zusammen genau 100 % ergeben. Cent-Rundungsreste werden so verteilt, dass die Anteile zusammen exakt dem Positionsbetrag entsprechen.
  - **Fester Betrag:** Zuweisung fester Euro-Beträge an Personen. Die Summe der zugewiesenen Beträge darf den Positionsbetrag nicht überschreiten; ein verbleibender Rest wird entsprechend dem geltenden Standard-Aufteilungsschlüssel verteilt. Bei genau zwei Gruppenmitgliedern wird nach Eingabe eines festen Betrags der Rest automatisch für die andere Person eingetragen; Änderungen am Positionsbetrag aktualisieren diesen Rest anhand des zuletzt bearbeiteten festen Anteils.
  - Bei der gleichmäßigen Verteilung werden alle bei einer ungeraden Cent-Summe entstehenden Rundungs-Cents anhand einer stabilen, pseudozufälligen Zuordnung pro Position auf beliebig viele Gruppenmitglieder verteilt, damit über viele Positionen keine feste Person dauerhaft bevorzugt wird.
- **FR-4.4 (Zuordnungstabelle `item_split`):** Jede Position speichert die individuellen Anteile und die Aufteilungsart in einer separaten Zuordnungstabelle in der Datenbank.
- **FR-4.5 (Standard-Aufteilungsschlüssel):** Jede Gruppe kann optional einen Standard-Aufteilungsschlüssel für Einzelpositionen ohne Parent festlegen. Ist keiner konfiguriert, wird der Betrag gleichmäßig auf alle Gruppenmitglieder verteilt. Als Gruppenstandard sind dieselben Modi wie bei Einzelpositionen verfügbar: „Komplett“ für eine ausgewählte Person, „Prozentual“ mit zusammen genau 100 % sowie „Fester Betrag“ mit gleichmäßiger Verteilung des Restes. Neue Gruppen starten ohne benutzerdefinierten Schlüssel und verteilen daher gleichmäßig. Ein Bon/Positionsparent kann einen eigenen Schlüssel festlegen. Dieser Parent-Schlüssel wird ausschließlich auf den nicht durch Unterpositionen belegten Restbetrag angewandt; der Parent selbst wird nicht zusätzlich als Kostenposition abgerechnet. Einzelpositionen können den jeweils geltenden Standardschlüssel überschreiben. Die Positionsoberfläche zeigt dabei ohne separate Umschaltung an, ob die aktuelle Regel dem Gruppenstandard entspricht oder individuell davon abweicht; sobald die Regel wieder dem Standard entspricht, zeigt sie wieder „Gruppenverteilung“ an.

Popup nach click auf [ [👥 Aufteilung] ]

```
+---------------------------------------------------+
| _________________________________                 | <- Griffleiste (Sheet)
| **Position anpassen: Socken**                     |
| Betrag: 5,00 €                                    |
|                                                   |
| Bereits bezahlt von:                              |
| [ John Wayne                                  v ] |
|                                                   |
| Aufteilungsmodus:                                 |
| (•) Fester Betrag                                 |
| ( ) Prozentual                                    |
| ( ) Komplett        [ John Wayne v ]              | <-- Auswahl muss nullable sein
| Zuweisung:                                        |
| 👤 Alex                                           |
|    [  0,00  ] €                                   |
| 👤 Sam                                            |
|    [  0,00  ] €                                   |
| 👤 John Wayne                                     |
|    [  5,00  ] €                                   |
|                                                   |
| Rest: 0,00 €                                      |
|                                                   |
| [ Abbrechen ]              [ 💾 Speichern ]       |
+---------------------------------------------------+

Zahlungsquelle (paid_by): Legt fest, wer den Betrag ursprünglich ausgelegt bzw. bezahlt hat (wichtig für die spätere Kassensturz-Berechnung).

Aufteilungsmodus (split_mode):

Fester Betrag: Direkte Euro-Zuweisung pro Person (wie im obigen Beispiel).

Prozentual: Eingabe von Prozentwerten (Summe ergibt 100%).

Komplett: Gleichmäßige Aufteilung auf alle oder ausgewählte Gruppenmitglieder.

Rest-Kontrolle: Die Live-Anzeige des Restbetrags stellt sicher, dass die Summe der individuellen Zuweisungen exakt mit dem Positionsbetrag übereinstimmt, bevor der Speichern-Button aktiv wird.

```

### 2.5 Kassensturz und Automatisierung

- **FR-5.1 (Kassenabschluss und Ausgleich):** Ein Kassenabschluss („Kassensturz“) darf von Admins und von Mitgliedern mit der dafür freigegebenen Berechtigung durchgeführt werden. Das System berechnet pro Mitglied den Nettosaldo aus geleisteten Zahlungen und dem persönlichen Kostenanteil. Anschließend werden die Salden so miteinander verrechnet, dass die Anzahl der nötigen Erstattungszahlungen möglichst gering ist. Beispiel: A hat 100 € und B 30 € für eine gleichmäßig zwischen zwei Personen geteilte Liste bezahlt. Bei 65 € Kostenanteil pro Person hat A einen Nettosaldo von +35 €, B von -35 €; B erstattet A 35 €. Die daraus resultierenden Zahlungen („wer zahlt wem wie viel“) sind für alle Gruppenmitglieder ersichtlich. In der Listendetailansicht erscheint dafür unten ein ausklappbarer Bereich: eingeklappt steht in der ersten Zeile, wer das meiste Geld zurückbekommt und wie viel; ausgeklappt steht, wer von wem wie viel zurückbekommt, und berechtigte Nutzer finden dort den Button „Abschluss“. Ein offener Bon verhindert den Abschluss; er wird weder in Salden noch in Erstattungen einbezogen.
- **FR-5.2 (Wiederkehrende Automatisierung):** Wiederkehrende Listen werden monatlich an einem konfigurierbaren Tag, quartalsweise (alle drei Monate) oder jährlich (alle zwölf Monate) automatisch neu generiert. Quartals- und Jahresintervalle orientieren sich am Startdatum der wiederkehrenden Liste. Fällt ein Stichtag im Zielmonat weg (z. B. der 31. oder bei einem Jahresintervall der 29. Februar), wird die Liste am letzten Kalendertag dieses Monats erzeugt. Eine neue Periode übernimmt die Positionen, Beträge und Aufteilungsschlüssel der letzten Periode als Ausgangswerte; die Inhalte können vor dem Abschluss angepasst werden. Die Abrechnung verwendet dieselbe Nettosaldo- und Zahlungskonsolidierung wie bei einmaligen Listen.
- **FR-5.3 (Abschluss-Modus für Intervalle):** Für wiederkehrende Listen kann konfiguriert werden, ob ein Zeitraum automatisch oder manuell abgeschlossen wird. Beim automatischen Abschluss werden Nettosalden und Erstattungsvorschläge automatisch berechnet; die tatsächlichen Erstattungen bleiben offen, bis sie gemäß FR-5.4 bestätigt werden. Für den manuellen Kassensturz gelten zusätzlich die in FR-2.4 konfigurierten Mitgliederrechte.

- **FR-5.4 (Erstattungen nach dem Kassensturz):** Die empfangende Person oder ein Gruppen-Admin kann eine vorgeschlagene Erstattungszahlung einzeln als bezahlt markieren. Zusätzlich können Gruppen-Admins eine abgeschlossene Liste direkt vollständig als bezahlt markieren; dabei werden alle offenen Erstattungen als bezahlt bestätigt. Mitglieder ohne Admin-Rolle können keine Gesamtmarkierung ausführen. Die App führt den Zahlungsstatus jeder Ausgleichszahlung. Sobald alle vorgeschlagenen Erstattungen einer Liste als bezahlt markiert sind, wird die Liste automatisch zusätzlich als vollständig bezahlt gekennzeichnet. Gibt es keine Erstattungszahlungen, wird sie nach dem Kassenabschluss unmittelbar als vollständig bezahlt gekennzeichnet.

---

## 3. Nicht-funktionale Anforderungen (Non-Functional Requirements)

### 3.1 Technologie-Stack & Architektur

- **NFR-1.1 (Frontend):** Entwicklung als moderne Single-Page-Application (SPA) mit **React**, **TypeScript** und **Vite** für schnelle Ladezeiten und optimale Entwicklungs-DX. Mobile-First.
- **NFR-1.2 (Styling & UI):** Verwendung von **Tailwind CSS** in Kombination mit **shadcn/ui** für ein einheitliches, modernes und barrierearmes Design (Buttons, Eingabefelder, Checkboxen, Auswahlfelder, Modals, Bottom Sheets und Accordions). Interaktive Controls werden über wiederverwendbare shadcn/ui-Komponenten bereitgestellt; fehlen benötigte Controls, werden sie nach dem Projektmuster unter `src/components/ui/` ergänzt. Native HTML-Elemente dienen der semantischen Struktur, nicht als Ersatz für diese Controls.
- **NFR-1.3 (Backend & Database):** Nutzung von **Supabase** als Backend-as-a-Service (PostgreSQL-Datenbank, Authentifizierung, Storage für Bon-Bilder, Edge Functions für Bon-Verarbeitung).

### 3.2 Sicherheit und Datenintegrität

- **NFR-2.1 (Row Level Security - RLS):** Sämtliche gruppenbezogenen Datenbanktabellen, einschließlich Gruppen, Mitgliedschaften und Rollen/Rechten, Listen, Positionen, Aufteilungen, Ausgleichszahlungen, Einladungen und Gruppeneinstellungen, müssen in Supabase über Row Level Security (RLS) abgesichert sein. Lese- und Schreibzugriffe richten sich nach Gruppenmitgliedschaft, Rolle und den konfigurierten Rechten. Bon-Dateien im Supabase Storage müssen durch passende Storage-Richtlinien denselben Gruppenzugriffsschutz erhalten.
- **NFR-2.2 (Authentifizierung):** Sichere Nutzerauthentifizierung über Supabase Auth (E-Mail/Passwort, Magic Links) mit E-Mail-basierter Passwort-Recovery und einer eigenen Ansicht zum Festlegen eines neuen Passworts.

### 3.3 Usability und Performance

- **NFR-3.1 (Mobile First / Responsive Design):** Da die Anwendung direkt vor Ort (z. B. beim Einkaufen oder im Restaurant auf dem Smartphone) bedient wird, müssen alle Ansichten, insbesondere Listen, Eingabemasken und Pop-ups/Sheets, kompromisslos für mobile Endgeräte optimiert sein.
- **NFR-3.2 (Initial Load):** Durch das standardmäßige Laden ausschließlich offener Listen wird die Datenmenge beim Aufrufen einer Gruppe gering gehalten, was die Performance spürbar verbessert.

## 4. Nice to Have

- In der Mitgliederverwaltung verständlich anzeigen, wenn ein Mitglied wegen bestehender Positionen nicht entfernt werden kann.
- Die deutsche Übersetzung von Datenbankfehlern schrittweise auch auf bislang nicht betroffene Bereiche der Anwendung vereinheitlichen.
