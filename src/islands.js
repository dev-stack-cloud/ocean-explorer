import * as T from 'three'

// A radial shore shared with the breakers, and a height mesh used for both
// walking and rendering. The tiny fluctuations are locked to the island.
const {cos, sin, sqrt, max, min, floor, abs, hypot, pow, PI} = Math
const TAU = PI*2
const mix=(a,b,t)=>a+(b-a)*t
const sat=t=>min(1,max(0,t))
function smooth(a,b,x) {
  const f=sat((x-a)/(b-a))
  return f*f*(3-2*f)
}
function rng(seed) {
  let x=seed | 0
  return ()=>((x=Math.imul(1664525,x)+1013904223 | 0)>>>0)/4294967296
}
function hash(x,y) {
  let h=Math.imul(x,15485863)^Math.imul(y,32452843)^144385273
  h=Math.imul(h^(h>>>16),0x45d9f3b)
  return ((h^(h>>>16))>>>0)/4294967296
}
function noise(x,y,mask=-1) {
  const a=floor(x), b=floor(y), u=smooth(0,1,x-a),v=smooth(0,1,y-b)
  return mix(mix(hash(a&mask,b&mask),hash((a+1)&mask,b&mask),u),
    mix(hash(a&mask,(b+1)&mask),hash((a+1)&mask,(b+1)&mask),u),v)
}
const colorCache=new Map()
function color(hex,k=1) {
  if(hex.isColor) return k===1 ? hex : hex.clone().multiplyScalar(k)
  if(!colorCache.has(hex))colorCache.set(hex,new T.Color(hex))
  return colorCache.get(hex).clone().multiplyScalar(k)
}
function blend(a,b,t) {return color(a).clone().lerp(color(b),sat(t))}
const V=(x,y,z)=>new T.Vector3(x,y,z)

export function coastRadius(site,a) {
  const s=site.r*.11
  return site.r*(1+.029*sin(3*a+s)+.022*sin(5*a-2*s)+.013*cos(9*a+s)+.006*sin(17*a-s))
}

// Static shapes are baked in island space. Only the lamps, spray and
// falling water need their own animated draw calls.
class Batch {
  p=[]; c=[]; ix=[]; uv=[]
  pt(v,c,u=0,w=0) {
    const k=this.p.length/3
    c=c.isColor?c:color(c)
    this.p.push(v.x,v.y,v.z)
    this.c.push(c.r,c.g,c.b)
    this.uv.push(u,w)
    return k
  }
  quad(a,b,c,d) { this.ix.push(a,b,d,b,c,d) }
  face(a,b,c,d,tint) {this.quad(this.pt(a,tint),this.pt(b,tint),this.pt(c,tint),this.pt(d,tint))}
  tube(a,b,r,R,tint,n=8) {
    const up=b.clone().sub(a).normalize()
    const x=V(0,1,0)
    if(abs(up.y)>.91)x.set(1,0,0)
    const z=x.cross(up).normalize()
    const q=up.clone().cross(z)
    const s=this.p.length/3
    for(let j=0;j<n;j++){
      const v=z.clone().multiplyScalar(cos(j*TAU/n)).addScaledVector(q,sin(j*TAU/n))
      this.pt(a.clone().addScaledVector(v,r),tint)
      this.pt(b.clone().addScaledVector(v,R),tint)
    }
    for(let j=0;j<n;j++){
      const k=s+j*2,l=s+((j+1)%n)*2
      this.quad(k,l,l+1,k+1)
      if(j>0&&j<n-1)this.ix.push(s,l,k,s+1,k+1,l+1)
    }
  }
  box(x,y,z,w,h,d,tint,ry=0,rz=0) {
    const p=[]
    for(const dz of [-d/2,d/2]) for(const dy of [-h/2,h/2])for(const dx of [-w/2,w/2]) {
      const u=cos(rz)*dx-sin(rz)*dy
      p.push(V(x+u*cos(ry)+dz*sin(ry),y+sin(rz)*dx+cos(rz)*dy,z+dz*cos(ry)-u*sin(ry)))
    }
    for(const [i,j,k,l] of [[0,2,3,1],[4,5,7,6],[4,0,1,5],[2,6,7,3],[0,4,6,2],[5,1,3,7]])this.face(p[i],p[j],p[k],p[l],tint)
  }
  flush(parent,mat,name,flat=false,cast=true) {
    if(!this.ix.length)return
    let g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.ix)
    if(flat)g=g.toNonIndexed()
    g.computeVertexNormals()
    const o=new T.Mesh(g,mat)
    o.castShadow=cast
    o.receiveShadow=true
    o.name=name
    parent.add(o)
    return o
  }
}

// A seamless multi-scale noise field, projected on each slope independently.
// The red channel holds eroded strata, the green channel sand and granite.
function stoneMaterial() {
  const N=256, buf=new Uint8Array(4*N*N)
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const x=i/N,y=j/N, k=4*(i+j*N)
    let a=0,b=0
    for(let f=4;f<=128;f*=2) {
      a+=(noise(x*f,y*f,f-1)-.5)/sqrt(f)
      b+=(noise(x*f,y*f*4,f-1)-.5)/sqrt(f)
    }
    const v=hash(i,j)-.5
    buf[k]=255*sat(.5+1.15*b+.21*v)
    buf[k+1]=255*sat(.5+a+.44*v)
    buf[k+2]=255*sat(.5+1.45*a+.09*v)
    buf[k+3]=255
  }
  const map=new T.DataTexture(buf,N,N,T.RGBAFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  m.onBeforeCompile=s=>{
    s.uniforms.uGranite={value:map}
    const varying='varying vec3 terrainPoint, terrainWeights;\n'
    s.vertexShader=varying+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      terrainPoint = position;
      terrainWeights = normal*normal;
    `)
    s.fragmentShader='uniform sampler2D uGranite;\n'+varying+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 p=terrainPoint;
      p+=.77*texture2D(uGranite,(p.xy+p.zy*.76)*.041).bbr;
      p.y+=.057*p.x+.033*p.z;
      vec3 w=terrainWeights/max(.001,dot(terrainWeights,vec3(1.)));
      vec3 a=texture2D(uGranite,p.zy*.097).rgb*w.x+
             texture2D(uGranite,p.xy*.097).rgb*w.z+
             texture2D(uGranite,p.xz*.113).rgb*w.y;
      vec2 uv=p.xz*.67+p.y*vec2(.29,.75);
      vec3 grit=texture2D(uGranite,uv).rgb;
      float dust=texture2D(uGranite,terrainPoint.xz*2.2).g;
      float erode=1.0-w.y;
      float vein=smoothstep(.26,.34,a.r*.74+grit.r*.26);
      float sandy=smoothstep(.65,.95,w.y)*(1.-smoothstep(1.3,3.6,p.y));
      float wind=sin(8.0*p.x+23.*p.z+6.*a.b+grit.g);
      float luma=(grit.g-.5)*.43+(a.b-.5)*.48+(a.r-.5)*erode*.63
                -erode*(1.-vein)*.17+sandy*(wind*.018+.39*(dust-.5));
      diffuseColor.rgb*=1.+luma;
    `)
  }
  return m
}

// Tracing individual pinnae in a shared alpha-tested atlas lets even a small
// crown cast a broken, recognisably palm-shaped shadow on the beach.
function leafMaterial() {
  const c=document.createElement('canvas')
  c.width=512;c.height=1024
  const ctx=c.getContext('2d'),rand=rng(813)
  ctx.translate(256,0)
  for(const side of [-1,1]) {
    ctx.save();ctx.scale(side,1)
    for(let j=0;j<72;j++){
      const u=j/72,y=79+u*885
      const span=(20+214*pow(sin(PI*pow(u,.82)),.76))*(.82+.18*rand())
      const end=min(1018,y+(32+117*rand())*pow(sin(PI*u),.6)+30)
      const t=174+75*rand()
      const g=ctx.createLinearGradient(0,0,span,0)
      g.addColorStop(0,'rgb(139,153,125)')
      g.addColorStop(.26,'rgb('+t+','+t+','+t+')')
      g.addColorStop(1,'rgb(243,247,198)')
      ctx.fillStyle=g
      ctx.beginPath();ctx.moveTo(-2,y)
      ctx.quadraticCurveTo(span*.86,y+.25*(end-y),span,end)
      ctx.quadraticCurveTo(span*.49,y+.39*(end-y),-2,y+16)
      ctx.fill()
    }
    ctx.restore()
  }
  ctx.fillStyle='#ece4b5'
  ctx.beginPath();ctx.moveTo(-8,0);ctx.lineTo(0,1024);ctx.lineTo(8,0);ctx.fill()
  const map=new T.CanvasTexture(c)
  map.anisotropy=4
  return new T.MeshLambertMaterial({map,vertexColors:true,alphaTest:.39,side:T.DoubleSide})
}

const masses={
  light:[[-.21,-.08,.49,.5,.41],[.29,-.28,.31,.36,.24],[.46,.08,.24,.26,.12],[-.48,.29,.23,.23,.145]],
  arch:[[-.445,-.08,.328,.47,.53],[.422,-.135,.35,.45,.47],[.56,.22,.235,.29,.205],[-.52,.22,.225,.22,.146]],
  ruins:[[-.38,-.39,.335,.355,.45],[.282,-.365,.446,.354,.33],[.01,.02,.544,.484,.155],[-.61,.09,.15,.3,.22]],
  falls:[[.116,-.26,.408,.492,.605],[-.225,-.383,.302,.354,.53],[-.44,-.12,.28,.426,.31],[.464,.013,.328,.439,.265]],
  cove:[[-.48,-.027,.276,.425,.287],[-.26,-.43,.386,.338,.254],[.24,-.422,.344,.293,.156],[.546,-.24,.248,.3,.134]]
}
// Keep a navigable corridor from the beach to each landmark.
function route(site,x,z){
  const [u,v]=site.cache, dx=u+.09,dz=v-.843
  const t=sat(((x+.09)*dx+(z-.843)*dz)/(dx*dx+dz*dz))
  return [hypot(x+.09-dx*t,z-.843-dz*t),t]
}
function ground(site,x,z,radial) {
  const {r,kind}=site, key=r*.23
  const X=x/r,Z=z/r
  const u=noise(X*7+key,Z*7)-.5
  const v=noise(X*13,Z*13+key)-.5
  const g=noise(X*21+3,Z*21)-.5
  const beach=(smooth(1,.751,radial)*1.24+(1-radial)*1.78)
  if(radial>=1)return (1-radial)*r*.54
  let rock=0
  for(const [cx,cz,w,d,h] of masses[kind]) {
    const k=hypot((X-cx+.061*u+.016*v)/w,(Z-cz+.054*v+.026*g)/d)
    const side=smooth(1.042,.646,k+.156*u+.071*g)
    rock=max(rock,h*side*(1.07-.275*k+.15*u+.072*v+.043*g))
  }
  let y=beach+smooth(1,.62,radial)*(rock*r+.98*u+.44*v+.143*g)
  if(kind==='light'||kind==='ruins') {
    const l=kind==='light'
    y=mix(y,l?.412*r+2.35:.149*r+2.49,smooth(l?.264:.34,l?.156:.236,hypot(X+(l?.21:0),Z+(l?.08:0))))
  }
  if(kind==='falls') {
    const apron=smooth(.221,.098,abs(X-.09))
    const profile=mix(2.01+.35*v,.563*r+2.5,smooth(.126,.077,Z))
    y=mix(y,profile,apron*smooth(-.21,-.084,Z)*smooth(.52,.29,Z))
  }
  if(kind!=='light'){
      const [d,t]=route(site,X,Z)
      let trail=kind==='ruins'?mix(1.63,.149*r+2.49,smooth(.10,.994,t)):kind==='arch'?1.6+t*1.35:kind==='falls'?1.62+t*.58:1.62
      y=mix(y,trail,smooth(.138,.047,d)*smooth(.89,.745,Z))
    }
    const path=smooth(.168,.09,abs(X))*smooth(.565,.648,Z)
  return mix(y,min(1.63,beach*1.35),path)
}

function terrain(site,group,mat,far) {
  const {r}=site, n=far?64:144,m=far?27:63
  const b=new Batch(), heights=new Float32Array((m+1)*n),stride=1.12/m
  for(let i=0;i<=m;i++)for(let j=0;j<n;j++){
    const a=TAU*j/n,s=i*stride,k=coastRadius(site,a)*s
    const x=k*cos(a),z=k*sin(a),y=ground(site,x,z,s)
    heights[i*n+j]=y
    b.pt(V(x,y,z),0xffffff)
    if(i<m) {
      const p=i*n+j,q=i*n+(j+1)%n
      b.quad(p,q,q+n,p+n)
    }
  }
  const pos=k=>V(b.p[3*k],b.p[3*k+1],b.p[3*k+2])
  for(let i=0;i<=m;i++)for(let j=0;j<n;j++) {
    const k=i*n+j,p=pos(k),x=p.x,z=p.z,h=p.y,s=i*stride
    const a=pos(i*n+(j+n-1)%n),c=pos(i*n+(j+1)%n),d=pos(i===0?k:k-n),e=pos(i===m?k:k+n)
    const ao=sat((a.y+c.y+d.y+e.y-4*h)*.22)
    const normal=c.sub(a).cross(e.sub(d)).normalize()
    const cliff=smooth(.921,.545,abs(normal.y))
    const scatter=noise(x*.135,z*.135)
    const sandstone=blend(0x50453b,0xb0a18a,.26+.35*scatter+.28*noise(x*.32,h*.62+z*.19))
    const grass=blend(0x38502a,0x9eae43,scatter)
    const sand=blend(0xbc955f,0xffe2a7,smooth(-.05,.77,h))
    const base=blend(sand,grass,smooth(.738,.564,s+.118*(scatter-.5)))
    const paint=blend(base,sandstone,cliff).multiplyScalar((1-.42*ao)*(.83+.33*noise(x,z)))
    paint.toArray(b.c,3*k)
  }
  const mesh=b.flush(group,mat,'Reef and headland')
  // Intersect the ray with the actual triangulation, including the last
  // angular seam. Barycentric weights follow the same diagonal as Batch.quad.
  function height(x,z) {
    const t=(Math.atan2(z,x)+TAU)%TAU*n/TAU
    const j=floor(t)%n,next=(j+1)%n
    const a=j*TAU/n,step=TAU/n
    const u=(x*sin(a+step)-z*cos(a+step))/(sin(step)*coastRadius(site,a)*stride)
    const v=(z*cos(a)-x*sin(a))/(sin(step)*coastRadius(site,a+step)*stride)
    const i=max(0,floor(u+v))
    if(i>=m)return -20
    const k=i*n+j,q=i*n+next,l=u+v-i
    if(i>0 && v<=i*(1-l))return heights[k]*(1-l-v/i)+heights[q]*(v/i)+heights[k+n]*l
    return heights[q]*(1-l)+heights[k+n]*u/(i+1)+heights[q+n]*(l-u/(i+1))
  }
  return {height,mesh}
}


// Variable cross sections and broken vertical seams keep neighboring
// outcrops from looking like a stack of identical boulders.
function rock(b,x,y,z,w,h,d,tint,seed,plant=false,simple=false) {
  const rand=rng(seed*8842913), n=simple?5:7
  const shift=rand()*.54-.27, heading=TAU*rand()
  let last
  for(const [dy,r,lum] of (simple ? [[-.29,1,.42],[.64,.84,.92],[1,.37,1.21]] :
    [[-.32,.94,.38],[.18,1,.67],[.797,.881,1],[1,.566,1.24]])) {
    let row=[]
    for(let j=0;j<n;j++){
      const a=heading+(j+rand()*.31)*TAU/n
      const D=(.722+.442*rand())*r
      const p=V(x+(cos(a)*D+dy*shift)*w,y+(dy+rand()*.19)*h,z+sin(a)*D*d)
      row.push(b.pt(p,color(tint,lum*(plant?.64+rand()*.66:.82+rand()*.32))))
    }
    if(last)for(let j=0;j<n;j++) {
      const k=(j+1)%n
      b.quad(last[j],row[j],row[k],last[k])
    }
    last=row
  }
  for(let j=1;j<n-1;j++)b.ix.push(last[0],last[j+1],last[j])
}
function palm(trunks,fronds,x,y,z,H,seed,far) {
  const rand=rng(seed*7153491),steps=far?3:10, phi=TAU*rand()
  const lean=.12+rand()*.49,dir=V(cos(phi),0,sin(phi))
  let a=V(x,y-.24,z)
  for(let i=1;i<=steps;i++) {
    const f=i/steps, r=H*(.0095+.0068*(1-f)+.0085*pow(1-f,8))
    const p=V(x,y+f*H,z).addScaledVector(dir,H*lean*(f*.5+.5*sin(f*1.65)))
    trunks.tube(a,p,r*1.2,r,color(i===steps?0x657932:0x806044,.63+f*.52),far?4:6)
    a=p
  }
  if(!far)for(let j=0;j<5;j++){
    const c=a.clone().add(V(.16*cos(j*1.256),-.19,.16*sin(j*1.256)))
    trunks.tube(c,c.clone().add(V(0,.22,0)),.092,.14,0xa57c28,5)
  }
  const base=blend(0x45943e,0x95bc36,hash(seed*1000,1))
  for(let j=0;j<(far?9:14);j++) {
    const angle=phi+j*2.39996
    const t=j/14,L=H*(.31+.21*rand())*mix(1,.63,t*t)
    const leaf=V(cos(angle),0,sin(angle)),side=V(-leaf.z,0,leaf.x)
    const tint=blend(base,j===0?0xb3a242:0x29592a,.21+.58*rand())
    const m=far?3:7
    let last
    for(let i=0;i<=m;i++) {
      const f=i/m
      const p=a.clone().addScaledVector(leaf,L*f*(1-t*t*.47))
      p.y+=L*(f*(.72+.73*t)-f*f*(1.42-.97*t))
      const w=L*.225
      const shade=color(tint,(.6+.52*t+.39*f))
      const u=p.clone().addScaledVector(side,w),v=p.clone().addScaledVector(side,-w)
      u.y-=.062*L;v.y-=.088*L
      const row=[fronds.pt(u,shade,0,1-f)]
      if(!far)row.push(fronds.pt(p,color(shade,1.32),.5,1-f))
      row.push(fronds.pt(v,shade,1,1-f))
      if(last)for(let k=1;k<row.length;k++)fronds.quad(last[k-1],last[k],row[k],row[k-1])
      last=row
    }
  }
}
// Hand-shaped lanceolate foliage with light and shaded halves along
// each midrib. The same drawing wraps six intersecting branches per shrub.
function shrubMaterial() {
  const c=document.createElement('canvas')
  c.width=c.height=768
  const g=c.getContext('2d'),rand=rng(3591)
  function leaf(x,y,angle,len,w,intensity) {
    g.save()
    g.translate(x,y);g.rotate(angle)
    for(const k of [-1,1]){
      g.scale(1,-1)
      g.beginPath()
      g.moveTo(0,0)
      g.bezierCurveTo(len*.23,w*.528,len*.67,w,len,.093*w)
      g.quadraticCurveTo(len*.54,-w*.117,0,0)
      const a=intensity*(k===-1?.78:1)
      g.fillStyle='rgb('+a+','+a+','+(a*.95)+')'
      g.fill()
    }
    g.restore()
  }
  for(let j=0;j<34;j++) {
    const endX=84+600*rand()
    const tipY=87+(endX-384)**2*.0017+rand()*302
    const dx=endX-384,dy=tipY-769
    const angle=Math.atan2(dy,dx)
    g.beginPath()
    g.moveTo(384,769)
    g.lineTo(endX,tipY)
    g.lineWidth=4+rand()*3
    g.strokeStyle='#6d5730'
    g.stroke()
    for(let i=0;i<14;i++) {
      const f=.16+.81*i/14
      const len=33+rand()*47
      leaf(384+dx*f,769+dy*f,angle+(i%2===0?1:-1)*(.49+rand()*1.17),len,len*(.265+.248*rand()),100+f*81+rand()*83)
    }
    leaf(endX,tipY,angle,64,21,211)
  }
  const map=new T.CanvasTexture(c)
  map.anisotropy=4
  return new T.MeshLambertMaterial({map,side:T.DoubleSide,vertexColors:true,alphaTest:.4})
}
function shrub(b,x,y,z,w,seed,far) {
  const rand=rng(seed*15287),base=blend(0x2e783e,0x96c43c,seed)
  const n=far?3:7
  for(let i=0;i<n;i++) {
    const a=TAU*(i/n+seed),d=V(cos(a),0,sin(a))
    const side=V(-d.z,0,d.x).multiplyScalar(w*(.69+rand()*.386))
    const root=V(x,y-.58,z).addScaledVector(d,-w*.116)
    const tip=root.clone().addScaledVector(d,w*(i%2===0?.97:.52))
    tip.y+=w*(.83+.94*rand())
    const bottom=color(base,.42),top=color(base,1.72+.37*rand())
    b.quad(b.pt(root.clone().sub(side),bottom,0,0),b.pt(root.clone().add(side),bottom,1,0),
      b.pt(tip.clone().add(side),top,1,1),b.pt(tip.clone().sub(side),top,0,1))
  }
}
function thicket(b,x,y,z,h,seed) {
  const rand=rng(seed*9137159)
  for(let j=0;j<13;j++) {
    const angle=j*2.4+seed,L=h*(.4+.77*rand()), dir=V(cos(angle),0,sin(angle)),side=V(-dir.z,0,dir.x)
    const tip=V(x,y+L*rand(),z).addScaledVector(dir,L*(.42+rand()*.34))
    const root=V(x,y-.11,z),mid=tip.clone().lerp(root,.435)
    mid.y+=.29*L
    const tint=blend(0x2c722e,0xacce3b,rand())
    const a=b.pt(root,color(tint,.32)),c=b.pt(tip,color(tint,1.27))
    const u=b.pt(mid.clone().addScaledVector(side,.105*L),tint)
    const v=b.pt(mid.clone().addScaledVector(side,-.105*L),tint)
    const m=b.pt(mid.clone().add(V(0,.041*L,0)),color(tint,1.076));b.ix.push(a,u,m,u,c,m,c,v,m,v,a,m)
  }
}
function vegetation(site,group,mats,height,far,groundMesh,obstacles) {
  // Bake soft contact shading beneath foliage directly into the beach
  // vertices. This remains in the far mesh outside the sun shadow frustum.
  const dim=new Float32Array(192*192)
  const resolution=84/site.r
  function shade(x,z,w,strength) {
    x=x*resolution+96; z=z*resolution+96; w=w*resolution
    for(let i=max(0,floor(x-w));i<min(192,x+w);i++)
      for(let j=max(0,floor(z-w));j<min(192,z+w);j++) {
        const k=i+j*192,f=sat(1-((i-x)**2+(j-z)**2)/(w*w))
        dim[k]=max(dim[k],f*f*strength)
      }
  }
  const r=site.r,kind=site.kind,random=rng(r*3749)
  const escarpment=new Batch(), trunks=new Batch(),leaves=new Batch(),brush=new Batch(),herbs=new Batch()
  for(let j=0;j<150;j++){
    const a=random()*TAU,D=sqrt(random())*.78*r,x=cos(a)*D,z=sin(a)*D
    const y=height(x,z),scale=.03*r
    const slope=max(abs(height(x+scale,z)-height(x-scale,z)),abs(height(x,z+scale)-height(x,z-scale)))
    if(route(site,x/r,z/r)[0]<.107)continue
      if(kind==='ruins'&&abs(x/r)<.145&&z>0)continue
    if(slope<1.84 || (kind==='falls'&&abs(x/r-.09)<.105&&z>0))continue
    const w=r*(.034+.057*random())
    if(!far)obstacles.push([x,z,w*.725+.29])
    shade(x,z,w*1.74,.47)
    rock(escarpment,x,y-slope*.54-w*.6,z,w,slope*.93+w*1.18,w*.84,blend(0x574f47,0xa79c84,random()),random(),false,far)
  }
  for(let k=0;k<19;k++) {
    const a=random()*TAU, D=(.88+.14*random())*r
    if(sin(a)>.18&&abs(cos(a))<.48)continue
    const rad=r*(.021+random()*.061)
    for(let j=0;j<7;j++){
      const x=cos(a)*D+(random()-.5)*rad*3.6,z=sin(a)*D+(random()-.5)*rad*3.6
      const w=rad*(.28+random()*.68),h=w*(.58+random()*.94)
      const y=max(-.79,height(x,z)-.24*w)
      if(!far&&y+h>.28)obstacles.push([x,z,w*.74+.24])
      shade(x,z,w*1.95,.66)
      if(!far||j<3)rock(escarpment,x,y,z,w,h,w*.83,0x6d6256,hash(j,k),false,far)
    }
  }
  for(let k=0;k<990;k++){
    const a=random()*TAU,D=r*sqrt(random())*.83,x=cos(a)*D,z=sin(a)*D,y=height(x,z)
    const u=x/r,v=z/r,seed=random(),size=.45+.91*random()
    const clear=abs(u)<.202&&v>.53||kind==='light'&&hypot(u+.21,v+.08)<.135||
      kind==='ruins'&&v>-.237&&(v<.37?abs(u)<.219:abs(u)<.088)||
      kind==='falls'&&abs(u-.092)<.123&&v>-.09&&v<.42
    if(clear||route(site,u,v)[0]<.072)continue
    const slope=max(abs(height(x+1,z)-height(x-1,z)),abs(height(x,z+1)-height(x,z-1)))
    if(k<125&&slope<1.52&&D>r*.32&&noise(x*.12,z*.12)>.35) {
      if(!far)obstacles.push([x,z,.52])
      shade(x,z,1.65,.49)
      palm(trunks,leaves,x,y-.27,z,size*8.85,seed,far)
    } else if(k<742&&D<r*.744&&slope<3.1&&noise(x*.108,z*.108)>.27) {
      const w=size*2.426
      shade(x,z,w*1.75,.73)
      if(!far||k<358)shrub(brush,x,y,z,w,seed,far)
    } else if(!far&&D<.737*r&&slope<1.42)thicket(herbs,x,y,z,size*1.52,seed)
  }
  if(!far)for(let i=0;i<430;i++){
    const a=random()*TAU,D=r*(.724+.255*random()),x=cos(a)*D,z=sin(a)*D
    const w=.026+.2*pow(random(),3),seed=random()
    rock(herbs,x,height(x,z)-w*.05,z,w,.55*w,.81*w,blend(0x806747,0xffefd2,seed),seed,false,true)
  }
  const p=groundMesh.geometry.attributes.position,c=groundMesh.geometry.attributes.color
  for(let i=0;i<p.count;i++){
    const u=floor(p.getX(i)*resolution+96),v=floor(p.getZ(i)*resolution+96)
    const k=1-(dim[u+v*192]||0)
    c.setXYZ(i,c.getX(i)*k,c.getY(i)*k,c.getZ(i)*k)
  }
  escarpment.flush(group,mats.stone,'Weathered basalt',true)
  trunks.flush(group,mats.stone,'Coconut palms')
  leaves.flush(group,mats.leaf,'Pinnae')
  brush.flush(group,mats.shrub,'Evergreen canopy')
  herbs.flush(group,mats.solid,'Low vegetation and shells',true,false)
}

function beacon(site,group,b,fx,height) {
  const x=-.21*site.r,z=-.08*site.r,y=height(x,z)-.32
  const red=0xcd3426,white=0xfff3db,iron=0x25353e
  const P=(h,r=0,a=0)=>V(x+r*cos(a),y+h,z+r*sin(a))
  const tier=(a,d,s,t,c)=>b.tube(P(a),P(d),s,t,c,28)
  tier(-.4,1,3.66,3.5,0x6c6351)
  tier(1,1.31,3.45,3.38,white)
  for(let i=0;i<5;i++)tier(1.31+i*3.17,1.31+(i+1)*3.17,3.16-.233*i,3.16-.233*(i+1),i%2?red:white)
  tier(17,17.87,2.01,2.83,white)
  tier(17.87,18.16,2.91,2.91,iron)
  tier(18.16,18.73,1.73,1.69,red)
  tier(21.11,21.41,2.15,2.15,iron)
  tier(21.41,23.24,2.11,.39,red)
  tier(23.2,23.82,.42,.17,iron)
  tier(23.82,25.53,.065,.055,iron)
  for(let j=0;j<24;j++){
    const a=j*TAU/24,d=(j+1)*TAU/24
    b.tube(P(18,2.78,a),P(19.36,2.78,a),.055,.048,iron,5)
    for(const t of [18.66,19.36])b.tube(P(t,2.78,a),P(t,2.78,d),.056,.056,iron,5)
    if(j%2===0)b.tube(P(18.63,1.565,a),P(21.2,1.565,a),.093,.076,iron,6)
  }
  for(let i=0;i<5;i++)for(let j=0;j<4;j++) {
    const a=j*PI/2,r=3.04-.233*i, h=2.9+3.17*i
    for(const [width,dh,dr,c] of [[.74,1.47,0,0xe8d9c3],[.49,1.15,.067,0x183645]]) {
      b.box(x+sin(a)*(r+dr),y+h,z+cos(a)*(r+dr),width,dh,.16,c,a)
    }
  }
  b.box(x,y+2.12,z+3.19,1.46,2.51,.18,iron)
  for(let j=0;j<5;j++)b.box(x,y+.11+j*.211,z+5.02-j*.355,1.77,.23,.46,0xb7a58f)
  const flame=new T.Mesh(new T.CylinderGeometry(1.49,1.49,2.49,24),new T.MeshBasicMaterial({color:0xffe39c}))
  flame.position.copy(P(19.94));group.add(flame)
  const focus=new T.Group()
  focus.position.copy(flame.position);group.add(focus)
  const beamMat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.FrontSide,
    uniforms:{strength:{value:0}},
    vertexShader:`varying vec2 coord;
      varying float edge;
      void main(){
        coord=uv;
        vec4 view=modelViewMatrix*vec4(position,1.);
        edge=abs(dot(normalMatrix*normal,normalize(view.xyz)));
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`uniform float strength;
      varying vec2 coord;
      varying float edge;
      void main(){
        gl_FragColor=vec4(1.,.87,.49,strength*pow(coord.y,1.7)*smoothstep(0.,.94,edge));
      }`
  })
  for(const k of [-1,1]){
    const cone=new T.Mesh(new T.CylinderGeometry(1,9,101,25,1,true),beamMat)
    cone.position.x=k*50.5;cone.rotation.z=k*PI/2;focus.add(cone)
  }
  const c=document.createElement('canvas')
  c.width=c.height=128
  const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'rgba(255,248,194,1)')
  grad.addColorStop(.193,'rgba(255,214,109,.46)')
  grad.addColorStop(.42,'rgba(255,180,56,.21)')
  grad.addColorStop(1,'rgba(250,147,35,0)')
  ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
  const glow=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),
    transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
  glow.scale.set(16,16,1);glow.position.copy(flame.position)
  group.add(glow)
  const lamp=new T.PointLight(0xffc168,0,29,1.5)
  lamp.position.copy(flame.position);group.add(lamp)
  fx.push((t,n,camera)=>{
    const distance=hypot(camera.position.x-site.x,camera.position.z-site.z)
    focus.rotation.y=.66*t
    beamMat.uniforms.strength.value=.358*n*smooth(625,260,distance)
    glow.material.opacity=.044+.84*n
    lamp.intensity=n*38
    focus.visible=n>.035
  })
}


function bridge(site,b,group,mats) {
  const vines=new Batch(),crown=new Batch(),palmLeaves=new Batch()
  const r=site.r,rand=rng(649)
  let last
  for(let j=0;j<=30;j++) {
    const a=PI*j/30+PI
    const row=[]
    for(let k=0;k<12;k++){
      const q=TAU*k/12, width=.113+.041*rand()+.073*abs(cos(a))
      const x=r*(.335+width*cos(q))*cos(a)
      const y=r*(.085-(.383+width*cos(q))*sin(a)+.032*rand())
      const z=r*(-.105+width*sin(q)+.061*sin(a*1.65))
      const tint=blend(0x8a7663,0x455925,smooth(.32,.74,cos(q)*-sin(a)))
      row.push(b.pt(V(x,y,z),color(tint,.89+.31*cos(q)+.25*rand())))
      if(k===0&&j>7&&j<22) {
        shrub(crown,x,y-.87,z,r*(.029+.04*rand()),rand(),false)
        if(j===11||j===13||j===19)palm(b,palmLeaves,x,y-1.34,z,r*(.097+.041*rand()),rand(),false)
      }
      if(k===3&&j>8&&j<21){
        const n=floor(4+rand()*17)
        for(let m=0;m<n;m++) {
          const length=.71*(1-m/n*.78)
          const p=V(x+.26*sin(m*.37),y-m*.34,z+.15+.45*sin(m*.22))
          const v=p.clone().add(V((m%2===0?-1:1)*length,-length*.56,.24))
          const u=v.clone().lerp(p,.68)
          const tint=blend(0x28482e,0x8aab33,rand())
          vines.face(p,u.clone().add(V(0,.225,.15)),v,u.clone().add(V(0,-.14,.09)),tint)
          if(m>0)vines.tube(p,p.clone().add(V(.26*sin((m-1)*.37)-.26*sin(m*.37),.34,.45*(sin((m-1)*.22)-sin(m*.22)))),.029,.032,0x3c5025,4)
        }
      }
    }
    if(last)for(let k=0;k<12;k++)b.quad(last[k],row[k],row[(k+1)%12],last[(k+1)%12])
    last=row
  }
  vines.flush(group,mats.solid,'Hanging vines',false,false)
  crown.flush(group,mats.shrub,'Crest foliage')
  palmLeaves.flush(group,mats.leaf,'Crest palms')
}
function ziggurat(site,b,height) {
  const y=height(0,0),s=site.r*.0192, rand=rng(313)
  const stone=0x908773,trim=0xcfb589
  function brick(x,v,z,w,h,d,c) {b.box(x*s,y+v*s,z*s,w*s,h*s,d*s,c)}
  for(let j=0;j<7;j++){
    const w=21-j*2.19,t=j*1.53
    brick(0,t+.47,0,w,1.71,w,stone)
    brick(0,t+1.42,0,w+.39,.31,w+.39,trim)
    for(let k=0;k<10;k++){
      if(rand()>.75)continue
      brick((k-4.5)*w*.1,t+.57,w/2,w*.098,1.14,.13,color(stone,.67+.65*rand()))
    }
  }
  for(let j=0;j<34;j++){
    const z=14.9-j*.338
    brick(0,j*.32-.21,z,3.8,.72,.61,trim)
    for(const side of [-1,1])brick(side*2.24,j*.32,z,.77,1.25,.57,stone)
  }
  for(const x of [-1.88,1.88])for(const z of [-1.88,1.88])brick(x,12.41,z,1.32,3.87,1.32,stone)
  brick(0,14.39,0,6.19,.73,6.19,trim)
  brick(0,14.96,0,5.51,.54,5.51,stone)
  brick(0,15.38,0,4.86,.47,4.86,trim)
  for(const k of [-1,1])for(let j=0;j<6;j++){
    const x=k*5.11*s,z=(12+j*3.85)*s,level=height(x,z),n=2+floor(rand()*6)
    b.box(x,level,z,2.12,1.02,2.12,stone)
    for(let i=0;i<n;i++)b.tube(V(x,level+.46+i*.88,z),V(x,level+1.32+i*.88,z),.836,.826,color(stone,.67+.45*rand()),10)
    if(n>4)b.box(x,level+.56+n*.88,z,2.14,.46,2.14,trim)
  }
}
function wreck(site,b,height) {
  const x=-.39*site.r,z=.795*site.r
  const P=(u,v,w)=>V(x+u,height(x,z)+v*cos(.43)-w*sin(.43),z+w*cos(.43)+v*sin(.43)+.18*u)
  const rand=rng(431)
  for(let j=0;j<17;j++){
    const u=(j-8)*1.22, shape=1-u*u*.0084
    for(const side of [-1,1]){
      const rib=(k,t=0)=>P(u+t,-1.16+k*.36+.011*u*u,(.64+.27*k)*shape*side)
      const n=4+floor(7*rand())
      b.tube(rib(0),rib(n+1),.135,.109,0x6f4427,5)
      for(let k=0;k<n;k++){
        const d=1.11+.27*rand()
        b.face(rib(k),rib(k,d),rib(k+.94,d),rib(k+.94),color(0x795037,.56+.66*rand()))
      }
    }
  }
  b.tube(P(-2,0,0),P(0,14,0),.35,.164,0x754929,10)
  b.tube(P(-5,10.92,0),P(4,10.92,0),.13,.13,0x7d4f32,7)
  for(const side of [-1,1]){
    b.tube(P(0,14,0),P(8*side,.93,0),.044,.044,0x513d27,4)
    b.tube(P(-2,11,0),P(-2,1,2.5*side),.045,.045,0x60452b,4)
  }
  for(let i=0;i<21;i++){
    const t=-4+i*.34
    const gap=rand()>.89
    if(gap)continue
    const dy=11-6.1*rand()
    b.face(P(t,10.87,0),P(t+.35,10.87,0),P(t+.43,dy,.474),P(t,dy-rand(),.55),0xbda47f)
  }
}
function waterfall(site,group,b,fx) {
  const r=site.r,x=.09*r,h=.563*r+2.5,z=.072*r
  const water=new Batch(),rand=rng(8843)
  for(let j=0;j<23;j++) {
    const dx=(j/22-.5)*.167*r
    const d=1.61+rand()*1.53, span=r*(.0092+.0064*rand())
    let last
    for(let k=0;k<=18;k++) {
      const t=k/18
      const p=V(x+dx*(1.+.11*t)+.191*sin(2*j+4*t),h+.26-(h-1.92)*t*t,z+t*d*2.35)
      const a=water.pt(p,0xffffff,j,t)
      const q=water.pt(p.clone().add(V(span,0,.085)),0xffffff,j+1,t)
      if(k)water.quad(last,a,q,last+1)
      last=a
    }
  }
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthWrite:false,
    uniforms:{clock:{value:0},night:{value:0}},
    vertexShader:`varying vec2 flow;void main(){flow=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform float clock,night;varying vec2 flow;
      void main(){
        float s=flow.y*52.-clock*14.;
        float l=.68+.18*sin(s+flow.x*17.)+.14*sin(s*1.43+flow.x*11.3);
        vec3 col=mix(vec3(.236,.716,.77),vec3(.88,.97,.99),l);
        gl_FragColor=vec4(col*mix(vec3(1.),vec3(.054,.091,.153),night),.73+.27*l);
        #include <colorspace_fragment>
      }`
  })
  water.flush(group,mat,'Cascades',false,false)
  const pool=new T.Mesh(new T.SphereGeometry(1,36,16),new T.MeshPhongMaterial({color:0x32b9ac,shininess:80}))
  pool.position.set(x,2.21,z+.164*r);pool.scale.set(.146*r,.297,.119*r);pool.receiveShadow=true;group.add(pool)
  const pos=new Float32Array(3*225)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  const mist=document.createElement('canvas');mist.width=mist.height=64
    const brush=mist.getContext('2d'),fog=brush.createRadialGradient(32,32,1,32,32,31)
    fog.addColorStop(0,'white');fog.addColorStop(1,'rgba(255,255,255,0)');brush.fillStyle=fog;brush.fillRect(0,0,64,64)
    const spray=new T.Points(geo,new T.PointsMaterial({map:new T.CanvasTexture(mist),color:0xdcfcff,size:.55,transparent:true,opacity:.63,depthWrite:false}))
  spray.position.set(x,2.45,z+6);group.add(spray)
  for(let j=0;j<37;j++){
    const a=j*TAU/37
    rock(b,x+.144*r*cos(a),1.73,pool.position.z+.124*r*sin(a),.83+rand(),.56+.95*rand(),1.12,0x625b50,rand())
  }
  fx.push((t,n)=>{
    mat.uniforms.clock.value=t;mat.uniforms.night.value=n
    spray.material.opacity=.64-.51*n
    for(let j=0;j<pos.length/3;j++){
      const age=(t*1.215+hash(j,138))%1
      pos[3*j]=(hash(j,774)-.5)*.174*r
      pos[3*j+1]=age*(1-age)*(2+9*hash(j,12))
      pos[3*j+2]=age*(2.83+hash(j,178))-.64
    }
    geo.attributes.position.needsUpdate=true
  })
}
export function buildIslands(scene,sites) {
  const mats={solid:new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),stone:stoneMaterial(),leaf:leafMaterial(),shrub:shrubMaterial()}
  const time={value:0}
  for(const material of [mats.leaf,mats.shrub]){
    const palmWind=material===mats.leaf
    material.customProgramCacheKey=()=>palmWind?'palm':'myrtle'
    material.onBeforeCompile=s=>{
      s.uniforms.time=time
      const bend=palmWind?'(1.-uv.y)*(1.-uv.y)*.182':'uv.y*.059'
      s.vertexShader='uniform float time;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfloat strength='+bend+'; transformed.x+=strength*sin(position.z*.28+position.y*.32-time*2.21); transformed.y+=.63*strength*cos(position.x*.72+time*2.51);')
    }
  }
  const fx=[t=>time.value=t]
  const islands=sites.map(site=>{
    const group=new T.Group(),near=new T.Group(),far=new T.Group()
    group.name=site.name;group.position.set(site.x,0,site.z);group.add(near,far);scene.add(group)
    const {height,mesh}=terrain(site,near,mats.stone,false)
    const low=terrain(site,far,mats.stone,true)
    const obstacles=[]
    vegetation(site,near,mats,height,false,mesh,obstacles)
    vegetation(site,far,mats,height,true,low.mesh,obstacles)
    const feature=new Batch()
    if(site.kind==='light')beacon(site,group,feature,fx,height)
    if(site.kind==='arch')bridge(site,feature,group,mats)
    if(site.kind==='ruins')ziggurat(site,feature,height)
    if(site.kind==='falls')waterfall(site,group,feature,fx)
    if(site.kind==='cove')wreck(site,feature,height)
    feature.flush(group,mats.stone,site.kind,site.kind==='arch')
    far.visible=false
    const {kind,r}=site
    if(kind==='light')obstacles.push([-.21*r,-.08*r,3.86])
    if(kind==='ruins'){
      for(const sign of [-1,1])for(let j=0;j<6;j++)obstacles.push([sign*5.11*r*.0192,(12+j*3.85)*r*.0192,1.31])
    }
    function blocked(x,z) {
      if(z>.593*r&&abs(x)<.151*r||route(site,x/r,z/r)[0]<.034)return false
      if(kind==='ruins' && (max(abs(x),abs(z))<.207*r||abs(x)<.058*r&&z>0&&z<.293*r))return true
      if(kind==='arch' && z>-.223*r && z<.035*r && abs(abs(x)-.34*r)<.124*r)return true
      if(kind==='cove' && abs(x+.39*r)<10.6 && abs(z-.795*r-.18*(x+.39*r))<3.14)return true
      for(let k=0;k<obstacles.length;k++){
        const p=obstacles[k]
        if((x-p[0])**2+(z-p[1])**2<p[2]*p[2])return true
      }
      return false
    }
    return {group,near,far,site,height,blocked}
  })
  return {
    height(x,z) {
      for(const {site,height} of islands) {
        const dx=x-site.x,dz=z-site.z
        if(dx*dx+dz*dz<site.r*site.r*1.46)return height(dx,dz)
      }
      return -20
    },
    // Horizontal clearance for a walking character. The height test is
    // separate so movement code can slide along steep terrain and props.
    blocked(x,z) {
      for(const island of islands) {
        const {site}=island,dx=x-site.x,dz=z-site.z
        if(dx*dx+dz*dz<site.r*site.r*1.46&&island.blocked(dx,dz))return true
      }
      return false
    },
    update(t,night,camera) {
      for(const {near,far,site} of islands){
        const d=hypot(camera.position.x-site.x,camera.position.z-site.z)
        near.visible=d<site.r*(near.visible?4.9:4.6)
        far.visible=!near.visible
      }
      for(const fn of fx)fn(t,night,camera)
    }
  }
}

