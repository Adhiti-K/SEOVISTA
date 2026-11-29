const dns=require('dns').promises;const net=require('net');
function privateIp(ip){if(net.isIPv4(ip)){const [a,b]=ip.split('.').map(Number);
return a===10||a===127||a===0||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168)||(a===100&&b>=64&&b<=127);}
const l=ip.toLowerCase();if(l.startsWith('::ffff:'))return privateIp(l.slice(7));
return l==='::1'||l==='::'||l.startsWith('fc')||l.startsWith('fd')||l.startsWith('fe80');}
async function assertSafeUrl(u){let url;try{url=new URL(u);}catch{throw new Error('Invalid URL');}
if(!['http:','https:'].includes(url.protocol))throw new Error('Only http/https allowed');
const h=url.hostname.replace(/^\[|\]$/g,'');if(h==='localhost'||h.endsWith('.internal'))throw new Error('Blocked host');
const ips=net.isIP(h)?[h]:(await dns.lookup(h,{all:true})).map(x=>x.address);
if(!ips.length||ips.some(privateIp))throw new Error('Blocked address');return url;}
module.exports={privateIp,assertSafeUrl};
