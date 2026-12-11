import { dot, faceTurn, faces, isSolved, isTurn, moveCube, reverseTurn, scramble } from './cube.js';
import { card, patternRow, showMessage, turnWords } from './activity.js';
import { earlyPlan, goalPicture } from './coach.js';
import { createCampaign, stationBrief, stations } from './campaign.js';
import { playToy } from './discovery.js';
import { learningCube } from './games.js';
import { faster, freshSetup, inspectWhiteLayer, lessons, play, pocket, stateKey } from './pocket.js';
import { smallToys } from './transfer.js';
import { focusedStickers, milestones, progressForStep, threeLessons } from './three-course.js';
import { CubeView, dragForSticker, homePose } from './view.js';
import { createWorkshop } from './workshop.js';
import { createTilt } from './tilt.js';

const $=id=>document.getElementById(id);
const canvas=$('cube');
const storageKey='cube-quest-2x2-v1';
const quarter=Math.PI/2;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const boundPitch=value=>clamp(value,-1.47,1.47);
const distance=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const formatTime=ms=>(ms/1000).toFixed(1)+'s';

let pose={...homePose}, initial=[], turns=[], cube=pocket();
let gesture=null, orbit=null, preview=null, frame=0, animating=false, watchTask=0;
let inputFrame=0, settleTurn=null;
let padDrag=null;
let mode='three', index=0, furthest=0, mastered=false, score=[];
let caseIndex=0, furthestThree=0, watchExample=null, rehearsalCheckpoint=0;
let masteredThree=false, threeScore=[], lastThree=null, transferPrompt='';
let phase='ready', course=null, routeMap=new Map(), activeMove=null, watchStep=0;
let watchPaused=false, lookForEdge=false;
let earlyGuidance=new Map();
let lessonSave=null, freeSave=null, practiceSave=null, assist=false, note='';
let timeStart=0, timeEnd=0, interrupted=false;
let tilt=null;

const order=()=>mode==='three'||mode==='speed3'?3:2;
const racing=()=>mode==='speed'||mode==='speed3';
const list=()=>mode==='three'?threeLessons:mode==='faster'?faster:lessons;
const item=()=>list()[index];
const learning=()=>mode==='learn'||mode==='faster'||mode==='three';
const lessonLabel=()=>{
  if(mode==='three'){
    if(index>=milestones.length)return index===milestones.length?'3×3 · Full practice':'3×3 · First solo solve';
    return 'Step '+(index+1)+' · Round '+(caseIndex+1);
  }
  return mode==='faster'?'Faster trick '+(index+1)+' of '+faster.length:'2×2 · Game '+(index+1)+' of '+lessons.length;
};
const caseFor=()=>item().cases?.[caseIndex]??item().practice;
const base=()=>order()===3?learningCube():pocket();
const fresh=()=>order()===3?scramble():freshSetup();
const routeAt=()=>routeMap.get(stateKey(cube));
const teachingStep=()=>mode==='three'&&index<milestones.length;
const pacedWatch=()=>mode==='three'&&phase==='watch';
const sameTurn=(a,b)=>a&&b&&a.axis===b.axis&&a.layer===b.layer&&a.direction===b.direction;
const guideTurn=()=>phase==='watch'?activeMove:phase==='cube'&&learning()&&assist?moveAdvice()?.move:null;

function read() {
  try{return JSON.parse(localStorage.getItem(storageKey));}catch{return null;}
}
function snapshot() {return {index,caseIndex,initial,turns,pose,phase,assist,transferPrompt,rehearsalCheckpoint};}
function save() {
  if(mode==='learn'&&phase!=='watch')lessonSave=snapshot();
  if(mode==='three'&&phase!=='watch')lastThree=snapshot();
  if(mode==='free')freeSave=snapshot();
  try{localStorage.setItem(storageKey,JSON.stringify({lessonSave,lastThree,freeSave,mastered,masteredThree,furthest,furthestThree,score,threeScore,mode,layerLessons:2,eightSteps:1,directLessons:1,pacedLessons:1}));}catch{}
}
function setupState(setup, history=[], angle=homePose) {
  initial=setup;
  turns=history;
  pose={...angle};
  cube=play([...initial,...turns],base());
  tilt?.reset();
}
function prepareMap() {
  routeMap=new Map();
  earlyGuidance=new Map();
  if(!course)return;
  let state=play(initial,base());
  for(const [step,move] of course.route.entries()){
    routeMap.set(stateKey(state),{move,step});
    state=moveCube(state,move);
  }
}
function moveAdvice(){
  if(mode!=='three'||index>1)return routeAt();
  const key=stateKey(cube);
  if(earlyGuidance.has(key))return earlyGuidance.get(key)??routeAt();
  const plan=earlyPlan(cube,index);
  earlyGuidance.set(key,null);
  if(!plan)return routeAt();
  let position=cube;
  let target=plan.target;
  for(const move of plan.route){
    const clue=move.axis===1
      ?(index===0?'Slide the top to make room.':'Line up the edge with its centre.')
      :(index===0?'Bring the marked white edge up.':'Turn the matching side to send its edge underneath.');
    earlyGuidance.set(stateKey(position),{move,target,clue});
    position=moveCube(position,move);
    if(target)target=moveCube([target],move)[0];
  }
  return earlyGuidance.get(key)??routeAt();
}
function validSave(state,three=false) {
  const validMove=move=>isTurn(move)&&(three||move.layer!==0);
  return Array.isArray(state?.initial)&&state.initial.every(validMove)&&Array.isArray(state?.turns)&&state.turns.every(validMove);
}
function restore() {
  const saved=read();
  if(!saved)return;
  if(saved.layerLessons!==2){
    if(saved.furthest>=6)saved.furthest+=2;
    if(saved.lessonSave?.index>=6)saved.lessonSave.index+=2;
  }
  const newPath=saved.eightSteps!==1;
  if(saved.pacedLessons!==1&&saved.lastThree?.index===1&&saved.lastThree.phase!=='ready')
    saved.lastThree.caseIndex=(saved.lastThree.caseIndex??0)+1;
  mastered=Boolean(saved.mastered);
  masteredThree=Boolean(saved.masteredThree);
  furthest=Number.isInteger(saved.furthest)?clamp(saved.furthest,0,lessons.length-1):0;
  score=Array.isArray(saved.score)?saved.score.filter(ms=>Number.isFinite(ms)&&ms>0):[];
  threeScore=Array.isArray(saved.threeScore)?saved.threeScore.filter(ms=>Number.isFinite(ms)&&ms>0):[];
  lessonSave=validSave(saved.lessonSave)&&lessons[saved.lessonSave.index]?saved.lessonSave:null;
  lastThree=!newPath&&validSave(saved.lastThree,true)&&threeLessons[saved.lastThree.index]?saved.lastThree:null;
  furthestThree=!newPath&&Number.isInteger(saved.furthestThree)?clamp(saved.furthestThree,0,threeLessons.length-1):0;
  freeSave=validSave(saved.freeSave)?saved.freeSave:null;
  if(newPath)return;
  if(saved.directLessons===1&&saved.mode==='free') {
    mode='free'; phase='cube';
    setupState(freeSave?.initial??[],freeSave?.turns??[]);
  }else{
    if(saved.directLessons===1&&saved.mode==='learn'&&lessonSave)mode='learn';
    const prior=mode==='three'?lastThree:lessonSave;
    if(!prior)return;
    index=prior.index;
    caseIndex=Number.isInteger(prior.caseIndex)?clamp(prior.caseIndex,0,(item().cases?.length??1)-1):0;
    phase=['ready','cube','won'].includes(prior.phase)?prior.phase:'ready';
    if(saved.directLessons!==1&&index===0&&caseIndex===0&&phase==='cube'&&!prior.turns.length)phase='ready';
    assist=Boolean(prior.assist);
    transferPrompt=prior.transferPrompt??'';
    course=caseFor();
    rehearsalCheckpoint=Number.isInteger(prior.rehearsalCheckpoint)?clamp(prior.rehearsalCheckpoint,0,course?.stages?.length??0):0;
    const p=prior.pose;
    setupState(prior.initial,prior.turns,Number.isFinite(p?.yaw)&&Number.isFinite(p?.pitch)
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
  const target=phase==='cube'&&assist&&teachingStep()&&moveAdvice()?.target;
  if(target)markers.push({p:target.p,n:target.n});
  if(mode==='three'&&index===0&&!lookForEdge){
    const missing=cube.filter(s=>s.face==='U'&&s.p.filter(Boolean).length===2&&s.n[1]!==1);
    if(missing.length===1)markers.push({p:missing[0].p,n:missing[0].n});
  }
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
  const dataset=phase==='watch'?watchExample:course;
  if(dataset?.stages){
    if(phase==='cube')return dataset.stages[rehearsalCheckpoint]?.name??item().title;
    return dataset.stages.find(stage=>step<stage.end)?.name??item().title;
  }
  if(!dataset?.groups)return mode==='three'&&dataset?.name?dataset.name:item().title;
  let end=0;
  for(const group of dataset.groups){
    end+=group.sequence.split(' ').reduce((n,m)=>n+(m.endsWith('2')?2:1),0);
    if(step<end)return group.name;
  }
  return item().title;
}
function updateClock(){
  if(!racing())return;
  const elapsed=timeEnd||(timeStart?performance.now()-timeStart:0);
  $('moves').textContent=formatTime(elapsed);
}
function layerPicture(readout,caption){
  const bar=document.createElement('div');
  bar.className='layer-picture';
  bar.style.setProperty('--layer-size',Math.sqrt(readout.white.length));
  const labels={U:'white',D:'yellow',F:'green',B:'blue',R:'red',L:'orange'};
  const boxes=[
    ['Underneath',readout.white,readout.face],
    ...readout.sides.map((row,i)=>[['Front','Right','Back','Left'][i],row,row.every(color=>color===row[0])]),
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
  if(mode==='three'&&phase==='cube'&&index<8&&index!==2&&index!==3&&report.layer){
    panel.hidden=true;
    return;
  }
  const status=report.layer?'White layer together'
    :item().protectWhite?(phase==='watch'||routeAt()?'White moved. Watch for it to come back.':'White moved. Undo or try the shown pattern.')
    :report.face?'White face only. Look at the bottom row on each side.':'Build the white layer';
  panel.replaceChildren(...layerPicture(report,status));
}
function render() {
  const inLesson=learning();
  const focusedTask=mode==='three'&&index<milestones.length&&phase==='cube';
  const progress=inLesson&&phase==='cube'?routeAt():null;
  const move=guideTurn();
  const label=phase==='watch'?(pacedWatch()?'Together':'Watch'):phase==='cube'?'Your turn':'';
  $('cube-size').textContent=order()+'×'+order();
  $('moves').hidden=inLesson||mode==='free'&&!turns.length;
  if(racing())updateClock();
  else $('moves').textContent=turns.length===1?'1 turn':turns.length+' turns';
  $('mission').hidden=mode==='free';
  $('level').textContent=mode==='three'&&phase==='cube'&&teachingStep()
    ?'Round '+(caseIndex+1):pacedWatch()?'Together':inLesson?lessonLabel()+(label?' · '+label:''):'Speed';
  $('objective').textContent=inLesson?stepTitle(phase==='watch'?watchStep:progress?.step??0):'Beat your time';
  $('goal').hidden=!teachingStep()||phase!=='cube';
  const check=$('step-progress');
  check.hidden=!teachingStep()||!['watch','cube'].includes(phase);
  if(!check.hidden){
    const [count,label]=progressForStep(cube,index);
    check.textContent=count+' / 4 '+label;
  }
  const pace=$('move-pace');
  pace.hidden=!pacedWatch()||lookForEdge;
  if(!pace.hidden){
    const count=Math.min(watchStep+(watchPaused?0:1),watchExample.route.length);
    pace.textContent=watchExample.route.length<=8?'Move '+count+' of '+watchExample.route.length:'Move '+count;
  }
  const pattern=$('pattern-line');
  pattern.hidden=!inLesson||!move;
  if(inLesson&&move){
    const token=notation(move);
    pattern.replaceChildren(patternRow(token,0));
  }
  const explanation=inLesson?(phase==='watch'?'Watch the glowing turn.':course?.clue??item().tryText
    ?? (item().together?'Use the trick for the step above.':assist?'Copy the trick on this new mix.':'Try the trick you just watched.'))
    :racing()?(timeStart?'Solve all six sides.':'Your first turn starts the clock.')
    :'Swipe a layer to turn it.';
  const coached=focusedTask&&assist&&moveAdvice()?.clue;
  $('instructions').textContent=note||coached||(phase==='cube'&&transferPrompt)||explanation;
  $('mix').textContent=inLesson
    ?(phase==='ready'?(item().solo?'Play':'Watch'):phase==='watch'?'Skip demo':phase==='won'?'Next':'Help')
    :racing()?'New mix':'Mix';
  $('mix').hidden=inLesson&&item().solo&&phase==='cube';
  $('undo').hidden=racing()||inLesson&&(item().solo||phase!=='cube')||focusedTask&&!turns.length;
  $('undo').disabled=!turns.length||animating||phase!=='cube';
  $('reset').textContent=inLesson?'Retry':'Reset';
  $('reset').hidden=inLesson&&phase!=='cube'||focusedTask&&!turns.length;
  if(pacedWatch()){
    $('mix').textContent=lookForEdge?'Show the piece':watchPaused
      ?(watchStep===watchExample.route.length?'My turn':'Next move'):'Show this move';
    $('mix').disabled=animating;
    $('reset').textContent='Replay move';
    $('reset').hidden=!watchPaused;
  }else $('mix').disabled=false;
  $('cube-game').classList.toggle('focus-task',focusedTask||pacedWatch());
  renderWhiteLayer(inLesson);
  view.draw();
}

function cancel() {
  const active=gesture;
  const captured=orbit?.points;
  gesture=null;
  orbit=null;
  padDrag=null;
  if(active&&canvas.hasPointerCapture(active.id))canvas.releasePointerCapture(active.id);
  if(captured)for(const id of captured.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  clearTimeout(watchTask);
  cancelAnimationFrame(frame);
  cancelAnimationFrame(inputFrame);
  inputFrame=0;
  settleTurn=null;
  preview=null;
  activeMove=null;
  watchPaused=false;
  lookForEdge=false;
  animating=false;
  $('mode').disabled=false;
}
function startLesson(lessonIndex, nextMode='learn') {
  cancel();
  mode=nextMode;
  index=lessonIndex;
  caseIndex=0;
  rehearsalCheckpoint=0;
  phase='ready';
  course=null;
  routeMap.clear();
  assist=false;
  note='';
  transferPrompt='';
  practiceSave=null;
  setupState(item().checkSetup??item().demo?.setup??[]);
  save();
  render();
  introduce();
}
function introduce(){
  const entry=item();
  if(teachingStep()){
    const actions=[['Practise together',()=>watch()]];
    if(index<furthestThree)actions.push(['Try on my own',()=>startPractice()]);
    actions.push(['Map',showCampaign]);
    showMessage(entry.title,stations[index].name,'',actions,'',stationBrief(index,goalPicture(index)));
    return;
  }
  const toy=entry.toy||(mode==='learn'&&smallToys[entry.title]);
  if(toy){
    playToy(toy.kind,index,toy.prompt,()=>startPractice(null,toy.prompt),menu);
    return;
  }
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
    showMessage(entry.title,lessonLabel(),entry.rule,[['Give me a mix',()=>startPractice()],['Map',showCampaign]]);
    return;
  }
  if(mode==='three'&&entry.together){
    showMessage(entry.title,lessonLabel(),entry.rule,[['Practise the full solve',()=>startPractice()],['Watch a full solve',()=>watch()],['Map',showCampaign]]);
    return;
  }
  showMessage(entry.title,lessonLabel(),entry.rule,[['Watch the trick',()=>watch()],['Menu',menu]],entry.pattern);
}
function currentDemonstration(){
  const stage=course?.stages?.[rehearsalCheckpoint];
  if(!stage)return course;
  const start=course.stages[rehearsalCheckpoint-1]?.end??0;
  return {
    setup:[...course.setup,...course.route.slice(0,start)],
    route:course.route.slice(start,stage.end),
    stages:[{...stage,end:stage.end-start}],
    payoff:'Check for this pattern on your cube before moving to the next step.',
  };
}
function cueWatchMove(){
  lookForEdge=false;
  watchPaused=false;
  activeMove=watchExample.route[watchStep];
  const words=turnWords[notation(activeMove)][2];
  note=words+'. Follow the arrow.';
  render();
  canvas.focus();
}
function spotWhiteEdge(sticker){
  if(!sticker)return;
  const piece=cube.filter(s=>s.p.every((v,i)=>v===sticker.p[i]));
  const white=piece.find(s=>s.face==='U');
  if(piece.length===2&&white&&white.n[1]!==1){
    cueWatchMove();
    return;
  }
  note=piece.length===3?'That is a corner. Look for a white piece with two colours.'
    :white?'That white edge is already by yellow. Find the loose one.'
    :'Find the white edge with two colours.';
  render();
}
function matchedPetal(state){
  return state.some(sticker=>{
    if(sticker.face!=='U'||sticker.n[1]!==1||sticker.p.filter(Boolean).length!==2)return false;
    const side=state.find(s=>s.n[1]===0&&s.p.every((v,i)=>v===sticker.p[i]));
    return side&&state.some(s=>s.face===side.face&&s.p.every((v,i)=>v===side.n[i]));
  });
}
function watchResult(before,after,turn){
  if(!teachingStep())return 'Look at where the piece landed.';
  const [was,label]=progressForStep(before,index);
  const [now]=progressForStep(after,index);
  const oldWhite=inspectWhiteLayer(before).layer,newWhite=inspectWhiteLayer(after).layer;
  if(now>was)return now+' of 4 '+label+'. Take a moment to look.';
  if(index===1&&turn.axis===1&&matchedPetal(after))
    return 'The side colour lines up now. Next, turn that face twice.';
  if(index>=3&&oldWhite&&!newWhite)return 'White moved for this turn. It comes back when the pattern is complete.';
  if(index>=3&&!oldWhite&&newWhite)return 'The white layer is back together.';
  if(index<=1&&sameTurn(turn,watchExample.route[watchStep]))return 'One more turn on this side.';
  return watchStep===watchExample.route.length?'Look at the finished pattern.':'Look at the pieces before the next move.';
}
function playWatchMove(turn=activeMove,from=0){
  if(!pacedWatch()||animating||!activeMove||watchPaused||lookForEdge)return;
  $('mix').disabled=true;
  if(!sameTurn(turn,activeMove)){
    animate(turn,from,0,()=>{note='That was a different turn. Try the outline or tap Show this move.';});
    return;
  }
  animate(turn,from,turn.direction*quarter,()=>{
    const before=cube;
    cube=moveCube(cube,turn);
    watchStep++;
    activeMove=null;
    watchPaused=true;
    note=watchResult(before,cube,turn);
    $('announcement').textContent=note;
    queueMicrotask(()=>$('mix').focus());
  });
}
function replayWatchMove(){
  if(!watchPaused||!watchStep)return;
  const turn=watchExample.route[--watchStep];
  cube=moveCube(cube,reverseTurn(turn));
  cueWatchMove();
}
function watch(keepCurrent=false,replayExample=null,replaySnapshot=null){
  cancel();
  const entry=item();
  const example=replayExample??(keepCurrent?currentDemonstration():entry.demo);
  if(!example)return;
  practiceSave=replaySnapshot??(keepCurrent?snapshot():null);
  watchExample=example;
  phase='watch';
  watchStep=0;
  note='';
  setupState(example.setup);
  if(pacedWatch()){
    lookForEdge=index===0&&example===entry.demo;
    if(lookForEdge){
      note='Tap the loose white edge.';
      render();
      canvas.focus();
    }else cueWatchMove();
    return;
  }
  const epoch=entry;
  const next=()=>{
    if(phase!=='watch'||item()!==epoch)return;
    const move=example.route[watchStep];
    if(!move){
      activeMove=null;
      render();
      showMessage('See what changed?',lessonLabel(),example.payoff??epoch.payoff,
        [['My turn',()=>startPractice(practiceSave)],['Watch again',()=>watch(false,example,practiceSave)],['Menu',menu]],
        '',teachingStep()?goalPicture(index):null);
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
function startPractice(prior=null,prompt=''){
  const entry=item();
  const copying=pacedWatch()&&watchPaused&&watchStep===watchExample.route.length;
  cancel();
  practiceSave=null;
  course=caseFor();
  rehearsalCheckpoint=prior?.rehearsalCheckpoint??0;
  phase='cube';
  note='';
  transferPrompt=prior?.transferPrompt??prompt;
  assist=copying||(prior?Boolean(prior.assist||prior.transferPrompt):!prompt&&!entry.solo&&mode==='learn'&&index<=2);
  setupState(prior?.initial??course?.setup??fresh(),prior?.turns??[],prior?.pose??homePose);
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
  if(mode==='three'&&!item().solo){
    const nextCase=caseIndex+1<(item().cases?.length??1);
    if(nextCase){
      showMessage('Nice work!',lessonLabel(),course?.payoff??item().payoff,
        [['Try another case',()=>{caseIndex++;startPractice();}],['Replay case',()=>startPractice()],['Map',showCampaign]],
        '',teachingStep()?goalPicture(index):null);
      return;
    }
    if(teachingStep()){
      showMessage(stations[index].name+' repaired!',lessonLabel(),item().payoff,
        [['Back to the map',showCampaign],['Replay case',()=>startPractice()]]);
    }else showMessage('Ready for a fresh mix?',lessonLabel(),item().payoff,
      [['Light the tower',()=>startLesson(index+1,'three')],['Map',showCampaign]]);
    return;
  }
  if(!item().solo){
    showMessage('You got it!',lessonLabel(),item().payoff,
      [['Next game',()=>startLesson(index+1,mode)],['Play again',()=>startPractice()],['Menu',menu]]);
  }else if(mode==='three'){
    showMessage('The tower is lit!',lessonLabel(),'You solved a fresh 3×3 on your own. The workshop is glowing again.',
      [['Back to the map',showCampaign],['Try a new mix',()=>startLesson(index,'three')]]);
  }else{
    showMessage('You solved a 2×2!',lessonLabel(),'The 3×3 keeps the same corners and adds pieces with two colours. Find where those new pieces go.',
      [['Start 3×3',()=>resumeThree()],['Faster 2×2 tricks',()=>startLesson(0,'faster')],['Time a 2×2 solve',()=>switchMode('speed')],['Menu',menu]]);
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
    const reached=course?.stages?.findLastIndex(stage=>stage.goal(cube));
    if(reached!==undefined&&reached>=rehearsalCheckpoint)rehearsalCheckpoint=reached+1;
    const knownStep=routeAt()?.step;
    const midGroup=item().group&&knownStep!==undefined&&knownStep%item().group!==0;
    if(goal(cube)&&!midGroup){
      phase='won';
      if(mode==='learn')furthest=Math.max(furthest,Math.min(index+1,lessons.length-1));
      if(mode==='learn'&&item().solo)mastered=true;
      if(mode==='three'&&item().solo)masteredThree=true;
      if(mode==='three'&&caseIndex+1>=(item().cases?.length??1))
        furthestThree=Math.max(furthestThree,Math.min(index+1,threeLessons.length-1));
      $('announcement').textContent='Game complete.';
      save();
      advance();
    }else if(assist&&!moveAdvice())note='Undo or retry to get back to the shown case.';
    else if(transferPrompt&&turns.length===2&&!assist)note='Look at what changed. Help can show how the same idea works here.';
  }else if(isSolved(cube)){
    $('announcement').textContent='Cube solved.';
    if(racing()&&timeStart&&!timeEnd)finishSpeed();
  }
  save();
}

function review(){
  if(order()===3){
    const resumeCurrent=()=>{
      if(learning()&&phase==='ready')introduce();
      else if(learning()&&phase==='won')advance();
    };
    const choices=[['Keep playing',resumeCurrent]];
    milestones.slice(0,furthestThree+1).forEach((step,i)=>{
      choices.push([(i+1)+'. '+step.title,()=>startLesson(i,'three')]);
    });
    if(furthestThree>=milestones.length)choices.push(['Full practice',()=>startLesson(milestones.length,'three')]);
    if(furthestThree>milestones.length)choices.push(['Fresh solve',()=>startLesson(milestones.length+1,'three')]);
    showMessage('Review the 3×3 steps','3×3','Choose a step you’ve reached.',choices);
    return;
  }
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
  if(mode==='three'){showCampaign();return;}
  if(racing()&&timeStart&&!timeEnd)interrupted=true;
  const options=[
    ['Keep playing',()=>{if(learning()&&phase==='ready')introduce();else if(learning()&&phase==='won')advance();}],
    ['Review tricks',review],
    ['Play the small puzzles',()=>workshop.enter(true)],
    mode==='free'?['2×2 games',resume]:['Free 2×2',()=>switchMode('free')],
  ];
  if(mode!=='three')options.push(['3×3 training',resumeThree]);
  if(mode!=='learn'&&mode!=='free')options.push(['2×2 games',resume]);
  if(mastered)options.push(['Faster 2×2 tricks',()=>startLesson(0,'faster')],['Time a 2×2 solve',()=>switchMode('speed')]);
  if(masteredThree)options.push(['Time a 3×3 solve',()=>switchMode('speed3')]);
  showMessage('Cube Quest',order()+'×'+order(),'Choose what to play.',options);
}
function help(){
  const routes=[['Watch this case',()=>watch(true)],['Guide my moves',()=>{
      assist=true;
      const advice=moveAdvice();
      note=advice?(advice.clue??'Follow the glowing sticker.'):'Undo to your last match, or use Retry.';
      save();
      render();
    }],['Keep trying',()=>{}]];
  if(item().protectWhite&&!inspectWhiteLayer(cube).layer)
    routes.splice(2,0,['Restore white',restoreWhite]);
  if(teachingStep()&&index>1&&!routeAt())
    routes.splice(1,0,['Restart with help',()=>{
      startPractice();
      assist=true;
      save();
      render();
    }]);
  showMessage('Help with this case',lessonLabel(),course?.clue??item().rule,routes,course?.pattern??item().pattern,
    teachingStep()?goalPicture(index):null);
}
function restoreWhite(){
  let position=play(initial,base());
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

function resumeTrack(state,nextMode){
  if(!state){startLesson(0,nextMode);return;}
  cancel();
  index=state.index;
  mode=nextMode;
  caseIndex=Number.isInteger(state.caseIndex)?clamp(state.caseIndex,0,(item().cases?.length??1)-1):0;
  phase=state.phase;
  assist=state.assist;
  course=caseFor();
  rehearsalCheckpoint=state.rehearsalCheckpoint??0;
  note='';
  transferPrompt=state.transferPrompt??'';
  setupState(state.initial,state.turns,state.pose);
  prepareMap();
  save();
  render();
  if(phase==='ready')introduce();
  else if(phase==='won')advance();
}
const resume=()=>resumeTrack(lessonSave,'learn');
const resumeThree=()=>resumeTrack(lastThree,'three');

function switchMode(next){
  cancel();
  save();
  mode=next;
  phase='cube';
  note='';
  transferPrompt='';
  interrupted=false;
  timeStart=0;
  timeEnd=0;
  if(racing())setupState(fresh());
  else setupState(freeSave?.initial??[],freeSave?.turns??[],freeSave?.pose??homePose);
  save();
  render();
}
function mix(mixed) {
  cancel();
  phase='cube';
  note='';
  setupState(mixed?fresh():[]);
  save();
  render();
}
function finishSpeed(){
  timeEnd=performance.now()-timeStart;
  if(!interrupted){
    if(order()===3)threeScore=[timeEnd,...threeScore].slice(0,40);
    else score=[timeEnd,...score].slice(0,40);
  }
  const scores=order()===3?threeScore:score;
  phase='won';
  const detail=interrupted?'This mix counted as practice.':'Solved in '+formatTime(timeEnd)+'. Best '+formatTime(Math.min(...scores))+'.';
  const race=mode;
  showMessage('Cube solved!',order()+'×'+order()+' Speed',detail,
    [['New mix',()=>switchMode(race)],['Menu',menu]]);
}

function animate(turn,from,target,done,interruptible=false){
  animating=true;
  $('mode').disabled=true;
  const start=performance.now();
  const duration=reduced.matches?0:(phase==='watch'?280:from?105:150);
  const finishAnimation=()=>{
    cancelAnimationFrame(frame);
    settleTurn=null;
    preview=null;
    animating=false;
    $('mode').disabled=false;
    done?.();
    render();
  };
  if(interruptible)settleTurn=finishAnimation;
  const tick=time=>{
    const progress=duration?clamp((time-start)/duration,0,1):1;
    preview={...turn,angle:from+(target-from)*(1-(1-progress)**3)};
    if(progress<1){
      view.draw();
      frame=requestAnimationFrame(tick);
      return;
    }
    finishAnimation();
  };
  frame=requestAnimationFrame(tick);
}
function turnLayer(turn,from=0,undo=false,manual=false) {
  if(pacedWatch()){
    playWatchMove(turn,from);
    return;
  }
  if(animating||phase!=='cube'||card.open)return;
  if(racing()&&!timeStart)timeStart=performance.now();
  animate(turn,from,turn.direction*quarter,()=>finish(moveCube(cube,turn),turn,undo),manual);
}

restore();
const view=new CubeView(canvas,()=>({
  cube,pose,preview,guide:guideTurn(),order:order(),marks:marks(),
  stickerFocus:mode==='three'&&index<milestones.length&&['ready','cube','watch'].includes(phase)
    ? focusedStickers(cube,index):null,
}));
function showCube(){
  $('adventure').hidden=true;
  $('workshop').hidden=true;
  $('cube-game').hidden=false;
  document.title='Cube Quest';
}
const adventure=createCampaign(enterStation);
function showCampaign(){
  if(card.open)card.close();
  if(gesture||orbit){
    const waiting=[watchPaused,lookForEdge,activeMove];
    cancel();
    [watchPaused,lookForEdge,activeMove]=waiting;
  }
  tilt?.stop();
  padDrag=null;
  $('tilt-status').hidden=true;
  $('workshop').hidden=true;
  $('cube-game').hidden=true;
  $('adventure').hidden=false;
  adventure.show(furthestThree,masteredThree);
  document.title='Cube Quest · Workshop map';
  $('map-title').focus();
}
function enterStation(stationIndex){
  if(stationIndex>furthestThree)return;
  const target=stationIndex===milestones.length?Math.min(milestones.length+1,furthestThree):stationIndex;
  showCube();
  if(mode==='three'&&index===target&&phase==='watch'){render();return;}
  if(lastThree?.index===target&&lastThree.phase!=='won')resumeThree();
  else startLesson(target,'three');
}
const workshop=createWorkshop(()=>{
  showCube();
  resumeThree();
});
const portrait=matchMedia('(orientation: portrait)');
let reopenCard=false;
function orientScreen(){
  document.body.classList.toggle('portrait-only',portrait.matches);
  $('rotate-screen').hidden=!portrait.matches;
  tilt?.reset();
  if(portrait.matches){
    padDrag=null;
    if(orbit){for(const id of [...orbit.points.keys()])endOrbit(id);}
    if(gesture)cancelGesture({pointerId:gesture.id});
  }
  if(portrait.matches&&card.open){
    reopenCard=true;
    card.close();
  }else if(!portrait.matches&&reopenCard){
    reopenCard=false;
    if(!$('cube-game').hidden&&!card.open)card.showModal();
  }
}
portrait.addEventListener('change',orientScreen);
const lock=$('landscape-lock');
lock.hidden=typeof screen.orientation?.lock!=='function';
lock.onclick=async()=>{
  try{
    if(!document.fullscreenElement&&document.documentElement.requestFullscreen)
      await document.documentElement.requestFullscreen();
    await screen.orientation.lock('landscape');
  }catch{
    lock.hidden=true;
  }
};
tilt=createTilt($('tilt'),$('tilt-status'),{
  read:()=>pose,
  write:next=>{pose=next;drawInput();},
  blocked:()=>Boolean(gesture||orbit||padDrag)||animating||card.open||portrait.matches||$('cube-game').hidden,
});
$('home-view').onclick=()=>{
  pose={...homePose};
  tilt.reset();
  view.draw();
  save();
};
showCampaign();
orientScreen();
$('goal').onclick=()=>{
  if(teachingStep()&&phase==='cube')
    showMessage(item().title,lessonLabel(),item().rule,[['Back to the cube',()=>{canvas.focus();}]],'',goalPicture(index));
};

function drawInput(){
  if(inputFrame)return;
  inputFrame=requestAnimationFrame(()=>{
    inputFrame=0;
    view.draw();
  });
}

canvas.addEventListener('pointerdown', event => {
  if(event.button!==0&&event.button!==2)return;
  settleTurn?.();
  if(animating||orbit||padDrag||card.open||(phase!=='cube'&&!pacedWatch()))return;
  if(inputFrame){
    cancelAnimationFrame(inputFrame);
    inputFrame=0;
    view.draw();
  }
  const start = view.point(event);
  if(gesture){
    if(event.pointerType!=='touch'||gesture.type!=='touch')return;
    const points=new Map([[gesture.id,gesture.latest],[event.pointerId,start]]);
    orbit={points, origin:orbitCenter(points), pose:{...pose}};
    gesture=null;
    preview=null;
    canvas.setPointerCapture(event.pointerId);
    view.draw();
    return;
  }
  const sticker=event.button===2?null:view.pick(start);
  gesture = { id: event.pointerId, type:event.pointerType, start, latest:start, sticker, pose: { ...pose }, drag: null, travel: 0 };
  tilt.reset();
  canvas.setPointerCapture(event.pointerId);
});

function orbitCenter(points){
  const [a,b=a]=points.values();
  return [(a[0]+b[0])/2,(a[1]+b[1])/2];
}
function orbitPose(origin,offset,speed){
  return {yaw:origin.yaw-offset[0]*speed,pitch:boundPitch(origin.pitch+offset[1]*speed)};
}
const pad=$('orbit-pad');
function turnView(){
  pose={...pose,yaw:pose.yaw-Math.PI/2};
  tilt.reset();
  drawInput();
  save();
}
pad.addEventListener('pointerdown',event=>{
  if(event.button!==0||gesture||orbit||padDrag||card.open)return;
  settleTurn?.();
  if(card.open||animating)return;
  tilt.reset();
  padDrag={id:event.pointerId,start:view.point(event),pose:{...pose},moved:false};
  pad.setPointerCapture(event.pointerId);
});
function movePad(event){
  if(padDrag?.id!==event.pointerId)return;
  const delta=distance(view.point(event),padDrag.start);
  if(!padDrag.moved&&Math.hypot(...delta)<5)return;
  padDrag.moved=true;
  pose=orbitPose(padDrag.pose,delta,.022);
  drawInput();
}
pad.addEventListener('pointermove',movePad);
pad.addEventListener('pointerup',event=>{
  if(padDrag?.id!==event.pointerId)return;
  movePad(event);
  const moved=padDrag.moved;
  padDrag=null;
  if(moved){tilt.reset();save();}
  else turnView();
});
function cancelPad(event){
  if(padDrag?.id!==event.pointerId)return;
  padDrag=null;
  tilt.reset();
  save();
}
pad.addEventListener('pointercancel',cancelPad);
pad.addEventListener('lostpointercapture',cancelPad);
pad.onclick=event=>{if(event.detail===0&&!padDrag&&!gesture&&!orbit&&!card.open)turnView();};
function updateGesture(event) {
  if(orbit?.points.has(event.pointerId)){
    orbit.points.set(event.pointerId,view.point(event));
    pose=orbitPose(orbit.pose,distance(orbitCenter(orbit.points),orbit.origin),.015);
    drawInput();
    return;
  }
  if (!gesture || gesture.id !== event.pointerId) return;
  gesture.latest=view.point(event);
  const offset = distance(gesture.latest, gesture.start);
  if (!gesture.sticker) {
    pose=orbitPose(gesture.pose,offset,.013);
  } else {
    if(pacedWatch()&&(lookForEdge||watchPaused))return;
    if (!gesture.drag && Math.hypot(...offset) >= 7) gesture.drag = dragForSticker(gesture.sticker, offset);
    if (!gesture.drag) return;
    const { turn, vector, distance:fullTurn } = gesture.drag;
    gesture.travel=clamp(dot(offset,vector)/fullTurn,-1,1);
    preview={...turn,angle:turn.direction*quarter*gesture.travel,held:true};
  }
  drawInput();
}

canvas.addEventListener('pointermove', updateGesture);
canvas.addEventListener('contextmenu',event=>event.preventDefault());
canvas.addEventListener('pointerup', event => {
  if(orbit?.points.has(event.pointerId)){updateGesture(event);endOrbit(event.pointerId);return;}
  if (!gesture || gesture.id !== event.pointerId) return;
  updateGesture(event);
  const tap=lookForEdge&&Math.hypot(...distance(view.point(event),gesture.start))<10;
  const { drag, travel, sticker } = gesture;
  gesture = null;
  if(tap){spotWhiteEdge(sticker);return;}
  if (!sticker) save();
  if (!drag) return;
  const from = preview?.angle || 0;
  if(Math.abs(travel)>=.30)turnLayer(travel>0?drag.turn:reverseTurn(drag.turn),from,false,true);
  else animate(drag.turn,from,0,undefined,!pacedWatch());
});

function endOrbit(id){
  orbit.points.delete(id);
  if(!orbit.points.size){
    orbit=null;
    tilt.reset();
    save();
  }else{
    orbit.origin=orbitCenter(orbit.points);
    orbit.pose={...pose};
  }
}
function cancelGesture(event) {
  if(orbit?.points.has(event.pointerId)){endOrbit(event.pointerId);return;}
  if (!gesture || event.pointerId !== gesture.id) return;
  const turn = gesture.drag?.turn;
  gesture = null;
  if (turn && preview) animate(turn,preview.angle,0,undefined,!pacedWatch());
  else save();
}
canvas.addEventListener('pointercancel', cancelGesture);
canvas.addEventListener('lostpointercapture', cancelGesture);

canvas.addEventListener('keydown', event => {
  const name = event.key.toUpperCase();
  if (Object.hasOwn(faces, name) && !event.metaKey && !event.altKey && !event.ctrlKey) {
    event.preventDefault();
    if (!gesture && !orbit && !event.repeat) turnLayer(faceTurn(name, event.shiftKey));
    return;
  }
  const delta = { ArrowUp: [0, .25], ArrowDown: [0, -.25], ArrowLeft: [.3, 0], ArrowRight: [-.3, 0] }[event.key];
  if (!delta || gesture || orbit) return;
  event.preventDefault();
  pose.yaw += delta[0];
  pose.pitch = boundPitch(pose.pitch + delta[1]);
  view.draw();
  save();
});

$('mode').onclick=showCampaign;
$('mix').onclick=()=>{
  if(mode==='free')mix(true);
  else if(racing())switchMode(mode);
  else if(pacedWatch()){
    if(animating)return;
    if(lookForEdge)cueWatchMove();
    else if(watchPaused){
      if(watchStep===watchExample.route.length)startPractice(practiceSave);
      else cueWatchMove();
    }else playWatchMove();
  }
  else if(phase==='watch')startPractice(practiceSave);
  else if(phase==='ready')introduce();
  else if(phase==='won')advance();
  else help();
};
$('reset').onclick=()=>{
  if(mode==='free')mix(false);
  else if(racing())switchMode(mode);
  else if(pacedWatch())replayWatchMove();
  else startPractice(item().solo?{initial,turns:[],assist:false}:null,transferPrompt);
};
$('undo').onclick=()=>{
  if(!gesture&&turns.length&&!$('undo').hidden)turnLayer(reverseTurn(turns.at(-1)),0,true);
};
card.addEventListener('cancel',event=>event.preventDefault());
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&racing()&&timeStart&&!timeEnd)interrupted=true;
});
setInterval(updateClock,100);
window.addEventListener('pagehide',save);
