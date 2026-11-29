const axios=require('axios');const cheerio=require('cheerio');const {assertSafeUrl}=require('./ssrf');
const MAX_LINKS=50,CONCURRENCY=5;
function extractLinks(html,pageUrl){const $=cheerio.load(html);const base=new URL(pageUrl);const seen=new Map();
$('a[href]').each((_,e)=>{const h=($(e).attr('href')||'').trim();if(!h||h.startsWith('#')||/^(mailto|tel|javascript):/i.test(h))return;
try{const u=new URL(h,pageUrl);if(!['http:','https:'].includes(u.protocol))return;u.hash='';if(!seen.has(u.href))seen.set(u.href,u.host===base.host);}catch{}});
return [...seen.entries()].slice(0,MAX_LINKS).map(([url,internal])=>({url,internal}));}
function classify(status,redirected){if(status>=200&&status<300)return redirected?'redirected':'working';
if([401,403,429,451].includes(status))return 'blocked';if(status===404||status===410)return 'confirmed_broken';if(status>=500)return 'server_error';return status>=400?'unverified':'unverified';}
const H={'User-Agent':'SEOVISTA/1.0 link-checker'};
async function checkLink(u){try{let cur=u,hops=0,red=false;for(;;){await assertSafeUrl(cur);
let r=await axios.head(cur,{maxRedirects:0,timeout:8000,validateStatus:()=>true,headers:H});
if(r.status===405||r.status===501){r=await axios.get(cur,{maxRedirects:0,timeout:8000,validateStatus:()=>true,headers:H,responseType:'stream'});r.data.destroy();}
if(r.status>=300&&r.status<400&&r.headers.location){red=true;cur=new URL(r.headers.location,cur).href;if(++hops>5)return {category:'unverified',status_code:null,detail:'Too many redirects',final_url:cur};continue;}
return {category:classify(r.status,red),status_code:r.status,detail:red?'Followed redirect(s)':'',final_url:cur};}}
catch(e){if(e.code==='ECONNABORTED'||/timeout/i.test(e.message))return {category:'timeout',status_code:null,detail:'Request timed out (not confirmed broken)'};
if(/Blocked|Only http|Invalid URL/.test(e.message))return {category:'unverified',status_code:null,detail:'Skipped by SEOVISTA safety rules'};
return {category:'unverified',status_code:null,detail:'Could not verify: '+(e.code||'network error')};}}
async function checkAll(links){const out=[];let i=0;await Promise.all(Array.from({length:CONCURRENCY},async()=>{while(i<links.length){const l=links[i++];out.push({...l,...await checkLink(l.url)});}}));return out;}
module.exports={extractLinks,classify,checkLink,checkAll};
