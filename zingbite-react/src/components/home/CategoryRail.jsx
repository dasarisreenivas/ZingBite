import { useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import './CategoryRail.css';

// Balance the visible food area of the transparent mood-3d cutouts.
const dishScale = {
  Biryani: .78, Burger: .83, Pizza: .83, Chinese: .92, Indian: .88,
  Desserts: 1.04, Healthy: .9, Pasta: .94, Sandwich: 1.06, Sushi: 1.06,
  Cafe: .88, Breakfast: .89, Mexican: 1.08, Thai: .85
};

export function CategoryRail({
  title = 'In the Mood for...',
  categories,
  activeCategory,
  railRef,
  onScroll,
  onOpenCategory
}) {
  const section = useRef(null);

  useEffect(() => {
    const rail = section.current;
    const mobile = window.matchMedia?.('(max-width: 767px)');
    if (!mobile) return;
    const position = () => Math.max(0, Math.min(window.scrollY,
      document.documentElement.scrollHeight - window.innerHeight));
    let lastY;

    function updatePinnedRail() {
      const y = position();
      if (y === lastY) return;
      // Swiping up increases scrollY. The sticky box stays in flow in both directions.
      const atTop = y > 0 && rail.getBoundingClientRect().top <= parseFloat(getComputedStyle(rail).top) + 0.5;
      rail.classList.toggle('is-pinned', atTop && y > lastY);
      rail.classList.toggle('is-covered', atTop && y < lastY);
      lastY = y;
    }

    function syncViewport() {
      lastY = position();
      rail.classList.remove('is-pinned', 'is-covered');
      window.removeEventListener('scroll', updatePinnedRail);
      if (mobile.matches) window.addEventListener('scroll', updatePinnedRail, { passive: true });
    }

    syncViewport();
    mobile.addEventListener?.('change', syncViewport);
    return () => {
      window.removeEventListener('scroll', updatePinnedRail);
      mobile.removeEventListener?.('change', syncViewport);
    };
  }, []);

  return (
    <section ref={section} id="categories" className="category-rail" aria-label={title}>
      <div className="category-heading">
        <h2>{title}</h2>
        <div className="chevron-pair">
          {['left', 'right'].map(direction => (
            <button
              key={direction}
              type="button"
              onClick={() => onScroll(direction)}
              aria-label={`Scroll food categories ${direction}`}
            >
              {direction === 'left' ? <ChevronLeft size={19} /> : <ChevronRight size={19} />}
            </button>
          ))}
        </div>
      </div>
      <div ref={railRef} className="category-track">
        {categories.map(category => {
          const active = activeCategory === category.name;
          return (
            <button
              key={category.name}
              type="button"
              className={active ? 'category-choice active' : 'category-choice'}
              onClick={() => onOpenCategory(category.name)}
              aria-label={`Select ${category.name} category`}
              aria-haspopup="dialog"
            >
              <span className="category-frame">
                <img
                  src={category.image}
                  alt=""
                  className="category-dish"
                  style={{ scale: dishScale[category.name] ?? 1 }}
                  loading="lazy"
                />
              </span>
              {category.name}
            </button>
          );
        })}
      </div>
    </section>
  );
}
