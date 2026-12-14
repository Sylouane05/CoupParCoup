# État du projet

## Étape 1 — Socle web

La base V2 fournie dans l'archive a été intégrée à la racine `C:\CoupParCoup`. React Router gère l'accueil, l'aperçu statique du plateau et les chemins inconnus. La feuille historique est importée globalement et les ajustements de navigation et de petit écran sont isolés. Les trois fichiers de `CoupParCoupJs` ont été conservés à l'identique.

Vérifications locales avec Node.js 24 : installation hors ligne, contrôle TypeScript et build réussis. Les serveurs de développement et d'aperçu de production ont renvoyé HTTP 200 pour l'accueil, l'aperçu, une route inconnue et le module d'entrée. Le SHA-256 du CSS correspond à celui du fichier d'origine. Le rendu visuel dans un navigateur reste à vérifier.

## Référence V1

- `index.html` contient le menu, les éditeurs et listes de questions et de séries, l’import/export, la préparation, le plateau et le classement.
- `style.css` définit le dégradé radial, les cartes, les boutons en pilule, le vert des bonnes réponses, le rouge de l’intrus et le jaune du joueur actif.
- `script.js` stocke les données dans `localStorage`. L’export contient deux tableaux, `questions` et `series`, avec des identifiants numériques. L’import V2 devra préserver `question`, `propositions`, `fun_fact`, `intrus_index` et `question_ids` et valider les références.
- Les trois modes mélangent les questions dans la V1. Le marathon et le bac à sable dédupliquent les identifiants. Le score initial égale la taille de la partie, l’intrus retire un point et le tour avance après une sélection.
- La navigation finale incrémente l’index avant de calculer `index + 1`. Le moteur V2 devra compter les questions réellement jouées et vérifier la borne finale, y compris pour une partie d’une seule question.

## Suite

1. Vérification dans deux navigateurs d’une partie complète et de la reprise après rechargement.
2. L'import et l'export depuis l'administration sont reportés. Le jeu utilise les données déjà importées dans Firebase.
3. Étapes 13 et 14 - Tests multijoueurs et vérification des transitions et lectures autorisées par les règles RTDB. Documenter les limites observées sous Spark et poursuivre les ajustements ergonomiques.

Le dépôt local est initialisé et le socle Vite est commité.

## Étape 2 — Firebase Spark en local

Le SDK Firebase est installé et le module `src/firebase/local.ts` initialise les clients Authentication et Realtime Database pour le projet de démonstration `demo-coup-par-coup`. Hosting sert `dist/` et redirige les routes React vers `index.html`. Les règles Realtime Database refusent toute lecture et toute écriture.

La suite locale couvre Authentication, Realtime Database et Hosting. Le test de démarrage vérifie les refus d'accès pour un visiteur et un compte authentifié, ainsi que l'accueil et l'accès direct à `/apercu` via Hosting. Aucun projet distant n'est configuré.

## Étape 3 — Comptes joueurs

Les joueurs peuvent s'inscrire, se connecter et se déconnecter sur l'émulateur Authentication. Le pseudo normalisé en minuscules sans accents détermine directement l'adresse technique réservée à l'application. Firebase Auth garantit l'unicité et conserve la session côté navigateur. La route `/compte` attend la restauration de session avant de décider si elle doit rediriger vers la connexion.

La récupération par e-mail est indisponible avec les adresses techniques.

## Étape 4 — Rôle administrateur

Les règles Firebase vérifient l'UID du compte dans `adminUids` avant d'autoriser la lecture de `admin`. Un joueur peut lire sa propre entrée. La liste et le contenu du chemin `admin` sont en lecture seule pour les clients à ce stade. Le menu et la route `/admin` réagissent aux changements de rôle.

Les tests sur émulateur couvrent le refus d'accès pour un visiteur et un joueur, l'accès du compte autorisé, l'impossibilité de s'attribuer ou d'attribuer le rôle depuis un client et le retrait des droits. Le premier UID administrateur est à renseigner dans l'interface locale comme décrit dans le README.

Commit proposé : `feat: protège l’accès à l’administration`.

## Étape 5 - Administration des questions

La page `/admin` affiche les questions enregistrées et permet de les créer, modifier ou supprimer avec confirmation. Chaque question conserve le format de la V1 avec sept propositions, les anecdotes facultatives et l'index de l'intrus. Les règles Realtime Database réservent les écritures aux administrateurs et valident la structure des questions.

## Étape 6 - Administration des séries

L'administration permet de créer, modifier et supprimer les séries. Les questions sont conservées dans l'ordre de sélection. Les règles Realtime Database réservent les écritures aux administrateurs et vérifient que les références de chaque série pointent vers des questions existantes à l'enregistrement. Le projet Spark `coup-par-coup` contient les 33 questions et les 5 séries de la V1.

## Salons multijoueurs

Un joueur connecté peut créer un salon à partir d'une série non vide et inviter un autre joueur avec le code du salon. La liste des membres est synchronisée dans Realtime Database. Seul l'hôte peut fermer le salon. Le catalogue accessible aux joueurs contient les noms et compteurs des séries, et l'éditeur le met à jour avec la série dans la même opération.

## Première manche synchronisée

L'hôte lance la première question de la série lorsque deux joueurs sont présents. Les règles contrôlent l'ordre des tours et refusent les réponses déjà choisies ou déposées après la fin de la manche. Les textes des propositions sont lisibles par les joueurs connectés, et l'index de l'intrus reste réservé à l'administration. Évite de modifier la question en cours de manche, car le plateau et les règles s'appuient sur la question enregistrée.

## Partie complète

L'hôte passe à la question suivante en fin de manche. L'ordre des questions et la rotation se poursuivent jusqu'au classement final. Le score de départ égale le nombre de questions et chaque intrus sélectionné coûte un point à son auteur. Les scores sont recalculés à partir des réponses enregistrées, y compris après rechargement.
