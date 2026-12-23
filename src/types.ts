export const TYPES = ['Restaurant', 'Cafe', 'Bakery', 'Dessert', 'Bar', 'Food truck', 'Market'] as const;
export const MEALS = ['Breakfast', 'Brunch', 'Lunch', 'Dinner', 'Snack', 'Dessert', 'Drinks'] as const;
export const ATTIRE = ['Comfy', 'Casual', 'Smart casual', 'Dressy'] as const;
export const SERVICE = ['Eat there', 'Takeout', 'Delivery'] as const;
export const CUISINES = [
  'American', 'BBQ', 'Burgers', 'Chinese', 'Coffee & tea', 'Ethiopian', 'French', 'Greek', 'Indian', 'Italian',
  'Japanese', 'Korean', 'Mediterranean', 'Mexican', 'Middle Eastern', 'Pizza', 'Sandwiches', 'Seafood', 'Spanish',
  'Steakhouse', 'Sushi', 'Sweets', 'Thai', 'Vegetarian', 'Vietnamese',
];

interface Base {
  id: string;
  createdAt: number;
  updatedAt: number;
  /** Deletions are kept as markers so they reach the other phone. */
  deleted: boolean;
}

export interface Place extends Base {
  kind: 'place';
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  url: string;
  type: string;
  cuisines: string[];
  meals: string[];
  attire: string[];
  service: string[];
  /** 1-4, or 0 when unknown. */
  price: number;
  been: boolean;
  note: string;
}

/** One person's take on one visit. Separate records, so two people reviewing at once never collide. */
export interface Review extends Base {
  kind: 'review';
  placeId: string;
  by: string;
  /** YYYY-MM-DD */
  date: string;
  rating: number;
  again: 'yes' | 'maybe' | 'no';
  note: string;
}

export type Rec = Place | Review;

export interface Spot {
  name: string;
  address: string;
  lat: number;
  lng: number;
}

export interface Settings {
  me: string;
  home: Spot | null;
  code: string;
}
