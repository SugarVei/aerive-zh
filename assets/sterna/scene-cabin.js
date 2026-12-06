import * as T from './vendor/three.module.min.js';
import {v,mat,mesh,box,oval,cyl,cushion,fabric} from './scene-geometry.js';

const groups = [
  {key:'economy', first:21, last:40, front:2.85, pitch:1.18, columns:'ABCDEFHJK', lanes:[-3.0,-2.37,-1.74,-.6,0,.6,1.74,2.37,3.0]},
  {key:'premium', first:10, last:16, front:16, pitch:1.47, columns:'ACDEGHK', lanes:[-2.55,-1.82,-.72,0,.72,1.82,2.55]},
  {key:'suite', first:1, last:2, front:22.8, pitch:2.76, columns:'ADFK', lanes:[-2.42,-.91,.91,2.42]}
];
function windowShape() {
  const s=new T.Shape();s.moveTo(-.7,-.24);s.lineTo(.7,-.24);s.lineTo(.7,3.8);s.lineTo(-.7,3.8);s.closePath();
  const p=new T.Path();p.moveTo(-.47,1.53);p.quadraticCurveTo(-.47,1.31,-.20,1.31);p.lineTo(.20,1.31);p.quadraticCurveTo(.47,1.31,.47,1.53);p.lineTo(.47,2.18);p.quadraticCurveTo(.47,2.44,.20,2.46);p.lineTo(-.20,2.46);p.quadraticCurveTo(-.47,2.44,-.47,2.18);p.closePath();s.holes.push(p);
  return new T.ExtrudeGeometry(s,{depth:.16,bevelEnabled:true,bevelSize:.06,bevelThickness:.09,bevelSegments:4,curveSegments:10});
}
const position = new T.Object3D();
function inst(parent, geo, material, coords) {
  const result=new T.InstancedMesh(geo, material, coords.length);
  coords.forEach(([x,y,z,rz=0],i)=>{
    position.position.set(x,y,z);position.rotation.set(0,0,rz);position.updateMatrix();result.setMatrixAt(i,position.matrix);
  });
  result.computeBoundingSphere();parent.add(result);return result;
}
function seats(parent, data, seatsById, options) {
  const isEcon=data.key==='economy', isSuite=data.key==='suite';
  const width=isEcon?.56:isSuite?.93:.65;
  const pitch=isEcon?.7:isSuite?1.42:.93;
  const locations=[], backs=[], tops=[], monitors=[], arms=[], bases=[], dividers=[];
  const ids=[];const unavailable=[];
  for(let row=data.first;row<=data.last;row++) for(let j=0;j<data.columns.length;j++) {
    const x=data.front-(row-data.first)*data.pitch, z=data.lanes[j], id=row+data.columns[j];
    const available=options.isSeatAvailable?.(id)!==false;
    seatsById.set(id,{x,z,cabin:data.key,id});ids.push(id);
    locations.push([x,.53,z]);backs.push([x-pitch*.45,1.01,z,.115]);tops.push([x-pitch*.43,1.40,z,.11]);
    monitors.push([x-pitch*.6,1.09,z,.11]);unavailable.push(!available);
    bases.push([x,.27,z]);arms.push([x,.73,z-width*.53],[x,.73,z+width*.53]);
    if(isSuite) dividers.push([x,1.0,z-.65]);
  }
  const seatMat=mat(isEcon?0x373a44:0xe6d6b6);
  const seatBase=inst(parent,cushion(pitch,.2,width,.055),seatMat,locations);
  const seatBack=inst(parent,cushion(.19,.96,width,.055),seatMat,backs);
  const seatTop=inst(parent,cushion(.12,.31,width*.86,.033),mat(isEcon?0x9c2735:0xc7ae88),tops);
  inst(parent,cushion(.045,.34,width*.7,.009),mat(0x101b30,.36),monitors);
  inst(parent,cushion(pitch*.85,.1,.085,.025),mat(isEcon?0x999ba6:0x80664d),arms);
  inst(parent,cushion(pitch*.6,.36,width*.82,.036),mat(0x343238),bases);
  if(isSuite)inst(parent,cushion(2.52,1.56,.095,.025),fabric([115,78,53],12,true),dividers);
  for(let i=0;i<ids.length;i++){
    const color=new T.Color(unavailable[i]?0x858083:0xffffff);
    seatBase.setColorAt(i,color);seatBack.setColorAt(i,color);
  }
  for(const m of [seatBase,seatBack,seatTop])m.userData={ids,tintAvailability:m!==seatTop};
  return [seatBase,seatBack,seatTop];
}
function rowNumbers(parent){
  const c=document.createElement('canvas');c.width=2048;c.height=128;
  const x=c.getContext('2d');x.fillStyle='#56555b';x.fillRect(0,0,c.width,c.height);
  x.fillStyle='#e1dad1';x.font='32px Arial';x.textAlign='center';x.textBaseline='middle';
  for(let i=0;i<20;i++)x.fillText(String(40-i),(i+.5)*c.width/20,64);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
  for(const z of [-1.17,1.17]){const a=mesh(parent,new T.PlaneGeometry(23.6,.43),new T.MeshBasicMaterial({map:tex}),-8.36,.012,z);a.rotation.x=-Math.PI/2;}
}
export function buildCabin(options) {
  const group=new T.Group(), ceiling=new T.Group(), byId=new Map(), pickables=[];
  const wall=mat(0xf3f1eb), carpet=mat(0x45434b), warm=mat(0xcab797), trim=mat(0x555154);
  box(group,warm,2,-.15,0,54,.27,6.9);
  box(group,carpet,-8.5,-.052,0,24.2,.10,6.65);rowNumbers(group);
  const wallGeo=windowShape();
  for(const z of [-3.44,3.44]){
    const coords=Array.from({length:38},(_,i)=>[-23.9+i*1.4,0,z]);
    inst(group,wallGeo,wall,coords);
    inst(ceiling,cushion(.97,.40,.055,.016),mat(0xe2e1db),coords.map(([x,y])=>[x,2.32,z+Math.sign(z)*.16]));
    box(group,trim,2,3.87,z,53.3,.055,.26);
    box(ceiling,wall,2,2.92,z*.73,53,.64,1.18);
    box(ceiling,mat(0x999490),2,2.61,z*.58,53,.043,.065);
  }
  // The cutaway removes the ceiling, preserving luggage bins for the seat-level camera.
  box(ceiling,wall,2,3.87,0,53,.12,6.95);
  group.add(ceiling);
  for(const data of groups) pickables.push(...seats(group,data,byId,options));
  for(const x of [-22.55,4.7,17.5,24.3]){
    for(const z of [-2.79,2.79])box(group,wall,x,1.24,z,1.13,2.47,1.06);
  }
  box(group,mat(0x332c2b),24.55,1.36,0,.2,2.7,6.85);
  box(group,mat(0xa89270),24.42,1.32,0,.018,2.39,1.14);
  box(group,mat(0x3f3b38),24.4,1.30,0,.025,2.28,1.07);
  box(group,mat(0x222327),24.38,2.29,0,.038,.13,.63);
  const sofa=mat(0x822432),table=mat(0xd6c4a5);
  box(group,sofa,26.9,.56,-2.14,2.64,.8,1.35);
  box(group,sofa,26.9,.96,-2.68,2.64,.83,.27);
  cyl(group,table,26.9,.62,-.35,.63,.63,.12);
  box(group,mat(0xf3e3cb),26.8,.52,1.84,2.71,.62,1.62);
  const targets={economy:{x:-8.35,length:24.3},premium:{x:11.55,length:10.9},suite:{x:21.45,length:6.05},loft:{x:27,length:5.2}};
  const hitzones=[];
  for(const [key, zone] of Object.entries(targets)){
    const object=box(group,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0,depthWrite:false}),zone.x,2.3,0,zone.length,.04,6.9);
    object.userData.cabin=key;hitzones.push(object);
  }
  return {group,ceiling,byId,pickables,hitzones,targets};
}

function lamp(g,x,y,z,r) {
  oval(g,new T.MeshBasicMaterial({color:0xffe9bb}),x,y,z,r,r,r);
}
function walls(g, type) {
  const wall=fabric([215,206,189],5),floor=fabric([179,151,114],16,true);
  box(g,floor,0,-.1,0,8.5,.2,8.5);
  box(g,wall,0,3.12,0,8.5,.2,8.5);
  const windowGeo=windowShape(), cream=mat(0xeee8db);
  for(let i=-3;i<=3;i++)mesh(g,windowGeo,cream,i*1.4,0,-3.45);
  box(g,type==='lounge'?fabric([98,68,40],14,true):wall,3.7,1.57,0,.26,3.2,7.6);
  box(g,wall,0,1.57,3.82,8,3.2,.21);
  box(g,wall,-3.78,1.57,0,.18,3.2,7.6);
}
export function buildRoom(room) {
  const g=new T.Group(); walls(g,room);
  const cream=fabric([222,209,180],7), red=fabric([114,31,39],8), brown=fabric([109,73,44],12,true);
  const gold=mat(0xb39458,.35,.52), softWhite=mat(0xf0e4cc),coal=mat(0x292423);
  const put=(material,x,y,z,width,height,depth,r=.075)=>mesh(g,cushion(width,height,depth,r),material,x,y,z);
  if(room==='lounge') {
    box(g,fabric([202,186,158],12),0,.025,-.1,5.5,.05,4.3);
    for(const x of [-1.07,0,1.07]){
      put(red,x,.44,-2.02,1.06,.48,1.08);put(red,x,.9,-2.50,1.07,.73,.29);
    }
    put(red,1.61,.44,-1.49,1.2,.5,2.15);put(red,2.11,.89,-1.48,.25,.78,2.12);
    for(const x of [-.9,.74])put(softWhite,x,.93,-2.24,.54,.52,.22);
    cyl(g,cream,.05,.56,-.45,1.02,1.02,.15,64);cyl(g,gold,.05,.27,-.45,.34,.46,.48,48);
    cyl(g,gold,.42,.655,-.55,.34,.34,.032);put(red,-.27,.669,-.38,.39,.08,.27,.016);
    for(const x of [-2.02]){cyl(g,gold,x,.47,-1.36,.048,.07,.9);lamp(g,x,1.0,-1.36,.16);}
    oval(g,cream,-.1,.29,1.03,.55,.31,.42);
  } else if(room==='bedroom'){
    box(g,fabric([204,187,159],12),.5,.024,-.48,4.9,.046,4.35);
    put(brown,.26,.3,-.58,3.05,.43,2.45);put(cream,.26,.61,-.58,3.03,.36,2.45);
    put(red,-.53,.83,-.58,.71,.073,2.47,.028);
    box(g,brown,1.88,1.0,-.58,.15,1.95,2.95);
    for(let i=0;i<8;i++)put(cream,1.77,1.07,-1.77+i*.34,.18,1.49,.33);
    for(const z of [-1.19,.02])put(softWhite,1.13,.9,z,.72,.22,1.05);
    for(const z of [-2.33,1.2]){
      put(brown,1.51,.38,z,.8,.74,.65,.025);lamp(g,1.68,1.57,z,.125);
    }
  }else{
    const stone=fabric([214,200,180],7), glass=new T.MeshPhysicalMaterial({color:0xd7e4ed,transparent:true,opacity:.18,roughness:.1,depthWrite:false});
    box(g,stone,-.19,.01,-2.38,3.14,.10,1.99);
    box(g,glass,-.19,1.38,-1.42,3.1,2.65,.034);
    for(const x of [-1.75,1.36])box(g,gold,x,1.36,-1.42,.045,2.72,.055);
    box(g,gold,-.19,2.71,-1.42,3.17,.05,.06);
    box(g,brown,2.90,.54,-.19,1.18,.92,2.53);
    box(g,stone,2.9,1.05,-.19,1.24,.14,2.64);
    oval(g,softWhite,2.90,1.18,-.21,.42,.17,.49);
    const mirror=cyl(g,gold,3.52,1.95,-.19,.61,.61,.042,64);mirror.rotation.z=Math.PI/2;
    const face=cyl(g,mat(0xbbbbaf,.16,.66),3.485,1.95,-.19,.56,.56,.025,64);face.rotation.z=Math.PI/2;
  }
  // Furniture interrupts the daylight entering through the window wall.
  g.traverse(object=>{
    if(!object.isMesh)return;
    object.receiveShadow=true;
    object.castShadow=object.position.y>.18&&object.position.y<2.7&&Math.abs(object.position.x)<3.6&&object.position.z>-3.30;
  });
  return g;
}
