import type { ArticleAudience, ArticleStatus, ArticleType } from '../../shared/schemas'

/**
 * Demo content for the knowledge base. Original texts, deliberately cautious
 * about facts that change (funding conditions, deadlines): they point to the
 * official sources instead.
 */

export interface SeedArticle {
  title: string
  category: string | null
  type?: ArticleType
  status?: ArticleStatus
  audience?: ArticleAudience
  summary: string
  tags: string[]
  url?: string
  links: Array<{ dimensionKey: string; levelMin: number; levelMax: number }>
  body: string
}

export interface SeedCategory {
  name: string
  description: string
}

export const NORDSTADT_CATEGORIES: SeedCategory[] = [
  {
    name: 'Kunden & Markt',
    description: 'Zielgruppen verstehen, Annahmen prüfen, Markt einschätzen',
  },
  { name: 'Geschäftsmodell & Preise', description: 'Vom Nutzenversprechen zum tragfähigen Modell' },
  { name: 'Technologie & Produkt', description: 'Reifegrade, Prototypen und Produktentwicklung' },
  { name: 'Recht & Schutzrechte', description: 'Patente, Marken, Erfindungen an der Hochschule' },
  {
    name: 'Team & Organisation',
    description: 'Rollen, Anteile und Zusammenarbeit im Gründungsteam',
  },
  { name: 'Finanzierung & Förderung', description: 'Finanzierungsformen, Förderprogramme, Pitch' },
]

export const NORDSTADT_ARTICLES: SeedArticle[] = [
  {
    title: 'Kundeninterviews führen: Leitfaden',
    category: 'Kunden & Markt',
    summary:
      'Wie du mit zehn bis fünfzehn Gesprächen herausfindest, ob dein Problem für Kund:innen wirklich wichtig ist – ohne die Antworten zu beeinflussen.',
    tags: ['Kundeninterviews', 'Validierung', 'Zielgruppe'],
    links: [{ dimensionKey: 'customer', levelMin: 1, levelMax: 3 }],
    body: `## Wozu Kundeninterviews?

Am Anfang steht eine Vermutung: Jemand hat ein Problem, und deine Idee löst es. Kundeninterviews prüfen diese Vermutung, bevor du Zeit und Geld in die Entwicklung steckst. Ziel ist nicht, die eigene Idee zu verkaufen, sondern zuzuhören.

## Vorbereitung

- Schreib deine wichtigste Annahme in einem Satz auf: „Person X hat Problem Y in Situation Z.“
- Such zehn bis fünfzehn Gesprächspartner:innen, die zu deiner Zielgruppe gehören – nicht Freund:innen oder Familie.
- Plane 20 bis 30 Minuten pro Gespräch ein und bitte um Erlaubnis, Notizen zu machen.

## Gute Fragen

Frag nach der Vergangenheit, nicht nach der Zukunft. „Wann ist das Problem zuletzt aufgetreten?“ liefert verlässlichere Antworten als „Würden Sie dafür bezahlen?“.

- Erzählen Sie mir vom letzten Mal, als …
- Was haben Sie dann unternommen?
- Was war daran am mühsamsten?
- Welche Lösungen haben Sie schon ausprobiert, und was hat gestört?

Vermeide es, deine Lösung zu früh zu zeigen. Sobald Menschen wissen, was du baust, werden sie höflich.

## Auswertung

Notiere direkt nach jedem Gespräch die drei wichtigsten Aussagen im Wortlaut. Nach fünf Gesprächen erkennst du erste Muster, nach zehn weißt du meist, ob deine Annahme trägt. Halte fest, was dich überrascht hat – dort steckt die wertvollste Erkenntnis.

## Nächster Schritt

Formuliere deine Problemhypothese neu und besprich das Ergebnis mit deinem Beratungsteam. Die Interviewnotizen sind ein guter Beleg für die Selbstbewertung in der Dimension „Kunde“.`,
  },
  {
    title: 'Problem-Solution-Fit prüfen',
    category: 'Kunden & Markt',
    summary:
      'Woran du erkennst, dass deine Lösung ein relevantes Problem trifft – und welche Belege dafür überzeugen.',
    tags: ['Validierung', 'Problem-Solution-Fit'],
    links: [{ dimensionKey: 'customer', levelMin: 2, levelMax: 4 }],
    body: `## Was bedeutet Problem-Solution-Fit?

Problem-Solution-Fit ist erreicht, wenn drei Dinge zusammenkommen: Eine klar beschriebene Zielgruppe hat ein Problem, das ihr wichtig ist; sie ist mit bestehenden Lösungen unzufrieden; und deine Lösungsidee wird als deutlich besser wahrgenommen.

## Belege sammeln

Aussagen wie „Klingt interessant“ sind keine Belege. Überzeugender sind Verhaltenssignale:

- Menschen geben dir Zeit, zum Beispiel für ein zweites Gespräch oder einen Test.
- Sie stellen Kontakte zu Kolleg:innen oder Entscheider:innen her.
- Sie unterschreiben eine Absichtserklärung oder tragen sich in eine Warteliste ein.
- Sie zahlen für einen Piloten oder eine Vorbestellung.

Je mehr ein Signal die Person kostet, desto aussagekräftiger ist es.

## Einfache Tests

- **Landingpage:** Beschreib das Nutzenversprechen und miss, wie viele Besucher:innen sich eintragen.
- **Concierge-Test:** Erbringe die Leistung zunächst von Hand für wenige Kund:innen.
- **Klick-Prototyp:** Zeig einen Ablauf und beobachte, wo Menschen zögern.

Lege vor jedem Test fest, welches Ergebnis deine Annahme bestätigt und welches sie widerlegt.

## Typische Fehler

Zu breite Zielgruppen („alle kleinen Unternehmen“) führen zu widersprüchlichen Rückmeldungen. Grenze ein, bis du zehn Personen namentlich nennen kannst, die das Problem haben.

## Nächster Schritt

Dokumentiere Tests und Ergebnisse kurz. Wenn mehrere unabhängige Personen ein kostspieliges Signal senden, ist das ein guter Zeitpunkt für die nächste Readiness-Bewertung.`,
  },
  {
    title: 'Business Model Canvas ausfüllen',
    category: 'Geschäftsmodell & Preise',
    summary:
      'Die neun Felder des Business Model Canvas in einer sinnvollen Reihenfolge – mit Leitfragen für die erste Version.',
    tags: ['Business Model Canvas', 'Geschäftsmodell'],
    links: [{ dimensionKey: 'business_model', levelMin: 1, levelMax: 3 }],
    body: `## Wofür das Canvas gut ist

Das Business Model Canvas bringt ein Geschäftsmodell auf eine Seite. Es ersetzt keinen Businessplan, zeigt aber schnell, wo Annahmen noch ungeprüft sind. Arbeite mit Stichworten und rechne damit, dass die erste Version falsch ist.

## Empfohlene Reihenfolge

1. **Kundensegmente:** Für wen schaffst du Wert? Beginne mit dem Segment, das du am besten kennst.
2. **Wertangebot:** Welches Problem löst du, welchen Nutzen stiftest du?
3. **Kanäle:** Wie erfahren Kund:innen von dir, wie kaufen sie?
4. **Kundenbeziehungen:** Persönliche Betreuung, Selbstbedienung, Community?
5. **Einnahmequellen:** Wofür zahlen Kund:innen, und in welcher Form?
6. **Schlüsselressourcen:** Was brauchst du unbedingt – Technologie, Daten, Personen?
7. **Schlüsselaktivitäten:** Was musst du besonders gut können?
8. **Schlüsselpartner:** Wer liefert zu, wer öffnet Türen?
9. **Kostenstruktur:** Welche Kosten entstehen aus den Feldern 6 bis 8?

## Annahmen markieren

Kennzeichne jeden Eintrag: belegt, vermutet oder offen. Die vermuteten Einträge mit dem größten Risiko sind deine nächsten Arbeitsaufträge, zum Beispiel für Kundeninterviews.

## Varianten vergleichen

Lege bewusst zwei unterschiedliche Versionen an, etwa Direktvertrieb und Vertrieb über Partner. Der Vergleich macht Abhängigkeiten sichtbar.

## Nächster Schritt

Besprich das Canvas mit deinem Beratungsteam und halte fest, welche drei Annahmen du als Nächstes prüfst.`,
  },
  {
    title: 'Preisfindung: vom Bauchgefühl zum begründeten Preis',
    category: 'Geschäftsmodell & Preise',
    summary:
      'Drei Blickwinkel auf den Preis – Kosten, Wettbewerb und Kundennutzen – und wie du daraus ein erstes Preismodell ableitest.',
    tags: ['Preis', 'Preismodell', 'Geschäftsmodell'],
    links: [{ dimensionKey: 'business_model', levelMin: 3, levelMax: 5 }],
    body: `## Drei Blickwinkel

**Kosten:** Was kostet es dich, die Leistung zu erbringen? Die Kosten markieren die Untergrenze, sagen aber nichts über den Wert für Kund:innen.

**Wettbewerb:** Was zahlen Kund:innen heute für Alternativen – auch für Behelfslösungen wie Tabellen oder Handarbeit?

**Kundennutzen:** Was ist die Lösung des Problems wert? Zeitersparnis, vermiedene Fehler oder zusätzlicher Umsatz lassen sich oft grob beziffern.

Ein guter Preis liegt über den Kosten, in Sichtweite der Alternativen und deutlich unter dem Nutzen.

## Preismodell wählen

- Einmalzahlung, etwa für Hardware
- Abonnement, monatlich oder jährlich
- Nutzungsabhängig, pro Vorgang oder Messwert
- Kombinationen, zum Beispiel Gerät plus Service

Achte darauf, dass die Bezugsgröße mit dem Nutzen wächst: Wer mehr profitiert, zahlt mehr.

## Preise testen

Frag nicht „Was würden Sie zahlen?“. Nenne einen konkreten Preis und beobachte die Reaktion. Bleibt jeder Widerspruch aus, bist du vermutlich zu günstig. Im Geschäftskundenbereich ist ein bezahlter Pilot der ehrlichste Test.

## Häufige Fehler

- Preise allein aus den Kosten ableiten
- Rabatte geben, bevor jemand danach fragt
- Zu viele Pakete anbieten

## Nächster Schritt

Rechne zwei Szenarien durch und prüfe, ab welcher Kundenzahl deine laufenden Kosten gedeckt sind. Die Annahmen dahinter gehören in dein Geschäftsmodell.`,
  },
  {
    title: 'Technologiereifegrade (TRL) verstehen',
    category: 'Technologie & Produkt',
    summary:
      'Die neun Technology Readiness Levels kurz erklärt – und wie du deinen Stand ehrlich einordnest.',
    tags: ['TRL', 'Technologie', 'Reifegrad'],
    links: [{ dimensionKey: 'technology', levelMin: 1, levelMax: 9 }],
    body: `## Wozu Reifegrade?

Technology Readiness Levels (TRL) beschreiben, wie weit eine Technologie auf dem Weg von der Idee zum bewährten Produkt ist. Fördergeber und Investor:innen nutzen die Skala, um Risiken einzuschätzen. Für dich ist sie ein Werkzeug, um den nächsten sinnvollen Entwicklungsschritt zu benennen.

## Die neun Stufen

1. Grundprinzipien beobachtet
2. Technologiekonzept formuliert
3. Machbarkeit im Experiment nachgewiesen
4. Technologie im Labor validiert
5. Technologie in relevanter Umgebung validiert
6. Prototyp in relevanter Umgebung demonstriert
7. Prototyp in der Einsatzumgebung demonstriert
8. System vollständig und qualifiziert
9. System im Einsatz bewährt

## Ehrlich einordnen

Maßgeblich ist, was du belegen kannst: Messprotokolle, Testberichte, Fotos vom Aufbau, Rückmeldungen aus Pilotanwendungen. Eine Stufe gilt erst als erreicht, wenn ihre Kriterien vollständig erfüllt sind – nicht, wenn du daran arbeitest.

Bei Software wird die Skala sinngemäß angewendet: Aus dem Laboraufbau wird die Testumgebung, aus der Einsatzumgebung der Betrieb mit echten Nutzer:innen.

## Typische Hürden

Zwischen den Stufen 4 und 7 scheitern viele Vorhaben, weil Tests unter realen Bedingungen Zeit, Partner und Geld brauchen. Plane diese Phase früh und sprich mögliche Pilotpartner rechtzeitig an.

## Nächster Schritt

Trag deine Einschätzung in die Readiness-Bewertung ein und hinterlege die Belege als Begründung.`,
  },
  {
    title: 'Vom Mock-up zum MVP',
    category: 'Technologie & Produkt',
    summary:
      'Welche Art von Prototyp zu welcher Frage passt – und wie du den Umfang eines Minimum Viable Product begrenzt.',
    tags: ['Prototyp', 'MVP', 'Produktentwicklung'],
    links: [{ dimensionKey: 'technology', levelMin: 2, levelMax: 5 }],
    body: `## Erst die Frage, dann der Prototyp

Ein Prototyp beantwortet eine Frage. Lege fest, welche das ist, bevor du baust:

- **Verstehen Menschen die Idee?** Ein Mock-up aus Papier oder ein Klick-Prototyp genügt.
- **Funktioniert das technische Prinzip?** Du brauchst einen Funktionsmuster-Aufbau, der nicht schön sein muss.
- **Nutzen Menschen das Produkt wirklich?** Dafür braucht es ein Minimum Viable Product (MVP).

## Was ein MVP ist

Ein MVP ist die kleinste Version, mit der echte Nutzer:innen ein echtes Problem lösen können. Es ist kein halbfertiges Produkt, sondern ein vollständiger, aber schmaler Ablauf.

## Umfang begrenzen

1. Schreib den wichtigsten Ablauf in fünf Schritten auf.
2. Streich alles, was dafür nicht zwingend nötig ist.
3. Ersetze Automatisierung zunächst durch Handarbeit, wo niemand es bemerkt.
4. Lege fest, woran du Erfolg misst, etwa an wiederkehrender Nutzung.

## Hardware und Software

Bei Hardware lohnt es sich, Gehäuse und Elektronik getrennt zu erproben und für erste Feldtests auf Standardbauteile zu setzen. Bei Software sparen fertige Bausteine für Anmeldung, Zahlung und Betrieb viel Zeit.

## Aus Tests lernen

Beobachte Nutzer:innen bei der ersten Verwendung, ohne zu helfen. Notiere, wo sie hängen bleiben. Drei bis fünf Beobachtungen decken meist die größten Probleme auf.

## Nächster Schritt

Vereinbare mit deinem Beratungsteam einen Meilenstein für den ersten Feldtest und halte die Ergebnisse als Beleg fest.`,
  },
  {
    title: 'Schutzrechte im Überblick: Patent, Gebrauchsmuster, Marke, Design',
    category: 'Recht & Schutzrechte',
    summary:
      'Welches gewerbliche Schutzrecht was schützt – und warum du vor der ersten Veröffentlichung darüber nachdenken solltest.',
    tags: ['Schutzrechte', 'Patent', 'Marke', 'Design'],
    links: [{ dimensionKey: 'ip', levelMin: 1, levelMax: 3 }],
    body: `## Die vier wichtigsten Schutzrechte

**Patent:** schützt technische Erfindungen, die neu sind, auf einer erfinderischen Tätigkeit beruhen und gewerblich anwendbar sind. Die Anmeldung wird geprüft; der Schutz gilt bis zu 20 Jahre.

**Gebrauchsmuster:** schützt ebenfalls technische Erfindungen, wird aber ohne inhaltliche Prüfung eingetragen und ist dadurch schneller und günstiger. Die Schutzdauer ist kürzer, Verfahren sind ausgenommen.

**Marke:** schützt Zeichen, die Waren und Dienstleistungen eines Unternehmens kennzeichnen – Namen, Logos, auch Farben oder Klänge. Der Schutz kann immer wieder verlängert werden.

**Eingetragenes Design:** schützt die äußere Gestaltung eines Produkts, also Form und Farbe.

Software als solche ist nicht patentierbar; der Quellcode ist durch das Urheberrecht geschützt, ohne dass du etwas anmelden musst.

## Erst anmelden, dann veröffentlichen

Wer eine Erfindung vor der Anmeldung öffentlich macht – im Vortrag, in einer Abschlussarbeit, auf einer Messe –, gefährdet in der Regel den Patentschutz. Sprich deshalb früh mit deinem Beratungsteam, und nutze Vertraulichkeitsvereinbarungen für Gespräche mit Dritten.

## Was passt zu deinem Vorhaben?

- Technischer Vorsprung, schwer zu umgehen: Patent prüfen
- Kurzlebiges Produkt, schneller Schutz nötig: Gebrauchsmuster prüfen
- Name und Auftritt sind zentral: Marke früh recherchieren und sichern
- Gestaltung als Kaufargument: Design prüfen

Nicht jedes Vorhaben braucht ein Schutzrecht. Manchmal sind Geschwindigkeit oder Geheimhaltung der bessere Schutz.

## Hinweis

Dieser Artikel ersetzt keine Rechtsberatung. Verbindliche Auskünfte geben Patentanwält:innen und das Deutsche Patent- und Markenamt.`,
  },
  {
    title: 'Erfindungsmeldung an der Hochschule',
    category: 'Recht & Schutzrechte',
    summary:
      'Was Beschäftigte und Studierende wissen sollten, wenn eine Erfindung an der Hochschule entsteht – und wann du das Gespräch suchst.',
    tags: ['Erfindungsmeldung', 'Schutzrechte', 'Hochschule'],
    links: [{ dimensionKey: 'ip', levelMin: 2, levelMax: 4 }],
    body: `## Wem gehört die Erfindung?

Das hängt von deiner Rolle ab. Für Beschäftigte der Hochschule gilt das Arbeitnehmererfindungsrecht: Erfindungen, die aus der dienstlichen Tätigkeit entstehen, müssen der Hochschule gemeldet werden. Sie kann die Erfindung in Anspruch nehmen und verwerten; die Erfinder:innen werden an den Erlösen beteiligt.

Studierende ohne Arbeitsvertrag sind in der Regel freie Erfinder:innen. Vorsicht ist geboten, wenn die Erfindung in einem Drittmittelprojekt, mit Geräten der Hochschule oder gemeinsam mit Beschäftigten entstanden ist – dann können Vereinbarungen etwas anderes regeln.

## Die Erfindungsmeldung

Die Meldung erfolgt schriftlich an die zuständige Stelle der Hochschule, meist den Technologietransfer. Sie beschreibt:

- die technische Aufgabe und ihre Lösung
- den Stand der Technik, soweit bekannt
- alle Beteiligten und ihren Anteil
- die Umstände, unter denen die Erfindung entstanden ist

Bis zur Entscheidung der Hochschule solltest du nichts veröffentlichen.

## Was heißt das für die Gründung?

Wenn deine Geschäftsidee auf einer Erfindung der Hochschule beruht, brauchst du eine Vereinbarung über die Nutzung, zum Beispiel eine Lizenz oder eine Übertragung. Solche Verhandlungen dauern. Beginne früh und kläre, welche Konditionen für Ausgründungen üblich sind.

## Wann du das Gespräch suchen solltest

- bevor du über Ergebnisse vorträgst oder sie veröffentlichst
- bevor du einen Förderantrag stellst, der auf der Erfindung aufbaut
- bevor du mit Investor:innen über Rechte an der Technologie sprichst

## Hinweis

Die Regelungen unterscheiden sich im Detail zwischen Hochschulen. Verbindlich ist die Auskunft deiner Transferstelle; dieser Artikel ersetzt keine Rechtsberatung.`,
  },
  {
    title: 'Rollen und Anteile im Gründungsteam',
    category: 'Team & Organisation',
    summary:
      'Wie ihr Verantwortung klar verteilt und über Anteile sprecht, bevor daraus ein Konflikt wird.',
    tags: ['Team', 'Rollen', 'Anteile'],
    links: [{ dimensionKey: 'team', levelMin: 1, levelMax: 4 }],
    body: `## Rollen klären

Viele Teams starten mit „Alle machen alles“. Das funktioniert, bis Entscheidungen anstehen. Legt früh fest, wer wofür das letzte Wort hat:

- Produkt und Technik
- Kund:innen und Vertrieb
- Finanzen, Förderung und Verwaltung

Eine Person kann mehrere Bereiche verantworten. Wichtig ist, dass jeder Bereich genau eine verantwortliche Person hat.

## Lücken erkennen

Schreibt auf, welche Fähigkeiten euer Vorhaben in den nächsten zwölf Monaten braucht, und markiert, was im Team vorhanden ist. Lücken lassen sich über Mitgründer:innen, Mitarbeitende, Mentor:innen oder Dienstleister schließen – jede Lösung hat einen anderen Preis.

## Über Anteile sprechen

Gleiche Anteile sind bequem, aber nicht immer fair. Sprecht offen über:

- den bisherigen Beitrag, etwa Idee, Technologie oder Vorarbeit
- den künftigen Einsatz in Zeit und Verantwortung
- das persönliche Risiko, zum Beispiel den Verzicht auf Gehalt

Üblich ist, Anteile über mehrere Jahre zu „verdienen“ (Vesting). Wer das Team früh verlässt, gibt dann einen Teil zurück. Das schützt alle, die bleiben.

## Entscheidungen und Konflikte

Vereinbart, wie ihr entscheidet, wenn ihr uneins seid, und haltet die wichtigsten Punkte schriftlich fest. Ein kurzes Papier genügt zunächst; vor der Gründung einer Gesellschaft gehört es in die Gesellschaftervereinbarung.

## Nächster Schritt

Nehmt euch zwei Stunden für ein Teamgespräch und nutzt die Checkliste Gesellschaftervereinbarung als Gesprächsleitfaden.`,
  },
  {
    title: 'Checkliste Gesellschaftervereinbarung',
    category: 'Team & Organisation',
    type: 'checklist',
    summary:
      'Die Punkte, die Gründungsteams vor dem Notartermin miteinander geklärt haben sollten.',
    tags: ['Checkliste', 'Team', 'Gesellschaftervereinbarung'],
    links: [{ dimensionKey: 'team', levelMin: 3, levelMax: 5 }],
    body: `Die Gesellschaftervereinbarung regelt das Verhältnis der Gesellschafter:innen untereinander. Diese Checkliste hilft euch, das Gespräch mit Anwält:innen vorzubereiten. Sie ersetzt keine Rechtsberatung.

## Beteiligung und Einsatz

- [ ] Wer hält wie viele Anteile, und warum?
- [ ] Wie viel Zeit bringt jede Person ein?
- [ ] Sind Nebentätigkeiten erlaubt?
- [ ] Gibt es ein Vesting, und über welchen Zeitraum?

## Ausscheiden

- [ ] Was passiert mit den Anteilen, wenn jemand das Team verlässt?
- [ ] Wird zwischen einvernehmlichem Ausscheiden und Vertragsverletzung unterschieden?
- [ ] Wie wird der Wert der Anteile dann bestimmt?

## Entscheidungen

- [ ] Welche Entscheidungen brauchen die Zustimmung aller?
- [ ] Wer vertritt die Gesellschaft nach außen?
- [ ] Wie wird eine Pattsituation aufgelöst?

## Geistiges Eigentum

- [ ] Sind alle Rechte an Software, Erfindungen, Marken und Domains auf die Gesellschaft übertragen?
- [ ] Sind Rechte der Hochschule berücksichtigt?

## Künftige Finanzierung

- [ ] Gibt es Regeln für den Verkauf von Anteilen an Dritte, zum Beispiel Vorkaufs- und Mitverkaufsrechte?
- [ ] Wie geht ihr mit der Verwässerung bei Finanzierungsrunden um?

## Vertraulichkeit und Wettbewerb

- [ ] Sind Vertraulichkeit und ein angemessenes Wettbewerbsverbot vereinbart?

## Nächster Schritt

Markiert die Punkte, bei denen ihr noch uneins seid, und nehmt sie in das nächste Beratungsgespräch mit.`,
  },
  {
    title: 'Finanzierungsformen im Überblick',
    category: 'Finanzierung & Förderung',
    summary:
      'Eigene Mittel, Fördermittel, Darlehen, Beteiligungskapital und Umsatz – was zu welcher Phase passt.',
    tags: ['Finanzierung', 'Förderung', 'Beteiligungskapital'],
    links: [{ dimensionKey: 'funding', levelMin: 1, levelMax: 5 }],
    body: `## Fünf Quellen

**Eigene Mittel:** Ersparnisse und Unterstützung aus dem Umfeld. Schnell verfügbar, aber begrenzt.

**Fördermittel:** Zuschüsse und Stipendien von Bund, Ländern und EU. Sie müssen meist nicht zurückgezahlt werden, sind aber an Bedingungen, Fristen und Nachweise gebunden.

**Darlehen:** Kredite von Banken und Förderbanken. Sie setzen in der Regel planbare Einnahmen oder Sicherheiten voraus.

**Beteiligungskapital:** Business Angels und Wagniskapitalgeber investieren gegen Anteile. Das passt zu Vorhaben mit hohem Wachstumspotenzial und bringt oft Erfahrung und Kontakte mit.

**Umsatz:** Zahlende Kund:innen sind die unabhängigste Finanzierung – und der beste Beleg für dein Geschäftsmodell.

## Was passt wann?

- **Ideenphase:** eigene Mittel, Wettbewerbe, Gründungsstipendien
- **Prototyp und Validierung:** Förderprogramme, erste Pilotkund:innen
- **Markteintritt:** Umsatz, Business Angels, Förderdarlehen
- **Wachstum:** Wagniskapital, Bankfinanzierung

Die Übergänge sind fließend, und viele Teams kombinieren mehrere Quellen.

## Den Bedarf kennen

Bevor du Geld suchst, solltest du wissen, wie viel du wofür brauchst und wie lange es reicht. Eine einfache Liquiditätsplanung über zwölf bis achtzehn Monate genügt für den Anfang.

## Worauf du achten solltest

- Förderprogramme schließen sich teilweise gegenseitig aus.
- Viele Programme verlangen, dass das Vorhaben noch nicht begonnen wurde.
- Beteiligungskapital verändert Mitspracherechte dauerhaft.

Aktuelle Konditionen und Fristen ändern sich; maßgeblich sind immer die offiziellen Seiten der Programme.

## Nächster Schritt

Sprich mit deinem Beratungsteam darüber, welche Programme zu deinem Vorhaben und deiner Hochschule passen.`,
  },
  {
    title: 'EXIST-Förderung: Orientierung',
    category: 'Finanzierung & Förderung',
    summary:
      'Was das EXIST-Programm für Gründungen aus der Wissenschaft grundsätzlich bietet und wie der Weg zum Antrag aussieht.',
    tags: ['EXIST', 'Förderung', 'Gründungsstipendium'],
    links: [{ dimensionKey: 'funding', levelMin: 2, levelMax: 4 }],
    body: `## Worum geht es?

EXIST ist ein Förderprogramm des Bundes für Gründungen aus Hochschulen und Forschungseinrichtungen. Es umfasst mehrere Programmlinien, unter anderem ein Gründungsstipendium für innovative Vorhaben in der Vorgründungsphase und eine Förderung für forschungsbasierte Vorhaben mit aufwendiger Entwicklungsarbeit.

## Grundsätzliche Voraussetzungen

- Das Vorhaben ist innovativ und hat gute wirtschaftliche Erfolgsaussichten.
- Das Team hat einen Bezug zu einer Hochschule oder Forschungseinrichtung.
- Eine Hochschule oder Forschungseinrichtung stellt den Antrag und begleitet das Vorhaben.
- Eine Mentorin oder ein Mentor aus der Wissenschaft unterstützt fachlich.

Welche Personen gefördert werden können, wie hoch die Förderung ist und welche Fristen gelten, legt die jeweils gültige Richtlinie fest.

## Der Weg zum Antrag

1. Frühes Gespräch mit dem Gründungszentrum: Passt das Vorhaben zum Programm?
2. Ideenpapier schreiben – Problem, Lösung, Innovation, Markt, Team, Arbeitsplan.
3. Mentor:in gewinnen und Arbeitsplatz an der Hochschule klären.
4. Antrag gemeinsam mit der Hochschule fertigstellen und einreichen.

Plane für die Vorbereitung mehrere Monate ein. Die Qualität des Ideenpapiers entscheidet.

## Häufige Stolpersteine

- Der Innovationsgehalt wird behauptet, aber nicht gegenüber dem Stand der Technik belegt.
- Im Team fehlen kaufmännische Kompetenzen.
- Das Vorhaben wurde bereits begonnen oder die Gesellschaft schon gegründet.

## Aktuelle Informationen

Konditionen, Fördersätze und Fristen ändern sich. Verbindlich sind die Angaben auf der offiziellen Programmseite und die Auskunft deines Gründungszentrums.

## Nächster Schritt

Vereinbare ein Beratungsgespräch und bring eine erste Skizze deines Ideenpapiers mit.`,
  },
  {
    title: 'EXIST – offizielle Programmseite',
    category: 'Finanzierung & Förderung',
    type: 'link',
    url: 'https://www.exist.de/',
    summary:
      'Richtlinien, Antragsunterlagen und aktuelle Hinweise zum EXIST-Programm direkt beim Fördergeber.',
    tags: ['EXIST', 'Förderung'],
    links: [{ dimensionKey: 'funding', levelMin: 2, levelMax: 4 }],
    body: '',
  },
  {
    title: 'Pitch-Deck-Vorlage',
    category: 'Finanzierung & Förderung',
    type: 'template',
    summary: 'Zehn Folien, die in fast jedem Pitch erwartet werden – als Gliederung zum Ausfüllen.',
    tags: ['Pitch', 'Vorlage', 'Investoren'],
    links: [{ dimensionKey: 'funding', levelMin: 3, levelMax: 6 }],
    body: `Nutze diese Gliederung als Vorlage. Eine Aussage pro Folie, große Schrift, wenig Text.

## 1. Titel
Name, ein Satz zum Nutzen, Kontakt.

## 2. Problem
Wer hat welches Problem? Am besten mit einem Beispiel aus deinen Kundeninterviews.

## 3. Lösung
Was bietest du an, und warum ist es besser als die heutigen Alternativen?

## 4. Produkt
Bild, Demo oder Ablauf in drei Schritten. Zeig den aktuellen Stand, nicht die Vision.

## 5. Markt
Wie viele Kund:innen gibt es, und mit welchem Segment beginnst du? Rechne von unten nach oben.

## 6. Geschäftsmodell
Wer zahlt wofür wie viel?

## 7. Belege
Was hast du erreicht? Pilotkund:innen, Tests, Absichtserklärungen, Umsatz.

## 8. Wettbewerb
Welche Alternativen gibt es, und worin unterscheidest du dich?

## 9. Team
Wer macht was, und warum seid ihr die Richtigen?

## 10. Bedarf und nächste Schritte
Wie viel Geld oder welche Unterstützung brauchst du, wofür, und was erreichst du damit?

## Tipps

- Übe die ersten 30 Sekunden auswendig.
- Halte Zahlen im Anhang bereit.
- Passe Schwerpunkt und Länge an das Publikum an: Jury, Investor:in oder Förderprogramm.`,
  },
  {
    title: 'Leitfaden Erstgespräch (intern)',
    category: 'Team & Organisation',
    audience: 'advisors',
    summary:
      'Interner Gesprächsleitfaden für das erste Beratungsgespräch mit einem neuen Gründungsteam.',
    tags: ['Beratung', 'intern', 'Erstgespräch'],
    links: [],
    body: `Dieser Leitfaden ist nur für das Beratungsteam sichtbar.

## Ziel des Erstgesprächs

Vorhaben und Team kennenlernen, Erwartungen klären und einen konkreten nächsten Schritt vereinbaren. Keine Bewertung der Idee im ersten Gespräch.

## Ablauf (45 bis 60 Minuten)

1. **Ankommen:** Wie ist die Idee entstanden? Wer gehört zum Team?
2. **Vorhaben:** Problem, Zielgruppe, Lösungsansatz in eigenen Worten schildern lassen.
3. **Stand:** Was gibt es schon – Gespräche mit Kund:innen, Prototyp, Schutzrechte?
4. **Rahmen:** Status an der Hochschule, verfügbare Zeit, finanzielle Situation.
5. **Erwartungen:** Was erhofft sich das Team von der Beratung?
6. **Nächster Schritt:** Eine Aufgabe für das Team, ein Termin, ein Ansprechpartner.

## Worauf achten?

- Sprechen alle Teammitglieder, oder nur eine Person?
- Gibt es Hinweise auf ungeklärte Rechte der Hochschule an Ergebnissen?
- Ist eine Veröffentlichung geplant, die einem Schutzrecht schaden könnte?

## Nach dem Gespräch

- Team im CRM anlegen und Phase zuordnen
- Notiz mit den wichtigsten Punkten schreiben
- Das Team zur ersten Selbstbewertung im Readiness-Modell einladen`,
  },
  {
    title: 'Vertriebskanäle für Hardware-Produkte',
    category: 'Kunden & Markt',
    status: 'draft',
    summary: 'Entwurf: Direktvertrieb, Handel und Partner im Vergleich.',
    tags: ['Vertrieb', 'Hardware'],
    links: [{ dimensionKey: 'customer', levelMin: 4, levelMax: 6 }],
    body: `Dieser Artikel ist noch in Arbeit.

## Geplante Gliederung

- Direktvertrieb über den eigenen Onlineshop
- Vertrieb über den Fachhandel
- Partner, die das Produkt in ihr Angebot aufnehmen
- Margen und Abhängigkeiten im Vergleich`,
  },
]

/**
 * Cheat sheet of the advisory team (D9): short questions and answers, only
 * visible to the advisory team. Organisation-specific details are made up.
 */
export const NORDSTADT_FAQ: SeedArticle[] = [
  {
    title: 'Wer ist an der Hochschule für Erfindungsmeldungen zuständig?',
    category: 'Recht & Schutzrechte',
    type: 'faq',
    summary: '',
    tags: ['Erfindung', 'Hochschule'],
    links: [],
    body: `Das Patent- und Lizenzbüro der Hochschule Nordstadt (Raum A 1.12, patente@nordstadt.example).

Beschäftigte der Hochschule melden Erfindungen dort, **bevor** sie veröffentlicht oder in einem Pitch gezeigt werden. Im Zweifel das Team direkt dorthin verweisen.`,
  },
  {
    title: 'Wie früh müssen Räume im Gründungszentrum gebucht werden?',
    category: null,
    type: 'faq',
    summary: '',
    tags: ['Räume'],
    links: [],
    body: `- Besprechungsräume: mindestens drei Werktage vorher im Buchungssystem
- Veranstaltungen mit Gästen: zwei Wochen vorher, mit Anmeldung beim Empfang`,
  },
  {
    title: 'Was tun, wenn ein Team ein Beratungsgespräch kurzfristig absagt?',
    category: 'Team & Organisation',
    type: 'faq',
    summary: '',
    tags: ['Beratung', 'Termine'],
    links: [],
    body: `Termin im Kalender verschieben oder löschen und eine kurze Notiz auf der Teamseite anlegen. Nach zwei Absagen in Folge das Team im nächsten Gespräch auf die Betreuungsvereinbarung ansprechen.`,
  },
  {
    title: 'Wer bekommt Zugriff auf den gemeinsamen Team-Ordner in der Nextcloud?',
    category: 'Team & Organisation',
    type: 'faq',
    summary: '',
    tags: ['Nextcloud', 'Dateien'],
    links: [],
    body: `Alle Mitglieder des Teams und die betreuende Beratung. Den Ordner legt die Beratung an; den Freigabelink hinterlegst du auf der Teamseite unter „Links zu Dateien“ – dann sieht das Team ihn auf seiner Startseite.`,
  },
  {
    title: 'Welche Unterlagen braucht ein Team für ein Gründungsstipendium?',
    category: 'Finanzierung & Förderung',
    type: 'faq',
    summary: '',
    tags: ['Förderung', 'Stipendium'],
    links: [],
    body: `Meist ein Ideenpapier, Lebensläufe des Teams und die Zusage einer Mentorin oder eines Mentors an der Hochschule. Die Anforderungen ändern sich: vor dem Gespräch immer die aktuelle Richtlinie des Programms prüfen.`,
  },
]

export const SUEDHAFEN_CATEGORIES: SeedCategory[] = [
  { name: 'Praxiswissen', description: 'Erfahrungen aus Vorhaben mit Hafen- und Logistikbezug' },
  { name: 'Förderung', description: 'Orientierung in der Förderlandschaft' },
]

export const SUEDHAFEN_ARTICLES: SeedArticle[] = [
  {
    title: 'Hafenwirtschaft verstehen: Akteure und Entscheidungswege',
    category: 'Praxiswissen',
    summary:
      'Wer im Hafenbetrieb entscheidet, wer zahlt und wen du für ein Pilotprojekt gewinnen musst.',
    tags: ['Hafenwirtschaft', 'Zielgruppe'],
    links: [{ dimensionKey: 'customer', levelMin: 1, levelMax: 3 }],
    body: `## Viele Beteiligte, lange Wege

In der Hafenwirtschaft arbeiten Hafenbetreiber, Terminalbetriebe, Reedereien, Speditionen und Behörden eng zusammen. Wer eine Lösung für die Planung von Liegeplätzen oder Umschlagzeiten anbietet, hat es selten mit nur einem Kunden zu tun.

## Wer entscheidet?

- **Nutzer:innen** arbeiten täglich mit der Lösung, etwa in der Disposition.
- **Fachliche Entscheider:innen** verantworten den Betrieb.
- **Einkauf und IT** prüfen Verträge, Schnittstellen und Sicherheit.

Kläre in jedem Gespräch, welche Rolle dein Gegenüber hat und wer sonst zustimmen muss.

## Zugang finden

Verbände, Hafentage und Hochschulkontakte öffnen Türen. Bring ein konkretes Beispiel aus dem Betrieb mit, kein allgemeines Versprechen.

## Nächster Schritt

Zeichne eine Karte der Beteiligten für deinen ersten Zielkunden und besprich sie mit dem Startup Service.`,
  },
  {
    title: 'Pilotprojekte mit Betrieben vereinbaren',
    category: 'Praxiswissen',
    summary:
      'Wie du einen Piloten so zuschneidest, dass er für beide Seiten überschaubar bleibt und zu einem Ergebnis führt.',
    tags: ['Pilotprojekt', 'Validierung'],
    links: [{ dimensionKey: 'customer', levelMin: 3, levelMax: 5 }],
    body: `## Klein anfangen

Ein Pilotprojekt soll eine Frage beantworten, nicht das ganze Produkt beweisen. Begrenze Umfang, Dauer und Beteiligte.

## Was in die Vereinbarung gehört

- Ziel und messbares Erfolgskriterium
- Laufzeit und Aufwand auf beiden Seiten
- Umgang mit Daten und Vertraulichkeit
- Was nach einem erfolgreichen Piloten geschieht

## Bezahlter oder unbezahlter Pilot?

Ein bezahlter Pilot zeigt, dass das Problem dem Betrieb etwas wert ist. Ist das nicht durchsetzbar, vereinbare wenigstens einen festen Ansprechpartner und einen Termin für die Auswertung.

## Nächster Schritt

Entwirf eine einseitige Pilotvereinbarung und lass sie vor dem Gespräch gegenlesen.`,
  },
  {
    title: 'Förderlandschaft im Süden: erste Orientierung',
    category: 'Förderung',
    summary:
      'Welche Arten von Förderung es gibt und wie du mit dem Startup Service das passende Programm findest.',
    tags: ['Förderung', 'Orientierung'],
    links: [{ dimensionKey: 'funding', levelMin: 1, levelMax: 3 }],
    body: `## Drei Ebenen

Förderung für Gründungen gibt es auf Bundes-, Landes- und europäischer Ebene. Hinzu kommen Wettbewerbe und Stiftungen. Programme unterscheiden sich darin, wen sie fördern, in welcher Phase und in welcher Form.

## So gehst du vor

1. Beschreib dein Vorhaben auf einer Seite.
2. Kläre deinen Status: Studium, Beschäftigung, Abschluss.
3. Besprich mit dem Startup Service, welche Programme infrage kommen.

## Wichtig

Bedingungen und Fristen ändern sich regelmäßig. Verlass dich auf die offiziellen Seiten der Programme und beginne nicht mit dem Vorhaben, bevor die Förderfähigkeit geklärt ist.`,
  },
]
