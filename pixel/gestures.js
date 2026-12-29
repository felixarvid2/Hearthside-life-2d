// One row per situation. Movement, optional prop, optional body accent.
// Variants are selected by simulation state. A pose is never a gameplay event.
const score = `
wave:point pull:bag peek:hide turn:look
pull:chair tuck:leg push:chair:tilt twist:chair
sit:chair hold:chair climb:chair spring:step
chin:talk peer:side kick:legs swivel:feet
rise:chair push:chair:step brace:rise half:look

offer:bag take:bag reach:bag:tip slide:bag
turn:cup blow:cup warm:cup steady:cup
lower:gift take:gift:back shake:gift catch:gift
pass:basket lift:glass grab:bread relay:basket
pinch:key pocket:key raise:key return:key

track:rattle arc:rattle kick:arms search:lean
pull:cloth peek:surprise hide:peek fingers:peek
crawl:ball roll:ball rest:chin spin:floor
brace:stand beckon:kneel balance:steps catch:child
drag:blanket rock:child rub:eye reach:bear

sling:bag spread:page slump:bag gather:books
grind:pencil aim:lamp stack:block snatch:pencil
write:book point:book:lean count:fingers scrub:book
turn:book trace:page ear:phones slap:head
close:book five:high raise:page spin:step

draw:curtain tip:look feet:toes ear:door
sway:hand switch:hand fiddle:sleeve flinch:back
open:hug rise:arms lift:arms hide:leg
nod:chin salute:hand jump:wave side:wave
sit:turn pat:seat pace:pocket drop:arms

sort:hanger compare:shirt hide:coat tug:hook
draw:door drape:coat thread:sleeve search:sock
zip:coat dust:coat hood:coat free:scarf
spin:hair fix:cap pose:hip tug:shirt
tie:shoe lend:hand stomp:boots hop:shoe

stack:plate collect:cup carry:plate steady:plate
scrape:plate roll:sleeve blow:foam recoil:water
grind:glass rinse:plate inspect:glass catch:plate
twist:plate sort:plate stretch:plate hang:cloth
drain:water wring:cloth snap:glove sweep:mop

trace:ruler place:wheel spread:track press:block
pinch:wheel flick:wheel peer:engine pluck:bolt
brush:engine tilt:lamp dot:brush dab:cloth
lower:engine wave:flag follow:engine stop:engine
fold:gift press:bow write:card wind:bow

whisper:hand point:hide cover:mouth dust:cloth
hang:garland stretch:garland frame:eyes duck:garland
crouch:hide pull:arm giggle:hide creep:steps
peek:door hush:hand pop:peek cross:arms
open:door jump:both gasp:face swoon:back

carry:cake slide:flower grab:cake raise:cake
light:cake peer:light wish:eyes shield:light
blow:cake drum:table puff:cake beckon:cake
unwrap:gift clasp:heart tug:paper inspect:engine
count:camera duck:group ears:head pose:wave

draw:blind offer:news steam:cup close:blind
run:bag open:gate snap:mail return:card
fold:basket slide:seat unfurl:awning toss:crumb
walk:bags jump:hug lean:bike rest:bag
pace:coat wave:moon fade:window switch:bike

chin:chess lend:chess arc:knight hush:chess
point:cup lift:jug pour:cup search:seat
trace:books spread:book slide:book slump:book
tip:water lend:arm sway:coat shiver:arms
scrub:cue beckon:cue raise:score turn:cue

shade:sun tilt:shade drift:shine lie:dog
palm:rain point:cloud drift:cloud close:shade
open:umbrella tuck:umbrella drip:water fade:prints
dust:snow catch:snow fall:snow fade:snowprints
shake:umbrella lift:child shrink:puddle wipe:chair

peck:bird track:cat fall:seed fly:flock
buzz:bee follow:butterfly bend:flower lift:bug
dive:duck trail:ducks spread:reed leap:fish
climb:squirrel sit:dog spring:branch bounce:cone
sniff:hedgehog wait:feet orbit:moth arch:cat

tug:bag back:wave sway:tag hold:hand
stretch:arms five:low swing:gate tie:coat
hop:stone trace:chalk slide:stone balance:arms
bounce:ball kick:ball stretch:net dive:ball
time:watch walk:wave lift:helmet ride:wave

roll:sign read:sign lift:blind knock:box
slice:box tilt:cart slide:box inspect:box
place:engine follow:glass tow:engine back:point
wave:till switch:basket print:receipt flip:tag
count:coin salute:cap turn:chair read:clock

mount:bike point:bike spin:pinwheel push:bike
drag:case peer:scope float:boat sniff:dog
offer:ticket push:pram fold:ramp pant:bag
lean:rail point:boat trail:wake grab:cap
lower:case take:case pull:rope spin:dog

knock:flower open:hand place:flower slip:card
twist:tool sort:tool hang:tool palm:hand
grab:crate count:crate turn:sign twist:crate
point:badge five:badge pocket:photo turn:away
read:letter open:arms fold:letter halt:hand

pin:plan write:plan stamp:vote spread:arms
hammer:post stretch:rope pull:weed step:bucket
twist:box push:cart pour:soil sit:bench
pour:can tie:flower sprout:leaf fix:sign
pull:carrot pour:apple fill:crate frame:camera

fold:table roll:cart hoist:flag carry:table
slice:bread sniff:bread open:sign place:basket
pull:lever stamp:ticket lower:gate fold:boat
lift:pot pull:table glow:lantern offer:plate
wind:banner gather:glove pin:photo tilt:stars
`
  .trim()
  .split(/\n+/)
  .map((row) => row.split(' ').map((entry) => entry.split(':')));
export const recipes = score;
export const ages = ['baby', 'toddler', 'child', 'teen', 'youngAdult', 'adult', 'elder'];
export const pairs = {
  parcel: 7,
  dishes: 33,
  study: 18,
  help: 87,
  reconcile: 89,
  passCup: 6,
  peek: 11,
  wrap: 39,
  bread: 8,
};

export function clip(scene, index, time, still = false) {
  const [verb, prop, accent] = score[scene][index];
  const u = still ? 0.36 : time % 1,
    a = Math.PI * 2 * u,
    beat = Math.sin(a),
    s = Math.sin(u * Math.PI),
    k = 1 - Math.cos(a),
    e = Math.sin(2 * a);
  // Shoulder-local coordinates, positive x faces the other actor.
  let x = 9,
    y = -10,
    l = -8,
    h = -11,
    head = 0,
    tilt = 0,
    down = 0,
    foot = 0,
    turn = 0;
  const both = (w, v, c = 2) => {
    x = c + w;
    l = c - w;
    h = y = v;
  };
  const reach = (v = -15) => {
    x = 10 + 6 * s;
    y = v - 2 * beat;
    l = -6 + 6 * s;
    h = v + 2;
    tilt = 0.12 * s;
  };
  switch (verb) {
    case 'wave':
      x = 11 + 4 * e;
      y = -16 - 14 * s;
      head = -beat;
      break;
    case 'point':
      x = 10 + 7 * s;
      y = -15 - 6 * s;
      l = -5;
      h = -12;
      tilt = 0.08 * s;
      break;
    case 'peek':
      l = 1;
      h = -22;
      x = 12;
      y = -18;
      head = 3 * beat;
      tilt = 0.19 * beat;
      break;
    case 'turn':
      both(5, -13 + beat, 4 + 4 * beat);
      turn = beat;
      head = 4 * beat;
      break;
    case 'pull':
      both(5, -14 + 2 * beat, 10 - 8 * s);
      tilt = -0.17 * s;
      foot = -s * 2;
      break;
    case 'tuck':
      both(5, -11, 3);
      down = 4 * beat;
      foot = -3 * s;
      break;
    case 'push':
      both(5, -14 - 2 * s, 4 + 8 * s);
      tilt = 0.2 * s;
      break;
    case 'twist':
      both(5, -14, 5 + 2 * e);
      h += 3 * beat;
      y -= 3 * beat;
      turn = 0.5 * beat;
      break;
    case 'sit':
      both(9, -10 + 2 * s, 0);
      down = 5 * s;
      foot = 4 * s;
      tilt = 0.16 * beat;
      break;
    case 'hold':
      both(6, -15 + beat, 5);
      head = beat;
      break;
    case 'climb':
      both(5, -18 - 5 * s, 6);
      down = -6 * s;
      tilt = 0.24 * s;
      foot = 4 * beat;
      break;
    case 'spring':
      both(12, -12 - 6 * s, 0);
      down = -5 * s;
      break;
    case 'chin':
      x = 3;
      y = -21 + beat;
      l = 0;
      h = -14;
      tilt = 0.13;
      head = beat;
      break;
    case 'peer':
      both(6, -19 + s, 3);
      tilt = 0.23 * s;
      head = 3 * s;
      break;
    case 'kick':
      both(9, -12, 0);
      foot = 6 * beat;
      tilt = -0.08 * s;
      break;
    case 'swivel':
      turn = beat;
      foot = 6 * beat;
      head = -2 * beat;
      break;
    case 'rise':
      both(8, -10, 0);
      down = 5 * (1 - s);
      tilt = 0.2 * beat;
      break;
    case 'brace':
      both(9, -8, 0);
      tilt = 0.24 * s;
      down = 4 * beat;
      break;
    case 'half':
      down = 2 + 2 * s;
      tilt = 0.1;
      head = -4 * s;
      x = 13;
      y = -14;
      break;
    case 'offer':
    case 'relay':
      reach(-13);
      h = -11 + 3 * beat;
      if (verb === 'relay') turn = beat;
      break;
    case 'take':
      both(6, -15, 11 - 9 * s);
      tilt = -0.12 * s;
      break;
    case 'blow':
    case 'puff':
      both(4, -17 - 2 * s, 6);
      head = 2 * s + beat;
      tilt = 0.1 * s + (verb === 'puff' ? 0.13 * e : 0);
      break;
    case 'warm':
      both(4, -14 - 4 * s);
      down = beat;
      break;
    case 'steady':
      both(6, -15, 5);
      y += beat;
      h -= beat;
      foot = 3 * e;
      break;
    case 'lower':
      both(6, -20 + 12 * s, 5 + 5 * s);
      tilt = 0.25 * s;
      down = 3 * s;
      break;
    case 'shake':
      both(5, -14 - 9 * s + e, 6 + 3 * e);
      head = -2 * e;
      break;
    case 'catch':
      both(6, -18 + 8 * s, 6);
      down = 4 * s;
      foot = 5 * s;
      break;
    case 'pass':
      both(6, -15, 7 + 5 * beat);
      turn = 0.6 * beat;
      break;
    case 'lift':
      both(5, -10 - 14 * s, 4);
      tilt = -0.1 * s;
      break;
    case 'grab':
      x = 9 + 9 * s;
      y = -12 - 4 * s;
      tilt = 0.24 * s;
      l = -10;
      h = -10;
      break;
    case 'pinch':
      both(3, -16 + beat, 4);
      x += 2 * e;
      head = s;
      break;
    case 'pocket':
      x = 6 + 3 * beat;
      y = -18 + 9 * s;
      turn = 0.3 * s;
      break;
    case 'raise':
      both(7, -13 - 19 * s, 0);
      down = -2 * s;
      break;
    case 'return':
      x = 14 - 11 * s;
      y = -16 + 4 * s;
      l = -2;
      h = -12;
      head = -3 * s;
      break;
    case 'track':
      head = 4 * beat;
      tilt = 0.12 * beat;
      both(8, -10 - 4 * s, 0);
      break;
    case 'arc':
      x = 8 + 8 * beat;
      y = -15 - 9 * s;
      head = beat;
      break;
    case 'search':
      head = 4 * beat;
      tilt = 0.28 * beat;
      down = 5 * s;
      break;
    case 'hide':
      both(4, -13 - 13 * s, 0);
      down = 3 * s;
      head = -2 * s;
      break;
    case 'fingers':
      both(5, -22 + 2 * s, 0);
      x += 2 * e;
      l -= 2 * e;
      break;
    case 'crawl':
      both(8, -6, 3);
      x += 4 * beat;
      l -= 4 * beat;
      down = 4 + beat;
      tilt = 0.4;
      foot = 5 * beat;
      break;
    case 'roll':
      x = 7 + 9 * s;
      y = -7 + 3 * beat;
      tilt = 0.32 * s;
      down = 3 * s;
      break;
    case 'rest':
      both(5, -18 + beat, 0);
      down = 5;
      tilt = 0.17;
      break;
    case 'spin':
      turn = beat;
      foot = 4 * e;
      head = 3 * beat;
      both(11, -12 - 4 * s, 0);
      break;
    case 'beckon':
      both(9, -16 - 5 * s, 3 + 3 * e);
      h += 3 * e;
      down = prop === 'kneel' ? 6 : 0;
      break;
    case 'balance':
      both(15, -13, 0);
      y += 4 * beat;
      h -= 4 * beat;
      tilt = 0.18 * beat;
      foot = 3 * e;
      break;
    case 'drag':
      x = -4 - 5 * s;
      y = -8;
      tilt = 0.12 * s;
      foot = 3 * e;
      break;
    case 'rock':
      both(6, -15 + beat, 2 + 4 * beat);
      tilt = 0.1 * beat;
      break;
    case 'rub':
      x = 6 + 2 * e;
      y = -25 + beat;
      head = beat;
      break;
    case 'reach':
      reach(-17);
      down = -3 * s;
      break;
    case 'sling':
      x = 9 - 8 * s;
      y = -10 - 14 * s;
      tilt = -0.15 * s;
      break;
    case 'spread':
      both(3 + 8 * s, -15 + beat, 0);
      break;
    case 'slump':
      both(6, -9);
      down = 5 * s;
      tilt = 0.3 * s;
      break;
    case 'gather':
      both(10 - 7 * s, -8 + 3 * s, 4);
      down = 6 * s;
      tilt = 0.27 * s;
      break;
    case 'grind':
      both(4, -13, 2);
      x += 3 * beat;
      y += 3 * Math.cos(a);
      break;
    case 'aim':
      x = 13;
      y = -17 - 7 * s;
      head = 3 * s;
      break;
    case 'stack':
      x = 10 - 8 * s;
      y = -11 - 5 * Math.abs(beat);
      l = -4;
      h = -12;
      break;
    case 'snatch':
      x = 7 + 9 * s;
      y = -12 + 3 * beat;
      tilt = 0.3 * s;
      break;
    case 'write':
    case 'trace':
      x = 3 + 6 * beat;
      y = -13 + (verb === 'write' ? e : 0);
      l = -5;
      h = -13;
      tilt = 0.15;
      head = 2 * beat;
      break;
    case 'count':
      l = -5;
      h = -18;
      x = 3 + 3 * beat;
      y = -15 - 6 * s;
      break;
    case 'scrub':
      x = 4 + 5 * e;
      y = -14;
      l = -4;
      h = -12;
      tilt = 0.1 * s;
      break;
    case 'ear':
      x = 10 + 3 * s;
      y = -24 - 3 * beat;
      head = -2 * s;
      break;
    case 'slap':
      x = 7 - 4 * s;
      y = -15 - 16 * s;
      tilt = -0.09 * s;
      break;
    case 'close':
      both(10 - 8 * s, -14 - 3 * beat);
      break;
    case 'five':
      x = 11 + 5 * s;
      y = -11 - (prop === 'low' ? 5 : 15) * s;
      down = -2 * s;
      break;
    case 'draw':
      x = 8 + 7 * beat;
      y = -25;
      h = -15;
      l = 4;
      turn = 0.4 * beat;
      break;
    case 'tip':
      down = -4 * s;
      head = 3 * s;
      foot = 2 * beat;
      tilt = 0.11 * s;
      break;
    case 'feet':
      both(5, -9 + 3 * beat);
      foot = 6 * s;
      tilt = 0.25 * s;
      break;
    case 'sway':
      tilt = 0.13 * beat;
      x = 13;
      y = -16 + beat;
      foot = 2 * beat;
      break;
    case 'switch':
      both(6, -13, 4 + 5 * beat);
      y += 3 * beat;
      h -= 3 * beat;
      break;
    case 'fiddle':
      both(3, -12 + beat, 1);
      l += 2 * e;
      tilt = -0.1;
      break;
    case 'flinch':
      both(10, -16 - 6 * s, 0);
      tilt = -0.24 * s;
      foot = -4 * s;
      break;
    case 'open':
      both(3 + 11 * s, -15 - 4 * s, 1);
      head = beat;
      break;
    case 'nod':
      head = -2 * s;
      down = 2 * beat;
      tilt = -0.06 * s;
      break;
    case 'salute':
      x = 10 - 2 * s;
      y = -14 - 15 * s;
      head = beat;
      break;
    case 'jump':
      both(11, -12 - 17 * s, 0);
      down = -8 * s;
      foot = 4 * s;
      break;
    case 'side':
      x = 11;
      y = -21 + 3 * e;
      turn = beat;
      foot = 3 * beat;
      break;
    case 'pat':
      x = 13;
      y = -12 + 4 * e;
      head = beat;
      break;
    case 'pace':
      both(7, -10, 0);
      foot = 4 * e;
      turn = beat;
      break;
    case 'drop':
      both(9, -19 + 11 * s, 0);
      down = 2 * s;
      tilt = 0.1 * s;
      break;
    case 'sort':
    case 'compare':
      both(9, -20 + beat, 4 * beat);
      if (verb === 'compare') h -= 4 * beat;
      break;
    case 'tug':
    case 'free':
      both(6 + 3 * e, -14 - 3 * s);
      turn = 0.25 * beat;
      break;
    case 'drape':
    case 'lend':
      x = 13;
      y = -18 + beat;
      l = 0;
      h = -12;
      break;
    case 'thread':
      x = 15 * s;
      y = -14 - 5 * s;
      l = 4;
      h = -15;
      break;
    case 'zip':
      x = 1;
      y = -10 - 11 * s;
      l = -2;
      h = -10;
      break;
    case 'dust':
    case 'wipe':
      x = 7 + 5 * e;
      y = verb === 'dust' ? -19 : -9;
      tilt = 0.17 * s;
      break;
    case 'hood':
      both(11, -15 - 20 * s, 0);
      head = -s;
      break;
    case 'fix':
      both(4, -17 - 10 * s, 8);
      y += 2 * beat;
      break;
    case 'pose':
      l = -5;
      h = -13;
      x = prop === 'wave' ? 14 : 6;
      y = prop === 'wave' ? -29 + beat : -13;
      turn = 0.5 * beat;
      tilt = -0.09;
      break;
    case 'tie':
      both(3, -7 + e, 5);
      foot = 6;
      tilt = 0.38 * s;
      down = 4;
      break;
    case 'stomp':
    case 'step':
      foot = 6 * beat;
      down = 3 * Math.abs(beat);
      x += 4 * beat;
      l -= 3 * beat;
      break;
    case 'hop':
      down = -6 * Math.abs(beat);
      foot = 5;
      tilt = 0.14 * beat;
      both(12, -14 - 4 * s, 0);
      break;
    case 'collect':
    case 'scrape':
      x = 11 - 9 * s;
      y = -15 + 4 * beat;
      l = -2;
      h = -12;
      tilt = 0.15;
      break;
    case 'carry':
      both(8, -13 + beat, 4);
      foot = 3 * e;
      tilt = -0.065;
      break;
    case 'recoil':
      both(7, -8 - 12 * s, 2);
      tilt = -0.2 * s;
      break;
    case 'rinse':
    case 'drain':
      both(5, -11 + e, 4 + 3 * beat);
      tilt = 0.15;
      break;
    case 'inspect':
      both(6, -14 - 8 * s, 8 + beat);
      head = 2 * beat;
      break;
    case 'stretch':
      both(14, -12 - 15 * s, 0);
      down = -2 * s;
      break;
    case 'hang':
    case 'pin':
      reach(-22);
      y -= 7 * s;
      h -= 5 * s;
      down = -2 * s;
      break;
    case 'wring':
      both(6, -13);
      h += 3 * e;
      y -= 3 * e;
      break;
    case 'snap':
      x = 8 + 6 * s;
      y = -14 + 2 * beat;
      l = 6 - 11 * s;
      h = -14;
      break;
    case 'sweep':
      both(4, -11, 3 + 6 * beat);
      y -= 6;
      tilt = 0.18 * beat;
      break;
    case 'place':
      both(4, -16 + 6 * s, 5 + 5 * s);
      tilt = 0.14 * s;
      break;
    case 'press':
      both(6, -16 + 6 * Math.abs(beat), 4);
      down = 2 * s;
      break;
    case 'flick':
    case 'pluck':
      x = 11 - 6 * beat;
      y = -14 + 3 * e;
      head = beat;
      break;
    case 'brush':
    case 'dot':
    case 'dab':
      x = 5 + 4 * beat;
      y = -16 + (verb === 'dot' ? 3 * e : beat);
      l = -4;
      h = -11;
      tilt = 0.1 * s;
      break;
    case 'tilt':
      x = 11;
      y = -20 - 6 * beat;
      head = 3 * s;
      tilt = 0.12 * beat;
      break;
    case 'follow':
      head = 4 * beat;
      tilt = 0.25 * beat;
      down = 3 * s;
      both(9, -10, 0);
      break;
    case 'stop':
    case 'halt':
      x = 16;
      y = -15 - 6 * s;
      tilt = -0.12 * s;
      head = -beat;
      break;
    case 'fold':
    case 'unwrap':
      both(verb === 'fold' ? 10 - 8 * s : 3 + 9 * s, -13 - 3 * s);
      tilt = 0.13 * s;
      break;
    case 'wind':
      x = 7 + 4 * beat;
      y = -13 + 3 * Math.cos(a);
      l = -4;
      h = -15;
      break;
    case 'whisper':
      x = 7;
      y = -23 + beat;
      tilt = 0.2 * s;
      head = 2 * s;
      break;
    case 'cover':
    case 'giggle':
      both(3, -22 + e, 2);
      down = 1 + e;
      tilt = 0.06 * beat;
      break;
    case 'frame':
      both(8, -24, 2);
      h += beat;
      y -= beat;
      head = beat;
      break;
    case 'duck':
    case 'crouch':
      both(8, -9, 0);
      down = 8 * s;
      tilt = 0.26 * s;
      break;
    case 'creep':
      both(10, -16 + beat, 2);
      down = 4;
      foot = 4 * e;
      tilt = 0.2;
      break;
    case 'hush':
      x = 3;
      y = -21 + beat;
      head = 1;
      tilt = 0.05 * beat;
      break;
    case 'pop':
      down = 7 - 9 * s;
      head = 3 * beat;
      both(8, -15, 0);
      break;
    case 'cross':
      both(-5, -16 + beat, 0);
      turn = 0.4 * beat;
      break;
    case 'gasp':
      both(9, -10 - 14 * s, 0);
      tilt = -0.14 * s;
      break;
    case 'swoon':
      both(6, -22, 0);
      tilt = -0.36 * s;
      foot = 5 * s;
      break;
    case 'light':
    case 'shield':
      x = 9 - 3 * s;
      y = -19 + beat;
      l = -2;
      h = -16;
      tilt = 0.15 * s;
      break;
    case 'wish':
    case 'clasp':
      both(1, -16 - 4 * s);
      head = beat;
      tilt = 0.07 * s;
      break;
    case 'drum':
      both(7, -14);
      h += 4 * e;
      y -= 4 * e;
      break;
    case 'ears':
      x = 12 + beat;
      y = -36;
      down = -2 * s;
      break;
    case 'walk':
    case 'back':
    case 'run':
    case 'mount':
    case 'ride':
      foot = (verb === 'back' ? -5 : 5) * beat;
      down = -2 * Math.abs(beat);
      x += 5 * beat;
      l -= 5 * beat;
      tilt = verb === 'run' ? 0.22 : 0.06;
      break;
    case 'steam':
    case 'pant':
    case 'shiver':
      both(5, -16, 1);
      down = e;
      tilt = 0.08 * beat;
      break;
    case 'lean':
    case 'bend':
    case 'lie':
    case 'arch':
      tilt = 0.32 * s;
      down = 3 * s;
      head = beat;
      break;
    case 'shade':
    case 'knock':
      x = 9 + 3 * e;
      y = verb === 'shade' ? -29 : -18;
      head = beat;
      break;
    case 'palm':
    case 'wait':
      x = 13;
      y = -17 + 2 * s;
      head = 3 * beat;
      break;
    case 'toss':
    case 'leap':
    case 'fly':
      x = 9 + 6 * s;
      y = -11 - 12 * s;
      h = -17 + 4 * beat;
      break;
    case 'time':
    case 'read':
      both(5, -16 - 2 * s);
      tilt = 0.13 * s;
      head = beat;
      break;
    case 'hammer':
    case 'stamp':
    case 'slice':
      x = 8;
      y = -12 - (verb === 'hammer' ? 13 : 5) * Math.abs(beat);
      l = -2;
      h = -12;
      tilt = 0.12 * s;
      break;
    case 'pour':
    case 'fill':
      both(6, -17, 5);
      h -= 4 * s;
      y += 3 * s;
      tilt = 0.1 * s;
      break;
    case 'sniff':
      both(5, -13 - 9 * s, 4);
      tilt = 0.08 * s;
      head = e;
      break;
    case 'hoist':
    case 'unfurl':
      both(4, -17 - 10 * s);
      h += 6 * beat;
      y -= 5 * beat;
      break;
    case 'dive':
    case 'swim':
      both(11, -20, 2);
      tilt = 0.42 * s;
      down = 6 * s;
      break;
    case 'slip':
    case 'print':
    case 'slide':
    case 'tow':
      x = 4 + 12 * s;
      y = -11;
      l = -2;
      h = -14;
      tilt = 0.2 * s;
      break;
    case 'flip':
    case 'swing':
      turn = 0.65 * beat;
      both(7, -16, 3);
      y += 5 * beat;
      h -= 5 * beat;
      break;
    case 'peck':
    case 'drip':
    case 'fall':
    case 'fade':
    case 'glow':
    case 'shrink':
    case 'orbit':
    case 'buzz':
    case 'bounce':
    case 'trail':
    case 'sprout':
    case 'drift':
    case 'float':
      head = 3 * beat;
      tilt = 0.06 * s;
      break;
    default:
      throw Error('Missing movement ' + verb);
  }
  if (accent === 'tilt' || accent === 'lean') tilt += 0.16 * s;
  if (accent === 'back') tilt -= 0.18 * s;
  if (accent === 'step') foot += 3 * beat;
  if (accent === 'tip') down -= 3 * s;
  return { scene, index, verb, prop, accent, u, s, beat, e, x, y, l, h, down, foot, head, tilt, turn };
}
