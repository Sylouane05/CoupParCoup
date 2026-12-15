# Coup par Coup V2

Base Vite, React et TypeScript du jeu Coup par Coup. L’accueil reprend les classes du menu historique. Le lien **Aperçu du plateau** ouvre un écran statique qui montre les couleurs et la disposition de la V1.

La V2 se trouve à la racine `C:\CoupParCoup`. Les trois fichiers historiques sont conservés dans `CoupParCoupJs` comme référence. Le CSS principal de la V2 en est une copie exacte.

## Démarrage local

Prérequis de la configuration actuelle : Node.js 20.19+ sur la branche 20, ou Node.js 22.12+ (Node.js 24 recommandé), npm et Git.

```sh
npm ci
npm run dev
```

Ouvrir l’URL affichée par Vite.

```sh
npm run typecheck
npm run build
npm run preview
```

Le build inclut le contrôle TypeScript et génère `dist/`. L’aperçu utilise ces fichiers de production. Voir [l’état du projet](PROJECT_STATUS.md) pour les décisions et les étapes restantes.

## Firebase en local

Utiliser Node.js 24, un JDK 21 accessible via `java -version` et la CLI Firebase 15.33.0 accessible via `firebase --version`. Au besoin, installer la CLI avec `npm install -g firebase-tools@15.33.0`.

```sh
npm run emulators
```

Le projet de démonstration `demo-coup-par-coup` fonctionne avec les services locaux. Hosting sert le build sur [le port 5000](http://127.0.0.1:5000), Authentication écoute sur le port 9099 et Realtime Database sur le port 9000. L'interface de la suite est accessible sur [le port 4000](http://127.0.0.1:4000) si ses ressources sont disponibles. Pour le développement avec rechargement à chaud, lancer également `npm run dev` dans un autre terminal.

```sh
npm run test:emulators
```

Cette commande lance sa propre suite locale et l'arrête à la fin. Arrêter une suite déjà en cours avant de la lancer. Le test vérifie les comptes joueurs, la protection de la liste des administrateurs, l'accès aux données d'administration avant et après le retrait du rôle, et les routes React via Hosting.

## Comptes joueurs

### Utiliser Firebase en ligne

Dans le projet Spark, enregistre une application Web, active **Adresse e-mail/Mot de passe** dans Authentication et crée une Realtime Database en mode verrouillé. Copie `.env.example` dans `.env.firebase.local` et renseigne les valeurs du SDK Web, dont `databaseURL` pour la base créée.

Déploie les règles sur le projet dédié à Coup par Coup en indiquant son ID explicitement, puis lance Vite en mode Firebase.

```powershell
firebase deploy --only database --project ID_DU_PROJET
npm run dev:firebase
```

Le navigateur utilise alors les comptes et les questions du projet Spark. Pour promouvoir un compte, copie son UID depuis **Authentication** dans la console Firebase et ajoute `adminUids/<UID>` avec la valeur booléenne `true` dans **Realtime Database**. Le compte doit avoir été créé dans le projet Spark.

`npm run dev` continue d'utiliser les émulateurs. `npm run build:firebase` génère le build en ligne dans `dist-firebase/`.

### Publication sur Firebase Hosting

Avec la configuration Web dans `.env.firebase.local` et une session Firebase CLI connectée au projet, lance `npm run deploy:hosting`. La commande compile la version connectée à Spark et publie le site du projet `coup-par-coup`. Elle utilise `firebase.hosting.json`, qui redirige les routes React vers `index.html`. Les règles Realtime Database se déploient séparément.

### Inscription et connexion

Depuis l'accueil, choisir **Créer un compte** ou **Se connecter**. Le pseudo accepte 3 à 24 caractères après normalisation. Les espaces aux extrémités, la casse et les accents sont ignorés. Par exemple, `Éloi` et `eloi` désignent le même compte. Le pseudo normalisé est affiché dans **Mon compte**.

Firebase Auth gère les mots de passe et l'unicité via une adresse technique générée depuis le pseudo. La récupération par e-mail est indisponible. La session persiste dans le navigateur sur l'adresse utilisée jusqu'à déconnexion. Les comptes d'émulation sont temporaires par défaut et disparaissent au redémarrage de la suite.

## Donner le rôle administrateur en local

1. Démarrer la suite avec `npm run emulators` et créer un compte dans le jeu.
2. Dans [l’interface des émulateurs](http://127.0.0.1:4000), ouvrir **Authentication** et copier l’UID de ce compte.
3. Dans **Realtime Database**, ajouter dans `adminUids` une entrée dont la clé est cet UID et la valeur le booléen `true`. Créer le nœud `adminUids` s’il n’existe pas.

Le menu affiche **Administration** dès que le rôle est reconnu. Supprimer l'entrée retire l'accès. Chaque compte peut lire sa propre entrée. Seul un opérateur de la base peut modifier la liste.

Dans **Administration**, tu peux créer, modifier et supprimer des questions. Renseigne sept propositions, sélectionne l'intrus et ajoute les anecdotes souhaitées. Les questions sont enregistrées dans Realtime Database.

Dans **Administration → Séries**, nomme la série et ajoute ses questions dans l'ordre souhaité. Une série peut être vide. Retire une question des séries qui l'utilisent avant de la supprimer.

## Salons multijoueurs

Depuis l’accueil, **Jouer en solo** permet de choisir un mode et de lancer une partie privée avec son compte. Les séries, le score et les anecdotes suivent les mêmes règles qu’en multijoueur.

Le mode **Classique** mélange les questions d'une série. Le **Marathon** mélange les questions des séries sélectionnées. Le **Bac à sable** mélange les questions de toutes les séries non vides. Une question présente dans plusieurs séries n'apparaît qu'une fois par partie. Le tirage est partagé par tout le salon.

L'hôte peut passer une question en cours sans pénalité. Depuis le classement, **Rejouer** ramène tout le monde dans le même salon. Avant de relancer, l'hôte peut choisir **Modifier le mode ou les séries**. Le prochain lancement mélange à nouveau les questions selon ces réglages.

Un joueur absent peut revenir avec le même compte et le même code. Après environ 45 secondes sans signal de présence, l'hôte peut passer le tour de ce joueur à un participant connecté. Quand l'hôte est absent, un participant connecté peut reprendre son rôle depuis le salon.

Connecte-toi et ouvre **Jouer en ligne**. Choisis une série avec des questions, crée un salon et partage son code. Les autres joueurs connectés saisissent ce code dans **Rejoindre un salon**. La liste se met à jour à chaque arrivée ou départ. L'hôte ferme le salon depuis sa page.

Pour tester avec deux comptes depuis la même machine, utilise deux profils de navigateur ou une fenêtre privée pour le deuxième compte. En local, crée au moins une série non vide dans l'administration pour alimenter le catalogue de l'émulateur. Le projet Spark contient le catalogue issu de la V1.

Quand deux joueurs sont présents, l’hôte peut lancer la partie. Chacun répond à son tour. La manche se termine dès que quelqu’un sélectionne l’intrus ou que les six bonnes réponses sont trouvées. L’hôte passe alors à la question suivante et la rotation continue. Chaque joueur commence avec autant de points que la série compte de questions, et perd un point chaque fois qu’il sélectionne l’intrus. Le classement s’affiche après la dernière question. Une fois la partie lancée, le salon conserve ses participants jusqu’à sa fermeture.
