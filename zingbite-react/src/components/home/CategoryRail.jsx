import {
  Beef,
  CakeSlice,
  ChevronLeft,
  ChevronRight,
  Coffee,
  CookingPot,
  EggFried,
  Fish,
  Flame,
  Leaf,
  Pizza,
  Salad,
  Sandwich,
  Soup,
  UtensilsCrossed,
  Wheat
} from 'lucide-react';

const CATEGORY_LABELS = {
  Biryani: { icon: CookingPot, accent: '#c2410c' },
  Burger: { icon: Beef, accent: '#dc2626' },
  Pizza: { icon: Pizza, accent: '#e5484d' },
  Chinese: { icon: Soup, accent: '#c0262d' },
  Indian: { icon: UtensilsCrossed, accent: '#d97706' },
  Desserts: { icon: CakeSlice, accent: '#db2777' },
  Healthy: { icon: Salad, accent: '#16a34a' },
  Pasta: { icon: Wheat, accent: '#ca8a04' },
  Sandwich: { icon: Sandwich, accent: '#0f766e' },
  Sushi: { icon: Fish, accent: '#e76f51' },
  Cafe: { icon: Coffee, accent: '#8b5e3c' },
  Breakfast: { icon: EggFried, accent: '#d97706' },
  Mexican: { icon: Flame, accent: '#ea580c' },
  Thai: { icon: Leaf, accent: '#15803d' }
};

const DEFAULT_CATEGORY_LABEL = { icon: UtensilsCrossed, accent: '#f7374f' };

export function CategoryRail({
  title = 'In the Mood for...',
  categories,
  activeCategory,
  railRef,
  onScroll,
  onOpenCategory
}) {
  return (
    <div style={{ marginTop: '32px' }}>
      <div className="section-title-row page-enter" style={{ marginBottom: '16px' }}>
        <h2 style={{ fontSize: '1.4rem' }}>{title}</h2>
      </div>
      <div className="category-rail-shell page-enter" style={{ animationDelay: '0.1s', marginBottom: '24px' }}>
        <button
          type="button"
          className="category-rail-btn left"
          onClick={() => onScroll('left')}
          aria-label="Scroll food categories left"
        >
          <ChevronLeft size={20} />
        </button>
        <div ref={railRef} className="cuisine-filters" aria-label="Food category filters">
          {categories.map((category, index) => {
            const label = CATEGORY_LABELS[category.name] || DEFAULT_CATEGORY_LABEL;
            const CategoryIcon = label.icon;

            return (
              <button
                key={category.name}
                type="button"
                className={`category-card ${activeCategory === category.name ? 'active' : ''}`}
                onClick={() => onOpenCategory(category.name)}
                style={{
                  '--category-accent': label.accent,
                  animation: `premiumFadeIn 0.4s var(--ease-premium) ${index * 0.06}s both`,
                  padding: 0
                }}
              >
                {category.ingredients?.length > 0 && (
                  <span className="category-ingredient-layer" aria-hidden="true">
                    {category.ingredients.map((ingredient) => (
                      <img
                        key={ingredient.image}
                        src={ingredient.image}
                        alt=""
                        className={`category-ingredient ${ingredient.layer}`}
                        loading="lazy"
                        style={{
                          '--ingredient-left': ingredient.left,
                          '--ingredient-top': ingredient.top,
                          '--ingredient-size': `${ingredient.size}px`,
                          '--ingredient-rotate': `${ingredient.rotate}deg`,
                          '--ingredient-hover-x': `${ingredient.hoverX}px`,
                          '--ingredient-hover-y': `${ingredient.hoverY}px`,
                          '--ingredient-hover-rotate': `${ingredient.hoverRotate}deg`
                        }}
                      />
                    ))}
                  </span>
                )}
                <img src={category.image} alt={category.name} className="category-card-img" loading="lazy" />
                <div className="category-card-overlay">
                  <h3 className="category-card-name">
                    <CategoryIcon className="category-card-icon" size={16} strokeWidth={2.4} aria-hidden="true" />
                    <span>{category.name}</span>
                  </h3>
                </div>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="category-rail-btn right"
          onClick={() => onScroll('right')}
          aria-label="Scroll food categories right"
        >
          <ChevronRight size={20} />
        </button>
      </div>
    </div>
  );
}
