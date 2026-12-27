# La Ribambelle

Un mur de photos familial et un journal PDF à envoyer.

- Le site est une page simple, sans étape de compilation, servie par GitHub Pages.
- Les photos et les textes sont dans Supabase, en accès privé. Aucune photo n'est dans ce dépôt.
- `js/config.js` contient l'adresse du projet Supabase et sa clé **publique**. Aucune clé secrète ne doit être ajoutée ici.
- `sql/installation.sql` prépare un projet Supabase neuf (tables, règles d'accès, espace photos). Il faut aussi y autoriser les connexions anonymes.
- `.github/workflows/reveil.yml` évite la mise en pause du stockage gratuit.

Pour essayer en local : `python3 -m http.server`, puis ouvrir `http://localhost:8000`.
