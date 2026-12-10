# myBooks

PWA personnelle pour suivre sa bibliothèque : livres, lectures, avis, citations, sagas et amis.
Alternative moderne à Babelio (palette « Nuit », app 100 % sombre).

## Stack

- SvelteKit 2 + Svelte 5, TypeScript, Tailwind CSS 4
- PostgreSQL sur Supabase (Paris), via Prisma 7 (client généré dans `generated/`, versionné)
- Authentification maison : argon2id, sessions hachées en base, jetons de réinitialisation à usage unique, limitation des tentatives
- Emails : Resend · Hébergement : Vercel (région `cdg1`, Paris)
- Icônes : Phosphor (sprite généré par `scripts/build-icons.py`) · Police : Inter (locale)

## Variables d'environnement

| Nom              | Rôle                                                                           |
| ---------------- | ------------------------------------------------------------------------------ |
| `DATABASE_URL`   | Connexion Postgres (Supabase, Session pooler)                                  |
| `CRON_SECRET`    | Protège `/cron/keepalive` (appelé chaque jour par Vercel Cron)                 |
| `RESEND_API_KEY` | Envoi des emails de réinitialisation (sans clé : lien affiché dans la console) |
| `EMAIL_FROM`     | Expéditeur des emails                                                          |

## Développement

```sh
npm install
npx prisma generate        # après chaque changement de prisma/schema.prisma
npm run dev
npm run check && npm run lint && npm test
```

Migrations : `npx prisma migrate deploy` (avec `DATABASE_URL`).
