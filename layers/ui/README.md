# Layer `ui` – Gestaltung und Shell

KERN UX (`@kern-ux/native`, lokal gebündelt), Basiskomponenten, App-Shell und Theming.

- **Komponenten** (`app/components/Ui*.vue`): Button, Input, Textarea, Select, Checkbox, Alert, Badge,
  Card, Dialog, Tabs, EmptyState, PageHeader, Pagination, Loader, Markdown, Toaster, PlannedModule,
  RadarChart, Icon. Sie kapseln das KERN-Markup samt Beschriftung, Hinweis und Fehlertext.
- **Shell** (`app/layouts/default.vue`, `app/components/shell/*`): Kopfzeile, rollenbasierte Navigation
  aus der Modul-Registry, Sprunglink, Fokus auf den Inhalt nach Navigation.
- **Seiten:** Start (`/`, Widgets der Module), Anmeldung, Impressum, Datenschutz.
- **Styles** (`app/assets/css/app.css`): nur Design-Tokens (`--kern-*`, `--gp-*`), keine Inline-Styles.
  Diagrammfarben `--gp-series-1/2` sind ein geprüftes Paar und nicht die Organisationsfarbe.
- **Theming:** `useTheme()` bindet `/api/branding/theme.css` ein; die Version in der URL ändert sich
  beim Speichern des Erscheinungsbilds.
- **Icons** (`app/utils/icons.ts`): Material Symbols als SVG. Neues Icon = eine Importzeile.
- **Tests:** `app/plugins/hydrated.client.ts` setzt `html[data-hydrated]`, sobald die Seite bedienbar ist.

Offen: `readonly` für `UiInput`, Pfeil-Icons, Dunkelmodus (siehe `BACKLOG.md` T8, L4).
