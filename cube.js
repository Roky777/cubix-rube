export const faces = {
  U: { color: '#ffffff', normal: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  F: { color: '#00a34e', normal: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  R: { color: '#da1924', normal: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  D: { color: '#ffdb00', normal: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
  B: { color: '#1461d8', normal: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] },
  L: { color: '#ff7811', normal: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
};

export const grid = [-1, 0, 1];
export const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const add = (a, b) => a.map((v, i) => v + b[i]);
export const scale = (v, n) => v.map(x => x * n);

export function rotate(vector, axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const result = [...vector];
  const a = (axis + 1) % 3;
  const b = (axis + 2) % 3;
  result[a] = vector[a] * c - vector[b] * s;
  result[b] = vector[a] * s + vector[b] * c;
  return result;
}

export function solved(size=3) {
  const coordinates = size===2 ? [-1,1] : grid;
  return Object.entries(faces).flatMap(([face, side]) => coordinates.flatMap(x => coordinates.map(y => ({
    face, n: side.normal, p: add(side.normal, add(scale(side.right, x), scale(side.down, y))),
  }))));
}

export function moveCube(cube, { axis, layer, direction }) {
  const turn = vector => rotate(vector, axis, direction * Math.PI / 2).map(v => Math.round(v) || 0);
  return cube.map(sticker => sticker.p[axis] === layer
    ? { ...sticker, p: turn(sticker.p), n: turn(sticker.n) }
    : sticker);
}

export function faceTurn(name, reverse = false) {
  const normal = faces[name].normal;
  const axis = normal.findIndex(Boolean);
  return { axis, layer: normal[axis], direction: normal[axis] * (reverse ? 1 : -1) };
}

export const reverseTurn = turn => ({ ...turn, direction: -turn.direction });

export function isSolved(cube) {
  const colors = new Map();
  return cube.every(sticker=>{
    const side=sticker.n.join(',');
    if(!colors.has(side))colors.set(side,sticker.face);
    return colors.get(side)===sticker.face;
  });
}

export function scramble(count = 24, random = Math.random) {
  const turns = [];
  while (turns.length < count) {
    const available = Object.keys(faces).map(name => faceTurn(name))
      .filter(turn => turn.axis !== turns.at(-1)?.axis);
    const turn = available[Math.floor(random() * available.length)];
    turns.push(random() < .5 ? turn : reverseTurn(turn));
  }
  return turns;
}

export function isTurn(value) {
  return value && [0, 1, 2].includes(value.axis)
    && grid.includes(value.layer) && [-1, 1].includes(value.direction);
}
