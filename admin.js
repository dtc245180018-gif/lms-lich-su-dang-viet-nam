function adminDashboard() {
  const hero=el('section',null,'hero');
  hero.append(el('div','QUẢN TRỊ HỌC PHẦN','eyebrow'),el('h1','Quản lý học viên'));
  const panel=el('section',null,'panel'), tabs=el('div',null,'chips'), area=el('section');
  tabs.append(button('Tài khoản học viên',students),button('Ngân hàng câu hỏi',questions));
  panel.append(tabs,area);app.replaceChildren(hero,panel);students();

  function field(form,title,name,type='text'){
    const label=el('label',title),input=el('input');
    input.name=name;input.type=type;input.required=true;
    if(type==='password'){input.minLength=8;input.maxLength=128;input.autocomplete='new-password'}
    label.append(input);form.append(label);return input;
  }
  function formView(title,setup,submit){
    const form=el('form'),msg=el('p',null,'sub'),bar=el('div',null,'bar');
    form.append(el('h2',title));setup(form);
    const send=el('button','Lưu','primary');bar.append(button('Quay lại',students),send);form.append(bar,msg);
    form.onsubmit=async e=>{e.preventDefault();send.disabled=true;try{const operation=submit(Object.fromEntries(new FormData(form)));
      const password=form.querySelector('input[type=password]');
      if(password)password.value='';
      await operation;students()}catch(err){msg.textContent=err.message;send.disabled=false}};
    area.replaceChildren(form);
  }
  async function students(){
    const page=el('section'),heading=el('div',null,'sectiontitle'),list=el('div'),status=el('p','Đang tải danh sách…','sub');
    heading.append(el('h2','Tài khoản học viên'),button('Tạo học viên',()=>formView('Tạo tài khoản học viên',f=>{
      field(f,'Họ và tên','name').maxLength=100;field(f,'Tên đăng nhập','username').maxLength=48;field(f,'Mật khẩu (ít nhất 8 ký tự)','password','password')
    },v=>request('create',v)),'primary'));page.append(heading,status,list);area.replaceChildren(page);
    try{
      const {students:users}=await request('list');status.textContent=users.length+' tài khoản';
      for(const user of users){
        const row=el('div',null,'row'),bar=el('div',null,'chips');
        row.append(el('h3',user.name),el('p',user.username+' · '+(user.active?'Đang hoạt động':'Đã khóa')));
        bar.append(button('Kết quả học tập',()=>progress(user)),button('Đặt lại mật khẩu',()=>formView('Đặt lại mật khẩu · '+user.username,f=>field(f,'Mật khẩu mới','password','password'),v=>request('reset',{id:user.id,...v}))),button(user.active?'Khóa tài khoản':'Mở khóa',()=>ask(user.active?'Khóa tài khoản?':'Mở khóa tài khoản?',user.name+' · '+user.username,async()=>{
          try{await request('setActive',{id:user.id,active:!user.active});students()}catch(e){status.textContent=e.message}
        },user.active?'Khóa tài khoản':'Mở khóa')));
        row.append(bar);list.append(row);
      }
    }catch(e){status.textContent=e.message}
  }
  async function progress(user){
    const page=el('section'),detail=el('div');page.append(button('← Danh sách học viên',students),el('h2',user.name),detail);
    area.replaceChildren(page);detail.textContent='Đang tải kết quả…';
    try{
      const {record:data}=await request('progress',{id:user.id});detail.replaceChildren();
      for(let i=0;i<bank.length;i++){
        const row=el('div',null,'row');row.append(el('h3','Bài '+(i+1)+' · '+titles[i]));
        for(const [key,title] of Object.entries(modes)){
          const current=data[slot(i,key)];
          if(!current){row.append(el('p',title+' · Chưa bắt đầu'));continue}
          for(const [index,attempt] of [...(current.history||[]),current].entries()){
            const st=stats(i,attempt);
            row.append(el('p',title+' · Lượt '+(index+1)+' · '+(attempt.done?grade(st)+' ('+st.score+'/'+st.total+' câu đúng)':st.count+'/'+st.total+' câu đã trả lời')));
          }
        }detail.append(row);
      }
    }catch(e){detail.textContent=e.message}
  }
  function questions(){
    const label=el('label','Chọn bài học'),select=el('select'),list=el('div');label.append(select);
    bank.forEach((_,i)=>select.add(new Option('Bài '+(i+1)+' · '+titles[i],i)));
    function drawList(){
      list.replaceChildren();
      for(const q of bank[Number(select.value)]){
        const item=el('details',null,'row');item.append(el('summary','Câu '+q.n+' · '+q.prompt));
        if(q.type==='missing')item.append(el('p','Chưa tính điểm.'));
        else if(q.labels)q.labels.forEach((l,i)=>item.append(el('p',l+' → '+q.options[q.key[i]])));
        else if(q.type==='fill')item.append(el('p','Đáp án đúng: '+q.key));
        else q.options.forEach((v,i)=>item.append(el('p',(q.key.includes(i)?'✓ ':'')+v)));
        list.append(item);
      }
    }select.onchange=drawList;area.replaceChildren(label,list);drawList();
  }
}
