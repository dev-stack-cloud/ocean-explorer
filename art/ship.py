"""AURORA | Coastal exploration brig. Blender --background --factory-startup --python ship.py [-- --qa]
Origin is at the waterline. +Y points forward. One Blender unit = one metre.
All geometry and textures are generated here. No asset downloads or external Python packages.
"""
from pathlib import Path
from math import *
from mathutils import Vector as V
import bpy, numpy as np, tempfile, struct, zlib, sys, random, json
art = Path(__file__).resolve().parent
glb = art.parent/'public'/'ship.glb'
qa = art.parent/'work'/'shipQA'
qa.mkdir(parents=True,exist_ok=True)
glb.parent.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
rng=random.Random(1983)
noise=np.random.default_rng(1887)
X,Y,Z=V((1,0,0)),V((0,1,0)),V((0,0,1))
def rgb(h): return np.array(tuple(bytes.fromhex(h)),dtype=float)
def png(name,arr):
    def chunk(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    h,w=arr.shape[:2]
    data=b''.join(b'\0'+r.tobytes() for r in arr[::-1].clip(0,255).astype('uint8'))
    p=qa/(name+'.png')
    p.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(data,5))+chunk(b'IEND',b''))
    image=bpy.data.images.load(str(p))
    image.pack()
    return image

def linen(name,rose=False):
    y,x=np.mgrid[0:512,0:1024]
    u,v=(x+.5)/1024,(y+.5)/512
    c=np.zeros((*x.shape,3))+rgb('fff1cc')
    blue,tan,gold=map(rgb,('112f4a','c4a078','dea951'))
    # Doubled hems and canvas reinforcement patches
    e=np.minimum(np.minimum(u,1-u)*2,np.minimum(v,1-v))
    corner=(np.minimum(u,1-u)*2+np.minimum(v,1-v))
    c[corner<.155]=rgb('ebc997')
    c[corner<.13]=gold
    c[corner<.09]=blue
    c[(e>.011)&(e<.024)]=gold
    c[(e>.029)&(e<.034)]=blue
    c[e<.007]=tan
    if rose:
        a,b=(u-.5)*2.02,v-.53
        r=np.hypot(a,b)
        t=np.arctan2(a,b)
        def ring(s,w,col): c[np.abs(r-s)<w]=col
        ring(.313,.009,blue)
        ring(.297,.004,gold)
        ring(.26,.005,blue)
        ring(.225,.012,gold)
        c[(r<.31)&(r>.282)&(np.cos(t*64)>.73)]=blue
        c[(r<.27)&(r>.248)&(np.cos(t*32)>.8)]=gold
        for i,size,col,col2 in [(16,.26,gold,blue),(8,.33,blue,gold),(4,.44,blue,rgb('376180'))]:
            d=(t+pi/i)%(tau/i)-pi/i
            m=(np.cos(d)*r/size+np.abs(np.sin(d)*r)/(.025+i**-.8*.25))<1
            c[m]=col
            c[m & (d<0)]=col2
        ring(.067,.006,rgb('fff6d8'))
        c[r<.061]=blue
        ring(.044,.005,gold)
        c[r<.022]=gold
        for s in (-1,1):
            c[(abs(b)<.005)&(a*s>.385)&(a*s<.82)]=gold
            for k in range(3):
                c[(abs(a*s-.55-.091*k)+abs(b))<.042-.006*k]=blue
    panel=(u*18)%1
    # Broad seams remain readable at distance. Narrow stitching and weave up close.
    shade=1-.074*(panel<.07)-.15*(panel<.02)-.085*((panel<.063)&(y%6<4)&(panel>.041))
    shade+=.012*np.sin(2*pi*u*18)+.012*np.cos(y*3)+.013*np.sin(x*2.2)+noise.normal(0,.016,x.shape)
    shade-=.09*(v>.967)+.125*np.exp(-e*32)
    return png(name,c*shade[...,None])
def streamer():
    v,u=np.mgrid[0:128,0:512]
    result=np.zeros((*u.shape,3))+rgb('c8221b')
    edge=np.minimum(v,127-v)
    result[edge<5]=rgb('ffbc55')
    result[(u>16)&(u<20) | (u>24)&(u<29)]=rgb('ffcf80')
    result[abs(u-63)+abs(v-63)<30]=rgb('ffcf80')
    result[abs(u-63)+abs(v-63)<18]=rgb('a61311')
    return png('swallowtail',result)
def timber(name,base,boards=False,detail=False):
    h,w=512,1024
    j,i=np.mgrid[0:h,0:w]
    u,v=i/w,j/h
    off=v*9 +.029*np.sin(tau*u*3+np.sin(tau*v*4))+.021*np.cos(2*pi*u+.8*np.sin(v*tau*17))
    intensity=1+.059*np.sin(off*tau*9)+.032*np.sin(off*tau*16)+.026*np.cos(off*tau*29)+noise.normal(0,.032,i.shape)
    intensity-=.071*(np.cos(off*tau*5+.6*np.sin(tau*u*2))>.957)
    intensity+=.046*np.sin(tau*v*5+.3*np.sin(tau*u))
    if boards:
        b=v*8
        intensity+=noise.uniform(-.09,.075,8)[b.astype(int)]
        edge=b%1
        joint=(u*1+np.floor(b)*.381)%1
        intensity[(edge<.041)|(joint<.005)]*=.37
        intensity[(edge>.041)&(edge<.072)]*=1.11
        if detail:
            for k in (.025,.98):
                for s in (.22,.78):
                    r=np.hypot((joint-k)*8,(edge-s))
                    intensity[r<.058]*=.44
                    intensity[r<.032]*=1.75
    return png(name,rgb(base)*intensity[...,None])
class Layer:
    def __init__(self,name,col='ffffff',metal=0,rough=.58,tex=None,light=0):
        self.name=name
        self.v=[]; self.uv=[]; self.f=[]; self.s=[]
        m=self.m=bpy.data.materials.new(name)
        m.use_nodes=True
        nt=m.node_tree
        p=nt.nodes.get('Principled BSDF').inputs
        color=(*((rgb(col)/255)**2.2),1)
        p['Base Color'].default_value=color
        p['Metallic'].default_value=metal
        p['Roughness'].default_value=rough
        if tex:
            t=nt.nodes.new('ShaderNodeTexImage')
            t.image=tex
            t.location=(-570,260)
            nt.links.new(t.outputs['Color'],p['Base Color'])
        if light:
            p['Emission Color'].default_value=color
            p['Emission Strength'].default_value=light
        layers.append(self)
    def vert(self,p,uv):
        self.v.append(tuple(p)); self.uv.append(uv)
        return len(self.v)-1
    def face(self,ids,smooth=False):
        self.f.append(ids); self.s.append(smooth)
    def grid(self,m,n,point,uv=lambda a,b:(a,b),smooth=True,flip=False):
        k=len(self.v)
        for j in range(n+1):
            b=j/n
            for i in range(m+1):
                a=i/m
                l=self.vert(point(a,b),uv(a,b))
                if i*j:
                    f=(l-m-2,l-m-1,l,l-1)
                    self.face(f[::-1] if flip else f,smooth)
    def build(self):
        if not self.f:return
        me=bpy.data.meshes.new(self.name)
        me.from_pydata(self.v,[],self.f)
        me.validate()
        me.update()
        uv=me.uv_layers.new()
        coords=np.array(self.uv,dtype='float32')
        ids=np.empty(len(me.loops),dtype='int32')
        me.loops.foreach_get('vertex_index',ids)
        uv.data.foreach_set('uv',coords[ids].ravel())
        me.polygons.foreach_set('use_smooth',np.array(self.s,dtype=bool))
        me.materials.append(self.m)
        o=bpy.data.objects.new(self.name,me)
        scene.collection.objects.link(o)
        return o
layers=[]
gold=Layer('Cast_brass','edb562',.55,.28)
lightgold=Layer('Gilt','ffda87',.44,.27)
iron=Layer('Blackened_iron','202330',.43,.46)
navy=Layer('Midnight_enamel','112a40',.09,.39)
bone=Layer('Bone','f5deac')
rope=Layer('Hemp','a67948')
stay=Layer('Tarred_line','392a21')
glass=Layer('Amber_glass','ff9942',light=1.85)
warm=Layer('Lantern_glow','ffc261',light=3.65)
teak=Layer('Deck_teak',tex=timber('quarter_sawn','b27b4c',True,True))
paint=Layer('Hull_lapstrake',tex=timber('ultramarine','1e3c54',True))
walnut=Layer('Oiled_walnut',tex=timber('walnut','693a25'))
cedar=Layer('Spars',tex=timber('cedar','ae6234'))
oak=Layer('Gunwales',tex=timber('oak','99512b',True))
copper=Layer('Copper_hull',metal=.22,tex=timber('copper','804332',True))
canvas=Layer('Canvas_Flax',tex=linen('sailcloth'))
rose=Layer('Canvas_Rose',tex=linen('compass',True))
flag=Layer('Pennant_Vermilion',tex=streamer(),rough=.81)
def tube(mat,ps,r,n=7,cap=False,ref=None,flat=False):
    ps=list(map(V,ps))
    axis=(ps[-1]-ps[0]).normalized()
    b=V(ref) if ref is not None else (Z if abs(axis.z)<.84 else Y)
    last=None
    length=0
    for i,p in enumerate(ps):
        d=(ps[min(i+1,len(ps)-1)]-ps[max(i-1,0)]).normalized()
        a=b.cross(d).normalized()
        b=d.cross(a)
        radius=r[i] if isinstance(r,(list,tuple)) else r
        if i:length+=(p-ps[i-1]).length
        ids=[mat.vert(p+(cos(j*tau/n)*a+sin(j*tau/n)*b)*radius,(length*.37,j/n)) for j in range(n)]
        if i:
            for j in range(n):mat.face((last[j-1],last[j],ids[j],ids[j-1]),not flat)
        if cap and (i==0 or i==len(ps)-1):mat.face(ids[::-1] if i==0 else ids)
        last=ids
def rod(mat,a,b,r,n=7,r2=None):
    tube(mat,[a,b],r if r2==None else [r,r2],n,True)
def line(mat,a,b,r=.018,sag=0,n=5):
    p,q=V(a),V(b)
    k=6 if sag else 1
    tube(mat,[p.lerp(q,t/k)-Z*sag*sin(pi*t/k) for t in range(k+1)],r,n)
def ring(mat,center,ra,rb,r,n=20,s=6):
    tube(mat,[V(center)+ra*cos(i*tau/n)+rb*sin(i*tau/n) for i in range(n+1)],r,s)
def box(mat,c,x,y,z):
    c=V(c)
    axes=[v*.5 if isinstance(v,V) else basis*v*.5 for v,basis in zip((x,y,z),(X,Y,Z))]
    for i in range(3):
        a,b,d=axes[i],axes[(i+1)%3],axes[(i+2)%3]
        for t in [-1,1]:
            mat.grid(1,1,lambda u,v:c+a*t+b*(u*2-1)+d*(v*2-1),smooth=False,flip=t<0)
def pole(mat,x,y,z,r,h,n=10,r2=None):
    rod(mat,(x,y,z),(x,y,z+h),r,n,r2)
def globe(mat,center,r,n=8):
    c=V(center)
    tube(mat,[c+Z*r*t for t in [-.98,-.66,0,.66,.98]],[r*.2,r*.75,r,r*.75,r*.2],n,True)

# Hull offsets, ordered from transom to stem. Cross-sections narrow at the keel.
stations=[(-9,2.12),(-7,2.38),(-4.5,2.62),(-1.5,2.8),(2,2.8),(5,2.53),(7,1.88),(8.4,1.1),(9.5,.012)]
def beam(y):
    for (a,b),(c,d) in zip(stations,stations[1:]):
        if y<=c:return b+(d-b)*(y-a)/(c-a)
    return .012
def bulwark(y):
    return .33+.44*(max(0,-y-4)/5)**1.8+.46*(max(0,y-4)/5.5)**2
def skin(t,f,s,off=0):
    # f is a normalized station from stern to bow
    y=-9+18.5*f
    x=beam(y)*t[0]
    return V((s*(x+off),y+t[2]*(1-f)**3-t[3]*f**3,t[1]))
profiles=[(.057,-1.62,2.08,2.41),(.28,-1.42,2.06,2.29),(.55,-1.12,1.79,2),
          (.76,-.74,1.41,1.71),(.903,-.28,1.08,1.51),(.952,.01,.93,1.28),
          (.987,.34,.77,1.01),(1.007,.71,.46,.76),(1.02,1.07,0,.52),(1.019,1.37,0,.32),
          (1.01,1.68,0,.15),(1.,2.,0,0)]
for s in [-1,1]:
    for index,(a,b) in enumerate(zip(profiles,profiles[1:])):
        mat=copper if index<5 else paint
        mat.grid(48,1,lambda f,t:skin(b if t else a,f,s),lambda f,t:(f*3.7,(index+t)/5),flip=s<0)
    for off,mat,at,r in [(.018,bone,5,.046),(.027,navy,6,.076),(.038,gold,6,.025),(.033,walnut,7,.084),
                         (.055,gold,8,.04),(.038,bone,10,.073),(.04,gold,11,.083)]:
        tube(mat,[skin(profiles[at],i/42,s,off)+(Z*.073 if mat==gold and at==6 else Z*0) for i in range(43)],r,7,True)
    for yy in [-7.9,-6.42,-4.94,-3.46,-1.98,-.50,.98,2.46,3.94,5.42,6.85]:
        x=s*(beam(yy)*1.016+.024)
        p=V((x,yy,1.368))
        d=V((s,-(beam(yy+.08)-beam(yy-.08))/.16,0)).normalized()
        rod(iron,p-d*.045,p+d*.058,.161,14)
        ring(gold,p+d*.068,Z*.147,d.cross(Z)*.147,.027,14)
        rod(navy,p+d*.06,p+d*.07,.115,14)
        line(gold,p+d*.074-Z*.093,p+d*.074+Z*.093,.012)
    def rail(y,h,offset=0):return V((s*(beam(y)+offset),y,2+bulwark(y)*h))
    oak.grid(46,2,lambda u,v:rail(u*18.5-9,v),lambda u,v:(u*5,v*.35),flip=s<0)
    oak.grid(46,2,lambda u,v:rail(u*18.5-9,v,-.099),lambda u,v:(u*5,v*.35),flip=s>0)
    walnut.grid(46,1,lambda u,v:rail(u*18.5-9,1,-.099*v))
    for h,off,mat,r in [(1,-.04,walnut,.099),(.91,.03,gold,.029),(.34,.017,navy,.057),(.34,.059,lightgold,.021)]:
        tube(mat,[rail(i/2-9,h,off) for i in range(38)],r,8,True)
    def hand(y):return rail(y,1,-.048)+Z*.322
    tube(cedar,[hand(i/2-9) for i in range(38)],.071,8,True)
    tube(gold,[hand(i/2-9)+X*.044*s for i in range(38)],.032,5,True)
    for i in range(26):
        yy=-9+i*.73
        p=hand(yy)
        box(walnut,p-Z*.185,.124,.129,.38)
        rod(gold,p-Z*.277,p-Z*.236,.091,8)
        rod(gold,p-Z*.083,p-Z*.044,.091,8)
        box(cedar,rail(yy,.5,-.095),.13,.12,bulwark(yy)+.033)
    # carved strake under high rail with a sweeping tail
    for j in range(2):
        tube(gold,[rail(-9+4*i/16,.7+.14*cos(i*.38+pi*j),.034) for i in range(17)],.022,5)
    for i in range(2):
        tube(gold,[rail(6+3*i2/16,.68+.14*cos(.5*i2+i*pi),.032) for i2 in range(17)],.022,5)
# Keel, flat stern, stem and curved figurehead
for a,b in zip(profiles,profiles[1:]):
    for f in (0,1):
        paint.grid(1,1,lambda u,v:skin(b if v else a,f,2*u-1),lambda u,v:(u,(b if v else a)[1]*.6),flip=bool(f))
copper.grid(1,32,lambda u,v:skin(profiles[0],v,2*u-1),flip=True)
tube(walnut,[skin(t,1,0) for t in profiles]+[V((0,9.64,2.81)),V((0,10.37,3.17)),V((0,10.81,3.17))],.17,8)
tube(gold,[skin(t,1,0)+Y*.136 for t in profiles]+[V((0,9.83,2.79)),V((0,10.43,3.02)),V((0,10.92,3.02))],.069,7)
for s in [-1,1]:
    for j in range(3):
        tube(gold,[V((s*(1.5*(1-u)**1.5+.13),7.8+u*2.95,1.15+j*.24+(1.75-j*.13)*u**2)) for u in np.linspace(0,1,14)],.061,6)
# Flat walked deck, filled in full-width stations with stable UV grain scale
for (a,b),(c,d) in zip(stations,stations[1:]):
    def roof(u,v):return (beam(a+(c-a)*u)*(1-2*v),a+(c-a)*u,2.)
    teak.grid(1,1,roof,lambda u,v:(roof(u,v)[1]/3.31,roof(u,v)[0]/1.56))
# Rudder and transom
box(walnut,(0,-8.13,-.39),.24,1.04,2.33)
for z in [-1,-.43,.14]:
    box(iron,(0,-8.1,z),.29,1.19,.112)
box(navy,(0,-9.04,1.88),4.27,.18,1.77)
box(walnut,(0,-9.0,2.78),4.37,.24,.146)
for i in range(11):
    box(cedar,(-2.07+i*.414,-9.,2.93),.11,.123,.35)
box(walnut,(0,-9.,3.09),4.37,.15,.12)
box(gold,(0,-9.051,3.11),4.42,.086,.071)
for z,depth,mat,r in [(.78,.29,gold,.074),(1,.20,gold,.09),(1.15,.22,walnut,.085),(1.21,.23,lightgold,.036),
                      (1.95,.215,gold,.066),(2.06,.2,cedar,.084),(2.17,.18,gold,.029),(2.66,.165,gold,.034),
                      (2.785,.143,gold,.046)]:
    tube(mat,[V((x,-9-depth+.057*(x/2.15)**2,z+.034*(x/2.15)**2)) for x in np.linspace(-2.19,2.19,14)],r,7,True)
for i in range(-3,4):
    x=i*.53
    y=-9.189+.026*x*x*.4
    box(walnut,(x,y,1.56),.54,.134,.713)
    box(glass,(x,y-.069,1.56),.437,.014,.588)
    for t in [-1,1]:
        box(gold,(x+t*.24,y-.082,1.564),.030,.048,.704)
        box(iron,(x+t*.075,y-.081,1.56),.016,.021,.585)
    for t in [-1,1]:box(iron,(x,y-.081,1.56+t*.096),.435,.023,.023)
for s in [-1,1]:
    box(walnut,(s*2.018,-9.127,1.66),.282,.22,1.24)
    pole(walnut,s*2.124,-8.97,.78,.139,1.96,9,.116)
    for h in [.863,1.071,1.96,2.74]:pole(gold,s*2.125,-8.97,h,.143,.059,9)
    pole(gold,s*2.016,-9.25,1.15,.096,.878)
    for h in [1.19,1.93,2.02]:pole(lightgold,s*2.019,-9.25,h,.144,.066)
    for t in [-1,1]:
        tube(gold,[(s*(1.11+u*1.04),-9.168,2.404+t*(.013+.148*sin(u*pi))) for u in np.linspace(0,1,14)],.03,6)
        tube(lightgold,[(s*(1.65+.131*(1-.46*u)*cos(tau*u)), -9.185, 2.41+t*.116*(1-.46*u)*sin(tau*u)) for u in np.linspace(0,1.1,15)],.022,5)
    for d in [.043,.19]:
        tube(gold,[(s*(.08+u*1.97),-9.32+.147*u**2,1.01-d-.27*sin(u*pi)) for u in np.linspace(0,1,16)],.031,6)
    for i in range(5):
        p=V((s*(.23+i*.4),-9.31+.12*(i/5)**2,.90-.27*sin(pi*(i+.5)/5)))
        globe(lightgold,p,.056,6)
# Transom lettering
font=bpy.data.curves.new('AURORA','FONT')
font.body='A U R O R A'
font.align_x='CENTER';font.align_y='CENTER'
font.size=.378; font.extrude=.016
name=bpy.data.objects.new('AURORA',font);scene.collection.objects.link(name)
name.location=(0,-9.153,2.408);name.rotation_euler.x=pi/2
font.materials.append(lightgold.m)
bpy.context.view_layer.objects.active=name;name.select_set(True)
bpy.ops.object.convert(target='MESH')
name.select_set(False)
def lantern(x,y,z):
    pole(walnut,x,y,2,.079,z-2)
    pole(gold,x,y,z-.25,.12,.078,8,.184)
    pole(iron,x,y,z-.18,.197,.057,8)
    pole(warm,x,y,z-.126,.135,.3,8,.17)
    pole(iron,x,y,z+.17,.213,.119,8,.083)
    pole(gold,x,y,z+.165,.219,.029,8)
    globe(gold,(x,y,z+.306),.056)
    for i in range(6):
        d=V((cos(i*pi/3),sin(i*pi/3),0))
        p=V((x,y,z))
        line(iron,p+d*.147-Z*.147,p+d*.186+Z*.18,.015)
for s in [-1,1]:
    lantern(s*1.88,-8.92,3.45)
    lantern(s*1.42,7.40,3.15)

# Steering station. Brass bolts, turned hardwood handles and rail-mounted ship's bell.
hub=V((0,-5.68,2.956))
for s in [-1,1]:
    d=V((s*.259,-5.43,2))
    box(walnut,d+Z*.05,.25,.56,.11)
    rod(cedar,d,d+Z*.823-X*s*.143,.12,8,.087)
    rod(gold,d+Z*.104,d+Z*.168-X*s*.024,.128,8)
box(walnut,(0,-5.43,2.845),.61,.28,.138)
box(gold,(0,-5.43,2.889),.626,.30,.031)
rod(iron,hub-Y*.06,hub+Y*.42,.088,12)
class WheelMesh(Layer):
    def __init__(self,original):
        self.name='Wheel_'+original.name
        self.m=original.m
        self.v=[];self.uv=[];self.f=[];self.s=[]
        layers.append(self)
    def build(self):
        self.v=[V(p)-hub for p in self.v]
        obj=super().build()
        obj.parent=helm
        return obj
helm=bpy.data.objects.new('Helm',None)
helm.location=hub
scene.collection.objects.link(helm)
fixed=(walnut,gold,cedar,lightgold,navy)
walnut,gold,cedar,lightgold,navy=map(WheelMesh,fixed)
red=WheelMesh(Layer('Helm_marker','921e18'))
ring(walnut,hub,X*.504,Z*.504,.059,32,8)
ring(gold,hub-Y*.053,X*.505,Z*.505,.015,32,5)
ring(gold,hub-Y*.041,X*.469,Z*.469,.012,32,5)
ring(gold,hub-Y*.041,X*.542,Z*.542,.01,32,5)
for i in range(10):
    d=V((sin(tau*i/10),0,cos(tau*i/10)))
    tube(cedar,[hub+d*f for f in [.12,.18,.218,.26,.4,.451,.58,.622,.668,.684]],
         [.058,.034,.046,.033,.027,.042,.028,.046,.038,.02],8,True)
    for f in [.15,.417,.554]:
        rod(gold,hub+d*f,hub+d*(f+.023),.043,8)
    rod(lightgold,hub+d*.502-Y*.048,hub+d*.502-Y*.073,.025,8,.014)
    if i==0:rod(red,hub+d*.58,hub+d*.62,.041,8)
rod(walnut,hub-Y*.086,hub+Y*.071,.153,14)
rod(gold,hub-Y*.108,hub-Y*.083,.136,14)
rod(navy,hub-Y*.128,hub-Y*.105,.106,14)
globe(lightgold,hub-Y*.127,.054)
for i in range(8):
    radial=V((sin(tau*i/8),0,cos(tau*i/8)))
    globe(lightgold,hub-Y*.125+radial*.081,.011,6)
walnut,gold,cedar,lightgold,navy=fixed
# Timber-bound hatch over the hold
box(iron,(0,1.55,2.046),1.55,1.94,.09)
for s in [-1,1]:
    box(walnut,(s*.725,1.55,2.115),.14,1.96,.145)
    box(walnut,(0,1.55+s*.911,2.115),1.46,.14,.143)
    for t in [-1,1]:
        box(gold,(s*.704,1.55+t*.886,2.19),.158,.16,.023)
        pole(iron,s*.704,1.55+t*.886,2.193,.037,.024,8)
for i in range(11):
    box(cedar,(i*.122-.61,1.55,2.12),.047,1.754,.086)
for i in range(14):
    box(cedar,(0,i*.121+.767,2.12),1.34,.038,.073)
# Belaying posts, coils and side-mounted anchors
for s in [-1,1]:
    for y in [-6.86,-3,-1,3.2,5.85]:
        x=(beam(y)-.215)*s
        pole(walnut,x,y,2,.108,.64,8)
        pole(gold,x,y,2.61,.133,.069,8)
        rod(iron,(x,y-.206,2.494),(x,y+.206,2.494),.046,8)
        pts=[]
        for i in range(46):
            a=i*tau/10
            pts.append(V((x+s*.129*sin(a),y+.138*cos(a),2.371+i*.004)))
        tube(rope,pts,.023,5)
    x=1.72*s
    for j in range(2):
        h=V((x,-7.423+j*.63,2.044))
        tube(rope,[h+V((.75*(.047+.003*k)*cos(k*tau/11),(.068+.003*k)*sin(k*tau/11),.013*k/57)) for k in range(58)],.022,5)
    a=V((s*2.19,6.5,1.07)); b=a-Y*.485+Z*1.31
    rod(iron,a,b,.067,9)
    rod(walnut,b-Y*.445,b+Y*.445,.067,7)
    ring(iron,b+Z*.193,Y*.112,Z*.112,.037)
    for t in [-1,1]:
        end=a+Y*t*.485+Z*.35
        tube(iron,[a,a+Y*t*.24+Z*.05,end],[.074,.066,.049],8,True)
        rod(iron,end,end+Z*.24-Y*t*.061,.142,4,.018)
        rod(iron,b+Y*t*.351,b+Y*t*.425,.083,8)
    line(stay,b+Z*.29,(s*2.09,6.44,2.69),.042)
    # Bronze swivel guns on the forward rail
    for y in [1.05,4.9]:
        x=s*(beam(y)-.19)
        pole(walnut,x,y,2,.1,.69,8)
        pole(gold,x,y,2.592,.119,.074)
        p=V((x,y,2.681))
        d=V((s,.114,.23)).normalized()
        tube(iron,[p+d*t for t in [-.213,-.16,-.08,.39,.47,.545]],[.062,.117,.105,.071,.097,.096],10,True)
        for k,r in [(-.154,.122),(.27,.09),(.46,.098)]:rod(gold,p+d*k,p+d*(k+.033),r,10)
        rod(navy,p+d*.544,p+d*.549,.071,10)
        rod(walnut,p-d*.4,p-d*.154,.029)
# Cast bell
p=V((2.174,-5.63,2))
for t in [-1,1]:
    box(walnut,p+V((.222*t,0,.518)),.074,.084,1.04)
box(walnut,p+Z*1.035,.551,.125,.115)
tube(gold,[p+Z*z for z in [.624,.662,.72,.839,.896,.991]],[.188,.179,.138,.119,.033,.023],12,True)
line(rope,p+Z*.684,p+Z*.42,.017)
globe(rope,p+Z*.421,.036)

# The rig uses two raked masts. The square courses carry draught, corner tension,
# alternating canvas panels, and a gentle hollow on each leech.
def mastpt(y,z):return V((0,y-.044*(z-2),z))
def banner(y,h,L):
    start=mastpt(y,h)
    # Forked streamer built from two adjoining ribbons, no alpha mask.
    def p(u,v):
        f=1-.23*(1-abs(v*2-1))
        t=u*f
        return start+V((-L*.89*t,.34*L*t+.32*sin(t*10-.2+v*.58)*min(1,4*t),
                         (v-.5)*(.64+.19*t)+.24*sin(11*t+v*.82)*t+.25*t))
    for j in range(2):
        flag.grid(31,5,lambda u,v:p(u,(j+v)/2),lambda u,v:(u,(j+v)/2))
def square(y,lo,hi,wide,foot,theta,course):
    span=hi-lo
    across=V((cos(theta),sin(theta),.018*(-1 if y<0 else 1)))
    wind=V((-sin(theta),cos(theta),0))
    pivot=mastpt(y,hi)+wind*.31
    arm=wide*.5+.54
    tube(cedar,[pivot+across*arm*t for t in [-1,-.94,-.71,-.25,0,.25,.71,.94,1]],
         [.053,.069,.091,.119,.124,.119,.091,.069,.053],9,True)
    for s in [-1,1]:
        # Feeder rings and bronze bands on the yards
        for k,r in [(.043,.133),(.68,.103),(.89,.086),(.939,.079),(.983,.071)]:
            p=pivot+across*arm*k*s
            rod(gold if k>.9 else iron,p,p+across*.081*s,r,8)
        p=pivot+across*s*arm*.944
        line(stay,mastpt(y,hi+(1.13 if course==2 else 2.24)),p,.021,.026)
        line(rope,p,pivot+across*s*.39-Z*.12,.019,.42)
        for k in [.246,.507,.776]:
            q=pivot+across*s*arm*k
            line(stay,q,q-Z*(.07+.405*sin(k*pi)),.014)
    def p(u,v):
        t=2*u-1
        w=v*wide+(1-v)*foot
        edge=(1-t*t)
        lift=(1-v)**2*(.47+.037*span)*edge
        slack=.069*sin(pi*v)*sin(4*pi*u+v*.43)
        body=.243*span*(1-.352*t*t)*sin(pi*v)**.928
        depth=.61*(1-v)+body+slack+.033*sin(36*pi*u+v*.28)*sin(pi*v)
        # Narrow creases beneath lacings and diagonal corner folds
        depth+=.071*sin((1-abs(t))*28+v*6)*exp(-2.5*(1-abs(t)))*sin(pi*v)
        return pivot+across*(t*(w*.5-.14*sin(pi*v)))+wind*depth-Z*(span*(1-v)+.08-lift)
    material=rose if y<0 and course==0 else canvas
    material.grid(36,16,p)
    for v in [0,1]:
        tube(rope,[p(i/32,v) for i in range(33)],.027,5)
    for u in [0,1]:
        tube(rope,[p(u,i/14) for i in range(15)],.024,5)
    for i in range(15):
        q=p(.022+.956*i/14,1)
        line(stay,q-wind*.091-Z*.139,q-wind*.079+Z*.174,.018)
    if course<2:
        # reef points under the belly
        for i in range(13):
            u=.069+.862*i/12
            q=p(u,.161)-wind*.054
            line(stay,q,q-Z*(.169+.046*sin(i*6.8))+X*.052,.0135,.006,4)
    for u,s in [(0,-1),(1,1)]:
        q=p(u,0)
        globe(gold,q,.079,6)
        if course==0:
            anchor=V((s*(beam(y-2.39)+.04),y-2.39,2.61))
            line(stay,q,anchor,.027,.108)
            line(rope,q,q+V((0,-.05,-.27)),.021)
            line(rope,q-Z*.26,anchor+Z*.051,.016,.082)
            forward=V((s*(beam(y+2.5)-.108),y+2.5,2.56))
            line(rope,q,forward,.022,.144)
        else:
            line(stay,q,mastpt(y,lo)+across*s*(foot*.52)+wind*.285,.023)
        yardend=pivot+across*s*arm*.967
        base=(s*2.03,-7.1,2.91) if y<0 else (s*2.68,-1.52,2.67)
        if course==2:
            base=mastpt(-1.7,14.74) if y>0 else (s*2.09,-6.88,2.72)
        line(stay,yardend,base,.018,.23)
        if course!=2:
            globe(walnut,yardend,.089,6)
            line(rope,yardend,base,.012,.334,4)

for y,top,theta,plan in [
    (-1.7,19.64,.29,[(5,10.59,10.25,11.15),(10.55,14.97,8.06,9.42),(14.93,18.45,5.64,7.36)]),
    (4.5,17.65,.413,[(4.72,9.33,8.78,9.56),(9.29,13.35,6.93,8.19),(13.3,16.52,5.29,6.44)])]:
    crows=plan[0][1]+.94
    tube(cedar,[mastpt(y,h) for h in [1.86,2.29,4.13,crows-.3,crows+.3,top-4,top-3.8,top]],
         [.246,.229,.191,.166,.132,.12,.095,.077],14,True)
    pole(walnut,0,y,1.98,.379,.222,12,.302)
    for k,r,h in [(2.13,.32,.11),(2.31,.244,.072),(2.72,.24,.089),(3.62,.227,.074),(4.26,.212,.125),
                 (6.23,.20,.165),(8.41,.196,.112),(crows-.29,.205,.203),(crows+.41,.185,.153),
                 (top-3.66,.141,.144),(top-.84,.098,.1),(top-.14,.129,.178)]:
        pt=mastpt(y,k)
        rod(iron if k in [4.26,6.23,8.41] else gold,pt,pt+Z*h,r,10)
    globe(gold,mastpt(y,top+.077),.121)
    banner(y,top-.442,4.27 if y<0 else 3.87)
    # Fighting tops and trestle trees
    c=mastpt(y,crows)
    rod(walnut,c-Z*.31,c,.32,12,.765)
    rod(gold,c,c+Z*.065,.796,12)
    rod(walnut,c+Z*.065,c+Z*.122,.814,12)
    ring(gold,c+Z*.506,X*.80,Y*.80,.039,12)
    for i in range(12):
        q=c+V((.758*cos(i*pi/6),.758*sin(i*pi/6),0))
        line(cedar,q,q+Z*.50,.038)
    for s in [-1,1]:
        # Channels, standing rigging and lanyards
        box(walnut,(s*(beam(y-.475)+.022),y-.477,2.014),.382,2.92,.123)
        starts=[]; ends=[]
        for i in range(5):
            yy=y-1.72+i*.585
            p=V((s*(beam(y-.475)+.159),yy,2.021))
            d=c+V((.49*s,-.255+.121*i,-.105))
            starts.append(p+Z*.431); ends.append(d)
            line(iron,p,(s*beam(yy),yy,1.38),.034)
            for k in [0,.35]:
                rod(walnut,p+Z*(k+.09)-X*.063,p+Z*(k+.09)+X*.063,.099,8)
                rod(gold,p+Z*(k+.09)-X*.014,p+Z*(k+.09)+X*.014,.106,8)
            for t in [-1,1]:
                line(rope,p+Z*.12+Y*t*.054,p+Z*.432+Y*t*.054,.019)
            line(stay,starts[-1],d,.029)
        for i in range(1,24):
            a,b=starts[0].lerp(ends[0],i/25),starts[-1].lerp(ends[-1],i/25)
            line(stay,a,b,.0145,0,4)
        for i in range(3):
            q=c+V((.72*s,-.22+.22*i,.11))
            line(stay,q,mastpt(y,top-3.88)+Y*.071*(i-1),.022)
        for i in range(1,12):
            u=i/13
            q=(c+V((.72*s,0,.11))).lerp(mastpt(y,top-3.88),u)
            line(stay,q-Y*(.22-.143*u),q+Y*(.22-.143*u),.012,0,4)
        for i in range(2):
            yy=y-3.82+1.19*i
            line(stay,(s*beam(yy),yy,2.6),mastpt(y,top-.89-3.53*i),.026,.151)
    for j,params in enumerate(plan):square(y,*params,theta-.033*j,j)

# Bowsprit
root,tip=V((0,7.53,2.55)),V((0,13.78,4.61))
rod(cedar,root,tip,.181,11,.082)
for i in [0,.22,.285,.49,.66,.79,.884,.966]:
    rod(gold if i>.48 else iron,root.lerp(tip,i),root.lerp(tip,i+.018),.20-.096*i,9)
for n in [1,.738,.589]:
    line(stay,root.lerp(tip,n),(0,9.11,1.23),.031,.077)
for s in [-1,1]:line(stay,(s*1.85,7,2.36),tip,.025,.14)
for i,(a,b,c) in enumerate([(14.63,1.,.27),(11.85,.693,.159),(10.39,.491,.142)]):
    start=mastpt(4.5,a)
    base=root.lerp(tip,b)
    line(stay,start,base,.029)
    if i==2:break
    tack=base.lerp(start,.051)
    peak=base.lerp(start,.937)
    clew=V((-.263 if not i else -.19,6.48 if not i else 5.11,5.39 if not i else 4.14))
    if i==0:clew.y=9.03
    def jib(u,v):
        q=clew.lerp(tack,u).lerp(peak,v)
        q.x-=(.61+.29*i)*sin(pi*u)*(1-v)**.55+.089*sin(pi*v)*sin(u*pi)
        q.z+=.22*sin(pi*u)*(1-v)
        q.y+=.25*sin(pi*v)*(1-u)
        return q
    canvas.grid(14,14,lambda u,v:jib(u,v*.988),lambda u,v:(u,v))
    for k in [0.,1.]:
        tube(rope,[jib(k,j/14) for j in range(15)],.022,5)
    tube(gold,[jib(j/14,0.) for j in range(15)],.028,6)
    line(rope,clew,(-1.36,5.64,2.66),.022,.14)
for h,g in [(18.23,15.1),(14.41,10.35),(11.46,5.11)]:
    line(stay,mastpt(-1.7,h),mastpt(4.5,g),.034,.104)

# A gilded albatross under the bowsprit. Each primary feather tapers individually.
bird=V((0,10.48,3.22))
tube(gold,[bird+Y*u+Z*z for u,z in [(-.69,.14),(-.32,.035),(0,.04),(.29,.13),(.43,.23),(.54,.251)]],
     [.045,.133,.194,.099,.129,.094],10,True)
rod(lightgold,bird+Y*.513+Z*.243,bird+Y*.82+Z*.192,.081,8,.013)
for s in (-1,1):
    globe(navy,bird+X*.111*s+Y*.463+Z*.28,.028)
    for i in range(9):
        u=i/8
        a=bird+V((.029*s,-.176+.30*u,.1))
        b=bird+V(((.39+.44*u)*s,-.52+.51*u,.18+.20*u))
        c=bird+V(((.289+.95*u)*s,-1.27+.68*u,.31+.42*u))
        tube(gold if i%3 else lightgold,[a,b,c],[.078,.116,.011],7,True)
    tube(gold,[bird+Y*.112,bird+V((s*.81,.011,.395)),bird+V((1.272*s,-.611,.762))],
         [.116,.106,.012],8,True)
# Flush compass marquetry aft. Inlaid motif echoes the mainsail.
center=V((0,-7.32,2.007))
pole(navy,0,-7.32,2.001,.947,.012,56)
for radius in [.82,.88,.945]:
    ring(gold,center+Z*.007,X*radius,Y*radius,.012,48,5)
for i in range(32):
    d=V((sin(i*pi/16),cos(i*pi/16),0))
    line(gold,center+d*.868+Z*.011,center+d*(.748 if i%4==0 else .795)+Z*.011,.011)
for n,span in [(8,.638),(4,.82)]:
    for i in range(n):
        d=V((sin(i*tau/n),cos(i*tau/n),0))
        o=center+Z*(.013 if n==4 else .010)
        for mat,t in [(bone,1),(gold,-1)]:
            pts=[o,o+d*span,o+d.cross(Z)*(.168 if n==4 else .102)*t]
            mat.face([mat.vert(p,(p.x,p.y)) for p in pts])
pole(gold,0,-7.32,2.022,.148,.004,20)
pole(navy,0,-7.32,2.026,.107,.003,20)
pole(lightgold,0,-7.32,2.029,.076,.003,20)
# Tied-off coils, weathered cargo casks and spare lines outboard of the walking lane
for s in (-1,1):
    for i in range(2):
        p=V((s*2.241,-4.25+.534*i,2.013))
        tube(oak,[p+Z*z for z in (0,.057,.183,.342,.48,.536)],
             [.19,.202,.234,.232,.198,.191],13,True,flat=True)
        for k,r in [(.049,.212),(.194,.241),(.399,.228),(.497,.207)]:
            rod(iron,p+Z*k,p+Z*(k+.032),r,13)
        rod(cedar,p+Z*.537,p+Z*.544,.169,13)
        rod(walnut,p+Z*.544,p+Z*.562,.044,9)
    for y in [2.2,-.25,-2.58]:
        x=s*(beam(y)-.217)
        p=V((x,y,2.407))
        rod(cedar,p+X*s*.127,p-X*s*.072,.037,8)
        tube(rope,[p+V((-s*(.05+.006*k),.118*cos(tau*k/15),.152*sin(tau*k/15)-.123))
                   for k in range(36)],.024,6)

for layer in layers:layer.build()
def counts():
    return {o.name:sum(len(p.vertices)-2 for p in o.data.polygons) for o in scene.objects if o.type=='MESH'}
triangles=counts()
print('Ship:',triangles,'total:',sum(triangles.values()))
bpy.context.view_layer.update()
if '--source-only' not in sys.argv:
    bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_yup=True,
                             export_image_format='JPEG',export_jpeg_quality=91,
                             export_cameras=False,export_lights=False,export_materials='EXPORT',
                             export_texcoords=True,export_normals=True,export_tangents=False)
data=glb.read_bytes()
doc=json.loads(data[20:20+int.from_bytes(data[12:16],'little')])
faces=[p for m in doc['meshes'] for p in m['primitives']]
stats={'blender':bpy.app.version_string,'draws':len(faces),'triangles':sum(doc['accessors'][p['indices']]['count']//3 for p in faces),'materials':len(doc['materials']),'bytes':len(data)}
print('AURORA STATS',stats)
assert all(m.get('doubleSided') for m in doc['materials'] if m['name'].startswith('Canvas'))
assert stats['triangles']==sum(triangles.values()) and stats['draws']<60 and stats['triangles']<140000
def preview_setup():
    """A separate studio rig for the editable .blend only."""
    studio=bpy.data.collections.new('Studio lighting and camera')
    scene.collection.children.link(studio)
    cam=bpy.data.objects.new('Aft quarter',bpy.data.cameras.new('Portrait 45 mm'))
    studio.objects.link(cam)
    scene.camera=cam
    focus=V((0,0,8.66))
    cam.location=(23,-34,15.6)
    cam.rotation_euler=(focus-V(cam.location)).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=45
    cam.hide_set(True)
    scene.world=bpy.data.worlds.new('Cool ambient')
    scene.world.color=(.28,.42,.55)
    for title,angle,energy,color in [('Sun',(.52,.57,.1),4.6,(1,.89,.68)),('Skylight',(-.67,-.75,.1),1.4,(.54,.71,1.))]:
        lamp=bpy.data.objects.new(title,bpy.data.lights.new(title,'SUN'))
        lamp.data.energy=energy
        lamp.data.color=color
        lamp.rotation_euler=angle
        lamp.data.angle=.24
        studio.objects.link(lamp)
        lamp.hide_set(True)
    scene.render.engine='CYCLES'
    scene.cycles.samples=24
    scene.cycles.max_bounces=4
    scene.cycles.use_denoising=True
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.render.resolution_x=1600
    scene.render.resolution_y=1320
    scene.render.resolution_percentage=100
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type!='VIEW_3D':continue
            space=area.spaces.active
            space.region_3d.view_distance=29
            space.region_3d.view_location=focus
            space.region_3d.view_rotation=cam.rotation_euler.to_quaternion()
            space.overlay.show_overlays=False
            space.shading.type='MATERIAL'
    bpy.context.view_layer.update()
preview_setup()
bpy.ops.wm.save_as_mainfile(filepath=str(art/'ship.blend'),compress=True)
if '--source-only' in sys.argv:
    scene.render.resolution_percentage=48
    scene.cycles.samples=3
    scene.render.filepath=str(qa/'source.png')
    bpy.ops.render.render(write_still=True)
if '--qa' in sys.argv:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb))
    scene=bpy.context.scene
    objs=[o for o in scene.objects if o.type=='MESH']
    stats['import_triangles']=sum(counts().values())
    stats['zero_area']=sum(p.area<=1e-10 for o in objs for p in o.data.polygons)
    bounds=np.array([o.matrix_world@V(v) for o in objs for v in o.bound_box])
    stats['bounds']=[bounds.min(0).tolist(),bounds.max(0).tolist()]
    (qa/'validation.json').write_text(json.dumps(stats,indent=2))
    print('AURORA IMPORT',stats)
    scene.render.engine='CYCLES'
    scene.cycles.samples=3
    scene.cycles.use_denoising=True
    scene.cycles.max_bounces=2
    scene.render.threads_mode='FIXED';scene.render.threads=6
    scene.render.resolution_x=1024;scene.render.resolution_y=812;scene.render.resolution_percentage=100
    scene.world=bpy.data.worlds.new('North Sea')
    scene.world.color=(.34,.54,.69)
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    bpy.ops.object.light_add(type='SUN',location=(9,-8,15))
    light=bpy.context.object
    light.data.energy=4.6;light.data.angle=.16
    light.data.color=(1,.89,.68)
    light.rotation_euler=(.52,.57,.1)
    bpy.ops.object.camera_add()
    cam=scene.camera=bpy.context.object
    def shot(label,pos,look,lens):
        cam.location=pos
        cam.rotation_euler=(V(look)-V(pos)).to_track_quat('-Z','Y').to_euler()
        cam.data.lens=lens
        scene.render.filepath=str(qa/(label+'.png'))
        bpy.ops.render.render(write_still=True)
    shot('quarter',(23,-34,14.7),(0,.0,8.73),49)
    shot('astern',(.5,-31,10),(0,-.5,8.72),37.5)
    shot('deck',(-.55,-6.61,3.61),(0,3.3,2.23),18)
    shot('gallery',(5.5,-15.5,3.5),(0,-8.6,1.67),37)
    shot('broadside',(36,11,9),(0,1,8.7),43)

