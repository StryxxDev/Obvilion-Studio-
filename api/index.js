// Entrypoint serverless para o Vercel.
// O Vercel invoca este módulo como uma função Node e passa o app Express
// exportado pelo backend. O `server.js` só inicia o listen quando executado
// diretamente (require.main === module), então aqui ele é apenas exportado.
const app = require('../backend/src/server');

module.exports = app;
