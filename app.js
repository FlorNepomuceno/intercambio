/* Intercambio navideño · front-end estático + Supabase (solo funciones RPC) */
const COLORS=['#8c1d2f','#2f6b49','#b8862a','#6a4c93','#2a7f9e','#c0592b','#7a5547','#4f8a5e'];
const ICONS={
  gift:'<rect x="11" y="23" width="26" height="16" rx="1.5"/><rect x="9" y="17" width="30" height="6" rx="1.5"/><path d="M24 17v22"/><path d="M24 17c-4-9-12-6-9 0M24 17c4-9 12-6 9 0"/>',
  tree:'<path d="M24 6l-9 13h5L12 31h7L9 42h30L29 31h7L28 19h5z"/><path d="M21 26h.01M28 33h.01M23 37h.01" stroke-width="3"/>',
  man:'<circle cx="24" cy="11" r="6"/><path d="M18 19L8 23l2 6 9-2-3 11 5 4 3-6 3 6 5-4-3-11 9 2 2-6-10-4z"/><path d="M22 10.5h.01M26 10.5h.01" stroke-width="3"/><path d="M22 13.5q2 1.8 4 0"/>'
};
const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,2 14.9,8.6 22,9.3 16.6,14 18.2,21 12,17.3 5.8,21 7.4,14 2,9.3 9.1,8.6" fill="#e2b13c" stroke="#b8862a" stroke-width="1" stroke-linejoin="round"/></svg>';
const FRONT='<svg viewBox="0 0 400 300" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0L200 170L0 300Z" fill="var(--env-l)"/><path d="M400 0L200 170L400 300Z" fill="var(--env-l)"/><path d="M0 300L200 170L400 300Z" fill="var(--env)"/></svg>';
const TYPES={link:{ico:'🔗',lbl:'Link'},foto:{ico:'📷',lbl:'Foto'},idea:{ico:'💡',lbl:'Idea'}};
const $=id=>document.getElementById(id);
const LS={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}},del:k=>{try{localStorage.removeItem(k)}catch(e){}}};

/* ---------- API (Supabase RPC por fetch, sin librerías) ---------- */
const CFG=window.CONFIG||{};
async function api(fn,args){
  let r;
  try{
    r=await fetch(CFG.SUPABASE_URL+'/rest/v1/rpc/'+fn,{method:'POST',headers:{'apikey':CFG.SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:JSON.stringify(args||{})});
  }catch(e){const x=new Error('Sin conexión. Revisa tu internet.');x.net=true;throw x}
  const txt=await r.text();let data=null;try{data=txt?JSON.parse(txt):null}catch(e){}
  if(!r.ok){const x=new Error((data&&data.message)||'Error '+r.status);x.status=r.status;throw x}
  return data;
}

/* ---------- estado ---------- */
let S={meta:{name:'Intercambio navideño 2026',date:null,budget:'',expected:null,closed:false,forced_closed:false},people:[],me:null,mine:[],assign:null,recv:[],is_admin:false};
let token=null,adminKey=null;
let failed='',ready=false,tab=null,shown=false,confirmKey=null,busy=false,pending=false,envAnim=false;
let draft={type:'link',title:'',url:'',note:'',price:'',img:null};

/* ---------- utilidades ---------- */
function h(t,a,...c){const e=document.createElement(t);for(const k in a||{}){const v=a[k];if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(v===true)e.setAttribute(k,k.startsWith('aria-')?'true':'');else if(v!==false&&v!=null)e.setAttribute(k,v)}for(const x of c.flat()){if(x==null||x===false)continue;e.append(x.nodeType?x:document.createTextNode(x))}return e}
function toast(m){const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),3000)}
const people=()=>S.people;
const mine=()=>S.me;
const isClosed=()=>!!S.meta.closed;
const expectedN=()=>{const n=parseInt(S.meta.expected,10);return n>=3?n:0};
const color=p=>COLORS[Math.max(0,S.people.findIndex(x=>x.id===p.id))%COLORS.length];
const avatar=p=>h('div',{class:'av',style:'background:'+color(p)},(p.name||'?').trim().charAt(0).toUpperCase());
function normUrl(u){u=(u||'').trim();if(!u)return'';if(!/^https?:\/\//i.test(u))u='https://'+u;try{const x=new URL(u);if(!/^https?:$/.test(x.protocol))return'';x.protocol='https:';return x.href}catch(e){return''}}
function host(u){try{const n=new URL(u).hostname.replace(/^www\./,'');return/amazon|amzn\./i.test(n)?'Amazon':n}catch(e){return'Link'}}
const money=v=>v?'$'+String(v).replace(/[^\d.,]/g,'')+' MXN':'';
function fmtDate(d){if(!d)return'';try{return new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long'}).format(new Date(d+'T12:00:00'))}catch(e){return d}}
function shrink(file){return new Promise((ok,no)=>{const r=new FileReader();r.onerror=no;r.onload=()=>{const i=new Image();i.onerror=no;i.onload=()=>{const m=420,s=Math.min(1,m/Math.max(i.width,i.height));const c=document.createElement('canvas');c.width=Math.round(i.width*s);c.height=Math.round(i.height*s);c.getContext('2d').drawImage(i,0,0,c.width,c.height);ok(c.toDataURL('image/jpeg',.7))};i.src=r.result};r.readAsDataURL(file)})}
const safeImg=s=>typeof s==='string'&&/^data:image\/(jpeg|png|webp|gif);base64,/.test(s)?s:'';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function stars(parent,specs){specs.forEach(([t,l,sz,r,d])=>{const e=h('span',{class:'star','aria-hidden':'true',style:'top:'+t+';left:'+l+';width:'+sz+'px;height:'+sz+'px;--r:'+r+'deg;transform:rotate('+r+'deg);animation-delay:'+d+'s'});e.innerHTML=STAR;parent.append(e)})}
function sticker(kind,size,tone){const d=document.createElement('div');d.className='stk '+(tone||'wine');d.style.width=d.style.height=(size||56)+'px';d.innerHTML='<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[kind]+'</svg>';return d}
function envelope(o){
  const wrap=h('div',{class:'envwrap'+(o.open&&!o.animate?' open':'')});
  const env=h('div',{class:'env'+(o.open&&!o.animate?' open':'')});
  const front=h('div',{class:'front'});front.innerHTML=FRONT;
  env.append(h('div',{class:'eback'}),h('div',{class:'letter'},o.letter),front,h('div',{class:'flap'}),h('div',{class:'seal'},sticker('gift',54,'wine')),h('div',{class:'to'},o.to?'Para '+o.to:''));
  wrap.append(env);
  stars(wrap,[['6%','4%',18,-12,0],['34%','94%',14,10,1.1],['62%','-3%',12,0,2.2],['92%','88%',20,15,.6]]);
  if(o.open&&o.animate)setTimeout(()=>{wrap.classList.add('open');env.classList.add('open')},60);
  return wrap;
}
const personalLink=()=>location.origin+location.pathname+'#t='+token;
async function copy(txt,okMsg){try{await navigator.clipboard.writeText(txt);toast(okMsg)}catch(e){window.prompt('Copia este link:',txt)}}

/* ---------- datos ---------- */
async function refresh(){
  try{
    const s=await api('get_state',{p_token:token||null,p_admin:adminKey||null});
    S={meta:{},people:[],me:null,mine:[],assign:null,recv:[],is_admin:false,...s};
    if(token&&!S.me){LS.del('ix-token');token=null}
    if(adminKey&&!S.is_admin){LS.del('ix-admin');adminKey=null}
    failed='';ready=true;
  }catch(e){if(!ready)failed='net'}
  render();
}
async function act(fn,args,okMsg){
  if(busy)return false;
  busy=true;
  try{await api(fn,args);if(okMsg)toast(okMsg);busy=false;await refresh();return true}
  catch(e){busy=false;toast(e.message||'No se pudo guardar. Intenta de nuevo.');render(true);return false}
}
async function register(name){
  name=(name||'').trim();if(!name||busy)return false;
  busy=true;
  try{const r=await api('register',{p_name:name});token=r.token;LS.set('ix-token',token);busy=false;await refresh();return true}
  catch(e){busy=false;toast(e.message);render(true);return false}
}
async function leave(){if(await act('leave_me',{p_token:token})){token=null;LS.del('ix-token');confirmKey=null;shown=false;await refresh()}}
async function setBought(wid,v){
  const w=S.recv.find(x=>x.id===wid);if(w)w.bought=v;render(true);
  try{await api('set_bought',{p_token:token,p_wish:wid,p_value:v})}catch(e){toast(e.message);refresh()}
}
async function drawMine(){
  if(!mine()||busy||!isClosed())return;
  busy=true;render(true);
  try{await api('draw_mine',{p_token:token});busy=false;shown=true;envAnim=true;await refresh()}
  catch(e){busy=false;toast(e.message||'No se pudo sacar el papelito');render(true)}
}
const saveMeta=p=>{const m={...S.meta,...p};return act('admin_save_settings',{p_admin:adminKey,p_name:m.name||'',p_date:m.date||null,p_budget:m.budget||'',p_expected:m.expected?parseInt(m.expected,10):null,p_closed:!!(p.closed!==undefined?p.closed:m.forced_closed)})};

/* ---------- vistas ---------- */
const cur=()=>tab||(S.is_admin&&!mine()&&!S.people.length?'org':'lista');

function head(){
  $('ttl').textContent=S.meta.name||'Intercambio';
  const ch=$('chips');ch.replaceChildren();
  if(S.meta.date)ch.append(h('span',{class:'chip'},'📅 '+fmtDate(S.meta.date)));
  if(S.meta.budget)ch.append(h('span',{class:'chip'},'💰 Tope '+money(S.meta.budget)));
  if(S.people.length)ch.append(h('span',{class:'chip'},'👨‍👩‍👧 '+S.people.length+(expectedN()?' de '+expectedN():'')+' registrados'));
  const w=$('who');w.replaceChildren();
  const me=mine();
  if(me){
    w.append(avatar(me),h('span',{class:'me'},'Eres '+me.name),h('button',{class:'btn ghost sm',onclick:()=>copy(personalLink(),'Link personal copiado. Guárdalo para entrar desde otro dispositivo.')},'Copiar mi link personal'));
    if(!isClosed()){
      if(confirmKey==='leave')w.append(h('span',{class:'sub',style:'margin:0'},'Se borrará tu lista.'),h('button',{class:'btn red sm',disabled:busy,onclick:leave},'Sí, salirme'),h('button',{class:'btn ghost sm',onclick:()=>{confirmKey=null;render(true)}},'Cancelar'));
      else w.append(h('button',{class:'btn ghost sm',onclick:()=>{confirmKey='leave';render(true)}},'Cambiar mi nombre'));
    }
  }
  const tb=$('tabs');tb.replaceChildren();
  const show=ready&&!failed;tb.hidden=!show;
  $('adminBtn').hidden=S.is_admin;
  if(!show)return;
  const items=[['lista','🎁 Mi lista'],['amigo','🤫 Mi amigo secreto']];
  if(S.is_admin)items.push(['org','⚙️ Organizador']);
  items.forEach(([k,l])=>tb.append(h('button',{role:'tab','aria-selected':cur()===k,onclick:()=>{tab=k;shown=false;confirmKey=null;render(true)}},l)));
}

function msg(ico,txt,extra){return h('div',{class:'card empty'},h('b',{},ico),txt,extra||null)}

function viewRegister(){
  if(isClosed())return msg('🔒','El registro ya cerró. Si ya te habías registrado, abre el link personal que copiaste. Si no, avisa al organizador.');
  const inp=h('input',{type:'text',placeholder:'Tu nombre, como te conoce la familia',maxlength:'30',id:'myname'});
  const go=async()=>{if(await register(inp.value)){tab='lista';render(true)}};
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go()}});
  const c=h('div',{class:'card stationery'},sticker('man',58,'wine'),h('div',{class:'script'},'Escribe tu nombre'),h('p',{class:'sub'},'Así te verá la familia en el sorteo. Solo lo escribes una vez.'));
  c.append(h('div',{style:'max-width:300px;margin:0 auto 16px'},inp),h('button',{class:'btn',disabled:busy,onclick:go},'Entrar al intercambio'));
  if(S.people.length)c.append(h('p',{class:'fine'},'Ya se registraron: '+S.people.map(p=>p.name).join(', ')+'.'));
  return c;
}

function wishCard(w,o){
  o=o||{};
  const img=safeImg(w.img);
  const th=img?h('button',{class:'thumb zoom','aria-label':'Ver foto',onclick:()=>openLb(img)},h('img',{src:img,alt:w.title||''})):h('div',{class:'thumb'},(TYPES[w.type]||TYPES.idea).ico);
  const mt=h('div',{class:'meta'});
  if(w.price)mt.append(h('span',{class:'tag gold'},money(w.price)));
  if(typeof w.url==='string'&&/^https:\/\//i.test(w.url))mt.append(h('a',{class:'lnk',href:w.url,target:'_blank',rel:'noopener noreferrer'},'Ver en '+host(w.url)+' ↗'));
  if(o.buy)mt.append(h('label',{class:'chk'},h('input',{type:'checkbox',checked:!!w.bought,onchange:e=>setBought(w.id,e.target.checked)}),'Ya lo compré'));
  if(o.del)mt.append(h('button',{class:'x',style:'margin-left:auto','aria-label':'Eliminar',onclick:()=>act('delete_wish',{p_token:token,p_wish:w.id})},'🗑'));
  return h('div',{class:'wish'+(o.buy&&w.bought?' done':'')},th,h('div',{class:'wb'},h('h3',{},w.title||'Sin título'),w.note?h('p',{},w.note):null,mt));
}

function viewLista(){
  const me=mine();if(!me)return viewRegister();
  const box=h('div');
  const f=h('div',{class:'card'},h('h2',{},'Agregar a mi lista'),h('p',{class:'sub'},'Solo quien te toque regalarte verá esta lista.'));
  f.append(h('div',{class:'seg',role:'group'},Object.keys(TYPES).map(k=>h('button',{type:'button','aria-pressed':draft.type===k,onclick:()=>{draft.type=k;render(true)}},TYPES[k].ico+' '+TYPES[k].lbl))));
  const ph={link:'Ej. Termo para café',foto:'Ej. Chamarra como la de la foto',idea:'Ej. Un libro de misterio'}[draft.type];
  const fld=(lbl,inp,st)=>h('label',{class:'field',style:st||null},h('span',{},lbl),inp);
  const form=h('form',{onsubmit:async e=>{
    e.preventDefault();if(busy)return;
    const url=normUrl(draft.url);
    if(draft.type==='link'&&!url){toast('Pega un link válido (ej. de Amazon)');return}
    if(draft.type==='foto'&&!draft.img){toast('Sube una foto');return}
    let title=draft.title.trim();
    if(!title&&draft.type==='link')title='Producto de '+host(url);
    if(!title){toast('Escribe qué te gustaría');return}
    const ok=await act('add_wish',{p_token:token,p_type:draft.type,p_title:title,p_url:url||'',p_img:draft.img||null,p_note:draft.note.trim(),p_price:draft.price.trim()},'Agregado a tu lista 🎁');
    if(ok)draft={type:draft.type,title:'',url:'',note:'',price:'',img:null};
    render(true);
  }});
  if(draft.type==='link')form.append(fld('Link del producto',h('input',{type:'url',inputmode:'url',placeholder:'https://www.amazon.com.mx/…',value:draft.url,oninput:e=>draft.url=e.target.value})));
  form.append(fld(draft.type==='idea'?'¿Qué te gustaría?':'Nombre o descripción',h('input',{type:'text',maxlength:'90',placeholder:ph,value:draft.title,oninput:e=>draft.title=e.target.value})));
  if(draft.type!=='idea'){
    const pv=h('div',{class:'pv'},draft.img?h('img',{src:draft.img,alt:''}):'📷');
    const fi=h('input',{type:'file',accept:'image/*',onchange:async e=>{const fl=e.target.files[0];if(!fl)return;try{draft.img=await shrink(fl);render(true)}catch(x){toast('No pude leer esa imagen')}}});
    form.append(h('div',{class:'field'},h('span',{},draft.type==='foto'?'Foto (captura, foto de catálogo, etc.)':'Foto (opcional)'),h('div',{class:'photo-pick'},pv,fi,draft.img?h('button',{type:'button',class:'btn ghost sm',onclick:()=>{draft.img=null;render(true)}},'Quitar'):null)));
    if(draft.type==='foto')form.append(fld('Link (opcional)',h('input',{type:'url',inputmode:'url',placeholder:'https://…',value:draft.url,oninput:e=>draft.url=e.target.value})));
  }
  form.append(h('div',{class:'row'},
    fld('Detalles (talla, color, modelo)',h('textarea',{maxlength:'240',oninput:e=>draft.note=e.target.value},draft.note),'flex:2'),
    fld('Precio aprox. (opcional)',h('input',{type:'text',inputmode:'numeric',maxlength:'20',placeholder:'450',value:draft.price,oninput:e=>draft.price=e.target.value}))));
  form.append(h('button',{class:'btn',type:'submit',disabled:busy},'Agregar a mi lista'));
  f.append(form);box.append(f);

  const lst=h('div',{class:'card'},h('h2',{},'Mi lista ('+S.mine.length+')'));
  if(S.meta.budget)lst.append(h('p',{class:'sub'},'Recuerda: el tope del intercambio es '+money(S.meta.budget)+'.'));
  if(!S.mine.length)lst.append(h('div',{class:'empty'},h('b',{},'🎄'),'Aún no hay nada. Agrega links, fotos o ideas.'));
  S.mine.forEach(w=>lst.append(wishCard(w,{del:true})));
  box.append(lst);return box;
}

function viewAmigo(){
  const me=mine();if(!me)return viewRegister();
  if(!isClosed()){
    const n=expectedN();
    return msg('⏳','Todavía faltan por registrarse'+(n?' ('+S.people.length+' de '+n+')':'')+'. Cuando estén todos, cada quien saca su papelito aquí.');
  }
  const sacaron=S.people.filter(p=>p.drawn).length;
  const box=h('div');
  if(!S.assign){
    box.append(envelope({to:me.name,letter:h('div',{},h('div',{class:'l1'},'Tu papelito'),h('div',{class:'l2'},'…'))}),
      h('div',{class:'envctl'},
        h('p',{class:'sub'},'Ya están todos. Saca tu papelito: el resultado es secreto. Asegúrate de que nadie vea tu pantalla.'),
        h('button',{class:'btn',disabled:busy,onclick:drawMine},busy?'Sacando…':'Sacar mi papelito'),
        h('p',{class:'fine'},sacaron+' de '+S.people.length+' ya sacaron el suyo.')));
    return box;
  }
  const to=S.people.find(p=>p.id===S.assign.to_id);
  if(!to)return msg('🤔','Tu persona asignada ya no está en el intercambio. Avisa al organizador.');
  const sub=[S.meta.budget?'Tope '+money(S.meta.budget):'',S.meta.date?'Entrega '+fmtDate(S.meta.date):''].filter(Boolean).join(' · ');
  const anim=envAnim;envAnim=false;
  box.append(envelope({to:me.name,open:shown,animate:shown&&anim,letter:h('div',{},h('div',{class:'l1'},'Te toca regalarle a'),h('div',{class:'l2'},to.name),sub?h('div',{class:'l3'},sub):null)}));
  box.append(h('div',{class:'envctl'},shown
    ?h('button',{class:'btn ghost sm',onclick:()=>{shown=false;render(true)}},'Cerrar sobre')
    :h('div',{},h('p',{class:'sub'},'Ya tienes tu papelito, '+me.name+'. Asegúrate de que nadie esté viendo tu pantalla.'),h('button',{class:'btn',onclick:()=>{shown=true;envAnim=true;render(true)}},'Abrir sobre'),h('p',{class:'fine'},sacaron+' de '+S.people.length+' ya sacaron el suyo.'))));
  if(!shown)return box;
  const lst=h('div',{class:'card'},h('h2',{},'Ideas de '+to.name));
  if(!S.recv.length)lst.append(h('div',{class:'empty'},h('b',{},'⏳'),to.name+' aún no ha agregado ideas. Vuelve más tarde.'));
  S.recv.forEach(w=>lst.append(wishCard(w,{buy:true})));
  box.append(lst);return box;
}

function fld2(lbl,inp,st){return h('label',{class:'field',style:st||null},h('span',{},lbl),inp)}

function viewOrgLogin(){
  const inp=h('input',{type:'password',placeholder:'Clave de organizador',autocomplete:'off'});
  const go=async()=>{
    adminKey=inp.value.trim();if(!adminKey)return;
    await refresh();
    if(S.is_admin){LS.set('ix-admin',adminKey);tab='org';render(true)}else toast('Clave incorrecta');
  };
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go()}});
  return h('div',{class:'card'},h('h2',{},'Organizador'),h('p',{class:'sub'},'Escribe la clave que pusiste en schema.sql.'),h('div',{class:'field'},inp),h('button',{class:'btn',onclick:go},'Entrar'));
}

function viewOrg(){
  const box=h('div');
  const started=S.people.some(p=>p.drawn);
  const url=location.origin+location.pathname;
  box.append(h('div',{class:'card'},h('h2',{},'Link para la familia'),h('p',{class:'sub'},'Mándalo por WhatsApp. Cada quien escribe su nombre y recibe su propio link personal.'),
    h('div',{class:'row'},h('code',{style:'word-break:break-all;flex:1'},url),h('button',{class:'btn sm',onclick:()=>copy(url,'Link copiado')},'Copiar'))));
  box.append(h('div',{class:'card'},h('h2',{},'El intercambio'),h('p',{class:'sub'},'Esto lo ve toda la familia.'),
    fld2('Nombre',h('input',{type:'text',value:S.meta.name||'',onchange:e=>saveMeta({name:e.target.value})})),
    h('div',{class:'row'},
      fld2('Fecha del intercambio',h('input',{type:'date',value:S.meta.date||'',onchange:e=>saveMeta({date:e.target.value||null})})),
      fld2('Presupuesto máximo (MXN)',h('input',{type:'text',inputmode:'numeric',value:S.meta.budget||'',onchange:e=>saveMeta({budget:e.target.value})}))),
    fld2('¿Cuántas personas participan? (mínimo 3)',h('input',{type:'text',inputmode:'numeric',value:S.meta.expected||'',disabled:started,placeholder:'Ej. 8',onchange:e=>saveMeta({expected:e.target.value.replace(/\D/g,'')})})),
    h('p',{class:'fine',style:'margin:0'},'Cuando se registre ese número de personas, el registro se cierra solo y cada quien puede sacar su papelito.')));

  const reg=h('div',{class:'card'},h('h2',{},'Registro'),h('p',{class:'sub'},'Cada familiar escribe su propio nombre al entrar. Tú solo ves quién ya se registró.'));
  if(S.people.length)reg.append(h('ul',{class:'people'},S.people.map(p=>h('li',{},avatar(p),h('span',{class:'nm'},p.name),
    started?(p.drawn?h('span',{class:'tag ok'},'✓ sacó su papelito'):h('span',{class:'tag'},'⏳ falta sacar')):null,
    !started?(confirmKey==='rm:'+p.id?h('span',{class:'row'},h('button',{class:'btn red sm',disabled:busy,onclick:async()=>{await act('admin_remove_person',{p_admin:adminKey,p_person:p.id});confirmKey=null;render(true)}},'Quitar y borrar su lista'),h('button',{class:'btn ghost sm',onclick:()=>{confirmKey=null;render(true)}},'Cancelar')):h('button',{class:'x','aria-label':'Quitar a '+p.name,onclick:()=>{confirmKey='rm:'+p.id;render(true)}},'×')):null))));
  else reg.append(h('div',{class:'empty'},'Aún no se registra nadie.'));
  if(!isClosed()){
    reg.append(h('p',{class:'sub',style:'margin:0 0 10px'},'Registrados: '+S.people.length+(expectedN()?' de '+expectedN():'')+'.'),
      h('button',{class:'btn',disabled:S.people.length<3||busy,onclick:()=>saveMeta({closed:true})},'Cerrar registro ahora'),
      S.people.length<3?h('p',{class:'fine'},'Se necesitan al menos 3 personas.'):null);
  }else{
    reg.append(h('p',{class:'sub',style:'margin:0 0 10px'},'🔒 Registro cerrado con '+S.people.length+' personas. '+S.people.filter(p=>p.drawn).length+' de '+S.people.length+' ya sacaron su papelito.'));
    if(!started&&S.meta.forced_closed)reg.append(h('button',{class:'btn ghost sm',onclick:()=>saveMeta({closed:false,expected:''})},'Reabrir registro'));
    if(started){
      reg.append(confirmKey==='reset'
        ?h('div',{class:'row'},h('span',{class:'sub',style:'margin:0'},'Se borrarán todos los papelitos y cada quien volverá a sacar.'),h('button',{class:'btn red sm',disabled:busy,onclick:async()=>{await act('admin_reset_draw',{p_admin:adminKey},'Sorteo reiniciado');confirmKey=null;shown=false;render(true)}},'Sí, reiniciar'),h('button',{class:'btn ghost sm',onclick:()=>{confirmKey=null;render(true)}},'Cancelar'))
        :h('button',{class:'btn ghost sm',onclick:()=>{confirmKey='reset';render(true)}},'Reiniciar sorteo'));
    }
  }
  box.append(reg);
  box.append(h('p',{class:'fine'},'Privacidad: el resultado de cada papelito solo lo devuelve la base de datos a quien lo sacó. Esta página no lo muestra, ni a ti. Como dueño del proyecto de Supabase podrías verlo en la tabla assignments; no la abras si quieres que sea sorpresa para ti también.'));
  return box;
}

function body(){
  if(failed)return msg('📡','No se pudo conectar con el servidor. Revisa tu internet o que config.js tenga los datos de Supabase, y vuelve a abrir el link.');
  if(!ready)return msg('🎄','Cargando el intercambio…');
  const c=tab==='orglogin'?'orglogin':cur();
  if(c==='orglogin')return S.is_admin?viewOrg():viewOrgLogin();
  if(c==='org'&&S.is_admin)return viewOrg();
  if(c==='amigo')return viewAmigo();
  return viewLista();
}

function openLb(src){const l=$('lb');l.querySelector('img').src=src;l.classList.add('on')}
$('lb').addEventListener('click',e=>e.currentTarget.classList.remove('on'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('lb').classList.remove('on')});

function render(force){
  const app=$('app');
  if(!force){const a=document.activeElement;if(a&&app.contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)){pending=true;return}}
  pending=false;head();app.replaceChildren(body());
}
document.addEventListener('focusout',()=>setTimeout(()=>{if(pending)render()},60));
$('adminBtn').addEventListener('click',()=>{tab='orglogin';render(true);window.scrollTo({top:0,behavior:'smooth'})});

(function(){const hero=$('hero');const a=sticker('gift',60,'wine'),b=sticker('tree',54,'cream');a.classList.add('pos1');b.classList.add('pos2');hero.append(a,b);stars(hero,[['14%','6%',16,-10,0],['46%','92%',13,12,1.4],['78%','4%',12,0,.8],['8%','70%',11,18,2]])})();

/* ---------- arranque ---------- */
(function init(){
  const m=location.hash.match(/[#&]t=([0-9a-f-]{36})/i);
  if(m){LS.set('ix-token',m[1]);history.replaceState(null,'',location.pathname+location.search)}
  token=LS.get('ix-token');adminKey=LS.get('ix-admin');
  render(true);
  refresh();
  setInterval(()=>{if(!document.hidden&&!busy)refresh()},20000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!busy)refresh()});
})();
