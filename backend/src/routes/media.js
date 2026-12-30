const router = require('express').Router();
const storage = require('../services/storage');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FILE = /^(cover|banner)-[0-9a-f]{16}\.(png|jpg|webp)$/;
const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

const AVATAR = /^avatar-[0-9a-f]{16}\.(png|jpg|webp)$/;

// Fotos de perfil: /media/avatar/<id do usuário>/avatar-<hash>.<ext> (nome com hash, então o cache pode ser eterno).
router.get('/avatar/:userId/:file', async (req, res) => {
  const { userId, file } = req.params;
  if (!UUID.test(userId) || !AVATAR.test(file)) return res.status(404).end();
  try {
    const body = await storage.get(`avatars/${userId}/${file}`);
    res.set({
      'Content-Type': TYPES[file.split('.').pop()],
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable'
    });
    res.send(body);
  } catch {
    res.status(404).end();
  }
});

router.get('/:gameId/:file', async (req, res) => {
  const { gameId, file } = req.params;
  if (!UUID.test(gameId) || !FILE.test(file)) return res.status(404).end();
  try {
    const body = await storage.get(`media/${gameId}/${file}`);
    res.set({
      'Content-Type': TYPES[file.split('.').pop()],
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable'
    });
    res.send(body);
  } catch {
    res.status(404).end();
  }
});

module.exports = router;
