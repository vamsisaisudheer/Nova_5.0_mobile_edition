/* NOVA 7.0 PRO Agent session HUD.
 * A persistent in-app control surface: it stays visible while the Agent runs
 * even after the Agent setup dialog is closed. Android cross-app overlay is a
 * separate native permission/service feature and is not claimed here.
 */
(function(){
 'use strict';
 var root, last=null;
 function agent(){return window.NovaAgent||null;}
 function el(tag,attrs,txt){var n=document.createElement(tag);Object.keys(attrs||{}).forEach(function(k){n.setAttribute(k,attrs[k]);});if(txt!==undefined)n.textContent=txt;return n;}
 function ensure(){
  if(root)return root;
  var css=el('style',{});css.textContent='#novaAgentHud{position:fixed;z-index:2147483000;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 86px);width:min(300px,calc(100vw - 24px));padding:12px;border:1px solid rgba(54,243,238,.55);border-radius:16px;background:rgba(4,17,25,.96);color:#e8ffff;box-shadow:0 8px 28px #0009;font:13px system-ui;display:none}#novaAgentHud .nh-top{display:flex;justify-content:space-between;gap:8px;font-weight:700}#novaAgentHud .nh-sub{opacity:.82;margin:7px 0;overflow-wrap:anywhere}#novaAgentHud .nh-actions{display:flex;gap:7px}#novaAgentHud button{flex:1;border:1px solid #25747b;border-radius:10px;padding:8px;background:#102b35;color:#fff;font:inherit}#novaAgentHud button.stop{border-color:#a44;background:#401d24}';
  document.head.appendChild(css);
  root=el('section',{id:'novaAgentHud','aria-live':'polite'});
  var top=el('div',{class:'nh-top'});top.appendChild(el('span',{},'🤖 NOVA 7.0 PRO Agent'));var hide=el('button',{type:'button','aria-label':'Hide Agent status'},'×');hide.style.flex='0 0 34px';hide.onclick=function(){root.style.display='none';};top.appendChild(hide);
  var sub=el('div',{class:'nh-sub'},'Agent is starting…');sub.id='novaAgentHudText';
  var actions=el('div',{class:'nh-actions'});
  var pause=el('button',{type:'button'},'Pause');pause.id='novaAgentHudPause';pause.onclick=function(){var a=agent();if(!a)return;var s=a.session?a.session():{};if(s.paused)a.resume();else a.pause();};
  var stop=el('button',{type:'button',class:'stop'},'Stop Agent');stop.onclick=function(){var a=agent();if(a&&a.stop)a.stop();};
  actions.appendChild(pause);actions.appendChild(stop);root.appendChild(top);root.appendChild(sub);root.appendChild(actions);document.body.appendChild(root);return root;
 }
 function render(d){
  var a=agent();if(!d&&a&&a.session)d=a.session();if(!d)return;
  last=d;var active=!!d.active||['OBSERVING','PLANNING','WAITING_FOR_CONFIRMATION','EXECUTING','VERIFYING','PAUSED'].indexOf(d.state)>=0;
  var box=ensure();box.style.display=active?'block':'none';
  var text=document.getElementById('novaAgentHudText');if(text)text.textContent=(d.state||'IDLE').replace(/_/g,' ')+' · '+(d.current||d.goal||'Working…')+' · Steps '+(d.steps||0);
  var p=document.getElementById('novaAgentHudPause');if(p)p.textContent=d.paused?'Resume':'Pause';
 }
 window.addEventListener('nova:agent-state',function(e){render(e.detail);});
 function boot(){var a=agent();if(a&&a.session)render(a.session());}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
 window.addEventListener('pageshow',boot);
 window.NovaAgentHUD={refresh:boot,hide:function(){if(root)root.style.display='none';}};
})();
