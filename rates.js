export function validRate(value) {return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1e9;}
export function validCache(cache) {
  const time=Date.parse(cache?.time);
  return validRate(cache?.rate) && Number.isFinite(time) && time <= Date.now()+60000;
}
export async function fetchRate(fetcher = fetch, timeout = 8000) {
  const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),timeout);
  try {
    const response=await fetcher('https://open.er-api.com/v6/latest/USD',{signal:controller.signal,cache:'no-store'});
    if (!response.ok) throw new Error(`汇率服务返回 ${response.status}`);
    const data=await response.json();
    if (data.result!=='success' || data.base_code!=='USD' || !validRate(data.rates?.CNY)) throw new Error('汇率服务未返回有效的 USD/CNY 数据');
    const updated=Number(data.time_last_update_unix)*1000;
    if (!Number.isFinite(updated) || updated<=0 || updated>Date.now()+60000 || Date.now()-updated>7*86400000) throw new Error('汇率数据时间无效或已超过 7 天');
    return {rate:data.rates.CNY,time:new Date(updated).toISOString(),fetchedAt:new Date().toISOString(),source:'open.er-api'};
  } finally {clearTimeout(timer);}
}
