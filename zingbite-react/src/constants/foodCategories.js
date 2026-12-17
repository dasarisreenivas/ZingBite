const CATEGORY_IMAGE_BASE = `${import.meta.env.BASE_URL || '/'}images/mood-3d`;
const INGREDIENT_IMAGE_BASE = `${import.meta.env.BASE_URL || '/'}images/ingredients`;

export const FOOD_CATEGORIES = [
  ['Biryani', 'coriander', 'anise', 'onion'],
  ['Burger', 'onion', 'tomato', 'lettuce'],
  ['Pizza', 'basil', 'tomato', 'chilli'],
  ['Chinese', 'chilli', 'scallion', 'ginger'],
  ['Indian', 'coriander', 'chilli', 'lime'],
  ['Desserts', 'berry', 'chocolate', 'coffee'],
  ['Healthy', 'avocado', 'tomato', 'crouton'],
  ['Pasta', 'basil', 'tomato', 'chilli'],
  ['Sandwich', 'lettuce', 'tomato', 'onion'],
  ['Sushi', 'ginger', 'avocado', 'scallion'],
  ['Cafe', 'coffee', 'cinnamon', 'chocolate'],
  ['Breakfast', 'berry', 'crouton', 'avocado'],
  ['Mexican', 'lime', 'chilli', 'coriander'],
  ['Thai', 'coriander', 'chilli', 'lime'],
].map(([name, ...ingredients]) => ({
  name,
  image: `${CATEGORY_IMAGE_BASE}/${name.toLowerCase()}.png`,
  ingredients: ingredients.map(item => ({ image: `${INGREDIENT_IMAGE_BASE}/${item}.png` })),
}));

export const CUISINE_FILTERS = ['All', ...FOOD_CATEGORIES.map(category => category.name)];
