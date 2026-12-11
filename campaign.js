export const stations=[
  {name:'Petal Garden',skill:'Make a daisy'},
  {name:'Cross Dock',skill:'Build the white cross'},
  {name:'Corner Lift',skill:'Fit the white corners'},
  {name:'Gear Bridge',skill:'Fill the middle layer'},
  {name:'Signal Roof',skill:'Make the yellow cross'},
  {name:'Lantern Loft',skill:'Turn yellow corners up'},
  {name:'Clock Hall',skill:'Place the yellow corners'},
  {name:'Beacon Gate',skill:'Place the yellow edges'},
];
export const tower={name:'The Beacon Tower',skill:'Put it all together'};
const route=[
  [12,63,'010121010'],[22,45,'010111010'],[34,37,'101111101'],
  [46,50,'333444111'],[55,66,'020222020'],[66,57,'222222222'],
  [74,39,'323222424'],[84,43,'333222444'],[90,22,'242424242'],
];
const el=(tag,cls,text)=>{
  const node=document.createElement(tag);
  node.className=cls;
  if(text)node.textContent=text;
  return node;
};

export function createCampaign(onPlay){
  const $=id=>document.getElementById(id);
  const nodes=$('level-map');
  const trail=$('map-trail');
  let selected=0, furthest=0, mastered=false;
  function drawRoute(){
    const ctx=trail.getContext('2d');
    const {clientWidth:w,clientHeight:h}=trail;
    if(!ctx||!w||!h)return;
    const ratio=Math.min(window.devicePixelRatio||1,2);
    trail.width=Math.round(w*ratio);
    trail.height=Math.round(h*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const points=route.map(([x,y])=>[w*x/100,h*y/100]);
    function stroke(count,color,width,dash=[]){
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      for(let i=1;i<=count;i++)ctx.lineTo(...points[i]);
      ctx.strokeStyle=color;
      ctx.lineWidth=width;
      ctx.lineJoin='round';
      ctx.lineCap='round';
      ctx.setLineDash(dash);
      ctx.stroke();
    }
    stroke(points.length-1,'#153639aa',12);
    stroke(points.length-1,'#b8e4b8',3,[1,8]);
    if(furthest>0)stroke(Math.min(furthest,points.length-1),'#ffdf87',4);
  }
  new ResizeObserver(drawRoute).observe(trail);
  function paint(){
    $('repair-label').textContent=Math.min(furthest,stations.length)+' / '+stations.length;
    $('repair-progress').value=Math.min(furthest,stations.length);
    nodes.replaceChildren();
    for(const [i,[x,y,picture]] of route.entries()){
      const info=stations[i]??tower;
      const li=el('li','station-node');
      li.style.setProperty('--x',x+'%');
      li.style.setProperty('--y',y+'%');
      const button=el('button','station-pin');
      button.type='button';
      button.disabled=i>furthest;
      button.classList.toggle('is-lit',i<furthest||i===stations.length&&mastered);
      button.classList.toggle('selection',i===selected);
      if(i===selected)button.setAttribute('aria-current','step');
      const state=i<furthest||i===stations.length&&mastered?', repaired':i>furthest?', locked':'';
      button.setAttribute('aria-label',(i===stations.length?'Finale':'Level '+(i+1))+', '+info.name+', '+info.skill+state);
      const tile=el('span','station-face');
      tile.setAttribute('aria-hidden','true');
      for(const colour of picture)tile.append(el('i','map-colour-'+colour));
      button.append(tile,el('span','station-number',i===stations.length?'✦':String(i+1)));
      button.onclick=()=>onPlay(i);
      li.append(button);
      nodes.append(li);
    }
    const ending=selected>=stations.length;
    $('station-title').textContent=ending&&mastered?'The tower is lit!':(stations[selected]??tower).name;
    $('enter-station').textContent=ending&&mastered?'Play again':'Play';
    $('enter-station').setAttribute('aria-label',$('enter-station').textContent+' '+(stations[selected]??tower).name);
    $('enter-station').onclick=()=>onPlay(selected);
    drawRoute();
  }
  return {
    show(progress,solved,preferred){
      furthest=progress;
      mastered=solved;
      selected=Math.min(preferred??progress,stations.length);
      paint();
    },
  };
}

const reasons=[
  'Gather the white edges here so they’re easy to find.',
  'Match a petal’s side colour before sending it down.',
  'Match all three colours so the bottom stays together.',
  'Use edges without yellow. The white layer comes back on the last turn.',
  'Turn the yellow edges up first. Match their sides later.',
  'Turn yellow up so the side colours are easy to check.',
  'Match both side colours to find each corner’s home.',
  'Match the last four edges to their centres.',
];

export function stationBrief(index,practiceGoal){
  const shell=el('div','station-brief');
  if(practiceGoal)shell.append(practiceGoal);
  shell.append(el('p','station-why',reasons[index]));
  return shell;
}
