# Lancer Architect avec Claude Code

1. Décompressez ce dossier et ouvrez un terminal dedans.
2. Lancez `git init`, puis `git add -A` et `git commit -m "Point de départ"`. Les agents en parallèle ont besoin d'un premier commit.
3. Lancez `claude`.
4. Écrivez : `Lis PROMPT.md et exécute-le.`

Les agents de `.claude/agents/` sont chargés tout seuls. Ce dossier commence par un point : il peut être caché sur votre ordinateur, ne l'oubliez pas si vous déplacez les fichiers. Pour en appeler un vous-même : `Utilise l'agent controle-securite sur la connexion élève`.

**Pour reprendre après une pause :** `Lis docs/avancement.md et continue PROMPT.md.`

**À préparer :** Node 22 ou plus récent, pnpm, un compte Vercel, un compte Neon, Stripe en mode test, Resend, et une clé d'IA. Mettez les clés vous-même dans `.env.local`, sans les écrire dans la discussion. Le travail peut commencer sans elles.

**Pour voir une maquette :** ouvrez `reference/html/Accueil.html` dans un navigateur. Les liens passent d'un écran à l'autre. La version où l'on peut jouer reste sur votre canevas de design.

**Pour voir les écarts :** `pnpm fidelite`, puis ouvrez `.fidelite/index.html`.
