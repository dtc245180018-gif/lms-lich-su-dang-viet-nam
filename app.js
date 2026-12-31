'use strict';
const app=document.querySelector('#app');
const logout=document.querySelector('#exit');
const titles=['Sự ra đời của Đảng','Phong trào cách mạng 1930–1945','Xây dựng chính quyền và kháng chiến','Cách mạng Việt Nam 1954–1975','Đất nước sau thống nhất','Công cuộc đổi mới'];
const adminPage = document.body.dataset.role === "admin";
let bank,record={},storageKey,lesson=0,position=0;
const el=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
function button(label,fn,cls){const b=el('button',label,cls);b.type='button';b.onclick=fn;return b}
const service = 'https://su-hoc-lms-online.vercel.app/api/lms';
let token, account, revision, pending=false, saving=null, timer, blocked=false;
const footer=document.querySelector('footer');
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function request(action,data={}) {
  const response=await fetch(service,{
    method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify({action,...data})
  });
  const result=await response.json();
  if(!response.ok)throw Object.assign(new Error(result.error||'Không thể kết nối máy chủ.'),{status:response.status});
  return result;
}
function rememberDraft(){
  try{localStorage.setItem(storageKey,JSON.stringify({revision,record}))}catch{}
}
function save(){
  if(adminPage || blocked)return;
  pending=true;rememberDraft();footer.textContent='Đang đồng bộ bài làm…';
  clearTimeout(timer);timer=setTimeout(flush,450);
}
async function flush(){
  clearTimeout(timer);
  if(saving)return saving;
  if(!pending || blocked)return !blocked;
  saving=(async()=>{
    while(pending){
      pending=false;
      try{
        const result=await request('save',{revision,record});
        revision=result.revision;
        if(pending)rememberDraft();
        else {try{localStorage.removeItem(storageKey)}catch{}}
      }catch(e){
        pending=true;
        blocked=e.status===401 || e.status===409;
        footer.replaceChildren(el('span',e.message+' '),button(blocked?'Đăng nhập lại':'Thử đồng bộ lại',blocked?()=>location.reload():flush));
        if(blocked){app.inert=true;logout.textContent='Đăng nhập lại'}
        return false;
      }
    }
    footer.textContent='Đã đồng bộ bài làm · '+account.name;return true;
  })();
  try{return await saving}finally{saving=null}
}
window.addEventListener('online',()=>{if(pending&&!blocked)flush()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&pending)flush()});
window.addEventListener('beforeunload',e=>{if((pending||saving)&&!blocked){e.preventDefault();e.returnValue=''}});
document.querySelector('#login').onsubmit=async e=>{
  e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),msg=document.querySelector('#error');
  b.disabled=true;msg.textContent='Đang đăng nhập…';
  try{
    const session=await request('login',{username:f.user.value,password:f.pass.value,role:adminPage?'admin':'student'});
    const course=await fetch('./course.json');if(!course.ok)throw Error('Không tải được học phần.');
    const [,iv,data]=await course.json();
    const key=await crypto.subtle.importKey('raw',bytes(session.bankKey),'AES-GCM',false,['decrypt']);
    bank=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv)},key,bytes(data))));
    token=session.token;account=session.user;record=session.record;revision=session.revision;
    storageKey='su-hoc-online:'+account.id;
    if(!adminPage){
      let draft,legacy;
      try{
        draft=JSON.parse(localStorage.getItem(storageKey));
        if(account.username==='hoc vien'&&!revision)legacy=JSON.parse(localStorage.getItem('su-hoc:7tDeq+epy9/6t1o1lmImeg==:hocvien'));
      }catch{}
      if(draft && draft.revision===revision){record=draft.record;save()}
      else if(!draft && legacy && Object.keys(legacy).length){record=legacy;save()}
      else if(draft){footer.textContent='Đã tải bản trên máy chủ. Bản nháp cũ trên thiết bị thuộc phiên trước.'}
    }
    f.reset();logout.hidden=false;document.querySelector('header > span').textContent=account.name;showPortal();
  }catch(err){msg.textContent=err.message||'Chưa đăng nhập được. Hãy kiểm tra kết nối.'}finally{b.disabled=false}
};
logout.onclick=async()=>{if(blocked || await flush())location.reload()};
document.querySelector('.brand').onclick=e=>{if(bank){e.preventDefault();showPortal()}};
let mode = 'practice';
let archived = null;
const modes = {practice: 'Luyện tập', exam: 'Thi thử'};
const slot = (i, m = mode) => m === 'practice' ? String(i) : 'exam-' + i;
const state = () => archived || record[slot(lesson)];
const grade = st => (10 * st.score / st.total).toLocaleString('vi-VN', {minimumFractionDigits:1, maximumFractionDigits:2}) + '/10';
function newAttempt(previous) {
  const ids = bank[lesson].filter(q => mode === 'practice' || q.type !== 'missing').map(q => q.n);
  if (mode === 'exam') {
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    if (ids.every((id, i) => id === (previous?.order?.[i] ?? bank[lesson].filter(q => q.type !== 'missing')[i].n))) {
      [ids[0], ids[1]] = [ids[1], ids[0]];
    }
  }
  const history = previous?.history || [];
  if (previous?.done) {
    const {history: older, ...finished} = previous;
    history.push(finished);
  }
  return {answers:{}, at:0, done:false, order:ids, history};
}
function orderedQuestions() {
  const qs = bank[lesson];
  const byId = new Map(qs.map(q => [q.n, q]));
  return state().order ? state().order.map(id => byId.get(id)) : qs;
}
function openLesson(i) {
  lesson=i; archived=null;
  record[slot(i)] ??= newAttempt();
  save();
  position=state().at;
  if (state().done) results(); else draw();
}
function restart() {
  archived=null;
  record[slot(lesson)] = newAttempt(record[slot(lesson)]);
  go(0);
}
function hasAnswer(q, a) {
  return q.type === 'fill' ? !!norm(a) : Array.isArray(a) && a.some(v => Number.isInteger(v) && v >= 0);
}
function outcome(q,a) {
  if (q.type === 'missing') return 'Thiếu nội dung';
  return correct(q,a) ? 'Đúng' : hasAnswer(q,a) ? 'Sai' : 'Bỏ trống';
}
function results() {
  const attempt = state(), qs = orderedQuestions(), st = stats(lesson, attempt);
  const heading = el('section', null, 'hero');
  heading.append(el('div', modes[mode] + ' · Bài ' + (lesson+1), 'eyebrow'), el('h1', grade(st)), el('p', st.score + '/' + st.total + ' câu đúng · Mỗi câu có trọng số bằng nhau.'));
  const panel = el('section', null, 'panel');
  panel.append(el('h2','Xem lại bài làm'));
  for (const name of ['Sai','Bỏ trống','Đúng']) {
    const items = qs.map((q,i) => ({q,i})).filter(({q}) => outcome(q,attempt.answers[q.n]) === name);
    const group = el('details',null,'row');
    group.open = name === 'Sai' && items.length > 0;
    group.append(el('summary',name + ' (' + items.length + ')'));
    const links = el('div',null,'chips');
    for (const {i} of items) links.append(button('Câu '+(i+1),()=>go(i)));
    group.append(links); panel.append(group);
  }
  const actions=el('div',null,'bar');
  actions.append(button('← Danh sách bài',home));
  if (!archived) actions.append(button(mode==='exam'?'Thi lượt mới':'Luyện tập lại',restart,'primary'));
  const history = record[slot(lesson)].history || [];
  if(history.length){
    const label=el('label','Lượt đã nộp');const list=el('select');
    history.forEach((a,i)=>list.add(new Option('Lượt '+(i+1)+' · '+grade(stats(lesson,a)),i)));
    const current=record[slot(lesson)];
    if(current.done)list.add(new Option('Lượt '+(history.length+1)+' · '+grade(stats(lesson,current)),history.length));
    list.value=String(archived?history.indexOf(archived):history.length);
    list.onchange=()=>{archived=history[Number(list.value)]||null;results()};
    label.append(list);panel.prepend(label);
  }
  panel.append(actions);app.replaceChildren(heading,panel);window.scrollTo(0,0);
}
const norm=s=>String(s??'').normalize('NFC').trim().toLocaleLowerCase('vi').replace(/[.!]+$/,'').trim().replace(/\s+/g,' ');
function complete(q,a){if(q.type==='missing')return false;if(q.type==='fill')return !!norm(a);return Array.isArray(a)&&a.length===q.key.length&&Array.from(a).every(x=>Number.isInteger(x)&&x>=0)}
function correct(q,a){if(!complete(q,a))return false;if(q.type==='fill')return norm(a)===norm(q.key);return q.type==='choice'?q.key.every(x=>a.includes(x)):q.key.every((x,i)=>a[i]===x)}
function stats(i,attempt=record[slot(i)]){const qs=bank[i].filter(q=>q.type!=='missing'),answers=attempt?.answers||{};return {total:qs.length,count:qs.filter(q=>complete(q,answers[q.n])).length,score:qs.filter(q=>correct(q,answers[q.n])).length}}
function home(){archived=null;app.replaceChildren();const hero=el('section',null,'hero');hero.append(el('div','HỌC PHẦN LỊCH SỬ','eyebrow'),el('h1','Lịch sử Đảng Cộng sản Việt Nam'),el('div','6 bài học  ·  247 câu ôn tập'),el('div',null,'rings'));const head=el('div',null,'sectiontitle');head.append(el('h2','Danh sách bài học'),el('small','Tiến độ đồng bộ theo tài khoản','sub'));const grid=el('div',null,'grid');
 const tabs=el('div',null,'bar');
 for(const [key,title] of Object.entries(modes)){
   const tab=button(title,()=>{mode=key;home()},mode===key?'primary':'');
   tab.setAttribute('aria-pressed',String(mode===key));tabs.append(tab);
 }
 const info=el('p',mode==='exam'?'Mỗi lượt thi mới có thứ tự câu hỏi ngẫu nhiên.':'Các câu hỏi giữ thứ tự trong tài liệu.','sub');
 bank.forEach((qs,i)=>{const s=stats(i),done=record[slot(i)]?.done;const card=button('',()=>openLesson(i),'tile');const progress=el('progress');progress.max=s.total;progress.value=s.count;progress.setAttribute('aria-label','Tiến độ bài '+(i+1));card.append(el('span','BÀI '+String(i+1).padStart(2,'0'),'tag'),el('h3',titles[i]),el('span',done?'Kết quả '+grade(s):s.count+' / '+s.total+' câu đã trả lời','sub'),progress);grid.append(card)});app.append(hero,head,tabs,info,grid);window.scrollTo(0,0)}
function ask(title,detail,action,label){const d=el('dialog');const bar=el('div',null,'bar');bar.append(button('Quay lại',()=>d.close()),button(label,()=>{d.close();action()},'primary'));d.append(el('h2',title),el('p',detail),bar);d.onclose=()=>d.remove();document.body.append(d);d.showModal()}
function go(i){position=i;if(!state().done){state().at=i;save()}draw();window.scrollTo(0,0)}
function draw(){
 const qs=orderedQuestions(),q=qs[position],s=state(),a=s.answers[q.n],frozen=s.done;
 app.replaceChildren();const top=el('div',null,'bar');top.append(button('← Danh sách bài',home),el('strong',modes[mode]+' · Bài '+(lesson+1)+' · '+titles[lesson]));const layout=el('div',null,'layout'),p=el('section',null,'panel'),side=el('aside',null,'side');app.append(top,layout);layout.append(p,side);
 const typeLabel={choice:'Chọn '+q.key?.length+' đáp án',fill:'Điền từ',tf:'Đúng / Sai',match:'Kéo thả ghép cặp',classify:'Kéo thả phân nhóm',missing:'Thiếu nội dung'};
 p.append(el('span','CÂU '+(position+1)+' / '+qs.length+'   ·   '+typeLabel[q.type],'tag'),el('h2',q.prompt));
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
 if (frozen && q.type !== 'missing') {
   const review = el('div', null, 'review');
   review.append(el('b', 'Kết quả câu này · ' + outcome(q, a)));
   if (q.labels) {
     q.labels.forEach((label, i) => {
       const selected = q.options[a?.[i]] ?? 'Bỏ trống';
       review.append(el('p', label), el('div', 'Bạn chọn: ' + selected), el('div', 'Đáp án đúng: ' + q.options[q.key[i]]));
     });
   } else {
     const yours = q.type === 'fill' ? a : a?.map(i => q.options[i]).join(' • ');
     const solution = q.type === 'fill' ? q.key : q.key.map(i => q.options[i]).join(' • ');
     review.append(el('p', 'Bạn trả lời: ' + (yours || 'Bỏ trống')), el('p', 'Đáp án đúng: ' + solution));
   }
   p.append(review);
 }
 p.append(status);const actions=el('div',null,'bar');p.append(actions);const prev=button('← Câu trước',()=>go(position-1));prev.disabled=!position;actions.append(prev);if(position<qs.length-1)actions.append(button('Câu tiếp →',()=>go(position+1),'primary'));else actions.append(button(frozen?'Danh sách bài':'Nộp bài',frozen?home:submit,'primary'));
 function submit(){const st=stats(lesson);ask('Nộp bài '+(lesson+1)+'?', 'Bạn đã trả lời đủ '+st.count+'/'+st.total+' câu. Các câu bỏ trống được tính 0 điểm.',()=>{s.done=true;save();results();window.scrollTo(0,0)},'Nộp và xem điểm')}
 function nav(){const st=stats(lesson,s);side.replaceChildren(el('h3',frozen?'Kết quả bài học':'Phiếu trả lời'),el('p',frozen?grade(st)+' · '+st.score+'/'+st.total+' câu đúng':st.count+' / '+st.total+' câu đã trả lời'));const nums=el('div',null,'numbers');qs.forEach((item,i)=>{const b=button(String(i+1),()=>go(i));if(complete(item,s.answers[item.n]))b.classList.add('answered');if(position===i)b.classList.add('current');b.setAttribute('aria-label','Câu '+(i+1));nums.append(b)});side.append(nums);const foot=el('div',null,'bar');foot.append(frozen?button('Xem bảng điểm',results):button('Nộp bài',submit));side.append(foot);
 if(!frozen && s.history?.length) foot.append(button('Xem lượt trước',()=>{archived=s.history.at(-1);results()}));
 }
 nav()
}

function showPortal(){if(adminPage)adminDashboard();else home()}
