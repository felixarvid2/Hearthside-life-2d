import { swatch } from './ink';

// Each work is an ordinary, movable piece of furniture. Even the tiny
// stitches are in object coordinates and turn along with the frame.
export function handmade(a, { block, ball, post, lathe, plane }) {
  const c = a.colour,
    cream = '#fff0c8',
    gold = '#ffd276',
    edge = '#513342',
    leaf = '#468f54';
  const metal =
    [
      '#bd8c53',
      '#cd9b72',
      '#efebcd',
      '#b6cadd',
      '#b65b39',
      '#f8bf40',
      '#94d7df',
      '#965238',
      '#d7bb9c',
      '#ffeadc',
      '#bf722c',
      '#e3dae1',
    ][a.material] || cream;
  const base = a.accent;
  const rug = (x, z, y, w, d, h, col) => block(x, z, y, w, d, h, edge, col);
  if (a.kind === 0) {
    for (const x of [-0.26, 0.26])
      for (const side of [-1, 1]) post([x, 0, side * 0.26], [x, 0.63, 0], 0.035, base);
    block(0, 0, 0.24, 0.89, 0.1, 0.86, base, gold);
    block(0, 0, 0.295, 0.78, 0.13, 0.745, cream);
    const bits = a.pattern ? swatch(a.pattern, 13, 13) : [];
    for (const sign of [-1, 1]) {
      const z = sign * 0.07;
      for (const [x, y, t] of bits) {
        const xx = (x - 6) * 0.055 * sign,
          yy = 0.67 + (6 - y) * 0.055;
        plane(
          [xx - 0.027, yy - 0.027, z],
          [xx + 0.027, yy - 0.027, z],
          [xx + 0.027, yy + 0.027, z],
          [xx - 0.027, yy + 0.027, z],
          t,
        );
      }
      if (!bits.length)
        for (let y = -4; y <= 4; y++)
          for (let x = -4; x <= 4; x++) {
            if (Math.abs(x) + Math.abs(y) === 4 || x * x + y * y < 4)
              block(x * 0.063, z, 0.63 + y * 0.063, 0.066, 0.02, 0.067, x * x + y * y < 4 ? gold : c);
          }
    }
    return;
  }
  const stand = a.kind === 7 ? 0.53 : 0.43;
  const height = a.kind === 5 ? 0 : stand;
  if (height) {
    rug(0, 0, 0, 0.72, 0.69, 0.08, base);
    block(0, 0, 0.07, 0.53, 0.52, height - 0.12, base);
    rug(0, 0, height - 0.07, 0.82, 0.73, 0.08, metal);
    block(0, 0.27, 0.15, 0.23, 0.015, 0.1, gold);
  }
  if (a.kind === 1 || a.kind === 5) {
    const planter = a.kind === 5;
    lathe(
      0,
      0,
      height,
      planter
        ? [
            [0, 0.22],
            [0.075, 0.23],
            [0.41, 0.335],
            [0.46, 0.38, metal],
            [0.53, 0.38, c],
            [0.53, 0.31, cream],
            [0.49, 0.31],
            [0.49, 0, '#61422d'],
          ]
        : [
            [0, 0.12],
            [0.08, 0.145],
            [0.11, 0.16, c],
            [0.3, 0.24, metal],
            [0.38, 0.22, c],
            [0.43, 0.17, cream],
            [0.51, 0.115],
            [0.6, 0.12],
            [0.64, 0.155, c],
            [0.66, 0.15],
            [0.66, 0.1, base],
            [0.53, 0.1, edge],
            [0.52, 0, edge],
          ],
      c,
      14,
    );
    if (a.flowers)
      for (let j = 0; j < 7; j++) {
        const t = j * 2.4,
          x = Math.cos(t) * 0.23,
          z = Math.sin(t) * 0.22;
        const y = height + (planter ? 0.82 : 1.04) + 0.12 * Math.cos(j);
        post([0, height + 0.49, 0], [x, y, z], 0.011, leaf);
        ball(x * 0.75, z * 0.72, y - 0.14, 0.065, j % 2 ? '#8fbd4b' : leaf, 0.65);
        if (!planter) {
          ball(x, z, y, 0.096, ['', '#ed4943', '#ffbd27', '#5567ce'][a.flowers] || base, 0.67);
          ball(x, z, y + 0.05, 0.06, gold, 0.42);
        } else {
          ball(x + 0.032, z, y, 0.122, a.flowers === 1 ? '#48ac75' : '#7fb64b', 0.64);
          ball(x - 0.04, z - 0.07, y + 0.05, 0.08, leaf, 0.8);
        }
      }
  } else if (a.kind === 2) {
    lathe(
      0,
      -0.08,
      height,
      [
        [0, 0.13],
        [0.12, 0.21, metal],
        [0.17, 0.205, c],
        [0.26, 0.15, metal],
        [0.28, 0.165, c],
        [0.33, 0.08],
        [0.34, 0, gold],
      ],
      c,
      12,
    );
    ball(0, -0.08, height + 0.34, 0.04, gold);
    post([0.15, height + 0.1, -0.08], [0.32, height + 0.29, -0.08], 0.043, metal);
    post([-0.14, height + 0.09, -0.08], [-0.275, height + 0.13, -0.08], 0.025, c);
    post([-0.275, height + 0.13, -0.08], [-0.28, height + 0.25, -0.08], 0.022, c);
    post([-0.28, height + 0.25, -0.08], [-0.11, height + 0.245, -0.08], 0.02, c);
    for (const x of [-0.21, 0.21])
      lathe(
        x,
        0.215,
        height,
        [
          [0, 0.118],
          [0.033, 0.135, metal],
          [0.034, 0.061],
          [0.13, 0.098, c],
          [0.15, 0.095, metal],
          [0.15, 0.07, cream],
          [0.135, 0, '#773d23'],
        ],
        c,
      );
  } else if (a.kind === 3) {
    lathe(
      0,
      0,
      height,
      [
        [0, 0.24],
        [0.14, 0.18],
        [0.43, 0.255, edge, 0.16],
        [0.52, 0.125, edge, 0.12],
        [0.58, 0.12],
        [0.59, 0],
      ],
      '#69516a',
    );
    for (let i = -6; i <= 6; i++)
      ball(i * 0.032, 0.165 - Math.abs(i) * 0.005, height + 0.265 + Math.abs(i) * 0.035, 0.035, metal);
    lathe(
      0,
      0.19,
      height + 0.123,
      [
        [0, 0],
        [0.12, 0.089],
        [0.153, 0.086, cream],
        [0.18, 0],
      ],
      c,
      5,
    );
  } else if (a.kind === 4) {
    lathe(
      0,
      0,
      height,
      [
        [0, 0.145],
        [0.09, 0.159, metal],
        [0.23, 0.333, c],
        [0.285, 0.36, metal],
        [0.3, 0.33, cream],
        [0.128, 0.175, c],
        [0.128, 0, c],
      ],
      metal,
      14,
    );
    if (a.uses)
      for (let i = 0; i < 6; i++)
        ball(Math.sin(i) * 0.192, Math.cos(i) * 0.175, height + 0.273, 0.088, i % 2 ? gold : '#d84934');
  } else if (a.kind === 6) {
    lathe(
      0,
      0,
      height,
      [
        [0, 0.245],
        [0.09, 0.235],
        [0.14, 0.2, c],
        [0.51, 0.18, a.lit ? '#ffe983' : '#70acba'],
        [0.56, 0.225, c],
        [0.6, 0.25, metal],
        [0.76, 0.05, c],
        [0.78, 0, metal],
      ],
      metal,
      8,
    );
    for (let i = -1; i <= 1; i += 2)
      for (let j = -1; j <= 1; j += 2)
        post([i * 0.16, height + 0.11, j * 0.16], [i * 0.136, height + 0.53, j * 0.136], 0.02, metal);
    post([0, height + 0.75, 0], [0, height + 0.88, 0], 0.023, metal);
  } else if (a.kind === 7) {
    lathe(
      0,
      0,
      height,
      [
        [0, 0.24],
        [0.11, 0.15],
        [0.16, 0.22, base],
        [0.2, 0.11],
        [0.44, 0.27],
        [0.6, 0.14, c],
        [0.66, 0.09],
        [0.7, 0, cream],
      ],
      metal,
      7,
    );
    ball(0.025, 0.01, height + 0.79, 0.155, metal, 1.08);
    for (let sign of [-1, 1]) {
      post([sign * 0.125, height + 0.39, 0], [sign * 0.32, height + 0.625, 0], 0.064, c);
      ball(sign * 0.32, 0, height + 0.65, 0.077, gold);
    }
  }
}
