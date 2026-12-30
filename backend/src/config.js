require('dotenv').config();
const path = require('path');

const required = ['DATABASE_URL', 'JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) throw new Error(`Variável de ambiente ausente: ${key}`);
}

module.exports = {
  port: Number(process.env.PORT) || 3000,
  gamesPort: Number(process.env.GAMES_PORT) || 3001,
  publicUrl: process.env.PUBLIC_URL || 'http://localhost:3000',
  gamesBaseHost: process.env.GAMES_BASE_HOST || 'localhost:3001',
  gameOrigin(gameId) {
    return `${this.publicUrl.startsWith('https') ? 'https' : 'http'}://${gameId}.${this.gamesBaseHost}`;
  },
  gamesFrameSrc() {
    return `${this.publicUrl.startsWith('https') ? 'https' : 'http'}://*.${this.gamesBaseHost}`;
  },
  jwtSecret: process.env.JWT_SECRET,
  discord: {
    clientId: process.env.DISCORD_CLIENT_ID || '',
    clientSecret: process.env.DISCORD_CLIENT_SECRET || '',
    redirectUri: process.env.DISCORD_REDIRECT_URI || (process.env.PUBLIC_URL || 'http://localhost:3000') + '/api/auth/discord/callback',
    get enabled() { return Boolean(this.clientId && this.clientSecret); }
  },
  // Fuso usado para virar o "dia" das missões diárias (meia-noite neste fuso).
  missionsTz: process.env.MISSIONS_TZ || 'America/Sao_Paulo',
  // Visitas que um jogo publicado precisa ter para o dono ganhar o selo de verificado.
  verifyVisits: Number(process.env.VERIFY_VISITS) || 5000,
  bootstrapAdmin: (process.env.BOOTSTRAP_ADMIN_EMAIL || '').toLowerCase(),
  storage: {
    driver: process.env.STORAGE_DRIVER || 'local',
    dir: path.resolve(__dirname, '..', process.env.STORAGE_DIR || '../storage'),
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION || 'auto',
    bucket: process.env.S3_BUCKET,
    accessKey: process.env.S3_ACCESS_KEY,
    secretKey: process.env.S3_SECRET_KEY
  },
  limits: { zipBytes: 100 * 1024 * 1024, fileBytes: 50 * 1024 * 1024, totalBytes: 200 * 1024 * 1024, files: 3000 }
};
