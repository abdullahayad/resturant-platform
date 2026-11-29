// Ready-made phase 3 ("the restaurant") questions. A restaurant picks the
// ones it likes in the partner app; each is filled in from its current
// data when a game starts, so a finished offer or a removed dish is never
// asked. A template that can't be filled right now (no live offer, no
// game facts yet, prices not confirmed lately) is simply skipped.
//
// Arabic is the customer app's Iraqi dialect; English is for English users.

export type Text2 = { en: string; ar: string };

export interface BuiltQuestion {
  templateKey: string;
  text: Text2;
  choices: Text2[];
  correctIndex: number;
}

export type TemplateGroup = 'menu' | 'offers' | 'events' | 'place';

export interface GameDish {
  id: string;
  nameEn: string;
  nameAr: string;
  price: number;
  categoryId: string | null;
}

export interface GameContext {
  dishes: GameDish[];
  categories: { id: string; nameEn: string; nameAr: string }[];
  livePromotions: { titleEn: string; titleAr: string; discountType: 'PERCENTAGE' | 'FIXED_AMOUNT'; discountValue: number; dishIds: string[] }[];
  events: { titleEn: string; titleAr: string; recurringDaysOfWeek: number[] }[];
  chefs: string[];
  hoursToday: { openTime: string; closeTime: string } | null;
  district: { nameEn: string; nameAr: string } | null;
  otherDistricts: { nameEn: string; nameAr: string }[];
  facilities: { nameEn: string; nameAr: string; has: boolean }[];
  facts: {
    floors: number | null;
    tables: number | null;
    yearOpened: number | null;
    chairColour: string | null;
    staffColour: string | null;
    signatureDishId: string | null;
  };
  // Price questions only when the owner confirmed the menu in the last 30
  // days ("Is your info still correct?"), so nobody loses points to an old price.
  priceFresh: boolean;
}

export type Rng = () => number;

// Colours the game facts form offers (chairs, staff uniform).
export const TABLE_GAME_COLOURS: Record<string, Text2> = {
  black: { en: 'Black', ar: 'أسود' },
  white: { en: 'White', ar: 'أبيض' },
  brown: { en: 'Brown', ar: 'جوزي' },
  beige: { en: 'Beige', ar: 'بيج' },
  grey: { en: 'Grey', ar: 'رصاصي' },
  red: { en: 'Red', ar: 'أحمر' },
  orange: { en: 'Orange', ar: 'برتقالي' },
  yellow: { en: 'Yellow', ar: 'أصفر' },
  green: { en: 'Green', ar: 'أخضر' },
  blue: { en: 'Blue', ar: 'أزرق' },
  navy: { en: 'Navy', ar: 'كحلي' },
  purple: { en: 'Purple', ar: 'بنفسجي' },
  pink: { en: 'Pink', ar: 'وردي' },
  gold: { en: 'Gold', ar: 'ذهبي' },
};

const DAYS: Text2[] = [
  { en: 'Sunday', ar: 'الأحد' },
  { en: 'Monday', ar: 'الاثنين' },
  { en: 'Tuesday', ar: 'الثلاثاء' },
  { en: 'Wednesday', ar: 'الأربعاء' },
  { en: 'Thursday', ar: 'الخميس' },
  { en: 'Friday', ar: 'الجمعة' },
  { en: 'Saturday', ar: 'السبت' },
];

// Wrong answers for "which is NOT on the menu" / "which event": common
// dishes and nights, filtered against the restaurant's real ones.
const DECOY_DISHES: Text2[] = [
  { en: 'Sushi platter', ar: 'صحن سوشي' },
  { en: 'Lobster thermidor', ar: 'لوبستر ثيرميدور' },
  { en: 'Fish and chips', ar: 'فش أند تشبس' },
  { en: 'Pad thai', ar: 'باد تاي' },
  { en: 'Tacos', ar: 'تاكوس' },
  { en: 'Ramen', ar: 'رامن' },
  { en: 'Paella', ar: 'باييلا' },
  { en: 'Masgouf', ar: 'مسگوف' },
  { en: 'Pacha', ar: 'پاچة' },
  { en: 'Dolma', ar: 'دولمة' },
];
const DECOY_EVENTS: Text2[] = [
  { en: 'Karaoke night', ar: 'ليلة كاريوكي' },
  { en: 'Quiz night', ar: 'ليلة مسابقات' },
  { en: 'Live oud', ar: 'عزف عود مباشر' },
  { en: 'Football screening', ar: 'عرض مباريات' },
  { en: 'Kids day', ar: 'يوم الأطفال' },
  { en: 'Cooking class', ar: 'درس طبخ' },
];
const DECOY_CHEFS = ['Ahmed', 'Mustafa', 'Hussein', 'Ali', 'Omar', 'Karrar', 'Haider', 'Yousif', 'Zainab', 'Noor'];

export interface TemplateDef {
  key: string;
  group: TemplateGroup;
  // What the restaurant sees in the list.
  label: Text2;
  // Shown when it can't be built: what the restaurant can do about it.
  needs: Text2;
  build: (ctx: GameContext, rng: Rng) => Omit<BuiltQuestion, 'templateKey'> | null;
}

// ---- helpers ---------------------------------------------------------------

function shuffle<T>(items: T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pick<T>(items: T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

// Puts the right answer among the wrong ones in a random place.
function withAnswer(correct: Text2, wrong: Text2[], rng: Rng): { choices: Text2[]; correctIndex: number } {
  const choices = shuffle([correct, ...wrong], rng);
  return { choices, correctIndex: choices.indexOf(correct) };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const dishText = (d: GameDish): Text2 => ({ en: d.nameEn, ar: d.nameAr });
const iqd = (n: number): Text2 => {
  const s = Math.round(n).toLocaleString('en-US');
  return { en: `${s} IQD`, ar: `${s} دينار` };
};
const num = (n: number): Text2 => ({ en: String(n), ar: String(n) });

// Wrong numbers near the right one, all different and above zero.
function nearNumbers(value: number, steps: number[], rng: Rng, count = 3): number[] {
  const out = new Set<number>();
  for (const s of shuffle(steps, rng)) {
    const v = value + s;
    if (v > 0 && v !== value) out.add(v);
    if (out.size === count) break;
  }
  return [...out];
}

function shiftTime(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// "13:30" -> "1:30 PM" / "1:30 م".
function clock(time: string): Text2 {
  const [h, m] = time.split(':').map(Number);
  const h12 = h % 12 || 12;
  const mm = String(m).padStart(2, '0');
  return { en: `${h12}:${mm} ${h < 12 ? 'AM' : 'PM'}`, ar: `${h12}:${mm} ${h < 12 ? 'ص' : 'م'}` };
}

// ---- the templates -----------------------------------------------------------

export const TABLE_GAME_TEMPLATES: TemplateDef[] = [
  // Menu
  {
    key: 'menuPriceCompare',
    group: 'menu',
    label: { en: 'Which costs more: dish A or dish B?', ar: 'شنو أغلى: أكلة لو أكلة؟' },
    needs: { en: 'Two dishes with different prices, and menu confirmed in the last 30 days', ar: 'أكلتين بسعرين مختلفين، وتأكيد المنيو خلال آخر 30 يوم' },
    build: (ctx, rng) => {
      if (!ctx.priceFresh) return null;
      const pool = shuffle(ctx.dishes, rng);
      const a = pool[0];
      const b = pool.find((d) => d.price !== a?.price);
      if (!a || !b) return null;
      const dear = a.price > b.price ? a : b;
      const { choices, correctIndex } = withAnswer(dishText(dear), [dishText(dear === a ? b : a)], rng);
      return {
        text: { en: `Which costs more: ${a.nameEn} or ${b.nameEn}?`, ar: `شنو أغلى: ${a.nameAr} لو ${b.nameAr}؟` },
        choices,
        correctIndex,
      };
    },
  },
  {
    key: 'menuDishPrice',
    group: 'menu',
    label: { en: 'How much is [dish]?', ar: 'بيش [أكلة]؟' },
    needs: { en: 'Dishes with prices, and menu confirmed in the last 30 days', ar: 'أكلات بأسعار، وتأكيد المنيو خلال آخر 30 يوم' },
    build: (ctx, rng) => {
      if (!ctx.priceFresh || !ctx.dishes.length) return null;
      const d = pick(ctx.dishes, rng);
      const step = d.price >= 10000 ? 1000 : 500;
      const wrong = nearNumbers(d.price, [-2 * step, -step, step, 2 * step, 3 * step], rng).map(iqd);
      const { choices, correctIndex } = withAnswer(iqd(d.price), wrong, rng);
      return { text: { en: `How much is ${d.nameEn}?`, ar: `بيش ${d.nameAr}؟` }, choices, correctIndex };
    },
  },
  {
    key: 'menuNotOnMenu',
    group: 'menu',
    label: { en: 'Which of these is NOT on our menu?', ar: 'أي وحدة من هاي الأكلات مو بالمنيو؟' },
    needs: { en: 'At least 3 dishes on the menu', ar: '3 أكلات على الأقل بالمنيو' },
    build: (ctx, rng) => {
      if (ctx.dishes.length < 3) return null;
      const real = shuffle(ctx.dishes, rng).slice(0, 3).map(dishText);
      const decoys = DECOY_DISHES.filter((x) => !ctx.dishes.some((d) => same(d.nameEn, x.en) || same(d.nameAr, x.ar)));
      if (!decoys.length) return null;
      const { choices, correctIndex } = withAnswer(pick(decoys, rng), real, rng);
      return { text: { en: 'Which of these is NOT on our menu?', ar: 'أي وحدة من هاي الأكلات مو بالمنيو؟' }, choices, correctIndex };
    },
  },
  {
    key: 'menuCategoryOf',
    group: 'menu',
    label: { en: 'Which section of the menu is [dish] in?', ar: 'بأي قسم من المنيو تلگى [أكلة]؟' },
    needs: { en: 'Dishes placed in menu sections', ar: 'أكلات مرتبة بأقسام المنيو' },
    build: (ctx, rng) => {
      const withCat = ctx.dishes.filter((d) => d.categoryId);
      if (!withCat.length || ctx.categories.length < 3) return null;
      const d = pick(withCat, rng);
      const cat = ctx.categories.find((c) => c.id === d.categoryId);
      if (!cat) return null;
      const others = shuffle(ctx.categories.filter((c) => c.id !== cat.id), rng).slice(0, 3);
      const { choices, correctIndex } = withAnswer(
        { en: cat.nameEn, ar: cat.nameAr },
        others.map((c) => ({ en: c.nameEn, ar: c.nameAr })),
        rng,
      );
      return { text: { en: `Which section of the menu is ${d.nameEn} in?`, ar: `بأي قسم من المنيو تلگى ${d.nameAr}؟` }, choices, correctIndex };
    },
  },
  {
    key: 'menuCheapestIn',
    group: 'menu',
    label: { en: "What's the cheapest dish in [section]?", ar: 'شنو أرخص أكلة بقسم [القسم]؟' },
    needs: { en: 'A section with 2+ dishes at different prices, and menu confirmed in the last 30 days', ar: 'قسم بيه أكلتين أو أكثر بأسعار مختلفة، وتأكيد المنيو خلال آخر 30 يوم' },
    build: (ctx, rng) => {
      if (!ctx.priceFresh) return null;
      const sections = ctx.categories
        .map((c) => ({ c, dishes: ctx.dishes.filter((d) => d.categoryId === c.id) }))
        .filter((s) => s.dishes.length >= 2);
      if (!sections.length) return null;
      const s = pick(sections, rng);
      const options = shuffle(s.dishes, rng).slice(0, 4);
      const min = Math.min(...options.map((d) => d.price));
      const cheapest = options.filter((d) => d.price === min);
      if (cheapest.length !== 1) return null; // a tie has no single answer
      const { choices, correctIndex } = withAnswer(
        dishText(cheapest[0]),
        options.filter((d) => d !== cheapest[0]).map(dishText),
        rng,
      );
      return {
        text: { en: `What's the cheapest of these in ${s.c.nameEn}?`, ar: `شنو أرخص وحدة من هاي بقسم ${s.c.nameAr}؟` },
        choices,
        correctIndex,
      };
    },
  },
  {
    key: 'menuSectionCount',
    group: 'menu',
    label: { en: 'How many dishes are in [section]?', ar: 'كم أكلة بقسم [القسم]؟' },
    needs: { en: 'Dishes placed in menu sections', ar: 'أكلات مرتبة بأقسام المنيو' },
    build: (ctx, rng) => {
      const sections = ctx.categories
        .map((c) => ({ c, n: ctx.dishes.filter((d) => d.categoryId === c.id).length }))
        .filter((s) => s.n > 0);
      if (!sections.length) return null;
      const s = pick(sections, rng);
      const { choices, correctIndex } = withAnswer(num(s.n), nearNumbers(s.n, [-2, -1, 1, 2, 3], rng).map(num), rng);
      return { text: { en: `How many dishes are in ${s.c.nameEn}?`, ar: `كم أكلة بقسم ${s.c.nameAr}؟` }, choices, correctIndex };
    },
  },

  // Offers (only while the offer is running)
  {
    key: 'offerWhichDish',
    group: 'offers',
    label: { en: 'Which of these dishes has an offer right now?', ar: 'أي أكلة عليها عرض هسه؟' },
    needs: { en: 'A running offer on specific dishes', ar: 'عرض شغّال على أكلات معيّنة' },
    build: (ctx, rng) => {
      const onOffer = new Set(ctx.livePromotions.flatMap((p) => p.dishIds));
      const yes = ctx.dishes.filter((d) => onOffer.has(d.id));
      const no = ctx.dishes.filter((d) => !onOffer.has(d.id));
      if (!yes.length || no.length < 1) return null;
      const { choices, correctIndex } = withAnswer(dishText(pick(yes, rng)), shuffle(no, rng).slice(0, 3).map(dishText), rng);
      return { text: { en: 'Which of these dishes has an offer right now?', ar: 'أي أكلة من هاي عليها عرض هسه؟' }, choices, correctIndex };
    },
  },
  {
    key: 'offerDiscount',
    group: 'offers',
    label: { en: 'How much off is "[offer]" right now?', ar: 'كم الخصم بعرض "[العرض]" هسه؟' },
    needs: { en: 'A running offer', ar: 'عرض شغّال' },
    build: (ctx, rng) => {
      if (!ctx.livePromotions.length) return null;
      const p = pick(ctx.livePromotions, rng);
      const pct = p.discountType === 'PERCENTAGE';
      const fmt = (v: number): Text2 => (pct ? { en: `${v}%`, ar: `${v}%` } : iqd(v));
      const steps = pct ? [-10, -5, 5, 10, 15] : [-2000, -1000, 1000, 2000, 3000];
      const wrong = nearNumbers(p.discountValue, steps, rng).filter((v) => !pct || v <= 100).map(fmt);
      if (!wrong.length) return null;
      const { choices, correctIndex } = withAnswer(fmt(p.discountValue), wrong, rng);
      return {
        text: { en: `How much off is "${p.titleEn}" right now?`, ar: `كم الخصم بعرض "${p.titleAr}" هسه؟` },
        choices,
        correctIndex,
      };
    },
  },

  // Events
  {
    key: 'eventWhich',
    group: 'events',
    label: { en: 'Which of these events happens here?', ar: 'أي فعالية من هاي تصير عدنا؟' },
    needs: { en: 'An active event (Chef Table & Events)', ar: 'فعالية فعّالة (طاولة الشيف والفعاليات)' },
    build: (ctx, rng) => {
      if (!ctx.events.length) return null;
      const e = pick(ctx.events, rng);
      const decoys = DECOY_EVENTS.filter((x) => !ctx.events.some((ev) => same(ev.titleEn, x.en) || same(ev.titleAr, x.ar)));
      const { choices, correctIndex } = withAnswer({ en: e.titleEn, ar: e.titleAr }, shuffle(decoys, rng).slice(0, 3), rng);
      return { text: { en: 'Which of these events happens here?', ar: 'أي فعالية من هاي تصير عدنا؟' }, choices, correctIndex };
    },
  },
  {
    key: 'eventWhichDay',
    group: 'events',
    label: { en: 'Which day is [event]?', ar: 'بأي يوم [الفعالية]؟' },
    needs: { en: 'A weekly event on one day', ar: 'فعالية أسبوعية بيوم واحد' },
    build: (ctx, rng) => {
      const weekly = ctx.events.filter((e) => e.recurringDaysOfWeek.length === 1);
      if (!weekly.length) return null;
      const e = pick(weekly, rng);
      const day = e.recurringDaysOfWeek[0];
      const wrong = shuffle(DAYS.filter((_, i) => i !== day), rng).slice(0, 3);
      const { choices, correctIndex } = withAnswer(DAYS[day], wrong, rng);
      return { text: { en: `Which day is ${e.titleEn}?`, ar: `بأي يوم ${e.titleAr}؟` }, choices, correctIndex };
    },
  },

  // The place
  {
    key: 'placeFloors',
    group: 'place',
    label: { en: 'How many floors does the restaurant have?', ar: 'كم طابق بالمطعم؟' },
    needs: { en: 'Number of floors (game facts)', ar: 'عدد الطوابق (معلومات اللعبة)' },
    build: (ctx, rng) => {
      const n = ctx.facts.floors;
      if (!n) return null;
      const { choices, correctIndex } = withAnswer(num(n), nearNumbers(n, [-1, 1, 2, 3], rng).map(num), rng);
      return { text: { en: 'How many floors does the restaurant have?', ar: 'كم طابق بالمطعم؟' }, choices, correctIndex };
    },
  },
  {
    key: 'placeTables',
    group: 'place',
    label: { en: 'How many tables are there in the restaurant?', ar: 'كم طاولة بالمطعم؟' },
    needs: { en: 'Number of tables (game facts)', ar: 'عدد الطاولات (معلومات اللعبة)' },
    build: (ctx, rng) => {
      const n = ctx.facts.tables;
      if (!n) return null;
      const step = n >= 20 ? 5 : 2;
      const { choices, correctIndex } = withAnswer(num(n), nearNumbers(n, [-2 * step, -step, step, 2 * step], rng).map(num), rng);
      return { text: { en: 'How many tables are there in the restaurant?', ar: 'كم طاولة بالمطعم؟' }, choices, correctIndex };
    },
  },
  {
    key: 'placeYearOpened',
    group: 'place',
    label: { en: 'Which year did the restaurant open?', ar: 'بأي سنة فتح المطعم؟' },
    needs: { en: 'Year opened (game facts)', ar: 'سنة الافتتاح (معلومات اللعبة)' },
    build: (ctx, rng) => {
      const y = ctx.facts.yearOpened;
      if (!y) return null;
      const { choices, correctIndex } = withAnswer(num(y), nearNumbers(y, [-3, -2, -1, 1, 2], rng).map(num), rng);
      return { text: { en: 'Which year did the restaurant open?', ar: 'بأي سنة فتح المطعم؟' }, choices, correctIndex };
    },
  },
  {
    key: 'placeChairColour',
    group: 'place',
    label: { en: "Without looking: what colour are the chairs?", ar: 'بدون ما تباوع: شنو لون الكراسي؟' },
    needs: { en: 'Chair colour (game facts)', ar: 'لون الكراسي (معلومات اللعبة)' },
    build: (ctx, rng) => colourQuestion(ctx.facts.chairColour, rng, { en: 'Without looking: what colour are the chairs?', ar: 'بدون ما تباوع: شنو لون الكراسي؟' }),
  },
  {
    key: 'placeStaffColour',
    group: 'place',
    label: { en: 'What colour is the staff uniform?', ar: 'شنو لون لبس الموظفين؟' },
    needs: { en: 'Staff uniform colour (game facts)', ar: 'لون لبس الموظفين (معلومات اللعبة)' },
    build: (ctx, rng) => colourQuestion(ctx.facts.staffColour, rng, { en: 'What colour is the staff uniform?', ar: 'شنو لون لبس الموظفين؟' }),
  },
  {
    key: 'placeSignatureDish',
    group: 'place',
    label: { en: "What's the restaurant's signature dish?", ar: 'شنو الطبق المميز مال المطعم؟' },
    needs: { en: 'Signature dish (game facts) and 3+ dishes', ar: 'الطبق المميز (معلومات اللعبة) و3 أكلات أو أكثر' },
    build: (ctx, rng) => {
      const sig = ctx.dishes.find((d) => d.id === ctx.facts.signatureDishId);
      const others = ctx.dishes.filter((d) => d.id !== sig?.id);
      if (!sig || others.length < 2) return null;
      const { choices, correctIndex } = withAnswer(dishText(sig), shuffle(others, rng).slice(0, 3).map(dishText), rng);
      return { text: { en: "What's the restaurant's signature dish?", ar: 'شنو الطبق المميز مال المطعم؟' }, choices, correctIndex };
    },
  },
  {
    key: 'placeChefName',
    group: 'place',
    label: { en: "What's our chef's name?", ar: 'شنو اسم الشيف مالنا؟' },
    needs: { en: 'A chef in Chef Management', ar: 'شيف بإدارة الطهاة' },
    build: (ctx, rng) => {
      if (!ctx.chefs.length) return null;
      const chef = pick(ctx.chefs, rng);
      const wrong = shuffle(DECOY_CHEFS.filter((n) => !ctx.chefs.some((c) => c.toLowerCase().includes(n.toLowerCase()))), rng)
        .slice(0, 3)
        .map((n) => ({ en: n, ar: n }));
      const { choices, correctIndex } = withAnswer({ en: chef, ar: chef }, wrong, rng);
      return { text: { en: "What's our chef's name?", ar: 'شنو اسم الشيف مالنا؟' }, choices, correctIndex };
    },
  },
  {
    key: 'placeOpensToday',
    group: 'place',
    label: { en: 'What time does the restaurant open today?', ar: 'شوكت يفتح المطعم اليوم؟' },
    needs: { en: "Today's opening hours", ar: 'أوقات الدوام لليوم' },
    build: (ctx, rng) => timeQuestion(ctx.hoursToday?.openTime, rng, { en: 'What time does the restaurant open today?', ar: 'شوكت يفتح المطعم اليوم؟' }),
  },
  {
    key: 'placeClosesToday',
    group: 'place',
    label: { en: 'What time does the restaurant close today?', ar: 'شوكت يسد المطعم اليوم؟' },
    needs: { en: "Today's opening hours", ar: 'أوقات الدوام لليوم' },
    build: (ctx, rng) => timeQuestion(ctx.hoursToday?.closeTime, rng, { en: 'What time does the restaurant close today?', ar: 'شوكت يسد المطعم اليوم؟' }),
  },
  {
    key: 'placeDistrict',
    group: 'place',
    label: { en: 'Which area is the restaurant in?', ar: 'بأي منطقة المطعم؟' },
    needs: { en: 'The area in Profile & Info', ar: 'المنطقة بالملف والمعلومات' },
    build: (ctx, rng) => {
      if (!ctx.district || ctx.otherDistricts.length < 1) return null;
      const { choices, correctIndex } = withAnswer(
        { en: ctx.district.nameEn, ar: ctx.district.nameAr },
        shuffle(ctx.otherDistricts, rng).slice(0, 3).map((d) => ({ en: d.nameEn, ar: d.nameAr })),
        rng,
      );
      return { text: { en: 'Which area is the restaurant in?', ar: 'بأي منطقة المطعم؟' }, choices, correctIndex };
    },
  },
  {
    key: 'placeHasFacility',
    group: 'place',
    label: { en: 'True or false: the restaurant has [facility]', ar: 'صح لو خطأ: المطعم بيه [خدمة]' },
    needs: { en: 'Facilities in Profile & Info', ar: 'الخدمات بالملف والمعلومات' },
    build: (ctx, rng) => {
      if (!ctx.facilities.length || !ctx.facilities.some((f) => f.has)) return null;
      const f = pick(ctx.facilities, rng);
      const truth: Text2 = { en: 'True', ar: 'صح' };
      const lie: Text2 = { en: 'False', ar: 'خطأ' };
      return {
        text: { en: `True or false: the restaurant has ${f.nameEn}`, ar: `صح لو خطأ: المطعم بيه ${f.nameAr}` },
        choices: [truth, lie],
        correctIndex: f.has ? 0 : 1,
      };
    },
  },
];

function colourQuestion(key: string | null, rng: Rng, text: Text2) {
  const right = key ? TABLE_GAME_COLOURS[key] : undefined;
  if (!right) return null;
  const wrong = shuffle(Object.entries(TABLE_GAME_COLOURS).filter(([k]) => k !== key), rng)
    .slice(0, 3)
    .map(([, v]) => v);
  return { text, ...withAnswer(right, wrong, rng) };
}

function timeQuestion(time: string | undefined, rng: Rng, text: Text2) {
  if (!time) return null;
  const wrong = shuffle([-120, -60, -30, 30, 60, 120], rng)
    .slice(0, 3)
    .map((m) => clock(shiftTime(time, m)));
  return { text, ...withAnswer(clock(time), wrong, rng) };
}

export const TEMPLATE_KEYS = new Set(TABLE_GAME_TEMPLATES.map((t) => t.key));

export function buildTemplate(key: string, ctx: GameContext, rng: Rng = Math.random): BuiltQuestion | null {
  const def = TABLE_GAME_TEMPLATES.find((t) => t.key === key);
  const q = def?.build(ctx, rng);
  return q ? { templateKey: key, ...q } : null;
}

// Automatic menu questions that fill a game when the restaurant chose fewer
// than 10 (the user's rule: no minimum, the game tops up the rest).
export const FILL_TEMPLATE_KEYS = ['menuNotOnMenu', 'menuCategoryOf', 'menuSectionCount', 'menuPriceCompare', 'menuDishPrice', 'menuCheapestIn'];
export const QUESTIONS_PER_PHASE = 10;
