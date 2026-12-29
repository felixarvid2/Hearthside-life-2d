// The same footfall drives the shoe frame, arm swing and vertical impulse.
// Hands are in the sprite's local coordinates (mirroring is handled by the view).
const rhythm = {
  toddler: [11, 2, 2],
  child: [13, 4, 1],
  preteen: [10, 2, 1],
  teen: [8, 1, 1],
  youngAdult: [11, 3, 1],
  adult: [9, 1, 0],
  elder: [6, 1, 1],
};
export function gait(age, t, moving, tired, sprint, still) {
  const [cadence, bounce, sway] = rhythm[age] || rhythm.adult;
  const step = still || !moving ? 0 : t * cadence * (tired ? 0.74 : sprint ? 1.18 : 1);
  const swing = Math.sin((step * Math.PI) / 2);
  const peak = Math.max(0, swing);
  return {
    swing,
    frame: [0, 1, 0, 2][Math.floor(step) % 4],
    lift: Math.round(bounce * (age === 'child' ? peak : Math.abs(swing))),
    shift: Math.round(sway * swing),
  };
}
export function littleOne(g, fig, m, hand, back) {
  const { age, t, still, p } = m;
  const rest = m.lying || p.carriedBy || p.anim.id === 'sleep';
  if (age === 'newborn') {
    const breath = still ? 0 : Math.round(Math.sin(t * 3));
    const peek = !still && !back && !m.lying && t % 8 < 1.6;
    // Keep the bottom of the blanket anchored.
    g.drawImage(fig, 0, 27, 40, 29, -20, -23 - breath, 40, 29 + breath);
    g.drawImage(fig, 0, 0, 40, 27, -20, -50 - breath, 40, 27);
    if (peek) {
      g.fillStyle = '#422537';
      for (const x of [-5, 4]) g.fillRect(x, -31 - breath, 2, 3);
    }
    return;
  }
  const kick = still ? 0 : Math.round(Math.sin(t * (rest ? 2 : 6)) * (rest ? 1 : 3));
  const wave = !still && !rest && t % 5 < 2;
  g.drawImage(fig, 0, 0, 40, 38, -20, -50, 40, 38);
  for (const side of [-1, 1]) {
    g.drawImage(fig, side < 0 ? 0 : 20, 38, 20, 16, side < 0 ? -20 : 0, -12 + side * kick, 20, 16);
    if (wave) hand(side, side * 12, -20 + side * kick);
  }
}
export function ageHands(m, hand, box, line, back) {
  const a = m.age,
    t = m.t,
    s = m.gait.swing;
  const wave = Math.round(Math.sin(t * 4) * 2);
  if (m.moving) {
    if (a === 'toddler') {
      hand(-1, -13, -15 + s * 4);
      hand(1, 13, -15 - s * 4);
    }
    if (a === 'child') {
      hand(-1, -9 - s * 5, -14 + s * 7);
      hand(1, 9 - s * 6, -14 - s * 7);
    }
    if (a === 'preteen') {
      hand(-1, -10 + s * 4, -9 - s * 3);
      hand(1, back ? 8 : 4, -15 + Math.abs(s) * 2);
    }
    if (a === 'teen') {
      hand(-1, -6, -8);
      hand(1, 11 - s * 5, -10 - Math.abs(s) * 2);
    }
    if (a === 'youngAdult') {
      hand(-1, -9 + s * 6, -13 + s * 4);
      hand(1, 8 + s * 6, -13 - s * 4);
    }
    if (a === 'adult') {
      hand(-1, -9 + s * 4, -9 - Math.abs(s));
      hand(1, 9 + s * 4, -9 - Math.abs(s));
    }
    if (a === 'elder') {
      hand(-1, -8 + s * 2, -10);
      hand(1, 10 + s * 2, -12 - s * 2);
    }
    return;
  }
  if (m.talk) {
    if (a === 'toddler') {
      hand(-1, -12, -17 - wave);
      hand(1, 11, -17 - wave);
      return;
    }
    if (a === 'child') {
      hand(-1, -9, -11 + wave);
      hand(1, 13, -21 - wave * 2);
      return;
    }
    if (a === 'preteen') {
      hand(-1, -4, -14);
      hand(1, 12 + wave, -16 - wave);
      return;
    }
    if (a === 'teen') {
      hand(-1, -7, -9);
      hand(1, 14, -13 + wave);
      return;
    }
    if (a === 'youngAdult') {
      hand(-1, -13 + wave, -16 + wave);
      hand(1, 12 + wave, -18 - wave);
      return;
    }
    if (a === 'elder') {
      hand(-1, -4, -9);
      hand(1, 8, -17 + Math.round(Math.sin(t * 2) * 2));
      return;
    }
    hand(1, 10 + wave, -16 + wave);
    hand(-1, -9, -11);
    return;
  }
  // Short idle actions, staggered by the person's animation clock.
  if (a === 'preteen') {
    hand(1, 4, -16 - wave);
    hand(-1, -4, -9);
    return;
  }
  if (a === 'teen') {
    if (!back) {
      box(2, -17, 7, 10, '#462d42');
      box(3, -16, 5, 7, '#96ded7');
      box(4, -15, 3, 2, '#fffada');
    }
    hand(-1, -1, -10);
    hand(1, 8, -10 - wave);
    return;
  }
  if (a === 'toddler') {
    hand(-1, -2 - wave, -14);
    hand(1, 2 + wave, -14);
    return;
  }
  if (a === 'child') {
    hand(-1, -11, -18 - wave);
    hand(1, 11, -20 + wave);
    return;
  }
  if (a === 'youngAdult') {
    hand(-1, -11, -24 - wave);
    hand(1, 11, -24 - wave);
    return;
  }
  if (a === 'elder') {
    hand(-1, -3, -9);
    hand(1, 4, -9 + wave);
    return;
  }
  hand(-1, -4, -14);
  hand(1, 2 + wave, -14);
  line(-6, -15, -5, -12, 2, '#b48446');
}
