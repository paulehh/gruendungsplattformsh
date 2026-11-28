/**
 * Default readiness model: 6 dimensions × 9 levels with criteria.
 *
 * The structure (dimensions customer, technology, business model, IP, team,
 * funding on a 1–9 scale) follows the widely used "innovation readiness
 * level" idea; all texts are written for this project. Every organization
 * gets its own editable copy (see services/model.ts). Licensing/trademark
 * questions around third-party models are tracked in BACKLOG.md.
 */
export interface DefaultLevel {
  title: string
  description: string
  criteria: string[]
}
export interface DefaultDimension {
  key: string
  name: string
  shortName: string
  description: string
  levels: DefaultLevel[]
}

const level = (title: string, description: string, criteria: string[]): DefaultLevel => ({
  title,
  description,
  criteria,
})

export const DEFAULT_MODEL_NAME = 'Innovationsreife (Standardmodell)'
export const DEFAULT_MODEL_DESCRIPTION =
  'Sechs Dimensionen mit je neun Stufen – von der ersten Idee bis zum etablierten Unternehmen. Die Bewertung zeigt, wo ein Gründungsvorhaben steht und was für die nächste Stufe fehlt.'

export const DEFAULT_DIMENSIONS: DefaultDimension[] = [
  {
    key: 'customer',
    name: 'Kund:innen und Markt',
    shortName: 'Kund:innen',
    description:
      'Wie gut ist belegt, dass es Kund:innen mit einem echten Bedarf gibt – und dass sie kaufen?',
    levels: [
      level(
        'Problemhypothese',
        'Es gibt eine erste Annahme, welches Problem für wen gelöst werden soll.',
        ['Die Problemhypothese ist schriftlich formuliert', 'Die vermutete Zielgruppe ist benannt'],
      ),
      level(
        'Zielgruppe eingegrenzt',
        'Problem und mögliche Kundensegmente sind auf Basis eigener Recherche beschrieben.',
        [
          'Zwei bis drei Kundensegmente sind beschrieben',
          'Bestehende Lösungen und Wettbewerber sind recherchiert',
        ],
      ),
      level(
        'Erste Gespräche',
        'Erste Gespräche mit potenziellen Kund:innen oder Nutzer:innen haben stattgefunden.',
        [
          'Mindestens fünf Gespräche mit Personen aus der Zielgruppe sind dokumentiert',
          'Die Annahmen zum Problem wurden nach den Gesprächen überprüft und angepasst',
        ],
      ),
      level(
        'Problem bestätigt',
        'Das Problem ist durch systematische Interviews bestätigt; das wichtigste Kundensegment steht fest.',
        [
          'Mindestens 15 Interviews sind ausgewertet',
          'Ein primäres Kundensegment ist begründet ausgewählt',
          'Nutzer:in, Käufer:in und Entscheider:in sind unterschieden',
        ],
      ),
      level(
        'Lösungsinteresse belegt',
        'Potenzielle Kund:innen zeigen nachweisbares Interesse an der Lösung.',
        [
          'Das Wertversprechen wurde mit Kund:innen getestet',
          'Es liegen konkrete Interessensbekundungen vor (z. B. Warteliste, Absichtserklärung)',
          'Die Zahlungsbereitschaft wurde abgefragt',
        ],
      ),
      level('Pilotkund:innen', 'Erste Kund:innen testen das Produkt unter realen Bedingungen.', [
        'Mindestens ein Pilotprojekt läuft oder ist abgeschlossen',
        'Rückmeldungen der Pilotkund:innen fließen strukturiert in die Entwicklung ein',
      ]),
      level(
        'Erste zahlende Kund:innen',
        'Erste Verkäufe sind erfolgt; Kaufgründe und Einwände sind bekannt.',
        [
          'Es gibt erste Umsätze mit zahlenden Kund:innen',
          'Der Vertriebsprozess ist beschrieben',
          'Die Kundenzufriedenheit wird erhoben',
        ],
      ),
      level(
        'Wiederholbarer Vertrieb',
        'Kund:innen werden planbar gewonnen; der Vertrieb funktioniert wiederholbar.',
        [
          'Mehrere Kund:innen wurden über denselben Kanal gewonnen',
          'Akquisekosten und Abschlussquote sind bekannt',
          'Es gibt Referenzkund:innen',
        ],
      ),
      level(
        'Etablierte Kundenbasis',
        'Eine breite, wachsende Kundenbasis mit stabilen Kundenbeziehungen ist aufgebaut.',
        [
          'Der Umsatz wächst über mehrere Perioden',
          'Die Wiederkauf- bzw. Verlängerungsquote ist bekannt und zufriedenstellend',
          'Die Kundengewinnung skaliert über mehrere Kanäle',
        ],
      ),
    ],
  },
  {
    key: 'technology',
    name: 'Technologie und Produkt',
    shortName: 'Technologie',
    description: 'Wie weit ist das Produkt bzw. die Technologie entwickelt und erprobt?',
    levels: [
      level(
        'Grundprinzip beschrieben',
        'Die Idee und das zugrunde liegende Funktionsprinzip sind beschrieben.',
        [
          'Das Funktionsprinzip ist nachvollziehbar dokumentiert',
          'Der Stand der Technik ist grob recherchiert',
        ],
      ),
      level('Konzept formuliert', 'Ein technisches Konzept bzw. Produktkonzept liegt vor.', [
        'Das Lösungskonzept mit den wichtigsten Komponenten ist skizziert',
        'Die technischen Hauptrisiken sind benannt',
      ]),
      level(
        'Machbarkeit gezeigt',
        'Kritische Funktionen sind im Versuch oder als Mock-up nachgewiesen (Proof of Concept).',
        [
          'Ein Proof of Concept für die kritischste Funktion liegt vor',
          'Die Ergebnisse sind dokumentiert',
        ],
      ),
      level('Prototyp im Labor', 'Ein Funktionsprototyp arbeitet unter Laborbedingungen.', [
        'Die Komponenten sind zu einem lauffähigen Prototyp integriert',
        'Testergebnisse unter Laborbedingungen liegen vor',
      ]),
      level(
        'Prototyp in relevanter Umgebung',
        'Der Prototyp ist in einer anwendungsnahen Umgebung getestet.',
        [
          'Ein Test in anwendungsnaher Umgebung ist durchgeführt',
          'Die Anforderungen aus Nutzersicht sind als Spezifikation festgehalten',
        ],
      ),
      level(
        'Demonstrator bei Nutzer:innen',
        'Ein Demonstrator bzw. eine Beta-Version wird von ersten Nutzer:innen erprobt.',
        [
          'Eine Beta-Version oder ein Demonstrator ist bei externen Nutzer:innen im Einsatz',
          'Die Rückmeldungen sind ausgewertet und priorisiert',
        ],
      ),
      level(
        'Einsatz im Realbetrieb',
        'Das Produkt funktioniert im realen Einsatz bei Pilotanwender:innen.',
        [
          'Der Pilotbetrieb läuft unter Realbedingungen über einen längeren Zeitraum',
          'Zuverlässigkeit und Leistungsdaten sind gemessen',
        ],
      ),
      level(
        'Produkt fertig und geprüft',
        'Das Produkt ist vollständig, qualifiziert und für den Markt freigegeben.',
        [
          'Alle erforderlichen Prüfungen und Zulassungen sind erfolgt',
          'Fertigung bzw. Betrieb ist reproduzierbar aufgesetzt',
          'Support- und Wartungsprozesse sind definiert',
        ],
      ),
      level(
        'Bewährt im Markt',
        'Das Produkt ist im regulären Betrieb bewährt und wird laufend weiterentwickelt.',
        [
          'Das Produkt ist bei mehreren Kund:innen im Regelbetrieb',
          'Es gibt eine Produkt-Roadmap und einen Release-Prozess',
        ],
      ),
    ],
  },
  {
    key: 'business_model',
    name: 'Geschäftsmodell',
    shortName: 'Geschäftsmodell',
    description:
      'Wie belastbar ist die Antwort auf die Frage, womit das Vorhaben dauerhaft Geld verdient?',
    levels: [
      level(
        'Erste Idee',
        'Es gibt eine vage Vorstellung, wie mit der Idee Wert geschaffen werden könnte.',
        [
          'Der Nutzen der Lösung ist in einem Satz formuliert',
          'Mögliche Erlösquellen sind notiert',
        ],
      ),
      level(
        'Geschäftsmodell skizziert',
        'Ein erstes Geschäftsmodell ist beschrieben, z. B. als Business Model Canvas.',
        [
          'Alle Felder eines Business Model Canvas sind ausgefüllt',
          'Die wichtigsten Annahmen sind als Hypothesen markiert',
        ],
      ),
      level(
        'Markt und Wettbewerb analysiert',
        'Marktgröße, Wettbewerb und die eigene Positionierung sind abgeschätzt.',
        [
          'Das Marktpotenzial ist nachvollziehbar abgeschätzt',
          'Ein Wettbewerbsvergleich mit Alleinstellungsmerkmal liegt vor',
        ],
      ),
      level(
        'Kernannahmen geprüft',
        'Die kritischsten Annahmen des Geschäftsmodells sind mit Kund:innen und Partnern getestet.',
        [
          'Wertversprechen und Erlösmodell wurden in Gesprächen geprüft',
          'Eine erste Kalkulation von Preisen und Kosten liegt vor',
        ],
      ),
      level(
        'Wirtschaftlichkeit plausibel',
        'Eine erste Finanzplanung zeigt, dass das Modell tragfähig sein kann.',
        [
          'Das Preismodell ist festgelegt und begründet',
          'Eine Finanzplanung über drei Jahre liegt vor',
          'Die wichtigsten Partner und Lieferanten sind identifiziert',
        ],
      ),
      level(
        'Im Pilot bestätigt',
        'Das Geschäftsmodell ist mit ersten Kund:innen in der Praxis erprobt.',
        [
          'Pilotkund:innen akzeptieren Preis und Leistungsumfang',
          'Die Kosten je Kund:in bzw. Stück sind aus dem Pilot bekannt',
        ],
      ),
      level(
        'Erste Umsätze nach Modell',
        'Umsätze entstehen so, wie es das Geschäftsmodell vorsieht.',
        [
          'Die Umsätze stammen aus dem geplanten Erlösmodell',
          'Der Deckungsbeitrag je Verkauf ist positiv oder der Weg dorthin ist belegt',
        ],
      ),
      level('Skalierbarkeit belegt', 'Kennzahlen zeigen, dass das Modell wachsen kann.', [
        'Zentrale Kennzahlen (z. B. Kundenwert, Akquisekosten) werden regelmäßig gemessen',
        'Prozesse und Partnerschaften tragen ein Vielfaches des heutigen Volumens',
      ]),
      level(
        'Tragfähiges Geschäft',
        'Das Geschäftsmodell ist profitabel oder verlässlich finanziert und wächst.',
        [
          'Es gibt planbar wiederkehrende Umsätze',
          'Ergebnis- und Liquiditätsziele werden erreicht',
        ],
      ),
    ],
  },
  {
    key: 'ip',
    name: 'Schutzrechte',
    shortName: 'Schutzrechte',
    description:
      'Wie gut ist das geistige Eigentum geklärt, geschützt und für das Vorhaben nutzbar?',
    levels: [
      level(
        'Bewusstsein',
        'Es ist bekannt, dass geistiges Eigentum für das Vorhaben eine Rolle spielen kann.',
        [
          'Eigene Ergebnisse mit möglichem Schutzbedarf sind aufgelistet',
          'Veröffentlichungen vor einer möglichen Anmeldung werden vermieden',
        ],
      ),
      level(
        'Schutzgegenstände identifiziert',
        'Mögliche Schutzgegenstände und passende Schutzrechtsarten sind benannt.',
        [
          'Erfindungen, Marken, Designs, Software und Know-how sind erfasst',
          'Passende Schutzrechtsarten sind je Gegenstand eingeschätzt',
        ],
      ),
      level(
        'Rechte geklärt',
        'Es ist geklärt, wem die Rechte gehören (Hochschule, Team, Dritte).',
        [
          'Eine Erfindungsmeldung bzw. Klärung mit der Hochschule ist erfolgt',
          'Die Beiträge aller Beteiligten sind dokumentiert',
        ],
      ),
      level(
        'Recherche und Strategie',
        'Der Stand der Technik ist recherchiert; eine erste Schutzrechtsstrategie liegt vor.',
        [
          'Eine Patent- bzw. Markenrecherche ist durchgeführt',
          'Eine erste Schutzrechtsstrategie ist mit Fachleuten besprochen',
        ],
      ),
      level(
        'Erste Anmeldung',
        'Erste Schutzrechte sind angemeldet oder bewusst als Geheimnis geschützt.',
        [
          'Eine Erstanmeldung (z. B. Patent, Marke) ist eingereicht oder ein Geheimhaltungskonzept umgesetzt',
          'Fristen und Kosten sind geplant',
        ],
      ),
      level(
        'Handlungsfreiheit geprüft',
        'Es ist geprüft, ob fremde Schutzrechte der Vermarktung entgegenstehen.',
        [
          'Eine Freedom-to-operate-Betrachtung liegt vor',
          'Nutzungsrechte (z. B. Lizenz von der Hochschule) sind verhandelt',
        ],
      ),
      level(
        'Schutz für Kernmärkte',
        'Schutzrechte werden für die wichtigsten Märkte weiterverfolgt; Nutzungsrechte sind vertraglich gesichert.',
        [
          'Nachanmeldungen für die Kernmärkte sind eingeleitet',
          'Ein Lizenz- oder Übertragungsvertrag ist abgeschlossen',
        ],
      ),
      level('Schutzrechte erteilt', 'Zentrale Schutzrechte sind erteilt bzw. eingetragen.', [
        'Mindestens ein zentrales Schutzrecht ist erteilt oder eingetragen',
        'Das Schutzrechtsportfolio wird regelmäßig überprüft',
      ]),
      level(
        'Aktives IP-Management',
        'Schutzrechte werden aktiv gemanagt, überwacht und durchgesetzt.',
        [
          'Eine Wettbewerbsüberwachung ist eingerichtet',
          'Die IP-Strategie ist Teil der Unternehmensstrategie',
        ],
      ),
    ],
  },
  {
    key: 'team',
    name: 'Team',
    shortName: 'Team',
    description:
      'Hat das Team die Kompetenzen, die Verbindlichkeit und die Struktur, um das Vorhaben umzusetzen?',
    levels: [
      level('Einzelperson mit Idee', 'Eine Person oder lose Gruppe verfolgt die Idee nebenbei.', [
        'Motivation und verfügbare Zeit sind geklärt',
        'Fehlende Kompetenzen sind bewusst',
      ]),
      level(
        'Kompetenzbedarf erkannt',
        'Es ist klar, welche Fähigkeiten für das Vorhaben gebraucht werden.',
        ['Die benötigten Kompetenzen sind aufgelistet', 'Lücken im Team sind benannt'],
      ),
      level(
        'Kernteam formiert',
        'Ein Kernteam mit sich ergänzenden Kompetenzen arbeitet zusammen.',
        [
          'Mindestens zwei Personen arbeiten verbindlich am Vorhaben',
          'Die Rollen sind vorläufig verteilt',
        ],
      ),
      level(
        'Rollen und Ziele geklärt',
        'Rollen, Zeiteinsatz und gemeinsame Ziele sind besprochen und festgehalten.',
        [
          'Rollen und Verantwortlichkeiten sind schriftlich festgehalten',
          'Erwartungen zu Anteilen, Einsatz und Ausstieg sind besprochen',
        ],
      ),
      level(
        'Verbindliches Gründungsteam',
        'Das Team arbeitet verbindlich zusammen; Anteile und Entscheidungswege sind geregelt.',
        [
          'Der Entwurf einer Gesellschaftervereinbarung liegt vor',
          'Mindestens eine Person arbeitet in Vollzeit am Vorhaben',
          'Mentor:innen oder ein Beirat sind gewonnen',
        ],
      ),
      level(
        'Komplettes Kernteam',
        'Alle Schlüsselkompetenzen sind im Team oder verlässlich eingebunden.',
        [
          'Technik, Vertrieb und kaufmännische Führung sind besetzt',
          'Regelmäßige Team- und Planungsroutinen sind etabliert',
        ],
      ),
      level('Erste Mitarbeitende', 'Das Team wächst über die Gründer:innen hinaus.', [
        'Erste Mitarbeitende oder feste Freie sind eingestellt',
        'Arbeitsverträge und Vergütung (ggf. Beteiligung) sind geregelt',
      ]),
      level('Führungsstruktur', 'Führung und Organisation tragen ein wachsendes Unternehmen.', [
        'Verantwortungsbereiche mit Führungskräften sind definiert',
        'Personalgewinnung und Einarbeitung folgen einem Prozess',
      ]),
      level(
        'Leistungsfähige Organisation',
        'Eine professionelle Organisation entwickelt sich eigenständig weiter.',
        [
          'Unternehmenskultur und Werte sind verankert',
          'Nachfolge und Vertretung für Schlüsselrollen sind geregelt',
        ],
      ),
    ],
  },
  {
    key: 'funding',
    name: 'Finanzierung',
    shortName: 'Finanzierung',
    description:
      'Ist der Finanzbedarf bekannt und die Finanzierung der nächsten Schritte gesichert?',
    levels: [
      level(
        'Bedarf unklar',
        'Die Arbeit erfolgt aus eigenen Mitteln; der Finanzbedarf ist noch nicht ermittelt.',
        [
          'Eigene Mittel und verfügbare Zeit sind realistisch eingeschätzt',
          'Erste Kostenpositionen sind notiert',
        ],
      ),
      level(
        'Bedarf abgeschätzt',
        'Der Finanzbedarf bis zum nächsten Meilenstein ist grob abgeschätzt.',
        [
          'Die Kosten bis zum nächsten Meilenstein sind kalkuliert',
          'Mögliche Finanzierungsquellen sind gesammelt',
        ],
      ),
      level(
        'Finanzierungsweg gewählt',
        'Passende Förderprogramme und Finanzierungsformen sind ausgewählt.',
        [
          'Geeignete Förderprogramme sind identifiziert und die Voraussetzungen geprüft',
          'Ein Zeitplan für Anträge liegt vor',
        ],
      ),
      level(
        'Erste Mittel beantragt',
        'Ein Antrag oder eine erste Finanzierungsanfrage ist gestellt.',
        [
          'Ein Förderantrag oder eine Finanzierungsanfrage ist eingereicht',
          'Die Unterlagen (Ideenpapier, Kalkulation) sind erstellt',
        ],
      ),
      level(
        'Anschubfinanzierung gesichert',
        'Die Finanzierung der nächsten Entwicklungsphase ist gesichert.',
        [
          'Fördermittel, Stipendium oder Eigenmittel decken die nächsten zwölf Monate',
          'Eine Finanzplanung mit Liquiditätsvorschau wird gepflegt',
        ],
      ),
      level(
        'Unterlagen für Kapitalgeber:innen',
        'Pitch-Unterlagen und Finanzplan sind für Kapitalgeber:innen aufbereitet.',
        [
          'Pitch Deck und Finanzmodell liegen vor',
          'Kapitalbedarf und Mittelverwendung sind begründet',
          'Erste Gespräche mit Kapitalgeber:innen oder Banken sind geführt',
        ],
      ),
      level('Verhandlungen', 'Konkrete Finanzierungsverhandlungen laufen.', [
        'Es liegt mindestens ein konkretes Angebot oder Term Sheet vor',
        'Die Unterlagen für eine Prüfung (Due Diligence) sind vorbereitet',
      ]),
      level(
        'Finanzierungsrunde abgeschlossen',
        'Eine Finanzierungsrunde oder gleichwertige Finanzierung ist abgeschlossen.',
        [
          'Die Verträge sind unterzeichnet und die Mittel geflossen',
          'Ein Berichtswesen gegenüber Kapitalgeber:innen ist eingerichtet',
        ],
      ),
      level(
        'Nachhaltig finanziert',
        'Das Unternehmen finanziert sich aus Umsätzen oder hat gesicherten Zugang zu Wachstumskapital.',
        [
          'Die Liquidität ist für mindestens 18 Monate gesichert oder das Unternehmen ist profitabel',
          'Eine Finanzierungsstrategie für weiteres Wachstum liegt vor',
        ],
      ),
    ],
  },
]
