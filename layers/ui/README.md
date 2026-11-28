# Layer `ui` – Gestaltung und Shell

KERN UX (`@kern-ux/native`, lokal gebündelt), Basiskomponenten, App-Shell und Theming.

- **Komponenten** (`app/components/Ui*.vue`): Button, Input, Textarea, Select, Checkbox, Alert, Badge,
  Card, Dialog, Tabs, EmptyState, PageHeader, Pagination, Loader, Markdown, Toaster, PlannedModule,
  RadarChart, Kanban, ListEditor, Icon. Sie kapseln das KERN-Markup samt Beschriftung, Hinweis und Fehlertext.
- **Kanban** (`UiKanban`, reine Logik in `shared/kanban.ts`): Spalten mit Karten, verschiebbar per
  Ziehen, per Auswahlfeld je Karte (WCAG 2.5.7) und per Tastatur, mit Ansagen in einer Live-Region.
  Verschiebt sofort und rollt zurück, wenn `save` fehlschlägt; `readonly` zeigt nur an, `locked`
  nennt Spalten ohne Ablage (z. B. „Ohne Phase“). Slots `title` und Standard für den Karteninhalt.
  Genutzt vom Berater-CRM (`CrmKanban`) und von der Pipeline der Teams (`LeadsBoard`).
- **Listen-Editor** (`UiListEditor`): geordnete Namensliste (z. B. die Spalten eines Kanbans)
  umbenennen, per Schaltflächen umsortieren, ergänzen, entfernen; `validate()` markiert leere und
  doppelte Namen am Feld. `planColumns` (`shared/kanban.ts`) berechnet daraus die Änderungen.
  Genutzt für die Betreuungsphasen (Admin) und die Pipeline der Teams.
- **Shell** (`app/layouts/default.vue`, `app/components/shell/*`): Kopfzeile, rollenbasierte Navigation
  aus der Modul-Registry, Sprunglink, Fokus auf den Inhalt nach Navigation.
- **Seiten:** Start (`/`, Widgets der Module), Anmeldung, Impressum, Datenschutz.
- **Styles** (`app/assets/css/app.css`): nur Design-Tokens (`--kern-*`, `--gp-*`), keine Inline-Styles.
  Diagrammfarben `--gp-series-1/2` sind ein geprüftes Paar und nicht die Organisationsfarbe.
- **Theming:** `useTheme()` bindet `/api/branding/theme.css` ein; die Version in der URL ändert sich
  beim Speichern des Erscheinungsbilds.
- **Icons** (`app/utils/icons.ts`): Material Symbols als SVG. Neues Icon = eine Importzeile.
- **Tests:** `app/plugins/hydrated.client.ts` setzt `html[data-hydrated]`, sobald die Seite bedienbar ist.

Offen: Dunkelmodus (siehe `BACKLOG.md` L4).
