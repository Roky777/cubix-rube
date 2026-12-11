export const stations=[
  {name:'Petal Garden',skill:'Make a daisy', story:'The garden pump has stopped. Gather the four white petals to wake it up.',
    why:'White edges have two colours. Gathering them around yellow keeps them where you can find them.'},
  {name:'Cross Dock',skill:'Build the white cross', story:'The dock gates need water. Match each petal to its own pipe.',
    why:'Matching the side colour first sends the white edge to its own home when you turn that face twice.'},
  {name:'Corner Lift',skill:'Fit the white corners', story:'The lift has empty corners. Find the part that fits each gap.',
    why:'A corner has three colours. All three have to match its home for the bottom layer to stay together.'},
  {name:'Gear Bridge',skill:'Fill the middle layer', story:'The bridge is missing its gears. Slide the right parts into their slots.',
    why:'Edges without yellow go in the middle. Putting one in place should bring the white layer back after the last turn.'},
  {name:'Signal Roof',skill:'Make the yellow cross', story:'Four roof signals need to face the sky. Look for a dot, a line, or an L.',
    why:'Look at the four yellow edges first. Turning them up makes a cross even if their side colours still need moving.'},
  {name:'Lantern Loft',skill:'Turn yellow corners up', story:'The loft lanterns are shining sideways. Turn their lights up.',
    why:'Once all four corner stickers face up, you can check their side colours without having to twist the corners again.'},
  {name:'Clock Hall',skill:'Place the yellow corners', story:'The clock will turn when its four corner lights are in the right places.',
    why:'Each corner needs both side colours to match. That tells you the piece is in the right position.'},
  {name:'Beacon Gate',skill:'Place the yellow edges', story:'The gate has power. Put the final edges in their homes to open the path to the tower.',
    why:'Only the yellow edges still need moving. Use the finished corners and centres to check where they belong.'},
];
export const tower={name:'The Beacon Tower',skill:'Put it all together', story:'The eight stations are repaired. Use what you learned to light the tower with a full solve.'};
const labels=['Daisy','White cross','White corners','Middle edges','Yellow cross','Yellow face','Yellow corners','Yellow edges'];
const el=(tag,cls,text)=>{
  const node=document.createElement(tag);
  node.className=cls;
  if(text)node.textContent=text;
  return node;
};
export function createCampaign(onPlay){
  const $=id=>document.getElementById(id);
  const nodes=$('level-map');
  let selected=0, furthest=0, mastered=false;
  function paint(){
    const complete=Math.min(furthest,stations.length);
    $('repair-label').textContent=complete+' / '+stations.length+' stations repaired';
    $('repair-progress').value=complete;
    nodes.replaceChildren();
    for(const [i,info] of stations.entries()){
      const li=el('li','station-node');
      li.style.gridColumn=String(i<4?i+1:8-i);
      li.style.gridRow=String(i<4?1:2);
      const button=el('button','station-pin');
      button.type='button';
      button.disabled=i>furthest;
      button.classList.toggle('is-lit',i<furthest);
      button.classList.toggle('selection',i===selected);
      button.setAttribute('aria-pressed',String(i===selected));
      if(i===Math.min(furthest,7))button.setAttribute('aria-current','step');
      button.setAttribute('aria-label','Level '+(i+1)+', '+info.name+', '+info.skill
        +(i<furthest?', repaired':i>furthest?', locked':''));
      button.append(el('span','station-number',String(i+1)),el('span','station-name',labels[i]));
      button.onclick=()=>{selected=i;paint();$('enter-station').focus();};
      li.append(button);
      nodes.append(li);
    }
    const ending=selected>=stations.length;
    const station=stations[selected]??tower;
    $('station-step').textContent=ending?'Final challenge':'Level '+(selected+1)+' of '+stations.length;
    $('station-title').textContent=ending&&mastered?'The tower is lit!':station.name;
    $('station-story').textContent=ending&&mastered
      ?'You solved a fresh cube. Revisit any station or tackle a new mix.'
      :station.story;
    $('enter-station').textContent=ending?(mastered?'Try a new solve':'Enter the tower')
      :selected<furthest?'Revisit '+station.name:'Enter '+station.name;
    $('enter-station').onclick=()=>onPlay(selected);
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

export function stationBrief(index,practiceGoal){
  const data=stations[index];
  if(!data)return practiceGoal;
  const shell=el('div','station-brief');
  shell.append(el('p','station-mission',data.story),el('p','station-why',data.why));
  if(practiceGoal)shell.append(practiceGoal);
  return shell;
}
