import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BOXING_DAY_ADULT_PRICE, BOXING_DAY_COURSES, BOXING_DAY_STARTERS,
  BOXING_DAY_OTHER_MAINS, BOXING_DAY_CHILDREN, BOXING_DAY_MENU_FAQ_ANSWER
} from '../src/lib/boxing-day-menu.ts';

test('approved five-course pricing and supplements', () => {
  assert.equal(BOXING_DAY_ADULT_PRICE, 49.5);
  assert.equal(BOXING_DAY_COURSES, 5);
  assert.equal(BOXING_DAY_STARTERS.length, 5);
  assert.ok(BOXING_DAY_STARTERS.every(d => d.supplement === undefined));
  assert.ok(BOXING_DAY_STARTERS.some(d => d.name === 'Prawn Star Martini'));
  assert.ok(BOXING_DAY_STARTERS.some(d => d.name === 'Tiger prawns'));
  assert.deepEqual(BOXING_DAY_OTHER_MAINS.filter(d => d.supplement !== undefined).map(d => [d.name,d.supplement]), [
    ['Fillet steak',8], ['Fresh lobster',14]
  ]);
  assert.deepEqual(BOXING_DAY_CHILDREN.flatMap(g => g.dishes.map(d => d.price)), [4,4,7,12.95,12.95,12.95,10.95,10.95,3]);
});

test('page wiring is scoped to Boxing Day and FAQ does not promise a future menu', () => {
  const page = readFileSync(new URL('../src/app/christmas/[occasion]/page.tsx',import.meta.url),'utf8');
  const data = readFileSync(new URL('../src/lib/christmas.ts',import.meta.url),'utf8');
  const boxing = data.slice(data.indexOf("slug: 'boxing-day'"), data.indexOf("slug: 'new-years-eve'"));
  assert.ok(page.includes("{o.slug === 'boxing-day' && <BoxingDayMenu />}"));
  assert.ok(page.includes('View the menu'));
  assert.ok(page.includes('href={BOOK_URL}'));
  assert.ok(boxing.includes('a: BOXING_DAY_MENU_FAQ_ANSWER'));
  assert.ok(!boxing.includes('closer to the date'));
  assert.match(BOXING_DAY_MENU_FAQ_ANSWER, /£49.50/);
});
