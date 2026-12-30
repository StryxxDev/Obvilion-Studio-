const router = require('express').Router();
const pool = require('../db');

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.id, c.name, c.slug, COUNT(g.id)::int AS game_count
       FROM categories c
       LEFT JOIN games g ON g.category_id = c.id AND g.status = 'published'
       GROUP BY c.id
       ORDER BY c.name`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
