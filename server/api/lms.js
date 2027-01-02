import {get, put, BlobPreconditionFailedError} from '@vercel/blob';
import {scrypt, randomBytes, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {SignJWT, jwtVerify} from 'jose';

const derive = promisify(scrypt);
const origin = 'https://dtc245180018-gif.github.io';
const settings = {access:'private', contentType:'application/json'};
const userFile = 'accounts.json';
const signature = () => new TextEncoder().encode(process.env.LMS_SESSION_KEY);
const reject = (status,message) => {throw Object.assign(new Error(message),{status})};
async function read(path,initial) {
  const blob = await get(path,{access:'private',useCache:false});
  return blob ? {value:await new Response(blob.stream).json(),etag:blob.blob.etag} : {value:initial,etag:null};
}
async function write(path,value,etag) {
  try {
    const result = await put(path,JSON.stringify(value),{...settings,allowOverwrite:!!etag,...(etag?{ifMatch:etag}:{})});
    return result.etag;
  } catch(e) {
    if(e instanceof BlobPreconditionFailedError || /already exists|precondition/i.test(e.message))
      reject(409,'Dữ liệu đã thay đổi trên thiết bị khác. Hãy đăng nhập lại để tải bản mới.');
    throw e;
  }
}
const visible = ({id,username,name,active})=>({id,username,name,active});
const validPassword = pw=>typeof pw==='string' && pw.length>=8 && pw.length<=128;
const progressPath = id=>'progress/'+id+'.json';
async function sessionData(account){
  const progress=account.role==='admin'?{value:{},etag:null}:await read(progressPath(account.id),{});
  const course=await read('content/course-v1.json',null);
  if(!course.value)reject(503,'Học phần tạm thời chưa sẵn sàng.');
  return {user:visible(account),record:progress.value,revision:progress.etag,course:course.value};
}
export default async function handler(req,res) {
  res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Vary','Origin');
  res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  res.setHeader('Cache-Control','private, no-store');
  if(req.method==='OPTIONS')return res.status(204).end();
  if(req.method!=='POST')return res.status(405).end();
  try {
    if(req.headers.origin && req.headers.origin!==origin)reject(403,'Nguồn truy cập không hợp lệ.');
    const body=req.body||{};
    const db=await read(userFile,JSON.parse(process.env.LMS_BOOTSTRAP));
    const users=db.value;
    if(body.action==='login'){
      const username=String(body.username||'').trim().toLowerCase();
      const account=users.find(u=>u.username===username);
      const bad=()=>reject(401,'Tài khoản hoặc mật khẩu chưa đúng, hoặc tài khoản đã bị khóa.');
      if(typeof body.password!=='string'||body.password.length>128)bad();
      if(account?.until>Date.now())reject(429,'Đăng nhập sai nhiều lần. Vui lòng thử lại sau 10 phút.');
      const computed=await derive(body.password,account?.salt||'unknown-account',64);
      if(!account || !account.active || account.role!==body.role)bad();
      if(!timingSafeEqual(computed,Buffer.from(account.hash,'hex'))){
        account.fails=(account.until && account.until<=Date.now()?0:account.fails||0)+1;
        if(account.fails>=8)account.until=Date.now()+600000;
        await write(userFile,users,db.etag);bad();
      }
      if(account.fails){delete account.fails;delete account.until;await write(userFile,users,db.etag)}
      const token=await new SignJWT({v:account.version}).setProtectedHeader({alg:'HS256'}).setSubject(account.id).setIssuedAt().setExpirationTime('12h').sign(signature());
      return res.json({token,...await sessionData(account)});
    }
    let claims;
    try {claims=(await jwtVerify((req.headers.authorization||'').replace(/^Bearer /,''),signature(),{algorithms:['HS256']})).payload}
    catch{reject(401,'Phiên đã hết hạn. Hãy đăng nhập lại.')}
    const actor=users.find(u=>u.id===claims.sub && u.active && u.version===claims.v);
    if(!actor)reject(401,'Tài khoản hoặc phiên đăng nhập đã thay đổi.');
    if(body.action==='resume'){
      if(actor.role!==body.role)reject(403,'Phiên không phù hợp với trang này.');
      return res.json(await sessionData(actor));
    }
    if(body.action==='save' && actor.role==='student'){
      if(!body.record||typeof body.record!=='object'||Array.isArray(body.record)||
        !Object.keys(body.record).every(k=>/^(exam-)?[0-5]$/.test(k))||
        !Object.values(body.record).every(a=>a&&typeof a.answers==='object'&&a.answers!==null))reject(400,'Dữ liệu bài làm không hợp lệ.');
      const revision=await write(progressPath(actor.id),body.record,body.revision);
      return res.json({revision});
    }
    if(actor.role!=='admin')reject(403,'Chức năng dành cho quản trị viên.');
    const students=users.filter(u=>u.role==='student');
    if(body.action==='list')return res.json({students:students.map(visible)});
    if(body.action==='create'){
      const username=String(body.username||'').trim().toLowerCase(),name=String(body.name||'').trim();
      if(!/^[a-z0-9][a-z0-9._ -]{1,47}$/.test(username)||!name||name.length>100||!validPassword(body.password))
        reject(400,'Nhập họ tên, tài khoản 2–48 ký tự và mật khẩu 8–128 ký tự.');
      if(users.some(u=>u.username===username))reject(409,'Tên tài khoản đã được sử dụng.');
      const salt=randomBytes(16).toString('hex');
      users.push({id:randomBytes(16).toString('hex'),name,username,role:'student',active:true,version:1,salt,hash:(await derive(body.password,salt,64)).toString('hex')});
    }else{
      const student=students.find(u=>u.id===body.id);
      if(!student)reject(404,'Không tìm thấy học viên.');
      if(body.action==='progress')return res.json({record:(await read(progressPath(student.id),{})).value});
      if(body.action==='reset' && validPassword(body.password)){
        student.salt=randomBytes(16).toString('hex');student.hash=(await derive(body.password,student.salt,64)).toString('hex');
        delete student.fails;delete student.until;
      }else if(body.action==='setActive' && typeof body.active==='boolean'){student.active=body.active}
      else reject(400,'Thao tác hoặc mật khẩu không hợp lệ.');
      student.version++;
    }
    await write(userFile,users,db.etag);
    return res.json({students:users.filter(u=>u.role==='student').map(visible)});
  }catch(err){
    if(!err.status)console.error(err.name,String(err.message).slice(0,180));
    return res.status(err.status||500).json({error:err.status?err.message:'Máy chủ chưa xử lý được yêu cầu. Hãy thử lại.'});
  }
}
