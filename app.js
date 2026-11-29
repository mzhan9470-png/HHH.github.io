import {calculate,units,fixed,mergeRecords,validateRecord,calculateLots,validateFeeConfig} from './core.js';
import {fetchRate,validCache,validRate} from './rates.js';
import {RECORDS_KEY,CACHE_KEY,MANUAL_KEY,SETTINGS_KEY,BATCH_KEY,readJSON,writeJSON,backupRecords} from './storage.js';
const $=id=>document.getElementById(id);
export function notice(message,error=false){$('notice').textContent=message;$('notice').classList.toggle('error',error);$('notice').hidden=false;}
function bind(id,event,action){$(id).addEventListener(event,async e=>{try{await action(e);}catch(err){notice(err.message,true);}});}
export function activateTab(id){document.querySelectorAll('main>section').forEach(p=>p.hidden=p.id!==id);document.querySelectorAll('nav button').forEach(b=>{if(b.dataset.page===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});if(id==='pageRecords')renderRecords();}
document.querySelectorAll('nav button').forEach(b=>b.addEventListener('click',()=>{try{activateTab(b.dataset.page);}catch(e){notice(e.message,true);}}));
let settings={cacheDays:1,merge:'ask',rateMode:'auto'};
try{const s=readJSON(SETTINGS_KEY,{});if(Number.isInteger(s.cacheDays)&&s.cacheDays>=0&&s.cacheDays<=30)settings.cacheDays=s.cacheDays;if(['ask','append','skipduplicates'].includes(s.merge))settings.merge=s.merge;if(s.rateMode==='manual')settings.rateMode='manual';}catch(e){notice(e.message,true);}
$('rateCacheDays').value=settings.cacheDays;$('mergeOnImport').value=settings.merge;$('rateMode').value=settings.rateMode;
try{const saved=readJSON(SETTINGS_KEY,{});if(saved.feeConfig)settings.feeConfig=validateFeeConfig(saved.feeConfig);}catch(e){notice(e.message,true);}
// Users describe their broker's fees; no hard-coded broker schedule is offered.
$('autoFeeRule').replaceChildren(new Option('手动填写本笔手续费','none'),new Option('使用我的自定义收费规则','custom'));
const feePanel=document.createElement('div');feePanel.className='fee-settings';
const feeTitle=document.createElement('h2');feeTitle.textContent='我的券商手续费规则';
const feeDescription=document.createElement('p');feeDescription.textContent='每侧费用 = 固定费用 + 每股费用 × 股数 + 成交金额 × 费率；然后应用最低 / 最高收费。按订单整体计算并保留 5 位小数，最终请以券商账单为准。';
const feeName=document.createElement('input');feeName.id='feeName';feeName.maxLength=40;feeName.value=settings.feeConfig?.name??'';const feeNameLabel=document.createElement('label');feeNameLabel.htmlFor='feeName';feeNameLabel.textContent='券商 / 规则名称（选填）';const nameField=document.createElement('div');nameField.className='field';nameField.append(feeNameLabel,feeName);
feePanel.append(feeTitle,feeDescription,nameField);
for(const [side,title]of [['buy','买入收费'],['sell','卖出收费']]){const heading=document.createElement('h3');heading.textContent=title;const fields=document.createElement('div');fields.className='fee-fields';for(const [key,label]of [['fixed','固定费用 (USD)'],['perShare','每股费用 (USD)'],['percent','费率 (%)'],['min','最低收费 (USD)'],['max','最高收费 (USD，可空)']]){const field=document.createElement('div');field.className='field';const l=document.createElement('label'),i=document.createElement('input');i.id=`fee_${side}_${key}`;i.type='number';i.min='0';i.step='0.00001';i.value=settings.feeConfig?.[side]?.[key]??(key==='max'?'':'0');l.htmlFor=i.id;l.textContent=label;field.append(l,i);fields.append(field);}feePanel.append(heading,fields);}
const saveFee=document.createElement('button');saveFee.id='saveFeeConfig';saveFee.className='primary';saveFee.textContent='保存收费规则';feePanel.append(saveFee);$('saveSettings').after(feePanel);
bind('saveFeeConfig','click',()=>{const cfg={name:feeName.value.trim()};for(const side of ['buy','sell'])cfg[side]=Object.fromEntries(['fixed','perShare','percent','min','max'].map(key=>[key,$(`fee_${side}_${key}`).value]));validateFeeConfig(cfg);settings.feeConfig=cfg;writeJSON(SETTINGS_KEY,settings);preview();notice('自定义收费规则已保存；在计算器中选择后生效。');});
const editFee=document.createElement('button');editFee.type='button';editFee.className='secondary';editFee.textContent='设置我的收费规则';editFee.addEventListener('click',()=>{activateTab('pageSettings');feePanel.scrollIntoView({block:'start'});});$('feeHelp').after(editFee);
for(const [id,label]of [['effectiveBuyFee','本笔买入手续费'],['effectiveSellFee','本笔卖出手续费']]){const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.id=id;dd.textContent='--';div.append(dt,dd);document.querySelector('.results dl').append(div);}
let autoRate=null,activeRate=null,rateRequest=0;
function validManual(){const raw=localStorage.getItem(MANUAL_KEY);if(raw==null)return null;try{return fixed(units(raw,'汇率',{zero:false}));}catch{return null;}}
function updateRate(){
  const manual=$('rateMode').value==='manual';$('manualRateContainer').hidden=!manual;
  activeRate=manual?validManual():autoRate?.value??null;
  $('rateDisplay').textContent=activeRate??'--';
  $('rateInfo').textContent=manual?(activeRate?'手动汇率已应用':'请输入汇率并点击应用'):(autoRate?.info??'汇率不可用；仍可计算美元收益，请手动填写汇率以折算人民币。');
  preview();
}
async function loadRate(force=false){
  const seq=++rateRequest;$('refreshRateBtn').disabled=true;
  try{
    let cache;try{cache=readJSON(CACHE_KEY,null);}catch(e){notice(e.message,true);}
    if(!force&&validCache(cache)&&Date.now()-Date.parse(cache.time)<=settings.cacheDays*86400000){autoRate={value:Number(cache.rate).toFixed(5),info:`缓存 · 数据时间 ${new Date(cache.time).toLocaleString()}`};return;}
    autoRate=null;updateRate();
    const data=await fetchRate();if(seq!==rateRequest)return;
    autoRate={value:data.rate.toFixed(5),info:`自动 · 数据时间 ${new Date(data.time).toLocaleString()}`};
    try{writeJSON(CACHE_KEY,data);}catch(e){notice(e.message,true);}
  }catch(err){if(seq===rateRequest){autoRate=null;notice(`自动汇率获取失败：${err.message}。未使用默认值或过期缓存；美元计算仍可使用。`,true);}}
  finally{if(seq===rateRequest){$('refreshRateBtn').disabled=false;updateRate();}}
}
bind('rateMode','change',()=>{settings.rateMode=$('rateMode').value;writeJSON(SETTINGS_KEY,settings);updateRate();if(settings.rateMode==='auto')return loadRate();});
bind('applyManualRate','click',()=>{const rate=fixed(units($('manualRateInput').value,'手动汇率',{zero:false}));localStorage.setItem(MANUAL_KEY,rate);updateRate();notice('手动汇率已应用。');});
bind('refreshRateBtn','click',()=>{if($('rateMode').value==='manual'){notice('当前为手动模式，请切换到自动模式后刷新。');return;}return loadRate(true);});
bind('saveSettings','click',()=>{const n=Number($('rateCacheDays').value);if($('rateCacheDays').value.trim()===''||!Number.isInteger(n)||n<0||n>30)throw new Error('缓存天数须为 0 至 30 的整数');settings={...settings,cacheDays:n,merge:$('mergeOnImport').value};writeJSON(SETTINGS_KEY,settings);notice('设置已保存。');if($('rateMode').value==='auto')return loadRate();});
function input(){return {...Object.fromEntries(['buyPrice','sellPrice','shares','buyFee','sellFee'].map(k=>[k,$(k).value])),rule:$('autoFeeRule').value,feeConfig:settings.feeConfig};}
function resetResults(){for(const id of ['profitUSD','profitCNY','returnPct','totalCost','totalFees','breakEvenPrice','effectiveBuyFee','effectiveSellFee'])$(id).textContent='--';$('profitUSD').className='';}
function display(res){
  $('profitUSD').textContent=res.profitUSD;$('profitUSD').className=Number(res.profitUSD)>=0?'positive':'negative';$('profitCNY').textContent=res.profitCNY??'汇率不可用';
  $('returnPct').textContent=res.returnPct.toFixed(2)+'%';$('totalCost').textContent=res.totalCost+' USD';$('totalFees').textContent=fixed(units(res.buyFee)+units(res.sellFee))+' USD';$('breakEvenPrice').textContent=res.breakEven;
  $('effectiveBuyFee').textContent=res.buyFee+' USD';$('effectiveSellFee').textContent=res.sellFee+' USD';
  if($('autoFeeRule').value==='custom'){$('buyFee').value=res.buyFee;$('sellFee').value=res.sellFee;}
}
export function preview(){try{const res=calculate(input(),activeRate);display(res);$('calcError').textContent='';return res;}catch{resetResults();return null;}}
function runCalculation(){try{const res=calculate(input(),activeRate);display(res);$('calcError').textContent='';return res;}catch(e){resetResults();$('calcError').textContent=e.message;return null;}}
bind('calculatorForm','submit',e=>{e.preventDefault();runCalculation();});
['buyPrice','sellPrice','shares','buyFee','sellFee'].forEach(id=>bind(id,'input',preview));
let manualFees=null;
bind('autoFeeRule','change',()=>{const custom=$('autoFeeRule').value==='custom';if(custom&&!$('buyFee').disabled)manualFees={buyFee:$('buyFee').value,sellFee:$('sellFee').value};if(!custom&&manualFees){for(const id of ['buyFee','sellFee'])$(id).value=manualFees[id];manualFees=null;}for(const id of ['buyFee','sellFee'])$(id).disabled=custom;$('feeHelp').textContent=custom?'使用设置中保存的自定义规则；买卖两侧分别计算，明细见结果。':'留空手续费按 0 计算；请以券商实际收费为准。';preview();});
function records(){const rows=readJSON(RECORDS_KEY,[]);if(!Array.isArray(rows))throw new Error('历史记录格式损坏，已保留原始数据。请先导出原始备份。');rows.forEach(validateRecord);return rows;}
function saveRecords(rows){if(rows.length>10000)throw new Error('最多保留 10000 条历史记录，请先导出归档。');writeJSON(RECORDS_KEY,rows);renderRecords();}
bind('saveBtn','click',()=>{const res=runCalculation();if(!res)return;const rows=records();rows.push({...res,id:crypto.randomUUID(),time:new Date().toLocaleString(),createdAt:new Date().toISOString(),symbol:$('symbol').value.trim(),rateMode:$('rateMode').value,rateSource:$('rateMode').value==='manual'?'manual':'open.er-api'});saveRecords(rows);notice(res.profitCNY==null?'已保存美元收益；本条人民币收益和汇率留空。':'已保存到本机历史记录。');});
function textCell(row,text){const td=document.createElement('td');td.textContent=text??'--';row.append(td);return td;}
function button(text,action){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=text;b.addEventListener('click',()=>{try{action();}catch(e){notice(e.message,true);}});return b;}
function stat(container,label,value){const el=document.createElement('div');el.className='stat';const l=document.createElement('span');l.textContent=label;const v=document.createElement('strong');v.textContent=value;el.append(l,v);container.append(el);}
let recordLimit=100;
function signedUnits(v){const t=String(v),negative=t.startsWith('-');const [whole,frac='']=(negative?t.slice(1):t).split('.');const n=BigInt(whole)*100000n+BigInt(frac.padEnd(5,'0'));return negative?-n:n;}
function sumMoney(rows,key){return fixed(rows.reduce((n,r)=>n+(r[key]==null?0n:signedUnits(r[key])),0n));}
function renderRecords(){
  const all=records();let rows=all.map((r,index)=>({r,index}));const q=$('recordSearch').value.toLowerCase();const filter=$('recordFilter').value;
  rows=rows.filter(({r})=>(!q||`${r.symbol??''} ${r.time}`.toLowerCase().includes(q))&&(filter==='all'||(filter==='win'?Number(r.profitUSD)>0:Number(r.profitUSD)<0)));
  if($('recordSort').value==='new')rows.reverse();else if($('recordSort').value==='profit')rows.sort((a,b)=>Number(b.r.profitUSD)-Number(a.r.profitUSD));
  const filtered=rows.map(x=>x.r);const stats=$('recordStats');stats.replaceChildren();stat(stats,'筛选记录数',filtered.length);stat(stats,'累计收益 (USD)',sumMoney(filtered,'profitUSD'));stat(stats,'累计折算 (CNY)',sumMoney(filtered,'profitCNY'));stat(stats,'盈利记录占比',filtered.length?(filtered.filter(r=>Number(r.profitUSD)>0).length/filtered.length*100).toFixed(1)+'%':'--');
  const body=$('recordsTable').tBodies[0];body.replaceChildren();
  for(const {r,index} of rows.slice(0,recordLimit)){
    const tr=document.createElement('tr');textCell(tr,r.time+(r.symbol?' / '+r.symbol:''));for(const k of ['buyPrice','sellPrice','shares','buyFee','sellFee','profitUSD','profitCNY'])textCell(tr,r[k]);textCell(tr,r.rateUsed==null?'未折算':`${r.rateUsed} / ${r.rateMode==='manual'?'手动':'自动（历史值）'}`);
    const op=textCell(tr,'');op.append(button('载入',()=>{for(const k of ['buyPrice','sellPrice','shares','buyFee','sellFee'])$(k).value=r[k];$('symbol').value=r.symbol??'';manualFees=null;$('autoFeeRule').value='none';$('autoFeeRule').dispatchEvent(new Event('change'));activateTab('pageCalc');preview();notice('已载入记录；后续计算使用当前汇率和手动费用，历史原值保留。');}),button('删除',()=>{if(!confirm('删除此记录？删除前将保留本地快照。'))return;const fresh=records();if(JSON.stringify(fresh[index])!==JSON.stringify(r))throw new Error('记录已变动，请刷新列表后重试');backupRecords();fresh.splice(index,1);saveRecords(fresh);}));body.append(tr);
  }
  if(!rows.length){const tr=document.createElement('tr'),td=textCell(tr,'还没有匹配的记录。计算后点击“保存记录”即可添加。');td.colSpan=10;td.className='empty';body.append(tr);}
  const missing=filtered.filter(r=>r.profitCNY==null).length;$('recordCount').textContent=`共 ${all.length} 条，匹配 ${rows.length} 条，当前显示 ${Math.min(recordLimit,rows.length)} 条。${missing?`其中 ${missing} 条未折算人民币，未计入 CNY 合计。`:''}统计按保存值汇总。`;$('moreRecords').hidden=rows.length<=recordLimit;
}
for(const id of ['recordSearch','recordFilter','recordSort'])bind(id,'input',()=>{recordLimit=100;renderRecords();});bind('moreRecords','click',()=>{recordLimit+=100;renderRecords();});
function download(name,data,type='application/json'){const blob=new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
bind('exportBtn','click',()=>download('stock_records.json',records()));bind('importBtn','click',()=>$('importFile').click());
async function readFile(e){const f=e.target.files[0];e.target.value='';if(!f)return null;if(f.size>10*1024*1024)throw new Error('JSON 文件须小于 10 MB');return JSON.parse(await f.text());}
bind('importFile','change',async e=>{const incoming=await readFile(e);if(incoming==null)return;mergeRecords([],incoming,'append');let mode=settings.merge;if(mode==='ask'){const dialog=$('importDialog');$('importSummary').textContent=`文件含 ${incoming.length} 条记录，已通过格式校验。`;dialog.returnValue='cancel';mode=await new Promise(resolve=>{dialog.addEventListener('close',()=>resolve(dialog.returnValue),{once:true});dialog.showModal();});}if(!['skipduplicates','append','replace'].includes(mode))return;const rows=mergeRecords(records(),incoming,mode);if(rows.length>10000)throw new Error('导入后超过 10000 条，请先归档');backupRecords();saveRecords(rows);notice('导入完成，已兼容保留旧版记录。');});
bind('exportCSV','click',()=>{const keys=['time','symbol','buyPrice','sellPrice','shares','buyFee','sellFee','profitUSD','profitCNY','rateUsed','rateMode'];const csvCell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';download('stock_records.csv','\uFEFF'+[keys,...records().map(r=>keys.map(k=>r[k]))].map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');});
bind('rawBackup','click',()=>{const dump={schema:2,exportedAt:new Date().toISOString(),storage:{}};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('stock_'))dump.storage[k]=localStorage.getItem(k);}download('stock_raw_backup.json',dump);});
bind('clearAllBtn','click',()=>{if(!confirm('清空所有单笔历史？将先保留本地快照，建议先导出 JSON。'))return;backupRecords();saveRecords([]);notice('单笔历史已清空，备份快照保留在本机。');});
function batch(){const b=readJSON(BATCH_KEY,{symbol:'',trades:[]});if(!b||typeof b.symbol!=='string'||b.symbol.length>40||!Array.isArray(b.trades)||b.trades.length>10000)throw new Error('分批账本格式无效');calculateLots(b.trades);return b;}
function writeBatch(b){calculateLots(b.trades);const old=localStorage.getItem(BATCH_KEY);if(old!=null)localStorage.setItem('stock_batch_backup_v2',old);writeJSON(BATCH_KEY,b);renderBatch();}
function renderBatch(){const b=batch();$('batchSymbol').value=b.symbol;$('batchSymbol').disabled=b.trades.length>0;const s=calculateLots(b.trades),stats=$('batchStats');stats.replaceChildren();stat(stats,'已实现收益 (USD)',s.realized.toFixed(5));stat(stats,'剩余股数',s.holding.toFixed(5));stat(stats,'持仓均价（含费）',s.average.toFixed(5));stat(stats,'手续费总计 (USD)',s.fees.toFixed(5));const body=$('batchTable').tBodies[0];body.replaceChildren();b.trades.forEach((t,i)=>{const tr=document.createElement('tr');for(const text of [`${i+1} / ${t.time??''}`,t.side==='buy'?'买入':'卖出',t.price,t.shares,t.fee??0])textCell(tr,text);textCell(tr,'').append(button('删除',()=>{if(!confirm('删除此笔成交并重算？若使后续卖出超过持仓，会取消删除。'))return;const fresh=batch();if(JSON.stringify(fresh.trades[i])!==JSON.stringify(t))throw new Error('账本已变动，请重试');fresh.trades.splice(i,1);writeBatch(fresh);}));body.append(tr);});if(!b.trades.length){const tr=document.createElement('tr'),td=textCell(tr,'添加第一笔买入成交，开始跟踪持仓。');td.colSpan=6;td.className='empty';body.append(tr);}}
bind('batchForm','submit',e=>{e.preventDefault();try{const b=batch();if(!b.trades.length)b.symbol=$('batchSymbol').value.trim();if(!b.symbol)throw new Error('请先填写当前账本标的');if(b.trades.length>=10000)throw new Error('账本最多 10000 笔');b.trades.push({id:crypto.randomUUID(),time:new Date().toLocaleString(),side:$('batchSide').value,price:$('batchPrice').value,shares:$('batchShares').value,fee:$('batchFee').value||'0'});writeBatch(b);$('batchError').textContent='';notice('成交已保存，持仓与收益已更新。');}catch(err){$('batchError').textContent=err.message;}});
bind('clearBatch','click',()=>{if(confirm('清空分批账本？建议先导出。会保留最近一次本地备份。'))writeBatch({symbol:'',trades:[]});});bind('exportBatch','click',()=>download('stock_batch_ledger.json',{schema:2,...batch()}));bind('importBatch','click',()=>$('batchImportFile').click());bind('batchImportFile','change',async e=>{const b=await readFile(e);if(b==null)return;if(!b||typeof b.symbol!=='string'||!b.symbol.trim()||b.symbol.length>40||!Array.isArray(b.trades)||b.trades.length>10000)throw new Error('请选择有效的分批账本 JSON');calculateLots(b.trades);if(confirm(`以 ${b.symbol} 的 ${b.trades.length} 笔交易替换当前账本？会保留最近备份。`))writeBatch({symbol:b.symbol,trades:b.trades});});
let deferredInstall;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('installBtn').hidden=false;});bind('installBtn','click',async()=>{if(deferredInstall){await deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$('installBtn').hidden=true;}});
window.addEventListener('storage',e=>{if([RECORDS_KEY,BATCH_KEY].includes(e.key)){try{renderRecords();renderBatch();notice('其他标签页的数据变化已同步。');}catch(err){notice(err.message,true);}}});
bind('startOCRBtn','click',async()=>{const ocr=await import('./ocr.js');return ocr.startOCR({fill(values){for(const [field,value]of Object.entries(values))$(field).value=value;activateTab('pageCalc');preview();notice('已填入核对后的识别值。请继续核实手续费与交易信息。');},notice});});bind('cancelOCRBtn','click',async()=>{const ocr=await import('./ocr.js');await ocr.cancelOCR();});bind('clearOCRLogs','click',()=>{$('ocrLog').textContent='';});
async function init(){for(const fn of [renderRecords,renderBatch]){try{fn();}catch(e){notice(e.message,true);}}try{const manual=validManual();if(manual)$('manualRateInput').value=manual;updateRate();if(settings.rateMode==='auto')loadRate();}catch(e){notice(e.message,true);}
  if('serviceWorker'in navigator){try{await navigator.serviceWorker.register('./sw.js');$('offlineStatus').textContent='离线基础功能已启用：计算器、历史记录与分批账本。离线时可手动输入汇率；首次 OCR 仍需联网。';}catch{ $('offlineStatus').textContent='当前环境无法启用离线缓存；联网功能可继续使用。';}}
}
init();
