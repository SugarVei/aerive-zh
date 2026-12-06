import * as T from './vendor/three.module.min.js';

export const v = (x, y, z) => new T.Vector3(x, y, z);
export const mat = (color, roughness = 0.72, metalness = 0) =>
  new T.MeshStandardMaterial({color, roughness, metalness});
const boxGeometry = new T.BoxGeometry();
const sphere = new T.SphereGeometry(1, 24, 18);
export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}
export function box(parent, material, x, y, z, sx, sy, sz) {
  const object = mesh(parent, boxGeometry, material, x, y, z);
  object.scale.set(sx, sy, sz);
  return object;
}
export function oval(parent, material, x, y, z, sx, sy, sz) {
  const object = mesh(parent, sphere, material, x, y, z);
  object.scale.set(sx, sy, sz);
  return object;
}
export function cyl(parent, material, x, y, z, top, bottom, height, segments = 40) {
  return mesh(parent, new T.CylinderGeometry(top, bottom, height, segments), material, x, y, z);
}
export function cushion(width, height, depth, radius = 0.07) {
  const w = width/2 - radius, h = height/2 - radius, d = depth/2 - radius;
  const shape = new T.Shape();
  shape.moveTo(-w, -h); shape.lineTo(w, -h); shape.lineTo(w, h); shape.lineTo(-w, h); shape.closePath();
  const geo = new T.ExtrudeGeometry(shape, {depth:2*d, bevelEnabled:true, bevelSize:radius, bevelThickness:radius, bevelSegments:4, curveSegments:3});
  geo.translate(0, 0, -d);
  return geo;
}
export function curveLine(parent, points, color) {
  const geom = new T.BufferGeometry().setFromPoints(points.map(p=>v(...p)));
  const line = new T.Line(geom, new T.LineBasicMaterial({color}));
  parent.add(line);
}
function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas'); canvas.width=width; canvas.height=height;
  draw(canvas.getContext('2d'), width, height);
  const tex = new T.CanvasTexture(canvas); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
export function fabric(base, grain, isWood = false) {
  let seed = 86;
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const tex = canvasTexture(256,256,(ctx,w,h)=>{
    const img=ctx.createImageData(w,h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const k=4*(y*w+x);
      const noise = (rand()-.5)*grain + (isWood ? (Math.sin(y*.22+1.7*Math.sin(x*.025)+Math.sin(y*.07))*.5+.5*Math.sin(y*.06+x*.01))*grain : ((x%3===0?1:0)-(y%4===2?1:0))*grain*.18);
      for(let c=0;c<3;c++) img.data[k+c]=base[c]+noise;
      img.data[k+3]=255;
    }
    ctx.putImageData(img,0,0);
  });
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  return new T.MeshStandardMaterial({map:tex,roughness:isWood?.55:.94});
}
function fuselageLivery() {
  return canvasTexture(4096,768,(ctx,w,h)=>{
    ctx.fillStyle='#f3f4fa'; ctx.fillRect(0,0,w,h);
    function windowStrip(flip) {
      ctx.save();
      // Each side of the aircraft occupies half the circumference of the UV map.
      ctx.translate(0,flip ? h*.275 : h*.715);
      for(let i=0;i<69;i++){
        if([3,4,19,20,44,45,62,63].includes(i)) continue;
        const x=w*.145+i*w*.01055;
        ctx.fillStyle='#adb4c0'; ctx.beginPath(); ctx.roundRect(x,-5,11,17,4); ctx.fill();
        ctx.fillStyle='#232e45'; ctx.beginPath(); ctx.roundRect(x+1.2,-3.5,8.6,14,3); ctx.fill();
      }
      ctx.strokeStyle='#b1b6c0';ctx.lineWidth=2;
      for(const p of [.161,.351,.626,.808]){
        ctx.beginPath();ctx.roundRect(w*p,-17,36,57,6);ctx.stroke();
        ctx.fillStyle='#435065';ctx.fillRect(w*p+13,-8,12,9);
      }
      ctx.save();ctx.translate(w*.52,flip?40:-17);if(flip)ctx.scale(1,-1);
      ctx.fillStyle='#293142';ctx.font='20px Georgia';ctx.textAlign='center';ctx.fillText('S  T  E  R  N  A',0,0);ctx.restore();
      // Four swept dark panes wrap the nose in the same white and ink livery as the tail.
      ctx.fillStyle='#121a2a';
      for(let i=0;i<4;i++){
        const x=w*.892 + i*38, lift=flip ? 1 : -1;
        ctx.beginPath();ctx.moveTo(x,10*lift);ctx.lineTo(x+17,48*lift);ctx.lineTo(x+53,46*lift);ctx.lineTo(x+35,9*lift);ctx.closePath();ctx.fill();
      }
      ctx.restore();
    }
    windowStrip(false);windowStrip(true);
  });
}
// x runs from the tail toward the nose; z spans the wings.
function revolvedHull(profile, slices=72) {
  const vertices=[], uv=[], indices=[];
  const first=profile[0][0], len=profile.at(-1)[0]-first;
  for(let j=0;j<profile.length;j++) {
    const [x,r,cy]=profile[j];
    for(let i=0;i<=slices;i++) {
      const theta=i/slices*2*Math.PI-Math.PI/2;
      vertices.push(x,cy+Math.sin(theta)*r,Math.cos(theta)*r);
      uv.push((x-first)/len, i/slices);
      if(j>0 && i>0){
        const a=(j-1)*(slices+1)+i-1, b=a+slices+1;
        indices.push(a,b,a+1,a+1,b,b+1);
      }
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();return geo;
}
function aerofoil(parent, sections, color) {
  const pts=[], idx=[];
  const profile=[[0,0],[.08,.72],[.26,1],[.66,.52],[1,0],[.65,-.26],[.24,-.42],[.055,-.38]];
  for(let k=0;k<sections.length;k++) {
    const [z,front,rear,y,thickness]=sections[k];
    for(let n=0;n<profile.length;n++){
      const [t,h]=profile[n];pts.push(front+(rear-front)*t,y+h*thickness,z);
      if(k){const a=(k-1)*profile.length+n,b=(k-1)*profile.length+(n+1)%profile.length,c=a+profile.length,d=b+profile.length;
        idx.push(a,b,c,b,d,c);}
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setIndex(idx);geo.computeVertexNormals();
  const m=mat(color,.48,.19);m.side=T.DoubleSide;return mesh(parent,geo,m);
}
function tailFin(parent) {
  const outline = new T.Shape();
  outline.moveTo(-32,1); outline.lineTo(-29.4,10.4); outline.quadraticCurveTo(-29.2,10.9,-28.6,10.9);
  outline.lineTo(-27.1,10.75); outline.lineTo(-21.1,3.1);outline.lineTo(-17.9,1.1);outline.closePath();
  const geom=new T.ExtrudeGeometry(outline,{depth:.46,bevelSize:.12,bevelThickness:.10,bevelSegments:3});
  geom.translate(0,0,-.23);mesh(parent,geom,mat(0x151923,.43,.18));
  const emblem=new T.Shape();
  emblem.moveTo(-.94,-1.26);emblem.quadraticCurveTo(-.32,-.24,-1.24,-.09);
  emblem.quadraticCurveTo(-.16,.10,.22,1.64);emblem.quadraticCurveTo(.28,.46,1.25,.04);
  emblem.quadraticCurveTo(.18,-.14,-.94,-1.26);
  const mark=mat(0xfff8e8);mark.side=T.DoubleSide;
  for(const sign of [-1,1]) mesh(parent,new T.ShapeGeometry(emblem),mark,-27.5,5.7,sign*.35);
}
function engine(parent,side){
  const assembly=new T.Group();assembly.position.set(5,-2.63,9.65*side);parent.add(assembly);
  const sleeve = mat(0xcbd2df,.24,.61); sleeve.side=T.DoubleSide;
  mesh(assembly,revolvedHull([[-4.1,.84,0],[-3.5,1.12,0],[-1.5,1.59,0],[1.68,1.73,0],[2.22,1.57,0],[2.24,1.40,0],[1.94,1.33,0]],48),sleeve);
  const shadow=mat(0x171c28,.75,.25);
  const fan=cyl(assembly,shadow,1.57,0,0,1.38,1.38,.13);fan.rotation.z=-Math.PI/2;
  const blade=mat(0x616b79,.32,.68);
  const tri=new T.BufferGeometry();tri.setAttribute('position',new T.Float32BufferAttribute([0,.27,0,.1,1.29,.02,.04,1.17,.26],3));tri.computeVertexNormals();blade.side=T.DoubleSide;
  for(let i=0;i<23;i++){mesh(assembly,tri,blade,1.72,0,0).rotation.x=i/23*Math.PI*2;}
  oval(assembly,shadow,1.82,0,0,.46,.33,.33);
  box(assembly,sleeve,-1.2,1.77,0,4.9,1.4,.58);
}
export function makeAirframe() {
  const outer=new T.Group(), wings=new T.Group(), openBody=new T.Group();
  const airframe=new T.Group();airframe.add(outer,wings,openBody);
  const hull=mat(0xffffff,.30,.18);hull.map=fuselageLivery();hull.side=T.DoubleSide;
  const profile=[[-33.2,.06,1.25],[-32,.6,1.17],[-28.5,1.34,.84],[-24,2.21,.45],[-19.5,2.91,.16],[-15,3.17,.02],[-10,3.25,0],[18,3.25,0],[23,3.14,-.02],[26,2.99,-.04],[28.6,2.55,-.12],[30.5,1.97,-.28],[31.7,1.22,-.48],[32.2,.53,-.59],[32.32,.04,-.62]];
  mesh(outer,revolvedHull(profile),hull);tailFin(wings);
  // The roof is lifted only above habitable space. Both pressurised end caps
  // remain at full height, including the dark wraparound flight-deck glass.
  const enamel=mat(0xe8eaf1,.34,.19);enamel.side=T.DoubleSide;
  mesh(openBody,revolvedHull([[-34.2,.03,1.22],[-32.9,.57,1.2],[-30.4,1.32,1.2],[-27.9,2.34,1.30],[-25.4,3.04,1.38],[-24.53,3.45,1.42]]),enamel);
  mesh(openBody,revolvedHull([[28.59,3.49,1.41],[29.7,3.43,1.38],[31.0,3.15,1.33],[32.6,2.64,1.26],[34.2,1.78,1.15],[35,1.02,1.07],[35.4,.05,1.04]]),enamel);
  const glazing=mat(0x172236,.19,.32);glazing.side=T.DoubleSide;
  for(const sign of [-1,1]){
    for(let j=0;j<3;j++){
      const fraction=j/3, next=(j+.89)/3;
      const pane = t=>[32.70-.84*t,3.94-.66*t,sign*(.06+1.88*t)];
      const a=pane(fraction), b=pane(next), c=[b[0]+.54,b[1]-.21,b[2]], d=[a[0]+.54,a[1]-.21,a[2]];
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));g.computeVertexNormals();mesh(openBody,g,glazing);
    }
  }
  for(const side of [-1,1]){
    aerofoil(wings,[[1.65*side,9,-9.2,-.65,1.0],[11*side,4,-9.2,-.68,.72],[23*side,-6.5,-12.1,.44,.31],[31.6*side,-14.1,-15.7,1.88,.13],[32.6*side,-15.6,-15.9,3.1,.05]],0xe0e4ed);
    aerofoil(wings,[[1.15*side,-22,-31,1.13,.61],[10.8*side,-29.3,-32.55,2.1,.19],[13.2*side,-32.1,-32.6,2.55,.04]],0xcecfdb);
    curveLine(wings,[[ -6.1,-.24,7*side],[-7.4,-.23,11*side],[-10.9,.6,23*side],[-14.85,1.94,30*side]],0xb3b9c7);
    engine(wings,side);
  }
  return {airframe,hull:outer,wings,openBody};
}
