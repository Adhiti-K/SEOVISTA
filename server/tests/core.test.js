const {score}=require('../services/scoring');const {privateIp}=require('../services/ssrf');const {analyzeHtml}=require('../services/analyzer');
test('na checks are not failures',()=>{const r=score([{category:'metadata',status:'pass'},{category:'images',status:'na'}]);expect(r.overall).toBe(100);expect(r.categories.images).toBeNull();});
test('warn counts half',()=>expect(score([{category:'metadata',status:'warn'}]).overall).toBe(50));
test('blocks private IPs',()=>{for(const i of['127.0.0.1','10.1.1.1','192.168.0.1','169.254.169.254','172.16.0.1','::1','fd00::1'])expect(privateIp(i)).toBe(true);expect(privateIp('8.8.8.8')).toBe(false);});
test('analyzes html',()=>{const r=analyzeHtml('<html><head><title>x</title></head><body><h1>a</h1><img src=a></body></html>','https://e.com/');
expect(r.checks.find(c=>c.id==='alt').status).toBe('fail');expect(r.issues.length).toBeGreaterThan(0);});
