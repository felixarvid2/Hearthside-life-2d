import {post} from '../sim/city/post';
import {refinish,type Refinish} from '../building/facings';
import {changeSteps,type StepEdit} from '../building/steps';
import {coverRoom,type CoverRoom} from '../building/coverRoom';
import {arrangeRoom,type ArrangeRoom} from '../building/roomTransform';
import {freeBuild,type FreeBuild} from '../building/freeBuild';
import {readChapters,chapterAction,chapterEvent} from './chapters'
import type {Chapters,Choice} from './chapter'
import { play, villageAction, villageTick, readVillage, type Village, type VillageAction } from './village';
import { cityTick, cityAction, cityFrom, type City, type CityAction } from './city';
import { tradeTick, tradeAction, tradesFrom, type Trade, type TradeAction } from './enterprise';
import {taxi,taxiTick,readTaxis,type Taxi,type TaxiAction} from './taxi'
import {invite,coupleTick,type CoupleAction} from './couple'
import { yearEvent, yearAction, yearsFrom, type Year, type YearAction } from './year';
import { type SettleCommand, settle } from './studio/neighbourhoodFile';
import {
  type Gathering,
  type Letter,
  type QuarterCommand,
  quarterCommand,
  quarterEvent,
  validGathering,
  validLetter,
} from './quarter';
import { type CollectionCommand, mergeLibrary } from './studio/transfer';
import { type District, type DistrictCommand, validDistrict, districtCommand } from './studio/district';
import {
  type Renovation,
  type RenovationAction,
  renovationValid,
  renovation,
  renovationEvent,
} from './studio/renovation';
import { type SavedScheme, type PaletteAction, palettes, schemeValid } from './studio/palettes';
import { type StudioAction, library } from './studio/library';
import { type Design, validBlueprint, maxDesigns } from './studio/model';
import { ref } from './shared';
import { type LegacyCommand, type FamilyVisit, familyVisit, legacyPrize } from './generations';
import { type Kin, historyEvent, kinValid, remember } from './history';
import { type Heirloom, type HeirCommand, validHeirloom, heirCommand } from './heirlooms';
import { type Recap, recapEvent, recapValid } from './homes';
import {
  type Address,
  type MoveCommand,
  validAddress,
  addressEvent,
  recordAddress,
  moveCommand,
} from './moving';
import {
  type Tradition,
  type HolidayCommand,
  holidayEvent,
  holidayCommand,
  validHoliday,
} from './traditions';
import { type Account, type BudgetCommand, budgetCommand, budgetEvent, validAccount } from './budget';
import { type Club, type ClubCommand, clubCommand, clubValid } from './clubs';
import {
  type Watch,
  type First,
  type NurseryCommand,
  validWatch,
  validFirst,
  nurseryCommand,
  nurseryEvent,
  nurseryTick,
} from './nursery';
import { type Photo, type AlbumCommand, albumCommand, photoValid, PHOTO_LIMIT } from './album';
import { type SeasonRecord, seasonValid, seasonEvent } from './seasons';
import {
  type Challenge,
  type ChallengeCommand,
  challengeCommand,
  challengeEvent,
  challengeValid,
} from './challenge';
import { type WorkWeek, type WorkCommand, workEvent, workCommand, validWork } from './careers';
import {
  type Outing,
  type OutingCommand,
  outingCommand,
  outingTick,
  outingValid,
  outingEvent,
} from './outings';
import {
  type Chore,
  type Dinner,
  type HomeCommand,
  homeTick,
  homeEvent,
  homeCommand,
  choreValid,
  dinnerValid,
} from './home';
import type { WorldState } from '../core/types';
import type { GameEvent } from '../core/events';
import type { Result } from '../game/api';
import type { ContentDB } from '../content/types';
import { natural, fail, type LifeContext } from './shared';
import { routineCommand, routineTick, routineValid, type Routine, type RoutineCommand } from './routines';

import {familyAction,familyFrom,familyTick,type Family,type FamilyAction} from './kinship'
import {discover,readEvening,eveningAction,eveningTick,type Evening,type EventAction} from './evening'
import {coastFrom,coastAction,coastTick,type Coast,type CoastAction} from './coast'
import {readArc,cleanPairs,type Arc,type ArcAction} from './arc'
import {arcAction,arcEvent} from './arcLife'
import {type Square,type Command as SquareCommand,restore} from './square/model'
import {commission,type DesignOrder} from './square/design'
import {runSquare} from './square'
import {squareEvent} from './square/events'
import {type Place,settleFamily} from './square/studio'
export interface Journal {
  square:Square;
  arc:Arc;
  chapters:Chapters;
  village:Village;
  evening:Evening;
  coast:Coast;
  taxis:Record<string,Taxi>;
  family:Family;
  city: City;
  trades: Record<string, Trade>;
  years: Record<string, Year>;
  pinnedDistrict?: string;
  letters: Letter[];
  gatherings: Gathering[];

  districts: District[];
  renovations: Renovation[];
  palettes: SavedScheme[];
  receivedLegacy: boolean;
  designs: Design[];
  visits: FamilyVisit[];
  kin: Kin[];
  heirlooms: Heirloom[];
  recaps: Recap[];
  addresses: Address[];
  traditions: Tradition[];
  accounts: Account[];
  clubs: Club[];
  care: Watch[];
  firsts: First[];
  album: Photo[];
  seasons: SeasonRecord[];
  challenges: Challenge[];
  work: WorkWeek[];
  outings: Outing[];
  chores: Chore[];
  dinners: Dinner[];
  routines: Routine[];
}
import {detail,type FinishAction} from './atelier'
import {landscape,type Landscape} from '../building/landscape'
import {executeDesign,type RoofEdit,type Fold,type RoomUse,type WallShape,type Adjust} from '../building/curves'
export type LifeCommand =
  | import('../sim/city/post').PostAction
  | import('../sim/city/directions').StreetMove | Refinish | CoverRoom | ArrangeRoom | StepEdit | FreeBuild | WallShape | Adjust | RoomUse | RoofEdit | Fold | Landscape
  | DesignOrder | SquareCommand | Place
  | ArcAction
  | Choice
  | VillageAction
  | EventAction
  | FinishAction
  | CoastAction
  | FamilyAction
  | CityAction
  | import('../sim/workday').WorkAction
  | TradeAction
  | TaxiAction
  | CoupleAction
  | YearAction
  | SettleCommand
  | QuarterCommand
  | CollectionCommand
  | DistrictCommand
  | RenovationAction
  | PaletteAction
  | StudioAction
  | LegacyCommand
  | HeirCommand
  | MoveCommand
  | HolidayCommand
  | BudgetCommand
  | ClubCommand
  | NurseryCommand
  | AlbumCommand
  | ChallengeCommand
  | WorkCommand
  | OutingCommand
  | HomeCommand
  | RoutineCommand;

export function entries<T>(v: T[] | undefined, validate: (item: T) => boolean, max = 200): T[] {
  return Array.isArray(v)
    ? v.slice(0, max).filter((x) => {
        try {
          return !!x && validate(x);
        } catch {
          return false;
        }
      })
    : [];
}
/** Optional, version-tolerant extension of the save. No scheduled jobs are inferred for an older world. */
export function prepareJournal(s: WorldState, db: ContentDB) {
  const raw: Partial<Journal> = s.journal ?? {};
  s.journal = {
    square:restore(s,raw.square),
    arc:readArc(s,raw.arc),
    chapters:readChapters(s,raw.chapters),
    village:readVillage(s,raw.village),
    evening:readEvening(s,raw.evening),
    coast:coastFrom(s,raw.coast),
    taxis:readTaxis(s,raw.taxis),
    family:familyFrom(s,raw.family),
    city: cityFrom(s, raw.city),
    trades: tradesFrom(s, raw.trades),
    years: yearsFrom(s, raw.years),
    pinnedDistrict: ref(raw.pinnedDistrict) ? raw.pinnedDistrict : undefined,
    letters: entries(raw.letters, validLetter, 160),
    gatherings: entries(raw.gatherings, validGathering, 120),

    districts: entries(raw.districts, (x) => validDistrict(s, x), 4),
    renovations: entries(raw.renovations, (x) => renovationValid(s, db, x), 120),
    palettes: entries(raw.palettes, (x) => ref(x.id) && schemeValid(x), 36),
    receivedLegacy: raw.receivedLegacy === true || s.processed['money:legacyPrize'] !== undefined,
    designs: entries(raw.designs, (d) => ref(d.id) && validBlueprint(db, d), maxDesigns),
    visits: entries(
      raw.visits,
      (x) => typeof x.personId === 'string' && typeof x.lotId === 'string' && Number.isFinite(x.at),
      100,
    ),
    kin: entries(raw.kin, kinValid, 1000),
    heirlooms: entries(raw.heirlooms, (x) => validHeirloom(x) && !!db.objects[x.defId]),
    recaps: entries(raw.recaps, (x) => recapValid(x) && !!s.households[x.householdId]),
    addresses: entries(raw.addresses, validAddress, 1000),
    traditions: entries(
      raw.traditions,
      (x) => validHoliday(x) && !!db.recipes[x.recipe] && !!s.households[x.householdId],
    ),
    accounts: entries(raw.accounts, (x) => validAccount(x) && !!s.people[x.personId]),
    clubs: entries(raw.clubs, (x) => clubValid(x) && !!s.people[x.personId]),
    care: entries(raw.care, (x) => validWatch(x) && !!s.people[x.childId] && !!s.people[x.personId]),
    firsts: entries(raw.firsts, validFirst, 400),
    album: entries(raw.album, photoValid, PHOTO_LIMIT),
    seasons: entries(raw.seasons, seasonValid, 80),
    challenges: entries(raw.challenges, (x) => challengeValid(x) && !!s.households[x.householdId]),
    work: entries(raw.work, (w) => validWork(w) && !!db.careers[w.job] && !!s.people[w.personId]),
    outings: entries(
      raw.outings,
      (x) => outingValid(x) && !!s.lots[x.lotId] && !!s.households[x.householdId],
    ),
    chores: entries(raw.chores, (x) => choreValid(x) && !!s.people[x.personId]),
    dinners: entries(raw.dinners, (x) => dinnerValid(x) && !!db.recipes[x.recipeId]),
    routines: entries(
      raw.routines,
      (r) =>
        routineValid(r) && (r.last === -1 || natural(r.last)) && natural(r.queued) && !!s.people[r.personId],
    ),
  };
  cleanPairs(s);
  if (!s.journal.districts.some((d) => d.id === s.journal!.pinnedDistrict)) delete s.journal.pinnedDistrict;
  for (const p of Object.values(s.people)) {
    recordAddress(s, p, true);
    remember(s, p);
  }
}
export function manage(c: LifeContext, a: LifeCommand): Result {
  switch (a.kind) {
    case 'steps':return changeSteps(c,a)
    case 'post':return post(c,a)
    case 'streetMove':return c.sim.direct(a)
    case 'facing':return refinish(c,a)
    case 'coverRoom':return coverRoom(c,a)
    case 'arrangeRoom':return arrangeRoom(c,a)
    case 'freeBuild':return freeBuild(c,a)
    case 'landscape':return landscape(c,a)
    case 'roofEdit':case 'fold':case 'curve':case 'roomUse':case 'adjust':return executeDesign(c,a);
    case 'commission':return commission(c,a)
    case 'square':return runSquare(c,a)
    case 'settleFamily':return settleFamily(c,a)
    case 'arc':return arcAction(c,a);
    case 'chapter':return chapterAction(c,a);
    case 'village':return villageAction(c,a);
    case 'evening':{
      const result=eveningAction(c,a)
      if(result.ok&&a.action==='gift')play(c.s,a.personId,39)
      if(result.ok&&a.action==='craft')play(c.s,a.personId,34+(c.s.journal!.evening.legacy.projects[a.personId]?.step||1),0,45)
      return result
    }
    case 'detail':return detail(c,a);
    case 'coast': {
      const result = coastAction(c, a);
      if (result.ok && a.action === 'reserve') play(c.s, a.personId, 82, 0);
      if (result.ok && a.action === 'pier') play(c.s, a.personId, 83, 1);
      return result;
    }
    case 'kinship':return familyAction(c,a);
    case 'city':
      return cityAction(c, a);
    case 'workday':
      return c.sim.workday(a);
    case 'trade': {
      const result = tradeAction(c, a);
      if (result.ok) {
        const gestures: Partial<Record<TradeAction['action'], [number, number]>> = {
          open: [75, 0], hours: [75, 1], make: [76, 0], prepare: [76, 3], price: [78, 3],
          order: [78, 1], serve: [78, 2], service: [78, 0], close: [79, 3], hand: [9, 0],
          tend: [79, 0], supervise: [79, 1], station: [75, 2],
        };
        const pose = gestures[a.action];
        if (pose) {
          const shop=c.s.journal!.trades[c.s.activeHouseholdId]?.shops[a.index||0]
          if((a.action==='serve'||a.action==='service')&&shop?.type===3)play(c.s,a.personId,5,0,20)
          else play(c.s, a.personId, ...pose);
        }
      }
      return result;
    }
    case 'taxi':return taxi(c,a)
    case 'cosy':return invite(c,a)
    case 'year':
      return yearAction(c, a);
    case 'settle':
      return settle(c, a);
    case 'pinDistrict':
    case 'letter':
    case 'removeLetter':
    case 'reunion':
    case 'postcard':
      return quarterCommand(c, a);
    case 'mergeLibrary':
      return mergeLibrary(c, a);
    case 'district':
    case 'develop':
    case 'swapPlots':
    case 'clearPlot':
      return districtCommand(c, a);
    case 'scheduleBuild':
    case 'saveForBuild':
    case 'nextStage':
    case 'buildRate':
    case 'cancelBuild':
      return renovation(c, a);
    case 'paintRoom':
    case 'savePalette':
    case 'removePalette':
      return palettes(c, a);
    case 'shelve':
    case 'discardDesign':
    case 'construct':
      return library(c, a);
    case 'legacyPrize':
      return legacyPrize(c, a);

    case 'heirloom':
    case 'bequeath':
      return heirCommand(c, a);

    case 'moveOut':
      return moveCommand(c, a);
    case 'tradition':
    case 'removeTradition':
      return holidayCommand(c, a);
    case 'budget':
    case 'withdraw':
      return budgetCommand(c, a);
    case 'joinClub':
    case 'leaveClub':
    case 'invitePeer':
      return clubCommand(c, a);
    case 'carePlan':
    case 'giveCare':
    case 'removeCare':
    case 'celebrateFirst':
      return nurseryCommand(c, a);
    case 'photo':
    case 'caption':
    case 'pinPhoto':
    case 'deletePhoto':
      return albumCommand(c, a);

    case 'challenge':
      return challengeCommand(c);
    case 'workGoal':
    case 'workReward':
      return workCommand(c, a);
    case 'outing':
    case 'cancelOuting':
    case 'returnOuting':
      return outingCommand(c, a);
    case 'assignChore':
    case 'cancelChore':
    case 'startChore':
    case 'dinner':
      return homeCommand(c, a);
    case 'routine':
    case 'routineNow':
    case 'removeRoutine':
      return routineCommand(c, a);
    default:
      return fail('Unknown choice.');
  }
}
export function observe(c: LifeContext, e: GameEvent) {
  if (e.type === 'tick') {
    cityTick(c);
    tradeTick(c);
  }
  if(e.type==='action.finished'&&e.result==='done'){
    const scene=({changeOutfit:27,editOutfits:28,doHomework:19,washDishes:34,unwrapGift:48,runTrain:38,bakeryStep:5,playBilliards:59} as Record<string,number>)[e.interactionId]
    if(scene!==undefined)play(c.s,e.personId,scene)
    const hobby=({playBilliards:'pool',runTrain:'rail',bakeryStep:'bread'} as Record<string,string>)[e.interactionId]
    if(hobby)discover(c.s,e.personId,hobby)
  }
  if(e.type==='school'&&e.what==='returned')play(c.s,e.personId,15)
  if(e.type==='person.changed'&&(e.what==='outfit'||e.what==='appearance')&&c.s.people[e.personId]?.location.kind==='lot'&&!c.s.people[e.personId].queue.length) play(c.s,e.personId,27,0,15)
  if(e.type==='career'&&e.what==='returned')play(c.s,e.personId,53)
  if(e.type==='household.moved')for(const [i,id] of (c.s.households[e.householdId]?.memberIds||[]).entries())play(c.s,id,9,i%4,24)
  if(e.type==='travel'&&e.what==='arrived')for(const id of e.personIds) play(c.s,id,c.s.journal?.coast.lots.includes(e.lotId)?84:22)
  if(e.type==='social'&&/apolog|greet|introduc|meet/i.test(e.socialId)){
    const scene=/apolog/i.test(e.socialId)?89:88
    play(c.s,e.actorId,scene,0)
    play(c.s,e.targetId,scene,e.accepted?1:3)
  }
  if(e.type==='care.given'&&e.interactionId==='careBed')play(c.s,e.childId,14)
  yearEvent(c, e);
  quarterEvent(c, e);

  renovationEvent(c, e);

  if (e.type === 'travel' && e.what === 'arrived') familyVisit(c, e.personIds, e.lotId);
  historyEvent(c, e);

  recapEvent(c, e);
  addressEvent(c, e);
  holidayEvent(c, e);
  budgetEvent(c, e);

  nurseryEvent(c, e);

  seasonEvent(c, e);
  challengeEvent(c, e);
  workEvent(c, e);
  outingEvent(c, e);
  homeEvent(c, e);
  chapterEvent(c,e);
  arcEvent(c,e);
  squareEvent(c,e);
  if (e.type === 'tick' && Number.isInteger(e.minutes)) {
    taxiTick(c);
    coupleTick(c);
    eveningTick(c);
    villageTick(c);
    coastTick(c);
    familyTick(c);
    routineTick(c);

    nurseryTick(c);

    outingTick(c);
    homeTick(c);
  }
}
