/**
 * Boxing Day 2026 menu — Saturday 26 December 2026.
 *
 * Source of truth: the guest menu emailed on 18 November 2026, with one
 * owner-confirmed change: the starter supplements were removed, so every
 * starter is included in the price. Only the fillet steak (+£8) and fresh
 * lobster (+£14) mains carry a supplement.
 *
 * Nothing here is invented: courses without a specified item (appetiser,
 * palate cleanser) carry no description, and no dietary or allergen labels
 * are added beyond the wording on the source menu.
 */

export const BOXING_DAY_MENU_ANCHOR = 'boxing-day-menu';

export const BOXING_DAY_ADULT_PRICE = 49.5;
export const BOXING_DAY_COURSES = 5;

export interface BoxingDayDish {
  name: string;
  description?: string;
  /** label taken verbatim from the source menu, e.g. "vegan" */
  note?: string;
  /** per-person supplement in pounds on top of the menu price */
  supplement?: number;
}

export const BOXING_DAY_STARTERS: BoxingDayDish[] = [
  {
    name: 'Sautéed garlic chestnut mushroom salad',
    note: 'vegan',
    description:
      'Chestnut mushrooms pan-fried in vegan garlic and citrus butter with sliced ciabatta and baby leaves',
  },
  {
    name: 'Prawn Star Martini',
    description:
      'King prawns in homemade Marie Rose sauce with lettuce, paprika cracker and lemon',
  },
  {
    name: 'Tiger prawns',
    description:
      'Headless, butterflied in garlic-citrus butter with sliced ciabatta',
  },
  { name: 'Two lamb best ends', description: 'With bubble and red wine jus' },
  { name: 'Bubble and squeak', description: 'With a poached egg' },
];

export const BOXING_DAY_SELECTION_OF_MEATS: BoxingDayDish = {
  name: 'Selection of meats',
  description: 'With pickles, bubble and gravy',
};

export const BOXING_DAY_ROASTS: string[] = [
  'Roast turkey',
  'Roast sirloin of beef',
  'Roast lamb',
  'Mixed roast',
  'Vegetable Wellington',
];

/** Listed once, exactly as on the source menu. */
export const BOXING_DAY_ROAST_ACCOMPANIMENTS =
  'Roast potatoes, carrots, parsnips, Brussels sprouts, Yorkshire pudding, stuffing, sweet potato mash, cauliflower cheese, pigs in blankets and gravy';

export const BOXING_DAY_OTHER_MAINS: BoxingDayDish[] = [
  {
    name: 'Fillet steak',
    supplement: 8,
    description:
      '5oz 28-day matured steak, mini Guinness and steak pie, grilled portobello mushroom, beef tomato and peppercorn sauce',
  },
  {
    name: 'Fresh lobster',
    supplement: 14,
    description:
      'Whole hot buttered lobster with garlic and herb butter (1¼lb uncooked)',
  },
  {
    name: 'Line-caught salmon fillet',
    description: 'With pak choi, couscous and Asian dressing',
  },
];

export const BOXING_DAY_DESSERTS: BoxingDayDish[] = [
  { name: 'Sticky toffee pudding', description: 'With ice cream, custard or cream' },
  { name: 'Christmas pudding', description: 'With brandy cream' },
];

export const BOXING_DAY_MENU_NOTICE =
  'Menu subject to change. Please tell the team about any allergies before ordering.';

export interface BoxingDayChildDish {
  name: string;
  description?: string;
  /** price in pounds */
  price: number;
}

export interface BoxingDayChildGroup {
  dishes: BoxingDayChildDish[];
  /** shared line for the whole group, as on the source menu */
  servedWith?: string;
}

/** Children's menu is individually priced. Groups follow the source order. */
export const BOXING_DAY_CHILDREN: BoxingDayChildGroup[] = [
  {
    dishes: [
      { name: 'Garlic bread ciabatta', description: 'Add cheese available', price: 4 },
      { name: 'Soup of the day', price: 4 },
      {
        name: 'Fennel, pesto and mozzarella arancini',
        description: 'With balsamic pomodoro and garlic pesto dressing',
        price: 7,
      },
    ],
  },
  {
    dishes: [
      { name: 'Roast chicken', price: 12.95 },
      { name: 'Traditional roast beef', price: 12.95 },
      { name: 'Mediterranean vegetable tart', price: 12.95 },
    ],
    servedWith: 'With carrot, parsnip, broccoli, Yorkshire pudding and gravy',
  },
  {
    dishes: [
      { name: 'Chicken nuggets, chips and peas', price: 10.95 },
      { name: 'Fish fingers, chips and peas', price: 10.95 },
    ],
  },
  {
    dishes: [
      {
        name: 'Two scoops vanilla ice cream',
        description: 'With chocolate or strawberry sauce',
        price: 3,
      },
    ],
  },
];

/** £49.50, £4, £12.95 — whole pounds stay whole, as printed on the menu. */
export function formatMenuPrice(pounds: number): string {
  return Number.isInteger(pounds) ? `£${pounds}` : `£${pounds.toFixed(2)}`;
}

export const BOXING_DAY_MENU_FAQ_ANSWER = `Five courses for ${formatMenuPrice(
  BOXING_DAY_ADULT_PRICE,
)} per person, with a separate, individually priced children\u2019s menu. The full Boxing Day menu is further up this page \u2014 ring us on 01992 572142 if you would like to know more.`;
