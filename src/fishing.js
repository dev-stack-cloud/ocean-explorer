import {specimen} from './catch.js'
import * as T from 'three'
import {swell} from './water.js'
import {$} from './ui.js'
export const species=['Ставрида','Дорадо','Тунец','Рыба-парусник','Лунная рыба','Синий марлин']
export function fishing(scene,cam,boat,g,audio,done){
 const V=T.Vector3,group=new T.Group(),float=new T.Group(),rod=new T.Group()
 scene.add(group);cam.add(rod);group.add(float)
 const mat=color=>new T.MeshStandardMaterial({color,roughness:.5})
 const gold=mat(0xd5923a),black=mat(0x172026),wood=mat(0x8e542e)
 function part(parent,geometry,material,x,y,z){
  const mesh=new T.Mesh(geometry,material);parent.add(mesh);mesh.position.set(x,y,z);return mesh
 }
 const pts=[],joints=[]
 for(let i=0;i<=9;i++){
  const u=i/9,v=new V(.38-u*.01,-.37+u*.84-u*u*.29,-.61-u*2.77);pts.push(v)
  if(i>0){
   const a=pts[i-1],delta=v.clone().sub(a),mid=v.clone().lerp(a,.5)
   const shaft=part(rod,new T.CylinderGeometry(.019-.014*u,.021-.014*u,delta.length()+.005,9),i<3?wood:black,...mid.toArray())
   shaft.quaternion.setFromUnitVectors(new V(0,1,0),delta.normalize())
   const band=part(rod,new T.CylinderGeometry(.022-.014*u,.022-.014*u,.034,9),gold,...v.toArray());band.quaternion.copy(shaft.quaternion)
   const loop=part(rod,new T.TorusGeometry(.02,.004,6,12),gold,v.x,v.y+.027,v.z);joints.push(loop)
  }
 }
 for(let i=-1;i<2;i++)part(rod,new T.CylinderGeometry(i?.1:.08,i?.1:.08,i?.022:.15,20),i?gold:black, .38+i*.074,-.206,-1.14).rotation.z=1.57
 part(float,new T.SphereGeometry(.13,16,12),mat(0xeb3926),0,.13,0)
 part(float,new T.CylinderGeometry(.024,.028,.42,8),mat(0xffedb5),0,.21,0)
 const ring=part(group,new T.RingGeometry(.96,1,48),new T.MeshBasicMaterial({color:0xe5ffff,transparent:true,opacity:.6,side:T.DoubleSide}),0,0,0);ring.rotation.x=-Math.PI/2
 const line=new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length:28},()=>new V())),new T.LineBasicMaterial({color:0xfffcd6,transparent:true,opacity:.67}))
 line.frustumCulled=false;group.add(line)
 const fish=new T.Group(),models=[];group.add(fish)
 let stage,age,wait,force,progress,miss,side=1,wasHeld=false,index
 function start(sign){
  side=sign;age=0;stage='cast';wait=2.5+Math.random()*3.6;force=.4;progress=0;miss=0
  wasHeld=false;group.visible=rod.visible=true;fish.visible=false
  $('fishing').innerHTML='<strong></strong><div class="bar"><i></i><b></b></div><div class="bar"><b></b></div><button data-key="Space"><kbd>Пробел</kbd> &nbsp; Подсечь</button>'
  audio.cue('cast')
 }
 function hide(){group.visible=rod.visible=false;$('fishing').innerHTML=''}
 hide()
 const startPoint=new V(),target=new V(),temp=new V()
 function update(t,dt,held){
  age+=dt
  if(stage==='cast'&&age>wait){stage='bite';age=0;audio.cue('bite')}
  if(stage==='bite'){
   if(held&&!wasHeld){stage='reel';age=0;audio.cue('reel')}
   else if(age>2.6)return done(null)
  }else if(stage==='reel'){
   force=T.MathUtils.clamp(force+dt*((held?.53:-.37)+.13*Math.sin(t*3)),0,1)
   if(force>.31&&force<.78){progress+=dt*.265;miss=Math.max(0,miss-dt*.85)}
   else miss+=dt*(force<.05||force>.95?2:1)
   if(miss>2.4)return done(null)
   if(progress>=1){
    stage='caught';age=0;audio.cue('catch')
    const night=g.hour<6||g.hour>=18
    index=Math.floor(Math.random()*4)+(night?2:0)
    if(Math.random()<.45){const j=g.fish.findIndex((v,i)=>!v&&(night?i>=2:i<4));if(j>=0)index=j}
    fish.clear();models[index]??=specimen(index);fish.add(models[index])
   }
  }else if(stage==='caught'&&age>2.1)return done(index)
  wasHeld=held
  const isReel=stage==='reel',got=stage==='caught',bite=stage==='bite'
  const hud=$('fishing')
  hud.children[0].textContent=got?species[index]:bite?'Клюёт! Подсекайте':isReel?(miss>1?'Осторожно!':'Держите в зелёной зоне'):'Ждём поклёвки…'
  hud.children[1].hidden=hud.children[2].hidden=!isReel
  hud.children[1].lastChild.style.width=force*100+'%';hud.children[2].lastChild.style.width=progress*100+'%'
  hud.children[3].lastChild.textContent=isReel?'  Тянуть':'  Подсечь'
  hud.children[3].style.visibility=got?'hidden':'visible'
  const xz=g.heading+side*1.57
  cam.position.set(side*2.42,3.72,5.02).applyMatrix4(boat.matrixWorld)
  cam.rotation.set(-.30+Math.sin(t*1.2)*.006,-xz,0,'YXZ')
  rod.rotation.x=(stage==='cast'?Math.max(0,1-age*1.75)*.86:0)+Math.sin(t*1.76)*.018+(isReel?force*.23:0)
  cam.updateMatrixWorld()
  const length=stage==='cast'?Math.min(1,age*1.55):1
  target.set(side*(2+length*(10-4*progress)),0,5+Math.sin(t*3)*(isReel?.85:.08)).applyMatrix4(boat.matrixWorld)
  target.y=swell(target.x,target.z,t)+(1-length)*4+Math.sin(length*Math.PI)*2.8
  float.position.copy(target);if(bite)float.position.y-=.2+.18*Math.sin(t*17)
  ring.position.copy(target);ring.position.y+=.075;ring.scale.setScalar(.25+(t*1.25)%1*(bite?1.42:.59))
  float.visible=ring.visible=!got
  fish.visible=got
  if(got){
   const u=Math.min(1,age*1.7)
   fish.position.copy(target).lerp(temp.set(0,.18,-Math.max(2.5,1.92/cam.aspect)).applyMatrix4(cam.matrixWorld),u)
   fish.position.y+=Math.sin(u*Math.PI)*1.5
   models[index].userData.tail.rotation.y=.39*Math.sin(t*17);fish.quaternion.copy(cam.quaternion);fish.rotateZ(.26+.19*Math.sin(t*12));fish.rotateY(.32*Math.sin(t*15))
  }
  const pos=line.geometry.attributes.position
  joints.forEach((v,i)=>{v.getWorldPosition(startPoint);pos.setXYZ(i,...startPoint.toArray())})
  for(let i=9;i<28;i++){
   const k=(i-8)/19;temp.copy(startPoint).lerp(got?fish.position:float.position,k)
   temp.y+=.147*Math.sin(k*3.14)+k*(got?0:.33);pos.setXYZ(i,temp.x,temp.y,temp.z)
  }
  pos.needsUpdate=true
 }
 return {start,update,hide}
}

