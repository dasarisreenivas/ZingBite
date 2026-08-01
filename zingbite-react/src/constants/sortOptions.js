import {
  ArrowUpDown,
  BadgePercent,
  CalendarDays,
  Clock3,
  ShoppingBag,
  Sparkles,
  Star,
  TrendingUp
} from 'lucide-react';

export const MENU_SORT_OPTIONS = [
  { value: 'recommended', label: 'Recommended', description: 'Best match for this menu', icon: Sparkles },
  { value: 'popular', label: 'Most Popular', description: 'Trending customer favourites', icon: TrendingUp },
  { value: 'price-low', label: 'Price: Low to High', description: 'Most affordable dishes first', icon: ArrowUpDown },
  { value: 'price-high', label: 'Price: High to Low', description: 'Premium dishes first', icon: ArrowUpDown },
  { value: 'newest', label: 'Newest Items', description: 'Recently added dishes first', icon: CalendarDays },
  { value: 'orders', label: 'Most Ordered', description: 'Most purchased dishes first', icon: ShoppingBag },
  { value: 'offers', label: 'Best Offers', description: 'Highest available savings', icon: BadgePercent }
];

export const RESTAURANT_SORT_OPTIONS = [
  { value: 'default', label: 'Recommended', description: 'Best restaurant matches first', icon: Sparkles },
  { value: 'rating', label: 'Highest Rated', description: 'Top customer ratings first', icon: Star },
  { value: 'time', label: 'Fastest Delivery', description: 'Shortest delivery estimate first', icon: Clock3 }
];

export const WISHLIST_SORT_OPTIONS = [
  { value: 'recent', label: 'Recently Saved', description: 'Your latest saves first', icon: CalendarDays },
  { value: 'name', label: 'Dish Name', description: 'Alphabetical order', icon: ArrowUpDown },
  { value: 'priceAsc', label: 'Price: Low to High', description: 'Most affordable dishes first', icon: ArrowUpDown },
  { value: 'priceDesc', label: 'Price: High to Low', description: 'Premium dishes first', icon: ArrowUpDown }
];

export const REVIEW_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First', description: 'Latest customer reviews', icon: CalendarDays },
  { value: 'highest', label: 'Highest Rating', description: 'Five-star reviews first', icon: Star },
  { value: 'lowest', label: 'Lowest Rating', description: 'Critical reviews first', icon: Star }
];
