const WEIGHTS={metadata:25,headings:15,images:15,technical:25,links:10,content:10};
const pts={pass:1,warn:0.5,fail:0};
function score(checks,weights=WEIGHTS){const cat={};let tw=0,tp=0;
for(const k of Object.keys(weights)){const cs=checks.filter(c=>c.category===k&&c.status!=='na');
if(!cs.length){cat[k]=null;continue;}
const s=cs.reduce((a,c)=>a+pts[c.status],0)/cs.length;cat[k]=Math.round(s*100);tw+=weights[k];tp+=s*weights[k];}
return {overall:tw?Math.round(tp/tw*100):0,categories:cat};}
module.exports={score,WEIGHTS};
