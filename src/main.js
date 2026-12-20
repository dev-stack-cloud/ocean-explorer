import './style.css'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {buildIslands,coastRadius} from './islands.js'
import {ocean,swell} from './water.js'
import {rig,atmosphere,wildlife,makeChest} from './world.js'
import {fishing,species} from './fishing.js'
import {OceanAudio} from './audio.js'
import {HUD,$} from './ui.js'

const sites=[
 {name:'Маяк Авроры',x:3,z:-162,r:52,kind:'light',cache:[.106,.666],clue:'На пляже у маяка',relic:'Полярная звезда'},
 {name:'Врата прилива',x:-216,z:-58,r:64,kind:'arch',cache:[.018,-.096],clue:'Под каменной аркой',relic:'Секстант'},
 {name:'Солнечный храм',x:295,z:-272,r:78,kind:'ruins',cache:[0,.338],clue:'У ступеней храма',relic:'Диск солнца'},
 {name:'Каскады тумана',x:270,z:194,r:70,kind:'falls',cache:[.09,.414],clue:'У подножия водопада',relic:'Кристалл росы'},
 {name:'Бухта обломков',x:-194,z:305,r:55,kind:'cove',cache:[-.36,.68],clue:'За остовом корабля',relic:'Компас капитана'}
]
const {sin,cos,hypot,PI,abs,atan2}=Math,{clamp,damp}=T.MathUtils,V=T.Vector3
const SAVE='aurora-v1'
const defaults={x:0,z:0,heading:0,hour:14.55,target:0,visited:[],found:[],fish:species.map(()=>0),total:0,won:false,sound:true,quality:matchMedia('(pointer:coarse)').matches?1:2}
let stored
try{stored=JSON.parse(localStorage.getItem(SAVE))}catch{}
const g={...defaults,...stored,mode:'sail',anchor:false,auto:false,speed:stored?0:3.7,throttle:0}
let dirty=!!stored
function save(){if(!dirty)return;try{localStorage.setItem(SAVE,JSON.stringify(Object.fromEntries(Object.keys(defaults).map(k=>[k,g[k]]))))}catch{}}
const keys=new Set(),player={x:0,z:0,y:0,yaw:0,pitch:0}
let t=0,menu='',turn=0,near,drag=null,zoom=1,orbit=(innerWidth<innerHeight?.21:.61),tilt=.135,orientation=(innerWidth<innerHeight?.21:.61),look=.135,modeBefore,walkPhase=0,lastStep=0
const scene=new T.Scene(),cam=new T.PerspectiveCamera(48,1,.065,1450)
scene.add(cam);scene.fog=new T.FogExp2(0xb4dfee,.00285)
const audio=new OceanAudio(),hud=HUD(g,sites,species,action)
let renderer,boat,land,chests,fish,ready=false,frames=0,lastSave=0
function resize(){
 if(!renderer)return
 const ratio=innerWidth/innerHeight
 cam.aspect=ratio;cam.updateProjectionMatrix()
 renderer.setPixelRatio(Math.min(devicePixelRatio,[.76,1,1.6][g.quality],Math.sqrt([950000,1750000,3200000][g.quality]/(innerWidth*innerHeight))))
 renderer.setSize(innerWidth,innerHeight,false)
 renderer.shadowMap.enabled=g.quality>0
}
function nearest(x,z){
 let n={d:Infinity}
 sites.forEach((s,i)=>{
  const d=hypot(s.x-x,s.z-z)-coastRadius(s,atan2(z-s.z,x-s.x))
  if(d<n.d)n={site:s,d,index:i,chest:chests[i]}
 })
 return n
}
function panel(type=''){
 menu=type;keys.clear();drag=null;hud.panel(type)
 if(type){$('screen').classList.remove('clean');save()}
}
function stop(){
 g.auto=false;g.throttle=g.speed=turn=0;g.anchor=true
}
function checkWin(){
 save()
 if(!g.won&&g.found.length===5&&g.fish.filter(Boolean).length>=3){
  g.won=true;save();audio.cue('win');panel('win')
 }
}
function caught(i){
 g.mode=modeBefore;fish.hide();keys.delete('Space')
 if(i===null){hud.toast('Рыба сорвалась. Нажмите F для нового заброса');audio.cue('lost')}
 else if(i!==undefined){
  const kg=[.3,1.2,5,9,7,23][i]*(1+Math.random()*2.4)
  g.total++;g.fish[i]=Math.max(g.fish[i],kg)
  hud.toast(species[i]+' · '+kg.toFixed(2)+' кг',4300);checkWin()
 }
}
function action(code){
 if(!ready)return
 dirty=true
 if(code.startsWith('site')){g.auto=false;g.target=+code.slice(4);panel('map');return}
 switch(code){
 case 'close':panel();break
 case 'map':case 'journal':case 'pause':case 'help':case 'reset':
  panel(menu===code?'':code);audio.cue('map');break
 case 'restart':dirty=false;localStorage.removeItem(SAVE);location.reload();break
 case 'full':(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())?.catch(()=>{});break
 case 'rest':g.hour=g.hour>=6&&g.hour<17.66?17.67:g.hour>=17.66&&g.hour<19?21.5:6.42;panel();save();break
 case 'quality':g.quality=(g.quality+1)%3;resize();panel('pause');break
 case 'sound':g.sound=!g.sound;audio.enable(g.sound);if(g.sound)audio.cue('click');if(menu)panel(menu);save();break
 case 'auto':if(g.mode==='sail'){g.auto=!g.auto;g.anchor=false;if(!g.auto)g.throttle=0
  panel();hud.toast(g.auto?'Курс на '+sites[g.target].name:'Ручное управление');audio.cue('bell')}break
 case 'move':if(g.mode==='sail'){g.auto=g.anchor=false;g.throttle=g.throttle>.96?0:Math.min(1,g.throttle+.5);hud.toast('W / S — скорость  ·  A / D — поворот')}break
 case 'anchor':if(g.mode==='sail'){if(g.anchor)g.anchor=false;else stop();audio.cue('bell')}break
 case 'deck':
  if(g.mode==='land')return action('treasure')
  if(g.mode==='fish')break
  g.mode=g.mode==='sail'?'deck':'sail'
  if(g.mode==='deck'){
   stop();Object.assign(player,{x:-.5,z:6.78,y:1.69,yaw:.07,pitch:-.12})
   hud.toast('WASD — ходьба  ·  Потяните для обзора')
  }
  audio.cue('step');break
 case 'land':
  if(!['deck','sail'].includes(g.mode)||near.d>32)return
  stop();g.mode='land'
  const {site:s,index}=near
  Object.assign(player,{x:s.x-.09*s.r,z:s.z+.843*s.r,yaw:atan2(s.cache[0]+.09,.843-s.cache[1]),pitch:-.10})
  player.y=land.height(player.x,player.z)+1.68
  if(!g.visited.includes(index))g.visited.push(index)
  hud.toast(s.name+(g.found.includes(index)?'':' · '+s.clue));audio.cue('treasure');save();break
 case 'treasure':
  if(g.mode==='land'&&!g.found.includes(near.index)&&hypot(player.x-near.chest.pos.x,player.z-near.chest.pos.z)<3.2){
   g.found.push(near.index);audio.cue('treasure');hud.toast(near.site.relic+' · '+g.found.length+' из 5',4400)
   if(g.found.length<5)g.target=sites.findIndex((_,i)=>!g.found.includes(i))
   checkWin()
  }break
 case 'return':
  if(g.mode==='land'){g.mode='sail';g.heading=atan2(g.x-near.site.x,near.site.z-g.z);orbit=.32;audio.cue('bell');hud.toast('W или S — поднять якорь и отплыть')}
  break
 case 'fish':
  if(g.mode==='fish'){caught();return}
  if(g.mode==='land')return
  $('toast').style.opacity=0;modeBefore=g.mode;stop();g.mode='fish'
  const a=g.heading+PI/2
  fish.start(nearest(g.x+sin(a)*14,g.z-cos(a)*14).d>5?1:-1)
  break
 }
}
function input(){
 const bind={KeyM:'map',KeyJ:'journal',KeyV:'sound',KeyE:'deck',KeyQ:'land',KeyF:'fish',KeyR:'return',Space:'anchor',F1:'help'}
 function gesture(){if(g.sound&&!audio.enabled)audio.enable(true)}
 window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||!ready)return
  if(e.code==='Space'||e.code==='F1')e.preventDefault()
  gesture();if(e.repeat)return
  if(e.code==='Escape'){panel(menu?'':'pause');return}
  if(menu){if(bind[e.code]===menu)panel();return}
  if(e.code==='KeyH')$('screen').classList.toggle('clean')
  keys.add(e.code)
  if(e.code==='Space'&&g.mode==='fish')return
  if(bind[e.code])action(bind[e.code])
 })
 window.addEventListener('keyup',e=>keys.delete(e.code))
 document.addEventListener('pointerdown',e=>{
  gesture()
  const b=e.target.closest('[data-key]')
  if(b){e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(b.dataset.key);return}
  if(menu||e.target!==$('view'))return
  if(g.mode==='fish'){keys.add('Space');return}
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};$('view').setPointerCapture(e.pointerId)
 })
 document.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId||menu)return
  let dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY
  if(g.mode==='sail'){orbit+=dx*.006;tilt=clamp(tilt+dy*.004,-.10,.94)}
  else{player.yaw+=dx*.005;player.pitch=clamp(player.pitch-dy*.004,-1.31,1.22)}
 })
 for(let ev of ['pointerup','pointercancel'])document.addEventListener(ev,e=>{
  if(e.pointerId===drag?.id)drag=null
  const b=e.target.closest('[data-key]');if(b)keys.delete(b.dataset.key)
  if(g.mode==='fish')keys.delete('Space')
 })
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');if(b){b.blur();action(b.dataset.action)}else if(e.target===$('panel'))panel()
 })
 $('view').ondblclick=()=>{orbit=.61;tilt=.135;zoom=1}
 $('view').onwheel=e=>{if(!menu&&g.mode==='sail')zoom=clamp(zoom+e.deltaY*.00065,.64,1.75)}
 addEventListener('blur',()=>{keys.clear();drag=null;save()})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&ready){save();if(!menu&&dirty)panel('pause');audio.enable(false)}})
 addEventListener('pagehide',save);addEventListener('resize',resize)
}
function navigation(dt,forward,steer){
 if(forward||steer){
  if(!dirty)hud.toast('Найдите 5 реликвий и поймайте 3 вида рыб · J — журнал',5000)
  g.auto=false;dirty=true
 }
 if(forward){
  g.anchor=false;g.throttle=clamp(g.throttle+forward*dt*.61,-.32,1)
 }
 if(g.auto){
  const goal=sites[g.target],d=hypot(goal.x-g.x,goal.z-g.z)-goal.r
  let bearing=atan2(goal.x-g.x,g.z-goal.z)
  if(d<24){stop();audio.cue('bell');hud.toast('Прибыли · '+goal.name)}
  else{
   let closest=Infinity
   const course=bearing
   for(const s of sites)if(s!==goal){
    const dx=s.x-g.x,dz=s.z-g.z,l=hypot(dx,dz),cross=dx*cos(course)+dz*sin(course),along=dx*sin(course)-dz*cos(course)
    if(along>0&&along<d&&abs(cross)<s.r+23&&l<closest){
     closest=l;bearing=atan2(dx,-dz)-(cross>0?1:-1)*Math.asin(Math.min(.999,(s.r+24)/l))
    }
   }
   const gap=atan2(sin(bearing-g.heading),cos(bearing-g.heading))
   steer=clamp(gap*2.85,-1,1);g.throttle=clamp(1-abs(gap)*.94,0,1)*clamp((d-18)*.052,.21,1)
  }
 }
 turn=damp(turn,steer*.54,4.6,dt);g.heading+=turn*dt
 g.speed=damp(g.speed,g.throttle*10,g.anchor?4:g.auto?.96:abs(g.throttle)>.01?.72:.34,dt)
 if(abs(g.speed)<.008)g.speed=0
 const nx=g.x+sin(g.heading)*g.speed*dt,nz=g.z-cos(g.heading)*g.speed*dt
 const n=nearest(nx,nz)
 if(n.d<12&&n.d<near.d-.00001){
  stop();hud.toast('Мелководье · Q для высадки')
 }else{g.x=nx;g.z=nz;near=n}
 if(hypot(g.x,g.z)>850&&!g.auto){g.auto=true;g.anchor=false;hud.toast('Возвращаемся к архипелагу')}
}
const beam=[[-9.5,0],[-8.4,1.10],[-7,1.88],[-5,2.53],[-2,2.80],[1.5,2.80],[4.5,2.62],[7,2.38],[9,2.12]]
function walk(dt,f,r){
 const deck=g.mode==='deck',p=player
 const speed=keys.has('ShiftLeft')?5.6:deck?2.6:3.5
 const step=speed*dt/Math.max(1,hypot(f,r))
 let x=p.x+(sin(p.yaw)*f+cos(p.yaw)*r)*step,z=p.z+(-cos(p.yaw)*f+sin(p.yaw)*r)*step
 if(deck){
  z=clamp(z,-8.35,8.28)
  const i=beam.findIndex(b=>b[0]>=z),[a,b]=beam[i-1],[c,d]=beam[i],lim=b+(d-b)*(z-a)/(c-a)-.56
  x=clamp(x,-lim,lim)
  for(const mz of [-4.5,1.7]){
   let len=hypot(x,z-mz);if(len<.56&&len>0){x*=.56/len;z=mz+(z-mz)*.56/len}
  }
  if(abs(x)<.89&&abs(z-5.6)<.57){if(abs(p.x)>=.89)x=p.x;else z=p.z}
  p.y=damp(p.y,1.69+(abs(x)<.82&&abs(z+1.55)<1?.18:0),11,dt)
 }else{
  const ok=(xx,zz)=>{const h=land.height(xx,zz);return h>.35&&h<land.height(p.x,p.z)+.51&&h>land.height(p.x,p.z)-1.1&&!land.blocked?.(xx,zz)&&hypot(xx-near.chest.pos.x,zz-near.chest.pos.z)>.84}
  if(!ok(x,p.z))x=p.x;if(!ok(x,z))z=p.z
  p.y=damp(p.y,land.height(x,z)+1.68,13,dt)
 }
 walkPhase+=hypot(x-p.x,z-p.z)*3.3;p.x=x;p.z=z
 if(walkPhase-lastStep>PI){audio.cue('step');lastStep=walkPhase}
 const eye=p.y+.038*sin(walkPhase)
 cam.position.set(x,eye,z)
 if(deck){cam.position.y+=2;cam.position.applyMatrix4(boat.matrixWorld)}
 cam.rotation.set(p.pitch,-p.yaw-(deck?g.heading:0),deck?boat.rotation.z*.44:0,'YXZ')
}
function chase(dt){
 orientation=damp(orientation,orbit,9,dt);look=damp(look,tilt,9,dt)
 const distance=zoom*37.8*Math.max(1,.82/cam.aspect)
 const a=orientation-g.heading,y=8.9+distance*sin(look)
 cam.position.set(g.x+sin(a)*distance*cos(look),Math.max(2.3,y),g.z+cos(a)*distance*cos(look))
 cam.position.y=Math.max(cam.position.y,land.height(cam.position.x,cam.position.z)+3)
 cam.lookAt(g.x,8.9+boat.position.y*.21,g.z)
}
async function init(){
 renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'})
 renderer.shadowMap.type=T.PCFSoftShadowMap;resize()
 const [ship,sky]=await Promise.all([new GLTFLoader().loadAsync('./ship.glb'),atmosphere(scene)])
 boat=ship.scene;scene.add(boat);const helm=boat.getObjectByName('Helm')
 const cloth=rig(boat),birds=wildlife(scene,boat),water=ocean(scene,sites)
 land=buildIslands(scene,sites)
 const cacheLight=new T.PointLight(0xffad28,0,4);scene.add(cacheLight)
 chests=sites.map(s=>makeChest(scene,s,land,cacheLight));near=nearest(g.x,g.z)
 fish=fishing(scene,cam,boat,g,audio,caught);input()
 const focus=new V()
 function step(dt){
  t+=dt;g.hour=(g.hour+dt*.038)%24
  const f=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))
  const r=Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))
  if(g.mode==='sail')navigation(dt,f,r)
  const y=swell(g.x,g.z,t)
  boat.position.set(g.x,y*.47,g.z)
  boat.rotation.set(.024*sin(t*1.32)+.012*cos(t*.92),-g.heading,.039*sin(t*1.62)+.016*sin(.87*t)+turn*.115,'YXZ')
  if(helm)helm.rotation.z=turn*-2.3
  boat.updateMatrixWorld()
  cam.fov=damp(cam.fov,g.mode==='sail'?48+abs(g.speed)*.22:g.mode==='fish'?64:74,8,dt);cam.updateProjectionMatrix()
  if(g.mode==='sail')chase(dt)
  else if(g.mode==='fish')fish.update(t,dt,keys.has('Space'))
  else walk(dt,f,r)
  cam.updateMatrixWorld()
  g.viewHeading=g.mode==='land'?player.yaw:g.mode==='deck'?player.yaw+g.heading:g.heading
  g.walkX=player.x;g.walkZ=player.z
  focus.copy(g.mode==='land'?cam.position:boat.position)
  const env=sky(t,g.hour,focus)
  cloth(t,env.night);birds(t,g.speed,env.night);water(t,cam,boat,g.speed,env)
  land.update(t,env.night,cam);cacheLight.intensity=0;chests.forEach((c,i)=>c.update(t,g.found.includes(i),near.index===i&&(frames===0||near.d<65)))
  hud.update(t,cam,near)
  if(t-lastSave>4){lastSave=t;save()}
 }
 let prev=0
 function frame(ms){
  const dt=prev?Math.min(.066,(ms-prev)/1000):.016;prev=ms
  if(!menu&&!document.hidden){
   step(dt);renderer.render(scene,cam);frames++
   if(!ready){ready=true;$('load').hidden=true}
  }
  audio.update({dt,speed:abs(g.speed)*.1,night:1-T.MathUtils.smoothstep(sin((g.hour-6)*PI/12),-.19,.22),mode:g.mode,paused:!!menu,shore:clamp(1-near.d/100,0,1)})
  requestAnimationFrame(frame)
 }
 if(import.meta.env.DEV)window.qa={g,cam,scene,renderer,boat,land,chests,sites,action,step,keys,get frames(){return frames},get near(){return near}}
 requestAnimationFrame(frame)
}
init().catch(error=>{console.error(error);$('load').querySelector('small').textContent='Ошибка запуска. Проверьте WebGL 2 и обновите страницу.'})
