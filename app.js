'use strict';
const app=document.querySelector('#app');
const logout=document.querySelector('#exit');
const titles=['Sự ra đời của Đảng','Phong trào cách mạng 1930–1945','Xây dựng chính quyền và kháng chiến','Cách mạng Việt Nam 1954–1975','Đất nước sau thống nhất','Công cuộc đổi mới'];
const adminPage = document.body.dataset.role === "admin";
let bank,record={},storageKey,lesson=0,position=0;
const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
function button(label,fn,cls){const b=el('button',label,cls);b.type='button';b.onclick=fn;return b}
function save(){try{localStorage.setItem(storageKey,JSON.stringify(record))}catch{document.querySelector('footer').textContent='Trình duyệt chưa lưu được tiến độ. Hãy giữ trang này mở.'}}
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
document.querySelector('#login').onsubmit=async e=>{
 e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),msg=document.querySelector('#error');b.disabled=true;msg.textContent='Đang mở học phần…';
 try{
  const response=await fetch(adminPage ? './admin-course.json' : './course.json');if(!response.ok)throw Error('load');
  const [salt,iv,data]=await response.json();const username=f.user.value.trim().toLowerCase();
  const secret=await crypto.subtle.importKey('raw',new TextEncoder().encode(username+'\0'+f.pass.value),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(salt),iterations:600000,hash:'SHA-256'},secret,{name:'AES-GCM',length:256},false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv)},key,bytes(data));
  bank=JSON.parse(new TextDecoder().decode(plain));storageKey='su-hoc:7tDeq+epy9/6t1o1lmImeg==:hocvien';
  try{record=JSON.parse(localStorage.getItem(storageKey))||{}}catch{record={}}
  f.reset();logout.hidden=false;showPortal()
 }catch(err){msg.textContent=err.name==='OperationError'?'Tài khoản hoặc mật khẩu chưa đúng.':'Chưa mở được học phần. Hãy kiểm tra kết nối và tải lại trang.'}finally{b.disabled=false}
};
logout.onclick=()=>location.reload();
document.querySelector('.brand').onclick=e=>{if(bank){e.preventDefault();showPortal()}};
const state=()=>record[lesson];
const norm=s=>String(s??'').normalize('NFC').trim().toLocaleLowerCase('vi').replace(/[.!]+$/,'').trim().replace(/\s+/g,' ');
function complete(q,a){if(q.type==='missing')return false;if(q.type==='fill')return !!norm(a);return Array.isArray(a)&&a.length===q.key.length&&Array.from(a).every(x=>Number.isInteger(x)&&x>=0)}
function correct(q,a){if(!complete(q,a))return false;if(q.type==='fill')return norm(a)===norm(q.key);return q.type==='choice'?q.key.every(x=>a.includes(x)):q.key.every((x,i)=>a[i]===x)}
function stats(i){const qs=bank[i].filter(q=>q.type!=='missing'),answers=record[i]?.answers||{};return {total:qs.length,count:qs.filter(q=>complete(q,answers[q.n])).length,score:qs.filter(q=>correct(q,answers[q.n])).length}}
function home(){app.replaceChildren();const hero=el('section',null,'hero');hero.append(el('div','HỌC PHẦN LỊCH SỬ','eyebrow'),el('h1','Lịch sử Đảng Cộng sản Việt Nam'),el('div','6 bài học  ·  247 câu ôn tập'),el('div',null,'rings'));const head=el('div',null,'sectiontitle');head.append(el('h2','Danh sách bài học'),el('small','Tiến độ lưu trên trình duyệt này','sub'));const grid=el('div',null,'grid');
 bank.forEach((qs,i)=>{const s=stats(i),done=record[i]?.done;const card=button('',()=>{lesson=i;record[i]??={answers:{},at:0,done:false};position=record[i].at;draw()},'tile');const progress=el('progress');progress.max=s.total;progress.value=s.count;progress.setAttribute('aria-label','Tiến độ bài '+(i+1));card.append(el('span','BÀI '+String(i+1).padStart(2,'0'),'tag'),el('h3',titles[i]),el('span',done?'Kết quả '+s.score+'/'+s.total:s.count+' / '+s.total+' câu đã trả lời','sub'),progress);grid.append(card)});app.append(hero,head,grid);window.scrollTo(0,0)}
function ask(title,detail,action,label){const d=el('dialog');const bar=el('div',null,'bar');bar.append(button('Quay lại',()=>d.close()),button(label,()=>{d.close();action()},'primary'));d.append(el('h2',title),el('p',detail),bar);d.onclose=()=>d.remove();document.body.append(d);d.showModal()}
function go(i){position=i;state().at=i;save();draw();window.scrollTo(0,0)}
function draw(){
 const qs=bank[lesson],q=qs[position],s=state(),a=s.answers[q.n],frozen=s.done;
 app.replaceChildren();const top=el('div',null,'bar');top.append(button('← Danh sách bài',home),el('strong','Bài '+(lesson+1)+' · '+titles[lesson]));const layout=el('div',null,'layout'),p=el('section',null,'panel'),side=el('aside',null,'side');app.append(top,layout);layout.append(p,side);
 const typeLabel={choice:'Chọn '+q.key?.length+' đáp án',fill:'Điền từ',tf:'Đúng / Sai',match:'Kéo thả ghép cặp',classify:'Kéo thả phân nhóm',missing:'Thiếu nội dung'};
 p.append(el('span','CÂU '+q.n+' / '+qs.length+'   ·   '+typeLabel[q.type],'tag'),el('h2',q.prompt));
 const status=el('p',null,'sub');status.setAttribute('role','status');
 function update(value){s.answers[q.n]=value;save();nav()}
 if(q.type==='choice'){
  q.options.forEach((opt,i)=>{const row=el('label',null,'answer'),input=el('input');input.type=q.key.length===1?'radio':'checkbox';input.name='choice';input.checked=a?.includes(i)||false;input.disabled=frozen;input.onchange=()=>{const prev=s.answers[q.n]||[];if(input.type==='checkbox'&&input.checked&&prev.length>=q.key.length){input.checked=false;status.textContent='Hãy bỏ một lựa chọn trước khi chọn thêm.';return}status.textContent='';update(input.type==='radio'?[i]:input.checked?[...prev,i]:prev.filter(v=>v!==i))};row.append(input,el('span',String.fromCharCode(65+i)+'. '+opt));p.append(row)})
 }else if(q.type==='fill'){const label=el('label','Cụm từ còn thiếu'),field=el('input');field.value=a||'';field.disabled=frozen;field.oninput=()=>update(field.value);label.append(field);p.append(label)}
 else if(q.labels){
  const selections=[],grouped=q.type==='classify',tf=q.type==='tf';
  function assign(row,val){if(frozen)return;const arr=Array.from(s.answers[q.n]||Array(q.labels.length).fill(-1));arr[row]=val;update(arr);selections[row].value=String(val);if(grouped)paintGroups()}
  let paintGroups=()=>{};
  if(!tf&&!frozen){p.append(el('p',grouped?'Kéo từng thẻ vào nhóm phù hợp, hoặc chọn nhóm trong danh sách.':'Kéo đáp án vào ô tương ứng, hoặc chọn từ danh sách.','sub'));const chips=el('div',null,'chips'),zones=[];p.append(chips);
   function chip(txt,i){const c=el('span',txt,'chip answer');c.draggable=true;c.ondragstart=e=>e.dataTransfer.setData('text/plain',String(i));return c}
   if(grouped){q.options.forEach((name,i)=>{const z=el('div',null,'row');z.ondragover=e=>e.preventDefault();z.ondrop=e=>{e.preventDefault();const v=e.dataTransfer.getData('text/plain');if(/^\d+$/.test(v)&&+v<q.labels.length)assign(+v,i)};p.append(z);zones.push(z)});paintGroups=()=>{chips.replaceChildren();zones.forEach((z,i)=>z.replaceChildren(el('b',q.options[i])));q.labels.forEach((l,i)=>(zones[s.answers[q.n]?.[i]]||chips).append(chip(l,i)))};paintGroups()}
   else q.options.forEach((l,i)=>chips.append(chip(l,i)))
  }
  q.labels.forEach((txt,i)=>{const row=el('div',null,'row');const label=el('label',txt);const sel=el('select');sel.disabled=frozen;sel.add(new Option('Chọn đáp án…','-1'));q.options.forEach((v,j)=>sel.add(new Option(v,String(j))));sel.value=String(a?.[i]??-1);selections.push(sel);sel.onchange=()=>assign(i,Number(sel.value));if(!grouped&&!tf&&!frozen){row.ondragover=e=>e.preventDefault();row.ondrop=e=>{e.preventDefault();const v=e.dataTransfer.getData('text/plain');if(/^\d+$/.test(v)&&+v<q.options.length)assign(i,+v)}}label.append(sel);row.append(label);p.append(row)})
 }
 if(frozen&&q.type!=='missing'){const note=el('div',null,'review');note.append(el('b',correct(q,a)?'Trả lời đúng':complete(q,a)?'Trả lời chưa đúng':'Chưa trả lời'));if(q.labels)q.labels.forEach((l,i)=>note.append(el('p',l+' → '+q.options[q.key[i]])));else note.append(el('p','Đáp án đúng: '+(q.type==='fill'?q.key:q.key.map(i=>q.options[i]).join(' • '))));p.append(note)}
 p.append(status);const actions=el('div',null,'bar');p.append(actions);const prev=button('← Câu trước',()=>go(position-1));prev.disabled=!position;actions.append(prev);if(position<qs.length-1)actions.append(button('Câu tiếp →',()=>go(position+1),'primary'));else actions.append(button(frozen?'Danh sách bài':'Nộp bài',frozen?home:submit,'primary'));
 function submit(){const st=stats(lesson);ask('Nộp bài '+(lesson+1)+'?', 'Bạn đã trả lời đủ '+st.count+'/'+st.total+' câu. Các câu bỏ trống được tính 0 điểm.',()=>{s.done=true;save();draw();window.scrollTo(0,0)},'Nộp và xem điểm')}
 function nav(){const st=stats(lesson);side.replaceChildren(el('h3',frozen?'Kết quả bài học':'Phiếu trả lời'),el('p',frozen?st.score+' / '+st.total+' câu đúng':st.count+' / '+st.total+' câu đã trả lời'));const nums=el('div',null,'numbers');qs.forEach((item,i)=>{const b=button(String(item.n),()=>go(i));if(complete(item,s.answers[item.n]))b.classList.add('answered');if(position===i)b.classList.add('current');b.setAttribute('aria-label','Câu '+item.n);nums.append(b)});side.append(nums);const foot=el('div',null,'bar');foot.append(frozen?button('Làm lại bài',()=>ask('Làm lại bài học?','Lượt mới sẽ thay thế kết quả của bài này trên trình duyệt.',()=>{record[lesson]={answers:{},done:false,at:0};go(0)},'Bắt đầu lại')):button('Nộp bài',submit));side.append(foot)}
 nav()
}

function showPortal(){if(adminPage)adminDashboard();else home()}
