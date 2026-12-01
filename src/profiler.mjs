// Provider-neutral receipt aggregation. Import normalized traces; never execute foreign code.
const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
export function profile(records){
 if(!Array.isArray(records)||!records.length||records.length>100000)throw Error('nonempty bounded receipt array required');
 const groups=new Map();
 for(const r of records){
  if(!r||typeof r.runner!=='string'||! /^[a-zA-Z0-9_.-]{1,64}$/.test(r.runner)||typeof r.verified!=='boolean'||!valid(r.elapsedMs)||!(r.costUsd===null||valid(r.costUsd)))throw Error('invalid normalized receipt');
  const a=groups.get(r.runner)??[];a.push(r);groups.set(r.runner,a);
 }
 return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([runner,rs])=>{
  const count=rs.length,verified=rs.filter(r=>r.verified).length, times=rs.map(r=>r.elapsedMs).sort((a,b)=>a-b),known=rs.every(r=>r.costUsd!==null);
  const sum=rs.reduce((s,r)=>s+(r.costUsd??0),0);
  const totals=key=>rs.every(r=>valid(r[key]))?rs.reduce((s,r)=>s+r[key],0):null;
  return {runner,count,verified,successRate:verified/count,p50Ms:times[Math.ceil(count*.5)-1],p95Ms:times[Math.ceil(count*.95)-1],knownCostUsd:sum,unknownCostCount:rs.filter(r=>r.costUsd===null).length,costPerVerifiedUsd:known&&verified?sum/verified:null,modelCalls:totals('modelCalls'),tokens:totals('tokens')};
 });
}
export function normalizeReceipt(r,runner='uwee'){
 return {runner,verified:r.verified,elapsedMs:r.elapsedMs,costUsd:r.costUsd??null};
}
