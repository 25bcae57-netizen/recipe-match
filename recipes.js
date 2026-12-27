// Recipe routes. server.js loads them with:  require('./recipes')(app, db);

// How much equipment a dish needs, from least to most.
const RANK = { 'no cook': 0, kettle: 1, 'one burner': 2 };
const DIETS = { veg: ['veg'], egg: ['veg', 'egg'], any: ['veg', 'egg', 'nonveg'] };
const PRIMARY_INGREDIENTS = {
  'Masala Maggi': 'maggi',
  'Egg Maggi': 'maggi',
  'Curd rice': 'rice',
  'Egg bhurji': 'egg',
  'Paneer bhurji': 'paneer',
  Poha: 'poha',
  Omelette: 'egg',
  'Dal khichdi': 'moong dal',
  'Jeera rice': 'rice',
  'Aloo fry': 'potato',
  'Banana pancakes': 'banana',
  'Cheese toast': 'bread',
  'Veg pulao': 'rice',
  'Egg curry': 'egg',
  'Chana masala': 'chickpeas'
};

module.exports = (app, db) => {
  // Every ingredient the user can tap (staples are assumed, so they are left out).
  app.get('/api/ingredients', async (req, res) => {
    try {
      const [rows] = await db.execute('SELECT id, name, category FROM ingredients WHERE is_staple = 0 ORDER BY category, name');
      res.json(rows);
    } catch (err) {
      console.error('Ingredients error:', err.message);
      res.status(500).json({ message: 'Could not load the ingredients.' });
    }
  });

  // Matching: the dishes with the fewest missing ingredients come first.
  app.post('/api/match', async (req, res) => {
    try {
      const have = new Set((Array.isArray(req.body.ingredients) ? req.body.ingredients : []).map(Number));
      if (!have.size) return res.status(400).json({ message: 'Pick at least one ingredient.' });

      const diets = DIETS[req.body.diet] || DIETS.any;
      const maxRank = RANK[req.body.equipment] ?? RANK['one burner'];
      const maxMinutes = Number(req.body.maxMinutes) || 999;

      const [recipes] = await db.execute('SELECT id, name, category, diet, minutes, equipment, budget, steps FROM recipes');
      const [links] = await db.execute(
        'SELECT ri.recipe_id, ri.quantity, i.id, i.name FROM recipe_ingredients ri JOIN ingredients i ON i.id = ri.ingredient_id WHERE i.is_staple = 0');
      const [subs] = await db.execute('SELECT ingredient_id, substitute FROM substitutions');
      const swap = Object.fromEntries(subs.map((s) => [s.ingredient_id, s.substitute]));

      const results = recipes
        .filter((r) => diets.includes(r.diet) && RANK[r.equipment] <= maxRank && r.minutes <= maxMinutes)
        .map((r) => {
          const ingredients = links
            .filter((l) => l.recipe_id === r.id)
            .map((l) => ({ name: l.name, quantity: l.quantity, have: have.has(l.id), swap: swap[l.id] || null }));
          const haveCount = ingredients.filter((i) => i.have).length;
          const primaryIngredient = PRIMARY_INGREDIENTS[r.name];
          const primaryMissing = primaryIngredient
            ? ingredients.some((i) => i.name === primaryIngredient && !i.have)
            : false;
          return {
            id: r.id, name: r.name, category: r.category, diet: r.diet, minutes: r.minutes,
            equipment: r.equipment, budget: r.budget, steps: r.steps.split('|'),
            ingredients, haveCount, total: ingredients.length, missing: ingredients.length - haveCount,
            primaryMissing
          };
        })
        .filter((r) => r.haveCount > 0)
        .sort((a, b) => Number(a.primaryMissing) - Number(b.primaryMissing) ||
          a.missing - b.missing || b.haveCount / b.total - a.haveCount / a.total || a.minutes - b.minutes)
        .slice(0, 30);

      res.json(results);
    } catch (err) {
      console.error('Match error:', err.message);
      res.status(500).json({ message: 'Could not find dishes right now.' });
    }
  });
};
