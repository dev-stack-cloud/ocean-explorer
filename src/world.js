import * as T from 'three'
import {swell} from './water.js'
const V=T.Vector3, C=T.Color, PI=Math.PI
const smooth=T.MathUtils.smoothstep
export async function atmosphere(scene){
 const map=await new T.TextureLoader().loadAsync('./sky.webp')
 map.colorSpace=T.SRGBColorSpace
 const dir=new V(), tint=new C()
 const sun=new T.DirectionalLight(),ambient=new T.HemisphereLight()
 scene.add(sun,sun.target,ambient)
 sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-39,right:39,top:39,bottom:-39,near:1,far:230})
 sun.shadow.normalBias=.04;sun.shadow.bias=-.00025;sun.shadow.radius=2
 const uniforms={sky:{value:map},lightDir:{value:dir},night:{value:0},dusk:{value:0},clock:{value:0},haze:{value:scene.fog.color}}
 const dome=new T.Mesh(new T.SphereGeometry(1100,48,28),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms,
  vertexShader:`varying vec3 ray;
  void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`,
  fragmentShader:`uniform sampler2D sky;uniform float night,dusk,clock;uniform vec3 lightDir,haze;
  varying vec3 ray;
  float hash(vec2 p){vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
  void main(){
   vec3 d=normalize(ray);
   float h=max(0.,d.y);
   float az=atan(d.x,-d.z)/6.2831853;
   float u=fract(az*2.+.642+clock*.00058);
   float v=clamp(asin(h)*1.48+.043,0.,1.);
   vec3 tex=texture2D(sky,vec2(mix(u,1.-u,step(.5,fract(az+.321+clock*.00029))),v)).rgb;
   tex=mix(tex,vec3(.006,.121,.32),smoothstep(.72,1.,v));
   float a=length(d-lightDir);
   float luma=dot(tex,vec3(.28,.55,.17));
   vec3 twilight=mix(vec3(.04,.057,.177),vec3(1.,.298,.107),exp(-h*4.5));
   twilight+=vec3(1.,.48,.25)*pow(luma,1.6)*.73;
   vec3 col=mix(tex,twilight,dusk);
   col=mix(col,vec3(.002,.006,.024)+vec3(.04,.075,.14)*(luma*.39+exp(-9.*h)*.44),night);
   vec2 cell=d.xz/(.54+h)*335.;
   float rand=hash(floor(cell));
   col+=night*smoothstep(.08,.32,h)*smoothstep(.978,1.,rand)*(1.-smoothstep(.01,.37,length(fract(cell)-.5)))*(.79+.21*sin(clock*2.+rand*3000.));
   vec3 halo=mix(vec3(1.,.72,.39),vec3(.21,.38,.64),night);
   col+=halo*(.037/(.027+a)+.4*exp(-a*9.));
   col=mix(col,mix(vec3(2.,1.6,1.),vec3(.94,.97,1.),night),1.-smoothstep(.021,.022,a));
   col=mix(haze,col,smoothstep(-.018,.085,d.y));
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
  }`
 }))
 dome.frustumCulled=false;dome.renderOrder=-100
 scene.add(dome)
 return function(t,hour,focus){
  const angle=(hour-6)*PI/12,alt=Math.sin(angle),day=smooth(alt,-.19,.22),night=1-day,dusk=1-smooth(Math.abs(alt),.04,.47)
  dir.set(-Math.cos(angle),alt*.84,.32+Math.sin(angle*2)*.10).normalize()
  if(alt<0)dir.negate()
  uniforms.night.value=night;uniforms.dusk.value=dusk;uniforms.clock.value=t
  scene.fog.color.set(0xb4dfee).lerp(new C(0xffae79),dusk).lerp(new C(0x172945),night)
  tint.set(0xffeed1).lerp(new C(0xff9843),dusk).lerp(new C(0x9dbdff),night)
  sun.color.copy(tint);sun.intensity=(.52+2.17*day)*(1-dusk*.28)
  sun.position.copy(focus).addScaledVector(dir,97);sun.position.y=Math.max(19,sun.position.y)
  sun.target.position.copy(focus)
  ambient.color.set(0xd4edff).lerp(new C(0xffc1a7),dusk*.66).lerp(new C(0x7792ce),night)
  ambient.groundColor.set(0x9cbad2).lerp(new C(0x38486c),night);ambient.intensity=.91+day*.98
  return {day,night,dusk,dir,tint}
 }
}
export function wildlife(scene,boat){
 const flock=new T.Group();scene.add(flock)
 const gulls=[]
 for(let i=0;i<12;i++){
  const gull=new T.Group(),wings=[]
  for(let sign of [-1,1]){
   const geo=new T.BufferGeometry()
   const pos=[],col=[]
   const wing=[[0,0,-.24,.29],[.29,.115,-.117,.184],[.56,.176,-.073,.139],[.72,.139,.014,.134],[.94,.033,.24,.24]]
   for(let [x,y,z,end] of wing){pos.push(x*sign,y,z,x*sign,y,end); const c=new C(x>.7?0x272b38:0xf5f3e9);col.push(...c.toArray(),...c.toArray())}
   geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
   geo.setIndex([0,1,2,1,2,3,2,3,4,3,4,5,4,5,6,5,6,7,6,7,8]);geo.computeVertexNormals()
   const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}));gull.add(mesh);wings.push(mesh)
  }
  const body=new T.Mesh(new T.SphereGeometry(1,10,8),new T.MeshStandardMaterial({color:0xfffafa}));body.scale.set(.083,.084,.36);gull.add(body)
  gulls.push({gull,wings});flock.add(gull)
 }
 const N=420,p=new Float32Array(N*3),geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(p,3))
 const spray=new T.Points(geo,new T.PointsMaterial({size:.087,transparent:true,opacity:.7,depthWrite:false}))
 spray.frustumCulled=false;scene.add(spray)
 return (t,speed,night)=>{
  flock.position.copy(boat.position);flock.visible=night<.8
  gulls.forEach(({gull,wings},i)=>{
   const a=t*(.095+.007*i)+i*.47+1.45,r=36+i*3
   gull.position.set(Math.cos(a)*r-10,11+i*.64+Math.sin(t*.8+i)*1.1,Math.sin(a)*r-18)
   gull.rotation.set(.02,-a+PI,.21*Math.sin(a),'YXZ')
   wings[0].rotation.z=-(wings[1].rotation.z=.14+Math.sin(i+t*8)*Math.pow(Math.max(0,Math.cos(t*.86+i)),3)*.5)
  })
  const power=Math.min(1,Math.abs(speed)/7)
  spray.visible=power>.06;spray.material.opacity=power*.65;spray.material.color.setScalar(1.-.8*night)
  if(!spray.visible)return
  const c=Math.cos(boat.rotation.y),s=Math.sin(boat.rotation.y)
  for(let i=0;i<N;i++){
   const life=(t*1.23+i*.61803)%1,rx=(i*53.13)%1,rz=(i*9.679)%1
   const x=(i%2?1:-1)*(1.33+rx*1.33+life*(1.75+rx)),z=-7.3+rz*4.5+life*speed*.75
   const wx=p[i*3]=boat.position.x+x*c+z*s,wz=p[i*3+2]=boat.position.z+z*c-x*s
   p[i*3+1]=swell(wx,wz,t)*.65+life*(1.-life)*3.*power*rx
  }
  geo.attributes.position.needsUpdate=true
 }
}
export function rig(boat){
 const flags=[],lights=[]
 const clothTime={value:0},transmission={value:1}
 boat.traverse(o=>{
  if(!o.isMesh)return
  o.castShadow=o.receiveShadow=true
  for(let mat of Array.isArray(o.material)?o.material:[o.material]){
   if(/^Canvas|Pennant/.test(mat.name)){
    mat.side=T.DoubleSide
    if(!flags.includes(mat)){
     flags.push(mat)
     const wave=mat.name.startsWith('Pennant')?'sin(position.z*4.+position.x*2.-t*7.)*.21*uv.x':'sin(position.z*1.86+position.y*2.-t*2.5)*.022'
     mat.customProgramCacheKey=()=>wave
     mat.onBeforeCompile=shader=>{shader.uniforms.t=clothTime;shader.uniforms.transmission=transmission;
     if(mat.name.startsWith('Canvas'))shader.fragmentShader='uniform float transmission;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight += diffuseColor.rgb * vec3(.41,.29,.162)*transmission;\n#include <opaque_fragment>');
     shader.vertexShader='uniform float t;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+='+wave+';')}
    }
   }
  }
 })
 for(let z of [-7.4,8.92]){
  const l=new T.PointLight(0xffae52,0,8);l.position.set(0,3.6,z);boat.add(l);lights.push(l)
 }
 return (t,night)=>{clothTime.value=t;transmission.value=1.-night*.965;for(let l of lights)l.intensity=(.3+night*12)*(1+.05*Math.sin(t*9))}
}
export function makeChest(scene,site,land,l){
 const g=new T.Group(),lid=new T.Group();scene.add(g);g.add(lid)
 const wood=new T.MeshStandardMaterial({color:0x873817}),brass=new T.MeshStandardMaterial({color:0xfac968,metalness:.46,roughness:.31}),iron=new T.MeshStandardMaterial({color:0x262e33})
 const part=(group,x,y,z,w,h,d,m)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;group.add(o);return o}
 const x=site.x+site.cache[0]*site.r,z=site.z+site.cache[1]*site.r
 g.position.set(x,land.height(x,z)-.032,z)
 g.rotation.y=Math.atan2(-.09-site.cache[0],.843-site.cache[1])
 for(let j=0;j<4;j++)part(g,0,.07+j*.14,0,1.18,.134,.73,wood)
 for(let i of [-1,1])part(g,i*.455,.29,0,.1,.59,.77,brass)
 for(let y of [.034,.56])part(g,0,y,0,1.24,.065,.79,iron)
 part(g,0,.565,0,1.14,.06,.7,wood)
 const coins=new T.InstancedMesh(new T.CylinderGeometry(.059,.059,.019,12),brass,120)
 const coin=new T.Object3D()
 for(let i=0;i<120;i++){
  coin.position.set(((i*.618)%1-.5)*1.014,.592+((i*.216)%1)*.049,((i*.137)%1-.5)*.55)
  coin.rotation.set(Math.sin(i)*.24,i*.17,Math.cos(i)*.2);coin.updateMatrix();coins.setMatrixAt(i,coin.matrix)
 }
 g.add(coins)
 const gem=new T.Mesh(new T.OctahedronGeometry(.13),new T.MeshStandardMaterial({color:0x21f5e1,emissive:0x08786c,metalness:.4,roughness:.2}));gem.position.y=.662;g.add(gem)
 for(let i of [-1,1]){
  const cap=new T.Mesh(new T.CircleGeometry(.379,24,0,PI),wood);cap.material.side=T.DoubleSide;cap.rotation.y=PI*.5;cap.position.set(i*.582,0,.39);lid.add(cap)
 }
 lid.position.set(0,.58,-.39)
 for(let i=0;i<9;i++){
  const a=(i-4)*.35
  for(let [xx,w,m] of [[0,1.19,wood],[-.454,.12,brass],[.454,.12,brass]]){
   const r=m===wood?.38:.4
   part(lid,xx,Math.cos(a)*r,.39+Math.sin(a)*r,w,.045,.146,m).rotation.x=a
  }
 }
 part(lid,0,.003,.79,.19,.24,.06,brass)
 const icon=new T.Mesh(new T.OctahedronGeometry(.21),new T.MeshBasicMaterial({color:0xffdf88}));g.add(icon)
 
 return {pos:g.position,update(t,open,near){
  g.visible=near;lid.rotation.x=T.MathUtils.lerp(lid.rotation.x,open?-1.92:0,.14)
  icon.visible=!open;icon.rotation.y=t;icon.position.y=1.87+Math.sin(t*2)*.11;if(near){l.position.copy(g.position);l.position.y+=1.2;l.intensity=open?1.9:6}
 }}
}
