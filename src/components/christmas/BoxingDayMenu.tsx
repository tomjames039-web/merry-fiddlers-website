'use client';

import { CalendarCheck, Printer } from 'lucide-react';
import { BOOK_URL } from '@/lib/christmas';
import {
  BOXING_DAY_ADULT_PRICE,
  BOXING_DAY_CHILDREN,
  BOXING_DAY_DESSERTS,
  BOXING_DAY_MENU_ANCHOR,
  BOXING_DAY_MENU_NOTICE,
  BOXING_DAY_OTHER_MAINS,
  BOXING_DAY_ROAST_ACCOMPANIMENTS,
  BOXING_DAY_ROASTS,
  BOXING_DAY_SELECTION_OF_MEATS,
  BOXING_DAY_STARTERS,
  formatMenuPrice,
  type BoxingDayDish,
} from '@/lib/boxing-day-menu';

const CINZEL = { fontFamily: "'Cinzel', serif" } as const;

/**
 * Print rules only exist while this component is mounted, i.e. on
 * /christmas/boxing-day, and only match inside a page that contains the menu.
 */
const PRINT_CSS = `
@media print {
  body:has(#${BOXING_DAY_MENU_ANCHOR}) header,
  body:has(#${BOXING_DAY_MENU_ANCHOR}) footer,
  body:has(#${BOXING_DAY_MENU_ANCHOR}) main > :not(#${BOXING_DAY_MENU_ANCHOR}),
  #${BOXING_DAY_MENU_ANCHOR} .bdm-no-print { display: none !important; }
  #${BOXING_DAY_MENU_ANCHOR} { padding: 0 !important; background: #fff !important; }
  #${BOXING_DAY_MENU_ANCHOR} .bdm-paper { box-shadow: none !important; border-color: #c9a55c !important; break-inside: avoid; }
  #${BOXING_DAY_MENU_ANCHOR} .bdm-course { break-inside: avoid; }
  #${BOXING_DAY_MENU_ANCHOR} .bdm-children { break-before: page; }
}
`;

function BrassDivider() {
  return (
    <div aria-hidden className="flex items-center justify-center gap-3 my-6">
      <span className="h-px w-12 sm:w-16 bg-[#c9a55c]/60" />
      <span className="h-1.5 w-1.5 rotate-45 bg-[#c9a55c]" />
      <span className="h-px w-12 sm:w-16 bg-[#c9a55c]/60" />
    </div>
  );
}

function Sprig() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 64 24"
      className="mx-auto h-6 w-16 text-[#2d4a4a]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    >
      <path d="M4 12h56" />
      <path d="M14 12l-5-6M14 12l-5 6M24 12l-5-7M24 12l-5 7M40 12l5-7M40 12l5 7M50 12l5-6M50 12l5 6" />
      <circle cx="32" cy="12" r="3" fill="#8c2f39" stroke="none" />
    </svg>
  );
}

function CourseHeading({ children }: { children: React.ReactNode }) {
  return (
    <h3
      className="text-[#14302f] text-lg sm:text-xl uppercase tracking-[0.2em]"
      style={CINZEL}
    >
      {children}
    </h3>
  );
}

function Dish({ dish }: { dish: BoxingDayDish }) {
  return (
    <li>
      <p className="text-[#14302f] text-[19px] sm:text-xl font-semibold leading-snug">
        {dish.name}
        {dish.note && (
          <span className="font-normal italic text-[#5c5343]"> ({dish.note})</span>
        )}
        {dish.supplement !== undefined && (
          <span className="ml-2 whitespace-nowrap text-[#8c2f39] font-bold">
            +{formatMenuPrice(dish.supplement)}
          </span>
        )}
      </p>
      {dish.description && (
        <p className="text-[#4a4336] text-[17px] leading-relaxed mt-1 max-w-md mx-auto">
          {dish.description}
        </p>
      )}
    </li>
  );
}

const PAPER =
  'bdm-paper rounded-3xl border border-[#c9a55c]/50 bg-[#fdf9ef] shadow-xl shadow-[#14302f]/10 px-5 py-10 sm:px-10 sm:py-12 text-center';

export default function BoxingDayMenu() {
  return (
    <section
      id={BOXING_DAY_MENU_ANCHOR}
      aria-labelledby="boxing-day-menu-heading"
      className="scroll-mt-24 py-16 lg:py-20 bg-[#14302f]"
    >
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div className="container mx-auto px-4">
        <div className="max-w-5xl mx-auto space-y-8">
          {/* ---------------- Adult menu ---------------- */}
          <article className={PAPER}>
            <Sprig />
            <p className="mt-5 text-[#9c7e3f] uppercase tracking-[0.28em] text-xs font-semibold">
              Saturday 26 December 2026
            </p>
            <h2
              id="boxing-day-menu-heading"
              className="text-3xl sm:text-4xl text-[#14302f] mt-3"
              style={CINZEL}
            >
              Boxing Day Menu
            </h2>
            <p className="mt-4 text-[#14302f] text-xl sm:text-2xl">
              Five courses{' '}
              <strong className="font-bold" style={CINZEL}>
                {formatMenuPrice(BOXING_DAY_ADULT_PRICE)}
              </strong>{' '}
              per person
            </p>
            <BrassDivider />

            <div className="grid lg:grid-cols-2 gap-x-12 text-center">
              <div>
                <section className="bdm-course" aria-label="Appetiser">
                  <CourseHeading>Appetiser</CourseHeading>
                </section>
                <BrassDivider />

                <section className="bdm-course" aria-labelledby="bdm-starters">
                  <h3
                    id="bdm-starters"
                    className="text-[#14302f] text-lg sm:text-xl uppercase tracking-[0.2em]"
                    style={CINZEL}
                  >
                    Starters
                  </h3>
                  <p className="text-[#6b5a2e] text-sm uppercase tracking-[0.16em] mt-2">
                    All starters included
                  </p>
                  <ul className="mt-6 space-y-6">
                    {BOXING_DAY_STARTERS.map((d) => (
                      <Dish key={d.name} dish={d} />
                    ))}
                  </ul>
                </section>
                <BrassDivider />

                <section className="bdm-course" aria-label="Palate cleanser">
                  <CourseHeading>Palate cleanser</CourseHeading>
                </section>
                <div className="lg:hidden">
                  <BrassDivider />
                </div>
              </div>

              <div className="lg:border-l lg:border-[#c9a55c]/35 lg:pl-12">
                <section className="bdm-course" aria-labelledby="bdm-mains">
                  <h3
                    id="bdm-mains"
                    className="text-[#14302f] text-lg sm:text-xl uppercase tracking-[0.2em]"
                    style={CINZEL}
                  >
                    Mains
                  </h3>
                  <ul className="mt-6 space-y-6">
                    <Dish dish={BOXING_DAY_SELECTION_OF_MEATS} />
                    <li>
                      <ul className="space-y-1.5">
                        {BOXING_DAY_ROASTS.map((r) => (
                          <li
                            key={r}
                            className="text-[#14302f] text-[19px] sm:text-xl font-semibold leading-snug"
                          >
                            {r}
                          </li>
                        ))}
                      </ul>
                      <p className="text-[#4a4336] text-[17px] leading-relaxed mt-2 max-w-md mx-auto">
                        {BOXING_DAY_ROAST_ACCOMPANIMENTS}
                      </p>
                    </li>
                    {BOXING_DAY_OTHER_MAINS.map((d) => (
                      <Dish key={d.name} dish={d} />
                    ))}
                  </ul>
                </section>
                <BrassDivider />

                <section className="bdm-course" aria-labelledby="bdm-dessert">
                  <h3
                    id="bdm-dessert"
                    className="text-[#14302f] text-lg sm:text-xl uppercase tracking-[0.2em]"
                    style={CINZEL}
                  >
                    Dessert
                  </h3>
                  <ul className="mt-6 space-y-6">
                    {BOXING_DAY_DESSERTS.map((d) => (
                      <Dish key={d.name} dish={d} />
                    ))}
                  </ul>
                </section>
              </div>
            </div>

            <BrassDivider />
            <p className="text-[#4a4336] text-[17px] italic max-w-xl mx-auto">
              {BOXING_DAY_MENU_NOTICE}
            </p>
          </article>

          {/* ---------------- Children's menu ---------------- */}
          <article
            className={`${PAPER} bdm-children`}
            aria-labelledby="boxing-day-children-heading"
          >
            <h3
              id="boxing-day-children-heading"
              className="text-2xl sm:text-3xl text-[#14302f]"
              style={CINZEL}
            >
              Children&rsquo;s Menu
            </h3>
            <p className="text-[#6b5a2e] text-sm uppercase tracking-[0.16em] mt-3">
              Individually priced
            </p>
            <BrassDivider />

            <div className="grid lg:grid-cols-2 gap-x-12 gap-y-8">
              {BOXING_DAY_CHILDREN.map((group, i) => (
                <div
                  key={group.dishes[0]?.name ?? i}
                  className={`bdm-course ${
                    i > 0 ? 'border-t border-[#c9a55c]/35 pt-8' : ''
                  } ${i === 1 ? 'lg:border-t-0 lg:pt-0' : ''}`}
                >
                  <ul className="space-y-5">
                    {group.dishes.map((d) => (
                      <li key={d.name}>
                        <p className="text-[#14302f] text-[19px] sm:text-xl font-semibold leading-snug">
                          {d.name}{' '}
                          <span className="whitespace-nowrap text-[#8c2f39] font-bold">
                            {formatMenuPrice(d.price)}
                          </span>
                        </p>
                        {d.description && (
                          <p className="text-[#4a4336] text-[17px] leading-relaxed mt-1">
                            {d.description}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                  {group.servedWith && (
                    <p className="text-[#4a4336] text-[17px] leading-relaxed mt-4">
                      {group.servedWith}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <BrassDivider />
            <p className="text-[#4a4336] text-[17px] italic max-w-xl mx-auto">
              {BOXING_DAY_MENU_NOTICE}
            </p>
          </article>

          <div className="bdm-no-print flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href={BOOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-4 bg-[#c9a55c] hover:bg-[#b8944b] text-[#14302f] rounded-lg uppercase tracking-[0.14em] text-[13px] font-bold transition-colors"
              style={CINZEL}
            >
              <CalendarCheck className="w-4 h-4" />
              Book a table
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-4 border-2 border-[#c9a55c]/60 hover:bg-[#c9a55c] hover:text-[#14302f] text-[#e6cd94] rounded-lg uppercase tracking-[0.14em] text-[13px] font-semibold transition-colors"
              style={CINZEL}
            >
              <Printer className="w-4 h-4" />
              Print menu
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
