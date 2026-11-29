process.env.JWT_SECRET='test';
jest.mock('../config/db',()=>({query:jest.fn()}));
const db=require('../config/db');const request=require('supertest');const bcrypt=require('bcryptjs');const app=require('../server');
beforeEach(()=>db.query.mockReset());
test('register validates input',async()=>{const r=await request(app).post('/api/auth/register').send({name:'a',email:'bad',password:'short'});expect(r.status).toBe(400);});
test('register returns token, no password hash',async()=>{db.query.mockResolvedValueOnce({rows:[{id:1,name:'A',email:'a@b.co'}]});const r=await request(app).post('/api/auth/register').send({name:'A',email:'a@b.co',password:'longenough'});expect(r.status).toBe(200);expect(r.body.data.token).toBeTruthy();expect(JSON.stringify(r.body)).not.toMatch(/hash/);});
test('duplicate email is 409',async()=>{db.query.mockRejectedValueOnce({code:'23505'});const r=await request(app).post('/api/auth/register').send({name:'A',email:'a@b.co',password:'longenough'});expect(r.status).toBe(409);});
test('login success and wrong password',async()=>{const h=await bcrypt.hash('longenough',4);db.query.mockResolvedValue({rows:[{id:1,name:'A',email:'a@b.co',password_hash:h}]});
expect((await request(app).post('/api/auth/login').send({email:'a@b.co',password:'longenough'})).status).toBe(200);expect((await request(app).post('/api/auth/login').send({email:'a@b.co',password:'nope'})).status).toBe(401);});
