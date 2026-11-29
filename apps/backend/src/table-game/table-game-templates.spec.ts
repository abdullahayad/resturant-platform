import { TABLE_GAME_TEMPLATES, buildTemplate, type GameContext } from './table-game-templates';

const rng = () => 0.42;

const full: GameContext = {
  dishes: [
    { id: 'd1', nameEn: 'Kebab', nameAr: 'كباب', price: 8000, categoryId: 'grill' },
    { id: 'd2', nameEn: 'Tikka', nameAr: 'تكة', price: 9000, categoryId: 'grill' },
    { id: 'd3', nameEn: 'Lentil soup', nameAr: 'شوربة عدس', price: 3000, categoryId: 'soup' },
    { id: 'd4', nameEn: 'Tea', nameAr: 'چاي', price: 1000, categoryId: 'drinks' },
  ],
  categories: [
    { id: 'grill', nameEn: 'Grills', nameAr: 'مشاوي' },
    { id: 'soup', nameEn: 'Soups', nameAr: 'شوربات' },
    { id: 'drinks', nameEn: 'Drinks', nameAr: 'مشروبات' },
    { id: 'dessert', nameEn: 'Desserts', nameAr: 'حلويات' },
  ],
  livePromotions: [{ titleEn: 'Grill Friday', titleAr: 'جمعة المشاوي', discountType: 'PERCENTAGE', discountValue: 20, dishIds: ['d1'] }],
  events: [{ titleEn: 'Live oud', titleAr: 'عزف عود مباشر', recurringDaysOfWeek: [4] }],
  chefs: ['Chef Salam'],
  hoursToday: { openTime: '12:00', closeTime: '23:30' },
  district: { nameEn: 'Mansour', nameAr: 'المنصور' },
  otherDistricts: [
    { nameEn: 'Karrada', nameAr: 'الكرادة' },
    { nameEn: 'Adhamiya', nameAr: 'الأعظمية' },
    { nameEn: 'Zayouna', nameAr: 'زيونة' },
  ],
  facilities: [
    { nameEn: 'Wi-Fi', nameAr: 'واي فاي', has: true },
    { nameEn: 'Parking', nameAr: 'موقف سيارات', has: false },
  ],
  facts: { floors: 2, tables: 18, yearOpened: 2015, chairColour: 'brown', staffColour: 'black', signatureDishId: 'd1' },
  priceFresh: true,
};

const empty: GameContext = {
  dishes: [],
  categories: [],
  livePromotions: [],
  events: [],
  chefs: [],
  hoursToday: null,
  district: null,
  otherDistricts: [],
  facilities: [],
  facts: { floors: null, tables: null, yearOpened: null, chairColour: null, staffColour: null, signatureDishId: null },
  priceFresh: false,
};

describe('table game templates', () => {
  it('builds every template from a complete restaurant, with one right answer among different choices', () => {
    for (const t of TABLE_GAME_TEMPLATES) {
      const q = buildTemplate(t.key, full, rng);
      expect(q).not.toBeNull();
      expect(q!.choices.length).toBeGreaterThanOrEqual(2);
      expect(q!.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q!.correctIndex).toBeLessThan(q!.choices.length);
      expect(new Set(q!.choices.map((c) => c.en)).size).toBe(q!.choices.length);
      expect(q!.text.ar.length).toBeGreaterThan(0);
    }
  });

  it('skips every template when the data is missing', () => {
    for (const t of TABLE_GAME_TEMPLATES) expect(buildTemplate(t.key, empty, rng)).toBeNull();
  });

  it('asks no price questions when the menu was not confirmed lately', () => {
    const stale = { ...full, priceFresh: false };
    for (const key of ['menuPriceCompare', 'menuDishPrice', 'menuCheapestIn']) expect(buildTemplate(key, stale, rng)).toBeNull();
  });

  it('marks the right answers', () => {
    const price = buildTemplate('menuDishPrice', full, rng)!;
    const dish = full.dishes.find((d) => price.text.en.includes(d.nameEn))!;
    expect(price.choices[price.correctIndex].en).toBe(`${dish.price.toLocaleString('en-US')} IQD`);

    const offer = buildTemplate('offerWhichDish', full, rng)!;
    expect(offer.choices[offer.correctIndex].en).toBe('Kebab');

    const discount = buildTemplate('offerDiscount', full, rng)!;
    expect(discount.choices[discount.correctIndex].en).toBe('20%');

    const day = buildTemplate('eventWhichDay', full, rng)!;
    expect(day.choices[day.correctIndex].en).toBe('Thursday');

    const opens = buildTemplate('placeOpensToday', full, rng)!;
    expect(opens.choices[opens.correctIndex].en).toBe('12:00 PM');

    const notOnMenu = buildTemplate('menuNotOnMenu', full, rng)!;
    expect(full.dishes.some((d) => d.nameEn === notOnMenu.choices[notOnMenu.correctIndex].en)).toBe(false);
  });

  it('asks no offer questions when no offer is running', () => {
    const noOffer = { ...full, livePromotions: [] };
    expect(buildTemplate('offerWhichDish', noOffer, rng)).toBeNull();
    expect(buildTemplate('offerDiscount', noOffer, rng)).toBeNull();
  });
});
