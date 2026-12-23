import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Flame, Heart, MapPin, Sparkles, Star } from 'lucide-react';
import ClickSpark from '../ui/ClickSpark';
import {
  formatDeliveryTime,
  formatRating,
  formatRestaurantPrice,
  formatReviewCount,
  fetchActualRestaurantPriceRange,
  fetchActualRestaurantReviewCount,
  getRestaurantDistanceLabel,
} from '../../utils/restaurantMeta';
import { useWishlist } from '../../context/WishlistContext';
import { getCachedData, setCachedData } from '../../utils/clientCache';
import axios from 'axios';
import './RestaurantCard.css';

import { foodPlaceholder, showPhotoPlaceholder } from '../../utils/foodPhoto';

/**
 * Premium, Production-Ready RestaurantCard Component
 *
 * @param {Object} restaurant - Dynamic restaurant payload.
 * @param {boolean} [isWishlisted] - Optional controlled wishlist state.
 * @param {Function} [onWishlist] - Optional custom wishlist click handler.
 * @param {Function} [onViewRestaurant] - Optional custom CTA click handler.
 * @param {number} [index=0] - Stagger animation index for entrance reveal.
 * @param {Object} [customerCoords] - Customer coordinates for distance calculation.
 * @param {string} [className] - Additional wrapper CSS classes.
 */
export default function RestaurantCard({
  restaurant = {},
  isWishlisted: controlledWishlisted,
  onWishlist,
  onViewRestaurant,
  index = 0,
  customerCoords,
  className = '',
}) {
  const cardRef = useRef(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isHeartPopping, setIsHeartPopping] = useState(false);
  const [actualPrice, setActualPrice] = useState(() => formatRestaurantPrice(restaurant));
  const [actualReviewCount, setActualReviewCount] = useState(() => formatReviewCount(restaurant));

  // Safely consume WishlistContext if available in tree
  let contextRestaurantIds = null;
  let contextToggleRestaurant = null;
  try {
    const wishlistCtx = useWishlist();
    if (wishlistCtx) {
      contextRestaurantIds = wishlistCtx.restaurantWishlistIds;
      contextToggleRestaurant = wishlistCtx.toggleRestaurantWishlist;
    }
  } catch {
    // Graceful fallback if rendered outside WishlistProvider
  }

  // Resolve dynamic restaurant fields
  const id = restaurant.restaurantId ?? restaurant.id ?? 1;
  const name = restaurant.restaurantName || restaurant.name || 'Restaurant';
  const cuisine =
    restaurant.cusineType ||
    restaurant.cuisine ||
    restaurant.cuisines || '';
  const image =
    restaurant.imagePath ||
    restaurant.image ||
    restaurant.imageUrl ||
    foodPlaceholder;
  const isOpen = restaurant.isOpen !== false;

  // Asynchronously fetch actual lowest & highest prices and real review counts
  useEffect(() => {
    const formatted = formatRestaurantPrice(restaurant);
    if (formatted) {
      setActualPrice(formatted);
    } else {
      let isMounted = true;
      fetchActualRestaurantPriceRange(id).then((result) => {
        if (isMounted && result?.priceRange) {
          setActualPrice(result.priceRange);
        }
      });
      return () => {
        isMounted = false;
      };
    }
  }, [id, restaurant]);

  useEffect(() => {
    const count = formatReviewCount(restaurant);
    if (count !== null) {
      setActualReviewCount(count);
    } else {
      let isMounted = true;
      fetchActualRestaurantReviewCount(id).then((realCount) => {
        if (isMounted && realCount !== null) {
          setActualReviewCount(realCount);
        }
      });
      return () => {
        isMounted = false;
      };
    }
  }, [id, restaurant]);

  // Rating resolution
  const ratingRaw = restaurant.rating;
  const ratingText = formatRating(ratingRaw);
  const ratingVal = parseFloat(ratingText);
  const reviewCount = actualReviewCount !== null ? actualReviewCount : formatReviewCount(restaurant);

  // Metadata formatting
  const deliveryTime = restaurant.deliveryTime ? formatDeliveryTime(restaurant.deliveryTime) : null;
  const priceRange = actualPrice || formatRestaurantPrice(restaurant) || (restaurant.priceRange && restaurant.priceRange !== '₹₹' ? restaurant.priceRange : null);
  const distance = customerCoords ? getRestaurantDistanceLabel(restaurant, customerCoords) : null;

  // Description / Tagline
  const description =
    restaurant.description ||
    restaurant.tagline ||
    restaurant.address;

  // Offer / Eyebrow badge
  const isPopular = (!isNaN(ratingVal) && ratingVal >= 4.3);
  const customBadge = restaurant.offer || restaurant.badge;

  // Determine wishlist state
  const isFavorite = useMemo(() => {
    if (typeof controlledWishlisted === 'boolean') {
      return controlledWishlisted;
    }
    if (contextRestaurantIds && id) {
      return contextRestaurantIds.has(id);
    }
    return Boolean(restaurant.isFavorite || restaurant.isWishlisted);
  }, [controlledWishlisted, contextRestaurantIds, id, restaurant.isFavorite, restaurant.isWishlisted]);

  // Entrance Reveal IntersectionObserver
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          const delay = Math.min(index, 8) * 70;
          const timer = setTimeout(() => setIsVisible(true), delay);
          observer.unobserve(el);
          return () => clearTimeout(timer);
        }
      },
      { threshold: 0.08 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [index]);

  // Wishlist click handler with 4-stage micro-animation (0ms: 1 -> 80ms: 0.85 -> 160ms: 1.08 -> 260ms: 1)
  const handleWishlistClick = useCallback(
    (e) => {
      e.preventDefault();
      e.stopPropagation();

      setIsHeartPopping(true);
      setTimeout(() => setIsHeartPopping(false), 320);

      if (onWishlist) {
        onWishlist(restaurant);
      } else if (contextToggleRestaurant) {
        contextToggleRestaurant({
          ...restaurant,
          restaurantId: id,
          id,
          restaurantName: name,
          name,
          imagePath: image,
          image,
          cusineType: cuisine,
          cuisine,
          rating: ratingRaw,
          deliveryTime,
          distance,
          priceRange,
          isOpen,
          description,
          badge: customBadge
        });
      }
    },
    [contextToggleRestaurant, customBadge, deliveryTime, description, distance, id, image, isOpen, name, onWishlist, priceRange, ratingRaw, restaurant, cuisine]
  );

  // CTA navigation handler
  const handleCtaClick = useCallback(
    (e) => {
      if (onViewRestaurant) {
        e.preventDefault();
        onViewRestaurant(restaurant);
      }
    },
    [onViewRestaurant, restaurant]
  );

  // Swiggy/Zomato style edge prefetch on hover/focus for 0ms menu load
  const handlePrefetch = useCallback(() => {
    if (!id) return;
    const cacheKey = `menu_${id}`;
    if (!getCachedData(cacheKey)) {
      axios
        .get(`/api/menu?restaurantId=${id}&restaurantName=${encodeURIComponent(name)}`)
        .then((res) => {
          setCachedData(cacheKey, res.data, 600000);
        })
        .catch(() => {});
    }
  }, [id, name]);

  const menuUrl = `/menu?restaurantId=${encodeURIComponent(id)}&restaurantName=${encodeURIComponent(name)}`;

  return (
    <article
      ref={cardRef}
      className={`restaurant-card ${isVisible ? 'is-visible' : ''} ${!isOpen ? 'is-closed' : ''} ${className}`}
      style={{
        '--stagger-delay': `${Math.min(index, 8) * 0.07}s`,
      }}
      aria-label={`${name} restaurant card`}
      onMouseEnter={handlePrefetch}
      onTouchStart={handlePrefetch}
      onFocus={handlePrefetch}
    >
      {/* 1. Large Visual / Restaurant Image Section */}
      <div className="restaurant-card-media">
        {/* Warm Ambient Illumination Background Layer */}
        <div className="restaurant-card-ambient-light" aria-hidden="true" />

        {/* Restaurant Hero Image */}
        <img
          src={image}
          alt={`${name} dining and food`}
          className="restaurant-card-image"
          loading="lazy"
          onError={showPhotoPlaceholder}
        />

        {/* Subtle Vignette Gradient */}
        <div className="restaurant-card-vignette" aria-hidden="true" />

        {/* Closed Overlay if inactive */}
        {!isOpen && (
          <div className="restaurant-closed-badge" role="status">
            Closed
          </div>
        )}

        {/* Top Badges / Offer */}
        <div className="restaurant-card-badges">
          {customBadge ? (
            <span className="restaurant-badge offer">
              <Sparkles size={11} /> {customBadge}
            </span>
          ) : isPopular ? (
            <span className="restaurant-badge popular">
              <Flame size={11} fill="currentColor" /> POPULAR
            </span>
          ) : null}
        </div>

        {/* Wishlist Glass Button wrapped with React Bits ClickSpark */}
        <div className="restaurant-card-wishlist-wrap">
          <ClickSpark
            sparkColor="#F7374F"
            sparkSize={10}
            sparkRadius={16}
            sparkCount={8}
            duration={400}
          >
            <button
              type="button"
              className={`restaurant-wishlist-btn ${isFavorite ? 'active' : ''} ${isHeartPopping ? 'popping' : ''}`}
              onClick={handleWishlistClick}
              aria-label={isFavorite ? `Remove ${name} from wishlist` : `Add ${name} to wishlist`}
              title={isFavorite ? 'Remove from wishlist' : 'Add to wishlist'}
            >
              <Heart
                size={16}
                className="restaurant-wishlist-heart"
                fill={isFavorite ? '#F7374F' : 'none'}
                stroke={isFavorite ? '#F7374F' : 'currentColor'}
                strokeWidth={isFavorite ? 0 : 2}
              />
            </button>
          </ClickSpark>
        </div>
      </div>

      {/* 2. Restaurant Information Section */}
      <div className="restaurant-card-body">
        {/* Eyebrow Branding */}
        <div className="restaurant-card-eyebrow">
          <span className="eyebrow-brand">ZINGBITE</span>
          <span className="eyebrow-sep">·</span>
          <span className="eyebrow-feat">FEATURED</span>
        </div>

        {/* Restaurant Header: Title & Rating */}
        <div className="restaurant-card-header">
          <h3 className="restaurant-card-name">
            <Link to={menuUrl} onClick={handleCtaClick} className="restaurant-name-link">
              {name}
            </Link>
          </h3>
          <div className="restaurant-card-rating" aria-label={ratingText === 'New' ? 'No rating yet' : `Rating: ${ratingText} out of 5 stars`}>
            <Star size={13} className="rating-star" fill="#F7374F" stroke="#F7374F" />
            <span className="rating-score">{ratingText}</span>
            {reviewCount !== null && reviewCount !== undefined && (
              <span className="rating-count">({reviewCount})</span>
            )}
          </div>
        </div>

        {/* Cuisine Categories */}
        <p className="restaurant-card-cuisine">{cuisine}</p>

        {/* Clean Minimal Metadata Row */}
        <div className="restaurant-card-meta">
          {deliveryTime && <span className="meta-item">
            <Clock size={12} className="meta-icon" />
            <span>{deliveryTime}</span>
          </span>}
          {priceRange && (
            <>
              {deliveryTime && <span className="meta-sep">·</span>}
              <span className="meta-item meta-price">{priceRange}</span>
            </>
          )}
          {distance && <span className="meta-item">
            <MapPin size={12} className="meta-icon" />
            <span>{distance}</span>
          </span>}
        </div>

        {/* Editorial Restaurant Description */}
        <p className="restaurant-card-description">{description}</p>

        {/* 3. Bottom Row & CTA */}
        <div className="restaurant-card-footer">
          <div className={`restaurant-status-indicator ${isOpen ? 'open' : 'closed'}`}>
            <span className="status-dot" aria-hidden="true" />
            <span className="status-text">{isOpen ? 'Open now' : 'Closed'}</span>
          </div>

          <Link
            to={menuUrl}
            onClick={handleCtaClick}
            className="restaurant-cta-button"
            aria-label={`View restaurant details and menu for ${name}`}
          >
            <span>View Restaurant</span>
            <ArrowRight size={14} className="cta-arrow" />
          </Link>
        </div>
      </div>
    </article>
  );
}
