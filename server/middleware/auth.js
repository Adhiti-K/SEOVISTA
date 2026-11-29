const jwt=require('jsonwebtoken');
module.exports=(req,res,next)=>{const t=(req.headers.authorization||'').replace('Bearer ','');
try{req.user=jwt.verify(t,process.env.JWT_SECRET);next();}catch{res.status(401).json({success:false,message:'Unauthorized'});}};
