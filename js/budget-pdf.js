/* ===== Budget PDF, laid out page by page =====
   Page 1 is only the summary: details, totals, donut and the list of sections (with page numbers).
   Then every section, whole: it moves to the next page when it does not fit in what is left of this one.
   Only a section longer than a full page is split, between rows, with its title and column heads repeated.
   Display only: numbers come in ready and nothing is written.
   Doc: {title,client,clientLabel,address,date,before,vat,vatPct,withVat,notes,secs:[{name,total,paid,lines:[{d,unit,q,u,t}]}]} */
(function(){
var W=794,H=1123,PAD=44,HEAD=34,FOOT=30,INNER=H-PAD*2-HEAD-FOOT-8,GAP=26;
var COLORS=['#1B2B5E','#e8a020','#14877a','#d1495b','#3b82f6','#8b5cf6','#6aa84f','#9c6b3f'],REST='#b8c0cc';
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function num(x){return (Math.round((Number(x)||0)*100)/100).toLocaleString('he-IL',{maximumFractionDigits:2});}
function nis(x){var v=Number(x)||0;return '<bdi dir="ltr">'+(v<0?'-':'')+'₪'+num(Math.abs(v))+'</bdi>';}
function pct(x,all){return all?'<bdi dir="ltr">'+Math.round(x/all*1000)/10+'%</bdi>':'';}

var CSS='<style>'+
'.bp,.bp *{box-sizing:border-box;letter-spacing:0}'+
'.bp{direction:rtl;font-family:Heebo,Assistant,Arial,sans-serif;color:#1a2332;font-size:13.5px;line-height:1.45;text-align:right}'+
'.bp-page{position:relative;width:'+W+'px;height:'+H+'px;padding:'+PAD+'px;background:#fff;overflow:hidden}'+
'.bp-top{height:'+HEAD+'px;display:flex;justify-content:space-between;font-size:12px;color:#5b6577}'+
'.bp-foot{position:absolute;left:'+PAD+'px;right:'+PAD+'px;bottom:'+(PAD-14)+'px;height:'+FOOT+'px;padding-top:9px;border-top:1px solid #dfe4ec;display:flex;justify-content:space-between;font-size:12px;color:#5b6577}'+
'.bp table{width:100%;min-width:0;border-collapse:collapse;border-spacing:0;table-layout:fixed;margin:0;background:none;display:table}'+
'.bp th,.bp td{border:0;background:none;text-align:right;vertical-align:top;white-space:normal;overflow-wrap:anywhere}'+
'.bp .n{white-space:nowrap;font-variant-numeric:tabular-nums}'+
'.bp-bar{display:flex;justify-content:space-between;align-items:center;background:#1B2B5E;color:#fff;font-weight:700;font-size:16px;padding:9px 14px;border-radius:8px 8px 0 0}'+
'.bp-bar small{font-size:13px;font-weight:400}'+
'.bp-t th{font-size:12px;font-weight:600;color:#5b6577;padding:8px 10px;border-bottom:1px solid #aeb8c8}'+
'.bp-t td{padding:8px 10px;border-bottom:1px solid #e3e8ef}'+
'.bp-t .tot{font-weight:700}'+
'.bp-t .note td{background:#f5f7fb;color:#46526a}'+
'.bp-t .sum td{background:#eaeef6;font-weight:800;color:#1B2B5E;border-bottom:0}'+
'.bp-sec.snug td{padding-top:6px;padding-bottom:6px;line-height:1.4}'+
'.bp-sec.tight td{padding-top:4px;padding-bottom:4px;line-height:1.35;font-size:13px}'+
'.bp-h{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #e8a020;padding-bottom:14px}'+
'.bp-h h1{margin:0;font-size:32px;line-height:1.2;font-weight:800;color:#1B2B5E}'+
'.bp-h div{font-size:15px;color:#46526a}.bp-h .co{font-size:17px;font-weight:700;color:#1B2B5E;text-align:left}'+
'.bp-meta{display:flex;flex-wrap:wrap;gap:4px 30px;margin:16px 0 20px;font-size:15px}.bp-meta span{color:#5b6577}'+
'.bp-k{display:flex;gap:12px;margin-bottom:26px}.bp-k>div{flex:1;border:1px solid #dfe4ec;border-radius:10px;padding:12px 16px;background:#f5f7fb}'+
'.bp-k span{display:block;font-size:13px;color:#46526a}.bp-k b{display:block;font-size:24px;line-height:1.3;font-weight:800;color:#1B2B5E}'+
'.bp-k .on{background:#1B2B5E;border-color:#1B2B5E}.bp-k .on span,.bp-k .on b{color:#fff}'+
'.bp-s{display:flex;gap:26px;align-items:flex-start}.bp-s .l{flex:1;min-width:0}.bp-pie{width:250px;flex:none;position:relative;text-align:center}'+
'.bp-pie img{display:block;width:250px;height:250px}.bp-pie .c{position:absolute;left:0;top:102px;width:250px}.bp-pie .c span{display:block;font-size:12px;color:#5b6577}.bp-pie .c b{display:block;font-size:19px;line-height:1.3;color:#1B2B5E}'+
'.bp-pie p{margin:14px 0 0;font-size:12px;color:#5b6577}'+
'.bp-l th{font-size:12px;font-weight:600;color:#5b6577;padding:0 6px 7px;border-bottom:1px solid #aeb8c8}.bp-l td{padding:7px 6px;border-bottom:1px solid #e3e8ef;font-size:13.5px}'+
'.bp-l.tight td{padding-top:4px;padding-bottom:4px;font-size:12.5px;line-height:1.35}.bp-l.tiny td{padding-top:2px;padding-bottom:2px;font-size:11px;line-height:1.25}'+
'.bp-l.mini td{padding-top:0;padding-bottom:0;font-size:10px;line-height:1.3}'+
'.bp-l i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-left:8px;vertical-align:-1px}'+
'.bp-l .sum td{font-weight:800;color:#1B2B5E;border-bottom:0}'+
'.bp-nt{border:1px solid #dfe4ec;border-radius:10px;background:#f5f7fb;padding:14px 16px;white-space:pre-line}'+
'</style>';

var COLS='<colgroup><col style="width:50%"><col style="width:12%"><col style="width:10%"><col style="width:14%"><col style="width:14%"></colgroup>';
var THEAD='<tr class="hd"><th>תיאור</th><th>יחידה</th><th>כמות</th><th>מחיר ליחידה</th><th>סה"כ</th></tr>';
function isNote(l){return !l.q&&!l.u;}
function rowHtml(l){
  if(isNote(l))return '<tr class="note"><td colspan="5">'+esc(l.d)+'</td></tr>';
  return '<tr><td>'+esc(l.d)+'</td><td>'+esc(l.unit)+'</td><td class="n">'+(l.q?num(l.q):'—')+'</td><td class="n">'+(l.u?nis(l.u):'—')+'</td><td class="n tot">'+(l.u?(l.q?nis(l.t):'—'):'ללא מחיר')+'</td></tr>';
}
function secHtml(s,from,to,part,tight){
  var priced=s.lines.some(function(l){return !isNote(l);}),last=to>=s.lines.length;
  return '<div class="bp-sec'+(tight?' '+tight:'')+'"><div class="bp-bar"><span>'+esc(s.name)+(from?' <small>(המשך)</small>':'')+'</span>'+(s.total&&!from?'<span>'+nis(s.total)+'</span>':'')+'</div>'+
    '<table class="bp-t">'+COLS+'<tbody>'+(priced?THEAD:'')+s.lines.slice(from,to).map(rowHtml).join('')+
    (part&&last&&s.total?'<tr class="sum"><td colspan="4">סה"כ '+esc(s.name)+'</td><td class="n">'+nis(s.total)+'</td></tr>':'')+'</tbody></table></div>';
}

/* Which rows of a long section go on each page. first = room left on the first of them. */
function splitRows(lines,h,over,sumH,room){
  var out=[],i=0,n=lines.length;
  while(i<n){
    var used=over,j=i;
    while(j<n&&used+h[j]+(j===n-1?sumH:0)<=room){used+=h[j];j++;}
    if(j===i)j=i+1; // one row taller than a page: nothing better to do
    if(j<n){
      if(n-j<3&&j-i>6)j=n-3;                                  // no lonely row or two on the last page
      while(j-i>3&&isNote(lines[j-1])&&!isNote(lines[j]))j--; // a remark that titles the rows below stays with them
    }
    out.push([i,j]);i=j;
  }
  return out;
}

/* Page plan: [[{s,from,to,part}...]...] from measured heights */
function layout(doc,box){
  var pages=[[]],left=INNER,wrap=document.createElement('div');
  wrap.className='bp';wrap.style.width=(W-PAD*2)+'px';box.appendChild(wrap);
  wrap.innerHTML=doc.secs.map(function(s){return secHtml(s,0,s.lines.length,true);}).join('');
  var els=wrap.querySelectorAll('.bp-sec');
  var hgt=function(e){return e?e.getBoundingClientRect().height:0;};
  doc.secs.forEach(function(s,k){
    var el=els[k],sum=hgt(el.querySelector('.sum')),whole=hgt(el)-sum,rows=el.querySelectorAll('tr:not(.hd):not(.sum)');
    var need=whole+(pages[pages.length-1].length?GAP:0);
    if(need<=left){pages[pages.length-1].push({s:s,from:0,to:s.lines.length});left-=need;return;}
    if(pages[pages.length-1].length)pages.push([]);
    if(whole<=INNER){pages[pages.length-1].push({s:s,from:0,to:s.lines.length});left=INNER-whole;return;}
    // a little too long: closer rows keep it whole on one page
    var fit=['snug','tight'].some(function(c){
      el.classList.add(c);var th=hgt(el)-hgt(el.querySelector('.sum'));el.classList.remove(c);
      if(th>INNER)return false;
      pages[pages.length-1].push({s:s,from:0,to:s.lines.length,tight:c});left=INNER-th;return true;
    });
    if(fit)return;
    var h=[].map.call(rows,hgt),over=hgt(el.querySelector('.bp-bar'))+hgt(el.querySelector('.hd'));
    splitRows(s.lines,h,over,sum,INNER).forEach(function(r,i){
      if(i)pages.push([]);
      pages[pages.length-1].push({s:s,from:r[0],to:r[1],part:true});
      left=INNER-over-h.slice(r[0],r[1]).reduce(function(a,b){return a+b;},0)-(r[1]===s.lines.length?sum:0);
    });
  });
  if(!pages[pages.length-1].length)pages.pop();
  if(doc.notes){
    wrap.innerHTML=notesHtml(doc);var nh=hgt(wrap.firstChild)+GAP;
    if(!pages.length||nh>left)pages.push([]);
    pages[pages.length-1].push({notes:true});
  }
  box.removeChild(wrap);
  return pages;
}
function notesHtml(doc){return '<div class="bp-nt"><b>הערות</b><br>'+esc(doc.notes)+'</div>';}

function pieImage(slices,total){
  var S=750,c=document.createElement('canvas');c.width=c.height=S;var x=c.getContext('2d'),a=-Math.PI/2,R=S/2-6,r=S*0.31;
  slices.forEach(function(s){var b=a+s.v/total*Math.PI*2;x.beginPath();x.arc(S/2,S/2,R,a,b);x.arc(S/2,S/2,r,b,a,true);x.closePath();x.fillStyle=s.c;x.fill();
    if(slices.length>1){x.strokeStyle='#fff';x.lineWidth=6;x.stroke();}
    var p=s.v/total*100,m=(a+b)/2;
    if(p>=6){x.fillStyle=s.c===REST||s.c==='#e8a020'?'#1a2332':'#fff';x.font='700 34px Heebo, Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(Math.round(p)+'%',S/2+Math.cos(m)*(R+r)/2,S/2+Math.sin(m)*(R+r)/2);}
    a=b;});
  return c.toDataURL('image/png');
}
function summaryHtml(doc,pageOf,size){
  var priced=doc.secs.filter(function(s){return s.total;}).sort(function(a,b){return b.total-a.total;});
  var pos=priced.filter(function(s){return s.total>0;}),paid=priced.some(function(s){return s.paid;}),sum=pos.reduce(function(a,s){return a+s.total;},0);
  var top=pos.length<=COLORS.length?pos.length:COLORS.length,color=function(s){var i=pos.indexOf(s);return i>=0&&i<top?COLORS[i]:REST;};
  var slices=pos.slice(0,top).map(function(s,i){return {v:s.total,c:COLORS[i]};}),rest=pos.slice(top),rv=rest.reduce(function(a,s){return a+s.total;},0);
  if(rv>0)slices.push({v:rv,c:REST});
  var only=doc.secs.filter(function(s){return !s.total&&s.lines.length;});
  var meta=[[doc.clientLabel||'לקוח',doc.client],['כתובת',doc.address],['תאריך',doc.date]].filter(function(m){return m[1]&&m[1]!=='—';});
  return '<div class="bp-h"><h1>'+esc(doc.title)+'</h1><div class="co">ארונשטיין<br><span style="font-size:13px;font-weight:400">פיקוח וניהול</span></div></div>'+
    '<div class="bp-meta">'+meta.map(function(m){return '<div><span>'+m[0]+':</span> <b>'+esc(m[1])+'</b></div>';}).join('')+'</div>'+
    '<div class="bp-k"><div><span>לפני מע"מ</span><b>'+nis(doc.before)+'</b></div><div><span>מע"מ '+doc.vatPct+'%</span><b>'+nis(doc.vat)+'</b></div><div class="on"><span>סה"כ כולל מע"מ</span><b>'+nis(doc.withVat)+'</b></div></div>'+
    (priced.length?'<div class="bp-s"><div class="l"><table class="bp-l '+(size||'')+'"><colgroup><col><col style="width:88px">'+(paid?'<col style="width:80px">':'')+'<col style="width:52px"><col style="width:46px"></colgroup><tbody>'+
      '<tr><th>פרק</th><th>סכום</th>'+(paid?'<th>שולם</th>':'')+'<th>חלק</th><th>עמוד</th></tr>'+
      priced.map(function(s){return '<tr><td><i style="background:'+color(s)+'"></i>'+esc(s.name)+'</td><td class="n"><b>'+nis(s.total)+'</b></td>'+(paid?'<td class="n">'+(s.paid?nis(s.paid):'—')+'</td>':'')+'<td class="n">'+pct(s.total,doc.before)+'</td><td class="n">'+pageOf(s)+'</td></tr>';}).join('')+
      '<tr class="sum"><td>סה"כ לפני מע"מ</td><td class="n">'+nis(doc.before)+'</td>'+(paid?'<td></td>':'')+'<td></td><td></td></tr></tbody></table>'+
      (only.length?'<div style="margin-top:12px;font-size:12px;color:#5b6577">פרקים בלי סכום: '+only.map(function(s){return esc(s.name)+' (עמוד '+pageOf(s)+')';}).join(', ')+'</div>':'')+'</div>'+
      (sum>0?'<div class="bp-pie"><img src="'+pieImage(slices,sum)+'" alt=""><div class="c"><span>לפני מע"מ</span><b>'+nis(doc.before)+'</b></div>'+(rest.length?'<p>באפור: שאר הפרקים ('+rest.length+'), '+pct(rv,sum)+' ביחד</p>':'')+'</div>':'')+'</div>':
      '<div class="bp-nt">אין עדיין סכומים בתקציב.</div>');
}

/* All pages as HTML strings; box is an off-screen element used for measuring */
function buildPages(doc,box){
  var plan=layout(doc,box),total=plan.length+1;
  var pageOf=function(s){for(var i=0;i<plan.length;i++)if(plan[i].some(function(b){return b.s===s;}))return i+2;return '';};
  var foot=function(n){return '<div class="bp-foot"><span>'+(n>1?'המחירים לפני מע"מ':'')+'</span><span>עמוד '+n+' מתוך '+total+'</span></div>';};
  var first='',sizes=['','tight','tiny','tiny mini'];
  for(var i=0;i<sizes.length;i++){ // very many sections: tighter rows, so the summary stays on one page
    first=summaryHtml(doc,pageOf,sizes[i]);
    var m=document.createElement('div');m.className='bp';m.style.width=(W-PAD*2)+'px';m.innerHTML=first;box.appendChild(m);
    var h=m.getBoundingClientRect().height;box.removeChild(m);if(h<=INNER+HEAD)break;
  }
  return ['<div class="bp-page">'+first+foot(1)+'</div>'].concat(plan.map(function(p,i){
    return '<div class="bp-page"><div class="bp-top"><span>'+esc(doc.title)+(doc.client?' · '+esc(doc.client):'')+'</span><span>ארונשטיין פיקוח וניהול</span></div>'+
      p.map(function(b,k){return (k?'<div style="height:'+GAP+'px"></div>':'')+(b.notes?notesHtml(doc):secHtml(b.s,b.from,b.to,b.part,b.tight));}).join('')+foot(i+2)+'</div>';
  }));
}

window.budgetPdfExport=async function(doc,fileName){
  var A=window.__app||{},box=document.createElement('div');
  box.style.cssText='position:fixed;left:-10000px;top:0;width:'+W+'px;background:#fff;z-index:-1';
  document.body.appendChild(box);
  try{
    var libs=await A.pdfLibs();
    if(document.fonts){try{await Promise.all(['400','600','700','800'].map(function(w){return document.fonts.load(w+' 14px Heebo','אב₪1');}));await document.fonts.ready;}catch(e){}}
    box.innerHTML=CSS+'<div></div>';
    var stage=box.lastChild,pages=buildPages(doc,stage),pdf=new libs.jsPDF({orientation:'p',unit:'mm',format:'a4',compress:true}),SC=2,STEP=3;
    for(var i=0;i<pages.length;i+=STEP){ // a few pages per picture: fast, and small enough for a phone
      var part=pages.slice(i,i+STEP);
      stage.className='bp';stage.innerHTML=part.join('');
      await Promise.all([].map.call(stage.querySelectorAll('img'),function(im){return im.decode?im.decode().catch(function(){}):0;}));
      var cv=await libs.html2canvas(stage,{scale:SC,useCORS:true,backgroundColor:'#ffffff',logging:false,windowWidth:1024,windowHeight:H*STEP+200,
        ignoreElements:function(e){return e.parentElement===document.body&&e!==box&&!/^(STYLE|LINK)$/.test(e.tagName);}});
      for(var k=0;k<part.length;k++){
        var pc=document.createElement('canvas');pc.width=W*SC;pc.height=H*SC;var x=pc.getContext('2d');
        x.fillStyle='#fff';x.fillRect(0,0,pc.width,pc.height);x.drawImage(cv,0,k*H*SC,W*SC,H*SC,0,0,W*SC,H*SC);
        if(i+k)pdf.addPage();
        pdf.addImage(pc.toDataURL('image/jpeg',0.92),'JPEG',0,0,210,297);
      }
    }
    A.deliverPdf(pdf.output('blob'),fileName);
    return pages.length;
  }finally{if(box.parentNode)box.parentNode.removeChild(box);}
};
})();
/* ===== end budget PDF ===== */
