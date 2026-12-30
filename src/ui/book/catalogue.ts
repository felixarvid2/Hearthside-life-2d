// Both interfaces use the same commands, prices, eligibility checks and forms.
import { t, type Page } from './kit';
import { commissionPage } from './commission';
import { square } from './square';
import { arcPages } from './arc';
import { familyYear, pets } from './year';
import { shifts, shops, bank } from './enterprise';
import { cityPage, council } from './city';
import { quarter } from './quarter';
import { transfer } from './studio/transfer';
import { share } from './studio/share';
import { district } from './studio/district';
import { renovate } from './studio/renovate';
import { outdoors } from './studio/outdoors';
import { plans } from './studio/plans';
import { materials } from './studio/materials';
import { library } from './studio/library';
import { generations } from './generations';
import { history } from './history';
import { heirlooms } from './heirlooms';
import { homes } from './homes';
import { move } from './move';
import { traditions } from './traditions';
import { teens } from './teens';
import { afterSchool } from './clubs';
import { nursery } from './nursery';
import { album } from './album';
import { overview } from './overview';
import { challenge } from './challenge';
import { work } from './work';
import { outings } from './outings';
import { homeLife } from './home';
import { calendar } from './calendar';
import { routines } from './routines';

import { village, viewer } from './village';
import { clubhouse } from './clubhouse';
import { station, legacy } from './station';
import { atelier } from './atelier';
import { coast } from './coast';
import { kinship } from './kinship';
import { weekPage, shopPage, campPage } from './chapters';
export const catalogue: Page[] = [
  overview,
  square,
  weekPage,
  ...arcPages,
  shopPage,
  campPage,
  village,
  viewer,
  cityPage,
  council,
  clubhouse,
  station,
  legacy,
  kinship,
  coast,
  familyYear,
  pets,
  shifts,
  shops,
  bank,
  calendar,
  routines,
  homeLife,
  outings,
  work,
  challenge,
  album,
  nursery,
  afterSchool,
  teens,
  traditions,
  move,
  homes,
  heirlooms,
  history,
  generations,
  atelier,
  library,
  commissionPage,
  materials,
  plans,
  outdoors,
  renovate,
  district,
  share,
  transfer,
  quarter,
];
export const groups = {
  day: () => t('Vardag', 'Daily life'),
  family: () => t('Familj', 'Family'),
  homes: () => t('Hem', 'Homes'),
  studio: () => t('Byggateljé', 'Design studio'),
};
export const workshopPages = [plans, commissionPage, library, materials, outdoors, renovate, share];
