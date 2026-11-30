# RTM Marseille

Les prochains passages des métros, trams et bus de la RTM (Marseille) dans Gladys : le nombre de minutes avant le prochain véhicule à vos arrêts, les alertes trafic de vos lignes, des déclencheurs de scène et un widget de tableau de bord.

Les données viennent du site public de la RTM (temps réel quand la RTM le fournit, horaires théoriques sinon). Aucun compte n'est nécessaire, mais l'intégration a besoin d'internet.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **RTM Marseille** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration :

- **Arrêts à suivre** : des paires `ligne:arrêt` séparées par des virgules, par exemple `M1:Vieux-Port, T2:Arenc, B1:Castellane, 82:Rond-Point du Prado`. Majuscules et accents sont indifférents, et un morceau du nom suffit (`T2:Arenc` trouve « Arenc Euroméditerranée »).
- **Seuil « départ imminent »** (5 minutes par défaut) : en dessous, le déclencheur « Départ imminent » est émis et l'arrêt passe en orange dans le widget.
- **Intervalle de rafraîchissement** (60 secondes par défaut, 30 au minimum).

Un doute sur le nom d'un arrêt ? Le bouton **Lister les arrêts d'une ligne** affiche, pour une ligne (`M1`, `T2`, `B1`, `82`…), les arrêts de chaque direction. Le bouton **Vérifier les arrêts** dit ce qui a été trouvé et ce qui ne l'a pas été.

Enregistrez, puis ouvrez l'onglet **Découverte** : chaque arrêt y apparaît **une fois par direction**, par exemple « M1 Vieux-Port → La Fourragère » et « M1 Vieux-Port → La Rose ». Ajoutez ceux qui vous intéressent. La direction qui se termine à l'arrêt (son terminus) n'est pas proposée : aucun véhicule n'en part.

## Utilisation

Chaque arrêt ajouté a trois valeurs :

- **Next departure** : minutes avant le prochain passage ;
- **Following departure** : minutes avant le passage suivant ;
- **Next departure time** : heure du prochain passage (`12:24`), ou `-` quand aucun passage n'est annoncé (la nuit). Les minutes gardent alors leur dernière valeur.

## Scènes et tableaux de bord

**Déclencheurs de scène**

- **Départ imminent** : un véhicule part d'un arrêt suivi dans moins de minutes que le seuil configuré. Émis une fois par véhicule. Filtre : l'arrêt. Variables : ligne, arrêt, destination, minutes avant le départ, heure de départ, donnée en temps réel ou non.
- **Alerte trafic** : la RTM publie une nouvelle perturbation (travaux, manifestation, incident…) sur une ligne suivie. Filtre : la ligne (`M1`…). Variables : ligne, titre, période, catégorie, détails. Les alertes déjà en cours au démarrage de l'intégration ne sont pas ré-émises.

**Action de scène**

- **Obtenir les prochains passages** : lit tout de suite les passages d'un arrêt et les donne aux actions suivantes de la scène — passage annoncé (oui/non), minutes et heure du prochain et du suivant, ligne, arrêt, destination. Par exemple pour un message vocal « prochain métro dans 4 minutes » quand vous partez de la maison.

**Widget « Prochains passages »**

Une ligne par arrêt avec les trois prochains passages (orange sous le seuil), les alertes trafic des lignes affichées et un bouton **Actualiser**. En choisissant un arrêt dans les réglages du widget, ses deux comptes à rebours s'affichent aussi en grand, en direct.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-rtm-marseille/issues).

Cette intégration n'est ni développée ni soutenue par la RTM.
