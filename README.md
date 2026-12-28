# La Ribambelle

Un mur de photos familial, avec réactions et commentaires, et un export PDF par mois.

- Le site est une page simple, sans étape de compilation, servie par GitHub Pages.
- Les photos et les textes sont dans Supabase, en accès privé. Aucune photo n'est dans ce dépôt.
- `js/config.js` contient l'adresse du projet Supabase et sa clé **publique**. Aucune clé secrète ne doit être ajoutée ici.
- `sql/installation.sql`, puis `sql/002_reactions_commentaires.sql`, préparent un projet Supabase neuf (tables, règles d'accès, espace photos). Il faut aussi y autoriser les connexions anonymes.
- `.github/workflows/reveil.yml` évite la mise en pause du stockage gratuit.

Pour essayer en local : `python3 -m http.server`, puis ouvrir `http://localhost:8000`.

À chaque mise à jour, augmentez partout le numéro `?v=` (dans `index.html` et les lignes `import` de `js/`), pour que les navigateurs prennent tous les fichiers neufs en même temps :
`sed -i 's/?v=6/?v=7/' index.html js/*.js`
