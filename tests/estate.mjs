import assert from 'node:assert/strict';
import {
  api,
  game,
  s,
  lo,
  liv,
  hh,
  ok,
  db,
  step,
  load,
  home,
  lot,
  reset,
  square,
  b,
  show,
  choice,
  go,
  take,
  run,
  finish,
  check,
  until,
  act,
} from './lib/life.mjs';

const will = (key, id) => run(26, key, id);
const family = (id) => s.households[s.people[id].householdId];
const recipients = () => choice(26, 'will').options.map((o) => o[0]);
const elder = () => {
  for (let i = 0; i < 2; i++) ok(api.ageUp(game.sim.ctx(), s.people[liv], 'time'));
};
const settle = () => assert(game.sim.accident(s.people[lo]));
const byName = (match) => choice(26, 'bequest').options.find((a) => match.test(a[1]))[0];
const holdings = (id) => family(id).inventory.map((a) => a.object.id);
const [first, second, third] = recipients().filter(
  (id, i, ids) => ids.findIndex((q) => family(q) === family(id)) === i,
);
will('will', first);
will('shareWill', '20,25');
assert(!go(26, 'shareWill', '3,071').ok);
assert(!go(26, 'shareWill', '-1').ok);
assert(!go(26, 'shareWill', '1e2').ok);
will('will', second);
will('shareWill', '64.75');
will('will', third);
assert(!go(26, 'shareWill', '15.01').ok);
assert.equal(b(lo).n['legacy.' + third], 1500);
will('editWill', first);
const table = byName(/Media Console/),
  tv = byName(/Flatscreen/),
  chair = byName(/Lounge Armchair/);
ok(
  game.manage({
    kind: 'heirloom',
    personId: lo,
    objectId: chair,
    name: 'Farmors fåtölj',
    story: 'En vän i läshörnan',
  }),
);
b().n['upgrade.' + tv] = 1;
b().t['maker.' + tv] = 'Lo';
const radio = byName(/Retro Radio/);
will('bequest', table);
will('editWill', third);
will('bequest', radio);
will('editWill', first);
assert(!go(26, 'bequest', table).ok);
will('bequest', chair);
will('editWill', second);
will('bequest', tv);
will('releaseItem', tv);
will('bequest', tv);
elder();
home().funds += 77;
await load();
const balance = home().funds,
  people = [first, second, third];
const snapshot = people.map((id) => family(id).funds);
const preview = api.distribute(s, lo, b(lo), balance);
const parts = [Math.floor(balance * 0.2025), Math.floor(balance * 0.6475)];
parts.push(balance - parts[0] - parts[1]);
assert.deepEqual(
  preview.map((i) => i.cents),
  parts,
);
settle();
await load();
for (const [i, p] of people.entries()) assert.equal(family(p).funds, snapshot[i] + parts[i]);
assert.equal(home().funds, 0);
for (const id of [chair, table, tv, radio]) assert(!lot().objects[id]);
assert(holdings(first).includes(table) && holdings(first).includes(chair));
assert(holdings(second).includes(tv));
assert(holdings(third).includes(radio));
assert.equal(s.journal.heirlooms.find((e) => e.objectId === chair).history.at(-1).personId, first);
assert(!b().n['upgrade.' + tv]);
assert.equal(b(family(second).id).t['maker.' + tv], 'Lo');
assert.equal(b(family(second).id).n['upgrade.' + tv], 1);
assert.equal(b('late.' + lo).n['legacy.' + second], 6475);
check(
  'three shares with decimals, one opening balance, split supported objects, upgrade history and an heirloom',
);
await reset();
will('will', first);
will('shareWill', '33');
will('reserveHeir', second);
const rug = byName(/Rug/);
will('bequest', rug);
const source = family(first);
assert(game.sim.accident(s.people[first]));
await load();
assert(show(26).lines.some((t) => t.includes('⚠') && t.includes(s.people[second].firstName)));
elder();
const before = family(second).funds,
  transfer = Math.floor((home().funds * 33) / 10000) * 100;
settle();
await load();
assert.equal(family(second).funds, before + transfer);
assert.deepEqual(
  holdings(second).filter((id) => id === rug),
  [rug],
);
check('missing recipient redirects the exact assets and share to the named alternate once');
await reset();
show(26);
const late = b(lo);
late.t.beneficiary = second;
late.n.share = 10;
late.t.bequest = table;
late.t.signer = 'Lo';
await load();
assert(show(26).lines.some((t) => t.includes('10%')));
elder();
settle();
assert(lot().objects[table]);
assert(b().t['owed.' + table]);
await load();
assert(!holdings(second).includes(table));
assert(choice(26, 'claim.' + table, liv));
assert(!go(26, 'claim.' + table, '', liv).ok);
check('existing single will migrates and occupied cabinet remains in place for a later handover');
await reset();
ok(act('pet', 'Luna', 2, 3));
assert(!game.sim.accident(s.people[lo]));
will('guard', first);
will('guardian0', first);
will('will', second);
will('shareWill', '100');
const guardSavings = Math.floor(family(first).funds / family(first).memberIds.length);
const estate = home().funds,
  other = family(second).funds;
await load();
assert(!api.passAwayProblem(game.sim.ctx(), s.people[lo]));
settle();
assert.equal(family(second).funds, other + estate);
assert.equal(home().funds, guardSavings);
assert.equal(s.journal.years[hh].pets[0].owner, first);
assert.equal(s.people[first].householdId, hh);
assert(s.people[first].moveOrder || api.travelFor(s, first));
await load();
assert(
  until(
    () =>
      !s.people[first].moveOrder &&
      s.people[first].location.kind === 'lot' &&
      s.people[first].location.lotId === home().homeLotId,
  ),
);
assert.equal(s.journal.years[hh].pets[0].owner, first);
assert.equal(b().t.leader, first);
check('guardian walks to the new home, adopts the cat and child and retains their own money');
await reset();
will('will', first);
will('shareWill', '75');
will('guard', first);
const incoming = family(first);
const chair2 = byName(/Lounge Armchair/);
will('bequest', chair2);
const balance2 = home().funds + Math.floor(incoming.funds / incoming.memberIds.length);
settle();
assert.equal(home().funds, balance2);
assert(lot().objects[chair2]);
assert(!holdings(first).includes(chair2));
assert(!incoming.inventory.some((a) => a.object.id === chair2));
check('if the recipient moves in, funds stay together and the inherited chair remains usable');
