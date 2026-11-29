require('dotenv').config({path:require('path').join(__dirname,'..','.env')});
const express=require('express');const cors=require('cors');const helmet=require('helmet');const rate=require('express-rate-limit');
const app=express();app.use(helmet());app.use(cors({origin:process.env.CLIENT_URL}));app.use(express.json({limit:'100kb'}));
app.use('/api',rate({windowMs:60000,limit:120}));app.use('/api',require('./routes'));
app.use((e,q,s,n)=>{console.error(e.message);s.status(500).json({success:false,message:'Server error'});});
module.exports=app;
if(require.main===module){if(!process.env.JWT_SECRET){console.error('JWT_SECRET missing');process.exit(1);}app.listen(process.env.PORT||5000,()=>console.log('SEOVISTA API on',process.env.PORT||5000));}
