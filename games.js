import { dot, faceTurn, moveCube, reverseTurn, scramble, solved, isSolved } from './cube.js';

const sameColor = {U:'D', D:'U', F:'F', B:'B', L:'R', R:'L'};
const setupPose = [-1, 0, 1].flatMap(layer => [{axis:2,layer,direction:1},{axis:2,layer,direction:1}]);
export const playMoves = (turns, cube=learningCube()) => turns.reduce(moveCube, cube);
export const learningCube = () => setupPose.reduce(moveCube, solved());
const moves = notation => notation.trim().split(/\s+/).filter(Boolean).flatMap(token => {
  const turn = faceTurn(token[0], token.endsWith("'"));
  return token.endsWith('2') ? [turn, turn] : [turn];
});
export const invert = turns => [...turns].reverse().map(reverseTurn);
export const stateKey = cube => cube.map(s => s.face+':'+s.p.join(',')+':'+s.n.join(',')).sort().join('|');
const edge = p => p.filter(Boolean).length===2;
const corner = p => p.every(Boolean);
const nFace = {U:[0,1,0],D:[0,-1,0],F:[0,0,1],B:[0,0,-1],L:[-1,0,0],R:[1,0,0]};
const matches = s => dot(s.n, nFace[sameColor[s.face]])===1;
const petals = cube => cube.filter(s => s.face==='U' && s.n[1]===1 && edge(s.p)).length;
const cross = cube => cube.filter(s => s.p[1]===-1 && edge(s.p)).every(matches);
const bottom = cube => cube.filter(s => s.p[1]===-1).every(matches);
const middle = cube => cube.filter(s => s.p[1]<=0).every(matches);
const roofCross = cube => middle(cube) && cube.filter(s => s.n[1]===1 && edge(s.p)).every(s=>s.face==='D');
const roofEdges = cube => middle(cube) && cube.filter(s => edge(s.p)).every(matches);
const roofCorners = cube => roofEdges(cube) && cube.filter(s => s.p[1]===1 && corner(s.p))
  .every(s => dot(s.p, nFace[sameColor[s.face]])===1);

const daisy = 'F2 R2 B2 L2';
const park = 'L2 B2 R2 F2';
const lift = "R U R' U'";
const right = "U R U' R' U' F' U F";
const left = "U' L' U L U F U' F'";
const roof = "F R U R' U' F'";
const swap = "R U R' U R U2 R' U";
const cycle = "U R U' L' U R' U' L";
const twist = "R' D' R D";
const repeat = (phrase,n) => Array(n).fill(phrase).join(' ');
const yaw = (phrase, sides) => phrase.replace(/[FRBL]/g, face=>sides['FRBL'.indexOf(face)]);
const match = (target, question, options) => ({target:[...target],question,options:options.map(option=>[...option])});
const wheel = { type:'wheel', question:'Spin the row. Park green above green.' };
const petalsActivity = match('UF','Find the petal marked white and green.',['UL','UF','DF']);
const cornerActivity = match('UFL','Find the cargo that fits all three colours.',['UFR','DFL','UFL']);
const cornerSlot = match('DFL','Find the corner that belongs here.',['DFL','UFL','DFR']);
const bridgeEdge = match('FL','Tap the edge that fits both colours.',['DL','FL','FR']);
const turnFace = match('D','Which sticker needs to face up?',['F','L','D']);
const crossShape = {question:'Which shape lights all four sides?',target:'cross',options:['line','cross','el'],pattern:true};
const path = (title,instruction,sequence,goal,activity=null) => {
  const route=moves(sequence);
  return {title,instruction,route,setup:invert(route),goal,activity};
};
const caseAt = (title,instruction,start,sequence,goal,activity=null) =>
  ({...path(title,instruction,sequence,goal,activity),setup:moves(start)});
const rescuePetals='F2 R U B';
const turnsAtRoof = [];
for(const a of [2,4]) for(const b of [2,4]) for(const c of [0,2,4]) for(const d of [0,2,4]) {
  const sequence=[a,b,c,d].map(n=>repeat(twist,n)+' U').join(' ');
  const game=path('Turn the lanterns','Keep the same front. Finish each group before moving the top.',sequence,isSolved,turnFace);
  const initial=playMoves(game.setup);
  if(roofCorners(initial)&&!isSolved(initial))turnsAtRoof.push({game,sequence});
}
const cornerTurns = turnsAtRoof[0];
const stages = [
  {name:'Match the white cross', goal:cross},
  {name:'Fit the white corners', goal:bottom},
  {name:'Build the middle', goal:middle},
  {name:'Make a yellow cross', goal:roofCross},
  {name:'Match the top edges', goal:roofEdges},
  {name:'Place the top corners', goal:roofCorners},
  {name:'Turn the yellow corners', goal:isSolved},
];

function fullRoute(second) {
  const groups=[park,second ? yaw(repeat(lift,3),'RBLF') : repeat(lift,3),second?left:right,roof,swap,cycle,
    turnsAtRoof[second?1:0].sequence];
  const steps=groups.map(moves);
  const route=steps.flat();
  const full={route,setup:invert(route),goal:isSolved,stages:stages.map((stage,i)=>({...stage,end:steps.slice(0,i+1).flat().length}))};
  return full;
}

export const games = [
  path('Colour Carousel','On the cube, slide the top until the side colours match.',"U'",isSolved,wheel),
  caseAt('Petal Hunt','Bring the last white petal up to the yellow centre.',daisy+" F'",'F',cube=>petals(cube)===4,petalsActivity),
  {
    ...path('Petal Parking','Bring up the white petals, then park them under their matching colours.',rescuePetals+" U' "+park,cross,wheel),
    setup:[...moves(daisy+' U'),...invert(moves(rescuePetals))],
  },
  {...caseAt('Flower Finish','Make a white cross underneath. Match all four side colours.',daisy+' U2 D','U2 '+park,cross),solo:true},
  path('Corner Cargo','Fit the white corner in its three-colour home.',lift,bottom,cornerActivity),
  path('Corner Lift','Follow the four-turn loop until the corner fits.',repeat(lift,3),bottom,cornerActivity),
  path('Corner Rescue','Find the corner’s home and get it back in.',yaw(repeat(lift,5),'RBLF'),bottom),
  path('Right Bridge','Fit the two-colour edge in the slot on the right.',right,middle,bridgeEdge),
  path('Left Bridge','Fit the two-colour edge in the slot on the left.',left,middle,match('FR','Find the two colours that belong on this bridge.',['FR','DF','FL'])),
  path('Bridge Builder','Finish the middle without breaking the white layer.',right+' '+yaw(left,'LFRB'),middle),
  path('Signal Line','Turn the yellow line into a yellow cross.',roof,roofCross,crossShape),
  path('Signal Switch','Make the cross and keep the bottom layers solved.',roof+' U '+roof,roofCross,crossShape),
  path('Colour Parade','Line up the top edges with their side centres.',swap,roofEdges,wheel),
  path('Find the Homes','Put each corner between its three matching colours.',cycle,roofCorners,cornerSlot),
  cornerTurns.game,
  {title:'The Whole Route',instruction:'Start with the white cross.',...fullRoute(false)},
  {title:'Another Trip',instruction:'Start with the white cross. Ask for a glow if you get stuck.',...fullRoute(true),hideGuide:true},
  {title:'Your First Solve',instruction:'Mix to solved. Start with the white cross and find your way from there.',route:[],setup:[],goal:isSolved,solo:true,fresh:true},
];
export const setupForGame = (game, random) => game.fresh ? scramble(24, random) : game.setup;
