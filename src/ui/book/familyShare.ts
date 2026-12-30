import {
  type Book,
  btn,
  t,
  tr,
  h,
  box,
  row,
  field,
  tag,
  muted,
  panel,
  select,
  heading,
  strong,
  textInput,
  check,
} from './kit';
import { STAGE_LABELS } from '../../core/lifeStages';
import { familyTemplate, vacant } from '../../life/square/familyFile';
import { importHouseholdTemplate, exportHouseholdTemplate, currentOutfit } from '../../characters/creator';
import { randomFirstName, randomSurname } from '../../characters/names';
import { uiRng } from '../../core/rng';
import { avatar } from '../../../pixel/figures.js';
import { readButton, writeJson, safeName } from './studio/files';
import type { HouseholdDraft } from '../../core/drafts';
import './familyShare.css';

export function familyCard(d: HouseholdDraft) {
  const ties = {
    parent: t('förälder', 'parent'),
    child: t('barn', 'child'),
    partner: t('partner', 'partner'),
    spouse: t('gift', 'spouse'),
    sibling: t('syskon', 'sibling'),
    roommate: t('samboende', 'housemate'),
    none: '–',
  };
  const out = box();
  out.classList.add('family-proof');
  for (const m of d.members) {
    const image = h('img', {
      class: 'hb-face',
      attrs: {
        src: avatar(m.appearance, currentOutfit(m), 0, false, false, false, '', m.lifeStage).toDataURL(),
        alt: '',
      },
    });
    out.append(row(image, box(strong(m.firstName + ' ' + m.lastName), muted(tr(STAGE_LABELS[m.lifeStage])))));
  }
  const relations = box();
  for (const { a, b, tie } of d.ties)
    relations.append(muted(d.members[b].firstName + ' · ' + ties[tie] + ' → ' + d.members[a].firstName));
  return box(out, relations);
}
export function moveIn(b: Book, text: string) {
  const r = importHouseholdTemplate(text, b.api.content);
  if (!r.ok) return muted(tr(r.error));
  const homes = select([
    ...Object.values(b.s.lots)
      .filter((l) => vacant(b.s, l.id))
      .map((l) => [l.id, l.name + ' · ' + l.address] as const),
    ['new.house', t('Bygg ett nytt familjehus', 'Build a new family home')],
    ['new.cottage', t('Bygg en ny stuga', 'Build a new cottage')],
    ...b.s
      .journal!.designs.filter((d) => d.kind === 'house')
      .map((d) => ['plan.' + d.id, t('Ritning · ', 'Plan · ') + d.name] as const),
  ]);
  const action = btn(
    t('Flytta in', 'Move in'),
    () => b.run({ kind: 'settleFamily', lot: homes.value, text: exportHouseholdTemplate(r.draft) }),
    'home',
    true,
  );
  action.disabled = !!r.issues.length || !homes.value;
  const out = panel(
    heading(r.draft.name),
    familyCard(r.draft),
    ...r.substitutions.map((i) => muted(tr(i))),
    ...r.issues.map((i) => muted(tr(i))),
    field(t('Ledig tomt eller nytt hus', 'Vacant lot or new house'), homes),
    muted(
      t(
        'Nya identiteter och ett eget hushåll. Bara de visade familjebanden följer med.',
        'New identities in a separate household. Only the family ties shown here are kept.',
      ),
    ),
    action,
  );
  out.classList.add('family-settle');
  return out;
}

export function familyShare(b: Book, save?: (name: string, data: string) => void) {
  const preview = box(),
    fields = box(),
    status = box(),
    incoming = box();
  const people = b.home.memberIds.map((id) => b.s.people[id]);
  const name = textInput(b.home.name, 40);
  const ties = check(t('Familjeband', 'Family ties'), true),
    clothes = check(t('Egna kläder', 'Custom outfits'), true),
    preference = check(t('Gillar och ogillar', 'Likes and dislikes')),
    personal = check(t('Pronomen och romantiska preferenser', 'Pronouns and romantic preferences'));
  let data = '';
  const raw = h('pre');
  const copy = btn(
    t('Exportera hushåll', 'Export household'),
    () => void writeJson(b, safeName(name.value) + '.json', data),
    'export',
    true,
  );
  const library = save
    ? btn(t('Lägg i min samling', 'Add to my collection'), () => save(name.value, data), 'book')
    : undefined;
  const rows = people.map((p) => {
    const yes = check(p.firstName, true);
    const first = textInput(p.firstName, 24),
      last = textInput(p.lastName, 24);
    const inputs = row(field(t('Förnamn', 'First name'), first), field(t('Efternamn', 'Last name'), last));
    inputs.classList.add('family-names');
    fields.append(yes.view, inputs);
    return { yes, first, last, p, inputs };
  });
  const aliases = btn(
    t('Byt till påhittade namn', 'Use fictional names'),
    () => {
      const rng = uiRng();
      name.value = randomSurname(rng, [b.home.name, ...people.map((p) => p.lastName)]);
      const used = people.map((p) => p.firstName);
      for (const z of rows) {
        z.last.value = name.value;
        z.first.value = randomFirstName(rng, undefined, used);
        used.push(z.first.value);
      }
      render();
    },
    'dice',
  );
  const out = panel(
    heading(t('Hushållsmall', 'Household template'), 'family'),
    muted(
      t(
        'Välj personer och redigera namnen i kopian. Pengar, jobb, album, biografier och kontakter utanför urvalet stannar här.',
        'Choose people and edit names on the copy. Money, jobs, photos, biographies and outside relationships stay here.',
      ),
    ),
    field(t('Hushållets namn', 'Household name'), name),
    aliases,
    fields,
    ties.view,
    clothes.view,
    preference.view,
    personal.view,
    preview,
    status,
    h('details', {}, h('summary', { text: t('Exakta fält', 'Exact fields') }), raw),
    row(copy, library),
    readButton(b, t('Läs hushåll', 'Read household'), 500000, (text) => {
      incoming.replaceChildren(moveIn(b, text));
      incoming.scrollIntoView({ block: 'center' });
    }),
    incoming,
  );
  out.classList.add('family-export');
  function render() {
    const names = new Map<string, [string, string]>();
    for (const a of rows) {
      a.inputs.hidden = !a.yes.el.checked;
      if (a.yes.el.checked) names.set(a.p.id, [a.first.value, a.last.value]);
    }
    const candidate = familyTemplate(
      b.s,
      {
        name: name.value,
        names,
        members: [...names.keys()],
        ties: ties.el.checked,
        clothes: clothes.el.checked,
        preferences: preference.el.checked,
        individual: personal.el.checked,
      },
      b.api.content,
    );
    const r = importHouseholdTemplate(candidate, b.api.content);
    const issues = !names.size
      ? [t('Välj en person.', 'Select someone.')]
      : !name.value.trim()
        ? [t('Ge hushållet ett namn.', 'Name the household.')]
        : r.ok
          ? r.issues
          : [r.error];
    data = candidate;
    raw.textContent = data;
    copy.disabled = !!issues.length;
    if (library) library.disabled = copy.disabled;
    preview.replaceChildren(...(r.ok ? [familyCard(r.draft)] : []));
    status.replaceChildren(
      tag(names.size + ' / ' + people.length + ' · ' + Math.ceil(new Blob([data]).size / 1024) + ' kB'),
      ...issues.map((i) => muted(tr(i))),
    );
  }
  out.addEventListener('input', (e) => {
    if (!incoming.contains(e.target as Node)) render();
  });
  render();
  return out;
}
