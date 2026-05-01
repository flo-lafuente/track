# NutriTrack v2 — Résumé du projet (briefing de continuité)

À fournir en début d'une nouvelle conversation pour reprendre le contexte.

---

## Localisation

- **Fichier app** : `C:\Users\Flo\Desktop\APP TRACK\nutritrack-v2\index.html` (un seul fichier HTML/CSS/JS)
- **Manifest PWA** : `C:\Users\Flo\Desktop\APP TRACK\nutritrack-v2\manifest.json`
- C'est une **Progressive Web App mobile** (max-width 480px), single-file, **tout en localStorage** (pas de backend).

## Stack & esthétique

- HTML/CSS/JS vanilla, polices Geist + Geist Mono via Google Fonts.
- Palette beige/noir minimaliste (variables CSS dans `:root` : `--bg #F7F6F2`, `--surface #FFFFFF`, `--accent #1A1917`, `--green #3A6B0F`, etc.).
- Animations fines avec `cubic-bezier(.16,1,.3,1)`, transitions sobres.
- Aucune dépendance externe (pas de framework, pas de build).

## Compte admin "système"

- **Pseudo** : `khamja` (insensible à la casse)
- **Mot de passe** : `zkYz9JUe!`
- Hardcodé via `ensureAdminAccount()` au boot. Recréé automatiquement s'il est supprimé du localStorage.
- Le compte admin ne peut pas se supprimer lui-même via l'UI.

## Architecture des données (clés localStorage)

| Clé | Contenu |
|-----|---------|
| `nt_users` | `{<userId>: {id, username, name, pw (btoa), role:'admin'|'user', disabled?, createdAt}}` |
| `nt_session` | userId actif |
| `nt_db_global` | base d'aliments (200 par défaut, **versioned** via `DB_VERSION=2`) |
| `nt_ex_global` | bibliothèque exercices (120 par défaut, **versioned** via `EX_VERSION=2`) |
| `nt_sessions_global` | `{<userId>: [{id, dateKey, dateISO, message, fromId, fromName, exercises:[{exId}], validated?, validatedAt?, createdAt}]}` |
| `nt_archives_global` | `{<userId>: [...sessions archivées avec snapshot user]}` |
| `nt_u_<userId>_goals` | `{k, p, c, f, steps, lockedByAdmin?, lockedAt?}` |
| `nt_u_<userId>_workouts` | `{<dateKey>: {fromAdmin?, sessionId?, coachMsg?, coachName?, exercises:[{exId, sets:[{reps,weight}]}], validated?, validatedAt?}}` |
| `nt_u_<userId>_hist` | historique nutrition `{<dateKey>: {k,p,c,f,steps}}` |

`dateKey` = `${year}-${month}-${day}` (mois 0-indexé, **pas zero-padded**). `dateISO` = format `YYYY-MM-DD`.

## Auth & rôles

- Login uniquement par **pseudo + mot de passe** (pas d'email, pas d'inscription publique, pas de mode invité).
- Premier lancement : si aucun user → seed automatique de Khamja, puis écran login.
- L'admin crée et gère tous les autres comptes (rôle `user`).
- Un compte `disabled:true` ne peut pas se connecter (et est éjecté au boot).

## Fonctionnalités utilisateur

### Onglet "Journal" (nutrition)
- Compteur kcal animé du jour, barre de progression.
- 3 macros (Prot/Gluc/Lip) avec valeurs et objectifs.
- Bloc Activité : input du nombre de pas + checkbox objectif atteint, calcul auto des kcal brûlées (×0.04).
- 4 repas (Petit-déj, Déjeuner, Collation, Dîner) → modal de sélection d'aliment + saisie quantité en grammes.
- L'avatar (initiale du prénom) en haut à droite ouvre le panneau Profil.

### Onglet "Sport" (entraînement)
- Bibliothèque de **120 exercices** : 20 par groupe (Dos, Jambes, Épaules, Pecs, Bras) + **20 Abdos**.
- Chaque exo a un picto SVG minimaliste (constants `EX_ICONS`, ligne stroke).
- Modal de sélection avec recherche + filtres par groupe musculaire (chips).
- Pour chaque exo ajouté : carte avec icône, nom, groupe, sets éditables (reps + poids), bouton remplacer (swap), bouton supprimer.
- 3 séries vides à l'ajout. Bouton "+ Ajouter une série" pour étendre.
- Si séance recommandée par admin → carte verte en haut avec message du coach.
- Bouton **"Valider la séance"** en bas → marque le workout `validated:true`. Devient une barre verte "Séance validée ✓" avec bouton "Annuler". La validation est répliquée dans `nt_sessions_global` pour que l'admin la voie.
- Au login, si séance assignée pour aujourd'hui non validée → **dialog "Séance du jour"** avec boutons "Plus tard" / "Voir ma séance".

### Onglet "Calendrier"
- Vue mensuelle, navigation par flèches.
- Dot vert sur les jours avec nutrition, dot foncé sur les jours avec entraînement (les deux peuvent coexister).
- Au clic sur un jour : récap nutrition + récap séance (avec coche si validée).
- **Prévisualisation des séances futures** : les jours avec séance assignée mais pas encore reçue affichent une carte "Séance prévue par [admin]" en bordure pointillée avec liste des exos + message coach.

### Onglet "Objectifs"
- 5 inputs : Calories, Protéines min., Glucides min., Lipides min., Pas min.
- Si l'admin a verrouillé les objectifs (`lockedByAdmin`) : inputs disabled, bouton Enregistrer caché, encart "Objectifs définis par ton coach".
- Visible pour les users normaux ; modifiable seulement si non locked.

### Onglet "Aliments"
- **Caché aux non-admins** (display:none sur `#nt-ali`). Les users normaux n'accèdent à la base qu'à travers le modal d'ajout d'aliment au repas (recherche).
- Pour l'admin : recherche + bouton "+ Ajouter un aliment" + formulaire (Nom, Kcal/100g, P, G, L). Écrit dans `nt_db_global`.

### Profil
- Panneau qui slide depuis la droite. Avatar, nom, email/pseudo.
- Stats du jour, jours de suivi, aliments enregistrés.
- Bouton "Se déconnecter".

## Fonctionnalités admin (depuis le profil — section visible si role=admin)

### "Gestion des comptes"
- Liste des users avec badge "Admin", tag rouge "Désactivé", date de création.
- Formulaire de création (pseudo + prénom + mot de passe ≥8 caractères).
- Pour chaque user (sauf admin et soi-même) : bouton **"Désactiver"** (toggle réactiver) + bouton **"Supprimer"** (purge user-namespaced data + sessions + archives).

### "Gestion des séances"
- Sélection user cible (dropdown des non-admins) + date + composition d'exercices (modal exo en mode admin) + message libre.
- Bouton "Assigner la séance" → écrit dans `nt_sessions_global[userId]`.
- Si une séance existe déjà à cette dateKey, elle est remplacée.
- Liste **groupée par utilisateur** (header avec nom + nb de séances + nb de validées).
- Pour chaque séance : nom + date + 3 premiers exos + tag "Validée le..." si applicable. Fond vert clair sobre (`#EAF5DA`) si validée.
- 3 boutons par séance : **Détails** (ouvre un sheet avec sets/reps remplis par le user), **Archiver**, **Retirer**.

### "Archives des séances"
- Filtres en chips par utilisateur (avec compteurs).
- Sections groupées par user, séances triées par date d'archivage descendante.
- Tag vert "Validée" / neutre "Non validée".
- Bouton "Détails" (réutilise le modal détails) + bouton "Supprimer" (purge définitive avec confirm).

### "Objectifs des utilisateurs"
- Sélection du user dans un dropdown (cadenas 🔒 si déjà locked).
- Édition des 5 valeurs (Calories / Protéines min. / Glucides min. / Lipides min. / Pas min.).
- Bouton "Enregistrer pour cet utilisateur" → écrit dans `nt_u_<id>_goals` avec `lockedByAdmin:true`.
- Bouton "Rendre les objectifs modifiables par l'utilisateur" → retire le flag.

## Conventions du code

- Tout le JS est dans un unique `<script>` à la fin du body, en `'use strict'`.
- Helpers globaux : `LS.get/set/rm` (wrap localStorage), `esc()` (HTML escape), `toast(msg)` (notification courte).
- Render functions : `renderMeals`, `renderWorkout`, `renderCal`, `renderRecap`, `renderDB`, `renderAdminUsers`, `renderAssignedSessions`, `renderArchives`, `renderDraftExercises`.
- Naming admin : `adminCreateUser`, `adminDeleteUser`, `adminToggleDisableUser`, `adminAssignSession`, `adminUnassignSession`, `adminArchiveSession`, `adminShowSessionDetails`, `adminShowArchiveDetails`, `adminDeleteArchive`, `adminSaveUserGoals`, `adminUnlockUserGoals`.
- Garde `if(!isAdmin()){toast('Accès refusé');return;}` au début de chaque fonction admin.
- Les Edits doivent **préserver l'esthétique existante** (variables CSS, bordures `.5px`, transitions sur cubic-bezier, font-family des montants en Geist Mono).

## Versioning des bases globales

- `DB_VERSION` et `EX_VERSION` (constantes JS, début de la section "APP DATA").
- Au boot, si la version stockée est inférieure → la base est rechargée depuis `DEFAULT_DB` / `DEFAULT_EXERCISES`. **Les ajouts custom de l'admin sont écrasés** lors d'un bump.
- Bumper la version chaque fois qu'on étend les bibliothèques par défaut.

## Choses à savoir / pièges connus

- `localStorage` étant local au navigateur : si admin et user sont sur des appareils différents, l'admin ne verra les validations que sur son propre device — c'est une limite acceptée du MVP (pas de backend).
- L'écran setup admin (`#s-setup`) existe encore dans le HTML mais n'est plus utilisé (le seed automatique le remplace) — peut être supprimé sans impact.
- Quand l'admin retire une séance, le workout déjà reçu chez le user n'est pas touché.
- Quand le user supprime tous les exos d'une séance recommandée, le coach card reste affichée (workout reste `fromAdmin:true`) ; comportement accepté.
