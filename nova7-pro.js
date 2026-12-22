/* NOVA 7.0 PRO additive utilities: Date and GitHub release updates. */
(function(){
 'use strict';
 function ready(fn){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fn);else fn();}
 function msg(t){try{if(typeof addMsg==='function')addMsg(t,'NOVA 7.0 PRO');else console.log(t)}catch(e){console.log(t)}}
 function dateText(){var d=new Date();return d.toLocaleDateString([],{weekday:'long',year:'numeric',month:'long',day:'numeric'})+' · '+d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});}
 function addButton(row,id,label,fn){if(!row||document.getElementById(id))return;var b=document.createElement('button');b.type='button';b.id=id;b.textContent=label;b.style.cssText='border:1px solid #12707c;background:#071a21;color:#d9ffff;border-radius:18px;padding:7px 11px;font:inherit;font-size:12px;';b.addEventListener('click',fn);row.appendChild(b);}
 async function updates(){
   msg('Checking GitHub releases for NOVA 7.0 PRO…');
   try{
     var r=await fetch('https://api.github.com/repos/vamsisaisudheer/Nova_5.0_mobile_edition/releases/latest',{headers:{'Accept':'application/vnd.github+json'}});
     if(r.status===404){msg('No published NOVA release is available yet. Check the development build in GitHub Actions.');return;}
     if(!r.ok)throw new Error('GitHub returned HTTP '+r.status);
     var x=await r.json(),assets=x.assets||[],apk=assets.find(function(a){return /\.apk$/i.test(a.name||'')});
     var line='Latest GitHub release: '+(x.tag_name||x.name||'unnamed')+'\n'+(x.body||'No release notes.').slice(0,1200);
     if(apk)line+='\nAPK: '+apk.browser_download_url;
     else line+='\nNo APK asset is attached to this release yet.';
     msg(line);
   }catch(e){msg('Could not check GitHub updates: '+String(e.message||e));}
 }
 ready(function(){
   var row=document.getElementById('nvChips')||document.querySelector('.quick');
   addButton(row,'novaProDate','📅 Date',function(){msg('Today: '+dateText());});
   addButton(row,'novaProUpdates','⬆ Updates',updates);
   window.NOVA_PRO={version:'7.0.0',date:function(){return dateText();},checkUpdates:updates};
 });
})();