// Run once from the backend folder:  node seed.js
// Creates the recipe tables and loads the starter dishes. Safe to run again: existing rows are skipped.
require('dotenv').config();
const mysql = require('mysql2/promise');

const TABLES = `
CREATE TABLE IF NOT EXISTS ingredients (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE,
  category VARCHAR(30) NOT NULL,
  is_staple TINYINT(1) NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS recipes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  category VARCHAR(10) NOT NULL,
  diet VARCHAR(10) NOT NULL,
  minutes INT NOT NULL,
  equipment VARCHAR(12) NOT NULL,
  budget INT NOT NULL,
  steps TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS recipe_ingredients (
  recipe_id INT NOT NULL,
  ingredient_id INT NOT NULL,
  quantity VARCHAR(40) NOT NULL DEFAULT '',
  PRIMARY KEY (recipe_id, ingredient_id),
  FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE,
  FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS substitutions (
  ingredient_id INT NOT NULL PRIMARY KEY,
  substitute VARCHAR(120) NOT NULL,
  FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE
);`;

// Staples are assumed to be in every kitchen, so they are never counted as missing.
const STAPLES = 'salt,oil,water,turmeric,red chilli powder,sugar';
const GROUPS = {
  'Vegetables and fruit': 'onion,tomato,potato,green chilli,mixed vegetables,lemon,banana',
  'Dairy and eggs': 'egg,milk,curd,paneer,cheese,butter,ghee',
  'Grains and bread': 'rice,poha,oats,bread,maggi,atta',
  'Pulses and nuts': 'moong dal,chickpeas,peanuts',
  'Spices and pastes': 'cumin seeds,garam masala,ginger garlic paste'
};

// name | category | diet | minutes | equipment | budget in rupees (approx.) | steps separated by | | ingredients as name:quantity
const DISHES = [
  ['Masala Maggi', 'everyday', 'veg', 10, 'kettle', 25, 'Boil water in the kettle or a pan|Add the noodles, chopped onion, tomato, chilli and the tastemaker|Cook for 3 minutes, stir and serve', 'maggi:1 pack,onion:1 small,tomato:1 small,green chilli:1'],
  ['Egg Maggi', 'everyday', 'egg', 10, 'kettle', 35, 'Boil water and cook the noodles with the tastemaker|Crack in the egg and stir until it sets|Serve hot', 'maggi:1 pack,egg:1'],
  ['Curd rice', 'everyday', 'veg', 5, 'no cook', 20, 'Mash the cooked rice|Mix in the curd and a pinch of salt|Rest for 5 minutes and serve cold', 'rice:1 cup cooked,curd:1/2 cup'],
  ['Egg bhurji', 'everyday', 'egg', 10, 'one burner', 30, 'Fry onion and chilli in oil|Add tomato and turmeric, cook until soft|Add beaten eggs and stir until dry', 'egg:2,onion:1 small,tomato:1 small,green chilli:1'],
  ['Paneer bhurji', 'everyday', 'veg', 12, 'one burner', 60, 'Saute onion and ginger garlic paste in oil|Add tomato and spices, cook until the oil separates|Add crumbled paneer and mix for 2 minutes', 'paneer:100 g,onion:1 small,tomato:1 small,ginger garlic paste:1/2 tsp,garam masala:1/4 tsp'],
  ['Poha', 'everyday', 'veg', 15, 'one burner', 25, 'Rinse the poha and drain it|Fry peanuts and onion with turmeric|Add the poha and salt, heat for 2 minutes and squeeze in lemon', 'poha:1 cup,onion:1 small,peanuts:2 tbsp,lemon:1/2'],
  ['Omelette', 'everyday', 'egg', 8, 'one burner', 20, 'Beat the eggs with chopped onion, chilli and salt|Pour into a hot oiled pan|Flip once and serve', 'egg:2,onion:1 small,green chilli:1'],
  ['Dal khichdi', 'everyday', 'veg', 25, 'one burner', 30, 'Wash the rice and dal together|Cook with 3 cups water, turmeric and salt until soft|Top with ghee', 'rice:1/2 cup,moong dal:1/2 cup,ghee:1 tsp'],
  ['Jeera rice', 'everyday', 'veg', 20, 'one burner', 25, 'Heat ghee and let the cumin splutter|Add washed rice, 2 cups water and salt|Cover and cook until the water is absorbed', 'rice:1 cup,cumin seeds:1 tsp,ghee:1 tsp'],
  ['Aloo fry', 'everyday', 'veg', 20, 'one burner', 25, 'Cut the potatoes into small cubes|Fry with onion, turmeric, chilli powder and salt|Cover and cook until soft', 'potato:2,onion:1 small'],
  ['Banana pancakes', 'everyday', 'egg', 12, 'one burner', 30, 'Mash the banana and mix in the eggs and oats|Rest the batter for 3 minutes|Cook small rounds on a greased pan, flipping once', 'banana:1,egg:2,oats:1/4 cup'],
  ['Cheese toast', 'party', 'veg', 10, 'one burner', 30, 'Butter the bread|Place a cheese slice on each|Toast on a hot pan until golden', 'bread:2 slices,cheese:2 slices,butter:1 tsp'],
  ['Veg pulao', 'feast', 'veg', 30, 'one burner', 45, 'Fry onion and vegetables in oil|Add the rice, garam masala, salt and 2 cups water|Cover and cook until done', 'rice:1 cup,mixed vegetables:1 cup,onion:1 small,garam masala:1/2 tsp'],
  ['Egg curry', 'feast', 'egg', 30, 'one burner', 50, 'Boil and peel the eggs|Cook onion, tomato and ginger garlic paste with spices into a gravy|Add the eggs and simmer for 5 minutes', 'egg:3,onion:2,tomato:2,ginger garlic paste:1 tsp'],
  ['Chana masala', 'feast', 'veg', 35, 'one burner', 45, 'Saute onion and tomato with spices|Add boiled chickpeas and a little water|Simmer for 10 minutes', 'chickpeas:1 cup boiled,onion:1,tomato:2,garam masala:1/2 tsp']
];

// A swap for an ingredient that is missing.
const SWAPS = [
  ['curd', 'milk with a squeeze of lemon'], ['paneer', 'tofu or a crumbled boiled egg'],
  ['cheese', 'extra butter or crumbled paneer'], ['oats', '3 tbsp atta or crushed cornflakes'],
  ['ginger garlic paste', '1 crushed garlic clove and a pinch of dry ginger'], ['tomato', '1 tbsp tomato ketchup'],
  ['green chilli', 'a pinch of red chilli powder'], ['ghee', 'butter or a little oil'],
  ['mixed vegetables', 'any two of carrot, peas or beans'], ['lemon', 'a little curd or vinegar'],
  ['onion', 'spring onion, or leave it out'], ['bread', 'roti or paratha']
];

(async () => {
  const category = {};
  Object.entries(GROUPS).forEach(([cat, list]) => list.split(',').forEach((n) => { category[n] = cat; }));
  STAPLES.split(',').forEach((n) => { category[n] = 'Staples'; });

  // Check the data before touching the database, so a typo gives a clear message.
  DISHES.forEach(([dish, , , , , , , list]) => list.split(',').forEach((item) => {
    const n = item.split(':')[0];
    if (!category[n]) throw new Error(`"${n}" in "${dish}" is not in the ingredient groups.`);
  }));

  const db = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost', user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD, database: process.env.DB_NAME || 'recipe_match', multipleStatements: true
  });
  try {
    await db.query(TABLES);
    for (const [name, cat] of Object.entries(category)) {
      await db.execute('INSERT IGNORE INTO ingredients (name, category, is_staple) VALUES (?, ?, ?)', [name, cat, cat === 'Staples' ? 1 : 0]);
    }
    const [rows] = await db.query('SELECT id, name FROM ingredients');
    const id = Object.fromEntries(rows.map((r) => [r.name, r.id]));

    for (const [name, cat, diet, minutes, equipment, budget, steps, list] of DISHES) {
      await db.execute('INSERT IGNORE INTO recipes (name, category, diet, minutes, equipment, budget, steps) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [name, cat, diet, minutes, equipment, budget, steps]);
      const [[recipe]] = await db.query('SELECT id FROM recipes WHERE name = ?', [name]);
      for (const item of list.split(',')) {
        const [ing, qty] = item.split(':');
        await db.execute('INSERT IGNORE INTO recipe_ingredients (recipe_id, ingredient_id, quantity) VALUES (?, ?, ?)', [recipe.id, id[ing], qty || '']);
      }
    }
    for (const [ing, swap] of SWAPS) {
      await db.execute('INSERT IGNORE INTO substitutions (ingredient_id, substitute) VALUES (?, ?)', [id[ing], swap]);
    }
    console.log(`Done: ${Object.keys(category).length} ingredients, ${DISHES.length} dishes, ${SWAPS.length} swaps.`);
  } finally {
    await db.end();
  }
})().catch((err) => { console.error('Seed failed:', err.message); process.exit(1); });
