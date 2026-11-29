import {heuristicExtract,extractNumbers,units,fixed} from './core.js';
const $=id=>document.getElementById(id);
let running=false,cancelled=false,worker=null,pdfTask=null,workerPromise=null;
const check=()=>{if(cancelled)throw new Error('用户已取消识别');};
function log(s){const el=$('ocrLog');el.textContent+=`[${new Date().toLocaleTimeString()}] ${s}\n`;el.scrollTop=el.scrollHeight;}
async function getWorker(){
  check();
  if(!workerPromise)workerPromise=(async()=>{
    if(!globalThis.Tesseract){await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='./vendor/ocr/tesseract.min.js';s.onload=resolve;s.onerror=()=>{s.remove();reject(new Error('OCR 引擎加载失败，请检查网络后重试'));};document.head.append(s);});}
    let created;
    try{created=await Tesseract.createWorker('chi_sim+eng',1,{workerPath:new URL('./vendor/ocr/worker.min.js',import.meta.url).href,corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@7.0.0',langPath:'https://tessdata.projectnaptha.com/4.0.0',logger:m=>{if(!cancelled&&m.status==='recognizing text')$('ocrProgress').value=m.progress;}});}catch(error){throw new Error('OCR 引擎或语言包加载失败，请检查网络后重试：'+(error?.message||String(error)));}
    if(cancelled){await created.terminate();throw new Error('用户已取消识别');}worker=created;return created;
  })();
  return workerPromise;
}
async function recognize(image){check();const w=await getWorker();check();const result=await w.recognize(image);check();return result.data;}
export async function cancelOCR(){cancelled=true;log('正在取消；已完成的结果可继续核对。');if(worker){await worker.terminate();worker=null;}if(pdfTask){await pdfTask.destroy();pdfTask=null;}}
function addResult(filename,text,confidence,fill){
  const result=document.createElement('article');result.className='ocr-result';
  const heading=document.createElement('h3');heading.textContent=filename;
  const info=document.createElement('p');info.className='small';info.textContent=confidence==null?'PDF 文本提取。请人工核对，尤其是同一文件中的多笔交易。':`OCR 置信度 ${Number(confidence).toFixed(0)}%；${confidence<80?'识别置信度较低，请仔细核对。':'请逐项核对。'}`;
  const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='查看提取原文';const pre=document.createElement('pre');pre.textContent=text;details.append(summary,pre);
  const nums=document.createElement('p');nums.className='small';nums.textContent='数字候选：'+extractNumbers(text).slice(0,80).join('，');
  const candidates=$('targetFields').value==='auto'?heuristicExtract(text):{};
  const fields=document.createElement('div');fields.className='fields';const inputs={};
  for(const [name,id,label]of [['buy','buyPrice','买入价格'],['sell','sellPrice','卖出价格'],['shares','shares','股数']]){
    const field=document.createElement('div');field.className='field';const l=document.createElement('label');const input=document.createElement('input');input.id='ocr-'+crypto.randomUUID();l.htmlFor=input.id;l.textContent=label;input.type='number';input.step='0.00001';input.min=name==='sell'?'0':'0.00001';input.value=candidates[name]||'';field.append(l,input);fields.append(field);inputs[id]=input;
  }
  const confirmLabel=document.createElement('label');confirmLabel.className='confirm';const checkbox=document.createElement('input');checkbox.type='checkbox';confirmLabel.append(checkbox,document.createTextNode('我已对照原文核对三项数值；这是一笔交易的数据。'));
  const actions=document.createElement('div');actions.className='actions';const apply=document.createElement('button');apply.className='primary';apply.textContent='确认并填入计算器';apply.disabled=true;checkbox.addEventListener('change',()=>apply.disabled=!checkbox.checked);Object.values(inputs).forEach(i=>i.addEventListener('input',()=>{checkbox.checked=false;apply.disabled=true;}));const error=document.createElement('p');error.className='form-error';error.setAttribute('role','alert');
  apply.addEventListener('click',()=>{try{const values=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,fixed(units(i.value,k,{zero:k==='sellPrice'}))]));fill(values);error.textContent='';}catch(e){error.textContent=e.message;}});
  const copy=document.createElement('button');copy.className='secondary';copy.textContent='复制原文';copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(text);copy.textContent='已复制';}catch{error.textContent='复制失败，可展开原文手动选择复制。';}});actions.append(apply,copy);result.append(heading,info,details,nums,fields,confirmLabel,error,actions);$('ocrResults').append(result);
}
export async function startOCR({fill,notice}){
  if(running)return;
  const files=Array.from($('fileInput').files||[]);
  if(!files.length)throw new Error('请选择图片或 PDF');
  if(files.length>10||files.some(f=>f.size>15*1024*1024)||files.reduce((n,f)=>n+f.size,0)>50*1024*1024)throw new Error('请遵守文件数量和大小限制');
  if(files.some(f=>!(/\.(pdf|png|jpe?g|webp|gif|bmp)$/i.test(f.name))))throw new Error('仅支持 PDF、PNG、JPG、WEBP、GIF、BMP');
  running=true;cancelled=false;workerPromise=null;$('startOCRBtn').disabled=true;$('cancelOCRBtn').disabled=false;$('ocrResults').replaceChildren();$('ocrLog').textContent='';$('ocrProgress').value=0;
  try{
    for(const f of files){check();log(`处理 ${f.name}`);
      try{
        if(/\.pdf$/i.test(f.name)){
          const pdfjs=await import('./vendor/pdf/pdf.mjs');check();pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf/pdf.worker.mjs',import.meta.url).href;
          pdfTask=pdfjs.getDocument({data:new Uint8Array(await f.arrayBuffer()),isEvalSupported:false,stopAtErrors:true,disableFontFace:true,useSystemFonts:true,maxImageSize:20000000,enableXfa:false,cMapUrl:'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/cmaps/',cMapPacked:true,standardFontDataUrl:'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/standard_fonts/',wasmUrl:'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/wasm/'});
          try{
            const pdf=await pdfTask.promise;check();if(pdf.numPages>30)throw new Error('PDF 超过 30 页，请拆分后重试');
            for(let p=1;p<=pdf.numPages;p++){check();const page=await pdf.getPage(p);const content=await page.getTextContent();let text=content.items.map(i=>i.str+(i.hasEOL?'\n':' ')).join('');let confidence=null;
              if(text.trim().length<10){log(`第 ${p} 页为扫描页，开始 OCR`);const v=page.getViewport({scale:1.5});if(v.width*v.height>10000000||v.width>10000||v.height>10000)throw new Error('页面像素过大，请降低分辨率');const canvas=document.createElement('canvas');canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);try{await page.render({canvasContext:canvas.getContext('2d'),viewport:v}).promise;const data=await recognize(canvas);text=data.text;confidence=data.confidence;}finally{canvas.width=canvas.height=0;}}
              check();addResult(`${f.name} · 第 ${p} 页`,text,confidence,fill);page.cleanup();$('ocrProgress').value=p/pdf.numPages;
            }
          }finally{if(pdfTask){await pdfTask.destroy();pdfTask=null;}}
        }else{
          const bitmap=await createImageBitmap(f);try{if(bitmap.width*bitmap.height>20000000)throw new Error('图片超过 2000 万像素，请缩小后再试');}finally{bitmap.close();}
          const data=await recognize(f);addResult(f.name,data.text,data.confidence,fill);
        }
        log(`${f.name} 处理完成`);
      }catch(err){if(cancelled)throw err;log(`${f.name} 失败：${err?.message||String(err)}`);}
    }
    log('本批处理结束，请核对每条识别结果。');$('ocrProgress').value=1;
  }catch(err){notice(cancelled?'识别已取消。':err.message,!cancelled);}
  finally{if(worker){await worker.terminate();worker=null;}workerPromise=null;running=false;$('startOCRBtn').disabled=false;$('cancelOCRBtn').disabled=true;}
}
