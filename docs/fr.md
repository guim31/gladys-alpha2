# Möhlenhoff Alpha 2

Cette intégration relie Gladys à une base **Möhlenhoff Alpha 2**, le
régulateur d'un plancher chauffant (base EZR, thermostats d'ambiance et
moteurs thermiques), sur votre réseau local : sans cloud, sans compte.

> **Développée sans le matériel : vos retours sont les bienvenus.** Elle suit
> l'API locale utilisée par l'intégration Home Assistant et la bibliothèque
> moehlenhoff-alpha2, et a été testée contre une simulation fidèle construite
> à partir de vraies réponses de bases Alpha 2. Dites-nous comment elle
> fonctionne avec la vôtre sur
> [GitHub](https://github.com/guim31/gladys-alpha2/issues).

Sans lien avec Möhlenhoff GmbH.

## Ce que vous obtenez

### Les pièces

Un appareil par zone de chauffage (pièce) de la base, au nom de la pièce
(`Salon (Alpha 2)`) :

- **Température** : la température de la pièce ;
- **Consigne** : la température voulue, réglable par pas de 0,2 °C dans les
  limites fixées sur la base (5 à 30 °C en général) ;
- **Mode** : **Auto** (le programme hebdomadaire de la base), **Jour** ou
  **Nuit**, affichés par Gladys comme Planning, Confort et Nuit ;
- **Fonctionnement** : la pièce demande de la chaleur en ce moment (ou du
  froid, sur une base en mode rafraîchissement) ;
- **Vanne 1**, **Vanne 2**… : une par sortie de moteur de la pièce, active
  quand la sortie est alimentée (vanne ouverte) ;
- **Pile faible** : une par thermostat d'ambiance de la pièce.

Une pièce dont le thermostat d'ambiance ne répond plus garde ses appareils,
mais aucune température n'est publiée jusqu'à son retour.

### La base

Un appareil pour la base elle-même :

- **Alarme** : active tant qu'au moins une alarme est en cours ;
- **Détail des alarmes** : les alarmes en cours en clair, ou « Aucune
  alarme ».

Les alarmes sont **Thermostat d'ambiance muet** (liaison radio perdue),
**Pile faible** (faible ou vide), **Erreur de la base** (la base compte des
erreurs) et **Base injoignable** (trois lectures de suite ont échoué).

## Prérequis

- Une base Alpha 2 reliée à votre réseau par son port Ethernet, avec une
  adresse IP fixe (une réservation DHCP dans votre box est l'idéal).
- Gladys 5.2 ou plus récent.

## Configuration

1. Installez l'intégration : **Intégrations → Installer depuis GitHub**,
   adresse `https://github.com/guim31/gladys-alpha2`.
2. Dans l'onglet **Configuration**, saisissez l'**Adresse IP de la base**.
   Votre box l'affiche, souvent sous un nom qui commence par `EZR`.
3. **Intervalle de rafraîchissement** : fréquence de lecture de la base, une
   minute par défaut. Un plancher chauffant réagit en heures : inutile de le
   lire plus vite.
4. **Autoriser Gladys à modifier le chauffage** : désactivé par défaut,
   Gladys ne fait que lire. Activez-le pour changer consignes et modes depuis
   Gladys, ses scènes et le widget, et pour régler l'horloge de la base.
5. **Langue des noms des appareils** : la langue des noms de
   fonctionnalités, des options de mode et des textes d'alarme (français par
   défaut). Les noms sont donnés à l'ajout d'un appareil : changez-la avant
   d'ajouter les appareils.
6. Enregistrez, puis ajoutez la base et les pièces voulues depuis l'onglet
   **Découverte**.

## Actions

- **Vérifier la connexion** : lit la base maintenant et indique son nom, ses
  pièces, son firmware et ses alarmes.
- **Régler l'horloge de la base** : règle l'horloge de la base sur l'heure de
  Gladys. Le programme hebdomadaire suit cette horloge, qui dérive après une
  coupure de courant quand la base n'a pas accès à internet.

Les changements de consigne et de mode s'appliquent aussitôt sur la base. En
**Auto**, une nouvelle consigne tient jusqu'au prochain changement du
programme hebdomadaire ; en **Jour** ou **Nuit**, elle devient la consigne de
jour ou de nuit de la pièce, comme sur le thermostat d'ambiance.

## Scènes

L'intégration ajoute ses propres cartes à l'éditeur de scènes (Gladys 5.1 ou
plus récent), dans la catégorie **Intégrations** :

- **Alarme de la base Alpha 2** (déclencheur) : une nouvelle alarme, une
  fois par alarme. Choisissez une pièce (les alarmes de ses thermostats
  d'ambiance) ou la base (ses propres alarmes : erreur, injoignable), et les
  types d'alarmes ; laissez vide pour tout. Les actions suivantes peuvent utiliser
  `{{triggerEvent.data.message}}` (un message prêt à envoyer),
  `{{triggerEvent.data.room}}` et `{{triggerEvent.data.kind}}` (`room_unit`,
  `battery`, `base_error`, `unreachable`). Les alarmes déjà présentes au
  démarrage de l'intégration sont affichées sur l'appareil de la base, pas
  déclenchées.
- **Changer le mode de toutes les pièces** (action) : toutes les pièces de la
  base en Auto, Jour ou Nuit en une fois : Nuit quand vous partez pour le
  week-end, Auto à votre retour. Elle renvoie le nombre de pièces.
- **Régler l'horloge de la base** (action) : comme l'action ci-dessus, par
  exemple une fois par semaine ou après le passage à l'heure d'été.

La consigne et le mode d'une pièce sont les actions habituelles « Contrôler
un appareil » de Gladys. Les actions demandent **Autoriser Gladys à modifier
le chauffage**.

## Tableau de bord

Ajoutez le widget **Pièces Alpha 2** : toutes les pièces sur une carte, avec
la température, la consigne, le mode quand ce n'est pas Auto, et une pastille
de couleur quand la pièce demande de la chaleur ; puis les alarmes en cours.

- **Afficher les alarmes** : activé par défaut.
- **Afficher les boutons pour toutes les pièces** : désactivé par défaut.
  Trois boutons mettent toutes les pièces en Auto, Jour ou Nuit ; le choix
  en cours porte une coche. Ils n'apparaissent que si le pilotage est
  autorisé.

## Limites

- Le mode rafraîchissement de la base, son mode vacances, son programme
  hebdomadaire et ses réglages d'installateur ne sont pas modifiés par
  Gladys : utilisez pour cela les thermostats d'ambiance ou l'appli Alpha 2.
- L'ouverture des vannes en pourcentage, donnée par les firmwares récents,
  n'est pas publiée : Gladys n'a pas de capteur de pourcentage générique.
- La base n'a pas d'authentification et ne sert qu'une requête à la fois :
  l'intégration la lit en entier, une fois par intervalle.

## Dépannage

- « La base Alpha 2 ne répond pas » : vérifiez son adresse IP, son câble
  réseau, et ouvrez `http://<adresse>/data/static.xml` dans un navigateur du
  même réseau : un document XML doit s'afficher.
- Rien ne change quand vous bougez une consigne : vérifiez que **Autoriser
  Gladys à modifier le chauffage** est activé, et que la consigne n'est pas
  verrouillée sur la base.
- Les logs de l'intégration sont dans **Intégrations → Möhlenhoff Alpha 2 →
  Logs** ; `LOG_LEVEL=debug` montre chaque lecture.

## Crédits

Construite sur le travail de
l'[intégration Home Assistant](https://www.home-assistant.io/integrations/moehlenhoff_alpha2/)
(Apache 2.0) et de la bibliothèque
[moehlenhoff-alpha2](https://github.com/j-a-n/python-moehlenhoff-alpha2) de
Jan Schneider, dont les vrais documents de base servent de jeux de test.
