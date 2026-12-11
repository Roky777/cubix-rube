import { dot, faceTurn, faces, isSolved, isTurn, moveCube, reverseTurn } from './cube.js';
import { card, patternRow, showMessage, turnWords } from './activity.js';
import { faster, freshSetup, inspectWhiteLayer, lessons, play, pocket, stateKey } from './pocket.js';
import { CubeView, dragForSticker, homePose } from './view.js';

const $=id=>document.getElementById(id);
const canvas=$('cube');
const storageKey='cube-quest-2x2-v1';
const quarter=Math.PI/2;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const boundPitch=value=>clamp(value,-1.47,1.47);
const distance=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const formatTime=ms=>(ms/1000).toFixed(1)+'s';
const validMove=move=>isTurn(move)&&move.layer!==0;

let pose={...homePose}, initial=[], turns=[], cube=pocket();
let gesture=null, preview=null, frame=0, animating=false, watchTask=0;
let mode='learn', index=0, furthest=0, mastered=false, score=[];
let phase='ready', course=null, routeMap=new Map(), activeMove=null, watchStep=0;
let lessonSave=null, freeSave=null, practiceSave=null, assist=false, note='';
let timeStart=0, timeEnd=0, interrupted=false;

const item=()=>mode==='faster'?faster[index]:lessons[index];
const learning=()=>mode==='learn'||mode==='faster';
const lessonLabel=()=>mode==='faster'?'Faster trick '+(index+1)+' of '+faster.length:'2×2 · Game '+(index+1)+' of '+lessons.length;
const routeAt=()=>routeMap.get(stateKey(cube));
const guideTurn=()=>phase==='watch'?activeMove:phase==='cube'&&learning()&&assist?routeAt()?.move:null;

function read() {
  try{return JSON.parse(localStorage.getItem(storageKey));}catch{return null;}
}
function snapshot() {return {index,initial,turns,pose,phase,assist};}
function save() {
  if(mode==='learn'&&phase!=='watch')lessonSave=snapshot();
  if(mode==='free')freeSave=snapshot();
  try{localStorage.setItem(storageKey,JSON.stringify({lessonSave,freeSave,mastered,furthest,score,mode,layerLessons:2}));}catch{}
}
function setupState(setup, history=[], angle=homePose) {
  initial=setup;
  turns=history;
  pose={...angle};
  cube=play([...initial,...turns]);
}
function prepareMap() {
  routeMap=new Map();
  if(!course)return;
  let state=play(initial);
  for(const [step,move] of course.route.entries()){
    routeMap.set(stateKey(state),{move,step});
    state=moveCube(state,move);
  }
}
function validSave(state) {
  return Array.isArray(state?.initial)&&state.initial.every(validMove)&&Array.isArray(state?.turns)&&state.turns.every(validMove);
}
function restore() {
  const saved=read();
  if(!saved)return;
  if(saved.layerLessons!==2){
    if(saved.furthest>=6)saved.furthest+=2;
    if(saved.lessonSave?.index>=6)saved.lessonSave.index+=2;
  }
  mastered=Boolean(saved.mastered);
  furthest=Number.isInteger(saved.furthest)?clamp(saved.furthest,0,lessons.length-1):0;
  score=Array.isArray(saved.score)?saved.score.filter(ms=>Number.isFinite(ms)&&ms>0):[];
  lessonSave=validSave(saved.lessonSave)&&lessons[saved.lessonSave.index]?saved.lessonSave:null;
  freeSave=validSave(saved.freeSave)?saved.freeSave:null;
  if(saved.mode==='free') {
    mode='free'; phase='cube';
    setupState(freeSave?.initial??[],freeSave?.turns??[]);
  }else if(lessonSave){
    index=lessonSave.index;
    phase=['ready','cube','won'].includes(lessonSave.phase)?lessonSave.phase:'ready';
    assist=Boolean(lessonSave.assist);
    course=item().practice;
    const p=lessonSave.pose;
    setupState(lessonSave.initial,lessonSave.turns,Number.isFinite(p?.yaw)&&Number.isFinite(p?.pitch)
      ? {yaw:p.yaw%(2*Math.PI),pitch:boundPitch(p.pitch)}:homePose);
    prepareMap();
  }
}

function notation(move){
  if(!move)return '';
  const face=Object.keys(faces).find(name=>{
    const turn=faceTurn(name);
    return turn.axis===move.axis&&turn.layer===move.layer;
  });
  return face+(move.direction===faceTurn(face).direction?'':"'");
}
function marks() {
  if(!learning()||item().solo||(phase!=='cube'&&phase!=='watch'))return [];
  const entry=item();
  const markers=[];
  if(entry.track){
    const key=cube.filter(s=>entry.track.includes(s.face)).find(sticker=>{
      const colors=cube.filter(s=>s.p.every((value,i)=>value===sticker.p[i])).map(s=>s.face);
      return entry.track.split('').every(face=>colors.includes(face));
    });
    if(key)markers.push({p:key.p});
  }
  if(entry.markHome)markers.push({p:[1,-1,1],target:true});
  return markers;
}

function stepTitle(step) {
  const dataset=phase==='watch'?item().demo:course;
  if(!dataset?.groups)return item().title;
  let end=0;
  for(const group of dataset.groups){
    end+=group.sequence.split(' ').reduce((n,m)=>n+(m.endsWith('2')?2:1),0);
    if(step<end)return group.name;
  }
  return item().title;
}
function updateClock(){
  if(mode!=='speed')return;
  const elapsed=timeEnd||(timeStart?performance.now()-timeStart:0);
  $('moves').textContent=formatTime(elapsed);
}
function layerPicture(readout,caption){
  const bar=document.createElement('div');
  bar.className='layer-picture';
  const labels={U:'white',D:'yellow',F:'green',B:'blue',R:'red',L:'orange'};
  const boxes=[
    ['Underneath',readout.white,readout.face],
    ...readout.sides.map((pair,i)=>[['Front','Right','Back','Left'][i],pair,pair[0]===pair[1]]),
  ];
  for(const [name,colors,ok] of boxes){
    const group=document.createElement('span');
    group.className='layer-colors'+(ok?' matched':'');
    group.setAttribute('role','img');
    group.setAttribute('aria-label',name+': '+colors.map(color=>labels[color]).join(', '));
    for(const color of colors){
      const chip=document.createElement('i');
      chip.style.background=faces[color].color;
      group.append(chip);
    }
    bar.append(group);
  }
  const status=document.createElement('b');
  status.textContent=caption;
  return [bar,status];
}
function renderWhiteLayer(inLesson){
  const panel=$('white-layer');
  panel.hidden=!inLesson||!item().showWhite||!['watch','cube'].includes(phase);
  if(panel.hidden)return;
  const report=inspectWhiteLayer(cube);
  const status=report.layer?'White layer together'
    :item().protectWhite?(phase==='watch'||routeAt()?'White moved. Watch for it to come back.':'White moved. Undo or try the shown pattern.')
    :report.face?'White face only. Look at the side pairs.':'Build the white layer';
  panel.replaceChildren(...layerPicture(report,status));
}
function render() {
  const inLesson=learning();
  const progress=inLesson&&phase==='cube'?routeAt():null;
  const move=guideTurn();
  const label=phase==='watch'?'Watch':phase==='cube'?'Your turn':'';
  $('moves').hidden=inLesson||mode==='free'&&!turns.length;
  if(mode==='speed')updateClock();
  else $('moves').textContent=turns.length===1?'1 turn':turns.length+' turns';
  $('mission').hidden=mode==='free';
  $('level').textContent=inLesson?lessonLabel()+(label?' · '+label:''):'Speed';
  $('objective').textContent=inLesson?stepTitle(phase==='watch'?watchStep:progress?.step??0):'Beat your time';
  const pattern=$('pattern-line');
  pattern.hidden=!inLesson||!move;
  if(inLesson&&move){
    const token=notation(move);
    pattern.replaceChildren(patternRow(token,0));
  }
  const explanation=inLesson?(phase==='watch'?'Watch the glowing turn.':item().tryText
    ?? (item().together?'Use the trick for the step above.':assist?'Copy the trick on this new mix.':'Try the trick you just watched.'))
    :mode==='speed'?(timeStart?'Solve all six sides.':'Your first turn starts the clock.')
    :'Swipe a layer. Drag outside the cube to look around.';
  $('instructions').textContent=note||explanation;
  $('mix').textContent=inLesson
    ?(phase==='ready'?(item().solo?'Play':'Watch'):phase==='watch'?'Skip demo':phase==='won'?'Next':'Help')
    :mode==='speed'?'New mix':'Mix';
  $('mix').hidden=inLesson&&item().solo&&phase==='cube';
  $('undo').hidden=mode==='speed'||inLesson&&(item().solo||phase!=='cube');
  $('undo').disabled=!turns.length||animating||phase!=='cube';
  $('reset').textContent=inLesson?'Retry':'Reset';
  $('reset').hidden=inLesson&&phase!=='cube';
  renderWhiteLayer(inLesson);
  view.draw();
}

function cancel() {
  const active=gesture;
  gesture=null;
  if(active&&canvas.hasPointerCapture(active.id))canvas.releasePointerCapture(active.id);
  clearTimeout(watchTask);
  cancelAnimationFrame(frame);
  preview=null;
  activeMove=null;
  animating=false;
}
function startLesson(lessonIndex, nextMode='learn') {
  cancel();
  mode=nextMode;
  index=lessonIndex;
  phase='ready';
  course=null;
  routeMap.clear();
  assist=false;
  note='';
  practiceSave=null;
  setupState(item().checkSetup??item().demo?.setup??[]);
  save();
  render();
  introduce();
}
function introduce(){
  const entry=item();
  if(entry.checkSetup){
    const picture=document.createElement('div');
    picture.className='white-quiz';
    picture.append(...layerPicture(inspectWhiteLayer(play(entry.checkSetup)),'White underneath · side pairs'));
    const answer=right=>showMessage(right?'Only the white face':'Look at the side pairs',lessonLabel(),
      right?'A finished layer has four whites underneath and a matching pair on each side.'
        :'Look for the split colours on the bottom row. White underneath is just the first check.',
      right?[['Watch a corner go home',()=>watch()],['Menu',menu]]:[['Look again',introduce]]);
    showMessage(entry.title,lessonLabel(),entry.rule,
      [['Only the face',()=>answer(true)],['Finished layer',()=>answer(false)],['Menu',menu]],'',picture);
    return;
  }
  if(entry.solo){
    showMessage(entry.title,lessonLabel(),entry.rule,[['Give me a mix',()=>startPractice()],['Review tricks',review]]);
    return;
  }
  showMessage(entry.title,lessonLabel(),entry.rule,[['Watch the trick',()=>watch()],['Menu',menu]],entry.pattern);
}
function watch(keepCurrent=false){
  cancel();
  const entry=item();
  if(!entry.demo)return;
  practiceSave=keepCurrent?snapshot():null;
  phase='watch';
  watchStep=0;
  note='';
  setupState(entry.demo.setup);
  const epoch=entry;
  const next=()=>{
    if(phase!=='watch'||item()!==epoch)return;
    const move=epoch.demo.route[watchStep];
    if(!move){
      activeMove=null;
      render();
      showMessage('See what changed?',lessonLabel(),epoch.payoff,
        [['My turn',()=>startPractice(practiceSave)],['Watch again',()=>watchAgain()],['Menu',menu]]);
      return;
    }
    activeMove=move;
    note=turnWords[notation(move)][2]+'.';
    render();
    watchTask=setTimeout(()=>{
      animate(move,0,move.direction*quarter,()=>{
        cube=moveCube(cube,move);
        watchStep++;
        next();
      });
    },reduced.matches?290:360);
  };
  next();
}
function watchAgain(){
  const prior=practiceSave;
  watch();
  practiceSave=prior;
}
function startPractice(prior=null){
  const entry=item();
  cancel();
  practiceSave=null;
  course=entry.practice;
  phase='cube';
  note='';
  assist=prior?prior.assist:!entry.solo&&mode==='learn'&&index<=2;
  setupState(prior?.initial??course?.setup??freshSetup(),prior?.turns??[],prior?.pose??homePose);
  prepareMap();
  save();
  render();
  canvas.focus();
}

function advance(){
  if(mode==='faster'){
    const more=index+1<faster.length;
    showMessage(more?'Trick complete!':'Faster tricks complete',lessonLabel(),item().payoff,
      [[more?'Next game':'Timed solve',()=>more?startLesson(index+1,'faster'):switchMode('speed')],['Menu',menu]]);
    return;
  }
  if(!item().solo){
    showMessage('You got it!',lessonLabel(),item().payoff,
      [['Next game',()=>startLesson(index+1)],['Play again',()=>startPractice()],['Menu',menu]]);
  }else{
    showMessage('You solved a 2×2!',lessonLabel(),'Try a fresh mix on a real cube. When you’re ready, learn a few shorter tricks and race your own time.',
      [['Faster tricks',()=>startLesson(0,'faster')],['Timed solve',()=>switchMode('speed')],['Menu',menu]]);
  }
}
function finish(nextCube,turn,undo){
  cube=nextCube;
  if(undo)turns.pop();
  else turns.push(turn);
  note='';
  $('announcement').textContent='';
  if(learning()){
    const goal=course?.goal??isSolved;
    const knownStep=routeAt()?.step;
    const midGroup=item().group&&knownStep!==undefined&&knownStep%item().group!==0;
    if(goal(cube)&&!midGroup){
      phase='won';
      if(mode==='learn')furthest=Math.max(furthest,Math.min(index+1,lessons.length-1));
      if(mode==='learn'&&item().solo)mastered=true;
      $('announcement').textContent='Game complete.';
      save();
      advance();
    }else if(assist&&!routeAt())note='You can Undo, or use Help to see the trick again.';
  }else if(isSolved(cube)){
    $('announcement').textContent='Cube solved.';
    if(mode==='speed'&&timeStart&&!timeEnd)finishSpeed();
  }
  save();
}

function review(){
  const options=[
    ['Keep playing',()=>{if(phase==='ready'&&learning())introduce();}],
    ['First turns',()=>startLesson(0)],
    [furthest>=3?'Four-turn drop':'Match a corner',()=>startLesson(Math.min(3,furthest))],
  ];
  options.push(['Check the white layer',()=>startLesson(6)],['Keep white safe',()=>startLesson(7)]);
  if(furthest>=8)options.push(['Yellow homes',()=>startLesson(8)]);
  if(furthest>=11)options.push(['Yellow up',()=>startLesson(11)]);
  options.push(['Furthest game',()=>startLesson(furthest)]);
  showMessage('Review a trick','2×2','Choose a trick to watch it again.',options);
}
function menu(){
  if(mode==='speed'&&timeStart&&!timeEnd)interrupted=true;
  const options=[
    ['Keep playing',()=>{if(learning()&&phase==='ready')introduce();else if(learning()&&phase==='won')advance();}],
    ['Review tricks',review],
    mode==='free'?['2×2 games',resume]:['Free 2×2',()=>switchMode('free')],
  ];
  if(mastered)options.push(['Faster tricks',()=>startLesson(0,'faster')],['Timed solve',()=>switchMode('speed')]);
  showMessage('Cube Quest','2×2','Choose what to play.',options);
}
function help(){
  const routes=[['Watch again',()=>watch(true)],['Show next turn',()=>{
      assist=true;
      note=routeAt()?'Follow the glowing sticker.':'Undo to your last match, or use Retry.';
      save();
      render();
    }],['Keep trying',()=>{}]];
  if(item().protectWhite&&!inspectWhiteLayer(cube).layer)
    routes.splice(2,0,['Restore white',restoreWhite]);
  showMessage('See the trick again?',lessonLabel(),item().rule,routes,item().pattern);
}
function restoreWhite(){
  let position=play(initial);
  let checkpoint=inspectWhiteLayer(position).layer?0:null;
  turns.forEach((turn,i)=>{
    position=moveCube(position,turn);
    if(inspectWhiteLayer(position).layer)checkpoint=i+1;
  });
  if(checkpoint===null)return;
  setupState(initial,turns.slice(0,checkpoint),pose);
  note='White is back. Move the top, or use the whole pattern.';
  save();
  render();
}

function resume(){
  const state=lessonSave;
  if(!state){startLesson(0);return;}
  cancel();
  index=state.index;
  mode='learn';
  phase=state.phase;
  assist=state.assist;
  course=item().practice;
  note='';
  setupState(state.initial,state.turns,state.pose);
  prepareMap();
  save();
  render();
  if(phase==='ready')introduce();
  else if(phase==='won')advance();
}

function switchMode(next){
  cancel();
  save();
  mode=next;
  phase='cube';
  note='';
  interrupted=false;
  timeStart=0;
  timeEnd=0;
  if(mode==='speed')setupState(freshSetup());
  else setupState(freeSave?.initial??[],freeSave?.turns??[],freeSave?.pose??homePose);
  save();
  render();
}
function mix(mixed) {
  cancel();
  phase='cube';
  note='';
  setupState(mixed?freshSetup():[]);
  save();
  render();
}
function finishSpeed(){
  timeEnd=performance.now()-timeStart;
  if(!interrupted)score=[timeEnd,...score].slice(0,40);
  phase='won';
  const detail=interrupted?'This mix counted as practice.':'Solved in '+formatTime(timeEnd)+'. Best '+formatTime(Math.min(...score))+'.';
  showMessage('Cube solved!','2×2 Speed',detail,
    [['New mix',()=>switchMode('speed')],['Faster tricks',()=>startLesson(0,'faster')],['Menu',menu]]);
}

function animate(turn,from,target,done){
  animating=true;
  const start=performance.now();
  const duration=reduced.matches?0:(phase==='watch'?280:155);
  const tick=time=>{
    const progress=duration?clamp((time-start)/duration,0,1):1;
    preview={...turn,angle:from+(target-from)*(1-(1-progress)**3)};
    if(progress<1){
      view.draw();
      frame=requestAnimationFrame(tick);
      return;
    }
    preview=null;
    animating=false;
    done?.();
    render();
  };
  frame=requestAnimationFrame(tick);
}
function turnLayer(turn,from=0,undo=false) {
  if(animating||phase!=='cube'||card.open)return;
  if(mode==='speed'&&!timeStart)timeStart=performance.now();
  animate(turn,from,turn.direction*quarter,()=>finish(moveCube(cube,turn),turn,undo));
}

restore();
const view=new CubeView(canvas,()=>({cube,pose,preview,guide:guideTurn(),order:2,marks:marks()}));
if(mode==='learn'&&!lessonSave)startLesson(0);
else {
  render();
  if(mode==='learn'&&phase==='ready')introduce();
  if(mode==='learn'&&phase==='won')advance();
}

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

$('mode').onclick=()=>{
  if(phase==='watch'){
    clearTimeout(watchTask);
    cancelAnimationFrame(frame);
    startPractice(practiceSave);
  }
  menu();
};
$('mix').onclick=()=>{
  if(mode==='free')mix(true);
  else if(mode==='speed')switchMode('speed');
  else if(phase==='watch')startPractice(practiceSave);
  else if(phase==='ready')introduce();
  else if(phase==='won')advance();
  else help();
};
$('reset').onclick=()=>{
  if(mode==='free')mix(false);
  else if(mode==='speed')switchMode('speed');
  else startPractice(item().solo?{initial,turns:[],assist:false}:null);
};
$('undo').onclick=()=>{
  if(!gesture&&turns.length&&!$('undo').hidden)turnLayer(reverseTurn(turns.at(-1)),0,true);
};
card.addEventListener('cancel',event=>event.preventDefault());
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&mode==='speed'&&timeStart&&!timeEnd)interrupted=true;
});
setInterval(updateClock,100);
window.addEventListener('pagehide',save);
