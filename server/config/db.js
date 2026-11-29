require('dotenv').config({path:require('path').join(__dirname,'..','..','.env')});
const {Pool}=require('pg');
module.exports=new Pool({host:process.env.DATABASE_HOST,port:process.env.DATABASE_PORT,user:process.env.DATABASE_USER,password:process.env.DATABASE_PASSWORD,database:process.env.DATABASE_NAME});
