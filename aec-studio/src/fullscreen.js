// One persistent transport. Only visibility changes; no reparenting or rebuilding.
const fsPlayer=$('player'),fsTransport=$('transport');let fsTimer=null,fsPointerInside=false,fsFocusInside=false,fsKeyboard=false;
function fsVisible(show){fsPlayer.classList.toggle('transport-visible',show);fsTransport.inert=!show&&document.fullscreenElement===fsPlayer;}
function fsSchedule(){if(document.fullscreenElement!==fsPlayer||fsPointerInside||fsFocusInside||fsTimer!==null)return;fsTimer=setTimeout(()=>{fsTimer=null;fsVisible(false);},2200);}
function fsReveal(){fsVisible(true);fsSchedule();}
fsPlayer.addEventListener('pointermove',e=>{if(document.fullscreenElement!==fsPlayer)return;const rect=fsPlayer.getBoundingClientRect();fsPointerInside=e.clientY>=rect.bottom-28||fsTransport.contains(e.target);if(fsPointerInside){fsVisible(true);clearTimeout(fsTimer);fsTimer=null;}else fsSchedule();});
fsTransport.addEventListener('pointerenter',()=>{fsPointerInside=true;clearTimeout(fsTimer);fsTimer=null;fsVisible(true);});
fsTransport.addEventListener('pointerleave',()=>{fsPointerInside=false;fsSchedule();});
fsTransport.addEventListener('pointerdown',()=>{fsKeyboard=false;fsFocusInside=false;});
fsTransport.addEventListener('focusin',()=>{fsFocusInside=fsKeyboard;fsReveal();});
fsTransport.addEventListener('focusout',()=>queueMicrotask(()=>{fsFocusInside=fsKeyboard&&fsTransport.contains(document.activeElement);fsSchedule();}));
fsPlayer.addEventListener('pointerleave',()=>{fsPointerInside=false;fsSchedule();});
document.addEventListener('fullscreenchange',()=>{fsPointerInside=false;fsFocusInside=false;clearTimeout(fsTimer);fsTimer=null;if(document.fullscreenElement===fsPlayer){if(fsTransport.contains(document.activeElement))document.activeElement.blur();fsReveal();}else fsVisible(true);diagnostics.record('player.fullscreen',{active:document.fullscreenElement===fsPlayer});});
document.addEventListener('keydown',e=>{if(document.fullscreenElement===fsPlayer&&['Tab','ArrowLeft','ArrowRight',' '].includes(e.key)){fsKeyboard=true;fsFocusInside=fsTransport.contains(document.activeElement);fsReveal();}});
