# ADR 0025: Die Plattform duzt – überall

- **Status:** angenommen
- **Datum:** 2026-12-08 (Session 9)
- **Ersetzt:** die Konvention „Anrede Sie“ aus `AGENTS.md` (seit Session 1)

## Kontext

Bis Session 8 siezte die Plattform alle Nutzer:innen. Im ersten Feedback (Dezember 2026) wünschte
sich die Gründungsberatung das Du (M13) – so sprechen Beratung und Gründungsteams an der Hochschule
miteinander. Offen war, ob das Du nur gegenüber Gründer:innen gilt oder auch für Beratungsteam,
Admins, Plattformbetrieb und E-Mails (O18). Eine Mischung hätte bedeutet, dieselbe Fehlermeldung,
denselben Leerzustand und dieselbe E-Mail je Rolle doppelt zu pflegen – die meisten Texte sehen
alle Rollen.

## Entscheidung

- **Die Plattform duzt überall:** alle Rollen (Gründer:innen, Beratung, Admins, Betreiber:innen),
  alle Oberflächentexte, Fehlermeldungen, E-Mails, Datenpakete (auch die Datenauskunft nach
  Art. 15 DSGVO) und der KI-Assistent.
- **Kleinschreibung:** „du“, „dein“, „dich“, „dir“ – auch in E-Mails. Großgeschrieben nur am
  Satzanfang und in Bezeichnungen („Deine Frage“, „Du“ als Kennzeichnung der eigenen Person).
- **Einzahl:** Angesprochen wird die lesende Person, auch wenn es um ihr Team geht („dein Team“,
  „deine Freigabe“). „Ihr/euch“ nur in Inhalten, die ausdrücklich das ganze Team meinen (z. B. der
  Demo-Artikel zu Rollen im Team).
- **E-Mails** beginnen mit „Hallo {name},“ statt „Guten Tag“.
- **KI-Prompts** verlangen die Du-Form ausdrücklich (`team-advisor` v4, `team-briefing` v2,
  `news-summary` v2, `readiness-next-level` v2), damit Modellantworten zur Oberfläche passen.
- **Unverändert:** Gendern mit Doppelpunkt; Zitate, in denen Gründer:innen Dritte siezen (etwa
  Interviewfragen an Kund:innen in Wissensartikeln); Inhalte, die Nutzer:innen selbst schreiben.
- Die Entwickler- und Betriebsdoku (`docs/`, READMEs) ist keine Plattformoberfläche und bleibt, wie
  sie ist.

## Konsequenzen

- Neue Texte schreiben Agents und Entwickler:innen in der Du-Form (`AGENTS.md`, Konventionen).
- Organisationen, die siezen möchten, können das nicht einstellen. Eine Umschaltung bräuchte eine
  zweite Sprachdatei je Layer (`de-formal.json`) und eine Einstellung je Organisation – bewusst
  nicht gebaut, solange niemand danach fragt.
- Inhalte der Organisationen (Wissensartikel, Readiness-Kriterien) pflegt jede Organisation selbst;
  die Demo-Inhalte sind auf die Du-Form umgestellt.
