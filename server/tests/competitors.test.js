jest.mock('../config/db',()=>({query:jest.fn()}));
const db=require('../config/db');const request=require('supertest');const jwt=require('jsonwebtoken');const app=require('../server');
process.env.JWT_SECRET='test';delete process.env.SERPAPI_KEY;delete process.env.SERPAPI_API_KEY;delete process.env.GEMINI_API_KEY;
const {filterResults,domainOf,extractProfile,buildQueries}=require('../services/discovery');const {compare}=require('../services/compare');
const tok=id=>'Bearer '+jwt.sign({id},'test');const profile={title:'Organic Coffee Roasters',keywords:['organic','coffee','roasters','beans']};
beforeEach(()=>db.query.mockReset());
test('own domain, duplicates, blocked and irrelevant removed',()=>{const out=filterResults([
{link:'https://www.mine.com/a',title:'Organic coffee'},{link:'https://rival.com/x',title:'Organic coffee beans roasters'},{link:'https://rival.com/y',title:'Organic coffee beans'},
{link:'https://en.wikipedia.org/w',title:'Organic coffee'},{link:'https://other.com',title:'Car insurance quotes'}],'mine.com',profile);
expect(out.map(o=>o.domain)).toEqual(['rival.com']);expect(out[0].reason).toMatch(/not a confirmed/);});
test('profile extraction and queries',()=>{const p=extractProfile('<title>Blue Bikes | Shop</title><meta name=description content="Electric bikes in Pune"><h1>Electric bikes</h1>');expect(p.keywords).toContain('bikes');expect(buildQueries(p).length).toBeGreaterThan(0);});
test('domainOf',()=>expect(domainOf('https://www.A.com/x')).toBe('a.com'));
test('compare insights and unavailable not a failure',()=>{const mk=(o,st)=>({overall:o,checks:[{id:'canonical',status:st},{id:'alt',status:st==='pass'?'pass':'fail'}]});
const r=compare(mk(40,'fail'),[{...mk(80,'pass'),name:'A'},{unavailable:true,reason:'blocked',name:'B'}]);
expect(r.insights.join(' ')).toMatch(/lower technical SEO score than A/);expect(r.insights.join(' ')).toMatch(/not counted as an SEO failure/);expect(r.table.find(t=>t.id==='canonical').competitors[1]).toBe('unavailable');});
test('status says unconfigured',async()=>{const r=await request(app).get('/api/competitors/status').set('Authorization',tok(1));expect(r.body.data.discovery_configured).toBe(false);});
test('discover without API key returns 503 with manual alternative message',async()=>{db.query.mockResolvedValueOnce({rows:[{id:1,url:'https://e.com'}]});
const r=await request(app).post('/api/websites/1/competitors/discover').set('Authorization',tok(1));expect(r.status).toBe(503);expect(r.body.message).toMatch(/manually/);});
test('user data isolation: other user website is 404',async()=>{db.query.mockResolvedValueOnce({rows:[]});const r=await request(app).get('/api/websites/9/competitors').set('Authorization',tok(2));expect(r.status).toBe(404);expect(db.query.mock.calls[0][1]).toEqual([9,2].map(String).map((v,i)=>i?2:'9'));});
test('manual add rejects invalid and private URLs',async()=>{for(const url of['not a url','http://127.0.0.1','http://169.254.169.254/x','ftp://a.com']){db.query.mockResolvedValueOnce({rows:[{id:1,url:'https://e.com'}]});const r=await request(app).post('/api/websites/1/competitors').set('Authorization',tok(1)).send({url});expect(r.status).toBe(400);}});
test('manual add saves competitor',async()=>{db.query.mockResolvedValueOnce({rows:[{id:1,url:'https://e.com'}]}).mockResolvedValueOnce({rows:[{id:5}]});
const r=await request(app).post('/api/websites/1/competitors').set('Authorization',tok(1)).send({url:'https://8.8.8.8/'});expect(r.status).toBe(200);expect(db.query.mock.calls[1][0]).toMatch(/INSERT INTO competitors/);});
test('remove competitor scoped to user; missing is 404',async()=>{db.query.mockResolvedValueOnce({rowCount:0});const r=await request(app).delete('/api/competitors/3').set('Authorization',tok(2));expect(r.status).toBe(404);expect(db.query.mock.calls[0][1]).toEqual(['3',2]);});
test('add suggestion selects competitor',async()=>{db.query.mockResolvedValueOnce({rows:[{id:1,website_id:1,discovered_domain:'r.com',discovered_url:'https://r.com',competitor_name:'R',relevance_reason:'x'}]}).mockResolvedValueOnce({rows:[{id:7}]}).mockResolvedValueOnce({});
const r=await request(app).post('/api/discoveries/1/add').set('Authorization',tok(1));expect(r.status).toBe(200);expect(db.query.mock.calls[2][0]).toMatch(/status='added'/);});
test('discovery with mocked provider via service',async()=>{jest.resetModules();jest.doMock('axios',()=>({get:jest.fn().mockResolvedValue({data:{organic_results:[{link:'https://rival.com',title:'Organic coffee roasters',snippet:'beans'}]}})}));
jest.doMock('../services/fetcher',()=>({safeGet:async()=>({status:200,finalUrl:'https://mine.com',body:'<title>Organic Coffee Roasters</title><meta name=description content="coffee beans"><h1>Organic coffee</h1>'})}));
const d=require('../services/discovery');const r=await d.discover('https://mine.com','k');expect(r.candidates[0].domain).toBe('rival.com');});
