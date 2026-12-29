// Both wall edges keep the tile barrier. Their shared corner moves to the
// centre of the square in the plan and in the isometric view.
export function segment(w: { x: number; z: number; dir: 'h' | 'v'; corner?: number; path?:number[] }) {
  if(Array.isArray(w.path)&&w.path.length===4&&w.path.every(n=>Number.isFinite(n)&&Math.abs(n)<100))return [w.path.slice(0,2),w.path.slice(2)];
  const { x, z, dir, corner } = w,
    h = dir === 'h';
  const a = [x, z],
    b = [x + Number(h), z + Number(!h)];
  if (corner !== undefined && [0, 1, 2, 3].includes(corner)) {
    const right = corner === 1 || corner === 2,
      bottom = corner >= 2;
    const joint = (h ? right : bottom) ? b : a;
    joint[0] += right ? -0.5 : 0.5;
    joint[1] += bottom ? -0.5 : 0.5;
  }
  return [a, b];
}
