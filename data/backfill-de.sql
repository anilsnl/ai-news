-- German backfill for existing articles (written in own words from the EN texts)
INSERT OR REPLACE INTO article_i18n (article_id, lang, title, summary, body) VALUES ('2026-12-02-joint-statement-post-quantum', 'de', 'Neun Technologiekonzerne fordern einen schnellen Umstieg auf Post-Quanten-Kryptografie', 'Amazon, Anthropic, Apple, Cloudflare, Google, Meta, Microsoft, OpenAI und Oracle rufen Organisationen gemeinsam dazu auf, die Post-Quanten-Standards des NIST so bald wie möglich einzuführen.', 'In einer gemeinsamen Erklärung vom 2. Dezember 2026 stellten sich neun große Technologieunternehmen hinter die Empfehlungen der US-Regierung zur Post-Quanten-Kryptografie (PQC).

## Was die Erklärung sagt

- Organisationen sollen die Algorithmen aus den PQC-Standards des NIST übernehmen.
- Die Umstellung soll so bald wie möglich erfolgen.
- Die Unternehmen wollen Organisationen und Regierungen bei der Umstellung im gesamten Internet unterstützen.

Eine konkrete Frist oder eine Zielmarke nennt die Erklärung nicht; die einzige zeitliche Angabe lautet „so bald wie möglich“. Eine zweite Erklärung von Anthropic und OpenAI wenige Tage später lieferte den Hintergrund.

## Was das für Entwickler bedeutet

Teams, die für TLS, Signaturen und Schlüsselaustausch auf klassische Verfahren setzen, sollten diese Abhängigkeiten erfassen und den Wechsel auf PQC-fähige Bibliotheken planen.');
INSERT OR REPLACE INTO article_i18n (article_id, lang, title, summary, body) VALUES ('2026-12-05-anthropic-openai-crypto-weaknesses', 'de', 'Anthropic und OpenAI: Unveröffentlichte Modelle fanden Schwächen in verbreiteter Kryptografie', 'Forschende beider Unternehmen stießen beim Testen noch unveröffentlichter Modelle unabhängig voneinander auf Schwächen in der Mathematik hinter Teilen der Kryptografie, die das Internet schützt, und meldeten sie der US-Regierung.', 'Anthropic und OpenAI veröffentlichten am 5. Dezember 2026 eine gemeinsame Erklärung. Nach Angaben der Unternehmen fanden Forschende beim Testen von Modellen vor deren Veröffentlichung seit Langem bestehende Schwächen in der Mathematik, auf der Teile weit verbreiteter Kryptografie beruhen.

## Die wichtigsten Punkte

- Die Funde betreffen die Post-Quanten-Standards (PQC) des NIST nicht und sind laut den Unternehmen keine unmittelbare Gefahr für die Öffentlichkeit.
- Beide Unternehmen meldeten die Schwächen umgehend der US-Regierung; die Mitteilung der NSA vom 2. Dezember bezog sich auf diese Entdeckungen.
- Die Unternehmen haben ihre eigene PQC-Umstellung von mehreren Jahren auf **das erste Halbjahr 2027** vorgezogen; kritische Systeme sollen früher fertig sein.
- Methoden und Zeitabläufe der Entdeckungen werden nicht veröffentlicht, der Zugang zu den Ergebnissen ist beschränkt, und die Sicherheit rund um die leistungsfähigsten Modelle wurde verschärft.
- Schutzmaßnahmen werden ausgebaut, damit kommerzielle und interne Modelle nicht bei der Entwicklung neuer Angriffe auf verbreitete Kryptografie helfen.

Die Unternehmen argumentieren, dass Tests der kryptografischen Fähigkeiten von Modellen vor der Veröffentlichung den Verteidigern Zeit verschaffen. Diese Entwicklung erklärt auch die Dringlichkeit des Aufrufs vom 2. Dezember, auf Post-Quanten-Kryptografie umzusteigen.');
INSERT OR REPLACE INTO article_i18n (article_id, lang, title, summary, body) VALUES ('2026-12-10-alphafold-kinome', 'de', 'AlphaFold Kinome kartiert das interne Signalnetz der Zelle', 'AlphaFold Kinome von Google DeepMind baut auf AlphaFold 3 auf und sagt vorher, welche Kinase welches Protein mit einer Phosphatgruppe markiert; über 150 Millionen Vorhersagen für sechs Arten sind frei verfügbar.', 'Google DeepMind stellte AlphaFold Kinome am 10. Dezember 2026 vor. Das Modell sagt vorher, welche Kinasen, also die Signalenzyme der Zelle, welche Zielproteine phosphorylieren. Für mehr als 95 % der bekannten Phosphorylierungsstellen ist die zuständige Kinase unbekannt.

## Technischer Ansatz

- Kinase, vollständiges Zielprotein und Kofaktoren werden gemeinsam in 3D modelliert. So werden auch weiter entfernte Andockstellen erfasst, die kurze Peptid-Screens übersehen.
- Im Test mit allen 372 aktiven menschlichen Serin/Threonin-Kinasen landet die tatsächliche Kinase typischerweise unter den ersten 12, bei Peptid-Screens unter den ersten 33.
- Jede Vorhersage hat einen Konfidenzwert; bei sehr unsicheren Stellen gibt das Modell keine Vorhersage ab.
- Obwohl es nur mit Daten von Mensch und Maus trainiert wurde, setzte es die richtige Kinase unter 109 Kinasen der Spalthefe im Median auf Rang 4.

## Überprüfung und Zugang

In Experimenten mit dem Francis Crick Institute verloren vorhergesagte Zielproteine ihre Phosphatgruppen innerhalb von Minuten, sobald die passende Kinase abgeschaltet wurde. Mehr als 150 Millionen Vorhersagen für sechs Arten stehen in der AlphaFold-Datenbank kostenlos für nichtkommerzielle Forschung bereit.');
INSERT OR REPLACE INTO article_i18n (article_id, lang, title, summary, body) VALUES ('2026-12-15-anthropic-deceptive-recruitment', 'de', 'Anthropic unterbindet Einsatz von Claude bei einer täuschenden Rekrutierung für den Kriegsdienst', 'Anthropic, OpenAI und Meta haben ein Netzwerk aufgedeckt und gestört, das Arbeitssuchende in Ländern mit niedrigem Einkommen mit zivilen Jobangeboten in Russlands Krieg gegen die Ukraine lockte; laut Anthropic diente Claude dabei als Verwaltungshilfe.', 'In einem Bericht vom 15. Dezember 2026 beschreibt Anthropic eine täuschende Rekrutierungsaktion, die nach Einschätzung der Ermittelnden über eine Scheinfirma in Moskau lief. Anthropic, OpenAI und Meta entdeckten jeweils unterschiedliche Teile davon.

## So lief die Aktion ab

- Arbeitssuchenden in Ländern wie Simbabwe, der Demokratischen Republik Kongo und Ecuador wurden zivile Stellen etwa als Fahrer oder Techniker angeboten; Unterlagen deuten darauf hin, dass sie an die Front geschickt werden sollten.
- Genutzt wurden Werbeanzeigen in sozialen Netzwerken in mindestens neun Ländern und ein Bot, der sich als menschlicher Personalvermittler ausgab.
- Die Angeworbenen sollten eine App außerhalb des offiziellen Stores installieren; Anthropics Analyse fand darin Überwachungsfunktionen wie Standortverfolgung und das Mitlesen von Anrufen und Nachrichten.

## Wie Claude missbraucht wurde

Claude wurde genutzt, um ein CRM und die App zu bauen sowie mehrsprachige Anwerbetexte, Berichte und Reisepläne zu schreiben. Manche Anfragen, etwa das Fälschen eines Kontoauszugs, lehnte es ab. Laut Anthropic wirkten die meisten einzelnen Anfragen alltäglich; der schädliche Zweck wurde erst im Gesamtbild deutlich.

## Reaktion

Konten wurden gesperrt, Erkennungsmerkmale mit anderen Plattformen und Behörden geteilt, eine YARA-Regel zur Erkennung der App veröffentlicht und ein eigener Erkennungsprozess für täuschende Rekrutierung eingerichtet.');
INSERT OR REPLACE INTO article_i18n (article_id, lang, title, summary, body) VALUES ('2026-12-15-anthropic-independent-evaluators', 'de', 'Anthropic schlägt sieben Grundsätze für unabhängige Prüfer in KI-Laboren vor', 'Anthropic hat sieben Grundsätze für Gesetze veröffentlicht, nach denen unabhängige Prüforganisationen Entwickler fortgeschrittener KI von innen bewerten sollen, und drängt den Gesetzgeber, sie 2027 zu verabschieden.', 'Am 15. Dezember 2026 stellte Anthropic einen Vorschlag für einen Rechtsrahmen vor, nach dem unabhängige Prüforganisationen (IVOs) Unternehmen, die fortgeschrittene KI entwickeln, von innen bewerten. Das Unternehmen sagt, es habe bereits ein Team von METR eingebunden, und hält diese Praxis branchenweit für notwendig.

## Geltungsbereich

Die Gesetze sollen für Entwickler oberhalb festgelegter KI-Umsatz- oder Ausgabenschwellen gelten sowie für Modelle, die mit mehr als 10²⁵ FLOPs trainiert wurden.

## Die sieben Grundsätze in Kürze

1. Konzentration auf festgelegte katastrophale Risiken: Kontrollverlust, automatisierte KI-Forschung, biologische Waffen, offensive Cyberoperationen und die Sicherheit der Modellgewichte.
2. Prüfen, ob Entwickler ihre eigenen Sicherheitsrichtlinien einhalten, und zu eigenen Risikoeinschätzungen kommen.
3. Empfehlungen sind nicht bindend, doch Regierungen könnten Bußgelder oder Auflagen anstreben, wenn Probleme nicht behoben werden.
4. Prüfern ähnlichen Zugang wie dem internen Sicherheitsteam geben: interne Modelle, Rechenleistung, Dokumente und Gespräche mit Beschäftigten.
5. Berichte veröffentlichen, auch mit ungünstigen Ergebnissen, ohne redaktionellen Einfluss der Entwickler.
6. Unabhängigkeit schützen, zum Beispiel über einen gemeinsamen Fonds.
7. Das Fachgebiet durch Zulassungen, Fördermittel und Ausbildung stärken.

Anthropic weist darauf hin, dass Fragen offen bleiben, etwa welche Risikostufen welche staatlichen Maßnahmen auslösen sollten.');
INSERT OR REPLACE INTO article_i18n (article_id, lang, title, summary, body) VALUES ('2026-12-15-gemini-4-science', 'de', 'Gemini 4 in der Forschung: von Quantenphysik bis Enzymdesign', 'Google DeepMind zeigt Fallstudien, in denen Gemini-Agenten auf der Plattform Antigravity bei Quantenphysik, Proteinstrukturvorhersage, Enzymentwicklung und Simulationssoftware geholfen haben.', 'Am 15. Dezember 2026 veröffentlichte das Wissenschaftsteam von Google DeepMind Fallstudien, in denen Forschende Gemini-Modelle in Google Antigravity, der Agentenplattform des Unternehmens, einsetzen.

## Die wichtigsten Ergebnisse

- **Quantenphysik:** Patrick Hayden von der Stanford University fand gemeinsam mit Gemini eine Familie dreidimensionaler Quantenmodelle, die gegen wärmebedingtes Rauschen widerstandsfähig sind; der Beweis wurde in Lean 4 formal geprüft. Es handelt sich um einen noch nicht begutachteten Vorabdruck.
- **Proteinstruktur:** Bei CASP17 hoben von Gemini-Agenten vorbereitete Eingaben den durchschnittlichen TM-Score von AlphaFold 3 über 15 Ziele von 0,66 auf 0,84.
- **Enzymentwicklung:** Mehr als 800 Enzyme für drei Reaktionen wurden entworfen und im Labor getestet; etwa ein Drittel der Rubisco-Entwürfe setzte CO₂ schneller um als das natürliche Enzym, um bis zum 1,37-Fachen.
- **Simulationssoftware:** 9 der 10 meistzitierten Open-Source-Simulationsprogramme wurden beschleunigt, mit 63 übernommenen Pull Requests und im Schnitt bis zu 54 % kürzeren Laufzeiten.

## Zugang

Ein im Oktober gestartetes Pilotprogramm erhielt rund 50.000 Bewerbungen und hat mehr als 10.000 Forschende aus Hochschulen und gemeinnützigen Einrichtungen in über 100 Ländern und Regionen aufgenommen.');
