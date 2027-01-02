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
async function request(action,data={}) {
  const response=await fetch(service,{
    method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify({action,...data})
  });
  const result=await response.json();
  if(!response.ok)throw Object.assign(new Error(result.error||'Không thể kết nối máy chủ.'),{status:response.status});
  return result;
}
let syncedRecord={};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function mergeAttempts(base,local,remote){
  if(equal(local,remote)||equal(remote,base))return local;
  if(equal(local,base))return remote;
  if(!local||!remote||local.done||remote.done||base?.done)return null;
  if(!equal(local.order,remote.order)||!equal(local.history,remote.history))return null;
  const answers={...remote.answers};
  for(const key of Object.keys(local.answers)){
    const before=base?.answers?.[key], here=local.answers[key], there=remote.answers[key];
    if(equal(here,before))continue;
    if(!equal(there,before)&&!equal(here,there))return null;
    answers[key]=here;
  }
  return {...local,answers};
}
async function reconcile(base,local,remote){
  const merged={...remote};
  for(const key of Object.keys(local)){
    let value=mergeAttempts(base?.[key],local[key],remote[key]);
    if(value===null){
      const name=(key.startsWith('exam-')?'Thi thử':'Luyện tập')+' · Bài '+(Number(key.split('-').pop())+1);
      value=await new Promise(resolve=>{
        const dialog=el('dialog'),actions=el('div',null,'bar');
        function choose(attempt){dialog.close();dialog.remove();resolve(attempt)}
        actions.append(button('Giữ bản máy chủ',()=>choose(remote[key])),button('Giữ bài trên tab này',()=>choose(local[key]),'primary'));
        dialog.append(el('h2',name),el('p','Hai bản của bài này có thay đổi trùng nhau. Chọn bản muốn giữ để tiếp tục.'),actions);
        dialog.oncancel=e=>e.preventDefault();document.body.append(dialog);dialog.showModal();
      });
    }
    if(value!==undefined)merged[key]=value;
  }
  return merged;
}
function updateAfterMerge(){
  let view;
  try{view=JSON.parse(sessionStorage.getItem(viewKey))}catch{}
  if(view?.page==='scores')scoreboard();
  else if(['draw','results'].includes(view?.page)&&record[slot(lesson)]){
    archived=record[slot(lesson)].history?.[view.index]||null;
    position=Math.min(position,orderedQuestions().length-1);
    if(state().done && view.page==='results')results();else draw();
  }else home();
}
function rememberDraft(){
  try{localStorage.setItem(storageKey,JSON.stringify({revision,record,base:syncedRecord}))}catch{}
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
        const snapshot=structuredClone(record);
        if(equal(snapshot,syncedRecord)){
          try{localStorage.removeItem(storageKey)}catch{}
          continue;
        }
        const result=await request('save',{revision,record:snapshot});
        syncedRecord=snapshot;
        revision=result.revision;
        if(pending)rememberDraft();
        else {try{localStorage.removeItem(storageKey)}catch{}}
      }catch(e){
        pending=true;
        if(e.status===409){
          try{
            const latest=await request('resume',{role:'student'});
            app.inert=true;
            try{record=await reconcile(syncedRecord,record,latest.record)}finally{app.inert=false}
            syncedRecord=structuredClone(latest.record);revision=latest.revision;
            rememberDraft();updateAfterMerge();continue;
          }catch(refreshError){e=refreshError}
        }
        blocked=e.status===401;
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
const sessionKey='su-hoc-lms-session-'+(adminPage?'admin':'student');
const viewKey=sessionKey+'-view';
function rememberView(page){
  try{
    if(!page){sessionStorage.removeItem(viewKey);return}
    const index=archived ? record[slot(lesson)]?.history?.indexOf(archived) : -1;
    sessionStorage.setItem(viewKey,JSON.stringify({page,mode,lesson,position,index}));
  }catch{}
}
async function installSession(session){
    bank=session.course;
    token=session.token||token;account=session.user;record=session.record;revision=session.revision;
    syncedRecord=structuredClone(session.record);
    storageKey='su-hoc-online:'+account.id;
    if(!adminPage){
      let draft,legacy;
      try{
        draft=JSON.parse(localStorage.getItem(storageKey));
        if(account.username==='hoc vien'&&!revision)legacy=JSON.parse(localStorage.getItem('su-hoc:7tDeq+epy9/6t1o1lmImeg==:hocvien'));
      }catch{}
      if(draft && draft.revision===revision){record=draft.record;save()}
      else if(!draft && legacy && Object.keys(legacy).length){record=legacy;save()}
      else if(draft?.record){record=await reconcile(draft.base||{},draft.record,record);save()}
    }
  logout.hidden=false;
  document.querySelector('header > span').textContent=account.name;
}
function clearSession(){
  try{sessionStorage.removeItem(sessionKey);sessionStorage.removeItem(viewKey)}catch{}
  token=null;
}
async function restoreSession(){
  let view;
  try{token=sessionStorage.getItem(sessionKey);view=JSON.parse(sessionStorage.getItem(viewKey))}catch{}
  if(!token)return;
  const welcome=app.querySelector('.welcome'),loading=el('p','Đang mở lại phiên đăng nhập…','sub');
  welcome.style.display='none';app.append(loading);
  try{
    const session=await request('resume',{role:adminPage?'admin':'student'});
    await installSession(session);
    if(adminPage){adminDashboard(view?.page==='questions'?'questions':'students');return}
    mode=view?.mode==='exam'?'exam':'practice';
    if(view?.page==='scores'){scoreboard();return}
    if(['draw','results'].includes(view?.page) && bank[view.lesson] && record[slot(view.lesson)]){
      lesson=view.lesson;archived=record[slot(lesson)].history?.[view.index]||null;
      position=Math.min(Math.max(0,view.position||0),orderedQuestions().length-1);
      portalNavigation(mode);
      if(view.page==='results' && state().done)results();else draw();
      return;
    }
    home();
  }catch(err){
    if(err.status===401 || err.status===403)clearSession();
    welcome.style.display='';loading.remove();
    document.querySelector('#error').textContent=err.message;
  }
}
document.querySelector('#login').onsubmit=async e=>{
  e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),msg=document.querySelector('#error');
  b.disabled=true;msg.textContent='Đang đăng nhập…';
  try{
    const login=request('login',{username:f.user.value,password:f.pass.value,role:adminPage?'admin':'student'});
    f.pass.value='';
    const session=await login;
    f.reset();rememberView(null);await installSession(session);
    try{sessionStorage.setItem(sessionKey,token)}catch{}
    showPortal();
  }catch(err){msg.textContent=err.message||'Chưa đăng nhập được. Hãy kiểm tra kết nối.'}finally{b.disabled=false}
};
logout.onclick=async()=>{if(blocked || await flush()){clearSession();location.reload()}};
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
  rememberView('results');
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
function portalNavigation(section) {
  rememberView(section);
  let rail = document.querySelector('#portal-nav');
  if (!rail) {
    document.body.classList.add('portal');
    rail = el('aside', null, 'portal-nav');
    rail.id = 'portal-nav';
    const identity = el('div', null, 'identity');
    const initials = account.name.trim().split(/\s+/).slice(-2).map(word => word[0]).join('');
    identity.append(el('b',initials),el('strong',account.name),el('small',adminPage?'Quản trị viên':'Học viên'));
    const menu = el('nav');
    menu.setAttribute('aria-label','Điều hướng chính');
    const items = adminPage ? [
      ['students','♙','Tài khoản học viên',()=>adminDashboard('students')],
      ['questions','▤','Ngân hàng câu hỏi',()=>adminDashboard('questions')]
    ] : [
      ['practice','▤','Luyện tập',()=>{mode='practice';home()}],
      ['exam','◷','Thi thử',()=>{mode='exam';home()}],
      ['scores','▥','Kết quả học tập',scoreboard]
    ];
    for(const [id,icon,label,fn] of items){
      const link=button('',()=>{document.body.classList.remove('menu-open');toggle.setAttribute('aria-expanded','false');fn()});
      link.dataset.view=id;
      const mark=el('span',icon);mark.setAttribute('aria-hidden','true');
      link.append(mark,el('span',label));menu.append(link);
    }
    rail.append(el('div','SỬ HỌC LMS','wordmark'),identity,el('small',adminPage?'QUẢN LÝ':'HỌC TẬP','navgroup'),menu);
    document.body.prepend(rail);
    const toggle=button('☰',()=>{const open=document.body.classList.toggle('menu-open');toggle.setAttribute('aria-expanded',String(open))},'menu-toggle');
    toggle.setAttribute('aria-label','Menu điều hướng');toggle.setAttribute('aria-controls',rail.id);toggle.setAttribute('aria-expanded','false');
    document.querySelector('header').prepend(toggle);
  }
  rail.querySelectorAll('[data-view]').forEach(link=>{
    if(link.dataset.view===section)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  });
}
function courseBanner(title,kicker,caption){
  const hero=el('section',null,'course-banner');
  const art=el('div',null,'book-art');art.setAttribute('aria-hidden','true');
  for(let i=0;i<4;i++)art.append(el('i'));
  hero.append(el('small',kicker),el('h1',title),el('p',caption),art);return hero;
}
function scoreboard(){
  portalNavigation('scores');
  const panel=el('section',null,'panel');
  panel.append(el('h2','Các lượt đã nộp'));
  let count=0;
  for(const [m,title] of Object.entries(modes)){
    bank.forEach((qs,i)=>{
      const current=record[slot(i,m)];
      if(!current)return;
      const attempts=[...(current.history||[]),current].filter(a=>a.done);
      attempts.forEach((a,index)=>{
        count++;
        const row=button('',()=>{mode=m;lesson=i;archived=a===current?null:a;results()},'score-row');
        row.append(el('strong',titles[i]),el('span',title+' · Lượt '+(index+1)),el('b',grade(stats(i,a))+' ›'));panel.append(row);
      });
    });
  }
  if(!count)panel.append(el('p','Điểm và bài làm sẽ xuất hiện ở đây sau khi bạn nộp bài.','sub'));
  app.replaceChildren(courseBanner('Kết quả học tập','BẢNG ĐIỂM',account.name),panel);
}
function home(){
  archived=null;portalNavigation(mode);
  const hero=courseBanner('Lịch sử Đảng Cộng sản Việt Nam','HỌC PHẦN LỊCH SỬ','6 bài học   /   247 câu ôn tập');
  const panel=el('section',null,'lesson-panel'),head=el('div',null,'lesson-head');
  const heading=el('div');heading.append(el('h2',modes[mode]),el('p',mode==='practice'?'Ôn tập theo thứ tự trong tài liệu.':'Thứ tự câu hỏi thay đổi theo từng lượt thi.'));
  const select=el('select');select.setAttribute('aria-label','Lọc bài theo trạng thái');
  for(const [value,text] of [['all','Tất cả trạng thái'],['new','Chưa bắt đầu'],['active','Đang làm'],['done','Đã nộp']])select.add(new Option(text,value));
  const rows=el('div',null,'lessons');
  function renderRows(){
    rows.replaceChildren();
    bank.forEach((qs,i)=>{
      const attempt=record[slot(i)],st=stats(i),status=attempt?.done?'done':attempt?'active':'new';
      if(select.value!=='all' && select.value!==status)return;
      const row=button('',()=>openLesson(i),'lesson-row tile');
      const percent=Math.round(st.count/st.total*100);
      const ring=el('span',null,'meter');ring.style.setProperty('--pct',percent+'%');ring.append(el('b',percent+'%'));
      const title=el('span',null,'lesson-name');
      title.append(el('small','BÀI '+String(i+1).padStart(2,'0')),el('strong',titles[i]));
      const meta=el('span',null,'lesson-meta');meta.append(el('b',st.count+' / '+st.total),el('small','Câu đã trả lời'));
      const flag=el('span',status==='done'?grade(st):status==='active'?'Đang làm':'Chưa bắt đầu','flag '+status);
      row.append(ring,title,meta,flag,el('span','›','chevron'));rows.append(row);
    });
    if(!rows.children.length)rows.append(el('p','Chưa có bài ở trạng thái này.','sub'));
  }
  select.onchange=renderRows;head.append(heading,select);panel.append(head,rows);renderRows();
  app.replaceChildren(hero,panel);window.scrollTo(0,0);
}
function ask(title,detail,action,label){const d=el('dialog');const bar=el('div',null,'bar');bar.append(button('Quay lại',()=>d.close()),button(label,()=>{d.close();action()},'primary'));d.append(el('h2',title),el('p',detail),bar);d.onclose=()=>d.remove();document.body.append(d);d.showModal()}
function go(i){position=i;if(!state().done){state().at=i;save()}draw();window.scrollTo(0,0)}
function draw(){
 rememberView('draw');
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

window.addEventListener('DOMContentLoaded',restoreSession);
