import {coastRadius} from './islands.js'
import {Vector3} from 'three'
export const $=id=>document.getElementById(id)
const PI=Math.PI, tau=PI*2
const icons={
 sound:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8M19 5q7 7 0 14',
 mute:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
 pause:'M8 5h2v14H8zM15 5h2v14h-2z',
 book:'M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.6 1.6M18.4 18.4 20 20M4 20l1.6-1.6M18.4 5.6 20 4',
 moon:'M20.8 14a9 9 0 0 1-11-11 9.2 9.2 0 1 0 11 11Z',
 sail:'M11 3v12H3ZM14 6l6 9h-6ZM2 18h20l-3 3H5Z',
 anchor:'M12 8a3 3 0 1 1 0-6 3 3 0 1 1 0 6v14M7 11h10M2 14c2 9 18 9 20 0M2 18v-4l4 2m16 2v-4l-4 2',
 fish:'M2 5c7 2 7 12 0 14 4-10 12-15 20-7-7 9-16 3-20-7M17 11v.5',
}
const icon=name=>'<svg viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'
function put(id,str){if($(id)._html!==str){$(id)._html=str;$(id).innerHTML=str}}
const btn=(action,key,name)=>'<button data-action="'+action+'"><kbd>'+key+'</kbd>'+name+'</button>'
const polar=(r,a)=>[r*Math.sin(a),-r*Math.cos(a)]
function line(c,x,y,u,v,color,w=1){
 c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=color;c.lineWidth=w;c.stroke()
}
function circle(c,x,y,r,color,w=1,fill=false){
 c.beginPath();c.arc(x,y,r,0,tau);c.lineWidth=w
 if(fill){c.fillStyle=color;c.fill()}else{c.strokeStyle=color;c.stroke()}
}
function drawGauge(speed){
 let c=$('dial').getContext('2d')
 c.setTransform(2,0,0,2,144,144);c.clearRect(-72,-72,144,144)
 const grad=c.createRadialGradient(0,0,0,0,0,65);grad.addColorStop(0,'#06223822');grad.addColorStop(1,'#071b2f91')
 circle(c,0,0,61,grad,0,true)
 for(let i=0;i<=50;i++){
  const a=-2.35+4.7*i/50
  line(c,...polar(i%5?53:47,a),...polar(57,a),i/50<=speed?'#ffdf94':'#fffae8a3',i%5?1:2)
 }
 c.lineCap='round'
 for(let [size,len,col] of [[1,1,'#fffcdf8c'],[3,Math.max(.003,speed),'#ffdc90']]){
  c.beginPath();c.arc(0,0,62,-3.92,-3.92+4.7*len);c.lineWidth=size;c.strokeStyle=col;c.stroke()
 }
 for(let i of [-1,1])line(c,i*41,49,i*16,49,'#f8e7bd98')
 c.fillStyle='#ffdf9d';c.save();c.translate(0,49);c.rotate(PI/4);c.fillRect(-3,-3,6,6);c.restore()
}
function compass(deg,goal){
 const c=$('scale').getContext('2d')
 c.setTransform(2,0,0,2,460,0);c.clearRect(-230,0,460,48);c.textAlign='center'
 const offset=((goal-deg+540)%360)-180
 for(let i=Math.floor(deg/5)*5-85;i<deg+85;i+=5){
  let x=(i-deg)*2.9
  if(i%45===0){
   c.font='600 '+(i%90?'12px':'16px')+' Cinzel';c.fillStyle=i%360?'#fffbea':'#ffe4a7'
   c.shadowColor='#032030';c.shadowBlur=5;c.fillText(['N','NE','E','SE','S','SW','W','NW'][((i/45)%8+8)%8],x,17);c.shadowBlur=0
  }
  line(c,x,i%15?28:23,x,33,'#fffbebbf',i%15?1:1.6)
 }
 line(c,-225,33,225,33,'#fffbeb65')
 c.fillStyle='#ffdb91';c.beginPath();c.moveTo(-5,45);c.lineTo(5,45);c.lineTo(0,37);c.fill()
 if(Math.abs(offset)<74){c.save();c.translate(offset*2.9,29);c.rotate(PI/4);c.fillRect(-3.5,-3.5,7,7);c.restore()}
}
function chart(canvas,g,sites,big=false){
 const c=canvas.getContext('2d'),n=canvas.width/2,res=big?Math.max(540,Math.hypot(g.x,g.z)+100):g.mode==="land"?102:244,scale=n/res
 const walking=g.mode==="land"&&!big,ox=big?0:walking?g.walkX:g.x,oz=big?0:walking?g.walkZ:g.z
 c.setTransform(1,0,0,1,n,n);c.clearRect(-n,-n,2*n,2*n)
 const grid=big?100:75
 for(let i=-16;i<=16;i++){
  const x=(i*grid-ox)*scale,z=(i*grid-oz)*scale
  line(c,x,-n,x,n,'#9bddef26');line(c,-n,z,n,z,'#9bddef26')
 }
 for(let i=1;i<=3;i++)circle(c,0,0,n*i*.305,'#9fdade44',1)
 if(!big)for(let i=0;i<72;i++){const a=i*tau/72;line(c,...polar(i%9?n-9:n-21,a),...polar(n-4,a),'#fce0a788',i%9?1:3)}
 let px=(g.x-ox)*scale,pz=(g.z-oz)*scale
 c.setLineDash([7,9]);const site=sites[g.target]
 line(c,px,pz,(site.x-ox)*scale,(site.z-oz)*scale,'#ffdc91b3',big?3:2);c.setLineDash([])
 sites.forEach((s,j)=>{
  const x=(s.x-ox)*scale,z=(s.z-oz)*scale
  for(let [f,col] of [[1.27,'#49bdc935'],[1.12,'#43a4ab88'],[1,'#efdcac'],[.86,'#8da976'],[.67,'#507d64'],[.47,'#315854']]){
   c.beginPath()
   for(let i=0;i<100;i++){
    const a=i*tau/100,r=coastRadius(s,a)*scale*f*(1+(.92-f)*.1*Math.sin(a*6+j))
    c.lineTo(x+Math.cos(a)*r,z+Math.sin(a)*r)
   }
   c.closePath();c.fillStyle=col;c.fill()
  }
  if(big){
   c.fillStyle='#fff9d8';c.textAlign='center';c.shadowColor='#00101a';c.shadowBlur=6;c.font='600 23px Manrope';c.fillText(s.name,x,z+s.r*scale+25);c.shadowBlur=0
  }
  if(j===g.target||g.found.includes(j)){
   c.save();c.translate(x,z);c.rotate(PI/4);c.fillStyle='#062739';c.fillRect(-10,-10,20,20);c.fillStyle=j===g.target?'#ffcc6a':'#b8ffee';c.fillRect(-7,-7,14,14);c.restore()
  }
 })
 if(walking){circle(c,px,pz,6,'#fff3d2',2,true);px=pz=0}
 c.save();c.translate(px,pz);c.rotate(big?g.heading:g.viewHeading)
 c.beginPath();c.moveTo(0,-19);c.lineTo(13,15);c.lineTo(0,9);c.lineTo(-13,15);c.closePath();c.lineWidth=4;c.strokeStyle='#001e30';c.stroke();c.fillStyle='#fff1c8';c.fill();c.restore()
 if(big){c.font='600 25px Cinzel';c.fillStyle='#ffda92';c.textAlign='center';c.fillText('N',0,-n+38)}
 return res
}
export function HUD(g,sites,species,action){
 for(let name of ['book','pause'])put(name,icon(name))
 let toastTimer,next=0
 function toast(text,ms=3300){put('toast',text);$('toast').style.opacity=1;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').style.opacity=0},ms)}
 function update(t,cam,near){
  const land=g.mode==='land',deck=g.mode==='deck',fish=g.mode==='fish',sail=g.mode==='sail',site=sites[g.target]
  const p=land?near.chest.pos:site
  let dist=Math.hypot(p.x-cam.position.x,p.z-cam.position.z)
  const v=new Vector3(p.x,land?p.y+2.35:site.r*.59,p.z).project(cam)
  let show=(sail||land)&&(!land||!g.found.includes(near.index))&&v.z<1&&Math.abs(v.x)<.91&&v.y<.675&&v.y>-.68
  $('target').hidden=!show
  if(show){
   $('target').style.left=(50+v.x*50)+'%';$('target').style.top=(50-v.y*50)+'%'
   put('target',Math.round(land?dist:Math.max(0,Math.hypot(p.x-g.x,p.z-g.z)-site.r))+' м<i></i>')
  }
  if(t<next&&t!==0)return;next=t+.055
  const deg=(g.viewHeading*180/PI%360+360)%360
  compass(deg,(land?Math.atan2(p.x-g.walkX,g.walkZ-p.z):Math.atan2(site.x-g.x,g.z-site.z))*180/PI+360)
  put('degrees',String(Math.round(deg)%360).padStart(3,'0')+'°')
  chart($('mini'),g,sites)
  const tm=Math.floor(g.hour*60)
  put('time',icon(g.hour>6&&g.hour<18?'sun':'moon')+String(tm/60|0).padStart(2,'0')+':'+String(tm%60).padStart(2,'0'))
  put('sound',icon(g.sound?'sound':'mute'))
  $('screen').classList.toggle('fish',fish)
  $('gauge').style.display=sail?'':'none'
  if(sail){
   drawGauge(Math.abs(g.speed)/10)
   put('reading',Math.abs(g.speed*1.94384).toFixed(1)+'<small>узлов</small>')
  }
  put('helm','<small>'+(sail?'Аврора':deck?'На палубе':land?'На берегу':'Рыбалка')+'</small>'+icon(sail&&g.anchor?'anchor':fish?'fish':'sail')+(sail?g.anchor?'На якоре':g.auto?'Автокурс':g.throttle<0?'Задний ход':g.throttle===0?(g.speed>.04?'По инерции':'В дрейфе'):'Паруса '+Math.round(100*g.throttle)+'%':land?near.site.name:deck?'Аврора':'Открытое море'))
  const controls=sail?btn('move','WASD','Плыть')+btn('deck','E','Палуба')+btn('fish','F','Рыбалка')+btn('anchor','Пробел',g.anchor?'Снять якорь':'Якорь'):
   deck?btn('deck','E','К штурвалу')+btn('fish','F','Рыбалка'):land?btn('return','R','На корабль'):btn('fish','F','Убрать удочку')
  put('keys',controls)
  put('info',land?(!g.found.includes(near.index)&&Math.hypot(p.x-cam.position.x,p.z-cam.position.z)<3.2?btn('treasure','E','Открыть сундук'):''):!fish&&near.d<=32?btn('land','Q','Высадиться · '+near.site.name):'')
 }
 function panel(type){
  $('panel').hidden=!type
  if(!type)return
  let content='',title='',wide=false
  const option=(code,text,main=false)=>'<button class="'+(main?'cta':'option')+'" data-action="'+code+'">'+text+'</button>'
  if(type==='map'){
   title='Карта архипелага';wide=true
   content='<div class="cols"><canvas id="map" width="850" height="850"></canvas><div><h3>Пункт назначения</h3>'+
   sites.map((s,i)=>'<button class="site '+(g.target===i?'active':'')+'" data-action="site'+i+'">'+(g.found.includes(i)?'✓ ':'')+s.name+'<span>'+Math.max(0,Math.round(Math.hypot(s.x-g.x,s.z-g.z)-s.r))+' м</span></button>').join('')+
   '<p>Выберите остров, чтобы отметить его на компасе. Золотой ромб указывает цель.</p>'+ (g.mode==='sail'?option('auto',g.auto?'Отключить автокурс':'Взять курс на остров',true):'')+option('journal','Судовой журнал')+'</div></div>'
  }else if(type==='journal'){
   title='Судовой журнал';wide=true
   content='<p>Соберите пять частей звёздной карты и поймайте три разных вида рыб, чтобы завершить экспедицию. Прогресс сохраняется в этом браузере.</p><div class="cols"><div><h3>Звёздная карта · '+g.found.length+' / 5</h3>'+sites.map((s,i)=>'<div class="row">'+(g.found.includes(i)?'✓':'◇')+' '+s.name+'<span>'+(g.found.includes(i)?s.relic:g.visited.includes(i)?'На берегу':'Не изучен')+'</span></div>').join('')+'</div><div><h3>Улов · '+g.total+'</h3>'+species.map((s,i)=>'<div class="row">'+icon('fish')+s+'<span>'+(g.fish[i]?g.fish[i].toFixed(2)+' кг':'—')+'</span></div>').join('')+'</div></div><p>Редкие виды встречаются ночью. В журнале остаётся самый крупный экземпляр каждого вида.</p>'+option('map','Открыть карту',true)+option('help','Как играть')
  }else if(type==='help'){
   title='Управление'
   content='<p>W и S меняют площадь парусов и скорость. Удерживайте S для заднего хода. A и D поворачивают корабль. Пробел бросает или поднимает якорь.</p><p>Потяните мышью или пальцем, чтобы осмотреться. Колесо меняет расстояние. Двойной щелчок возвращает камеру.</p><p>E — палуба или штурвал. Ходите с помощью WASD, бегите с Shift. Q — высадка в пределах 32 м от берега. Подойдите к сундуку и нажмите E. R — вернуться с острова.</p><p>F — забросить удочку. При поклёвке нажмите пробел и удерживайте или отпускайте его, чтобы держать натяжение в зелёной зоне.</p><p>M — карта, J — журнал, H — скрыть интерфейс, V — звук, Esc — пауза. На сенсорном экране используйте кнопки.</p>'+option('close','Продолжить',true)
  }else if(type==='reset'){
   title='Новая экспедиция?';content='<p>Собранные реликвии, улов и положение корабля в этом браузере будут сброшены.</p>'+option('restart','Начать заново',true)+option('pause','Отмена')
  }else if(type==='win'){
   title='Звёздная карта собрана';content='<p>Пять островов позади. Реликвии сложились в карту созвездий, а в судовом журнале появился полный отчёт об экспедиции «Авроры». Можно продолжать плавание и собирать коллекцию рыб.</p>'+option('journal','Посмотреть журнал',true)+option('close','В открытое море')
  }else{
   title='Пауза';content=option('close','Продолжить',true)+option('help','Управление')+option('journal','Журнал экспедиции')+option('rest','Отдых до '+(g.hour>=6&&g.hour<17.66?'заката':g.hour>=17.66&&g.hour<19?'ночи':'рассвета'))+option('quality','Графика · '+['Экономная','Сбалансированная','Высокая'][g.quality])+option('sound','Звук · '+(g.sound?'Вкл':'Выкл'))+option('full','Полный экран')+option('reset','Новая экспедиция')
  }
  $('panel').innerHTML='<section class="card '+(wide?'wide':'')+'"><button class="close" data-action="close" title="Закрыть">×</button><div class="eyebrow">Ocean Explorer</div><h2>'+title+'</h2>'+content+'</section>'
  if(type==='map'){
   const m=$('map'),res=chart(m,g,sites,true)
   m.onclick=e=>{const b=m.getBoundingClientRect(),x=((e.clientX-b.left)/b.width*2-1)*res,z=((e.clientY-b.top)/b.height*2-1)*res
    const i=sites.findIndex(s=>Math.hypot(s.x-x,s.z-z)<s.r+30);if(i>=0)action('site'+i)}
  }
 }
 return {update,panel,toast}
}
