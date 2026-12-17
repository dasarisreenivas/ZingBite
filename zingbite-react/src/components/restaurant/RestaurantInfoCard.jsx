import React, { useState, useEffect, useContext } from 'react';
import { ThemeContext } from '../../context/ThemeContext';
import './RestaurantInfoCard.css';

/**
 * Clean Location Pin Icon
 */
function LocationPinIcon({ size = 15, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

/**
 * Eye Icon for Status Button
 */
function EyeIcon({ size = 16, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

/**
 * Refresh Icon
 */
function RefreshIcon({ size = 18, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  );
}

/**
 * Exit / Logout Icon
 */
function ExitIcon({ size = 16, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

/**
 * Fork & Spoon Icon
 */
function ForkSpoonIcon({ size = 14, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M18 2v6a2 2 0 0 1-2 2 2 2 0 0 1-2-2V2" />
      <path d="M16 10v12" />
      <path d="M6 2v10a3 3 0 0 0 3 3v7" />
      <path d="M9 2a3 3 0 0 1 0 6" />
    </svg>
  );
}

/**
 * Clock Icon
 */
function ClockIcon({ size = 14, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

/**
 * Outlined Star Icon
 */
function StarOutlineIcon({ size = 14, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

export const DEFAULT_RESTAURANT_IMAGE = '/images/restaurant_interior.png';
export const FALLBACK_RESTAURANT_IMAGE =
  'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80';

/**
 * Helper to dynamically resolve respective restaurant image URL from database payload.
 * If no image is provided or empty, returns the default restaurant image.
 */
export const resolveRestaurantImage = (rawPath, defaultImg = DEFAULT_RESTAURANT_IMAGE) => {
  if (!rawPath) return defaultImg;
  const trimmed = String(rawPath).trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return defaultImg;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  return `/images/${trimmed}`;
};

/**
 * RestaurantInfoCard Component (Neumorphic Restaurant Dashboard Banner)
 * - Soft neumorphic dual shadows and clean tactile extrusion
 * - Dynamic resolution of respective restaurant image from database
 * - Guaranteed default fallback image when no image is present or when image fails
 * - Balanced compact height (~145px)
 * - 3 neumorphic action buttons: Green Open (#135E4B), Blue Refresh (#015A84), Red Exit (#F61C24)
 * - 3 information pills: Cuisine, delivery/prep time, customer rating
 */
export default function RestaurantInfoCard({
  restaurant = {},
  defaultImage = DEFAULT_RESTAURANT_IMAGE,
  fallbackImage = FALLBACK_RESTAURANT_IMAGE,
  isOpen: controlledIsOpen,
  onToggleOpen,
  onRefresh,
  onLogout,
  toggleLoading = false,
  className = ''
}) {
  const [internalIsOpen, setInternalIsOpen] = useState(true);
  const [isSpinning, setIsSpinning] = useState(false);

  const themeContext = useContext(ThemeContext);
  const isDark = Boolean(themeContext?.darkMode);

  const isOpen = controlledIsOpen !== undefined ? controlledIsOpen : internalIsOpen;

  const restaurantName = restaurant.restaurantName || restaurant.name || 'Restaurant Information';
  const rawAddress = restaurant.address || 'Chinmaya Nagar, Prasannaya Palli, రాప్తాడు, అనంతపురం,\nAndhra Pradesh, 515003, India';
  const cuisine = restaurant.cuisine || restaurant.cusineType || 'Indian';
  const deliveryTime = restaurant.deliveryTime || '25 mins';
  const rating = restaurant.rating ? `${Number(restaurant.rating).toFixed(1)} rating` : '5.0 rating';

  // Dynamic image resolution for respective restaurant, or default if missing
  const rawImage =
    restaurant.imagePath ||
    restaurant.image ||
    restaurant.imageUrl ||
    restaurant.image_path ||
    '';

  const [currentImage, setCurrentImage] = useState(() =>
    resolveRestaurantImage(rawImage, defaultImage)
  );

  useEffect(() => {
    setCurrentImage(resolveRestaurantImage(rawImage, defaultImage));
  }, [rawImage, defaultImage]);

  const handleImageError = () => {
    // If the respective image cannot be loaded from the network:
    // 1st fallback: local default restaurant image
    // 2nd fallback: high-res Unsplash restaurant interior
    if (currentImage !== defaultImage) {
      setCurrentImage(defaultImage);
    } else if (currentImage !== fallbackImage) {
      setCurrentImage(fallbackImage);
    }
  };

  const addressLines = rawAddress
    ? String(rawAddress).includes('\n')
      ? String(rawAddress).split('\n')
      : [String(rawAddress)]
    : [
        'Chinmaya Nagar, Prasannaya Palli, రాప్తాడు, అనంతపురం,',
        'Andhra Pradesh, 515003, India'
      ];

  const handleOpenClick = () => {
    if (onToggleOpen) {
      onToggleOpen();
    } else {
      setInternalIsOpen(prev => !prev);
    }
  };

  const handleRefreshClick = () => {
    setIsSpinning(true);
    setTimeout(() => setIsSpinning(false), 800);
    onRefresh?.();
  };

  const handleExitClick = () => {
    onLogout?.();
  };

  return (
    <div className={`ric-card-wrapper ${className}`}>
      <main
        className={`ric-main-card ${isDark ? 'is-dark' : ''}`}
        id="restaurantInfoCard"
        aria-label={`${restaurantName} Information Card`}
      >
        
        {/* 1. Left Dynamic Image Section with Default Image Support */}
        <div className="ric-image-pane">
          <img
            src={currentImage}
            alt={`${restaurantName} dining`}
            loading="eager"
            onError={handleImageError}
          />
          <div className="ric-image-blend-overlay" aria-hidden="true" />
        </div>

        {/* 2. Right Content Section */}
        <div className="ric-content-pane">
          
          {/* Left Details Block (Title, Address & Metrics Pills) */}
          <div className="ric-details-block">
            <div className="ric-details-col">
              <h1 className="ric-restaurant-title">{restaurantName}</h1>

              <div className="ric-address-wrap">
                <LocationPinIcon size={15} className="ric-pin-icon" />
                <address className="ric-address-text">
                  <span>{addressLines[0]}</span>
                  {addressLines[1] && (
                    <>
                      <span className="ric-address-sep"> </span>
                      <span>{addressLines[1]}</span>
                    </>
                  )}
                </address>
              </div>
            </div>

            {/* Bottom Row: 3 Neumorphic Information Pills */}
            <div className="ric-pills-row" role="region" aria-label="Restaurant Metrics">
              <div className="ric-pill" title={`Cuisine: ${cuisine}`}>
                <ForkSpoonIcon size={14} className="ric-pill-icon" />
                <span className="ric-pill-text">{cuisine}</span>
              </div>

              <div className="ric-pill" title={`Preparation time: ${deliveryTime}`}>
                <ClockIcon size={14} className="ric-pill-icon" />
                <span className="ric-pill-text">{deliveryTime}</span>
              </div>

              <div className="ric-pill" title={`Rating: ${rating}`}>
                <StarOutlineIcon size={14} className="ric-pill-icon" />
                <span className="ric-pill-text">{rating}</span>
              </div>
            </div>
          </div>

          {/* Right Action Buttons: Vertically Centered */}
          <div className="ric-actions-cluster" role="group" aria-label="Restaurant Actions">
            {/* Green Open Button */}
            <button
              type="button"
              className={`ric-action-btn ric-btn-open ${!isOpen ? 'is-closed' : ''}`}
              onClick={handleOpenClick}
              disabled={toggleLoading}
              aria-label={isOpen ? 'Restaurant status: Open' : 'Restaurant status: Closed'}
            >
              <EyeIcon size={16} />
              <span>{isOpen ? 'Open' : 'Closed'}</span>
            </button>

            {/* Blue Refresh Button */}
            <button
              type="button"
              className={`ric-action-btn ric-btn-refresh ${isSpinning ? 'is-spinning' : ''}`}
              onClick={handleRefreshClick}
              aria-label="Refresh restaurant information"
              title="Refresh"
            >
              <RefreshIcon size={18} />
            </button>

            {/* Red Exit Button */}
            <button
              type="button"
              className="ric-action-btn ric-btn-exit"
              onClick={handleExitClick}
              aria-label="Exit or logout"
              title="Exit"
            >
              <ExitIcon size={16} />
            </button>
          </div>

        </div>

      </main>
    </div>
  );
}
