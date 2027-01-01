# Benutzer

[English](people.md) · **Deutsch**

Alle mit einem Konto sehen die Anwendungen, die für sie offen sind, zuerst also alle im Heimnetz. Wie du eine Anwendung nur bestimmten Menschen zeigst, auch von außen oder jedem ohne Anmeldung, steht unter [Rollen und Berechtigungen](roles.de.md). Nur wer verwalten darf, sieht die Werkbank.

![Der Bereich „Benutzer“ in der Werkbank](images/people-de.png)

## Jemanden einladen

1. **Werkbank → Benutzer → + Benutzer**, Name und E-Mail-Adresse eintragen, dann **Benutzer anlegen und einladen**.
2. DomusPagina zeigt einen **Link**. Kopiere ihn und gib ihn selbst weiter, zum Beispiel über einen Messenger. DomusPagina verschickt keine E-Mails, auch wenn das an dieser Stelle so steht.
3. Der Mensch öffnet den Link und wählt ein Passwort. Der Link gilt einmal und sieben Tage lang.

Ist der Link abgelaufen, öffne den Menschen unter **Benutzer** und drück unter **Anmeldung und Sicherheit** auf **Einladung erneut senden**. Du bekommst einen neuen Link.

## Jemand hat das Passwort vergessen

Öffne den Menschen unter **Benutzer** und drück unter **Anmeldung und Sicherheit** auf **Passwort-Link erzeugen**. Gib den Link weiter; er gilt einmal und eine Stunde lang. Bis dahin gilt noch das alte Passwort.

## Ich verwalte DomusPagina und habe mein Passwort vergessen

Kann dir ein anderer Mensch, der verwalten darf, einen Passwort-Link erzeugen, ist das der kürzeste Weg. Sonst kommst du über den Ordner `data` wieder hinein. Lösche dort nichts, sonst gehen Konten und Seiten verloren.

1. Leg im Ordner `data`, neben `app.db`, eine Textdatei mit dem Namen `RESCUE` an, unter Windows zum Beispiel mit dem Editor. Heißt sie `RESCUE.txt`, geht das auch.
2. Schreib nur diese eine Zeile hinein, mit der E-Mail-Adresse deines Kontos, und speichere:

   ```text
   EMERGENCY_ACCESS admin@example.org
   ```

3. Schließ die Datei, warte eine halbe Minute und öffne sie neu. Jetzt steht darin ein Link.
4. Öffne den Link und leg ein neues Passwort fest. Er gilt einmal und 15 Minuten lang. Gib ihn niemandem.

Danach enden alle Sitzungen dieses Kontos, und sein zweiter Faktor ist entfernt; richte ihn neu ein. Die Datei löscht sich nach 15 Minuten selbst.

- **Du weißt die Adresse nicht mehr:** Schreib nur `EMERGENCY_ACCESS`. Dann entsteht ein neues Konto, das verwalten darf; seine Adresse steht in der Datei. Setz damit unter **Benutzer** dein altes Konto zurück und sperre das neue wieder.
- **In der Datei ändert sich nichts:** Schau in das Protokoll des Containers (`docker compose logs domuspagina`). Dort steht, ob die Zeile nicht passt oder ob der Container die Datei nicht beschreiben darf. Sie muss demselben Benutzer gehören wie der Ordner `data`.

## Jemanden verwalten lassen

Öffne den Menschen unter **Benutzer**, dann **Rollen und Berechtigungen → Darf die App verwalten**, und speichere. Danach sieht er die Werkbank und kann Seiten veröffentlichen und entfernen.

## Mit einem Passkey anmelden

Ein Passkey ist eine Anmeldung mit Fingerabdruck, Gesicht oder der PIN des Geräts, ohne ein Passwort, das jemand erraten oder weitergeben könnte. Alle richten ihren eigenen unter **Mein Konto → Sicherheit → Passkeys** ein; danach reicht auf der Anmeldeseite **Mit Passkey anmelden**. Dafür muss in `DOMUSPAGINA_PUBLIC_URL` die Adresse mit https stehen.

## Die Anmeldung sicherer machen

Unter **Werkbank → Anmeldeschutz** steht alles beisammen:

- **Fehlversuche:** nach wie vielen falschen Passwörtern eine Anmeldung gesperrt wird und wie lange. Adressen, die du unter **Nie sperren** einträgst, sind ausgenommen.
- **Zwei-Faktor-Anmeldung und Passkeys:** ob du sie von allen verlangst, die verwalten dürfen, oder auch von allen anderen. Wer noch nichts davon hat, richtet es bei der nächsten Anmeldung ein, bevor sich etwas anderes öffnet; wer schon angemeldet ist, kann bis dahin weiterarbeiten. Aussperren kannst du dich nicht: Auf der Seite zum Einrichten kann ein Admin die Pflicht für Admins wieder ausschalten.
- **Anmeldung über einen Anbieter:** Betreibst du zu Hause einen Dienst wie Authentik oder Keycloak, können sich alle darüber anmelden (OpenID Connect).
- **Gesperrte Anmeldungen:** wer gerade gesperrt ist. Mit **Freigeben** geht es sofort wieder.

![Der Bereich „Anmeldeschutz“](images/sign-in-protection-de.png)

## Wenn jemand geht

Öffne den Menschen unter **Benutzer**, dann **Zugang → Anmeldung sperren**. Das beendet sofort alle seine Sitzungen. Eine Einladung, die nie angenommen wurde, lässt sich stattdessen löschen.
