// Local distribution server. Only files from the bundled production build are served.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const {spawn}=require('node:child_process')
const root=path.join(__dirname,'dist'),port=43817,host='127.0.0.1',url='http://'+host+':'+port+'/'
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff':'font/woff','.woff2':'font/woff2','.glb':'model/gltf-binary','.webp':'image/webp','.txt':'text/plain; charset=utf-8'}
const files=new Map()
function collect(folder,base=''){
 for(const e of fs.readdirSync(folder,{withFileTypes:true})){
  const full=path.join(folder,e.name),uri=base+'/'+e.name
  if(e.isDirectory())collect(full,uri)
  else if(e.isFile())files.set(uri,full)
 }
}
collect(root)
files.set('/',files.get('/index.html'))
function open(){
 console.log('OCEAN EXPLORER  '+url)
 if(process.argv.includes('--open')&&process.platform==='win32'){
   spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{detached:true,stdio:'ignore',windowsHide:true}).unref()
 }
}
const srv=http.createServer((req,res)=>{
 const file=files.get(req.url.split('?')[0])
 if(!file){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Content-Length':fs.statSync(file).size})
 if(req.method==='HEAD')res.end()
 else fs.createReadStream(file).pipe(res)
})
srv.on('error',e=>{
 if(e.code!=='EADDRINUSE')throw e
 http.get(url,r=>{let body='';r.on('data',c=>body+=c);r.on('end',()=>{if(body.includes('Ocean Explorer'))open();else console.error('Local port 43817 is busy.')})})
})
srv.listen(port,host,open)
