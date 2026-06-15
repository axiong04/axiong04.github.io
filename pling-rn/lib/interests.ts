/* Curated interest tags + profile banner gradients. Interests are a FIXED list (not free text) so
   they actually match across people + Discover events. Keep additions on-brand and broadly shared
   among college friend groups. */

export const CURATED_INTERESTS: string[] = [
  'Coffee', 'Boba', 'Food', 'Cooking',
  'Gym', 'Running', 'Climbing', 'Hiking', 'Yoga', 'Skating',
  'Basketball', 'Soccer', 'Volleyball', 'Tennis',
  'Gaming', 'Movies', 'Live music', 'Concerts',
  'Study', 'Reading', 'Art', 'Photography', 'Dance', 'Thrifting',
];

/* Maps an interest tag to a Discover event category, so "For You" can boost events that match your
   interests. Tags with no obvious category fall through (no boost). */
export const INTEREST_TO_CATEGORY: Record<string, string> = {
  Coffee: 'Eats', Boba: 'Eats', Food: 'Eats', Cooking: 'Eats',
  Gym: 'Sports', Running: 'Sports', Climbing: 'Sports', Hiking: 'Sports', Yoga: 'Sports',
  Skating: 'Sports', Basketball: 'Sports', Soccer: 'Sports', Volleyball: 'Sports', Tennis: 'Sports',
  Gaming: 'Social', Movies: 'Social', 'Live music': 'Social', Concerts: 'Social',
  Study: 'Study', Reading: 'Study', Art: 'Social', Photography: 'Social', Dance: 'Social', Thrifting: 'Social',
};

/* Profile banner gradients (two-stop). Keys persist on the user doc (UserDoc.banner). */
export const BANNER_GRADIENTS: Record<string, readonly [string, string]> = {
  sunset: ['#F97316', '#A23FC8'],   // brand default (coral → purple)
  rose: ['#ff8a5c', '#e1457e'],     // coral → rose
  violet: ['#8B5CF6', '#5B4BC4'],   // purple
  ocean: ['#378ADD', '#5DCAA5'],    // blue → teal
  peach: ['#ffb27a', '#ff7a9c'],    // peach → pink
};
export const BANNER_KEYS = Object.keys(BANNER_GRADIENTS);
export const bannerGrad = (key?: string): readonly [string, string] =>
  (key && BANNER_GRADIENTS[key]) || BANNER_GRADIENTS.sunset;
