import { useState } from 'react';
import { Star, Flame, Heart } from 'lucide-react';
import { QuantityStepper, ClickSpark } from '../ui';
import { getMenuItemDisplayText, isVegDish } from '../../utils/menuDisplay';
import './MenuItemCard.css';

const DEFAULT_DISH_IMAGE =
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=1760&auto=format&fit=crop';

const isDrinkItem = (item) => {
  const drinkKeywords = [
    'drink',
    'beverage',
    'coke',
    'pepsi',
    'sprite',
    'water',
    'soda',
    'juice',
    'shake',
    'smoothie',
    'mojito',
    'lassi',
    'chaas',
    'mocktail',
    'cocktail',
    'coffee',
    'tea',
    'thums up',
    'cold drink'
  ];
  const nameLower = (item?.menuName || item?.name || '').toLowerCase();
  const descLower = (item?.description || item?.itemDescription || '').toLowerCase();
  return drinkKeywords.some(keyword => nameLower.includes(keyword) || descLower.includes(keyword));
};

const isOtherItem = (item) => {
  const otherKeywords = [
    'dessert',
    'sweet',
    'cake',
    'jamun',
    'ice cream',
    'pudding',
    'brownie',
    'waffle',
    'fries',
    'chips',
    'papad',
    'salad',
    'bread',
    'naan',
    'roti'
  ];
  const nameLower = (item?.menuName || item?.name || '').toLowerCase();
  const descLower = (item?.description || item?.itemDescription || '').toLowerCase();
  return otherKeywords.some(keyword => nameLower.includes(keyword) || descLower.includes(keyword));
};

export const getDishTrailClass = (item, isCombo = false) => {
  if (isCombo || item?.itemType === 'COMBO') return 'combo-trail';
  if (isDrinkItem(item) || isOtherItem(item)) return 'other-trail';
  return isVegDish(item) ? 'veg-trail' : 'nonveg-trail';
};

// Allow 4 to 5 lines of description before showing ...more
const DESC_CHAR_LIMIT = 200;
const DESC_PREVIEW_LIMIT = 185;

/**
 * High-precision MenuItemCard component matching the reference preview proportions.
 *
 * Aspect Ratio: ~2.6 : 1 (Desktop)
 * Image / Content Split: ~45% / ~55% (Desktop), ~38% / ~62% (Mobile)
 * Layout: Controlled height horizontal card across all viewports.
 */
export default function MenuItemCard({
  item = {},
  quantity = 0,
  isWishlisted = false,
  onToggleWishlist,
  onAddToCart,
  onUpdateQuantity,
  isAvailable = true,
  isRestaurantOpen = true,
  user = null,
  index = 0,
  isCombo = false,
  className = ''
}) {
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const dishDisplay = getMenuItemDisplayText(item);
  const isVeg = isVegDish(item);
  const availableQuantity = item.quantity !== undefined && item.quantity !== null
    ? Number(item.quantity)
    : (item.availableQuantity !== undefined && item.availableQuantity !== null
      ? Number(item.availableQuantity)
      : (item.stock !== undefined && item.stock !== null ? Number(item.stock) : Infinity));
  const isExceedingStock = quantity > availableQuantity && Number.isFinite(availableQuantity) && availableQuantity >= 0;
  const additionalQuantity = isExceedingStock ? quantity - availableQuantity : 0;
  const isSoldOut = item.isAvailable === false || (Number.isFinite(availableQuantity) && availableQuantity <= 0) || !isAvailable;
  const isAvailableDish = !isSoldOut;
  const isComboDish = isCombo || item.itemType === 'COMBO';

  const rawRating = Number(item.rating ?? item.restaurant?.rating ?? 4.8);
  const ratingValue = Number.isFinite(rawRating) && rawRating > 0 ? rawRating.toFixed(1) : '4.8';

  // Resolve 4-column metadata fields
  const typeLabel = item.type || (isComboDish ? 'Combo Bundle' : isDrinkItem(item) ? 'Drink' : isOtherItem(item) ? 'Dessert' : 'Main Course');
  const servesLabel = item.serves || (isComboDish ? '2-3 People' : isDrinkItem(item) ? '1 Glass' : '1 Person');
  const prepTimeValue = item.deliveryTime ?? item.preparationTime;
  const prepTimeLabel = prepTimeValue ? `${prepTimeValue} mins` : '15-20 mins';
  const spiceLevelLabel = item.spiceLevel || (isDrinkItem(item) || isOtherItem(item) ? 'None' : isVeg ? 'Mild' : 'Medium');

  const subtitle = dishDisplay.subtitle || '';
  const isLongDescription = subtitle.length > DESC_CHAR_LIMIT;

  const handleWishlistClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onToggleWishlist?.(item);
  };

  const handleAddClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAvailableDish || !isRestaurantOpen) return;
    onAddToCart?.(item.menuId);
  };

  const handleStepperChange = (nextQty) => {
    onUpdateQuantity?.(item.menuId, nextQty);
  };

  const isZigZagReverse = (index || 0) % 2 === 1;

  return (
    <article
      id={`menu-item-${item.menuId}`}
      tabIndex="-1"
      className={`menu-dish-card animate-card ${isZigZagReverse ? 'zigzag-reverse' : ''} ${isComboDish ? 'combo-dish-card' : ''} ${className}`}
      style={{ animationDelay: `${(index || 0) * 0.05}s` }}
    >
      {/* ── Left Area: Full-Bleed Image (~45% Desktop / ~38% Mobile) ── */}
      <div className="menu-card-media">
        <img
          src={item.imagePath || DEFAULT_DISH_IMAGE}
          alt={dishDisplay.title}
          className="menu-card-img"
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = DEFAULT_DISH_IMAGE;
          }}
        />

        {/* Floating Heart Wishlist Button */}
        {user && user.role === 'customer' && (
          <div className="menu-card-wishlist-wrap">
            <ClickSpark
              sparkColor="#F7374F"
              sparkSize={8}
              sparkRadius={14}
              sparkCount={8}
              duration={350}
            >
              <button
                type="button"
                className={`menu-heart-toggle-btn ${isWishlisted ? 'active' : ''}`}
                onClick={handleWishlistClick}
                aria-label={isWishlisted ? `Remove ${dishDisplay.title} from wishlist` : `Add ${dishDisplay.title} to wishlist`}
              >
                <Heart
                  size={18}
                  fill={isWishlisted ? '#F7374F' : 'transparent'}
                  color={isWishlisted ? '#F7374F' : 'currentColor'}
                />
              </button>
            </ClickSpark>
          </div>
        )}

        {/* Status Overlay if Sold Out or Closed */}
        {(!isAvailableDish || !isRestaurantOpen) && (
          <div className="menu-card-media-overlay">
            <span className="menu-card-status-pill">
              {!isAvailableDish ? 'SOLD OUT' : 'CLOSED'}
            </span>
          </div>
        )}
      </div>

      {/* ── Right Area: Controlled Content (~55% Desktop / ~62% Mobile) ── */}
      <div className="menu-card-content">
        <div className="menu-card-content-top">
          {/* Title Row + Beside Diet Badge */}
          <div className="menu-card-header">
            <div className="menu-card-title-group">
              <h3 className="menu-card-title" title={dishDisplay.title}>
                {dishDisplay.title}
              </h3>
              <div className={`menu-diet-badge ${isVeg ? 'veg' : 'nonveg'}`}>
                <span className="menu-diet-dot" />
                <span>{isVeg ? 'VEG' : 'NON-VEG'}</span>
              </div>
            </div>

            {isComboDish ? (
              <span className="menu-badge-tag combo">
                <Flame size={12} fill="var(--brand-red)" /> Combo Bundle
              </span>
            ) : index % 3 === 0 ? (
              <span className="menu-badge-tag bestseller">
                <Star size={12} fill="#ff9f40" color="#ff9f40" /> Bestseller
              </span>
            ) : null}
          </div>

          {/* Rating Row (4–8px below title) */}
          <div className="menu-card-rating-row">
            <span className="menu-rating-star">
              <Star size={13} fill="#FFB703" color="#FFB703" />
              <strong>{ratingValue}</strong>
            </span>
            <span className="menu-rating-count">(100+)</span>
          </div>

          {/* 4-Column Metadata Grid (8–12px below rating) */}
          <div className="menu-card-metadata">
            <div className="menu-meta-col">
              <span className="menu-meta-label">Type</span>
              <strong className="menu-meta-value" title={typeLabel}>{typeLabel}</strong>
            </div>
            <div className="menu-meta-col">
              <span className="menu-meta-label">Serves</span>
              <strong className="menu-meta-value" title={servesLabel}>{servesLabel}</strong>
            </div>
            <div className="menu-meta-col">
              <span className="menu-meta-label">Prep Time</span>
              <strong className="menu-meta-value" title={prepTimeLabel}>{prepTimeLabel}</strong>
            </div>
            <div className="menu-meta-col">
              <span className="menu-meta-label">Spice Level</span>
              <strong className="menu-meta-value" title={spiceLevelLabel}>{spiceLevelLabel}</strong>
            </div>
          </div>

          {/* Expandable Description Utilizing Available Space Under Metadata */}
          {subtitle && (
            <div className={`menu-card-desc-wrap ${isDescExpanded ? 'is-expanded' : ''}`}>
              <p className={`menu-card-desc ${isDescExpanded ? 'expanded' : ''}`} title={isDescExpanded ? subtitle : undefined}>
                {isDescExpanded ? (
                  <>
                    {subtitle}
                    {isLongDescription && (
                      <button
                        type="button"
                        className="menu-desc-toggle-btn"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setIsDescExpanded(false);
                        }}
                        aria-label={`Show less description for ${dishDisplay.title}`}
                      >
                        {' '}less
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {isLongDescription ? (
                      <>
                        {subtitle.slice(0, DESC_PREVIEW_LIMIT)}
                        <button
                          type="button"
                          className="menu-desc-toggle-btn"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setIsDescExpanded(true);
                          }}
                          aria-label={`Show more description for ${dishDisplay.title}`}
                        >
                          ...more
                        </button>
                      </>
                    ) : (
                      subtitle
                    )}
                  </>
                )}
              </p>
            </div>
          )}
        </div>

        {/* ── Footer Row: Price and ADD CTA on Same Baseline ── */}
        <div className="menu-card-footer">
          <div className="menu-card-price">
            <span className="price-symbol">&#8377;</span>
            <span className="price-value">{item.price}</span>
          </div>

          <div className="menu-card-action-group">
            {quantity > 0 && isExceedingStock && (
              <div className="menu-card-stock-hint" role="status">
                <span>{availableQuantity} available · {additionalQuantity} additional item{additionalQuantity > 1 ? 's require' : ' requires'} approval</span>
              </div>
            )}

            <div className="menu-card-action">
              {quantity === 0 ? (
                <button
                  type="button"
                  className={`menu-card-add-btn ${isExceedingStock ? 'is-request-btn' : ''}`}
                  disabled={!isAvailableDish || !isRestaurantOpen}
                  onClick={handleAddClick}
                >
                  {!isAvailableDish ? 'SOLD OUT' : !isRestaurantOpen ? 'CLOSED' : '+ ADD'}
                </button>
              ) : (
                <QuantityStepper
                  value={quantity}
                  min={0}
                  max={200}
                  size="compact"
                  label={`Quantity for ${dishDisplay.title}`}
                  disabled={!isRestaurantOpen}
                  onChange={handleStepperChange}
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
