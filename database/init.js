require('dotenv').config({path:require('path').join(__dirname,'..','.env')});
const {Client}=require('pg');const fs=require('fs');const path=require('path');
const c=(db)=>new Client({host:process.env.DATABASE_HOST,port:process.env.DATABASE_PORT,user:process.env.DATABASE_USER,password:process.env.DATABASE_PASSWORD,database:db});
(async()=>{const name=process.env.DATABASE_NAME||'seovista_db';
if(!/^[a-zA-Z0-9_]+$/.test(name)){console.error('Invalid DATABASE_NAME');process.exit(1);}
try{const a=c('postgres');await a.connect();
const r=await a.query('SELECT 1 FROM pg_database WHERE datname=$1',[name]);
if(!r.rowCount){await a.query(`CREATE DATABASE "${name}"`);console.log('Created database',name);}else console.log('Database exists');
await a.end();const d=c(name);await d.connect();
await d.query(fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8'));await d.end();
console.log('Schema applied (existing data untouched).');}
catch(e){console.error('DB init failed:',e.message);process.exit(1);}})();
