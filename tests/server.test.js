import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';import path from 'node:path';import {once} from 'node:events';
import {createApp} from '../server/index.mjs';
import {readFile} from 'node:fs/promises';import {spawn} from 'node:child_process';
test('independent server serves modules, reports health and blocks writes and path escapes',async()=>{
  const temporary=await mkdtemp(path.join(tmpdir(),'stock-server-')),publicDir=path.join(temporary,'public');await mkdir(publicDir);
  await writeFile(path.join(publicDir,'index.html'),'<h1>Calculator</h1>');await writeFile(path.join(publicDir,'pdf.mjs'),'export const ok=true;');await writeFile(path.join(temporary,'private.txt'),'outside public directory');
  if(process.platform!=='win32')await symlink(path.join(temporary,'private.txt'),path.join(publicDir,'escape.txt'));
  const server=createApp({publicDir,version:'test'});server.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
  try{
    const home=await fetch(base+'/');assert.equal(home.status,200);assert.match(await home.text(),/Calculator/);
    const module=await fetch(base+'/pdf.mjs');assert.equal(module.status,200);assert.match(module.headers.get('content-type'),/javascript/);await module.text();
    const health=await(await fetch(base+'/api/health')).json();assert.equal(health.service,'stock-calculator');assert.equal(health.syncEnabled,false);
    for(const route of ['/%2e%2e%2fprivate.txt','/.env','/api/records','/missing']){const r=await fetch(base+route);assert.equal(r.status,404);await r.text();}
    if(process.platform!=='win32'){const r=await fetch(base+'/escape.txt');assert.equal(r.status,404);await r.text();}
    const write=await fetch(base+'/',{method:'POST',body:'no writes'});assert.equal(write.status,405);await write.text();
    const head=await fetch(base+'/pdf.mjs',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));const expected=path.resolve(tmpdir())+path.sep;if(!temporary.startsWith(expected))throw new Error('Invalid temporary path');await rm(temporary,{recursive:true,force:true});}
});
test('service starts through the current release directory link',async()=>{
  const temporary=await mkdtemp(path.join(tmpdir(),'stock-entry-')),release=path.join(temporary,'release'),link=path.join(temporary,'current');
  await mkdir(path.join(release,'server'),{recursive:true});await mkdir(path.join(release,'public'));
  await writeFile(path.join(release,'server','index.mjs'),await readFile(new URL('../server/index.mjs',import.meta.url)));
  await writeFile(path.join(release,'public','index.html'),'calculator');await symlink(release,link,process.platform==='win32'?'junction':'dir');
  const reserved=createApp({publicDir:path.join(release,'public')});reserved.listen(0,'127.0.0.1');await once(reserved,'listening');const port=reserved.address().port;await new Promise(resolve=>reserved.close(resolve));
  const child=spawn(process.execPath,[path.join(link,'server','index.mjs')],{env:{...process.env,STOCK_HOST:'127.0.0.1',STOCK_PORT:String(port),STOCK_PUBLIC_DIR:path.join(link,'public'),STOCK_VERSION:'release-link-test'},stdio:['ignore','pipe','pipe']});
  try{
    await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Service did not start')),5000);child.stdout.on('data',data=>{if(data.toString().includes('listening')){clearTimeout(timer);resolve();}});child.once('error',error=>{clearTimeout(timer);reject(error);});child.once('exit',code=>{clearTimeout(timer);reject(new Error('Service exited before listening: '+code));});});
    const response=await fetch('http://127.0.0.1:'+port+'/api/health');assert.equal((await response.json()).version,'release-link-test');
  }finally{if(child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await once(child,'exit');}const expected=path.resolve(tmpdir())+path.sep;if(!temporary.startsWith(expected))throw new Error('Invalid temporary path');await rm(temporary,{recursive:true,force:true});}
});
