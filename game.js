import { dot, faceTurn, faces, isSolved, isTurn, moveCube, reverseTurn, scramble, solved } from './cube.js';
import { card, showActivity, showMessage } from './activity.js';
import { games, learningCube, playMoves, setupForGame, stateKey } from './games.js';
import { CubeView, dragForSticker, homePose } from './view.js';

const $ = id => document.getElementById(id);
const canvas = $('cube');
const storageKey = 'cube-quest-games-v1';
const freeKey = 'cube-quest-pocket-v1';
const quarter = Math.PI / 2;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const boundPitch = value => clamp(value, -1.47, 1.47);
const distance = (a, b) => [a[0] - b[0], a[1] - b[1]];
const formatTime = ms => (ms/1000).toFixed(1)+'s';
const touchHelp = 'Swipe a layer. Drag outside the cube to look around.';

let pose = { ...homePose };
let initial = [];
let turns = [];
let cube = solved();
let gesture = null;
let preview = null;
let frame = 0;
let animating = false;
let wasMixed = false;
let mode = 'games';
let gameIndex = 0;
let phase = 'ready';
let stage = 0;
let guideOn = false;
let guideRoute = new Map();
let coachMessage = '';
let completed = false;
let times = [];
let timeStart = 0;
let timeEnd = 0;
let leftTimer = false;
let lastFree = null;
let lastGame = null;

const currentGame = () => games[gameIndex];
const validMoves = moves => Array.isArray(moves) && moves.every(isTurn);
const validState = state => state && validMoves(state.initial) && validMoves(state.turns);
const read = key => {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
};
const write = (key,value) => {
  try { localStorage.setItem(key,JSON.stringify(value)); }
  catch {}
};
const snapshot = () => ({initial,turns,pose, phase,stage,guideOn,index:gameIndex});
function loadState(state, arranging) {
  initial=validState(state)?state.initial:[];
  turns=validState(state)?state.turns:[];
  cube=playMoves([...initial,...turns],arranging?learningCube():solved());
  pose=Number.isFinite(state?.pose?.yaw)&&Number.isFinite(state?.pose?.pitch)
    ? {yaw:state.pose.yaw%(2*Math.PI),pitch:boundPitch(state.pose.pitch)}
    : {...homePose};
  wasMixed=Boolean(initial.length);
}

function loadGame(state=null) {
  const game=currentGame();
  if (!state || state.index!==gameIndex || !validState(state) || !['ready','cube','won'].includes(state.phase)) {
    state={initial:setupForGame(game),turns:[],phase:'ready',stage:0,guideOn:!game.solo&&!game.hideGuide,index:gameIndex};
  }
  loadState(state,true);
  phase=state.phase;
  guideOn=Boolean(state.guideOn);
  stage=Number.isInteger(state.stage)?clamp(state.stage,0,game.stages?.length??0):0;
  coachMessage='';
  guideRoute=new Map();
  let position=playMoves(initial);
  game.route.forEach(move=>{
    guideRoute.set(stateKey(position),move);
    position=moveCube(position,move);
  });
}

function restore() {
  lastFree=read(freeKey);
  const saved=read(storageKey);
  if (!saved) {
    loadGame();
    return;
  }
  if (Number.isInteger(saved.index)&&games[saved.index])gameIndex=saved.index;
  lastGame=saved.game;
  completed=Boolean(saved.completed);
  times=Array.isArray(saved.times)?saved.times.filter(n=>Number.isFinite(n)&&n>0):[];
  if(saved.mode==='free') {
    mode='free';
    loadState(lastFree,false);
    phase='cube';
  } else loadGame(lastGame);
}

function save() {
  if(mode==='games')lastGame=snapshot();
  if(mode==='free') {
    lastFree=snapshot();
    write(freeKey,lastFree);
  }
  write(storageKey,{mode,index:gameIndex,game:lastGame,completed,times});
}

function guideMove() {
  return mode==='games'&&phase==='cube'&&guideOn&&!currentGame().solo
    ? guideRoute.get(stateKey(cube))
    : null;
}
function updateClock() {
  if(mode!=='speed')return;
  const elapsed=timeEnd||(timeStart?performance.now()-timeStart:0);
  $('moves').textContent=formatTime(elapsed);
  $('moves').setAttribute('aria-label',formatTime(elapsed));
}
function renderControls() {
  const game=currentGame();
  const inGames=mode==='games';
  const text=turns.length===1?'1 turn':turns.length+' turns';
  $('moves').hidden=mode!=='speed'&&!wasMixed&&!turns.length;
  if(mode==='speed')updateClock();
  else {
    $('moves').textContent=text;
    $('moves').setAttribute('aria-label',text);
  }
  $('mode').textContent=inGames?'Free cube':'Games';
  $('speed').hidden=!completed||mode==='speed';
  $('mission').hidden=mode==='free';
  $('level').textContent=inGames?'Game '+(gameIndex+1)+' of '+games.length:'Speed';
  const objective=inGames ? game.stages?.[stage]?.name??game.title : 'Beat your time';
  $('objective').textContent=objective;
  $('instructions').textContent=coachMessage||(inGames?game.instruction:mode==='speed'
    ? (timeStart ? 'Solve all six sides.' : 'Your first turn starts the clock.')
    : touchHelp);
  $('mix').textContent=inGames?(phase==='ready'?'Play':phase==='won'?'Next':'Glow'):mode==='speed'?'New mix':'Mix';
  $('mix').hidden=inGames&&game.solo&&phase==='cube';
  $('undo').hidden=mode==='speed'||inGames&&game.solo;
  $('undo').disabled=!turns.length||animating||phase!=='cube';
  $('reset').textContent=inGames?'Retry':'Reset';
  $('reset').hidden=inGames&&phase!=='cube';
  $('space').classList.toggle('has-mission',mode!=='free');
}

function launchActivity() {
  showActivity(currentGame(),gameIndex,()=>{
    phase='cube';
    save();
    renderControls();
    view.draw();
    canvas.focus();
  },()=>switchMode('free'));
}

function showWin() {
  if(gameIndex===games.length-1){
    showMessage('You solved it!', 'Game '+games.length+' of '+games.length,
      'Try a fresh mix on a real cube. Then see how much faster you can get.',
      [['Speed',()=>switchMode('speed')],['Free cube',()=>switchMode('free')],['Play again',()=>beginGame(0)]]);
    return;
  }
  const lastMessage=[
    'You lined up the colours with one slide.',
    'You brought the last petal home.',
    'The side colours match the cross underneath.',
  ][gameIndex]??'Ready for the next game?';
  showMessage('You got it!', 'Game '+(gameIndex+1)+' of '+games.length,lastMessage,
    [['Next game',()=>beginGame(gameIndex+1)],['Free cube',()=>switchMode('free')]]);
}

function beginGame(index) {
  clearInteraction();
  mode='games';
  gameIndex=index;
  loadGame();
  save();
  renderControls();
  view.draw();
  launchActivity();
}

function switchMode(next) {
  clearInteraction();
  save();
  mode=next;
  coachMessage='';
  if(next==='games')loadGame(lastGame);
  else if(next==='speed')resetSpeed();
  else {
    loadState(lastFree,false);
    phase='cube';
  }
  save();
  renderControls();
  view.draw();
  if(next==='games'&&phase==='ready')launchActivity();
  else if(next==='games'&&phase==='won')showWin();
}

function finish(nextCube, turn, undo) {
  cube = nextCube;
  if (undo) turns.pop();
  else turns.push(turn);
  $('announcement').textContent='';
  const game=currentGame();
  if(mode==='games') {
    while(stage<(game.stages?.length??0)&&game.stages[stage].goal(cube))stage++;
    coachMessage=guideOn&&!game.solo&&!guideMove()&&!game.goal(cube)
      ? 'Try Undo to get back to the glow.' : '';
    if(game.goal(cube)) {
      phase='won';
      if(gameIndex===games.length-1)completed=true;
      $('announcement').textContent='Game complete.';
      save();
      showWin();
    }
  } else if(isSolved(cube)) {
    $('announcement').textContent='Cube solved.';
    if(mode==='speed'&&timeStart&&!timeEnd)finishSpeed();
  }
  save();
}

function resetSpeed() {
  initial=scramble();
  turns=[];
  cube=playMoves(initial);
  phase='cube';
  wasMixed=true;
  timeStart=0;
  timeEnd=0;
  leftTimer=false;
}

function finishSpeed() {
  timeEnd=performance.now()-timeStart;
  if(!leftTimer)times=[timeEnd,...times].slice(0,25);
  const fastest=times.length?' Best '+formatTime(Math.min(...times))+'.':'';
  const detail=leftTimer?'The game was interrupted. This time is for practice.':'Solved in '+formatTime(timeEnd)+'.'+fastest;
  phase='won';
  showMessage('Cube solved!', 'Speed',detail,
    [['New mix',()=>switchMode('speed')],['Games',()=>switchMode('games')]]);
}

function animate(turn, from, target, done) {
  animating = true;
  renderControls();
  const start = performance.now();
  const duration = reduced.matches ? 0 : target ? 165 : 120;
  const tick = time => {
    const progress = duration ? clamp((time - start) / duration, 0, 1) : 1;
    const eased = 1 - (1 - progress) ** 3;
    preview = { ...turn, angle: from + (target - from) * eased };
    if (progress < 1) {
      view.draw();
      frame = requestAnimationFrame(tick);
      return;
    }
    preview = null;
    animating = false;
    done?.();
    view.draw();
    renderControls();
  };
  frame = requestAnimationFrame(tick);
}

function turnLayer(turn, from = 0, undo = false) {
  if (animating||phase!=='cube'||card.open) return;
  if(mode==='speed'&&!timeStart)timeStart=performance.now();
  animate(turn, from, turn.direction * quarter, () => finish(moveCube(cube, turn), turn, undo));
}

function clearInteraction() {
  const active=gesture;
  gesture = null;
  if (active && canvas.hasPointerCapture(active.id)) canvas.releasePointerCapture(active.id);
  preview = null;
  animating = false;
  cancelAnimationFrame(frame);
}

function newFreeCube(mixed) {
  clearInteraction();
  initial = mixed ? scramble() : [];
  turns = [];
  wasMixed = mixed;
  if (!mixed) pose = { ...homePose };
  cube = initial.reduce(moveCube, solved());
  save();
  view.draw();
  renderControls();
  $('announcement').textContent = mixed ? 'Cube mixed.' : 'Cube reset.';
}

restore();
const view = new CubeView(canvas, () => ({ cube, pose, preview, guide:guideMove() }));
renderControls();
view.draw();
if(mode==='games'&&phase==='ready')launchActivity();
else if(mode==='games'&&phase==='won')showWin();

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 || animating || gesture || phase!=='cube' || card.open) return;
  const start = view.point(event);
  gesture = { id: event.pointerId, start, sticker: view.pick(start), pose: { ...pose }, drag: null, travel: 0 };
  canvas.setPointerCapture(event.pointerId);
});

function updateGesture(event) {
  if (!gesture || gesture.id !== event.pointerId) return;
  const offset = distance(view.point(event), gesture.start);
  const [dx, dy] = offset;
  if (!gesture.sticker) {
    pose = {
      yaw: gesture.pose.yaw - dx * .009,
      pitch: boundPitch(gesture.pose.pitch + dy * .009),
    };
  } else {
    if (!gesture.drag && Math.hypot(...offset) > 8) gesture.drag = dragForSticker(gesture.sticker, offset);
    if (!gesture.drag) return;
    const { turn, vector } = gesture.drag;
    const length = Math.hypot(...vector);
    const projection = dot(offset, vector) / length;
    gesture.travel = clamp(projection / Math.max(32, length), 0, 1);
    preview = { ...turn, angle: turn.direction * quarter * gesture.travel };
  }
  view.draw();
}

canvas.addEventListener('pointermove', updateGesture);
canvas.addEventListener('pointerup', event => {
  if (!gesture || gesture.id !== event.pointerId) return;
  updateGesture(event);
  const { drag, travel, sticker } = gesture;
  gesture = null;
  if (!sticker) save();
  if (!drag) return;
  const from = preview?.angle || 0;
  if (travel >= .2) turnLayer(drag.turn, from);
  else animate(drag.turn, from, 0);
});

function cancelGesture(event) {
  if (!gesture || event.pointerId !== gesture.id) return;
  const turn = gesture.drag?.turn;
  gesture = null;
  if (turn && preview) animate(turn, preview.angle, 0);
  else save();
}
canvas.addEventListener('pointercancel', cancelGesture);
canvas.addEventListener('lostpointercapture', cancelGesture);

canvas.addEventListener('keydown', event => {
  const name = event.key.toUpperCase();
  if (Object.hasOwn(faces, name) && !event.metaKey && !event.altKey && !event.ctrlKey) {
    event.preventDefault();
    if (!gesture && !event.repeat) turnLayer(faceTurn(name, event.shiftKey));
    return;
  }
  const delta = { ArrowUp: [0, .25], ArrowDown: [0, -.25], ArrowLeft: [.3, 0], ArrowRight: [-.3, 0] }[event.key];
  if (!delta || gesture) return;
  event.preventDefault();
  pose.yaw += delta[0];
  pose.pitch = boundPitch(pose.pitch + delta[1]);
  view.draw();
  save();
});

$('mode').onclick=()=>switchMode(mode==='games'?'free':'games');
$('speed').onclick=()=>switchMode('speed');
$('mix').onclick=()=>{
  if(mode==='free')newFreeCube(true);
  else if(mode==='speed')switchMode('speed');
  else if(phase==='ready')launchActivity();
  else if(phase==='won')showWin();
  else {
    guideOn=true;
    pose={...homePose};
    coachMessage=guideMove()?'Follow the glowing swipe.':'Try Undo to get back to the glow.';
    save();
    renderControls();
    view.draw();
    canvas.focus();
  }
};
$('reset').onclick=()=>{
  if(mode==='free')newFreeCube(false);
  else if(mode==='speed')switchMode('speed');
  else {
    clearInteraction();
    loadGame({...snapshot(),turns:[],phase:'cube',stage:0,pose:homePose});
    save();
    renderControls();
    view.draw();
  }
};
$('undo').onclick=()=>{
  if (!gesture&&turns.length&&!$('undo').hidden)turnLayer(reverseTurn(turns.at(-1)),0,true);
};
card.addEventListener('cancel',event=>event.preventDefault());
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&mode==='speed'&&timeStart&&!timeEnd)leftTimer=true;
});
setInterval(updateClock,100);
window.addEventListener('pagehide', save);
