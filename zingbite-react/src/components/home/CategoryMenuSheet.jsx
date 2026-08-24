import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ChevronRight,
  Heart,
  RefreshCw,
  ShoppingBag,
  Star,
  UtensilsCrossed,
  X
} from 'lucide-react';
import ZingBiteInlineLoader from '../loader/ZingBiteInlineLoader';
import { getMenuItemDisplayText, isVegDish } from '../../utils/menuDisplay';
import { getRecentOrderPopupPosition } from '../../utils/recentRestaurantOrders';
import {
  DEFAULT_MEGA_FILTERS,
  filterCategoryMenuItems,
  getActiveMegaFilterCount,
  MegaFilterDropdown
} from './MegaFilterDropdown';

export function CategoryCartOverlays({ cartError, conflictPopup, setConflictPopup, clearAndAdd }) {
  return (
    <>
      {cartError && createPortal(
        <div className="category-cart-toast" role="status">
          <AlertTriangle size={18} />
          <span>{cartError}</span>
        </div>,
        document.body
      )}
      {conflictPopup && createPortal(
        <div className="category-conflict-overlay" role="presentation">
          <div className="category-conflict-modal" role="dialog" aria-modal="true" aria-labelledby="category-conflict-title">
            <div className="category-conflict-icon">
              <ShoppingBag size={24} />
            </div>
            <h3 id="category-conflict-title">Start a new cart?</h3>
            <p>Your cart has items from another restaurant. Start fresh to add this dish.</p>
            <div className="category-conflict-actions">
              <button type="button" className="category-conflict-secondary" onClick={() => setConflictPopup(null)}>
                Cancel
              </button>
              <button type="button" className="category-conflict-primary" onClick={() => clearAndAdd(conflictPopup.itemId, conflictPopup.quantity)}>
                Start fresh
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

export function CategoryMenuSheet({
  categorySheet,
  categoryMenuItems,
  categoryMenuLoading,
  categoryMenuError,
  fallbackImage,
  closeCategoryMenu,
  handleCategoryAddClick,
  handleCategoryWishlistClick,
  handleCategoryViewDetails
}) {
  const [actionMenu, setActionMenu] = useState(null);
  const [appliedFilters, setAppliedFilters] = useState(DEFAULT_MEGA_FILTERS);
  const filteredMenuItems = useMemo(
    () => filterCategoryMenuItems(categoryMenuItems, appliedFilters),
    [appliedFilters, categoryMenuItems]
  );
  const activeFilterCount = getActiveMegaFilterCount(appliedFilters);

  useEffect(() => {
    if (!categorySheet.open) setActionMenu(null);
  }, [categorySheet.open]);

  if (!categorySheet.open) return null;

  const categoryName = categorySheet.category || 'Category';
  const openActionMenu = (event, item) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.detail === 0 ? rect.left + rect.width / 2 : event.clientX;
    const y = event.detail === 0 ? rect.top + rect.height / 2 : event.clientY;
    setActionMenu({ item, ...getRecentOrderPopupPosition(x, y, window.innerWidth, window.innerHeight) });
  };
  const handleAction = (action) => {
    const item = actionMenu?.item;
    setActionMenu(null);
    if (!item) return;
    if (action === 'order') handleCategoryAddClick(item);
    if (action === 'wishlist') handleCategoryWishlistClick(item);
    if (action === 'details') handleCategoryViewDetails(item);
  };

  const sheetMarkup = (
    <div
      className="category-sheet-backdrop"
      role="presentation"
      onClick={closeCategoryMenu}
    >
      <section
        className="category-menu-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-menu-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="category-sheet-handle" aria-hidden="true" />
        <div className="category-sheet-header">
          <div>
            <span className="category-sheet-kicker">
              <UtensilsCrossed size={15} />
              Category menu
            </span>
            <h3 id="category-menu-title">{categoryName}</h3>
            <p>
              {categoryMenuLoading
                ? 'Finding matching dishes across restaurants'
                : activeFilterCount > 0
                  ? `${filteredMenuItems.length} of ${categoryMenuItems.length} dishes match`
                  : `${categoryMenuItems.length} ${categoryMenuItems.length === 1 ? 'dish' : 'dishes'} found`}
            </p>
          </div>
          <div className="category-sheet-header-actions">
            <MegaFilterDropdown
              value={appliedFilters}
              onApply={(filters) => {
                setAppliedFilters(filters);
                setActionMenu(null);
              }}
            />
            <button
              type="button"
              className="category-sheet-close"
              onClick={closeCategoryMenu}
              aria-label="Close category menu"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="category-menu-content">
          {categoryMenuLoading ? (
            <ZingBiteInlineLoader logoSize={36} message="Loading dishes..." minHeight="140px" />
          ) : categoryMenuError ? (
            <div className="category-menu-empty">
              <AlertTriangle size={24} />
              <strong>Could not load dishes</strong>
              <span>{categoryMenuError}</span>
            </div>
          ) : filteredMenuItems.length > 0 ? (
            <div className="category-menu-grid">
              {filteredMenuItems.map((item, index) => {
                const restaurant = item.restaurant || {};
                const restaurantName = restaurant.restaurantName || item.restaurantName || 'Restaurant';
                const restaurantId = restaurant.restaurantId || item.restaurantId;
                const itemPrice = Number(item.price || 0);
                const dishDisplay = getMenuItemDisplayText(item);
                const rating = Number(item.rating ?? restaurant.rating);
                const ratingLabel = Number.isFinite(rating) && rating > 0 ? rating.toFixed(1) : 'New';
                const isVeg = isVegDish(item);

                return (
                  <button
                    key={`${item.menuId}-${restaurantId || index}`}
                    type="button"
                    className="category-menu-item"
                    style={{ animationDelay: `${Math.min(index, 12) * 0.04}s` }}
                    onClick={(event) => openActionMenu(event, item)}
                    aria-haspopup="menu"
                    aria-expanded={actionMenu?.item?.menuId === item.menuId}
                    aria-label={`${restaurantName}, ${dishDisplay.title}, ${isVeg ? 'vegetarian' : 'non-vegetarian'}, ${ratingLabel} rating, Rupees ${itemPrice}. Open actions`}
                  >
                    <img
                      src={item.imagePath || fallbackImage}
                      alt=""
                      loading="lazy"
                      onError={(event) => {
                        event.currentTarget.onerror = null;
                        event.currentTarget.src = fallbackImage;
                      }}
                    />
                    <span className="category-menu-item-overlay" aria-hidden="true" />
                    <span className="category-menu-item-content">
                      <span className="category-menu-top">
                        <span className="category-menu-source" title={restaurantName}>{restaurantName}</span>
                        <span className={`category-menu-diet ${isVeg ? 'veg' : 'nonveg'}`}>
                          <span className="category-menu-diet-symbol" aria-hidden="true"><span /></span>
                          {isVeg ? 'VEG' : 'NON-VEG'}
                        </span>
                      </span>
                      <span className="category-menu-bottom">
                        <span className="category-menu-copy">
                          <span className="category-menu-title">{dishDisplay.title}</span>
                          <span className="category-menu-rating"><Star size={13} fill="currentColor" aria-hidden="true" /> {ratingLabel}</span>
                        </span>
                        <span className="category-menu-price">&#8377;{itemPrice}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="category-menu-empty">
              <UtensilsCrossed size={24} />
              <strong>{activeFilterCount > 0 ? 'No dishes match these filters' : 'No dishes found'}</strong>
              <span>{activeFilterCount > 0 ? 'Adjust the filters to see more dishes.' : 'Try another category from the menu rail.'}</span>
            </div>
          )}
        </div>
      </section>
      {actionMenu && (
        <div
          className="category-action-popup-layer"
          onClick={(event) => {
            event.stopPropagation();
            setActionMenu(null);
          }}
        >
          <div
            className="category-action-popup"
            role="menu"
            aria-label={`Actions for ${getMenuItemDisplayText(actionMenu.item).title}`}
            style={{ left: actionMenu.left, top: actionMenu.top }}
            onClick={(event) => event.stopPropagation()}
          >
            <button type="button" role="menuitem" autoFocus onClick={() => handleAction('order')}>
              <span>Order Again</span>
              <RefreshCw size={17} aria-hidden="true" />
            </button>
            <button type="button" role="menuitem" onClick={() => handleAction('wishlist')}>
              <span>Add to Wishlist</span>
              <Heart size={17} aria-hidden="true" />
            </button>
            <button type="button" role="menuitem" onClick={() => handleAction('details')}>
              <span>View Details</span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return createPortal(sheetMarkup, document.body);
}
