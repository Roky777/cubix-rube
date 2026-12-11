import { games } from './games.js';
import { rotate } from './cube.js';

const train={
  kind:'train', prompt:'Which row is like the parked train? Match the top colours and keep the bottom still.',
};
const ticket={
  kind:'key', prompt:'The gate needed both marks. Look for a cube piece that matches the two colours of its home.',
};
const bridge={
  kind:'gate', prompt:'Can you move a cube piece the same way? Make room, move the piece, then put the other pieces back.',
};
const seats={
  kind:'swap', prompt:'Trading neighbours put the seats back in order. Find the two cube pieces that need to trade places before you turn them.',
};
const lamp={
  kind:'lamp', prompt:'The lanterns stayed in their spots and turned to face up. See which yellow stickers on the cube need to turn up.',
};
const edgeTicket={
  ...ticket,prompt:'An edge has two colours, like the two marks on a ticket. Find the edge that matches a pair of centres.',
};
export const smallToys={
  'Turn one layer':train,
  'Make a home for a corner':ticket,
  'The four-turn drop':bridge,
  'Keep white safe':train,
  'Swap two neighbours':seats,
  'Turn yellow up':lamp,
};
const threeToys={
  'Petal Hunt':edgeTicket,
  'Petal Parking':train,
  'Right Bridge':bridge,
  'Signal Line':lamp,
  'Colour Parade':seats,
  'Find the Homes':ticket,
  'Turn the lanterns':lamp,
};
const preserveWhite=new Set(['Right Bridge','Left Bridge','Bridge Builder','Signal Line','Signal Switch','Colour Parade','Find the Homes','Turn the lanterns']);

function rotated(turn){
  const vector=[0,0,0];
  vector[turn.axis]=1;
  const normal=rotate(vector,1,Math.PI/2).map(v=>Math.round(v)||0);
  const axis=normal.findIndex(Boolean);
  return {axis,layer:turn.layer*normal[axis],direction:turn.direction*normal[axis]};
}
function convert(game){
  if(game.fresh)return {...game,title:'First 3×3 solve',rule:'Start with the white cross. Use the steps you practised.',tryText:'Your first fresh 3×3. Take as much time as you need.'};
  const toy=threeToys[game.title];
  return {
    title:game.title,
    rule:game.instruction,
    tryText:game.instruction,
    payoff:game.stages?'You used all the stages on the same cube.':'Look at the parts you kept in place and the part that changed.',
    toy,
    showWhite:preserveWhite.has(game.title)||Boolean(game.stages),
    protectWhite:preserveWhite.has(game.title),
    demo:game,
    practice:{...game, setup:game.setup.map(rotated),route:game.route.map(rotated)},
    together:Boolean(game.stages),
  };
}
export const threeLessons=games.slice(1).map(convert);
