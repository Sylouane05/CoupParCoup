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

Depuis l'accueil, choisir **Créer un compte** ou **Se connecter**. Le pseudo accepte 3 à 24 caractères après normalisation. Les espaces aux extrémités, la casse et les accents sont ignorés. Par exemple, `Éloi` et `eloi` désignent le même compte. Le pseudo normalisé est affiché dans **Mon compte**.

Firebase Auth gère les mots de passe et l'unicité via une adresse technique générée depuis le pseudo. La récupération par e-mail est indisponible. La session persiste dans le navigateur sur l'adresse utilisée jusqu'à déconnexion. Les comptes d'émulation sont temporaires par défaut et disparaissent au redémarrage de la suite.

## Donner le rôle administrateur en local

1. Démarrer la suite avec `npm run emulators` et créer un compte dans le jeu.
2. Dans [l’interface des émulateurs](http://127.0.0.1:4000), ouvrir **Authentication** et copier l’UID de ce compte.
3. Dans **Realtime Database**, ajouter dans `adminUids` une entrée dont la clé est cet UID et la valeur le booléen `true`. Créer le nœud `adminUids` s’il n’existe pas.

Le menu affiche **Administration** dès que le rôle est reconnu. Supprimer l’entrée retire l’accès. Chaque compte peut lire sa propre entrée. Seul un opérateur de la base peut modifier la liste. La gestion des questions et des séries sera ajoutée aux prochaines étapes.
