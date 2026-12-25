export const windows=[-1,0,1,29,30,31,60,90,120,150,180,210,300,900,1800,3600,7200,86400,1.5,NaN];
export function controls(sdk){
 const rows=[];
 const call=(group,id,fn)=>{try{rows.push({group,id,result:fn()??'accepted'});}catch(e){rows.push({group,id,result:'rejected',error:e.name});}};
 for(const [i,w] of windows.entries())call('twap-window',String(i)+':'+String(w),()=>sdk.isValidOrderTwapWindow(w));
 const base={timestamp:1000000n,activationType:0,firstBuy:false};
 for(const [id,over] of Object.entries({immediate:{opensAt:0},atTimestamp:{opensAt:1000000},future:{opensAt:1000001},past:{opensAt:999999},boundary:{opensAt:1000000+30*86400},afterBoundary:{opensAt:1000000+30*86400+1},fraction:{opensAt:1.5},negative:{opensAt:-1},overflow:{opensAt:2**40},firstBuy:{opensAt:1000001,firstBuy:true},nonTimestamp:{opensAt:1000001,activationType:1}}))call('opening-time',id,()=>sdk.validateOpensAt({...base,...over}));
 return rows;
}
export function compareBehavior(a,b){
 if(a.length!==b.length||a.some((r,i)=>r.group!==b[i].group||r.id!==b[i].id))throw Error('Behavior case coverage differs');
 const changed=a.flatMap((r,i)=>JSON.stringify(r)!==JSON.stringify(b[i])?[{before:r,after:b[i]}]:[]);
 return {scope:'Pure SDK validation functions only, no calls, plans, signatures or network activity',cases:a.length,changed};
}
