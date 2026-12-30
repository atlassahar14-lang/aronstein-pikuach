/* ===== הסוכן השבועי (מנהלים בלבד) =====
   A button at the top of every project opens a chat about that project: the manager writes freely, everything is kept and sorted ("בוצע" / "פתוח" / "לזכור"), short questions
   when something is unclear, search by asking ("מה פתוח?"), and every Thursday a weekly summary:
   what was done, what stays open for next week (open rows carry over), and what changed in the project itself.
   Changes (payments, stages, documents...) are read live from the admin activity log; a change that matches an open row offers to close it. A summary week runs Friday to Thursday.
   - Admin only: button, window and data. Data sits in its own app_data row (id 'site_diary'), which RLS opens to admins only;
     clients get their data through get_my_app_data, which reads only id 'main'. Never store diary rows on a project: clients read those.
   - Every Thursday at 14:30 a window lists the summary of each project; an approved one becomes a PDF, shown in the project's
     documents under "סיכום שבועי" to managers only: the file is in the private admin-only bucket, its record in this row (column specialties).
   - Sorting is by fixed word rules, no AI. The text is kept as written. When the rules are not sure, they ask.
   - No client data in this file: the repo is public. */
(function(){
var ROW='site_diary',D={items:[],notes:[],reports:[],ver:null,ready:false,err:'',log:[]},tab='chat',week='',pid='',busy=false,draft='';
function A(){return window.__app||{};}
function ok(){return !!(A().isAdmin&&A().isAdmin());}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function toast(t,k){if(A().showToast)A().showToast(t,k);}
function uid(){return 'sd'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);}

// ---------- days: local YYYY-MM-DD, the week starts on Sunday ----------
function iso(d){return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);}
function at(s){var a=s.split('-');return new Date(+a[0],a[1]-1,+a[2]);}
function plus(s,n){var d=at(s);d.setDate(d.getDate()+n);return iso(d);}
function today(){return iso(new Date());}
function sunday(s){return plus(s,-at(s).getDay());}
function dm(s){return s.slice(8)+'.'+s.slice(5,7);}
// a summary covers Friday to Thursday, so work written after Thursday's summary enters the next one
function cur(){return at(today()).getDay()>=5?plus(sunday(today()),7):sunday(today());}
function wFrom(){return plus(week,-2);}
function wTo(){return plus(week,4);}
function range(){return dm(week)+' עד '+dm(plus(week,4))+'.'+plus(week,4).slice(0,4);}

// ---------- projects ----------
function project(){return ((A().getData&&A().getData().projects)||[]).find(function(p){return p.id===pid;})||{};}
function pname(){var p=project();return p.name||p.clientName||'';}
function mine(l){return l.filter(function(i){return i.project===pid;});}
var DULL=' משפחת משפחה פרויקט בית בניית בנייה בניה שיפוץ תוספת הרחבה וילה דירה יחידת דיור ממד קיבוץ מושב רחוב של עם את על קומה חדש פרטי צמוד קרקע אומדן ';
function words(s){return clean(s).split(' ').filter(function(w){return w.length>1&&DULL.indexOf(' '+w+' ')<0&&!/^\d+$/.test(w);});}
function clean(s){return String(s||'').replace(/["'״׳]/g,'').replace(/[^א-תA-Za-z0-9]+/g,' ').trim();}
function hits(w,list){w=clean(w);if(!w)return false;return list.indexOf(w)>=0||[1,2].some(function(n){return /^[בלושהמכ]+$/.test(w.slice(0,n))&&w.length-n>1&&list.indexOf(w.slice(n))>=0;});}

// ---------- word rules ----------
var B='(^|[\\s,(])ו?',E='(?=$|[\\s,.)!?:])';
var OPEN=new RegExp(B+'(צריך|צריכה|צריכים|צריכות|חייב|חייבים|מחר|מחרתיים|חסר|חסרה|חסרים|ממתין|ממתינה|ממתינים|מחכה|מחכים|עדיין|טרם|נשאר|נשארה|נשארו|פתוח|פתוחה|להמשך|בהמשך|יש ל[א-ת]+|לא [א-ת]+|(ב)?שבוע הבא|ביום (ראשון|שני|שלישי|רביעי|חמישי|שישי) הבא|לזכור|תזכורת|אי אפשר)'+E);
var DONE=new RegExp(B+'(סיים|סיימה|הסתיים|הסתיימה|הסתיימו|הושלם|הושלמה|הושלמו|בוצע|בוצעה|בוצעו|נגמר|נגמרה|נעשה|נעשתה|נבדק|נבדקה|הותקן|הותקנה|הותקנו|תוקן|תוקנה|תקין|תקינה|נסגר|נסגרה|הגיע|הגיעה|הגיעו|אושר|אושרה|סופק|סופקה|הוזמן|הוזמנה|מוכן|מוכנה|גמור)'+E);
var NOT_INF=/^(לקוח|לקוחה|לפני|לאחר|לאחרונה|לגבי|לפי|ליד|למעלה|למטה|לבן|לבנה|לוח|לוחות|לכן|למרות|לעומת|לדוגמה|לכל)$/;
var NOT_PAST=/^(אנחנו|שלנו|אותנו|איתנו|אצלנו|עכשיו|עליו|אליו|אצלו|אותו|כמו|אפילו|כאילו|בינתיים|פנינו)$/;
function status(t){
  if(OPEN.test(t))return 'open';
  var ws=clean(t).split(' ');
  if(ws.slice(0,2).some(function(w,i){w=w.replace(/^ו(?=ל)/,'');return /^ל[א-ת]{3,}$/.test(w)&&!NOT_INF.test(w)&&(i===0||/^(גם|אז|רק)$/.test(clean(ws[0])));}))return 'open';
  if(DONE.test(t))return 'done';
  if(ws.some(function(w){return w.length>=4&&/(נו|ו)$/.test(w)&&!NOT_PAST.test(w);}))return 'done';
  return '';
}
function split(text,pw){
  var out=[];
  String(text).replace(/\r/g,'').split(/\n|;|•|\.(?=\s|$)|[!?](?=\s|$)/).forEach(function(line){
    var cur='';
    line.split(/(,\s*|\s+(?=ו?(?:גם\s+)?צריך(?:\s|$)))/).forEach(function(part){
      if(part===undefined)return;
      if(/^[,\s]*$/.test(part)){cur+=part;return;}
      var first=part.trim().split(/\s+/)[0]||'';
      var cut=cur.trim()&&clean(part).split(' ').length>1&&/[,\s]$/.test(cur)&&(status(part)||/^ו?(אצל|ואצל)$/.test(first)||hits(first,pw));
      if(cut&&status(cur)!==''){out.push(cur);cur=part;}else if(cut&&!status(cur)&&clean(cur).split(' ').length>1){out.push(cur);cur=part;}else cur+=part;
    });
    out.push(cur);
  });
  return out.map(function(s){return s.replace(/^[\s,\-–*·]+|[\s,]+$/g,'');}).filter(function(s){return clean(s);});
}
// takes "אצל כהן ..." or "כהן: ..." off the start: the chat is already about that project
function strip(t,pw){
  var m=t.match(/^ו?אצל\s+/),rest=m?t.slice(m[0].length):t,ws=rest.split(/\s+/),n=0;
  while(n<ws.length&&(hits(ws[n],pw)||(ws[n+1]&&/^(משפחת|משפ)$/.test(clean(ws[n]))&&hits(ws[n+1],pw))))n++;
  if(!n)return t;
  if(!m&&n<ws.length&&!/[:\-–]$/.test(ws[n-1])&&!/^[:\-–]+$/.test(ws[n]))return t;
  return ws.slice(n).join(' ').replace(/^[\s:,\-–]+/,'');
}
var WEAK=' של את עם על לא גם כבר היום מחר צריך אצל כל יש זה בוצע בוצעה הושלם סיימו עשו עשינו סיימנו תקין יצא להזמין לבדוק לתקן לעשות להמשיך לסיים לסגור ';
function keys(t){return clean(t).split(' ').filter(function(w){return w.length>2&&WEAK.indexOf(' '+w+' ')<0;}).map(function(w){return w.replace(/^[והבל](?=[א-ת]{3,})/,'');});}
function similar(t,items){
  var k=keys(t),best=null,top=0;
  items.forEach(function(i){if(i.status!=='open'||i.project!==pid||(i.ask||[]).length)return;var o=keys(i.text),n=o.filter(function(w){return k.indexOf(w)>=0;}).length;if(n>=2||(n===1&&o.length<=2))if(n>top){top=n;best=i;}});
  return best;
}
var ASKING=/^\s*(מה|מתי|האם|כמה|איפה|מי|איזה|אילו|תזכיר|תזכירי|תראה|תראי)(?=\s)/;
function isQuestion(t){return t.indexOf('\n')<0&&(/\?\s*$/.test(t)||ASKING.test(t));}
function search(t,items){
  var want=/פתוח|נשאר|צריך|חסר|להמשיך/.test(t)?'open':/בוצע|עשינו|נעשה|עשו|סיימ|גמר/.test(t)?'done':'',skip=words(pname());
  var k=keys(t.replace(ASKING,'')).filter(function(w){return !/^(פתוח|פתוחים|נשאר|חסר|קורה|נעשה|מצב|אמרתי|כתבתי|רשמתי|שבוע|ישן|נושאים|דברים|הכל|הכול|עוד|פרויקט)$/.test(w)&&!hits(w,skip);});
  var l=mine(items).filter(function(i){return !want||i.status===want;});
  if(k.length)l=l.filter(function(i){var o=keys(i.text);return k.some(function(w){return o.some(function(x){return x===w||(w.length>3&&x.indexOf(w)>=0);});});});
  return l.sort(function(a,b){return b.at-a.at;}).slice(0,40).map(function(i){return i.id;});
}
function findChanges(t){
  if(/שינו|השתנה|עודכן|התעדכן|חדש/.test(t))return chLines(changes(plus(today(),-7),today())).slice(-20);
  if(/פתוח|נשאר|צריך|חסר/.test(t))return [];
  var skip=words(pname()),k=keys(t.replace(ASKING,'')).filter(function(w){return !hits(w,skip);});if(!k.length)return [];
  return changes(plus(today(),-180),today()).filter(function(c){var o=keys(chText(c));return k.some(function(w){return o.some(function(x){return x===w||(w.length>3&&x.indexOf(w)>=0);});});}).slice(-15).map(function(c){return chText(c)+' ('+dm(c.day)+')';});
}
function parse(text,day,items){
  var pw=words(pname()+' '+(project().clientName||'')),res=[],now=Date.now();
  split(text,pw).forEach(function(seg,n){
    var t=strip(seg,pw).replace(/^ו(?=צריך|אצל|גם)/,'').replace(/^היום\s+(?=.*[א-ת])/,'').replace(/^(?:אבל\s+)?לא\s+(?:הכנסת|רשמת|כתבת|ציינת|עדכנת|הוספת)\s+ש(?=[א-ת]{2})/,'');
    if(!clean(t))return;
    var told=toldContractors(t)&&suppliers().length;
    if(told)t='הכנסנו קבלנים לפרויקט: '+suppliers().map(function(x){return x.name;}).join(', ');
    var s=told?'done':status(t),it={id:uid()+n,project:pid,text:t,status:s||'open',day:day,doneDay:s==='done'?day:'',at:now+n,ask:[]};
    if(!s)it.ask.push('stat');
    if(told)it.sup=1;
    else if(s==='done'){var m=similar(t,items);if(m)it.ask.push('same:'+m.id);}
    res.push(it);
  });
  return res;
}

// ---------- the project's own contractors list (button "ספקים"): read live, whenever it was filled ----------
var CONTR=/(^|[\s,])[ושהבל]{0,2}(קבלנים|קלבנים|ספקים|קבלני)(?=$|[\s,.!?:])/;
function suppliers(){return (project().suppliers||[]).filter(function(s){return s&&s.name;});}
// "we entered contractors into the project": about the list, not a contractor who came to the site and not something still to do
function toldContractors(t){return CONTR.test(t)&&/(^|\s)[וש]?(הכנסנו|הכנסתי|הוספנו|הוספתי|רשמנו|רשמתי|הוכנסו|נוספו)(?=\s|$)/.test(t)&&!/צריך|צריכים|מחר|לאתר|לשטח|לעבודה/.test(t);}
function supLines(){
  var l=suppliers();if(!l.length)return ['עדיין לא רשומים קבלנים בפרויקט'];
  return [l.length===1?'בפרויקט רשום קבלן אחד':'בפרויקט רשומים '+l.length+' קבלנים'].concat(l.map(function(s){var m=String(s.id||'').match(/^sup(\d{13})/);return s.name+(s.field?', '+s.field:'')+(m?' (נרשם ב־'+dm(iso(new Date(+m[1])))+')':'');}));
}

// ---------- what changed in the project: the admin activity log, never copied ----------
var QUIET=/^(שיקוף|שמירת דוח|מחיקת דוח|מיגרציית|שינוי סיסמה|איפוס|שכפול|יצירת לקוח|מחיקת לקוח)/;
function logTime(s){var m=String(s||'').match(/(\d{1,2})\.(\d{1,2})\.(\d{4})\D+(\d{1,2}):(\d{2})/);return m?new Date(+m[3],m[2]-1,+m[1],+m[4],+m[5]).getTime():0;}
function esre(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function changes(from,to){
  var name=project().name||'';if(!name)return [];
  var own=new RegExp('(^|→ )פרויקט: '+esre(name)+'(?= · | \\(|$)'),seen={},out=[];
  ((A().getData().activityLog)||[]).concat(D.log).forEach(function(e){
    if(!e||seen[e.id]||QUIET.test(e.action||''))return;seen[e.id]=1;
    if(e.projectId?e.projectId!==pid:!own.test(e.details||''))return;
    var ms=String(e.id||'').match(/^log(\d{13})/),t=ms?+ms[1]:logTime(e.date),d=t?iso(new Date(t)):'';if(!d||d<from||d>to)return;
    out.push({id:e.id,at:t,day:d,act:e.action,rest:String(e.details||'').replace(own,'').replace(/^תקציב: .*$/,function(x){return x.trim();}).replace(/^[\s·]+/,'').trim()});
  });
  return tidy(out.reverse().sort(function(a,b){return a.at-b.at;}));
}
// the net result: an edit replaces the earlier line about the same thing, add + delete cancel out, repeats show once
function tidy(l){
  var out=[];
  l.forEach(function(c){
    var kind=(c.act.match(/תשלום|הוצאה|שלב|מסמך|ספק|עדכון$/)||[''])[0],key=kind==='שלב'?((c.rest.match(/"(.*?)"/)||[])[1]||c.rest):c.rest.split(' · ')[0].replace(/ \([^)]*\)$/,'');
    c.key=kind+'|'+key;
    var i=-1;out.forEach(function(o,k){if(kind&&o.key===c.key)i=k;else if(o.act===c.act&&o.rest===c.rest)i=k;});
    if(i>=0){
      var o=out[i];
      if(/^מחיק/.test(c.act)&&/^הוספת/.test(o.act)){out.splice(i,1);return;}
      if(/^עריכת/.test(c.act)&&/^הוספת/.test(o.act)){if(kind!=='שלב')o.rest=c.rest;return;}
      if(c.act==='עריכת שלב'&&o.act==='שינוי סטטוס שלב')return;
      out.splice(i,1);
    }
    out.push(c);
  });
  return out;
}
function chText(c){return c.act+(c.rest?': '+c.rest:'');}
// many small edits of one sort become one line; money is always listed in full
function chLines(l){
  var n={},o=[];l.forEach(function(c){n[c.act]=(n[c.act]||0)+1;});
  l.forEach(function(c){if(n[c.act]>5&&!/תשלום|הוצא|תקציב/.test(c.act)){if(!n['*'+c.act]){n['*'+c.act]=1;o.push(c.act+': '+n[c.act]+' פעמים');}}else o.push(chText(c));});
  return o;
}
// a payment, a finished stage, a fixed defect or a new document may close an open row
function closes(c){
  if(!/^(הוספת תשלום|הוספת הוצאה|אישור הוצאת|ליקוי סומן כתוקן|העלאת מסמך|העלאת מסמכים|הוספת מסמך|הוספת ספק|בחירות גמרים)/.test(c.act)&&!(c.act==='שינוי סטטוס שלב'&&/→ (הושלם|הסתיים|בוצע)/.test(c.rest)))return null;
  return similar(c.rest,D.items.filter(function(i){return i.at<c.at+60000&&(i.no||[]).indexOf(c.id)<0;}));
}
function money(v){return '₪'+Math.round(v).toLocaleString('he-IL');}
function payLines(){
  var l=(project().payments||[]).filter(function(p){return !A().paymentApproved||A().paymentApproved(p);}),s=l.reduce(function(a,p){return a+(Number(p.amount)||0);},0);
  return ['סך הכול שולם: '+money(s)+(l.length===1?' (תשלום אחד)':' ('+l.length+' תשלומים)')].concat(l.slice(-12).reverse().map(function(p){return (p.desc||'תשלום')+', '+money(Number(p.amount)||0)+(p.date?' ('+p.date+')':'');}));
}

// ---------- store: one row, saved only over the version that was read ----------
async function load(){
  var r=await A().supabase.from('app_data').select('projects,activity_log,specialties,updated_at').eq('id',ROW).maybeSingle();
  if(r.error)throw r.error;
  D.items=(r.data&&Array.isArray(r.data.projects))?r.data.projects:[];
  D.notes=(r.data&&Array.isArray(r.data.activity_log))?r.data.activity_log:[];
  D.reports=(r.data&&Array.isArray(r.data.specialties))?r.data.specialties.filter(function(x){return x&&x.week;}):[];
  D.ver=r.data?r.data.updated_at:null;D.ready=true;D.err='';
}
async function change(fn){
  if(busy)return false;
  busy=true;
  try{
    for(var n=0;n<4;n++){
      await load();
      var c={items:JSON.parse(JSON.stringify(D.items)),notes:JSON.parse(JSON.stringify(D.notes)),reports:JSON.parse(JSON.stringify(D.reports))};
      fn(c);
      var row={projects:c.items,activity_log:c.notes,specialties:c.reports,updated_at:new Date().toISOString()},q;
      if(D.ver===null)q=await A().supabase.from('app_data').insert(Object.assign({id:ROW},row)).select('updated_at');
      else q=await A().supabase.from('app_data').update(row).eq('id',ROW).eq('updated_at',D.ver).select('updated_at');
      if(q.error&&q.error.code!=='23505')throw q.error;
      if(!q.error&&q.data&&q.data.length){D.items=c.items;D.notes=c.notes;D.reports=c.reports;D.ver=q.data[0].updated_at;return true;}
    }
    throw new Error('conflict');
  }catch(e){console.error('site diary save',e);toast('לא נשמר. כדאי לבדוק חיבור ולנסות שוב','error');return false;}
  finally{busy=false;}
}
function patch(id,fn){return change(function(c){var i=c.items.find(function(x){return x.id===id;});if(i)fn(i,c);}).then(function(r){draw();return r;});}

// ---------- screen ----------
var CSS='<style id="sd-css">.sd-ov{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px}.sd{background:var(--bg);border-radius:18px;width:100%;max-width:760px;height:min(860px,calc(100dvh - 32px));display:flex;flex-direction:column;overflow:hidden}.sd-h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 18px 0}.sd-h b{font-size:18px;color:var(--navy)}.sd-h button{width:44px;height:44px;border:0;background:none;font-size:26px;cursor:pointer;color:var(--text-muted)}#sd-root{flex:1;min-height:0;display:flex;flex-direction:column;padding:8px 16px 16px}.sd-week{flex:1;overflow-y:auto}.sd-tabs{display:flex;gap:8px;margin-bottom:14px}.sd-tabs .btn{width:auto;flex:1;justify-content:center;min-height:44px}'+
'.sd-card{background:#fff;border:1px solid var(--border);border-radius:14px;padding:16px;margin-bottom:14px}'+
'.sd-chat{display:flex;flex-direction:column;flex:1;min-height:0;margin:0!important;padding:0!important;overflow:hidden}.sd-log{flex:1;overflow-y:auto;padding:16px}.sd-me{background:#152449;color:#fff;border-radius:16px 4px 16px 16px;padding:10px 14px;width:fit-content;max-width:86%;white-space:pre-wrap;overflow-wrap:anywhere;margin-top:16px}.sd-ag{background:#f0f4f8;border-radius:4px 16px 16px 16px;padding:12px 14px;width:fit-content;max-width:94%;margin:8px auto 0 0;overflow-wrap:anywhere}.sd-ag p{margin:0 0 6px}.sd-ag p:last-child{margin:0}.sd-ln{padding:2px 0}.sd-tag{display:inline-block;font-size:13px;font-weight:700;border-radius:6px;padding:0 7px;margin-inline-end:6px;background:#dde3ea}.sd-tag.done{background:#d9f0e0;color:#12602f}.sd-tag.open{background:#fbeccb;color:#6f4b00}.sd-sum{background:#fff7e6;border:1px solid #f0d49a}.sd-in{display:flex;gap:8px;align-items:flex-end;padding:12px;border-top:1px solid var(--border)}.sd-in .btn{width:auto;min-height:48px}'+
'.sd textarea{flex:1;min-width:0;min-height:48px;height:48px;max-height:170px;font:inherit;font-size:16px;line-height:1.6;border:1.5px solid var(--border);border-radius:10px;padding:10px 12px;resize:none;box-sizing:border-box}'+
'.sd-send{display:flex;gap:10px;align-items:center;margin-top:10px;flex-wrap:wrap}.sd-send .btn{width:auto;min-height:44px}.sd select{font:inherit;font-size:16px;min-height:44px;border:1.5px solid var(--border);border-radius:10px;padding:0 10px;background:#fff;max-width:100%}'+
'.sd-ask{background:#fff7e6;border-color:#f0d49a}.sd-q{background:#fff7e6;border:1px solid #f0d49a;border-radius:10px;padding:10px 12px;margin-top:8px}.sd-q p{margin:0 0 8px}.sd-q b{color:var(--navy)}.sd-btns{display:flex;gap:8px;flex-wrap:wrap}.sd-btns .btn{width:auto;min-height:44px}'+
'.sd-row{display:flex;gap:8px;align-items:flex-start;border-bottom:1px solid #e6eaf0}'+
'.sd-ck{flex:none;width:36px;min-height:44px;border:0;background:none;cursor:pointer;display:grid;place-items:center;padding:0}.sd-ck i{width:22px;height:22px;border:2px solid #8a95a8;border-radius:50%;display:grid;place-items:center;color:#fff;font:700 13px/1 Arial}.sd-ck.on i{background:#15803d;border-color:#15803d}'+
'.sd-tx{flex:1;min-width:0;padding:10px 4px;overflow-wrap:anywhere;border-radius:6px;line-height:1.55}.sd-tx:focus{outline:2px solid var(--accent);background:#fffaf0}.sd-tx small,.sd-row small{color:var(--text-muted);font-size:13px}'+
'.sd-x{flex:none;width:36px;min-height:44px;border:0;background:none;cursor:pointer;color:#7b8498;font-size:20px;padding:0}.sd-none{color:var(--text-muted);margin:8px 0}'+
'.sd-tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px}.sd-tools .btn{width:auto;min-height:44px}.sd-wk{display:flex;align-items:center;gap:8px;font-weight:700}'+
'.sd-paper{background:#fff;border:1px solid var(--border);border-radius:6px;padding:26px 28px}.sd-ph{display:flex;align-items:center;gap:14px;border-bottom:3px solid #e0a326;padding-bottom:12px}.sd-ph img{width:76px}.sd-ph b{font-size:19px;color:#152449}.sd-ph span{font-size:13px;color:#56657a}.sd-bd{margin-inline-start:auto;background:#152449;color:#fff!important;border-radius:8px;padding:8px 14px;font-weight:700;font-size:15px!important}'+
'.sd-meta{margin:12px 0 0}.sd-paper h2{font-size:18px;color:#152449;border-bottom:1.5px solid #152449;padding-bottom:6px;margin:22px 0 4px}.sd-paper h3{font-size:15.5px;color:#152449;margin:12px 0 0}'+
'.sd-foot{border-top:1px solid #d7dde7;margin-top:24px;padding-top:10px;text-align:center;font-size:13px;color:#56657a}'+
'@media(max-width:600px){.sd-ov{padding:0}.sd{height:100dvh;border-radius:0}#sd-root{padding:6px 8px 8px}.sd-paper{padding:16px 12px}.sd-ph{flex-wrap:wrap}.sd-bd{margin:0}.sd-tools .btn{flex:1;justify-content:center}.sd-wk{width:100%;justify-content:space-between}.sd-tools select{width:100%}}</style>';
function by(a,b){return a.at-b.at;}
function rowHtml(i){
  return '<div class="sd-row" data-id="'+esc(i.id)+'"><button type="button" class="sd-ck'+(i.status==='done'?' on':'')+'" data-sd="tick" aria-label="'+(i.status==='done'?'בוצע. להחזיר לפתוח':'פתוח. לסמן שבוצע')+'"><i>'+(i.status==='done'?'✓':'')+'</i></button>'+
    '<div class="sd-tx"><span class="sd-ed" contenteditable="true">'+esc(i.text)+'</span></div><button type="button" class="sd-x" data-sd="del" aria-label="מחיקת השורה">×</button></div>';
}
function asks(){return mine(D.items).filter(function(i){return (i.ask||[]).length;}).sort(by);}
function askHtml(i){
  var q=(i.ask||[])[0];if(!q)return '';
  var h='<div class="sd-q" data-id="'+esc(i.id)+'">';
  if(q==='stat')h+='<p><b>'+esc(i.text)+'</b>, מה המצב?</p><div class="sd-btns"><button type="button" class="btn btn-primary" data-sd="done">בוצע</button><button type="button" class="btn btn-outline" data-sd="open">עדיין פתוח</button><button type="button" class="btn btn-outline" data-sd="note">רק לזכור</button></div>';
  else{var o=D.items.find(function(x){return x.id===q.slice(5);});h+='<p>זה סוגר את הנושא הפתוח <b>'+esc(o?o.text:'')+'</b>?</p><div class="sd-btns"><button type="button" class="btn btn-primary" data-sd="same">כן, לסגור</button><button type="button" class="btn btn-outline" data-sd="other">לא, זה דבר אחר</button></div>';}
  return h+'</div>';
}
var TAG={done:'בוצע',open:'פתוח',note:'לזכור'};
function chHtml(l){
  var t=chLines(l),h='<div class="sd-ag"><p>עודכן בפרויקט:</p>'+t.slice(0,8).map(function(x){return '<div class="sd-ln"><span class="sd-tag">שינוי</span>'+esc(x)+'</div>';}).join('')+(t.length>8?'<p><small>ועוד '+(t.length-8)+' שינויים. הכול מופיע בסיכום השבועי.</small></p>':'');
  l.forEach(function(c){var m=closes(c);if(m)h+='<div class="sd-q" data-id="'+esc(m.id)+'" data-ch="'+esc(c.id)+'"><p><b>'+esc(chText(c))+'</b><br>זה סוגר את הנושא הפתוח <b>'+esc(m.text)+'</b>?</p><div class="sd-btns"><button type="button" class="btn btn-primary" data-sd="ch-yes">כן, לסגור</button><button type="button" class="btn btn-outline" data-sd="ch-no">לא</button></div></div>';});
  return h+'</div>';
}
function lineHtml(i,old){return '<div class="sd-ln"><span class="sd-tag '+i.status+'">'+TAG[i.status]+'</span>'+esc(i.text)+(old?' <small>('+dm(i.day)+')</small>':'')+'</div>';}
function msgHtml(n){
  var h='<div class="sd-me">'+esc(n.text)+'</div><div class="sd-ag">';
  if(n.q&&n.pays)return h+n.pays.map(function(x,k){return k?'<div class="sd-ln">'+esc(x)+'</div>':'<p><b>'+esc(x)+'</b></p>';}).join('')+'</div>';
  if(n.q){var l=(n.found||[]).map(function(id){return D.items.find(function(i){return i.id===id;});}).filter(Boolean);
    var ch=(n.ch||[]).map(function(x){return '<div class="sd-ln"><span class="sd-tag">שינוי</span>'+esc(x)+'</div>';}).join('');
    if(ch&&!l.length)return h+'<p>מצאתי בשינויים בפרויקט:</p>'+ch+'</div>';
    return h+(l.length?'<p>'+(l.length===1?'מצאתי דבר אחד:':'מצאתי '+l.length+' דברים:')+'</p>'+l.map(function(i){return lineHtml(i,true);}).join('')+ch:'<p>לא מצאתי על זה כלום במה שנכתב לי.</p>')+'</div>';}
  var m=D.items.filter(function(i){return i.note===n.id;}).sort(by),q=m.filter(function(i){return (i.ask||[]).length;});
  // a question that is still open shows its line only inside the question
  return h+(m.length?'<p>רשמתי.</p>'+m.map(function(i){return (i.ask||[]).indexOf('stat')>=0?'':lineHtml(i);}).join('')+(n.sup||[]).map(function(x,k){return k?'<div class="sd-ln">'+esc(x)+'</div>':'<p style="margin-top:8px"><b>'+esc(x)+'</b></p>';}).join('')+q.map(askHtml).join(''):'<p>שמור אצלי.</p>')+'</div>';
}
function sumHtml(){
  if(new Date().getDay()<4||Date.now()<dueAt(sunday(today())))return '';
  var keep=week;week=sunday(today());var x=lists(),r=range();x.ch=chLines(changes(wFrom(),wTo()));week=keep;
  if(!x.done.length&&!x.open.length&&!x.ch.length)return '';
  return '<div class="sd-ag sd-sum"><p><b>סיכום השבוע מוכן ('+r+')</b></p><p>'+(x.done.length===1?'דבר אחד בוצע':x.done.length+' דברים בוצעו')+', '+(x.open.length===1?'דבר אחד פתוח':x.open.length+' פתוחים')+' לשבוע הבא'+(x.ch.length?', '+(x.ch.length===1?'שינוי אחד':x.ch.length+' שינויים')+' בפרויקט':'')+'.</p><div class="sd-btns"><button type="button" class="btn btn-primary" data-sd="tab-now">לפתוח את הסיכום</button></div></div>';
}
// messages and project changes in the order they happened; neighbouring changes share one bubble
function timeline(notes){
  var ev=notes.map(function(n){return {at:n.at,n:n};}).concat(changes(plus(today(),-14),today()).map(function(c){return {at:c.at,c:c};})).sort(function(a,b){return a.at-b.at;}).slice(-80),h='',run=[];
  function flush(){if(run.length)h+=chHtml(run);run=[];}
  ev.forEach(function(e){if(e.c)run.push(e.c);else{flush();h+=msgHtml(e.n);}});flush();return h;
}
function chatHtml(){
  var notes=mine(D.notes);
  return '<div class="sd-card sd-chat"><div class="sd-log" id="sd-log">'+(notes.length?'':'<div class="sd-ag"><p><b>אפשר לכתוב לי הכול, בכל זמן.</b></p><p>מה נעשה, מה צריך להמשיך, מה חשוב לזכור. אפשר כמה דברים ביחד.</p><p>אני זוכר הכול, עוקב אחרי תשלומים ושינויים בפרויקט, ובכל יום חמישי מחכה כאן סיכום של השבוע. אפשר גם לשאול אותי, למשל "מה פתוח?".</p></div>')+
    timeline(notes)+sumHtml()+'</div><div class="sd-in"><textarea id="sd-box" aria-label="הודעה לסוכן" placeholder="לכתוב לסוכן...">'+esc(draft)+'</textarea><button type="button" class="btn btn-primary" data-sd="send">שליחה</button></div></div>';
}
function lists(){
  var a=wFrom(),b=wTo(),all=mine(D.items);
  return {done:all.filter(function(i){return i.status==='done'&&i.doneDay>=a&&i.doneDay<=b;}).sort(by),
    open:all.filter(function(i){return i.day<=b&&(i.status==='open'||(i.status==='done'&&i.doneDay>b));}).sort(by)};
}
function paper(live){
  var x=lists(),ch=chLines(changes(wFrom(),wTo())),sec=function(t,l,none){return '<h2>'+t+'</h2>'+(l.length?l.map(function(i){
    if(live)return rowHtml(t==='מה עשינו השבוע'?i:Object.assign({},i,{status:'open'}));
    return '<div class="sd-row"><span class="sd-ck'+(l===x.done?' on':'')+'"><i>'+(l===x.done?'✓':'')+'</i></span><div class="sd-tx">'+esc(i.text)+'</div></div>';}).join(''):'<p class="sd-none">'+none+'</p>');};
  return '<div class="sd-paper" dir="rtl"'+(live?'':' style="width:794px;border:0;box-sizing:border-box;font-family:inherit"')+'><div class="sd-ph"><img src="logo.png" alt="ארונשטיין"><div><b>ארונשטיין</b><br><span>ניהול ופיקוח בנייה</span></div><span class="sd-bd">סיכום שבועי</span></div>'+
    '<p class="sd-meta">שבוע <b>'+range()+'</b> &nbsp; פרויקט <b>'+esc(pname())+'</b></p>'+
    sec('מה עשינו השבוע',x.done,'לא נרשם משהו שבוצע בשבוע הזה.')+sec('מה פתוח לשבוע הבא',x.open,'אין נושאים פתוחים.')+
    (ch.length?'<h2>מה השתנה בפרויקט</h2>'+ch.map(function(t){return '<div class="sd-row"><div class="sd-tx">'+esc(t)+'</div></div>';}).join(''):'')+
    '<div class="sd-foot">ארונשטיין, ניהול ופיקוח בנייה · 052-5999897 · 052-6471756</div></div>';
}
function weekHtml(){
  var n=asks().length;
  return '<div class="sd-week">'+(n?'<div class="sd-card sd-ask sd-send" style="margin-top:0;justify-content:space-between"><b>'+(n===1?'יש שאלה אחת שמחכה לתשובה':'יש '+n+' שאלות שמחכות לתשובה')+'</b><button type="button" class="btn btn-primary" data-sd="tab-chat">להשלים</button></div>':'')+
    '<div class="sd-tools"><div class="sd-wk"><button type="button" class="btn btn-outline" data-sd="prev" aria-label="שבוע קודם">›</button><span>'+range()+'</span><button type="button" class="btn btn-outline" data-sd="next" aria-label="שבוע הבא"'+(week>=cur()?' disabled':'')+'>‹</button></div>'+
    '<button type="button" class="btn btn-primary" data-sd="pdf">הורדת PDF</button><button type="button" class="btn btn-outline" data-sd="copy">העתקת טקסט</button></div>'+approveHtml()+paper(true)+'</div>';
}
// ---------- Thursday 14:30: approve each project's summary, the PDF goes to its documents ----------
var FIRST='2026-12-27',BUCKET='subcontractor-docs',back=false,making='';
function dueAt(w){var d=at(plus(w,4));d.setHours(14,30,0,0);return d.getTime();}
function dueWeek(){var w=sunday(today());return Date.now()>=dueAt(w)?w:plus(w,-7);}
function report(p,w){return D.reports.find(function(x){return x.project===p&&x.week===w;});}
// a summary approved before Thursday 14:30 comes up again, since the week was not over
function settled(p,w){var x=report(p,w);return !!x&&x.at>=dueAt(w);}
function within(p,w,fn){var a=pid,b=week;pid=p;week=w;try{return fn();}finally{pid=a;week=b;}}
function weekOf(p,w){return within(p,w,function(){var x=lists();return {done:x.done.length,open:x.open.length,ch:chLines(changes(wFrom(),wTo())).length,asks:asks().length,range:range()};});}
function waiting(){
  var w=dueWeek();if(w<FIRST||!D.ready)return [];
  return ((A().getData().projects)||[]).filter(function(p){var x=weekOf(p.id,w);return !settled(p.id,w)&&(x.done||x.open||x.ch);});
}
function count(x){return [x.done?(x.done===1?'דבר אחד בוצע':x.done+' דברים בוצעו'):'',x.open?(x.open===1?'דבר אחד פתוח':x.open+' פתוחים'):'',x.ch?(x.ch===1?'שינוי אחד':x.ch+' שינויים'):''].filter(Boolean).join(', ');}
function approveHtml(){
  var x=report(pid,week),c=weekOf(pid,week);if(!c.done&&!c.open&&!c.ch&&!(x&&x.path))return '';
  if(making)return '<div class="sd-card sd-ask">שומר את ה־PDF במסמכים...</div>';
  return '<div class="sd-card sd-ask sd-send" style="margin-top:0;justify-content:space-between"><b>'+(x&&x.path?'הסיכום מאושר ונמצא במסמכים':'הסיכום מתאים?')+'</b><div class="sd-btns">'+
    (x&&x.path?'<button type="button" class="btn btn-primary" data-sd="file" data-r="'+esc(x.id)+'">לפתוח את הקובץ</button><button type="button" class="btn btn-outline" data-sd="approve">לשמור מחדש</button>':'<button type="button" class="btn btn-primary" data-sd="approve">לאשר ולשמור במסמכים</button><button type="button" class="btn btn-outline" data-sd="pre">לפתוח את הקובץ</button>')+'</div></div>';
}
async function makePdf(p,w){
  var name='',html=within(p,w,function(){name='סיכום שבועי '+range()+'.pdf';return '<div dir="rtl">'+paper(false)+'</div>';});
  if(!document.getElementById('sd-css'))document.head.insertAdjacentHTML('beforeend',CSS);
  var blob=await A().reportPdf(html,name,true);if(!blob||!blob.size)throw new Error('empty pdf');
  return {name:name,blob:blob};
}
// the file before it is approved: made here, opened in a new tab, saved nowhere
async function preview(p,w,b){
  if(!ok()||making||b.disabled)return;var t=b.textContent;b.disabled=true;b.textContent='פותח...';
  try{
    await fresh();var f=await makePdf(p,w),url=URL.createObjectURL(f.blob),win=window.open(url,'_blank');
    setTimeout(function(){URL.revokeObjectURL(url);},600000);
    // the browser blocked the new tab: the button turns into a direct link
    if(!win){var a=document.createElement('a');a.href=url;a.target='_blank';a.className='btn btn-primary';a.textContent='הקובץ מוכן, ללחוץ לפתיחה';b.replaceWith(a);return;}
  }catch(e){console.error('weekly preview',e);toast('הקובץ לא נפתח, אפשר לנסות שוב','error');}
  b.disabled=false;b.textContent=t;
}
async function approve(p,w){
  if(!ok()||making)return false;
  making=p;if(document.getElementById('sd-root')&&pid===p)draw();
  var path='',sent=false;
  try{
    await fresh();
    var f=await makePdf(p,w),name=f.name,blob=f.blob;
    var S=A().supabase.storage.from(BUCKET);
    path='weekly-summaries/'+String(p).replace(/[^\w-]/g,'_')+'/'+w+'-'+Date.now()+'.pdf';
    var up=await S.upload(path,blob,{cacheControl:'3600',upsert:false,contentType:'application/pdf'});if(up.error)throw up.error;
    sent=true;var old='',u=A().getUser&&A().getUser();
    var good=await change(function(c){var o=c.reports.find(function(x){return x.project===p&&x.week===w;});old=o&&o.path||'';c.reports=c.reports.filter(function(x){return x!==o;}).concat({id:uid(),project:p,week:w,name:name,path:path,at:Date.now(),by:u&&u.name||''});});
    if(!good){S.remove([path]);return false;}
    if(old)S.remove([old]);
    toast('אושר ונשמר במסמכים, תחת סיכום שבועי');return true;
  }catch(e){console.error('weekly summary',e);if(sent)A().supabase.storage.from(BUCKET).remove([path]);toast('ה־PDF לא נשמר, אפשר לנסות שוב','error');return false;}
  finally{making='';show();}
}
async function openFile(id){
  var x=D.reports.find(function(y){return y.id===id;});if(!ok()||!x||!x.path)return;
  var win=window.open('','_blank'),q=await A().supabase.storage.from(BUCKET).createSignedUrl(x.path,3600);
  if(q.error||!q.data||!q.data.signedUrl){if(win)win.close();toast('הקובץ לא נפתח, אפשר לנסות שוב','error');return;}
  if(win){win.opener=null;win.location.href=q.data.signedUrl;}else location.href=q.data.signedUrl;
}
function skip(p,w){return change(function(c){var o=c.reports.find(function(x){return x.project===p&&x.week===w;});if(o)o.at=Date.now();else c.reports.push({id:uid(),project:p,week:w,skip:1,at:Date.now()});}).then(show);}
// the manager's own lines in the project's documents tab, folder "סיכום שבועי"
function docLines(p,none){
  var l=D.reports.filter(function(x){return x.project===p&&x.path;}).sort(function(a,b){return a.week<b.week?1:-1;});
  if(!l.length)return none&&D.ready?'<p style="font-size:13px;color:var(--text-muted);margin-bottom:10px">אין מסמכים</p>':'';
  return l.map(function(x){return '<div class="doc-item"><div style="font-size:13px">'+esc(x.name.replace(/\.pdf$/,''))+'<br><small style="color:var(--text-muted)">רק מנהלים רואים</small></div><div class="doc-item-actions"><button type="button" class="btn btn-outline btn-sm" onclick="sdFile(\''+esc(x.id)+'\')">פתח</button><button type="button" class="btn btn-danger btn-sm" aria-label="מחיקת הסיכום" onclick="sdFileDel(\''+esc(x.id)+'\')">מחק</button></div></div>';}).join('');
}
window.sdDocs=function(p,none){return ok()?'<div data-sd-docs="'+esc(p)+'"'+(none?' data-none="1"':'')+'>'+docLines(p,none)+'</div>':'';};
window.sdFile=openFile;
window.sdFileDel=async function(id){
  var x=D.reports.find(function(y){return y.id===id;});if(!ok()||!x||!confirm('למחוק את הסיכום מהמסמכים?'))return;
  if(await change(function(c){var o=c.reports.find(function(y){return y.id===id;});if(o){delete o.path;o.skip=1;o.at=Date.now();}}))A().supabase.storage.from(BUCKET).remove([x.path]);
  show();
};
window.sdDash=function(){
  var b=document.getElementById('sd-dash');if(!b||!ok())return;var n=waiting().length;
  b.innerHTML=n?'<div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:20px;border-inline-start:5px solid var(--accent)"><b>'+(n===1?'סיכום שבועי אחד מחכה לאישור':n+' סיכומים שבועיים מחכים לאישור')+'</b><button type="button" class="btn btn-primary" style="width:auto" onclick="sdWeekly()">לראות ולאשר</button></div>':'';
};
function show(){
  document.querySelectorAll('[data-sd-docs]').forEach(function(e){e.innerHTML=docLines(e.dataset.sdDocs,!!e.dataset.none);});
  window.sdDash();listDraw();
}
var listed=[];
function listDraw(){
  var r=document.getElementById('sd-list');if(!r)return;
  var w=dueWeek(),n=0;
  r.innerHTML=listed.map(function(id){
    var p=((A().getData().projects)||[]).find(function(x){return x.id===id;});if(!p)return '';
    var c=weekOf(id,w),x=report(id,w),fin=settled(id,w);if(!fin)n++;
    return '<div class="sd-card" data-p="'+esc(id)+'"><p style="margin:0 0 4px"><b style="font-size:17px;color:var(--navy)">'+esc(p.name)+'</b></p><p style="margin:0 0 10px">'+count(c)+(c.asks?'<br><small>'+(c.asks===1?'שאלה אחת מחכה לתשובה':c.asks+' שאלות מחכות לתשובה')+'</small>':'')+'</p><div class="sd-btns">'+
      (making===id?'<b>שומר במסמכים...</b>':fin?(x.path?'<b style="color:#12602f;align-self:center">✓ אושר ונשמר במסמכים</b><button type="button" class="btn btn-outline" data-l="file" data-r="'+esc(x.id)+'">לפתוח את הקובץ</button>':'<span style="align-self:center">לא נשמר השבוע</span>'):
      '<button type="button" class="btn btn-primary" data-l="yes"'+(making?' disabled':'')+'>לאשר</button><button type="button" class="btn btn-outline" data-l="pre">לפתוח את הקובץ</button><button type="button" class="btn btn-outline" data-l="see">לתקן</button><button type="button" class="btn btn-outline" data-l="no">לא השבוע</button>')+'</div></div>';
  }).join('')+(n?'':'<div class="sd-card"><b>'+(listed.length?'זהו, אין יותר סיכומים שמחכים.':'אין כרגע סיכומים שמחכים לאישור.')+'</b></div>');
}
window.sdWeekly=function(){
  if(!ok())return;back=false;
  var o=document.getElementById('sd-ov');if(o)o.remove();document.removeEventListener('keydown',esckey);
  if(!document.getElementById('sd-css'))document.head.insertAdjacentHTML('beforeend',CSS);
  var w=dueWeek(),now=waiting().map(function(p){return p.id;});listed=listed.w===w?listed.concat(now.filter(function(i){return listed.indexOf(i)<0;})):now;listed.w=w;
  document.body.insertAdjacentHTML('beforeend','<div class="sd-ov" id="sd-ov" role="dialog" aria-modal="true" aria-labelledby="sd-title"><div class="sd"><div class="sd-h"><b id="sd-title">סיכומי השבוע, '+within('',w,range)+'</b><button type="button" aria-label="סגירה" onclick="sdClose()">×</button></div><div style="flex:1;overflow-y:auto;padding:8px 16px 16px"><p style="margin:0 0 12px">סיכום נפרד לכל פרויקט. מה שמאשרים נשמר כ־PDF במסמכים של אותו פרויקט.</p><div id="sd-list"></div></div></div></div>');
  document.addEventListener('keydown',esckey);
  document.getElementById('sd-list').addEventListener('click',function(e){
    var b=e.target.closest('[data-l]');if(!b||busy)return;var p=b.closest('[data-p]').dataset.p,a=b.dataset.l;
    if(a==='yes'){var g=approve(p,w);listDraw();return g;}
    if(a==='no')skip(p,w);
    if(a==='file')openFile(b.dataset.r);
    if(a==='pre')preview(p,w,b);
    if(a==='see'){window.sdOpen(p,w);back=true;}
  });
  listDraw();
};
// comes up by itself once a day while something waits; never over another window or while someone is typing
var began=false,checking=false;
async function tick(){
  if(checking||!ok()||!A().getData||!((A().getData().projects)||[]).length)return;
  checking=true;
  try{
    if(!began){await fresh();began=true;show();}
    var w=dueWeek(),k=w+'|'+today(),f=document.activeElement;
    if(w<FIRST||localStorage.getItem('sd-asked')===k)return;
    if(document.getElementById('sd-ov')||document.hidden||document.querySelector('.modal-overlay.open,.modal-overlay.active,.modal-overlay.show')||(f&&/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)))return;
    await fresh();show();
    if(waiting().length&&!document.getElementById('sd-ov')){localStorage.setItem('sd-asked',k);window.sdWeekly();}
  }catch(e){console.warn('weekly summary check',e);}
  finally{checking=false;}
}
setTimeout(tick,2500);setInterval(tick,30000);
var toEnd=false;
function draw(){
  var r=document.getElementById('sd-root');if(!r||!ok())return;
  if(!week)week=cur();
  var b=document.getElementById('sd-box'),old=document.getElementById('sd-log'),y=old?old.scrollTop:-1,end=!old||old.scrollHeight-old.scrollTop-old.clientHeight<60||toEnd;if(b)draft=b.value;
  r.innerHTML=D.err?'<div class="sd-card">'+esc(D.err)+' <button type="button" class="btn btn-outline" style="width:auto" data-sd="reload">לנסות שוב</button></div>':!D.ready?'<div class="sd-card">טוען...</div>':
    '<div class="sd-tabs"><button type="button" class="btn '+(tab==='chat'?'btn-primary':'btn-outline')+'" data-sd="tab-chat">שיחה</button><button type="button" class="btn '+(tab==='week'?'btn-primary':'btn-outline')+'" data-sd="tab-week">סיכום שבועי</button></div>'+(tab==='chat'?chatHtml():weekHtml());
  var L=document.getElementById('sd-log');if(L){L.scrollTop=end?1e9:y;toEnd=false;grow();}
}
function grow(){var b=document.getElementById('sd-box');if(!b)return;b.style.height='48px';b.style.height=Math.min(170,b.scrollHeight+3)+'px';}
function fresh(){return load().then(function(){return A().supabase.from('app_data').select('activity_log').eq('id','main').maybeSingle();}).then(function(q){if(q&&q.data&&Array.isArray(q.data.activity_log))D.log=q.data.activity_log;});}
function reload(){D.err='';fresh().catch(function(e){console.error('site diary load',e);D.err='היומן לא נטען. כדאי לבדוק את החיבור.';}).then(draw);}
window.sdClose=function(){var o=document.getElementById('sd-ov');if(o)o.remove();document.removeEventListener('keydown',esckey);if(back){back=false;if(o)window.sdWeekly();}};
function esckey(e){if(e.key==='Escape'&&!document.getElementById('pdf-ready-ov'))window.sdClose();}
window.sdOpen=function(id,w){
  if(!ok())return;
  back=false;window.sdClose();if(pid!==id)draft='';
  pid=id;tab=w?'week':'chat';week=w||cur();toEnd=true;
  if(!document.getElementById('sd-css'))document.head.insertAdjacentHTML('beforeend',CSS);
  document.body.insertAdjacentHTML('beforeend','<div class="sd-ov" id="sd-ov" role="dialog" aria-modal="true" aria-labelledby="sd-title"><div class="sd"><div class="sd-h"><b id="sd-title">הסוכן של '+esc(pname())+'</b><button type="button" aria-label="סגירה" onclick="sdClose()">×</button></div><div id="sd-root"></div></div></div>');
  document.getElementById('sd-ov').addEventListener('mousedown',function(e){if(e.target===this)window.sdClose();});
  document.addEventListener('keydown',esckey);
  var r=document.getElementById('sd-root');
  r.addEventListener('click',onClick);
  r.addEventListener('input',function(e){if(e.target.id==='sd-box'){draft=e.target.value;grow();}});
  r.addEventListener('keydown',function(e){
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.target.id==='sd-box'&&window.matchMedia('(pointer:fine)').matches){e.preventDefault();r.querySelector('[data-sd=send]').click();return;}
    if(e.key==='Enter'&&e.target.classList.contains('sd-ed')){e.preventDefault();e.target.blur();}});
  r.addEventListener('paste',function(e){if(!e.target.closest('.sd-ed'))return;e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain').replace(/\s+/g,' '));});
  r.addEventListener('focusout',function(e){
    if(!e.target.classList||!e.target.classList.contains('sd-ed'))return;
    var id=e.target.closest('[data-id]').dataset.id,v=e.target.textContent.replace(/\s+/g,' ').trim(),i=D.items.find(function(x){return x.id===id;});
    if(!i||v===i.text)return;if(!v){e.target.textContent=i.text;return;}
    i.text=v;change(function(c){var o=c.items.find(function(x){return x.id===id;});if(o)o.text=v;});
  });
  draw();reload();
};
async function onClick(e){
  var b=e.target.closest('[data-sd]');if(!b)return;
  var a=b.dataset.sd,box=b.closest('[data-id]'),id=box&&box.dataset.id;
  if(a==='tab-chat'||a==='tab-week'){tab=a.slice(4);draw();}
  else if(a==='tab-now'){tab='week';week=sunday(today());draw();}
  else if(a==='reload')reload();
  else if(a==='prev'){week=plus(week,-7);draw();}
  else if(a==='next'){if(week<cur())week=plus(week,7);draw();}
  else if(a==='send'){
    var t=document.getElementById('sd-box').value.trim();if(!t||busy)return;
    b.disabled=true;
    var good=await change(function(c){
      var n={id:uid(),project:pid,text:t.slice(0,6000),day:today(),at:Date.now()};
      if(isQuestion(t)){n.q=1;n.found=search(t,c.items);if(/תשלו|שולם|שילמ|שילם/.test(t))n.pays=payLines();else if(CONTR.test(t)&&!/צריך|חסר|פתוח|להזמין/.test(t))n.pays=supLines();else n.ch=findChanges(t);}
      else{
        var add=parse(t,n.day,c.items).map(function(i){i.note=n.id;return i;});
        // the list is written once: a newer line about it takes the place of the older one
        if(add.some(function(i){return i.sup;})){n.sup=supLines();c.items=c.items.filter(function(i){return i.project!==pid||!(i.sup||toldContractors(i.text));});}
        c.items=c.items.concat(add);
      }
      c.notes.push(n);
    });
    if(good){draft='';document.getElementById('sd-box').value='';toEnd=true;}
    draw();var bx=document.getElementById('sd-box');if(bx&&window.matchMedia('(pointer:fine)').matches)bx.focus();
  }
  else if(a==='tick')patch(id,function(i){if(i.status==='done'){i.status='open';i.doneDay='';}else{i.status='done';var end=wTo();i.doneDay=tab==='week'&&today()>end?end:today();}i.ask=(i.ask||[]).filter(function(q){return false;});});
  else if(a==='del'){if(confirm('למחוק את השורה?')){await change(function(c){c.items=c.items.filter(function(i){return i.id!==id;}).map(function(i){i.ask=(i.ask||[]).filter(function(q){return q!=='same:'+id;});return i;});});draw();}}
  else if(a==='done'||a==='open'||a==='note')patch(id,function(i,c){i.status=a;i.doneDay=a==='done'?i.day:'';i.ask=i.ask.filter(function(q){return q!=='stat';});if(a==='done'){var m=similar(i.text,c.items);if(m)i.ask.push('same:'+m.id);}});
  else if(a==='ch-yes')patch(id,function(i){i.status='done';i.doneDay=today();i.ask=[];});
  else if(a==='ch-no'){var cid=box.dataset.ch;patch(id,function(i){i.no=(i.no||[]).concat(cid);});}
  else if(a==='other')patch(id,function(i){i.ask=i.ask.filter(function(q){return q.indexOf('same:')!==0;});});
  else if(a==='same')patch(id,function(i,c){var o=c.items.find(function(x){return 'same:'+x.id===i.ask[0];});if(o)c.items=c.items.filter(function(x){return x!==o;}).map(function(x){x.ask=(x.ask||[]).filter(function(q){return q!=='same:'+o.id;});return x;});i.ask=[];});
  else if(a==='approve'){await approve(pid,week);draw();}
  else if(a==='file')openFile(b.dataset.r);
  else if(a==='pre')preview(pid,week,b);
  else if(a==='copy'){
    var x=lists(),o=['סיכום שבועי '+range()+' · '+pname()];
    [['מה עשינו השבוע',x.done],['מה פתוח לשבוע הבא',x.open]].forEach(function(s){o.push('','*'+s[0]+'*');if(!s[1].length)o.push('אין');s[1].forEach(function(i,k){o.push((k+1)+'. '+i.text);});});
    var cl=chLines(changes(wFrom(),wTo()));if(cl.length){o.push('','*מה השתנה בפרויקט*');cl.forEach(function(t,k){o.push((k+1)+'. '+t);});}
    navigator.clipboard.writeText(o.join('\n')).then(function(){toast('הטקסט הועתק, אפשר להדביק בוואטסאפ');},function(){toast('ההעתקה לא הצליחה','error');});
  }
  else if(a==='pdf'){
    b.disabled=true;toast('מכין PDF...');
    try{await A().reportPdf('<div dir="rtl">'+paper(false)+'</div>',('סיכום שבועי '+dm(week)+' '+pname()).replace(/[\\/:*?"<>|]+/g,' ')+'.pdf');}
    catch(err){console.error(err);toast('ה־PDF לא נוצר, אפשר לנסות שוב','error');}
    b.disabled=false;
  }
}
})();
