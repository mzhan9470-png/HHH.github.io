export const RECORDS_KEY='stock_ocr_records_v1';
export const CACHE_KEY='stock_rate_cache_v1';
export const MANUAL_KEY='stock_manual_rate_v1';
export const SETTINGS_KEY='stock_settings_v2';
export const BATCH_KEY='stock_batch_trades_v2';
export function readJSON(key, fallback) {
  const text=localStorage.getItem(key);
  if (text==null) return fallback;
  try{return JSON.parse(text);}catch{throw new Error('本地数据无法读取，已保留原始内容。请先导出原始备份再处理。');}
}
export function writeJSON(key,value) {
  try{localStorage.setItem(key,JSON.stringify(value));}catch{throw new Error('保存失败：浏览器存储已满或被禁用，请导出备份。');}
}
export function backupRecords() {
  const raw=localStorage.getItem(RECORDS_KEY);
  if (raw!=null) {try{localStorage.setItem('stock_records_backup_'+Date.now(),raw);}catch{throw new Error('无法建立本地备份，本次修改已取消。请先导出记录。');}}
}
