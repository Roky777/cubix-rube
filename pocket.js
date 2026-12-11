import { faceTurn, isSolved, moveCube, reverseTurn, scramble, solved } from './cube.js';

export const play = (moves, cube=pocket()) => moves.reduce(moveCube,cube);
export const inverse = moves => [...moves].reverse().map(reverseTurn);
export const stateKey = cube => cube.map(s=>s.face+':'+s.p.join(',')+':'+s.n.join(',')).sort().join('|');
export const parse = text => text.trim().split(/\s+/).filter(Boolean).flatMap(token=>{
  const turn=faceTurn(token[0],token.endsWith("'"));
  return token.endsWith('2')?[turn,turn]:[turn];
});
const repeat = (text,n) => Array(n).fill(text).join(' ');
const around = (text,sides) => text.replace(/[FRBL]/g,face=>sides['FRBL'.indexOf(face)]);
export const pocket = () => {
  const flip=[-1,1].flatMap(layer=>[{axis:2,layer,direction:1},{axis:2,layer,direction:1}]);
  return play(flip,solved(2));
};
const reference=pocket();
const positionKey = s => s.p.join(',')+':'+s.n.join(',');
const colorsByPosition=new Map(reference.map(s=>[positionKey(s),s.face]));
const colorByCorner=new Map();
for(const sticker of reference){
  const key=sticker.p.join(',');
  colorByCorner.set(key,[...(colorByCorner.get(key)??[]),sticker.face]);
}
const isColorCorrect=s=>colorsByPosition.get(positionKey(s))===s.face;
const bottom=cube=>cube.every(s=>s.p[1]!==-1||isColorCorrect(s));
export function inspectWhiteLayer(cube){
  const white=cube.filter(s=>s.n[1]===-1).map(s=>s.face);
  const sides=[[2,1],[0,1],[2,-1],[0,-1]].map(([axis,sign])=>
    cube.filter(s=>s.p[1]===-1&&s.n[axis]===sign).map(s=>s.face));
  const face=(white.length===4||white.length===9)&&white.every(color=>color==='U');
  return {white,sides,face,layer:face&&sides.every(row=>row.every(color=>color===row[0]))};
}
const topInPlace=cube=>bottom(cube)&&cube.every(s=>colorByCorner.get(s.p.join(',')).includes(s.face));
const topYellow=cube=>cube.every(s=>s.n[1]!==1||s.face==='D');
const at=(cube,p)=>cube.filter(s=>s.p.every((value,i)=>value===p[i]));
const atRight=[1,-1,1];
const rightSeated=cube=>at(cube,atRight).every(isColorCorrect);
const cornerAbove=cube=>at(cube,[1,1,1]).map(s=>s.face).sort().join('')==='FLU';

const drop="R U R' U'";
const swap="F U F' U' L' U' L";
const twist="R' D' R D";
const fastTwist="D' R' D R";
const rightSwap=around(swap,'RBLF');
const diagonal=swap+' '+rightSwap+' '+swap;
const sune="R U R' U R U2 R'";
const frontQuick="F' U F";
const splitWhiteFace=parse("L D L' D' L' F L2 D' L' D' L D L' F'");

function fromGoal(notation, goal=isSolved) {
  const route=parse(notation);
  return {setup:inverse(route),route,goal};
}
function withSetup(sequence, setup, goal) {return {route:parse(sequence),setup:parse(setup),goal};}

const twists=[];
for(const a of [0,2,4]) for(const b of [0,2,4]) for(const c of [0,2,4]) for(const d of [0,2,4]){
  if(a+b+c+d===0)continue;
  const counts=[a,b,c,d];
  const sequence=counts.map(n=>repeat(twist,n)+' U').join(' ');
  const quick=counts.map(n=>(n===4?repeat(fastTwist,2):repeat(twist,n))+' U').join(' ');
  const example=fromGoal(sequence);
  const state=play(example.setup);
  if(topInPlace(state)&&!isSolved(state))twists.push({example,sequence,quick,counts});
}
const onlyTwo=twists.filter(entry=>entry.counts.filter(Boolean).length===2 && entry.counts[0]);
const onlyThree=twists.filter(entry=>entry.counts.filter(Boolean).length===3 && entry.counts[0]);
const twistOne=onlyTwo[0], twistTwo=onlyTwo.at(-1), twistThree=onlyThree[0];

function stagesRun(variant) {
  const turns=variant?twistTwo.sequence:twistOne.sequence;
  const groups=[
    {name:'Build the white layer', goal:bottom, sequence:variant?around(repeat(drop,3),'RBLF')+' '+drop:around(drop,'LFRB')+' '+repeat(drop,3)},
    {name:'Put yellow corners in place', goal:topInPlace, sequence:variant?rightSwap:swap},
    {name:'Turn the yellow stickers up', goal:isSolved, sequence:turns},
  ];
  const route=groups.flatMap(group=>parse(group.sequence));
  return {setup:inverse(route),route,goal:isSolved,groups};
}
const lesson=(title,rule,payoff,demo,practice,extra={})=>({title,rule,payoff,demo,practice,...extra});

export const lessons = [
  lesson('Turn one layer','Watch the top row slide while the bottom stays still.','One swipe turns one layer.',
    fromGoal("U'"),fromGoal('U'),{tryText:'Line up the top while the bottom stays put.'}),
  lesson('Three colours travel together','Look at the white, green and orange corner. Its three stickers move as one piece.','You can follow the same corner by all three colours.',
    fromGoal("R' R"),fromGoal('F'),{track:'UFL',tryText:'Follow the glowing corner as it turns.'}),
  lesson('Make a home for a corner','A white corner belongs between its two side colours. Slide it above that home first.','Now the corner is upstairs, right above the empty spot.',
    withSetup("U'","R U",cornerAbove),
    withSetup('U',"R U'",cornerAbove),
    {tryText:'Bring the marked corner above its home.',track:'UFL',markHome:true}),
  lesson('The four-turn drop','Right up, top left, right down, top right. Keep going until the white corner drops into its home.','The white sticker faces down, and both side colours match.',
    fromGoal(drop,rightSeated),fromGoal(repeat(drop,3),rightSeated),{track:'UFL',markHome:true,pattern:drop,group:4}),
  lesson('Free a stuck corner','If a white corner is stuck downstairs in the wrong way, use the same four turns to lift it out first.','Once it is upstairs, you can line it up and drop it back.',
    fromGoal(repeat(drop,2),rightSeated),fromGoal(repeat(drop,4),rightSeated),
    {track:'UFL',markHome:true,pattern:drop,group:4}),
  lesson('Finish the white layer','Use a white corner as your anchor. Match the other white corners to its side colours, one home at a time.','Four white stickers underneath, with a matching pair on every side.',
    fromGoal(around(drop,'LFRB')+' '+drop,bottom),fromGoal(around(drop,'BLFR')+' '+repeat(drop,3),bottom),{showWhite:true}),
  lesson('Check the white layer','Look underneath, then check the side pairs. Is this a white face or a finished layer?',
    'All four white stickers point down, and the two bottom stickers on each side now match.',
    fromGoal(drop,bottom),fromGoal(repeat(drop,3),bottom),
    {checkSetup:inverse(splitWhiteFace),showWhite:true,tryText:'Use the four-turn drop. Check the white face and every side pair.'}),
  lesson('Keep white safe','Once white is a layer, keep it underneath. A top turn leaves it alone. A side turn moves its corners.',
    'The top corners moved while the finished white layer stayed together.',
    withSetup("R R' U'","U",topInPlace),fromGoal("U'",topInPlace),
    {showWhite:true,protectWhite:true,tryText:'Use only the top to move the yellow corners.'}),
  lesson('Find the yellow homes','The yellow sticker can point sideways. Check whether the other two colours match the pair beneath them.','The corner can be in the right place even when yellow is sideways.',
    fromGoal('U',topInPlace),fromGoal("U'",topInPlace),{showWhite:true,protectWhite:true,tryText:'Slide the top to match the two side colours.'}),
  lesson('Swap two neighbours','Put the two corners to swap at the top front. Watch the swap move them while the bottom comes back.',
    'The two front corners trade places. Check the colours under them.',
    fromGoal(swap,topInPlace),fromGoal("U' "+swap+' U',topInPlace),{pattern:swap,showWhite:true,protectWhite:true,tryText:'Finish the whole swap. Watch the white layer come back.'}),
  lesson('Swap across the square','If two corners fit across the square, the other diagonal needs fixing. Use the neighbour swap three times.',
    'Three neighbour swaps can trade the two corners across the square.',
    fromGoal(diagonal,topInPlace),fromGoal(around(diagonal,'BLFR'),topInPlace),{pattern:swap,showWhite:true,protectWhite:true}),
  lesson('Turn yellow up','Work at the top front-right corner. Right down, bottom left, right up, bottom right. Finish all four turns every time.',
    'The bottom can look mixed while you work. It comes back at the end.',
    twistOne.example,twistTwo.example,{pattern:twist,showWhite:true,protectWhite:true,tryText:'Finish all four turns even if yellow points up after three.'}),
  lesson('Bring the next corner over','When yellow faces up, slide only the top to bring the next corner to the same spot. Keep the same front.',
    'Turning the top between corners makes the white layer come back.',
    twistTwo.example,twistThree.example,{pattern:twist,showWhite:true,protectWhite:true}),
  lesson('Put the tricks together','Build the white layer. Find the yellow homes. Turn yellow up.',
    'The same three steps work together on a full cube.',
    stagesRun(false),stagesRun(true),{together:true,showWhite:true}),
  {title:'Solve a fresh mix',rule:'Use the three tricks in order. Start with a white corner.',
    tryText:'White layer, yellow homes, yellow up.', solo:true},
];

export const faster = [
  lesson('Shorter corner drops','Look where the white sticker points before you drop the corner. This case fits in three turns.',
    'Choosing the drop by the sticker direction saves turns.',
    fromGoal(frontQuick,rightSeated),fromGoal("U' "+frontQuick,rightSeated),{pattern:frontQuick,track:'UFL',markHome:true}),
  lesson('Twist the other way','When the four-turn twist would take four repeats, turn the other way and use just two.',
    'The same corner turns with half as many repeats.',
    {...twistOne.example,route:parse(twistOne.quick)}, {...twistTwo.example,route:parse(twistTwo.quick)},{pattern:fastTwist}),
  lesson('The yellow fish','One yellow sticker points up. Match the fish shape, then use one pattern to make the whole top yellow.',
    'This is the Sune pattern, one way to build the yellow face faster.',
    fromGoal(sune,topYellow),fromGoal("U' "+sune,topYellow),{pattern:sune}),
];
export function freshSetup(random=Math.random) {
  let setup;
  do {setup=scramble(17,random);} while(isSolved(play(setup)));
  return setup;
}
