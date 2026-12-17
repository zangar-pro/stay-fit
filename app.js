'use strict';
const $=s=>document.querySelector(s), app=$('#app'), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2), date=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`, dt=s=>new Date(s+'T12:00:00'), shift=(s,n)=>{let d=dt(s);d.setDate(d.getDate()+n);return date(d)}, monday=s=>shift(s,-(dt(s).getDay()+6)%7), fmt=s=>dt(s).toLocaleDateString('ru-RU',{day:'numeric',month:'short'}), round=n=>Math.round(n*10)/10, clamp=(n,a,b)=>Math.min(b,Math.max(a,n)), total=a=>a.reduce((s,n)=>s+n,0);
const LIB=[['push','Отжимания','повт.','Корпус прямой, ладони чуть шире плеч. Опускайся плавно, локти направлены немного назад.'],['pull','Подтягивания','повт.','Хват чуть шире плеч, начни с активных лопаток. Поднимайся без рывков, опускайся плавно.'],['squat','Приседания','повт.','Стопы устойчиво, колени по направлению носков. Таз назад и вниз, спина нейтральная.'],['plank','Планка','сек','Локти под плечами, живот слегка напряжён, поясница не провисает. Дыши свободно.'],['bridge','Ягодичный мостик','повт.','Лёжа на спине, согни колени. Поднимай таз, не прогибая поясницу.'],['lunge','Выпады (на ногу)','повт.','Шагни назад, мягко опустись. Переднее колено движется по направлению стопы. Повтори на обе ноги.'],['knees','Подъём коленей в висе','повт.','Без раскачки подними согнутые колени и плавно опусти. При дискомфорте замени подъёмом коленей лёжа.'],['hang','Вис на турнике','сек','Держись удобным хватом, не задерживай дыхание. Остановись при боли в плечах.'],['walk','Быстрая ходьба','мин','Темп, при котором можешь разговаривать. Не обязательно бегать.'],['stretch','Мобильность','мин','Мягкие движения плеч, таза и голеностопа без боли.'],['bird','Bird dog','повт.','На четвереньках вытяни противоположные руку и ногу, сохраняй устойчивость. На каждую сторону.'],['side','Боковая планка','сек','Локоть под плечом, корпус ровный. Выполни на обе стороны.'],['calf','Подъёмы на носки','повт.','Поднимай пятки плавно, держись за опору при необходимости.']].map(([id,name,unit,help])=>({id,name,unit,help}));
const WEIGHT={id:'weight',name:'Вес',unit:'кг'};const builtPlans=()=>[{id:'a',name:'Всё тело A',day:1,optional:false,items:[['push',3,12],['squat',3,15],['bridge',2,15],['plank',2,30]]},{id:'b',name:'Турник + ноги',day:3,optional:false,items:[['pull',3,2],['lunge',2,8],['knees',2,8],['hang',2,20]]},{id:'c',name:'Всё тело B',day:5,optional:false,items:[['push',3,12],['pull',2,2],['squat',3,15],['plank',2,30]]},{id:'d',name:'Лёгкое кардио',day:6,optional:true,items:[['walk',1,25],['stretch',1,3]]}].map(p=>({...p,items:p.items.map(([ex,sets,target])=>({ex,sets,target}))}));
const fresh=()=>({version:1,profile:{name:'',height:null,weight:null,goal:3,theme:'dark',rest:60,sound:true},plans:builtPlans(),custom:[],history:[],records:[],active:null,backupAt:null});
let s=fresh(),db=null,storage='memory',queue=Promise.resolve(),tab='today',metric='push',period=90,awardFilter='all',month=date().slice(0,7),edit=null,showLibrary=false,offlineReady=false,toastTimer,dirty=false;
const allEx=()=>[...LIB,...s.custom], ex=id=>allEx().find(x=>x.id===id)||(id==='weight'?WEIGHT:{id,name:'Удалённое упражнение',unit:'повт.',help:''}), isNum=n=>typeof n==='number'&&Number.isFinite(n), validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(dt(x))&&date(dt(x))===x;
function validate(v){if(!v||v.version!==1||!v.profile||!Array.isArray(v.plans)||!Array.isArray(v.custom)||!Array.isArray(v.history)||!Array.isArray(v.records))throw Error('Неверный формат копии');const number=(n,min,max)=>isNum(n)&&n>=min&&n<=max;const text=(n,max)=>typeof n==='string'&&n.length<=max;const id=n=>text(n,120)&&n.length>0;const p=v.profile;if(!text(p.name,80)||!(p.height===null||number(p.height,50,250))||!(p.weight===null||number(p.weight,20,350))||!Number.isInteger(p.goal)||!number(p.goal,1,7)||!['dark','light','oled'].includes(p.theme)||!number(p.rest,15,180)||(p.sound!==undefined&&typeof p.sound!=='boolean'))throw Error('Неверный профиль');if(v.plans.length>30||v.custom.length>100||v.history.length>20000||v.records.length>50000)throw Error('Слишком большой файл');if(v.custom.some(e=>!id(e.id)||!text(e.name,80)||!['повт.','сек','мин'].includes(e.unit)||!text(e.help,500)))throw Error('Неверные упражнения');const known=new Set([...LIB,...v.custom].map(e=>e.id));if(known.size!==LIB.length+v.custom.length)throw Error('Повтор упражнений');const item=i=>known.has(i.ex)&&Number.isInteger(i.sets)&&number(i.sets,1,10)&&number(i.target,1,999);if(v.plans.some(p=>!id(p.id)||!text(p.name,80)||!Number.isInteger(p.day)||!number(p.day,0,6)||typeof p.optional!=='boolean'||!Array.isArray(p.items)||!p.items.length||p.items.length>20||p.items.some(i=>!item(i))))throw Error('Неверный план');const entry=i=>known.has(i.ex)&&number(i.value,0,999)&&typeof i.done==='boolean';const sess=h=>id(h.id)&&text(h.name,80)&&validDate(h.date)&&Array.isArray(h.entries)&&h.entries.length<=200&&h.entries.every(entry)&&number(h.started,0,1e14)&&text(h.note,500)&&number(h.effort,0,5);if(v.history.some(h=>!sess(h)||!number(h.duration,0,1e6)||!h.entries.some(e=>e.done)))throw Error('Неверная история');if(v.records.some(r=>!id(r.id)||!(known.has(r.ex)||r.ex==='weight')||!number(r.value,0.1,999)||!validDate(r.date)||!text(r.note,500)))throw Error('Неверные замеры');if(v.active!==null&&(!sess(v.active)||!number(v.active.restUntil,0,1e14)))throw Error('Неверная активная тренировка');return v;}
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open('stay-fit-local',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('DB blocked'))})}
function readDB(){return new Promise((resolve,reject)=>{let r=db.transaction('data').objectStore('data').get('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function writeDB(v){return new Promise((resolve,reject)=>{let t=db.transaction('data','readwrite');t.objectStore('data').put(v,'state');t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
function persist(){const snap=JSON.stringify(s);dirty=true;queue=queue.catch(()=>{}).then(async()=>{try{if(storage==='indexeddb'){await writeDB(JSON.parse(snap));try{localStorage.removeItem('stay-fit-v1')}catch(e){}}else if(storage==='localStorage')localStorage.setItem('stay-fit-v1',snap);else throw Error('no storage');dirty=false}catch(e){try{localStorage.setItem('stay-fit-v1',snap);storage='localStorage';dirty=false;toast('Используется резервное локальное хранилище')}catch(e2){storage='memory';toast('Не удалось сохранить! Экспортируй копию.')}}});return queue}
async function init(){try{db=await openDB();const raw=await readDB();storage='indexeddb';let fallback=null;try{fallback=localStorage.getItem('stay-fit-v1')}catch(e){}if(fallback){s=validate(JSON.parse(fallback));await writeDB(s);try{localStorage.removeItem('stay-fit-v1')}catch(e){}}else if(raw)s=validate(raw)}catch(e){try{const raw=localStorage.getItem('stay-fit-v1');if(raw)s=validate(JSON.parse(raw));localStorage.setItem('stay-fit-v1',JSON.stringify(s));storage='localStorage'}catch(e2){storage='memory'}}render();if('serviceWorker'in navigator&&location.protocol!=='file:'){try{await navigator.serviceWorker.register('./sw.js');await navigator.serviceWorker.ready;offlineReady=true;const el=$('#offstatus');if(el)el.textContent='Офлайн готов';if(tab==='profile')render();}catch(e){}}}
function toast(msg){let t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2700)}
const days=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'], longDays=['Воскресенье','Понедельник','Вторник','Среда','Четверг','Пятница','Суббота'];
const records=id=>s.records.filter(r=>r.ex===id).sort((a,b)=>a.date.localeCompare(b.date));
const best=id=>s.history.reduce((m,h)=>h.entries.reduce((n,e)=>e.done&&e.ex===id?Math.max(n,e.value):n,m),records(id).reduce((m,r)=>Math.max(m,r.value),0));
const historyDay=d=>s.history.filter(h=>h.date===d), weekCount=w=>s.history.filter(h=>h.date>=w&&h.date<=shift(w,6)).length, distinctDays=()=>new Set(s.history.map(h=>h.date)).size;
const activeWeeks=()=>new Set(s.history.map(h=>monday(h.date))).size;
function longestStreak(){let weeks=[...new Set(s.history.map(h=>monday(h.date)))].sort(),best=0,n=0,prev='';for(const w of weeks){n=prev&&shift(prev,7)===w?n+1:1;best=Math.max(best,n);prev=w}return best}
function streak(){let w=monday(date()),n=0;if(!weekCount(w))w=shift(w,-7);while(weekCount(w)>0){n++;w=shift(w,-7)}return n}
const volume=id=>total(s.history.flatMap(h=>h.entries.filter(e=>e.done&&e.ex===id).map(e=>e.value))), setCount=()=>total(s.history.map(h=>h.entries.filter(e=>e.done).length)), mins=()=>Math.round(total(s.history.map(h=>h.duration))/60);
const progress=(v,t)=>`<div class="bar"><i style="width:${clamp(v/t*100,0,100)}%"></i></div>`;
function awards(){
 const a=[],add=(group,icon,title,desc,v,t,rarity="Эпическое",secret=false)=>a.push({group,icon,title,desc,v,t,secret,rarity,unlocked:v>=t});
 const weeks=new Map();for(const h of s.history){let w=monday(h.date);if(!weeks.has(w))weeks.set(w,new Set());weeks.get(w).add(h.date)}let prev="",n=0,st=0;for(const [w,ds] of [...weeks].sort((x,y)=>x[0].localeCompare(y[0]))){if(ds.size<3){n=0;prev="";continue}n=prev&&shift(prev,7)===w?n+1:1;prev=w;st=Math.max(st,n)}
 const strength=[["push","⚡","Железная воля",50,"Редкое"],["push","💯","Сотня",100,"Легендарное"],["pull","🦅","Против гравитации",20,"Эпическое"],["pull","🪐","Невесомость",35,"Легендарное"],["squat","🏔","Стальные ноги",100,"Эпическое"],["plank","🛡","Стальной корпус",300,"Эпическое"],["plank","👑","За пределами",500,"Легендарное"],["plank","🌌","Горизонт событий",900,"Мифическое"],["hang","🦾","Мёртвая хватка",120,"Эпическое"],["hang","⚓","Якорь",240,"Легендарное"]];
 for(const [id,icon,title,t,r] of strength)add("Сила",icon,title,`${ex(id).name}: ${t} ${ex(id).unit} за один подход`,best(id),t,r);
 add("Привычка","🔥","Несломленный","12 недель подряд по 3 разных дня тренировок",st,12);
 add("Привычка","🗓","Год дисциплины","52 недели подряд по 3 разных дня тренировок",st,52,"Легендарное");
 add("Привычка","🏆","Ветеран","100 завершённых тренировок",s.history.length,100);
 add("Привычка","💎","Образ жизни","500 завершённых тренировок",s.history.length,500,"Легендарное");
 add("Объём","🌊","Тысяча ударов","1000 подтягиваний суммарно",volume("pull"),1000);
 add("Объём","🌋","Непрерывная сила","10000 отжиманий суммарно",volume("push"),10000,"Легендарное");
 add("Замеры","🚀","Лучшая версия себя","Удвой первый контрольный замер в 3 упражнениях",["push","pull","squat","plank","hang"].filter(id=>{let r=records(id);return r.length>1&&r.slice(1).some(x=>x.value>=2*r[0].value)}).length,3);
 add("Секретные","🌙","Ночной дозор","5 тренировок, начатых после 21:00",s.history.filter(h=>new Date(h.started).getHours()>=21).length,5,"Секретное",true);
 add("Секретные","🧭","Универсал","12 разных упражнений в истории",new Set(s.history.flatMap(h=>h.entries.filter(e=>e.done).map(e=>e.ex))).size,12,"Секретное",true);
 let ds=[...new Set(s.history.map(h=>h.date))].sort();add("Секретные","🔥","Феникс","Возвращение после 30 дней перерыва",ds.some((d,i)=>i>0&&shift(ds[i-1],30)<=d)?1:0,1,"Секретное",true);expandAwards(add);return a
}
function xp(){return s.history.length*100+setCount()*3+s.records.length*15+(collection||awards()).filter(a=>a.unlocked).length*20}
const speeds={off:'Вручную',slow:'Медленно',normal:'Умеренно',fast:'Быстро'};
function speed(){
 const mode=s.profile.speed;
 return Object.hasOwn(speeds,mode)?mode:'normal'
}
function controls(){
 return `<section class="card coach"><div class="eyebrow">Автопрогрессия</div>
 <div class="pace">${Object.entries(speeds).map(([k,v])=>`<button data-speed="${k}" aria-pressed="${speed()===k}">${v}</button>`).join('')}</div>
 <small>${({off:'Только цели из редактора.',slow:'Прибавка после трёх успешных тренировок по этому плану.',normal:'Прибавка после двух успешных тренировок по этому плану.',fast:'Прибавка после одной лёгкой тренировки по этому плану.'})[speed()]}</small>
 <details><summary>Как меняется нагрузка</summary><p class="exercise-help">Каждый план считается отдельно. Выполни все подходы упражнения и оцени тренировку до 3 из 5 (быстро — до 2). Рост максимум раз в 7 дней. При усталости цель снижается. Каждая пятая активная неделя плана облегчённая. Минуты и число подходов фиксированы. Редактор задаёт стартовые цели. Ручной режим возвращает их.</p></details></section>`
}
// Derive next targets from saved sessions so deletion and backup restore stay consistent.
function prescription(p,today=date()){
 const mode=speed(), key=JSON.stringify(p.items);
 if(!p.id||mode==='off')return p.items;
 const sessions=s.history.filter(h=>h.planId===p.id&&h.template===key&&h.date<=today&&
   h.entries.length===total(p.items.map(i=>i.sets))).sort((a,b)=>a.started-b.started);
 const weeks=new Set(sessions.map(h=>monday(h.date)));
 weeks.add(monday(today));
 const light=weeks.size%5===0;
 let offset=0;
 return p.items.map(item=>{
   const start=offset;
   offset+=item.sets;
   const unit=ex(item.ex).unit;
   if(unit==='мин')return item;
   let target=item.target, wins=0, last='', reason='Старт';
   const needed={slow:3,normal:2,fast:1}[mode];
   for(const h of sessions){
     const sets=h.entries.slice(start,start+item.sets), first=sets[0];
     if(!first||!Number.isInteger(first.goal)||first.goal<1||first.goal>999||h.light)continue;
     if(first.goal!==target){wins=0;target=first.goal}
     if(!sets.every(e=>e.done)){wins=0;reason='Неполная серия';continue}
     const hit=sets.every(e=>e.value>=target);
     if(h.tired||h.effort===5||(!hit&&h.effort>=4)){
       target=Math.max(1,Math.round(target*.9));wins=0;reason='Восстановление';last=h.date;
     }else if(!hit||!h.effort||h.effort>(mode==='fast'?2:3)){
       wins=0;reason='Закрепляем';
     }else{
       wins++;
       reason='Успешно '+Math.min(wins,needed)+'/'+needed;
       if(wins>=needed&&(!last||h.date>=shift(last,7))){
         const step=unit==='сек'?Math.min(5,Math.ceil(target*.05)):1;
         const next=Math.min(999,target+step);
         reason='Выполнено · +'+(next-target);
         target=next;wins=0;last=h.date;
       }
     }
   }
   if(light){target=Math.max(1,Math.round(target*.8));reason='Разгрузка'}
   return {...item,target,reason,light}
 })
}
function preview(p){
 return prescription(p).map(i=>`<div class="line row"><div>${esc(ex(i.ex).name)}${i.reason?`<small class="why">${i.reason}</small>`:''}</div><b>${i.sets} × ${i.target} ${ex(i.ex).unit}</b></div>`).join('')
}
const paths={
 today:'M3 10L12 3L21 10V21H15V14H9V21H3Z',
 plan:'M4 5H20V21H4Z M8 3V7 M16 3V7 M4 10H20 M8 15L11 18L16 13',
 progress:'M3 20V4 M3 20H21 M6 15L11 10L14 13L21 5 M16 5H21V10',
 history:'M3 11A9 9 0 1 1 5 18 M3 5V11H9 M12 7V12L16 14',
 profile:'M16 8A4 4 0 1 1 8 8A4 4 0 1 1 16 8 M4 21C4 12 20 12 20 21'
}
function iconForTab(id){
 return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`
}

const navs=[['today','⌂','Сегодня'],['plan','▤','План'],['progress','↗','Прогресс'],['history','▦','История'],['profile','◎','Профиль']];
function render(){setupLevel();document.documentElement.dataset.theme=s.profile.theme;let body=({today:todayView,plan:planView,progress:progressView,history:historyView,awards:awardsView,profile:profileView}[tab]||todayView)();app.innerHTML=`<main class="shell"><header class="top"><div class="brand">STAY <b>FIT.</b></div><button class="trophy" data-tab="awards" aria-label="Награды">🏆 ${xp()} XP</button><span id="offstatus" class="status">${offlineReady?'Офлайн готов':navigator.onLine?'Локальный режим':'Без сети'}</span></header>${storage==='memory'?'<div class="hint">Хранилище недоступно: данные не переживут закрытие. Экспортируй копию.</div>':''}${body}</main><nav class="nav" aria-label="Разделы">${navs.map(([id,icon,name])=>`<button data-tab="${id}" class="${tab===id?'active':''}" ${tab===id?'aria-current="page"':''}><span>${iconForTab(id)}</span>${id==='today'&&s.active?'Вернуться':name}</button>`).join('')}</nav>`;updateTimer();syncWake()}
function intro(label,title,sub){return `<div class="intro"><div class="eyebrow">${label}</div><h1>${title}</h1><p class="muted">${sub}</p></div>`}
function ring(n,goal){return `<svg class="ring" viewBox="0 0 110 110" aria-label="${n} из ${goal}"><circle cx="55" cy="55" r="45" fill="none" stroke="var(--line)" stroke-width="8"/><circle cx="55" cy="55" r="45" fill="none" stroke="var(--accent)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${283*clamp(n/goal,0,1)} 283" transform="rotate(-90 55 55)"/><text x="55" y="59" fill="var(--ink)" font-size="27" font-weight="800" text-anchor="middle">${n}/${goal}</text><text x="55" y="76" fill="var(--muted)" font-size="10" text-anchor="middle">НЕДЕЛЯ</text></svg>`}
function weekSchedule(d){
 const w=monday(d), end=shift(w,6), completed=new Map();
 const sessions=s.history.filter(h=>h.date>=w&&h.date<=end);
 for(const h of sessions){
   if(!h.entries.length||!h.entries.every(e=>e.done))continue;
   let id=h.scheduleId??h.planId;
   if(!id&&h.scheduleId===undefined){
     // Older saves, including manual mode, have only a name.
     const matches=s.plans.filter(p=>p.name===h.name);
     if(matches.length===1)id=matches[0].id;
   }
   if(id&&(!completed.has(id)||completed.get(id)>h.date))completed.set(id,h.date);
 }
 const ordered=[...s.plans].sort((a,b)=>(a.day+6)%7-(b.day+6)%7);
 const pending=ordered.filter(p=>!completed.has(p.id));
 const due=p=>shift(w,(p.day+6)%7);
 const next=pending.find(p=>due(p)===d)||pending.find(p=>due(p)>d&&!p.optional)
   ||pending.find(p=>!p.optional)||pending[0];
 return {pending,completed,ordered,due,next,sessions};
}
function weekSummary(week){
 const {ordered,pending,completed,due,sessions}=week;
 if(!ordered.length)return ring(sessions.length,s.profile.goal);
 const required=pending.filter(p=>!p.optional).length;
 return `<div class="row">${ring(ordered.length-pending.length,ordered.length)}
 <div><div class="eyebrow">План недели</div><h2>${pending.length?'Осталось '+pending.length:'Всё выполнено!'}</h2>
 <small>${required?'Обязательных · '+required:'Обязательные выполнены'}${pending.length>required?' · По желанию '+(pending.length-required):''}</small></div></div>
 ${ordered.map(p=>{
   const actual=completed.get(p.id);
   const moved=actual&&actual!==due(p);
   return `<div class="line row"><div><small>${days[p.day]}${moved?' → '+days[dt(actual).getDay()]:''}${p.optional?' · по желанию':''}</small><div>${esc(p.name)}</div></div>
   ${actual?'<b class="accent">✓</b>':`<button data-start="${esc(p.id)}">Начать</button>`}</div>`
 }).join('')}
 <p class="muted">Личная цель · ${sessions.length} из ${s.profile.goal} тренировок</p>`
}
function todayView(){if(s.active)return sessionView();const d=date(),w=monday(d),week=weekSchedule(d),p=week.next,done=historyDay(d),scheduled=p&&week.due(p)===d?[p]:[], a=collection, x=xp();return intro(new Date().toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'}),s.profile.name?`Привет, ${esc(s.profile.name)}.`:'Становись сильнее.', unlockedTitle()||'Не идеальность, а регулярность.')+shortcuts()+`<section class="card hero">${weekSummary(week)}<div class="daystrip">${Array.from({length:7},(_,i)=>{let dd=shift(w,i),on=historyDay(dd).length,plan=week.pending.some(p=>week.due(p)===dd);return `<div class="day ${on?'done':plan?'planned':''} ${dd===d?'today':''}">${days[dt(dd).getDay()]}<span>${on?'✓':plan?'•':dt(dd).getDate()}</span></div>`}).join('')}</div></section><section class="card"><div class="row"><div><div class="eyebrow">${scheduled.length?'Сегодня по плану':'Следующая тренировка'}</div><h2>${p?esc(p.name):s.plans.length?'План недели выполнен':'Нет плана'}</h2></div><span class="pill">${scheduled.length?'по расписанию':p?longDays[p.day]:'отдых'}</span></div>${done.length?'<div class="hint">Сегодня уже есть завершённая тренировка. Отдых тоже важен.</div>':''}${p?`<p class="muted" style="margin-top:8px">${p.items.length} упражнений · ${total(p.items.map(i=>i.sets))} подходов</p><details><summary>Упражнения и цели</summary>${preview(p)}</details><button class="primary wide" data-start="${esc(p.id)}">${week.due(p)>d?'Начать досрочно':'Начать тренировку'}</button>`:''}<button class="ghost wide" data-action="quick">Лайт-режим · 5 минут</button><button class="ghost wide" data-tab="plan">Выбрать другую тренировку</button></section><div class="grid2"><div class="card" style="margin:0"><div class="eyebrow">Уровень ${1+Math.floor(x/500)}</div><div class="num accent">${x} XP</div>${progress(x%500,500)}<small>${500-x%500} XP до уровня</small><p class="muted">${milestone()}</p></div><div class="card" style="margin:0"><div class="eyebrow">Награды</div><div class="num">${a.filter(v=>v.unlocked).length}/${a.length}</div><small>Серия: ${streak()} нед.</small><button class="wide" data-tab="awards">Открыть</button></div></div><section class="card"><div class="row"><h2>Твои рекорды</h2><button data-tab="progress">Замер ↗</button></div><div class="grid2" style="margin-top:12px">${['push','pull','plank','squat'].map(id=>`<div class="stat"><small>${ex(id).name}</small><div class="num">${best(id)||'—'} <small>${ex(id).unit}</small></div></div>`).join('')}</div><p class="muted" style="margin-top:10px">Контрольный замер раз в 2–4 недели, не до боли или потери техники.</p></section>`}
function start(p){unlockAudio();if(s.active){toast('Сначала заверши текущую тренировку');tab='today';render();return}let targets=prescription(p),entries=targets.flatMap(i=>Array.from({length:i.sets},()=>({ex:i.ex,value:i.target,goal:i.target,done:false})));s.active={scheduleId:p.id||'',planId:speed()==='off'?'':p.id||'',template:JSON.stringify(p.items),light:targets.some(i=>i.light),id:uid(),name:p.name,date:date(),started:Date.now(),entries,note:'',effort:0,restUntil:0};persist();tab='today';cue('start');render();window.scrollTo(0,0)}
let audioCtx=null,soundUntil=0,lastTick=null,wakeLock=null,wakePending=false;
function soundOn(){return s.profile.sound!==false}
function unlockAudio(){if(!soundOn())return;try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;if(!audioCtx)audioCtx=new C();if(audioCtx.state!=="running")audioCtx.resume().catch(()=>{})}catch(e){}}
function cue(kind){if(!soundOn()||!audioCtx)return;if(audioCtx.state!=="running"){if(kind!=="tick")audioCtx.resume().then(()=>{if(audioCtx.state==="running"&&soundOn())cue(kind)}).catch(()=>{});return}const patterns={start:[440,660],set:[660],tick:[520],rest:[660,880,1047],next:[587,784],record:[523,659,784,1047],award:[523,659,784,1047,1319],finish:[392,523,659,784]};let t=Math.max(audioCtx.currentTime+.015,soundUntil);try{for(const hz of patterns[kind]||[]){let d=(kind==="tick"||kind==="set") ? .08 : .14,o=audioCtx.createOscillator(),g=audioCtx.createGain();o.frequency.value=hz;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.18,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(audioCtx.destination);o.start(t);o.stop(t+d+.01);t+=d+.045}soundUntil=t}catch(e){}}
async function syncWake(){if(wakePending)return;if(!s.active||tab!=="today"||document.hidden){if(wakeLock){let lock=wakeLock;wakeLock=null;try{await lock.release()}catch(e){}}return}if(!wakeLock&&navigator.wakeLock){wakePending=true;try{let lock=await navigator.wakeLock.request("screen");if(!s.active||tab!=="today"||document.hidden){await lock.release();return}wakeLock=lock;lock.addEventListener("release",()=>{if(wakeLock===lock)wakeLock=null})}catch(e){}finally{wakePending=false}}}
function currentSet(a){let i=a.entries.findIndex(e=>!e.done);return i<0?null:{i,e:a.entries[i]}}
function setInfo(a,i){let first=i,last=i;while(first>0&&a.entries[first-1].ex===a.entries[i].ex)first--;while(last+1<a.entries.length&&a.entries[last+1].ex===a.entries[i].ex)last++;let g=1,count=1;for(let k=1;k<a.entries.length;k++)if(a.entries[k].ex!==a.entries[k-1].ex){count++;if(k<=i)g++}return {set:i-first+1,sets:last-first+1,g,count}}
function previousSet(id,n){let h=[...s.history].sort((a,b)=>b.date.localeCompare(a.date)||b.started-a.started).find(h=>h.entries.some(e=>e.ex===id&&e.done));return h?.entries.filter(e=>e.ex===id&&e.done)[n-1]?.value??null}
function holdView(e){
 const label={plank:'Начать планку',side:'Начать боковую планку',hang:'Начать вис'}[e.ex]||'Запустить секундомер';
 return `<div class="rest-dial" id="holdDial" style="--remain:0%"><div class="rest-inner">
 <span class="eyebrow" id="holdStatus">${e.since?'Время':'Готовность'}</span>
 <strong id="holdTime" role="timer">00:00</strong><small>Цель · ${e.goal??e.value} сек</small></div></div>
 ${e.since?`<button class="primary wide workout-cta" data-action="holdStop">Стоп и сохранить</button>
 <button class="ghost wide" data-action="holdReset">Сбросить секундомер</button>`:
 `<button class="primary wide workout-cta" data-action="holdStart">${esc(label)}</button>`}`
}
function holdSeconds(e){
 return clamp(Math.floor((Date.now()-e.since)/1000),0,999)
}
function tickHold(a,clock){
 const e=currentSet(a)?.e;
 if(!e?.since)return;
 const n=holdSeconds(e),reached=n>=e.goal;
 if($('#holdTime')){
   $('#holdTime').textContent=clock(n);
   $('#holdDial').style.setProperty('--remain',Math.min(100,100*n/e.goal)+'%');
   $('#holdStatus').textContent=n===999?'Лимит':reached?'Цель достигнута':'Время';
 }
 if(reached&&!e.signaled&&!document.hidden){
   e.signaled=true;
   cue('rest');
   persist();
 }
}
function handleHold(action,a){
 const c=currentSet(a);
 if(!c||a.restUntil>Date.now()||ex(c.e.ex).unit!=='сек')return;
 const e=c.e;
 if(action==='holdStart'&&!e.since){
   syncSession();
   e.goal??=Math.max(1,e.value);
   e.since=Date.now();
   cue('start');
 }else if(action==='holdReset'&&e.since){
   delete e.since;
   delete e.signaled;
 }else if(action==='holdStop'&&e.since){
   const n=holdSeconds(e);
   if(!n){toast('Прошло меньше секунды');return}
   e.value=n;
   delete e.since;
   delete e.signaled;
   completeSet(c.i);
   return;
 }else return;
 persist();
 render();
}

function sessionView(){
 let a=s.active,done=a.entries.filter(e=>e.done).length,c=currentSet(a),rest=!!c&&a.restUntil>Date.now(),info=c?setInfo(a,c.i):null,x=c?ex(c.e.ex):null,prev=c?previousSet(c.e.ex,info.set):null;
 const summary=`<section class="card workout-summary"><div class="eyebrow">Итоги сессии</div><h2>${c?"Сохранить выполненное":"Тренировка выполнена!"}</h2><label for="effort">Как прошла тренировка?</label><select id="effort"><option value="0">Не оценено</option>${[1,2,3,4,5].map((n,i)=>`<option value="${n}" ${a.effort===n?"selected":""}>${n} · ${["Очень легко","Легко","Нормально","Тяжело","Очень тяжело"][i]}</option>`).join("")}</select><label><input type="checkbox" id="tired" ${a.tired?"checked":""}> Не успел восстановиться</label><label for="sessionnote">Заметка</label><textarea id="sessionnote" maxlength="500" rows="2" placeholder="Самочувствие, что изменить">${esc(a.note)}</textarea><button class="primary wide workout-cta" data-action="finish" ${done?"":"disabled"}>Сохранить тренировку</button></section>`;
 return `<div class="workout-head"><div class="row"><span class="eyebrow">В процессе · ${esc(a.name)}</span><button class="sound-toggle" data-action="sound" aria-label="Звуки" aria-pressed="${soundOn()}">${soundOn()?"🔊":"🔇"}</button></div><div class="row"><h2>${done} / ${a.entries.length} подходов</h2><span id="elapsed" class="workout-elapsed">00:00</span></div>${progress(done,a.entries.length)}</div>${c?rest?`<section class="card focus-card rest-focus"><div class="eyebrow">Восстановление</div><div class="rest-dial" id="rest-dial"><div class="rest-inner"><span class="eyebrow">ОСТАЛОСЬ</span><strong id="restclock">00:00</strong><small>Дыши спокойно</small></div></div><div class="rest-actions"><button data-action="restminus">−15 сек</button><button data-action="restplus">+15 сек</button></div><div class="next-card"><span class="eyebrow">Далее</span><h2>${esc(x.name)}</h2><small>Подход ${info.set} / ${info.sets} · ${c.e.value} ${esc(x.unit)}</small></div><button class="primary wide workout-cta" data-action="stoprest">Пропустить отдых</button></section>`:`<section class="card focus-card"><div class="eyebrow">Упражнение ${info.g} из ${info.count}</div><h1>${esc(x.name)}</h1><span class="pill">Подход ${info.set} из ${info.sets}</span>${x.unit==='сек'?holdView(c.e):''}${c.e.since?'':`${x.unit==='сек'?'<details><summary>Ввести время вручную</summary>':''}<div class="rep-label">${x.unit==="сек"?"Секунды":x.unit==="мин"?"Минуты":"Повторения"}</div><div class="stepper"><button data-adjust="-1" aria-label="Уменьшить результат">−</button><input aria-label="Результат подхода" data-value="${c.i}" type="number" min="0" max="999" step="1" inputmode="decimal" value="${c.e.value}"><button data-adjust="1" aria-label="Увеличить результат">+</button></div><p class="previous-result">${prev===null?"Первый результат для этого подхода":`В прошлый раз: ${prev} ${esc(x.unit)}`}</p><button class="primary wide workout-cta" data-check="${c.i}">Подход выполнен ✓</button><button class="ghost wide" data-action="rest">Начать отдых вручную</button>${x.unit==='сек'?'</details>':''}` }<details><summary>Техника упражнения</summary><p class="exercise-help">${esc(x.help)}</p></details></section>`:summary}<details class="card workout-overview"><summary>План тренировки · ${done} из ${a.entries.length}</summary>${a.entries.map((e,i)=>{let k=setInfo(a,i);return `<div class="line row"><div><b>${esc(ex(e.ex).name)}</b><small class="overview-sub">Подход ${k.set} / ${k.sets} · ${e.value} ${esc(ex(e.ex).unit)}</small></div><span class="pill ${e.done?"accent":""}">${e.done?"✓ Готово":c?.i===i?"Сейчас":"Далее"}</span></div>`}).join("")}${done&&!c?.e.since?'<button class="ghost wide" data-action="undo">Отменить последний подход</button>':""}</details>${c&&done&&!c.e.since?`<details class="card partial-summary"><summary>Завершить досрочно</summary>${summary}</details>`:""}<button class="ghost danger wide" data-action="cancel">Отменить тренировку</button>`
}
function updateTimer(){if(!s.active){lastTick=null;return}let a=s.active,rem=Math.max(0,Math.ceil((a.restUntil-Date.now())/1000)),elapsed=Math.max(0,Math.floor((Date.now()-a.started)/1000)),clock=n=>`${String(Math.floor(n/60)).padStart(2,"0")}:${String(n%60).padStart(2,"0")}`;tickHold(a,clock);if($("#restclock"))$("#restclock").textContent=clock(rem);if($("#elapsed"))$("#elapsed").textContent=clock(elapsed);if($("#rest-dial"))$("#rest-dial").style.setProperty("--remain",`${clamp(rem/(a.restLength||s.profile.rest),0,1)*100}%`);if(a.restUntil&&rem>0&&rem<=3&&lastTick!==rem&&!document.hidden){lastTick=rem;cue("tick")}if(a.restUntil&&rem===0){a.restUntil=0;lastTick=null;persist();if(!document.hidden)cue("rest");toast("Отдых завершён");try{navigator.vibrate?.(150)}catch(e){}if(tab==="today"){render();window.scrollTo(0,0)}}}
function beginRest(a,seconds){a.restLength=seconds;a.restUntil=Date.now()+seconds*1000;lastTick=null}
function completeSet(i){syncSession();let a=s.active,entry=a?.entries[i],cur=a&&currentSet(a);if(!entry||cur?.i!==i)return;if(entry.value<=0){toast("Укажи результат больше нуля");return}let prior=a.entries.filter(e=>e.done&&e.ex===entry.ex).reduce((m,e)=>Math.max(m,e.value),best(entry.ex));entry.done=true;let next=currentSet(a);if(next)beginRest(a,s.profile.rest);else a.restUntil=0;cue("set");if(prior>0&&entry.value>prior){cue("record");toast("Новый личный рекорд!")}else if(next&&next.e.ex!==entry.ex)cue("next");persist();render();window.scrollTo(0,0)}
function sessionAction(action){let a=s.active;if(action==="sound"){s.profile.sound=!soundOn();if(soundOn()){unlockAudio();cue("set")}else{try{audioCtx?.suspend().catch(()=>{})}catch(e){}soundUntil=0}persist();render();return true}if(!a)return false;
 if(action?.startsWith('hold')){handleHold(action,a);return true}
 if(action==="rest"){syncSession();beginRest(a,s.profile.rest)}else if(action==="stoprest"){syncSession();a.restUntil=0;lastTick=null;cue("next")}else if(action==="restplus"||action==="restminus"){let n=Math.max(0,Math.min(600,Math.ceil((a.restUntil-Date.now())/1000)+(action==="restplus"?15:-15)));if(n)beginRest(a,n);else{a.restUntil=0;lastTick=null;cue("next")}}else if(action==="undo"){syncSession();let i=a.entries.length-1;while(i>=0&&!a.entries[i].done)i--;if(i>=0){a.entries[i].done=false;a.restUntil=0;lastTick=null}}else return false;persist();render();window.scrollTo(0,0);return true}
function planView(){if(edit)return editorView();let sorted=[...s.plans].sort((a,b)=>(a.day+6)%7-(b.day+6)%7);return intro('Расписание','Твой план','Выбери темп и проверь цели перед стартом.')+controls()+`<section class="card"><div class="daystrip">${Array.from({length:7},(_,i)=>{let d=(i+1)%7,ps=s.plans.filter(p=>p.day===d);return `<div class="day ${ps.length?'planned':''}">${days[d]}<span>${ps.length?'•':'—'}</span></div>`}).join('')}</div></section>${sorted.map(p=>`<section class="card"><div class="row"><div><div class="eyebrow">${longDays[p.day]} ${p.optional?'· по желанию':''}</div><h2>${esc(p.name)}</h2></div><button data-edit="${esc(p.id)}">✎</button></div>${preview(p)}<button class="primary wide" data-start="${esc(p.id)}">Начать</button></section>`).join('')}<button class="wide primary" data-action="newplan">+ Новая тренировка</button><button class="wide ghost" data-action="library">${showLibrary?'Скрыть':'Открыть'} библиотеку упражнений</button>${showLibrary?`<section class="card"><h2>Упражнения</h2>${allEx().map(e=>`<div class="line"><b>${esc(e.name)}</b><p class="exercise-help">${esc(e.help)}</p></div>`).join('')}<form id="customform"><label>Новое упражнение</label><input name="name" required maxlength="80" placeholder="Название"><label>Единица</label><select name="unit"><option>повт.</option><option>сек</option><option>мин</option></select><label>Описание техники</label><textarea name="help" maxlength="500" rows="2"></textarea><button class="primary wide">Добавить упражнение</button></form></section>`:''}`}
function editorView(){return intro('Редактор',edit.id?'Изменить план':'Новая тренировка','Меняй дни, упражнения, количество подходов и повторений.')+`<form id="planform" class="card"><label>Название</label><input name="name" required maxlength="80" value="${esc(edit.name)}"><label>День недели</label><select name="day">${[1,2,3,4,5,6,0].map(d=>`<option value="${d}" ${edit.day===d?'selected':''}>${longDays[d]}</option>`).join('')}</select><label><input type="checkbox" name="optional" ${edit.optional?'checked':''}> По желанию</label><h2 style="margin:18px 0">Упражнения</h2>${edit.items.map((i,j)=>`<div class="editorrow"><div><label>Упражнение</label><select data-editfield="ex" data-index="${j}">${allEx().map(e=>`<option value="${esc(e.id)}" ${i.ex===e.id?'selected':''}>${esc(e.name)}</option>`).join('')}</select></div><div><label>Подходы</label><input type="number" min="1" max="10" required data-editfield="sets" data-index="${j}" value="${i.sets}"></div><div><label>${ex(i.ex).unit}</label><input type="number" min="1" max="999" required data-editfield="target" data-index="${j}" value="${i.target}"></div><button type="button" data-removeitem="${j}" class="danger">×</button></div>`).join('')}<button type="button" class="wide ghost" data-action="additem">+ Упражнение</button><button class="primary wide">Сохранить план</button><button type="button" class="wide ghost" data-action="closeedit">Назад</button>${edit.id?'<button type="button" class="wide danger" data-action="deleteplan">Удалить план</button>':''}</form>`}
function chart(rs){if(!rs.length)return '<p class="empty">Пока нет замеров. Добавь первый результат ниже.</p>';let lo=Math.min(...rs.map(r=>r.value)),hi=Math.max(...rs.map(r=>r.value)),pad=Math.max(1,(hi-lo)*.15);lo=Math.max(0,lo-pad);hi+=pad;let t0=+dt(rs[0].date),t1=+dt(rs.at(-1).date);const X=r=>t0===t1?180:37+(+dt(r.date)-t0)/(t1-t0)*283,Y=v=>145-(v-lo)/(hi-lo)*115;return `<svg class="chart" viewBox="0 0 340 180" role="img" aria-label="График контрольных замеров">${[0,.5,1].map(f=>{let v=lo+(hi-lo)*f,y=Y(v);return `<path d="M37 ${y} H320" stroke="var(--line)" stroke-dasharray="3 4"/><text x="30" y="${y+4}" text-anchor="end" fill="var(--muted)" font-size="10">${round(v)}</text>`}).join('')}<polyline points="${rs.map(r=>`${X(r)},${Y(r.value)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${rs.map(r=>`<circle cx="${X(r)}" cy="${Y(r.value)}" r="4" fill="var(--accent)"><title>${esc(fmt(r.date))}: ${r.value}</title></circle>`).join('')}<text x="37" y="166" font-size="10" fill="var(--muted)">${fmt(rs[0].date)}</text><text x="320" y="166" text-anchor="end" font-size="10" fill="var(--muted)">${fmt(rs.at(-1).date)}</text></svg>`}
function progressView(){let all=records(metric),rs=all.filter(r=>period===0||r.date>=shift(date(),-period+1)),first=all[0]?.value,last=all.at(-1)?.value,gain=last!=null&&first!=null?round(last-first):null,unit=ex(metric).unit;return intro('Динамика','Твой прогресс','Сравнивай себя с собой в прошлом.')+`<section class="card"><label for="metric">Показатель</label><select id="metric">${[...allEx(),WEIGHT].map(e=>`<option value="${esc(e.id)}" ${metric===e.id?'selected':''}>${esc(e.name)}</option>`).join('')}</select><div class="tabs">${[30,90,365,0].map(p=>`<button data-period="${p}" class="${period===p?'active':''}">${p===0?'Всё время':p+' дн.'}</button>`).join('')}</div><div class="row"><div><div class="eyebrow">Последний замер</div><div class="num big">${last??'—'} <small>${unit}</small></div></div>${gain!==null?`<div class="stat"><small>От старта</small><div class="num ${metric!=='weight'&&gain>0?'accent':''}">${gain>0?'+':''}${gain}</div><small>${first?`${gain>0?'+':''}${round(gain/first*100)}%`:''}</small></div>`:''}</div>${chart(rs)}<div class="grid2"><div class="stat"><small>Первый замер</small><div class="num">${first??'—'}</div></div><div class="stat"><small>${metric==='weight'?'Последний замер':'Лучший подход / замер'}</small><div class="num">${metric==='weight'?(last??'—'):(best(metric)||'—')}</div></div></div></section><section class="card"><h2>Новый контрольный замер</h2><form id="recordform"><div class="formrow"><div><label>Результат, ${unit}</label><input type="number" name="value" min="${metric==='weight'?20:1}" max="${metric==='weight'?350:999}" step="${metric==='weight'?'0.1':'1'}" required inputmode="decimal" placeholder="0"></div><div><label>Дата</label><input type="date" name="date" required max="${date()}" value="${date()}"></div></div><label>Заметка (необязательно)</label><input name="note" maxlength="500" placeholder="Например, контрольный тест"><button class="primary wide">Сохранить замер</button></form><div class="hint">График строится только из контрольных замеров, чтобы сравнение было честным. Рекорд также учитывает выполненные подходы.</div></section><section class="card"><h2>Личные рекорды</h2>${allEx().filter(e=>best(e.id)>0||['push','pull','squat','plank'].includes(e.id)).map(e=>`<div class="line row"><span>${esc(e.name)}</span><b class="accent">${best(e.id)||'—'} ${e.unit}</b></div>`).join('')}</section><section class="card"><h2>Замеры · ${esc(ex(metric).name)}</h2>${all.length?all.slice().reverse().map(r=>`<div class="line row"><div><b>${r.value} ${unit}</b><p class="muted">${fmt(r.date)} ${esc(r.note)}</p></div><button class="danger" data-delrecord="${esc(r.id)}">×</button></div>`).join(''):'<p class="empty">Нет записей</p>'}</section>`}
function historyView(){let start=month+'-01',first=monday(start),end=shift(date(new Date(dt(start).getFullYear(),dt(start).getMonth()+1,1)),-1),daysN=Math.ceil(((+dt(end)-+dt(first))/86400000+1)/7)*7,hs=s.history.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.started-a.started),monthHs=hs.filter(h=>h.date.startsWith(month));return intro('Активность','История','Каждая тренировка имеет значение.')+`<div class="grid3"><div class="stat"><small>Всего</small><div class="num">${hs.length}</div></div><div class="stat"><small>Минут</small><div class="num">${mins()}</div></div><div class="stat"><small>Подходов</small><div class="num">${setCount()}</div></div></div><section class="card"><div class="row"><button data-month="-1">‹</button><h2>${dt(start).toLocaleDateString('ru-RU',{month:'long',year:'numeric'})}</h2><button data-month="1">›</button></div><div class="heat" style="margin-top:12px">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=>`<div style="background:none;color:var(--muted)">${d}</div>`).join('')}${Array.from({length:daysN},(_,i)=>{let d=shift(first,i);return `<div title="${d}: ${historyDay(d).length}" class="${historyDay(d).length?'on':''} ${d===date()?'today':''}" style="${d.startsWith(month)?'':'opacity:.3'}">${dt(d).getDate()}</div>`}).join('')}</div><small style="display:block;margin-top:12px">${monthHs.length} тренировок за месяц · зелёные дни — активность</small></section><section class="card"><h2>Тренировки за месяц</h2>${monthHs.length?monthHs.map(h=>`<details class="line"><summary><b style="color:var(--ink)">${esc(h.name)}</b> · ${fmt(h.date)} · ${Math.round(h.duration/60)} мин</summary>${h.entries.filter(e=>e.done).map(e=>`<div class="row exercise-help"><span>${esc(ex(e.ex).name)}</span><b>${e.value} ${ex(e.ex).unit}</b></div>`).join('')}<p class="exercise-help">${h.effort?'Нагрузка: '+h.effort+'/5 · ':''}${esc(h.note)}</p><button class="danger wide" data-delhistory="${esc(h.id)}">Удалить запись</button></details>`).join(''):'<p class="empty">Пока нет тренировок в этом месяце.</p>'}</section>`}
const rarityNames=['Редкое','Эпическое','Легендарное','Мифическое'];
// Each row has its own thresholds, in the exercise's native unit.
const tracks=[
 ['push','⚡','Импульс',[15,25,40,65],[500,2500,5000]],
 ['pull','🦅','Высота',[3,6,10,15],[100,400,2000]],
 ['squat','🏔','Вершина',[20,30,45,60],[800,4000,12000]],
 ['plank','🛡','Сталь',[30,60,90,120],[600,3600,12000]],
 ['bridge','🌉','Опора',[12,18,24,30],[300,1500,5000]],
 ['lunge','👣','Шаг',[8,12,16,20],[200,1000,3000]],
 ['knees','🌀','Маятник',[5,8,12,16],[100,500,2000]],
 ['hang','⚓','Хват',[15,30,45,60],[300,1800,6000]],
 ['walk','🌲','Горизонт',[15,25,40,60],[300,1500,6000]],
 ['stretch','🍃','Свобода',[3,5,10,15],[60,300,1000]],
 ['bird','🪽','Равновесие',[6,10,14,18],[150,600,2400]],
 ['side','🔷','Грань',[15,25,40,60],[300,1200,4800]],
 ['calf','🦌','Пружина',[12,20,25,35],[500,2000,8000]]
];
const combos=[
 ['Орбита','pull hang knees'],['Треугольник','push squat plank'],
 ['Две стороны','side plank'],['Тихая сила','bird bridge side'],
 ['На носках','lunge squat calf'],['Прогулка в парке','walk stretch'],
 ['Земля и воздух','pull push'],['Скала','hang plank'],
 ['Длинная дорога','walk calf lunge'],['Мост в небо','bridge hang'],
 ['Гимнаст','knees side plank'],['Устойчивость','bird lunge'],
 ['Две стихии','squat pull'],['Разминка плеч','stretch push'],
 ['Пеший маршрут','walk squat'],['Крылья','bird push'],
 ['Атлант','bridge plank squat'],['На турнике','hang pull']
];
function expandAwards(add){
 const sessions=s.history, weeks=new Map(), monthly=new Map(), daysSeen=new Set();
 const totals=new Map(), peaks=new Map(), varieties=new Set(), comboCount=combos.map(()=>0);
 const requirements=combos.map(([,ids])=>ids.split(' '));
 let clean=0, exact=0, weekend=0, notes=0, early=0, effort=0, custom=0, timed=0, mixed=0;
 const customIds=new Set(s.custom.map(x=>x.id)), units=new Map(allEx().map(x=>[x.id,x.unit]));
 for(const h of sessions){
   const entries=h.entries.filter(e=>e.done);
   const ids=new Set(entries.map(e=>e.ex));
   for(const e of entries){
     totals.set(e.ex,(totals.get(e.ex)||0)+e.value);
     peaks.set(e.ex,Math.max(peaks.get(e.ex)||0,e.value));
     varieties.add(e.ex);
   }
   for(const [i,list] of requirements.entries())if(list.every(id=>ids.has(id)))comboCount[i]++;
   const w=monday(h.date),m=h.date.slice(0,7),day=dt(h.date).getDay();
   if(!weeks.has(w))weeks.set(w,new Set());
   weeks.get(w).add(h.date);
   if(!monthly.has(m))monthly.set(m,new Set());
   monthly.get(m).add(h.date);
   daysSeen.add(day);
   if(entries.length===h.entries.length){
     clean++;
     if(entries.every(e=>e.goal===e.value))exact++;
   }
   if(day===6||day===0)weekend++;
   if(h.note?.trim())notes++;
   if(h.effort)effort++;
   if(new Date(h.started).getHours()<9)early++;
   if(entries.some(e=>customIds.has(e.ex)))custom++;
   const kinds=new Set(entries.map(e=>units.get(e.ex)));
   if(kinds.has('сек'))timed++;
   if(kinds.size===3)mixed++;
 }
 for(const r of s.records)peaks.set(r.ex,Math.max(peaks.get(r.ex)||0,r.value));
 for(const [id,icon,name,limits,sums] of tracks){
   const x=ex(id);
   limits.forEach((t,i)=>add('Рекорды',icon,name+' '+['I','II','III','IV'][i],
     x.name+' · '+t+' '+x.unit+' за подход или замер',peaks.get(id)||0,t,rarityNames[i]));
   sums.forEach((t,i)=>add('Объём',icon,['Бронза','Серебро','Золото'][i]+' · '+name,
     x.name+' · суммарно '+t+' '+x.unit,Math.floor(totals.get(id)||0),t,rarityNames[i+1]));
 }
 combos.forEach(([name],i)=>add('Связки','🧩',name,
   requirements[i].map(id=>ex(id).name).join(' + ')+' в одной тренировке · 3 раза',comboCount[i],3,
   requirements[i].length===3?'Легендарное':'Эпическое'));
 const series=[
   ['Без пропусков','Тренировки со всеми подходами',clean,[5,25,75,200]],
   ['По нотам','Все подходы точно по цели',exact,[3,10,30,100]],
   ['Дневник','Тренировки с заметками',notes,[5,20,60,150]],
   ['Обратная связь','Оценки нагрузки',effort,[10,40,100,300]],
   ['Рассвет','Старт до 09:00',early,[3,12,40,100]],
   ['Выходной','Занятия в субботу или воскресенье',weekend,[4,16,48,120]],
   ['Свой стиль','Тренировки со своим упражнением',custom,[3,12,30,80]],
   ['Хронометр','Тренировки с упражнениями в секундах',timed,[10,30,90,250]],
   ['Ритм','Недели с занятиями в три разных дня',[...weeks.values()].filter(d=>d.size>=3).length,[4,12,26,52]],
   ['Календарь','Месяцы с десятью активными днями',[...monthly.values()].filter(d=>d.size>=10).length,[1,3,6,12]],
   ['Исследователь','Разные упражнения в истории',varieties.size,[5,8,10,13]],
   ['Лаборатория','Разные упражнения с контрольными замерами',new Set(s.records.filter(r=>r.ex!=='weight').map(r=>r.ex)).size,[2,4,7,10]]
 ];
 for(const [name,desc,v,limits] of series)limits.forEach((t,i)=>add('Привычка','🏅',name+' '+['I','II','III','IV'][i],desc+' · '+t,v,t,rarityNames[i]));
 add('Секретные','🌈','Все цвета недели','Потренируйся в каждый день недели за всё время',daysSeen.size,7,'Секретное',true);
 add('Секретные','🎛','Три измерения','Повторы, секунды и минуты в одной тренировке',mixed,1,'Секретное',true);
 add('Секретные','🗓','Четыре сезона','Тренировки зимой, весной, летом и осенью',new Set([...monthly.keys()].map(m=>Math.floor((Number(m.slice(5))%12)/3))).size,4,'Секретное',true);
 const byDay=new Set(sessions.map(h=>h.date));
 const calendars=[...byDay].sort();
 const count=predicate=>sessions.filter(predicate).length;
 const special=(title,desc,v,t=1,secret=false)=>add(secret?'Секретные':'Моменты','✨',title,desc,v,t,secret?'Секретное':'Легендарное',secret);
 special('Перезагрузка','Вернись после перерыва в 7–14 дней',calendars.filter((d,i)=>i&&shift(calendars[i-1],7)<=d&&shift(calendars[i-1],14)>=d).length);
 special('Чистый лист','Потренируйся первого числа в трёх месяцах',calendars.filter(d=>d.endsWith('-01')).length,3);
 special('Последняя страница','Заверши месяц тренировкой в последний день',calendars.filter(d=>shift(d,1).endsWith('-01')).length);
 special('Под ёлкой','Потренируйся 31 декабря',calendars.some(d=>d.endsWith('-12-31'))?1:0,1,true);
 special('Зеркальная дата','Число и месяц тренировки совпали',calendars.some(d=>d.slice(5,7)===d.slice(8))?1:0,1,true);
 special('Экватор','Тренировки в шести разных месяцах',monthly.size,6);
 special('Двенадцать глав','Тренировки во всех 12 месяцах года за всё время',new Set([...monthly.keys()].map(m=>m.slice(5))).size,12);
 special('Будильник','Тренировки по понедельникам в разные недели',calendars.filter(d=>dt(d).getDay()===1).length,12);
 special('Финишная прямая','Тренировки по пятницам в разные недели',calendars.filter(d=>dt(d).getDay()===5).length,12);
 special('Классика','Понедельник, среда и пятница в одну неделю',[...weeks.keys()].filter(w=>[0,2,4].every(i=>byDay.has(shift(w,i)))).length,4);
 special('Без спешки','Недели с двумя тренировочными днями и паузой между ними',[...weeks.values()].filter(set=>{const d=[...set].sort();return d.length===2&&shift(d[0],2)<=d[1]}).length,8);
 special('Гибкий график','Тренировки в другой день своего плана',count(h=>s.plans.some(p=>p.id===(h.scheduleId||h.planId)&&p.day!==dt(h.date).getDay())),5);
 special('Пять минут','Завершённые лайт-тренировки',count(h=>h.name==='Лайт · 5 минут'&&h.entries.every(e=>e.done)),10);
 special('Лёгкая неделя','Тренировки в режиме разгрузки',count(h=>h.light),5);
 special('Слушаю себя','Отметь недостаточное восстановление и оставь заметку',count(h=>h.tired&&h.note?.trim()),1,true);
 const firstLight=new Map();
 for(const h of sessions)if(h.light&&h.planId&&h.date<(firstLight.get(h.planId)||'9999-12-31'))firstLight.set(h.planId,h.date);
 special('Второе дыхание','Вернись к обычному плану после разгрузки',sessions.some(h=>!h.light&&firstLight.has(h.planId)&&h.date>firstLight.get(h.planId))?1:0);
 special('Почерк','Создай и используй три своих упражнения', [...customIds].filter(id=>varieties.has(id)).length,3);
 special('Точка отсчёта','Замеры одного упражнения в 5 разных датах',allEx().reduce((max,x)=>Math.max(max,new Set(s.records.filter(r=>r.ex===x.id).map(r=>r.date)).size),0),5);
 special('Круглая минута','Удерживай планку ровно 60 секунд',count(h=>h.entries.some(e=>e.done&&e.ex==='plank'&&e.value===60)),1,true);
 special('Ровный темп','Три одинаковых подхода одного упражнения в пяти тренировках',count(h=>{
   const seen=new Map();
   return h.entries.some(e=>{
     if(!e.done)return false;
     const key=JSON.stringify([e.ex,e.value]);
     seen.set(key,(seen.get(key)||0)+1);
     return seen.get(key)>=3;
   })
 }),5);
}
const palettes=[
 [1,'Лайм'],[2,'Лагуна','#54e5dc','#006c68'],[6,'Персик','#ffb582','#9a4116'],
 [10,'Сирень','#c6adff','#6741ab'],[15,'Лёд','#90cdff','#1865a1'],
 [20,'Сакура','#ffafcd','#a3205a'],[30,'Золото','#ffdb71','#815700']
];
const perks=[[3,'Отслеживание награды'],[4,'Любимый план'],[5,'Титул из коллекции'],
 ...palettes.slice(1).map(([n,t])=>[n,'Цвет «'+t+'»'])].sort((a,b)=>a[0]-b[0]);
let level=1,collection=null,rarityFilter='';
function setupLevel(){
 if(!collection||collection.history!==s.history||collection.records!==s.records||collection.count!==s.history.length+s.records.length||collection.lastSession!==s.history.at(-1)||collection.lastRecord!==s.records.at(-1)||collection.plans!==s.plans||collection.planCount!==s.plans.length){
   collection=awards();
   Object.assign(collection,{lastSession:s.history.at(-1),lastRecord:s.records.at(-1),history:s.history,records:s.records,plans:s.plans,count:s.history.length+s.records.length,planCount:s.plans.length});
 }
 level=1+Math.floor(xp()/500);
 const palette=palettes.find(([n])=>n===s.profile.color&&n<=level);
 const root=document.documentElement;
 root.dataset.tint=palette?.[0]||1;
 const light=s.profile.theme==='light';
 if(palette&&palette[2]){
   root.style.setProperty('--accent',palette[light?3:2]);
   root.style.setProperty('--accentInk',light?'#fff':'#101613');
 }else{
   root.style.removeProperty('--accent');
   root.style.removeProperty('--accentInk');
 }
}
function unlockedTitle(){
 const title=collection.find(a=>a.unlocked&&a.title===s.profile.badge);
 return level>=5&&title?esc(title.icon+' '+title.title):'';
}
function milestone(){
 const next=perks.find(([n])=>level<n);
 return next?'Ур. '+next[0]+' · '+next[1]:'Все бонусы открыты';
}
function shortcuts(){
 const pin=collection.find(a=>a.title===s.profile.pin&&!a.secret);
 const plan=s.plans.find(p=>p.id===s.profile.favorite);
 return (level>=3&&pin?`<button class="card wide" data-tab="awards">🎯 ${esc(pin.title)} · ${pin.unlocked?'✓':pin.v+' / '+pin.t}${progress(pin.v,pin.t)}</button>`:'')+
 (level>=4&&plan?`<button class="wide ghost" data-start="${esc(plan.id)}">★ Начать · ${esc(plan.name)}</button>`:'');
}
function levelView(){
 const points=xp();
 return `<section class="card coach"><div class="eyebrow">Уровень ${level} · ${points} XP</div>
 <h2>${unlockedTitle()||'Мои бонусы'}</h2>${progress(points%500,500)}
 <small>${500-points%500} XP до уровня ${level+1}</small><p>${milestone()}</p>
 <details><summary>Настроить бонусы</summary>
 <div class="pace">${palettes.map(([n,name])=>`<button data-color="${n}" aria-pressed="${+document.documentElement.dataset.tint===n}" ${level<n?'disabled':''}>${name}${level<n?' · ур. '+n:''}</button>`).join('')}</div>
 <p class="muted">Ур. 3 · Закрепи цель на главном экране кнопкой под наградой.</p>
 ${level>=4?`<label>Быстрый запуск<select id="favorite"><option value="">Без ярлыка</option>${s.plans.map(p=>`<option value="${esc(p.id)}" ${s.profile.favorite===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>`:'<p>Ур. 4 · Быстрый запуск плана</p>'}
 <p class="muted">Ур. 5 · Выбери открытую награду как титул.</p>
 <small>Тренировка +100 XP · подход +3 · замер +15 · награда +20</small></details></section>`
}
function awardCard(x){
 const hidden=x.secret&&!x.unlocked;
 const action=x.unlocked?'badge':'pin';
 const chosen=s.profile[action]===x.title;
 const button=!hidden&&level>=(x.unlocked?5:3)?
 `<button data-perk="${action}" data-title="${esc(x.title)}">${chosen?'Убрать':x.unlocked?'Выбрать титул':'На главный экран'}</button>`:'';
 return `<div class="award ${x.unlocked?'':'locked'}" data-rarity="${esc(x.rarity)}"><div class="medal">${hidden?'❔':x.icon}</div>
 <div><b>${hidden?'Секретное достижение':esc(x.title)}</b><div class="muted">${hidden?'Условие скрыто':esc(x.desc)}</div>
 ${hidden?'':progress(x.v,x.t)}<small>${hidden?'???':x.v+' / '+x.t} · ${esc(x.rarity)}</small>${button}</div><span>${x.unlocked?'✓':'🔒'}</span></div>`
}
function awardsView(){
 const groups=['all','near','unlocked','locked',...new Set(collection.map(a=>a.group))];
 const matches=collection.filter(a=>(!rarityFilter||rarityFilter===a.rarity)&&(
   awardFilter==='all'||awardFilter===a.group||awardFilter==='near'&&!a.secret&&!a.unlocked&&a.v>0||
   awardFilter==='unlocked'&&a.unlocked||awardFilter==='locked'&&!a.unlocked));
 matches.sort((a,b)=>Number(b.unlocked)-Number(a.unlocked)||(b.secret?0:b.v/b.t)-(a.secret?0:a.v/a.t));
 const u=collection.filter(a=>a.unlocked).length;
 return intro('Коллекция','Награды',u+' из '+collection.length+' открыто')+levelView()+
 `<div class="tabs">${groups.map(g=>`<button data-filter="${g}" class="${awardFilter===g?'active':''}">${({all:'Все',near:'Близко к цели',unlocked:'Открыты',locked:'Закрыты'})[g]||g}</button>`).join('')}</div>
 <select id="rarity" aria-label="Редкость"><option value="">Любая редкость</option>${[...rarityNames,'Секретное'].map(r=>`<option ${r===rarityFilter?'selected':''}>${r}</option>`).join('')}</select>
 <section class="card"><small>Найдено · ${matches.length}</small>${matches.map(awardCard).join('')||'<p>Попробуй другой фильтр</p>'}</section>`
}
function profileView(){let p=s.profile,bmi=p.height&&p.weight?round(p.weight/(p.height/100)**2):null;return intro('Настройки','Твой профиль','Всё остаётся на твоём устройстве.')+`<section class="card"><h2>Мои данные</h2><form id="profileform"><label>Имя</label><input name="name" maxlength="80" value="${esc(p.name)}" placeholder="Как к тебе обращаться"><div class="formrow"><div><label>Рост, см</label><input type="number" name="height" min="50" max="250" value="${p.height??''}" placeholder="Рост"></div><div><label>Вес, кг</label><input type="number" name="weight" min="20" max="350" step="0.1" value="${p.weight??''}" placeholder="Вес"></div></div>${bmi?`<p class="hint">ИМТ: ${bmi} · справочный показатель для взрослых, не оценка формы.</p>`:''}<div class="formrow"><div><label>Цель, тренировок в неделю</label><input type="number" name="goal" required min="1" max="7" value="${p.goal}"></div><div><label>Отдых, секунд</label><input type="number" name="rest" required min="15" max="180" value="${p.rest}"></div></div><label>Тема</label><select name="theme">${[['dark','Тёмная'],['light','Светлая'],['oled','OLED']].map(([v,t])=>`<option value="${v}" ${v===p.theme?'selected':''}>${t}</option>`).join('')}</select><label><input type="checkbox" name="sound" ${soundOn()?'checked':''}> Звуки тренировок</label><button type="button" class="ghost wide" data-action="testsound">Проверить звук</button><button class="primary wide">Сохранить профиль</button></form></section><section class="card"><h2>Данные и офлайн</h2><div class="line row"><span>Хранилище</span><b>${storage==='indexeddb'?'IndexedDB':storage==='localStorage'?'localStorage':'Временное'}</b></div><div class="line row"><span>Офлайн-кеш</span><b>${offlineReady?'Готов':'Не подтверждён'}</b></div><div class="line row"><span>Последний экспорт</span><small>${s.backupAt?new Date(s.backupAt).toLocaleDateString('ru-RU'):'Не создан'}</small></div><button class="primary wide" data-action="export">Экспорт резервной копии</button><button class="ghost wide" data-action="import">Импорт резервной копии</button><input type="file" id="importfile" accept=".json,application/json" hidden><button class="ghost wide" data-action="persistent">Запросить постоянное хранение</button><p class="hint">Сохраняй JSON в «Файлы» / iCloud Drive. iOS может очистить локальные данные; удаление приложения или смена адреса сайта также могут лишить истории. Импорт заменяет текущие данные.</p></section><section class="card"><h2>О тренировках</h2><p class="muted" style="margin-top:8px">Цель — комфортная активность. Не тренируйся через боль. Начинай с небольших объёмов, отдыхай между силовыми днями. Не обязательно повышать показатели каждую неделю.</p><button class="ghost danger wide" data-action="reset">Сбросить все данные</button><p class="muted" style="margin-top:12px">Stay Fit 2.2.0 · без аккаунта, рекламы и внешних сервисов.</p></section>`}
function syncEdit(){let f=$('#planform');if(!f||!edit)return;let fd=new FormData(f);edit.name=String(fd.get('name'));edit.day=Number(fd.get('day'));edit.optional=fd.has('optional');f.querySelectorAll('[data-editfield]').forEach(el=>{let i=edit.items[Number(el.dataset.index)];if(i)i[el.dataset.editfield]=el.dataset.editfield==='ex'?el.value:Number(el.value)})}
function syncSession(){if(!s.active)return;document.querySelectorAll('[data-value]').forEach(el=>{if(el.value!==''&&Number.isFinite(+el.value))s.active.entries[+el.dataset.value].value=clamp(+el.value,0,999)});if($('#sessionnote'))s.active.note=$('#sessionnote').value;if($('#effort'))s.active.effort=+$('#effort').value}
function go(t){if(s.active&&tab==='today'){syncSession();persist()}edit=null;tab=t;render();window.scrollTo(0,0)}
app.addEventListener('click',unlockAudio,true);
app.addEventListener('click',async e=>{let b=e.target.closest('button');if(!b)return;const d=b.dataset;if(d.color||d.perk){
 if(d.color)s.profile.color=Number(d.color);
 else if(['pin','badge'].includes(d.perk))s.profile[d.perk]=s.profile[d.perk]===d.title?'':d.title;
 persist();render();return
}if(d.speed){s.profile.speed=d.speed;persist();render();return}if(d.tab){go(d.tab);return}if(d.start){let p=s.plans.find(x=>x.id===d.start);if(p)start(p);return}if(d.check!==undefined){completeSet(+d.check);return}if(d.adjust!==undefined){let c=s.active&&currentSet(s.active);if(c){syncSession();c.e.value=clamp(c.e.value+Number(d.adjust),0,999);persist();let input=$('[data-value]');if(input)input.value=c.e.value}return}if(sessionAction(d.action))return;if(d.edit){edit=JSON.parse(JSON.stringify(s.plans.find(p=>p.id===d.edit)));render();window.scrollTo(0,0);return}if(d.removeitem!==undefined){syncEdit();if(edit.items.length>1){edit.items.splice(+d.removeitem,1);render()}else toast('Нужно хотя бы одно упражнение');return}if(d.period!==undefined){period=+d.period;render();return}if(d.month){let x=dt(month+'-01');x.setMonth(x.getMonth()+Number(d.month));month=date(x).slice(0,7);render();return}if(d.filter){awardFilter=d.filter;render();return}if(d.delrecord){if(confirm('Удалить замер?')){s.records=s.records.filter(r=>r.id!==d.delrecord);persist();render()}return}if(d.delhistory){if(confirm('Удалить тренировку из истории?')){s.history=s.history.filter(h=>h.id!==d.delhistory);persist();render()}return}switch(d.action){case 'testsound':if(soundOn())cue('rest');else toast('Включи звуки и сохрани профиль');break;case 'quick':start({name:'Лайт · 5 минут',items:[{ex:'push',sets:1,target:8},{ex:'squat',sets:1,target:10},{ex:'plank',sets:1,target:20}]});break;case 'rest':syncSession();s.active.restUntil=Date.now()+s.profile.rest*1000;persist();updateTimer();break;case 'stoprest':syncSession();s.active.restUntil=0;persist();updateTimer();break;case 'finish':{syncSession();if(!s.active?.entries.some(e=>e.done))return;if(s.active.entries.some(e=>e.done&&e.value<=0)){toast('Проверь результаты отмеченных подходов');return}if(s.active.entries.some(e=>!e.done)&&!confirm('Не все подходы отмечены. Сохранить выполненную часть?'))return;const oldLevel=level,before=collection.filter(x=>x.unlocked).length,a=s.active;let {restUntil,restLength,...h}=a;h.duration=clamp(Math.round((Date.now()-a.started)/1000),0,1e6);s.history.push(h);s.active=null;await persist();render();let added=collection.filter(x=>x.unlocked).length-before;cue('finish');if(added>0)cue('award');toast(storage==='memory'?'Тренировка записана в памяти. Экспортируй копию.':level>oldLevel?`Уровень ${level}! ${perks.filter(([n])=>n>oldLevel&&n<=level).map(([,label])=>label).join(' · ')||'+'+added+' наград'}`:added?`Тренировка сохранена · Открыто наград: ${added}`:'Тренировка сохранена!');window.scrollTo(0,0);break}case 'cancel':if(confirm('Отменить эту тренировку? Несохранённые подходы будут удалены.')){s.active=null;persist();render()}break;case 'newplan':edit={id:null,name:'',day:1,optional:false,items:[{ex:'push',sets:2,target:10}]};render();window.scrollTo(0,0);break;case 'closeedit':edit=null;render();break;case 'additem':syncEdit();if(edit.items.length<20){edit.items.push({ex:'squat',sets:2,target:10});render()}else toast('Максимум 20 упражнений');break;case 'deleteplan':if(confirm('Удалить план? История тренировок сохранится.')){s.plans=s.plans.filter(p=>p.id!==edit.id);edit=null;persist();render()}break;case 'library':showLibrary=!showLibrary;render();break;case 'export':{s.backupAt=Date.now();await persist();let file=new Blob([JSON.stringify(s,null,2)],{type:'application/json'}),url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=`stay-fit-backup-${date()}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);render();toast('Сохрани файл в «Файлы» / iCloud Drive');break}case 'import':$('#importfile').click();break;case 'persistent':try{let ok=await navigator.storage?.persist?.();toast(ok?'Постоянное хранение разрешено':'Браузер не подтвердил постоянное хранение')}catch(e){toast('Недоступно в этом браузере')}break;case 'reset':if(confirm('Удалить профиль, тренировки, рекорды и планы?')&&confirm('Это необратимо без резервной копии. Продолжить?')){s=fresh();await persist();go('today');toast('Данные сброшены')}break;}});
app.addEventListener('input',e=>{let el=e.target;if(el.matches('[data-value]')&&s.active){if(el.value!==''&&Number.isFinite(+el.value)){s.active.entries[+el.dataset.value].value=clamp(+el.value,0,999);persist()}}else if(el.id==='sessionnote'&&s.active){s.active.note=el.value;persist()}});
app.addEventListener('change',async e=>{let el=e.target;if(el.id==='favorite'){s.profile.favorite=el.value;persist();return}
if(el.id==='rarity'){rarityFilter=el.value;render();return}
if(el.id==='tired'&&s.active){s.active.tired=el.checked;persist()}else if(el.id==='metric'){metric=el.value;render()}else if(el.id==='effort'&&s.active){s.active.effort=+el.value;persist()}else if(el.matches('[data-editfield="ex"]')&&edit){syncEdit();render()}else if(el.id==='importfile'&&el.files?.[0]){try{let file=el.files[0];if(file.size>20*1024*1024)throw Error('Файл слишком большой');let next=validate(JSON.parse(await file.text()));if(confirm(`Восстановить ${next.history.length} тренировок и ${next.records.length} замеров? Текущие данные будут заменены.`)){s=next;await persist();metric='push';edit=null;tab='profile';render();toast('Резервная копия восстановлена')}}catch(err){toast('Ошибка импорта: '+err.message)}finally{el.value=''}}});
app.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,fd=new FormData(f);if(f.id==='profileform'){s.profile={...s.profile,speed:speed(),name:String(fd.get('name')).trim(),height:fd.get('height')?+fd.get('height'):null,weight:fd.get('weight')?+fd.get('weight'):null,goal:+fd.get('goal'),rest:+fd.get('rest'),theme:fd.get('theme'),sound:fd.get('sound')==='on'};await persist();render();toast('Профиль сохранён')}else if(f.id==='recordform'){let val=+fd.get('value'),d=fd.get('date');if(!validDate(d)||d>date()||!isNum(val)||val<=0)return;const before=awards().filter(a=>a.unlocked).length;s.records.push({id:uid(),ex:metric,value:val,date:d,note:String(fd.get('note')),});if(metric==='weight'&&records('weight').at(-1)?.date===d)s.profile.weight=records('weight').at(-1).value;await persist();render();const add=awards().filter(a=>a.unlocked).length-before;if(add)cue('award');toast(add?`Замер сохранён · +${add} наград!`:'Замер сохранён')}else if(f.id==='planform'){syncEdit();if(!edit.name.trim()||!edit.items.length||edit.items.some(i=>!Number.isInteger(i.sets)||i.sets<1||i.sets>10||i.target<1||i.target>999)){toast('Проверь название и подходы');return}let p={...edit,name:edit.name.trim(),id:edit.id||uid()};if(edit.id)s.plans=s.plans.map(x=>x.id===p.id?p:x);else{if(s.plans.length>=30){toast('Максимум 30 планов');return}s.plans.push(p)}edit=null;await persist();render();toast('План сохранён')}else if(f.id==='customform'){if(s.custom.length>=100){toast('Максимум 100 упражнений');return}let name=String(fd.get('name')).trim();if(!name)return;s.custom.push({id:uid(),name,unit:fd.get('unit'),help:String(fd.get('help'))});await persist();render();toast('Упражнение добавлено')}});
setInterval(updateTimer,500);document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateTimer();syncWake()});window.addEventListener('online',()=>{const e=$('#offstatus');if(e&&!offlineReady)e.textContent='Локальный режим'});window.addEventListener('offline',()=>{const e=$('#offstatus');if(e)e.textContent=offlineReady?'Офлайн готов':'Без сети'});init();
