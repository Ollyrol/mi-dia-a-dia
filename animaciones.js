// Animaciones cortas, solo como respuesta a un toque (no al redibujar datos). Se desactivan si el móvil pide menos movimiento.
const quieto=matchMedia('(prefers-reduced-motion: reduce)'),CURVA='cubic-bezier(.05,.7,.1,1)';
const $=i=>document.getElementById(i);
const anima=(e,desde,ms=220,mas)=>e&&!quieto.matches&&e.animate([desde,{}],{duration:ms,easing:CURVA,...mas});
const entra=(e,x=0,y=10)=>anima(e,{opacity:0,translate:`${x}px ${y}px`});
// Las barras crecen desde cero al entrar en la pantalla que las muestra
function crece(){
  for(const [sel,eje] of [['#mw em i','height'],['#ychart i','height'],['#bar','width']])
    for(const e of document.querySelectorAll(sel))if(e.offsetParent)anima(e,{[eje]:'0px'},400)}
const visible=()=>document.querySelector('main:not([hidden])');
let pantalla=null;
// En captura, antes de que la app cambie de pantalla, se anota dónde estaba
addEventListener('click',()=>{pantalla=visible()?.id},true);
addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(/^s-/.test(b.id)){const m=visible();if(m&&m.id!==pantalla){entra(m);anima(b.querySelector('svg'),{scale:'.7'});crece()}}
  else if(b.id==='mp'||b.id==='mx'){entra($('fmes'),b.id==='mp'?-24:24,0);crece()}
  else if(/^[ft][01]$/.test(b.id)){entra(b.id[0]==='t'?$('list'):b.id==='f0'?$('fmes'):$('fano'),0,8);crece()}
  else if(b.dataset.k&&b.hasAttribute('aria-expanded')){
    // La lista se vuelve a pintar entera: se busca el botón nuevo y se despliega lo que cuelga de él
    const n=document.querySelector(`main:not([hidden]) [data-k="${CSS.escape(b.dataset.k)}"][aria-expanded=true]`);entra(n?.nextElementSibling,0,-8)}
});
