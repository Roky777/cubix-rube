import { showMessage } from './activity.js';

const symbols={
  sun:['☀','sun','gold'],leaf:['◆','leaf','green'],
  moon:['☾','moon','indigo'],wave:['≈','wave','blue'],
};
const el=(tag,className,text='')=>{
  const node=document.createElement(tag);
  node.className=className;
  if(text)node.textContent=text;
  return node;
};
function button(text,run){
  const node=el('button','toy-button',text);
  node.type='button';
  node.onclick=run;
  return node;
}
function token(key,kind=''){
  const [,spoken,color]=symbols[key];
  const node=el('span','toy-token '+color+' '+kind);
  node.setAttribute('role','img');
  node.setAttribute('aria-label',spoken);
  node.append(sprite(key));
  return node;
}
function sprite(name){
  const picture=el('img','toy-sprite');
  picture.src='./assets/toys/'+name+'.png';
  picture.alt='';
  picture.draggable=false;
  return picture;
}
const rows=['sun','leaf','moon','wave'];
const shift=(items,n)=>items.map((_,i)=>items[(i+n+items.length)%items.length]);
const same=(a,b)=>a.join(',')===b.join(',');
const donePanel=(status,text,finish)=>{
  status.textContent=text;
  finish.disabled=false;
};
const near={left:1,right:-1};

function trains({panel,status,finish,variant,options}){
  const home=[...rows];
  let upper=shift(home,options.offset??(variant%2?1:2));
  let lower=[...home];
  const tracks=el('div','toy-tracks');
  const topRail=el('div','toy-rail');
  const bottomRail=el('div','toy-rail');
  tracks.append(topRail,bottomRail);
  panel.append(tracks);
  topRail.classList.add('swipe-train');
  topRail.tabIndex=0;
  topRail.setAttribute('aria-label','Train cars. Swipe left or right.');
  function moveCars(direction){
    upper=shift(upper,near[direction]);
    render();
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const offset=direction==='left'?14:-14;
      for(const carriage of topRail.children)
        carriage.animate?.([{transform:'translateX('+offset+'px)'},{transform:'translateX(0)'}],{duration:170,easing:'ease-out'});
    }
  }
  let drag=null;
  topRail.addEventListener('pointerdown',event=>{
    if(drag||event.button!==0)return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};
    topRail.setPointerCapture(event.pointerId);
  });
  topRail.addEventListener('pointerup',event=>{
    if(drag?.id!==event.pointerId)return;
    const horizontal=event.clientX-drag.x;
    const vertical=event.clientY-drag.y;
    drag=null;
    if(Math.abs(horizontal)>22&&Math.abs(horizontal)>Math.abs(vertical))moveCars(horizontal<0?'left':'right');
  });
  topRail.addEventListener('pointercancel',()=>{drag=null;});
  topRail.addEventListener('keydown',event=>{
    if(['ArrowLeft','ArrowRight'].includes(event.key)){
      event.preventDefault();
      moveCars(event.key==='ArrowLeft'?'left':'right');
    }
  });
  function render(){
    topRail.replaceChildren(...upper.map(key=>token(key,'train')));
    bottomRail.replaceChildren(...lower.map(key=>token(key,'station')));
    topRail.classList.toggle('arrived',same(lower,home)&&same(upper,home));
    if(!same(lower,home))status.textContent='The stations moved. Put them back where they started.';
    else if(!same(upper,home))status.textContent='The lower track is parked. Match the cars above it.';
    else donePanel(status,'The cars matched. The parked track stayed in place.',finish);
    finish.disabled=!same(lower,home)||!same(upper,home);
  }
  const trackControls=(row,direction)=>{
    const upperTrack=row==='train';
    const action=button((upperTrack?'Cars':'Stations')+' '+(direction==='left'?'←':'→'),()=>{
      if(upperTrack)moveCars(direction);
      else {lower=shift(lower,near[direction]);render();}
    });
    panel.append(action);
  };
  trackControls('train','left');
  trackControls('train','right');
  if(!options.fixed){
    trackControls('station','left');
    trackControls('station','right');
  }
  render();
}

function tickets({panel,status,finish,variant,options}){
  const pair=options.triple?['moon','leaf','wave']:variant%2?['moon','wave']:['sun','leaf'];
  const choices=options.triple?[['moon','leaf','sun'],['moon','sun','wave'],pair]
    :[['moon','leaf'],pair,variant%2?['moon','sun']:['sun','wave']];
  if(variant%2)choices.reverse();
  const door=el('div','toy-door');
  door.append(...pair.map(key=>token(key)));
  panel.append(door);
  const tray=el('div','toy-choices');
  for(const option of choices){
    const key=button('',()=>{
      if(!same(option,pair)){
        status.textContent=options.triple?'Look for a ticket with all three marks.':'One mark is right. Look for a ticket with both.';
        return;
      }
      for(const choice of tray.children)choice.disabled=true;
      key.classList.add('toy-done');
      donePanel(status,options.triple?'All three match.':'Both marks match.',finish);
    });
    key.setAttribute('aria-label',option.map(symbol=>symbols[symbol][1]).join(' and ')+' ticket');
    key.append(...option.map(symbol=>token(symbol)));
    tray.append(key);
  }
  panel.append(tray);
}

function drawbridge({panel,status,finish,variant,options}){
  const goal=options.reverse?0:1;
  let bridge=false, parcel=1-goal;
  const dock=el('div','toy-docks');
  const parcels=['sun','moon'];
  const cargo=parcels[variant%2];
  panel.append(dock);
  panel.append(button('Turn bridge',()=>{bridge=!bridge;render();}),
    button('Move parcel',()=>{
      if(!bridge){
        status.textContent='The parcel has a gap in front of it. Turn the bridge first.';
        return;
      }
      parcel=1-parcel;
      render();
    }));
  function render(){
    const left=el('span','toy-dock','A');
    const middle=el('span',bridge?'toy-gate open':'toy-gate');
    const right=el('span','toy-dock','B');
    (parcel?right:left).append(token(cargo,'cargo'));
    dock.replaceChildren(left,middle,right);
    const across=parcel===goal;
    finish.disabled=!across||bridge;
    if(!across)status.textContent=bridge?'The parcel has a path now.':'Send the parcel to the other dock.';
    else if(bridge)status.textContent='The parcel arrived. Put the bridge back for the boats.';
    else donePanel(status,'You moved the parcel and put the bridge back.',finish);
  }
  render();
}

function lanterns({panel,status,finish,variant,options}){
  const lamps=options.one?[true,false,true,true]:variant%2?[false,true,false,true]:[true,false,true,false];
  const tray=el('div','toy-choices');
  const controls=lamps.map((_,i)=>button('',()=>{
    lamps[i]=!lamps[i];
    render();
  }));
  tray.append(...controls);
  panel.append(tray);
  function render(){
    controls.forEach((control,i)=>{
      control.replaceChildren(sprite('daisy-center'));
      control.classList.toggle('lamp-up',lamps[i]);
      control.setAttribute('aria-label','Lantern '+(i+1)+(lamps[i]?' shining up':' pointing down'));
    });
    finish.disabled=!lamps.every(Boolean);
    status.textContent=finish.disabled?'Turn the lamps where they stand.':'All lamps shine up, and each stayed in its own spot.';
  }
  render();
}

function swapSeats({panel,status,finish,variant}){
  const home=[...rows];
  const seats=variant%2?['wave','leaf','moon','sun']:['moon','leaf','sun','wave'];
  const targets=el('div','toy-rail');
  const row=el('div','toy-rail');
  targets.append(...home.map(key=>token(key,'station')));
  panel.append(row,targets);
  ['Swap 1 and 2','Swap 2 and 3','Swap 3 and 4'].forEach((label,i)=>{
    panel.append(button(label,()=>{
      [seats[i],seats[i+1]]=[seats[i+1],seats[i]];
      render();
    }));
  });
  function render(){
    row.replaceChildren(...seats.map(key=>token(key,'seat')));
    finish.disabled=!same(seats,home);
    status.textContent=finish.disabled?'Only neighbours can trade seats. Find a way back to their signs.':'Several little swaps can move someone a long way.';
  }
  render();
}

function parkingBay({panel,status,finish,variant}){
  const bayIndex=variant%2?3:1;
  const incoming=variant%2?'leaf':'moon';
  let lineup=variant%2?['sun',null,'moon','wave']:['sun','wave',null,'leaf'];
  let arrived=false;
  const track=el('div','toy-rail toy-parking');
  const delivery=el('div','toy-rail toy-parking-dock');
  const park=button('Park the parcel',()=>{
    if(lineup[bayIndex]||arrived)return;
    lineup[bayIndex]=incoming;
    arrived=true;
    render();
  });
  const slide=(offset)=>()=>{
    if(arrived)return;
    lineup=shift(lineup,offset);
    render();
  };
  panel.append(delivery,track,button('Slide ←',slide(1)),button('Slide →',slide(-1)),park);
  function render(){
    delivery.replaceChildren(...lineup.map((_,i)=>i===bayIndex&&!arrived
      ? token(incoming,'cargo') : el('span','empty-bay')));
    track.replaceChildren(...lineup.map((cargo,i)=>{
      const slot=el('span',i===bayIndex?'slot target-slot':'slot');
      if(cargo)slot.append(token(cargo,'cargo'));
      else slot.setAttribute('aria-label','Empty spot');
      return slot;
    }));
    park.disabled=arrived||Boolean(lineup[bayIndex]);
    finish.disabled=!arrived;
    status.textContent=arrived?'You made room without dropping a parcel.':lineup[bayIndex]
      ?'Slide an empty spot under the waiting parcel.':'There’s room now. Park it.';
  }
  render();
}

function petalLift({panel,status,finish}){
  const board=el('div','petal-board');
  const target=el('div','petal-slot east');
  const mobile=button('',()=>{});
  const rail=el('div','petal-rail');
  const circle=el('div','petal-center');
  circle.append(sprite('daisy-center'));
  for(const direction of ['north','west','south']){
    const planted=el('span','petal-slot '+direction);
    planted.append(sprite('petal'));
    board.append(planted);
  }
  target.setAttribute('aria-label','Empty petal spot');
  mobile.className='petal-lift toy-button';
  mobile.setAttribute('aria-label','White petal. Swipe upward or press Up.');
  mobile.append(sprite('petal'));
  board.append(rail,target,circle,mobile);
  panel.append(board);
  let finger=null;
  let raised=false;
  const track=(event)=>{
    if(!finger)return 0;
    const up=finger.y-event.clientY;
    const across=Math.abs(finger.x-event.clientX);
    return up>across*.85?Math.max(0,up):0;
  };
  const place=()=>{
    if(raised)return;
    raised=true;
    mobile.classList.remove('dragging');
    mobile.style.removeProperty('--travel');
    board.classList.add('raised');
    status.textContent='The last petal is in!';
    mobile.disabled=true;
    finish.disabled=false;
    finish.focus();
  };
  mobile.addEventListener('pointerdown',event=>{
    if(raised||finger||event.button!==0)return;
    finger={id:event.pointerId,x:event.clientX,y:event.clientY};
    mobile.classList.add('dragging');
    mobile.setPointerCapture(event.pointerId);
  });
  mobile.addEventListener('pointermove',event=>{
    if(finger?.id!==event.pointerId)return;
    const limit=board.clientHeight*.45;
    mobile.style.setProperty('--travel','-'+Math.min(track(event),limit)+'px');
  });
  mobile.addEventListener('pointerup',event=>{
    if(finger?.id!==event.pointerId)return;
    const distance=track(event);
    finger=null;
    mobile.classList.remove('dragging');
    if(distance>=24)place();
    else {
      mobile.style.removeProperty('--travel');
      status.textContent='Slide the petal up the rail.';
    }
  });
  mobile.addEventListener('pointercancel',()=>{
    finger=null;
    mobile.style.removeProperty('--travel');
    mobile.classList.remove('dragging');
  });
  mobile.addEventListener('keydown',event=>{
    if(['ArrowUp','Enter',' '].includes(event.key)){event.preventDefault();place();}
  });
  status.textContent='Swipe the loose petal up.';
}

const toys={
  train:{title:'Railway yard',task:'Match the cars to their stations. Keep the lower track parked.',build:trains},
  key:{title:'Ticket gate',task:'Pick the ticket that matches both signs on the gate.',build:tickets},
  gate:{title:'Drawbridge delivery',task:'Send the parcel across. Leave the bridge as you found it.',build:drawbridge},
  lamp:{title:'Lantern parade',task:'Turn each lantern up. Leave it in its own spot.',build:lanterns},
  swap:{title:'Seat shuffle',task:'Send everyone back to the seat with their sign.',build:swapSeats},
  parking:{title:'Room for one more',task:'Make an empty spot for the waiting parcel.',build:parkingBay},
  lift:{title:'Petal lift',task:'Bring the last petal to the flower.',build:petalLift},
};
export function makeToy(kind,variant,onDone,{buttonLabel='Next puzzle',...options}={}){
  const toy=toys[kind];
  const visual=el('div','toy');
  const panel=el('div','toy-board');
  const status=el('p','toy-status');
  status.setAttribute('role','status');
  const finish=button(buttonLabel,onDone);
  finish.classList.add('toy-finish');
  finish.disabled=true;
  visual.append(panel,status,finish);
  toy.build({panel,status,finish,variant,options});
  return {title:toy.title,task:toy.task,visual};
}
export function playToy(kind,variant,linkedText,onCube,onMenu,options={}){
  const toy=makeToy(kind,variant,()=>{
    if(options.direct){onCube();return;}
    showMessage('Spot the same idea','Now on the cube',linkedText,[['Try it',onCube],['Play the puzzle again',()=>playToy(kind,variant,linkedText,onCube,onMenu,options)]]);
  },{...options,buttonLabel:options.buttonLabel??(options.direct?'Try the same move':'Find it on the cube')});
  showMessage(toy.title,'Play first',toy.task,[['Menu',onMenu]],'',toy.visual);
}
