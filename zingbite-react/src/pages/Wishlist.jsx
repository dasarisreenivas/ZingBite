import { foodPhoto, showPhotoPlaceholder } from '../utils/foodPhoto';
import ProfileMenu from '../components/ProfileMenu';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Building2,
  ChevronRight,
  Heart,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Trash2,
  Utensils,
  X
} from 'lucide-react';
import { useWishlist } from '../context/WishlistContext';
import { useCart } from '../context/CartContext';
import SortDropdown from '../components/SortDropdown';
import { QuantityStepper, ClickSpark } from '../components/ui';
import RestaurantCard from '../components/restaurant/RestaurantCard';
import { getMenuItemDisplayText, isVegDish } from '../utils/menuDisplay';
import { WISHLIST_SORT_OPTIONS } from '../constants/sortOptions';
import '../styles/wishlist.css';


const getItemId = (item = {}) => item.menuId ?? item.itemId ?? item.id;

const getItemPrice = (item = {}) => {
  const price = Number(item.price ?? item.offerPrice ?? 0);
  return Number.isFinite(price) ? price : 0;
};

const formatPrice = (value) => (
  Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })
);

const getRestaurantName = (item = {}) => (
  item.restaurant?.restaurantName || item.restaurantName || item.kitchenName || ''
);

const isItemAvailable = (item = {}) => item.isAvailable !== false && item.available !== false;

const Wishlist = () => {
  const {
    wishlist = [],
    favoriteRestaurants = [],
    toggleWishlist,
    toggleRestaurantWishlist,
    loading,
    wishlistError,
    fetchWishlist
  } = useWishlist();

  const { cart, addToCart, updateQuantity, conflictPopup, clearAndAdd, setConflictPopup } = useCart();
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'dishes' | 'restaurants'
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('recent');

  const cartItems = useMemo(() => {
    if (!cart?.items) return [];
    return Array.isArray(cart.items) ? cart.items : Object.values(cart.items);
  }, [cart]);

  const cartQuantityById = useMemo(() => {
    const quantities = new Map();
    cartItems.forEach((item) => {
      const itemId = getItemId(item);
      if (itemId == null) return;
      quantities.set(String(itemId), Number(item.quantity ?? item.qty ?? 0));
    });
    return quantities;
  }, [cartItems]);

  const enrichedItems = useMemo(() => (
    wishlist.map((item, index) => {
      const itemId = getItemId(item);
      const dish = { ...item, name: item.name ?? item.itemName };
      const display = getMenuItemDisplayText(dish);
      const restaurantName = getRestaurantName(item);
      const quantity = itemId == null ? 0 : cartQuantityById.get(String(itemId)) || 0;

      return {
        item,
        itemId,
        index,
        title: display.title,
        subtitle: display.subtitle,
        restaurantName,
        price: getItemPrice(item),
        isVeg: typeof item.isVeg === 'boolean' ? item.isVeg : isVegDish(dish),
        isAvailable: isItemAvailable(item),
        quantity
      };
    })
  ), [cartQuantityById, wishlist]);

  const availableCount = enrichedItems.filter(item => item.isAvailable).length;
  const vegCount = enrichedItems.filter(item => item.isVeg).length;
  const cartSavedCount = enrichedItems.filter(item => item.quantity > 0).length;
  const savedValue = enrichedItems.reduce((sum, item) => sum + item.price, 0);

  const filterOptions = [
    { id: 'all', label: 'All', count: enrichedItems.length },
    { id: 'available', label: 'Available', count: availableCount },
    { id: 'veg', label: 'Veg', count: vegCount },
    { id: 'nonVeg', label: 'Non-veg', count: enrichedItems.length - vegCount },
    { id: 'cart', label: 'In cart', count: cartSavedCount }
  ];

  // Filtered dishes
  const filteredItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const nextItems = enrichedItems.filter((entry) => {
      if (filter === 'available' && !entry.isAvailable) return false;
      if (filter === 'veg' && !entry.isVeg) return false;
      if (filter === 'nonVeg' && entry.isVeg) return false;
      if (filter === 'cart' && entry.quantity === 0) return false;
      if (!needle) return true;

      return [entry.title, entry.subtitle, entry.restaurantName]
        .some(value => String(value || '').toLowerCase().includes(needle));
    });

    return [...nextItems].sort((first, second) => {
      if (sort === 'priceAsc') return first.price - second.price;
      if (sort === 'priceDesc') return second.price - first.price;
      if (sort === 'name') return first.title.localeCompare(second.title);
      return first.index - second.index;
    });
  }, [enrichedItems, filter, query, sort]);

  // Filtered favorite restaurants matching the active filters
  const filteredRestaurants = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let list = favoriteRestaurants;

    if (filter === 'available') {
      list = list.filter(r => r.isOpen !== false);
    } else if (filter === 'veg') {
      list = list.filter(r => {
        const text = `${r.cusineType || ''} ${r.cuisine || ''} ${r.restaurantName || ''}`.toLowerCase();
        return text.includes('veg') || text.includes('pure veg') || text.includes('south indian');
      });
    } else if (filter === 'nonVeg') {
      list = list.filter(r => {
        const text = `${r.cusineType || ''} ${r.cuisine || ''} ${r.restaurantName || ''}`.toLowerCase();
        return text.includes('biryani') || text.includes('chicken') || text.includes('meat') || !text.includes('pure veg');
      });
    }

    if (needle) {
      list = list.filter((rest) => {
        const name = rest.restaurantName || rest.name || '';
        const cuisine = rest.cusineType || rest.cuisine || '';
        const desc = rest.description || rest.tagline || '';
        const addr = rest.address || '';
        return `${name} ${cuisine} ${desc} ${addr}`.toLowerCase().includes(needle);
      });
    }

    return [...list].sort((a, b) => {
      if (sort === 'name') {
        const nameA = a.restaurantName || a.name || '';
        const nameB = b.restaurantName || b.name || '';
        return nameA.localeCompare(nameB);
      }
      return 0;
    });
  }, [favoriteRestaurants, filter, query, sort]);

  const totalSaves = wishlist.length + favoriteRestaurants.length;
  const hasActiveFilters = query.trim() || filter !== 'all' || sort !== 'recent';

  const resetFilters = () => {
    setQuery('');
    setFilter('all');
    setSort('recent');
  };

  const handleAddToCart = (itemId) => {
    if (itemId == null) return;
    addToCart(itemId, 1);
  };

  const handleQuantityChange = (itemId, quantity) => {
    if (itemId == null) return;
    updateQuantity(itemId, quantity);
  };

  const renderHeader = () => (
    <section className="wishlist-toolbar-band">
      <div className="wishlist-title-block">
        <span className="wishlist-kicker">
          <Heart size={16} fill="currentColor" />
          Saved collections
        </span>
        <h1>Your Wishlist</h1>
        <p>Your saved dishes and restaurants, ready when you are.</p>
      </div>
      <div className="wishlist-toolbar-actions">
        <Link className="wishlist-link-btn secondary" to="/restaurants">
          <Building2 size={18} />
          Explore restaurants
        </Link>
        <Link className="wishlist-link-btn secondary" to="/">
          <ShoppingBag size={18} />
          Browse menu
        </Link>
        <Link className="wishlist-link-btn primary" to="/cart">
          <ShoppingCart size={18} />
          Cart
          <span>{cart?.itemCount || cartItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0)}</span>
        </Link>
      </div>
    </section>
  );

  const renderTabBar = () => (
    <nav className="wishlist-tab-bar" aria-label="Wishlist sections">
      <ClickSpark sparkColor="#F7374F" sparkSize={10} sparkRadius={15} sparkCount={8} duration={400}>
        <button
          type="button"
          className={`wishlist-tab-btn ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => setActiveTab('all')}
          aria-pressed={activeTab === 'all'}
        >
          <Sparkles size={16} />
          <span>All Saves</span>
          <span className="tab-pill">{totalSaves}</span>
        </button>
      </ClickSpark>

      <ClickSpark sparkColor="#F7374F" sparkSize={10} sparkRadius={15} sparkCount={8} duration={400}>
        <button
          type="button"
          className={`wishlist-tab-btn ${activeTab === 'dishes' ? 'active' : ''}`}
          onClick={() => setActiveTab('dishes')}
          aria-pressed={activeTab === 'dishes'}
        >
          <Utensils size={16} />
          <span>Favorite Dishes</span>
          <span className="tab-pill">{wishlist.length}</span>
        </button>
      </ClickSpark>

      <ClickSpark sparkColor="#F7374F" sparkSize={10} sparkRadius={15} sparkCount={8} duration={400}>
        <button
          type="button"
          className={`wishlist-tab-btn ${activeTab === 'restaurants' ? 'active' : ''}`}
          onClick={() => {
            if (filter === 'cart') setFilter('all');
            setActiveTab('restaurants');
          }}
          aria-pressed={activeTab === 'restaurants'}
        >
          <Building2 size={16} />
          <span>Favorite Restaurants</span>
          <span className="tab-pill">{favoriteRestaurants.length}</span>
        </button>
      </ClickSpark>
    </nav>
  );

  const renderError = () => wishlistError && (
    <div className="wishlist-alert" role="status">
      <AlertCircle size={18} />
      <span>{wishlistError}</span>
      <button type="button" onClick={() => fetchWishlist?.(true)}>
        <RefreshCw size={15} />
        Retry
      </button>
    </div>
  );

  const renderLoading = () => (
    <section role="status" className="wishlist-loading" aria-label="Loading wishlist">
      <div className="wishlist-loading-panel">
        <span className="wishlist-skeleton line wide" />
        <span className="wishlist-skeleton line" />
        <span className="wishlist-skeleton field" />
      </div>
      <div className="wishlist-loading-grid">
        {[1, 2, 3, 4, 5, 6].map(item => (
          <div className="wishlist-skeleton-card" key={item}>
            <span className="wishlist-skeleton image" />
            <span className="wishlist-skeleton line" />
            <span className="wishlist-skeleton line short" />
          </div>
        ))}
      </div>
    </section>
  );

  const renderEmpty = () => (
    <section className="wishlist-empty-state">
      <div className="wishlist-empty-visual">
        <span><Heart size={28} fill="currentColor" /></span>
      </div>
      <div className="wishlist-empty-copy">
        <span className="wishlist-kicker compact">
          <Sparkles size={15} />
          Ready for your first save
        </span>
        <h2>Your wishlist is empty</h2>
        <p>Save dishes from the menu or heart your favorite restaurants to view them all here.</p>
        <div className="wishlist-empty-actions">
          <Link className="wishlist-link-btn primary" to="/">
            <ShoppingBag size={18} />
            Explore menu
            <ChevronRight size={16} />
          </Link>
          <Link className="wishlist-link-btn secondary" to="/restaurants">
            <Building2 size={18} />
            Discover restaurants
          </Link>
        </div>
      </div>
    </section>
  );

  const renderDishCard = (entry) => (
    <article className="wishlist-item-card" key={entry.itemId ?? `${entry.title}-${entry.index}`}>
      <div className="wishlist-item-media">
        <img
          src={foodPhoto(entry.item.imagePath || entry.item.imageUrl || entry.item.image)}
          alt={entry.title}
          loading="lazy"
          onError={showPhotoPlaceholder}
        />
        <div className="wishlist-remove-wrap">
          <ClickSpark
            sparkColor="#F7374F"
            sparkSize={10}
            sparkRadius={15}
            sparkCount={8}
            duration={400}
          >
            <button
              type="button"
              className="wishlist-remove-btn"
              onClick={() => toggleWishlist(entry.item)}
              aria-label={`Remove ${entry.title} from wishlist`}
            >
              <Trash2 size={17} />
            </button>
          </ClickSpark>
        </div>
        {!entry.isAvailable && <span className="wishlist-soldout-badge">Sold out</span>}
      </div>

      <div className="wishlist-item-body">
        <div className="wishlist-item-tags">
          <span className={`wishlist-food-type ${entry.isVeg ? 'veg' : 'nonveg'}`}>
            <span />
            {entry.isVeg ? 'Veg' : 'Non-veg'}
          </span>
          {entry.item.itemType === 'COMBO' && (
            <span className="wishlist-combo-tag">
              <Utensils size={13} />
              Combo
            </span>
          )}
        </div>

        <div className="wishlist-item-copy">
          <h3>{entry.title}</h3>
          <p className="wishlist-restaurant-name">{entry.restaurantName}</p>
          {entry.subtitle && <p className="wishlist-item-desc">{entry.subtitle}</p>}
        </div>

        <div className="wishlist-item-footer">
          <strong><span>&#8377;</span>{formatPrice(entry.price)}</strong>
          {entry.quantity === 0 ? (
            <ClickSpark
              sparkColor="#fff"
              sparkSize={10}
              sparkRadius={15}
              sparkCount={8}
              duration={400}
            >
              <button
                type="button"
                className="wishlist-add-btn"
                aria-label={entry.isAvailable ? `Add ${entry.title} to cart` : `${entry.title} unavailable`}
                disabled={!entry.isAvailable}
                onClick={() => handleAddToCart(entry.itemId)}
              >
                <Plus size={16} />
                {entry.isAvailable ? 'Add' : 'Unavailable'}
              </button>
            </ClickSpark>
          ) : (
            <QuantityStepper
              value={entry.quantity}
              min={0}
              max={200}
              incrementDisabled={!entry.isAvailable}
              label={`quantity for ${entry.title}`}
              size="compact"
              onChange={(quantity) => handleQuantityChange(entry.itemId, quantity)}
            />
          )}
        </div>
      </div>
    </article>
  );

  const showDishes = activeTab === 'all' || activeTab === 'dishes';
  const showRestaurants = activeTab === 'all' || activeTab === 'restaurants';

  return (
    <div className="wishlist-page page-enter">
      <div className="wishlist-shell">
        <ProfileMenu />
        {renderHeader()}
        {renderError()}

        {loading ? renderLoading() : totalSaves === 0 ? (wishlistError ? null : renderEmpty()) : (
          <>
            {/* Insights Banner */}
            <section className="wishlist-insight-strip" aria-label="Wishlist summary">
              <div>
                <span>Saved dishes</span>
                <strong>{wishlist.length}</strong>
              </div>
              <div>
                <span>Favorite spots</span>
                <strong>{favoriteRestaurants.length}</strong>
              </div>
              <div>
                <span>Available dishes</span>
                <strong>{availableCount}</strong>
              </div>
              <div>
                <span>Saved dish value</span>
                <strong><small>&#8377;</small>{formatPrice(savedValue)}</strong>
              </div>
            </section>

            {/* Section Segment Tabs */}
            {renderTabBar()}

            {/* Unified Filter & Search Workspace */}
            <div className="wishlist-filter-bar">
              <label className="wishlist-search-field global">
                <Search size={18} />
                <input
                  type="search"
                  aria-label="Search saved dishes and restaurants"
                  placeholder="Search your wishlist"
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
                    <X size={15} />
                  </button>
                )}
              </label>

              <div className="wishlist-filter-chips filter-chip-group">
                {filterOptions.filter(option => activeTab !== 'restaurants' || option.id !== 'cart').map(option => (
                  <ClickSpark key={option.id} sparkColor="#F7374F" sparkSize={8} sparkRadius={12} sparkCount={6}>
                    <button
                      type="button"
                      className={`filter-chip ${filter === option.id ? 'active' : ''}`}
                      aria-pressed={filter === option.id}
                      onClick={() => setFilter(option.id)}
                    >
                      <span>{option.label}</span>
                      {activeTab !== 'restaurants' && <small>{option.count}</small>}
                    </button>
                  </ClickSpark>
                ))}
              </div>

              <div className="wishlist-sort-wrap">
                <SortDropdown
                  value={sort}
                  onChange={setSort}
                  options={WISHLIST_SORT_OPTIONS}
                  label="Sort"
                  ariaLabel="Sort wishlist items"
                  triggerAriaLabel="Sort wishlist items"
                />
              </div>

              {hasActiveFilters && (
                <button type="button" className="wishlist-ghost-btn reset-btn" onClick={resetFilters}>
                  <X size={16} />
                  Reset
                </button>
              )}
            </div>

            {/* 1. FAVORITE DISHES SECTION */}
            {showDishes && (
              <section className="wishlist-section-block">
                <div className="wishlist-section-header">
                  <div className="wishlist-section-title-wrap">
                    <span className="wishlist-section-icon"><Utensils size={18} /></span>
                    <h2>Favorite Dishes</h2>
                    <span className="section-pill">{filteredItems.length}</span>
                  </div>
                  {activeTab === 'all' && (
                    <button
                      type="button"
                      className="wishlist-view-all-link"
                      onClick={() => setActiveTab('dishes')}
                    >
                      View only dishes <ChevronRight size={14} />
                    </button>
                  )}
                </div>

                {wishlist.length === 0 ? (
                  <div className="wishlist-empty-card-mini">
                    <Utensils size={28} />
                    <h3>No favorite dishes saved yet</h3>
                    <p>Browse the menu and heart your favorite food items to save them here.</p>
                    <Link className="wishlist-link-btn primary" to="/">Explore menu</Link>
                  </div>
                ) : filteredItems.length === 0 ? (
                  <div className="wishlist-no-matches">
                    <Search size={30} />
                    <h3>No saved dishes match current filters</h3>
                    <p>Try clearing your search or switching to another filter chip.</p>
                    <button type="button" className="wishlist-ghost-btn" onClick={resetFilters}>
                      <X size={16} />
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <div className="wishlist-grid">
                    {filteredItems.map(renderDishCard)}
                  </div>
                )}
              </section>
            )}

            {/* 2. FAVORITE RESTAURANTS SECTION */}
            {showRestaurants && (
              <section className="wishlist-section-block restaurants-block">
                <div className="wishlist-section-header">
                  <div className="wishlist-section-title-wrap">
                    <span className="wishlist-section-icon"><Building2 size={18} /></span>
                    <h2>Favorite Restaurants</h2>
                    <span className="section-pill">{filteredRestaurants.length}</span>
                  </div>
                  {activeTab === 'all' && (
                    <button
                      type="button"
                      className="wishlist-view-all-link"
                      onClick={() => { if (filter === 'cart') setFilter('all'); setActiveTab('restaurants'); }}
                    >
                      View only restaurants <ChevronRight size={14} />
                    </button>
                  )}
                </div>

                {favoriteRestaurants.length === 0 ? (
                  <div className="wishlist-empty-card-mini">
                    <Building2 size={28} />
                    <h3>No favorite restaurants saved yet</h3>
                    <p>Click the heart icon on any restaurant card to keep your top dining spots here.</p>
                    <Link className="wishlist-link-btn primary" to="/restaurants">
                      Discover restaurants
                    </Link>
                  </div>
                ) : filteredRestaurants.length === 0 ? (
                  <div className="wishlist-no-matches">
                    <Search size={30} />
                    <h3>No favorite restaurants match &quot;{query}&quot;</h3>
                    <p>Try searching for another restaurant or clearing active filters.</p>
                    <button type="button" className="wishlist-ghost-btn" onClick={resetFilters}>
                      <X size={16} />
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <div className="wishlist-restaurants-grid">
                    {filteredRestaurants.map((restaurant, idx) => (
                      <RestaurantCard
                        key={restaurant.restaurantId || restaurant.id || idx}
                        restaurant={restaurant}
                        isWishlisted
                        index={idx}
                        onWishlist={() => toggleRestaurantWishlist(restaurant)}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {conflictPopup && createPortal(
        <dialog
          aria-labelledby="wishlist-conflict-title"
          className="wishlist-modal-overlay"
          ref={node => { if (node && !node.open) node.showModal(); }}
          onCancel={() => setConflictPopup(null)}
          onClick={() => setConflictPopup(null)}
        >
          <div className="wishlist-modal" onClick={event => event.stopPropagation()}>
            <div className="wishlist-modal-icon">
              <AlertCircle size={30} />
            </div>
            <h3 id="wishlist-conflict-title">Cart has another kitchen</h3>
            <p>Your cart already contains items from a different restaurant. Start fresh to add this wishlist item.</p>
            <div className="wishlist-modal-actions">
              <button type="button" className="wishlist-ghost-btn" onClick={() => setConflictPopup(null)}>
                Cancel
              </button>
              <button type="button" className="wishlist-add-btn solid" onClick={() => clearAndAdd(conflictPopup.itemId, conflictPopup.quantity)}>
                <ShoppingCart size={16} />
                Start fresh
              </button>
            </div>
          </div>
        </dialog>,
        document.body
      )}
    </div>
  );
};

export default Wishlist;
