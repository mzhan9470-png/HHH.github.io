// Prices, shares and fees use five decimal places. BigInt keeps products exact.
const S = 100000n;
export function units(value, label = '数值', {zero = true, optional = false} = {}) {
  const text = String(value ?? '').trim();
  if (optional && text === '') return 0n;
  if (!/^\d+(?:\.\d{1,5})?$/.test(text)) throw new Error(`${label}须为最多 5 位小数的非负数字`);
  const [whole, fraction = ''] = text.split('.');
  const n = BigInt(whole) * S + BigInt(fraction.padEnd(5, '0'));
  if ((!zero && n === 0n) || n > 1000000000n * S) throw new Error(`${label}须${zero ? '不小于 0' : '大于 0'}且不超过 10 亿`);
  return n;
}
export function fixed(n, denominator = S) {
  const negative = n < 0n; const abs = negative ? -n : n;
  const rounded = (abs * S + denominator / 2n) / denominator;
  return `${negative && rounded ? '-' : ''}${rounded / S}.${String(rounded % S).padStart(5, '0')}`;
}
export function validateFeeConfig(config) {
  if (!config || typeof config !== 'object') throw new Error('请先在设置中保存手续费规则');
  for (const side of ['buy','sell']) {
    const cfg=config[side];if(!cfg)throw new Error('买卖两侧规则均需填写');
    for(const k of ['fixed','perShare','percent','min']) units(cfg[k],`${side} ${k}`,{optional:true});
    if(units(cfg.percent||'0')>=100n*S)throw new Error('费率百分比须小于 100');
    if(cfg.max!==''&&cfg.max!=null&&units(cfg.max)<units(cfg.min||'0'))throw new Error('最高收费不能小于最低收费');
  }
  return config;
}
export function customFee(price,shares,config) {
  const f=units(config.fixed||'0'),per=units(config.perShare||'0'),pct=units(config.percent||'0');
  const denominator=100n*S*S;
  let amount=(f*denominator+per*shares*100n*S+price*shares*pct+denominator/2n)/denominator;
  const min=units(config.min||'0');if(amount<min)amount=min;
  if(config.max!==''&&config.max!=null){const max=units(config.max);if(amount>max)amount=max;}
  if(amount>1000000000n*S)throw new Error('计算得到的单侧手续费超过 10 亿 USD，请检查收费规则');
  return amount;
}
export function feeFor(rule, price, shares, side, manual = 0n, buyPrice = price, config=null) {
  if (rule === 'custom') return customFee(price,shares,config[side]);
  if (rule === 'none') return manual;
  // rule1 deliberately retains the original buy-price rule for existing users.
  const low = rule === 'rule1' ? buyPrice < 100n * S : price * shares < 100n * S * S;
  return side === 'buy' ? (low ? 189000n : 99000n) : (low ? 190000n : 100000n);
}
export function calculate(input, rate = null) {
  const buy = units(input.buyPrice, '买入价格', {zero:false});
  const sell = units(input.sellPrice, '卖出价格');
  const shares = units(input.shares, '股数', {zero:false});
  const rule = input.rule || 'none';
  if (!['none','rule1','notional','custom'].includes(rule)) throw new Error('未知手续费规则');
  const config=rule==='custom'?validateFeeConfig(input.feeConfig):null;
  const buyFee = feeFor(rule, buy, shares, 'buy', rule==='none'?units(input.buyFee, '买入手续费', {optional:true}):0n, buy,config);
  const sellFee = feeFor(rule, sell, shares, 'sell', rule==='none'?units(input.sellFee, '卖出手续费', {optional:true}):0n, buy,config);
  const cost = buy * shares + buyFee * S;
  const profit = sell * shares - sellFee * S - cost;
  const pnlAt = p => p * shares - feeFor(rule, p, shares, 'sell', sellFee, buy,config) * S - cost;
  // Fee tiers can jump at $100; find the lowest five-decimal price with nonnegative P/L.
  let low = 0n, high = (cost + (sellFee>190000n?sellFee:190000n) * S + shares - 1n) / shares + S;
  while(pnlAt(high)<0n)high*=2n;
  while (low < high) { const mid = (low + high) / 2n; if (pnlAt(mid) >= 0n) high = mid; else low = mid + 1n; }
  const r = rate == null ? null : units(rate, '汇率', {zero:false});
  return {buyPrice:fixed(buy), sellPrice:fixed(sell), shares:fixed(shares), buyFee:fixed(buyFee), sellFee:fixed(sellFee),
    profitUSD:fixed(profit,S*S), profitCNY:r == null ? null : fixed(profit*r,S*S*S), rateUsed:r == null ? null : fixed(r),
    breakEven:fixed(low), totalCost:fixed(cost,S*S), returnPct:Number(profit) / Number(cost) * 100, feeRule:rule};
}
export function extractNumbers(text) {
  return (String(text).replace(/，/g,',').match(/-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g) || []).map(n=>n.replaceAll(',',''));
}
export function heuristicExtract(text) {
  const patterns = {buy:/(?:买入(?:价格|价)?|买价|buy(?:\s+price)?)\s*[:：=]?\s*\$?\s*([\d,]+(?:\.\d+)?)/i,
    sell:/(?:卖出(?:价格|价)?|卖价|sell(?:\s+price)?)\s*[:：=]?\s*\$?\s*([\d,]+(?:\.\d+)?)/i,
    shares:/(?:股数|数量|份额|shares|qty)\s*[:：=]?\s*([\d,]+(?:\.\d+)?)/i};
  return Object.fromEntries(Object.entries(patterns).map(([key,re])=>[key,String(text).match(re)?.[1]?.replaceAll(',','') || '']));
}
export function validateRecord(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('记录必须为对象');
  for (const key of ['buyPrice','sellPrice','shares','buyFee','sellFee']) units(row[key],key,{zero:key!=='shares'});
  // Old records may contain a zero buy price. Preserve their original values for compatibility.
  for (const key of ['profitUSD','profitCNY']) {
    if (key === 'profitCNY' && row[key] == null) continue;
    if (!/^-?\d+(?:\.\d{1,5})?$/.test(String(row[key])) || !Number.isFinite(Number(row[key])) || Math.abs(Number(row[key]))>1e19) throw new Error(`无效的 ${key}`);
  }
  if (row.rateUsed != null) units(row.rateUsed,'汇率',{zero:false});
  if (typeof row.time !== 'string' || row.time.length > 100) throw new Error('记录时间格式错误');
  if (row.symbol != null && (typeof row.symbol !== 'string' || row.symbol.length > 40)) throw new Error('股票代码过长');
  return {...row};
}
export function recordKey(row) {
  return JSON.stringify([row.time,...['symbol','buyPrice','sellPrice','shares','buyFee','sellFee','profitUSD','profitCNY','rateUsed','rateMode','feeRule'].map(k=>['symbol','rateMode','feeRule'].includes(k)?row[k]??'':row[k]==null?null:Number(row[k]))]);
}
export function mergeRecords(existing, incoming, mode) {
  if (!Array.isArray(incoming) || incoming.length > 10000) throw new Error('导入须为不超过 10000 条记录的 JSON 数组');
  const rows = incoming.map(validateRecord);
  if (mode === 'replace') return rows;
  if (mode === 'append') return [...existing,...rows];
  const seen = new Set(existing.map(recordKey));
  return [...existing,...rows.filter(r=>{const k=recordKey(r); if(seen.has(k)) return false; seen.add(k); return true;})];
}
// FIFO for a single symbol; order of entry defines execution order. No short selling.
export function calculateLots(trades) {
  const lots=[]; let realized=0, fees=0, bought=0, sold=0;
  for (const trade of trades) {
    const price=Number(fixed(units(trade.price,'成交价',{zero:false})));
    const quantity=Number(fixed(units(trade.shares,'股数',{zero:false})));
    const fee=Number(fixed(units(trade.fee,'手续费',{optional:true})));
    fees+=fee;
    if (trade.side==='buy') {lots.push({quantity,cost:price+fee/quantity}); bought+=quantity;}
    else if (trade.side==='sell') {
      if (quantity > lots.reduce((s,l)=>s+l.quantity,0)+1e-9) throw new Error('卖出股数超过当前持仓，请检查交易顺序');
      let remaining=quantity, cost=0;
      while (remaining>1e-10 && lots.length) {const lot=lots[0], q=Math.min(remaining,lot.quantity);cost+=q*lot.cost;remaining-=q;lot.quantity-=q;if(lot.quantity<1e-10) lots.shift();}
      realized+=price*quantity-fee-cost; sold+=quantity;
    } else throw new Error('交易方向无效');
  }
  const holding=lots.reduce((s,l)=>s+l.quantity,0), cost=lots.reduce((s,l)=>s+l.quantity*l.cost,0);
  if (![realized,fees,holding,cost].every(Number.isFinite)) throw new Error('交易数值超出计算范围');
  return {realized,fees,holding,cost,average:holding?cost/holding:0,bought,sold};
}
