'use strict';
const $=i=>document.getElementById(i),M=$('m');
const esc=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const CAT={A:['A1, A',40],B:['B1, B',44],C:['C1, C',48],D:['D1, D',52],E:['BE, C1E, CE, D1E, DE',56],T:['T',60]};
const MODELS=[['gemini-helium','Gemini Helium'],['gemini-4-hydrogen','Gemini Hydrogen'],['gemini-3.5-flash-lite','Gemini 3.5 Flash-Lite']];
let DB,IM,RULES,Q={},S=null,tick=0,H={};
const CH={};

/* ---------- збереження ---------- */
// log: [id питання, обраний варіант, секунди, час у секундах]
let st={cat:'B',log:[],reset:0};
const read=(k,d)=>{try{return localStorage.getItem(k)||d}catch(e){return d}},write=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
try{const x=JSON.parse(read('pdr2','{}'));if(CAT[x.cat])st.cat=x.cat;if(Array.isArray(x.log))st.log=x.log;st.reset=+x.reset||0}catch(e){}
const save=()=>write('pdr2',JSON.stringify(st));
const okEntry=e=>Array.isArray(e)&&Q[e[0]]&&[1,2,3].every(i=>typeof e[i]=='number');
function rebuild(){H={};for(const e of st.log)count(e)}
function count(e){const q=Q[e[0]],h=H[e[0]]||(H[e[0]]={ok:0,bad:0,streak:0,last:0,pick:-1});if(e[1]===q.a){h.ok++;h.streak++}else{h.bad++;h.streak=0;h.last=e[3];h.pick=e[1]}}
function record(id,pick,sec){const e=[id,pick,Math.round(sec),Math.floor(Date.now()/1000)];st.log.push(e);if(st.log.length>6000)st.log=st.log.slice(-6000);count(e);save();WEAK=null;queueSync()}

/* ---------- дрібниці ---------- */
const num=s=>parseFloat(s.n),range=(a,b)=>DB.filter(s=>num(s)>=a&&num(s)<b+1).flatMap(s=>s.ids);
const nice=t=>{t=t.toLowerCase().replace(/категорі(й|ї) (.*?)( \(|$)/,(m,a,b,c)=>'категорі'+a+' '+b.toUpperCase()+c);return t[0].toUpperCase()+t.slice(1)};
const mix=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const mySecs=()=>{const c=CAT[st.cat][1];return DB.filter(s=>num(s)<40||num(s)>=c&&num(s)<c+4)};
const known=i=>H[i]&&H[i].streak>0;
const isWrong=i=>H[i]&&H[i].bad>0&&H[i].streak<2; // помилка закрита після двох правильних поспіль
const mmss=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return (s/60|0)+':'+String(s%60).padStart(2,'0')};
const plural=(n,a,b,c)=>n%10==1&&n%100!=11?a:n%10>1&&n%10<5&&(n%100<10||n%100>20)?b:c;

/* ---------- схожість питань і пошук у ПДР ---------- */
const stem=t=>(t.toLowerCase().replace(/[’`ʼ]/g,"'").match(/[а-яіїєґa-z']{3,}|\d+(?:[.,]\d+)*/g)||[]).map(w=>w.length>6?w.slice(0,6):w);
function index(docs){const inv=new Map(),len=[];docs.forEach((d,i)=>{const f=new Map();for(const w of stem(d))f.set(w,(f.get(w)||0)+1);let s=0;for(const v of f.values())s+=v;len[i]=s;for(const [w,v] of f){let p=inv.get(w);if(!p)inv.set(w,p=[]);p.push([i,v])}});return{inv,len,avg:len.reduce((a,b)=>a+b,0)/docs.length,n:docs.length}}
function search(ix,text,skip){const sc=new Map();for(const w of new Set(stem(text))){const p=ix.inv.get(w);if(!p)continue;const idf=Math.log(1+(ix.n-p.length+.5)/(p.length+.5));for(const [i,f] of p)if(i!==skip)sc.set(i,(sc.get(i)||0)+idf*f*2.2/(f+1.2*(.25+.75*ix.len[i]/ix.avg)))}return [...sc].sort((a,b)=>b[1]-a[1])}
let QX,QL,RX,SIM={};
const qText=q=>q.t+' '+q.o.join(' ');
function similar(id){if(SIM[id])return SIM[id];if(!QX){QL=Object.keys(Q);QX=index(QL.map(i=>qText(Q[i])))}
const me=QL.indexOf(id),all=search(QX,qText(Q[id])),self=(all.find(x=>x[0]==me)||[0,1])[1];
return SIM[id]=all.filter(x=>x[0]!=me&&x[1]/self>.3).slice(0,8).map(x=>[QL[x[0]],x[1]/self])}

/* ---------- моменти й пастки ---------- */
const both=/(відповід|пункт|варіант).*\d|(усе|все|усі|всі|обидв).*(перелічен|вказан|зазначен|наведен|правильн|відповід)|перелічене/i;
const no=/^(ні|забороня|заборонен|не дозвол|не мож)/i,yes=/^(так|дозвол|мож)/i,hasNum=/\d+([.,]\d+)?\s*(км|м\b|см|мм|т\b|год|хв|с\b|%|рок|рік|мес|дн|кг|градус)/i;
const TAGS=[
['Знаки',q=>/знак/i.test(q.t)||q.s.n=='33'],['Розмітка',q=>/розмітк/i.test(qText(q))],['Світлофор',q=>/світлофор/i.test(qText(q))],['Регулювальник',q=>/регулювальник/i.test(qText(q))],
['Хто проїде першим',q=>/дати дорогу|черг|першим|перевагу в русі|поступит/i.test(qText(q))||/^16/.test(q.s.n)],['Рух по колу',q=>/по колу|кругов/i.test(qText(q))],['Трамваї',q=>/трамва/i.test(qText(q))],['Пішоходи',q=>/пішох/i.test(qText(q))],
['Обгін і випередження',q=>/обгін|обганя|випередж/i.test(qText(q))],['Зупинка і стоянка',q=>/зупинк|стоянк/i.test(q.t)],['Розворот і поворот',q=>/розворот|розверн|поворот|поверн/i.test(qText(q))],['Світлові прилади',q=>/фар|габарит|протитуман|ближн/i.test(qText(q))],['Слизька дорога й гальмування',q=>/слизьк|занос|гальм|мокр|ожелед/i.test(qText(q))]];
const TRAPS=[
['Обрав одну відповідь, а правильними були кілька',(q,p)=>both.test(q.o[q.a])&&!both.test(q.o[p]),q=>both.test(q.o[q.a])],
['Обрав «усі відповіді», а правильна була одна',(q,p)=>both.test(q.o[p])&&!both.test(q.o[q.a]),q=>!both.test(q.o[q.a])&&q.o.some(o=>both.test(o))],
['Вважав дозволеним те, що заборонено',(q,p)=>yes.test(q.o[p])&&no.test(q.o[q.a]),q=>no.test(q.o[q.a])],
['Вважав забороненим те, що дозволено',(q,p)=>no.test(q.o[p])&&yes.test(q.o[q.a]),q=>yes.test(q.o[q.a])],
['Переплутав числа: відстань, швидкість, час, вагу',(q,p)=>hasNum.test(q.o[p])&&hasNum.test(q.o[q.a]),q=>q.o.filter(o=>hasNum.test(o)).length>1],
['Не помітив «не», «заборонено» або «крім» у питанні',q=>/заборон|не дозвол|\bкрім|за винятком|(^|\s)не\s/i.test(q.t),q=>/заборон|не дозвол|\bкрім|за винятком|(^|\s)не\s/i.test(q.t)],
['Відповів швидше ніж за 5 секунд',(q,p,s)=>s>0&&s<5,(q,s)=>s>0&&s<5]];
function stats(){const T={},G={},P={},add=(o,k,bad)=>{const x=o[k]||(o[k]=[0,0]);x[0]++;if(bad)x[1]++};let bad=0,all=0;
const mine=new Set(mySecs().map(s=>s.n));
for(const [id,p,sec] of st.log){const q=Q[id];if(!mine.has(q.s.n))continue;const w=p!==q.a;all++;if(w)bad++;add(T,q.s.n,w);
for(const [n,f] of TAGS)if(f(q))add(G,n,w);
if(p>=0)for(const [n,f,base] of TRAPS)if(base(q,sec))add(P,n,w&&f(q,p,sec))}
const rank=(o,m)=>Object.entries(o).filter(([,v])=>v[1]>=m).map(([k,v])=>[k,v[0],v[1],(v[1]+1)/(v[0]+5)]).sort((a,b)=>b[3]-a[3]);
return{all,bad,T:rank(T,1),G:rank(G,1),P:rank(P,1)}}

/* ---------- добірка слабких місць ---------- */
let WEAK=null;
function weak(){if(WEAK&&WEAK.cat==st.cat)return WEAK;const mine=new Set(mySecs().flatMap(s=>s.ids)),w=[...mine].filter(isWrong).sort((a,b)=>H[b].last-H[a].last),near={},s=stats(),
hot=new Set(s.G.filter(x=>x[2]>1).slice(0,4).map(x=>x[0])),hotT=new Set(s.T.filter(x=>x[2]>1).slice(0,5).map(x=>x[0]));
for(const id of w.slice(0,80))for(const [k,v] of similar(id)){if(!mine.has(k)||isWrong(k)||known(k))continue;const n=near[k]||(near[k]={s:0,m:0,from:id});n.s+=v;if(v>n.m){n.m=v;n.from=id}}
for(const k in near){if(hotT.has(Q[k].s.n))near[k].s*=1.4;if(TAGS.some(([n,f])=>hot.has(n)&&f(Q[k])))near[k].s*=1.2}
const sim=Object.entries(near).sort((a,b)=>b[1].s-a[1].s).slice(0,60);
return WEAK={cat:st.cat,wrong:w,sim:sim.map(x=>x[0]),from:Object.fromEntries(sim.map(([k,v])=>[k,v.from]))}}
function startWeak(){const w=weak(),a=mix(w.wrong.slice(0,30)).slice(0,w.sim.length>9?10:20);const b=mix(w.sim.slice(0,30)).slice(0,20-a.length);start(mix([...a,...b]),'Слабкі місця',0,w.from)}

/* ---------- Gemini ---------- */
const SYS=`Ти пояснюєш питання іспиту з Правил дорожнього руху України людині, яка готується до іспиту. Пиши українською, на «ти».
Одразу починай із суті. Без вітань, вступів, похвали, повторення питання, підсумків і пропозицій допомогти.
Обсяг: 2–5 коротких речень. Детальніше лише тоді, коли про це просять.
Правильна відповідь дана офіційно (ГСЦ МВС). Пояснюй, чому вона правильна. Якщо людина помилилась, скажи, у чому саме помилка в її варіанті й на що треба було дивитись у питанні чи на малюнку.
Спирайся на витяг із чинних ПДР, який є в повідомленні. Номер пункту називай лише тоді, коли він є у витягу, у форматі (п. 16.11). Якщо у витягу немає потрібного, поясни без номера пункту й не вигадуй його.
Якщо витяг суперечить офіційній відповіді, прямо скажи про це одним реченням і нагадай, що на іспиті зараховують офіційну.
Якщо на малюнку чогось не видно чітко, скажи це, а не вгадуй.
Форматування: звичайний текст, за потреби **жирний** для ключового слова або короткий список. Без заголовків.`;
let key=read('pdrkey',''),model=read('pdrmodel',MODELS[0][0]);
function rulesFor(q){if(!RX)RX=index(RULES.map(r=>r[2]));const c=Math.floor(num(q.s)),ch=RULES.map((r,i)=>i).filter(i=>RULES[i][0]==c),size=ch.reduce((a,i)=>a+RULES[i][2].length,0),pick=new Set();
const hits=search(RX,qText(q)).map(x=>x[0]);
if(c<=34&&size<16000)ch.forEach(i=>pick.add(i));else if(c<=34)hits.filter(i=>RULES[i][0]==c).slice(0,14).forEach(i=>pick.add(i));
hits.slice(0,10).forEach(i=>pick.add(i));
let t=[...pick].sort((a,b)=>a-b).map(i=>`[розділ ${RULES[i][0]}] ${RULES[i][2]}`).join('\n');
if(c==33||c==34)t+='\n\nПерелік назв ('+(c==33?'знаки':'розмітка')+'): '+ch.map(i=>RULES[i][2]).filter(x=>/^\d+\.\d/.test(x)).map(x=>x.split('\n')[0].slice(0,70)).join('; ');
return t}
async function image(id){const b=await(await fetch('img/'+id+'.webp')).blob();return new Promise((r,j)=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.onerror=j;f.readAsDataURL(b)})}
async function context(q,pick){const parts=[];if(IM[q.id])parts.push({inline_data:{mime_type:'image/webp',data:await image(q.id)}});
parts.push({text:`Розділ: ${nice(q.s.t)}\nПитання: ${q.t}\n${q.o.map((o,i)=>`${i+1}) ${o}`).join('\n')}\nПравильна відповідь: ${q.a+1}\nВідповідь людини: ${pick===undefined?'не відповіла':pick+1+(pick===q.a?' (правильно)':' (неправильно)')}\n${IM[q.id]?'Малюнок до питання додано.':'Малюнка немає.'}\n\nВитяг із чинних ПДР:\n${rulesFor(q)}`});return parts}
async function gemini(contents,sys,onText){const order=[model,...MODELS.map(m=>m[0]).filter(m=>m!=model)];let last='';
for(const m of order){for(const think of [true,false]){let r;const body={systemInstruction:{parts:[{text:sys}]},contents};if(think)body.generationConfig={thinkingConfig:{thinkingLevel:'low'}};
try{r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:streamGenerateContent?alt=sse`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(body)})}catch(e){throw Error('Немає зв’язку з Gemini. Перевір інтернет і спробуй ще раз.')}
if(!r.ok){const t=await r.text();if(/API_KEY_INVALID|API key/i.test(t)&&r.status<404||r.status==401)throw Object.assign(Error('Gemini не прийняв ключ. Перевір його в налаштуваннях.'),{key:true});
if(r.status==400&&think)continue;last=r.status==429?'Ліміт запитів Gemini вичерпано. Спробуй за хвилину або завтра.':`Gemini зараз не відповідає (помилка ${r.status}). Спробуй ще раз.`;break}
const rd=r.body.getReader(),dec=new TextDecoder();let buf='',out='';
const eat=l=>{if(!l.startsWith('data:'))return;let j;try{j=JSON.parse(l.slice(5))}catch(e){return}for(const p of j.candidates?.[0]?.content?.parts||[])if(p.text&&!p.thought)out+=p.text};
try{for(;;){const{done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});const ls=buf.split(/\r?\n/);buf=ls.pop();ls.forEach(eat);if(out)onText(out)}}catch(e){if(!out)throw Error('З’єднання обірвалося. Спробуй ще раз.')}
eat(buf);if(out){onText(out);return out}last='Gemini не дав відповіді. Спробуй ще раз.';break}}
throw Error(last)}
function md(t){const f=x=>esc(x).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/(^|\s)\*(\S.*?)\*/g,'$1$2');let h='',ul=false;
for(const l of t.split('\n')){const m=l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);if(m){if(!ul){h+='<ul>';ul=true}h+='<li>'+f(m[1])+'</li>';continue}if(ul){h+='</ul>';ul=false}if(l.trim())h+='<p>'+f(l.replace(/^#+\s*/,''))+'</p>'}return h+(ul?'</ul>':'')}
function keyForm(msg){return `<form id="kf"><p style="margin-top:0">${msg||'Щоб отримувати пояснення, встав свій безкоштовний ключ Gemini.'} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Отримати ключ</a></p><div class="ask"><input class="in" id="kv" type="password" autocomplete="off" aria-label="Ключ Gemini" placeholder="Ключ Gemini"><button class="btn p">Зберегти</button></div><p class="mut" id="ke" role="status">Ключ лишається тільки в цьому браузері.</p></form>`}
function bindKey(done){const f=$('kf');if(f)f.onsubmit=async e=>{e.preventDefault();const v=$('kv').value.trim();if(!v)return;$('ke').textContent='Перевіряю ключ…';
try{const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1',{headers:{'x-goog-api-key':v}});if(!r.ok){$('ke').textContent=r.status==429?'Ліміт запитів вичерпано, спробуй за хвилину.':'Gemini не прийняв цей ключ. Перевір, чи скопійовано його повністю.';return}}catch(e){$('ke').textContent='Немає зв’язку з Gemini.';return}
key=v;write('pdrkey',v);done()}}

/* ---------- чат під питанням ---------- */
function chatHTML(id){const c=CH[id];const msgs=c?c.view.map(m=>`<div class="msg ${m.u?'u':''}">${m.u?esc(m.x):md(m.x)}</div>`).join(''):'';
return `<div class="panel chat" id="chat">${msgs}<div class="msg" id="live" aria-live="polite">${c?.busy?(c.live?md(c.live):'<p class="mut">Думаю…</p>'):''}</div>${c?.err?`<p class="r">${esc(c.err)}</p>`:''}
${c?.needKey?keyForm(c.badKey?'Gemini не прийняв ключ. Встав інший.':''):`${!msgs&&!c?.busy?'<button class="btn p" id="ex">Пояснити</button>':''}<form class="ask" id="af"><input class="in" id="aq" autocomplete="off" enterkeyhint="send" aria-label="Питання до Gemini" placeholder="Запитати про це питання"><button class="btn" ${c?.busy?'disabled':''}>Надіслати</button></form>`}</div>`}
function drawChat(id){if(!$('chat')||S?.ids[S.i]!==id)return;const v=$('aq')?.value||'',foc=document.activeElement?.id=='aq';$('chat').outerHTML=chatHTML(id);bindChat(id);if($('aq')){$('aq').value=v;if(foc)$('aq').focus({preventScroll:true})}}
function bindChat(id){if($('ex'))$('ex').onclick=()=>say(id,'');if($('af'))$('af').onsubmit=e=>{e.preventDefault();const v=$('aq').value.trim();if(!v||CH[id]?.busy)return;$('aq').value='';say(id,v)};
bindKey(()=>{const c=CH[id];c.needKey=c.badKey=false;say(id,c.wait||'')})}
async function say(id,text){const q=Q[id],c=CH[id]||(CH[id]={view:[],hist:[],busy:false});if(c.busy)return;c.err='';
if(!key){c.needKey=true;c.wait=text;return drawChat(id)}
const pick=S.ans[id];c.busy=true;c.live='';if(text)c.view.push({u:1,x:text});drawChat(id);let turn;
try{turn={role:'user',parts:[...(c.hist.length?[]:await context(q,pick)),{text:text?'Запитання людини: '+text:'Поясни коротко, чому правильна саме ця відповідь'+(pick!==undefined&&pick!==q.a?' і чому відповідь людини неправильна.':'.')}]};
const out=await gemini([...c.hist,turn],SYS,t=>{c.live=t;const l=$('live');if(l&&S?.ids[S.i]===id)l.innerHTML=md(t)});c.hist.push(turn,{role:'model',parts:[{text:out}]});c.view.push({x:out})}
catch(e){if(text)c.view.pop();if(e.key){c.needKey=c.badKey=true;c.wait=text}else c.err=e.message||'Щось пішло не так. Спробуй ще раз.';c.busy=false;drawChat(id);if(text&&$('aq')&&S?.ids[S.i]===id)$('aq').value=text;return}
c.busy=false;drawChat(id)}

/* ---------- екрани ---------- */
function home(){clearInterval(tick);S=null;const secs=mySecs(),all=secs.flatMap(s=>s.ids),good=all.filter(known).length,w=weak(),n=w.wrong.length+w.sim.length;
M.innerHTML=`<div class="row"><h1 style="flex:1;margin-bottom:12px">Тестер ПДР</h1><button class="btn" id="set">Налаштування</button></div><div class="panel"><div class="row"><label for="cat">Категорія</label><select id="cat">${Object.entries(CAT).map(([k,v])=>`<option value="${k}" ${k==st.cat?'selected':''}>${v[0]}</option>`).join('')}</select><span class="mut">Засвоєно ${good} з ${all.length}</span></div>
<div class="row" style="margin-top:14px"><button class="btn p" id="exam">Почати іспит</button><button class="btn" id="fresh">20 нових питань</button></div>
<p class="mut" style="margin:12px 0 0">Іспит: 20 питань, 20 хвилин, не більше 2 помилок.</p></div>
<h2>Слабкі місця</h2><div class="panel">${n?`<p style="margin-top:0">${w.wrong.length} ${plural(w.wrong.length,'питання','питання','питань')} з помилками і ${w.sim.length} схожих на них.</p>`:'<p style="margin-top:0">Тут з’являться питання, на яких ти помиляєшся, і схожі на них.</p>'}<div class="row"><button class="btn p" id="wk" ${n?'':'disabled'}>Тренувати</button><button class="btn" id="er" ${w.wrong.length?'':'disabled'}>Тільки помилки</button><button class="btn" id="sta">Статистика</button></div></div>
<h2>Теми</h2>${secs.map(s=>`<button class="topic" data-s="${s.n}"><span class="mut">${s.n}</span><span>${esc(nice(s.t))}</span><span class="mut">${s.ids.filter(known).length} / ${s.ids.length}</span></button>`).join('')}
<p class="mut" style="margin-top:24px">Питання й відповіді: ГСЦ МВС, наказ від 29.10.2025 № 225. Текст ПДР: редакція від 19.11.2026.</p>`;
$('cat').onchange=()=>{st.cat=$('cat').value;save();home()};$('exam').onclick=exam;$('wk').onclick=startWeak;$('sta').onclick=statScreen;$('set').onclick=settings;$('er').onclick=()=>start(mix(w.wrong),'Мої помилки');
$('fresh').onclick=()=>{let u=mix(all.filter(i=>!H[i]));if(!u.length)u=mix(all);start(u.slice(0,20),'Нові питання')};
M.querySelectorAll('.topic').forEach(b=>b.onclick=()=>{const s=DB.find(s=>s.n==b.dataset.s),f=s.ids.findIndex(i=>!known(i));start(s.ids,nice(s.t),f<0?0:f)});scrollTo(0,0)}
function start(ids,title,i=0,from){S={ids,title,i,ans:{},exam:false,from:from||{},time:{}};view()}
function exam(){const c=CAT[st.cat][1],pick=(a,k)=>mix(a).slice(0,k);
S={ids:[...pick(range(1,34),10),...pick([...range(35,36),...range(38,39)],4),...pick(range(c,c+3),4),...pick(range(37,37),2)],title:'Іспит',i:0,ans:{},time:{},from:{},exam:true,end:Date.now()+12e5};
clearInterval(tick);tick=setInterval(()=>{if(!S||!S.exam||S.done)return clearInterval(tick);if($('t'))$('t').textContent=mmss(S.end-Date.now());if(Date.now()>=S.end)finish()},250);view()}
function view(){const id=S.ids[S.i],q=Q[id],p=IM[id],a=S.ans[id],show=S.exam?S.done:a!==undefined;S.shown=Date.now();
let idx=S.ids.map((_,i)=>i);if(S.ids.length>40){const f=Math.max(0,Math.min(S.i-10,S.ids.length-21));idx=idx.slice(f,f+21)}
M.innerHTML=`<div class="top row"><button class="btn" id="back">${S.exam&&!S.done?'Вийти':'На головну'}</button><span class="mut">${esc(S.title)}, ${S.i+1} з ${S.ids.length}</span><span class="sp"></span>${S.exam&&!S.done?`<span class="time" id="t">${mmss(S.end-Date.now())}</span><button class="btn" id="fin">Завершити</button>`:S.done?'<button class="btn" id="res">Результат</button>':''}</div>
<div class="nav">${idx.map(i=>{const k=S.ids[i],v=S.ans[k];let c='';if(v!==undefined)c=S.exam&&!S.done?'a':v===Q[k].a?'ok':'no';else if(S.done)c='no';return `<button data-i="${i}" aria-label="Питання ${i+1}" class="${c} ${i==S.i?'cur':''}">${i+1}</button>`}).join('')}</div>
<div class="panel">${p?`<img class="pic ${p[2]?'s':''}" alt="Малюнок до питання" src="img/${id}.webp" width="${p[0]}" height="${p[1]}">`:''}<p class="q">${esc(q.t)}</p>
${q.o.map((o,i)=>`<button class="o ${show?(i==q.a?'ok':i===a?'no':''):i===a?'sel':''}" data-o="${i}" ${show?'disabled':''}><b>${i+1}</b><span>${esc(o)}</span></button>`).join('')}
<div class="row" style="margin-top:14px"><button class="btn" id="pr" ${S.i?'':'disabled'}>Назад</button><span class="sp" role="status">${show?(a===q.a?'<span class="tag g">Правильно</span>':`<span class="tag r">${a===undefined?'Без відповіді':'Неправильно'}. Правильна відповідь: ${q.a+1}</span>`):''}</span><button class="btn p" id="nx">${S.i<S.ids.length-1?'Далі':S.done?'Результат':'Завершити'}</button></div></div>
${show?chatHTML(id):''}
<p class="mut">Розділ ${q.s.n}, питання ${id.split('-')[1]}${S.from[id]?`. Схоже на питання, де ти помилився: «${esc(Q[S.from[id]].t)}»`:''}</p>`;
$('back').onclick=()=>{if(!S.exam||S.done||confirm('Вийти з іспиту? Результат не збережеться.'))home()};if($('fin'))$('fin').onclick=ask;if($('res'))$('res').onclick=result;
M.querySelectorAll('.nav button').forEach(b=>b.onclick=()=>go(+b.dataset.i));M.querySelectorAll('.o').forEach(b=>b.onclick=()=>answer(+b.dataset.o));
const cur=M.querySelector('.nav .cur');if(cur)cur.parentNode.scrollLeft=cur.offsetLeft-cur.parentNode.offsetLeft-120;
$('pr').onclick=()=>go(S.i-1);$('nx').onclick=next;if(show)bindChat(id);const nx=S.ids[S.i+1];if(nx&&IM[nx])new Image().src='img/'+nx+'.webp'}
function go(i){if(i>=0&&i<S.ids.length){S.i=i;view();scrollTo(0,0)}}
function ask(){const l=S.ids.length-Object.keys(S.ans).length;if(!l||confirm('Без відповіді: '+l+'. Завершити іспит?'))finish()}
function next(){if(S.i<S.ids.length-1)go(S.i+1);else if(S.done)result();else if(S.exam)ask();else finish()}
function answer(i){const id=S.ids[S.i],q=Q[id],sec=Math.max(1,(Date.now()-S.shown)/1000);if(S.done||i>=q.o.length)return;
if(!S.exam){if(S.ans[id]!==undefined)return;S.ans[id]=i;record(id,i,sec);const y=scrollY;view();scrollTo(0,y)}
else{S.ans[id]=i;S.time[id]=sec;const n=S.ids.findIndex((k,j)=>j>S.i&&S.ans[k]===undefined);n>=0?go(n):view()}}
function finish(){clearInterval(tick);if(S.exam){S.used=12e5-Math.max(0,S.end-Date.now());for(const k of S.ids)if(S.ans[k]!==undefined)record(k,S.ans[k],S.time[k])}S.done=true;result()}
function result(){const done=S.exam?S.ids:S.ids.filter(k=>S.ans[k]!==undefined),bad=done.filter(k=>S.ans[k]!==Q[k].a),ok=done.length-bad.length;
M.innerHTML=`<div class="panel"><h1>${S.exam?(bad.length<=2?'<span class="g">Іспит складено</span>':'<span class="r">Іспит не складено</span>'):esc(S.title)}</h1><p>Правильно ${ok} з ${done.length}${S.exam?`, час ${mmss(S.used)}`:''}.</p><div class="row">${S.exam?'<button class="btn p" id="ag">Новий іспит</button>':''}<button class="btn" id="hm">На головну</button><button class="btn" id="sta">Статистика</button></div></div>
${bad.length?`<h2>Помилки</h2>${bad.map(k=>`<button class="topic" data-k="${k}"><span class="mut">${S.ids.indexOf(k)+1}</span><span>${esc(Q[k].t)}</span><span></span></button>`).join('')}`:''}`;
if($('ag'))$('ag').onclick=exam;$('hm').onclick=home;$('sta').onclick=statScreen;M.querySelectorAll('.topic').forEach(b=>b.onclick=()=>go(S.ids.indexOf(b.dataset.k)));scrollTo(0,0)}

/* ---------- статистика ---------- */
let REV={x:'',busy:false,err:''};
function statScreen(){clearInterval(tick);S=null;const s=stats(),hard=mySecs().flatMap(x=>x.ids).filter(i=>H[i]?.bad).sort((a,b)=>H[b].bad-H[a].bad||H[b].last-H[a].last).slice(0,15);
const bars=(a,name)=>a.slice(0,8).map(([k,n,b])=>`<div class="bar"><span>${esc(name?name(k):k)}</span><span class="mut">${b} з ${n}</span><i><b style="width:${Math.round(b/n*100)}%"></b></i></div>`).join('')||'<p class="mut">Помилок поки немає.</p>';
M.innerHTML=`<div class="top row"><button class="btn" id="back">На головну</button><span class="mut">Категорія ${CAT[st.cat][0]}</span></div><h1>Статистика</h1>
${s.all?`<p>Відповідей: ${s.all}, з них помилок: ${s.bad} (${Math.round(s.bad/s.all*100)}%). Нижче показано, скільки помилок припадає на кількість таких питань.</p>
<h2>Теми</h2>${bars(s.T,n=>nice(DB.find(x=>x.n==n).t))}<h2>Моменти</h2>${bars(s.G)}<h2>Пастки</h2>${bars(s.P)}
<h2>Розбір від Gemini</h2><div class="panel" id="rev"></div>
<h2>Питання з помилками</h2>${hard.map(k=>`<button class="topic" data-k="${k}"><span class="mut">${k}</span><span>${esc(Q[k].t)}</span><span class="mut">${H[k].bad}×</span></button>`).join('')||'<p class="mut">Помилок поки немає.</p>'}`:'<p>Пройди кілька питань, і тут буде видно, де ти помиляєшся найчастіше.</p>'}`;
$('back').onclick=home;M.querySelectorAll('.topic').forEach(b=>b.onclick=()=>start(hard,'Питання з помилками',hard.indexOf(b.dataset.k)));if($('rev'))drawRev(s);scrollTo(0,0)}
function drawRev(s){const el=$('rev');if(!el)return;if(REV.needKey){el.innerHTML=keyForm(REV.badKey?'Gemini не прийняв ключ. Встав інший.':'');bindKey(()=>{REV.needKey=REV.badKey=false;review(s)});return}
el.innerHTML=`<div class="msg" id="rl" aria-live="polite">${REV.x?md(REV.x):REV.busy?'<p class="mut">Думаю…</p>':'<p>Gemini подивиться на твої останні помилки й скаже, що саме плутаєш і що повторити.</p>'}</div>${REV.err?`<p class="r">${esc(REV.err)}</p>`:''}<button class="btn p" id="rb" ${REV.busy||!s.bad?'disabled':''}>${REV.x?'Оновити розбір':'Розібрати помилки'}</button>`;$('rb').onclick=()=>review(s)}
async function review(s){if(!key){REV.needKey=true;return drawRev(s)}REV={x:'',busy:true,err:''};drawRev(s);const mine=new Set(mySecs().map(x=>x.n)),seen=new Set();
const w=st.log.filter(([i,p])=>mine.has(Q[i].s.n)&&p!==Q[i].a&&p>=0).reverse().filter(([i])=>!seen.has(i)&&seen.add(i)).slice(0,40);
const line=a=>a.slice(0,8).map(([k,n,b])=>`${k}: ${b} помилок з ${n}`).join('; ');
const text=`Теми (номер розділу): ${line(s.T)}\nМоменти: ${line(s.G)}\nПастки: ${line(s.P)}\n\nОстанні помилки:\n${w.map(([i,p])=>`- [розділ ${Q[i].s.n}] ${Q[i].t} Обрано: «${Q[i].o[p]}». Правильно: «${Q[i].o[Q[i].a]}».`).join('\n')}`;
try{REV.x=await gemini([{role:'user',parts:[{text}]}],`Ти аналізуєш помилки людини, яка готується до іспиту з ПДР України. Пиши українською, на «ти», одразу по суті, без вітань, похвали й підсумків. Знайди 2–4 повторювані закономірності: що саме людина плутає і в які пастки у формулюваннях потрапляє. Для кожної дай один пункт списку: що плутає, на яких питаннях це видно, яке правило запам'ятати. Не вигадуй номерів пунктів ПДР. Якщо даних мало для висновку, скажи це прямо одним реченням.`,t=>{REV.x=t;if($('rl'))$('rl').innerHTML=md(t)})}
catch(e){if(e.key)REV.needKey=REV.badKey=true;else REV.err=e.message}REV.busy=false;drawRev(s)}

/* ---------- налаштування ---------- */
function settings(){M.innerHTML=`<div class="top row"><button class="btn" id="back">На головну</button></div><h1>Налаштування</h1>
<h2>Gemini</h2><div class="panel">${key?`<p style="margin-top:0">Ключ збережено в цьому браузері.</p><button class="btn" id="kd">Забрати ключ</button>`:keyForm()}<div class="row" style="margin-top:14px"><label for="md">Модель</label><select id="md">${MODELS.map(([i,n])=>`<option value="${i}" ${i==model?'selected':''}>${n}</option>`).join('')}</select></div><p class="mut" style="margin-bottom:0">Якщо в моделі скінчився ліміт, запит іде до наступної зі списку.</p></div>
<h2>Спільний прогрес</h2><div class="panel" id="sy"></div>
<h2>Скинути</h2><button class="btn" id="rs">Стерти весь прогрес</button>`;
$('back').onclick=home;bindKey(settings);if($('kd'))$('kd').onclick=()=>{key='';try{localStorage.removeItem('pdrkey')}catch(e){}settings()};$('md').onchange=()=>{model=$('md').value;write('pdrmodel',model)};
drawSync();
$('rs').onclick=()=>{if(confirm(gh.t?'Стерти весь прогрес і статистику на всіх пристроях?':'Стерти весь прогрес і статистику?')){st.log=[];st.reset=Math.floor(Date.now()/1000);queueSync(0);rebuild();WEAK=null;save();home()}};scrollTo(0,0)}
async function pipe(data,T){return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(T)).arrayBuffer())}
async function pack(){const b=await pipe(JSON.stringify(st.log),new CompressionStream('gzip'));let s='';for(const x of b)s+=String.fromCharCode(x);return 'PDR1.'+btoa(s)}
async function unpack(c){if(!c.startsWith('PDR1.'))throw Error('format');const b=Uint8Array.from(atob(c.slice(5)),x=>x.charCodeAt(0));return JSON.parse(new TextDecoder().decode(await pipe(b,new DecompressionStream('gzip')))).filter(okEntry).map(e=>e.slice(0,4))}

/* ---------- спільний прогрес: прихований gist у GitHub користувача ---------- */
const FILE='pdr-tester-progress.json',GH='https://api.github.com/gists';
let gh={t:read('pdrgh',''),id:read('pdrgist',''),busy:null,again:false,timer:0,msg:'',bad:false};
async function ghf(url,o={}){let r;try{r=await fetch(url,{...o,cache:'no-store',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+gh.t}})}catch(e){throw Error('Немає зв’язку. Прогрес збережено тут, синхронізую пізніше.')}
if(r.status==401){gh.bad=true;throw Error('GitHub не прийняв код доступу. Можливо, він закінчився: створи новий.')}
if(!r.ok)throw Object.assign(Error(r.status==403||r.status==404?'GitHub не дає доступу до прогресу. Перевір, чи в коду доступу є дозвіл gist.':'GitHub зараз не відповідає. Спробую пізніше.'),{status:r.status});return r.json()}
const key3=e=>e[0]+'|'+e[3];
function merge(log,reset){st.reset=Math.max(st.reset||0,reset||0);const m=new Map();for(const e of [...st.log,...log])if(e[3]>st.reset)m.set(key3(e),e);st.log=[...m.values()].sort((a,b)=>a[3]-b[3]||(a[0]<b[0]?-1:1)).slice(-6000)}
async function doSync(){
if(!gh.id){const found=[];for(let p=1;p<11;p++){const l=await ghf(`${GH}?per_page=100&page=${p}`);found.push(...l.filter(g=>g.files[FILE]));if(l.length<100)break}
if(found.length)gh.id=found.sort((a,b)=>a.created_at<b.created_at?-1:1)[0].id;
else gh.id=(await ghf(GH,{method:'POST',body:JSON.stringify({description:'Прогрес тестера ПДР',public:false,files:{[FILE]:{content:JSON.stringify({v:1,reset:st.reset||0,log:await pack()})}}})})).id;write('pdrgist',gh.id)}
let g;try{g=await ghf(GH+'/'+gh.id)}catch(e){if(e.status==404){gh.id='';write('pdrgist','')}throw e}
const f=g.files[FILE];let rl=[],rr=0;if(f){const d=JSON.parse(f.truncated?await(await fetch(f.raw_url)).text():f.content);rr=+d.reset||0;rl=await unpack(d.log)}
const before=st.log.length+'|'+(st.reset||0)+'|'+(st.log.length?key3(st.log.at(-1)):'');merge(rl,rr);
const after=st.log.length+'|'+st.reset+'|'+(st.log.length?key3(st.log.at(-1)):'');if(before!=after){rebuild();WEAK=null;save();if($('wk'))home()}
const have=new Set(rl.map(key3));if(!f||st.reset!=rr||st.log.length!=rl.length||st.log.some(e=>!have.has(key3(e))))await ghf(GH+'/'+gh.id,{method:'PATCH',body:JSON.stringify({files:{[FILE]:{content:JSON.stringify({v:1,reset:st.reset||0,log:await pack()})}}})})}
function sync(){if(!gh.t)return Promise.resolve();if(gh.busy){gh.again=true;return gh.busy}clearTimeout(gh.timer);
return gh.busy=(async()=>{try{do{gh.again=false;await doSync()}while(gh.again);gh.bad=false;gh.msg='Синхронізовано о '+new Date().toLocaleTimeString('uk',{hour:'2-digit',minute:'2-digit'})+'.'}catch(e){gh.msg=e.message==='format'||e instanceof SyntaxError?'Файл прогресу в GitHub пошкоджено.':e.message}finally{gh.busy=null;if($('sm'))$('sm').textContent=gh.msg}})()}
function queueSync(ms=3000){if(!gh.t)return;clearTimeout(gh.timer);gh.timer=setTimeout(sync,ms)}
addEventListener('visibilitychange',()=>{if(DB)sync()});addEventListener('online',()=>{if(DB)sync()});
function drawSync(){const el=$('sy');if(!el)return;
if(!gh.t){el.innerHTML=`<p style="margin-top:0">Зараз прогрес зберігається тільки на цьому пристрої. Щоб він був один на всіх, підключи GitHub: <a href="https://github.com/settings/tokens/new?scopes=gist&description=pdr-tester" target="_blank" rel="noopener">створи код доступу</a> (дозвіл gist уже вибрано) і встав його сюди.</p><form class="ask" id="gf"><input class="in" id="gv" type="password" autocomplete="off" aria-label="Код доступу GitHub" placeholder="Код доступу GitHub"><button class="btn p">Підключити</button></form><p class="mut" id="sm" role="status">${esc(gh.msg)}</p>`;
$('gf').onsubmit=async e=>{e.preventDefault();const v=$('gv').value.trim();if(!v)return;$('sm').textContent='Підключаю…';gh.t=v;gh.id='';gh.bad=false;await sync();if(!gh.id){gh.t='';return}write('pdrgh',v);drawSync()};return}
el.innerHTML=`<p style="margin-top:0">Прогрес спільний для всіх підключених пристроїв.</p><p class="mut" id="sm" role="status">${esc(gh.msg||'Синхронізую…')}</p><div class="row"><button class="btn p" id="qb">Підключити телефон</button><button class="btn" id="sn">Синхронізувати</button><button class="btn" id="gx">Відключити</button></div><div id="qr"></div>`;
$('sn').onclick=()=>{$('sm').textContent='Синхронізую…';sync()};$('gx').onclick=()=>{gh.t=gh.id=gh.msg='';clearTimeout(gh.timer);try{localStorage.removeItem('pdrgh');localStorage.removeItem('pdrgist')}catch(e){}drawSync()};
$('qb').onclick=()=>{const q=qrcode(0,'L');q.addData(location.origin+location.pathname+'#c='+btoa(JSON.stringify({t:gh.t,k:key})).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''));q.make();$('qr').innerHTML=`<p>Наведи камеру телефона й відкрий посилання. Нікому не показуй цей код: у ньому доступ до твого прогресу${key?' і ключ Gemini':''}.</p><img alt="QR-код для підключення телефона" style="width:min(100%,300px);image-rendering:pixelated;background:#fff;border-radius:8px" src="${q.createDataURL(6,24)}">`}}
function fromLink(){const m=location.hash.match(/^#c=([\w-]+)$/);if(!m)return;history.replaceState(null,'',location.pathname);let d;try{d=JSON.parse(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')))}catch(e){return}
if(typeof d.t!='string'||!d.t||!confirm('Підключити цей пристрій до спільного прогресу?'))return;gh.t=d.t;gh.id='';write('pdrgh',d.t);write('pdrgist','');if(typeof d.k=='string'&&d.k){key=d.k;write('pdrkey',key)}}

addEventListener('keydown',e=>{if(!S||e.ctrlKey||e.metaKey||e.altKey||!document.querySelector('.q')||/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))return;if(/^[1-5]$/.test(e.key))answer(e.key-1);else if(e.key=='ArrowRight'||e.key=='Enter'&&document.activeElement.tagName!='BUTTON')next();else if(e.key=='ArrowLeft')go(S.i-1)});
(async()=>{try{const [d,r]=await Promise.all(['questions.json','rules.json'].map(async f=>{const x=await fetch(f);if(!x.ok)throw 0;return x.json()}));DB=d.s;IM=d.im;RULES=r;for(const s of DB)s.ids=s.q.map((q,i)=>{const id=s.n+'-'+(i+1);Q[id]={id,t:q[0],o:q[1],a:q[2],s};return id});st.log=st.log.filter(okEntry);rebuild()}catch(e){M.innerHTML='<p>Не вдалося завантажити питання. Онови сторінку.</p>';return}fromLink();home();sync()})();
