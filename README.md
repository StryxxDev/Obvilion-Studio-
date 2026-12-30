# Obvilion Studio

Plataforma social de jogos (frontend estático + backend Express/Postgres).

## Estrutura
- `frontend/public/` — site estático (HTML/CSS/JS) publicado na Vercel.
- `backend/` — API Express (rotas, serviços, auth, storage) que usa Postgres.

## Deploy
O frontend é publicado na Vercel como site estático (`vercel.json` → `outputDirectory: frontend/public`).
As rotas amigáveis (`/login`, `/studio`, `/buscar`, `/jogos`, `/u/:username`, etc.) são feitas via rewrites.

## Backend (opcional, requer banco)
O backend precisa de `DATABASE_URL` e `JWT_SECRET` (veja `backend/src/config.js`).
Ele também serve o frontend em ambiente de desenvolvimento local:
```
cd backend && npm install && npm start
```
