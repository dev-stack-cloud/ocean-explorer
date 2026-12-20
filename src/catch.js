import * as T from 'three'

// Lathed cross sections taper into a narrow caudal peduncle.
// Each species varies in depth, fin profile, pigment and markings.
export function specimen(id){
 const group=new T.Group(),tail=new T.Group();group.add(tail)
 const [back,flank,belly,accent,depth,snout,sail]=[
  ['#15404b','#7dbbbc','#efdcb4','#b29749',.164,.0,.08],
  ['#08735c','#bedc42','#ffe77b','#15b0ab',.193,0,.143],
  ['#132842','#62869e','#d3e1ee','#ffd04c',.192,0,.10],
  ['#102555','#3767bf','#b8e0ff','#1e3d89',.122,.32,.33],
  ['#433a69','#9295c5','#e9dfff','#5cc8d3',.282,0,.16],
  ['#0b2448','#24669f','#c9e9ef','#26bfc8',.129,.37,.19]
 ][id]
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=384
 const ctx=canvas.getContext('2d'),grad=ctx.createLinearGradient(0,0,0,384)
 for(const [p,c] of [[0,back],[.26,back],[.49,flank],[.71,belly],[1,belly]])grad.addColorStop(p,c)
 ctx.fillStyle=grad;ctx.fillRect(0,0,768,384)
 for(let i=0;i<52;i++)for(let j=0;j<35;j++){
  const x=16*i+j%2*8,y=11*j
  ctx.strokeStyle='rgba(243,255,255,'+(.08+.21*Math.sin(j*.097)**4)+')'
  ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,7,2,4.25);ctx.stroke()
 }
 ctx.strokeStyle='#fff6bb99';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,192);ctx.quadraticCurveTo(478,165,759,197);ctx.stroke()
 for(let j=0;j<18;j++){
  ctx.fillStyle=j%2?'#1c324d66':'#4accc954'
  ctx.beginPath();ctx.ellipse(60+j*29,121+Math.sin(j*26)*11,id===1?5:7,id===1?5:47,.23,0,6.29);ctx.fill()
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 const material=new T.MeshStandardMaterial({map,roughness:.32,metalness:.05,side:T.DoubleSide})
 const profile=[[-.55,.15],[-.48,.22],[-.36,.45],[-.19,.77],[.03,.96],[.19,1],[.31,.90],[.42,.71],[.49,.47],[.55,.23],[.57,.04]]
 const positions=[],uv=[],idx=[]
 for(let j=0;j<profile.length;j++){
  const [x,h]=profile[j]
  for(let k=0;k<=32;k++){
   const a=k*Math.PI/16
   positions.push(x,depth*h*Math.cos(a)+.025*(1-x*x*4),.122*h*Math.sin(a))
   uv.push((x+.55)/1.12,.5+.5*Math.cos(a))
   let p=j*33+k
   if(k&&j)idx.push(p-34,p-1,p,p-34,p,p-33)
  }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals()
 group.add(new T.Mesh(geo,material))
 function strand(points,c,r=.004,root=group){
  root.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),8,r,5,false),new T.MeshStandardMaterial({color:c})))
 }
 function fin(root,points,col){
  const p=new T.BufferGeometry().setFromPoints(points.map(v=>new T.Vector3(...v))),ix=[]
  for(let i=2;i<points.length;i++)ix.push(0,i-1,i)
  p.setIndex(ix);p.computeVertexNormals()
  root.add(new T.Mesh(p,new T.MeshStandardMaterial({color:col,side:T.DoubleSide,roughness:.49})))
  strand(points,col,.005,root)
 }
 tail.position.x=-.52
 for(let sign of [-1,1]){
  fin(tail,[[.02,0,0],[-.24,.235*sign,0],[-.18,.074*sign,0],[-.105,0,0]],accent)
  fin(group,[[.24,0,.12*sign],[-.062,-.104,.195*sign],[.092,.003,.156*sign],[.21,.036,.124*sign]],back)
  for(let [r,c,z] of [[.044,'#d5b567',.086],[.034,'#041721',.095],[.009,'#ffffff',.122]]){
   const eye=new T.Mesh(new T.SphereGeometry(r,16,10),new T.MeshStandardMaterial({color:c,roughness:.2}));eye.position.set(.398+(r<.01?.01:0),.048+(r<.01?.012:0),sign*z);group.add(eye)
  }
  strand([[.31,.097,.093*sign],[.257,.016,.12*sign],[.266,-.052,.108*sign],[.31,-depth*.63,.062*sign]],back,.006)
  strand([[.57,0,0],[.52,-.012,.045*sign],[.459,-.022,.069*sign]],back,.004)
 }
 const top=[]
 for(let i=0;i<=11;i++){
  const x=.234-i*.052,h=depth*(1-Math.max(0,.154-x)*1.15)
  const y=h+.021+(i===0?0:sail*Math.sin(Math.PI*i/11)**.5*(1-i*.041))
  top.push([x,y,0]);if(i>0)strand([[x+.049,h*.65,0],[x,y,0]],flank,.003)
 }
 fin(group,[[.235,depth*.65,0],...top,[-.32,.055,0]],accent)
 fin(group,[[.026,-depth*.8,0],[-.22,-depth-.049,0],[-.14,-depth*.46,0]],accent)
 if(snout)strand([[.44,.02,0],[.58,.018,0],[.58+snout,.048,0]],back,.012)
 group.scale.setScalar(1.07)
 group.userData.tail=tail
 return group
}
