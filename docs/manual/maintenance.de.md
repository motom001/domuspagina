# Systemzustand und Wartung

[English](maintenance.md) · **Deutsch**

Für den Menschen, der DomusPagina betreibt: sehen, wie es dem Server geht, und DomusPagina eine Weile schließen, wenn du daran arbeitest.

## Wie geht es dem Server?

**Werkbank → Systemzustand** zeigt:

- **Auslastung:** CPU, Arbeitsspeicher und Netzwerk des Containers, mit der letzten Stunde.
- **Der ganze Server,** soweit der Container ihn sehen kann.
- **Prozesse:** DomusPagina und die kleinen Server der Seiten (sie heißen alle `node`), mit CPU und Arbeitsspeicher. So siehst du, wenn einer davon zu viel braucht.
- **Speicherplatz:** wie voll die Ordner `data` und `backup` sind. DomusPagina warnt dich auf der Übersicht, bevor einer voll ist; ab wann, legst du fest.

![Der Systemzustand in der Werkbank](images/health-de.png)

## DomusPagina eine Weile schließen

Vor einem Update oder einer Wiederherstellung sollte niemand gleichzeitig arbeiten. Dafür gibt es den **Wartungsmodus**. Gib seinen Namen in die Suche ein oder zeig ihn unter **Werkbank anpassen** in der Navigation an.

1. Schreib, wenn du magst, einen kurzen Text für alle und wähle den Beginn und das erwartete Ende.
2. Drück auf **Wartung ankündigen**. Alle, die angemeldet sind, sehen eine Leiste mit Countdown.
3. Zum Beginn werden alle außer dir abgemeldet. Seiten ohne Anmeldung, auch die im Heimnetz, sagen, dass DomusPagina gerade gewartet wird. KI-Assistenten und Upload-Links werden abgewiesen, und neue Dateien warten im Eingang.
4. Drück auf **Wartung beenden**, wenn du fertig bist. Der Modus bleibt auch über einen Neustart hinweg an.

**Jetzt sofort sperren** lässt die Ankündigung weg, zum Beispiel wenn ein Gerät mit einer Anmeldung verloren ging.
