import { makeToy } from './discovery.js';

const rounds=[
  {kind:'key',variant:0,title:'Find the ticket',task:'Tap the ticket with both marks.'},
  {kind:'key',variant:1,title:'Three marks',task:'Find the ticket that matches all three marks.',options:{triple:true}},
  {kind:'train',variant:1,title:'Park the train',task:'Slide the cars above their matching signs.',options:{fixed:true}},
  {kind:'train',variant:0,title:'A new stop',task:'Match the cars again. The station signs stay put.',options:{fixed:true}},
  {kind:'parking',variant:0,title:'Make room',task:'Slide an empty spot under the parcel.'},
  {kind:'parking',variant:1,title:'Another parcel',task:'Make space for one more. Keep the parcels already parked.'},
  {kind:'gate',variant:0,title:'Cross the bridge',task:'Send the parcel across. Leave the bridge as you found it.'},
  {kind:'gate',variant:1,title:'Send it back',task:'Bring the next parcel across from the other side.',options:{reverse:true}},
  {kind:'lamp',variant:0,title:'Light the way',task:'Turn the dark lantern up.',options:{one:true}},
  {kind:'lamp',variant:1,title:'Lights up',task:'Turn the two dark lanterns up.'},
  {kind:'swap',variant:0,title:'Find your seat',task:'Use small swaps to match everyone to their sign.'},
  {kind:'swap',variant:1,title:'Across the row',task:'Send everyone home. Only neighbours can swap.'},
  {kind:'lift',variant:0,title:'Petal lift',task:'Bring the last petal to the flower.'},
];
const savedKey='cube-quest-workshop-v1';
function read(){
  try{
    const data=JSON.parse(localStorage.getItem(savedKey));
    if(Number.isInteger(data?.step)&&data.step>=0&&data.step<=rounds.length)return data;
  }catch{}
  return {step:0,revealed:false};
}
export function createWorkshop(onReveal){
  const $=id=>document.getElementById(id);
  let state=read();
  function save(){
    try{localStorage.setItem(savedKey,JSON.stringify(state));}catch{}
  }
  function render(){
    const title=$('workshop-title');
    const task=$('workshop-task');
    const stage=$('workshop-board');
    const progress=$('workshop-progress');
    const round=rounds[state.step];
    progress.max=rounds.length;
    progress.value=state.step;
    if(round){
      title.textContent=round.title;
      task.textContent=round.task;
      const {visual}=makeToy(round.kind,round.variant,()=>{
        state={...state,step:state.step+1,revealed:false};
        if(round.kind==='lift'){
          reveal();
          return;
        }
        save();
        render();
      },round.kind==='lift'?{buttonLabel:'Try the same move'}:round.options);
      stage.replaceChildren(visual);
    }else{
      title.textContent='One small move';
      task.textContent='You found matches, made room and put things back. Try one more puzzle.';
      const move=document.createElement('button');
      move.type='button';
      move.className='toy-button toy-finish reveal-button';
      move.textContent='Try one move';
      move.onclick=reveal;
      stage.replaceChildren(move);
    }
    title.focus();
  }
  function reveal(){
    state={...state,step:rounds.length,revealed:true};
    save();
    onReveal(state.replay);
  }
  return {
    get needsPractice(){return !state.revealed||state.step<rounds.length;},
    enter(replay=false){
      if(replay){state={step:0,revealed:false,replay:true};save();}
      $('cube-game').hidden=true;
      $('workshop').hidden=false;
      document.title='Puzzle Workshop';
      render();
    },
  };
}
