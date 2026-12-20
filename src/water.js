import * as T from 'three'
import {Water} from 'three/addons/objects/Water.js'
import {coastRadius} from './islands.js'

const spectrum=[[.28,.13,.30,1.84],[.154,-.49,.23,2.25],[.09,.41,-.69,2.79],[.045,1.12,.38,3.29],[.029,-.84,1.63,4.2]]
export function swell(x,z,t){
 let y=0
 for(const [a,k,l,w] of spectrum)y+=a*Math.sin(k*x+l*z-w*t)
 return y
}
function ripples(){
 const N=512, data=new Uint8Array(N*N*4), h=new Float32Array(N*N)
 let seed=38723
 function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 for(let n=4;n<=256;n*=2){
  const bank=Float32Array.from({length:n*n},()=>rand()-.5)
  const f=(x,y)=>bank[x%n+(y%n)*n]
  for(let j=0;j<N;j++){
   const y=j*n/N|0,v=.5-.5*Math.cos(Math.PI*(j*n/N-y))
   for(let i=0;i<N;i++){
    const x=i*n/N|0,u=.5-.5*Math.cos(Math.PI*(i*n/N-x))
    h[i+j*N]+=((f(x,y)*(1-u)+f(x+1,y)*u)*(1-v)+(f(x,y+1)*(1-u)+f(x+1,y+1)*u)*v)*Math.pow(4/n,.79)
   }
  }
 }
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
  const idx=i+j*N,offset=idx*4
  data[offset]=T.MathUtils.clamp(128+1650*(h[(i+1)%N+j*N]-h[(i+N-1)%N+j*N]),0,255)
  data[offset+1]=T.MathUtils.clamp(128+1650*(h[(idx+N)%(N*N)]-h[(idx+N*N-N)%(N*N)]),0,255)
  data[offset+2]=T.MathUtils.clamp(128+h[idx]*182,0,255)
  data[offset+3]=rand()*256
 }
 const tex=new T.DataTexture(data,N,N);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;tex.generateMipmaps=true;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.needsUpdate=true;return tex
}
function surface(){
 const p=[],idx=[],N=288
 for(let j=0;j<=195;j++){
  const r=j<=146?j*.39:57+Math.pow(1.102,j-146)*10-10
  for(let i=0;i<N;i++){
   const a=i*Math.PI*2/N,k=i+j*N,l=(i+1)%N+j*N
   p.push(Math.cos(a)*r,Math.sin(a)*r,0)
   if(j)idx.push(k-N,k,l,l,l-N,k-N)
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();return g
}
export function ocean(scene,sites){
 const water=new Water(surface(),{textureWidth:1024,textureHeight:576,waterNormals:ripples(),side:T.DoubleSide})
 water.rotation.x=-Math.PI*.5;water.frustumCulled=false;water.receiveShadow=true
 const mat=water.material,u=mat.uniforms
 const heights=new Uint8Array(512*sites.length)
 sites.forEach((s,j)=>{for(let i=0;i<512;i++)heights[j*512+i]=T.MathUtils.clamp(128+750*(coastRadius(s,i*Math.PI/256)/s.r-1),0,255)})
 const coastTex=new T.DataTexture(heights,512,sites.length,T.RedFormat);coastTex.magFilter=coastTex.minFilter=T.LinearFilter;coastTex.wrapS=T.RepeatWrapping;coastTex.needsUpdate=true
 Object.assign(u,{sites:{value:sites.map(s=>new T.Vector3(s.x,s.z,s.r))},coast:{value:coastTex},haze:{value:scene.fog.color},ship:{value:new T.Vector4()},motion:{value:0},day:{value:1},dusk:{value:0}})
 mat.vertexShader=`
 uniform mat4 textureMatrix;
 uniform float time;
 varying vec4 mirrorCoord;
 varying vec3 wp;
 varying vec2 slopes;
 #include <common>
 #include <shadowmap_pars_vertex>
 void wave(vec2 k,float a,float w){
   float phase=dot(k,wp.xz)-time*w;
   wp.y+=a*sin(phase);
   slopes+=k*a*cos(phase);
 }
 void main(){
   wp=(modelMatrix*vec4(position,1.)).xyz;
   mirrorCoord=textureMatrix*vec4(wp,1.);
   slopes=vec2(0.);
   ${spectrum.map(([a,k,l,w])=>'wave(vec2('+k+','+l+'),'+a+','+w+');').join('\n')}
   vec4 worldPosition=vec4(wp,1.);
   vec4 mvPosition=viewMatrix*worldPosition;
   gl_Position=projectionMatrix*mvPosition;
   #include <beginnormal_vertex>
   #include <defaultnormal_vertex>
   #include <shadowmap_vertex>
 }`
 mat.fragmentShader=`
 uniform sampler2D mirrorSampler, normalSampler, coast;
 uniform vec3 sunDirection, sunColor,haze,sites[5];
 uniform float time, motion,day,dusk;
 uniform vec4 ship;
 varying vec4 mirrorCoord;
 varying vec3 wp;
 varying vec2 slopes;
 #include <common>
 #include <packing>
 #include <bsdfs>
 #include <lights_pars_begin>
 #include <shadowmap_pars_fragment>
 #include <shadowmask_pars_fragment>
 void main(){
  vec3 V=cameraPosition-wp;
  float dist=length(V); V/=dist;
  vec2 p=wp.xz;
  float shore=1000.;
  for(int i=0;i<5;i++){
   vec2 delta=p-sites[i].xy;
   float d=length(delta)-sites[i].z;
   if(d<85.)d-=(texture2D(coast,vec2(atan(delta.y,delta.x)/6.2831853+.00097656,(float(i)+.5)/5.)).r-.502)*.34*sites[i].z;
   shore=min(shore,d);
  }
  vec3 s1=texture2D(normalSampler,p*vec2(.045,.068)+time*vec2(-.013,.028)).rgb;
  vec3 s2=texture2D(normalSampler,p.yx*vec2(.117,.16)+time*vec2(.021,-.05)).grb;
  vec3 s3=texture2D(normalSampler,p*vec2(.36,.51)+time*vec2(-.091,-.05)).rgb;
  vec3 swell=texture2D(normalSampler,p*.011+time*.002).rgb;
  vec3 swell2=texture2D(normalSampler,p.yx*.023+time*.008).rgb;
  vec2 small=(s1.xy+s2.xy+s3.xy-1.5)*.256+(swell2.yx+swell.xy-1.)*.295;
  float variation=s1.z*.49+s2.z*.32+s3.z*.19;
  vec2 b=p-ship.xy;
  vec2 q=vec2(dot(b,ship.zw),dot(b,vec2(-ship.w,ship.z)));
  float side=abs(q.x);
  float wakePos=q.y+8.;
  float edge=side-min(wakePos*.55,2.25+wakePos*.217);
  float trail=smoothstep(-1.,4.,wakePos)*(1.-smoothstep(12.,55.,wakePos))*motion;
  float streak=exp(-abs(edge+.7*sin(q.y*1.1-time*2.)+.6)*(1.45-.014*clamp(wakePos,0.,50.)));
  float wash=exp(-abs(edge+1.3)*.56)*trail;
  float churn=exp(-side*.22)*smoothstep(6.,11.,q.y)*trail;
  float foam=streak*trail+wash*.84+churn*.85;
  float hull=length(vec2(q.x,q.y*.31));
  float contact=(1.-smoothstep(2.35,3.35,hull));
  foam+=contact*(.32+.45*motion);
  float beach=1.-smoothstep(0.,5.5,shore+4.*(s1.z-.5));
  foam+=beach*(.58+.33*sin(shore*1.5+time*2.+s1.z*3.));
  float surfaceFoam=smoothstep(.28,.52,wp.y+.48*(swell.z-.5));
  foam+=surfaceFoam*.62;
  vec3 N=normalize(vec3(-slopes.x+small.x,1.,-slopes.y+small.y));
  float nv=max(dot(N,V),0.);
  float fres=.047+.76*pow(1.-nv,4.8);
  vec2 uv=mirrorCoord.xy/mirrorCoord.w+N.xz*(.121+2.03/max(8.,dist))*vec2(.65,1.);
  vec3 reflection=texture2D(mirrorSampler,clamp(uv,.002,.998)).rgb;
  float reef=1.-smoothstep(2.,56.,shore+(swell.z-.5)*33.);
  float glow=clamp(.46+wp.y*.63+small.y*.59+(swell.z-.5)*.55,0.,1.);
  vec3 water=mix(vec3(.001,.032,.082),vec3(.001,.33,.38),glow*glow*.92);
  water=mix(water,mix(vec3(.003,.32,.4),vec3(.055,.76,.65),glow),reef);
  water=mix(water,vec3(.32,.77,.66),.68*(1.-smoothstep(0.,9.,shore)));
  water*=mix(vec3(.048,.086,.18),vec3(1.),day)*mix(vec3(1.),vec3(.91,.59,.59),dusk);
  float shadow=getShadowMask();
  float occlusion=1.-.67*(1.-smoothstep(2.1,4.2,hull));
  vec3 col=mix(water*(.44+.56*shadow)*occlusion,reflection,fres);
  float shine=max(0.,dot(reflect(-sunDirection,N),V));
  col+=sunColor*(pow(shine,380.)*3.+pow(shine,72.)*.22+pow(shine,12.)*.046)*shadow;
  float sparkle=max(0.,dot(reflect(normalize(vec3(.85,-.56,.55)),N),V));
  col+=vec3(1.,.93,.76)*shadow*day*(pow(sparkle,820.)*2.4+pow(sparkle,80.)*.17);
  vec3 froth=texture2D(normalSampler,p*.84+small*.33+time*.037).rgb;
  float bubbles=smoothstep(.58,.77,variation*.45+froth.z*.41+(.5+froth.x-froth.y)*.14+min(1.1,foam)*.358);
  bubbles*=smoothstep(.04,.35,foam);
  col=mix(col,vec3(.8,.96,.98)*(.09+.91*day)*(.55+.45*shadow),bubbles*.94);
  col=mix(col,haze,1.-exp(-.000004*dist*dist));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
 }`
 scene.add(water)
 return (t,cam,boat,speed,env)=>{
  water.position.set(cam.position.x,0,cam.position.z)
  u.ship.value.set(boat.position.x,boat.position.z,Math.cos(boat.rotation.y),-Math.sin(boat.rotation.y))
  u.motion.value=Math.min(1,Math.abs(speed)/6)
  u.time.value=t;u.day.value=env.day;u.dusk.value=env.dusk;u.sunDirection.value.copy(env.dir);u.sunColor.value.copy(env.tint).multiplyScalar(.21+env.day*.95)
 }
}
