import {abrir,imagen,subirImagen,exportar,importar,revisar,estado} from './almacen.js';
const $=i=>document.getElementById(i),YEAR=2027;
// Un color por tipo de libro: [lomo, texto]
const PAL={historic:['#e8b33f','#2b1d00'],ensayo:['#f2dfae','#33270a'],negra:['#1d2023','#f2f2f2'],fantas:['#7d3f73','#fff'],ficcion:['#5cc0d6','#04262e'],divulg:['#f4f4ef','#14323a'],clasico:['#d9512f','#fff']};
const plain=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const color=b=>{const g=plain(b.type);const k=['ensayo','clasico','historic','negra','fantas','ficcion','divulg'].find(k=>g.includes(k));return PAL[k]||['#a9c3bd','#12292e']};
let db=null,assets=null,books=[],tab=0,cur=null,busy=false,gone=null,timer,state='load';
const by=(a,b)=>(a.order??1e9)-(b.order??1e9);
const SORT={orden:by,titulo:(a,b)=>plain(a.title).localeCompare(plain(b.title)),autor:(a,b)=>plain(a.author).localeCompare(plain(b.author))||by(a,b),tipo:(a,b)=>plain(a.type).localeCompare(plain(b.type))||by(a,b)};
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
// Carátula: la imagen guardada o, si no hay, una tapa lisa con el título
const cover=(e,b)=>{
  e.className='cover';const[c,t]=color(b);e.style.background=c;e.style.color=t;e.replaceChildren(el('span',{textContent:b.title||''}));
  if(/^[\w.-]+$/.test(b.cover||'')){const i=el('img',{alt:'',decoding:'async'});i.onerror=()=>i.remove();const u=imagen(b.cover);if(u){i.src=u;e.append(i)}}
  return e};
const visible=()=>books.filter(b=>(b.status==='leido')===!!tab).sort(by);

function draw(){
  const plan=books.filter(b=>b.plan===YEAR).sort(by),done=plan.filter(b=>b.status==='leido').length;
  if(state==='ok'){$('num').textContent=`${done} de ${plan.length}`;$('prog').textContent=`Leídos en ${YEAR}`;$('num').dataset.l='';$('num').style.setProperty('--p',(plan.length?done/plan.length*100:0)+'%')}
  const q=plain($('q').value.trim()),all=visible(),rows=all.filter(b=>plain([b.title,b.author,b.type].join(' ')).includes(q)).sort(SORT[$('sort').value]||by);
  $('t0').textContent=`Por leer ${books.filter(b=>b.status!=='leido').length}`;$('t1').textContent=`Leídos ${books.filter(b=>b.status==='leido').length}`;
  [0,1].forEach(i=>$('t'+i).setAttribute('aria-pressed',!!tab===!!i));
  $('list').replaceChildren(...rows.map(b=>el('li',{},el('button',{onclick:()=>open(b)},cover(el('i'),b),
    el('div',{},el('b',{textContent:b.title}),el('small',{textContent:b.author||''}),el('small',{textContent:b.type||''})),...(b.status==='leyendo'?[el('em',{textContent:'Leyendo'})]:[])))));
  $('msg').hidden=state==='load'||rows.length>0;
  $('msg').textContent=state==='fail'?'No se ha podido cargar la lista. Cierra la app y vuelve a abrirla.':q&&all.length?'Ningún libro coincide con la búsqueda.':tab?'Aún no hay libros leídos.':'No queda nada por leer. Añade el siguiente libro.';
  fab();
  $('types').replaceChildren(...[...new Set(books.map(b=>b.type).filter(Boolean))].sort().map(v=>el('option',{value:v})));
}
const setSt=s=>{cur.status=s;for(const b of $('st').children)b.setAttribute('aria-pressed',b.dataset.s===s)};
function open(b,d){
  cur={id:b?.id??null,status:b?.status??'pendiente',cover:d?d.c:b?.cover??null};
  $('dt').textContent=b?'Editar libro':'Añadir libro';
  $('ft').value=d?.t??b?.title??'';$('fa').value=d?.a??b?.author??'';$('fg').value=d?.g??b?.type??'';
  setSt(d?.s??cur.status);prev();$('pic').hidden=!assets;$('err').hidden=true;$('more').hidden=!b;
  if(b){const v=books.filter(x=>(x.status==='leido')===(b.status==='leido')).sort(by),i=v.findIndex(x=>x.id===b.id);$('up').disabled=i<1;$('down').disabled=i>v.length-2}
  if(!$('dlg').open)$('dlg').showModal();
}
const prev=()=>{cover($('cover'),{title:$('ft').value,type:$('fg').value,cover:cur.cover});$('pic').textContent=cur.cover?'Cambiar carátula':'Añadir carátula'};
const vals=k=>Object.fromEntries(k.map(i=>[i,$(i).value])),VF=['vname','vfrom','vto','vnote'],CF=['cbolsa','clj','cv','cfrom','cto','cint'];
async function run(fn){ // una escritura cada vez; el diálogo se cierra solo si se ha guardado
  if(busy)return;busy=true;
  const d=document.querySelector('dialog[open]'),e=d?.querySelector('.err');
  try{await fn();d?.close();return true}
  catch(x){console.error(x);if(e){e.textContent='No se ha guardado. Inténtalo de nuevo.';e.hidden=false}else toast('No se ha guardado.')}
  finally{busy=false}
}
const ref=id=>db.doc('books/'+id);
function toast(t,undo){clearTimeout(timer);$('toast').firstElementChild.textContent=t;$('undo').hidden=!undo;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,7000)}
function move(n){
  const b=books.find(x=>x.id===cur.id);if(!b)return;
  const v=books.filter(x=>(x.status==='leido')===(b.status==='leido')).sort(by),o=v[v.findIndex(x=>x.id===b.id)+n];if(!o)return;
  const x=b.order,y=o.order;run(async()=>{await ref(b.id).update({order:y});await ref(o.id).update({order:x})});
}
$('f').onsubmit=e=>{e.preventDefault();
  const v={title:$('ft').value.trim(),author:$('fa').value.trim(),type:$('fg').value.trim(),status:cur.status,cover:cur.cover??null};
  if(!v.title){$('err').textContent='Escribe el título.';$('err').hidden=false;return}
  run(()=>cur.id?ref(cur.id).update(v):ref('b'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)).set({...v,plan:v.status==='leido'?null:YEAR,order:Math.max(0,...books.map(b=>b.order||0))+1}));
};
$('st').onclick=e=>{if(e.target.dataset.s)setSt(e.target.dataset.s)};
$('ft').oninput=$('fg').oninput=prev;
$('pic').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const f=$('file').files[0],to=cur;$('file').value='';if(!f||busy)return;busy=true;$('pic').textContent='Subiendo…';$('err').hidden=true;
  try{
    const u=URL.createObjectURL(f),i=new Image();i.src=u;await i.decode();
    const k=Math.min(1,600/i.width,900/i.height),c=el('canvas',{width:Math.round(i.width*k),height:Math.round(i.height*k)});
    c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);
    to.cover=(await assets.upload(await new Promise(r=>c.toBlob(r,'image/jpeg',.86)))).id;
  }catch(e){console.error(e);$('err').textContent='No se ha podido subir la imagen. Prueba con otra foto.';$('err').hidden=false}
  finally{busy=false;if(cur===to)prev()}
};

$('up').onclick=()=>move(-1);$('down').onclick=()=>move(1);
$('del').onclick=async()=>{const b=books.find(x=>x.id===cur.id);if(!b)return;if(await run(()=>ref(b.id).delete())){const{id,...d}=b;gone=['books/'+id,d];toast('Libro borrado.',true)}};
$('undo').onclick=()=>{if(!gone)return;const g=gone;gone=null;$('toast').hidden=true;run(()=>typeof g==='function'?g():db.doc(g[0]).set(g[1]))};
$('add').onclick=()=>sec==='libros'?open(null):sec==='finanzas'?mopen(null):vopen(null);
const SK='mislibros-';const keep=(k,v)=>{try{if(v===undefined)return localStorage.getItem(SK+k);localStorage.setItem(SK+k,v)}catch(e){return null}};
$('sort').value=keep('sort')||'orden';if(!$('sort').value)$('sort').value='orden';
$('sort').onchange=()=>{keep('sort',$('sort').value);draw()};
const root=document.documentElement;if(['dark','light'].includes(keep('modo')))root.dataset.modo=keep('modo');
// Paletas de Material 3 por color de acento, calculadas con material-color-utilities (CorePalette). Cada valor es claro/oscuro, en el orden de TK. «morado» es la paleta de referencia de Google
const TK='primary on-primary pc on-pc sec on-sec low cont high highest bg ink muted outline ov accent pista ter tc on-tc ing'.split(' '),TONOS={morado:['Morado','6750a4/d0bcff ffffff/381e72 eaddff/4f378b 21005d/eaddff e8def8/4a4458 1d192b/e8def8 f7f2fa/1d1b20 f3edf7/211f26 ece6f0/2b2930 e6e0e9/36343b fef7ff/141218 1d1b20/e6e0e9 49454f/cac4d0 79747e/938f99 cac4d0/49454f 6750a4/7f67be d9cfee/4a4458 7d5260/efb8c8 ffd8e4/633b48 31111d/ffd8e4 d29dac/986977'],
  azul:['Azul','1349f0/b9c3ff ffffff/002388 dde1ff/0034bf 001356/dde1ff dfe1f9/424659 171b2c/dfe1f9 f5f2f7/1b1b1f f0edf1/1f1f23 eae7ec/2a2a2d e4e1e6/353438 fbf8fd/131316 1b1b1f/e4e1e6 45464f/c6c5d0 767680/90909a c6c5d0/45464f 1349f0/4468ff ced0e8/424659 76546e/e5bad9 ffd7f3/5c3c56 2c1228/ffd7f3 c89fbd/906c87'],
  celeste:['Celeste','006495/8fcdff ffffff/00344f cbe6ff/004b71 001e30/cbe6ff d4e4f6/394856 0c1d29/d4e4f6 f3f3f6/1a1c1e edeef1/1e2022 e8e8eb/282a2d e2e2e5/333537 f9f9fc/111416 1a1c1e/e2e2e5 41474d/c1c7ce 72787e/8b9198 c1c7ce/41474d 006495/007eba c3d4e5/394856 65587b/d0bfe8 ecdcff/4d4162 211634/ecdcff b4a4cb/7f7195'],
  turquesa:['Turquesa','006b5f/54dbc8 ffffff/003731 74f8e4/005048 00201c/74f8e4 cce8e2/334b47 06201c/cce8e2 f2f4f2/191c1b eceeec/1d201f e6e9e7/272b2a e0e3e1/323534 f7faf8/101413 191c1b/e0e3e1 3f4946/bec9c5 6f7976/899390 bec9c5/3f4946 006b5f/008678 bcd7d1/334b47 456179/adcae5 cbe6ff/2d4a60 001e31/cbe6ff 92aec9/5e7a93'],
  verde:['Verde','006e2e/70dd85 ffffff/003915 8cfa9f/005321 002109/8cfa9f d4e8d1/3a4b3a 0f1f11/d4e8d1 f3f4ee/1a1c19 edeee9/1e201d e7e9e3/282b27 e2e3dd/333532 f9faf4/111411 1a1c19/e2e3dd 414941/c1c9be 727970/8b9389 c1c9be/414941 006e2e/0c893d c3d7c1/3a4b3a 39656d/a1ced7 bdeaf3/1f4d54 001f24/bdeaf3 86b3bb/527e86'],
  oliva:['Oliva','596400/bed04b ffffff/2d3400 daed64/424b00 191e00/daed64 e2e5c2/46492f 1a1d07/e2e5c2 f6f3eb/1c1c17 f0eee5/20201b ebe8e0/2a2a25 e5e2da/35352f fcf9f1/13140f 1c1c17/e5e2da 47483b/c8c7b7 77786a/919283 c8c7b7/47483b 596400/707e00 d1d4b2/46492f 3b665b/a2d0c2 bdecde/224e44 00201a/bdecde 87b4a7/547f73'],
  ambar:['Ámbar','805600/ffba42 ffffff/432c00 ffddaf/614000 281800/ffddaf f9dfbb/55442a 261904/f9dfbb fbf2e9/1f1b16 f6ece4/231f1a f0e7de/2e2924 eae1d9/39342e fff8f3/16130e 1f1b16/eae1d9 4f4539/d2c4b4 817567/9b8f80 d2c4b4/4f4539 805600/a06d00 e8ceab/55442a 4f6441/b6cea3 d2eabe/384c2b 0e2005/d2eabe 9bb289/687d58'],
  naranja:['Naranja','a63b00/ffb598 ffffff/591c00 ffdbce/7f2b00 370e00/ffdbce ffdbce/5d4035 2c160d/ffdbce fef1ed/201a18 f8ebe7/251e1c f2e5e1/2f2826 ede0dc/3a3331 fff8f6/181210 201a18/ede0dc 53433e/d8c2ba 85736d/a08d86 d8c2ba/53433e a63b00/cf4c00 f2c9b9/5d4035 685f30/d4c78e f1e3a8/4f471b 211b00/f1e3a8 b8ac75/827746'],
  rosa:['Rosa','b90064/ffb0c8 ffffff/650034 ffd9e2/8e004b 3e001e/ffd9e2 ffd9e2/5a3f47 2b151c/ffd9e2 fdf1f2/201a1b f7ebec/241e1f f1e5e7/2f282a ebe0e1/3a3334 fff8f8/171213 201a1b/ebe0e1 514347/d5c2c6 837377/9e8c90 d5c2c6/514347 b90064/df237d eec8d2/5a3f47 7c5635/efbd94 ffdcc2/623f20 2e1500/ffdcc2 d1a27b/986e4b'],
  malva:['Malva','922bb6/efb0ff ffffff/54006e fad7ff/77009a 330044/fad7ff f2dcf3/514254 241727/f2dcf3 faf1f6/1e1b1e f4ecf0/221f22 eee6ea/2c292c e8e0e5/373437 fff7fb/151215 1e1b1e/e8e0e5 4c444c/cfc3cd 7e747d/988e97 cfc3cd/4c444c 922bb6/af49d1 e1cbe2/514254 82524e/f5b7b2 ffdad7/663b38 33110f/ffdad7 d79d98/9d6a66'],
  grafito:['Grafito','585f6c/c0c7d6 ffffff/2a313d dce2f3/404754 151c27/dce2f3 e3e2e6/46474a 1a1c1f/e3e2e6 f6f3f3/1c1b1c f0eded/201f20 ebe7e8/2a2a2a e5e2e2/353435 fcf8f9/131314 1c1b1c/e5e2e2 474648/c8c6c7 787778/919092 c8c6c7/474648 585f6c/707785 d2d1d5/46474a 635c63/cdc4cb eae0e7/4b454b 1f1a20/eae0e7 b1a9b0/7c757c']};
const ALIAS={sheet:'high',line:'ov',chip:'cont',on:'sec',link:'primary'};
let tono=keep('tono'),tsel='morado';if(!TONOS[tono])tono='morado';
function tinte(e,k){const v=TONOS[k][1].split(' '),m={};TK.forEach((n,i)=>{const[a,b]=v[i].split('/');m[n]=`light-dark(#${a},#${b})`;e.style.setProperty('--'+n,m[n])});for(const n in ALIAS)e.style.setProperty('--'+n,m[ALIAS[n]])}
tinte(root,tono);
// Muestra: el panel de Finanzas con las cifras que hay en pantalla
function muestra(){const d=$('tdlg'),vis=!$('fdp').hidden&&$('fdv').textContent,h=el('div',{className:'h'},vis?$('fdl').textContent:$('mh').dataset.l||'Puedes gastar',el('b',{textContent:vis?$('fdv').textContent:$('mh').textContent||'250,00 €'})),sem=$('mw').hidden?[]:[...$('mw').children],fil=[...$('mr').querySelectorAll(':scope>li>button')];
  $('tej').replaceChildren(h,...(sem.length?[el('div',{className:'w'},...sem.map(x=>{const i=el('i');i.style.setProperty('--p',x.querySelector('em i').style.getPropertyValue('--p'));return el('div',{className:x.className},x.querySelector('strong').textContent,el('u',{},i))}))]:[]),...(fil.length?[el('div',{className:'l'},...fil.map(b=>el('div',{},b.querySelector('.mi').cloneNode(true),el('span',{textContent:b.querySelector('b').firstChild.textContent}),b.querySelector(':scope>strong').textContent)))]:[]));
  $('tcs').replaceChildren(...Object.keys(TONOS).map(k=>{const i=el('i'),[a,b]=TONOS[k][1].split(' ')[0].split('/');i.style.setProperty('--t',`light-dark(#${a},#${b})`);const z=el('button',{type:'button',onclick:()=>{tsel=k;elige()}},i,TONOS[k][0]);z.dataset.t=k;return z}));elige();if(!d.open)d.showModal()}
function elige(){tinte($('tdlg'),tsel);for(const b of $('tcs').children)b.setAttribute('aria-pressed',b.dataset.t===tsel)}
$('tono').onclick=()=>{tsel=tono;muestra()};
$('tok').onclick=()=>{tono=tsel;tinte(root,tono);keep('tono',tono);$('tdlg').close();if(db)db.doc('ajustes/aspecto').set({acento:tono}).catch(e=>console.error(e))};
// Se mira el fondo que se está viendo, no el esquema declarado, para saber a cuál hay que pasar
$('mode').onclick=()=>{const [a,b,c]=getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g).map(Number),n=a+b+c<380?'light':'dark';root.dataset.modo=n;keep('modo',n)};
document.querySelectorAll('dialog').forEach(d=>d.onclick=e=>{if(e.target===d||e.target.matches('.no,#no'))d.close()});
$('q').oninput=()=>{draw()};
[0,1].forEach(i=>$('t'+i).onclick=()=>{tab=i;draw()});

// ---------- Vacaciones ----------
let sec='libros',cfg=null,vacs=[],fest=[],vcur=null,got={},vstate='load';
const D=x=>new Date(x+'T00:00:00Z'),iso=d=>d.toISOString().slice(0,10),fd=(x,o)=>new Intl.DateTimeFormat('es-ES',{timeZone:'UTC',...o}).format(D(x));
const day=x=>fd(x,{weekday:'short',day:'numeric',month:'short'}).replace(',',''),nf=n=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:1}).format(n),pl=(n,a,b)=>`${nf(n)} ${n===1?a:b}`;
const today=()=>{const d=new Date();return iso(new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())))};
const isD=x=>/^\d{4}-\d\d-\d\d$/.test(x||'')&&!isNaN(D(x));
const days=(a,b)=>{const o=[];if(isD(a)&&isD(b))for(let d=D(a);iso(d)<=b&&o.length<400;d.setUTCDate(d.getUTCDate()+1))o.push(iso(d));return o};
const range=(a,b)=>a===b?day(a):`${day(a)} – ${day(b)}`;
// Horas que cuesta librar un día: 0 si es fin de semana, festivo o no laborable
const cost=(x,off)=>{const w=D(x).getUTCDay();if(w===0||w===6||off.has(x)||!x.startsWith(cfg.year+'-'))return 0;return x>=cfg.intFrom&&x<=cfg.intTo?cfg.hInt:w===5?cfg.hFri:cfg.hDay};
const offs=()=>new Set(fest.map(f=>f.date)),sum=(l,o)=>l.reduce((t,x)=>t+cost(x,o),0);
function fab(){$('add').hidden=sec==='inversion'||(sec==='libros'?state:sec==='finanzas'?fstate:vstate)!=='ok'}
function show(n){sec=['vacaciones','libros','inversion'].includes(n)?n:'finanzas';for(const k of ['finanzas','vacaciones','libros','inversion']){$(k).hidden=k!==sec;$('s-'+k).setAttribute('aria-pressed',k===sec)}$('add').setAttribute('aria-label',sec==='libros'?'Añadir libro':sec==='finanzas'?'Añadir movimiento':'Añadir vacaciones');fab()}
function vdraw(){
  if(vstate!=='ok')return fab();
  const off=offs(),t=today(),ys=cfg.year+'-01-01',ye=cfg.year+'-12-31',list=vacs.filter(v=>v.to>=ys&&v.from<=ye).sort((a,b)=>a.from<b.from?-1:1);
  // Estado de cada día: lo pasado está consumido; si dos periodos coinciden, manda el confirmado
  const V=new Map();for(const v of list)for(const x of days(v.from,v.to))V.set(x,x<t?'consumida':v.estado==='confirmada'||V.get(x)==='confirmada'?'confirmada':'estudio');
  const h={estudio:0,confirmada:0,consumida:0};for(const[x,e]of V)h[e]+=cost(x,off);
  const left=cfg.bolsa-h.estudio-h.confirmada-h.consumida,max=Math.max(cfg.bolsa,cfg.bolsa-left)||1;
  $('vbody').hidden=false;$('vl').hidden=left>=0;$('vl').textContent=`Te pasas de la bolsa de ${cfg.year}`;$('vh').textContent=nf(left)+' h';$('vh').dataset.l=`Disponibles en ${cfg.year}`;
  const P=[['consumida',h.consumida,'consumidas'],['confirmada',h.confirmada,'confirmadas'],['estudio',h.estudio,'en estudio'],['dis',Math.max(0,left),'disponibles']];
  $('bar').replaceChildren(...P.map(([k,n])=>{const i=el('i',{className:k});i.style.width=n/max*100+'%';return i}));
  $('vn').replaceChildren(...[...P].reverse().map(([k,n,x])=>el('span',{},el('i',{className:'dot '+k}),`${nf(n)} h ${x}`)));
  $('v0').hidden=list.length>0;
  $('vlist').replaceChildren(...list.map(v=>{const l=days(v.from,v.to);return el('li',{className:v.to<t?'old':''},el('button',{onclick:()=>vopen(v)},mic('vac'),el('div',{},el('b',{textContent:v.name}),el('small',{textContent:range(v.from,v.to)}),el('small',{},pl(l.length,'día','días')+' · ',v.to<t?el('span',{className:'tag consumida',textContent:'Consumidas'}):v.estado==='confirmada'?el('span',{className:'tag confirmada',textContent:'Confirmadas'}):el('span',{className:'tag estudio',textContent:'En estudio'})),...(v.note?[el('small',{textContent:v.note})]:[])),el('strong',{textContent:nf(sum(l,off))+' h'})))}));
  const F=fest.filter(f=>f.date>=ys&&f.date<=ye).sort((a,b)=>a.date<b.date?-1:1),k=F.filter(f=>f.kind==='festivo').length;
  $('fn').textContent=`${pl(k,'festivo','festivos')} y ${pl(F.length-k,'día no laborable','días no laborables')}.`;
  const kc=f=>f.kind==='festivo'?'fes':'nol';
  $('flist').replaceChildren(...F.map(f=>el('li',{className:f.date<t?'old':''},el('i',{className:'dot '+kc(f)}),el('span',{textContent:f.name}),el('strong',{textContent:day(f.date)}))));
  const K=new Map(F.map(f=>[f.date,f]));
  $('cal').replaceChildren(...Array.from({length:12},(_,m)=>{
    const a=`${cfg.year}-${String(m+1).padStart(2,'0')}-01`,b=iso(new Date(Date.UTC(cfg.year,m+1,0))),g=el('div',{},...[...'LMXJVSD'].map(c=>el('s',{textContent:c})));
    days(a,b).forEach((x,j)=>{const wd=(D(x).getUTCDay()+6)%7,f=K.get(x),c=[];
      if(wd>4)c.push('we');if(x>=cfg.intFrom&&x<=cfg.intTo)c.push('int');if(V.has(x)){c.push('tint',V.get(x));if(wd<5&&!f)c.push('ask')}if(x===t)c.push('now');
      const e=el('s',{className:c.join(' ')},f?el('button',{className:kc(f),textContent:j+1,ariaLabel:`${f.name}, ${day(x)}`,onclick:q=>popup(q.currentTarget,f)}):c.includes('ask')?el('b',{textContent:j+1}):String(j+1));if(!j)e.style.gridColumnStart=wd+1;g.append(e)});
    const h=fd(a,{month:'long'});return el('div',{},el('h3',{textContent:h[0].toUpperCase()+h.slice(1)}),g)}));
  $('clist').replaceChildren(...[['Bolsa anual',nf(cfg.bolsa)+' h'],['Lunes a jueves',nf(cfg.hDay)+' h al día'],['Viernes',nf(cfg.hFri)+' h'],['Jornada intensiva',nf(cfg.hInt)+' h al día',`${day(cfg.intFrom)} – ${day(cfg.intTo)}`]].map(([a,b,c])=>el('li',{},el('span',{textContent:a},...(c?[el('small',{textContent:c})]:[])),el('strong',{textContent:b}))));
  fab();if($('vdlg').open)calc();
}
let ptimer;
function popup(at,f){
  const p=$('pop'),b=at.getBoundingClientRect();p.firstElementChild.textContent=f.name;p.lastElementChild.textContent=fd(f.date,{weekday:'long',day:'numeric',month:'long'});p.hidden=false;
  p.style.left=Math.max(12,Math.min(innerWidth-p.offsetWidth-12,b.left+b.width/2-p.offsetWidth/2))+'px';p.style.top=(b.top-p.offsetHeight-8>8?b.top-p.offsetHeight-8:b.bottom+8)+'px';
  py=scrollY;clearTimeout(ptimer);ptimer=setTimeout(()=>p.hidden=true,3000)}
addEventListener('click',e=>{if(!e.target.closest('#cal button'))$('pop').hidden=true});let py=0;addEventListener('scroll',()=>{if(Math.abs(scrollY-py)>40)$('pop').hidden=true},{passive:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)vdraw()});
function calc(){
  const a=$('vfrom').value,b=$('vto').value,c=$('vcalc');$('vto').min=a;
  if(!isD(a)||!isD(b)){c.textContent='Elige las fechas y calculo las horas.';return false}
  if(b<a){c.textContent='El último día es anterior al primero.';return false}
  const off=offs(),l=days(a,b),w=l.filter(x=>cost(x,off)>0),o=new Set(vacs.filter(v=>v.id!==vcur.id).flatMap(v=>days(v.from,v.to)));
  if(l.length>366){c.textContent='El periodo es demasiado largo.';return false}
  c.replaceChildren(el('b',{textContent:`${nf(sum(l,off))} h de la bolsa`}),`${pl(l.length,'día','días')}, ${pl(w.length,'laborable','laborables')}`+(w.length&&w.length<7?': '+w.map(x=>fd(x,{weekday:'short',day:'numeric'})).join(', '):'')+'.');
  if(l.some(x=>!x.startsWith(cfg.year+'-')))c.append(` Solo se cuentan los días de ${cfg.year}.`);
  if(l.some(x=>o.has(x)))c.append(' Coincide con otras vacaciones ya apuntadas; esos días se descuentan una sola vez.');
  return true}
const setE=x=>{vcur.estado=x;for(const b of $('ve').children)b.setAttribute('aria-pressed',b.dataset.s===x)};
const pop=d=>{d.querySelector('.err').hidden=true;if(!d.open)d.showModal()};
function vopen(v,k){vcur={id:v?.id??null};setE(k?.e??v?.estado??'estudio');$('vt').textContent=v?'Editar vacaciones':'Añadir vacaciones';
  const f=k?.f??{vname:v?.name,vfrom:v?.from,vto:v?.to,vnote:v?.note};VF.forEach(i=>$(i).value=f[i]??'');$('vmore').hidden=!v;calc();pop($('vdlg'))}
function copen(k){const n=x=>String(x).replace('.',','),f=k||{cbolsa:n(cfg.bolsa),clj:n(cfg.hDay),cv:n(cfg.hFri),cfrom:cfg.intFrom,cto:cfg.intTo,cint:n(cfg.hInt)};CF.forEach(i=>$(i).value=f[i]??'');pop($('cdlg'))}
const bad=(d,t)=>{const e=$(d).querySelector('.err');e.textContent=t;e.hidden=false};
$('ve').onclick=e=>{if(e.target.dataset.s)setE(e.target.dataset.s)};
$('vfrom').onchange=()=>{if(!$('vto').value||$('vto').value<$('vfrom').value)$('vto').value=$('vfrom').value;calc()};$('vto').onchange=calc;
$('vf').onsubmit=e=>{e.preventDefault();const v={name:$('vname').value.trim(),from:$('vfrom').value,to:$('vto').value,note:$('vnote').value.trim(),estado:vcur.estado};
  if(!v.name)return bad('vdlg','Escribe un nombre.');if(!calc())return bad('vdlg','Revisa las fechas.');
  run(()=>vcur.id?db.doc('vacaciones/'+vcur.id).update(v):db.doc('vacaciones/v'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)).set(v))};
$('vdel').onclick=async()=>{const v=vacs.find(x=>x.id===vcur.id);if(!v)return;if(await run(()=>db.doc('vacaciones/'+v.id).delete())){const{id,...d}=v;gone=['vacaciones/'+id,d];toast('Vacaciones borradas.',true)}};
$('cedit').onclick=()=>copen();
$('cf').onsubmit=e=>{e.preventDefault();const n=i=>{const x=$(i).value.trim().replace(',','.');return /^\d+(\.\d+)?$/.test(x)?+x:NaN},v={bolsa:n('cbolsa'),hDay:n('clj'),hFri:n('cv'),hInt:n('cint'),intFrom:$('cfrom').value,intTo:$('cto').value};
  if([v.bolsa,v.hDay,v.hFri,v.hInt].some(isNaN)||[v.hDay,v.hFri,v.hInt].some(x=>x>24))return bad('cdlg','Revisa las horas: solo números, por ejemplo 6,5.');
  if(!isD(v.intFrom)||!isD(v.intTo)||v.intTo<v.intFrom)return bad('cdlg','Revisa las fechas de la jornada intensiva.');
  run(()=>db.doc('ajustes/vacaciones').update(v))};
for(const k of ['finanzas','vacaciones','libros','inversion'])$('s-'+k).onclick=()=>{show(k);try{localStorage.setItem('mislibros-sec',k)}catch(e){}scrollTo(0,0)};
function vstart(h){
  const fail=()=>{if(vstate==='load'){vstate='fail';$('vl').textContent='No se han podido cargar tus vacaciones. Cierra la app y vuelve a abrirla.';$('vh').textContent='–';fab()}};
  if(!db)return fail();
  const t=setTimeout(fail,15000),err=e=>{console.error(e);clearTimeout(t);fail()};
  const on=(k,f)=>s=>{f(s);got[k]=1;if(!got.a||!got.v||!got.f)return;if(!cfg)return err('sin ajustes');clearTimeout(t);vstate='ok';vdraw();
    if(h.v){const v=vacs.find(x=>x.id===h.v.id);if(v||!h.v.id)vopen(v,h.v)}if(h.c)copen(h.c);h={}};
  const rows=s=>s.docs.map(d=>({...d.data(),id:d.id}));
  db.doc('ajustes/vacaciones').onSnapshot(on('a',s=>cfg=s.exists?s.data():null),err);
  db.collection('vacaciones').onSnapshot(on('v',s=>vacs=rows(s).filter(v=>isD(v.from)&&isD(v.to))),err);
  db.collection('festivos').onSnapshot(on('f',s=>fest=rows(s).filter(f=>isD(f.date))),err);
}
// ---------- Finanzas ----------
// movs/<año-mes>: extracto {items:[{i,d,m,a,c}]}, a en céntimos. cambios/<i> y reglas/<x> corrigen la categoría. manual/<id>: apuntes a mano.
const CAT={alquiler:'Alquiler',deporte:'Deporte',bares:'Bares y restaurantes',salud:'Salud y cuidado personal',coche:'Coche y gasolina',compras:'Compras',super:'Supermercado',viajes:'Viajes',ocio:'Ocio',suscripciones:'Suscripciones',transporte:'Transporte público',bizum:'Bizum',otros:'Regalos y otros',nomina:'Nómina',rend:'Intereses y saveback',inversion:'Inversión',traspaso:'Traspaso entre mis cuentas'};
const VAR=['deporte','bares','salud','coche','compras','super','viajes','ocio','transporte','bizum','otros'],INC=['nomina','rend'];
let fin=null,meses=[],cambios=[],reglas=[],manual=[],fstate='load',fgot={},ftab=0,fm='',yi=-1,mv=null,opened=new Set();
const eur=(c,d=2)=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:d,maximumFractionDigits:d,useGrouping:'always'}).format((Math.abs(c)<.5?0:c)/100),e0=c=>eur(c,0),dmy=x=>x.split('-').reverse().join('/'),eF=a=>eur(Math.round(a*100),Math.round(a*100)%100?2:0);
const mname=m=>fd(m+'-01',{month:'long',year:'numeric'}).replace(' de ',' '),mshort=m=>fd(m+'-01',{month:'long'}),cap=s=>s[0].toUpperCase()+s.slice(1);
let MV=[],NOM=new Map();
// Mes de nómina: empieza el día que llega la nómina del mes anterior (entre el 23 y el 5) y acaba la víspera de la siguiente. Sin nómina en esas fechas, empieza el día 1
const mas1=(m,n=1)=>{const d=D(m+'-01');d.setUTCMonth(d.getUTCMonth()+n);return iso(d).slice(0,7)},ini=m=>NOM.get(m)||m+'-01';
const per=d=>{const m=d.slice(0,7),n=mas1(m);return d>=ini(n)?n:d<ini(m)?mas1(m,-1):m};
// Subcategorías: se guardan con su propia clave y suman en su categoría. Las cafeterías se reconocen por el nombre si no hay una regla para ellas
const SUB={cafe:{de:'bares',n:'Café'}},esCafe=x=>x.c==='bares'&&/\b(cafe|cafeteria|coffee|starbucks)\b/.test(plain(x.m));
// Lo apuntado a mano se empareja con el movimiento del extracto del mismo importe (de un día antes a diez después): desde entonces solo cuenta el del extracto
let MAN=[];
const dias=(a,b)=>(D(b)-D(a))/864e5;
function empareja(B){const par=new Map(),sueltos=[];for(const m of [...manual].sort((a,b)=>a.d<b.d?-1:1)){let x=null;for(const y of B)if(y.a===m.a&&!par.has(y)){const n=dias(m.d,y.d);if(n>=-1&&n<=10&&(!x||Math.abs(n)<Math.abs(dias(m.d,x.d))))x=y}
  if(x)par.set(x,m);else sueltos.push(m)}return{par,sueltos}}
// Apuntado a mano hasta el día h que el extracto aún no trae. Pasados diez días del apunte se da por pagado de otra forma y no toca el saldo
const sinCargar=h=>tot(MAN.filter(x=>isD(x.d)&&CAT[x.c]&&x.d<=h&&dias(x.d,fin.saldo.d)<=10));
function join(){const c=new Map(cambios.map(x=>[x.id,x.c])),r=new Map(reglas.map(x=>[x.m,x.c]));
  const B=meses.flatMap(x=>x.items||[]),{par,sueltos}=empareja(B);MAN=sueltos;
  MV=[...B.map(x=>({...x,c:c.get(x.i)||r.get(x.m)||(x.c==='otros'&&par.get(x)?.c)||(esCafe(x)?'cafe':x.c)})),...sueltos.map(x=>({...x,i:x.id,man:true}))].map(x=>SUB[x.c]?{...x,c:SUB[x.c].de,sub:x.c}:x).filter(x=>isD(x.d)&&CAT[x.c]&&Number.isFinite(x.a)).sort((a,b)=>a.d<b.d?1:-1);
  NOM=new Map();for(const x of MV)if(x.c==='nomina'&&x.a>0){const g=+x.d.slice(8),m=x.d.slice(0,7);if(g>=23)NOM.set(mas1(m),x.d);else if(g<=5&&!(NOM.get(m)<x.d))NOM.set(m,x.d)}
  for(const x of MV)x.p=per(x.d);
  MV=MV.flatMap(partes)}
// Un solo pago que cubre dos gastos fijos: si el importe es justo la suma del fijo de ese comercio y otro del mes sin pagar, cuenta como dos. Lo guardado no cambia (o es el movimiento original)
function partes(x){if(x.a>=0||x.man)return[x];const F=(fin?.fijos||[]).filter(f=>vig(f,x.p)),c=f=>Math.round(f.a*100),f=F.find(f=>f.m&&f.m===x.m&&f.c===x.c&&c(f)<-x.a);if(!f)return[x];
  const g=F.find(g=>g!==f&&g.m&&c(f)+c(g)===-x.a&&!MV.some(y=>y.p===x.p&&y.a<0&&y.m===g.m&&y.c===g.c));return g?[{...x,a:-c(f),o:x},{...x,a:-c(g),m:g.m,c:g.c,o:x}]:[x]}
// Extractos de cuenta en PDF. Se añaden los movimientos que faltan; los ya guardados no se tocan.
const MES3={ene:1,feb:2,mar:3,abr:4,may:5,jun:6,jul:7,ago:8,sep:9,sept:9,oct:10,nov:11,dic:12};
// Reglas generales para clasificar cada movimiento. Las propias van en los datos, nunca en el código:
// ajustes/lectura {categorias:[[categoría,patrón,opciones]], nombres:[[patrón,opciones,nombre]], cuentas:[{fin,desde,m,c}], valores:[[texto,nombre]]}
const LECTURA={categorias:[['bizum','(Incoming|Outgoing).*transfer',''],['rend','Bonificación|Interés',''],['inversion','^Operar',''],['suscripciones','NETFLIX|YOUTUBE|SPOTIFY|HBOMAX|DISNEY','i'],['transporte','\\bMETRO\\b|\\bEMT\\b|RENFE','i'],['coche','PARKING|GASOLIN|CEPSA|REPSOL','i'],['super','MERCADONA|CARREF|ALCAMPO|LIDL|SUPERMERC','i'],['salud','FARMACIA|DENTAL|FISIO','i'],['viajes','RYANAIR|EASYJET|BOOKING|HOTEL','i'],['compras','IKEA|LEROY|AMAZON','i'],['bares','CAFE|CAFÉ|COFFEE|\\bBAR\\b|RESTAUR|PIZZ|BURGER','i']],
  nombres:[['Cash reward|Saveback','i','Saveback'],['Interest','','Intereses']],cuentas:[],valores:[]};
let lectura=LECTURA;
const regla=(p,o)=>{try{return new RegExp(p,/^[iu]*$/.test(o||'')?o:'')}catch(e){console.error(e);return/$^/}};
function comercio(t){let m=t.replace(/^(Transacción con tarjeta|Transacción|Transferencia|Bonificación|Interés|Recibo[^ ]*)\s*/,'').replace(/,? ?\d+,\d\d £.*/,'').replace(/\([^)]*\)/g,'').replace(/\s+/g,' ').replace(/Recibos Sepa Direct Debit transfer to|domiciliados|Incoming transfer from|Outgoing transfer for|\bnull\b/g,'').replace(/\b20\d\d\b/g,'').replace(/\s+/g,' ').replace(/^[ ,]+|[ ,]+$/g,'');
  const n=lectura.nombres.find(r=>regla(r[0],r[1]).test(m));if(n)m=n[2];if(m===m.toUpperCase())m=m.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu,(_,a,b)=>a+b.toUpperCase());return m.replace(/^(Sq|Sumup|Mp\*|Zettle_|Hpy|Bde) ?\*/,'').trim()}
function clasifica(txt,a){const c=lectura.categorias.find(r=>regla(r[1],r[2]).test(txt))?.[0]||'otros';let m=comercio(txt);
  if(c==='traspaso'){const n=/(\d{4})\)/.exec(txt)?.[1]||'',q=lectura.cuentas.find(q=>q.fin===n&&a>q.desde);return q?{m:q.m,c:q.c}:{m:'Cuenta propia ·'+n,c}}
  if(c==='inversion'){const f=Object.entries(fondos).find(([k])=>txt.includes(k))?.[1].corto||lectura.valores.find(([k])=>txt.includes(k))?.[1]||'valores';return{m:(/Sell/.test(txt)?'Venta ':'Compra ')+f,c}}
  return{m,c}}
// Devuelve null si el PDF no es un extracto; lanza un error si los saldos no cuadran
function leeExtracto(texto){const t=String(texto).replace(/\\/g,'').replace(/\s+/g,' '),a=t.indexOf('TRANSACCIONES DE CUENTA');if(a<0)return null;
  const n=x=>Math.round(+x.replace(/\./g,'').replace(',','.')*100),E='(-?[\\d.]+,\\d\\d) €',res=new RegExp('Cuenta corriente '+[E,E,E,E].join(' ')).exec(t),per=/FECHA (\d\d) (\p{L}+) (20\d\d) - (\d\d) (\p{L}+) (20\d\d)/u.exec(t);
  if(!res||!per)throw Error('formato');const f=(d,m,y)=>MES3[m]&&`${y}-${String(MES3[m]).padStart(2,'0')}-${d}`;
  const z=t.indexOf('RESUMEN DEL BALANCE'),cuerpo=t.slice(a,z<0?t.length:z),M='(ene|feb|mar|abr|may|jun|jul|ago|sept|sep|oct|nov|dic)',re=new RegExp(`\\b(\\d\\d) (?:(20\\d\\d) ${M}|${M} (20\\d\\d)) `,'g'),h=[...cuerpo.matchAll(re)];
  let saldo=n(res[1]);const cot=[];const movs=h.map((x,i)=>{const seg=cuerpo.slice(x.index+x[0].length,h[i+1]?.index),v=new RegExp(E+' '+E).exec(seg);if(!v)throw Error('formato');const imp=n(v[1]),nuevo=n(v[2]),d=nuevo-saldo;if(Math.abs(d)!==imp)throw Error('saldo');saldo=nuevo;
    const txt=seg.slice(0,v.index).trim();const q=/\b([A-Z]{2}[A-Z0-9]{9}\d)\b.*?quantity: ?(\d+\.\d+)/.exec(txt),fecha=f(x[1],x[3]||x[4],x[2]||x[5]);if(q&&+q[2])cot.push({isin:q[1],d:fecha,p:Math.round(imp/+q[2])});
    return{d:fecha,a:d,...clasifica(txt,d)}});
  if(saldo!==n(res[4]))throw Error('saldo');return{desde:f(per[1],per[2],per[3]),hasta:f(per[4],per[5],per[6]),saldo,movs,cot}}
// Extracto del patrimonio neto: cartera y efectivo en una fecha. No depende del orden en que salga el texto del PDF
function leePatrimonio(texto){const t=String(texto).replace(/\\/g,'').replace(/\s+/g,' ');if(!/PATRIMONIO NETO/i.test(t))return null;
  const n=x=>+x.replace(/\./g,'').replace(',','.'),f=/\ba (\d\d)\.(\d\d)\.(20\d\d)/.exec(t)||/(\d\d)\.(\d\d)\.(20\d\d)/.exec(t);if(!f)throw Error('formato');
  const din=[...new Set((t.match(/(?<![\d.,])\d{1,3}(?:\.\d{3})*,\d\d(?!\d)/g)||[]).map(n))],uds=(t.match(/(?<![\d.,])\d{1,3}(?:\.\d{3})*,\d{6}(?!\d)/g)||[]).map(n),isin=[...new Set(t.match(/\b[A-Z]{2}[A-Z0-9]{9}\d\b/g)?.filter(x=>!/^DE3/.test(x))||[])];
  if(!uds.length||uds.length!==isin.length)throw Error('formato');
  const pos=uds.map((u,i)=>{let m=null;for(const p of din)for(const v of din){const e=Math.abs(u*p-v);if(p!==v&&e<=u*.005+.01&&(!m||e<m.e))m={p,v,e}}if(!m)throw Error('saldo');return{isin:isin[i],nombre:fondos[isin[i]]?.nombre||isin[i],unidades:u,precio:Math.round(m.p*100),valor:Math.round(m.v*100)}});
  const valores=pos.reduce((a,x)=>a+x.valor,0),c=din.map(v=>Math.round(v*100)),ef=c.find(v=>c.includes(v+valores)&&v!==valores);
  if(!c.includes(valores)&&pos.length>1)throw Error('saldo');if(ef===undefined)throw Error('saldo');
  return{fecha:`${f[3]}-${f[2]}-${f[1]}`,valores,efectivo:ef,total:valores+ef,posiciones:pos}}
// Une un mes: cada movimiento del extracto se empareja por fecha e importe con uno guardado; solo entran los que no tienen pareja
function unir(items,nuevos,cat){const q=new Map(),k=x=>x.d+'|'+x.a,num=new Map();for(const x of items){q.set(k(x),(q.get(k(x))||0)+1);num.set(x.d,Math.max(num.get(x.d)||0,+String(x.i).split('-')[3]||0))}
  const add=[];for(const x of nuevos){if(q.get(k(x))){q.set(k(x),q.get(k(x))-1);continue}const n=(num.get(x.d)||0)+1;num.set(x.d,n);add.push({i:`${x.d}-${n}`,d:x.d,m:x.m,a:x.a,c:cat.get(x.m)||x.c})}return add}
let fondos={},invs=[],precios={},cots={},coste={},rango={},apv='Por año',drv=null,sync={st:'',busy:false,hecho:false};
const sig=d=>iso(new Date(+D(d)+864e5));
async function leerPdf(archivos){
  if(sync.busy||fstate!=='ok'||!archivos.length)return;sync.busy=true;sync.st='Leyendo…';fdraw();
  try{const ex=[];let malo='',nuevos=0;
    for(const f of archivos){let e=null,pn=null;try{const tx=await textoPdf(f);e=leeExtracto(tx);if(!e)pn=leePatrimonio(tx);if(!e&&!pn)throw Error('formato')}catch(err){console.error(err);malo=f.name;continue}
      if(pn){await db.doc('inversion/'+pn.fecha).set(pn);nuevos++}else ex.push(e)}
    ex.sort((a,b)=>a.desde<b.desde?-1:1);
    let hasta=fin.hasta||'',saldo=fin.saldo||null,falta=drv?.falta||null;const cat=new Map(meses.flatMap(m=>m.items||[]).sort((a,b)=>a.d<b.d?-1:1).map(x=>[x.m,x.c]));
    for(const e of ex){
      if(falta&&e.desde<=falta.desde&&e.hasta>=falta.hasta)falta=null;
      if(hasta&&e.desde>sig(hasta))falta={desde:falta?.desde||sig(hasta),hasta:iso(new Date(+D(e.desde)-864e5))};
      for(const m of new Set(e.movs.map(x=>x.d.slice(0,7)))){const ref=db.doc('movs/'+m),s=await ref.get();
        const items=s.exists?s.data().items||[]:[],add=unir(items,e.movs.filter(x=>x.d.startsWith(m)),cat);
        if(add.length){await ref.set({fuente:'PDF',items:[...items,...add].sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0)});nuevos+=add.length}}
      if(e.cot.length){const ref=db.doc('ajustes/precios'),s=await ref.get();const t=s.exists?{...s.data()}:{};let cambia=false;
        for(const c of e.cot){const serie={...t[c.isin]};if(serie[c.d]!==c.p){serie[c.d]=c.p;t[c.isin]=serie;cambia=true}}if(cambia)await ref.set(t)}
      if(e.hasta>hasta)hasta=e.hasta;if(!saldo||e.hasta>=saldo.d)saldo={c:e.saldo,d:e.hasta}}
    if(hasta!==fin.hasta||saldo?.c!==fin.saldo?.c||saldo?.d!==fin.saldo?.d)await db.doc('ajustes/finanzas').update({hasta,...(saldo?{saldo}:{})});
    if(ex.length)await db.doc('ajustes/extractos').set(falta?{falta}:{});
    if(nuevos)fm='';
    sync.st=malo?`No se ha podido leer «${malo}». No se ha cambiado nada de ese archivo.`:nuevos?pl(nuevos,'nuevo','nuevos'):'No había nada nuevo'}
  catch(e){console.error(e);sync.st='No se ha podido guardar el extracto. Inténtalo de nuevo.'}
  finally{sync.busy=false;fdraw()}}
function pintaInv(){const l=[...invs].sort((a,b)=>a.fecha<b.fecha?-1:1),u=l.at(-1);$('ibody').hidden=!u;
  if(!u){$('il').textContent='Sin datos de tu cartera. Carga el PDF del patrimonio neto.';$('ih').textContent='';return}
  // Si hay un cierre posterior al extracto, el valor y la ganancia se calculan con él
  const posiciones=u.posiciones.map(p=>{const q=cots[p.isin]||{},d=Object.keys(q).sort().at(-1);return d>u.fecha?{...p,precio:q[d]*100,valor:Math.round(p.unidades*q[d]*100),dia:d}:{...p,dia:u.fecha}}),valores=posiciones.reduce((a,p)=>a+p.valor,0),dia=posiciones.map(p=>p.dia).sort().at(-1);
  const d5=x=>dmy(x),pct=(a,b)=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:1}).format(a/b*100)+' %',ant=l.at(-2);
  $('il').textContent='Valor de tu cartera a '+d5(dia);$('ih').textContent=eur(valores);
  const dif=ant?u.valores-ant.valores:0;
  $('isub').textContent=[ant?`${dif<0?'−':'+'}${eur(Math.abs(dif))} desde el ${d5(ant.fecha)}, aportaciones incluidas`:'',`Efectivo ${eur(u.efectivo)}`,`Patrimonio ${eur(valores+u.efectivo)}`].filter(Boolean).join(' · ');
  $('ise').textContent=sync.st;$('isb').disabled=sync.busy;
  const li=(a,b,c,d)=>el('li',{},el('span',{},a,...(b?[el('small',{textContent:b})]:[])),el('strong',{},c,...(d?[el('small',{textContent:d})]:[])));
  // Coste de cada fondo: el que daba el bróker en su fecha; si después cambian las participaciones, las nuevas cuentan al precio medio de las cotizaciones posteriores
  const costeDe=p=>{const c=coste[p.isin];if(!c)return null;const n=p.unidades-c.u;if(n<=0)return c.c*p.unidades/c.u;
    const q=Object.entries(precios[p.isin]||{}).filter(([d])=>d>c.d).map(x=>x[1]);return c.c+n*(q.length?q.reduce((a,b)=>a+b,0)/q.length:p.precio)};
  const bal=(v,c)=>({t:`${v<c?'▼':'▲'} ${eur(Math.abs(v-c))} · ${pct(Math.abs(v-c),c)}`,k:v<c?'neg':'pos'});
  const cs=posiciones.map(costeDe),todo=cs.every(x=>x!==null)?cs.reduce((a,b)=>a+b,0):null,tb=$('itb');tb.hidden=todo===null;
  if(todo!==null){const b=bal(valores,todo);tb.className='ifd '+b.k;tb.textContent=b.t+' desde la compra'}
  $('ifondos').replaceChildren(...[...posiciones].sort((a,b)=>b.valor-a.valor).map(p=>{const q={};for(const[d,v]of Object.entries(cots[p.isin]||precios[p.isin]||{}))q[d]=cots[p.isin]?v*100:v;
    for(const x of l){const z=x.posiciones.find(z=>z.isin===p.isin);if(z)q[x.fecha]=z.precio}
    const pts=Object.keys(q).sort().map(d=>({d,v:q[d]})),c=costeDe(p),b=c===null?null:bal(p.valor,c);
    const fondo=fondos[p.isin]?.tipo==='fondo';
    return el('section',{className:'ifondo '+(fondo?'fdo':'etf')},el('span',{className:'itag',textContent:fondo?'Fondo de inversión':'ETF'}),el('div',{className:'ifh'},el('h2',{textContent:p.nombre}),el('strong',{textContent:eur(p.valor)})),
      el('div',{className:'ifh ifs'},el('span',{className:'note',textContent:`${new Intl.NumberFormat('es-ES',{maximumFractionDigits:6}).format(p.unidades)} part.`}),...(b?[el('span',{className:'ifd '+b.k,textContent:b.t})]:[])),
      cotiza(p,pts))}));
  // Aportado: compras menos ventas de cada fondo. Con más de un año de movimientos se elige entre Total y Por año
  const mvi=MV.filter(x=>x.c==='inversion'),ys=[...new Set(mvi.map(x=>x.d.slice(0,4)))].sort().reverse(),enc=[...new Set([...posiciones].sort((a,b)=>b.valor-a.valor).map(p=>fondos[p.isin]?.corto).filter(Boolean))],ap=y=>enc.map(n=>[n,-mvi.filter(x=>x.d.startsWith(y)&&(x.m==='Compra '+n||x.m==='Venta '+n)).reduce((t,x)=>t+x.a,0)]).filter(x=>x[1]),
    aps=y=>ap(y).map(([n,v])=>li(n,'',eur(v))),varios=ys.length>1,total=varios&&apv==='Total';
  $('iaps').hidden=!ys.some(y=>ap(y).length);$('iapt').textContent=total?`Aportado desde ${ys.at(-1)}`:varios?'Aportado por año':`Aportado en ${ys[0]}`;
  $('iapb').hidden=!varios;$('iapb').replaceChildren(...(varios?['Total','Por año']:[]).map(n=>{const b=el('button',{textContent:n,type:'button'});b.setAttribute('aria-pressed',n===apv);b.onclick=()=>{apv=n;pintaInv()};return b}));
  $('iap').replaceChildren(...(!varios?aps(ys[0]||''):total?aps(''):ys.flatMap(y=>{const f=aps(y);return f.length?[el('li',{className:'iay'},el('strong',{textContent:y}),el('strong',{textContent:eur(ap(y).reduce((t,x)=>t+x[1],0))})),...f]:[]})));
  $('itot').hidden=l.length<2;if(l.length>1)grafica($('ichart'),l.map(x=>({d:x.fecha,v:x.valores})),'la cartera')}
// Cotización de un fondo: precio, cambio del periodo, periodos y línea con la referencia punteada. Al tocarla se ve cada día
const RANGOS=[['1S',7],['1M',31],['1A',366],['Máx',0]];
function cotiza(p,pts){const caja=el('div'),k=p.isin,num=x=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:2,minimumFractionDigits:2}).format(x);
  const pinta=()=>{const dias=RANGOS.find(r=>r[0]===(rango[k]||'1M'))[1],fin_=pts.at(-1),desde=dias?iso(new Date(+D(fin_.d)-dias*864e5)):'',
      i=dias?Math.max(0,pts.findLastIndex(x=>x.d<=desde)):0,l=pts.slice(i),a=l[0];
    const precio=el('strong'),cambio=el('span'),cuando=el('span',{className:'note'}),
      muestra=x=>{const d=x.v-a.v;precio.textContent=eur(x.v);cambio.className='ifd '+(d<0?'neg':'pos');cambio.textContent=`${d<0?'▼':'▲'} ${num(Math.abs(d)/a.v*100)} %`;cuando.textContent=x===fin_?'':dmy(x.d)};
    const botones=el('div',{className:'irg'},...RANGOS.map(([n])=>{const b=el('button',{textContent:n,type:'button'});b.setAttribute('aria-pressed',n===(rango[k]||'1M'));b.onclick=()=>{rango[k]=n;pinta()};return b}));
    const W=340,H=96,v=l.map(x=>x.v),mi=Math.min(...v),ma=Math.max(...v),h=ma-mi||1,t0=+D(a.d),t1=+D(fin_.d),X=x=>2+(+D(x.d)-t0)/(t1-t0||1)*(W-4),Y=n=>4+(1-(n-mi)/h)*(H-8),
      ns='http://www.w3.org/2000/svg',s=(t,at,...h)=>{const e=document.createElementNS(ns,t);for(const z in at)e.setAttribute(z,at[z]);e.append(...h);return e},
      marca=s('circle',{r:4,fill:'var(--ink)',visibility:'hidden'}),
      svg=s('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':`${p.nombre}: de ${eur(a.v)} el ${dmy(a.d)} a ${eur(fin_.v)} el ${dmy(fin_.d)}`},
        s('line',{x1:0,x2:W,y1:Y(a.v),y2:Y(a.v),stroke:'var(--muted)','stroke-width':2,'stroke-linecap':'round','stroke-dasharray':'0 7'}),
        s('path',{d:l.map((x,j)=>(j?'L':'M')+X(x).toFixed(1)+' '+Y(x.v).toFixed(1)).join(''),fill:'none',stroke:'var(--ink)','stroke-width':2,'stroke-linejoin':'round','stroke-linecap':'round'}),marca);
    svg.onpointermove=svg.onpointerdown=e=>{const r=svg.getBoundingClientRect(),px=(e.clientX-r.left)/r.width*W,x=l.reduce((m,z)=>Math.abs(X(z)-px)<Math.abs(X(m)-px)?z:m);marca.setAttribute('cx',X(x));marca.setAttribute('cy',Y(x.v));marca.setAttribute('visibility','visible');muestra(x)};
    svg.onpointerleave=()=>{marca.setAttribute('visibility','hidden');muestra(fin_)};
    muestra(fin_);caja.replaceChildren(el('div',{className:'ipr'},precio,cambio,cuando),botones,svg)};
  pinta();return caja}
// Una sola serie por gráfica, con el primer y el último valor escritos
function grafica(c,l,nombre){if(l.length<2){c.replaceChildren(el('p',{className:'note',textContent:'Hay un solo precio. La línea aparece a partir del segundo.'}));return}
  const W=340,H=112,v=l.map(x=>x.v),mi=Math.min(...v),ma=Math.max(...v),pad=(ma-mi)*.08||ma*.02,t=x=>+D(x),t0=t(l[0].d),t1=t(l.at(-1).d),
    X=x=>5+(t(x)-t0)/(t1-t0||1)*(W-10),Y=n=>18+(1-(n-mi+pad)/(ma-mi+2*pad))*(H-52),ns='http://www.w3.org/2000/svg',
    s=(k,a,...h)=>{const e=document.createElementNS(ns,k);for(const i in a)e.setAttribute(i,a[i]);e.append(...h);return e},
    txt=(x,y,a,tx)=>s('text',{x,y,'text-anchor':a,'font-size':12,fill:'var(--muted)'},tx),pt=x=>X(x.d).toFixed(1)+' '+Y(x.v).toFixed(1),u=l.at(-1);
  c.replaceChildren(s('svg',{viewBox:`0 0 ${W} ${H}`,role:'img','aria-label':`Evolución de ${nombre}: de ${eur(l[0].v)} el ${dmy(l[0].d)} a ${eur(u.v)} el ${dmy(u.d)}`},
    s('path',{d:l.map((x,i)=>(i?'L':'M')+pt(x)).join(''),fill:'none',stroke:'var(--link)','stroke-width':2,'stroke-linejoin':'round'}),
    ...l.map((x,i)=>{const ext=!i||i===l.length-1;return s('g',{},s('circle',{cx:X(x.d),cy:Y(x.v),r:ext?4:2,fill:'var(--link)'}),s('circle',{cx:X(x.d),cy:Y(x.v),r:8,fill:'transparent'}),s('title',{},dmy(x.d)+': '+eur(x.v)))}),
    txt(0,Y(l[0].v)+18,'start',eur(l[0].v)),txt(W,Y(u.v)-9,'end',eur(u.v)),txt(0,H-3,'start',dmy(l[0].d)),txt(W,H-3,'end',dmy(u.d))))}
// Gastos programados sin pagar hasta la próxima nómina: fijos, previstos y lo apuntado a mano con fecha futura. El dinero que falta por entrar no cuenta
function programado(){const hoy=today(),P=per(hoy),l=inM(P);
  return(fin.fijos||[]).filter(f=>vig(f,P)).reduce((t,f)=>t+Math.max(0,Math.round(f.a*100)+tot(l.filter(x=>x.a<0&&x.c===f.c&&(!f.m||x.m===f.m)))),0)
    -(fin.previstos||[]).filter(p=>pvPer(p)===P&&p.a<0&&!llego(p,l)).reduce((t,p)=>t+Math.round(p.a*100),0)
    -tot(MAN.filter(x=>x.a<0&&isD(x.d)&&CAT[x.c]&&x.d>hoy&&per(x.d)===P))}
function pintaSync(){$('fsy').hidden=false;$('fsb').disabled=sync.busy;
  const sa=fin.saldo,ap=sa?sinCargar(today()):0,al=fin.hasta?dmy(fin.hasta):'';
  $('fsm').replaceChildren(...(sa?['En la cuenta ',el('strong',{textContent:eur(sa.c+ap)}),al?` · a ${al.slice(0,5)}${ap?' + apuntado':''}`:'',el('br'),'Saldo efectivo ',el('strong',{textContent:eur(sa.c+ap-programado())})]:[al&&`Extracto hasta ${al}`]));
  $('fse').textContent=[drv?.falta?`Faltan movimientos del ${dmy(drv.falta.desde)} al ${dmy(drv.falta.hasta)}.`:'',sync.st].filter(Boolean).join(' · ')}
// Lo que se puede gastar para llegar al día 1 del mes siguiente con el colchón: saldo, menos lo que falta por pagar en el mes natural, más la nómina si aún no ha llegado este mes
const esNom=x=>x.c==='nomina'&&x.a>0&&+x.d.slice(8)>=23,ultimo=m=>+iso(new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0))).slice(8);
function cuenta(M){const l=MV.filter(x=>x.d.startsWith(M)),fijos=(fin.fijos||[]).filter(f=>vig(f,M)).reduce((t,f)=>t+Math.max(0,Math.round(f.a*100)+tot(l.filter(x=>x.a<0&&x.c===f.c&&(!f.m||x.m===f.m)))),0),
    otros=(fin.previstos||[]).filter(p=>pvMes(p)===M&&p.a<0&&!llego(p,l)).reduce((t,p)=>t-Math.round(p.a*100),0),nom=l.some(esNom)?0:MV.find(esNom)?.a||0;
  const re=(fin.fijos||[]).filter(f=>vig(f,M)).reduce((t,f)=>t+reembolso(f,l),0);
  return{pend:fijos+otros-re,nom,d:fin.saldo.c+sinCargar(`${M}-${ultimo(M)}`)+nom-Math.round(fin.colchon*100)-fijos-otros+re}}
function pintaDisp(){const sa=fin.saldo,v=!!sa&&fin.colchon>0&&fm===today().slice(0,7);$('fdp').hidden=!v;if(!v)return;
  const M=today().slice(0,7),{pend,nom,d}=cuenta(M);
  $('fdl').textContent=d<0?'Te falta para el colchón':`Puedes gastar hasta el ${ultimo(M)}/${M.slice(5)}`;$('fdv').textContent=eur(Math.abs(d));$('fdv').className=d<0?'red':'';}
// Semanas (de lunes a domingo) del mes natural que se ve, cada una con lo gastado sobre lo disponible. El total del mes (lo ya gastado más lo que queda)
// menos lo gastado en semanas cerradas se reparte entre las que faltan, según sus días. La semana en curso reserva su parte. Los gastos previstos con fecha ya están descontados y no cuentan aquí. Lo gastado son solo los cargos: el dinero que entra (un Bizum, una devolución) sube lo disponible, no borra lo gastado
function pintaSem(){const hoy=today(),M=hoy.slice(0,7),v=!!fin.saldo&&fin.colchon>0&&fm>=M;$('mw').hidden=!v;if(!v)return;
  let libre;if(fm===M)libre=cuenta(M).d;else{const c=cuenta(fm);libre=c.nom-c.pend+Math.min(0,cuenta(M).d)}
  const plan=new Set();for(const p of fin.previstos||[])if(p.d&&!p.m){const x=MV.find(y=>!plan.has(y)&&y.a===Math.round(p.a*100)&&y.d>=p.desde&&!isF(y));if(x)plan.add(x)}
  const n=ultimo(fm),dia=d=>`${fm}-${String(d).padStart(2,'0')}`,sem=[];
  for(let d=1;d<=n;){const h=Math.min(n,d+(7-D(dia(d)).getUTCDay())%7);sem.push({a:d,b:h,g:-tot(MV.filter(x=>x.a<0&&x.d>=dia(d)&&x.d<=dia(h)&&VAR.includes(x.c)&&!isF(x)&&!plan.has(x)))});d=h+1}
  const total=libre+sem.reduce((t,w)=>t+w.g,0);let queda=total,dias=n;
  $('mw').replaceChildren(...sem.map(w=>{const pasada=dia(w.b)<hoy,actual=!pasada&&dia(w.a)<=hoy,k=w.b-w.a+1,cupo=queda*k/dias;
    queda-=pasada?w.g:actual?Math.max(w.g,cupo):cupo;dias-=k;
    const q=Math.max(0,cupo),pasado=w.g>q+.5,t=w.a===w.b?`${w.a}`:`${w.a}–${w.b}`,bar=el('i');const lleno=(pasado?100:q>0?w.g/q*100:0)+'%';bar.style.width=lleno;bar.style.setProperty('--p',lleno);
    const li=el('li',{className:(actual?'hoy':pasada?'old':'')+(pasado?' over':'')},el('span',{textContent:t}),el('strong',{},el('b',{textContent:e0(w.g)})),el('small',{textContent:`de ${e0(q)}`}),el('em',{},bar));
    li.setAttribute('aria-label',`${t} de ${mshort(fm)}: gastado ${e0(w.g)} de ${e0(q)} disponibles`);return li}))}
// Previstos con fecha (d): cuentan en el mes de nómina y en el mes natural de esa fecha, y desaparecen cuando entra un cargo del mismo importe, que no sea de un gasto fijo, desde que se apuntaron (desde). Sin fecha, p es el mes
const pvPer=v=>v.d?per(v.d):v.p,pvMes=v=>v.d?v.d.slice(0,7):v.p,llego=(v,l)=>v.d&&!v.m?MV.some(x=>x.a===Math.round(v.a*100)&&x.d>=v.desde&&!isF(x)):l.some(x=>v.m?x.m===v.m:x.c===v.c);
// Reembolso mensual de un fijo (f.r = {de, a}): se espera hasta que entra un ingreso de esa persona por ese importe
const reembolso=(f,l)=>f.r&&!l.some(x=>x.m===f.r.de&&x.a===Math.round(f.r.a*100))?Math.round(f.r.a*100):0;
const tot=l=>l.reduce((t,x)=>t+x.a,0);
// Cuentas de una lista de movimientos, en céntimos; los gastos salen en positivo
function sums(l){const by={};for(const k in CAT)by[k]=tot(l.filter(x=>x.c===k));const inc=INC.reduce((t,k)=>t+by[k],0),va=-VAR.reduce((t,k)=>t+by[k],0),al=-by.alquiler,su=-by.suscripciones,inv=-by.inversion,ga=va+al+su+inv;return{by,inc,va,al,su,inv,ga,ah:inc-ga}}
const FC=['alquiler','suscripciones','inversion'],vig=(f,m)=>f.desde<=m&&(!f.hasta||m<=f.hasta),isF=x=>FC.includes(x.c)||fin.fijos.some(f=>f.m===x.m&&f.c===x.c&&(!f.hasta||f.antes||vig(f,x.p)));
const inM=m=>MV.filter(x=>x.p===m);
const mrow=x=>el('li',{},el('button',{onclick:()=>mopen(x)},el('div',{},el('b',{textContent:x.m}),el('small',{textContent:dmy(x.d)+(x.man?' · apuntado a mano':'')})),el('strong',{className:x.a>0?'pos':'',textContent:(x.a>0?'+':'')+eur(x.a)})));
// Un previsto apuntado se toca para cambiarlo o borrarlo; los que salen de un gasto fijo se cambian en la lista de fijos
const prow=(x,n,t)=>x.v?el('li',{},el('button',{onclick:()=>popen(x.v)},el('div',{},el('span',{textContent:n}),el('small',{textContent:'Previsto'+(x.v.d?' · '+dmy(x.v.d):'')})),el('strong',{className:x.a>0&&!INC.includes(x.c)?'pos':'',textContent:t}))):line(n,t,'Previsto');
const line=(a,b,c,p)=>el('li',{},el('span',{textContent:a},...(c?[el('small',{textContent:c})]:[])),el('strong',{className:p||'',textContent:b}));
// Categoría en una línea, con + para desplegar sus gastos
function grp(k,name,mid,val,cls,kids){
  const o=opened.has(k),b=el('button',{onclick:()=>{o?opened.delete(k):opened.add(k);fdraw()}},el('div',{},el('b',{textContent:name},el('em',{textContent:o?'−':'+',ariaHidden:'true'})),el('small',{textContent:mid})),el('strong',{className:cls,textContent:val}));
  b.dataset.k=k;b.setAttribute('aria-expanded',o);
  return el('li',{},b,...(o?[el('ul',{className:'rows sub2'},...kids())]:[]))}
// Cuotas que faltan de un gasto con final, contando el mes que se ve si aún no está pagado
const cuotas=(f,m,ok)=>{if(!f.hasta||f.hasta===f.desde)return f.n;const k=(+f.hasta.slice(0,4)-+m.slice(0,4))*12+ +f.hasta.slice(5)-+m.slice(5)+(ok?0:1);return f.n+(k>0?` (${k===1?'queda':'quedan'} ${k})`:' (terminado)')};
// Orden por importe de cada lista: € de menor a mayor, €€€ de mayor a menor
const ORD={of:false,ov:false};
for(const k in ORD){try{ORD[k]=localStorage.getItem('mislibros-'+k)==='1'}catch(e){}$(k).onclick=()=>{ORD[k]=!ORD[k];try{localStorage.setItem('mislibros-'+k,ORD[k]?'1':'0')}catch(e){}fdraw()}}
const porImporte=(k,v)=>(a,b)=>ORD[k]?v(b)-v(a):v(a)-v(b);
// Agrupa por nombre, en el orden elegido o, sin él, en el que llegan (del más reciente al más antiguo): los nombres repetidos salen en una línea con + y su detalle
const porNombre=(k,o,xs,nom,val,uno,varios)=>{const g=new Map();for(const x of xs)g.set(nom(x),[...(g.get(nom(x))||[]),x]);const sum=h=>h.reduce((t,x)=>t+val(x),0);
  return(o?[...g].sort(porImporte(o,([,h])=>sum(h))):[...g]).map(([n,h])=>h.length>1?grp(k+'-'+n,n,pl(h.length,'pago','pagos'),...varios(sum(h)),()=>h.map(uno)):uno(h[0]))};
const gtot=v=>el('li',{className:'ft'},el('span',{textContent:'Total'}),el('strong',{textContent:v}));
function acc(k,name,val,pct,note,red,kids){
  const o=opened.has(k),b=el('button',{className:'acc',onclick:()=>{o?opened.delete(k):opened.add(k);fdraw()}}),i=el('i',{className:red?'over':'dis'});i.style.width=Math.max(0,Math.min(100,pct))+'%';b.setAttribute('aria-expanded',o);b.dataset.k=k;
  b.append(el('p',{},el('b',{textContent:name}),el('strong',{textContent:val})),el('div',{className:'bar'},i),el('small',{className:red?'red':'',textContent:note}));
  return el('li',{},b,...(o?[el('ul',{className:'sub2'},...kids())]:[]))}
// Meses transcurridos hasta el último movimiento de la lista (ordenada de más reciente a más antiguo)
const mesesDe=l=>{const e=l[0]?.d,p=l[0]?.p;if(!e)return 1;const k=+p.slice(5);return e.slice(0,7)===p?k-1+(+e.slice(8))/new Date(Date.UTC(+e.slice(0,4),k,0)).getUTCDate():e<p?k-1+((D(e)-D(ini(p)))/864e5+1)/30:k};
// Gastos fijos y variables pasan a ser líneas del resumen que se despliegan, con las filas que ya pintan #mf y #mc
// Iconos de Material Symbols (Apache 2.0), por fila del resumen o categoría
const MI={'vac':'M756-148 558-346q-11-11-11-28t11-28q11-11 28-11t28 11l198 198q11 11 11 28t-11 28q-11 11-28 11t-28-11Zm-575-72q-31-50-46-104.5T120-436q0-78 29-152t89-134q60-60 134.5-89.5T525-841q57 0 111.5 15.5T740-779q31 20 33 57t-26 65L303-213q-28 28-65.5 26T181-220Zm65-50 54-54q-16-21-30.5-43T243-411q-12-22-21-44t-16-43q-11 59-1.5 118T246-270Zm112-110 222-224q-43-33-86.5-53.5t-81.5-28q-38-7.5-68.5-2.5T296-666q-17 18-22 48.5t2.5 69q7.5 38.5 28 81.5t53.5 87Zm334-334q-53-32-112-42t-118 2q22 7 44 16t44 20.5q22 11.5 43.5 26T636-660l56-54Z','ing':'M560-440q-50 0-85-35t-35-85q0-50 35-85t85-35q50 0 85 35t35 85q0 50-35 85t-85 35ZM280-320q-33 0-56.5-23.5T200-400v-320q0-33 23.5-56.5T280-800h560q33 0 56.5 23.5T920-720v320q0 33-23.5 56.5T840-320H280Zm80-80h400q0-33 23.5-56.5T840-480v-160q-33 0-56.5-23.5T760-720H360q0 33-23.5 56.5T280-640v160q33 0 56.5 23.5T360-400Zm400 240H120q-33 0-56.5-23.5T40-240v-400q0-17 11.5-28.5T80-680q17 0 28.5 11.5T120-640v400h640q17 0 28.5 11.5T800-200q0 17-11.5 28.5T760-160ZM280-400v-320 320Z','n-fijos':'M200-80q-33 0-56.5-23.5T120-160v-560q0-33 23.5-56.5T200-800h40v-40q0-17 11.5-28.5T280-880q17 0 28.5 11.5T320-840v40h320v-40q0-17 11.5-28.5T680-880q17 0 28.5 11.5T720-840v40h40q33 0 56.5 23.5T840-720v200q0 17-11.5 28.5T800-480q-17 0-28.5-11.5T760-520v-40H200v400h240q17 0 28.5 11.5T480-120q0 17-11.5 28.5T440-80H200ZM760 0q-64 0-114.5-35.5T573-128q-5-11 2.5-21.5T595-160q14 0 25.5 8.5T639-130q18 32 50 51t71 19q58 0 99-41t41-99q0-58-41-99t-99-41q-29 0-54 10.5T662-300h28q13 0 21.5 8.5T720-270q0 13-8.5 21.5T690-240h-90q-17 0-28.5-11.5T560-280v-90q0-13 8.5-21.5T590-400q13 0 21.5 8.5T620-370v27q27-26 63-41.5t77-15.5q83 0 141.5 58.5T960-200q0 83-58.5 141.5T760 0ZM200-640h560v-80H200v80Zm0 0v-80 80Z','n-var':'M240-80q-50 0-85-35t-35-85v-80q0-17 11.5-28.5T160-320h80v-536q0-7 6-9.5t11 2.5l29 29q6 6 14 6t14-6l32-32q6-6 14-6t14 6l32 32q6 6 14 6t14-6l32-32q6-6 14-6t14 6l32 32q6 6 14 6t14-6l32-32q6-6 14-6t14 6l32 32q6 6 14 6t14-6l32-32q6-6 14-6t14 6l32 32q6 6 14 6t14-6l29-29q5-5 11-2.5t6 9.5v656q0 50-35 85t-85 35H240Zm480-80q17 0 28.5-11.5T760-200v-560H320v440h320q17 0 28.5 11.5T680-280v80q0 17 11.5 28.5T720-160ZM400-680h160q17 0 28.5 11.5T600-640q0 17-11.5 28.5T560-600H400q-17 0-28.5-11.5T360-640q0-17 11.5-28.5T400-680Zm0 120h160q17 0 28.5 11.5T600-520q0 17-11.5 28.5T560-480H400q-17 0-28.5-11.5T360-520q0-17 11.5-28.5T400-560Zm280-40q-17 0-28.5-11.5T640-640q0-17 11.5-28.5T680-680q17 0 28.5 11.5T720-640q0 17-11.5 28.5T680-600Zm0 120q-17 0-28.5-11.5T640-520q0-17 11.5-28.5T680-560q17 0 28.5 11.5T720-520q0 17-11.5 28.5T680-480ZM240-160h360v-80H200v40q0 17 11.5 28.5T240-160Zm-40 0v-80 80Z','alquiler':'M240-200h120v-200q0-17 11.5-28.5T400-440h160q17 0 28.5 11.5T600-400v200h120v-360L480-740 240-560v360Zm-80 0v-360q0-19 8.5-36t23.5-28l240-180q21-16 48-16t48 16l240 180q15 11 23.5 28t8.5 36v360q0 33-23.5 56.5T720-120H560q-17 0-28.5-11.5T520-160v-200h-80v200q0 17-11.5 28.5T400-120H240q-33 0-56.5-23.5T160-200Zm320-270Z','deporte':'M282-622 168-508q-11 11-27.5 11.5T112-508q-11-11-11.5-27.5T111-564l29-30-28-28q-12-12-12-28t12-28l56-56-29-30q-11-11-11-27.5t12-28.5q11-11 27.5-11.5T196-821l30 29 56-56q12-12 28-12t28 12l28 28 30-29q11-11 27.5-11t28.5 12q11 11 11 28t-11 28L338-678l340 340 114-114q11-11 27.5-11.5T848-452q11 11 11.5 27.5T849-396l-29 30 28 28q12 12 12 28t-12 28l-56 56 29 30q11 11 11 27.5T820-140q-11 11-27.5 11.5T764-139l-30-29-56 56q-12 12-28 12t-28-12l-28-28-30 29q-11 11-27.5 11T508-112q-11-11-11-28t11-28l114-114-340-340Z','bares':'M280-600v-240q0-17 11.5-28.5T320-880q17 0 28.5 11.5T360-840v240h40v-240q0-17 11.5-28.5T440-880q17 0 28.5 11.5T480-840v240q0 56-34.5 98T360-446v326q0 17-11.5 28.5T320-80q-17 0-28.5-11.5T280-120v-326q-51-14-85.5-56T160-600v-240q0-17 11.5-28.5T200-880q17 0 28.5 11.5T240-840v240h40Zm400 200h-80q-17 0-28.5-11.5T560-440v-240q0-70 51.5-135T718-880q18 0 30 14t12 33v713q0 17-11.5 28.5T720-80q-17 0-28.5-11.5T680-120v-280Z','salud':'M420-440v60q0 17 11.5 28.5T460-340h40q17 0 28.5-11.5T540-380v-60h60q17 0 28.5-11.5T640-480v-40q0-17-11.5-28.5T600-560h-60v-60q0-17-11.5-28.5T500-660h-40q-17 0-28.5 11.5T420-620v60h-60q-17 0-28.5 11.5T320-520v40q0 17 11.5 28.5T360-440h60Zm60 356q-7 0-13-1t-12-3q-135-45-215-166.5T160-516v-189q0-25 14.5-45t37.5-29l240-90q14-5 28-5t28 5l240 90q23 9 37.5 29t14.5 45v189q0 140-80 261.5T505-88q-6 2-12 3t-13 1Zm0-80q104-33 172-132t68-220v-189l-240-90-240 90v189q0 121 68 220t172 132Zm0-316Z','coche':'M240-200v20q0 25-17.5 42.5T180-120q-25 0-42.5-17.5T120-180v-286q0-7 1-14t3-13l75-213q8-24 29-39t47-15h410q26 0 47 15t29 39l75 213q2 6 3 13t1 14v286q0 25-17.5 42.5T780-120q-25 0-42.5-17.5T720-180v-20H240Zm-8-360h496l-42-120H274l-42 120Zm-32 80v200-200Zm100 160q25 0 42.5-17.5T360-380q0-25-17.5-42.5T300-440q-25 0-42.5 17.5T240-380q0 25 17.5 42.5T300-320Zm360 0q25 0 42.5-17.5T720-380q0-25-17.5-42.5T660-440q-25 0-42.5 17.5T600-380q0 25 17.5 42.5T660-320Zm-460 40h560v-200H200v200Z','compras':'M240-80q-33 0-56.5-23.5T160-160v-480q0-33 23.5-56.5T240-720h80q0-66 47-113t113-47q66 0 113 47t47 113h80q33 0 56.5 23.5T800-640v480q0 33-23.5 56.5T720-80H240Zm0-80h480v-480h-80v80q0 17-11.5 28.5T600-520q-17 0-28.5-11.5T560-560v-80H400v80q0 17-11.5 28.5T360-520q-17 0-28.5-11.5T320-560v-80h-80v480Zm160-560h160q0-33-23.5-56.5T480-800q-33 0-56.5 23.5T400-720ZM240-160v-480 480Z','super':'M280-80q-33 0-56.5-23.5T200-160q0-33 23.5-56.5T280-240q33 0 56.5 23.5T360-160q0 33-23.5 56.5T280-80Zm400 0q-33 0-56.5-23.5T600-160q0-33 23.5-56.5T680-240q33 0 56.5 23.5T760-160q0 33-23.5 56.5T680-80ZM246-720l96 200h280l110-200H246Zm-38-80h590q23 0 35 20.5t1 41.5L692-482q-11 20-29.5 31T622-440H324l-44 80h440q17 0 28.5 11.5T760-320q0 17-11.5 28.5T720-280H280q-45 0-68-39.5t-2-78.5l54-98-144-304H80q-17 0-28.5-11.5T40-840q0-17 11.5-28.5T80-880h65q11 0 21 6t15 17l27 57Zm134 280h280-280Z','viajes':'M480-120 377-91q-14 4-25.5-4.5T340-118q0-12 3-19.5t8-11.5l69-51v-220l-291 86q-19 5-34-6t-15-31q0-15 5-25t14-15l321-189v-220q0-25 17.5-42.5T480-880q25 0 42.5 17.5T540-820v220l321 189q9 5 14 15t5 25q0 20-15 31t-34 6l-291-86v220l69 51q5 4 8 11.5t3 19.5q0 14-11.5 22.5T583-91l-103-29Z','ocio':'m297-581 149-243q6-10 15-14.5t19-4.5q10 0 19 4.5t15 14.5l149 243q6 10 6 21t-5 20q-5 9-14 14.5t-21 5.5H331q-12 0-21-5.5T296-540q-5-9-5-20t6-21ZM700-80q-75 0-127.5-52.5T520-260q0-75 52.5-127.5T700-440q75 0 127.5 52.5T880-260q0 75-52.5 127.5T700-80Zm-580-60v-240q0-17 11.5-28.5T160-420h240q17 0 28.5 11.5T440-380v240q0 17-11.5 28.5T400-100H160q-17 0-28.5-11.5T120-140Zm580-20q42 0 71-29t29-71q0-42-29-71t-71-29q-42 0-71 29t-29 71q0 42 29 71t71 29Zm-500-20h160v-160H200v160Zm202-420h156l-78-126-78 126Zm78 0ZM360-340Zm340 80Z','suscripciones':'M160-80q-33 0-56.5-23.5T80-160v-400q0-33 23.5-56.5T160-640h640q33 0 56.5 23.5T880-560v400q0 33-23.5 56.5T800-80H160Zm0-80h640v-400H160v400Zm271-61 184-122q9-6 9-17t-9-17L431-499q-10-7-20.5-1.5T400-483v246q0 12 10.5 17.5T431-221ZM200-680q-17 0-28.5-11.5T160-720q0-17 11.5-28.5T200-760h560q17 0 28.5 11.5T800-720q0 17-11.5 28.5T760-680H200Zm120-120q-17 0-28.5-11.5T280-840q0-17 11.5-28.5T320-880h320q17 0 28.5 11.5T680-840q0 17-11.5 28.5T640-800H320ZM160-160v-400 400Z','transporte':'M320-200v20q0 25-17.5 42.5T260-120q-25 0-42.5-17.5T200-180v-62q-18-20-29-44.5T160-340v-380q0-83 77-121.5T480-880q172 0 246 37t74 123v380q0 29-11 53.5T760-242v62q0 25-17.5 42.5T700-120q-25 0-42.5-17.5T640-180v-20H320Zm162-560h224-448 224Zm158 280H240h480-80Zm-400-80h480v-120H240v120Zm100 240q25 0 42.5-17.5T400-380q0-25-17.5-42.5T340-440q-25 0-42.5 17.5T280-380q0 25 17.5 42.5T340-320Zm280 0q25 0 42.5-17.5T680-380q0-25-17.5-42.5T620-440q-25 0-42.5 17.5T560-380q0 25 17.5 42.5T620-320ZM258-760h448q-15-17-64.5-28.5T482-800q-107 0-156.5 12.5T258-760Zm62 480h320q33 0 56.5-23.5T720-360v-120H240v120q0 33 23.5 56.5T320-280Z','bizum':'M40-272q0-34 17.5-62.5T104-378q62-31 126-46.5T360-440q66 0 130 15.5T616-378q29 15 46.5 43.5T680-272v32q0 33-23.5 56.5T600-160H120q-33 0-56.5-23.5T40-240v-32Zm800 112H738q11-18 16.5-38.5T760-240v-40q0-44-24.5-84.5T666-434q51 6 96 20.5t84 35.5q36 20 55 44.5t19 53.5v40q0 33-23.5 56.5T840-160ZM360-480q-66 0-113-47t-47-113q0-66 47-113t113-47q66 0 113 47t47 113q0 66-47 113t-113 47Zm400-160q0 66-47 113t-113 47q-11 0-28-2.5t-28-5.5q27-32 41.5-71t14.5-81q0-42-14.5-81T544-792q14-5 28-6.5t28-1.5q66 0 113 47t47 113ZM120-240h480v-32q0-11-5.5-20T580-306q-54-27-109-40.5T360-360q-56 0-111 13.5T140-306q-9 5-14.5 14t-5.5 20v32Zm240-320q33 0 56.5-23.5T440-640q0-33-23.5-56.5T360-720q-33 0-56.5 23.5T280-640q0 33 23.5 56.5T360-560Zm0 320Zm0-400Z','otros':'M160-280v80h640v-80H160Zm0-440h88q-5-9-6.5-19t-1.5-21q0-50 35-85t85-35q30 0 55.5 15.5T460-826l20 26 20-26q18-24 44-39t56-15q50 0 85 35t35 85q0 11-1.5 21t-6.5 19h88q33 0 56.5 23.5T880-640v440q0 33-23.5 56.5T800-120H160q-33 0-56.5-23.5T80-200v-440q0-33 23.5-56.5T160-720Zm0 320h640v-240H596l60 82q10 14 8 29.5T648-503q-14 10-29.5 7.5T593-511L480-664 367-511q-10 13-25.5 15.5T312-503q-14-10-16.5-25.5T303-558l59-82H160v240Zm200-320q17 0 28.5-11.5T400-760q0-17-11.5-28.5T360-800q-17 0-28.5 11.5T320-760q0 17 11.5 28.5T360-720Zm240 0q17 0 28.5-11.5T640-760q0-17-11.5-28.5T600-800q-17 0-28.5 11.5T560-760q0 17 11.5 28.5T600-720Z','inversion':'M237-120q-23 0-44.5-16T164-175q-25-84-41-145.5t-25.5-108Q88-475 84-511t-4-69q0-92 64-156t156-64h200q27-36 68.5-58t91.5-22q25 0 42.5 17.5T720-820q0 6-1.5 12t-3.5 11q-4 11-7.5 22t-5.5 24l91 91h47q17 0 28.5 11.5T880-620v210q0 13-7.5 23T852-372l-85 28-50 167q-8 26-29 41.5T640-120h-80q-33 0-56.5-23.5T480-200h-80q0 33-23.5 56.5T320-120h-83Zm3-80h80v-80h240v80h80l62-206 98-33v-141h-40L620-720q0-20 2.5-39t7.5-37q-29 8-51 27.5T547-720H300q-58 0-99 41t-41 99q0 41 21 140.5T240-200Zm400-320q17 0 28.5-11.5T680-560q0-17-11.5-28.5T640-600q-17 0-28.5 11.5T600-560q0 17 11.5 28.5T640-520Zm-160-80q17 0 28.5-11.5T520-640q0-17-11.5-28.5T480-680H360q-17 0-28.5 11.5T320-640q0 17 11.5 28.5T360-600h120Zm0 102Z'};
const mic=k=>{const e=el('span',{className:'mi',ariaHidden:'true'});e.innerHTML=`<svg viewBox="0 -960 960 960" fill="currentColor"><path d="${MI[k]||MI.ocio}"/></svg>`;return e};
function plegado(s,fx,re,lp,V){const filas=k=>[...$(k).children].filter(x=>!x.matches('.ft,.st')),F=filas('mf'),W=filas('mc'),n=l=>pl(l.length,'categoría','categorías'),[a,b]=[...$('mr').children].slice(-3,-1);
  const orden=k=>el('button',{textContent:ORD[k]?'De mayor a menor':'De menor a mayor',onclick:()=>$(k).click()}),her=(...x)=>el('li',{className:'her'},...x);
  const cob=$('mr').querySelector('[data-k=ing] small');if(cob)cob.textContent=pl(lp.filter(x=>INC.includes(x.c)).length,'cobro','cobros');
  const g={};for(const x of V)g[x.c]=(g[x.c]||0)-x.a;const mx=Math.max(1,...Object.values(g));
  for(const li of W){const t=li.querySelector('button'),v=g[t.dataset.k.slice(2)];if(v>0){const i=el('i');i.style.width=v/mx*100+'%';t.append(el('span',{className:'pb',ariaHidden:'true'},i))}}
  if(F.length)a.replaceWith(grp('n-fijos','Gastos fijos',n(F),eur(-fx),'',()=>[her(orden('of'),el('button',{textContent:'Editar',onclick:()=>$('fe1').click()})),...F]));
  if(W.length)b.replaceWith(grp('n-var','Gastos variables',n(W),eur(-re),'',()=>[her(orden('ov')),...W]))}
function fdraw(){
  if(fstate!=='ok')return fab();
  const foc=document.activeElement?.dataset?.k;
  $('fmsg').hidden=true;['fmes','fano'].forEach((x,i)=>{$(x).hidden=i!==ftab;$('f'+i).setAttribute('aria-pressed',i===ftab)});
  const cur=per(today()),ms=[...new Set(MV.map(x=>x.p))].sort(),nx=iso(new Date(Date.UTC(+cur.slice(0,4),+cur.slice(5),1))).slice(0,7),last=ms.at(-1)>nx?ms.at(-1):nx,first=ms[0]||cur;
  const hoyM=today().slice(0,7);if(!fm)fm=ms.includes(hoyM)?hoyM:ms.includes(cur)?cur:ms.at(-1)||cur;
  pintaSync();pintaDisp();pintaSem();pintaInv();
  // Mes
  const l=inM(fm),F=(fin.fijos||[]).filter(f=>vig(f,fm)),pagosDe=f=>l.filter(x=>x.a<0&&x.c===f.c&&(!f.m||x.m===f.m));
  // Previsión: en los meses con previstos se suma lo que falta por llegar; cada previsto desaparece cuando entra su movimiento real
  const pv=fm>=cur?(fin.previstos||[]).filter(v=>pvPer(v)===fm):[],PR=pv.length?[...pv.filter(v=>!llego(v,l)).map(v=>({m:v.n,...(SUB[v.c]?{c:SUB[v.c].de,sub:v.c}:{c:v.c}),a:Math.round(v.a*100),prev:true,v})),...F.map(f=>({m:f.n,c:f.c,a:Math.min(0,-tot(pagosDe(f))-Math.round(f.a*100)),prev:true,fijo:true})).filter(x=>x.a),...F.filter(f=>reembolso(f,l)).map(f=>({m:`${f.r.de} (reembolso)`,c:'bizum',a:reembolso(f,l),prev:true}))]:[];
  const lp=[...l,...PR],esF=x=>x.prev?!!x.fijo:isF(x),cuando=x=>x.prev?'Previsto':dmy(x.d),s=sums(lp),fx=-tot(lp.filter(esF)),re=s.ga-fx;
  $('mn').textContent=cap(mname(fm));$('mp').disabled=fm<=first;$('mx').disabled=fm>=last;
  $('mh').textContent=e0(s.ga);$('mh').dataset.l=`${PR.length?'Previsto':'Gastado'} en ${mname(fm).split(' ')[0]}`;$('mh').setAttribute('aria-label',`${PR.length?'Previsto':'Gastado'} en ${mshort(fm)}: ${e0(s.ga)}`);
  const rest=s.ah;
  $('mr').replaceChildren(s.inc?grp('ing','Ingresos','',eur(s.inc),'',()=>{const g={};for(const x of lp)if(INC.includes(x.c))(g[x.c==='nomina'?'Nómina':x.m]??=[]).push(x);
    return Object.entries(g).sort((a,b)=>tot(b[1])-tot(a[1])).map(([n,h])=>h.length>1?grp('ing-'+n,n,pl(h.length,'cobro','cobros'),eur(tot(h)),'',()=>h.map(x=>x.prev?prow(x,x.m,eur(x.a)):line(x.m,eur(x.a),cuando(x)))):h[0].prev?prow(h[0],n,eur(h[0].a)):line(n,eur(tot(h)),cuando(h[0])))}):line('Ingresos',eur(s.inc)),line('Gastos fijos',eur(-fx)),line('Gastos variables',eur(-re)),el('li',{className:'ft'},el('span',{textContent:'Total'}),el('strong',{className:rest<0?'red':'',textContent:eur(rest),ariaLabel:(rest<0?'Falta ':'Disponible ')+eur(Math.abs(rest))})));
  const G={},used=new Set();for(const f of F){const h=pagosDe(f),p=-tot(h);h.forEach(x=>used.add(x));const ok=p>=Math.round(f.a*100);(G[f.c]??=[]).push({n:cuotas(f,fm,ok),a:f.a,h,p,ok})}
  // Pagos fijos que no están en la lista de fijos (meses anteriores, por ejemplo)
  for(const x of l)if(isF(x)&&!used.has(x))(G[x.c]??=[]).push({n:x.m,a:-x.a/100,h:[x],p:-x.a,ok:true});
  const gs=g=>g.reduce((t,x)=>t+x.a,0);
  for(const k in ORD){$(k).textContent=ORD[k]?'€€€':'€';$(k).setAttribute('aria-label',ORD[k]?'Ordenado de mayor a menor. Cambiar a menor a mayor':'Ordenado de menor a mayor. Cambiar a mayor a menor')}
  for(const c in G)G[c].sort(porImporte('of',x=>x.a));
  $('mfs').hidden=!Object.keys(G).length;$('fe1').hidden=!F.length;
  $('mf').replaceChildren(...Object.keys(CAT).filter(c=>G[c]).sort(porImporte('of',c=>gs(G[c]))).map(c=>{const g=G[c],n=g.filter(x=>x.ok).length;
    return grp('f-'+c,CAT[c],n===g.length?'Pagado':n?`${n} de ${g.length}`:'Pendiente',eF(gs(g)),'',()=>porNombre('f-'+c,'of',g,x=>x.n,x=>x.a,({n,a,h,p,ok})=>line(n,eF(a),ok?dmy(h.at(-1).d):p>0?`Van ${eur(p)}`:'Pendiente'),t=>[eF(t),'']))}),gtot(eF(Object.values(G).reduce((t,g)=>t+gs(g),0))));
  const V=lp.filter(x=>VAR.includes(x.c)&&!esF(x)),mas=a=>a>0?'+'+eur(a):eur(-a),pago=x=>x.prev?prow(x,x.m,mas(x.a)):el('li',{},el('button',{onclick:()=>mopen(x)},el('div',{},el('span',{textContent:x.m}),el('small',{textContent:dmy(x.d)})),el('strong',{className:x.a>0?'pos':'',textContent:mas(x.a)}))),nombres=(k,xs)=>porNombre(k,null,xs,x=>x.m,x=>-x.a,pago,t=>[mas(-t),t<0?'pos':'']);
  $('mc').replaceChildren(...VAR.map(k=>({k,g:V.filter(x=>x.c===k)})).filter(x=>x.g.length).sort(porImporte('ov',x=>-tot(x.g))).map(({k,g})=>grp('m-'+k,CAT[k],g.every(x=>x.prev)?'Previsto':pl(g.length,'pago','pagos'),mas(tot(g)),tot(g)>0?'pos':'',()=>[...Object.keys(SUB).filter(u=>g.some(x=>x.sub===u)).map(u=>{const h=g.filter(x=>x.sub===u);return grp('m-'+k+'-'+u,SUB[u].n,pl(h.length,'pago','pagos'),mas(tot(h)),tot(h)>0?'pos':'',()=>nombres('m-'+k+'-'+u,h))}),...nombres('m-'+k,g.filter(x=>!x.sub))]))
    ,V.length?gtot(mas(tot(V))):el('li',{className:'st',textContent:'Aún no hay gastos variables este mes.'}));
  plegado(s,fx,re,lp,V);for(const t of $('mr').querySelectorAll(':scope>li>button,:scope>li>.sub2>li>button')){const k=t.dataset.k;if(MI[k])t.prepend(mic(k));else if(/^[fm]-[a-z]+$/.test(k||''))t.prepend(mic(k.slice(2)))}
  const q=plain($('fq').value.trim()),r=q?MV.filter(x=>plain(x.m).includes(q)):[];
  $('fqn').hidden=!q;$('fql').hidden=!r.length;$('fqn').textContent=r.length?`${pl(r.length,'movimiento','movimientos')}, ${eur(tot(r))} en total.`+(r.length>60?' Se ven los 60 más recientes.':''):'Ningún movimiento coincide.';$('fql').replaceChildren(...r.slice(0,60).map(mrow));
  // Año
  const Y=fm.slice(0,4),yl=MV.filter(x=>x.p.startsWith(Y)),y=sums(yl),M=Array.from({length:12},(_,i)=>`${Y}-${String(i+1).padStart(2,'0')}`),S=M.map(m=>sums(inM(m)));const nm=mesesDe(yl);
  $('al').textContent=y.ah<0?`Has gastado de más en ${Y}`:`Ahorrado en ${Y}`;$('ah').textContent=e0(Math.abs(y.ah));$('ah').className='big'+(y.ah<0?' neg':'');
  $('an').textContent=`Ingresos ${e0(y.inc)}, gastos ${e0(y.ga)}.`+(y.inc>0&&y.ah>0?` Es el ${Math.round(y.ah/y.inc*100)} % de lo ingresado.`:'')+` Al mes gastas ${e0(y.ga/nm)} de media. La inversión cuenta como gasto fijo.`;
  const mxv=Math.max(1,...S.map(x=>Math.max(x.inc,x.ga)));if(yi<0)yi=+fm.slice(5)-1;
  $('ychart').replaceChildren(...S.map((x,i)=>{const a=el('i'),b=el('i',{className:'dis'});a.style.cssText=`--c:var(--in);height:${Math.max(0,x.inc)/mxv*100}%`;b.style.height=Math.max(0,x.ga)/mxv*100+'%';const z=el('button',{onclick:()=>{yi=i;fdraw()},onmouseenter:()=>yread(i),onmouseleave:()=>yread(yi)},a,b);z.dataset.k='y'+i;z.setAttribute('aria-label',`${mshort(M[i])}: ingresos ${e0(x.inc)}, gastos ${e0(x.ga)}`);z.setAttribute('aria-pressed',i===yi);return z}));
  $('yl').replaceChildren(...[...'EFMAMJJASOND'].map(c=>el('span',{textContent:c})));
  const yread=i=>{const x=S[i];$('yread').replaceChildren(el('b',{textContent:cap(mshort(M[i]))}),`Ingresos ${eur(x.inc)}, gastos ${eur(x.ga)}. `+(x.ah<0?`Gastaste ${eur(-x.ah)} más de lo que ingresaste.`:`Ahorro: ${eur(x.ah)}.`))};yread(yi);
  const C=[...FC,...VAR].map(k=>({k,v:-y.by[k]})).sort((a,b)=>b.v-a.v),top=Math.max(1,C[0].v),all=Math.max(1,y.ga);
  $('ac').replaceChildren(...C.map(({k,v})=>acc('a-'+k,CAT[k],v<0?'+'+eur(-v):eur(v),v/top*100,`${nf(v/all*100)} % del gasto, ${e0(v/nm)} al mes`,false,()=>{const g={};for(const x of yl)if(x.c===k)(g[x.sub?SUB[x.sub].n:x.m]??=[]).push(x);const z=Object.entries(g).map(([n,q])=>[n,q.length,tot(q)]).sort((a,b)=>a[2]-b[2]);return[...z.slice(0,12).map(([n,c,t])=>el('li',{className:'st'},el('span',{textContent:`${n} (${c})`}),el('strong',{textContent:t>0?'+'+eur(t):eur(-t)}))),...(z.length>12?[el('li',{className:'st'},el('span',{textContent:`Otros ${z.length-12} conceptos`}),el('strong',{textContent:eur(-z.slice(12).reduce((t,x)=>t+x[2],0))}))]:[])]})));
  for(const t of $('ac').querySelectorAll('.acc'))t.prepend(mic(t.dataset.k.slice(2)));
  $('at').replaceChildren(...S.map((x,i)=>el('tr',{},el('td',{textContent:cap(mshort(M[i]))}),el('td',{textContent:e0(x.inc)}),el('td',{textContent:e0(x.ga)}),el('td',{className:x.ah<0?'red':'',textContent:e0(x.ah)}))));
  fab();if(foc)document.querySelector(`#finanzas [data-k="${CSS.escape(foc)}"]`)?.focus({preventScroll:true});
}
const MF=['mdn','mda','mdd','mdc'];
const signo=v=>{mv.s=v;for(const b of $('mk').children)b.setAttribute('aria-pressed',+b.dataset.s===v)};
function mopen(x,k){x=x?.o||x;
  mv={x:x||null,s:-1};const bank=x&&!x.man;$('mdt').textContent=bank?x.m:x?'Editar apunte':'Añadir movimiento';
  $('mdi').hidden=!bank;if(bank)$('mdi').replaceChildren(el('b',{textContent:(x.a>0?'+':'')+eur(x.a)}),dmy(x.d));
  $('mman').hidden=!!bank;for(const i of ['mk','mdd','mdc'])$(i).closest('label,fieldset').hidden=false;$('mdr').hidden=!bank;$('mdel').hidden=!x?.man;$('mdall').checked=!!k?.all;if(bank)$('mdr').lastElementChild.textContent=`Cambiar todos los de «${x.m}», también los futuros`;
  $('mdc').replaceChildren(...Object.entries(CAT).flatMap(([v,t])=>[[v,t],...Object.entries(SUB).filter(([,u])=>u.de===v).map(([w,u])=>[w,`${t}: ${u.n.toLowerCase()}`])]).map(([v,t])=>el('option',{value:v,textContent:t})));
  const f=k?.f??{mdn:x?.m??'',mda:x?String(Math.abs(x.a)/100).replace('.',','):'',mdd:x?.d??(per(today())===fm?today():ini(fm)),mdc:x?.sub??x?.c??'otros'};MF.forEach(i=>$(i).value=f[i]??'');signo(k?.s??(x?.a>0?1:-1));pop($('mdlg'))}
// El mismo diálogo, para un gasto previsto. Sin fecha ni comercio (la nómina) vale para todo el mes: solo se cambian el concepto y el importe
function popen(v){mopen(null);mv.p=v;$('mdt').textContent='Editar previsto';$('mdel').hidden=false;for(const i of ['mk','mdd','mdc'])$(i).closest('label,fieldset').hidden=!v.d&&!v.m;
  for(const o of [...$('mdc').options])if(FC.includes(o.value))o.remove();
  $('mdn').value=v.n;$('mda').value=String(Math.abs(v.a)).replace('.',',');$('mdd').value=v.d||'';$('mdc').value=v.c;signo(v.a>0?1:-1)}
const conPrevisto=f=>{const k=JSON.stringify(mv.p),i=fin.previstos.findIndex(y=>JSON.stringify(y)===k);if(i<0)throw Error('previsto');const l=[...fin.previstos];f(l,i);return db.doc('ajustes/finanzas').update({previstos:l})};
$('mk').onclick=e=>{const v=+e.target.dataset.s;if(!v)return;signo(v);if(v>0&&!INC.includes($('mdc').value))$('mdc').value='bizum';if(v<0&&INC.includes($('mdc').value))$('mdc').value='otros'};
const num=t=>{t=t.trim().replace(/\s|€/g,'');if(t.includes(','))t=t.replace(/\./g,'').replace(',','.');return /^\d+(\.\d{1,2})?$/.test(t)?+t:NaN};
const nid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
$('mform').onsubmit=e=>{e.preventDefault();const x=mv.x,c=$('mdc').value;
  if(x&&!x.man)return run(async()=>{if($('mdall').checked){const r=reglas.find(r=>r.m===x.m);await db.doc('reglas/'+(r?.id||'r'+nid())).set({m:x.m,c});for(const o of cambios.filter(o=>MV.some(y=>y.i===o.id&&y.m===x.m)))await db.doc('cambios/'+o.id).delete()}else await db.doc('cambios/'+x.i).set({c})});
  const a=num($('mda').value),v={m:$('mdn').value.trim(),a:Math.round(a*100)*mv.s,d:$('mdd').value,c};
  if(!v.m)return bad('mdlg','Escribe el concepto.');if(!(a>0))return bad('mdlg','Escribe el importe solo con números, por ejemplo 12,50.');if(!isD(v.d)&&(!mv.p||mv.p.d))return bad('mdlg','Elige la fecha.');
  if(mv.p){if(v.d&&per(v.d)<per(today()))return bad('mdlg','Elige una fecha de este mes o posterior.');
    return run(async()=>{await conPrevisto((l,i)=>{l[i]={...l[i],n:v.m,a:v.a/100,c,...(v.d?{d:v.d}:{})}});if(v.d){fm=per(v.d);fdraw()}})}
  run(async()=>{await db.doc('manual/'+(x?.i||'n'+nid())).set(v);fm=per(v.d);fdraw()})};
$('mdel').onclick=async()=>{if(mv.p){const v=mv.p;if(await run(()=>conPrevisto((l,i)=>l.splice(i,1)))){gone=()=>db.doc('ajustes/finanzas').update({previstos:[...fin.previstos,v]});toast('Previsto borrado.',true)}return}
  const x=manual.find(y=>y.id===mv.x?.i);if(!x)return;if(await run(()=>db.doc('manual/'+x.id).delete())){const{id,...d}=x;gone=['manual/'+id,d];toast('Apunte borrado.',true)}};
const bvals=()=>Object.fromEntries([...$('bdlg').querySelectorAll('input')].map(i=>[i.id,i.value]));
function bsum(){const f=[...$('bdlg').querySelectorAll('input')].reduce((s,i)=>s+(fin.fijos[+i.id.slice(3)]?.hasta?0:num(i.value)||0),0);$('bs').replaceChildren(el('b',{textContent:`${eF(f)} al mes`}),'Inversión incluida. Los pagos de un solo mes no se suman.')}
function bopen(k){const r=(id,n,v)=>el('label',{className:'lim'},el('span',{textContent:n}),el('input',{id,inputMode:'decimal',autocomplete:'off',value:k?.[id]??String(v).replace('.',',')}));
  $('bf').replaceChildren(...(fin.fijos||[]).map((f,i)=>r('bf-'+i,f.n+(f.hasta?`, solo ${mshort(f.hasta)}`:''),f.a)));bsum();pop($('bdlg'))}
$('bform').oninput=bsum;$('fe1').onclick=()=>bopen();
$('bform').onsubmit=e=>{e.preventDefault();const v=bvals(),n={};for(const k in v)n[k]=num(v[k]);if(Object.values(n).some(isNaN))return bad('bdlg','Revisa los importes: solo números, por ejemplo 59,16.');
  run(()=>db.doc('ajustes/finanzas').update({fijos:fin.fijos.map((f,i)=>({...f,a:n['bf-'+i]}))}))};
const mstep=n=>{const d=D(fm+'-01');d.setUTCMonth(d.getUTCMonth()+n);fm=iso(d).slice(0,7);yi=-1;fdraw()};$('mp').onclick=()=>mstep(-1);$('mx').onclick=()=>mstep(1);
[0,1].forEach(i=>$('f'+i).onclick=()=>{ftab=i;fdraw();scrollTo(0,0)});$('fq').oninput=()=>{fdraw()};
function fstart(h){
  ftab=h.ft===1?1:0;fm=h.fm||'';$('fq').value=h.fq||'';let p=h;
  const fail=e=>{if(e)console.error(e);clearTimeout(t);if(fstate==='load'){fstate='fail';$('fmsg').textContent='No se han podido cargar tus finanzas. Cierra la app y vuelve a abrirla.'}},t=setTimeout(fail,15000);
  if(!db)return fail();
  const on=(k,f)=>s=>{f(s);fgot[k]=1;if(Object.keys(fgot).length<5)return;if(!fin)return fail('sin ajustes');clearTimeout(t);fstate='ok';join();fdraw();
    if(p.m){const x=MV.find(y=>y.i===p.m.id);if(x||!p.m.id)mopen(x,p.m)}if(p.b)bopen(p.b);p={}},rows=s=>s.docs.map(d=>({...d.data(),id:d.id}));
  db.doc('ajustes/finanzas').onSnapshot(on('a',s=>fin=s.exists?s.data():null),fail);
  db.doc('ajustes/extractos').onSnapshot(s=>{drv=s.exists?s.data():null;fdraw()},e=>console.error(e));
  $('fsb').onclick=$('isb').onclick=()=>$('pdfs').click();
  db.doc('ajustes/lectura').onSnapshot(s=>{lectura={...LECTURA,...(s.exists?s.data():{})}},e=>console.error(e));
  // El color elegido va también en la copia de seguridad
  db.doc('ajustes/aspecto').onSnapshot(s=>{const t=s.exists?s.data().acento:null;if(TONOS[t]&&t!==tono){tono=t;tinte(root,t);keep('tono',t)}},e=>console.error(e));
  db.doc('ajustes/coste').onSnapshot(s=>{coste=s.exists?s.data():{};fdraw()},e=>console.error(e));
  db.collection('cotizaciones').limit(50).onSnapshot(s=>{cots=Object.fromEntries(rows(s).map(x=>[x.id,x.p||{}]));fdraw()},e=>console.error(e));
  db.doc('ajustes/precios').onSnapshot(s=>{precios=s.exists?s.data():{};fdraw()},e=>console.error(e));
  db.collection('inversion').limit(1000).onSnapshot(s=>{invs=rows(s).filter(x=>x.fecha&&x.posiciones);fdraw()},e=>console.error(e));
  const col=(n,f)=>db.collection(n).limit(1000).onSnapshot(on(n,s=>f(rows(s))),fail);
  col('movs',x=>meses=x);col('cambios',x=>cambios=x);col('reglas',x=>reglas=x);col('manual',x=>manual=x);
}
async function start(h){
  h=h||{};let w=h.sec;try{w=w||localStorage.getItem('mislibros-sec')}catch(e){}show(w);tab=h.tab?1:0;$('q').value=h.q||'';let pend=h.d;draw();
  const fail=()=>{if(state==='load'){state='fail';$('prog').textContent='No se ha podido cargar la lista';$('num').textContent='–';draw()}};
  const t=setTimeout(fail,15000);
  try{
    db=await abrir();await primeraVez();
    vstart(h);fstart(h);
    if(!db){clearTimeout(t);return fail()}
    assets={upload:subirImagen};
    db.collection('books').onSnapshot(s=>{
      clearTimeout(t);state='ok';books=s.docs.map(d=>({...d.data(),id:d.id}));draw();
      if(pend){const b=books.find(x=>x.id===pend.id);if(b||!pend.id)open(b,pend);pend=null}
    },e=>{console.error(e);clearTimeout(t);fail()});
  }catch(e){console.error(e);clearTimeout(t);fail();if(!db){vstart(h);fstart(h)}}
}
// ---------- Tus datos: extractos, copia de seguridad e inicio ----------
async function textoPdf(f){
  const pdf=await import('./vendor/pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc='./vendor/pdf.worker.min.mjs';
  const tarea=pdf.getDocument({data:new Uint8Array(await f.arrayBuffer()),isEvalSupported:false,disableFontFace:true,useSystemFonts:false});
  try{const d=await tarea.promise;let t='';for(let i=1;i<=d.numPages;i++)t+=(await(await d.getPage(i)).getTextContent()).items.map(x=>x.str+(x.hasEOL?'\n':' ')).join('')+'\n';return t}finally{tarea.destroy()}}
// Sin datos, la app arranca vacía y ofrece restaurar una copia
async function primeraVez(){
  for(const[p,v]of[['ajustes/finanzas',{fijos:[],previstos:[],colchon:0,hasta:''}],['ajustes/vacaciones',{year:YEAR,bolsa:0,hDay:8,hFri:8,hInt:7,intFrom:YEAR+'-07-01',intTo:YEAR+'-08-31'}]])if(!(await db.doc(p).get()).exists)await db.doc(p).set(v,{silencio:true});
  if(estado().vacio)datos()}
const mensaje=t=>{const e=$('ddlg').querySelector('.err');e.textContent=t||'';e.hidden=!t};
const fechaDe=t=>{const d=new Date(t);return dmy(iso(new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()))))};
const cuando=t=>t?'Última copia: '+fechaDe(t):'Aún no has guardado ninguna copia.';
let porRestaurar=null;
function aviso(){const{copia,cambio,vacio}=estado();$('datos').classList.toggle('aviso',!vacio&&cambio>copia&&Date.now()-copia>7*864e5)}
function datos(){const{copia,vacio}=estado();porRestaurar=null;mensaje('');$('dda').hidden=$('ddf').hidden=$('ddu').hidden=$('ddn').hidden=false;$('ddc').hidden=true;$('dcopia').hidden=vacio;$('ddu').textContent=vacio?'La app está vacía. Si tienes una copia, restáurala.':cuando(copia);if(!$('ddlg').open)$('ddlg').showModal()}
$('datos').onclick=datos;
$('dpdf').onclick=()=>$('pdfs').click();$('drest').onclick=()=>$('copias').click();$('dno').onclick=datos;
$('pdfs').onchange=async()=>{const a=[...$('pdfs').files];$('pdfs').value='';if(!a.length)return;$('ddlg').close();if(sec!=='inversion')$('s-finanzas').click();await leerPdf(a);if(sync.st)toast(sync.st);if(!sync.st.startsWith('No se ha')){sync.st='';fdraw()}};
// La copia es un archivo de texto: Android deja enviarlo a Drive desde el menú de compartir
$('dcopia').onclick=async()=>{if(busy)return;busy=true;mensaje('');
  try{const f=new File([await exportar()],`mi-dia-a-dia-${today()}.txt`,{type:'text/plain'});
    if(navigator.canShare?.({files:[f]}))await navigator.share({files:[f],title:f.name});
    else{const u=URL.createObjectURL(f),a=el('a',{href:u,download:f.name});a.click();setTimeout(()=>URL.revokeObjectURL(u),60000)}
    estado({copia:Date.now()});aviso();datos()}
  catch(e){if(e?.name!=='AbortError'){console.error(e);mensaje('No se ha podido guardar la copia. Inténtalo de nuevo.')}}
  finally{busy=false}};
$('copias').onchange=async()=>{const f=$('copias').files[0];$('copias').value='';if(!f)return;mensaje('');
  try{porRestaurar=revisar(await f.text());const n=Object.keys(porRestaurar.docs).length;
    if(estado().vacio)return restaurar();
    $('ddq').textContent=`Esta copia es del ${fechaDe(porRestaurar.fecha)}. Al restaurarla se sustituye todo lo que hay ahora en la app.`;
    $('dda').hidden=$('ddf').hidden=$('ddu').hidden=$('ddn').hidden=true;$('ddc').hidden=false}
  catch(e){console.error(e);mensaje('Este archivo no es una copia de la app.')}};
async function restaurar(){const c=porRestaurar;if(!c||busy)return;busy=true;
  try{await importar(c);$('ddlg').close();fm='';fdraw();aviso();toast('Copia restaurada.')}
  catch(e){console.error(e);datos();mensaje('No se ha podido restaurar. Tus datos siguen como estaban.')}
  finally{busy=false}}
$('dsi').onclick=restaurar;
// Cierres diarios de fondos conocidos: archivo público de este mismo sitio. Solo se guardan los de los fondos que hay en la cartera
async function cotizar(){
  try{const r=await fetch('./cotizaciones.json');if(!r.ok)return;const j=await r.json();
    for(const p of invs.at(-1)?.posiciones||[]){const n=j[p.isin]?.p;if(!n)continue;const v={...cots[p.isin]};let cambia=false;for(const d in n)if(isD(d)&&Number.isFinite(n[d])&&v[d]!==n[d]){v[d]=n[d];cambia=true}
      if(cambia)await db.doc('cotizaciones/'+p.isin).set({p:v},{silencio:true})}}
  catch(e){console.error(e)}}
try{fondos=await(await fetch('./fondos.json')).json()}catch(e){console.error(e)}
await start();
addEventListener('datos-cambiados',aviso);aviso();setTimeout(cotizar,1500);addEventListener('datos-restaurados',()=>setTimeout(cotizar,500));
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(e=>console.error(e));
