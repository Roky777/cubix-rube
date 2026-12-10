import { faces } from './cube.js';

const title = document.getElementById('card-title');
const body = document.getElementById('card-body');
const actions = document.getElementById('card-actions');
const badge = document.getElementById('card-level');
export const card = document.getElementById('game-card');

const colors = { U:'white', D:'yellow', F:'green', B:'blue', R:'red', L:'orange' };
const patternCells = {
  line:[3,4,5], cross:[1,3,4,5,7], el:[1,3,4],
};
const patternLabels = {line:'line',cross:'four arms',el:'L shape'};

function el(tag, className, text='') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(label, run) {
  const element = el('button', 'card-button', label);
  element.type = 'button';
  element.onclick = run;
  return element;
}

function swatch(face) {
  const tile = el('span', 'swatch');
  tile.style.setProperty('--sticker', faces[face].color);
  tile.setAttribute('aria-hidden', 'true');
  return tile;
}

function piece(value, pattern) {
  const element = el('span', pattern?'pattern':'piece');
  if (pattern) {
    for (let i=0; i<9; i++) element.append(el('span', patternCells[value].includes(i)?'lit':''));
  } else {
    for (const color of value) element.append(swatch(color));
  }
  element.setAttribute('aria-hidden','true');
  return element;
}

function open(heading, label) {
  badge.textContent = label;
  title.textContent = heading;
  body.replaceChildren();
  actions.replaceChildren();
  if (!card.open) card.showModal();
}

function wheelGame(next) {
  const row = ['B','R','D','F'];
  let offset = 0;
  const track = el('div','wheel-track');
  const wedge = el('div','wheel-home');
  const target = swatch('F');
  target.classList.add('target-swatch');
  const left = button('‹',()=>spin(-1));
  const right = button('›',()=>spin(1));
  left.setAttribute('aria-label','Slide left');
  right.setAttribute('aria-label','Slide right');
  const rowWrap = el('div','wheel');
  rowWrap.append(left,track,right);
  wedge.append(target);
  const hint=el('p','card-feedback');
  hint.setAttribute('role','status');
  body.append(rowWrap,wedge,hint);
  function render() {
    const colorsInRow = row.map((_,i)=>row[(i+offset+row.length)%row.length]);
    track.replaceChildren(...colorsInRow.map(swatch));
    track.setAttribute('aria-label',colorsInRow.map(color=>colors[color]).join(', '));
    if (colorsInRow[1]!=='F') return;
    hint.textContent='Green matches. Now match the colours on the cube.';
    left.disabled=true;
    right.disabled=true;
    actions.prepend(button('Play cube',next));
    actions.firstElementChild.focus();
  }
  function spin(direction) {
    if (left.disabled) return;
    offset=(offset+direction+row.length)%row.length;
    render();
  }
  let start = null;
  track.addEventListener('pointerdown', event => {
    start = event.clientX;
    track.setPointerCapture(event.pointerId);
  });
  track.addEventListener('pointerup', event => {
    if (start!==null && Math.abs(event.clientX-start)>12) spin(event.clientX>start?-1:1);
    start=null;
  });
  track.addEventListener('pointercancel',()=>{start=null;});
  render();
}

export function showActivity(game, index, next, free) {
  open(game.title, 'Game '+(index+1)+' of 18');
  const activity=game.activity;
  const begin=()=>{card.close();next();};
  const leave=()=>{card.close();free();};
  if (!activity) {
    body.append(el('p','',game.instruction));
    actions.append(button('Play',begin),button('Free cube',leave));
    return;
  }
  body.append(el('p','',activity.question));
  actions.append(button('Free cube',leave));
  if (activity.type==='wheel') {
    wheelGame(begin);
    return;
  }
  if (!activity.pattern) {
    const target=el('div','piece-target');
    target.setAttribute('aria-label','Target: '+activity.target.map(face=>colors[face]).join(', '));
    target.append(piece(activity.target));
    body.append(target);
  }
  const options=el('div','piece-options');
  const feedback=el('p','card-feedback');
  feedback.setAttribute('role','status');
  for(const option of activity.options){
    const label=activity.pattern?patternLabels[option]:option.map(color=>colors[color]).join(', ');
    const choice=button('',()=>{
      if(String(option)!==String(activity.target)){
        choice.classList.add('try-again');
        feedback.textContent='Try another one.';
        return;
      }
      for(const other of options.children)other.disabled=true;
      choice.classList.remove('try-again');
      choice.classList.add('matched');
      feedback.textContent=activity.pattern?'You found it. Make that shape on the cube.':'It fits. Find the same colours on the cube.';
      actions.prepend(button('Play cube',begin));
      actions.firstElementChild.focus();
    });
    choice.setAttribute('aria-label',label);
    choice.append(piece(option,activity.pattern));
    options.append(choice);
  }
  body.append(options,feedback);
}

export function showMessage(heading, label, message, options) {
  open(heading,label);
  body.append(el('p','',message));
  for(const [text,run] of options) {
    actions.append(button(text,()=>{card.close();run();}));
  }
  actions.firstElementChild?.focus();
}
