import { faces, faceTurn, moveCube } from './cube.js';
import { parse } from './pocket.js';

const edge=p=>p.filter(Boolean).length===2;
const whiteEdges=cube=>cube.filter(s=>s.face==='U'&&edge(s.p));
const onTop=s=>s.n[1]===1;
const turnOptions=['U','F','R','B','L','D'].flatMap(face=>[face,face+"'",face+'2'].map(parse));
const alignOptions=['','U',"U'",'U2'].map(parse);
const coordinate=v=>v.join();
const signature=stickers=>stickers.map(s=>coordinate(s.p)+':'+coordinate(s.n)).join('|');

function liftPetal(cube){
  const edges=whiteEdges(cube);
  const original=edges.map(onTop);
  if(original.every(Boolean))return null;
  let wave=[{edges,route:[]}];
  const seen=new Set([signature(edges)]);
  for(let depth=0;depth<4;depth++){
    const next=[];
    for(const current of wave)for(const turns of turnOptions){
      const shifted=turns.reduce(moveCube,current.edges);
      const id=signature(shifted);
      if(seen.has(id))continue;
      seen.add(id);
      const route=[...current.route,...turns];
      const added=shifted.findIndex((s,i)=>!original[i]&&onTop(s));
      if(added>=0&&shifted.every((s,i)=>!original[i]||onTop(s))){
        return {
          route,target:edges[added],
          clue:route[0].axis===1
            ?'Slide the top to clear a spot for this white edge.'
            :'Bring the marked white edge beside the yellow centre.',
        };
      }
      if(depth<3)next.push({edges:shifted,route});
    }
    wave=next;
  }
  return null;
}
function sendPetalDown(cube){
  for(const setup of alignOptions){
    const rotated=setup.reduce(moveCube,cube);
    for(const petal of whiteEdges(rotated).filter(onTop)){
      const side=rotated.find(sticker=>coordinate(sticker.p)===coordinate(petal.p)&&sticker.n[1]===0);
      if(!side)continue;
      const center=rotated.find(sticker=>coordinate(sticker.p)===coordinate(side.n)&&coordinate(sticker.n)===coordinate(side.n));
      if(side.face!==center?.face)continue;
      const [face]=Object.entries(faces).find(([,entry])=>coordinate(entry.normal)===coordinate(side.n));
      const first=faceTurn(face);
      const from=cube.find(sticker=>sticker.face===side.face&&edge(sticker.p)
        &&cube.some(other=>other.face==='U'&&coordinate(other.p)===coordinate(sticker.p)));
      return {
        route:[...setup,first,first],
        target:from,
        clue:setup.length?'Slide the top until the marked colour meets its centre.':'The edge matches its centre. Turn that side twice.',
      };
    }
  }
  return liftPetal(cube);
}

export function earlyPlan(cube,step){
  if(step===0)return liftPetal(cube);
  if(step===1)return sendPetalDown(cube);
  return null;
}

const cross=color=>['.',color,'.',color,color,color,'.',color,'.'];
const goalPictures=[
  {description:'Four white petals touch the yellow centre.', grids:[['Top',['.','U','.','U','D','U','.','U','.']]]},
  {description:'Four white edges underneath. Each side colour also matches its centre.',grids:[
    ['Underneath',cross('U')],['Side example',['.','.','.','.','F','.','.','F','.']],
  ]},
  {description:'White underneath. The bottom row on every side is one colour.',grids:[
    ['Underneath',Array(9).fill('U')],['Side example',['.','.','.','.','F','.','F','F','F']],
  ]},
  {description:'Two matching rows on every side. The white layer is still together.',grids:[
    ['Side example',['.','.','.','F','F','F','F','F','F']],['Underneath',Array(9).fill('U')],
  ]},
  {description:'Four yellow edge stickers touch the yellow centre.',grids:[['Top',cross('D')]]},
  {description:'Every yellow sticker faces up. Side pieces may still have different colours.',grids:[['Top',Array(9).fill('D')]]},
  {description:'The yellow corners match the two side colours of their homes.',grids:[
    ['Top',Array(9).fill('D')],['Side example',['F','.','F','F','F','F','F','F','F']],
  ]},
  {description:'One colour on each of the six faces.',grids:[['Top',Array(9).fill('D')],['Front',Array(9).fill('F')],['Right',Array(9).fill('L')]]},
];
const create=(tag,cls,text='')=>{
  const element=document.createElement(tag);
  element.className=cls;
  if(text)element.textContent=text;
  return element;
};
export function goalPicture(step){
  const goal=goalPictures[step];
  const element=create('div','goal-picture');
  element.append(create('p','goal-description',goal.description));
  const display=create('div','goal-faces');
  for(const [label,stickers] of goal.grids){
    const figure=create('div','goal-figure');
    const pattern=create('div','goal-grid');
    pattern.setAttribute('aria-hidden','true');
    for(const key of stickers){
      const cell=create('span','goal-sticker');
      if(faces[key])cell.style.backgroundColor=faces[key].color;
      pattern.append(cell);
    }
    figure.append(pattern,create('span','goal-side',label));
    display.append(figure);
  }
  element.append(display);
  return element;
}
