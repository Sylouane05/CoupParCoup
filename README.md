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
