import { newTasks, workplaces } from '../content/jobs';
import { skillLevelFor } from '../sim/skills';
import type { WorldState, Person } from '../core/types';
import { member, active, fail, ok, natural, ref, type LifeContext } from './shared';
import { transact } from '../core/state';
import { log } from './year';
export const assignments: Record<string, string[]> = {
  ...newTasks,
  school: [
    'Lektion|Lesson',
    'Rast med klassen|Class recess',
    'Skollunch|School lunch',
    'Grupparbete|Group project',
  ],
  culinary: [
    'Planera meny|Plan menu',
    'Förbered råvaror|Prep ingredients',
    'Laga varmrätt|Cook main',
    'Servera|Serve',
  ],
  medicine: [
    'Rond|Rounds',
    'Undersök patient|Examine patient',
    'Gå igenom prov|Review tests',
    'Journalför|Update chart',
  ],
  education: [
    'Förbered|Prepare',
    'Håll lektion|Teach class',
    'Rätta prov|Grade tests',
    'Utvecklingssamtal|Parent meeting',
  ],
  journalism: ['Intervju|Interview', 'Faktakoll|Fact check', 'Publicera|Publish'],
  software: ['Planera|Plan', 'Programmera|Code', 'Testa|Test'],
  music: ['Stäm instrument|Tune', 'Repetera|Rehearse', 'Spela live|Perform'],
  business: ['Budget|Budget', 'Förhandling|Negotiate', 'Avtal|Sign deal'],
  landscaping: ['Rita rabatt|Design beds', 'Plantera|Plant', 'Vattna|Water'],
  visualArts: ['Skissa|Sketch', 'Måla|Paint', 'Ställ ut|Exhibit'],
  science: ['Hypotes|Hypothesis', 'Observation|Observe', 'Rapport|Report'],
  athletics: ['Värm upp|Warm up', 'Träna|Train', 'Tävla|Compete'],
  design: ['Kundmöte|Brief', 'Modell|Model', 'Presentera|Present'],
  hospitality: ['Incheckning|Check in', 'Rumsservice|Room service', 'Utcheckning|Check out'],
  cafeHelper: ['Mal kaffe|Grind beans', 'Brygg|Brew', 'Servera|Serve'],
  shelfStocker: ['Ta emot|Receive goods', 'Sortera|Sort', 'Fyll hyllan|Restock'],
  lifeguard: ['Kontrollera pool|Inspect pool', 'Bevaka|Watch', 'Öva räddning|Rescue drill'],
  dogWalker: ['Hämta hund|Collect dog', 'Promenera|Walk', 'Lämna hem|Return dog'],
};
type Course = { track: number; credits: number; last: number; aid: boolean; housing: boolean };
type Shift = { key: string; step: number; last: number; rapport: number };
export interface Shop {
  name: string;
  owner: string;
  type: number;
  product: number;
  price: number;
  quality: number;
  stock: number;
  staff: number;
  evening: boolean;
  stars: number;
  ad: number;
  last: number;
  net: number;
  sales: number;
  order: number;
  history: string[];
}
export interface Trade {
  shops: Shop[];
  courses: Record<string, Course>;
  shifts: Record<string, Shift>;
  produce: number;
  keep: boolean;
  bank: number;
  loan: number;
  properties: string[];
  day: number;
}
export type TradeAction = {
  kind: 'trade';
  action:
    | 'task'
    | 'college'
    | 'housing'
    | 'open'
    | 'menu'
    | 'make'
    | 'price'
    | 'advertise'
    | 'hire'
    | 'hours'
    | 'order'
    | 'serve'
    | 'hand'
    | 'keep'
    | 'deposit'
    | 'withdraw'
    | 'borrow'
    | 'repay'
    | 'property';
  personId: string;
  index?: number;
  choice?: number;
  value?: string;
};
const blank = (day: number): Trade => ({
  day,
  shops: [],
  courses: {},
  shifts: {},
  produce: 0,
  keep: false,
  bank: 0,
  loan: 0,
  properties: [],
});
export const trade = (s: WorldState) =>
  (s.journal!.trades[s.activeHouseholdId] ??= blank(Math.floor(s.clock.minutes / 1440)));
export function tradesFrom(s: WorldState, data?: Record<string, Trade>) {
  const out: Record<string, Trade> = {};
  for (const id of Object.keys(s.households)) {
    const a = data?.[id];
    if (!a || !ref(id) || ![a.day, a.bank, a.loan, a.produce].every(natural)) continue;
    const b = (out[id] = blank(a.day));
    b.bank = a.bank;
    b.loan = a.loan;
    b.produce = a.produce;
    b.keep = a.keep === true;
    if (Array.isArray(a.properties))
      b.properties = [...new Set(a.properties.filter((k) => ref(k) && !!s.lots[k]))];
    for (const [k, v] of Object.entries(a.courses || {}))
      if (ref(k) && v && [v.track, v.credits, v.last].every(natural)) b.courses[k] = v;
    for (const [k, v] of Object.entries(a.shifts || {}))
      if (ref(k) && v && typeof v.key === 'string' && [v.step, v.last, v.rapport].every(natural))
        b.shifts[k] = v;
    if (Array.isArray(a.shops))
      b.shops = a.shops
        .filter(
          (x) =>
            x &&
            ref(x.owner) &&
            typeof x.name === 'string' &&
            x.name.length <= 30 &&
            [
              x.type,
              x.product,
              x.price,
              x.quality,
              x.stock,
              x.staff,
              x.ad,
              x.last,
              x.sales,
              x.order,
              x.stars,
            ].every(natural) &&
            x.type <= 2 &&
            x.product <= 3 &&
            x.price <= 120 &&
            x.staff <= 3 &&
            Number.isSafeInteger(x.net) &&
            Array.isArray(x.history) &&
            x.history.every((v) => typeof v === 'string'),
        )
        .slice(0, 8);
  }
  return out;
}
export function shift(p: Person) {
  const l = p.location;
  if (l.kind !== 'offlot') return;
  const job = l.place === 'school' ? 'school' : l.place === 'work' ? p.career?.careerId : null;
  if (job && !workplaces[job] && assignments[job]) return { key: job + ':' + l.since, job, steps: assignments[job] };
}
export function tradeTick(c: LifeContext) {
  const { s } = c,
    id = s.activeHouseholdId,
    t = s.journal?.trades[id],
    day = Math.floor(s.clock.minutes / 1440);
  if (!t || t.day >= day) return;
  t.day = day;
  const pay = (n: number, name: string) =>
    transact(s, c.events, id, n * 100, 'family', name, { allowDebt: true });
  const interest = Math.min(t.loan, Math.ceil(t.loan * 0.005)),
    part = Math.min(25, t.loan);
  if (t.loan) {
    pay(-interest - part, 'Mortgage');
    t.loan -= part;
  }
  if (day % 7 === 0) t.bank += Math.floor(t.bank * 0.01);
  if (t.properties.length) pay(45 * t.properties.length, 'Rent');
  for (const shop of t.shops) {
    if (!shop.staff) continue;
    const n = Math.min(
      Math.max(0, shop.stock - shop.order),
      shop.staff + (shop.ad > day ? 2 : 0) + (shop.stars > 3 ? 1 : 0),
    );
    const sold = shop.price <= 35 + shop.quality * 12 ? n : 0;
    shop.stock -= sold;
    shop.sales += sold;
    const revenue = sold * shop.price - shop.staff * 22;
    pay(revenue, shop.name + ' · sales / wages');
    shop.net += revenue;
    shop.history.unshift('☀ ' + day + ' · ' + sold + ' × ' + shop.price + ' − ' + shop.staff * 22);
    shop.history.length = Math.min(7, shop.history.length);
  }
}
export function tradeAction(c: LifeContext, a: TradeAction) {
  const { s } = c,
    p = member(s, a.personId),
    now = s.clock.minutes,
    t = trade(s),
    home = active(s),
    day = Math.floor(now / 1440),
    i = a.choice ?? 0,
    j = a.index ?? 0,
    v = a.value?.trim() || '';
  if (!p || !natural(i) || !natural(j)) return fail('Choose a person.');
  const pay = (n: number, title: string) => transact(s, c.events, home.id, n * 100, 'family', title).ok;
  const low = fail('Not enough funds.');
  if (a.action === 'task') {
    const job = shift(p);
    if (!job) return fail('Wait for work or school.');
    let track = t.shifts[p.id];
    if (!track || track.key !== job.key)
      track = t.shifts[p.id] = { key: job.key, step: 0, last: 0, rapport: track?.rapport || 0 };
    if (track.last > now || track.step >= job.steps.length) return fail('Next task is not ready.');
    const gain = i === 0 ? 4 : i === 1 ? 2 : 3;
    track.step++;
    track.last = now + 20;
    track.rapport += i === 1 ? 2 : 1;
    if (job.job === 'school' && p.school) {
      p.school.performance = Math.min(100, p.school.performance + gain);
      if (track.step === 3) p.needs.hunger = Math.min(100, p.needs.hunger + 40);
      if (track.step === 2) p.needs.fun = Math.min(100, p.needs.fun + 25);
    } else if (p.career)
      p.career.performance = Math.min(
        100,
        p.career.performance + gain + (t.courses[p.id]?.credits >= 6 ? 1 : 0),
      );
    if (i === 1) p.needs.social = Math.min(100, p.needs.social + 12);
    if (track.step === job.steps.length) pay(10 + Math.min(25, track.rapport), 'Team bonus');
    return ok;
  }
  if (['baby', 'child', 'toddler'].includes(p.lifeStage)) return fail('Choose a teen or adult.');
  const course = t.courses[p.id];
  switch (a.action) {
    case 'college': {
      if (i > 2 || course?.credits >= 6 || course?.last > now)
        return fail('One class per day until graduation.');
      const study = course || { track: i, credits: 0, last: 0, aid: false, housing: false };
      if (!study.aid && v === 'aid') {
        study.aid = true;
        pay(180, 'Study grant');
      }
      if (!pay(study.housing ? -12 : -25, 'Tuition')) return low;
      study.credits++;
      study.last = now + 1440;
      t.courses[p.id] = study;
      const skill = ['logic', 'charisma', 'painting'][study.track];
      if (c.db.skills[skill]) {
        const progress = (p.skills[skill] ??= { level: 1, xp: 0 });
        progress.xp += 25;
        progress.level = skillLevelFor(c.db.skills[skill], progress.xp);
      }
      if (study.credits === 6) log(s, p, p.firstName + ' tog examen', p.firstName + ' graduated');
      return ok;
    }
    case 'housing':
      if (!course || course.housing || !pay(-45, 'Student room')) return low;
      course.housing = true;
      return ok;
    case 'keep':
      t.keep = !t.keep;
      return ok;
    case 'deposit':
      if (!pay(-100, 'Savings')) return low;
      t.bank += 100;
      return ok;
    case 'withdraw':
      if (t.bank < 100) return low;
      t.bank -= 100;
      pay(100, 'Savings');
      return ok;
    case 'borrow':
      if (t.loan > 4000) return fail('Credit limit.');
      t.loan += 1000;
      pay(1000, 'Mortgage');
      return ok;
    case 'repay':
      if (t.loan < 1 || !pay(-Math.min(t.loan, 100), 'Amortization')) return low;
      t.loan = Math.max(0, t.loan - 100);
      return ok;
    case 'property':
      if (
        !ref(v) ||
        !s.lots[v] ||
        s.lots[v].kind !== 'residential' ||
        v === home.homeLotId ||
        Object.values(s.journal!.trades).some((x) => x.properties.includes(v)) ||
        !pay(-3000, 'Rental investment')
      )
        return fail('Choose another residential lot or save 3000.');
      t.properties.push(v);
      return ok;
    case 'open':
      if (!v || v.length > 30 || i > 2 || t.shops.length >= 8 || !pay(-200, 'Start business'))
        return fail('Choose a name and save 200. Maximum eight businesses.');
      t.shops.push({
        owner: p.id,
        name: v,
        type: i,
        price: 35,
        product: i ? 1 : 0,
        quality: 1,
        stock: 0,
        staff: 0,
        evening: false,
        stars: 3,
        ad: 0,
        last: 0,
        net: -200,
        sales: 0,
        order: 0,
        history: [],
      });
      log(s, p, v + ' öppnade', v + ' opened');
      return ok;
  }
  const x = t.shops[j];
  if (!x || (!home.memberIds.includes(x.owner) && a.action !== 'hand')) return fail('Choose your business.');
  const expense = (n: number) => {
    if (!pay(-n, x.name)) return false;
    x.net -= n;
    return true;
  };
  switch (a.action) {
    case 'menu':
      if (x.stock || x.order || i > 3 || (x.type && i > 1)) return fail('Sell current stock first.');
      x.product = i;
      break;
    case 'make': {
      const use = t.produce > 0 && x.product < 2;
      if (x.stock > 96 || !expense(use ? 6 : 18 + x.product * 5)) return fail('Check stock or funds.');
      if (use) t.produce--;
      const skillId = ['gardening', x.type === 2 ? 'cooking' : 'baking', 'painting', 'handiness'][x.product];
      const maker = (p.skills[skillId] ??= { level: 1, xp: 0 });
      maker.xp += 10;
      maker.level = skillLevelFor(c.db.skills[skillId], maker.xp);
      const skill = maker.level;
      x.quality = Math.min(5, 1 + Math.floor(skill / 2) + (use ? 1 : 0) + Math.floor(x.sales / 15));
      x.stock += 3;
      break;
    }
    case 'price':
      if (i < 5 || i > 120) return fail('Price range 5–120.');
      x.price = i;
      break;
    case 'hire':
      if (i > 3) return fail('Maximum three employees.');
      x.staff = i;
      break;
    case 'hours':
      x.evening = !x.evening;
      break;
    case 'advertise':
      if (!expense(30)) return low;
      x.ad = day + 4;
      break;
    case 'order': {
      if (x.last > now || x.order) return fail('Finish the current order or wait for a customer.');
      const hour = Math.floor(now / 60) % 24;
      if (x.evening ? hour < 16 || hour >= 23 : hour < 7 || hour >= 16)
        return fail('Closed. Check opening hours.');
      const price = 35 + x.quality * 12 + (x.ad > day ? 15 : 0) + x.stars * 2;
      if (x.price > price) {
        x.stars = Math.max(1, x.stars - 1);
        x.history.unshift('★ · ' + x.price + ' > ' + price);
        x.history = x.history.slice(0, 7);
        x.last = now + 30;
        return ok;
      }
      x.order = 1 + Math.min(2, Math.floor(x.sales / 5));
      break;
    }
    case 'serve':
      if (!x.order || x.stock < x.order) return fail('Prepare stock and take an order first.');
      x.stock -= x.order;
      x.sales += x.order;
      x.net += x.order * x.price;
      pay(x.order * x.price, x.name);
      x.stars = Math.min(5, x.stars + 1);
      x.history.unshift('★'.repeat(x.stars) + ' · ' + x.order + ' × ' + x.price);
      x.history = x.history.slice(0, 7);
      x.last = now + (x.ad > day ? 30 : 90);
      x.order = 0;
      break;
    case 'hand': {
      const heir = member(s, v);
      if (!heir || heir.id === x.owner || !['youngAdult', 'adult', 'elder', 'teen'].includes(heir.lifeStage))
        return fail('Select a new owner aged teen or older.');
      x.owner = heir.id;
      log(s, heir, heir.firstName + ' tog över ' + x.name, heir.firstName + ' took over ' + x.name);
      break;
    }
    default:
      return fail('Unknown task.');
  }
  return ok;
}
