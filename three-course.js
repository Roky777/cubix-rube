import { isSolved, rotate } from './cube.js';
import { playMoves } from './games.js';
import { inverse, parse } from './pocket.js';

const reference=playMoves([]);
const sideNames='FRBL';
const yaw=(text,side)=>text.replace(/[FRBL]/g, f=>sideNames[(sideNames.indexOf(f)+side)%4]);
const key=v=>v.join(',');
const edge=p=>p.filter(Boolean).length===2;
const corner=p=>p.every(Boolean);
const matchNormals=new Map(reference.map(s=>[s.face,key(s.n)]));
const matches=s=>key(s.n)===matchNormals.get(s.face);
const daisy=cube=>cube.filter(s=>s.face==='U'&&edge(s.p)&&s.n[1]===1).length===4;
const whiteCross=cube=>cube.every(s=>s.p[1]!==-1||!edge(s.p)||matches(s));
const whiteLayer=cube=>cube.every(s=>s.p[1]!==-1||matches(s));
const twoLayers=cube=>cube.every(s=>s.p[1]===1||matches(s));
const topCross=cube=>twoLayers(cube)&&cube.every(s=>s.n[1]!==1||!edge(s.p)||s.face==='D');
const topFace=cube=>twoLayers(cube)&&cube.every(s=>s.n[1]!==1||s.face==='D');
const cornersHome=cube=>topFace(cube)&&cube.every(s=>s.p[1]!==1||!corner(s.p)||matches(s));

const flower='F2 R2 B2 L2';
const dropLeft="U' L' U L";
const dropRight="U R U' R'";
const insertRight="U R U' R' U' F' U F";
const insertLeft="U' L' U L U F U' F'";
const topFlower="F U R U' R' F'";
const fish="R U R' U R U2 R'";
const cornerSwap="R' F R' B2 R F' R' B2 R2 U'";
const edgeLeft="F2 U L R' F2 L' R U F2";
const edgeRight="F2 U' L R' F2 L' R U' F2";

function scenario(name,clue,solution,goal,end=[],pattern=''){
  const route=parse(solution);
  return {name,clue,route,setup:[...end,...inverse(route)],goal,pattern};
}
function rotateTurn(turn){
  const axis=[0,0,0];
  axis[turn.axis]=1;
  const normal=rotate(axis,1,-Math.PI/2).map(v=>Math.round(v)||0);
  const next=normal.findIndex(Boolean);
  return {axis:next,layer:turn.layer*normal[next],direction:turn.direction*normal[next]};
}
function stage(goal,keyText,rule,payoff,cases,extra={}){
  const example=cases[0];
  const demo={...example,setup:example.setup.map(rotateTurn),route:example.route.map(rotateTurn),pattern:''};
  return {goal,title:keyText,rule,payoff,demo,practice:example,cases,...extra};
}
const dCase=(name,clue,solution)=>scenario(name,clue,solution,daisy,parse(flower));
const d1=dCase('One white petal','Slide the last white petal up beside the yellow centre.',"F'");
const d2=dCase('Petal underneath','Drag beside the cube to peek underneath. Find the missing petal.','R2');
const d3=dCase('Clear a petal spot','Look for an open spot. Slide the top if a petal is already in the way.','F2 R U B');

const c1=scenario('Match all four petals','Match one petal and send it underneath. Repeat for the other three.','U '+flower,whiteCross);
const c2=scenario('Try from another side','Park all four white edges underneath their matching colours.','U2 '+yaw(flower,1),whiteCross);
const singlePetal={
  ...c1,name:'Send one petal down',clue:'Match one petal to its side centre. Turn that side twice.',
  route:c1.route.slice(0,3),
  goal:cube=>progressForStep(cube,1)[0]>=1,
  payoff:'One white edge is underneath, with both colours matched.',
};

const w1=scenario('Corner on the right','Find the corner’s home using all three colours. Bring the corner down into it.',dropRight,whiteLayer,[],dropRight);
const w2=scenario('Corner on the left','The corner comes in from the other side. Check the two side colours when it lands.',dropLeft,whiteLayer,[],dropLeft);
const w3=scenario('White points up','Find the white sticker on top. Move the corner so you can fit it from the side.',"F U' F' U2 "+dropLeft,whiteLayer);

const m1=scenario('Edge goes right','Find an edge without yellow. Match the front colour, then look right.',insertRight,twoLayers,[],insertRight);
const m2=scenario('Edge goes left','Match the front colour. Check that the other colour points to a home on the left.',insertLeft,twoLayers,[],insertLeft);
const m3=scenario('Edge is trapped','The piece is stuck in the middle. Move it upstairs, then insert it in its home.',
  insertRight+' U2 '+insertRight,twoLayers);

function selectPatterns(name,clues,alg,goal,category,align=false){
  const moves=[0,1,2,3].map(i=>yaw(alg,i));
  const actions=align?['','U ',"U' ",'U2 '].flatMap(prefix=>moves.map(move=>prefix+move)):moves;
  const wanted=new Set(clues.map(([id])=>id));
  let combinations=[''];
  const samples=new Map();
  for(let count=0;count<3 && samples.size<clues.length;count++){
    combinations=combinations.flatMap(path=>actions.map(move=>path?path+' '+move:move));
    for(const sequence of combinations){
      const initial=playMoves(inverse(parse(sequence)));
      if(goal(initial))continue;
      const id=category(initial);
      if(wanted.has(id)&&!samples.has(id))samples.set(id,sequence);
    }
  }
  return clues.map(([id,label,clue])=>{
    if(!samples.has(id))throw new Error(name+' has no case '+id);
    return scenario(label,clue,samples.get(id),goal);
  });
}
const upCount=(cube,filter)=>cube.filter(s=>s.n[1]===1&&s.face==='D'&&filter(s.p)).length;
function edgeShape(cube){
  const spots=cube.filter(s=>s.n[1]===1&&s.face==='D'&&edge(s.p)).map(s=>s.p);
  if(!spots.length)return 'dot';
  return spots.length===2&&spots[0][0]+spots[1][0]===0&&spots[0][2]+spots[1][2]===0?'line':'el';
}
const yellowCross=selectPatterns('Yellow cross',[
  ['line','Yellow line','Find the line through the centre. Keep the yellow corners out of this check.'],
  ['el','Yellow L','Find the two yellow arms that touch at the centre. Check the shape again after the move.'],
  ['dot','Yellow dot','There are no yellow arms yet. Make a new shape, then check again.'],
],topFlower,topCross,edgeShape);
const yellowFace=selectPatterns('Yellow face',[
  [1,'One yellow corner','Find the one corner already facing up. Look for the fish in Help if you need it.'],
  [2,'Two yellow corners','Count only the corners. Check which side the other yellow stickers face.'],
  [0,'No yellow corners','Find a yellow corner facing sideways. Help shows how to hold this case.'],
],fish,topFace,c=>upCount(c,corner));
function positions(cube,type){
  return new Set(cube.filter(s=>s.p[1]===1&&type(s.p)&&!matches(s)).map(s=>key(s.p)));
}
function cornerShape(cube){
  const bad=[...positions(cube,corner)].map(p=>p.split(',').map(Number));
  if(bad.length!==2)return 'other';
  return bad[0][0]===bad[1][0]||bad[0][2]===bad[1][2]?'side':'diagonal';
}
const yellowHomes=selectPatterns('Yellow homes',[
  ['side','Neighbours switched','Find the two correct corners and hold them at the back like tail lights.'],
  ['diagonal','Corners across from each other','Find the correct corners across the square. Use a swap, then look for a matching pair at the back.'],
],cornerSwap,cornersHome,cornerShape,true);
const lastEdges=[
  scenario('Three edges move left','Find the side already solved. Keep it at the back.',edgeLeft,isSolved,[],edgeLeft),
  scenario('Three edges move right','Keep the solved side at the back. Check where the edge in front belongs.',edgeRight,isSolved,[],edgeRight),
  scenario('Four edges out of place','There is no solved side. Cycle once, then find the new solved side.',
    edgeLeft+' '+yaw(edgeLeft,1),isSolved,[],edgeLeft),
];

const protect={showWhite:true,protectWhite:true};
export const milestones=[
  stage(daisy,'Make a daisy','Find the white pieces with two colours. Move them beside the yellow centre.',
    'Four white edges surround the yellow centre.',[d1,d2,d3],
    {demo:dCase('Lift a white edge','Find the edge with two colours. Watch it land beside yellow.','R')}),
  stage(whiteCross,'Make the white cross','Match the side colour of each petal, then turn that face twice.',
    'The white cross is underneath. All four of its edges match the side centres.',[singlePetal,c1,c2]),
  stage(whiteLayer,'Fit the white corners','A corner has three colours. Match its home before you move it down.',
    'Four white corners and the white cross are in place. The bottom row on each side matches its centre.',[w1,w2,w3],{showWhite:true}),
  stage(twoLayers,'Build the middle layer','Choose a top edge without yellow. Match the front colour and choose left or right.',
    'Both bottom layers are solved. The white layer stayed together.',[m1,m2,m3],protect),
  stage(topCross,'Make the yellow cross','Look only at the four edge spots. Find a dot, a line or an L.',
    'All four yellow edge stickers face up. They can be in different side positions.',yellowCross,protect),
  stage(topFace,'Turn yellow corners up','Count the yellow corners pointing up, then look at the side-facing ones.',
    'Every yellow sticker faces up. Look around the sides to see which pieces still have to move.',yellowFace,protect),
  stage(cornersHome,'Put yellow corners in place','Look for corners whose side stickers match their centres.',
    'The yellow corners match both of their side colours. Only edges can still be out of place.',yellowHomes,protect),
  stage(isSolved,'Put yellow edges in place','Find a completed side if you have one. Keep it at the back while the other edges move.',
    'All six faces are solved. The yellow corners and the two lower layers are still in place.',lastEdges,protect),
];

const rehearsalSetup="F' D' B' L U' L' U' R' F R' D' R B' R D' R F U' L' F' R' U' F' U";
const rehearsalSteps=[
 "B B R F' B R' B' L U' F",
 "U U F F U R R B B U L L",
 "U R U' R' U U' R' U R U' L' U L U' B' U B",
 "U U F U' F' U' L' U L U R U' R' U' F' U F U L U' L' U' B' U B U R U' R' U' F' U F U B U' B' U' R' U R U U U B U' B' U' R' U R",
 "F U R U' R' F' F U R U' R' F' B U L U' L' B'",
 "F U F' U F U U F'",
 "U R' F R' B B R F' R' B B R R U'",
 "L L U' B F' L L B' F U' L L",
];
function rehearsal(side){
  const route=[];
  const stages=rehearsalSteps.map((sequence,i)=>{
    route.push(...parse(yaw(sequence,side)));
    return {name:milestones[i].title,goal:milestones[i].goal,end:route.length};
  });
  return {name:'Run through all eight steps',setup:parse(yaw(rehearsalSetup,side)),route,stages,goal:isSolved};
}
export const threeLessons=[
  ...milestones,
  {title:'Connect all eight steps',rule:'Use the eight checkpoints on the same cube. Watch a full solve or try the first step.',
    payoff:'You reached all eight checkpoints on one cube.',tryText:'Start with a daisy. Help can show the next turn in this practice mix.',
    demo:rehearsal(0),practice:rehearsal(1),together:true,showWhite:true},
  {title:'Solve a fresh 3×3',rule:'Start with a daisy, then use the eight steps you practised.',
    tryText:'Your own solve. Take as much time as you need.',solo:true},
];

export function progressForStep(cube,step){
  if(step===0)return [cube.filter(s=>s.face==='U'&&s.n[1]===1&&edge(s.p)).length,'white petals'];
  if(step===4)return [upCount(cube,edge),'yellow edges up'];
  if(step===5)return [upCount(cube,corner),'yellow corners up'];
  const config={
    1:[-1,edge,'white edges matched'],
    2:[-1,corner,'white corners in place'],
    3:[0,edge,'middle edges matched'],
    6:[1,corner,'yellow corners matched'],
    7:[1,edge,'yellow edges matched'],
  }[step];
  if(!config)return [0,''];
  const [layer,kind,label]=config;
  const groups=new Map();
  for(const sticker of cube){
    if(sticker.p[1]!==layer||!kind(sticker.p))continue;
    const slot=key(sticker.p);
    groups.set(slot,(groups.get(slot)??true)&&matches(sticker));
  }
  return [[...groups.values()].filter(Boolean).length,label];
}

export function focusedStickers(cube,step){
  const whiteEdges=new Set();
  const whiteCorners=new Set();
  const yellowEdges=new Set();
  for(const sticker of cube){
    if(sticker.face==='U'){
      if(edge(sticker.p))whiteEdges.add(key(sticker.p));
      if(corner(sticker.p))whiteCorners.add(key(sticker.p));
    }
    if(sticker.face==='D'&&edge(sticker.p))yellowEdges.add(key(sticker.p));
  }
  const center=p=>p.filter(Boolean).length===1;
  return ({p,n,face})=>{
    if(step===0)return face==='D'&&center(p)||face==='U'&&edge(p);
    if(step===1)return center(p)||whiteEdges.has(key(p));
    if(step===2)return center(p)||whiteEdges.has(key(p))||whiteCorners.has(key(p));
    if(step===3)return p[1]===-1||center(p)||edge(p)&&!yellowEdges.has(key(p));
    if(step===4)return n[1]===1&&(center(p)||edge(p));
    if(step===5)return face==='D';
    if(step===6)return center(p)||p[1]===1&&corner(p);
    if(step===7)return center(p)||p[1]===1&&edge(p);
    return true;
  };
}
