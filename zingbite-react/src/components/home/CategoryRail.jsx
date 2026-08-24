import {
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import CircularText from '../ui/CircularText';

const CATEGORY_ACCENTS = {
  Biryani: '#c2410c',
  Burger: '#dc2626',
  Pizza: '#e5484d',
  Chinese: '#c0262d',
  Indian: '#d97706',
  Desserts: '#db2777',
  Healthy: '#16a34a',
  Pasta: '#ca8a04',
  Sandwich: '#0f766e',
  Sushi: '#e76f51',
  Cafe: '#8b5e3c',
  Breakfast: '#d97706',
  Mexican: '#ea580c',
  Thai: '#15803d'
};

const DEFAULT_ACCENT = '#f7374f';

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
            const accent = CATEGORY_ACCENTS[category.name] || DEFAULT_ACCENT;

            return (
              <button
                key={category.name}
                type="button"
                className={`category-card ${activeCategory === category.name ? 'active' : ''}`}
                onClick={() => onOpenCategory(category.name)}
                style={{
                  '--category-accent': accent,
                  animation: `premiumFadeIn 0.4s var(--ease-premium) ${index * 0.06}s both`,
                  padding: 0
                }}
                aria-label={`Select ${category.name} category`}
              >
                <CircularText
                  text={category.name}
                  spinDuration={20}
                  onHover="speedUp"
                  radius={70}
                  logoSize={15}
                  logoColor={accent}
                >
                  <div className="category-image-wrapper">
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
                    <img src={category.image} alt="" className="category-card-img" loading="lazy" />
                  </div>
                </CircularText>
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
