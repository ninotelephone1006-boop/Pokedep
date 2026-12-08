/* Objetdex — UI+ : à charger APRÈS le <script> principal */
(()=>{
const Q=s=>document.querySelector(s),QA=s=>[...document.querySelectorAll(s)];
const ACCS=['#111111','#ff375f','#ff9f0a','#30d158','#0a84ff','#bf5af2','#00c7be'];
const BANS=['linear-gradient(135deg,var(--ac),#8a5cff)','linear-gradient(135deg,#ff9a9e,#fad0c4)','linear-gradient(135deg,#0f2027,#2c5364)','linear-gradient(135deg,#f6d365,#fda085)','linear-gradient(135deg,#a1c4fd,#c2e9fb)','linear-gradient(135deg,#434343,#000)'];
let pref=JSON.parse(localStorage.getItem('odxPref')||'{}'),draftAvatar=null;
function applyAccent(h){
  if(!h)return;const n=parseInt(h.slice(1),16),l=(.299*(n>>16)+.587*(n>>8&255)+.114*(n&255))/255;
  const r=document.documentElement.style;r.setProperty('--acc',h);r.setProperty('--ac',h);r.setProperty('--accfg',l>.6?'#111':'#fff');
}
function applyBanner(b){document.documentElement.style.setProperty('--banner',b||BANS[0])}
applyAccent(pref.accent);applyBanner(pref.banner);
/* ---- cartes : rareté, recherche, filtres ---- */
function tag(){QA('.dx').forEach(f=>{const s=f.querySelector('small');if(!s)return;
  const c=(s.getAttribute('style')||'').match(/#[0-9a-f]{6}/i);if(c)f.style.setProperty('--tc',c[0]);
  const names=['Commun','Peu commun','Rare','Épique','Légendaire'];f.dataset.lv=names.indexOf(s.textContent.replace('●','').trim())+1;
  f.dataset.q=f.textContent.toLowerCase()})}
function filt(tab){const root=Q('#'+tab),q=(root.querySelector('input').value||'').toLowerCase(),lv=root.dataset.lv||'0';
  root.querySelectorAll('.dx').forEach(f=>f.classList.toggle('hide',!(f.dataset.q||'').includes(q)||(lv!=='0'&&f.dataset.lv!==lv)))}
['t-public','t-mine'].forEach(id=>{const t=Q('#'+id),h=t.querySelector('h2'),d=document.createElement('div');d.className='tools';
  d.innerHTML='<input type="search" placeholder="Rechercher…" aria-label="Rechercher"><div class="chips">'+['Tout','Commun','Peu commun','Rare','Épique','Légendaire'].map((n,i)=>`<button class="chip${i?'':' on'}" data-l="${i}">${n}</button>`).join('')+'</div>';
  h.after(d);d.querySelector('input').oninput=()=>filt(id);
  d.querySelectorAll('.chip').forEach(c=>c.onclick=()=>{d.querySelectorAll('.chip').forEach(x=>x.classList.toggle('on',x===c));t.dataset.lv=c.dataset.l;filt(id)})});
new MutationObserver(()=>{tag();filt('t-public');filt('t-mine')}).observe(document.querySelector('main'),{childList:true,subtree:true});
/* ---- profil personnalisable ---- */
const P=Q('#prof');
P.innerHTML=`<button class="ib close" data-close style="z-index:2">✕</button><div class="ban" id="pban"></div>
<div class="pf"><div class="bigav" id="pav" role="button" aria-label="Changer la photo">👤<i>✎</i></div><input type="file" id="pfile" accept="image/*" hidden>
<div class="stats"><div><b id="s1">0</b><small>découvertes</small></div><div><b id="s2">0</b><small>premières</small></div><div><b id="s3">0</b><small>rares+</small></div></div>
<label>Pseudo</label><input class="txt" id="pseudo" maxlength="20">
<label>Bio</label><input class="txt" id="pbio" maxlength="80" placeholder="Chasseur d'objets du dimanche…">
<label>Couleur du thème</label><div class="sw" id="psw"></div>
<label>Bannière</label><div class="sw" id="pbn"></div>
<button class="cta" id="psave" style="margin-top:14px">Enregistrer</button><button class="cta ghost" id="logout">Se déconnecter</button></div>`;
P.querySelector('[data-close]').onclick=()=>P.classList.remove('on');
let selA=pref.accent||ACCS[0],selB=pref.banner||BANS[0];
function swatches(){
  Q('#psw').innerHTML=ACCS.map(c=>`<button data-c="${c}" style="background:${c}" class="${c===selA?'on':''}" aria-label="${c}"></button>`).join('')+`<input type="color" id="pcol" value="${selA}" aria-label="Couleur perso">`;
  Q('#pbn').innerHTML=BANS.map((b,i)=>`<button data-i="${i}" style="background:${b.replace(/var\(--ac\)/g,selA)}" class="${b===selB?'on':''}"></button>`).join('');
  QA('#psw button').forEach(b=>b.onclick=()=>{selA=b.dataset.c;applyAccent(selA);swatches()});
  Q('#pcol').oninput=e=>{selA=e.target.value;applyAccent(selA)};
  QA('#pbn button').forEach(b=>b.onclick=()=>{selB=BANS[b.dataset.i];applyBanner(selB);swatches()});
}
function fill(){
  Q('#pbio').value=pref.bio||'';selA=pref.accent||ACCS[0];selB=pref.banner||BANS[0];swatches();draftAvatar=null;
  const a=profile?.avatar_url;Q('#pav').style.backgroundImage=a?`url("${a}")`:'';Q('#pav').firstChild.textContent=a?'':'👤';
  const mineIds=mine.map(m=>byId.get(m.item_id)).filter(Boolean);
  Q('#s1').textContent=mine.length;Q('#s2').textContent=mineIds.filter(i=>i.discoverer===profile?.pseudo).length;Q('#s3').textContent=mineIds.filter(i=>lvl(i)>=3).length;
}
Q('#me').addEventListener('click',fill);
Q('#pav').onclick=()=>Q('#pfile').click();
Q('#pfile').onchange=async e=>{const f=e.target.files[0];if(!f)return;
  const b=await createImageBitmap(f,{imageOrientation:'from-image'}),s=Math.min(b.width,b.height),c=document.createElement('canvas');c.width=c.height=256;
  c.getContext('2d').drawImage(b,(b.width-s)/2,(b.height-s)/2,s,s,0,0,256,256);
  draftAvatar=await new Promise(r=>c.toBlob(r,'image/webp',.85));Q('#pav').style.backgroundImage=`url(${URL.createObjectURL(draftAvatar)})`;Q('#pav').firstChild.textContent=''};
Q('#logout').onclick=async()=>{await sb?.auth.signOut();location.reload()};
Q('#psave').onclick=async()=>{
  if(!sb)return toast('Supabase non configuré.');
  const p=Q('#pseudo').value.trim().replace(/^@/,'');
  if(!/^[A-Za-z0-9_]{3,20}$/.test(p))return toast('3 à 20 caractères : lettres, chiffres, _');
  const btn=Q('#psave');btn.disabled=true;
  try{
    const upd={pseudo:p};
    if(draftAvatar){const path=`${me.id}/avatar-${Date.now()}.webp`,up=await sb.storage.from('cutouts').upload(path,draftAvatar,{contentType:'image/webp',cacheControl:'31536000'});
      if(up.error)throw up.error;upd.avatar_url=sb.storage.from('cutouts').getPublicUrl(path).data.publicUrl}
    const {error}=await sb.from('profiles').update(upd).eq('id',me.id);
    if(error)throw new Error(error.code==='23505'?'Ce pseudo est déjà pris':error.message);
    Object.assign(profile,upd);pref={accent:selA,banner:selB,bio:Q('#pbio').value.trim()};
    localStorage.setItem('odxPref',JSON.stringify(pref));sb.auth.updateUser({data:pref}).catch(()=>{});
    if(upd.avatar_url)Q('#me').innerHTML=`<img src="${upd.avatar_url}" alt="">`;
    P.classList.remove('on');toast('Profil mis à jour');loadAll();
  }catch(e){toast(e.message||String(e))}
  btn.disabled=false;
};
/* récupère les préférences synchronisées dès qu'on est connecté */
let seen=null;setInterval(()=>{if(me&&me.id!==seen){seen=me.id;const m=me.user_metadata||{};
  if(m.accent||m.banner||m.bio){pref={accent:m.accent||pref.accent,banner:m.banner||pref.banner,bio:m.bio||pref.bio};localStorage.setItem('odxPref',JSON.stringify(pref));applyAccent(pref.accent);applyBanner(pref.banner)}}},400);
})();
