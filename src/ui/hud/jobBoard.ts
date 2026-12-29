import type { CareerDef } from '../../content/types';
import type { Person } from '../../core/types';
import type { Shell } from './shell';
import { contracts, newTasks, workplaces } from '../../content/jobs';
import { fee, projectLength, type WorkAction } from '../../sim/workday';
import { formatMoney } from '../../core/money';
import { localize as tr } from '../language';
import { t } from '../book/text';
import { button, confirmDialog, toast } from '../kit/components';
import { h } from '../kit/dom';
import { openWorkplace } from './workplace';

const group = (d: CareerDef) => (d.freelance ? 'free' : d.active ? 'site' : d.partTime ? 'teen' : 'regular');
export function filters(entries: { job: CareerDef; el: HTMLElement }[], current?: string | null) {
  const groups = [
    ['regular', t('Heltid', 'Full time')],
    ['site', t('Aktiva', 'Active')],
    ['free', t('Frilans', 'Freelance')],
    ['teen', t('Deltid', 'Part time')],
  ];
  const selected = entries.find((x) => x.job.id === current)?.job ?? entries[0]?.job;
  let choice = selected ? group(selected) : 'regular';
  const bar = h('div', { class: 'job-filters' });
  const search = h('input', {
    class: 'text-input',
    type: 'search',
    placeholder: t('Sök bland alla yrken', 'Search all careers'),
    ariaLabel: t('Sök bland alla yrken', 'Search all careers'),
  });
  const note = h('small');
  function show() {
    const q = search.value.trim().toLocaleLowerCase();
    let n = 0;
    for (const { job, el } of entries) {
      const visible = q ? tr(job.name).toLocaleLowerCase().includes(q) : group(job) === choice;
      el.hidden = !visible;
      if (visible) n++;
    }
    for (const b of bar.children)
      b.setAttribute('aria-pressed', String(!q && b.getAttribute('data-kind') === choice));
    note.textContent = !n
      ? t('Inga träffar', 'No results')
      : q
        ? ''
        : choice === 'site'
          ? t('Följ med till arbetsplatsen när passet börjar.', 'Join your worker on site during a shift.')
          : choice === 'free'
            ? t('Jobba hemifrån och få betalt per uppdrag.', 'Work at home and earn per delivery.')
            : '';
  }
  if (!current && entries.some((e) => group(e.job) === 'regular')) choice = 'regular';
  for (const [id, title] of groups) {
    const count = entries.filter((e) => group(e.job) === id).length;
    if (count)
      bar.append(
        h('button', {
          type: 'button',
          dataset: { kind: id },
          text: title + ' ' + count,
          onClick: () => {
            choice = id as typeof choice;
            search.value = '';
            show();
          },
        }),
      );
  }
  search.addEventListener('input', show);
  show();
  return h('div', { class: 'job-controls' }, bar, search, note);
}

export const taskName = (id: string, i: number) => {
  const [sv, en] = newTasks[id][i].split('|');
  return t(sv, en);
};
export function careerTools(sh: Shell, p: Person, close?: () => void, refresh?: () => void) {
  const { api } = sh,
    cs = p.career!,
    id = cs.careerId,
    def = api.content.careers[id],
    site = workplaces[id];
  const root = h('div', { class: 'job-tools', attrs: { translate: 'no' } });
  if (site) {
    const atWork = cs.shift?.status === 'atWork';
    root.append(
      h('strong', { text: tr(site.name) }),
      atWork
        ? button({
            label: t('Till arbetsplatsen', 'Enter workplace'),
            variant: 'primary',
            icon: 'briefcase',
            onClick: () => {
              close?.();
              openWorkplace(sh, p);
            },
          })
        : h('p', {
            text: t(
              'När passet börjar kan du följa med här eller trycka på personens porträtt.',
              'Join here or tap the portrait once your shift starts.',
            ),
          }),
    );
    return root;
  }
  if (!def.freelance) return null;
  const state = api.state()!,
    project = cs.project,
    queued = p.queue.find((x) => x.interactionId === 'freelanceWork');
  const home = p.location.kind === 'lot' && p.location.lotId === state.households[p.householdId]?.homeLotId;
  const run = (a: WorkAction) => {
    const r = api.manage(a);
    if (!r.ok) {
      toast(tr(r.reason), 'error');
      return;
    }
    sh.sound('confirm');
    if (a.action === 'work') {
      close?.();
      if (!api.speed()) api.setSpeed(1);
    } else refresh?.();
  };
  root.append(h('strong', { text: t('Uppdrag hemifrån', 'Home commissions') }));
  if (!home) root.append(h('p', { text: t('Åk hem för att arbeta.', 'Return home to work.') }));
  const base = { kind: 'workday', personId: p.id } as const;
  if (!project) {
    contracts[id].forEach((job, i) => {
      root.append(
        h(
          'div',
          { class: 'job-contract' },
          h(
            'div',
            {},
            h('b', { text: tr(job) }),
            h('small', { text: 30 * projectLength(i) + ' min · ' + formatMoney(fee(def, cs.level, i)) }),
          ),
          button({
            small: true,
            variant: 'primary',
            disabled: !home,
            label: t('Ta uppdrag', 'Accept'),
            onClick: () => run({ ...base, action: 'accept', index: i }),
          }),
        ),
      );
    });
  } else {
    const { brief, step } = project,
      len = projectLength(brief),
      ready = step >= len;
    const tasks = [
      taskName(id, 0),
      taskName(id, 1),
      ...[t('Bearbeta utkast', 'Refine draft'), t('Granska detaljer', 'Review details')].slice(0, brief),
      taskName(id, 2),
    ];
    root.append(
      h('b', { text: tr(contracts[id][brief]) + ' · ' + formatMoney(fee(def, cs.level, brief)) }),
      ...tasks.map((text, i) => h('span', { text: (step > i ? '✓ ' : step === i ? '➤ ' : '○ ') + text })),
      button({
        variant: 'primary',
        disabled: !home || !!queued,
        label: queued
          ? t('Ligger i kön', 'In queue')
          : ready
            ? t('Leverera och få betalt', 'Deliver and collect')
            : tasks[step] + ' · 30 min',
        onClick: () => run({ ...base, action: ready ? 'deliver' : 'work' }),
      }),
      button({
        small: true,
        variant: 'ghost',
        disabled: !!queued,
        label: t('Avbryt uppdrag', 'Drop project'),
        onClick: async () => {
          if (
            await confirmDialog({
              title: t('Avbryta uppdrag?', 'Drop project?'),
              confirm: t('Avbryt uppdrag', 'Drop project'),
              danger: true,
              text: t(
                'Du förlorar arbetet och får ingen ersättning.',
                'Progress will be lost and no fee paid.',
              ),
            })
          )
            run({ ...base, action: 'abandon' });
        },
      }),
    );
  }
  return root;
}
