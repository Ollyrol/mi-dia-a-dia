// Datos de la app, guardados en IndexedDB en este dispositivo. No se envían a ningún sitio.
// Cada documento tiene una ruta «colección/id». Las carátulas van aparte, como imágenes.
const COLECCIONES=['ajustes','movs','cambios','reglas','manual','books','vacaciones','festivos','inversion','cotizaciones'];
const RUTA=new RegExp(`^(${COLECCIONES.join('|')})/[\\w.-]{1,100}$`),IMG=/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const docs=new Map(),urls=new Map(),oyentes=new Set();
let base=null;
const canal='BroadcastChannel'in self?new BroadcastChannel('mi-dia-a-dia'):null;
const fin=t=>new Promise((ok,no)=>{t.oncomplete=()=>ok();t.onerror=t.onabort=()=>no(t.error||Error('almacen'))});
const pide=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});

async function cargar(){
  const t=base.transaction(['docs','imagenes']),d=t.objectStore('docs'),i=t.objectStore('imagenes');
  const[k,v,ik,iv]=await Promise.all([pide(d.getAllKeys()),pide(d.getAll()),pide(i.getAllKeys()),pide(i.getAll())]);
  docs.clear();k.forEach((x,n)=>docs.set(x,v[n]));
  for(const u of urls.values())URL.revokeObjectURL(u);urls.clear();ik.forEach((x,n)=>urls.set(x,URL.createObjectURL(iv[n])))}

// Fecha de la última copia y del último cambio, para avisar cuando toca guardar otra
export function estado(n){let m={};try{m=JSON.parse(localStorage.getItem('datos')||'{}');if(n){m={...m,...n};localStorage.setItem('datos',JSON.stringify(m))}}catch(e){}
  return{copia:m.copia||0,cambio:m.cambio||0,vacio:![...docs.keys()].some(k=>!k.startsWith('ajustes/')&&!k.startsWith('cotizaciones/'))}}

const avisa=()=>{for(const f of oyentes)f()};
async function escribe(ruta,valor,op){
  if(!RUTA.test(ruta))throw Error('ruta');const t=base.transaction('docs','readwrite'),s=t.objectStore('docs');
  if(valor===undefined)s.delete(ruta);else s.put(valor,ruta);await fin(t);
  if(valor===undefined)docs.delete(ruta);else docs.set(ruta,structuredClone(valor));
  if(!op?.silencio){estado({cambio:Date.now()});dispatchEvent(new Event('datos-cambiados'))}
  canal?.postMessage(0);avisa()}

const foto=ruta=>({id:ruta.split('/')[1],exists:docs.has(ruta),data:()=>structuredClone(docs.get(ruta))});
function escucha(f,error){const g=()=>{try{f()}catch(e){error?error(e):console.error(e)}};oyentes.add(g);queueMicrotask(g);return()=>oyentes.delete(g)}
const db={
  doc:ruta=>({get:async()=>foto(ruta),set:(v,op)=>escribe(ruta,v,op),update:v=>escribe(ruta,{...docs.get(ruta),...v}),delete:()=>escribe(ruta),
    onSnapshot:(f,e)=>escucha(()=>f(foto(ruta)),e)}),
  collection:n=>{const c={limit:()=>c,onSnapshot:(f,e)=>escucha(()=>f({docs:[...docs.keys()].filter(k=>k.startsWith(n+'/')).sort().map(foto)}),e)};return c}};

export async function abrir(){
  const r=indexedDB.open('mi-dia-a-dia',1);r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('imagenes')};
  base=await pide(r);await cargar();if(canal)canal.onmessage=()=>cargar().then(avisa).catch(e=>console.error(e));return db}

export const imagen=id=>urls.get(id);
export async function subirImagen(blob){const id=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('');
  const t=base.transaction('imagenes','readwrite');t.objectStore('imagenes').put(blob,id);await fin(t);urls.set(id,URL.createObjectURL(blob));return{id}}

const aTexto=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(r.error);r.readAsDataURL(b)});
export async function exportar(){
  const i=base.transaction('imagenes').objectStore('imagenes'),[k,v]=await Promise.all([pide(i.getAllKeys()),pide(i.getAll())]),usadas=new Set([...docs].filter(([r])=>r.startsWith('books/')).map(([,d])=>d.cover)),imagenes={};
  for(let n=0;n<k.length;n++)if(usadas.has(k[n]))imagenes[k[n]]=await aTexto(v[n]);
  return JSON.stringify({app:'mi-dia-a-dia',version:1,fecha:new Date().toISOString(),docs:Object.fromEntries(docs),imagenes})}

// Comprueba una copia antes de tocar nada
export function revisar(texto){const c=JSON.parse(texto);if(c?.app!=='mi-dia-a-dia'||c.version!==1||isNaN(new Date(c.fecha)))throw Error('copia');
  const d=Object.entries(c.docs||{}),i=Object.entries(c.imagenes||{});
  if(!d.length||d.some(([k,v])=>!RUTA.test(k)||!v||typeof v!=='object'||Array.isArray(v))||i.some(([k,v])=>!/^[\w-]{1,100}$/.test(k)||!IMG.test(v)))throw Error('copia');
  if(!c.docs['ajustes/finanzas']||!c.docs['ajustes/vacaciones'])throw Error('copia');return c}
// Sustituye todo en una sola operación: o entra entera o no cambia nada
export async function importar(c){
  const ims=Object.entries(c.imagenes||{}).map(([k,v])=>{const[,t,b]=IMG.exec(v);return[k,new Blob([Uint8Array.from(atob(b),x=>x.charCodeAt(0))],{type:'image/'+t})]});
  const t=base.transaction(['docs','imagenes'],'readwrite'),d=t.objectStore('docs'),i=t.objectStore('imagenes');
  d.clear();i.clear();for(const[k,v]of Object.entries(c.docs))d.put(v,k);for(const[k,v]of ims)i.put(v,k);await fin(t);
  await cargar();const f=+new Date(c.fecha);estado({copia:f,cambio:f});canal?.postMessage(0);avisa();dispatchEvent(new Event('datos-restaurados'))}
