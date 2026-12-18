# Architektur-Regelwerk für React-Anwendungen

Dieses Dokument beschreibt die Architektur der **Kostenteiler**-Anwendung und hält die Regeln fest, nach denen neue Funktionen aufgebaut werden sollen. Die allgemeinen Regeln und Beispiele bleiben auf andere Domänen übertragbar; die folgende Übersicht beschreibt jedoch die tatsächlich vorhandene Anwendung.

## 1. Architekturziele

- Zuständigkeiten sind klar getrennt: UI, fachlicher Zustand, Datenzugriff und Datenmodell liegen an vorhersehbaren Orten.
- Komponenten beziehen fachliche Daten über typisierte Hooks statt über direkte Datenbankzugriffe.
- Contexts besitzen nur den Zustand, den mehrere Komponenten eines zusammenhängenden Fachbereichs gemeinsam benötigen.
- Änderungen werden zuerst erfolgreich persistiert und danach im lokalen Zustand sichtbar gemacht. Optimistische Updates sind eine bewusste Ausnahme und benötigen eine Fehler-Rücknahme.
- Lade-, Leer- und Fehlerzustände werden sichtbar und ausdrücklich behandelt.
- Datenbankmodelle und UI-Modelle werden an einer klaren Grenze ineinander übersetzt.
- Änderungen sollen mit dem vorhandenen Projektstil konsistent, testbar und für ein anderes Domänenthema übertragbar sein.

## 2. Architektur dieser App im Überblick

### Verzeichnisstruktur

```text
src/
  App.tsx                         # Routen, Auth-Gates und geschütztes Layout
  main.tsx                        # Theme-/Auth-Provider und React-Einstieg
  components/
    contexts/                     # Auth, Gruppenübersicht und Ausgabenlisten
    dialogs/                      # Formulare und fachliche Dialoge
    ui/                           # wiederverwendbare UI-Bausteine
    AuthScreen.tsx                # Anmeldung und Registrierung
    theme-provider.tsx            # Hell-/Dunkel-Theme
  pages/
    GroupOverview/                # Gruppenübersicht
    GroupAdmin/                   # Gruppen- und Mitgliederverwaltung
    ExpenseLists/                 # Listen einer Gruppe
    ExpenseListDetail/            # Positionen und Abrechnung
    PersonalContacts/             # private Freundesliste
    PasswordRecovery/             # Passwort-Recovery
  services/                       # Supabase-Abfragen und Mutationen
  types/                          # Frontend-Domänen- und DB-Typen
  lib/
    supabase.ts                   # zentraler, einmalig erzeugter Client
    errorMessage.ts               # deutsche Aktions-/Datenbankfehler
    money.ts                      # centbasierte Betragsfunktionen
```

### Laufzeit- und Datenfluss

```text
main.tsx
  └─ ThemeProvider
      └─ AuthProvider
          └─ App
              ├─ AuthScreen (Konfigurationsfehler)
              ├─ PasswordRecovery (Recovery-Callback)
              └─ RouterProvider
                  ├─ /auth
                  ├─ /recovery
                  └─ AuthenticatedLayout (Session erforderlich)
                      ├─ GroupOverviewProvider
                      ├─ ExpenseListProvider
                      ├─ Navigation / Abmeldung
                      └─ Outlet
                          ├─ /                         GroupOverview
                          ├─ /contacts                 PersonalContacts
                          ├─ /groups/:groupId/admin    GroupAdminPage
                          ├─ /groups/:groupId          ExpenseListsPage
                          └─ /groups/:groupId/lists/:listId
                                                      ExpenseListDetailPage
```

- `main.tsx` mountet die Anwendung und aktiviert `StrictMode`.
- `main.tsx` setzt `ThemeProvider` und `AuthProvider` um die Anwendung.
- `App.tsx` behandelt Konfigurations- und Recovery-Zustände, definiert die Browser-Routen und mountet die geschützten Provider erst im authentifizierten Layout.
- `AuthenticatedLayout` in `App.tsx` stellt Navigation, Abmeldung und `Outlet` bereit. Die Seiten werden als getrennte Routenmodule geladen.
- `createBrowserRouter` verwendet `import.meta.env.BASE_URL` als Basis; die fachlichen Pfade sind `/`, `/contacts`, `/groups/:groupId/admin`, `/groups/:groupId` und `/groups/:groupId/lists/:listId` sowie die öffentlichen Pfade `/auth` und `/recovery`.
- `GroupOverviewProvider` hält Gruppen- und Kontaktzustand; `ExpenseListProvider` bündelt Listen-, Positions- und Abrechnungsoperationen. Es gibt keinen `UserContext`, `BoardDetailsProvider` oder Route-Loader.
- `GroupOverview` kann eine ausgewählte Liste lokal halten, aber der Detailbereich wird über die Listenroute mit `groupId` und `listId` adressiert; die URL ist die maßgebliche Navigation für Listen- und Detailseiten.
- Fachseiten lesen und verändern Daten über ihre Context-Hooks. Datenbankzugriffe und externe Daten werden in `services/` gekapselt und in Frontend-Typen übersetzt.

## 3. Zuständigkeiten der Schichten

### Einstiegspunkt und App-Komposition

`main.tsx` enthält nur den React-Einstiegspunkt, `StrictMode`, das globale Stylesheet und das Mounten von `App`. Fachlogik oder Datenzugriffe gehören nicht hierher.

`App.tsx` ist der **Composition Root**:

- Provider in der richtigen Abhängigkeitsreihenfolge anordnen.
- Routen, Loader und Layouts registrieren.
- Authentifizierungs-Grenzen definieren.
- Keine fachlichen CRUD-Implementierungen in die App-Komponente legen.

Ein Provider, der einen anderen Context verwendet, muss unterhalb des benötigten Providers liegen. Beispielsweise verwendet `UserContextProvider` `useAuth()` und muss deshalb innerhalb von `AuthProvider` liegen. `BoardDetailsProvider` verwendet `useBoardOverview()` und muss innerhalb von `BoardOverviewProvider` liegen.

### Routen und Seiten

- Seiten unter `src/pages/<Feature>/` entsprechen in der Regel einer Route oder einem größeren Routenbereich.
- Seiten verbinden Context-Hooks, Navigation und UI-Komponenten. Sie dürfen UI-Ereignisse orchestrieren, aber enthalten keine Supabase-Abfragen.
- Ein gemeinsamer Seitenrahmen gehört in ein Layout mit `<Outlet />`.
- Routenparameter werden geprüft, bevor sie an Service-Funktionen übergeben werden.
- Route-Loader eignen sich für Daten, die zum Laden einer bestimmten Route erforderlich sind und vor dem Rendern verfügbar sein sollen.
- Ein Loader verwendet Services, nicht direkt den Supabase-Client.

### Komponenten und Dialoge

- Wiederverwendbare, möglichst fachneutrale UI-Bausteine liegen unter `components/ui/`.
- Interaktive Controls wie Buttons, Eingabefelder, Checkboxen, Auswahlfelder
  und Dialoge verwenden die shadcn/ui-Komponenten unter `components/ui/`.
- Fehlt ein benötigtes Control, wird es als shadcn/ui-Komponente ergänzt,
  statt es in Fachseiten als natives HTML-Control nachzubauen.
- Native HTML-Elemente bleiben für semantische Struktur (z. B. `form`,
  `label` und `nav`) zulässig; sie ersetzen keine interaktiven UI-Controls.
- Zusammengesetzte, fachbezogene Dialoge liegen unter `components/dialogs/`.
- Eine Komponente erhält über Props nur die Daten und Callbacks, die sie wirklich benötigt.
- Vor- und Nachbedingungen eines Formulars werden im Formular oder einer zentral verwendeten Validierungsfunktion geprüft.
- Nutzerbezogene Reihenfolgen (z. B. die Sortierung der eigenen Gruppenübersicht) werden an der jeweiligen Mitgliedschaft gespeichert und über eine autorisierte, atomare Service-/RPC-Operation persistiert.
- Persönliche Kontakte sind dem authentifizierten Nutzer zugeordnet und durch Row Level Security vor dem Zugriff anderer Nutzer geschützt. Beim Hinzufügen eines Gruppenmitglieds werden passende eigene Kontakte vorgeschlagen; neue Kontakte werden zuerst privat gespeichert. Die autorisierte Gruppen-RPC kopiert nur die nötigen Angaben in die Gruppe und erstellt keinen Einladungslink. Ausstehende Gruppenmitglieder werden nach bestätigter Registrierung mit exakt passender E-Mail automatisch mit dem bestehenden Mitgliedsdatensatz verknüpft.
- Flüchtiger UI-Zustand (z. B. Dialog offen, Eingabedraft, Drag-Zustand, lokale Fehlermeldung) bleibt mit `useState` nahe an der UI, wenn ihn keine anderen Komponenten benötigen.
- Ein Formulardraft ist nicht automatisch der persistierte Datensatz. Erst nach erfolgreichem Speichern wird der gemeinsame Zustand aktualisiert.

### Services und externe Datenquellen

`src/services/` ist die Grenze zur Datenbank bzw. zu externen APIs:

- Ein Service exportiert benannte, fachlich verständliche asynchrone Funktionen wie `getBoards`, `createBoard` oder `updateProfile`.
- Services verwenden den zentralen Client aus `src/lib/`; Komponenten und Contexts erzeugen keine eigenen Datenbankclients.
- Services bauen Abfragen, prüfen Fehler und werfen diese weiter, statt Fehler in scheinbar gültige Erfolgswerte umzuwandeln.
- Services mappen Datenbankfelder und -werte in Frontend-Domänentypen.
- Services enthalten weder React-Hooks noch UI-Logik, Toasts oder Navigation.
- Abfragen wählen gezielt benötigte Felder und Beziehungen aus, statt ohne Grund ganze Tabellen oder große Datensätze zu laden.
- Bei partiellen Updates wird nur das übermittelt, was tatsächlich geändert werden soll.

Der Supabase-Client in `src/lib/supabase.ts` wird einmalig erzeugt und wiederverwendet. Fehlende Konfiguration wird ausdrücklich erkannt; sie darf nicht durch einen ungültigen Client oder einen stillen Fallback kaschiert werden.

### Typen

- Frontend-Domänentypen liegen unter `src/types/` und werden von Komponenten, Contexts und Services gemeinsam verwendet.
- Datenbankgenerierte Typen bleiben von vereinfachten UI-/Domänenmodellen unterscheidbar.
- Datenbankwerte werden an der Service-Grenze in das Frontend-Modell überführt (z. B. `first_name` zu `firstName`, Zeitstempel-String zu `Date`).
- Formulardaten und partielle Änderungen sollen eigene Typen erhalten. Zum Beispiel ist `ThreadFormData` nicht identisch zu einem gespeicherten `BoardThread`, und `ThreadChanges` erlaubt gezielte Änderungen.
- Keine `any`-Typen, wenn ein konkreter Typ, eine Union oder ein sinnvoller Guard möglich ist. Type Assertions an externen Grenzen sparsam halten und möglichst durch geprüfte Daten oder generierte Typen ersetzen.

## 4. Context- und Provider-Regeln

### Wann ein Context sinnvoll ist

Ein Context ist für fachlichen Zustand geeignet, wenn mehrere Komponenten innerhalb eines klaren Bereichs dieselben Daten oder Operationen benötigen. Beispiele aus der App:

| Context                | Gehört hinein                                                     | Beispiel                                                                 |
| ---------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `AuthContext`          | Session, Auth-Ladezustand, An-/Abmelden                           | Die App-Grenze und Navigation lesen die Session.                         |
| `UserContext`          | aktuelles Profil, gemeinsam verwendete Profile, Profiloperationen | Profilseite und Zuweisungsauswahl nutzen Profildaten.                    |
| `BoardOverviewContext` | Liste und Operationen der Boards                                  | Übersichtsseite und Detailbereich benötigen Boardtitel bzw. Umbenennung. |
| `BoardDetailsContext`  | aktives Board, Columns/Threads und Detailoperationen              | Detailseite und ihre Dialoge bearbeiten dasselbe Board.                  |

Keinen Context für jeden einzelnen Wert oder ausschließlich für lokale Interaktionen anlegen. Ein Context ist auch kein Sammelplatz für sämtliche Anwendungsdaten: getrennte Domänen erhalten getrennte Contexts und klare Provider-Grenzen.

### Vertragsregeln

Jeder fachliche Context sollte:

1. Einen benannten, konkreten Werttyp deklarieren, der Zustand und erlaubte Operationen beschreibt.
2. Mit `createContext<T | undefined>(undefined)` angelegt werden.
3. Einen benannten Provider exportieren, der `{ children }` entgegennimmt.
4. Einen benannten Hook wie `useBoardOverview()` exportieren.
5. Im Hook einen verständlichen Fehler werfen, wenn der Context außerhalb des Providers benutzt wird.
6. Nur die öffentliche Fach-API verfügbar machen. Komponenten sollen nicht beliebig `dispatch` aufrufen.
7. Laden, Fehler und leere Daten getrennt darstellen, wenn diese Zustände fachlich verschieden sind.

Das folgende generische Muster ist auf eine neue Domäne anzupassen:

```tsx
import { createContext, useContext, useReducer, type ReactNode } from 'react';
import type { Project, ProjectId } from '@/types/project';
import {
  createProject as createProjectRecord,
  deleteProject as deleteProjectRecord,
} from '@/services/projectService';

type ProjectAction =
  | { type: 'SET_PROJECTS'; payload: Project[] }
  | { type: 'ADD_PROJECT'; payload: Project }
  | { type: 'DELETE_PROJECT'; payload: { projectId: ProjectId } };

interface ProjectContextValue {
  projects: Project[];
  addProject: (name: string) => Promise<Project>;
  deleteProject: (projectId: ProjectId) => Promise<void>;
}

const ProjectContext = createContext<ProjectContextValue | undefined>(undefined);

function projectReducer(state: Project[], action: ProjectAction): Project[] {
  switch (action.type) {
    case 'SET_PROJECTS':
      return action.payload;
    case 'ADD_PROJECT':
      return [...state, action.payload];
    case 'DELETE_PROJECT':
      return state.filter((project) => project.id !== action.payload.projectId);
  }
}

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projects, dispatch] = useReducer(projectReducer, []);

  async function addProject(name: string) {
    const project = await createProjectRecord(name);
    dispatch({ type: 'ADD_PROJECT', payload: project });
    return project;
  }

  async function deleteProject(projectId: ProjectId) {
    await deleteProjectRecord(projectId);
    dispatch({ type: 'DELETE_PROJECT', payload: { projectId } });
  }

  return (
    <ProjectContext.Provider value={{ projects, addProject, deleteProject }}>
      {children}
    </ProjectContext.Provider>
  );
}

export function useProjects() {
  const context = useContext(ProjectContext);
  if (!context) {
    throw new Error('useProjects muss innerhalb des ProjectProvider laufen');
  }
  return context;
}
```

### Zustand und Reducer

- `useReducer` eignet sich für zusammengehörige fachliche Zustandsübergänge, besonders bei verschachtelten Daten oder mehreren Änderungsarten.
- Actions sind als diskriminierte Union typisiert. Jede Action beschreibt eine konkrete Zustandsänderung und führt nur die dafür nötigen Daten mit.
- Reducer sind synchron und rein: keine Netzwerkaufrufe, Seiteneffekte, Mutationen oder React-Hooks im Reducer.
- Arrays und Objekte werden unveränderlich aktualisiert. Andere Felder und Einträge bleiben erhalten.
- `dispatch` bleibt intern im Provider. Der Context bietet verständliche Fachoperationen wie `addThread` statt generischer UI-Aktionen.
- Einfacher Zustand wie `isLoading` oder `loadError` kann mit `useState` gehalten werden, wenn ein Reducer dafür keinen erkennbaren Vorteil bringt.
- Zustand darf nicht redundant in mehreren Contexts oder Komponenten gehalten werden, wenn es eine eindeutige Quelle der Wahrheit geben kann.

### Asynchrone Operationen und Konsistenz

Für persistierte Änderungen gilt standardmäßig:

```text
UI-Ereignis
  → Context-Operation
    → Service / Datenbank
      → Fehler? Promise wird abgelehnt, lokaler Zustand bleibt unverändert
      → Erfolg: typisiertes Ergebnis oder Erfolg bestätigen
    → Context aktualisiert den lokalen Zustand
  → UI zeigt Erfolg oder Fehler
```

Ein Context kann das Muster so umsetzen:

```tsx
async function renameProject(projectId: ProjectId, title: string) {
  const updatedProject = await renameProjectRecord(projectId, title);
  dispatch({ type: 'RENAME_PROJECT', payload: updatedProject });
}
```

Wenn der Service `Promise<void>` zurückgibt, kann nach dem erfolgreichen `await` eine passende lokale Action ausgeführt werden. Bei Fehlern darf die lokale UI nicht so aussehen, als wäre die Änderung erfolgreich gespeichert worden. Fehler werden entweder im Context erfasst und als `error`-Zustand angeboten oder an die aufrufende UI weitergeworfen; die Wahl muss pro Operation klar sein.

Optimistische Updates sind nur sinnvoll, wenn die UX sie erfordert und ein Rollback oder eine erneute Synchronisierung definiert ist. Sie sind nicht der Standard.

### Laden und Lebenszyklus

- Ladezustände sollen den tatsächlichen Zustand ausdrücken. Unbekannt, leer, läd und fehlgeschlagen sind nicht dasselbe.
- Ein `refresh...`-Callback erhält `useCallback`, wenn er als Effect-Abhängigkeit dient oder über Context geteilt wird und dadurch sonst unnötige erneute Effects auslösen könnte.
- Effects deklarieren alle verwendeten Abhängigkeiten vollständig.
- Asynchrone Effects behandeln verspätete Ergebnisse bei unmount oder Identitätswechsel. Ergebnisdaten sollen an die User-/Entity-ID gebunden sein, für die sie geladen wurden.
- Keine nicht behandelten Promises in Effects: entweder `await` in einer inneren Funktion mit Fehlerbehandlung oder bewusst `void` nur für eine Operation, deren Fehler intern zuverlässig behandelt wird.
- Context-Zustand wird nicht unnötig beim Rendern aus einem anderen Context kopiert. Falls zwei Datenquellen zusammengesetzt werden, muss die Synchronisationsregel ausdrücklich sein, wie im Detailbereich: Route-Loader liefert Columns, die Boardübersicht liefert Titel und ID.
- Wenn viele unabhängige UI-Teile durch häufig wechselnde Context-Werte unnötig rendern, den Context aufteilen oder `value` stabilisieren. Nicht vorsorglich memoizieren, ohne ein konkretes Problem.

### Provider-Komposition und Scope

- Provider werden so nah wie möglich an den Bereich gesetzt, der sie benötigt, aber hoch genug, damit alle Verbraucher denselben Zustand teilen.
- Globale technische Provider (Theme, Tooltip) umschließen die App.
- Authentifizierte Fachprovider werden nur für angemeldete Nutzer gemountet.
- Route- oder entity-spezifische Provider sitzen an der entsprechenden Route, nicht global, wenn ihr Zustand nur dort gebraucht wird.
- Abhängigkeiten bestimmen die Reihenfolge: Provider A steht außen, wenn Provider B den Hook von A aufruft.
- Keine versteckte Provider-Erwartung: Ein fehlender Provider soll früh und mit Kontextfehler auffallen, statt einen leeren Dummy-Zustand zurückzugeben.

## 5. Datenfluss an einem konkreten Beispiel

Beim Hinzufügen eines Threads in einem Board:

1. `BoardDetail` erhält `addThread` über `useBoardDetails()`.
2. Das Formular/Dialog validiert Benutzereingaben und ruft den Callback auf.
3. `BoardDetailsProvider.addThread` prüft fachliche Vorbedingungen (aktives Board vorhanden).
4. Der Provider ruft `createThread` in `boardService.ts` auf.
5. Der Service schreibt die Daten in Supabase, prüft den Fehler und bildet die Antwort in `BoardThread` um (z. B. Datum-String zu `Date`).
6. Erst nach erfolgreicher Antwort dispatcht der Provider `ADD_THREAD`.
7. Der Reducer ergänzt den Thread unveränderlich in der richtigen Column.
8. Der Context-Verbraucher rendert den aktualisierten Zustand.

Die UI kennt dabei weder Tabellennamen noch Supabase-Abfragesyntax. Der Service kennt keine Dialoge und der Reducer kennt kein Netzwerk.

## 6. Fehlerbehandlung und UI-Zustände

- Datenzugriffsfehler werden im Service nicht verschluckt. Supabase-Fehler werden geworfen oder gezielt in einen dokumentierten, typisierten Ergebniswert übersetzt.
- Der Context kann einen Fehler für gemeinsames Laden in `loadError` halten oder eine Mutation ablehnen lassen. Keine Operation darf gleichzeitig wie ein Erfolg aussehen und den Fehler verstecken.
- Seiten/Formulare fangen Fehler an einer UI-Grenze ab, zeigen eine verständliche Meldung und blockieren während der Speicherung gegebenenfalls doppelte Anfragen.
- Technische Details dürfen geloggt werden, aber die Nutzeroberfläche zeigt eine verständliche Nachricht.
- `finally` setzt Status wie `isLoading` oder `isSaving` zuverlässig zurück.
- Fehlende Daten, leere Listen, Ladezustände und Fehlerzustände werden explizit gerendert.
- Nicht pauschal `catch` verwenden, um einen leeren Array- oder Null-Erfolg zu erzeugen. Ein Fallback ist nur korrekt, wenn „nicht vorhanden“ fachlich ein valider Zustand ist.

## 7. Benennung und Importkonventionen

- Context-Dateien nach Fachbereich benennen: `<Domain>Context.tsx`.
- Provider-Komponenten benennen: `<Domain>Provider` oder gemäß dem bestehenden konkreten Namen (`UserContextProvider`).
- Consumer-Hooks mit `use` benennen: `useAuth`, `useUserContext`, `useBoardDetails`.
- Service-Funktionen mit fachlichen Verben benennen: `get`, `create`, `update`/`rename`, `remove`/`delete`.
- Action-Namen in Reducern als klare Konstanten schreiben, z. B. `ADD_THREAD`, `SET_BOARDS`.
- Frontend-Felder in camelCase, Datenbankfelder entsprechend dem Schema. Mapping geschieht zentral im Service.
- Vor einer neuen Hilfsfunktion oder Abstraktion zuerst prüfen, ob im Projekt bereits ein entsprechendes Muster existiert.
- Den vorhandenen Importstil (Alias `@/` für `src`, relative Imports innerhalb eng verwandter Dateien) beibehalten.

## 8. Neue Funktion in einem anderen Thema ergänzen

Beim Start eines neuen Projekts dieses Regelwerk als Architekturvorgabe verwenden und fachliche Begriffe konsequent austauschen:

1. **Domänenmodell festlegen:** Welche Hauptentitäten, IDs, Beziehungen und Formulardaten gibt es?
2. **Datenquelle definieren:** Welcher Service liest und schreibt jede Entität? Welche Datenbankfelder müssen in Frontend-Typen gemappt werden?
3. **Zuständigkeit zuordnen:** Ist ein Wert nur lokaler UI-Zustand, route-spezifische Loader-Daten oder geteilter fachlicher Zustand?
4. **Context-Grenzen ziehen:** Pro klar umrissener geteilter Domäne ein Context-Vertrag, Provider und Guard-Hook. Abhängige Provider korrekt schachteln.
5. **Route und UI bauen:** Route-/Loader-Konfiguration in der App, Seiten unter `pages/`, zusammengesetzte UI unter `components/`.
6. **Datenfluss vervollständigen:** UI → Context-Operation → Service → gemapptes Ergebnis → lokaler Reducer-/State-Übergang.
7. **Zustände und Fehler vervollständigen:** Loading, leer, Error, Validierung, Speichern und Erfolg sichtbar behandeln.
8. **Überprüfen:** Typen, Build/Typecheck und Lint ausführen; relevante bestehende Muster und Routen testen.

### Übertragbares Beispiel: Context für eine neue Domäne

Angenommen, ein neues Programm verwaltet Rezepte statt Boards. Begriffe werden ersetzt, die Verantwortungsgrenzen bleiben:

```text
RecipeOverviewProvider
  ├─ recipes: Recipe[]
  ├─ refreshRecipes()
  ├─ createRecipe(input): Promise<Recipe>
  ├─ renameRecipe(id, title): Promise<void>
  └─ deleteRecipe(id): Promise<void>

RecipeDetailProvider (nur an Route recipe/:recipeId)
  ├─ activeRecipe: Recipe | null
  ├─ addIngredient(recipeId, ingredient): Promise<Ingredient>
  ├─ updateIngredient(id, changes): Promise<void>
  └─ removeIngredient(id): Promise<void>
```

`RecipeDetailProvider` sollte nur dann auf `RecipeOverviewProvider` zugreifen, wenn die Detailansicht tatsächlich gemeinsame Übersichtsmetadaten braucht. Andernfalls ist es sauberer, alle nötigen Detaildaten über den Route-Loader zu laden. Keine Provider-Abhängigkeit nur zur Bequemlichkeit einführen.

Beispielhafte Service-Grenze:

```ts
// recipeService.ts: keine React- oder UI-Abhängigkeit
export async function createRecipe(input: RecipeFormData): Promise<Recipe> {
  const { data, error } = await getSupabaseClient()
    .from('Recipe')
    .insert({ title: input.title.trim() })
    .select('id, title')
    .single();

  if (error) throw error;

  return {
    id: data.id,
    title: data.title,
    ingredients: [],
  };
}
```

Die konkrete Abfrage und die Typen müssen natürlich zum tatsächlichen Schema der neuen App passen. Das Beispiel soll die Schichtengrenze zeigen, nicht eine bestimmte Datenbankstruktur vorschreiben.

## 9. Qualitätscheck vor Abschluss einer Änderung

- [ ] UI-Komponenten enthalten keine direkten Datenbankabfragen.
- [ ] Neue fachliche Services sind typisiert, prüfen Fehler und mappen externe Daten an einer klaren Stelle.
- [ ] Geteilter Zustand hat genau einen zuständigen Context; rein lokaler UI-Zustand bleibt lokal.
- [ ] Context-Hook wirft außerhalb seines Providers einen hilfreichen Fehler.
- [ ] Provider sind korrekt geschachtelt und nur im notwendigen Scope eingebunden.
- [ ] Reducer-Änderungen sind unveränderlich, synchron und vollständig typisiert.
- [ ] Persistierte Mutationen aktualisieren lokalen Zustand erst nach bestätigtem Erfolg (außer bei ausdrücklich implementierter optimistischer Strategie).
- [ ] Lade-, Fehler-, Leer- und Erfolgszustände sind berücksichtigt.
- [ ] Async-Effects sind gegen verspätete Ergebnisse und Identitätswechsel abgesichert.
- [ ] Bestehende Routen, Nutzerfluss und relevante UI-Verhalten bleiben erhalten.
- [ ] Projektprüfungen sind ausgeführt. Für dieses Repository: `npm run typecheck`, `npm run lint` und bei Bedarf `npm run build`.

## 10. SplitFix/Kostenteiler-spezifische Architekturregeln

- **Registrierung:** `AuthScreen` erfasst bei der Registrierung einen verpflichtenden Anzeigenamen. `authService.ts` validiert und speichert ihn bei Supabase Auth als `user_metadata.display_name`, auch wenn bei der Registrierung noch keine Session vorliegt. Die Anmeldung per Magic-Link erstellt keine neuen Konten.
- **Gruppenübersicht und Administration:** Gruppen- und Mitgliederabfragen laufen über `groupService.ts`, der geteilte Gruppenstatus über `GroupOverviewContext`. Die angezeigte aktuelle Mitgliederzahl wird anhand von `get_group_members` ermittelt; entfernte Datensätze bleiben für Historie und Zuordnungen erhalten, werden aber aus der Zahl ausgeschlossen. Admin-Schreibaktionen werden durch Supabase-RPC-Funktionen autorisiert und in Transaktionen ausgeführt; RLS schützt den lesenden und direkten Datenbankzugriff. Admin-Buttons in der Oberfläche ersetzen niemals die serverseitige Rechteprüfung.
- **Passwort-Recovery:** Der Auth-Callback `type=recovery` wird vor den geschützten App-Seiten abgefangen und in `PasswordRecovery` verarbeitet. E-Mail-Versand und Passwortänderung laufen über `authService.ts` und den zentralen Supabase-Client; ungültige Links und API-Fehler werden sichtbar dargestellt.
- **Gruppenarchivierung:** Gruppen-Admins können eine Gruppe archivieren. Archivierte Gruppen bleiben für alle bisherigen Mitglieder sechs Monate lesbar, sind serverseitig schreibgeschützt und werden danach durch einen täglichen `pg_cron`-Job mitsamt abhängigen Daten gelöscht. Die Archivierungszeit wird in `groups.archived_at` gespeichert. Der Zugriff auf archivierte Gruppen und ihre Archivierungsaktion laufen über autorisierte Gruppenfunktionen.
- **Ausgabenlisten:** Listen liegen in `expense_lists` und sind über RLS nur für Mitglieder der zugehörigen Gruppe lesbar. `ExpenseListContext` stellt die Listenoperationen der Oberfläche bereit; `listService.ts` übernimmt den Datenbankzugriff. Die `ExpenseLists`-Seite zeigt offene und abgeschlossene Listen standardmäßig; vollständig bezahlte Listen werden nur bei aktiviertem Filter geladen. Gruppen-Admins können dort neue Listen erstellen; die Datenbankfunktion prüft die Berechtigung zusätzlich serverseitig. Der Status verläuft ausschließlich von `open` über `completed` zu `isPaid`; ein separates Zahlungs-Boolean gibt es nicht. Der Abschluss erzeugt in `expense_list_payments` dauerhaft gespeicherte Erstattungsvorschläge. Deren Bestätigung ist einzeln nur der empfangenden Person oder einem Gruppen-Admin erlaubt; nach der letzten Bestätigung wechselt die Liste automatisch zu `isPaid`. Gibt es keine Erstattungen, erfolgt dieser Wechsel bereits beim Abschluss. Ein Klick auf den Listennamen öffnet `ExpenseListDetail` (Kopf mit Status und Datumsangaben, darunter die Positionen mit Zahler und Summe); `GroupOverview` hält dafür `selectedList`.
- **Listenstatus und Erstattungen:** Admins können abgeschlossene Listen über `mark_expense_list_paid` samt aller offenen Erstattungen direkt als bezahlt markieren. Einzelne Erstattungen können weiterhin vom Empfänger oder einem Admin bestätigt werden; nach der letzten Bestätigung wechselt die Liste automatisch zu `isPaid`. Mitglieder ohne Admin-Rolle können keine Gesamtmarkierung vornehmen.
- **Positionen:** Positionen liegen in `expense_items` (Betrag als `amount_cents`, Zahler als `paid_by_member_id` auf `group_members`) und sind über RLS nur für Mitglieder der Gruppe lesbar. Aufteilungsregeln pro Position liegen in `item_split`; optionale Gruppenstandards liegen in `group_split_defaults`. Gespeichert und validiert wird ausschließlich über `security definer`-RPCs mit `set search_path = ''`. Die vorhandenen Positionsprüfungen für Rechte, Archivstatus, Listenstatus `open`, Namenslänge, Betrag und Zahler bleiben serverseitig wirksam; Aufteilungen prüfen zusätzlich Mitgliederzugehörigkeit, Modus, Prozentgesamtsumme und Festbeträge. Die Oberfläche blendet Anlegen-, Bearbeiten-, Löschen- und Aufteilungsaktionen anhand von `getItemAccess` im `ExpenseListContext` aus; das ist kein Ersatz für die Datenbankprüfung. Kommentare liegen in `expense_items.comment`, werden beim Bearbeiten gemeinsam mit den übrigen Positionsdaten über `update_expense_item_hierarchical` gespeichert und bei nicht leerem Text in der Listenansicht markiert; Bons mit kommentierten Unterpositionen erhalten zusätzlich ein gestricheltes Kommentarsymbol. Im Positionendialog wird der Status „Gruppenverteilung“ oder „Individuelle Verteilung“ aus dem Vergleich der aktuellen Regel mit dem Gruppenstandard ermittelt; eine Umschaltung zwischen beiden gibt es nicht. Löschen erfordert eine Bestätigung, Bearbeiten und Aufteilen erfolgen im Positionendialog. `itemService.ts` und `groupService.ts` übernehmen Datenbankzugriffe. Beträge laufen im Frontend als ganze Cent; Umrechnung und Formatierung liegen in `src/lib/money.ts` (`parseAmountToCents`, `formatCents`). Die Hierarchie Bon/Unterposition liegt in derselben Tabelle (`is_receipt`, `parent_item_id` mit `on delete cascade`), gespeichert über `create_expense_item_hierarchical` und `update_expense_item_hierarchical`; die Gruppierung, Summen und der Bon-Rest werden in `src/lib/itemHierarchy.ts` berechnet. Die centgenaue Aufteilungsberechnung liegt in `src/lib/expenseSplit.ts`. Datenbankfehler werden zentral in `src/lib/errorMessage.ts` ins Deutsche übersetzt; neue Datenbankmeldungen müssen dort ergänzt werden.
- **Toasts:** Kurze Erfolgsmeldungen erscheinen über die gemeinsame Komponente `src/components/ui/toast.tsx` oben mittig mit dunkelblauem Hintergrund (bewusst nicht Teil der grünen Markenpalette, damit er sich abhebt), blenden sich nach vier Sekunden aus und sind manuell schließbar. Fehlgeschlagene Aktionen erscheinen als Toast mit rotem Hintergrund (`variant="error"`, `role="alert"`, sieben Sekunden sichtbar). Dauerhafte Zustände wie Ladefehler mit „Erneut versuchen“ und Fehler im geöffneten Dialog bleiben inline im jeweiligen Kontext sichtbar. Die Auth-Ansicht behält ihre Inline-Hinweise, da diese Anweisungen (z. B. E-Mail bestätigen) dauerhaft lesbar sein müssen.
- **Hauptnavigation und Freundesliste:** Die Anwendung bietet ihre Navigation global über das anklickbare Branding im gemeinsamen Header an. „Gruppen“ ist der erste Menüpunkt; die private Freundesliste ist unabhängig von einer Gruppenauswahl erreichbar und verwaltet ausschließlich die Kontakte des angemeldeten Nutzers.
- **Gruppenmitglieder und bestehende Einladungen:** Neue Gruppenmitglieder werden über `add_group_member` atomar und serverseitig autorisiert hinzugefügt. Ist die bestätigte E-Mail bereits registriert, wird das Mitglied direkt verknüpft; ansonsten bleibt es ohne Einladungstoken ausstehend. `link_pending_group_members` verknüpft ausstehende Datensätze beim Laden der Gruppenübersicht mit einem Konto, wenn dessen bestätigte E-Mail exakt übereinstimmt; die Mitglieds-ID und damit verbundene Referenzen bleiben erhalten. Bereits bestehende Einladungslinks bleiben über `get_group_invitation` und `accept_group_invitation` nutzbar. Neue Einträge versenden weder Links noch E-Mails; die App-Adresse kann manuell geteilt werden.
- **Bonverarbeitung:** Offene Bon-Köpfe verwenden `expense_items.processing_status`; nur ein offener Bon-Kopf darf vorläufig `amount_cents = 0` haben. `itemService.ts` legt ihn über einen autorisierten RPC an und lädt Bilddateien oder PDFs im vorhandenen `list_id/receipt_id__...`-Storage-Schema hoch. PDFs mit bis zu drei Seiten werden clientseitig mit PDF.js in JPEG-Seitenbilder gerendert; Original-PDF und Seitenbilder bleiben im Storage, damit die Edge Function die Seiten gemeinsam an das Vision-Modell senden und bei einem Retry erneut erzeugen kann. Die Function vergleicht den Originalpfad mit dem autorisierten Datenbankwert und prüft die Seitenpfade anhand von Listen- und Bon-ID. Sie authentifiziert den Nutzer und hält den Provider-Key ausschließlich serverseitig. Providerfehler erhalten Belegdatei und Bon für einen Retry auf derselben Position. Der bei `retry_required` gestartete Drei-Minuten-Cooldown wird in `receipt_retry_started_at` gespeichert und bleibt beim manuellen Abschließen erhalten, sodass auch die spätere KI-Vorschau nur nach Ablauf desselben Cooldowns möglich ist. Wird ein Gesamtbetrag erkannt, speichert ein transaktionaler RPC Bon und erkannte Unterpositionen auch dann, wenn deren Summe abweicht; die Abweichung wird als Warnung ausgegeben. Nur wenn kein verlässlicher Gesamtbetrag erkannt wurde, bleibt der Bon offen und kann manuell abgeschlossen werden. Ein KI-Vorschlag für einen manuell abgeschlossenen Bon wird erst nach Vorschau und Bestätigung über einen transaktionalen RPC übernommen.
- **Offene Bons und Abrechnung:** `isOpenReceipt` prüft den Receipt-Status und nicht den Betrag. Offene Bons erscheinen mit Status, Belegdatei sowie Upload-, Retry- und Betragseingabeaktionen; sie werden nicht als normale Ausgabe, Split, PDF-Position oder Transferquelle behandelt. `SettlementSection` schließt sie aus der Berechnung aus und blockiert den Abschluss sichtbar; die Datenbank schützt den Abschluss zusätzlich.
- **Aufteilungsvalidierung:** Die reine Berechnung liegt in `src/lib/expenseSplit.ts` und ist unabhängig von UI und Datenbank testbar. Prozentanteile werden in Schritten von 0,01 % eingegeben und müssen zusammen genau 100 % ergeben; Rundungsreste werden centgenau verteilt. Bei gleichmäßiger Aufteilung werden Rundungs-Cents stabil pseudozufällig anhand eines Positions-Seeds rotiert, sodass keine Person durch eine feste Sortierung dauerhaft bevorzugt wird. Feste Beträge dürfen den Positionsbetrag nicht überschreiten; nicht zugewiesene Beträge werden über den Parent- oder Gruppenstandard verteilt. Im Positionendialog wird der Gegenanteil bei genau zwei Gruppenmitgliedern automatisch als Cent-Rest des zuletzt bearbeiteten festen Betrags berechnet. Ohne konfigurierten Gruppenstandard wird gleichmäßig auf alle Gruppenmitglieder verteilt.
- **Parent-Abrechnung, Zahler und Verteilungsschlüssel:** Ein Bon/Positionsparent ist ein Summen-Container und darf nicht zusätzlich zu seinen Unterpositionen als Kostenposition zählen. „Aufgeteilt“ ordnet Unterpositionen abwechselnd den Gruppenmitgliedern zu und erzeugt markierte positive bzw. negative Zahler-Ausgleichspositionen, damit die Zahlung gleichmäßig verteilt ist; diese Positionen sind nicht manuell bearbeitbar und werden beim Wechsel zu einem festen Zahler atomar entfernt. Bei diesem Wechsel erhalten Parent und Unterpositionen denselben festen Zahler. Eine normale Einzelposition kann über den transaktionalen RPC `split_expense_item` in einen Bon-Kopf mit Unterpositionen umgewandelt werden; geänderte Formularwerte werden zuvor über den bestehenden Positionsspeicherpfad persistiert. Ausgleichspositionen (`is_payer_allocation`) dienen der Abrechnung und erscheinen nicht als normale Ausgaben. Bei älteren Bons mit festem Zahler werden Parent-Zahler und -Aufteilungsschlüssel ausschließlich auf den verbleibenden Restbetrag angewandt. Einzelpositionen ohne Parent verwenden den Gruppenstandard-Aufteilungsschlüssel; bei neu erstellten Gruppen ist dieser standardmäßig eine gleichmäßige Aufteilung auf alle Mitglieder.
- **Entfernte Zahler:** Betroffene offene Positionen sollen beim Entfernen eines Mitglieds transaktional umgewandelt und ihre Kostenanteile centgenau erhalten werden; abgeschlossene Listen bleiben unverändert. Laut aktuellem Supabase-Stand unterstützt die Datenbank-Abrechnung negative Positionen. Ob der aktuelle Entfernungs-RPC negative betroffene Positionen und überfüllte Bons zulässt, ist nicht geprüft. Die SQL-Tests unter `supabase/tests` sind ausschließlich für eine leere, isolierte Testdatenbank bestimmt, nicht für das Supabase-Projekt.
- **Listenansicht, Suche und PDF-Druckbild:** Positionen ohne Parent werden in der aufklappbaren UI-Gruppe „Sonstiges“ dargestellt. Die Volltextsuche steht direkt in der Listenansicht; Ansichts- und Sortieroptionen bleiben im Popover. Treffer von Unterpositionen enthalten den Parent-Bezug, damit die Bon-Herkunft sichtbar bleibt. Das clientseitige PDF-Druckbild wird in `src/lib/expenseListPdf.ts` aus typisierten Listen- und Aufteilungsdaten erzeugt. Hauptpositionen enthalten die aggregierten Summen. Unterpositionen werden eingerückt zusätzlich gezeigt, wenn ihr Zahler oder ihre Aufteilungsregel von der Hauptposition abweicht; sie sind als im Gesamtbetrag enthalten gekennzeichnet und werden nicht erneut summiert. Das Druckbild bietet Datum-Sortierung mit dem ältesten Beleg zuerst sowie Alphabet-Sortierung. Zwischensummen enthalten ausschließlich Hauptpositionen und deren bereits aggregierte Mitgliederanteile: bei Datumssortierung je ISO-Kalenderwoche, alphabetisch je Name ab fünf Positionen (ohne Berücksichtigung der Groß-/Kleinschreibung) und für die übrigen Positionen in Zehnerblöcken einschließlich Rest, auch über Namensgruppen hinweg. Gruppenmitglieder werden als Kostenspalten von links nach rechts ausgegeben. Unter der Auflistung erklärt eine Abrechnung pro Person Zahlung, Kostenanteil und Saldo sowie die daraus folgenden Rückzahlungen.
- **Ausgleichsberechnung:** Die Ermittlung von Nettosalden und konsolidierten Erstattungszahlungen gehört in eine UI-unabhängige, testbare Fachfunktion (`src/lib/settlement.ts`, `calculateSettlement`). Sie erhält geleistete Zahlungen und die über `item_split` ermittelten Kostenanteile (alle Regeln einer Liste kommen über die RPC `get_list_split_rules`), liefert nachvollziehbare Nettosalden und möglichst wenige Zahlungsvorschläge zurück (größter Gläubiger wird mit größtem Schuldner verrechnet). Beim Abschluss übergibt die Oberfläche diese Vorschläge an `complete_expense_list(uuid, jsonb)`; der RPC berechnet sie aus `expense_items`, `item_split` und `group_split_defaults` unabhängig erneut und speichert sie nur bei exakter Übereinstimmung. Bons zählen nur mit ihrem unverteilten Rest, Unterpositionen jeweils separat; gleichmäßige, prozentuale und feste Aufteilungen verwenden dieselben Cent-Rundungsregeln wie das Frontend. `ExpenseListDetail` zeigt den ausklappbaren Abrechnungsbereich und bestätigt gespeicherte Zahlungen einzeln; das darf nur die empfangende Person oder ein Gruppen-Admin. Beträge in Vorschlägen und gespeicherten Erstattungen lassen sich ohne Währungssymbol im deutschen Zahlenformat in die Zwischenablage kopieren.
- **Wiederkehrende Listen:** Eine neu erzeugte Periode übernimmt Positionen, Beträge und Aufteilungsschlüssel der letzten Periode als bearbeitbare Ausgangswerte. Der automatische Abschluss einer Periode berechnet Zahlungsvorschläge, setzt aber keine tatsächlichen Erstattungen als bezahlt. Die Zahlungsbestätigung bleibt ein separater, berechtigungsgeprüfter Vorgang.
- **Berechtigungen:** UI-Steuerelemente werden passend zur Gruppenrolle und den konfigurierten Rechten angezeigt. Admins können Anlegen, Bearbeiten, Löschen, Aufteilungsänderungen und Kassensturz für normale Mitglieder separat freigeben; nicht freigegebene Aktionen bleiben Admins vorbehalten. Die tatsächliche Durchsetzung erfolgt zusätzlich server- bzw. datenbankseitig, insbesondere durch Supabase RLS und geprüfte Rollen-/Rechtebedingungen; ausgeblendete UI-Elemente allein sind keine Zugriffskontrolle.
