import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
export const WORKER_URL='https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/legacy/build/pdf.worker.min.mjs';
export const WORKER_SHA256='b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function ensurePdfWorker(){
  const destination=resolve(import.meta.dirname,'../vendor/pdf/pdf.worker.mjs');
  let bytes;try{bytes=await readFile(destination);}catch(error){if(error.code!=='ENOENT')throw error;}
  if(bytes){if(digest(bytes)!==WORKER_SHA256)throw new Error('PDF worker integrity check failed; refusing to build');return;}
  console.log('Downloading pinned PDF.js 6.5.438 worker and checking SHA-256');
  const response=await fetch(WORKER_URL,{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw new Error('PDF worker download failed: '+response.status);
  bytes=new Uint8Array(await response.arrayBuffer());
  if(digest(bytes)!==WORKER_SHA256)throw new Error('Downloaded PDF worker integrity check failed; refusing to build');
  await mkdir(resolve(destination,'..'),{recursive:true});await writeFile(destination,bytes);
}
