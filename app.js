const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const cfgOk=c=>/^https?:\/\/[^\s]+$/i.test(c.SUPABASE_URL||'')&&!/votre-projet|your-project/i.test(c.SUPABASE_URL)&&!!c.SUPABASE_ANON_KEY&&!/VOTRE_CLE/i.test(c.SUPABASE_ANON_KEY);
const cfg={...CONFIG};
try{if(!cfgOk(cfg)){const s=JSON.parse(localStorage.getItem('pokedexCfg')||'{}');if(s.url)cfg.SUPABASE_URL=s.url;if(s.key)cfg.SUPABASE_ANON_KEY=s.key}}catch(_){}
const cfgReady=cfgOk(cfg);
try{if(cfgReady){const ref=new URL(cfg.SUPABASE_URL).hostname.split('.')[0];
  for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);
    if(k&&/^sb-.*-auth-token$/.test(k)&&k!==`sb-${ref}-auth-token`)localStorage.removeItem(k);
    if(k&&/^sb-.*-code-verifier$/.test(k)&&k!==`sb-${ref}-auth-token-code-verifier`)localStorage.removeItem(k)}}}catch(_){}
const sb=cfgReady?supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY):null;
const IMGLY='https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.5.5/+esm';
const CUTOUT_CONFIG={model:'isnet_quint8',output:{format:'image/png'}};
let cutoutModulePromise=null,cutoutAssetsPromise=null;
const TIERS=[null,{n:'Commun',c:'#8e8e93'},{n:'Peu commun',c:'#30b455'},{n:'Rare',c:'#0a84ff'},{n:'Épique',c:'#bf5af2'},{n:'Légendaire',c:'#ff9f0a'}];
let me=null,profile=null,items=[],byId=new Map(),mine=[],scan=null,verdict=null,cameraStream=null;

/* ---------- utilitaires ---------- */
const pad=n=>'#'+String(n).padStart(3,'0');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
const lvl=i=>Math.max(1,i.base_rarity-Math.floor(Math.log2(Math.max(1,i.finders))));
let tt;const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),3200)};

/* ---------- préférences du compte (stockées sur l'appareil) ---------- */
const ACCENTS=['#ffe000','#ff9f1c','#22c55e','#06b6d4','#3b82f6','#8b5cf6','#ec4899','#ff5263'];
const BANNERS=['linear-gradient(135deg,#20220e,#746600)','linear-gradient(135deg,#1d4ed8,#6d28d9)','linear-gradient(135deg,#08708a,#167b43)','linear-gradient(135deg,#be185d,#6b21a8)','linear-gradient(135deg,#111,#555)','linear-gradient(135deg,#9a6500,#be123c)'];
const EMOJIS=['','🦊','🐙','👾','🚀','🎮','🌵','🍕','👻','🦄','🔥','🎧'];
let prefs={accent:ACCENTS[0],banner:0,emoji:'',bio:''};
try{prefs={...prefs,...JSON.parse(localStorage.getItem('sigmadexPrefs')||localStorage.getItem('objetdexPrefs')||'{}')}}catch(_){}
const savePrefs=()=>{try{localStorage.setItem('sigmadexPrefs',JSON.stringify(prefs))}catch(_){}};
let avatarDraftFile=null,avatarPreviewUrl=null;
const meAvatar=()=>{
  if(prefs.emoji)return esc(prefs.emoji);
  const url=avatarPreviewUrl||profile?.avatar_url;
  return url?`<img src="${esc(url)}" alt="">`:'👤';
};
function applyPrefs(){
  document.documentElement.style.setProperty('--a',prefs.accent);
  document.documentElement.style.setProperty('--bn',BANNERS[prefs.banner]||BANNERS[0]);
  $('#me').innerHTML=meAvatar();
}
applyPrefs();

/* ---------- thème ---------- */
const setTheme=t=>{document.documentElement.dataset.theme=t;localStorage.theme=t;$('meta[name=theme-color]').content=t==='dark'?'#8f1d10':'#d92d1a';$$('#themeseg button').forEach(b=>b.classList.toggle('on',b.dataset.t===t))};
setTheme(localStorage.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'));
$('#theme').onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
$$('#themeseg button').forEach(b=>b.onclick=()=>setTheme(b.dataset.t));

/* ---------- onglets ---------- */
const order=['public','mine','scan','rank'];let cur='public';
function go(t){
  const previous=cur,b=order.indexOf(t);
  if(cur==='scan'&&t!=='scan'){stopCamera();if($('#s-camera').classList.contains('on'))show('s-start')}
  $$('.tab').forEach(e=>{const n=e.id.slice(2);e.classList.toggle('on',n===t);e.classList.toggle('left',order.indexOf(n)<b)});
  $$('nav button').forEach(e=>e.classList.toggle('on',e.dataset.tab===t));
  cur=t;
  if(t==='rank')loadRank();
  if(t==='scan'&&(previous!=='scan'||($('#s-start').classList.contains('on')&&!cameraRequesting)))void openCamera();
}
$$('nav button').forEach(b=>b.onclick=()=>go(b.dataset.tab));
$$('[data-close]').forEach(b=>b.onclick=()=>b.closest('.sheet')?.classList.remove('on'));

/* ---------- filtres (recherche + rareté) ---------- */
const flt={pub:{q:'',t:0},mine:{q:'',t:0}};
$$('.chips').forEach(c=>{const k=c.dataset.f;
  c.innerHTML=['Tout',...TIERS.slice(1).map(t=>t.n)].map((n,i)=>`<button class="chip ${i?'':'on'}" data-t="${i}">${n}</button>`).join('');
  c.onclick=e=>{const b=e.target.closest('.chip');if(!b)return;flt[k].t=+b.dataset.t;$$(`[data-f=${k}] .chip`).forEach(x=>x.classList.toggle('on',x===b));render()}});
$$('.search').forEach(s=>s.oninput=()=>{flt[s.dataset.q].q=norm(s.value);render()});
const pass=(f,name,it)=>(!f.q||norm(name).includes(f.q))&&(!f.t||lvl(it)===f.t);

/* ---------- affichage d'une entrée du Pokédex ---------- */
function dex(it,name,img,i){
  const l=lvl(it),t=TIERS[l];
  return `<figure class="dx ${l>=4?'hi':''}" style="--d:${Math.min(i,12)*45}ms;--tc:${t.c}" data-id="${it.id}" data-img="${esc(img)}" data-name="${esc(name)}">
    <div class="dx-top"><b>${pad(it.number)}</b><i class="gem" aria-hidden="true"></i></div>
    <div class="pic"><img loading="lazy" src="${esc(img)}" alt="${esc(name)}"></div>
    <figcaption><span>${esc(name)}</span>
    <small class="tr">${t.n}</small><small class="by">par @${esc(it.discoverer||'?')}</small></figcaption></figure>`;
}
const meter=l=>`<div class="de-meter" role="img" aria-label="Rareté ${l} sur 5">${[1,2,3,4,5].map(n=>`<i class="${n<=l?'on':''}"></i>`).join('')}</div>`;
function bindDex(root){root.querySelectorAll('.dx').forEach(f=>f.onclick=()=>{
  const it=byId.get(f.dataset.id),l=lvl(it),t=TIERS[l];
  $('#dbody').style.setProperty('--tc',t.c);
  $('#dbody').innerHTML=`<div class="de-top"><span>${pad(it.number)}</span><span class="de-tier">● ${t.n}</span></div>
   <div class="de-screen"><img src="${esc(f.dataset.img)}" alt=""></div>
   <b class="de-name">${esc(f.dataset.name)}</b>
   ${meter(l)}
   <p class="hint de-info">Découvert à l'origine par @${esc(it.discoverer||'?')}<br>${it.finders} joueur${it.finders>1?'s':''} · ${new Date(it.created_at).toLocaleDateString('fr-FR')}</p>`;
  $('#detail').classList.add('on')})}

/* ---------- chargement des données ---------- */
async function loadAll(){
  if(!sb)return;
  const [a,b]=await Promise.all([
    sb.from('items_public').select('*').order('number').limit(2000),
    sb.from('discoveries').select('item_id,custom_name,image_url,created_at').eq('user_id',me.id).order('created_at',{ascending:false})]);
  items=a.data||[];byId=new Map(items.map(i=>[i.id,i]));mine=b.data||[];render();
}
function render(){
  const P=items.filter(it=>pass(flt.pub,it.name,it)),M=mine.filter(m=>byId.get(m.item_id)&&pass(flt.mine,m.custom_name,byId.get(m.item_id)));
  $('#pubcount').textContent=`${P.length} entrée${P.length>1?'s':''} sur ${items.length}`;
  $('#pub').innerHTML=P.length?P.map((it,i)=>dex(it,it.name,it.image_url,i)).join(''):`<p class="empty" style="grid-column:1/-1">${items.length?'Aucun résultat.':'Le Pokédex est vide.<br>Scanne la première découverte !'}</p>`;
  $('#minecount').textContent=`${M.length} entrée${M.length>1?'s':''} sur ${mine.length}`;
  $('#mine').innerHTML=M.length?M.map((m,i)=>dex(byId.get(m.item_id),m.custom_name,m.image_url,i)).join(''):`<p class="empty" style="grid-column:1/-1">${mine.length?'Aucun résultat.':'Ta collection est vide.<br>Va dans Scanner.'}</p>`;
  bindDex($('#pub'));bindDex($('#mine'));
}
const avOf=p=>p.id===me?.id&&prefs.emoji?esc(prefs.emoji):p.avatar_url?`<img src="${esc(p.avatar_url)}" alt="" onerror="this.style.visibility='hidden'">`:'👤';
async function loadRank(){
  if(!sb){$('#rank').innerHTML='<p class="empty">Supabase non configuré : renseigne l\'adresse du projet.</p>';return}
  const {data}=await sb.from('leaderboard').select('*').limit(100),L=data||[];
  const top=L.slice(0,3),md=['🥇','🥈','🥉'],ord=[1,0,2].filter(i=>top[i]);
  $('#podium').innerHTML=ord.map(i=>{const p=top[i];return `<div class="pod p${i+1}" style="--d:${i*80}ms"><div class="md">${md[i]}</div><div class="av">${avOf(p)}</div><b>@${esc(p.pseudo)}</b><div class="sc">${p.score}</div></div>`}).join('');
  $('#rank').innerHTML=L.slice(3).map((p,i)=>`<div class="row ${p.id===me.id?'me':''}" style="--d:${i*40}ms">
    <div class="rk">${i+4}</div><div class="av">${avOf(p)}</div>
    <div class="tx"><b>@${esc(p.pseudo)}</b><small>${p.total} découverte${p.total>1?'s':''} · ${p.firsts} première${p.firsts>1?'s':''} · ${p.rares} rare${p.rares>1?'s':''}</small></div>
    <div class="sc">${p.score}</div></div>`).join('')||(L.length?'':'<p class="empty">Pas encore de joueur classé.</p>');
}

/* ---------- authentification ---------- */
function authUrl(){
  return CONFIG.AUTH_REDIRECT || location.origin+location.pathname.replace(/index\.html?$/i,'');
}
if(!cfgReady){
  $('#loginmsg').textContent='Configuration Supabase manquante : renseigne ton projet une seule fois ci-dessous.';
  $('#glogin').style.display='none';
  $('#setup').style.display='block';
  try{const s=JSON.parse(localStorage.getItem('pokedexCfg')||'{}');$('#setupurl').value=s.url||'';$('#setupkey').value=s.key||''}catch(_){}
  $('#setupsave').onclick=()=>{
    const url=($('#setupurl').value.trim()||'').replace(/\/+$/,''),key=$('#setupkey').value.trim();
    if(!/^https?:\/\/[^\s/]+$/i.test(url))return toast('Adresse invalide (ex. https://xxxxx.supabase.co)');
    if(key.length<20)return toast('Clé publique invalide');
    localStorage.setItem('pokedexCfg',JSON.stringify({url,key}));location.reload();
  };
}
$('#glogin').onclick=async e=>{
  e.preventDefault();
  if(!sb)return toast('Supabase non configuré : renseigne le projet ci-dessus.');
  const r=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:authUrl(),skipBrowserRedirect:true}});
  if(r.error)return toast('Connexion impossible : '+r.error.message);
  location.assign(r.data.url);
};
$('#logout').onclick=async()=>{await sb?.auth.signOut();location.reload()};

/* ---------- profil personnalisable ---------- */
function clearAvatarDraft(){
  avatarDraftFile=null;
  if(avatarPreviewUrl){URL.revokeObjectURL(avatarPreviewUrl);avatarPreviewUrl=null}
  const input=$('#avatar-file');if(input)input.value='';
}
function drawProfile(){
  $('#pav').innerHTML=meAvatar();
  $('#pname').textContent='@'+($('#pseudo').value.trim().replace(/^@/,'')||profile?.pseudo||'joueur');
  $('#pbio').textContent=$('#bio').value||'Ajoute une bio ci-dessous';
  $('#avatar-note').textContent=avatarDraftFile?'Photo prête — elle sera visible par les autres joueurs après enregistrement.':'JPG, PNG ou WebP · 12 Mo max · visible par les autres joueurs.';
  $('#emojis').innerHTML=EMOJIS.map(e=>`<button class="em ${prefs.emoji===e?'on':''}" data-e="${e}" aria-label="${e||'Avatar du compte'}">${e||'📷'}</button>`).join('');
  $('#banners').innerHTML=BANNERS.map((b,i)=>`<button class="bn ${prefs.banner===i?'on':''}" data-b="${i}" style="background:${b}" aria-label="Bannière ${i+1}"></button>`).join('');
  $('#swatches').innerHTML=ACCENTS.map(c=>`<button class="sw ${prefs.accent===c?'on':''}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')
    +`<label class="sw custom ${ACCENTS.includes(prefs.accent)?'':'on'}" aria-label="Choisir une couleur personnalisée"><input type="color" id="cc" value="${prefs.accent}"></label>`;
  $('#cc').oninput=e=>{prefs.accent=e.target.value;applyPrefs()};
  $('#cc').onchange=drawProfile;
  const mineItems=mine.map(m=>byId.get(m.item_id)).filter(Boolean);
  $('#st1').textContent=mine.length;
  $('#st2').textContent=items.filter(i=>i.discoverer&&i.discoverer===profile?.pseudo).length;
  $('#st3').textContent=mineItems.filter(i=>lvl(i)>=3).length;
}
async function prepareAvatar(file){
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  try{
    for(const side of [512,384,320,256]){
      const scale=Math.min(1,side/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const quality of [.86,.74,.62,.52]){
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
        if(blob&&['image/webp','image/png'].includes(blob.type)&&blob.size<=280*1024)return blob;
      }
    }
    throw new Error('Cette image reste trop lourde. Choisis une image plus petite.');
  }finally{bitmap.close?.()}
}
async function uploadAvatar(){
  if(!sb||!me)throw new Error('Connexion Supabase indisponible.');
  const blob=await prepareAvatar(avatarDraftFile);
  const ext=blob.type==='image/png'?'png':'webp',path=`${me.id}/avatar-${crypto.randomUUID()}.${ext}`;
  const {error:uploadError}=await sb.storage.from('cutouts').upload(path,blob,{contentType:blob.type,cacheControl:'31536000'});
  if(uploadError)throw uploadError;
  const url=sb.storage.from('cutouts').getPublicUrl(path).data.publicUrl;
  const {error:profileError}=await sb.from('profiles').update({avatar_url:url}).eq('id',me.id);
  if(profileError)throw profileError;
  profile={...profile,avatar_url:url};
  clearAvatarDraft();
}
$('#prof').addEventListener('click',e=>{
  const em=e.target.closest('.em'),bn=e.target.closest('.bn'),sw=e.target.closest('.sw[data-c]');
  if(em){prefs.emoji=em.dataset.e;clearAvatarDraft()}
  else if(bn)prefs.banner=+bn.dataset.b;
  else if(sw)prefs.accent=sw.dataset.c;
  else return;
  applyPrefs();drawProfile();
});
$('#avatar-pick').onclick=()=>$('#avatar-file').click();
$('#avatar-file').onchange=()=>{
  const file=$('#avatar-file').files?.[0];if(!file)return;
  if(file.type&&!file.type.startsWith('image/')){toast('Choisis un fichier image.');$('#avatar-file').value='';return}
  if(file.size>12*1024*1024){toast('Image trop volumineuse (12 Mo maximum).');$('#avatar-file').value='';return}
  clearAvatarDraft();avatarDraftFile=file;avatarPreviewUrl=URL.createObjectURL(file);prefs.emoji='';
  applyPrefs();drawProfile();
};
$('#pseudo').oninput=$('#bio').oninput=()=>{$('#pname').textContent='@'+($('#pseudo').value.trim().replace(/^@/,'')||'joueur');$('#pbio').textContent=$('#bio').value||'Ajoute une bio ci-dessous'};
$('#me').onclick=()=>{$('#pseudo').value=profile?.pseudo||'';$('#bio').value=prefs.bio||'';drawProfile();$('#prof').classList.add('on')};
$('#psave').onclick=async()=>{
  const p=$('#pseudo').value.trim().replace(/^@/,'');
  const pseudoChanged=!!p&&p!==profile?.pseudo;
  if(pseudoChanged&&!/^[A-Za-z0-9_]{3,20}$/.test(p))return toast('3 à 20 caractères : lettres, chiffres, _');
  if((pseudoChanged||avatarDraftFile)&&!sb)return toast('Supabase non configuré.');
  const button=$('#psave'),label=button.innerHTML;
  button.disabled=true;button.textContent='Enregistrement…';
  try{
    if(avatarDraftFile)await uploadAvatar();
    if(pseudoChanged){
      const {error}=await sb.from('profiles').update({pseudo:p}).eq('id',me.id);
      if(error)throw error;
      profile={...profile,pseudo:p};
      await loadAll();
    }
    prefs.bio=$('#bio').value.trim();savePrefs();applyPrefs();drawProfile();
    $('#prof').classList.remove('on');toast('Profil SigmaDex mis à jour');
  }catch(error){toast(error.code==='23505'?'Ce pseudo est déjà pris':'Enregistrement impossible : '+(error.message||error))}
  finally{button.disabled=false;button.innerHTML=label}
};
async function start(session){
  if(!session){$('#login').classList.add('on');return}
  if(me?.id===session.user.id)return;
  me=session.user;
  const {data}=await sb.from('profiles').select('*').eq('id',me.id).single();profile=data;
  applyPrefs();
  $('#login').classList.remove('on');await loadAll();
}
if(sb)sb.auth.onAuthStateChange((_e,s)=>setTimeout(()=>start(s),0));
(()=>{const q=new URLSearchParams((location.hash||'').replace(/^#\??/,'')+'&'+(location.search||'').replace(/^\?/,''));
  const d=q.get('error_description')||q.get('error');
  if(d){$('#login').classList.add('on');setTimeout(()=>toast(decodeURIComponent(d.replace(/\+/g,' '))),300)}
})();

/* ---------- détourage + optimisation ---------- */
function loadCutoutModule(){
  if(!cutoutModulePromise)cutoutModulePromise=import(IMGLY);
  return cutoutModulePromise;
}
function warmCutout(){
  if(!cutoutAssetsPromise)cutoutAssetsPromise=loadCutoutModule().then(({preload})=>preload(CUTOUT_CONFIG)).catch(err=>{
    cutoutAssetsPromise=null;console.warn('Préchargement du modèle de détourage échoué',err);
  });
  return cutoutAssetsPromise;
}
async function cutout(file){
  const bmp=await createImageBitmap(file,{imageOrientation:'from-image'});
  const k=Math.min(1,1024/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
  c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  const jpg=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));
  if(!jpg)throw new Error('image illisible');
  const {removeBackground}=await loadCutoutModule();
  await warmCutout();
  const png=await removeBackground(jpg,CUTOUT_CONFIG);
  return trim(png);
}
async function trim(png){
  const b=await createImageBitmap(png),c=document.createElement('canvas');c.width=b.width;c.height=b.height;
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(b,0,0);
  const d=x.getImageData(0,0,c.width,c.height).data;let x0=c.width,y0=c.height,x1=-1,y1=-1;
  for(let y=0;y<c.height;y++)for(let i=0;i<c.width;i++)if(d[(y*c.width+i)*4+3]>16){if(i<x0)x0=i;if(i>x1)x1=i;if(y<y0)y0=y;if(y>y1)y1=y}
  if(x1<0)throw new Error('aucun sujet détecté');
  const m=Math.round(Math.max(x1-x0,y1-y0)*.04);
  x0=Math.max(0,x0-m);y0=Math.max(0,y0-m);x1=Math.min(c.width-1,x1+m);y1=Math.min(c.height-1,y1+m);
  const w=x1-x0+1,h=y1-y0+1,k=Math.min(1,512/Math.max(w,h)),o=document.createElement('canvas');
  o.width=Math.round(w*k);o.height=Math.round(h*k);const ox=o.getContext('2d');ox.imageSmoothingQuality='high';
  ox.drawImage(c,x0,y0,w,h,0,0,o.width,o.height);
  return new Promise(r=>o.toBlob(r,'image/webp',.82));
}
async function dhash(url){
  const im=new Image();im.src=url;await im.decode();
  const c=document.createElement('canvas');c.width=9;c.height=8;const x=c.getContext('2d');
  x.fillStyle='#fff';x.fillRect(0,0,9,8);x.drawImage(im,0,0,9,8);const d=x.getImageData(0,0,9,8).data;let h='';
  for(let y=0;y<8;y++){let b='';for(let i=0;i<8;i++){const p=(y*9+i)*4,q=p+4;b+=(d[p]+d[p+1]+d[p+2])>(d[q]+d[q+1]+d[q+2])?1:0}h+=parseInt(b,2).toString(16).padStart(2,'0')}
  return h;
}
const ham=(a,b)=>{let n=0;for(let i=0;i<16;i++){let v=parseInt(a[i],16)^parseInt(b[i],16);while(v){n+=v&1;v>>=1}}return n};
function editDistance(a,b){
  const x=norm(a),y=norm(b);
  if(Math.abs(x.length-y.length)>1)return 2;
  let prev=Array.from({length:y.length+1},(_,i)=>i);
  for(let i=1;i<=x.length;i++){
    const row=[i];
    for(let j=1;j<=y.length;j++)row[j]=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+(x[i-1]===y[j-1]?0:1));
    prev=row;
  }
  return prev[y.length];
}
function correlatedPersonName(a,b){
  const x=norm(a),y=norm(b);
  return !!x&&!!y&&(x===y||(Math.min(x.length,y.length)>=4&&Math.abs(x.length-y.length)<=1&&editDistance(x,y)===1));
}
function uniquePersonMatch(name){
  const matches=items.filter(i=>correlatedPersonName(name,i.name));
  return matches.length===1?matches[0]:null;
}
function safeBaseName(value,fallback){
  const s=String(value??'').trim().replace(/\s+/g,' ');
  return s&&s.length<=40?s:fallback;
}

/* ---------- IA (Gemini) : nom de base, rareté + détection de doublon ---------- */
async function askGemini(name,cand){
  if(!CONFIG.GEMINI_API_KEY)return null;
  const b64=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(scan.blob)});
  const list=items.slice(-400).map(i=>({number:i.number,name:i.name}));
  const candidates=cand.map(i=>({number:i.number,name:i.name}));
  const prompt=`Tu arbitres un Pokédex partagé de choses réelles. La photo montre un sujet nommé ou décrit par le joueur : ${JSON.stringify(name)}.
Entrées existantes du Pokédex (JSON numéro/nom) : ${JSON.stringify(list)}.
Candidats proches selon l'empreinte de l'image (JSON numéro/nom) : ${JSON.stringify(candidates)}.

Règles de nommage et de rapprochement :
- Classe le sujet comme "object" (objet matériel) ou "person" (personne).
- Pour un objet, choisis un nom de base français, court, générique et naturel qui décrit son type, sans marque, couleur, propriétaire ni commentaire. Exemple : si la photo montre un pot pour plante, le nom de base est "pot de fleurs", même si le joueur l'a appelé autrement. Réutilise le nom d'une entrée existante si elle représente le même type d'objet.
- Pour une personne, n'invente pas et ne corrige pas son nom : laisse "base_name" à null sauf si le nom saisi correspond sans ambiguïté à une entrée par son nom exact ou une coquille d'une lettre (par exemple "Henrie" pour l'entrée "Henri"). En cas de rapprochement, utilise le nom exact de l'entrée existante et son numéro. Ne rapproche jamais deux personnes à partir du seul visage.
- Si plusieurs entrées peuvent correspondre ou si tu hésites, "match_number" vaut null. Les candidats proches ne sont que des indices et ne suffisent pas, à eux seuls, pour fusionner deux personnes.
- Estime la rareté de base d'un objet matériel de 1 à 5 selon sa rareté dans la vraie vie. Pour une personne, utilise 1.
Réponds uniquement avec un JSON conforme à cette forme : {"entity_type":"object","base_name":"pot de fleurs","match_number":null,"base_rarity":1}. Pour une personne sans rapprochement, mets "base_name":null et "match_number":null.`;
  const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.GEMINI_MODEL}:generateContent`,{
    method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':CONFIG.GEMINI_API_KEY},
    body:JSON.stringify({contents:[{parts:[{text:prompt},{inline_data:{mime_type:scan.blob.type,data:b64}}]}],generationConfig:{responseMimeType:'application/json',temperature:.2}})});
  if(!r.ok)throw new Error('Gemini '+r.status);
  const j=await r.json();return JSON.parse(j.candidates[0].content.parts[0].text);
}

/* ---------- parcours de scan ---------- */
const show=id=>$$('.step').forEach(s=>s.classList.toggle('on',s.id===id));
let cameraRequestId=0,cameraRequesting=false;
function setCameraStatus(message){const status=$('#camera-status');if(status)status.textContent=message}
function stopCamera(){
  cameraRequestId++;cameraRequesting=false;
  if(cameraStream){cameraStream.getTracks().forEach(track=>track.stop());cameraStream=null}
  const video=$('#camera');if(video)video.srcObject=null;
  document.body.classList.remove('camera-active');
  setCameraStatus('PRÊT À SCANNER');
}
const reset=()=>{stopCamera();scan=null;verdict=null;$('#nm').value='';show('s-start')};
$$('[data-reset]').forEach(b=>b.onclick=reset);
async function openCamera(){
  if(cameraRequesting||cameraStream)return;
  if(!navigator.mediaDevices?.getUserMedia){show('s-start');return toast('Caméra indisponible. Ouvre SigmaDex en HTTPS et autorise l’accès à la caméra.')}
  const requestId=++cameraRequestId;cameraRequesting=true;
  show('s-camera');document.body.classList.add('camera-active');setCameraStatus('OUVERTURE DE LA CAMÉRA…');
  try{
    let stream;
    try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})}
    catch(error){
      if(error.name==='NotAllowedError'||error.name==='SecurityError')throw error;
      stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
    }
    if(requestId!==cameraRequestId||cur!=='scan'){stream.getTracks().forEach(track=>track.stop());return}
    cameraStream=stream;
    const video=$('#camera');video.srcObject=stream;await video.play();
    setCameraStatus('CADRE TON SUJET');void warmCutout();
  }catch(error){
    if(requestId!==cameraRequestId)return;
    stopCamera();show('s-start');
    const message=error.name==='NotAllowedError'||error.name==='SecurityError'
      ?'Autorise l’accès à la caméra dans les réglages du navigateur.'
      :error.name==='NotFoundError'
        ?'Aucune caméra n’a été détectée sur cet appareil.'
        :'Impossible d’ouvrir la caméra. Vérifie les autorisations et réessaie.';
    toast(message);
  }finally{if(requestId===cameraRequestId)cameraRequesting=false}
}
$('#open-camera').onclick=()=>void openCamera();
$('#close-camera').onclick=()=>{stopCamera();show('s-start')};
async function processPhoto(photo){
  stopCamera();show('s-proc');$('#proctx').textContent='Détourage en cours…';
  try{const blob=await cutout(photo),url=URL.createObjectURL(blob);scan={blob,url,hash:await dhash(url)};$('#prev').src=url;show('s-name')}
  catch(err){toast('Détourage impossible : '+err.message);reset()}
}
$('#take-photo').onclick=async()=>{
  const video=$('#camera');
  if(!cameraStream||!video.videoWidth||!video.videoHeight)return toast('La caméra n’est pas encore prête.');
  const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;
  canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
  const photo=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));
  if(!photo)return toast('Impossible de prendre la photo. Réessaie.');
  await processPhoto(photo);
};
window.addEventListener('pagehide',stopCamera);
$('#go').onclick=async()=>{
  const name=$('#nm').value.trim();if(!name)return toast('Donne un nom ou une description.');
  show('s-proc');$('#proctx').textContent='Analyse en cours…';
  const n=norm(name),cand=items.filter(i=>norm(i.name)===n||ham(i.hash,scan.hash)<=8);
  let ai=null;try{ai=await askGemini(name,cand)}catch(e){console.warn(e)}
  const entityType=ai?.entity_type==='person'||ai?.entity_type==='object'?ai.entity_type:'unknown';
  const aiNumber=Number(ai?.match_number);
  const proposedMatch=Number.isInteger(aiNumber)?items.find(i=>i.number===aiNumber)||null:null;
  let match=null,baseName=name;
  if(entityType==='person'){
    match=uniquePersonMatch(name);
    baseName=match?.name||name;
  }else if(entityType==='object'){
    const suggestedName=safeBaseName(ai?.base_name,name);
    match=proposedMatch;
    if(!match){
      const sameName=items.filter(i=>norm(i.name)===norm(suggestedName));
      if(sameName.length===1)match=sameName[0];
    }
    baseName=match?.name||suggestedName;
  }else{
    match=proposedMatch;
    if(!match){
      const sameName=items.filter(i=>norm(i.name)===n);
      if(sameName.length===1)match=sameName[0];
    }
    if(!match&&!ai)match=cand.find(i=>ham(i.hash,scan.hash)<=6)||null;
    baseName=match?.name||name;
  }
  const rarity=match?match.base_rarity:Math.min(5,Math.max(1,Math.round(ai?.base_rarity||(entityType==='person'?1:2))));
  if(match&&mine.some(m=>m.item_id===match.id)){toast(`Tu as déjà ${pad(match.number)} !`);return reset()}
  const customName=entityType==='person'&&match?match.name:name;
  verdict={baseName,customName,match,rarity,entityType};
  const t=TIERS[match?lvl(match):rarity];
  const aliasNote=entityType==='object'&&norm(name)!==norm(baseName)
    ?`<p class="hint">Nom de base choisi par l’IA. Ta collection gardera « ${esc(name)} ».</p>`
    :entityType==='person'&&match&&norm(name)!==norm(baseName)
      ?`<p class="hint">Nom rapproché avec « ${esc(baseName)} ».</p>`:'';
  $('#rimg').src=scan.url;
  $('#rtxt').innerHTML=match
    ?`<h2 style="margin:0">${pad(match.number)}</h2><b style="font-size:24px">${esc(baseName)}</b><p class="badge" style="color:${t.c}">● ${t.n}</p><p class="hint">Déjà dans le Pokédex ! Découvert à l'origine par @${esc(match.discoverer||'?')}</p>${aliasNote}`
    :`<h2 style="margin:0">#${String(items.length?Math.max(...items.map(i=>i.number))+1:1).padStart(3,'0')}</h2><b style="font-size:24px">${esc(baseName)}</b><p class="badge" style="color:${t.c}">● ${t.n}</p><p class="hint">Nouveau ! Tu es le premier à le découvrir.</p>${aliasNote}`;
  show('s-res');
};
$('#save').onclick=async()=>{
  if(!sb)return toast('Supabase non configuré.');
  const btn=$('#save');btn.disabled=true;btn.textContent='Envoi…';
  try{
    const ext=scan.blob.type==='image/webp'?'webp':'png',path=`${me.id}/${crypto.randomUUID()}.${ext}`;
    const up=await sb.storage.from('cutouts').upload(path,scan.blob,{contentType:scan.blob.type,cacheControl:'31536000'});
    if(up.error)throw up.error;
    const url=sb.storage.from('cutouts').getPublicUrl(path).data.publicUrl;
    const {data,error}=await sb.rpc('add_discovery',{p_name:verdict.customName,p_rarity:verdict.rarity,p_hash:scan.hash,p_image:url,p_item:verdict.match?.id??null,p_base_name:verdict.baseName});
    if(error)throw error;
    await loadAll();toast(data.is_new?`Nouveau : ${pad(data.number)} !`:`Ajouté : ${pad(data.number)}`);reset();go('mine');
  }catch(e){toast('Échec : '+(e.message||e))}
  btn.disabled=false;btn.textContent='Ajouter à ma collection';
};
if('serviceWorker' in navigator&&false)navigator.serviceWorker.register('sw.js');
