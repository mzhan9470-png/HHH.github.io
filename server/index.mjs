import http from 'node:http';
import {createReadStream,realpathSync} from 'node:fs';
import {realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.txt':'text/plain; charset=utf-8'};
const within=(root,file)=>file.startsWith(root+path.sep);

// The server owns only its public directory and health endpoint. Browser records
// remain local; account and synchronization APIs can be added here separately.
export function createApp({publicDir,version='2.0.0'}={}) {
  const root=path.resolve(publicDir||path.resolve(import.meta.dirname,'../dist'));
  const server=http.createServer(async(req,res)=>{
    const send=(status,body,type='text/plain; charset=utf-8')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:body);};
    if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');send(405,'Method not allowed');return;}
    try {
      if(!req.url||req.url.length>4096){send(400,'Invalid URL');return;}
      const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      if(pathname==='/api/health'){send(200,JSON.stringify({status:'ok',service:'stock-calculator',version,syncEnabled:false}),'application/json; charset=utf-8');return;}
      if(pathname.startsWith('/api/')){send(404,'API not available');return;}
      if(pathname.includes('\0')||pathname.includes('\\')){send(400,'Invalid path');return;}
      if(pathname.split('/').some(part=>part.startsWith('.'))){send(404,'Not found');return;}
      const file=path.resolve(root,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
      if(!within(root,file)){send(404,'Not found');return;}
      const [actualRoot,actualFile]=await Promise.all([realpath(root),realpath(file)]);
      if(!within(actualRoot,actualFile)){send(404,'Not found');return;}
      const info=await stat(actualFile);if(!info.isFile()){send(404,'Not found');return;}
      res.writeHead(200,{'Content-Type':types[path.extname(file).toLowerCase()]||'application/octet-stream','Content-Length':info.size,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
      if(req.method==='HEAD'){res.end();return;}
      const stream=createReadStream(actualFile);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
    }catch(error){send(error instanceof URIError?400:404,'Not found');}
  });
  server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;
  return server;
}

function isEntryPoint(){try{return process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href;}catch{return false;}}
if(isEntryPoint()){
  const host=process.env.STOCK_HOST||'127.0.0.1',port=Number(process.env.STOCK_PORT||8796);
  if(host!=='127.0.0.1'||!Number.isInteger(port)||port<1024||port>65535)throw new Error('Stock server must use a valid unprivileged loopback port');
  const server=createApp({publicDir:process.env.STOCK_PUBLIC_DIR,version:process.env.STOCK_VERSION||'2.0.0'});
  server.listen(port,host,()=>console.log(`stock-calculator listening on ${host}:${port}`));
  for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{server.close(()=>process.exit(0));setTimeout(()=>process.exit(1),10000).unref();});
}
