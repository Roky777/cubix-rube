import {add, dot, scale} from './cube.js';
const radians=Math.PI/180;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function orientationBasis(alpha,beta,gamma,screenAngle){
  const [a,b,g,s]=[alpha,beta,gamma,screenAngle].map(value=>value*radians);
  const [ca,sa,cb,sb,cg,sg]=[Math.cos(a),Math.sin(a),Math.cos(b),Math.sin(b),Math.cos(g),Math.sin(g)];
  const x=[ca*cg-sa*sb*sg,sa*cg+ca*sb*sg,-cb*sg];
  const y=[-sa*cb,ca*cb,sb];
  const normal=[ca*sg+sa*sb*cg,sa*sg-ca*sb*cg,cb*cg];
  return {
    right:add(scale(x,Math.cos(s)),scale(y,Math.sin(s))),
    up:add(scale(x,-Math.sin(s)),scale(y,Math.cos(s))),
    normal,
  };
}
export function tiltOffsets(origin,now){
  const x=dot(now.normal,origin.right);
  const y=dot(now.normal,origin.up);
  const z=dot(now.normal,origin.normal);
  return {
    yaw:clamp(Math.atan2(x,z)*1.68,-Math.PI,Math.PI),
    pitch:clamp(Math.atan2(y,Math.hypot(x,z))*1.68,-1.35,1.35),
  };
}

export function createTilt(button,status,{read,write,blocked}){
  let active=false,pending=false,reference=null,starting=null,signalTimer=0;
  const reset=()=>{reference=null;starting=null;};
  function message(value){
    status.textContent=value;
    status.hidden=!value;
  }
  function stop(){
    active=false;pending=false;clearTimeout(signalTimer);reset();
    window.removeEventListener('deviceorientation',receive);
    button.setAttribute('aria-pressed','false');
    button.textContent='Tilt view';
  }
  function receive(event){
    if(!active||![event.beta,event.gamma].every(Number.isFinite))return;
    clearTimeout(signalTimer);
    if(blocked()){reset();return;}
    const angle=window.screen.orientation?.angle??(typeof window.orientation==='number'?window.orientation:0);
    const basis=orientationBasis(Number.isFinite(event.alpha)?event.alpha:0,event.beta,event.gamma,angle);
    if(!reference){
      reference=basis;starting={...read()};
      message('');
      return;
    }
    const offsets=tiltOffsets(reference,basis);
    const current=read();
    const target={yaw:starting.yaw+offsets.yaw,pitch:clamp(starting.pitch+offsets.pitch,-1.47,1.47)};
    if(Math.hypot(target.yaw-current.yaw,target.pitch-current.pitch)>.009)
      write({yaw:current.yaw+(target.yaw-current.yaw)*.64,pitch:current.pitch+(target.pitch-current.pitch)*.64});
  }
  button.onclick=async()=>{
    if(active){stop();message('');return;}
    if(pending)return;
    const sensor=window.DeviceOrientationEvent;
    if(!sensor){message('Drag beside the cube to look around.');return;}
    pending=true;
    try{
      if(typeof sensor.requestPermission==='function'&&await sensor.requestPermission()!=='granted'){
        stop();message('Tilt permission is off. Drag beside the cube to look around.');return;
      }
      active=true;pending=false;reset();
      button.setAttribute('aria-pressed','true');
      button.textContent='Tilt on';
      message('Hold the phone still for a moment.');
      window.addEventListener('deviceorientation',receive,{passive:true});
      signalTimer=setTimeout(()=>{
        stop();message('Motion is unavailable. Drag beside the cube to look around.');
      },2000);
    }catch{stop();message('Motion is unavailable. Drag beside the cube to look around.');}
  };
  return {reset,stop};
}
