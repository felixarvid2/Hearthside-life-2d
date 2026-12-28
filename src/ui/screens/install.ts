import { modal, button } from '../kit/components';
import { h } from '../kit/dom';
import { t } from '../book/text';
import { version } from '../../../package.json';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let offer: InstallPrompt | undefined;
let offline = false;
const installed = () =>
  !!window.HearthsideAndroid ||
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone;
const site = () =>
  !window.HearthsideAndroid &&
  location.hostname !== 'appassets.androidplatform.net' &&
  /^https?:$/.test(location.protocol) &&
  /\/(?:index\.html)?$/.test(location.pathname);
export function setupInstall() {
  if (!site()) return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event as InstallPrompt;
  });
  window.addEventListener('appinstalled', () => {
    offer = undefined;
  });
  for (const [rel, href] of [
    ['manifest', './manifest.webmanifest'],
    ['apple-touch-icon', './icon-180.png'],
  ]) {
    document.head.append(h('link', { attrs: { rel, href } }));
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        offline = true;
        window.dispatchEvent(new Event('hearthside-offline'));
      })
      .catch(() => {
        /* Private browsing may disable storage. The standalone game still works. */
      });
  }
}

export function installDialog() {
  const m = modal({ title: t('Spela offline', 'Play offline') });
  m.body.setAttribute('translate', 'no');
  const status = h('p', { role: 'status' });
  const describe = () => {
    status.textContent =
      installed() && window.HearthsideAndroid
        ? t('Du spelar redan i Android-appen.', 'You are playing in the Android app.')
        : !site()
          ? t(
              'Den här spelfilen innehåller allt som behövs för att spela offline.',
              'This game file includes everything you need to play offline.',
            )
          : offline
            ? t(
                'Spelet finns sparat offline på den här enheten.',
                'This device has an offline copy of the game.',
              )
            : t(
                'Låt spelet vara öppet med internetanslutning medan webbläsaren sparar en offlinekopia.',
                'Keep the game open and connected while your browser stores an offline copy.',
              );
  };
  describe();
  if (!offline && site()) window.addEventListener('hearthside-offline', describe, { once: true });
  m.body.append(status);
  if (site() && location.hostname === 'felixarvid2.github.io') {
    const downloads = h('div', { class: 'hb-row' });
    for (const [label, suffix] of [
      ['Android', '.apk'],
      ['Windows 64-bit', '-windows-x64.exe'],
      ['Debian / Ubuntu', '-linux.deb'],
    ] as const) {
      downloads.append(
        h('a', {
          class: 'btn btn-secondary',
          text: label,
          attrs: { download: true, href: './downloads/Hearthside-Life-' + version + suffix },
        }),
      );
    }
    m.body.append(
      h('h3', { text: t('Hämta spelet', 'Download the game') + ' · ' + version }),
      downloads,
      h('p', {
        text: t(
          'Datorpaketen kör spelet offline i din webbläsare. Windows kan varna för okänd utgivare. Du kan också installera från webbläsaren.',
          'The desktop packages run offline in your browser. Windows may show an unknown publisher warning. Browser installation is also available.',
        ),
      }),
    );
  }
  if (!installed() && site()) {
    for (const [os, how] of [
      [
        'Android',
        t(
          'Öppna menyn ⋮ i Chrome. Välj Lägg till på startskärmen och sedan Installera.',
          'In the Chrome menu ⋮ select Add to Home screen, then Install.',
        ),
      ],
      [
        'iPhone / iPad',
        t(
          'Öppna i Safari och välj Dela och sedan Lägg till på hemskärmen.',
          'Open in Safari and choose Share, then Add to Home Screen.',
        ),
      ],
      [
        t('Dator', 'Desktop'),
        t(
          'Klicka på installationsikonen i adressfältet i Chrome eller Edge.',
          'Click the install icon in the Chrome or Edge address bar.',
        ),
      ],
    ])
      m.body.append(h('h3', { text: os }), h('p', { text: how }));
    if (offer)
      m.footer.append(
        button({
          label: t('Installera', 'Install'),
          variant: 'primary',
          icon: 'save',
          onClick: async () => {
            const active = offer;
            if (!active) return;
            offer = undefined;
            try {
              await active.prompt();
              await active.userChoice;
            } finally {
              m.close();
            }
          },
        }),
      );
  }
  m.body.append(
    h('h3', { text: t('Byt enhet', 'Switch devices') }),
    h('p', {
      text: t(
        'Välj Byt enhet i familjeboken och hämta flyttfilen. Välj Ladda spel och Importera en värld på nästa enhet. Spara en kopia före avinstallation.',
        'Choose Switch devices in the household book and download the transfer file. Select Load Game and Import a world file on the next device. Keep a copy before uninstalling.',
      ),
    }),
  );
  m.footer.append(button({ label: 'Close', onClick: () => m.close() }));
}
