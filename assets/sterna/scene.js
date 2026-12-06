import * as T from './vendor/three.module.min.js';
import {makeAirframe, v, mat, mesh} from './scene-geometry.js';
import {buildCabin, buildRoom} from './scene-cabin.js';

const media = new URL('./scene-media/', import.meta.url).href;
const image = file => 'url("' + media + file + '")';
const smooth = t => t*t*(3-2*t);
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const roomName = name => ['lounge','bedroom','bath'].includes(name) ? name : 'lounge';
function still(name, details, mobile) {
  const suffix = mobile ? '-mobile' : '';
  if(name==='exterior') return 'exterior'+suffix+'.webp';
  if(name==='map') return 'map-'+(details.cabin||'all')+suffix+'.webp';
  if(name==='loft') return 'loft-'+roomName(details.room)+'.webp';
  return name==='suite'?'suite.webp':'window-'+(details.cabin==='premium'?'premium':'economy')+'.webp';
}

export function createFlightScene(container, options = {}) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let name='exterior', details={}, selected='', dead=false;
  const underlay=document.createElement('div'), layer=document.createElement('div');
  const fill = el => Object.assign(el.style,{position:'absolute',inset:'0',overflow:'hidden'});
  fill(underlay);fill(layer);
  underlay.setAttribute('aria-hidden','true');layer.setAttribute('aria-hidden','true');
  Object.assign(underlay.style,{backgroundImage:image('sky.webp'),backgroundSize:'cover',backgroundPosition:'50% 50%',backgroundColor:'#88a6d7'});
  container.prepend(underlay);container.append(layer);
  let renderer;
  const fallback=()=>{
    underlay.style.backgroundImage= image(still(name,details,container.clientWidth<container.clientHeight)) + ',' + image('sky.webp');
    underlay.style.backgroundPosition='50% 50%';underlay.style.backgroundSize='cover';
    layer.style.display='none';
  };
  try {renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});}
  catch {
    fallback();
    return {
      setScene(n,d={}){name=n;details={...d};fallback();},
      setSeat(id){selected=id;},setView(){},destroy(){layer.remove();underlay.remove();}
    };
  }
  const canvas=renderer.domElement;Object.assign(canvas.style,{display:'block',height:'100%',width:'100%',touchAction:'pan-y'});
  layer.append(canvas);
  renderer.setClearColor(0x000000,0);renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const world=new T.Scene(),camera=new T.PerspectiveCamera(39,1,.045,1600);
  const ambient = new T.HemisphereLight(0xe5edff,0xc6b8b6,2);
  const fillLight = new T.AmbientLight(0xf8f6f3,0);
  const sun = new T.DirectionalLight(0xfff2da,2.55);
  sun.position.set(-28,55,35);
  sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.017;
  Object.assign(sun.shadow.camera,{left:-4.8,right:4.8,top:4.8,bottom:-4.8,near:.1,far:24});sun.shadow.camera.updateProjectionMatrix();
  const rim = new T.DirectionalLight(0xc7ddff,.92);rim.position.set(26,9,-30);
  world.add(ambient,sun,rim,fillLight);
  const plane=makeAirframe();world.add(plane.airframe);
  let cabin;const rooms=new Map();
  const getCabin=()=>{
    if(!cabin){cabin=buildCabin(options);world.add(cabin.group);}
    return cabin;
  };
  const highlight=mesh(world,new T.PlaneGeometry(1,.66),new T.MeshBasicMaterial({color:0xf7ce7e,transparent:true,opacity:.59,depthWrite:false}));
  highlight.rotation.x=-Math.PI/2;highlight.visible=false;
  let width=1,height=1,aspect=1;
  let viewX=0,viewY=0,aimX=0,aimY=0,transition=null,raf=0,stateVisible=true,contextLost=false,previousRender=0;
  let hovered=null, overCabin=null, captured=null;
  const focus=new T.Vector3(), up=new T.Vector3(0,1,0);
  const current={pos:v(68,20,99),look:v(0,0,0),up:v(0,1,0),fov:39,sx:0,sy:0};
  const end={pos:v(0,0,0),look:v(0,0,0),up:v(0,1,0),fov:39,sx:0,sy:0};
  const ray=new T.Raycaster(), pointer=new T.Vector2();
  const lookAt = (target,pos,look,vertical,fov,dx=0,dy=0)=>{
    target.pos.copy(pos);target.look.copy(look);target.up.copy(vertical);target.fov=fov;target.sx=dx;target.sy=dy;
  };
  function pose(){
    if(name==='exterior'){
      const portrait=aspect<.9;
      // Hold the white fuselage in the lower-right quadrant; the opposite wing sweeps below the title.
      const distance=portrait?72/aspect:Math.max(68,128.8/aspect);
      lookAt(end,v(1.873,.174,1).normalize().multiplyScalar(distance),v(0,0,0),v(0,1,0),45.4,portrait?-.026:-.141,portrait?-.10:-.174);
      return;
    }
    if(name==='map'){
      const zone=getCabin().targets[details.cabin], x=zone?zone.x:0;
      const portrait=aspect<.88;
      let span=zone?zone.length:73;
      const vertical=portrait?v(1,0,0):v(0,0,-1);
      const fov=36;const verticalSpan=portrait?Math.max(span*1.20,(zone?8.55:45)/aspect):Math.max(span*1.04/aspect,zone?9.05:25.6);
      lookAt(end,v(x,verticalSpan/(2*Math.tan(T.MathUtils.degToRad(fov/2)))+1, .03),v(x,.5,0),vertical,fov);
      return;
    }
    if(name==='window'||name==='suite'){
      const location=getCabin().byId.get(selected||details.seat) || getCabin().byId.get(name==='suite'?'1A':'31A');
      const sign=location.z>0?1:-1;
      if(name==='suite') lookAt(end,v(location.x-.65,1.69,location.z*.18),v(25.6,1.5,location.z*.49),v(0,1,0),67);
      else lookAt(end,v(location.x+.12,1.64,sign*1.75),v(location.x+.42,1.82,sign*4.7),v(0,1,0),72);
      return;
    }
    const room=roomName(details.room);
    if(room==='bedroom')lookAt(end,v(-3.15,1.99,2.49),v(.47,.83,-.87),v(0,1,0),67);
    else if(room==='bath')lookAt(end,v(-2.45,1.65,2.84),v(.43,1.30,-1.51),v(0,1,0),65);
    else lookAt(end,v(-2.17,2.00,2.69),v(.08,.84,-1.56),v(0,1,0),64);
  }
  function copyPose(to, from){
    to.pos.copy(from.pos);to.look.copy(from.look);to.up.copy(from.up);
    to.fov=from.fov;to.sx=from.sx;to.sy=from.sy;
  }
  function setVisibility(){
    plane.airframe.visible=name==='exterior'||name==='map';plane.hull.visible=name==='exterior';
    plane.openBody.visible=name==='map';
    // When the roof comes off the floor sits just above the wing roots.
    plane.wings.position.y=name==='map'?-2.0:0;
    if(cabin){cabin.group.visible=['map','window','suite'].includes(name);cabin.ceiling.visible=name!=='map';}
    rooms.forEach((value,key)=>{value.visible=name==='loft'&&roomName(details.room)===key;});
    if(name==='map'){
      underlay.style.backgroundSize='auto 370%';underlay.style.backgroundPosition='center 98%';
    }else if(name==='exterior'){
      underlay.style.backgroundSize=aspect<.9?'auto 106%':'max(100%, 197vh) auto';underlay.style.backgroundPosition='center bottom';
    }else{
      underlay.style.backgroundSize='auto 270%';underlay.style.backgroundPosition='center 88%';
    }
    underlay.style.backgroundImage=name==='exterior'
      ? 'linear-gradient(180deg,rgba(134,144,178,.10) 0%,rgba(143,153,187,.13) 38%,rgba(183,194,218,.38) 52%,rgba(225,229,238,.20) 61%,transparent 68%),'+image('sky.webp')
      : image('sky.webp');
    underlay.style.filter=name==='exterior'?'saturate(.74)':'saturate(.81)';
    const exterior=name==='exterior',interior=!exterior&&name!=='map';
    ambient.intensity=exterior?1.85:interior?1.92:1.44;
    ambient.color.setHex(interior?0xfaf7ed:0xe5edff);ambient.groundColor.setHex(interior?0xcacbd2:0x918995);
    fillLight.intensity=name==='loft'?.42:interior?1.10:.12;
    sun.castShadow=name==='loft';
    if(name==='loft'){ambient.intensity=1.4;ambient.groundColor.setHex(0xaba49b);}
    sun.intensity=interior?2.04:2.72;
    sun.position.set(interior?-5:-25,interior?6:39,interior?-8:28);
    rim.intensity=interior?.32:1.05;
  }
  function invalidate(){if(!raf&&!dead&&!document.hidden&&stateVisible&&!contextLost)raf=requestAnimationFrame(draw);}
  function draw(now){
    raf=0;
    if(dead||contextLost||!stateVisible||document.hidden)return;
    const liveExterior=name==='exterior'&&!reduced.matches;
    if(liveExterior&&!transition&&now-previousRender<38){invalidate();return;}
    previousRender=now;
    if(transition){
      const t=clamp((now-transition.start)/transition.duration,0,1), s=smooth(t),a=transition.from;
      current.pos.lerpVectors(a.pos,end.pos,s);current.look.lerpVectors(a.look,end.look,s);
      current.up.lerpVectors(a.up,end.up,s).normalize();current.fov=T.MathUtils.lerp(a.fov,end.fov,s);
      current.sx=T.MathUtils.lerp(a.sx,end.sx,s);current.sy=T.MathUtils.lerp(a.sy,end.sy,s);
      if(t===1)transition=null;
    }
    viewX+=(aimX-viewX)*.18;viewY+=(aimY-viewY)*.18;
    camera.position.copy(current.pos);focus.copy(current.look);
    if(name==='exterior'){
      const wave=liveExterior?Math.sin(now*.00038):0;
      plane.airframe.rotation.set(wave*.004,liveExterior?Math.sin(now*.00020)*.014:0,wave*.005);
      plane.airframe.position.y=wave*.17;
      camera.position.x+=viewX*.8;camera.position.y+=viewY*.28;
    }else{
      plane.airframe.rotation.set(0,0,0);plane.airframe.position.y=0;
      if(name==='loft'||name==='window'||name==='suite'){
        const dir=focus.clone().sub(camera.position),right=v(0,0,0).crossVectors(dir,v(0,1,0)).normalize();
        focus.addScaledVector(right,viewX*(name==='loft'?1.9:1.25));focus.y-=viewY*.72;
      }
    }
    up.copy(current.up);camera.up.copy(up);camera.lookAt(focus);camera.fov=current.fov;camera.aspect=aspect;
    camera.setViewOffset(width,height,current.sx*width,current.sy*height,width,height);camera.updateProjectionMatrix();
    renderer.render(world,camera);
    if(transition||liveExterior||Math.abs(viewX-aimX)+Math.abs(viewY-aimY)>.003)invalidate();
  }
  function resize(){
    width=Math.max(1,Math.round(container.clientWidth));height=Math.max(1,Math.round(container.clientHeight));aspect=width/height;
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5,1800/Math.max(width,height)));
    renderer.setSize(width,height,false);pose();copyPose(current,end);transition=null;invalidate();
  }
  function mark(id){
    const seat=cabin?.byId.get(id);
    highlight.visible=!!seat&&name==='map'&&!!details.cabin;
    if(highlight.visible){highlight.position.set(seat.x,1.63,seat.z);highlight.scale.set(seat.cabin==='suite'?1.62:.78,seat.cabin==='suite'?1.5:1,1);}
    invalidate();
  }
  function point(event){
    const rect=canvas.getBoundingClientRect();
    pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(pointer,camera);
    const overview=!details.cabin;
    const hits=ray.intersectObjects(overview?cabin.hitzones:cabin.pickables,false);
    const obj=hits[0];
    return obj ? overview ? obj.object.userData.cabin : obj.object.userData.ids[obj.instanceId] : null;
  }
  function onPointerMove(e) {
    if(name==='map'&&cabin&&!transition){
      const id=point(e);
      if(details.cabin){
        const seat=cabin.byId.get(id);const selectable=seat?.cabin===details.cabin&&options.isSeatAvailable?.(id)!==false;
        const next=selectable?id:null;
        if(next!==hovered){hovered=next;mark(hovered||selected);}
        options.onSeatHover?.(next,{x:e.clientX,y:e.clientY});canvas.style.cursor=next?'pointer':'default';
      } else {overCabin=id;canvas.style.cursor=overCabin?'pointer':'default';}
    }else if(captured && ['loft','suite','window'].includes(name)){
      setView(captured.x+(captured.cx-e.clientX)/160,captured.y+(captured.cy-e.clientY)/170);
    }else if(name==='exterior'&&e.pointerType==='mouse'&&!reduced.matches){
      setView(e.clientX/width*2-1,e.clientY/height*2-1);
    }
  }
  function onPointerDown(e){captured={cx:e.clientX,cy:e.clientY,x:aimX,y:aimY};}
  function onPointerUp(e){
    const click=captured&&Math.hypot(e.clientX-captured.cx,e.clientY-captured.cy)<9;
    captured=null;
    if(!click||name!=='map'||transition)return;
    const id=point(e);if(!id)return;
    if(!details.cabin)options.onCabinPick?.(id);
    else if(cabin.byId.get(id)?.cabin===details.cabin&&options.isSeatAvailable?.(id)!==false)options.onSeatPick?.(id);
  }
  function leave(){hovered=null;overCabin=null;captured=null;mark(selected);options.onSeatHover?.(null,{x:0,y:0});}
  function setView(x=0,y=0){aimX=clamp(x,-1,1);aimY=clamp(y,-1,1);invalidate();}
  function setScene(which,info={}){
    const prev=name;name=which;details={...info};selected=info.seat||'';aimX=aimY=viewX=viewY=0;
    hovered=null;options.onSeatHover?.(null,{x:0,y:0});canvas.style.cursor='';
    if(contextLost){fallback();return;}
    if(name==='map'||name==='suite'||name==='window')getCabin();
    if(name==='map'&&options.isSeatAvailable){
      const tint=new T.Color();
      for(const seatMesh of cabin.pickables){
        if(!seatMesh.userData.tintAvailability)continue;
        seatMesh.userData.ids.forEach((id,i)=>seatMesh.setColorAt(i,tint.setHex(options.isSeatAvailable(id)===false?0x858083:0xffffff)));
        seatMesh.instanceColor.needsUpdate=true;
      }
    }
    if(name==='loft'){
      const key=roomName(details.room);if(!rooms.has(key)){const group=buildRoom(key);world.add(group);rooms.set(key,group);}
    }
    const from={pos:current.pos.clone(),look:current.look.clone(),up:current.up.clone(),fov:current.fov,sx:current.sx,sy:current.sy};
    setVisibility();pose();mark(selected);
    if(reduced.matches||info.immediate||prev==='loft'&&name==='loft'){
      transition=null;copyPose(current,end);
      if(prev==='loft'&&name==='loft'&&!reduced.matches) layer.animate([{opacity:.35},{opacity:1}],{duration:340});
    }else {
      transition={start:performance.now(),duration:prev===name?850:1350,from};
      if(name==='loft'||prev==='loft'){copyPose(current,end);transition=null;layer.animate([{opacity:.1},{opacity:1}],{duration:640});}
    }
    invalidate();
  }
  const ro=new ResizeObserver(resize);ro.observe(container);
  const io=new IntersectionObserver(entries=>{stateVisible=entries[0].isIntersecting;invalidate();});io.observe(container);
  function visible(){if(!document.hidden)invalidate();}
  function lost(e){e.preventDefault();contextLost=true;fallback();}
  function restored(){contextLost=false;layer.style.display='block';underlay.style.backgroundImage=image('sky.webp');setScene(name,{...details,immediate:true});resize();}
  canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restored);
  canvas.addEventListener('pointermove',onPointerMove);canvas.addEventListener('pointerdown',onPointerDown);canvas.addEventListener('pointerup',onPointerUp);canvas.addEventListener('pointerleave',leave);
  document.addEventListener('visibilitychange',visible);reduced.addEventListener('change',invalidate);
  resize();setVisibility();invalidate();
  return {setScene,setView,setSeat(id){selected=id;mark(id);},destroy(){
    dead=true;cancelAnimationFrame(raf);ro.disconnect();io.disconnect();document.removeEventListener('visibilitychange',visible);reduced.removeEventListener('change',invalidate);
    const materials=new Set(),geometries=new Set(),textures=new Set();
    world.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)for(const m of [o.material].flat())materials.add(m);});
    for(const m of materials){for(const value of Object.values(m))if(value?.isTexture)textures.add(value);m.dispose();}
    for(const g of geometries)g.dispose();for(const t of textures)t.dispose();renderer.dispose();layer.remove();underlay.remove();
  }};
}
