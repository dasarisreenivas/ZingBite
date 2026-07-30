const CATEGORY_IMAGE_BASE = `${import.meta.env.BASE_URL || '/'}images/mood-3d`;
const INGREDIENT_IMAGE_BASE = `${import.meta.env.BASE_URL || '/'}images/ingredients`;

export const FOOD_CATEGORIES = [
  { name: 'Biryani', image: `${CATEGORY_IMAGE_BASE}/biryani.png` },
  { name: 'Burger', image: `${CATEGORY_IMAGE_BASE}/burger.png` },
  { name: 'Pizza', image: `${CATEGORY_IMAGE_BASE}/pizza.png` },
  { name: 'Chinese', image: `${CATEGORY_IMAGE_BASE}/chinese.png` },
  { name: 'Indian', image: `${CATEGORY_IMAGE_BASE}/indian.png` },
  { name: 'Desserts', image: `${CATEGORY_IMAGE_BASE}/desserts.png` },
  { name: 'Healthy', image: `${CATEGORY_IMAGE_BASE}/healthy.png` },
  { name: 'Pasta', image: `${CATEGORY_IMAGE_BASE}/pasta.png` },
  {
    name: 'Sandwich',
    image: `${CATEGORY_IMAGE_BASE}/sandwich.png`,
    ingredients: [
      { image: `${INGREDIENT_IMAGE_BASE}/sandwich-fresh.webp`, left: '10%', top: '30%', size: 50, rotate: -13, hoverX: -6, hoverY: -4, hoverRotate: -5, layer: 'back' },
      { image: `${INGREDIENT_IMAGE_BASE}/sandwich-crumbs.webp`, left: '90%', top: '50%', size: 38, rotate: 17, hoverX: 7, hoverY: 2, hoverRotate: 6, layer: 'front' }
    ]
  },
  {
    name: 'Sushi',
    image: `${CATEGORY_IMAGE_BASE}/sushi.png`,
    ingredients: [
      { image: `${INGREDIENT_IMAGE_BASE}/sushi-condiments.webp`, left: '90%', top: '29%', size: 48, rotate: 12, hoverX: 6, hoverY: -4, hoverRotate: 5, layer: 'back' },
      { image: `${INGREDIENT_IMAGE_BASE}/sushi-grains.webp`, left: '10%', top: '51%', size: 37, rotate: -18, hoverX: -7, hoverY: 2, hoverRotate: -6, layer: 'front' }
    ]
  },
  {
    name: 'Cafe',
    image: `${CATEGORY_IMAGE_BASE}/cafe.png`,
    ingredients: [
      { image: `${INGREDIENT_IMAGE_BASE}/cafe-beans-chocolate.webp`, left: '9%', top: '33%', size: 47, rotate: -15, hoverX: -6, hoverY: -3, hoverRotate: -5, layer: 'back' },
      { image: `${INGREDIENT_IMAGE_BASE}/cafe-powder-crumbs.webp`, left: '91%', top: '51%', size: 37, rotate: 15, hoverX: 7, hoverY: 2, hoverRotate: 6, layer: 'front' }
    ]
  },
  {
    name: 'Breakfast',
    image: `${CATEGORY_IMAGE_BASE}/breakfast.png`,
    ingredients: [
      { image: `${INGREDIENT_IMAGE_BASE}/breakfast-fresh.webp`, left: '90%', top: '30%', size: 49, rotate: 12, hoverX: 6, hoverY: -4, hoverRotate: 5, layer: 'back' },
      { image: `${INGREDIENT_IMAGE_BASE}/breakfast-crumbs.webp`, left: '10%', top: '50%', size: 37, rotate: -16, hoverX: -7, hoverY: 2, hoverRotate: -6, layer: 'front' }
    ]
  },
  {
    name: 'Mexican',
    image: `${CATEGORY_IMAGE_BASE}/mexican.png`,
    ingredients: [
      { image: `${INGREDIENT_IMAGE_BASE}/mexican-fresh.webp`, left: '9%', top: '29%', size: 49, rotate: -14, hoverX: -6, hoverY: -4, hoverRotate: -5, layer: 'back' },
      { image: `${INGREDIENT_IMAGE_BASE}/mexican-crumbs.webp`, left: '91%', top: '50%', size: 38, rotate: 18, hoverX: 7, hoverY: 2, hoverRotate: 6, layer: 'front' }
    ]
  },
  {
    name: 'Thai',
    image: `${CATEGORY_IMAGE_BASE}/thai.png`,
    ingredients: [
      { image: `${INGREDIENT_IMAGE_BASE}/thai-fresh.webp`, left: '90%', top: '29%', size: 49, rotate: 12, hoverX: 6, hoverY: -4, hoverRotate: 5, layer: 'back' },
      { image: `${INGREDIENT_IMAGE_BASE}/thai-crumbs.webp`, left: '10%', top: '51%', size: 38, rotate: -16, hoverX: -7, hoverY: 2, hoverRotate: -6, layer: 'front' }
    ]
  }
];

export const CUISINE_FILTERS = ['All', ...FOOD_CATEGORIES.map(category => category.name)];
