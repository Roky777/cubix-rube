const title = document.getElementById('card-title');
const body = document.getElementById('card-body');
const actions = document.getElementById('card-actions');
const badge = document.getElementById('card-level');
export const card = document.getElementById('game-card');

function el(tag, className, text='') {
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text)node.textContent=text;
  return node;
}

export const turnWords = {
  R:['Right','↑','Right up'], "R'":['Right','↓','Right down'],
  U:['Top','←','Top left'], "U'":['Top','→','Top right'],
  D:['Bottom','→','Bottom right'], "D'":['Bottom','←','Bottom left'],
  F:['Front','↻','Front clockwise'], "F'":['Front','↺','Front anticlockwise'],
  L:['Left','↓','Left down'], "L'":['Left','↑','Left up'],
  B:['Back','↻','Back clockwise'], "B'":['Back','↺','Back anticlockwise'],
};

export function patternRow(notation,active=-1){
  const row=el('div','recipe');
  const parts=notation.split(' ');
  parts.forEach((token,i)=>{
    const [name,arrow,spoken]=turnWords[token.replace('2','')];
    const tile=el('span',i===active?'recipe-move active':'recipe-move');
    tile.setAttribute('aria-label',spoken+(token.endsWith('2')?' twice':''));
    tile.append(el('b','',arrow+(token.endsWith('2')?'×2':'')),el('small','',name));
    row.append(tile);
  });
  return row;
}

export function showMessage(heading,label,message,options,pattern='',visual=null){
  badge.textContent=label;
  title.textContent=heading;
  body.replaceChildren();
  if(message)body.append(el('p','',message));
  actions.replaceChildren();
  if(pattern)body.append(patternRow(pattern));
  if(visual)body.append(visual);
  for(const [text,run] of options){
    const element=el('button','card-button',text);
    element.type='button';
    element.onclick=()=>{card.close();run();};
    actions.append(element);
  }
  if(!card.open)card.showModal();
  actions.firstElementChild?.focus();
}
