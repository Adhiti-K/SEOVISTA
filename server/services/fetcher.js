const axios=require('axios');const {assertSafeUrl}=require('./ssrf');
async function safeGet(u,max=5){let cur=u;for(let i=0;i<=max;i++){await assertSafeUrl(cur);
const r=await axios.get(cur,{maxRedirects:0,timeout:10000,maxContentLength:2e6,responseType:'text',validateStatus:()=>true,headers:{'User-Agent':'SEOVISTA/1.0'}});
if(r.status>=300&&r.status<400&&r.headers.location){cur=new URL(r.headers.location,cur).href;continue;}
return {status:r.status,body:r.data,finalUrl:cur};}throw new Error('Too many redirects');}
module.exports={safeGet};
