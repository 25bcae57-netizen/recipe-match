'use strict';

// Opened from the Express server (port 5001): relative URLs. Opened from Live Server or a file: call the server directly.
const API_URL = location.port === '5001' ? '' : 'http://localhost:5001';
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const chosen = new Set();
let ingredients = [];
const THEME_STORAGE_KEY = 'recipeMatchTheme';

const FOODS = ['🍅','🧅','🥕','🍄','🌿','🧀','🍋','🥚','🌶️','🍝','🥬','🧄','🫒','🍞','🥔','🌽','🥨','🍙'];
const foodLayer = $('foods');
for (let i = 0; i < 20; i++) {
  const el = document.createElement('i');
  el.textContent = FOODS[i % FOODS.length];
  el.style.cssText =
    `left:${rand(2, 96)}%;top:${rand(2, 94)}%;font-size:${rand(18, 34)}px;` +
    `--t:${rand(9, 20)}s;--dl:-${rand(0, 15)}s;--dx:${rand(-40, 40)}px;--dy:${rand(-60, 60)}px;--r:${rand(-40, 40)}deg`;
  foodLayer.appendChild(el);
}

const CATEGORY = { everyday: 'Everyday meal', party: 'Party snack', feast: 'Weekend feast' };
const DIET = { veg: 'Veg', egg: 'Egg', nonveg: 'Non-veg' };

// Dish text comes from the database, so it is escaped before it goes into the page.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function getStoredTheme() {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function updateThemeToggle(theme) {
  const isDark = theme === 'dark';
  $('themeLabel').textContent = isDark ? 'Light mode' : 'Dark mode';
  $('themeToggle').setAttribute('aria-label', `Switch to ${isDark ? 'light' : 'dark'} mode`);
  $('themeToggle').setAttribute('aria-pressed', String(isDark));
}

const savedTheme = getStoredTheme();
if (savedTheme === 'dark' || savedTheme === 'light') {
  document.documentElement.dataset.theme = savedTheme;
}
updateThemeToggle(document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

$('themeToggle').addEventListener('click', () => {
  const isDark = document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  const nextTheme = isDark ? 'light' : 'dark';
  document.documentElement.dataset.theme = nextTheme;
  updateThemeToggle(nextTheme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch {
    $('entryStatus').textContent = `Theme changed to ${nextTheme} mode, but this browser won't remember the setting.`;
  }
});

function updateBar() {
  $('count').textContent = `${chosen.size} selected`;
  $('find').disabled = chosen.size === 0;
  const selected = $('selectedIngredients');
  selected.replaceChildren();
  for (const ingredient of ingredients) {
    if (!chosen.has(ingredient.id)) continue;
    const tag = document.createElement('button');
    tag.type = 'button';
    tag.className = 'selected-ingredient';
    tag.textContent = `${ingredient.name} ×`;
    tag.setAttribute('aria-label', `Remove ${ingredient.name}`);
    tag.addEventListener('click', () => setIngredientSelected(ingredient, false));
    selected.appendChild(tag);
  }
}

async function loadIngredients() {
  try {
    const res = await fetch(`${API_URL}/api/ingredients`);
    if (!res.ok) throw new Error('bad response');
    ingredients = await res.json();
    const groups = {};
    ingredients.forEach((i) => (groups[i.category] ||= []).push(i));
    $('chips').innerHTML = Object.entries(groups).map(([cat, list]) =>
      `<div class="group"><h2>${esc(cat)}</h2>${list.map((i) =>
        `<button type="button" class="chip" aria-pressed="${chosen.has(i.id)}" data-id="${i.id}">${esc(i.name)}</button>`).join('')}</div>`).join('');
    updateBar();
  } catch {
    $('chips').textContent = 'Could not load the ingredients. Check that the server is running and that you ran seed.js.';
    $('entryStatus').textContent = 'Ingredient search is unavailable until the ingredient list loads.';
  }
}

function setIngredientSelected(ingredient, selected) {
  if (selected) chosen.add(ingredient.id);
  else chosen.delete(ingredient.id);
  const chip = document.querySelector(`.chip[data-id="${ingredient.id}"]`);
  if (chip) chip.setAttribute('aria-pressed', String(selected));
  updateBar();
}

function findIngredient(value) {
  const name = value.trim().toLocaleLowerCase();
  return ingredients.find((ingredient) => ingredient.name.toLocaleLowerCase() === name);
}

function closeSuggestions() {
  $('ingredientSuggestions').hidden = true;
  $('ingredientInput').setAttribute('aria-expanded', 'false');
}

function showSuggestions(value) {
  const query = value.split(',').pop().trim().toLocaleLowerCase();
  const list = $('ingredientSuggestions');
  list.replaceChildren();
  if (!query) {
    closeSuggestions();
    return;
  }

  const matches = ingredients
    .filter((ingredient) => !chosen.has(ingredient.id) && ingredient.name.toLocaleLowerCase().includes(query))
    .slice(0, 6);
  for (const ingredient of matches) {
    const option = document.createElement('li');
    option.setAttribute('role', 'option');
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = ingredient.name;
    button.addEventListener('click', () => {
      setIngredientSelected(ingredient, true);
      $('ingredientInput').value = '';
      $('entryStatus').textContent = `${ingredient.name} added.`;
      closeSuggestions();
      $('ingredientInput').focus();
    });
    option.appendChild(button);
    list.appendChild(option);
  }
  list.hidden = matches.length === 0;
  $('ingredientInput').setAttribute('aria-expanded', String(matches.length > 0));
}

function addTypedIngredients() {
  const input = $('ingredientInput');
  const names = input.value.split(',').map((name) => name.trim()).filter(Boolean);
  if (!names.length) {
    $('entryStatus').textContent = 'Type an ingredient first.';
    input.focus();
    return;
  }

  const found = [];
  const missing = [];
  for (const name of names) {
    const ingredient = findIngredient(name);
    if (ingredient) found.push(ingredient);
    else missing.push(name);
  }

  for (const ingredient of found) setIngredientSelected(ingredient, true);
  input.value = missing.join(', ');
  showSuggestions(input.value);
  input.focus();

  if (missing.length) {
    $('entryStatus').textContent = `Couldn't find: ${missing.join(', ')}. Choose a suggestion or check the spelling.`;
  } else {
    $('entryStatus').textContent = `${found.length} ingredient${found.length === 1 ? '' : 's'} added.`;
    input.value = '';
    closeSuggestions();
  }
}

$('ingredientInput').addEventListener('input', (event) => showSuggestions(event.currentTarget.value));
$('ingredientInput').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    addTypedIngredients();
  } else if (event.key === 'Escape') {
    closeSuggestions();
  }
});
$('addIngredients').addEventListener('click', addTypedIngredients);
$('ingredientInput').addEventListener('blur', () => {
  setTimeout(closeSuggestions, 120);
});
$('ingredientSuggestions').addEventListener('mousedown', (event) => event.preventDefault());

function card(r) {
  const pct = Math.round((r.haveCount / r.total) * 100);
  const missing = r.ingredients.filter((i) => !i.have);
  const matchLabel = r.missing === 0
    ? 'Ready to cook'
    : r.missing === 1 ? '1 ingredient left' : `${r.missing} ingredients left`;
  const matchState = r.missing === 0 ? 'ready' : r.missing === 1 ? 'one-missing' : 'many-missing';
  const matchCopy = r.missing === 0
    ? 'You have everything. Ready to cook!'
    : r.missing === 1 ? 'Almost there. One ingredient to go.' : 'You’ll need these:';
  const primaryClass = r.primaryMissing ? ' primary-missing' : '';
  return `<article class="card ${matchState}${primaryClass}">
    <div class="card-heading">
      <h3>${esc(r.name)}</h3>
      <span class="match-badge">${matchLabel}</span>
    </div>
    <ul class="tags"><li>${CATEGORY[r.category] || esc(r.category)}</li><li>${DIET[r.diet] || esc(r.diet)}</li><li>${r.minutes} min</li><li>${esc(r.equipment)}</li><li>about ₹${r.budget}</li></ul>
    <div class="meter" role="img" aria-label="You have ${r.haveCount} of ${r.total} ingredients"><i style="width:${pct}%"></i></div>
    <p class="match-copy">${r.missing === 0 ? `<span class="ready-text">${matchCopy}</span>` : esc(matchCopy)}</p>
    ${missing.length ? `<ul class="miss">${missing.map((i) =>
      `<li><strong>${esc(i.name)}</strong> is missing${i.swap ? `. Try ${esc(i.swap)}.` : '.'}</li>`).join('')}</ul>` : ''}
    <details><summary>Ingredients and steps</summary>
      <ul class="ing">${r.ingredients.map((i) =>
        `<li class="${i.have ? 'have' : ''}">${esc(i.name)}${i.quantity ? ` (${esc(i.quantity)})` : ''}</li>`).join('')}</ul>
      <ol>${r.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    </details>
  </article>`;
}

$('chips').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  const id = Number(chip.dataset.id);
  const on = chip.getAttribute('aria-pressed') !== 'true';
  const ingredient = ingredients.find((item) => item.id === id);
  if (ingredient) setIngredientSelected(ingredient, on);
});

$('clear').addEventListener('click', () => {
  chosen.clear();
  document.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', 'false'));
  $('results').innerHTML = '';
  $('status').textContent = '';
  $('entryStatus').textContent = '';
  $('ingredientInput').value = '';
  closeSuggestions();
  updateBar();
});

$('find').addEventListener('click', async () => {
  $('status').textContent = 'Finding dishes...';
  $('results').innerHTML = '';
  try {
    const res = await fetch(`${API_URL}/api/match`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ingredients: [...chosen], diet: $('diet').value, equipment: $('equipment').value, maxMinutes: $('time').value })
    });
    const data = await res.json();
    if (!res.ok) { $('status').textContent = data.message || 'Something went wrong.'; return; }
    $('status').textContent = data.length
      ? `${data.length} dish${data.length === 1 ? '' : 'es'} you can start with, best matches first`
      : 'No dishes match yet. Try another ingredient or relax the filters.';
    $('results').innerHTML = data.map(card).join('');
  } catch {
    $('status').textContent = 'Cannot connect to the server. Check that it is running.';
  }
});

loadIngredients();
updateBar();
