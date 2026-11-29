// Refresh only after checking upstream security advisories. Versions are pinned.
import {mkdir,writeFile,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const files={
 'pdf/pdf.mjs':'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/legacy/build/pdf.min.mjs',
 'pdf/pdf.worker.mjs':'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/legacy/build/pdf.worker.min.mjs',
 'pdf/LICENSE':'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/LICENSE',
 'ocr/tesseract.min.js':'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js',
 'ocr/worker.min.js':'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/worker.min.js',
 'ocr/LICENSE':'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/LICENSE.md'};
for(const [name,url]of Object.entries(files)){const response=await fetch(url);if(!response.ok)throw new Error(`${response.status} ${url}`);const destination=resolve(root,'vendor',name);await mkdir(resolve(destination,'..'),{recursive:true});await writeFile(destination,new Uint8Array(await response.arrayBuffer()));console.log(name);}
