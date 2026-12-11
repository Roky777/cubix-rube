import { add, cross, dot, faces, grid, rotate, scale } from './cube.js';

const sides = Object.values(faces);
const positions = grid.flatMap(x => grid.flatMap(y => grid.map(z => [x, y, z])));
const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const normalKey = n => n.map(v => Math.round(v) || 0).join(',');
const subtract = (a, b) => a.map((v, i) => v - b[i]);
const unit = v => scale(v, 1 / Math.hypot(...v));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const outside = (pos, side) => dot(pos, side.normal) === 1;

export const homePose = { yaw: .59, pitch: .43 };

export function cameraFor(width, height, { yaw, pitch }) {
  const eye = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right = unit(cross([0, 1, 0], eye));
  const up = cross(eye, right);
  const size = Math.min(width / 5, height / 5.65, 142);
  const project = p => {
    const perspective = size * 12 / (12 - dot(p, eye));
    return [width / 2 + dot(p, right) * perspective, height * .49 - dot(p, up) * perspective];
  };
  return { eye, up, project, size };
}

export function dragForSticker(sticker, offset) {
  const { horizontal, vertical, side, p } = sticker;
  const acrossLength = Math.hypot(...horizontal);
  const downLength = Math.hypot(...vertical);
  const across = acrossLength ? Math.abs(dot(horizontal, offset)) / acrossLength : 0;
  const down = downLength ? Math.abs(dot(vertical, offset)) / downLength : 0;
  const useHorizontal = across > down;
  const alignment = Math.max(across, down) / Math.hypot(...offset);
  if (!(alignment > .72) || Math.abs(across - down) < Math.max(across, down) * .12) return null;
  const tangent = useHorizontal ? side.right : side.down;
  const screenVector = useHorizontal ? horizontal : vertical;
  const rotationAxis = cross(side.normal, tangent);
  const axis = rotationAxis.findIndex(Boolean);
  return {
    turn: { axis, layer: p[axis], direction: rotationAxis[axis] },
    vector: unit(screenVector),
    distance: Math.max(38, Math.hypot(...screenVector) * .68),
  };
}

function contains(quad, point) {
  const signs = quad.map((a, i) => {
    const b = quad[(i + 1) % 4];
    return (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
  });
  return signs.every(n => n >= 0) || signs.every(n => n <= 0);
}

export class CubeView {
  constructor(canvas, read) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.read = read;
    this.hits = [];
    new ResizeObserver(() => this.draw()).observe(canvas);
  }

  point(event) {
    const bounds = this.canvas.getBoundingClientRect();
    return [event.clientX - bounds.left, event.clientY - bounds.top];
  }

  pick(point) {
    return this.hits.findLast(hit => contains(hit.quad, point));
  }

  path(quad, rounding = 0) {
    const ctx = this.ctx;
    ctx.beginPath();
    if (!rounding) {
      quad.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    } else {
      ctx.moveTo(...mix(quad[3], quad[0], 1 - rounding));
      quad.forEach((point, i) => {
        const entry = mix(quad[(i + 3) % 4], point, 1 - rounding);
        const exit = mix(point, quad[(i + 1) % 4], rounding);
        ctx.lineTo(...entry);
        ctx.quadraticCurveTo(...point, ...exit);
      });
    }
    ctx.closePath();
  }

  draw() {
    const { canvas, ctx } = this;
    if (!ctx) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const { cube, pose, preview, guide, order=3, marks=[], stickerFocus } = this.read();
    const camera = cameraFor(width, height, pose);
    const { eye } = camera;
    const project = point => camera.project(order===2?scale(point,1.42):point);
    const size = camera.size;
    const stickerMap = new Map(cube.map(s => [s.p.join(',') + '|' + normalKey(s.n), s.face]));
    const polys = [];
    const cameraPosition = scale(eye, 12);
    for (const p of positions) {
      if(order===2&&!p.every(Boolean))continue;
      const turning = preview && p[preview.axis] === preview.layer;
      const transform = v => turning ? rotate(v, preview.axis, preview.angle) : v;
      for (const side of sides) {
        const exterior = outside(p, side);
        const neighbor = preview ? p[preview.axis] + (order===2?2:1)*side.normal[preview.axis] : 2;
        const cut = preview && neighbor!==p[preview.axis]&&Math.abs(neighbor)<=1
          && (turning || neighbor === preview.layer);
        if (!exterior && !cut) continue;
        const normal = transform(side.normal);
        const center = add(order===2?scale(p,.5):p, scale(side.normal, .495));
        const worldCenter = transform(center);
        if (dot(normal, subtract(cameraPosition, worldCenter)) <= 0) continue;
        const coords = (x, y, forward = 0) => project(transform(
          add(add(center, scale(side.normal, forward)), add(scale(side.right, x), scale(side.down, y))),
        ));
        const square = (r, f) => corners.map(([x, y]) => coords(x * r, y * r, f));
        const face = exterior && stickerMap.get(p.join(',') + '|' + side.normal.join(','));
        const quad = square(.495, 0);
        const middle = coords(0, 0);
        polys.push({
          depth: dot(worldCenter, eye), normal, quad, p, side, face, exterior, center:middle,
          sticker: face && square(.427, .004),
          horizontal: subtract(coords(1, 0), middle),
          vertical: subtract(coords(0, 1), middle),
        });
      }
    }

    ctx.save();
    ctx.translate(width / 2, height * .49 + size * 2.14);
    ctx.scale(size * 1.75, size * .38);
    const shadow = ctx.createRadialGradient(0, 0, .05, 0, 0, 1);
    shadow.addColorStop(0, 'rgba(0, 0, 0, .64)');
    shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();

    this.hits = [];
    polys.sort((a, b) => a.depth - b.depth);
    const light = unit([-.35, .85, .65]);
    const blueLight = unit([-.85, .25, .5]);
    const pinkLight = unit([.85, .2, -.5]);
    for (const poly of polys) {
      const luminance = Math.max(0, dot(poly.normal, light));
      const blue = Math.max(0, dot(poly.normal, blueLight));
      const pink = Math.max(0, dot(poly.normal, pinkLight));
      this.path(poly.quad);
      ctx.fillStyle = poly.exterior
        ? `rgb(${9 + 15 * luminance + 19 * pink} ${11 + 16 * luminance + 12 * blue} ${16 + 18 * luminance + 23 * blue + 13 * pink})`
        : '#131725';
      ctx.fill();
      if (!poly.face) continue;
      this.path(poly.sticker, .092);
      const relevant=!stickerFocus||stickerFocus({p:poly.p,n:poly.side.normal,face:poly.face});
      ctx.fillStyle = relevant?faces[poly.face].color:'#444b52';
      ctx.fill();
      const top = Math.min(...poly.sticker.map(p => p[1]));
      const bottom = Math.max(...poly.sticker.map(p => p[1]));
      const sheen = ctx.createLinearGradient(0, top, 0, bottom + .01);
      sheen.addColorStop(0, `rgba(255,255,255,${.05 + luminance * .15})`);
      sheen.addColorStop(.43, `rgba(0,0,0,${.11 * (1 - luminance)})`);
      sheen.addColorStop(1, `rgba(0,0,0,${.13 + .15 * (1 - luminance)})`);
      ctx.fillStyle = sheen;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = preview?.held && poly.p[preview.axis] === preview.layer
        ? 'rgba(218,244,255,.6)' : 'rgba(255,255,255,.14)';
      ctx.stroke();
      const marker=marks.find(mark=>mark.p.every((value,i)=>value===poly.p[i])&&
        (!mark.n||mark.n.every((value,i)=>value===poly.side.normal[i])));
      if(marker&&!preview){
        this.path(poly.sticker,.092);
        ctx.lineWidth=2.5;
        ctx.strokeStyle=marker.target?'#f9de8f':'#c5f5ff';
        ctx.stroke();
      }
      this.hits.push(poly);
    }
    if (guide && !preview) this.drawGuide(guide, size);
  }

  drawGuide(turn, size) {
    const { ctx } = this;
    const choices = this.hits.filter(hit => hit.p[turn.axis] === turn.layer && !hit.side.normal[turn.axis]);
    const candidates = choices.map(hit => {
      const from = hit.center;
      const across = cross(hit.side.normal, hit.side.right)[turn.axis];
      const down = cross(hit.side.normal, hit.side.down)[turn.axis];
      const tangent = scale(across ? hit.horizontal : hit.vertical, turn.direction * (across || down) * .15);
      return { hit, from, tangent, length: Math.hypot(...tangent) };
    }).sort((a, b) => b.length - a.length);
    const candidate = candidates[0];
    if (!candidate || candidate.length < 3) return;
    const { hit, from, tangent } = candidate;
    const along = unit(tangent);
    const sideways = [-along[1], along[0]];
    const start = add(from, scale(along, -size * .20));
    const end = add(from, scale(along, size * .29));
    ctx.save();
    this.path(hit.sticker, .092);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#bdefff';
    ctx.stroke();
    const arrow = () => {
      ctx.beginPath();
      ctx.moveTo(...start);
      ctx.lineTo(...end);
      for (const direction of [-1, 1]) {
        ctx.moveTo(...end);
        ctx.lineTo(...add(add(end, scale(along, -size * .13)), scale(sideways, direction * size * .10)));
      }
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    arrow();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#12212b';
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#d8f7ff';
    ctx.stroke();
    ctx.restore();
  }
}
