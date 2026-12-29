import type { CareerDef } from './types';
import { dollars } from '../core/money';

// English identifiers stay stable in save files. Each piece of display text has a Swedish equivalent.
export const jobText: Record<string, string> = {};
function pair(value: string) {
  const [en, sv] = value.split('|');
  jobText[en] = sv;
  return en;
}
const list = (value: string) => value.split(';').map(pair);
export const newTasks: Record<string, string[]> = {};
export const workplaces: Record<
  string,
  { name: string; props: string[]; color: string; requests: string[] }
> = {};
export const contracts: Record<string, string[]> = {};
export const newJobs: CareerDef[] = [];
const week = [0, 1, 2, 3, 4],
  early = [0, 1, 2, 3],
  market = [1, 2, 3, 4, 5],
  weekend = [2, 3, 4, 5, 6];
function add(
  id: string,
  title: string,
  skills: string,
  wage: number,
  days: number[],
  start: number,
  length: number,
  tasks: string,
  kind: 'regular' | 'active' | 'freelance' | 'teen',
  icon: string,
) {
  const name = pair(title),
    sv = jobText[name],
    partTime = kind === 'teen',
    free = kind === 'freelance';
  const steps = list(tasks);
  newTasks[id] = steps.map((x) => jobText[x] + '|' + x);
  const description = pair(steps.join(' → ') + '|' + steps.map((x) => jobText[x]).join(' → '));
  const [main, second] = skills.split(' ');
  const ranks = partTime
    ? ['Trainee|Under upplärning', 'Regular|Ordinarie', 'Lead|Passansvarig']
    : [
        'Trainee|Under upplärning',
        'Junior|Junior',
        'Associate|Medarbetare',
        'Qualified|Kvalificerad',
        'Experienced|Erfaren',
        'Senior|Senior',
        'Specialist|Specialist',
        'Expert|Expert',
        'Mentor|Mentor',
        'Master|Mästare',
      ];
  const levels = ranks.map((rank, i) => {
    const [enRank, svRank] = rank.split('|');
    const n = i + 1;
    const title = pair(name + ' (' + enRank + ')|' + sv + ' (' + svRank + ')');
    return {
      level: n,
      title,
      hourlyWage: dollars(
        Math.round(wage * (partTime ? [1, 1.3, 1.65][i] : [1, 1.2, 1.5, 1.8, 2.1, 2.5, 3, 3.55, 4.2, 5][i])),
      ),
      days: free ? [] : days,
      start: 60 * start,
      end: 60 * (start + length),
      promotion: {
        days: partTime ? 3 * n : Math.ceil(3 * n + (n * n) / 2),
        performance: 35 + i * 5,
        skills: { ...(i ? { [main]: n } : {}), ...(i > 2 ? { [second]: i - 1 } : {}) },
      },
    };
  });
  newJobs.push({
    id,
    name,
    description,
    skills: [main, second],
    levels,
    icon,
    status: 'ready',
    partTime,
    active: kind === 'active',
    freelance: free,
  });
}
const full = (
  id: string,
  name: string,
  skills: string,
  wage: number,
  start: number,
  tasks: string,
  days = week,
  icon = 'briefcase',
) => add(id, name, skills, wage, days, start, days === early ? 10 : 8, tasks, 'regular', icon);
full(
  'rail',
  'Train driver|Lokförare',
  'logic handiness',
  22,
  6,
  'Inspect train|Kontrollera tåget;Drive route|Kör sträckan;Log arrival|Rapportera ankomst',
  market,
);
full(
  'law',
  'Lawyer|Jurist',
  'research charisma',
  24,
  9,
  'Read case|Läs ärendet;Interview client|Intervjua klienten;Plead case|För talan',
);
full(
  'civil',
  'Civil engineer|Byggingenjör',
  'logic handiness',
  23,
  8,
  'Survey site|Mät tomt;Check loads|Beräkna laster;Approve plan|Godkänn ritning',
);
full(
  'plumbing',
  'Plumber|Rörmokare',
  'handiness logic',
  19,
  7,
  'Locate leak|Hitta läckan;Fit pipe|Montera rör;Test pressure|Provtryck',
  early,
);
full(
  'electric',
  'Electrician|Elektriker',
  'handiness logic',
  21,
  7,
  'Read diagram|Läs elschema;Wire lights|Anslut belysning;Inspect circuit|Kontrollera krets',
);
full(
  'archive',
  'Archivist|Arkivarie',
  'research writing',
  17,
  9,
  'Sort records|Sortera handlingar;Scan files|Skanna akter;Catalogue|Katalogisera',
  week,
  'book',
);
full(
  'aviation',
  'Airline pilot|Pilot',
  'logic fitness',
  27,
  7,
  'Study forecast|Läs prognos;Fly route|Flyg sträckan;Land plane|Landa planet',
  early,
);
full(
  'mail',
  'Postal carrier|Brevbärare',
  'fitness logic',
  16,
  6,
  'Sort letters|Sortera brev;Deliver parcels|Leverera paket;Collect mail|Töm brevlådor',
  market,
);
full(
  'tour',
  'Tour guide|Reseledare',
  'charisma research',
  17,
  10,
  'Plan outing|Planera utflykt;Guide group|Guida gruppen;Answer questions|Besvara frågor',
  weekend,
);
full(
  'forestry',
  'Forester|Skogsvaktare',
  'gardening fitness',
  18,
  7,
  'Mark trees|Märk träd;Inspect trails|Se över leder;Plant saplings|Plantera skogsplantor',
  early,
  'leaf',
);
full(
  'accounting',
  'Accountant|Redovisningsekonom',
  'logic research',
  20,
  8,
  'Post invoices|Bokför fakturor;Reconcile|Stäm av;Close books|Gör bokslut',
  week,
  'money',
);
full(
  'marine',
  'Marine biologist|Marinbiolog',
  'research logic',
  22,
  8,
  'Map reef|Kartlägg rev;Count fish|Räkna fisk;Compare findings|Jämför fynd',
  market,
);
full(
  'radio',
  'Radio host|Radiopratare',
  'charisma music',
  18,
  6,
  'Choose topic|Välj ämne;Host show|Led sändning;Take calls|Ta emot samtal',
  market,
  'sound',
);
full(
  'estate',
  'Estate agent|Fastighetsmäklare',
  'charisma photography',
  20,
  10,
  'Value house|Värdera hus;Host viewing|Håll visning;Close sale|Slutför försäljning',
  market,
  'home',
);
full(
  'weather',
  'Meteorologist|Meteorolog',
  'research logic',
  21,
  7,
  'Read sensors|Läs av mätare;Model clouds|Modellera moln;Issue forecast|Ge prognos',
  week,
  'sun',
);
full(
  'rescue',
  'Firefighter|Brandman',
  'fitness handiness',
  20,
  8,
  'Inspect gear|Se över utrustning;Answer alarm|Ryck ut;Refill tanks|Fyll tankar',
  early,
);
full(
  'museum',
  'Curator|Museiintendent',
  'research painting',
  19,
  9,
  'Choose works|Välj verk;Hang show|Häng utställning;Lead tour|Håll rundvisning',
  weekend,
);
full(
  'hr',
  'Recruiter|Rekryterare',
  'charisma writing',
  19,
  9,
  'Post vacancy|Annonsera tjänst;Read applications|Läs ansökningar;Hire candidate|Anställ kandidat',
);
full(
  'delivery',
  'Lorry driver|Lastbilschaufför',
  'handiness logic',
  18,
  6,
  'Check load|Kontrollera last;Drive delivery|Kör leverans;Unload|Lossa gods',
  early,
);
full(
  'counsellor',
  'School counsellor|Skolkurator',
  'charisma wellness',
  19,
  8,
  'Meet pupil|Träffa elev;Create support plan|Skapa stödplan;Follow up|Följ upp samtal',
  week,
  'heart',
);

const evenings = [0, 2, 4],
  afternoons = [1, 3, 5],
  daysOff = [5, 6];
const teen = (
  id: string,
  name: string,
  skills: string,
  wage: number,
  tasks: string,
  days = evenings,
  start = 17,
) => add(id, name, skills, wage, days, start, days === daysOff ? 4 : 3, tasks, 'teen', 'clock');
teen(
  'babysit',
  'Babysitter|Barnvakt',
  'charisma creativity',
  11,
  'Play games|Lek med barnen;Serve snack|Ordna mellanmål;Read a story|Läs saga',
);
teen(
  'ticket',
  'Cinema usher|Biovärd',
  'charisma logic',
  10,
  'Tear tickets|Riv biljetter;Show seats|Visa platser;Tidy cinema|Städa salong',
  afternoons,
);
teen(
  'paper',
  'Paper carrier|Tidningsbud',
  'fitness logic',
  9,
  'Bundle papers|Bunta tidningar;Ride round|Cykla rundan;Deliver papers|Dela ut tidningar',
  daysOff,
  8,
);
teen(
  'ice',
  'Ice cream server|Glassförsäljare',
  'cooking charisma',
  10,
  'Fill tubs|Fyll på glass;Scoop cones|Kula glass;Take payment|Ta betalt',
  daysOff,
  12,
);
teen(
  'tutor',
  'Tutor|Läxhjälpare',
  'logic charisma',
  13,
  'Read homework|Läs läxan;Explain problem|Förklara problemet;Check answer|Kontrollera svar',
  afternoons,
  16.5,
);
teen(
  'stable',
  'Stable hand|Stallhjälp',
  'fitness handiness',
  11,
  'Muck out|Mocka;Groom pony|Rykta ponny;Fill hay nets|Fyll hönät',
  daysOff,
  9,
);
teen(
  'bowling',
  'Bowling attendant|Bowlingvärd',
  'handiness charisma',
  10,
  'Hand out shoes|Dela ut skor;Reset lanes|Återställ banor;Polish balls|Putsa klot',
);
teen(
  'pizza',
  'Pizza courier|Pizzabud',
  'fitness charisma',
  11,
  'Pack boxes|Packa kartonger;Cycle to customer|Cykla till kund;Hand over pizza|Lämna pizza',
  afternoons,
  18,
);
teen(
  'flowers',
  'Flower shop helper|Blomsterbiträde',
  'gardening creativity',
  10,
  'Trim stems|Snitta stjälkar;Refill vases|Fyll vaser;Wrap bouquets|Slå in buketter',
  afternoons,
);
teen(
  'wash',
  'Car wash attendant|Biltvättare',
  'handiness fitness',
  11,
  'Rinse car|Spola bil;Wash wheels|Tvätta fälgar;Wax bonnet|Vaxa motorhuv',
  daysOff,
  11,
);
teen(
  'library',
  'Library aide|Biblioteksassistent',
  'research writing',
  10,
  'Scan returns|Skanna returer;Shelve books|Ställ upp böcker;Help reader|Hjälp läsare',
  evenings,
  16.5,
);
teen(
  'ref',
  'Youth referee|Ungdomsdomare',
  'fitness charisma',
  13,
  'Check pitch|Granska spelplan;Referee match|Döm match;Record score|Rapportera resultat',
  daysOff,
  13,
);
teen(
  'dishes',
  'Kitchen porter|Diskare',
  'handiness cooking',
  10,
  'Clear trays|Plocka brickor;Load dishwasher|Fyll diskmaskin;Stack plates|Stapla tallrikar',
  afternoons,
  18,
);
teen(
  'mowing',
  'Lawn mower|Gräsklippare',
  'gardening fitness',
  12,
  'Clear lawn|Rensa gräsmatta;Mow grass|Klipp gräs;Trim edges|Kantskär',
  evenings,
);

function active(
  id: string,
  title: string,
  skills: string,
  wage: number,
  start: number,
  site: string,
  color: string,
  props: string,
  tasks: string,
  requests: string,
  days = market,
) {
  add(id, title, skills, wage, days, start, 8, tasks, 'active', 'briefcase');
  workplaces[id] = { name: pair(site), color, props: props.split(' '), requests: list(requests) };
}
// Each request singles out a different workstation. The player chooses the order and level of care.
active(
  'baker',
  'Baker|Bagare',
  'baking creativity',
  17,
  6,
  'Sunrise Bakery|Morgonbrödet',
  '#bd6042',
  'kitchen-island bread-oven counter-shaker service-counter',
  'Knead dough|Knåda deg;Bake loaves|Grädda limpor;Decorate cakes|Dekorera tårtor;Sell pastries|Sälj bakverk',
  'More dough for tomorrow|Mer deg till i morgon;Bread for the school|Bröd till skolan;A wedding cake|En bröllopstårta;A queue at the till|Kö vid kassan',
);
active(
  'vet',
  'Veterinarian|Veterinär',
  'research charisma',
  24,
  9,
  'Paws Clinic|Tassens djurklinik',
  '#31877c',
  'desk-oak changing-table cabinet-display-glass basin-console',
  'Register pets|Skriv in djur;Examine paws|Undersök tassar;Prepare medicine|Förbered medicin;Wash fur|Tvätta päls',
  'New arrivals|Nya patienter;A limping puppy|En halt valp;A prescription refill|Receptförnyelse;A muddy kitten|En lerig kattunge',
  week,
);
active(
  'stylist',
  'Hair stylist|Frisör',
  'creativity charisma',
  18,
  10,
  'Curl Salon|Salong Locken',
  '#ae5478',
  'basin-pedestal-round desk-vanity-mirror dresser-mirror-vanity clothes-rail-steel',
  'Wash hair|Tvätta hår;Cut fringe|Klipp lugg;Colour hair|Färga hår;Style a client|Styla kund',
  'Shampoo and rinse|Schamponering;A shorter fringe|Kortare lugg;Copper highlights|Kopparslingor;Prom styling|Balstyling',
);
active(
  'potter',
  'Potter|Keramiker',
  'creativity painting',
  17,
  9,
  'Clay Studio|Lerverkstan',
  '#ad6741',
  'pottery-wheel craft-table-long bread-oven cabinet-china-hutch',
  'Throw bowls|Dreja skålar;Glaze mugs|Glasera muggar;Fire clay|Bränn keramik;Display pieces|Ställ ut verk',
  'Soup bowls|Soppskålar;Blue mugs|Blå muggar;A full kiln|Full ugn;Opening night|Vernissage',
  weekend,
);
active(
  'tailor',
  'Tailor|Skräddare',
  'creativity handiness',
  18,
  9,
  'Velvet Atelier|Ateljé Sammet',
  '#795298',
  'desk-drafting sewing-treadle-table mirror-cheval clothes-rail-steel',
  'Draw pattern|Rita mönster;Sew garment|Sy plagg;Fit suit|Prova ut kostym;Prepare collection|Förbered kollektion',
  'A new pattern|Nytt snitt;A torn seam|En sprucken söm;A fitting|Kostymprovning;Fashion week|Modevecka',
);
active(
  'joiner',
  'Cabinetmaker|Möbelsnickare',
  'handiness creativity',
  20,
  8,
  'Oak Workshop|Ekens snickeri',
  '#826143',
  'desk-drafting workbench-woodworking table-workbench wardrobe-panelled-oak',
  'Draft plans|Rita måttskiss;Saw timber|Såga virke;Sand table|Slipa bord;Fit doors|Montera luckor',
  'A custom bed|En måttbeställd säng;New floorboards|Nya golvbrädor;A rough surface|Grov bordsyta;A crooked door|En sned lucka',
  week,
);
active(
  'nurseryPlants',
  'Horticulturist|Trädgårdsmästare',
  'gardening creativity',
  17,
  8,
  'Greenhouse|Växthuset',
  '#4c8960',
  'potting-bench garden-herb-planter garden-flowerbed produce-stand',
  'Repot plants|Plantera om;Sow herbs|Så örter;Water beds|Vattna rabatter;Sell seedlings|Sälj plantor',
  'Crowded roots|Trångt i krukorna;Basil for the café|Basilika till kaféet;Dry flowers|Torra blommor;Market day|Torgdag',
  weekend,
);
active(
  'sound',
  'Sound engineer|Ljudtekniker',
  'music programming',
  21,
  11,
  'Echo Studio|Studio Eko',
  '#485688',
  'keyboard-stage-rig drum-kit-display desk-gaming hifi-stack',
  'Test keys|Testa klaviatur;Mic the drums|Micka trummor;Mix tracks|Mixa spår;Check playback|Kontrollera ljud',
  'A faulty key|En trasig tangent;Quiet percussion|Svaga trummor;Final mix|Slutmix;Listening session|Lyssningsprov',
);
active(
  'fitnessCoach',
  'Personal trainer|Personlig tränare',
  'fitness wellness',
  19,
  8,
  'Pulse Gym|Puls gym',
  '#447892',
  'exercise-bike treadmill weight-bench yoga-mat-round',
  'Coach cycling|Led cykelpass;Test endurance|Testa kondition;Spot lifters|Passa vid lyft;Lead stretches|Led stretchning',
  'A spin class|Spinningpass;A marathon runner|Maratonlöpare;First heavy lift|Första tunga lyftet;Recovery day|Återhämtning',
  weekend,
);
active(
  'detective',
  'Detective|Kriminalutredare',
  'logic research',
  23,
  9,
  'Harbour Precinct|Hamnens polisstation',
  '#486685',
  'filing-cabinet-four desk-executive table-card-felt desk-standing',
  'Study evidence|Granska bevis;Interview witness|Förhör vittne;Map clues|Ordna ledtrådar;File report|Skriv rapport',
  'New evidence|Nytt bevis;A witness arrives|Ett vittne anländer;A missing link|En saknad koppling;Report due|Rapport begärd',
  week,
);
active(
  'astronomy',
  'Astronomer|Astronom',
  'research logic',
  23,
  15,
  'Star Hill|Stjärnbackens observatorium',
  '#534984',
  'telescope-brass globe-floor-tripod desk-corner bookcase-glazed-library',
  'Observe stars|Observera stjärnor;Map orbit|Kartlägg bana;Process data|Bearbeta mätdata;Archive results|Arkivera resultat',
  'A passing comet|En passerande komet;An unknown orbit|En okänd bana;Signal detected|Signal upptäckt;Annual records|Årsarkiv',
  week,
);

function gig(id: string, name: string, skills: string, wage: number, tasks: string, briefs: string) {
  add(id, name, skills, wage, [], 0, 0, tasks, 'freelance', 'home');
  contracts[id] = list(briefs);
}
gig(
  'blog',
  'Blogger|Bloggare',
  'writing charisma',
  24,
  'Plan post|Planera inlägg;Write post|Skriv blogginlägg;Publish blog|Publicera blogg',
  'Garden diary|Trädgårdsdagbok;Five budget recipes|Fem budgetrecept;Home makeover series|Artikelserie om renovering',
);
gig(
  'photo',
  'Freelance photographer|Frilansfotograf',
  'photography creativity',
  31,
  'Arrange lighting|Sätt ljus;Take photos|Fotografera;Edit photos|Redigera bilder',
  'Product photo|Produktfoto;Studio portrait|Studioporträtt;Interior catalogue|Inredningskatalog',
);
gig(
  'coder',
  'Freelance programmer|Frilansprogrammerare',
  'programming logic',
  35,
  'Plan features|Planera funktioner;Write code|Skriv kod;Test software|Testa programmet',
  'Booking form|Bokningsformulär;Recipe app|Receptapp;Online store|Webbutik',
);
gig(
  'illustrator',
  'Illustrator|Illustratör',
  'painting creativity',
  28,
  'Sketch ideas|Skissa idéer;Ink lines|Tuscha linjer;Colour artwork|Färglägg',
  'Birthday card|Födelsedagskort;Book cover|Bokomslag;Picture book|Bilderbok',
);
gig(
  'translator',
  'Translator|Översättare',
  'writing research',
  26,
  'Read original|Läs originalet;Translate|Översätt;Proofread|Korrekturläs',
  'Café menu|Kafémeny;Travel brochure|Resebroschyr;Short story|Novell',
);
gig(
  'editor',
  'Video editor|Videoredigerare',
  'creativity programming',
  30,
  'Sort clips|Sortera klipp;Cut video|Klipp video;Render|Exportera film',
  'Short advert|Kort reklamfilm;Music video|Musikvideo;Documentary|Dokumentär',
);
gig(
  'composer',
  'Composer|Kompositör',
  'music creativity',
  29,
  'Outline theme|Skissa tema;Arrange|Arrangera;Record demo|Spela in demo',
  'Radio jingle|Radiovinjett;Dance score|Dansmusik;Film score|Filmmusik',
);
gig(
  'assistant',
  'Virtual assistant|Virtuell assistent',
  'charisma logic',
  22,
  'Review requests|Gå igenom önskemål;Organise calendar|Ordna kalender;Send summary|Skicka sammanfattning',
  'Meeting schedule|Mötesschema;Conference bookings|Konferensbokningar;Event planning|Evenemangsplanering',
);
