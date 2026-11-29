const r=require('express').Router();const db=require('../config/db');const {assertSafeUrl}=require('../services/ssrf');const {safeGet}=require('../services/fetcher');
const {extractLinks,checkAll,checkLink}=require('../services/linkcheck');const {improvement}=require('../services/improvement');const {buildReport}=require('../services/report');
const ok=(s,d)=>s.json({success:true,data:d});const bad=(s,m,c=400)=>s.status(c).json({success:false,message:m});
const wrap=f=>(q,s)=>f(q,s).catch(e=>{console.error(e.message);bad(s,'Server error',500);});
const site=async(q,id)=>(await db.query('SELECT * FROM websites WHERE id=$1 AND user_id=$2',[id,q.user.id])).rows[0];
const CATS=['primary','secondary','long-tail','local','informational','commercial'];
// profile & settings
r.get('/profile',wrap(async(q,s)=>ok(s,(await db.query('SELECT id,name,email,created_at FROM users WHERE id=$1',[q.user.id])).rows[0])));
r.patch('/profile',wrap(async(q,s)=>{const n=(q.body.name||'').trim();if(!n)return bad(s,'Name required');ok(s,(await db.query('UPDATE users SET name=$1,updated_at=now() WHERE id=$2 RETURNING id,name,email',[n,q.user.id])).rows[0]);}));
r.get('/settings/status',(q,s)=>ok(s,{serpapi_configured:!!(process.env.SERPAPI_API_KEY||process.env.SERPAPI_KEY),app:'SEOVISTA 1.0',node_env:process.env.NODE_ENV||'development'}));
// website get/update
r.get('/websites/:id',wrap(async(q,s)=>{const w=await site(q,q.params.id);w?ok(s,w):bad(s,'Not found',404);}));
r.patch('/websites/:id',wrap(async(q,s)=>{const w=await site(q,q.params.id);if(!w)return bad(s,'Not found',404);
if(q.body.url){try{await assertSafeUrl(q.body.url);}catch(e){return bad(s,e.message);}}
try{ok(s,(await db.query('UPDATE websites SET name=COALESCE($1,name),url=COALESCE($2,url),updated_at=now() WHERE id=$3 AND user_id=$4 RETURNING *',[q.body.name||null,q.body.url||null,w.id,q.user.id])).rows[0]);}catch(e){if(e.code==='23505')return bad(s,'Website already added',409);throw e;}}));
// audits & history
r.get('/audits',wrap(async(q,s)=>{const p=[q.user.id];let w='';if(q.query.website_id){p.push(q.query.website_id);w+=` AND a.website_id=$${p.length}`;}
if(q.query.from){p.push(q.query.from);w+=` AND a.created_at>=$${p.length}`;}if(q.query.to){p.push(q.query.to);w+=` AND a.created_at<=$${p.length}`;}
const ord=q.query.sort==='score'?'a.overall_score DESC':'a.created_at DESC';
ok(s,(await db.query(`SELECT a.id,a.website_id,w.name,w.url,a.overall_score,a.category_scores,a.created_at,(SELECT count(*) FROM seo_issues i WHERE i.audit_id=a.id)::int issue_count FROM seo_audits a JOIN websites w ON w.id=a.website_id WHERE w.user_id=$1${w} ORDER BY ${ord}`,p)).rows);}));
const getAudit=async(q,id)=>(await db.query('SELECT a.* FROM seo_audits a JOIN websites w ON w.id=a.website_id WHERE a.id=$1 AND w.user_id=$2',[id,q.user.id])).rows[0];
r.get('/audits/compare',wrap(async(q,s)=>{const [a,b]=await Promise.all([getAudit(q,q.query.a),getAudit(q,q.query.b)]);if(!a||!b)return bad(s,'Audit not found',404);if(a.website_id!==b.website_id)return bad(s,'Audits must belong to the same website');
const t=async x=>(await db.query('SELECT title FROM seo_issues WHERE audit_id=$1',[x.id])).rows.map(z=>z.title);const [older,newer]=a.created_at<=b.created_at?[a,b]:[b,a];
ok(s,{older,newer,...improvement(older,newer,await t(older),await t(newer))});}));
r.get('/audits/:id',wrap(async(q,s)=>{const a=await getAudit(q,q.params.id);if(!a)return bad(s,'Not found',404);ok(s,{audit:a,issues:(await db.query('SELECT * FROM seo_issues WHERE audit_id=$1',[a.id])).rows});}));
r.get('/websites/:id/improvement',wrap(async(q,s)=>{if(!await site(q,q.params.id))return bad(s,'Not found',404);
const a=(await db.query('SELECT * FROM seo_audits WHERE website_id=$1 ORDER BY created_at DESC LIMIT 2',[q.params.id])).rows;
const history=(await db.query('SELECT id,overall_score,created_at FROM seo_audits WHERE website_id=$1 ORDER BY created_at',[q.params.id])).rows;
if(a.length<2)return ok(s,{history,summary:null,message:'Run at least two audits to see improvement.'});
const t=async x=>(await db.query('SELECT title FROM seo_issues WHERE audit_id=$1',[x.id])).rows.map(z=>z.title);
ok(s,{history,summary:improvement(a[1],a[0],await t(a[1]),await t(a[0]))});}));
// broken links
const saveLinks=async(wid,res)=>{await db.query('DELETE FROM broken_links WHERE website_id=$1',[wid]);for(const l of res)await db.query('INSERT INTO broken_links(website_id,url,status_code,category,is_internal,detail,final_url) VALUES($1,$2,$3,$4,$5,$6,$7)',[wid,l.url,l.status_code,l.category,l.internal,l.detail,l.final_url||null]);};
r.post('/websites/:id/links/check',wrap(async(q,s)=>{const w=await site(q,q.params.id);if(!w)return bad(s,'Not found',404);
let page;try{page=await safeGet(w.url);}catch(e){return bad(s,'Could not fetch website: '+e.message,422);}if(page.status>=400)return bad(s,'Website returned HTTP '+page.status,422);
const res=await checkAll(extractLinks(page.body,page.finalUrl));await saveLinks(w.id,res);ok(s,{checked:res.length});}));
r.get('/websites/:id/links',wrap(async(q,s)=>{if(!await site(q,q.params.id))return bad(s,'Not found',404);const p=[q.params.id];let w='';
if(q.query.category){p.push(q.query.category);w+=` AND category=$${p.length}`;}if(q.query.q){p.push('%'+q.query.q+'%');w+=` AND url ILIKE $${p.length}`;}
const rows=(await db.query(`SELECT * FROM broken_links WHERE website_id=$1${w} ORDER BY id`,p)).rows;
const sum=(await db.query('SELECT category,count(*)::int n FROM broken_links WHERE website_id=$1 GROUP BY category',[q.params.id])).rows;ok(s,{links:rows,summary:sum});}));
r.post('/links/:id/recheck',wrap(async(q,s)=>{const l=(await db.query('SELECT l.* FROM broken_links l JOIN websites w ON w.id=l.website_id WHERE l.id=$1 AND w.user_id=$2',[q.params.id,q.user.id])).rows[0];if(!l)return bad(s,'Not found',404);
const c=await checkLink(l.url);ok(s,(await db.query('UPDATE broken_links SET status_code=$1,category=$2,detail=$3,final_url=$4,checked_at=now() WHERE id=$5 RETURNING *',[c.status_code,c.category,c.detail,c.final_url||null,l.id])).rows[0]);}));
// keywords
r.get('/keywords',wrap(async(q,s)=>{const p=[q.user.id];let w='';if(q.query.website_id){p.push(q.query.website_id);w+=` AND k.website_id=$${p.length}`;}if(q.query.q){p.push('%'+q.query.q+'%');w+=` AND k.keyword ILIKE $${p.length}`;}
ok(s,(await db.query(`SELECT k.*,w.name website_name FROM keywords k JOIN websites w ON w.id=k.website_id WHERE w.user_id=$1${w} ORDER BY k.id DESC`,p)).rows);}));
r.post('/websites/:id/keywords',wrap(async(q,s)=>{if(!await site(q,q.params.id))return bad(s,'Not found',404);const k=(q.body.keyword||'').trim();const c=q.body.category||'primary';
if(!k||k.length>100)return bad(s,'Keyword required (max 100 chars)');if(!CATS.includes(c))return bad(s,'Invalid category');
try{ok(s,(await db.query('INSERT INTO keywords(website_id,keyword,category,notes) VALUES($1,$2,$3,$4) RETURNING *',[q.params.id,k,c,q.body.notes||null])).rows[0]);}catch(e){if(e.code==='23505')return bad(s,'Keyword already exists',409);throw e;}}));
r.patch('/keywords/:id',wrap(async(q,s)=>{if(q.body.category&&!CATS.includes(q.body.category))return bad(s,'Invalid category');
const x=await db.query('UPDATE keywords k SET keyword=COALESCE($1,k.keyword),category=COALESCE($2,k.category),notes=COALESCE($3,k.notes) FROM websites w WHERE k.id=$4 AND w.id=k.website_id AND w.user_id=$5 RETURNING k.*',[q.body.keyword||null,q.body.category||null,q.body.notes??null,q.params.id,q.user.id]);x.rows[0]?ok(s,x.rows[0]):bad(s,'Not found',404);}));
r.delete('/keywords/:id',wrap(async(q,s)=>{const x=await db.query('DELETE FROM keywords k USING websites w WHERE k.id=$1 AND w.id=k.website_id AND w.user_id=$2',[q.params.id,q.user.id]);x.rowCount?ok(s,true):bad(s,'Not found',404);}));
// dashboard extras
r.get('/dashboard/overview',wrap(async(q,s)=>{const u=q.user.id;const [trend,recentA,recentI,sev,comp,cats]=await Promise.all([
db.query('SELECT a.id,a.overall_score,a.created_at,w.name FROM seo_audits a JOIN websites w ON w.id=a.website_id WHERE w.user_id=$1 ORDER BY a.created_at DESC LIMIT 20',[u]),
db.query('SELECT a.id,a.overall_score,a.created_at,w.name,w.url FROM seo_audits a JOIN websites w ON w.id=a.website_id WHERE w.user_id=$1 ORDER BY a.created_at DESC LIMIT 5',[u]),
db.query('SELECT i.id,i.title,i.severity,i.status,i.detected_at FROM seo_issues i JOIN websites w ON w.id=i.website_id WHERE w.user_id=$1 ORDER BY i.detected_at DESC LIMIT 5',[u]),
db.query('SELECT i.severity name,count(*)::int value FROM seo_issues i JOIN websites w ON w.id=i.website_id WHERE w.user_id=$1 GROUP BY i.severity',[u]),
db.query('SELECT count(*)::int n FROM competitors WHERE user_id=$1',[u]),
db.query('SELECT DISTINCT ON (w.id) w.name,a.overall_score,a.category_scores FROM websites w JOIN seo_audits a ON a.website_id=w.id WHERE w.user_id=$1 ORDER BY w.id,a.created_at DESC',[u])]);
ok(s,{trend:trend.rows.reverse(),recent_audits:recentA.rows,recent_issues:recentI.rows,severity:sev.rows,saved_competitors:comp.rows[0].n,latest_by_site:cats.rows});}));
// report
r.get('/websites/:id/report.pdf',wrap(async(q,s)=>{const w=await site(q,q.params.id);if(!w)return bad(s,'Not found',404);
const a=(await db.query('SELECT * FROM seo_audits WHERE website_id=$1 ORDER BY created_at DESC LIMIT 1',[w.id])).rows[0];if(!a)return bad(s,'Run an audit first',409);
const issues=(await db.query('SELECT * FROM seo_issues WHERE audit_id=$1',[a.id])).rows;
const cmp=(await db.query('SELECT comparison_results FROM competitor_comparisons WHERE website_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 1',[w.id,q.user.id])).rows[0];
const prev=(await db.query('SELECT * FROM seo_audits WHERE website_id=$1 ORDER BY created_at DESC LIMIT 2',[w.id])).rows;let imp=null;
if(prev.length===2){const t=async x=>(await db.query('SELECT title FROM seo_issues WHERE audit_id=$1',[x.id])).rows.map(z=>z.title);imp=improvement(prev[1],prev[0],await t(prev[1]),await t(prev[0]));}
const buf=buildReport({website:w,audit:a,issues,comparison:cmp?cmp.comparison_results:null,improvement:imp});
s.set({'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="seovista-report-${w.id}.pdf"`}).send(buf);}));
module.exports=r;
