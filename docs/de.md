# Möhlenhoff Alpha 2

Diese Integration verbindet Gladys über dein lokales Netz mit einer
**Möhlenhoff Alpha 2** Basis, dem Regler einer Fußbodenheizung (EZR-Basis,
Raumbediengeräte und Stellantriebe): ohne Cloud, ohne Konto.

> **Ohne die Hardware entwickelt: Rückmeldungen willkommen.** Die Integration folgt der
> lokalen API, die die Home-Assistant-Integration und die Bibliothek
> moehlenhoff-alpha2 nutzen, und wurde gegen eine getreue Simulation aus
> echten Antworten von Alpha-2-Basen getestet. Erzähl uns auf
> [GitHub](https://github.com/guim31/gladys-alpha2/issues), wie sie mit
> deiner funktioniert.

Keine Verbindung zur Möhlenhoff GmbH.

## Was du bekommst

### Räume

Ein Gerät pro Heizzone (Raum) der Basis, nach dem Raum benannt
(`Wohnzimmer (Alpha 2)`):

- **Temperatur**: die Raumtemperatur;
- **Solltemperatur**: die gewünschte Temperatur, in Schritten von 0,2 °C
  innerhalb der an der Basis eingestellten Grenzen (meist 5 bis 30 °C);
- **Modus**: **Auto** (das Wochenprogramm der Basis), **Tag** oder
  **Nacht**, von Gladys als Zeitplan, Komfort und Nacht angezeigt;
- **Betrieb**: ob der Raum gerade Wärme anfordert (oder Kühlung, bei einer
  Basis im Kühlbetrieb);
- **Ventil 1**, **Ventil 2**…: eines pro Stellantrieb-Ausgang des Raums, an,
  wenn der Ausgang bestromt ist (Ventil offen);
- **Batterie schwach**: eines pro Raumbediengerät des Raums.

Ein Raum, dessen Raumbediengerät nicht mehr antwortet, behält seine Geräte,
aber bis zu seiner Rückkehr wird keine Temperatur veröffentlicht.

### Die Basis

Ein Gerät für die Basis selbst:

- **Alarm**: an, solange mindestens ein Alarm aktiv ist;
- **Alarmdetails**: die aktiven Alarme im Klartext, oder „Kein Alarm“.

Die Alarme sind **Raumbediengerät antwortet nicht** (Funkverbindung
verloren), **Batterie schwach** (schwach oder leer), **Fehler an der Basis**
(die Basis zählt Fehler) und **Basis antwortet nicht** (drei Abfragen
hintereinander fehlgeschlagen).

## Voraussetzungen

- Eine Alpha-2-Basis, die über ihren Ethernet-Anschluss mit deinem Netz
  verbunden ist, mit fester IP-Adresse (am besten eine DHCP-Reservierung im
  Router).
- Gladys 5.2 oder neuer.

## Konfiguration

1. Installiere die Integration: **Integrationen → Von GitHub installieren**,
   Adresse `https://github.com/guim31/gladys-alpha2`.
2. Gib im Tab **Konfiguration** die **IP-Adresse der Basis** ein. Dein
   Router zeigt sie an, oft unter einem Namen, der mit `EZR` beginnt.
3. **Aktualisierungsintervall**: wie oft die Basis gelesen wird,
   standardmäßig jede Minute. Eine Fußbodenheizung reagiert in Stunden:
   schneller lesen bringt nichts.
4. **Gladys darf die Heizung ändern**: standardmäßig aus, Gladys liest nur.
   Schalte es ein, um Sollwerte und Modi in Gladys, seinen Szenen und im
   Widget zu ändern und die Uhr der Basis zu stellen.
5. **Sprache der Gerätenamen**: die Sprache der Funktionsnamen, der
   Modusoptionen und der Alarmtexte (standardmäßig Französisch). Die Namen
   werden beim Hinzufügen eines Geräts vergeben: ändere sie vorher.
6. Speichere und füge dann die Basis und die gewünschten Räume im Tab
   **Entdeckung** hinzu.

## Aktionen

- **Verbindung prüfen**: liest die Basis jetzt und zeigt ihren Namen, ihre
  Räume, ihre Firmware und ihre Alarme.
- **Uhr der Basis stellen**: stellt die Uhr der Basis auf die Zeit von
  Gladys. Das Wochenprogramm folgt dieser Uhr, die nach einem Stromausfall
  abweicht, wenn die Basis keinen Internetzugang hat.

Änderungen von Sollwert und Modus wirken sofort an der Basis. In **Auto**
gilt ein neuer Sollwert bis zum nächsten Wechsel des Wochenprogramms; in
**Tag** oder **Nacht** wird er zum Tag- oder Nacht-Sollwert des Raums, wie am
Raumbediengerät.

## Szenen

Die Integration fügt dem Szenen-Editor eigene Karten hinzu (Gladys 5.1 oder
neuer), in der Kategorie **Integrationen**:

- **Alarm der Alpha-2-Basis** (Auslöser): ein neuer Alarm, einmal pro Alarm.
  Wähle einen Raum (die Alarme seiner Raumbediengeräte) oder die Basis
  (ihre eigenen Alarme: Fehler, antwortet nicht) und die Alarmarten; lass sie
  leer für alle. Die folgenden Aktionen können `{{triggerEvent.data.message}}`
  (eine fertige Meldung), `{{triggerEvent.data.room}}` und
  `{{triggerEvent.data.kind}}` (`room_unit`, `battery`, `base_error`,
  `unreachable`) nutzen. Alarme, die beim Start der Integration schon da
  sind, werden am Gerät der Basis angezeigt, nicht ausgelöst.
- **Modus aller Räume ändern** (Aktion): alle Räume der Basis in einem
  Schritt auf Auto, Tag oder Nacht: Nacht, wenn du übers Wochenende
  wegfährst, Auto, wenn du zurückkommst. Die Aktion gibt die Zahl der Räume zurück.
- **Uhr der Basis stellen** (Aktion): wie die Aktion oben, zum Beispiel
  einmal pro Woche oder nach der Zeitumstellung.

Sollwert und Modus eines Raums sind die üblichen Aktionen „Gerät steuern“
von Gladys. Die Aktionen brauchen **Gladys darf die Heizung ändern**.

## Dashboard

Füge das Widget **Alpha-2-Räume** hinzu: alle Räume auf einer Karte, mit
Raumtemperatur, Sollwert, dem Modus, wenn er nicht Auto ist, und einem
farbigen Punkt, solange der Raum Wärme anfordert; dann die aktiven Alarme.

- **Alarme zeigen**: standardmäßig an.
- **Tasten für alle Räume zeigen**: standardmäßig aus. Drei Tasten stellen
  alle Räume auf Auto, Tag oder Nacht; die aktuelle Wahl trägt ein Häkchen.
  Die Tasten erscheinen nur, wenn die Steuerung erlaubt ist.

## Grenzen

- Kühlbetrieb, Urlaubsmodus, Wochenprogramm und Installateureinstellungen
  der Basis ändert Gladys nicht: nutze dafür die Raumbediengeräte oder die
  Alpha-2-App.
- Die Ventilöffnung in Prozent, die neuere Firmwares liefern, wird nicht
  veröffentlicht: Gladys hat keinen allgemeinen Prozentsensor.
- Die Basis hat keine Authentifizierung und bedient eine Anfrage nach der
  anderen: die Integration liest sie als Ganzes, einmal pro Intervall.

## Fehlerbehebung

- „Die Alpha-2-Basis antwortet nicht“: prüfe ihre IP-Adresse, ihr
  Netzwerkkabel und öffne `http://<adresse>/data/static.xml` in einem
  Browser im selben Netz: ein XML-Dokument muss erscheinen.
- Nichts ändert sich, wenn du einen Sollwert verschiebst: prüfe, dass
  **Gladys darf die Heizung ändern** an ist und der Sollwert an der Basis
  nicht gesperrt ist.
- Die Protokolle der Integration findest du unter **Integrationen →
  Möhlenhoff Alpha 2 → Protokolle**; `LOG_LEVEL=debug` zeigt jede Abfrage.

## Danksagung

Aufgebaut auf der Arbeit der
[Home-Assistant-Integration](https://www.home-assistant.io/integrations/moehlenhoff_alpha2/)
(Apache 2.0) und der Bibliothek
[moehlenhoff-alpha2](https://github.com/j-a-n/python-moehlenhoff-alpha2) von
Jan Schneider, deren echte Basis-Dokumente als Testdaten dienen.
