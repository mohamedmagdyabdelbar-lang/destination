(function(){
  "use strict";

  var KEY="gvt-cards-v1", CFGKEY="gvt-config-v1", DAY=86400000;

  var cards=[], errs=[], notes=[], texts=[], level="A2", streak=0, lastDay="";
  // backend provided by the Supabase project; the publishable key is safe in the page
  var SB_URL="https://elyrrcpucsuoqhdhjolu.supabase.co";
  var SB_KEY="sb_publishable_-xN9OIJ9DEjVpFYfddE_Jw_qN0QepLV";
  var cfg={ url:SB_URL, key:SB_KEY, model:"" };
  var AUTHKEY="gvt-auth-v1";
  var auth={ token:"", refresh:"", exp:0, uid:"", email:"" };
  var tab="noun", statusFilter="", draft=null, editing=false, justAdded=false;
  var queue=[], qi=0, revealed=false, starOnly=false;
  var chat=[], chatCtx=null, busy=false, aiCtl=null;
  var syncTimer=null, syncing=false, lastPull=0, syncedOnce=false;

  var BUILD="2027-01-02 19:24";
  var $=function(id){ return document.getElementById(id); };
  // binding to an element that is not there must never kill the rest of the script
  function on(id, ev, fn){ var e=$(id); if(e) e.addEventListener(ev, fn); }

  function norm(s){ return (s||"").trim().replace(/\s+/g," "); }
  function cap(s){ return s?s.charAt(0).toUpperCase()+s.slice(1):""; }
  function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
  function esc(s){
    return String(s==null?"":s).replace(/[&<>"']/g,function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function fold(s){
    return String(s||"").toLowerCase().replace(/ä/g,"a").replace(/ö/g,"o").replace(/ü/g,"u").replace(/ß/g,"ss");
  }
  function toast(m){
    var t=$("toast"); t.textContent=m; t.classList.add("on");
    clearTimeout(t._t); t._t=setTimeout(function(){ t.classList.remove("on"); },1800);
  }

  /* ============ storage ============ */
  function loadLocal(){
    try{
      var raw=localStorage.getItem(KEY);
      if(raw){
        var p=JSON.parse(raw);
        if(Array.isArray(p.cards)) cards=p.cards.filter(function(c){ return c&&typeof c.de==="string"; });
        if(Array.isArray(p.errs)) errs=p.errs.filter(function(e){ return e&&e.id&&e.type; });
        if(Array.isArray(p.notes)) notes=p.notes.filter(function(n){ return n&&n.id; });
        if(Array.isArray(p.texts)) texts=p.texts.filter(function(t){ return t&&t.id; });
        if(typeof p.level==="string") level=p.level;
        if(typeof p.streak==="number") streak=p.streak;
        if(typeof p.lastDay==="string") lastDay=p.lastDay;
      }
    }catch(e){}
    try{
      var c=localStorage.getItem(CFGKEY);
      if(c){ var o=JSON.parse(c); ["url","key","model"].forEach(function(k){ if(typeof o[k]==="string") cfg[k]=o[k]; }); }
    }catch(e){}
  }
  var saveWarned=false;
  function saveLocal(){
    var blob=JSON.stringify({cards:cards,errs:errs,notes:notes,texts:texts,level:level,streak:streak,lastDay:lastDay});
    try{ localStorage.setItem(KEY, blob); saveWarned=false; return; }catch(e){}
    // out of room: throw away what can be fetched again, keep what cannot
    try{ localStorage.removeItem("gvt-dict-v1"); if(typeof dict!=="undefined") dict=null; }catch(e){}
    try{ localStorage.setItem(KEY, blob); saveWarned=false; return; }catch(e){}
    try{ localStorage.removeItem("gvt-models"); }catch(e){}
    try{ localStorage.setItem(KEY, blob); saveWarned=false; return; }catch(e){}
    try{ localStorage.removeItem("gvt-irreg-v1"); }catch(e){}
    try{ localStorage.setItem(KEY, blob); saveWarned=false; return; }catch(e){}
    if(!saveWarned){                       // never fail silently: he would lose work without knowing
      saveWarned=true;
      try{ toast("Storage is full — this device cannot save. Delete a lesson or two."); }catch(e){}
    }
  }

  var SEED_TEXTS=[{"t": "Ein besonderer Tag", "b": "Mein besonderer Tag war letzten Sommer. Ich habe meinen Abschluss an der Universität gemacht. Das war ein sehr wichtiger Tag für mich. Am Morgen habe ich ein schönes Kleid angezogen und war sehr nervös, aber auch glücklich.\n\nMeine Familie ist zu meiner Uni gekommen. Meine Eltern, meine Schwester und mein bester Freund waren da. Wir haben viele Fotos zusammen gemacht. Die Zeremonie hat um elf Uhr begonnen. Der Direktor hat eine Rede gehalten und dann haben wir unsere Zeugnisse bekommen.\n\nAlle haben geklatscht und ich habe fast geweint vor Freude. Nach der Zeremonie haben wir in einem Restaurant gegessen. Wir haben Kuchen gegessen, viel gelacht und über die Zukunft gesprochen.\n\nAm Abend hat meine Familie eine kleine Party für mich organisiert. Es gab Musik und Geschenke. Ich war sehr dankbar und stolz. Diesen Tag werde ich nie vergessen, weil er ein Ende und ein Neuanfang war. Jetzt studiere ich weiter und suche einen guten Job. Aber dieser besondere Tag gibt mir immer Motivation und Kraft für mein Leben."}, {"t": "Mein Traumberuf", "b": "Mein Traumberuf ist Arzt. Ich möchte Menschen helfen und Leben retten. Schon als Kind habe ich davon geträumt, im Krankenhaus zu arbeiten. Dieser Beruf ist sehr wichtig für die Gesellschaft.\n\nUm Arzt zu werden, muss man lange studieren. Man muss Medizin an der Universität studieren. Das Studium dauert viele Jahre und ist nicht leicht. Man muss auch ein Praktikum im Krankenhaus machen. Man lernt viel über den Körper und über Krankheiten.\n\nEin Arzt hat viele Aufgaben. Er untersucht Patienten und spricht mit ihnen über ihre Probleme. Er schreibt Medikamente auf und macht manchmal Operationen. Er arbeitet oft mit anderen Ärzten und Krankenschwestern zusammen. Manchmal arbeitet ein Arzt auch nachts oder am Wochenende.\n\nDas Gehalt ist für mich nicht so wichtig. Die Leidenschaft ist viel wichtiger. Ich möchte, dass die Patienten glücklich und gesund sind. Wenn ich einem Menschen helfen kann, bin ich sehr zufrieden. Deshalb ist Arzt mein Traumberuf und mein großes Ziel im Leben."}, {"t": "Meine letzte Reise", "b": "Meine letzte Reise war im August. Ich bin mit meinem besten Freund nach Istanbul gefahren. Wir sind mit dem Zug gefahren, weil die Fahrt günstig und bequem war. Die Reise hat sechs Stunden gedauert. Wir haben in einem kleinen Hotel in der Nähe vom Zentrum übernachtet. Das Hotel war sauber und nicht teuer.\n\nAm ersten Tag haben wir die Altstadt besucht. Wir haben die Blaue Moschee gesehen und viele Fotos gemacht. Danach sind wir auf dem großen Basar spazieren gegangen. Dort haben wir Souvenirs gekauft.\n\nDas Essen war fantastisch. Wir haben Kebab, Baklava und frischen Fisch probiert. Abends haben wir in einem Café am Meer Tee getrunken.\n\nAm letzten Tag waren wir sehr müde, aber auch sehr glücklich. Das Wetter war perfekt und die Leute waren sehr freundlich. Ich habe viel gelernt und mich wirklich entspannt. Das war eine unvergessliche Reise und ich möchte nächstes Jahr wieder fahren."}, {"t": "Mein Tagesablauf", "b": "Ich stehe jeden Morgen um 6:30 Uhr auf. Zuerst putze ich meine Zähne, dusche und mache mein Bett. Danach frühstücke ich mit meiner Familie. Wir essen Brot mit Marmelade, Eier und trinken Kaffee oder Tee. Um 7:30 Uhr fahre ich mit dem Bus zur Universität. Der Unterricht beginnt um 8:15 Uhr und dauert bis 13 Uhr.\n\nIn der Mittagspause esse ich mit meinen Freunden in der Mensa. Das Essen ist günstig und lecker. Wir sprechen über unsere Kurse und haben viel Spaß. Am Nachmittag habe ich oft noch einen Deutschkurs. Ich lerne neue Wörter und mache Übungen. Mein Lehrer ist sehr freundlich und hilfsbereit.\n\nUm 16 Uhr fahre ich nach Hause. Am späten Nachmittag mache ich Sport. Ich gehe im Park joggen oder ins Fitnessstudio. Danach helfe ich meinem Vater und wir kochen zusammen Abendessen.\n\nAm Abend esse ich mit meiner Familie zu Abend, schaue eine Serie oder lese ein Buch. Gegen 22 Uhr bereite ich alles für morgen vor und gehe schlafen. Das ist mein Tagesablauf und ich mag ihn sehr."}, {"t": "Sport und Gesundheit", "b": "Sport und Gesundheit sind sehr wichtig für mein Leben. Ich möchte gesund bleiben, deshalb mache ich jeden Tag Sport.\n\nAm Morgen gehe ich dreimal pro Woche joggen. Ich jogge im Park, die Luft ist frisch und ich fühle mich gut. Manchmal gehe ich ins Fitnessstudio und trainiere dort zwei Stunden. Am Wochenende spiele ich mit meinen Freunden Fußball. Das macht viel Spaß und wir sind ein gutes Team.\n\nFür die Gesundheit ist auch das Essen wichtig. Ich esse viel Obst und Gemüse und trinke jeden Tag zwei Liter Wasser. Ich esse nicht viel Fast Food und keine Süßigkeiten. Rauchen ist sehr schlecht, ich habe noch nie geraucht. Guter Schlaf ist auch wichtig. Ich schlafe jede Nacht acht Stunden.\n\nSport hilft nicht nur dem Körper, sondern auch dem Kopf. Wenn ich Sport mache, habe ich weniger Stress und bin glücklicher. Letztes Jahr habe ich angefangen, mehr Sport zu machen, und jetzt fühle ich mich viel stärker und gesünder."}, {"t": "Meine Zukunftspläne", "b": "Ich habe viele Zukunftspläne und freue mich darauf. Im Moment lerne ich jeden Tag Deutsch, weil ich mein Niveau verbessern möchte. Ich will bald die B2-Prüfung bestehen. Danach möchte ich in Deutschland studieren. Ich werde mich an einer Universität in Berlin oder München bewerben, denn ich will Informatik studieren.\n\nIn der Zukunft möchte ich auch viel reisen. Ich will Europa entdecken und neue Kulturen kennenlernen. Außerdem möchte ich eine gute Arbeit finden. Ich werde fleißig arbeiten, um genug Geld zu verdienen und meiner Familie zu helfen.\n\nMein größter Traum ist ein glückliches Leben. Ich möchte gesund bleiben, neue Freunde finden und immer etwas Neues lernen. Ich werde nie aufgeben, auch wenn es schwierig ist. Meine Familie unterstützt mich immer und das gibt mir viel Kraft. Ich glaube fest an meine Zukunft und ich bin sicher, dass meine Träume wahr werden."}, {"t": "Meine Freizeit und Hobbys", "b": "Ich habe viele Hobbys und in meiner Freizeit mache ich immer etwas Interessantes. Mein erstes Hobby ist Lesen. Ich lese gern Bücher und Romane, besonders am Abend. Lesen hilft mir, neue Wörter zu lernen und mich zu entspannen.\n\nAußerdem höre ich sehr gern Musik. Ich höre fast jeden Tag Pop und Rap. Manchmal spiele ich auch Gitarre. Musik macht mich glücklich und gibt mir Energie.\n\nAm Wochenende spiele ich oft Fußball mit meinen Freunden im Park. Wir haben schon als Kinder zusammen gespielt. Fußball ist gut für meine Gesundheit und macht viel Spaß.\n\nAbends spiele ich manchmal Videospiele. Ich spiele online mit meinen Freunden und wir sprechen viel. Das ist sehr lustig.\n\nMeine Hobbys sind wichtig für mich, weil ich neue Leute treffe und mir nie langweilig ist. Ich liebe meine Freizeit!"}, {"t": "Meine Familie", "b": "Ich habe eine kleine und liebe Familie. Wir sind fünf Personen: meine Eltern, meine ältere Schwester, mein jüngerer Bruder und ich. Wir wohnen zusammen in einem schönen Haus in der Nähe der Stadt. Mein Vater ist 48 Jahre alt und arbeitet als Lehrer. Er unterrichtet Mathematik an einer Schule und hilft uns oft bei den Hausaufgaben. Meine Mutter ist 45 Jahre alt und arbeitet als Krankenschwester. Sie ist sehr freundlich und kocht sehr lecker. Am Wochenende kochen wir alle zusammen und essen im Wohnzimmer.\n\nMeine Schwester studiert an der Universität und wohnt manchmal im Studentenwohnheim, aber am Wochenende kommt sie immer nach Hause. Sie liest gern Bücher und spricht drei Sprachen. Mein Bruder geht noch zur Schule und spielt gern Fußball mit seinen Freunden. Letztes Jahr haben wir zusammen Urlaub am Meer gemacht. Wir haben viel gelacht, im Meer geschwommen und schöne Fotos gemacht. Meine Familie ist sehr wichtig für mich, weil sie mich immer unterstützt und gut versteht. Ohne meine Familie wäre mein Leben langweilig und traurig. Ich liebe meine Familie sehr."}, {"t": "Mein Alltag", "b": "Ich stehe jeden Morgen um 7 Uhr auf. Zuerst putze ich meine Zähne und dusche. Danach frühstücke ich mit meiner Familie. Wir essen Brot mit Käse und trinken Tee. Um 8 Uhr fahre ich mit dem Bus zur Arbeit. Die Fahrt dauert ungefähr 30 Minuten.\n\nIch arbeite von Montag bis Freitag von 8:30 bis 17 Uhr. Meine Arbeit macht Spaß, aber manchmal ist sie anstrengend. In der Mittagspause esse ich mit meinen Kollegen in der Kantine. Wir sprechen über das Wochenende und lachen viel.\n\nNach der Arbeit fahre ich nach Hause. Am Nachmittag mache ich ein bisschen Sport. Ich gehe joggen oder ins Fitnessstudio. Danach helfe ich meiner Mutter in der Küche und wir kochen zusammen.\n\nAm Abend mache ich meine Hausaufgaben und lerne Deutsch. Ich schaue deutsche Videos und lese einfache Texte. Ich möchte in Deutschland studieren, weil die Universitäten sehr gut sind. Deshalb lerne ich jeden Tag zwei Stunden. Am Wochenende gehe ich mit Freunden ins Kino oder ins Café. Das ist mein Alltag und ich bin sehr zufrieden."}, {"t": "Meine Stadt", "b": "Ich komme aus Damanhur. Damanhur liegt im Norden von Ägypten und ist die Hauptstadt von Al-Buhaira. Es ist eine alte Stadt mit einer langen Geschichte. Ich wohne hier seit meiner Geburt und ich liebe meine Stadt sehr.\n\nDie Menschen in Damanhur sind sehr freundlich und hilfsbereit. In der Innenstadt gibt es viele Märkte und kleine Geschäfte. Dort kann man frisches Obst, Gemüse und Kleidung kaufen. Es gibt auch viele Cafés, wo die Leute Tee trinken und lange sprechen.\n\nDer Verkehr in Damanhur ist manchmal laut und voll. Viele Leute fahren mit dem Bus, Taxi oder Tuk-Tuk. Ich fahre oft mit dem Fahrrad, das ist billiger und schneller.\n\nAm liebsten mag ich die Ruhe am Abend und die Parks. Im Park kann man spazieren gehen und die Kinder können dort spielen. Meine Familie und ich gehen am Wochenende oft dorthin.\n\nIn der Zukunft wünsche ich mir mehr Parks, bessere Straßen und mehr Arbeitsplätze für junge Leute. Ich hoffe, dass Damanhur noch schöner und moderner wird, aber seine Tradition behält."}, {"t": "Meine Wohnung", "b": "Ich wohne in einer kleinen, aber sehr schönen Wohnung im dritten Stock. Die Wohnung hat zwei Zimmer, eine Küche und ein Bad: ein Wohnzimmer und ein Schlafzimmer. Das Wohnzimmer ist hell und modern. Es gibt ein großes graues Sofa, einen Holztisch und einen Fernseher. Die Wände sind weiß und an der Wand hängen viele Bilder.\n\nMein Schlafzimmer ist gemütlich. Dort habe ich ein Doppelbett, einen Schrank und einen Schreibtisch. Ich schlafe dort sehr gut und lerne auch am Schreibtisch Deutsch.\n\nDie Küche ist nicht sehr groß, aber praktisch. Sie ist gelb und weiß. Ich habe einen Kühlschrank, einen Herd und viele Schränke. Ich koche jeden Tag, weil ich gern frisch koche.\n\nDas Badezimmer ist sauber und hat eine Dusche. Außerdem habe ich einen kleinen Balkon mit Blumen. Ich sitze dort gern und trinke Kaffee.\n\nMeine Nachbarschaft ist ruhig und freundlich. In der Nähe gibt es einen Supermarkt und einen Park. Ich fühle mich in meiner Wohnung sehr wohl und glücklich. Das ist mein Lieblingsort. Ich möchte lange hier bleiben."}];
  function newText(o){
    o=o||{};
    return {
      id:o.id||("t_"+uid()), kind:"text",
      title:o.title||"Untitled", level:o.level||"A2", body:o.body||"",
      tr:o.tr||{},                       // sentence -> English, cached so it is asked once
      hl:o.hl||{},                       // word -> colour key, your own marks
      ts:o.ts||Date.now(), upd:o.upd||Date.now(), deleted:!!o.deleted
    };
  }
  function liveTexts(){ return texts.filter(function(t){ return !t.deleted; }); }

  function newNote(o){
    return {
      id:o.id||("n_"+uid()), kind:"note",
      title:o.title||"Note", summary:o.summary||"",
      sections:Array.isArray(o.sections)?o.sections:[],
      raw:o.raw||"", wordIds:Array.isArray(o.wordIds)?o.wordIds:[],
      lesson:!!o.lesson,
      ts:o.ts||Date.now(), upd:o.upd||Date.now(), deleted:!!o.deleted
    };
  }
  function liveNotes(){ return notes.filter(function(n){ return !n.deleted; }); }

  // one logged mistake from a practice session
  function newErr(o){
    return {
      id:o.id||("e_"+uid()), kind:"err",
      type:String(o.type||"other").toLowerCase(),
      word:String(o.word||""), wrong:String(o.wrong||""), right:String(o.right||""),
      ts:o.ts||Date.now(), upd:o.upd||Date.now()
    };
  }
  var ERRTYPES=["spelling","capitalisation","word order","case","verb form","gender","preposition","other"];
  // "Schlafen to Schlafen" and "LESEN to lesen" are not mistakes; they poisoned the drill
  function sameAnswer(a,b){
    return norm(String(a||"")).toLowerCase() === norm(String(b||"")).toLowerCase();
  }
  function logErr(o){
    if(sameAnswer(o&&o.wrong, o&&o.right)) return;    // no real difference
    var e=newErr(o);
    if(ERRTYPES.indexOf(e.type)===-1){
      var hit=ERRTYPES.filter(function(t){ return e.type.indexOf(t.split(" ")[0])>-1; })[0];
      e.type = hit || "other";
    }
    errs.push(e);
    if(errs.length>300) errs=errs.slice(-300);
  }
  function saveCfg(){
    try{ localStorage.setItem(CFGKEY, JSON.stringify(cfg)); }catch(e){}
  }
  function save(){ saveLocal(); queueSync(); }

  function newCard(o){
    o=o||{};
    return {
      id:o.id||uid(), cat:o.cat||"other", art:o.art||"", de:o.de||"", en:o.en||"",
      pl:o.pl||"", conj:o.conj||"", past:o.past||"", prep:o.prep||"",
      pattern:o.pattern||"", ex:o.ex||"", exEn:o.exEn||"",
      star:!!o.star, reps:o.reps||0, lapses:o.lapses||0,
      ease:typeof o.ease==="number"?o.ease:2.5, ivl:o.ivl||0,
      due:o.due||Date.now(), seen:o.seen||0,
      deleted:!!o.deleted, aiArt:o.aiArt||"", extra:o.extra||null, topic:o.topic||"",
      mine:o.mine||"", kasus:o.kasus||"",
      upd:o.upd||Date.now()
    };
  }
  function touch(c){ c.upd=Date.now(); }
  function live(){ return cards.filter(function(c){ return !c.deleted; }); }

  /* ============ SRS ============ */
  function status(c){ return !c.reps?"new":(c.ivl>=21?"learned":"learning"); }
  function dueCards(){ var n=Date.now(); return live().filter(function(c){ return c.due<=n; }); }
  function confetti(host){
    if(!host) return;
    if(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var cols=["#6f7bff","#4dd09a","#ffc53d","#ff6b6b","#4dd0e1"];
    for(var i=0;i<14;i++){
      (function(i){
        var d=document.createElement("i");
        d.className="conf";
        d.style.background=cols[i%cols.length];
        d.style.marginLeft=(Math.random()*180-90).toFixed(0)+"px";
        d.style.animationDelay=(Math.random()*0.25).toFixed(2)+"s";
        host.appendChild(d);
        setTimeout(function(){ if(d.parentNode) d.parentNode.removeChild(d); }, 1600);
      })(i);
    }
  }

  var lastGrade=null;
  function grade(c,g){
    lastGrade={ id:c.id, g:g,
      prev:{ reps:c.reps, lapses:c.lapses, ease:c.ease, ivl:c.ivl, due:c.due, seen:c.seen, upd:c.upd },
      at:Date.now() };
    if(g===0){ c.lapses++; c.ease=Math.max(1.3,c.ease-0.2); c.ivl=0; c.due=Date.now()+600000; }
    else if(g===1){ c.ease=Math.max(1.3,c.ease-0.15); c.ivl=c.reps?Math.max(1,Math.round(c.ivl*1.2)):1; c.due=Date.now()+c.ivl*DAY; }
    else{
      c.ease=Math.min(2.8,c.ease+0.1);
      if(!c.reps) c.ivl=1; else if(c.reps===1) c.ivl=3; else c.ivl=Math.max(1,Math.round(c.ivl*c.ease));
      c.due=Date.now()+c.ivl*DAY;
    }
    c.reps++; c.seen=Date.now(); touch(c); markDay(); save();
    gradedToday++; saveDay();
  }

  function undoGrade(){
    if(!lastGrade) return false;
    var c=cards.filter(function(x){ return x.id===lastGrade.id; })[0];
    if(!c) return false;
    var p=lastGrade.prev;
    c.reps=p.reps; c.lapses=p.lapses; c.ease=p.ease; c.ivl=p.ivl; c.due=p.due; c.seen=p.seen;
    touch(c);
    if(gradedToday>0){ gradedToday--; saveDay(); }
    lastGrade=null; save();
    return true;
  }

  // a study day counts once; a gap of more than one day resets it
  function dayKey(t){ var d=new Date(t||Date.now()); return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate(); }
  var gradedToday=0, gradedDay="";
  function loadDay(){
    try{
      var o=JSON.parse(localStorage.getItem("gvt-day")||"{}");
      if(o && o.d===dayKey()){ gradedToday=o.n||0; gradedDay=o.d; }
      else { gradedToday=0; gradedDay=dayKey(); }
    }catch(e){ gradedToday=0; gradedDay=dayKey(); }
  }
  function saveDay(){
    if(gradedDay!==dayKey()){ gradedDay=dayKey(); gradedToday=1; }
    try{ localStorage.setItem("gvt-day", JSON.stringify({ d:gradedDay, n:gradedToday })); }catch(e){}
  }

  function markDay(){
    var today=dayKey();
    if(lastDay===today) return;
    var y=dayKey(Date.now()-86400000);
    streak = (lastDay===y) ? streak+1 : 1;
    lastDay=today;
  }

  /* ============ Supabase sync ============ */
  function sbOn(){ return !!(cfg.url && cfg.key && auth.token); }
  function signedIn(){ return !!auth.token; }
  function sbUrl(path){ return cfg.url.replace(/\/+$/,"")+"/rest/v1/"+path; }
  function authUrl(path){ return cfg.url.replace(/\/+$/,"")+"/auth/v1/"+path; }
  function fnUrl(){ return cfg.url.replace(/\/+$/,"")+"/functions/v1/gemini"; }

  function sbHeaders(extra){
    var h={ "apikey":cfg.key, "Content-Type":"application/json" };
    if(auth.token) h["Authorization"]="Bearer "+auth.token;
    if(extra) Object.keys(extra).forEach(function(k){ h[k]=extra[k]; });
    return h;
  }

  function saveAuth(){
    try{ localStorage.setItem(AUTHKEY, JSON.stringify(auth)); }catch(e){}
  }
  function loadAuth(){
    try{
      var raw=localStorage.getItem(AUTHKEY);
      if(raw){ var a=JSON.parse(raw); if(a&&a.token) auth=a; }
    }catch(e){}
  }
  function clearAuth(){
    auth={ token:"", refresh:"", exp:0, uid:"", email:"" };
    try{ localStorage.removeItem(AUTHKEY); }catch(e){}
  }
  function readJwt(t){
    try{
      var b=t.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");
      while(b.length%4) b+="=";
      return JSON.parse(decodeURIComponent(escape(atob(b))));
    }catch(e){ return null; }
  }
  function takeSession(j){
    if(!j || !j.access_token) return false;
    auth.token=j.access_token;
    auth.refresh=j.refresh_token||auth.refresh;
    auth.exp=Date.now()+((j.expires_in||3600)*1000);
    var p=readJwt(j.access_token);
    auth.uid=(j.user&&j.user.id)||(p&&p.sub)||auth.uid;
    auth.email=(j.user&&j.user.email)||auth.email;
    saveAuth();
    return true;
  }

  function signIn(email, password){
    return fetch(authUrl("token?grant_type=password"), {
      method:"POST", headers:{ "apikey":cfg.key, "Content-Type":"application/json" },
      body: JSON.stringify({ email:email, password:password })
    }).then(function(r){
      return r.json().then(function(j){
        if(!r.ok) throw new Error((j&&(j.error_description||j.msg||j.message))||("HTTP "+r.status));
        if(!takeSession(j)) throw new Error("no session returned");
        return j;
      });
    });
  }
  function signOut(){
    var t=auth.token;
    clearAuth();
    if(t){
      fetch(authUrl("logout"), { method:"POST", headers:{ "apikey":cfg.key, "Authorization":"Bearer "+t } })
        .catch(function(){});
    }
  }
  var refreshing=null;
  function refreshSession(){
    if(!auth.refresh) return Promise.reject(new Error("no refresh token"));
    if(refreshing) return refreshing;
    refreshing = fetch(authUrl("token?grant_type=refresh_token"), {
      method:"POST", headers:{ "apikey":cfg.key, "Content-Type":"application/json" },
      body: JSON.stringify({ refresh_token:auth.refresh })
    }).then(function(r){
      return r.json().then(function(j){
        if(!r.ok || !takeSession(j)) throw new Error("refresh failed");
        return j;
      });
    }).then(function(j){ refreshing=null; return j; },
            function(e){ refreshing=null; clearAuth(); throw e; });
    return refreshing;
  }
  // any call that needs the user's token: refresh first if it is about to expire,
  // and retry once if the server still says the token is stale
  function authFetch(url, opts, retried){
    opts=opts||{};
    var go=function(){
      var o={};
      Object.keys(opts).forEach(function(k){ o[k]=opts[k]; });
      o.headers=sbHeaders(opts.headers||{});
      return fetch(url, o).then(function(r){
        if((r.status===401 || r.status===403) && !retried && auth.refresh){
          return refreshSession().then(function(){ return authFetch(url, opts, true); });
        }
        return r;
      });
    };
    if(auth.token && auth.exp && Date.now() > auth.exp-60000 && auth.refresh && !retried){
      return refreshSession().then(go, go);
    }
    return go();
  }

  // the session is gone. keep every local row, stop the loop, and say so plainly.
  var dead=false;
  function sessionExpired(){
    if(dead) return;
    dead=true;
    clearTimeout(syncTimer);
    clearAuth();                              // local cards, notes and texts are untouched
    showDeadBanner();
    syncNote("bad", "Session expired — your work is saved on this device only");
    if(!$("s-setup").classList.contains("hide")) renderSetup();
  }
  function showDeadBanner(){
    if($("deadbar")) return;
    var bar=document.createElement("div");
    bar.id="deadbar"; bar.className="deadbar";
    var t=document.createElement("span");
    t.textContent="Session expired. Nothing is syncing — your words are safe on this device.";
    bar.appendChild(t);
    var b=document.createElement("button");
    b.textContent="Sign in";
    b.addEventListener("click", function(){ go("setup"); });
    bar.appendChild(b);
    document.body.appendChild(bar);
    document.body.classList.add("hasdead");
  }
  function clearDeadBanner(){
    dead=false;
    var b=$("deadbar"); if(b) b.remove();
    document.body.classList.remove("hasdead");
  }

  function syncNote(state, msg){
    var n=$("sync-note"); if(!n) return;
    n.className="syncnote"+(state?" "+state:"");
    n.textContent = msg || (
      state==="on" ? "Synced — opens on any device" :
      state==="off" ? "Not signed in — sign in from Settings to sync" :
      state==="bad" ? "Sync problem — check Settings" : ""
    );
  }

  function queueSync(){
    if(dead || !sbOn()) return;              // a dead session must not keep retrying
    clearTimeout(syncTimer);
    syncTimer=setTimeout(function(){ doSync(); }, 1500);
  }

  // Incremental sync.
  // Pull: only rows the server changed after the newest updated_at we have seen.
  // Push: only local rows whose upd is newer than our last successful push.
  // A soft-deleted row still travels, otherwise the other device never learns of it;
  // rows deleted more than a week ago are removed on the server instead.
  var SYNCKEY="gvt-sync-v1";
  var syncState={ pulledTo:"", pushedAt:0, purgedOn:"" };
  try{
    var sp=JSON.parse(localStorage.getItem(SYNCKEY)||"{}");
    if(sp && typeof sp==="object"){
      syncState.pulledTo = typeof sp.pulledTo==="string" ? sp.pulledTo : "";
      syncState.pushedAt = sp.pushedAt||0;
      syncState.purgedOn = sp.purgedOn||"";
    }
  }catch(e){}
  function saveSyncState(){
    try{ localStorage.setItem(SYNCKEY, JSON.stringify(syncState)); }catch(e){}
  }
  function allLocal(){ return cards.concat(notes, texts, errs); }

  function applyRow(row, acc){
    var d = row && row.data; if(!d || !d.id) return;
    var upd = row.updated_at || d.upd;

    function merge(list, maker){
      var inc=maker(d); inc.upd=upd;
      var mine=list.filter(function(x){ return x.id===inc.id; })[0];
      if(!mine){ list.push(inc); acc.changed=true; return; }
      if(inc.upd>mine.upd){
        for(var k in inc) if(Object.prototype.hasOwnProperty.call(inc,k)) mine[k]=inc[k];
        acc.changed=true;
      }else if(mine.upd>inc.upd){ acc.toPush.push(mine); }
    }

    if(d.kind==="note") return merge(notes, newNote);
    if(d.kind==="text") return merge(texts, newText);
    if(d.kind==="err"){
      var re=newErr(d); re.upd=upd;
      if(!errs.filter(function(x){ return x.id===re.id; })[0]){ errs.push(re); acc.changed=true; }
      return;
    }
    merge(cards, newCard);
  }

  function doSync(quiet, full){
    if(!sbOn() || syncing) return Promise.resolve();
    syncing=true;
    if(!quiet) syncNote("", "Syncing…");

    var incremental = !full && !!syncState.pulledTo;
    var q = "cards?select=id,data,updated_at&order=updated_at.asc";
    if(incremental) q += "&updated_at=gt."+encodeURIComponent(syncState.pulledTo);

    return authFetch(sbUrl(q))
      .then(function(r){
        if(!r.ok){ var e1=new Error("read "+r.status); e1.status=r.status; throw e1; }
        return r.json();
      })
      .then(function(rows){
        var acc={ changed:false, toPush:[] };
        (rows||[]).forEach(function(row){ applyRow(row, acc); });

        // remember how far the server has been read
        (rows||[]).forEach(function(row){
          if(row.updated_at && row.updated_at>syncState.pulledTo) syncState.pulledTo=row.updated_at;
        });

        // anything changed here since the last successful push
        var since=syncState.pushedAt;
        allLocal().forEach(function(x){
          if((x.upd||0)>since && acc.toPush.indexOf(x)===-1) acc.toPush.push(x);
        });

        if(errs.length>300) errs=errs.slice(-300);
        dropOldDeleted();

        if(!acc.toPush.length){
          saveSyncState();
          if(acc.changed){ saveLocal(); refresh(); }
          return null;
        }

        var maxUpd=since;
        var body=acc.toPush.map(function(c){
          if((c.upd||0)>maxUpd) maxUpd=c.upd||0;
          var row={ id:c.id, data:c, updated_at:c.upd };
          if(auth.uid) row.user_id=auth.uid;   // else the column default auth.uid() applies
          return row;
        });
        return authFetch(sbUrl("cards?on_conflict=id"), {
          method:"POST",
          headers:{ "Prefer":"resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify(body)
        }).then(function(r){
          if(!r.ok){ var e2=new Error("write "+r.status); e2.status=r.status; throw e2; }
          syncState.pushedAt=maxUpd;
          saveSyncState();
          if(acc.changed){ saveLocal(); refresh(); }
          return null;
        });
      })
      .then(function(){
        syncing=false; lastPull=Date.now(); syncNote("on");
        if(!syncedOnce){ syncedOnce=true; seedTexts(); }   // safe to seed now
        purgeDeleted();
      })
      .catch(function(e){
        syncing=false;
        if(e && (e.status===401 || e.status===403)){ sessionExpired(); return; }
        // an incremental pull that fails gets one full retry before we complain
        if(incremental && !full){
          syncState.pulledTo="";
          return doSync(quiet, true);
        }
        syncNote("bad", "Sync failed — "+(e&&e.message?e.message:"check Settings"));
      });
  }

  // a row deleted over a week ago has reached every device; drop it here
  // one-off: clear the entries the old rule let through
  function cleanErrLog(){
    var before=errs.length;
    errs=errs.filter(function(e){ return !sameAnswer(e.wrong, e.right); });
    var gone=before-errs.length;
    if(gone) save();
    return gone;
  }

  function dropOldDeleted(){
    var cut=Date.now()-7*DAY, n=0;
    function sweep(list){
      for(var i=list.length-1;i>=0;i--){
        if(list[i].deleted && (list[i].upd||0)<cut){ list.splice(i,1); n++; }
      }
    }
    sweep(cards); sweep(notes); sweep(texts);
    if(n) saveLocal();
  }

  // and remove it on the server, once a day at most
  function purgeDeleted(){
    if(!sbOn()) return;
    var today=dayKey();
    if(syncState.purgedOn===today) return;
    syncState.purgedOn=today; saveSyncState();
    var cut=new Date(Date.now()-7*DAY).toISOString();
    authFetch(sbUrl("cards?updated_at=lt."+encodeURIComponent(cut)+"&data->>deleted=eq.true"), {
      method:"DELETE",
      headers:{ "Prefer":"return=minimal" }
    }).catch(function(){});
  }

  function refresh(){
    if(!$("s-home").classList.contains("hide")) renderHome();
    else if(!$("s-vocab").classList.contains("hide")) renderVocab();
  }

  /* ============ Gemini ============ */
  function gOn(){ return !!(auth.token && cfg.model); }

  // the AI key lives inside the Edge Function; the page never sees it
  // Gemini free allows 15 requests a minute, Groq 10. Past that they queue rather than
  // refuse, which is what a 25 second wait looks like from here. So count them ourselves.
  var callLog=[];
  function notePerMin(){
    var cut=Date.now()-60000;
    callLog=callLog.filter(function(t){ return t>cut; });
    return callLog.length;
  }
  function waitHint(){
    var n=notePerMin();
    if(n<12) return "";
    var oldest=callLog[0]||Date.now();
    var secs=Math.max(1, Math.ceil((oldest+60000-Date.now())/1000));
    return n+" requests in the last minute. The free limit is 15, so this may queue. "
         + "Waiting about "+secs+"s would be quicker.";
  }

  var lastMs=0;
  var FN_TIMEOUT=45000;   // past this the request is not coming back; free the app
  function fnCall(body, opts){
    callLog.push(Date.now());
    var t0=Date.now();
    opts=opts||{};
    var ctl=null, timer=null, timedOut=false, signal=opts.signal;
    if(!signal && typeof AbortController==="function"){
      ctl=new AbortController(); signal=ctl.signal;
      timer=setTimeout(function(){ timedOut=true; try{ ctl.abort(); }catch(e){} }, FN_TIMEOUT);
    }
    function stopTimer(){ if(timer){ clearTimeout(timer); timer=null; } }
    return authFetch(fnUrl(), {
      method:"POST",
      body: JSON.stringify(body),
      signal: signal
    }).then(function(r){
      return r.json().catch(function(){ return null; }).then(function(j){
        if(!r.ok){
          var m = (j && (j.error && (j.error.message||j.error) || j.message)) || ("HTTP "+r.status);
          var err=new Error(typeof m==="string"?m:("HTTP "+r.status));
          err.status=r.status;
          try{ err.retryAfter=r.headers.get("retry-after")||""; }catch(e){}
          throw err;
        }
        lastMs=Date.now()-t0;
        return j;
      });
    }).then(function(j){ stopTimer(); return j; }, function(e){
      stopTimer();
      if(timedOut) throw new Error("No answer after "+Math.round(FN_TIMEOUT/1000)+"s. The free tier is busy … try again.");
      throw e;
    });
  }

  function gCall(contents, opts){
    opts=opts||{};
    var body={ model:(opts.model||cfg.model), contents:contents };
    var gc={};
    if(opts.json) gc.responseMimeType="application/json";
    if(typeof opts.temp==="number") gc.temperature=opts.temp;
    if(Object.keys(gc).length) body.generationConfig=gc;

    return fnCall(body, opts).then(function(j){
      var cand = j && j.candidates && j.candidates[0];
      var parts = cand && cand.content && cand.content.parts;
      var txt = (parts||[]).map(function(p){ return p.text||""; }).join("");
      if(!txt) throw new Error("empty answer");
      return txt;
    });
  }
  function gJson(prompt, opts){
    opts=opts||{}; opts.json=true; if(typeof opts.temp!=="number") opts.temp=0.2;
    return gCall([{ parts:[{text:prompt}] }], opts).then(function(t){
      try{ return JSON.parse(t); }
      catch(e){
        var m=t.match(/\{[\s\S]*\}/);
        if(m){ try{ return JSON.parse(m[0]); }catch(e2){} }
        throw new Error("unreadable answer");
      }
    });
  }
  // biggest model first: "120b" beats "27b" beats "7b"; unknown sizes last
  // model names no longer carry a size, so there is no second model to choose:
  // the function decides the provider and the user picks the model in Settings
  function knownModels(){
    try{ return JSON.parse(localStorage.getItem("gvt-models")||"[]"); }catch(e){ return []; }
  }
  function bySize(a,b){
    var n=function(x){ var m=String(x).match(/(\d+(?:\.\d+)?)\s*b\b/i); return m?parseFloat(m[1]):-1; };
    return n(b)-n(a) || String(a).localeCompare(String(b));
  }
  function listModels(){
    return fnCall({ action:"listModels" }).then(function(j){
      var raw = Array.isArray(j) ? j
              : (j && (j.models || j.data || j.names)) || [];
      var out = raw.map(function(m){
        var n = typeof m==="string" ? m : (m.name || m.model || m.id || "");
        return String(n).replace(/^models\//,"");
      }).filter(function(n){ return n && !/embedding|aqa|imagen|veo/i.test(n); });
      if(!out.length){
        var peek="";
        try{ peek=JSON.stringify(j).slice(0,160); }catch(e){ peek=String(j).slice(0,160); }
        var err=new Error("the function returned no model names — it sent: "+peek);
        err.noModels=true; throw err;
      }
      try{ localStorage.setItem("gvt-models", JSON.stringify(out)); }catch(e){}
      return out;
    });
  }

  // the function names the provider and model itself, so repeat what it said
  function rateMsg(e){
    if(!e || e.status!==429) return "";
    var msg=String(e.message||"").trim();
    var secs=parseInt(e.retryAfter,10);
    var when = secs>0 ? (secs>90 ? "Try again in "+Math.ceil(secs/60)+" min."
                                 : "Try again in "+secs+"s.")
                      : "Wait a minute and try again.";
    return (msg ? "Rate limit reached — "+msg+". " : "Rate limit reached. ") + when;
  }
  function gErr(e){
    var r=rateMsg(e); if(r) return r;
    var m=e&&e.message?e.message:"";
    if(e&&e.status===429) return "Rate limit reached. Wait a minute and try again.";
    if(e&&e.status===502) return "Both AI models failed upstream. Try again, or pick another model.";
    if(e&&e.status===401) return "Signed out. Sign in again from Settings.";
    if(e&&e.status===403) return "That account is not allowed to use the AI endpoint.";
    if(e&&e.status===404) return "Model not found. Pick another one in Settings.";
    if(/Failed to fetch|NetworkError/i.test(m)) return "No connection.";
    return m || "Request failed.";
  }

  // wake the Edge Function and fill in the model on a fresh device.
  // listModels touches the function but not the AI itself, so it costs no AI quota.
  var warmed=false;
  function warmUp(){
    if(warmed || !signedIn()) return;
    warmed=true;
    if(cfg.model && knownModels().length) return;   // already known — do not spend a request
    listModels().then(function(names){
      if(!names.length) return;
      names.sort(bySize);
      if(!cfg.model || names.indexOf(cfg.model)===-1){
        cfg.model=names[0]; saveCfg();
        var sel=$("g-model");
        if(sel && !sel.querySelector('option[value="'+cfg.model+'"]')){
          var o=document.createElement("option"); o.value=cfg.model; o.textContent=cfg.model; sel.appendChild(o);
          sel.value=cfg.model;
        }
        var fa=$("f-ai"); if(fa) fa.style.display=gOn()?"":"none";
      }
    }).catch(function(){ warmed=false; });
  }

  /* ============ speech (browser, no key) ============ */
  function speak(text){
    if(!window.speechSynthesis || !text) { toast("No speech on this device"); return; }
    try{
      var u=new SpeechSynthesisUtterance(String(text).slice(0,500));
      u.lang="de-DE"; u.rate=0.9;
      var vs=window.speechSynthesis.getVoices()||[];
      var de=vs.filter(function(v){ return /^de/i.test(v.lang); })[0];
      if(de) u.voice=de;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    }catch(e){}
  }
  if(window.speechSynthesis) window.speechSynthesis.getVoices();

  /* ============ nav ============ */
  var navBack=false, navDepth=0;  // navBack: replaying an entry. navDepth: how deep we are
  function go(v, opts){
    opts=opts||{};
    if(!navBack && window.history && history.pushState){
      var cur = history.state && history.state.v;
      if(opts.replace || cur===undefined){
        try{ history.replaceState({v:v, w:wordId}, ""); }catch(e){}
      }else if(cur!==v || (v==="word" && history.state.w!==wordId)){
        try{ history.pushState({v:v, w:wordId}, ""); navDepth++; }catch(e){}
      }
    }
    return render(v);
  }
  // where you were on each screen, so coming back does not mean scrolling again
  var scrollMem={}, curKey="home";
  function viewKey(v){ return v==="text" ? "text:"+textId : (v==="word" ? "word:"+wordId : v); }

  function closeWordPop(){
    document.querySelectorAll(".wpop").forEach(function(x){ x.remove(); });
  }
  document.addEventListener("keydown", function(e){
    if(e.key==="Escape" || e.key==="Esc") closeWordPop();
  });

  function render(v){
    closeWordPop();                              // never let it float over the next screen
    hideUndo();
    scrollMem[curKey] = window.scrollY || 0;     // remember the screen we are leaving
    var key = viewKey(v);
    ["home","add","form","study","ai","vocab","word","notes","weak","setup","texte","text","textedit","verbs"].forEach(function(n){
      $("s-"+n).classList.toggle("hide", n!==v);
    });
    var fb=$("fab");
    if(fb) fb.classList.toggle("hide", v==="ai" || v==="add" || v==="form" || v==="study"
                                   || v==="text" || v==="textedit" || v==="setup");
    if(v==="home") renderHome();
    if(v==="vocab") renderVocab();
    if(v==="add"){
      warmUp();
      paintKind();
      var qb=$("q-word");
      if(qb && !navBack) setTimeout(function(){ try{ qb.focus(); }catch(e){} }, 60);
    }
    if(v==="study") renderStudy();
    if(v==="ai"){ warmUp(); renderAI(); }
    if(v==="word") renderWord();
    if(v==="notes") renderNotes();
    if(v==="weak") renderWeak();
    if(v==="verbs") renderVerbs();
    if(v==="setup") renderSetup();
    if(v==="texte") renderTexte();
    if(v==="text") renderText();
    if(v!=="text"){ stopSay(); marking=false; document.body.classList.remove("marking"); }
    paintNav(v);

    curKey=key;
    var y = scrollMem[key] || 0;
    // the section has just been drawn, so wait a frame before putting it back
    requestAnimationFrame(function(){
      requestAnimationFrame(function(){ window.scrollTo(0, y); });
    });
  }

  // the form belongs to Add; Weak spots and Settings hang off Home
  var NAVOF={ home:"home", add:"add", form:"add", study:"study", ai:"ai",
              vocab:"vocab", word:"vocab", notes:"home", weak:"home", setup:"home",
              texte:"texte", text:"texte", textedit:"texte" };
  function paintNav(v){
    var tab=NAVOF[v]||"";
    var nf=$("nav-first");
    if(nf){
      var canBack = v!=="home" && navDepth>0;
      nf.setAttribute("data-tab", canBack ? "" : "home");
      nf.innerHTML = canBack ? "<i>‹</i><span>Back</span>" : "<i>⌂</i><span>Home</span>";
      nf.setAttribute("data-go", canBack ? "" : "home");
      nf.dataset.back = canBack ? "1" : "";
    }
    document.querySelectorAll(".nav button").forEach(function(b){
      b.classList.toggle("on", b.getAttribute("data-tab")===tab);
    });
    var d=dueCards().length, n=$("nav-due");
    if(n){ n.textContent=d>99?"99+":d; n.classList.toggle("hide", d===0); }
  }
  document.addEventListener("click", function(e){
    var nb=e.target.closest("#nav-first");
    if(nb && nb.dataset.back==="1"){ history.back(); return; }
    var b=e.target.closest("[data-go]");
    if(b && b.getAttribute("data-go")){
      var to=b.getAttribute("data-go");
      if(to==="notes") noteId=null;
      // a ‹ goes back through history so the stack does not grow
      if(b.classList.contains("back") && navDepth>0) history.back();
      else go(to);
    }
  });
  on("nav-ai", "click", function(){ chatCtx=null; go("ai"); });

  /* ============ home ============ */
  // count a number up rather than snapping to it
  function countTo(el, to){
    if(!el) return;
    var from=parseInt(el.textContent,10); if(isNaN(from)) from=0;
    if(from===to || Math.abs(to-from)>400){ el.textContent=to; return; }
    var t0=null, dur=520;
    function step(ts){
      if(t0===null) t0=ts;
      var k=Math.min(1,(ts-t0)/dur);
      k = 1-Math.pow(1-k,3);
      el.textContent = Math.round(from+(to-from)*k);
      if(k<1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function renderHome(){
    var L=live(), d=dueCards().length;
    countTo($("st-total"), L.length);
    countTo($("st-due"), d);
    var learned=L.filter(function(c){ return status(c)==="learned"; }).length;
    countTo($("st-learned"), learned);
    var tl=$("tile-learned");
    if(tl){
      tl.classList.toggle("hide", learned===0);
      var ss=document.querySelector(".stats");
      if(ss) ss.classList.toggle("two", learned===0);
    }
    paintNav("home");

    var learned=L.filter(function(c){ return status(c)==="learned"; }).length;
    var pct = L.length ? Math.round(learned/L.length*100) : 0;
    var fill=$("prog-fill"); if(fill) fill.style.width=pct+"%";
    var fg=$("ring-fg");
    if(fg){
      var C=2*Math.PI*24;                       // the circle's circumference
      fg.setAttribute("stroke-dasharray", C.toFixed(1));
      fg.style.strokeDashoffset = C;            // start empty, then fill
      requestAnimationFrame(function(){
        requestAnimationFrame(function(){ fg.style.strokeDashoffset = C*(1-pct/100); });
      });
    }
    countTo($("ring-pc"), pct);
    var rt=$("ring-today");
    if(rt){
      rt.textContent = gradedToday
        ? gradedToday+" reviewed today"
        : (dueCards().length ? "nothing reviewed yet today" : "");
    }
    var rp=$("ring-pc");
    if(rp) setTimeout(function(){ rp.textContent=pct+"%"; }, 560);
    var pl=$("prog-left");
    if(pl) pl.innerHTML = L.length ? ("<b>"+learned+"</b> of "+L.length+" learned") : "No words yet";

    var sw=$("streak-wrap");
    if(sw){
      sw.innerHTML="";
      var today=dayKey(), y=dayKey(Date.now()-86400000);
      var alive = lastDay===today || lastDay===y;
      if(streak>0 && alive){
        var chip=document.createElement("div");
        chip.className="streak";
        var fl=document.createElement("span");
        fl.className="fl"; fl.textContent="🔥";
        chip.appendChild(fl);
        chip.appendChild(document.createTextNode(
          streak+" day"+(streak===1?"":"s")+" in a row"
          + (lastDay===today ? " · done today" : " · keep it alive")));
        sw.appendChild(chip);
      }
    }

    var tt=$("t-texts"); if(tt) tt.textContent=liveTexts().length||"";
    var tn=$("t-notes"); if(tn) tn.textContent=liveNotes().length||"";
    var tw=$("t-weak");  if(tw) tw.textContent=errs.length||"";
    var tv=$("t-verbs");
    if(tv){                                   // how many of these verbs you already hold
      var have={}; live().forEach(function(c){ have[fold(c.de)]=1; });
      var got=0, tot=0;
      ["dat","both","akk"].forEach(function(k){
        VERB_LISTS[k].items.forEach(function(it){
          tot++; if(have[fold(it[0])]||have[fold(it[0].replace(/^sich\s+/,""))]) got++;
        });
      });
      tv.textContent=got+"/"+tot;
    }

    // one clear next action
    var cta=$("cta-study"), main=$("cta-main"), sub=$("cta-sub");
    if(cta){
      if(d){
        cta.classList.remove("hide");
        main.textContent="Study "+d+" card"+(d===1?"":"s");
        sub.textContent="due now · about "+Math.max(1,Math.round(d*0.6))+" min";
      }else if(!L.length){
        cta.classList.remove("hide");
        main.textContent="Add your first word";
        sub.textContent="type it and the rest fills itself in";
      }else{
        cta.classList.remove("hide");
        main.textContent="Nothing due";
        sub.textContent="add a word, or review ahead";
      }
    }
    if(!sbOn()) syncNote("off");
  }
  on("cta-study", "click", function(){
    if(!live().length) go("add");
    else go("study");
  });

  on("sync-now", "click", function(){
    if(!sbOn()){ toast("Set up sync in Settings first"); return; }
    doSync();
  });
  window.addEventListener("focus", function(){
    if(sbOn() && Date.now()-lastPull > 20000) doSync(true);
  });

  /* ============ weak spots ============ */
  function byType(){
    var m={};
    errs.forEach(function(e){ m[e.type]=(m[e.type]||0)+1; });
    return Object.keys(m).map(function(t){ return {type:t, n:m[t]}; })
                 .sort(function(a,b){ return b.n-a.n; });
  }
  function troubleWords(){
    var m={};
    errs.forEach(function(e){
      var w=norm(e.word); if(!w) return;
      m[w]=m[w]||{word:w, chat:0, lapses:0};
      m[w].chat++;
    });
    live().forEach(function(c){
      if(!c.lapses) return;
      var w=c.de;
      m[w]=m[w]||{word:w, chat:0, lapses:0};
      m[w].lapses=c.lapses;
    });
    return Object.keys(m).map(function(k){ return m[k]; })
      .map(function(x){ x.score=x.chat*2+x.lapses; return x; })
      .filter(function(x){ return x.score>0; })
      .sort(function(a,b){ return b.score-a.score; })
      .slice(0,12);
  }

  function renderWeak(){
    var b=$("weak-body");
    var types=byType(), words=troubleWords();

    if(!errs.length && !words.length){
      b.innerHTML='<div class="empty">Nothing logged yet.<br><br>'
        + 'Practise with the AI and every mistake you make is recorded here, '
        + 'grouped by what kind of mistake it was.</div>'
        + '<button class="btn pri" id="w-go" style="margin-top:4px">Start practising</button>';
      var g=$("w-go"); if(g) g.addEventListener("click", function(){ chatCtx=null; go("ai"); });
      return;
    }

    var h="";
    if(types.length){
      var max=types[0].n;
      h+='<div class="wsec"><h3>What you get wrong most</h3>';
      types.forEach(function(t){
        h+='<div class="wbar"><span class="wlab">'+esc(t.type)+'</span>'
         + '<span class="wtrack"><i style="width:'+Math.round(t.n/max*100)+'%"></i></span>'
         + '<span class="wn">'+t.n+'</span></div>';
      });
      h+='</div>';
    }
    if(words.length){
      h+='<div class="wsec"><h3>Words that keep catching you</h3><div class="chips">';
      words.forEach(function(w){
        h+='<span class="chip">'+esc(w.word)+' <em>'+(w.chat+w.lapses)+'</em></span>';
      });
      h+='</div></div>';
    }

    var recent=errs.slice(-15).reverse();
    if(recent.length){
      h+='<div class="wsec"><h3>Recent mistakes</h3><div class="rows">';
      recent.forEach(function(e){
        h+='<div class="rw"><span class="tx"><b>'
         + (e.wrong?esc(e.wrong)+' → '+esc(e.right||"?"):esc(e.word||e.type))
         + '</b><span>'+esc(e.type)+'</span></span></div>';
      });
      h+='</div></div>';
    }

    h+='<button class="btn pri" id="w-drill" style="margin-top:14px">✦ Drill my weak spots</button>';
    b.innerHTML=h;

    on("w-drill", "click", function(){
      if(!gOn()){ toast(signedIn()?"Choose a model in Settings":"Sign in from Settings"); return; }
      var top=types.slice(0,3).map(function(t){ return t.type; });
      var ws=words.slice(0,8).map(function(w){ return w.word; });
      chatCtx=null; chat=[]; go("ai");
      var p="Drill me only on my weak points.\n"
          + (top.length ? "My most frequent error types are: "+top.join(", ")+".\n" : "")
          + (ws.length ? "Words I keep getting wrong: "+ws.join(", ")+".\n" : "")
          + "Give me ONE short exercise at a time that targets one of these. "
          + "No vocabulary help. Wait for my answer, then correct it strictly. "
          + "Start with my most frequent error type.";
      setTimeout(function(){ send(p); }, 60);
    });
  }

  on("weak-clear", "click", function(){
    if(!errs.length){ toast("Nothing to clear"); return; }
    if(!window.confirm("Clear the mistake log? Your vocabulary is not affected.")) return;
    errs.forEach(function(e){ e.deleted=true; });
    errs=[]; saveLocal(); toast("Cleared"); renderWeak(); renderHome();
  });

  function showVocab(t, st){
    tab=t||"all"; statusFilter=st||"";
    document.querySelectorAll(".tab").forEach(function(x){
      x.classList.toggle("on", x.getAttribute("data-t")===tab);
    });
    var sb=$("search"); if(sb) sb.value="";
    go("vocab");
  }
  on("tile-all", "click", function(){ showVocab("all",""); });
  on("tile-due", "click", function(){ go("study"); });
  on("tile-learned", "click", function(){ showVocab("all","learned"); });

  /* ============ settings ============ */
  function renderSetup(){
    $("sb-url").value=cfg.url; $("sb-key").value=cfg.key;
    $("lvl2").value=level;
    paintAccount();
    if(cfg.model){
      var sel=$("g-model");
      if(!sel.querySelector('option[value="'+cfg.model+'"]')){
        var o=document.createElement("option");
        o.value=cfg.model;
        o.textContent=cfg.model+"  (saved — not yet checked)";
        sel.appendChild(o);
      }
      sel.value=cfg.model;
      if(!modelsLoaded){
        $("g-stat").textContent="This is the model saved on this device. Press Load models to see what the server actually offers.";
        $("g-stat").className="qstat";
      }
    }
  }
  var modelsLoaded=false;
  function paintAccount(){
    var inB=signedIn();
    $("acct-in").classList.toggle("hide", !inB);
    $("acct-out").classList.toggle("hide", inB);
    if(inB){
      $("au-who").innerHTML='<b>'+esc(auth.email||"signed in")+'</b><span>'
        + (dead ? "Session expired — sign in again to resume syncing"
                : "Your words sync to this account")+'</span>';
    }
  }

  function doSignIn(){
    var em=norm($("au-email").value), pw=$("au-pass").value;
    if(!em||!pw){ $("au-stat").textContent="Enter your email and password."; $("au-stat").className="qstat err"; return; }
    var btn=$("au-in"); btn.disabled=true; btn.textContent="Signing in…";
    $("au-stat").textContent=""; $("au-stat").className="qstat";
    signIn(em, pw)
      .then(function(){
        $("au-pass").value="";
        clearDeadBanner();                    // a fresh session revives syncing
        paintAccount(); saveLocal();
        toast("Signed in");
        doSync();
        return listModels().then(function(names){
          if(!names.length) return;
          var sel=$("g-model"); sel.innerHTML="";
          names.sort(bySize);
          names.forEach(function(n){
            var o=document.createElement("option"); o.value=n; o.textContent=n; sel.appendChild(o);
          });
          if(!cfg.model || names.indexOf(cfg.model)===-1){ cfg.model=names[0]; saveCfg(); }
          sel.value=cfg.model;
          modelsLoaded=true;
          $("g-stat").textContent=names.length+" model"+(names.length===1?"":"s")+" from the server. "+cfg.model+" selected.";
          $("g-stat").className="qstat ok";
        }).catch(function(){});
      })
      .catch(function(e){
        var m=(e&&e.message)||"Sign-in failed";
        if(/invalid/i.test(m)) m="Email or password is wrong.";
        $("au-stat").textContent=m; $("au-stat").className="qstat err";
      })
      .then(function(){ btn.disabled=false; btn.textContent="Sign in"; });
  }
  on("au-in", "click", doSignIn);
  on("au-pass", "keydown", function(e){ if(e.key==="Enter"){ e.preventDefault(); doSignIn(); } });

  on("au-out", "click", function(){
    if(!window.confirm("Sign out? Your words stay on this device and sync again when you sign back in.")) return;
    signOut(); paintAccount(); syncNote("off"); toast("Signed out"); renderHome();
  });

  on("g-load", "click", function(){
    if(!signedIn()){ $("g-stat").textContent="Sign in first."; $("g-stat").className="qstat err"; return; }
    var btn=this; btn.disabled=true; btn.textContent="Loading…";
    listModels()
      .then(function(names){
        names.sort(bySize);
        var sel=$("g-model"); sel.innerHTML="";
        names.forEach(function(n){
          var o=document.createElement("option"); o.value=n; o.textContent=n; sel.appendChild(o);
        });
        sel.value=(cfg.model && names.indexOf(cfg.model)>-1)?cfg.model:names[0];
        modelsLoaded=true;
        $("g-stat").textContent=names.length+" model"+(names.length===1?"":"s")+" from the server. "+sel.value+" selected.";
        $("g-stat").className="qstat ok";
      })
      .catch(function(e){
        $("g-stat").textContent="Could not load models — "+gErr(e);
        $("g-stat").className="qstat err";
      })
      .then(function(){ btn.disabled=false; btn.textContent="Load models"; });
  });

  on("save-setup", "click", function(){
    cfg.url=norm($("sb-url").value)||SB_URL;
    cfg.key=norm($("sb-key").value)||SB_KEY;
    cfg.model=$("g-model").value||"";
    level=$("lvl2").value; $("lvl").value=level;
    saveCfg(); saveLocal();
    toast("Settings saved");
    if(sbOn()) doSync(); else syncNote("off");
    { var bs=$("buildstamp"); if(bs) bs.textContent="build "+BUILD; }
  { var vl=$("ver-line");
    if(vl) vl.textContent="index.html, styles.css and app.js — build "+BUILD; }
  go("home");
  });

  on("wipe", "click", function(){
    if(!window.confirm("Erase all words and settings on THIS device? Anything already synced stays in your account.")) return;
    try{ localStorage.removeItem(KEY); localStorage.removeItem(CFGKEY); }catch(e){}
    clearAuth();
    cards=[]; errs=[]; cfg={url:SB_URL,key:SB_KEY,model:""}; level="A2";
    toast("Erased"); go("home");
  });

  /* ============ add / form ============ */
  document.querySelectorAll(".cat").forEach(function(b){
    b.addEventListener("click", function(){ draft=newCard({cat:b.getAttribute("data-cat")}); editing=false; justAdded=false; openForm(); });
  });
  var TITLES={noun:"New noun",verb:"New verb",expr:"New expression",other:"New word"};

  function openForm(){
    $("form-title").textContent = editing?"Edit card":TITLES[draft.cat];
    $("f-star").classList.toggle("on", !!draft.star);
    $("f-star").textContent = draft.star?"★":"☆";
    $("f-save").textContent = editing?"Save changes":"Save card";
    $("form-fields").innerHTML=formHTML(draft);
    wireForm();
    var d=$("f-del"); if(d) d.classList.toggle("hide", !editing);
    $("f-ai").style.display = gOn() ? "" : "none";
    renderExtra();
    go("form");
    var first=$("form-fields").querySelector("input[type=text]"); if(first) first.focus();
  }
  function f(l,id,v,ph){
    return '<div class="fld"><label class="fl">'+l+'</label><input type="text" id="'+id+'" value="'+esc(v)+'" placeholder="'+esc(ph||"")+'" autocomplete="off" spellcheck="false"></div>';
  }
  function ta(l,id,v,ph){
    return '<div class="fld"><label class="fl">'+l+'</label><textarea id="'+id+'" placeholder="'+esc(ph||"")+'" spellcheck="false">'+esc(v)+'</textarea></div>';
  }
  function formHTML(c){
    var h="";
    if(c.cat==="noun"){
      h+='<div class="fld"><label class="fl">ARTICLE</label><div class="pick">'
       + ["der","das","die"].map(function(g){ return '<button class="gbtn'+(c.art===g?" on":"")+'" data-g="'+g+'">'+g+'</button>'; }).join("")
       + '</div></div>';
      h+=f("GERMAN WORD","x-de",c.de,"Entscheidung");
      h+=f("ENGLISH MEANING","x-en",c.en,"decision");
      h+=f("PLURAL","x-pl",c.pl,"Entscheidungen");
    }else if(c.cat==="verb"){
      h+=f("INFINITIVE","x-de",c.de,"abhängen");
      h+=f("ENGLISH MEANING","x-en",c.en,"to depend");
      h+=f("KEY CONJUGATIONS","x-conj",c.conj,"er hängt ab");
      h+=f("PAST FORMS","x-past",c.past,"hing ab / hat abgehangen");
      h+=f("PREPOSITION + CASE","x-prep",c.prep,"von + Dativ");
    }else if(c.cat==="expr"){
      h+=f("EXPRESSION","x-de",c.de,"sich freuen auf");
      h+=f("ENGLISH MEANING","x-en",c.en,"to look forward to");
      h+=f("STRUCTURE","x-pattern",c.pattern,"sich freuen auf + Akkusativ");
    }else{
      h+=f("GERMAN WORD","x-de",c.de,"trotzdem");
      h+=f("ENGLISH MEANING","x-en",c.en,"nevertheless");
      h+=f("NOTE","x-pattern",c.pattern,"word order, usage…");
    }
    h+=ta("EXAMPLE SENTENCE","x-ex",c.ex,"a German sentence using the word");
    h+=ta("TRANSLATION","x-exEn",c.exEn,"its English translation");
    h+=ta("MY NOTE","x-mine",c.mine,"anything you want to remember \u2014 a trick, where you met it, how it differs from a word you confuse it with");
    return h;
  }
  function wireForm(){
    $("form-fields").querySelectorAll(".gbtn").forEach(function(b){
      b.addEventListener("click", function(){
        var want=b.getAttribute("data-g");
        if(draft.aiArt && want!==draft.aiArt){ want=draft.aiArt; toast(draft.aiArt+" — article corrected"); }
        draft.art=want;
        $("form-fields").querySelectorAll(".gbtn").forEach(function(x){
          x.classList.toggle("on", x.getAttribute("data-g")===want);
        });
      });
    });
    $("form-fields").querySelectorAll("input[type=text]").forEach(function(i){
      i.addEventListener("keydown", function(e){ if(e.key==="Enter"){ e.preventDefault(); saveForm(); } });
    });
  }
  on("f-star", "click", function(){
    draft.star=!draft.star; this.classList.toggle("on",draft.star); this.textContent=draft.star?"★":"☆";
  });
  function val(id){ var e=$(id); return e?norm(e.value):""; }
  // your own note keeps its line breaks; norm() would flatten them
  function rawVal(id){ var e=$(id); return e?String(e.value||"").replace(/\r/g,"").trim():""; }

  function saveForm(){
    var de=val("x-de"); if(!de){ var e=$("x-de"); if(e) e.focus(); return; }
    draft.de = draft.cat==="noun" ? cap(de) : de;
    draft.en=val("x-en"); draft.pl=cap(val("x-pl"));
    draft.conj=val("x-conj"); draft.past=val("x-past"); draft.prep=val("x-prep");
    draft.pattern=val("x-pattern"); draft.ex=val("x-ex"); draft.exEn=val("x-exEn");
    draft.mine=rawVal("x-mine");
    touch(draft);
    if(editing){
      for(var i=0;i<cards.length;i++){ if(cards[i].id===draft.id){ cards[i]=draft; break; } }
      save(); toast("Saved");
      if(justAdded){
        justAdded=false;
        var savedId=draft.id;
        go("add");
        qStatCard("Saved "+draft.de, savedId);
        var q=$("q-word"); if(q) q.focus();
      }
      else go("vocab");
    }else{
      cards.unshift(draft); save(); toast("Card added");
      if(draft.cat==="noun" && !draft.aiArt && gOn()) verifyArticle(draft.id);
      go("add");
      $("q-stat").textContent="";
      var q=$("q-word"); if(q) q.focus();
    }
  }
  on("f-save", "click", saveForm);
  on("f-ai", "click", fillGaps);

  function openEdit(id){
    var c=cards.filter(function(x){ return x.id===id; })[0]; if(!c) return;
    draft=JSON.parse(JSON.stringify(c)); editing=true; justAdded=false;
    if(!$("f-del")){
      var d=document.createElement("button");
      d.className="btn del"; d.id="f-del"; d.textContent="Delete card"; d.style.marginTop="8px";
      $("f-save").parentNode.appendChild(d);
      d.addEventListener("click", function(){
        var t=cards.filter(function(x){ return x.id===draft.id; })[0];
        if(t){ t.deleted=true; touch(t); }
        save(); toast("Deleted"); go("vocab");
      });
    }
    openForm();
  }

  /* ============ AI auto-fill ============ */
  // the model is not reliable, so repair its answer before it becomes a card
  function shortEn(v){
    var t=norm(String(v||""));
    t=t.split(/\s*[;(]|\s+\bor\b\s+|\s*,\s*/)[0];      // first sense only
    t=t.replace(/^(a|an|the)\s+/i,"");
    t=t.replace(/^(to be |someone who |a person who |person who )/i,"");
    if(t.length>42) t=t.slice(0,42).replace(/\s+\S*$/,"");
    return t;
  }
  function splitInline(ex, exEn){
    ex=norm(String(ex||"")); exEn=norm(String(exEn||""));
    var m=ex.match(/^(.*?)[\s]*[\(\[]([^\)\]]{6,})[\)\]]\s*$/);  // "German. (English.)"
    if(m){ if(!exEn) exEn=norm(m[2]); ex=norm(m[1]); }
    return [ex, exEn];
  }
  function isSentence(t){
    t=norm(String(t||""));
    return t.split(/\s+/).length>=3;        // a bare word is not an example
  }
  function cleanPairs(list, key){
    var seen={}, out=[];
    (list||[]).forEach(function(e){
      if(!e) return;
      var de=norm(String(e.de||e.where||""));
      if(!de) return;
      var k=fold(de); if(seen[k]) return; seen[k]=1;
      var o={}; o[key]=de;
      if(e.en!=null) o.en=norm(String(e.en));
      if(e.note!=null) o.note=norm(String(e.note));
      out.push(o);
    });
    return out;
  }
  function cleanExamples(list){
    var seen={}, out=[];
    (list||[]).forEach(function(e){
      if(!e||!e.de) return;
      var pair=splitInline(e.de, e.en);
      if(!isSentence(pair[0])) return;        // drop "Gärtner / gardener" junk
      var k=fold(pair[0]); if(seen[k]) return; seen[k]=1;
      out.push({ de:pair[0], en:pair[1] });
    });
    return out;
  }
  // a capitalised single German word is a noun, whatever the model said
  function fixCat(cat, de){
    cat=["noun","verb","expr","other"].indexOf(cat)>-1?cat:"other";
    var one=norm(de).split(/\s+/).length===1;
    if(one && /^[A-ZÄÖÜ]/.test(norm(de)) && cat!=="verb") return "noun";
    if(norm(de).indexOf(" ")>-1 && cat==="noun") return cat;
    return cat;
  }
  function cleanExtra(r){
    return {
      freq:r.freq, freqNote:norm(String(r.freqNote||"")), why:norm(String(r.why||"")),
      examples:cleanExamples(r.examples),
      collocations:cleanPairs(r.collocations,"de"),
      synonyms:cleanPairs(r.synonyms,"de"),
      opposites:cleanPairs(r.opposites,"de"),
      contexts:cleanPairs(r.contexts,"where"),
      trap:norm(String(r.trap||"")),
      verb:cleanVerb(r.verb)
    };
  }
  function cleanVerb(v){
    if(!v || typeof v!=="object") return null;
    var pr=v.praesens||v.present||{};
    var keys=["ich","du","er","wir","ihr","sie"], any=false, out={};
    keys.forEach(function(k){
      var t=norm(String(pr[k]||"")); if(t){ out[k]=t; any=true; }
    });
    var kas=norm(String(v.kasus||v.case||""));
    var pt=norm(String(v.praeteritum||"")), pf=norm(String(v.perfekt||""));
    if(!any && !kas && !pt && !pf) return null;
    return { praesens:out, praeteritum:pt, perfekt:pf, kasus:kas,
             separable:!!v.separable, reflexive:!!v.reflexive };
  }

  // the model often returns one or two usable sentences; make it three
  function ensureExamples(card, done){
    var have=(card.extra && card.extra.examples) || [];
    if(have.length>=3 || !gOn()){ if(done) done(); return; }
    var need=3-have.length;
    var w=(card.cat==="noun"&&card.art?card.art+" ":"")+card.de;
    var avoid=have.map(function(e){ return e.de; }).concat([card.ex]).filter(Boolean).join(" | ");
    gJson('Give '+need+' German example sentence'+(need===1?"":"s")+' using "'+w+'" at level '+level+'.\n'
        + 'Each must be a complete sentence of at least five words and contain the word.\n'
        + (avoid?('Do not repeat these: '+avoid+'\n'):'')
        + 'Reply with ONLY {"examples":[{"de":"","en":""}]}')
      .then(function(r){
        var add=cleanExamples((r&&r.examples)||[]);
        if(add.length){
          card.extra=card.extra||{};
          card.extra.examples=cleanExamples(have.concat(add)).slice(0,3);
          touch(card); save();
        }
      })
      .catch(function(){})
      .then(function(){ if(done) done(); });
  }

  // everything about a word in a single request: card fields plus the deep dive,
  // so nothing has to be fetched a second time later
  function fullPrompt(word){
    return 'You are a German dictionary writing for a learner at level '+level+'.\n'
      + 'Word or phrase: "'+word+'"\n\n'
      + 'Reply with ONLY one JSON object, no other text, with exactly these keys:\n'
      + '{"cat":"noun|verb|expr|other",'
      + '"de":"spelled and capitalised correctly, WITHOUT the article",'
      + '"art":"der, das or die — nouns only, else empty",'
      + '"en":"short English meaning",'
      + '"pl":"plural without article — nouns only",'
      + '"conj":"third person singular present — verbs only",'
      + '"past":"Präteritum and Perfekt — verbs only",'
      + '"prep":"preposition and case it governs, empty if none",'
      + '"pattern":"grammatical structure — expressions only",'
      + '"ex":"one German example sentence at level '+level+'",'
      + '"exEn":"its English translation",'
      + '"freq":1-5 how common in everyday German, 5 = daily,'
      + '"freqNote":"six words on where it turns up",'
      + '"why":"one sentence on why it is worth learning",'
      + '"examples":[{"de":"","en":""}] EXACTLY 3 full sentences, all different, different from "ex",'
      + '"verb":{"praesens":{"ich":"","du":"","er":"","wir":"","ihr":"","sie":""},'
      + '"praeteritum":"ich form","perfekt":"ich habe/bin form",'
      + '"kasus":"Akkusativ, Dativ, Akkusativ und Dativ, or empty if it takes no object",'
      + '"separable":true or false,"reflexive":true or false} — fill this ONLY for verbs, else {},'
      + '"collocations":[{"de":"set phrase or common pairing","en":""}] 2 to 4,'
      + '"synonyms":[{"de":"","note":"how it differs, max 8 words"}] up to 3,'
      + '"opposites":[{"de":"","note":"max 6 words"}] up to 2,'
      + '"contexts":[{"where":"","note":"max 12 words"}] up to 3,'
      + '"trap":"the one mistake learners make with this word"}\n'
      + '\nRULES:\n'
      + '- Every capitalised single German word is a noun: cat "noun" with its article. Gärtner is der Gärtner.\n'
      + '- "en": at most 4 words, no article, no explanation. "gardener", not "a person who tends plants".\n'
      + '- "ex": a complete German sentence. Do NOT put the English inside it or in brackets.\n'
      + '- "exEn": the English translation, on its own, never left empty.\n'
      + '- "examples": complete sentences of at least five words, all different, each containing the word. '
      + 'A bare word is not an example.\n'
      + '- Correct misspellings in "de". Separable verbs keep their prefix.\n'
      + '- Empty list where there is nothing worth saying. No markdown.';
  }

  // split one full answer into the card fields and the extra block
  function hasExtra(x){
    if(!x) return false;
    return !!(x.trap || x.why ||
      (x.examples&&x.examples.length) || (x.collocations&&x.collocations.length) ||
      (x.synonyms&&x.synonyms.length) || (x.opposites&&x.opposites.length) ||
      (x.contexts&&x.contexts.length) || (x.verb&&x.verb.praesens));
  }

  /* ============ Texte ============ */
  var textId=null, txLevel="all", openSent=-1, marking=false, hlColour="y";

  // the seeded texts arrive once; after that they are yours to edit or delete
  // Seeding before the first sync made a second device insert all 11 again.
  // So: never seed until we know what the account already holds.
  function seedTexts(){
    if(sbOn() && !syncedOnce) return;          // wait for the first pull to land
    var have={};
    texts.forEach(function(t){ if(!t.deleted) have[fold(t.title)]=1; });
    var added=0;
    SEED_TEXTS.forEach(function(t){
      if(have[fold(t.t)]) return;              // this title is already in the account
      texts.push(newText({ title:t.t, level:"A2", body:t.b }));
      added++;
    });
    if(added) save();
  }

  // one-off: the earlier bug left the same title in the account twice
  function dedupeTexts(){
    var byTitle={};
    liveTexts().forEach(function(t){
      var k=fold(t.title);
      (byTitle[k]=byTitle[k]||[]).push(t);
    });
    var removed=0, kept=[];
    Object.keys(byTitle).forEach(function(k){
      var group=byTitle[k];
      if(group.length<2) return;
      // keep the copy you have done the most with
      group.sort(function(a,b){ return textWork(b)-textWork(a) || (b.upd||0)-(a.upd||0); });
      kept.push(group[0].title);
      group.slice(1).forEach(function(t){ t.deleted=true; touchText(t); removed++; });
    });
    if(removed) save();
    return { removed:removed, kept:kept };
  }
  function textWork(t){
    return Object.keys(t.tr||{}).length + Object.keys(t.hl||{}).length*2;
  }

  // split on sentence ends. abbreviations keep their dots by hiding them first.
  var ABBR=/\b(z\.\s?B|d\.\s?h|u\.\s?a|u\.\s?s\.\s?w|bzw|usw|usf|etc|ggf|evtl|ca|Dr|Prof|Hr|Fr|Nr|Abb|Bsp|inkl|exkl|max|min|Mio|Mrd|Str|Jh|Nr)\./gi;
  var DOT="\u0001";
  function splitSentences(body){
    var out=[];
    String(body||"").split(/\n\s*\n/).forEach(function(para){
      var p=norm(para); if(!p) return;
      p = p.replace(ABBR, function(m){ return m.split(".").join(DOT); });
      var parts = p.match(/[^.!?]+[.!?]+(?:["'\u2019\u201d)\]]*)(?=\s|$)|[^.!?]+$/g) || [p];
      var here=[];
      parts.forEach(function(raw){
        var t=raw.split(DOT).join(".").trim();
        if(t) here.push({ t:t, br:false });
      });
      if(here.length){ here[here.length-1].br=true; out=out.concat(here); }
    });
    return out;
  }

  function renderTexte(){
    var all=liveTexts();
    var fb=$("tx-filter");
    fb.innerHTML="";
    ["all","A1","A2","B1","B2"].forEach(function(l){
      var n = l==="all" ? all.length : all.filter(function(t){ return t.level===l; }).length;
      if(l!=="all" && !n) return;
      var b=document.createElement("button");
      b.className="chip"+(txLevel===l?" sel":"");
      b.textContent = (l==="all"?"All":l)+" "+n;
      b.addEventListener("click", function(){ txLevel=l; renderTexte(); });
      fb.appendChild(b);
    });

    var list = txLevel==="all" ? all : all.filter(function(t){ return t.level===txLevel; });
    list.sort(function(a,b){ return (b.ts||0)-(a.ts||0); });

    var b=$("texte-body");
    b.innerHTML="";
    if(!list.length){
      var d=document.createElement("div");
      d.className="done";
      d.innerHTML="<b>No texts yet</b>Press “+ New text” to add one.";
      b.appendChild(d); return;
    }
    list.forEach(function(t){
      var card=document.createElement("button");
      card.className="txcard";
      var lv=document.createElement("span");
      lv.className="lvl "+(t.level||"A2"); lv.textContent=t.level||"A2";
      card.appendChild(lv);
      var ti=document.createElement("b"); ti.textContent=t.title; card.appendChild(ti);
      var pv=document.createElement("div"); pv.className="pv";
      pv.textContent=norm(t.body).slice(0,150);
      card.appendChild(pv);
      card.addEventListener("click", function(){ openText(t.id); });
      b.appendChild(card);
    });
  }


  /* ---- reading view ---- */
  function renderText(){
    var t=textById(textId);
    var b=$("text-body");
    b.innerHTML="";
    if(!t){ $("tx-title").textContent="Text"; b.textContent="This text is gone."; return; }
    $("tx-title").textContent=t.title;

    document.body.classList.toggle("marking", marking);
    var sents=splitSentences(t.body);

    var bar=document.createElement("div");
    bar.className="rdbar";
    bar.appendChild(mkBtn("▶ Play", function(){ speakSeq(sents,1); }));
    bar.appendChild(mkBtn("🐢 Slow", function(){ speakSeq(sents,0.65); }));
    bar.appendChild(mkBtn("■ Stop", stopSay));
    var hb=mkBtn((marking?"✓ Done":"🖍 Highlight"), function(){ marking=!marking; renderText(); });
    if(marking) hb.className="act done";
    bar.appendChild(hb);
    bar.appendChild(mkBtn("✎ Edit", function(){ editText(t.id); }));
    b.appendChild(bar);

    if(marking){
      var hbar=document.createElement("div");
      hbar.className="hlbar";
      [["y","yellow"],["g","green"],["b","blue"],["p","pink"]].forEach(function(pair){
        var sw=document.createElement("button");
        sw.className="sw "+pair[0]+(hlColour===pair[0]?" on":"");
        sw.title=pair[1];
        sw.addEventListener("click", function(){ hlColour=pair[0]; renderText(); });
        hbar.appendChild(sw);
      });
      var er=document.createElement("button");
      er.className="sw e"+(hlColour==="x"?" on":""); er.textContent="⌫"; er.title="erase";
      er.addEventListener("click", function(){ hlColour="x"; renderText(); });
      hbar.appendChild(er);
      var nt=document.createElement("div");
      nt.className="hlnote";
      nt.textContent = hlColour==="x"
        ? "Eraser on — tap a marked word to clear it."
        : (COLNAME[hlColour]||"Yellow").replace(/^./,function(a){ return a.toUpperCase(); })
          + " is on — just tap words. Change colour only if you want to.";
      hbar.appendChild(nt);
      b.appendChild(hbar);
    }

    var lv=document.createElement("span");
    lv.className="lvl "+(t.level||"A2"); lv.textContent=t.level||"A2";
    b.appendChild(lv);

    var tip=document.createElement("div");
    tip.style.cssText="font-size:12px;color:var(--faint);margin:6px 0 10px;line-height:1.5";
    tip.textContent="Tap a word for its meaning and to save it · tap a line for the English";
    b.appendChild(tip);

    // sentences now flow inside a paragraph instead of each being its own block
    var groups=[], cur=[];
    sents.forEach(function(sn, i){
      cur.push({ sn:sn, i:i });
      if(sn.br){ groups.push(cur); cur=[]; }
    });
    if(cur.length) groups.push(cur);

    groups.forEach(function(g, gi){
      var pw=document.createElement("div");
      pw.className="pwrap";

      var play=document.createElement("button");
      play.className="pplay"; play.textContent="▶";
      play.title="Hear this paragraph";
      play.addEventListener("click", function(ev){
        ev.stopPropagation();
        speakSeq(g.map(function(x){ return x.sn; }), 1);
      });
      pw.appendChild(play);

      var para=document.createElement("p");
      para.className="para";

      g.forEach(function(item, k){
        var sn=item.sn, i=item.i;
        var row=document.createElement("span");
        row.className="sent";
        row.id="sent-"+i;
        if(k) para.appendChild(document.createTextNode(" "));

        sn.t.split(" ").forEach(function(chunk, ci){
          if(ci) row.appendChild(document.createTextNode(" "));
          if(!chunk) return;
          var core=bareWord(chunk);
          if(!core){ row.appendChild(document.createTextNode(chunk)); return; }
          var w=document.createElement("span");
          var key=fold(core), col=t.hl&&t.hl[key];
          w.className="w"+(col?" hl "+col:"");
          w.textContent=chunk;
          w.addEventListener("click", function(ev){
            ev.stopPropagation();
            if(!marking){ wordPop(core); return; }
            t.hl=t.hl||{};
            if(hlColour==="x" || t.hl[key]===hlColour){ delete t.hl[key]; toast("cleared "+core); }
            else { t.hl[key]=hlColour; toast("marked "+core); }
            touchText(t); save(); renderText();
          });
          row.appendChild(w);
        });

        // tapping a sentence still asks for the English — the thing worth keeping
        row.addEventListener("click", function(){
          if(t.tr && t.tr[sn.t]){
            delete t.tr[sn.t]; touchText(t); save(); renderText(); return;
          }
          if(!gOn()){ toast(signedIn()?"Choose a model in Settings":"Sign in from Settings"); return; }
          row.classList.add("busy");
          gJson('Translate this German sentence into natural English. '
              + 'Reply with ONLY this JSON object: {"en":"the translation"}\n\n'+sn.t)
            .then(function(r){
              var en=(r&&typeof r.en==="string")?r.en.trim():"";
              if(!en) throw new Error("no translation");
              t.tr=t.tr||{}; t.tr[sn.t]=en; touchText(t); save(); renderText();
            })
            .catch(function(e){ row.classList.remove("busy"); toast(gErr(e)); });
        });

        para.appendChild(row);

        // the English, and a speaker for just this sentence, sit under the line once opened
        if(t.tr && t.tr[sn.t]){
          var trb=document.createElement("span");
          trb.className="trline";
          var sp=document.createElement("button");
          sp.className="sp3"; sp.textContent="▶"; sp.title="Hear this sentence";
          sp.addEventListener("click", function(ev){
            ev.stopPropagation(); stopSay();
            row.classList.add("saying");
            sayOne(sn.t, 1, function(){ row.classList.remove("saying"); });
          });
          trb.appendChild(sp);
          var tx=document.createElement("span");
          tx.textContent=t.tr[sn.t];
          trb.appendChild(tx);
          para.appendChild(trb);
        }
      });

      pw.appendChild(para);
      b.appendChild(pw);
    });
    var para=null;
    if(para.childNodes.length) b.appendChild(para);

    b.appendChild(hlPanel(t));
    b.appendChild(askPanel(t));
  }

  // the word without the punctuation stuck to it
  function bareWord(chunk){
    return String(chunk||"").replace(/^[^0-9A-Za-zÄÖÜäöüß]+/,"")
                            .replace(/[^0-9A-Za-zÄÖÜäöüß]+$/,"");
  }

  var undoTimer=null;
  function showUndo(){
    if(!lastGrade) return;
    var bar=$("undobar");
    if(!bar){
      bar=document.createElement("div");
      bar.id="undobar"; bar.className="undobar";
      document.body.appendChild(bar);
    }
    bar.textContent="";
    var w=cards.filter(function(x){ return x.id===lastGrade.id; })[0];
    var t=document.createElement("span");
    t.textContent=(w?w.de:"Card")+" scheduled";
    bar.appendChild(t);
    var u=document.createElement("button");
    u.textContent="Undo";
    u.addEventListener("click", function(){
      if(undoGrade()){
        // drop the copy FIX 7 queued, so undo really undoes
        for(var i=queue.length-1;i>qi;i--) if(queue[i]===w){ queue.splice(i,1); break; }
        if(qi>0) qi--;
        revealed=false; drawCard();
        toast("Put back");
      }
      hideUndo();
    });
    bar.appendChild(u);
    bar.classList.add("on");
    clearTimeout(undoTimer);
    undoTimer=setTimeout(hideUndo, 5000);
  }
  function hideUndo(){
    var bar=$("undobar"); if(bar) bar.classList.remove("on");
    clearTimeout(undoTimer);
  }

  function mkBtn(label, fn){
    var b=document.createElement("button");
    b.className="act"; b.textContent=label;
    b.addEventListener("click", fn);
    return b;
  }
  function touchText(t){ t.upd=Date.now(); }


  /* ---- a local dictionary, so the same word is never looked up twice ---- */
  var DICTKEY="gvt-dict-v1", dict=null;
  function dictLoad(){
    if(dict) return dict;
    try{ dict=JSON.parse(localStorage.getItem(DICTKEY)||"{}"); }catch(e){ dict={}; }
    if(!dict || typeof dict!=="object") dict={};
    return dict;
  }
  function dictGet(w){ return dictLoad()[fold(w)]||null; }
  function dictPut(w, rec){
    var d=dictLoad();
    d[fold(w)]=rec;
    var keys=Object.keys(d);
    if(keys.length>800){                       // keep it small; drop the oldest
      keys.sort(function(a,b){ return (d[a]._t||0)-(d[b]._t||0); });
      keys.slice(0, keys.length-800).forEach(function(k){ delete d[k]; });
    }
    try{ localStorage.setItem(DICTKEY, JSON.stringify(d)); }catch(e){}
  }

  // words whose meaning you already know; never worth an AI request
  var STOP={};
  ("der die das den dem des ein eine einen einem einer eines und oder aber ich du er sie es wir ihr "
  +"mit von zu in an auf ist sind war waren bin bist sein haben hat habe hatte für nicht auch noch "
  +"als wie wenn dass man sich schon nur so da dann als am im vom zum zur").split(" ")
    .forEach(function(w){ STOP[w]=1; });
  function isStopWord(w){ return !!STOP[fold(w)]; }

  // the shape the popup needs, from a cached record
  function cardFromDict(rec, w){
    return rememberVerb(newCard({ cat:rec.cat, art:rec.art, de:rec.de||w, en:rec.en, pl:rec.pl,
                     conj:rec.conj, past:rec.past, prep:rec.prep, pattern:rec.pattern, kasus:rec.kasus,
                     ex:rec.ex, exEn:rec.exEn, extra:rec.extra||null }));
  }

  /* ---- tap a word ---- */
  function wordPop(word, force){
    var w=word.trim(); if(!w) return;
    document.querySelectorAll(".wpop").forEach(function(x){ x.remove(); });
    var box=document.createElement("div");
    box.className="wpop";
    var x=document.createElement("button");
    x.className="x"; x.textContent="✕";
    x.addEventListener("click", function(){ box.remove(); });
    box.appendChild(x);
    var h=document.createElement("h4"); h.textContent=w; box.appendChild(h);
    var sub=document.createElement("div"); sub.className="sub"; sub.textContent="Looking it up…";
    box.appendChild(sub);
    document.body.appendChild(box);

    var have=live().filter(function(c){ return fold(c.de)===fold(w); })[0];
    if(have){ fillPop(box,h,sub,have,true,""); return; }

    var cached=dictGet(w);
    if(cached){
      var cc=cardFromDict(cached, w);
      var sv=live().filter(function(x){ return fold(x.de)===fold(cc.de); })[0];
      fillPop(box,h,sub, sv||cc, !!sv, cached.form||"", w);
      return;
    }

    if(isStopWord(w) && !force){
      sub.textContent="A very common word — looking it up would spend an AI request.";
      var go2=document.createElement("button");
      go2.className="act"; go2.style.marginTop="9px"; go2.textContent="Look it up anyway";
      go2.addEventListener("click", function(){ box.remove(); wordPop(w, true); });
      box.appendChild(go2);
      return;
    }

    if(!gOn()){ sub.textContent = signedIn()?"Choose a model in Settings":"Sign in from Settings"; return; }
    gJson(lookupPrompt(w))
      .then(function(r){
        var c=cardFromFull(r,w);
        var form = (r && typeof r.form==="string") ? norm(r.form) : "";
        dictPut(w, { cat:c.cat, art:c.art, de:c.de, en:c.en, pl:c.pl, conj:c.conj, past:c.past, kasus:c.kasus,
                     prep:c.prep, pattern:c.pattern, ex:c.ex, exEn:c.exEn, form:form, _t:Date.now() });
        // the dictionary form may already be in the deck even though the tapped form is not
        var saved=live().filter(function(x){ return fold(x.de)===fold(c.de); })[0];
        fillPop(box,h,sub, saved||c, !!saved, form, w);
      })
      .catch(function(e){ sub.textContent=gErr(e); });
  }

  function fillPop(box,h,sub,c,saved,form,asked){
    c._form = form || c._form || "";
    h.textContent=(c.cat==="noun"&&c.art?c.art+" ":"")+c.de;

    // say plainly which word you tapped and how it relates, so a wrong answer is obvious
    if(asked && fold(asked)!==fold(c.de)){
      var fl=document.createElement("div");
      fl.style.cssText="font-size:12.5px;color:var(--gold);margin:-2px 0 7px;line-height:1.45";
      fl.textContent = "you tapped “"+asked+"”"
        + (form && !/not recognised/i.test(form) ? " — "+form : "");
      if(/not recognised/i.test(form)) fl.textContent += " — not recognised";
      h.insertAdjacentElement("afterend", fl);
    }

    var unknown = /not recognised/i.test(c._form||"") || !norm(c.en);
    if(unknown){
      var warn=document.createElement("div");
      warn.className="looksub";
      warn.textContent="Not a German word the dictionary knows. Check the spelling — "
                     + "umlauts matter (ä, ö, ü) and so do compound joins.";
      sub.textContent="";
      box.appendChild(warn);     // this popup has box/h/sub — there is no card element here
      return;                                  // no Save, no Hear, no deep dive
    }

    var bits=[];
    if(c.en) bits.push(c.en);
    if(c.cat==="noun"&&c.pl) bits.push("Plural: "+c.pl);
    if(c.cat==="verb"&&c.conj) bits.push(c.conj);
    sub.textContent=bits.join(" · ") || "no meaning found";

    if(c.ex){
      var ex=document.createElement("div");
      ex.style.cssText="font-size:14px;margin-bottom:10px;line-height:1.5";
      ex.textContent=c.ex;
      box.appendChild(ex);
    }
    var row=document.createElement("div");
    row.className="rdbar";
    row.appendChild(mkBtn("🔊 Hear it", function(){
      sayOne((c.cat==="noun"&&c.art?c.art+" ":"")+c.de, 1);
    }));
    if(saved){
      var n=document.createElement("button");
      n.className="act done"; n.textContent="✓ Already in your cards"; n.disabled=true;
      row.appendChild(n);
    }else{
      row.appendChild(mkBtn("+ Add to flashcards", function(){
        if(live().filter(function(x){ return fold(x.de)===fold(c.de); })[0]){
          toast(c.de+" is already saved"); box.remove(); return;
        }
        cards.unshift(c); save(); toast("Added "+c.de);
        box.remove(); paintNav("text");
      }));
    }
    box.appendChild(row);
  }


  /* ---- Ask AI about this text ---- */

  /* ---- what you marked, and what to do with it ---- */
  var COLNAME={ y:"yellow", g:"green", b:"blue", p:"pink" };

  function hlPanel(t){
    var box=document.createElement("div");
    box.className="askbox";
    var keys=Object.keys(t.hl||{});
    var h=document.createElement("h3");
    h.textContent="Highlights"+(keys.length?" ("+keys.length+")":"");
    box.appendChild(h);

    if(!keys.length){
      var p0=document.createElement("div");
      p0.style.cssText="font-size:12.5px;color:var(--faint)";
      p0.textContent="Press 🖍 Highlight, pick a colour, then tap words you want to come back to.";
      box.appendChild(p0);
      return box;
    }

    // keep the words in the order they appear in the text, not alphabetical
    var seen={}, order=[];
    splitSentences(t.body).forEach(function(sn){
      sn.t.split(" ").forEach(function(ch){
        var core=bareWord(ch), k=fold(core);
        if(!core || seen[k] || !t.hl[k]) return;
        seen[k]=1; order.push({ word:core, col:t.hl[k] });
      });
    });
    keys.forEach(function(k){ if(!seen[k]) order.push({ word:k, col:t.hl[k] }); });

    var row=document.createElement("div");
    row.className="chips";
    order.forEach(function(o){
      var ch=document.createElement("button");
      ch.className="chip";
      var bg={y:"#f5c84c",g:"#5fdcae",b:"#7ab8ff",p:"#ff9ec0"}[o.col];
      if(bg){ ch.style.background=bg; ch.style.color="#0b0d13"; ch.style.borderColor="transparent"; }
      ch.textContent=o.word;
      var known=live().filter(function(c){ return fold(c.de)===fold(o.word); })[0];
      if(known){ var em=document.createElement("em"); em.textContent="✓"; ch.appendChild(em); }
      ch.addEventListener("click", function(){ wordPop(o.word); });
      row.appendChild(ch);
    });
    box.appendChild(row);

    var acts=document.createElement("div");
    acts.className="rdbar"; acts.style.marginTop="11px";

    var addAll=mkBtn("+ Add all to flashcards", function(){
      addAllHighlights(t, order, addAll);
    });
    acts.appendChild(addAll);

    var inDeck=order.filter(function(o){
      return live().filter(function(c){ return fold(c.de)===fold(o.word); })[0];
    });
    if(inDeck.length){
      acts.appendChild(mkBtn("◆ Study these "+inDeck.length, function(){
        studyFromText(t);
      }));
    }

    acts.appendChild(mkBtn("🔊 Hear them", function(){
      var list=order.map(function(o){ return { t:o.word }; });
      speakSeq(list, 0.85);
    }));

    var clear=mkBtn("Clear all", function(){
      if(clear.dataset.sure!=="1"){
        clear.dataset.sure="1"; clear.textContent="Clear "+order.length+" — tap again"; return;
      }
      t.hl={}; touchText(t); save(); renderText();
    });
    acts.appendChild(clear);
    box.appendChild(acts);

    var st=document.createElement("div");
    st.className="qstat"; st.id="hl-stat";
    box.appendChild(st);
    return box;
  }

  // a session made only of the words this text taught you
  function studyFromText(t){
    var want={};
    Object.keys(t.hl||{}).forEach(function(k){ want[k]=1; });
    // the words you looked up while reading count too
    splitSentences(t.body).forEach(function(sn){
      sn.t.split(" ").forEach(function(ch){
        var core=bareWord(ch); if(core) want[fold(core)]=want[fold(core)]||0;
      });
    });
    var picked=live().filter(function(c){ return want[fold(c.de)]===1; });
    if(!picked.length){ toast("No highlighted words are in your cards yet"); return; }
    go("study");
    startSession(picked.sort(function(a,b){ return a.due-b.due; }), 0);
  }

  // look each new word up properly, one at a time, so the free quota is not burned at once
  function addAllHighlights(t, order, btn){
    var todo=order.filter(function(o){
      return !live().filter(function(c){ return fold(c.de)===fold(o.word); })[0];
    });
    var st=$("hl-stat");
    if(!todo.length){ st.textContent="All of them are already in your cards."; return; }
    if(!gOn()){ st.textContent = signedIn()?"Choose a model in Settings":"Sign in from Settings"; return; }
    if(btn.dataset.sure!=="1"){
      btn.dataset.sure="1";
      btn.textContent="Look up "+todo.length+" word"+(todo.length>1?"s":"")+" — tap again";
      st.textContent="That is "+todo.length+" AI request"+(todo.length>1?"s":"")+".";
      return;
    }
    btn.disabled=true;
    var i=0, added=0, failed=[];
    (function step(){
      if(i>=todo.length){
        save();
        btn.disabled=false; btn.dataset.sure="0"; btn.textContent="+ Add all to flashcards";
        st.textContent="Added "+added+(failed.length?". Could not do: "+failed.join(", "):".");
        if(added) renderText();
        return;
      }
      var w=todo[i].word;
      btn.textContent="Looking up "+(i+1)+" of "+todo.length+"…";
      var hit=dictGet(w);
      (hit ? Promise.resolve(cardFromDict(hit,w)) : gJson(lookupPrompt(w)).then(function(r){
        var c0=cardFromFull(r,w);
        dictPut(w, { cat:c0.cat, art:c0.art, de:c0.de, en:c0.en, pl:c0.pl, conj:c0.conj, kasus:c0.kasus,
                     past:c0.past, prep:c0.prep, pattern:c0.pattern, ex:c0.ex, exEn:c0.exEn,
                     extra:c0.extra||null, form:"", _t:Date.now() });
        return c0;
      }))
        .then(function(c){
          if(!live().filter(function(x){ return fold(x.de)===fold(c.de); })[0]){
            cards.unshift(c); added++;
          }
        })
        .catch(function(e){
          failed.push(w);
          if(e && e.status===429){ i=todo.length; st.textContent=gErr(e); }
        })
        .then(function(){ i++; setTimeout(step, 400); });
    })();
  }

  function askPanel(t){
    var box=document.createElement("div");
    box.className="askbox";
    var h=document.createElement("h3"); h.textContent="Ask AI about this text";
    box.appendChild(h);

    var out=document.createElement("div");
    out.className="ansbox";

    var quick=document.createElement("div");
    quick.className="qbtns";
    [["Explain the grammar",
      "Explain the grammar of this text for an A2 learner. Pick the 5 most useful points. "
      +"For each: the rule in one line, then one example taken from the text."],
     ["Translate everything",
      "Translate the whole text into natural English. Keep the paragraphs."],
     ["Make it B1 level",
      "Rewrite this text at B1 level: richer vocabulary, subordinate clauses, connectors. "
      +"Keep the same content and length. Then list the 6 upgrades you made, each as "
      +"A2 word or phrase — B1 replacement."],
     ["Quiz me (5 questions)",
      "Write 5 comprehension questions in German about this text, numbered 1 to 5. "
      +"Do NOT give the answers. After the questions add one line: Antworten? Frag mich."]
    ].forEach(function(pair){
      quick.appendChild(mkBtn(pair[0], function(){ runAsk(t, pair[1], out); }));
    });
    box.appendChild(quick);

    var ta=document.createElement("textarea");
    ta.rows=2; ta.placeholder="Ask anything about this text…";
    box.appendChild(ta);
    var go=mkBtn("Ask", function(){
      var q=norm(ta.value); if(!q){ ta.focus(); return; }
      runAsk(t, q, out);
    });
    go.className="btn pri"; go.style.marginTop="8px";
    box.appendChild(go);
    box.appendChild(out);

    /* ---- my own version ---- */
    var h2=document.createElement("h3");
    h2.textContent="My version"; h2.style.marginTop="18px";
    box.appendChild(h2);
    var hint=document.createElement("div");
    hint.style.cssText="font-size:12.5px;color:var(--faint);margin-bottom:8px";
    hint.textContent="Write the same kind of text about your own life. You get every mistake back with the fix and the reason.";
    box.appendChild(hint);
    var mv=document.createElement("textarea");
    mv.rows=6; mv.placeholder="Schreibe deinen eigenen Text auf Deutsch…";
    box.appendChild(mv);
    var mvOut=document.createElement("div");
    mvOut.className="ansbox mv";
    var mvGo=mkBtn("Correct my text", function(){ gradeMyVersion(t, norm(mv.value), mvOut, mvGo); });
    mvGo.className="btn pri"; mvGo.style.marginTop="8px";
    box.appendChild(mvGo);
    box.appendChild(mvOut);
    return box;
  }

  function runAsk(t, question, out){
    if(!gOn()){ out.textContent = signedIn()?"Choose a model in Settings":"Sign in from Settings"; return; }
    out.textContent="Thinking…";
    var prompt =
      "You are a German tutor. The learner is at level "+(t.level||"A2")+".\n"
      + "Answer in English unless the learner asks for German.\n"
      + "Lay the answer out one item per line. Keep it under 220 words.\n\n"
      + "TEXT (title: "+t.title+"):\n"+t.body+"\n\n"
      + "TASK: "+question+"\n\n"
      + 'Reply with ONLY this JSON object: {"answer":"your answer, \\n between lines"}';
    gJson(prompt)
      .then(function(r){
        var a=(r&&typeof r.answer==="string")?r.answer:"";
        if(!a) throw new Error("empty answer");
        out.innerHTML="";
        setBody(out, a);
      })
      .catch(function(e){ out.textContent=gErr(e); });
  }

  function gradeMyVersion(t, mine, out, btn){
    if(!mine){ out.textContent="Write something first."; return; }
    if(!gOn()){ out.textContent = signedIn()?"Choose a model in Settings":"Sign in from Settings"; return; }
    btn.disabled=true; btn.textContent="Checking…";
    out.textContent="";
    var prompt =
      "You are a German teacher marking a learner's writing at level "+(t.level||"A2")+".\n"
      + "Find every real mistake: grammar, case, gender, word order, spelling, word choice.\n"
      + "Do NOT invent mistakes. If a sentence is correct, leave it out.\n"
      + "The reason must be short and in plain English, under 15 words.\n\n"
      + "THEIR TEXT:\n"+mine+"\n\n"
      + 'Reply with ONLY this JSON object:\n'
      + '{"corrected":"the whole text rewritten correctly",'
      + '"items":[{"was":"their words","now":"the fix","why":"short reason"}]}';
    gJson(prompt)
      .then(function(r){
        out.innerHTML="";
        var items=(r&&Array.isArray(r.items))?r.items:[];
        var head=document.createElement("div");
        head.style.cssText="font-size:13px;color:var(--muted);margin-bottom:10px";
        head.textContent = items.length
          ? items.length+" thing"+(items.length===1?"":"s")+" to fix"
          : "No mistakes found.";
        out.appendChild(head);
        items.forEach(function(it){
          var row=document.createElement("div"); row.className="row";
          var a=document.createElement("div"); a.className="was"; a.textContent=it.was||"";
          var b=document.createElement("div"); b.className="now"; b.textContent=it.now||"";
          var c=document.createElement("div"); c.className="why"; c.textContent=it.why||"";
          row.appendChild(a); row.appendChild(b); if(it.why) row.appendChild(c);
          out.appendChild(row);
        });
        if(r && typeof r.corrected==="string" && r.corrected.trim()){
          var h=document.createElement("div");
          h.style.cssText="font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:var(--faint);margin:14px 0 6px";
          h.textContent="Your text, corrected";
          out.appendChild(h);
          var full=document.createElement("div");
          full.style.cssText="font-size:15px;line-height:1.7;white-space:pre-wrap";
          full.textContent=r.corrected.trim();
          out.appendChild(full);
          var save2=mkBtn("Save as a new text", function(){
            var nt=newText({ title:t.title+" — my version", level:t.level, body:r.corrected.trim() });
            texts.push(nt); save(); toast("Saved"); openText(nt.id);
          });
          save2.style.marginTop="10px";
          out.appendChild(save2);
        }
      })
      .catch(function(e){ out.textContent=gErr(e); })
      .then(function(){ btn.disabled=false; btn.textContent="Correct my text"; });
  }

  /* ---- new / edit / delete ---- */
  function editText(id){
    textId = id || null;
    var t = id ? textById(id) : null;
    $("te-title").value = t ? t.title : "";
    $("te-level").value = t ? (t.level||"A2") : (level||"A2");
    $("te-body").value  = t ? t.body : "";
    $("te-stat").textContent="";
    $("te-del").classList.toggle("hide", !t);
    go("textedit");
  }
  function saveTextEdit(){
    var title=norm($("te-title").value) || "Untitled";
    var lvl=$("te-level").value;
    var body=$("te-body").value.trim();
    if(!body){ $("te-stat").className="qstat err"; $("te-stat").textContent="The text is empty."; return; }
    var t=textId?textById(textId):null;
    if(t){
      if(t.body!==body) t.tr={};          // the sentences changed, so drop stale translations
      // highlights are keyed by word, so they survive an edit
      t.title=title; t.level=lvl; t.body=body; touchText(t);
    }else{
      t=newText({ title:title, level:lvl, body:body });
      texts.push(t); textId=t.id;
    }
    save(); toast("Saved"); openText(t.id);
  }
  function deleteText(){
    var t=textId?textById(textId):null; if(!t) return;
    var b=$("te-del");
    if(b.dataset.sure!=="1"){
      b.dataset.sure="1"; b.textContent="Delete “"+t.title+"” — tap again";
      return;
    }
    t.deleted=true; touchText(t); save();
    b.dataset.sure="0"; b.textContent="Delete this text";
    toast("Deleted"); textId=null; go("texte");
  }

  function textById(id){ return texts.filter(function(t){ return t.id===id; })[0]; }
  function openText(id){ textId=id; openSent=-1; go("text"); }

  /* ---- speech: normal and slow, whole text or one sentence ---- */
  var sayTimer=null;
  function stopSay(){
    try{ speechSynthesis.cancel(); }catch(e){}
    if(sayTimer){ clearTimeout(sayTimer); sayTimer=null; }
    document.querySelectorAll(".sent.saying").forEach(function(el){ el.classList.remove("saying"); });
  }
  function sayOne(text, rate, onEnd){
    try{
      var u=new SpeechSynthesisUtterance(text);
      u.lang="de-DE"; u.rate=rate;
      var v=(speechSynthesis.getVoices()||[]).filter(function(x){ return /^de/i.test(x.lang); })[0];
      if(v) u.voice=v;
      if(onEnd) u.onend=onEnd;
      speechSynthesis.speak(u);
    }catch(e){ if(onEnd) onEnd(); }
  }
  function speakSeq(sents, rate){
    stopSay();
    var i=0;
    (function step(){
      if(i>=sents.length) return;
      var el=document.getElementById("sent-"+i);
      document.querySelectorAll(".sent.saying").forEach(function(x){ x.classList.remove("saying"); });
      if(el){ el.classList.add("saying"); el.scrollIntoView({block:"center", behavior:"smooth"}); }
      sayOne(sents[i].t, rate, function(){
        if(el) el.classList.remove("saying");
        i++; sayTimer=setTimeout(step, 180);
      });
    })();
  }

  function byId(id){ return cards.filter(function(x){ return x.id===id; })[0]; }
  // the deep dive, fetched after the card is already on screen
  function exploreLater(id){
    var c=byId(id); if(!c || c.extra) return;
    fetchExtra(c).then(function(r){
      var cur=byId(id); if(!cur || cur.extra) return;
      var x=cleanExtra(r);
      if(!hasExtra(x)) return;
      cur.extra=x; cur.upd=Date.now(); save();
      if(wordId===id && !$("s-word").classList.contains("hide")) renderWord();
      if(draft && draft.id===id && !$("s-add").classList.contains("hide")) renderExtra();
    }).catch(function(){});
  }
  function rememberVerb(c){ try{ learnVerb(c); }catch(e){} return c; }

  function cardFromFull(r, fallback){
    var de=norm(String(r.de||fallback));
    var cat=fixCat(r.cat, de);
    var art=["der","das","die"].indexOf(r.art)>-1?r.art:"";
    var pair=splitInline(r.ex, r.exEn);
    var c=newCard({
      cat:cat, art:cat==="noun"?art:"",
      de:de, en:shortEn(r.en),
      pl:cat==="noun"?norm(String(r.pl||"")):"",
      conj:cat==="verb"?norm(String(r.conj||"")):"",
      past:cat==="verb"?norm(String(r.past||"")):"",
      kasus:cat==="verb"?cleanKasus(r.kasus):"",
      prep:norm(String(r.prep||"")),
      pattern:(cat==="expr"||cat==="other")?norm(String(r.pattern||"")):"",
      ex:pair[0], exEn:pair[1]
    });
    c.aiArt = cat==="noun"?art:"";
    var x = cleanExtra(r);
    c.extra = hasExtra(x) ? x : null;
    return rememberVerb(c);
  }

  function lookupPrompt(word){
    return 'You are a German dictionary. Reply with ONLY one JSON object and no other text.\n\n'
      + 'Word or phrase: "'+word+'"\n\n'
      + 'Classify it as one of: "noun", "verb", "expr" (multi-word expression), "other" (adverb, adjective, conjunction).\n\n'
      + 'Use exactly these keys, every one, with "" where a key does not apply:\n'
      + '{"cat":"noun|verb|expr|other",'
      + '"de":"the word spelled and capitalised correctly, WITHOUT the article",'
      + '"art":"der, das or die — nouns only",'
      + '"en":"short English meaning",'
      + '"pl":"plural without article — nouns only",'
      + '"conj":"third person singular present, e.g. er geht — verbs only",'
      + '"past":"Präteritum and Perfekt, e.g. ging / ist gegangen — verbs only",'
      + '"kasus":"the case this verb governs: Akkusativ, Dativ, or Dativ + Akkusativ — verbs only, empty if it takes no object",'
      + '"prep":"preposition and case it governs, e.g. auf + Akkusativ — empty if none",'
      + '"pattern":"grammatical structure — expressions only",'
      + '"ex":"one natural German example sentence at level '+level+'",'
      + '"exEn":"English translation of that sentence",'
      + '"examples":[{"de":"","en":""}] EXACTLY 2 more sentences, both different from "ex" '
      + 'and from each other, showing the word in different situations,'
      + '"form":"what form the given word is, if it is not the dictionary form"}\n\n'
      + 'Every capitalised single German word is a noun: give cat "noun" and its article. '
      + '"en" is at most 4 words. "ex" is a German sentence with no English inside it, '
      + 'and "exEn" is its translation. Correct a clear misspelling in "de". '
      + 'Separable verbs keep their prefix.\n\n'
      + 'INFLECTED FORMS. The word may be conjugated or declined. Put its DICTIONARY form in '
      + '"de" — the infinitive for a verb, the nominative singular for a noun — and describe '
      + 'the form you were given in "form", in under six words, e.g. "Partizip II of anziehen" '
      + 'or "dative plural of das Kind". Leave "form" empty if the word is already the '
      + 'dictionary form.\n\n'
      + 'NEVER SUBSTITUTE A DIFFERENT WORD. "de" must be the dictionary form of the word you '
      + 'were given, not of a word that merely looks or sounds similar. angezogen is anziehen, '
      + 'never umziehen or ziehen. If you cannot identify the word, put it in "de" unchanged '
      + 'and write "not recognised" in "form".';
  }
  function qStat(m,err){
    var s=$("q-stat"); if(!s) return;
    s.textContent=m||""; s.className="qstat"+(err?" err":"");
  }
  // same, plus a button that opens the card in question
  function qStatCard(msg, id, err){
    var s=$("q-stat"); if(!s) return;
    s.textContent=""; s.className="qstat"+(err?" err":"");
    var line=document.createElement("div"); line.textContent=msg; s.appendChild(line);
    var b=document.createElement("button");
    b.className="act"; b.style.marginTop="8px"; b.textContent="Open it →";
    b.addEventListener("click", function(){ openWord(id); });
    s.appendChild(b);
  }

  var lastLookup="", lookupTimer=null, looking=false;


  /* ---- one box: the app works out whether it is a word or a note ---- */
  var kindOverride="", kindFor=null;   // "word" or "note" when you have corrected it
  function setKind(k){ kindOverride=k||""; kindFor = k ? $("q-word").value : null; }

  function looksLikeNote(t){
    t=String(t||"").trim();                       // a trailing Enter is not a second line
    if(!t) return false;
    var words=t.split(/\s+/);
    if(words.length===1) return false;            // one word is always a word
    if(/\n/.test(t)) return true;                 // a real line break inside the text
    if(/[:;]/.test(t)) return true;               // a heading
    if(/,\s*\S+\s*,/.test(t)) return true;       // a list of three or more
    return words.length > 6;                      // longer than a phrase
  }
  function currentKind(){
    var t=$("q-word").value;
    if(kindOverride && kindFor===t) return kindOverride;   // the text changed: the override is stale
    if(kindOverride) setKind("");
    return looksLikeNote(t) ? "note" : "word";
  }
  function paintKind(){
    var el=$("q-kind"); if(!el) return;
    var txt=norm($("q-word").value);
    el.innerHTML="";
    if(!txt) return;
    var kind=currentKind();
    var lab=document.createElement("span");
    lab.textContent = kind==="note" ? "Reading this as a note." : "Reading this as one word or phrase.";
    el.appendChild(lab);
    var sw=document.createElement("button");
    sw.textContent = kind==="note" ? "Treat as a word" : "Treat as a note";
    sw.addEventListener("click", function(){
      setKind(kind==="note" ? "word" : "note");
      paintKind();
    });
    el.appendChild(sw);
    paintButtons();
  }

  // while one button is working the other must not look pressable
  function lockLookup(on){
    var l=$("q-look"), f=$("q-fill");
    if(l) l.disabled=on;
    if(f) f.disabled=on;
    if(!on) paintButtons();
  }

  // a pasted lesson and a single word need different buttons
  function paintButtons(){
    var l=$("q-look"), f=$("q-fill");
    var isNote = !!$("q-word").value.trim() && currentKind()==="note";
    if(l) l.textContent = isNote ? "Save as lesson" : "Look it up";
    if(f) f.textContent = isNote ? "Organise with AI" : "Look up & save";
  }

  // show what the word means without putting it in the deck
  function lookOnly(){
    if(currentKind()==="note"){ saveLesson(); return; }   // paste kept word for word, no AI
    var np=$("n-preview"); if(np) np.innerHTML="";
    var word=norm($("q-word").value);
    if(!word){ $("q-word").focus(); return; }
    if(looking) return;
    if(!gOn()){
      qStat(signedIn()?"Choose a model in Settings, or add it manually below."
                      :"Sign in from Settings, or add it manually below.", true);
      return;
    }
    looking=true;
    var btn=$("q-look"); lockLookup(true);
    var t0=Date.now();
    var tick=setInterval(function(){
      var secs=Math.round((Date.now()-t0)/1000);
      btn.textContent="Looking… "+secs+"s";
      if(secs===8) qStat("Still waiting. "+(waitHint()||"The free tier is busy — it will arrive."));
    }, 1000);
    $("q-result").innerHTML="";
    qStat(waitHint());          // set last: the old order wiped it immediately

    var hit=dictGet(word);
    (hit ? Promise.resolve((function(){
             var cc=cardFromDict(hit, word); cc._form = hit.form || ""; return cc;
           })())
         : (knownModels().length ? Promise.resolve() : listModels().catch(function(){}))
             .then(function(){ return gJson(lookupPrompt(word)); })
             .then(function(r){
               if(!r||typeof r!=="object") throw new Error("unreadable answer");
               var c=cardFromFull(r, word);
               dictPut(word, { cat:c.cat, art:c.art, de:c.de, en:c.en, pl:c.pl, conj:c.conj, kasus:c.kasus,
                               past:c.past, prep:c.prep, pattern:c.pattern, ex:c.ex, exEn:c.exEn,
                               extra:c.extra||null,
                               form:(r&&typeof r.form==="string")?norm(r.form):"", _t:Date.now() });
               c._form = (r && typeof r.form==="string") ? norm(r.form) : "";
               return c;
             }))
      .then(function(c){ showLookup(c, word); })
      .catch(function(e){ qStat(gErr(e), true); })
      .then(function(){
        clearInterval(tick);
        looking=false; lockLookup(false);
      });
  }

  var lookWord="";
  // everything the deep dive returned — grammar included — on the lookup card
  function lookMore(c){
    var x=c.extra; if(!x) return null;
    var box=document.createElement("div"); box.className="lookmore";
    var vt=verbTable(c); if(vt) box.appendChild(vt);
    if(x.collocations && x.collocations.length){
      var sc=sect("Expressions you will meet");
      x.collocations.forEach(function(e){ if(e&&e.de) sc.appendChild(pair(e.de, e.en)); });
      box.appendChild(sc);
    }
    if((x.synonyms&&x.synonyms.length)||(x.opposites&&x.opposites.length)){
      var ss=sect("Related words");
      (x.synonyms||[]).forEach(function(e){ if(e&&e.de) ss.appendChild(pair(e.de, e.note)); });
      (x.opposites||[]).forEach(function(e){ if(e&&e.de) ss.appendChild(pair("↔ "+e.de, e.note, "op")); });
      box.appendChild(ss);
    }
    if(x.contexts && x.contexts.length){
      var sx=sect("Other contexts");
      x.contexts.forEach(function(e){ if(e&&e.where) sx.appendChild(pair(e.where, e.note)); });
      box.appendChild(sx);
    }
    if(x.trap){
      var t=document.createElement("div"); t.className="xtrap"; t.textContent=x.trap; box.appendChild(t);
    }
    return box.childNodes.length ? box : null;
  }

  function showLookup(c, asked, replaying){
    lookWord = asked || c.de || "";
    if(!replaying && window.history && history.pushState){
      // so Back returns to the word you were reading, not out of the screen
      try{ history.pushState({ v:"add", w:wordId, look:lookWord }, ""); navDepth++; }catch(e){}
    }
    var box=$("q-result");
    box.innerHTML="";
    var card=document.createElement("div");
    // a noun carries its article colour across the whole card
    var g=(c.cat==="noun" && /^(der|das|die)$/.test(c.art||"")) ? c.art : "";
    card.className="lookcard"+(g?" g-"+g:"");

    var h=document.createElement("h3");
    h.textContent=(g?c.art+" ":"")+c.de;
    card.appendChild(h);

    if(asked && fold(asked)!==fold(c.de)){
      var fl=document.createElement("div");
      fl.className="lookform";
      fl.textContent="you typed “"+asked+"”";
      card.appendChild(fl);
    }

    var unknown = /not recognised/i.test(c._form||"") || !norm(c.en);
    if(unknown){
      var warn=document.createElement("div");
      warn.className="looksub";
      warn.textContent="Not a German word the dictionary knows. Check the spelling — "
                     + "umlauts matter (ä, ö, ü) and so do compound joins.";
      card.appendChild(warn);
      var again=mkBtn("Edit and try again", function(){
        var qb=$("q-word"); if(qb){ qb.focus(); qb.setSelectionRange(qb.value.length, qb.value.length); }
      });
      again.style.marginTop="10px";
      card.appendChild(again);
      box.appendChild(card);
      return;                                  // no Save, no Hear, no deep dive
    }

    var bits=[];
    if(c.en) bits.push(c.en);
    if(c.cat==="noun"&&c.pl) bits.push("Plural: "+c.pl);
    if(c.cat==="verb"&&c.conj) bits.push(c.conj);
    if(c.cat==="verb"&&c.past) bits.push(c.past);
    if(c.prep) bits.push(c.prep);
    var sub=document.createElement("div");
    sub.className="looksub"; sub.textContent=bits.join(" · ");
    card.appendChild(sub);

    // every sentence gets its own panel, so they never run together
    function addExample(de, en){
      if(!norm(de)) return;
      var ex=document.createElement("div"); ex.className="lookex";
      var d=document.createElement("div"); d.textContent=de; ex.appendChild(d);
      if(norm(en)){ var i2=document.createElement("i"); i2.textContent=en; ex.appendChild(i2); }
      card.appendChild(ex);
    }
    var seen={};
    addExample(c.ex, c.exEn);
    if(norm(c.ex)) seen[fold(c.ex)]=1;
    ((c.extra&&c.extra.examples)||[]).slice(0,7).forEach(function(e){
      if(!e || seen[fold(e.de||"")]) return;
      seen[fold(e.de||"")]=1;
      addExample(e.de, e.en);
    });

    var more=lookMore(c);
    if(more) card.appendChild(more);

    if(localStorage.getItem("gvt-en")==="1") card.classList.add("showen");

    var bar=document.createElement("div");
    bar.className="rdbar"; bar.style.marginTop="12px";
    var enb=mkBtn("", function(){
      var on=card.classList.toggle("showen");
      localStorage.setItem("gvt-en", on?"1":"0");
      paintEn();
    });
    function paintEn(){
      var on=card.classList.contains("showen");
      enb.textContent = on ? "Hide EN" : "Show EN";
      enb.classList.toggle("done", on);
    }
    paintEn();
    bar.appendChild(enb);
    bar.appendChild(mkBtn("🔊 Hear it", function(){
      sayOne((c.cat==="noun"&&c.art?c.art+" ":"")+c.de, 1);
    }));
    var x=c.extra||{};
    var deepDone = !!(x.collocations&&x.collocations.length) || !!(x.synonyms&&x.synonyms.length)
                || !!(x.verb&&x.verb.praesens) || !!x.trap;
    if(!deepDone){
      var deep=mkBtn("More examples & grammar", function(){
        deep.disabled=true; deep.textContent="Fetching…";
        fetchExtra(c).then(function(r){
          var x=cleanExtra(r);
          var had=(c.extra&&c.extra.examples)||[];          // keep what is already on screen
          setTimeout(function(){ rememberVerb(c); },0);
          x.examples=cleanExamples(had.concat(x.examples||[]));
          if(hasExtra(x)){ c.extra=x; showLookup(c, asked); }
          else { deep.disabled=false; deep.textContent="Nothing more found"; }
        }).catch(function(e){ deep.disabled=false; deep.textContent=gErr(e); });
      });
      bar.appendChild(deep);
    }
    var already=live().filter(function(x){ return fold(x.de)===fold(c.de); })[0];
    if(already){
      var n=document.createElement("button");
      n.className="act"; n.textContent="✓ Already in your cards"; n.disabled=true;
      bar.appendChild(n);
    }else{
      bar.appendChild(mkBtn("+ Save as card", function(){
        cards.unshift(c); save();
        toast("Saved "+c.de);
        $("q-word").value=""; setKind(""); lookWord=""; paintKind();
        box.innerHTML="";
        qStatCard("Saved "+c.de, c.id);
      }));
    }
    card.appendChild(bar);
    box.appendChild(card);
  }

  function aiFill(auto){
    var word=norm($("q-word").value);
    if(!word){ $("q-word").focus(); return; }
    if(currentKind()==="note"){ addNote(); return; }   // a list belongs in a note
    if(looking) return;
    if(!gOn()){
      qStat(signedIn()?"Choose a model in Settings, or add it manually below."
                              :"Sign in from Settings, or add it manually below.", true);
      return;
    }
    lastLookup=word; looking=true;
    var btn=$("q-fill"); lockLookup(true); btn.textContent="Looking it up…"; qStat("");

    var t0=Date.now();
    var tick=setInterval(function(){
      var secs=Math.round((Date.now()-t0)/1000);
      btn.textContent="Saving… "+secs+"s";
      if(secs===8) qStat("Still waiting. "+(waitHint()||"The free tier is busy — it will arrive."));
    }, 1000);
    var cached=dictGet(word);
    (cached ? Promise.resolve(null)
            : (knownModels().length ? Promise.resolve() : listModels().catch(function(){}))
                .then(function(){ return gJson(lookupPrompt(word)); }))
      .then(function(r){
        if(cached){ draft=cardFromDict(cached, word); }
        else{
          if(!r||typeof r!=="object") throw new Error("unreadable answer");
          draft=cardFromFull(r, word);
          dictPut(word, { cat:draft.cat, art:draft.art, de:draft.de, en:draft.en, pl:draft.pl, kasus:draft.kasus,
                          conj:draft.conj, past:draft.past, prep:draft.prep, pattern:draft.pattern,
                          ex:draft.ex, exEn:draft.exEn, extra:draft.extra||null,
                          form:(r&&typeof r.form==="string")?norm(r.form):"", _t:Date.now() });
        }
        var dup=live().filter(function(x){ return fold(x.de)===fold(draft.de) && x.cat===draft.cat; })[0];
        if(dup){ qStatCard(draft.de+" is already saved", dup.id); return; }
        cards.unshift(draft); save();          // saved straight away — nothing to lose
        if(draft.cat==="noun" && !draft.aiArt && gOn()) verifyArticle(draft.id);
        // the deep dive came with the card; no second request
        editing=true; justAdded=true;
        $("q-word").value=""; lastLookup=""; setKind("");
        openForm();
        toast("Saved — check it below");
      })
      .catch(function(e){ qStat(gErr(e)+" (after "+Math.round((Date.now()-t0)/1000)+"s)", true); })
      .then(function(){
        clearInterval(tick);
        looking=false; lockLookup(false);
      });
  }
  on("q-fill", "click", function(){ aiFill(false); });
  on("q-look", "click", lookOnly);
  on("q-word", "keydown", function(e){
    // Enter looks it up; Shift+Enter is a new line, for pasting a list
    if(e.key==="Enter" && !e.shiftKey){ e.preventDefault(); clearTimeout(lookupTimer); lookOnly(); }
  });
  on("q-word", "input", function(){
    setKind("");
    paintKind();
    if(!norm(this.value)){ lastLookup=""; qStat(""); $("q-result").innerHTML=""; }
  });

  function fillGaps(){
    var word=norm(val("x-de")); if(!word) return;
    if(!gOn()){ toast(signedIn()?"Choose a model in Settings":"Sign in from Settings"); return; }
    var btn=$("f-ai"); btn.disabled=true; btn.textContent="Looking it up…";
    gJson(lookupPrompt(word))
      .then(function(r){
        var map={"x-en":r.en,"x-pl":r.pl,"x-conj":r.conj,"x-past":r.past,
                 "x-prep":r.prep,"x-pattern":r.pattern,"x-ex":r.ex,"x-exEn":r.exEn};
        Object.keys(map).forEach(function(k){
          var el=$(k); if(el && !norm(el.value) && map[k]) el.value=norm(String(map[k]));
        });
        if(draft.cat==="noun" && !draft.art && ["der","das","die"].indexOf(r.art)>-1){
          draft.art=r.art; draft.aiArt=r.art;
          $("form-fields").querySelectorAll(".gbtn").forEach(function(x){
            x.classList.toggle("on", x.getAttribute("data-g")===r.art);
          });
        }
        toast("Filled the empty fields");
      })
      .catch(function(e){ toast(gErr(e)); })
      .then(function(){ btn.disabled=false; btn.textContent="✦ Fill empty fields with AI"; });
  }

  function verifyArticle(id){
    var c=cards.filter(function(x){ return x.id===id; })[0];
    if(!c||c.cat!=="noun"||!c.de) return;
    gJson(lookupPrompt(c.de)).then(function(r){
      var art=["der","das","die"].indexOf(r.art)>-1?r.art:"";
      if(!art) return;
      var liveC=cards.filter(function(x){ return x.id===id; })[0];
      if(!liveC||liveC.art===art) return;
      liveC.art=art; liveC.aiArt=art; touch(liveC); save();
      toast("Moved "+liveC.de+" to "+art);
      refresh();
    }).catch(function(){});
  }

  /* ============ deep dive on one word ============ */
  function explorePrompt(c){
    var w=(c.cat==="noun"&&c.art?c.art+" ":"")+c.de;
    return 'You are a German lexicographer writing for a learner at level '+level+'.\n'
      + 'Word: "'+w+'"'+(c.en?' (means: '+c.en+')':'')+'\n\n'
      + 'Reply with ONLY one JSON object, no other text, using exactly these keys:\n'
      + '{"freq":1-5 how common the word is in everyday German, 5 = you meet it daily,'
      + '"freqNote":"six words on where it turns up",'
      + '"why":"one sentence on why it is worth learning",'
      + '"examples":[{"de":"sentence at level '+level+'","en":"translation"}] exactly 3,'
      + '"collocations":[{"de":"a set phrase or very common word pairing","en":"what it means"}] 2 to 4,'
      + '"synonyms":[{"de":"word","note":"how it differs, max 8 words"}] up to 3,'
      + '"opposites":[{"de":"word","note":"max 6 words"}] up to 2,'
      + '"contexts":[{"where":"a situation or field","note":"what it means there, max 12 words"}] up to 3,'
      + (c.cat==="verb"
          ? '"verb":{"praesens":{"ich":"","du":"","er":"","wir":"","ihr":"","sie":""},'
            + '"praeteritum":"the ich form","perfekt":"ich habe/bin + participle",'
            + '"kasus":"Akkusativ, Dativ, Akkusativ und Dativ, or empty if it takes no object",'
            + '"separable":true or false,"reflexive":true or false},'
          : '')
      + (c.cat==="noun"
          ? '"noun":{"plural":"die ...","genitiv":"des ..."},'
          : '')
      + '"trap":"the single mistake learners make with this word, one sentence"}\n'
      + 'Leave a list empty if there is genuinely nothing worth saying. Plain text inside the JSON, no markdown.';
  }

  function sect(title){
    var d=document.createElement("div");
    d.className="xsec";
    var h=document.createElement("h4"); h.textContent=title; d.appendChild(h);
    return d;
  }
  function pair(de, en, cls){
    var r=document.createElement("div");
    r.className="xrow";
    var a=document.createElement("b"); a.className=cls||"de"; a.textContent=de; r.appendChild(a);
    if(en){ var b=document.createElement("span"); b.textContent=en; r.appendChild(b); }
    return r;
  }

  function renderExtra(){
    var wrap=$("extra-wrap");
    wrap.innerHTML="";
    if(!draft) return;
    var x=draft.extra;

    var bar=document.createElement("div");
    bar.className="xbar";
    var go=document.createElement("button");
    go.className="btn";
    go.textContent = x ? "✦ Explore again" : "✦ Explore this word";
    go.addEventListener("click", function(){ explore(go); });
    bar.appendChild(go);
    wrap.appendChild(bar);

    if(!x) return;

    var box=document.createElement("div");
    box.className="xbox";

    if(x.freq){
      var f=document.createElement("div");
      f.className="xfreq";
      var dots=document.createElement("span"); dots.className="xdots";
      for(var i=1;i<=5;i++){
        var d=document.createElement("i");
        if(i<=x.freq) d.className="on";
        dots.appendChild(d);
      }
      f.appendChild(dots);
      var lbl=document.createElement("span");
      lbl.className="xlab";
      lbl.textContent=["","rare","uncommon","useful","common","everyday"][x.freq]||"";
      f.appendChild(lbl);
      if(x.freqNote){
        var fn=document.createElement("span"); fn.className="xnote"; fn.textContent=x.freqNote; f.appendChild(fn);
      }
      box.appendChild(f);
    }
    if(x.why){
      var w=document.createElement("p"); w.className="xwhy"; w.textContent=x.why; box.appendChild(w);
    }
    if(x.examples && x.examples.length){
      var se=sect("Examples");
      x.examples.forEach(function(e){ if(e&&e.de) se.appendChild(pair(e.de, e.en)); });
      var more=document.createElement("button");
      more.className="act"; more.textContent="+ 3 more examples";
      more.addEventListener("click", function(){ moreExamples(more); });
      se.appendChild(more);
      box.appendChild(se);
    }
    if(x.collocations && x.collocations.length){
      var sc=sect("Expressions you will meet");
      x.collocations.forEach(function(e){ if(e&&e.de) sc.appendChild(pair(e.de, e.en)); });
      box.appendChild(sc);
    }
    if((x.synonyms&&x.synonyms.length)||(x.opposites&&x.opposites.length)){
      var ss=sect("Related words");
      (x.synonyms||[]).forEach(function(e){ if(e&&e.de) ss.appendChild(pair(e.de, e.note)); });
      (x.opposites||[]).forEach(function(e){ if(e&&e.de) ss.appendChild(pair("↔ "+e.de, e.note, "op")); });
      box.appendChild(ss);
    }
    if(x.contexts && x.contexts.length){
      var sx=sect("Other contexts");
      x.contexts.forEach(function(e){ if(e&&e.where) sx.appendChild(pair(e.where, e.note)); });
      box.appendChild(sx);
    }
    if(x.trap){
      var t=document.createElement("div");
      t.className="xtrap";
      t.textContent=x.trap;
      box.appendChild(t);
    }
    if(ttsFnAvailable()){
      var sp=document.createElement("button");
      sp.className="act"; sp.textContent="🔊 Hear the examples";
      sp.addEventListener("click", function(){
        speak((x.examples||[]).map(function(e){ return e.de; }).join(" "));
      });
      box.appendChild(sp);
    }
    wrap.appendChild(box);
  }
  function ttsFnAvailable(){ return !!window.speechSynthesis; }

  function fetchExtra(card){ return gJson(explorePrompt(card)); }

  function explore(btn){
    if(!gOn()){ toast(signedIn()?"Choose a model in Settings":"Sign in from Settings"); return; }
    var de=norm(val("x-de"));
    if(!de){ toast("Type the word first"); return; }
    draft.de=de;
    btn.disabled=true; btn.textContent="Looking…";
    fetchExtra(draft)
      .then(function(r){
        if(!r||typeof r!=="object") throw new Error("unreadable answer");
        draft.extra=cleanExtra(r);
        renderExtra();
      })
      .catch(function(e){
        toast(gErr(e));
        btn.disabled=false; btn.textContent=draft.extra?"✦ Explore again":"✦ Explore this word";
      });
  }

  function moreExamples(btn){
    if(!gOn()){ toast("Sign in and choose a model first"); return; }
    btn.disabled=true; btn.textContent="Adding…";
    var have=(draft.extra&&draft.extra.examples||[]).map(function(e){ return e.de; }).join(" | ");
    var w=(draft.cat==="noun"&&draft.art?draft.art+" ":"")+draft.de;
    gJson('Give three more German example sentences using "'+w+'" at level '+level+'.\n'
        + 'Do not repeat these: '+have+'\n'
        + 'Reply with ONLY {"examples":[{"de":"","en":""},{"de":"","en":""},{"de":"","en":""}]}')
      .then(function(r){
        var add=(r&&r.examples)||[];
        if(!add.length) throw new Error("nothing came back");
        draft.extra=draft.extra||{};
        draft.extra.examples=cleanExamples((draft.extra.examples||[]).concat(add));
        renderExtra();
      })
      .catch(function(e){
        toast(gErr(e));
        btn.disabled=false; btn.textContent="+ 3 more examples";
      });
  }

  // present tense with pronouns, plus the case the verb governs
  function verbTable(c){
    var inf=String(c.de||"").replace(/^sich\s+/,"");
    var L=(typeof LEARNED!=="undefined" && LEARNED) ? LEARNED[inf] : null;
    // the curated list is surest, then whatever the lookup reported, then the deep dive
    var known=knownCase(c.de) || cleanKasus(c.kasus) || (L&&L.kas) || "";
    var v=c.extra && c.extra.verb;
    if(c.cat!=="verb" && !v && !known) return null;
    v = v ? Object.create(v) : { praesens:{}, praeteritum:"", perfekt:"" };
    v.kasus = known || cleanKasus(v.kasus);     // the reference list overrules a guess
    var box=document.createElement("div");
    box.className="vt";

    var tags=document.createElement("div"); tags.className="vtags";
    if(v.kasus){
      var k=document.createElement("button"); k.className="vtag kas";
      k.textContent="+ "+v.kasus;
      k.title="Open the verb list";
      k.addEventListener("click", function(){
        verbTab = v.kasus===VERB_LISTS.dat.label ? "dat"
                : v.kasus===VERB_LISTS.both.label ? "both" : "akk";
        verbQuery=""; go("verbs");
      });
      tags.appendChild(k);
    }
    if(c.prep){ var pp=document.createElement("span"); pp.className="vtag"; pp.textContent=c.prep; tags.appendChild(pp); }
    if(v.separable){ var sp=document.createElement("span"); sp.className="vtag"; sp.textContent="trennbar"; tags.appendChild(sp); }
    if(v.reflexive){ var rf=document.createElement("span"); rf.className="vtag"; rf.textContent="reflexiv"; tags.appendChild(rf); }
    if(tags.childNodes.length) box.appendChild(tags);

    var tenses=conjugate(c);
    if(tenses){
      var labels=["ich","du","er/sie/es","wir","ihr","sie/Sie"];
      var keys=["ich","du","er","wir","ihr","sie"];

      var tabs=document.createElement("div"); tabs.className="ttabs";
      var grid=document.createElement("div"); grid.className="vgrid";
      var foot=document.createElement("div"); foot.className="tnote";
      var picked=0;

      function paint(){
        [].slice.call(tabs.childNodes).forEach(function(t,i){ t.classList.toggle("on", i===picked); });
        grid.innerHTML="";
        var t=tenses[picked];
        keys.forEach(function(k,i){
          var pr=document.createElement("span"); pr.className="vp"; pr.textContent=labels[i];
          var fm=document.createElement("b"); fm.textContent=t.forms[k];
          grid.appendChild(pr); grid.appendChild(fm);
        });
        foot.textContent=t.note||"";
        foot.classList.toggle("hide", !t.note);
      }
      tenses.forEach(function(t,i){
        var b2=document.createElement("button"); b2.className="ttab"; b2.textContent=t.name;
        b2.addEventListener("click", function(){ picked=i; paint(); });
        tabs.appendChild(b2);
      });
      paint();
      box.appendChild(tabs); box.appendChild(grid); box.appendChild(foot);

      var imp=imperativeOf(c);
      var il=document.createElement("div"); il.className="vline";
      var ia=document.createElement("span"); ia.textContent="Imperativ";
      var ib=document.createElement("b"); ib.textContent=imp.du+"  "+imp.ihr+"  "+imp.Sie;
      il.appendChild(ia); il.appendChild(ib); box.appendChild(il);
    }

    if(!box.childNodes.length) return null;
    return box;
  }

  // what a card shows during review: German large, English behind a toggle
  function studyExtra(c, skipVerb){
    var box=document.createElement("div");
    box.className="sx";
    var x=c.extra;
    if(!x) return box;

    var head=document.createElement("div");
    head.className="sxhead";
    var t=document.createElement("span");
    t.textContent="Mehr dazu";
    head.appendChild(t);
    var enOn = localStorage.getItem("gvt-en")==="1";
    var en=document.createElement("button");
    en.className="act"+(enOn?" done":"");
    en.textContent = enOn ? "Hide EN" : "Show EN";
    if(enOn) box.classList.add("showen");
    en.addEventListener("click", function(){
      var on=box.classList.toggle("showen");
      en.classList.toggle("done", on);
      en.textContent = on ? "Hide EN" : "Show EN";
      localStorage.setItem("gvt-en", on?"1":"0");
    });
    head.appendChild(en);
    var sp=document.createElement("button");
    sp.className="act"; sp.textContent="🔊";
    sp.addEventListener("click", function(){
      speak((x.examples||[]).map(function(e){ return e.de; }).join(" "));
    });
    head.appendChild(sp);
    box.appendChild(head);

    var vt=skipVerb ? null : verbTable(c);
    if(vt) box.appendChild(vt);

    var add=function(items, pick, note){
      if(!items || !items.length) return;
      items.forEach(function(e){
        var de=pick(e); if(!de) return;
        var r=document.createElement("div"); r.className="sxr";
        var a=document.createElement("b"); a.textContent=de; r.appendChild(a);
        var n=note(e);
        if(n){ var b=document.createElement("span"); b.className="sxen"; b.textContent=n; r.appendChild(b); }
        box.appendChild(r);
      });
    };
    add(x.examples,     function(e){ return e.de; },    function(e){ return e.en; });
    add(x.collocations, function(e){ return e.de; },    function(e){ return e.en; });
    add(x.synonyms,     function(e){ return "≈ "+e.de; }, function(e){ return e.note; });
    add(x.opposites,    function(e){ return "↔ "+e.de; }, function(e){ return e.note; });
    return box;
  }

  /* ============ highlight anything, save it ============ */
  (function(){
    var btn=$("selsave"); if(!btn) return;
    var held="", timer=null;

    function inField(node){
      var e=node&&(node.nodeType===1?node:node.parentNode);
      while(e&&e!==document.body){
        var t=(e.tagName||"").toLowerCase();
        if(t==="input"||t==="textarea"||e.isContentEditable) return true;
        e=e.parentNode;
      }
      return false;
    }
    function look(){
      var sel, txt="";
      try{ sel=window.getSelection(); txt=String(sel||"").trim(); }catch(e){}
      if(txt.length>=3 && sel && sel.anchorNode && !inField(sel.anchorNode)){
        held=txt;
        btn.textContent="＋ Save highlighted ("+txt.split(/\s+/).length+" words)";
        btn.classList.remove("hide");
      }else{
        held="";
        btn.classList.add("hide");
      }
    }
    document.addEventListener("selectionchange", function(){
      clearTimeout(timer); timer=setTimeout(look, 180);
    });
    btn.addEventListener("mousedown", function(e){ e.preventDefault(); });   // keep the selection
    btn.addEventListener("click", function(){
      var t=held;
      btn.classList.add("hide"); held="";
      try{ window.getSelection().removeAllRanges(); }catch(e){}
      if(t) noteFromText(t);
    });
  })();

  /* ============ notes ============ */

  function notePrompt(text){
    return 'You are organising a German learner\'s study note. The learner is at level '+level+'.\n\n'
      + 'What they typed:\n"""\n'+text+'\n"""\n\n'
      + 'HARD RULES — breaking these makes the note useless:\n'
      + '1. Use EXACTLY the German words the learner wrote. Correct spelling and capitalisation only.\n'
      + '2. NEVER swap a word for a synonym, a related word, or a different part of speech. '
      + 'If they wrote the adjective "ledig", the card is "ledig" — not "Einzel", not "Single".\n'
      + '3. Include EVERY item they listed. None may be left out.\n'
      + '4. You may add the topic word itself if it is a real German word, but add nothing else.\n'
      + '5. NEVER break a phrase into the words it is made of. One phrase is ONE card. '
      + 'For "sich verstehen mit" the single card is "sich verstehen mit" — never sich, verstehen and mit as three cards.\n\n'
      + 'Worked example. Input: "familienstand: ledig, verheiratet"\n'
      + 'words must be exactly: Familienstand (noun, der), ledig (other), verheiratet (other).\n'
      + 'Wrong: Ehe, Einzel, Witwer — those are different words the learner never wrote.\n\n'
      + 'Reply with ONLY one JSON object:\n'
      + '{"title":"short title, German if the topic is German",'
      + '"summary":"one short English line on what this note covers",'
      + '"sections":[{"heading":"","lines":["German item — short English gloss"]}],'
      + '"words":[{"de":"the learner\'s word, spelled correctly, no article",'
      + '"art":"der, das or die for nouns, else empty","cat":"noun|verb|expr|other",'
      + '"en":"short English meaning","pl":"plural for nouns, else empty",'
      + '"ex":"one German example sentence at level '+level+' using this exact word",'
      + '"exEn":"its English translation"}]}\n'
      + 'Every word needs its own example sentence. No markdown.';
  }

  function nStat(m, err){
    var el=$("n-stat"); if(!el) return;
    el.textContent=m||""; el.className="qstat"+(err?" err":"");
  }

  // take a tutor answer into the note organiser, where it becomes cards
  function noteFromText(text){
    if(!gOn()){ toast(signedIn()?"Choose a model in Settings":"Sign in from Settings"); return; }
    var t=String(text||"").slice(0,4000);
    go("add");
    var box=$("q-word");
    if(box){ box.value=t; }
    if(looksLikeNote(t)){
      setKind("note"); paintKind();
      toast("Organising this answer…");
      addNote();
    }else{
      setKind(""); paintKind();          // one word or a short phrase: look it up properly
      lookOnly();
    }
  }

  /* ============ conjugation ============ */
  // Irregular principal parts: [du, er, ich-Präteritum, Partizip II, auxiliary]
  // Everything not listed here is weak and is generated from the infinitive.
  var IRREG={
    "auffallen":["fällst auf","fällt auf","fiel auf","aufgefallen","sein"],
    "ausweichen":["weichst aus","weicht aus","wich aus","ausgewichen","sein"],
    "einfallen":["fällst ein","fällt ein","fiel ein","eingefallen","sein"],
    "entsprechen":["entsprichst","entspricht","entsprach","entsprochen","haben"],
    "gefallen":["gefällst","gefällt","gefiel","gefallen","haben"],
    "gelingen":["gelingst","gelingt","gelang","gelungen","sein"],
    "helfen":["hilfst","hilft","half","geholfen","haben"],
    "leidtun":["tust leid","tut leid","tat leid","leidgetan","haben"],
    "raten":["rätst","rät","riet","geraten","haben"],
    "unterliegen":["unterliegst","unterliegt","unterlag","unterlegen","sein"],
    "verzeihen":["verzeihst","verzeiht","verzieh","verziehen","haben"],
    "wehtun":["tust weh","tut weh","tat weh","wehgetan","haben"],
    "widersprechen":["widersprichst","widerspricht","widersprach","widersprochen","haben"],
    "zusehen":["siehst zu","sieht zu","sah zu","zugesehen","haben"],
    "begegnen":["begegnest","begegnet","begegnete","begegnet","sein"],
    "folgen":["folgst","folgt","folgte","gefolgt","sein"],
    "passieren":["passierst","passiert","passierte","passiert","sein"],
    "anvertrauen":["vertraust an","vertraut an","vertraute an","anvertraut","haben"],
    "beweisen":["beweist","beweist","bewies","bewiesen","haben"],
    "bringen":["bringst","bringt","brachte","gebracht","haben"],
    "empfehlen":["empfiehlst","empfiehlt","empfahl","empfohlen","haben"],
    "geben":["gibst","gibt","gab","gegeben","haben"],
    "leihen":["leihst","leiht","lieh","geliehen","haben"],
    "schreiben":["schreibst","schreibt","schrieb","geschrieben","haben"],
    "senden":["sendest","sendet","sandte","gesandt","haben"],
    "stehlen":["stiehlst","stiehlt","stahl","gestohlen","haben"],
    "überlassen":["überlässt","überlässt","überließ","überlassen","haben"],
    "verbieten":["verbietest","verbietet","verbot","verboten","haben"],
    "verschweigen":["verschweigst","verschweigt","verschwieg","verschwiegen","haben"],
    "versprechen":["versprichst","verspricht","versprach","versprochen","haben"],
    "wegnehmen":["nimmst weg","nimmt weg","nahm weg","weggenommen","haben"],
    "essen":["isst","isst","aß","gegessen","haben"],
    "einladen":["lädst ein","lädt ein","lud ein","eingeladen","haben"],
    "finden":["findest","findet","fand","gefunden","haben"],
    "haben":["hast","hat","hatte","gehabt","haben"],
    "halten":["hältst","hält","hielt","gehalten","haben"],
    "heißen":["heißt","heißt","hieß","geheißen","haben"],
    "helfen2":null,
    "hören":["hörst","hört","hörte","gehört","haben"],
    "kennen":["kennst","kennt","kannte","gekannt","haben"],
    "lesen":["liest","liest","las","gelesen","haben"],
    "mögen":["magst","mag","mochte","gemocht","haben"],
    "nehmen":["nimmst","nimmt","nahm","genommen","haben"],
    "schließen":["schließt","schließt","schloss","geschlossen","haben"],
    "sehen":["siehst","sieht","sah","gesehen","haben"],
    "tragen":["trägst","trägt","trug","getragen","haben"],
    "treffen":["triffst","trifft","traf","getroffen","haben"],
    "trinken":["trinkst","trinkt","trank","getrunken","haben"],
    "vergessen":["vergisst","vergisst","vergaß","vergessen","haben"],
    "verlassen":["verlässt","verlässt","verließ","verlassen","haben"],
    "verstehen":["verstehst","versteht","verstand","verstanden","haben"],
    "waschen":["wäschst","wäscht","wusch","gewaschen","haben"],
    "anrufen":["rufst an","ruft an","rief an","angerufen","haben"],
    "abholen":["holst ab","holt ab","holte ab","abgeholt","haben"],
    "holen":["holst","holt","holte","geholt","haben"],
    "wiederholen":["wiederholst","wiederholt","wiederholte","wiederholt","haben"]
  };

  // separable verbs, named outright: guessing by prefix would split antworten as an+tworten
  var SEPV={ auffallen:"auf", ausweichen:"aus", einfallen:"ein", zusehen:"zu", zuschauen:"zu",
             zustimmen:"zu", zuhören:"zu", mitteilen:"mit", wegnehmen:"weg", anvertrauen:"an",
             anrufen:"an", abholen:"ab", einladen:"ein", aufmachen:"auf", aufhören:"auf",
             leidtun:"leid", wehtun:"weh", nachrennen:"nach", vorlesen:"vor", vorstellen:"vor" };
  function sepOf(inf){
    var l=(typeof LEARNED!=="undefined" && LEARNED) ? LEARNED[inf] : null;
    var p=(l&&l.sep) || SEPV[inf];              // what the app learned wins over the built-in list
    if(!p || inf.indexOf(p)!==0 || inf.length<=p.length+2) return null;
    return { pre:p, rest:inf.slice(p.length) };
  }

  function vStem(inf){
    inf=String(inf||"").replace(/^sich\s+/,"");
    if(/[eia](?:ln|rn)$/.test(inf)) return inf.slice(0,-1);     // sammeln -> sammel, ändern -> änder
    if(/en$/.test(inf)) return inf.slice(0,-2);                 // lernen -> lern (never -> ler)
    if(/n$/.test(inf)) return inf.slice(0,-1);                  // tun -> tu
    return inf;
  }
  // -est/-et after t/d, and after a consonant+m/n that cannot be pronounced (atmen, rechnen)
  function needsE(st){
    if(/[td]$/.test(st)) return true;                           // arbeitest, findet
    if(/[aeiouäöü]h[mn]$/.test(st)) return false;               // nehmt, not nehmet
    return /[^aeiouäöülrmn][mn]$/.test(st);                     // atmest, rechnet
  }

  // the six Präsens forms. A separable verb is split in all six.
  function praesensOf(inf, stored){
    inf=String(inf||"").replace(/^sich\s+/,"");
    var sep=sepOf(inf), base=sep?sep.rest:inf, tail=sep?(" "+sep.pre):"";
    var st=vStem(base), e=needsE(st)?"e":"";
    var ir=partsFor(inf);
    var out;
    if(ir && (ir.du||ir.er)){
      out={ ich:st.replace(/el$/,"l")+"e"+tail,
            du: ir.du || (st+(/[sßxz]$/.test(st)?"t":e+"st")+tail),
            er: ir.er || (st+e+"t"+tail),
            wir:(sep?base+tail:inf), ihr:st+e+"t"+tail, sie:(sep?base+tail:inf) };
    }else{
      out={ ich:st.replace(/el$/,"l")+"e"+tail,
            du: st+(/[sßxz]$/.test(st)?"t":e+"st")+tail,
            er: st+e+"t"+tail,
            wir:(sep?base+tail:inf),
            ihr:st+e+"t"+tail,
            sie:(sep?base+tail:inf) };
    }
    if(stored) ["ich","du","er","wir","ihr","sie"].forEach(function(k){ if(stored[k]) out[k]=stored[k]; });
    return out;
  }

  function splitPrefix(form){
    var m=String(form||"").match(/^(.*?)\s+([a-zäöü]+)$/);
    return m ? { base:m[1], sep:m[2] } : { base:String(form||""), sep:"" };
  }

  function praeteritumOf(inf, storedIch){
    inf=String(inf||"").replace(/^sich\s+/,"");
    var ir=partsFor(inf), raw = storedIch || (ir?ir.prat:"");
    if(!raw){                                              // weak: stem + te
      var sp0=sepOf(inf), base0=sp0?sp0.rest:inf;
      var st=vStem(base0), e=needsE(st)?"e":"";
      raw = st + e + "te" + (sp0?" "+sp0.pre:"");           // hörte zu, not zuhörte
    }
    raw=String(raw).replace(/^ich\s+/,"");
    var sp=splitPrefix(raw), b=sp.base, tail=sp.sep?(" "+sp.sep):"";
    var weak=/te$/.test(b);
    var ends = weak ? ["","st","","n","t","n"] : ["","st","","en","t","en"];
    if(!weak && /[sßxz]$/.test(b)) ends=["","est","","en","et","en"];
    var P=["ich","du","er","wir","ihr","sie"], out={};
    P.forEach(function(p,i){ out[p]=b+ends[i]+tail; });
    return out;
  }

  function partsOf(inf, storedPerfekt){
    inf=String(inf||"").replace(/^sich\s+/,"");
    var ir=partsFor(inf);
    var part = (ir && ir.part) ? ir.part : null, aux = (ir && ir.aux) ? ir.aux : "haben";
    if(storedPerfekt){
      var m=String(storedPerfekt).replace(/^ich\s+/,"").match(/^(habe|bin)\s+(.+)$/);
      if(m){ aux = m[1]==="bin" ? "sein" : "haben"; part=m[2]; }
    }
    if(!part){                                             // weak: ge- + stem + (e)t
      var sp1=sepOf(inf), base1=sp1?sp1.rest:inf;
      var st=vStem(base1), e=needsE(st)?"e":"";
      var ge = (/^(be|ge|er|ver|zer|ent|emp|miss)/.test(base1) || /ieren$/.test(base1)) ? "" : "ge";
      part = (sp1?sp1.pre:"") + ge + st + e + "t";          // zugehört, not gezuhört
    }
    return { part:part, aux:aux };
  }


  /* ---- principal parts the app works out and keeps for itself ---- */
  var IRRKEY="gvt-irreg-v1";
  function irrLoad(){ try{ return JSON.parse(localStorage.getItem(IRRKEY)||"{}")||{}; }catch(e){ return {}; } }
  var LEARNED=irrLoad();
  function irrSave(){
    var k=Object.keys(LEARNED);
    if(k.length>1200){
      k.sort(function(a,b){ return (LEARNED[a]._t||0)-(LEARNED[b]._t||0); });
      k.slice(0,k.length-1200).forEach(function(x){ delete LEARNED[x]; });
    }
    try{ localStorage.setItem(IRRKEY, JSON.stringify(LEARNED)); }catch(e){}
  }

  var PARTICLE=/\s(ab|an|auf|aus|bei|da|dar|durch|ein|empor|entgegen|entlang|fest|fort|gegenüber|her|herab|heran|herauf|heraus|herein|herum|herunter|hervor|hin|hinab|hinauf|hinaus|hinein|hinter|hinunter|hinzu|los|mit|nach|nieder|über|um|unter|vor|voran|vorbei|vorüber|weg|weiter|wieder|zu|zurecht|zurück|zusammen)$/;

  // "ging / ist gegangen", "half, hat geholfen", "Präteritum: ging – Perfekt: ist gegangen"
  function parsePast(s){
    s=String(s||"").replace(/Pr(ä|ae)teritum\s*:?/ig,"").replace(/Perfekt\s*:?/ig,"").trim();
    if(!s) return null;
    var bits=s.split(/\s*[\/;,–—]\s*|\s+\u2013\s+/).map(function(x){ return x.trim(); }).filter(Boolean);
    if(!bits.length) return null;
    var prat=bits[0].replace(/^(er|sie|es|ich)\s+/i,"").trim();
    var aux="haben", part="";
    for(var i=1;i<bits.length;i++){
      var m=bits[i].match(/^(ist|hat|sind|haben|bin|habe)\s+(.+)$/i);
      if(m){ aux=/^(ist|sind|bin)$/i.test(m[1])?"sein":"haben"; part=m[2].trim(); break; }
      if(!part) part=bits[i].replace(/^(er|sie|es|ich)\s+/i,"").trim();
    }
    if(!part) return null;
    part=part.replace(/\s*\(.*\)$/,"").trim();
    if(!prat || (/\s/.test(prat) && !PARTICLE.test(prat))) prat=prat.split(/\s+/)[0];
    return { prat:prat, part:part, aux:aux };
  }

  function cleanKasus(s){
    s=String(s||"").trim();
    if(!s) return "";
    var d=/dativ/i.test(s), k=/akkusativ/i.test(s);
    if(d&&k) return "Dativ + Akkusativ";
    if(d) return "Dativ";
    if(k) return "Akkusativ";
    return "";
  }

  // the du form follows from the er form, once the stem's last letter is taken into account
  function duFromEr(inf, er){
    er=String(er||"").replace(/^(er|sie|es)\s+/i,"").trim();
    if(!er) return "";
    var sp=splitPrefix(er), tail=sp.sep?(" "+sp.sep):"", e=sp.base;
    var bare=vStem(sepOf(inf)?sepOf(inf).rest:inf);
    var out;
    if(/et$/.test(e))                       out=e.slice(0,-1)+"st";      // arbeitet -> arbeitest
    else{
      var stem=/t$/.test(e)?e.slice(0,-1):e;
      if(/[sßxz]$/.test(stem))              out=stem+"t";                // liest, isst
      else if(/t$/.test(bare))              out=e+"st";                  // rät -> rätst
      else                                   out=stem+"st";              // gibt -> gibst
    }
    return out+tail;
  }

  // remember what a verb's parts are, so every later card conjugates it properly
  function learnVerb(c){
    if(!c || c.cat!=="verb") return;
    var inf=String(c.de||"").replace(/^sich\s+/,"").trim();
    if(!inf) return;
    var v=(c.extra&&c.extra.verb)||null;
    var er="", prat="", part="", aux="";
    if(v && v.praesens && v.praesens.er) er=v.praesens.er;
    if(v && v.praeteritum) prat=String(v.praeteritum).replace(/^ich\s+/,"").trim();
    if(v && v.perfekt){
      var pm=String(v.perfekt).replace(/^ich\s+/,"").match(/^(habe|bin)\s+(.+)$/);
      if(pm){ aux=pm[1]==="bin"?"sein":"haben"; part=pm[2]; }
    }
    if(!er && c.conj)  er=String(c.conj).replace(/^(er|sie|es)\s+/i,"").trim();
    if((!prat||!part) && c.past){
      var p=parsePast(c.past);
      if(p){ if(!prat) prat=p.prat; if(!part) part=p.part; if(!aux) aux=p.aux; }
    }
    if(!prat && !part && !er) return;                  // nothing worth keeping
    var du=(v&&v.praesens&&v.praesens.du) || duFromEr(inf, er);
    // "er zieht um" and "zog um" both say the verb separates; work it out instead of being told
    var sep="";
    [er, prat, du].forEach(function(f){
      if(sep || !f) return;
      var m=String(f).match(PARTICLE);
      if(m && inf.indexOf(m[1])===0) sep=m[1];
    });
    var had=LEARNED[inf]||{};
    var kas=cleanKasus(c.kasus) || cleanKasus(v&&v.kasus);
    LEARNED[inf]={ du:du||had.du||"", er:er||had.er||"", prat:prat||had.prat||"",
                   part:part||had.part||"", aux:aux||had.aux||"haben",
                   sep:sep||had.sep||"", kas:kas||had.kas||"", _t:Date.now() };
    irrSave();
  }

  // an older verb card can be missing its parts or its case: fetch just those, once, quietly
  var vFetching={};
  function ensureVerbFacts(c, after){
    if(!c || c.cat!=="verb") return;
    var inf=String(c.de||"").replace(/^sich\s+/,"").trim();
    if(!inf || vFetching[inf]) return;
    var L=LEARNED[inf]||{}, b=IRREG[inf];
    var haveParts = !!(L.prat||L.part) || !!b || !!(c.past);
    // a verb with no object answers "" for ever, so remember having asked, not just the answer
    var haveCase  = !!(knownCase(c.de) || cleanKasus(c.kasus) || L.kas || L.asked);
    if(haveParts && haveCase) return;
    if(!gOn() || looking) return;
    vFetching[inf]=1;
    gJson('German verb: "'+inf+'".\nReply with JSON only, no other text:\n'
        + '{"conj":"third person singular present, e.g. er geht",'
        + '"past":"Präteritum and Perfekt, e.g. ging / ist gegangen",'
        + '"kasus":"the case it governs: Akkusativ, Dativ, or Dativ + Akkusativ — empty if it takes no object"}')
      .then(function(r){
        if(!r||typeof r!=="object") return;
        if(!c.conj && r.conj) c.conj=norm(String(r.conj));
        if(!c.past && r.past) c.past=norm(String(r.past));
        var k=cleanKasus(r.kasus);
        if(k && !c.kasus) c.kasus=k;
        learnVerb(c);
        LEARNED[inf]=LEARNED[inf]||{};
        LEARNED[inf].asked=Date.now();          // asked and answered, even if the answer was "no object"
        irrSave();
        c.upd=Date.now(); save();
        if(after) after();
      })
      .catch(function(){})
      .then(function(){ delete vFetching[inf]; });
  }

  // built-in table first, then anything the app has worked out since
  function partsFor(inf){
    var b=IRREG[inf];
    var l=LEARNED[inf];
    if(!b && !l) return null;
    return { du:(l&&l.du)||(b&&b[0])||"", er:(l&&l.er)||(b&&b[1])||"",
             prat:(l&&l.prat)||(b&&b[2])||"", part:(l&&l.part)||(b&&b[3])||"",
             aux:(l&&l.aux)||(b&&b[4])||"haben" };
  }

  var AUX={
    haben:{ich:"habe",du:"hast",er:"hat",wir:"haben",ihr:"habt",sie:"haben"},
    sein :{ich:"bin",du:"bist",er:"ist",wir:"sind",ihr:"seid",sie:"sind"},
    hatte:{ich:"hatte",du:"hattest",er:"hatte",wir:"hatten",ihr:"hattet",sie:"hatten"},
    war  :{ich:"war",du:"warst",er:"war",wir:"waren",ihr:"wart",sie:"waren"},
    werde:{ich:"werde",du:"wirst",er:"wird",wir:"werden",ihr:"werdet",sie:"werden"},
    wuerde:{ich:"würde",du:"würdest",er:"würde",wir:"würden",ihr:"würdet",sie:"würden"}
  };
  var PERSONS=["ich","du","er","wir","ihr","sie"];

  // every tense the app shows, built from the principal parts
  function conjugate(c){
    var inf=String(c.de||"").replace(/^sich\s+/,"");
    if(!inf) return null;
    var stored=(c.extra&&c.extra.verb)||{};
    var pres=praesensOf(inf, stored.praesens);
    var prat=praeteritumOf(inf, stored.praeteritum);
    var pp=partsOf(inf, stored.perfekt);
    var refl=/^sich\s/.test(String(c.de||"")) || stored.reflexive;
    var R={ich:"mich",du:"dich",er:"sich",wir:"uns",ihr:"euch",sie:"sich"};
    function join(a,b,p){ return a+(refl?" "+R[p]:"")+" "+b; }
    function build(fn){ var o={}; PERSONS.forEach(function(p){ o[p]=fn(p); }); return o; }

    return [
      { name:"Präsens",         forms:build(function(p){ return pres[p]; }) },
      { name:"Präteritum",      forms:build(function(p){ return prat[p]; }) },
      { name:"Perfekt",         forms:build(function(p){ return join(AUX[pp.aux][p], pp.part, p); }) },
      { name:"Plusquamperfekt", forms:build(function(p){ return join(AUX[pp.aux==="sein"?"war":"hatte"][p], pp.part, p); }) },
      { name:"Futur I",         forms:build(function(p){ return join(AUX.werde[p], inf, p); }) },
      { name:"Konjunktiv II",   forms:build(function(p){ return join(AUX.wuerde[p], inf, p); }),
        note:"The würde form — what people actually say for most verbs." }
    ];
  }

  function imperativeOf(c){
    var inf=String(c.de||"").replace(/^sich\s+/,"");
    var pres=praesensOf(inf,(c.extra&&c.extra.verb&&c.extra.verb.praesens));
    var sp=splitPrefix(pres.du), tail=sp.sep?(" "+sp.sep):"";
    var b=sp.base, du;
    // the stem decides, not the ending: after s/ss/ß/z the du ending is only -t (lies+t),
    // everywhere else it is -st (hilf+st). Testing the du form alone mistakes hilfst for an s-stem.
    var bare=vStem(sepOf(inf)?sepOf(inf).rest:inf);
    if(/(?:ss|ß|s|z|x)$/.test(bare)) du=b.replace(/t$/,"");
    else du=b.replace(/e?st$/,"");
    if(/ä/.test(du) && /a/.test(vStem(sepOf(inf)?sepOf(inf).rest:inf))) du=du.replace(/ä/,"a");
    if(needsE(du)) du+="e";
    du=du.charAt(0).toUpperCase()+du.slice(1);
    var ihr=splitPrefix(pres.ihr);
    var iu=ihr.base.charAt(0).toUpperCase()+ihr.base.slice(1);
    return { du:du+tail+"!", ihr:iu+(ihr.sep?" "+ihr.sep:"")+"!",
             Sie:inf.charAt(0).toUpperCase()+inf.slice(1)+" Sie!" };
  }

  /* ============ verbs by case ============ */
  // Akkusativ is the default for most verbs. The Dativ list is a closed class:
  // it is short enough to memorise, and that is where the marks are won.
  var VERB_LISTS = {
    dat: { label:"Dativ", short:"Dat",
      note:"A closed list — learn these and you have almost all of them. The object is the person.",
      items:[
        ["ähneln","to resemble","Er ähnelt seinem Vater.","He looks like his father."],
        ["antworten","to answer (sb)","Ich antworte dem Lehrer.","I answer the teacher."],
        ["auffallen","to strike, to be noticed by","Der Fehler fällt mir auf.","I notice the mistake."],
        ["ausweichen","to dodge, to avoid","Er weicht dem Auto aus.","He dodges the car."],
        ["begegnen","to meet, to run into","Ich bin ihm gestern begegnet.","I ran into him yesterday."],
        ["danken","to thank","Ich danke dir.","I thank you."],
        ["dienen","to serve","Das dient der Gesundheit.","That serves your health."],
        ["drohen","to threaten","Er droht mir.","He is threatening me."],
        ["einfallen","to occur to sb","Mir fällt nichts ein.","Nothing comes to mind."],
        ["entsprechen","to correspond to","Das entspricht den Regeln.","That matches the rules."],
        ["fehlen","to be missing to sb","Du fehlst mir.","I miss you."],
        ["folgen","to follow","Der Hund folgt dem Kind.","The dog follows the child."],
        ["gefallen","to please, to like","Das Bild gefällt mir.","I like the picture."],
        ["gehorchen","to obey","Das Kind gehorcht den Eltern.","The child obeys the parents."],
        ["gehören","to belong to","Das Buch gehört meiner Schwester.","The book belongs to my sister."],
        ["gelingen","to succeed","Der Kuchen gelingt mir nie.","My cake never works out."],
        ["genügen","to be enough for","Das genügt mir.","That is enough for me."],
        ["gratulieren","to congratulate","Ich gratuliere dir zum Geburtstag.","Happy birthday."],
        ["helfen","to help","Kannst du mir helfen?","Can you help me?"],
        ["imponieren","to impress","Seine Ruhe imponiert mir.","His calm impresses me."],
        ["leidtun","to be sorry","Es tut mir leid.","I am sorry."],
        ["misstrauen","to distrust","Ich misstraue ihm.","I do not trust him."],
        ["sich nähern","to approach","Wir nähern uns dem Ziel.","We are nearing the goal."],
        ["nützen","to be of use to","Das nützt mir nichts.","That is no use to me."],
        ["passen","to fit, to suit","Der Termin passt mir nicht.","That time does not suit me."],
        ["passieren","to happen to","Was ist dir passiert?","What happened to you?"],
        ["raten","to advise","Ich rate dir zu warten.","I advise you to wait."],
        ["schaden","to harm","Rauchen schadet der Gesundheit.","Smoking harms your health."],
        ["schmecken","to taste good to","Das Essen schmeckt mir.","I like the food."],
        ["trauen","to trust","Ich traue ihm nicht.","I do not trust him."],
        ["unterliegen","to lose to, to be subject to","Er unterlag dem Gegner.","He lost to his opponent."],
        ["vertrauen","to trust","Ich vertraue meinem Freund.","I trust my friend."],
        ["verzeihen","to forgive","Verzeih mir bitte!","Please forgive me."],
        ["wehtun","to hurt","Mein Rücken tut mir weh.","My back hurts."],
        ["widersprechen","to contradict","Er widerspricht dem Chef.","He contradicts the boss."],
        ["zuhören","to listen to","Hör mir zu!","Listen to me."],
        ["zusehen","to watch","Ich sehe dir zu.","I am watching you."],
        ["zustimmen","to agree with","Ich stimme dir zu.","I agree with you."]
      ]},
    both: { label:"Dativ + Akkusativ", short:"Dat+Akk",
      note:"Two objects: the person in Dativ, the thing in Akkusativ. Mostly giving, taking and saying.",
      items:[
        ["anvertrauen","to entrust","Ich vertraue dir mein Geheimnis an.","I entrust you with my secret."],
        ["beantworten","to answer (sth)","Er beantwortet mir die Frage.","He answers the question for me."],
        ["beweisen","to prove","Beweis mir das!","Prove it to me."],
        ["borgen","to lend","Ich borge dir mein Fahrrad.","I lend you my bike."],
        ["bringen","to bring","Bring mir bitte einen Kaffee.","Bring me a coffee please."],
        ["empfehlen","to recommend","Ich empfehle dir dieses Buch.","I recommend you this book."],
        ["erklären","to explain","Sie erklärt mir die Regel.","She explains the rule to me."],
        ["erlauben","to allow","Meine Eltern erlauben mir das nicht.","My parents do not allow me that."],
        ["erzählen","to tell","Erzähl mir eine Geschichte!","Tell me a story."],
        ["geben","to give","Gib mir den Schlüssel.","Give me the key."],
        ["glauben","to believe","Ich glaube dir kein Wort.","I do not believe a word you say."],
        ["kaufen","to buy","Mein Vater kauft mir ein Motorrad.","My father is buying me a motorbike."],
        ["leihen","to lend","Ich leihe dir mein Auto.","I lend you my car."],
        ["liefern","to deliver","Die Firma liefert uns die Ware.","The company delivers us the goods."],
        ["mitteilen","to inform, to notify","Er teilt mir das Ergebnis mit.","He tells me the result."],
        ["rauben","to rob sb of sth","Der Lärm raubt mir den Schlaf.","The noise robs me of sleep."],
        ["reichen","to pass, to hand","Reich mir bitte das Salz.","Pass me the salt please."],
        ["sagen","to say, to tell","Sag mir die Wahrheit.","Tell me the truth."],
        ["schenken","to give as a present","Sie schenkt ihm eine Uhr.","She gives him a watch."],
        ["schicken","to send","Ich schicke dir eine Nachricht.","I am sending you a message."],
        ["schreiben","to write","Schreib mir eine E-Mail.","Write me an email."],
        ["senden","to send","Wir senden Ihnen die Rechnung.","We are sending you the invoice."],
        ["stehlen","to steal","Er hat mir das Geld gestohlen.","He stole the money from me."],
        ["überlassen","to leave sth to sb","Ich überlasse dir die Entscheidung.","I leave the decision to you."],
        ["verbieten","to forbid","Ich verbiete dir das Rauchen.","I forbid you to smoke."],
        ["verschweigen","to keep sth from sb","Er verschweigt mir die Wahrheit.","He is hiding the truth from me."],
        ["versprechen","to promise","Du hast mir das versprochen.","You promised me that."],
        ["wegnehmen","to take away","Nimm ihm das Messer weg!","Take the knife away from him."],
        ["wünschen","to wish","Ich wünsche dir viel Glück.","I wish you good luck."],
        ["zeigen","to show","Zeig mir dein Zimmer.","Show me your room."]
      ]},
    akk: { label:"Akkusativ", short:"Akk",
      note:"The default. Most verbs with an object take Akkusativ, so these are worth knowing but not memorising as a list.",
      items:[
        ["abholen","to pick up","Ich hole dich ab.","I will pick you up."],
        ["anrufen","to call","Ruf mich an!","Call me."],
        ["bauen","to build","Sie bauen ein Haus.","They are building a house."],
        ["benutzen","to use","Ich benutze den Computer.","I am using the computer."],
        ["beobachten","to observe","Er beobachtet die Vögel.","He is watching the birds."],
        ["beschreiben","to describe","Beschreib das Bild.","Describe the picture."],
        ["besuchen","to visit","Wir besuchen unsere Oma.","We are visiting our grandma."],
        ["bezahlen","to pay","Ich bezahle die Rechnung.","I am paying the bill."],
        ["brauchen","to need","Ich brauche einen Stift.","I need a pen."],
        ["einladen","to invite","Ich lade dich ein.","I am inviting you."],
        ["erwarten","to expect","Wir erwarten einen Gast.","We are expecting a guest."],
        ["essen","to eat","Ich esse einen Apfel.","I am eating an apple."],
        ["finden","to find","Ich finde den Schlüssel nicht.","I cannot find the key."],
        ["fragen","to ask","Frag den Lehrer.","Ask the teacher."],
        ["haben","to have","Ich habe einen Bruder.","I have a brother."],
        ["holen","to fetch","Hol bitte das Buch.","Fetch the book please."],
        ["hören","to hear","Hörst du die Musik?","Do you hear the music?"],
        ["kennen","to know (sb/sth)","Ich kenne den Mann.","I know the man."],
        ["kochen","to cook","Sie kocht eine Suppe.","She is cooking a soup."],
        ["kritisieren","to criticise","Er kritisiert den Plan.","He criticises the plan."],
        ["legen","to lay, to put down","Leg das Buch auf den Tisch.","Put the book on the table."],
        ["lernen","to learn","Ich lerne Deutsch.","I am learning German."],
        ["lesen","to read","Er liest die Zeitung.","He is reading the paper."],
        ["lieben","to love","Ich liebe meine Familie.","I love my family."],
        ["machen","to make, to do","Ich mache die Hausaufgaben.","I am doing the homework."],
        ["mögen","to like","Ich mag den Film.","I like the film."],
        ["nehmen","to take","Nimm den Bus.","Take the bus."],
        ["öffnen","to open","Öffne das Fenster.","Open the window."],
        ["putzen","to clean","Ich putze die Zähne.","I am brushing my teeth."],
        ["schließen","to close","Schließ die Tür.","Close the door."],
        ["sehen","to see","Ich sehe den Turm.","I can see the tower."],
        ["setzen","to set, to place","Setz das Kind auf den Stuhl.","Put the child on the chair."],
        ["stellen","to stand sth somewhere","Stell die Flasche auf den Tisch.","Put the bottle on the table."],
        ["suchen","to look for","Ich suche meine Brille.","I am looking for my glasses."],
        ["tragen","to carry, to wear","Er trägt einen Mantel.","He is wearing a coat."],
        ["treffen","to meet","Ich treffe meinen Freund.","I am meeting my friend."],
        ["trinken","to drink","Sie trinkt einen Tee.","She is drinking a tea."],
        ["unterstützen","to support","Wir unterstützen den Plan.","We support the plan."],
        ["vergessen","to forget","Ich habe den Termin vergessen.","I forgot the appointment."],
        ["verlassen","to leave","Er verlässt das Haus.","He leaves the house."],
        ["verstehen","to understand","Ich verstehe die Frage nicht.","I do not understand the question."],
        ["waschen","to wash","Ich wasche das Auto.","I am washing the car."],
        ["wiederholen","to repeat","Wiederhol den Satz.","Repeat the sentence."]
      ]}
  };

  // a verb the list knows overrules whatever the AI guessed
  var VERB_CASE=(function(){
    var m={};
    ["akk","dat","both"].forEach(function(k){
      VERB_LISTS[k].items.forEach(function(it){
        m[fold(it[0].replace(/^sich\s+/,""))] = VERB_LISTS[k].label;
      });
    });
    return m;
  })();
  function knownCase(de){
    if(!de) return "";
    return VERB_CASE[fold(String(de).replace(/^(sich|etw\.?|jdn\.?|jdm\.?)\s+/,""))] || "";
  }

  var verbTab="dat", verbQuery="";

  function renderVerbs(){
    var b=$("verbs-body"); b.innerHTML="";

    var tabs=document.createElement("div"); tabs.className="vtabs";
    ["dat","both","akk"].forEach(function(k){
      var t=document.createElement("button");
      t.className="vtab"+(verbTab===k?" on":"");
      t.textContent=VERB_LISTS[k].label+" ("+VERB_LISTS[k].items.length+")";
      t.addEventListener("click", function(){ verbTab=k; renderVerbs(); });
      tabs.appendChild(t);
    });
    b.appendChild(tabs);

    var g=VERB_LISTS[verbTab];
    var note=document.createElement("p"); note.className="vnote"; note.textContent=g.note;
    b.appendChild(note);

    var sb=document.createElement("input");
    sb.className="nsearch"; sb.type="search"; sb.value=verbQuery;
    sb.placeholder="Search these verbs\u2026";
    b.appendChild(sb);

    var listBox=document.createElement("div");
    b.appendChild(listBox);

    function draw(){
      listBox.innerHTML="";
      var q=fold(verbQuery);
      var items=g.items.filter(function(it){
        return !q || fold(it[0]).indexOf(q)>-1 || fold(it[1]).indexOf(q)>-1;
      });
      if(!items.length){
        var no=document.createElement("div"); no.className="empty";
        no.textContent="No verb here matches \u201c"+verbQuery+"\u201d.";
        listBox.appendChild(no); return;
      }
      var mine={};
      live().forEach(function(c){ mine[fold(c.de)]=c.id; });

      items.forEach(function(it){
        var row=document.createElement("div"); row.className="vrow";

        var top=document.createElement("div"); top.className="vrtop";
        var de=document.createElement("b"); de.textContent=it[0]; top.appendChild(de);
        var en=document.createElement("span"); en.textContent=it[1]; top.appendChild(en);
        row.appendChild(top);

        var ex=document.createElement("div"); ex.className="vrex";
        var d1=document.createElement("i"); d1.textContent=it[2]; ex.appendChild(d1);
        var d2=document.createElement("u"); d2.textContent=it[3]; ex.appendChild(d2);
        row.appendChild(ex);

        var bar=document.createElement("div"); bar.className="vrbar";
        var have=mine[fold(it[0])] || mine[fold(it[0].replace(/^sich\s+/,""))];
        if(have){
          var go2=document.createElement("button");
          go2.className="vmini have"; go2.textContent="in my deck";
          go2.addEventListener("click", function(){ openWord(have); });
          bar.appendChild(go2);
        }else{
          var add=document.createElement("button");
          add.className="vmini"; add.textContent="+ add as card";
          add.addEventListener("click", function(){
            add.disabled=true; add.textContent="adding\u2026";
            addFromList(it, add);
          });
          bar.appendChild(add);
        }
        var say=document.createElement("button");
        say.className="vmini"; say.textContent="\uD83D\uDD0A";
        say.addEventListener("click", function(){ speak(it[2]); });
        bar.appendChild(say);
        row.appendChild(bar);

        listBox.appendChild(row);
      });
    }
    sb.addEventListener("input", function(){ verbQuery=sb.value; draw(); });
    draw();
  }

  // a verb from the reference list becomes a card without asking the AI anything
  function addFromList(it, btn){
    var de=it[0];
    var dup=live().filter(function(c){ return fold(c.de)===fold(de); })[0];
    if(dup){ openWord(dup.id); return; }
    var c=newCard({ cat:"verb", de:de, en:it[1], ex:it[2], exEn:it[3],
                    topic:"Verbs + "+VERB_LISTS[verbTab].short });
    c.extra={ verb:{ praesens:{}, praeteritum:"", perfekt:"",
                     kasus:VERB_LISTS[verbTab].label, separable:false, reflexive:/^sich\s/.test(de) } };
    cards.unshift(c); save();
    toast("Added "+de);
    renderVerbs();
  }

  /* ============ lessons: a pasted note kept exactly as written ============ */

  // markdown -> DOM. Builds nodes, never innerHTML, so pasted text cannot inject markup.
  function mdInline(el, s){
    s=String(s==null?"":s);
    var re=/(!?)\[([^\]]*)\]\(([^)\s]+)[^)]*\)|\*\*([^*]+)\*\*|__([^_]+)__|(?:^|(?=\W))\*([^*\n]+)\*(?=\W|$)|`([^`]+)`/g;
    var last=0, m;
    while((m=re.exec(s))){
      if(m.index>last) el.appendChild(document.createTextNode(s.slice(last,m.index)));
      if(m[3]!==undefined){
        if(m[1]==="!"){
          var cap=document.createElement("em"); cap.className="mdimg";
          cap.textContent=m[2]?("[image: "+m[2]+"]"):"[image]";
          el.appendChild(cap);
        }else if(/^(https?:|mailto:)/i.test(m[3])){
          var a=document.createElement("a");
          a.href=m[3]; a.target="_blank"; a.rel="noopener noreferrer";
          a.textContent=m[2]||m[3];
          el.appendChild(a);
        }else{
          // anything else (javascript:, data:) stays plain text: a pasted lesson must not run code
          el.appendChild(document.createTextNode(m[2]||m[3]));
        }
      }
      else if(m[4]||m[5]){ var b=document.createElement("b"); b.textContent=m[4]||m[5]; el.appendChild(b); }
      else if(m[6]){ var i=document.createElement("i"); i.textContent=m[6]; el.appendChild(i); }
      else if(m[7]){ var c=document.createElement("code"); c.textContent=m[7]; el.appendChild(c); }
      last=re.lastIndex;
    }
    if(last<s.length) el.appendChild(document.createTextNode(s.slice(last)));
    return el;
  }
  function mdCells(line){
    return line.trim().replace(/^\|/,"").replace(/\|$/,"").split("|").map(function(x){ return x.trim(); });
  }
  var MDSEP=/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

  function mdRender(text){
    var frag=document.createDocumentFragment();
    var lines=String(text||"").replace(/\r/g,"").split("\n");
    var i=0, para=[];
    function flushPara(){
      if(!para.length) return;
      var p=document.createElement("p"); p.className="mdp";
      mdInline(p, para.join(" "));
      frag.appendChild(p); para=[];
    }
    while(i<lines.length){
      var ln=lines[i];
      if(!ln.trim()){ flushPara(); i++; continue; }

      var h=ln.match(/^(#{1,6})\s+(.*)$/);
      if(h){ flushPara();
        var lvl=Math.min(h[1].length,6);
        var el=document.createElement(lvl<3?"h3":"h4");
        el.className="mdh mdh"+lvl;
        mdInline(el, h[2].replace(/\\\./g,".").trim());
        frag.appendChild(el); i++; continue; }

      if(/^\s*(?:---|\*\*\*|___)\s*$/.test(ln)){ flushPara();
        frag.appendChild(document.createElement("hr")); i++; continue; }

      if(ln.indexOf("|")>-1 && i+1<lines.length && MDSEP.test(lines[i+1])){
        flushPara();
        var head=mdCells(ln); i+=2;
        var wrap=document.createElement("div"); wrap.className="mdtw";
        var tb=document.createElement("table"); tb.className="mdt";
        var thead=document.createElement("thead"), hr=document.createElement("tr");
        head.forEach(function(c){ var th=document.createElement("th"); mdInline(th,c); hr.appendChild(th); });
        thead.appendChild(hr); tb.appendChild(thead);
        var body=document.createElement("tbody");
        while(i<lines.length && lines[i].indexOf("|")>-1 && lines[i].trim()){
          var tr=document.createElement("tr");
          mdCells(lines[i]).forEach(function(c){ var td=document.createElement("td"); mdInline(td,c); tr.appendChild(td); });
          body.appendChild(tr); i++;
        }
        tb.appendChild(body); wrap.appendChild(tb); frag.appendChild(wrap); continue;
      }

      var li=ln.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
      if(li){ flushPara();
        var ordered=/^\s*\d/.test(ln);
        var list=document.createElement(ordered?"ol":"ul"); list.className="mdl";
        while(i<lines.length){
          var m2=lines[i].match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
          if(!m2){
            if(!lines[i].trim()){                       // a blank line between bullets keeps the list
              var j=i; while(j<lines.length && !lines[j].trim()) j++;
              if(j<lines.length && /^\s*(?:[-*+]|\d+[.)])\s+/.test(lines[j])
                 && (/^\s*\d/.test(lines[j])===ordered)){ i=j; continue; }
              i++;
            }
            break;
          }
          var item=document.createElement("li");
          mdInline(item, m2[1].replace(/^\\\./,"").trim());
          list.appendChild(item); i++;
        }
        frag.appendChild(list); continue; }

      para.push(ln.trim()); i++;
    }
    flushPara();
    return frag;
  }

  // the first heading, or the first real line, becomes the title you search for
  function lessonTitle(text){
    var lines=String(text||"").replace(/\r/g,"").split("\n");
    for(var i=0;i<lines.length;i++){
      var l=lines[i].trim();
      if(!l) continue;
      var h=l.match(/^#{1,6}\s+(.*)$/);
      var t=(h?h[1]:l).replace(/\\\./g,".").replace(/^\d+[.)]\s*/,"")
                      .replace(/[*_`#]/g,"").replace(/\s+/g," ").trim();
      if(t) return t.length>90 ? t.slice(0,88).trim()+"…" : t;
    }
    return "Lesson";
  }

  // save exactly what was pasted: no AI, nothing shortened, nothing reorganised
  function saveLesson(){
    var text=rawVal("q-word");
    if(!text){ $("q-word").focus(); return; }
    var n=newNote({ title:lessonTitle(text), summary:"", sections:[],
                    raw:text, wordIds:[], lesson:true });
    notes.unshift(n);
    save();
    $("q-word").value=""; setKind(""); paintKind();
    $("n-preview").innerHTML=""; $("q-result").innerHTML="";
    toast("Lesson saved");
    openNote(n.id);
  }

  var pending=null, noteForced=false;

  function addNote(previewOnly){
    var text=norm($("q-word").value);
    if(!text){ $("q-word").focus(); return; }
    if(!gOn()){ nStat(signedIn()?"Choose a model in Settings first":"Sign in from Settings first", true); return; }
    var btn=$(previewOnly ? "q-look" : "q-fill");
    if(btn){ btn.disabled=true; btn.textContent="Organising…"; }
    nStat(""); $("n-preview").innerHTML=""; $("q-result").innerHTML="";
    $("n-stat").classList.remove("hide");
    gJson(notePrompt(text))
      .then(function(r){
        if(!r||typeof r!=="object") throw new Error("unreadable answer");
        pending={ raw:rawVal("q-word")||text, title:norm(String(r.title||"Note")),
                  summary:norm(String(r.summary||"")),
                  sections:(r.sections||[]).filter(function(x){ return x&&(x.heading||x.lines); }),
                  words:(r.words||[]).filter(function(w){ return w&&w.de; }) };
        drawPreview();
      })
      .catch(function(e){ nStat(gErr(e), true); })
      .then(function(){ if(btn){ btn.disabled=false; } paintButtons(); });
  }

  // nothing is stored until this is approved
  function drawPreview(){
    var box=$("n-preview"); box.innerHTML="";
    if(!pending) return;

    var h=document.createElement("div"); h.className="pvhead";
    var t=document.createElement("b"); t.textContent=pending.title; h.appendChild(t);
    if(pending.summary){ var sm=document.createElement("span"); sm.textContent=pending.summary; h.appendChild(sm); }
    box.appendChild(h);

    pending.sections.forEach(function(sec){
      var d=document.createElement("div"); d.className="nsec";
      if(sec.heading){ var hh=document.createElement("h4"); hh.textContent=sec.heading; d.appendChild(hh); }
      (sec.lines||[]).forEach(function(l){ var ln=document.createElement("div"); ln.textContent=l; d.appendChild(ln); });
      box.appendChild(d);
    });

    if(pending.words.length){
      var ws=document.createElement("div"); ws.className="nsec";
      var hh2=document.createElement("h4"); hh2.textContent="Cards to create — untick any you don't want";
      ws.appendChild(hh2);
      pending.words.forEach(function(w,i){
        var dup=live().some(function(x){ return fold(x.de)===fold(norm(String(w.de))); });
        var row=document.createElement("label"); row.className="pvw"+(dup?" dup":"");
        var cb=document.createElement("input");
        cb.type="checkbox"; cb.checked=!dup; cb.disabled=dup; cb.setAttribute("data-i",i);
        row.appendChild(cb);
        var tx=document.createElement("span");
        var head=document.createElement("b");
        head.textContent=((["der","das","die"].indexOf(w.art)>-1 && w.cat==="noun")?w.art+" ":"")+w.de;
        tx.appendChild(head);
        var sub=document.createElement("i");
        sub.textContent = dup ? "already saved" : [w.en, w.pl?("pl. "+w.pl):""].filter(Boolean).join(" · ");
        tx.appendChild(sub);
        if(w.ex && !dup){ var ex=document.createElement("em"); ex.textContent=w.ex; tx.appendChild(ex); }
        row.appendChild(tx);
        ws.appendChild(row);
      });
      box.appendChild(ws);
    }

    var row2=document.createElement("div"); row2.className="cardtools";
    var save1=document.createElement("button");
    save1.textContent="Save note + cards";
    save1.addEventListener("click", function(){ commitNote(true); });
    var save2=document.createElement("button");
    save2.textContent="Note only";
    save2.addEventListener("click", function(){ commitNote(false); });
    var drop=document.createElement("button");
    drop.textContent="Discard";
    drop.addEventListener("click", function(){ pending=null; $("n-preview").innerHTML=""; nStat(""); });
    row2.appendChild(save1); row2.appendChild(save2); row2.appendChild(drop);
    box.appendChild(row2);
  }

  function commitNote(withCards){
    if(!pending) return;
    var ids=[], made=0;
    if(withCards){
      var boxes=$("n-preview").querySelectorAll('input[type=checkbox]');
      Array.prototype.forEach.call(boxes, function(cb){
        if(!cb.checked || cb.disabled) return;
        var w=pending.words[parseInt(cb.getAttribute("data-i"),10)];
        if(!w) return;
        var cat=["noun","verb","expr","other"].indexOf(w.cat)>-1?w.cat:"other";
        var art=["der","das","die"].indexOf(w.art)>-1?w.art:"";
        var c=newCard({
          cat:cat, art:cat==="noun"?art:"", de:norm(String(w.de)),
          en:norm(String(w.en||"")), pl:cat==="noun"?norm(String(w.pl||"")):"",
          ex:norm(String(w.ex||"")), exEn:norm(String(w.exEn||"")),
          topic:pending.title
        });
        c.aiArt=cat==="noun"?art:"";
        cards.unshift(c); ids.push(c.id); made++;
      });
    }
    var n=newNote({ title:pending.title, summary:pending.summary,
                    sections:pending.sections, raw:pending.raw, wordIds:ids });
    notes.unshift(n);
    save();
    $("q-word").value=""; $("n-preview").innerHTML="";
    nStat(made?("Saved · "+made+" card"+(made===1?"":"s")):"Note saved");
    pending=null;
    openNote(n.id);
  }

  on("tx-new", "click", function(){ editText(null); });
  // Add left the nav bar, so every screen keeps a route to it
  ["study-add","ai-add","text-add"].forEach(function(id){
    on(id, "click", function(){
      setKind("");
      go("add");
      var q=$("q-word"); if(q){ q.value=""; q.focus(); }
    });
  });
  on("te-save", "click", saveTextEdit);
  on("te-del",  "click", deleteText);
  // repeat each call, because a single sample hides how much the latency swings
  on("ver-reload", "click", function(){
    // drop the offline shell and come back with whatever the server has now
    var done=function(){ location.replace(location.pathname+"?v="+Date.now()); };
    if(!("caches" in window)) return done();
    caches.keys().then(function(ks){
      return Promise.all(ks.map(function(k){ return caches.delete(k); }));
    }).then(function(){
      if(navigator.serviceWorker && navigator.serviceWorker.getRegistrations){
        return navigator.serviceWorker.getRegistrations().then(function(rs){
          return Promise.all(rs.map(function(r){ return r.unregister(); }));
        });
      }
    }).then(done, done);
  });

  on("fix-cards", "click", renderTidy);

  on("fix-errs", "click", function(){
    var st=$("errfix-stat"), b=$("fix-errs");
    var bad=errs.filter(function(e){ return sameAnswer(e.wrong, e.right); }).length;
    if(!bad){ st.className="qstat"; st.textContent="Nothing to clean — the log looks right."; return; }
    if(b.dataset.sure!=="1"){
      b.dataset.sure="1";
      b.textContent="Remove "+bad+" entr"+(bad>1?"ies":"y")+" — tap again";
      st.className="qstat"; st.textContent="These are entries where nothing actually changed.";
      return;
    }
    var gone=cleanErrLog();
    b.dataset.sure="0"; b.textContent="Clean the mistake log";
    st.className="qstat"; st.textContent="Removed "+gone+". Weak spots will stop drilling those.";
    if(!$("s-weak").classList.contains("hide")) renderWeak();
  });

  on("fix-dupes", "click", function(){
    var st=$("fix-stat"), b=$("fix-dupes");
    var groups={}, dupes=0;
    liveTexts().forEach(function(t){
      var k=fold(t.title);
      groups[k]=(groups[k]||0)+1;
    });
    Object.keys(groups).forEach(function(k){ if(groups[k]>1) dupes+=groups[k]-1; });
    if(!dupes){ st.className="qstat"; st.textContent="No duplicates. Nothing to do."; return; }
    if(b.dataset.sure!=="1"){
      b.dataset.sure="1";
      b.textContent="Remove "+dupes+" duplicate"+(dupes>1?"s":"")+" — tap again";
      st.className="qstat";
      st.textContent="Each kept copy is the one with the most translations and highlights.";
      return;
    }
    var r=dedupeTexts();
    b.dataset.sure="0"; b.textContent="Find duplicate texts";
    st.className="qstat";
    st.textContent="Removed "+r.removed+". They will disappear from your other device at its next sync.";
  });

  on("g-speed", "click", function(){
    var out=$("g-speedout"), b=$("g-speed");
    if(!signedIn()){ out.textContent="Sign in first."; return; }
    b.disabled=true; b.textContent="Testing…"; out.textContent="";
    var lines=[], show=function(){ out.textContent=lines.join("\n"); };
    var wait=function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };

    function run(label, fn, n){
      var times=[];
      var one=function(i){
        if(i>=n){
          times.sort(function(x,y){ return x-y; });
          lines.push(label+": "+times.join(" / ")+" ms");
          show(); return Promise.resolve();
        }
        var t=Date.now();
        return fn().then(function(){ times.push(Date.now()-t); },
                         function(){ times.push(Date.now()-t); })
          .then(function(){ return wait(1500); })
          .then(function(){ return one(i+1); });
      };
      return one(0);
    }

    lines.push("each run three times, sorted, 1.5s apart");
    lines.push("");
    show();

    // an action the function does not know: it answers without ever calling the AI,
    // so this is the round trip to Supabase and back, with no AI in it
    run("A. function only, no AI ", function(){
      return fnCall({ action:"__ping__" }).catch(function(){});
    }, 3)
    .then(function(){
      return run("B. tiny AI call        ", function(){
        return gJson('Reply with ONLY this JSON object and nothing else: {"ok":1}')
          .catch(function(){});
      }, 3);
    })
    .then(function(){
      return run("C. real word lookup    ", function(){
        return gJson(lookupPrompt("Tisch")).catch(function(){});
      }, 3);
    })
    .then(function(){
      lines.push("");
      lines.push("model: "+cfg.model);
      show();
      b.disabled=false; b.textContent="Test speed";
    });
  });
  on("fab", "click", function(){
    setKind("");
    go("add");
    var q=$("q-word"); if(q){ q.value=""; q.focus(); }
  });

  var noteId=null;
  function openNote(id){ noteId=id; go("notes"); }

  // every German-looking word the note already recorded
  function noteWords(n){
    var out=[], seen={};
    (n.sections||[]).forEach(function(sec){
      (sec.lines||[]).forEach(function(l){
        String(l).split(/[,;·|]| - | — /).forEach(function(part){
          var w=bareWord(norm(part).split(" ")[0]||"");
          if(!w || w.length<3) return;
          if(!/^[A-Za-zÄÖÜäöüß-]+$/.test(w)) return;
          if(seen[fold(w)]) return;
          seen[fold(w)]=1; out.push(w);
        });
      });
    });
    return out;
  }

  function cardsFromNote(n, words, btn){
    var st=$("note-stat");
    if(!gOn()){ st.textContent = signedIn()?"Choose a model in Settings":"Sign in from Settings"; return; }
    if(btn.dataset.sure!=="1"){
      btn.dataset.sure="1";
      btn.textContent="Look up "+words.length+" — tap again";
      st.textContent="That is "+words.length+" AI request"+(words.length>1?"s":"")+".";
      return;
    }
    btn.disabled=true;
    var i=0, made=0;
    (function step(){
      if(i>=words.length){
        save(); btn.disabled=false; btn.dataset.sure="0";
        st.textContent="Made "+made+" card"+(made===1?"":"s")+".";
        renderNotes();
        return;
      }
      var w=words[i];
      btn.textContent="Looking up "+(i+1)+" of "+words.length+"…";
      var hit=dictGet(w);
      (hit ? Promise.resolve(cardFromDict(hit,w)) : gJson(lookupPrompt(w)).then(function(r){
        var c0=cardFromFull(r,w);
        dictPut(w, { cat:c0.cat, art:c0.art, de:c0.de, en:c0.en, pl:c0.pl, conj:c0.conj, kasus:c0.kasus,
                     past:c0.past, prep:c0.prep, pattern:c0.pattern, ex:c0.ex, exEn:c0.exEn,
                     extra:c0.extra||null, form:"", _t:Date.now() });
        return c0;
      }))
        .then(function(c){
          if(!live().filter(function(x){ return fold(x.de)===fold(c.de); })[0]){
            cards.unshift(c); n.wordIds.push(c.id); made++;
          }
        })
        .catch(function(e){
          if(e && e.status===429){ i=words.length; st.textContent=gErr(e); }
        })
        .then(function(){ i++; setTimeout(step, 400); });
    })();
  }


  /* ---- one-off tidy of the deck, shown as a diff before anything is saved ---- */
  var tidyPlan=null;

  function tidyScan(){
    var out=[];
    live().forEach(function(c){
      var why=[];
      // SHOUTED entries: a noun keeps its capital, everything else goes lower case
      var allCaps = c.de===c.de.toUpperCase() && /[A-ZÄÖÜ]/.test(c.de) && c.de.length>1;
      if(allCaps) why.push("written in capitals");
      if(c.cat==="noun" && !norm(c.pl)) why.push("no plural");
      if(!isSentence(c.ex)) why.push("no example sentence");
      if(!norm(c.en)) why.push("no meaning");
      if(why.length) out.push({ id:c.id, de:c.de, why:why });
    });
    return out;
  }

  function renderTidy(){
    var st=$("tidy-stat"), box=$("tidy-out");
    box.innerHTML="";
    var found=tidyScan();
    if(!found.length){ st.textContent="Your deck looks clean — nothing to fix."; return; }
    st.textContent=found.length+" card"+(found.length>1?"s":"")+" could be improved. "
                 + "That is "+found.length+" AI request"+(found.length>1?"s":"")+".";
    var list=document.createElement("div");
    list.className="chips";
    found.forEach(function(f){
      var ch=document.createElement("span");
      ch.className="chip note";
      ch.textContent=f.de+" — "+f.why.join(", ");
      list.appendChild(ch);
    });
    box.appendChild(list);
    var go=mkBtn("Check these with AI", function(){ tidyRun(found, go); });
    go.style.marginTop="10px";
    box.appendChild(go);
  }

  function tidyRun(found, btn){
    if(!gOn()){ $("tidy-stat").textContent = signedIn()?"Choose a model in Settings":"Sign in from Settings"; return; }
    btn.disabled=true;
    tidyPlan=[];
    var i=0;
    (function step(){
      if(i>=found.length){
        btn.disabled=false; btn.textContent="Check these with AI";
        showTidyDiff();
        return;
      }
      var f=found[i], c=live().filter(function(x){ return x.id===f.id; })[0];
      btn.textContent="Checking "+(i+1)+" of "+found.length+"…";
      if(!c){ i++; return step(); }
      gJson(lookupPrompt(c.de))
        .then(function(r){
          var n=cardFromFull(r, c.de);
          var changes=[];
          if(norm(n.de) && n.de!==c.de) changes.push(["de", c.de, n.de]);
          if(c.cat==="noun" && !norm(c.pl) && norm(n.pl)) changes.push(["pl", c.pl, n.pl]);
          if(!norm(c.en) && norm(n.en)) changes.push(["en", c.en, n.en]);
          if(!isSentence(c.ex) && isSentence(n.ex)){
            changes.push(["ex", c.ex, n.ex]);
            if(norm(n.exEn)) changes.push(["exEn", c.exEn, n.exEn]);
          }
          if(c.cat==="noun" && !norm(c.art) && norm(n.art)) changes.push(["art", c.art, n.art]);
          if(changes.length) tidyPlan.push({ id:c.id, de:c.de, changes:changes });
        })
        .catch(function(e){
          if(e && e.status===429){ i=found.length; $("tidy-stat").textContent=gErr(e); }
        })
        .then(function(){ i++; setTimeout(step, 400); });
    })();
  }

  function showTidyDiff(){
    var box=$("tidy-out");
    box.innerHTML="";
    if(!tidyPlan || !tidyPlan.length){
      $("tidy-stat").textContent="Nothing needed changing.";
      return;
    }
    $("tidy-stat").textContent="Proposed changes. Nothing is saved until you press Apply.";
    var FIELD={ de:"word", pl:"plural", en:"meaning", ex:"example", exEn:"translation", art:"article" };
    tidyPlan.forEach(function(p){
      var d=document.createElement("div");
      d.className="nsec";
      var hh=document.createElement("h4"); hh.textContent=p.de; d.appendChild(hh);
      p.changes.forEach(function(ch){
        var row=document.createElement("div"); row.className="row";
        row.style.cssText="border-left:3px solid var(--die);padding:5px 0 5px 10px;margin-bottom:7px";
        var lab=document.createElement("div");
        lab.style.cssText="font-size:11px;text-transform:uppercase;color:var(--faint)";
        lab.textContent=FIELD[ch[0]]||ch[0];
        row.appendChild(lab);
        if(norm(ch[1])){
          var was=document.createElement("div");
          was.style.cssText="color:var(--das);text-decoration:line-through;font-size:13.5px";
          was.textContent=ch[1]; row.appendChild(was);
        }
        var now=document.createElement("div");
        now.style.cssText="color:var(--die);font-size:14.5px;font-weight:600";
        now.textContent=ch[2]; row.appendChild(now);
        d.appendChild(row);
      });
      box.appendChild(d);
    });
    var bar=document.createElement("div"); bar.className="rdbar"; bar.style.marginTop="12px";
    bar.appendChild(mkBtn("Apply "+tidyPlan.length+" card"+(tidyPlan.length>1?"s":""), function(){
      var n=0;
      tidyPlan.forEach(function(p){
        var c=live().filter(function(x){ return x.id===p.id; })[0];
        if(!c) return;
        p.changes.forEach(function(ch){ c[ch[0]]=ch[2]; });
        touch(c); n++;
      });
      save(); tidyPlan=null;
      $("tidy-stat").textContent="Updated "+n+" card"+(n===1?"":"s")+".";
      $("tidy-out").innerHTML="";
    }));
    bar.appendChild(mkBtn("Discard", function(){
      tidyPlan=null; $("tidy-out").innerHTML="";
      $("tidy-stat").textContent="Nothing was changed.";
    }));
    box.appendChild(bar);
  }

  var noteQuery="";

  function renderNotes(){
    var b=$("notes-body"); b.innerHTML="";
    var n = noteId ? liveNotes().filter(function(x){ return x.id===noteId; })[0] : null;

    if(!n){
      noteId=null;
      var all=liveNotes().sort(function(a,b2){ return b2.ts-a.ts; });
      if(!all.length){
        b.innerHTML='<div class="empty">Nothing saved yet.<br><br>'
          +'Go to Add, paste a lesson, then press <b>Save as lesson</b> to keep it '
          +'exactly as written \u2014 or <b>Organise with AI</b> to have it tidied into cards.</div>'
          +'<button class="btn pri" data-go="add">Add something</button>';
        return;
      }

      var sb=document.createElement("input");
      sb.className="nsearch"; sb.type="search"; sb.value=noteQuery;
      sb.placeholder="Search lessons and notes\u2026";
      b.appendChild(sb);

      var listBox=document.createElement("div");
      b.appendChild(listBox);

      function draw(){
        listBox.innerHTML="";
        var q=fold(noteQuery);
        var list = q ? all.filter(function(x){
          return fold(x.title).indexOf(q)>-1 || fold(x.raw||"").indexOf(q)>-1
              || fold(x.summary||"").indexOf(q)>-1;
        }) : all;
        if(!list.length){
          var no=document.createElement("div"); no.className="empty";
          no.textContent="Nothing matches \u201c"+noteQuery+"\u201d.";
          listBox.appendChild(no); return;
        }
        list.forEach(function(x){
          var btn=document.createElement("button");
          btn.className="nt"+(x.lesson?" lesson":"");
          if(x.lesson){
            var tag=document.createElement("em"); tag.className="ntag"; tag.textContent="LESSON";
            btn.appendChild(tag);
          }
          var t=document.createElement("b"); t.textContent=x.title; btn.appendChild(t);
          var sub=x.summary || (x.raw||"").replace(/[#*|>_`-]/g," ").replace(/\s+/g," ").trim().slice(0,110);
          if(sub){ var sm=document.createElement("span"); sm.textContent=sub; btn.appendChild(sm); }
          var meta=document.createElement("em");
          meta.textContent = x.lesson
            ? (String(x.raw||"").split(/\s+/).filter(Boolean).length+" words")
            : (x.wordIds.length+" card"+(x.wordIds.length===1?"":"s"));
          btn.appendChild(meta);
          btn.addEventListener("click", function(){ openNote(x.id); });
          listBox.appendChild(btn);
        });
      }
      sb.addEventListener("input", function(){ noteQuery=sb.value; draw(); });
      draw();
      return;
    }

    var back=document.createElement("button");
    back.className="act"; back.textContent="\u2039 All lessons"; back.style.marginBottom="12px";
    back.addEventListener("click", function(){ noteId=null; renderNotes(); });
    b.appendChild(back);

    var h=document.createElement("div"); h.className="wdhead";
    var t2=document.createElement("div"); t2.className="wdterm"; t2.textContent=n.title; h.appendChild(t2);
    if(n.summary){ var s2=document.createElement("div"); s2.className="wden"; s2.textContent=n.summary; h.appendChild(s2); }
    b.appendChild(h);

    if(n.lesson){
      var bar=document.createElement("div"); bar.className="rdbar"; bar.style.marginBottom="12px";
      var body=document.createElement("div"); body.className="lesson";
      var editing2=false, ta=null;

      function show(){
        body.innerHTML="";
        if(editing2){
          ta=document.createElement("textarea");
          ta.className="lessonedit"; ta.rows=22; ta.value=n.raw||"";
          body.appendChild(ta);
        }else{
          body.appendChild(mdRender(n.raw||""));
        }
      }
      var ed=mkBtn("Edit", function(){
        if(editing2 && ta){ n.raw=ta.value; n.title=lessonTitle(ta.value); n.upd=Date.now(); save();
          t2.textContent=n.title; toast("Lesson saved"); }
        editing2=!editing2;
        ed.textContent = editing2 ? "Save changes" : "Edit";
        show();
      });
      var cp=mkBtn("Copy all", function(){
        var txt=n.raw||"";
        function ok(){ cp.textContent="Copied"; setTimeout(function(){ cp.textContent="Copy all"; },1400); }
        if(navigator.clipboard && navigator.clipboard.writeText){
          navigator.clipboard.writeText(txt).then(ok, fallback);
        }else fallback();
        function fallback(){
          var tmp=document.createElement("textarea");
          tmp.value=txt; tmp.style.position="fixed"; tmp.style.opacity="0";
          document.body.appendChild(tmp); tmp.select();
          try{ document.execCommand("copy"); ok(); }catch(e){}
          document.body.removeChild(tmp);
        }
      });
      bar.appendChild(cp); bar.appendChild(ed);
      b.appendChild(bar);
      show();
      b.appendChild(body);
    }else{
      (n.sections||[]).forEach(function(sec){
        var d=document.createElement("div"); d.className="nsec";
        if(sec.heading){ var hh=document.createElement("h4"); hh.textContent=sec.heading; d.appendChild(hh); }
        (sec.lines||[]).forEach(function(l){
          var ln=document.createElement("div"); ln.textContent=l; d.appendChild(ln);
        });
        b.appendChild(d);
      });

      var mine=cards.filter(function(c){ return !c.deleted && n.wordIds.indexOf(c.id)>-1; });
      if(mine.length){
        var sec2=document.createElement("div"); sec2.className="nsec";
        var hh2=document.createElement("h4"); hh2.textContent="Cards from this note"; sec2.appendChild(hh2);
        var row=document.createElement("div"); row.className="chips";
        mine.forEach(function(c){
          var ch=document.createElement("button");
          ch.className="chip";
          ch.textContent=(c.cat==="noun"&&c.art?c.art+" ":"")+c.de;
          ch.addEventListener("click", function(){ openWord(c.id); });
          row.appendChild(ch);
        });
        sec2.appendChild(row); b.appendChild(sec2);
      }

      var missing=noteWords(n).filter(function(w){
        return !live().filter(function(c){ return fold(c.de)===fold(w); })[0];
      });
      var mk=document.createElement("div"); mk.className="rdbar"; mk.style.marginTop="12px";
      if(missing.length){
        var mb=mkBtn("+ Make "+missing.length+" card"+(missing.length>1?"s":"")+" from this note",
          function(){ cardsFromNote(n, missing, mb); });
        mk.appendChild(mb);
      }else{
        var ok2=document.createElement("div");
        ok2.style.cssText="font-size:12.5px;color:var(--faint)";
        ok2.textContent = noteWords(n).length ? "Every word in this note is already a card."
                                              : "No German words were found in this note.";
        mk.appendChild(ok2);
      }
      b.appendChild(mk);
      var mkStat=document.createElement("div");
      mkStat.className="qstat"; mkStat.id="note-stat";
      b.appendChild(mkStat);

      if(n.raw!==undefined){
        var rl=document.createElement("label");
        rl.className="lab2"; rl.textContent="YOUR NOTE \u2014 EDIT IT FREELY";
        b.appendChild(rl);
        var raw=document.createElement("textarea");
        raw.rows=6; raw.value=n.raw||"";
        b.appendChild(raw);
        var sv=mkBtn("Save changes", function(){
          n.raw=raw.value; n.upd=Date.now(); save(); toast("Note saved");
        });
        sv.style.marginTop="8px";
        b.appendChild(sv);
      }
    }

    var del=document.createElement("button");
    del.className="btn del"; del.textContent = n.lesson ? "Delete lesson" : "Delete note";
    del.style.marginTop="14px";
    del.addEventListener("click", function(){
      if(!window.confirm(n.lesson ? "Delete this lesson?"
                                  : "Delete this note? The cards it made stay in your vocabulary.")) return;
      n.deleted=true; n.upd=Date.now(); save();
      noteId=null; renderNotes(); toast(n.lesson?"Lesson deleted":"Note deleted");
    });
    b.appendChild(del);
  }

  /* ============ one word ============ */
  var wordId=null;
  function openWord(id){ wordId=id; go("word"); }

  function renderWord(){
    var c=cards.filter(function(x){ return x.id===wordId; })[0];
    var b=$("word-body");
    b.innerHTML="";
    if(!c){ b.innerHTML='<div class="empty">That word is gone.</div>'; return; }

    $("wd-star").classList.toggle("on", !!c.star);
    $("wd-star").textContent=c.star?"★":"☆";

    var head=document.createElement("div");
    head.className="wdhead" + (c.cat==="noun" && c.art ? " g-"+c.art : "");
    if(c.cat==="noun" && c.art){
      var a=document.createElement("div");
      a.className="wdart "+c.art; a.textContent=c.art; head.appendChild(a);
    }
    var t=document.createElement("div");
    t.className="wdterm"; t.textContent=c.de; head.appendChild(t);
    if(c.en){
      var e=document.createElement("div");
      e.className="wden"; e.textContent=c.en; head.appendChild(e);
    }
    b.appendChild(head);

    var facts=[];
    if(c.pl) facts.push(["Plural","die "+c.pl]);
    if(c.cat!=="verb"){                       // a verb shows the full table below instead
      if(c.conj) facts.push(["Konjugation",c.conj]);
      if(c.past) facts.push(["Vergangenheit",c.past]);
    }
    if(c.prep) facts.push(["Präposition",c.prep]);
    if(c.pattern) facts.push(["Struktur",c.pattern]);
    if(facts.length){
      var fb=document.createElement("div"); fb.className="wdfacts";
      facts.forEach(function(f){
        var r=document.createElement("div"); r.className="wdf";
        var k=document.createElement("span"); k.className="k"; k.textContent=f[0];
        var v=document.createElement("b"); v.textContent=f[1];
        r.appendChild(k); r.appendChild(v); fb.appendChild(r);
      });
      b.appendChild(fb);
    }
    if(c.ex){
      var ex=document.createElement("div"); ex.className="wdex";
      var d1=document.createElement("b"); d1.textContent=c.ex; ex.appendChild(d1);
      if(c.exEn){ var d2=document.createElement("span"); d2.textContent=c.exEn; ex.appendChild(d2); }
      b.appendChild(ex);
    }
    if(c.mine){
      var mn=document.createElement("div"); mn.className="mine"; mn.textContent=c.mine;
      b.appendChild(mn);
    }

    var sv=document.createElement("div");
    // a row is on the server once its own upd has been included in a successful push
    var pushed = sbOn() && (c.upd||0) <= syncState.pushedAt;
    sv.className="wdsync "+(pushed?"yes":"no");
    sv.textContent = !sbOn() ? "On this device only — not signed in"
                   : pushed  ? "✓ Saved to your account"
                             : "⟳ Waiting to sync";
    b.appendChild(sv);

    var st=document.createElement("div");
    st.className="wdstat";
    st.textContent = status(c)==="new" ? "Not studied yet"
      : status(c)+" · seen "+c.reps+" time"+(c.reps===1?"":"s")
        +(c.lapses?" · forgotten "+c.lapses+"x":"");
    b.appendChild(st);

    var row=document.createElement("div");
    row.className="cardtools";
    var mk=function(label, fn){
      var x=document.createElement("button"); x.textContent=label;
      x.addEventListener("click", function(){ fn(x); }); row.appendChild(x); return x;
    };
    mk("🔊 Hören", function(){ speak(c.ex || ((c.art?c.art+" ":"")+c.de)); });
    mk("✦ Ask AI", function(){ chatCtx=c; chat=[]; go("ai"); });
    mk("Edit", function(){ openEdit(c.id); });
    b.appendChild(row);

    rememberVerb(c);                      // an older card still has conj/past worth keeping
    ensureVerbFacts(c, function(){
      if(wordId===c.id && !$("s-word").classList.contains("hide")) renderWord();
    });
    var vtw=verbTable(c);
    if(vtw) b.appendChild(vtw);

    var wrap=document.createElement("div"); wrap.id="wdx"; b.appendChild(wrap);

    var more=document.createElement("button");
    more.className="btn";
    more.textContent = c.extra ? "📖 Mehr dazu" : "✦ Explore this word";
    more.addEventListener("click", function(){
      if(wrap.firstChild){ wrap.innerHTML=""; return; }
      if(c.extra){ wrap.appendChild(studyExtra(c, true)); return; }
      if(!gOn()){ toast(signedIn()?"Choose a model in Settings":"Sign in from Settings"); return; }
      more.disabled=true; more.textContent="Looking…";
      fetchExtra(c).then(function(r){
        c.extra=cleanExtra(r); touch(c); save();
        more.disabled=false; more.textContent="📖 Mehr dazu";
        wrap.appendChild(studyExtra(c, true));
      }).catch(function(e){
        toast(gErr(e)); more.disabled=false; more.textContent="✦ Explore this word";
      });
    });
    b.appendChild(more);

    if(c.extra) wrap.appendChild(studyExtra(c, true));   // already explored: show it
  }

  on("wd-star", "click", function(){
    var c=cards.filter(function(x){ return x.id===wordId; })[0]; if(!c) return;
    c.star=!c.star; touch(c); save();
    this.classList.toggle("on",c.star); this.textContent=c.star?"★":"☆";
  });

  /* ============ study ============ */
  var sessLen=0, sessDone=0, requeued={};    // 0 means all
  try{ sessLen=parseInt(localStorage.getItem("gvt-sesslen")||"0",10)||0; }catch(e){}

  function renderStudy(){
    var due=dueCards().sort(function(a,b){ return a.due-b.due; });
    if(!due.length){ queue=[]; qi=0; revealed=false; drawCard(); return; }
    // ask how long, unless there is only a handful anyway
    if(due.length>10){ askSessionLength(due); return; }
    startSession(due, 0);
  }

  function askSessionLength(due){
    var b=$("study-body");
    b.innerHTML="";
    var h=document.createElement("div");
    h.className="done";
    h.innerHTML="<b>"+due.length+" card"+(due.length>1?"s":"")+" due</b>How many now?";
    b.appendChild(h);
    var wrap=document.createElement("div");
    wrap.style.cssText="display:flex;flex-direction:column;gap:9px;max-width:320px;margin:0 auto";
    [[10,"10 cards","about 5 minutes"],
     [15,"15 cards","about 8 minutes"],
     [0,"All "+due.length,"about "+Math.max(1,Math.round(due.length*0.5))+" minutes"]
    ].forEach(function(o){
      var btn=document.createElement("button");
      btn.className="mbtn"+(sessLen===o[0]?" on":"");
      btn.innerHTML='<span class="ico">◆</span><span class="tx"><b>'+esc(o[1])+'</b><span>'+esc(o[2])+'</span></span>';
      btn.addEventListener("click", function(){
        sessLen=o[0];
        try{ localStorage.setItem("gvt-sesslen", String(sessLen)); }catch(e){}
        startSession(due, sessLen);
      });
      wrap.appendChild(btn);
    });
    b.appendChild(wrap);
  }

  function startSession(due, n){
    queue = n ? due.slice(0, n) : due.slice();
    sessDone=0; qi=0; revealed=false; lastGrade=null; requeued={};
    drawCard();
  }
  function startAhead(){
    queue=live().slice().sort(function(a,b){ return a.due-b.due; }).slice(0,20);
    qi=0; revealed=false; drawCard();
  }
  function drawCard(){
    var b=$("study-body"); $("c-star").style.display="";
    if(!live().length){
      $("c-star").style.display="none";
      b.innerHTML='<div class="done"><b>No cards yet</b>Add some vocabulary first.</div><button class="btn pri" data-go="add">Add new words</button>';
      return;
    }
    if(qi>=queue.length){
      $("c-star").style.display="none";
      var cheer = queue.length
        ? '<div class="cheer" id="cheer"><svg viewBox="0 0 60 60">'
          + '<circle class="ring2" cx="30" cy="30" r="25"/>'
          + '<path class="tick" d="M18 31 l8 8 l16 -18"/></svg></div>'
        : '';
      b.innerHTML=cheer+'<div class="done"><b>'
        +(queue.length?"Session finished":"Nothing due right now")+'</b>'
        +(queue.length?queue.length+" card"+(queue.length>1?"s":"")+" reviewed.":"Come back later.")
        +'</div><button class="btn" id="ahead">Review ahead anyway</button>';
      if(queue.length) confetti($("cheer"));
      var a=$("ahead"); if(a) a.addEventListener("click", startAhead);
      return;
    }
    var c=queue[qi];
    $("c-star").classList.toggle("on", !!c.star);
    $("c-star").textContent=c.star?"★":"☆";

    var pcT = queue.length ? Math.round(qi/queue.length*100) : 0;
    var h='<div class="counter">Card '+(qi+1)+' of '+queue.length+'</div>'
        + '<div class="sprog"><i id="sprog-i"></i></div>';
    if(!revealed){
      h+='<div class="card" id="front">'
        +(c.cat==="noun"&&c.art?'<div class="art '+c.art+'">'+c.art+'</div>':'')
        +'<div class="term">'+esc(c.de)+'</div>'
        +'<div class="tapme">Tap to reveal the answer</div></div>';
      h+='<div class="cardtools"><button id="say">🔊 Hear it</button><button id="askai">✦ Ask AI</button></div>';
      h+='<button class="btn pri" id="reveal">Show answer</button>';
    }else{
      h+='<div class="card">'
        +'<div class="en">'+(c.en?esc(c.en):'<span style="color:var(--faint)">no meaning saved</span>')+'</div>'
        +'<div class="meta">'+backMeta(c)+'</div>'
        +(c.ex?'<div class="ex">'+esc(c.ex)+(c.exEn?'<i>'+esc(c.exEn)+'</i>':'')+'</div>':'')
        +(c.mine?'<div class="mine">'+esc(c.mine)+'</div>':'')
        +'</div>';
      h+='<div class="cardtools"><button id="say">🔊 Hear it</button>'
        +'<button id="more">'+(c.extra?"📖 Mehr":"✦ Explore")+'</button>'
        +'<button id="askai">✦ Ask AI</button></div>';
      h+='<div id="sxwrap"></div>';
      h+='<div class="grades">'
        +'<button class="gr again" data-g="0"><b>Study again</b><span>couldn\'t remember</span></button>'
        +'<button class="gr hard" data-g="1"><b>Needs practice</b><span>with difficulty</span></button>'
        +'<button class="gr good" data-g="2"><b>I know this</b><span>confident</span></button>'
        +'</div>';
    }
    b.innerHTML=h;

    var sp=$("sprog-i");
    if(sp) requestAnimationFrame(function(){ sp.style.width=pcT+"%"; });

    var fr=$("front"), rv=$("reveal");
    if(fr) fr.addEventListener("click", doReveal);
    if(rv) rv.addEventListener("click", doReveal);
    var sy=$("say");
    if(sy) sy.addEventListener("click", function(){
      speak((revealed&&c.ex)?c.ex:((c.cat==="noun"&&c.art?c.art+" ":"")+c.de));
    });
    var mo=$("more");
    if(mo) mo.addEventListener("click", function(){
      var wrap=$("sxwrap"); if(!wrap) return;
      if(wrap.firstChild){ wrap.innerHTML=""; return; }      // tap again to hide
      if(c.extra){ wrap.appendChild(studyExtra(c)); return; }
      if(!gOn()){ toast(signedIn()?"Choose a model in Settings":"Sign in from Settings"); return; }
      mo.disabled=true; mo.textContent="Looking…";
      fetchExtra(c).then(function(r){
        var t=cards.filter(function(x){ return x.id===c.id; })[0] || c;
        var ce=cleanExtra(r); t.extra=ce; c.extra=ce; touch(t); save();
        ensureExamples(t, function(){
          c.extra=t.extra;
          mo.disabled=false; mo.textContent="📖 Mehr";
          wrap.innerHTML=""; wrap.appendChild(studyExtra(c));
        });
      }).catch(function(e){
        toast(gErr(e)); mo.disabled=false; mo.textContent="✦ Explore";
      });
    });
    var ak=$("askai");
    if(ak) ak.addEventListener("click", function(){ chatCtx=c; chat=[]; go("ai"); });
    b.querySelectorAll(".gr").forEach(function(btn){
      btn.addEventListener("click", function(){
        var g=parseInt(btn.getAttribute("data-g"),10);
        var card=b.querySelector(".card");
        grade(c, g);
        if(g===0){
          // put it back a few cards later, in this session, not in ten minutes.
          // twice at most, so a word you keep missing cannot stop the session ending.
          requeued[c.id]=(requeued[c.id]||0)+1;
          if(requeued[c.id]<=2){
            var at=Math.min(queue.length, qi+4);
            queue.splice(at, 0, c);
          }
        }
        var next=function(){ qi++; revealed=false; drawCard(); showUndo(); };
        if(card && !(window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches)){
          card.classList.add(g===0?"no":"ok");
          setTimeout(next, 240);
        } else next();
      });
    });
  }
  function doReveal(){ revealed=true; drawCard(); }
  function backMeta(c){
    var m="";
    if(c.cat==="noun"){
      if(c.art) m+='<span class="k">Article</span>'+c.art+" "+esc(c.de);
      if(c.pl) m+='<span class="k">Plural</span>die '+esc(c.pl);
    }else if(c.cat==="verb"){
      if(c.conj) m+='<span class="k">Conjugation</span>'+esc(c.conj);
      if(c.past) m+='<span class="k">Past</span>'+esc(c.past);
      if(c.prep) m+='<span class="k">Preposition</span>'+esc(c.prep);
    }else if(c.pattern){ m+='<span class="k">Structure</span>'+esc(c.pattern); }
    return m;
  }
  on("c-star", "click", function(){
    var c=queue[qi]; if(!c) return;
    c.star=!c.star; touch(c); save();
    this.classList.toggle("on",c.star); this.textContent=c.star?"★":"☆";
  });

  /* ============ AI practice ============ */
  on("lvl", "change", function(){ level=this.value; saveLocal(); });
  on("ai-new", "click", function(){
    if(aiCtl) aiCtl.abort();
    chat=[]; chatCtx=null; renderAI();
  });

  function rules(){
    return "You are a strict German tutor. The learner is at level "+level+".\n\n"
      + "DECIDE WHAT THEY WANT, IN THIS ORDER.\n\n"

      + "1. THEY ASK TO PRACTISE, DRILL, TEST OR QUIZ (\"practice articles with me\", "
      + "\"quiz me\", \"test me on cases\")\n"
      + "- This is a drill, not a lesson. Explain NOTHING. Give NO table, NO list, NO examples.\n"
      + "- Ask ONE short question and STOP. Under 25 words. Then wait.\n"
      + "- Give no hints and never reveal the answer in the question.\n"
      + "- When they answer: first word is Richtig or Falsch, then the correction if needed in "
      + "one line, then immediately the next question. Still under 40 words.\n"
      + "- Keep drilling until they ask you to stop.\n\n"

      + "2. THEY SEND A SINGLE GERMAN WORD OR SHORT FRAGMENT\n"
      + "- They want to know about that word. It is NOT an attempt at a sentence.\n"
      + "- Do not correct it. Report no mistake. Never mention capitalisation.\n"
      + "- A VERB: full present tense for ich, du, er/sie/es, wir, ihr, sie/Sie; then Präteritum; "
      + "then Perfekt with the right auxiliary; then the case it governs and any preposition; "
      + "then one example sentence with its translation.\n"
      + "- A NOUN: article, plural, meaning, one example sentence.\n"
      + "- Anything else: meaning, how it is used, one example sentence.\n\n"

      + "3. THEY WRITE A FULL GERMAN SENTENCE\n"
      + "- Give the corrected sentence first.\n"
      + "- Then list ONLY the mistakes actually made, one per line: type - what they wrote -> correction.\n"
      + "- Types: spelling, capitalisation, word order, case, verb form, gender, preposition.\n"
      + "- No mistakes? Write exactly: No mistakes.\n"
      + "- Never invent a mistake, never print a table header or an empty list.\n"
      + "- A message entirely in CAPITAL LETTERS is phone typing, never a capitalisation mistake.\n\n"

      + "4. THEY ASK A QUESTION IN ENGLISH\n"
      + "- Just answer it. Correct nothing. Do not mention error types.\n\n"

      + "ALWAYS\n"
      + "- Answer in English. German examples followed by their English translation.\n"
      + "- Plain text. No markdown, no emoji.\n"
      + "- LAYOUT: one item per line as: German - English. Never several on one line with semicolons.\n"
      + "- A short one or two word heading line before a group, such as Präsens or Beispiel. "
      + "A heading has no dash and no full stop. Blank line between groups.\n"
      + "- Never dump a long reference table unless they explicitly ask to see one.\n"
      + "- Under 160 words, and far shorter when drilling. Never praise. No filler.\n\n"

      + "LAST LINE OF EVERY REPLY\n"
      + "Finish with this one line and write nothing after it:\n"
      + "###DATA### {\"words\":[],\"errors\":[]}\n"
      + "Write the marker exactly as ###DATA### — three hashes, no spaces inside.\n"
      + "words: German words from this exchange worth saving, each "
      + "{\"de\":\"word without article\",\"art\":\"der/das/die or empty\",\"en\":\"short meaning\"}, at most 4.\n"
      + "errors: only mistakes the learner actually made in their last message, each "
      + "{\"type\":\"...\",\"word\":\"...\",\"wrong\":\"...\",\"right\":\"...\"}. Empty list if none.\n"
      + "This line is for the app. The learner never sees it. Do not explain it.";
  }

  function myWords(n){
    var pool=live().slice();
    for(var i=pool.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=pool[i]; pool[i]=pool[j]; pool[j]=t; }
    return pool.slice(0,n).map(function(c){ return (c.cat==="noun"&&c.art?c.art+" ":"")+c.de; }).join(", ");
  }
  function cardLine(c){
    var b=[];
    if(c.cat==="noun"&&c.art) b.push("article "+c.art);
    if(c.pl) b.push("plural "+c.pl);
    if(c.en) b.push("meaning "+c.en);
    if(c.conj) b.push("conjugation "+c.conj);
    if(c.past) b.push("past "+c.past);
    if(c.prep) b.push("takes "+c.prep);
    if(c.pattern) b.push("structure "+c.pattern);
    return '"'+c.de+'"'+(b.length?" ("+b.join("; ")+")":"");
  }

  function renderAI(){
    var b=$("ai-body");
    $("lvl").value=level;
    if(!gOn()){
      b.innerHTML='<div class="aioff">'
        + (signedIn()
            ? 'Choose an AI model in Settings to start practising.'
            : 'Sign in from Settings to use AI practice.')
        + '</div><button class="btn pri" data-go="setup" style="margin-top:10px">Open Settings</button>';
      return;
    }
    b.innerHTML="";

    if(chatCtx){
      var ctx=document.createElement("div");
      ctx.className="ctx";
      ctx.innerHTML='about <b>'+esc((chatCtx.cat==="noun"&&chatCtx.art?chatCtx.art+" ":"")+chatCtx.de)+'</b><button id="ctx-x">×</button>';
      b.appendChild(ctx);
      ctx.querySelector("#ctx-x").addEventListener("click", function(){ chatCtx=null; renderAI(); });
    }

    var log=document.createElement("div"); log.className="log"; log.id="log"; b.appendChild(log);

    if(!chat.length){
      var st=document.createElement("div"); st.className="starters";
      var opts = chatCtx ? [
        ["Explain this word","usage, case, two common mistakes",
         "Explain "+cardLine(chatCtx)+" for me. Cover: what it means, the case or preposition it governs, two mistakes learners make with it, and two example sentences."],
        ["Give me 3 examples","sentences at my level",
         "Give me three example sentences using "+cardLine(chatCtx)+" at my level, each with the English translation. Nothing else."],
        ["Test me on it","gap-fill, no help",
         "Test me on "+cardLine(chatCtx)+". Give me ONE gap-fill sentence in German with the word removed. Give no vocabulary help and do not show the answer. Wait for my attempt, then correct it strictly."]
      ] : [
        ["Give me a sentence to translate","one structure, no vocabulary help",
         "Give me ONE English sentence to translate into German at my level. Practise one grammar structure. Give me no vocabulary help at all. Then wait for my attempt and correct it strictly."],
        ["Quiz me on my words","from my saved vocabulary",
         live().length
           ? "Test me on these words from my vocabulary: "+myWords(18)+".\nAsk me ONE question at a time — either translate a sentence using one of them, or fill a gap. Give no vocabulary help. Wait for my answer, then correct it strictly."
           : "I have no saved words yet. Give me ONE English sentence to translate into German at my level, with no vocabulary help."],
        ["Correct my German","paste or type anything",
         "I am going to write German. Correct everything I write using your rules. Start by asking me to write."],
        ["Have a conversation","short replies, corrections included",
         "Let's have a short conversation in German at my level. Ask me one question to start. In each reply, first correct my previous German, then continue with one new question."]
      ];
      opts.forEach(function(o){
        var btn=document.createElement("button");
        btn.innerHTML=esc(o[0])+'<span>'+esc(o[1])+'</span>';
        btn.addEventListener("click", function(){ send(o[2]); });
        st.appendChild(btn);
      });
      b.appendChild(st);
    }

    var comp=document.createElement("div");
    comp.className="composer";
    comp.innerHTML='<div class="wrap"><textarea id="ai-in" placeholder="Write in German or ask a question" rows="1"></textarea></div>'
                  +'<button class="go" id="ai-send" aria-label="send">↑</button>';
    b.appendChild(comp);

    on("ai-send", "click", function(){
      if(busy){ if(aiCtl) aiCtl.abort(); return; }
      var v=norm($("ai-in").value);
      if(v){ $("ai-in").value=""; grow($("ai-in")); send(v); }
    });
    on("ai-in", "input", function(){ grow(this); });
    on("ai-in", "keydown", function(e){
      if(e.key==="Enter" && !e.shiftKey){
        e.preventDefault();
        var v=norm(this.value);
        if(v && !busy){ this.value=""; send(v); }
      }
    });

    chat.forEach(function(m,i){ if(i>0) addTurn(m.role==="user"?"me":"ai", m.text); });
  }

  function grow(t){
    if(!t) return;
    t.style.height="auto";
    t.style.height=Math.min(t.scrollHeight,150)+"px";
  }

  // render the tutor's plain text as paragraphs, bullets and bold — built as
  // DOM nodes, never as HTML, so nothing the model writes can become markup
  function setBody(el, text){
    el.textContent="";
    var PAIR=/^(.{1,30}?)\s+[\u2014\u2013-]\s+(.+)$/;   // "ich lese - I read"
    String(text||"").split(/\n{2,}/).forEach(function(block){
      var lines=block.split("\n").map(function(l){ return l.replace(/\s+$/,""); })
                     .filter(function(l){ return l.trim(); });
      if(!lines.length) return;

      var grid=null, list=null, para=null;
      var flush=function(){ grid=null; list=null; para=null; };

      lines.forEach(function(raw){
        var l=raw.trim();

        // bullet
        if(/^\s*[-\u2022*]\s+/.test(raw) && !PAIR.test(l)){
          if(!list){ list=document.createElement("ul"); el.appendChild(list); grid=null; para=null; }
          var li=document.createElement("li");
          inline(li, l.replace(/^\s*[-\u2022*]\s+/,""));
          list.appendChild(li);
          return;
        }

        var m=l.match(PAIR);
        if(m){
          if(!grid){ grid=document.createElement("div"); grid.className="pairs"; el.appendChild(grid); list=null; para=null; }
          var a=document.createElement("b"); a.textContent=m[1].trim();
          var b=document.createElement("span"); b.textContent=m[2].trim();
          grid.appendChild(a); grid.appendChild(b);
          return;
        }

        // a short line with no dash and no closing punctuation is a heading
        if(l.length<=28 && !/[.!?:,]$/.test(l) && lines.length>1){
          var h=document.createElement("div"); h.className="ghead"; h.textContent=l;
          el.appendChild(h); flush();
          return;
        }

        if(!para){ para=document.createElement("p"); el.appendChild(para); grid=null; list=null; }
        else para.appendChild(document.createElement("br"));
        inline(para, l);
      });
    });
    if(!el.childNodes.length) el.textContent=String(text||"");
  }

  function inline(parent, line){
    // **bold** only; everything else stays literal text
    var parts=String(line).split(/\*\*/);
    parts.forEach(function(seg,i){
      if(!seg) return;
      if(i%2===1){
        var b=document.createElement("b"); b.textContent=seg; parent.appendChild(b);
      }else{
        parent.appendChild(document.createTextNode(seg));
      }
    });
  }

  function addTurn(kind, text){
    var log=$("log"); if(!log) return null;
    var wrap=document.createElement("div");
    wrap.className="turn "+(kind==="me"?"me":"ai");

    var body=document.createElement("div");
    body.className="body";
    wrap.appendChild(body);

    var acts=document.createElement("div");
    acts.className="acts";
    wrap.appendChild(acts);

    log.appendChild(wrap);
    if(text!=null) setBody(body, text);
    return { wrap:wrap, body:body, acts:acts };
  }

  function thinking(t){
    t.body.textContent="";
    var d=document.createElement("span");
    d.className="dots";
    d.innerHTML="<i></i><i></i><i></i>";
    t.body.appendChild(d);
  }

  // reveal the answer a few words at a time so it reads as it arrives
  function reveal(t, text){
    var words=String(text).split(/(\s+)/);
    var i=0, step=Math.max(2, Math.round(words.length/70));
    t.body.textContent="";
    return new Promise(function(done){
      var tick=setInterval(function(){
        i+=step*2;
        setBody(t.body, words.slice(0,i).join(""));
        atBottom();
        if(i>=words.length){ clearInterval(tick); setBody(t.body, text); done(); }
      }, 24);
    });
  }

  function addAct(t, label, fn){
    var b=document.createElement("button");
    b.className="act"; b.textContent=label;
    b.addEventListener("click", function(){ fn(b); });
    t.acts.appendChild(b);
    return b;
  }

  function atBottom(){
    var d=document.documentElement;
    if(d.scrollHeight - window.scrollY - window.innerHeight < 220){
      window.scrollTo(0, d.scrollHeight);
    }
  }

  var lastSaid="";
  function send(text){
    if(busy || !gOn()) return;
    lastSaid=String(text||"");
    if(!chat.length) chat.push({role:"user", text:rules()});
    chat.push({role:"user", text:text});

    var st=document.querySelector(".starters"); if(st) st.remove();
    addTurn("me", text);
    var t=addTurn("ai", null);
    if(!t) return;
    thinking(t);
    atBottom();

    busy=true;
    var sb=$("ai-send");
    if(sb){ sb.textContent="■"; sb.classList.add("stop"); }
    aiCtl=new AbortController();

    var hist = chat.length>13 ? [chat[0]].concat(chat.slice(-12)) : chat.slice();
    var contents = hist.map(function(m){
      return { role: m.role==="user"?"user":"model", parts:[{text:m.text}] };
    });

    gCall(contents, { signal:aiCtl.signal, temp:0.5 })
      .then(function(raw){
        var parsed=splitData(raw);
        chat.push({role:"model", text:parsed.text});
        return reveal(t, parsed.text).then(function(){
          addAct(t, "Copy", function(b){
            try{
              navigator.clipboard.writeText(parsed.text);
              b.textContent="Copied"; b.classList.add("done");
              setTimeout(function(){ b.textContent="Copy"; b.classList.remove("done"); }, 1400);
            }catch(e){}
          });
          addAct(t, "＋ Save all", function(){ noteFromText(parsed.text); });

          addSpeaker(t, parsed.text);
          absorb(parsed.data, t);
          atBottom();
        });
      })
      .catch(function(e){
        t.wrap.classList.add("err");
        if(e && e.name==="AbortError"){ t.body.textContent="Stopped."; chat.pop(); }
        else { t.body.textContent=gErr(e); chat.pop(); }
      })
      .then(function(){
        busy=false; aiCtl=null;
        var s2=$("ai-send");
        if(s2){ s2.textContent="↑"; s2.classList.remove("stop"); }
        atBottom();
      });
  }

  // pull the hidden ###DATA### line off the end of a tutor reply
  function splitData(t){
    t=String(t||"");
    // the model writes the marker loosely: ###DATA###, ## DATA ####, **DATA** …
    var re=/[#*]{2,}\s*DATA\s*[#*]{0,}\s*/i;
    var m=re.exec(t);
    var head=t, data=null;
    if(m){
      head=t.slice(0, m.index);
      var tail=t.slice(m.index+m[0].length);
      var j=tail.match(/\{[\s\S]*\}/);
      if(j){ try{ data=JSON.parse(j[0]); }catch(e){} }
    }
    // belt and braces: strip any stray marker or bare {"words":…} left in view
    head=head.replace(/[#*]{2,}\s*DATA\s*[#*]{0,}.*$/is,"");
    head=head.replace(/^\s*\{\s*"words"[\s\S]*$/im,"");
    head=head.replace(/\n{3,}/g,"\n\n").trim();
    return { text: head || t.replace(re,"").trim(), data: data };
  }

  // record the mistakes, and offer the new words as one-tap saves
  function absorb(data, t){
    if(!data || typeof data!=="object") return;
    var logged=0;

    // typing in capitals on a phone is not a capitalisation mistake
    var shouty = lastSaid && lastSaid===lastSaid.toUpperCase() && /[A-ZÄÖÜ]/.test(lastSaid);
    // a lone word is a lookup, not a sentence the learner got wrong
    var oneWord = norm(lastSaid).split(/\s+/).length<=2;

    if(Array.isArray(data.errors)){
      data.errors.forEach(function(e){
        if(!e || !e.type) return;
        var t=String(e.type).toLowerCase();
        if(oneWord) return;
        if(shouty && t.indexOf("capital")>-1) return;
        logErr({ type:e.type, word:e.word, wrong:e.wrong, right:e.right });
        logged++;
      });
    }
    if(logged){ saveLocal(); queueSync(); }

    var words = Array.isArray(data.words) ? data.words.slice(0,4) : [];
    var fresh = words.filter(function(w){
      if(!w || !w.de) return false;
      return !live().some(function(c){ return fold(c.de)===fold(w.de); });
    });
    if(!fresh.length && !logged) return;

    var row=t.acts;
    if(logged){
      var tag=document.createElement("span");
      tag.className="chip note";
      tag.textContent = logged+" mistake"+(logged===1?"":"s")+" logged";
      row.appendChild(tag);
    }
    fresh.forEach(function(w){
      var b=document.createElement("button");
      b.className="chip add";
      var label=(w.art?w.art+" ":"")+w.de;
      b.textContent="+ "+label;
      b.addEventListener("click", function(){
        if(b.disabled) return;
        b.disabled=true; b.textContent="✓ "+label;
        var art=["der","das","die"].indexOf(w.art)>-1?w.art:"";
        var word=norm(String(w.de));
        // German nouns are capitalised, so treat a capitalised word as a noun
        // even when the article is missing; enrich() fills the article in
        var looksNoun = art || /^[A-ZÄÖÜ]/.test(word);
        var c=newCard({
          cat: looksNoun?"noun":"other",
          art: art, de:word, en:norm(String(w.en||"")),
          aiArt: art
        });
        cards.unshift(c); save();
        if(gOn()) enrich(c.id);
      });
      row.appendChild(b);
    });
  }

  // fill in plural, example sentence etc for a word saved from chat
  function enrich(id){
    var c=cards.filter(function(x){ return x.id===id; })[0];
    if(!c || !c.de) return;
    gJson(lookupPrompt(c.de)).then(function(r){
      var t=cards.filter(function(x){ return x.id===id; })[0]; if(!t) return;
      var cat=["noun","verb","expr","other"].indexOf(r.cat)>-1?r.cat:t.cat;
      var art=["der","das","die"].indexOf(r.art)>-1?r.art:"";
      t.cat=cat;
      if(cat==="noun" && art){ t.art=art; t.aiArt=art; }
      if(!t.en) t.en=norm(String(r.en||""));
      if(!t.pl) t.pl=norm(String(r.pl||""));
      if(!t.conj) t.conj=norm(String(r.conj||""));
      if(!t.past) t.past=norm(String(r.past||""));
      if(!t.prep) t.prep=norm(String(r.prep||""));
      if(!t.pattern) t.pattern=norm(String(r.pattern||""));
      if(!t.ex){ t.ex=norm(String(r.ex||"")); t.exEn=norm(String(r.exEn||"")); }
      touch(t); save();
    }).catch(function(){});
  }

  function addSpeaker(t, text){
    var de=(text.match(/[A-Za-zÄÖÜäöüß][^\n]*[.!?]/g)||[])
      .filter(function(l){ return /[äöüßA-ZÄÖÜ]/.test(l) && l.length>8; })
      .slice(0,4).join(" ");
    if(!de) return;
    addAct(t, "🔊 Hear the German", function(){ speak(de); });
  }

  /* ============ vocabulary ============ */
  document.querySelectorAll(".tab").forEach(function(t){
    t.addEventListener("click", function(){
      tab=t.getAttribute("data-t"); statusFilter="";
      document.querySelectorAll(".tab").forEach(function(x){ x.classList.remove("on"); });
      t.classList.add("on"); renderVocab();
    });
  });
  on("search", "input", renderVocab);
  on("t-star", "click", function(){ starOnly=!starOnly; this.classList.toggle("on",starOnly); renderVocab(); });
  on("t-hide", "click", function(){
    var on=document.body.classList.toggle("hp"); this.classList.toggle("on",on);
  });

  on("t-check", "click", function(){
    if(!gOn()){ toast(signedIn()?"Choose a model in Settings":"Sign in from Settings"); return; }
    var nouns=live().filter(function(c){ return c.cat==="noun" && c.de; });
    if(!nouns.length){ toast("No nouns to check"); return; }
    var btn=this; btn.disabled=true; btn.textContent="Checking…";
    var chunks=[], size=30;
    for(var i=0;i<nouns.length;i+=size) chunks.push(nouns.slice(i,i+size));
    var fixed=0;
    chunks.reduce(function(chain, group){
      return chain.then(function(){
        var p='For each German noun below, give its correct definite article.\n'
            + 'Reply with ONLY a JSON object mapping each noun EXACTLY as written to "der", "das" or "die".\n'
            + 'Example: {"Tisch":"der","Lampe":"die","Buch":"das"}\n\nNouns:\n'
            + group.map(function(c){ return c.de; }).join("\n");
        return gJson(p).then(function(map){
          if(!map||typeof map!=="object") return;
          group.forEach(function(c){
            var a=map[c.de];
            if(["der","das","die"].indexOf(a)===-1) return;
            var t=cards.filter(function(x){ return x.id===c.id; })[0];
            if(!t||t.art===a) return;
            t.art=a; t.aiArt=a; touch(t); fixed++;
          });
        });
      });
    }, Promise.resolve())
    .then(function(){
      if(fixed) save();
      renderVocab();
      toast(fixed?(fixed+" article"+(fixed===1?"":"s")+" corrected"):"All articles are correct");
    })
    .catch(function(e){ toast(gErr(e)); })
    .then(function(){ btn.disabled=false; btn.textContent="✦ Check"; });
  });

  function sortLoose(btn, list){
    if(!gOn()){ toast(signedIn()?"Choose a model in Settings":"Sign in from Settings"); return; }
    if(!list||!list.length) return;
    btn.disabled=true; btn.textContent="Sorting…";
    var p='For each German noun below, give its correct definite article.\n'
        + 'Reply with ONLY a JSON object mapping each noun EXACTLY as written to "der", "das" or "die".\n'
        + 'Example: {"Tisch":"der","Lampe":"die"}\n\nNouns:\n'
        + list.slice(0,30).map(function(c){ return c.de; }).join("\n");
    gJson(p).then(function(map){
      var n=0;
      list.forEach(function(c){
        var a=map&&map[c.de];
        if(["der","das","die"].indexOf(a)===-1) return;
        var t=cards.filter(function(x){ return x.id===c.id; })[0];
        if(!t) return;
        t.art=a; t.aiArt=a; t.cat="noun"; touch(t); n++;
      });
      if(n) save();
      renderVocab();
      toast(n?(n+" noun"+(n===1?"":"s")+" filed"):"Could not work those out");
    }).catch(function(e){
      toast(gErr(e));
      btn.disabled=false; btn.textContent="✦ Sort with AI";
    });
  }

  // type a word here and it is looked up once, filed in the right column,
  // and keeps everything so opening it later needs no further request
  function quickAdd(){
    var w=norm($("v-word").value);
    if(!w){ $("v-word").focus(); return; }
    if(!gOn()){
      vStat(signedIn()?"Choose a model in Settings first":"Sign in from Settings first", true);
      return;
    }
    var btn=$("v-add"); btn.disabled=true; btn.textContent="…";
    vStat("Looking up "+w+"…");
    gJson(lookupPrompt(w))
      .then(function(r){
        if(!r||typeof r!=="object") throw new Error("unreadable answer");
        var c=cardFromFull(r, w);
        var dup=live().filter(function(x){ return fold(x.de)===fold(c.de) && x.cat===c.cat; })[0];
        if(dup){
          vStat("");
          var el=$("v-stat");
          var line=document.createElement("div"); line.textContent=c.de+" is already saved"; el.appendChild(line);
          var b=document.createElement("button");
          b.className="act"; b.style.marginTop="6px"; b.textContent="Open it →";
          b.addEventListener("click", function(){ openWord(dup.id); });
          el.appendChild(b);
          return;
        }
        cards.unshift(c); save();
        $("v-word").value="";
        var where = c.cat==="noun" ? (c.art||"nouns") : c.cat;
        vStat("Saved "+((c.art?c.art+" ":"")+c.de)+" → "+where);
        if(c.cat!==tab){
          var t=document.querySelector('.tab[data-t="'+c.cat+'"]');
          if(t) t.click(); else renderVocab();
        }else renderVocab();
      })
      .catch(function(e){ vStat(gErr(e), true); })
      .then(function(){ btn.disabled=false; btn.textContent="＋"; $("v-word").focus(); });
  }
  function vStat(m, err){
    var el=$("v-stat"); if(!el) return;
    el.textContent=m||""; el.className="qstat"+(err?" err":"");
    el.style.textAlign="left"; el.style.margin="0 0 10px 2px";
  }
  on("v-add", "click", quickAdd);
  on("v-word", "keydown", function(e){
    if(e.key==="Enter"){ e.preventDefault(); quickAdd(); }
  });

  function dot(c){
    var s=status(c);
    var col=s==="learned"?"var(--die)":(s==="learning"?"#ffb74d":"var(--faint)");
    return '<span class="dot" style="color:'+col+'">●</span>';
  }
  function matches(c){
    var q=fold(norm($("search").value));
    if(starOnly && !c.star) return false;
    if(statusFilter && status(c)!==statusFilter) return false;
    if(!q) return true;
    return [c.de,c.en,c.pl,c.conj,c.prep,c.pattern,c.ex].some(function(v){ return fold(v).indexOf(q)>-1; });
  }
  function renderVocab(){
    var body=$("vocab-body");
    var pool=live().filter(function(c){ return (tab==="all"||c.cat===tab) && matches(c); });
    $("t-hide").style.display = tab==="noun"?"":"none";
    var nt=$("noun-tools"); if(nt) nt.classList.toggle("hide", tab!=="noun");
    document.querySelector(".legend").style.display = pool.length?"":"none";

    var fbar=$("filter-bar");
    if(statusFilter){
      fbar.classList.remove("hide");
      fbar.innerHTML="";
      var chip=document.createElement("button");
      chip.className="chip";
      chip.textContent="Showing "+statusFilter+" only  ×";
      chip.addEventListener("click", function(){ statusFilter=""; renderVocab(); });
      fbar.appendChild(chip);
      var cnt=document.createElement("span");
      cnt.className="fcount";
      cnt.textContent=pool.length+" of "+live().length;
      fbar.appendChild(cnt);
    }else fbar.classList.add("hide");

    if(tab==="all"){
      if(!pool.length){
        body.innerHTML='<div class="empty">'+(statusFilter?"Nothing "+statusFilter+" yet.":"No words yet.")+'</div>';
      }else{
        var all='<div class="rows">';
        pool.sort(function(a,b){ return fold(a.de).localeCompare(fold(b.de),"de"); }).forEach(function(c){
          var badge = (c.cat==="noun"&&c.art)
            ? '<span class="abadge '+c.art+'">'+c.art+'</span>' : '';
          all+='<div class="rw" data-id="'+c.id+'">'+badge
             +'<span class="tx"><b>'+esc(c.de)
             +(c.star?' <span style="color:#ffc53d">★</span>':'')+'</b>'
             +'<span>'+esc(c.en||"—")+'</span></span>'+dot(c)+'</div>';
        });
        body.innerHTML=all+'</div>';
      }
    }else if(tab==="noun"){
      var out="";
      var loose=pool.filter(function(c){ return ["der","das","die"].indexOf(c.art)===-1; })
                    .sort(function(a,b){ return fold(a.de).localeCompare(fold(b.de),"de"); });
      if(loose.length){
        out+='<div class="loose"><div class="lhead">'
           + loose.length+' noun'+(loose.length===1?'':'s')+' with no article yet'
           + '<button class="act" id="sort-loose">✦ Sort with AI</button>'
           + '<button class="act" id="pick-loose">Remove some</button></div>'
           + '<div class="lnote" id="loose-note"></div><div class="lrow">';
        loose.forEach(function(c){
          out+='<button class="chip" data-id="'+c.id+'">'+esc(c.de)+'</button>';
        });
        out+='</div></div>';
      }
      out+='<div class="cols">';
      ["der","das","die"].forEach(function(g){
        var list=pool.filter(function(c){ return c.art===g; })
                     .sort(function(a,b){ return fold(a.de).localeCompare(fold(b.de),"de"); });
        var total=live().filter(function(c){ return c.cat==="noun"&&c.art===g; }).length;
        out+='<div class="col" data-g="'+g+'"><div class="head">'+g+' <em>'+total+'</em></div><div class="list">';
        if(!list.length) out+='<div class="empty" style="padding:14px 2px">–</div>';
        else list.forEach(function(c){
          out+='<div class="w" data-id="'+c.id+'">'+dot(c)
             +(c.star?'<span class="dot" style="color:#ffc53d">★</span>':'')
             +'<span class="s">'+esc(c.de)+'</span>'
             +'<span class="p">'+esc(c.pl||"")+'</span></div>';
        });
        out+='</div></div>';
      });
      body.innerHTML=out+'</div>';
      var sl=$("sort-loose");
      if(sl) sl.addEventListener("click", function(){ sortLoose(sl, loose); });

      // tick the ones that are not words you meant to learn, then delete them
      var pl=$("pick-loose");
      if(pl) pl.addEventListener("click", function(){
        var on=document.querySelector(".loose").classList.toggle("picking");
        pl.textContent = on ? "Cancel" : "Remove some";
        var note=$("loose-note");
        if(!on){ note.innerHTML=""; return; }
        note.textContent="Tap the ones to delete, then press Delete.";
        var bar=document.createElement("div");
        bar.style.marginTop="8px";
        var del=document.createElement("button");
        del.className="act"; del.textContent="Delete selected";
        del.addEventListener("click", function(){
          var picked=[].slice.call(document.querySelectorAll(".loose .chip.pick"));
          if(!picked.length){ note.textContent="Nothing ticked yet."; return; }
          if(del.dataset.sure!=="1"){
            del.dataset.sure="1";
            del.textContent="Delete "+picked.length+" — tap again";
            return;
          }
          var n=0;
          picked.forEach(function(ch){
            var t=cards.filter(function(x){ return x.id===ch.getAttribute("data-id"); })[0];
            if(t){ t.deleted=true; touch(t); n++; }
          });
          save(); toast(n+" deleted"); renderVocab();
        });
        bar.appendChild(del);
        note.appendChild(bar);
      });
    }else{
      if(!pool.length) body.innerHTML='<div class="empty">Nothing here yet.</div>';
      else{
        var rows='<div class="rows">';
        pool.sort(function(a,b){ return fold(a.de).localeCompare(fold(b.de),"de"); }).forEach(function(c){
          rows+='<div class="rw" data-id="'+c.id+'"><span class="tx"><b>'+esc(c.de)
              +(c.star?' <span style="color:#ffc53d">★</span>':'')+'</b><span>'+esc(c.en||"—")+'</span></span>'+dot(c)+'</div>';
        });
        body.innerHTML=rows+'</div>';
      }
    }
    body.querySelectorAll("[data-id]").forEach(function(el){
      el.addEventListener("click", function(){
        if(el.classList.contains("chip") &&
           document.querySelector(".loose") &&
           document.querySelector(".loose").classList.contains("picking")){
          el.classList.toggle("pick");
          var d=$("loose-note") && $("loose-note").querySelector("button");
          if(d){ d.dataset.sure="0"; d.textContent="Delete selected"; }
          return;
        }
        if(document.body.classList.contains("hp") && tab==="noun"){
          var p=el.querySelector(".p");
          if(p && !p.classList.contains("show")){ p.classList.add("show"); return; }
        }
        openWord(el.getAttribute("data-id"));
      });
    });
  }

  /* ============ export / import ============ */
  on("exp", "click", function(){
    try{
      var payload={
        app:"german-vocabulary-trainer", v:2, exported:new Date().toISOString(),
        cards:cards, notes:notes, texts:texts, errs:errs,
        level:level, streak:streak, lastDay:lastDay
      };
      var blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
      var a=document.createElement("a");
      a.href=URL.createObjectURL(blob);
      a.download="german-vocabulary-"+new Date().toISOString().slice(0,10)+".json";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(a.href); }, 3000);
      toast("Backup downloaded");
    }catch(e){ toast("Could not export"); }
  });
  on("imp", "click", function(){ $("file").click(); });
  on("file", "change", function(e){
    var fl=e.target.files && e.target.files[0]; if(!fl) return;
    var r=new FileReader();
    r.onload=function(){
      var added=0;
      try{
        var p=JSON.parse(r.result);
        var more=[];
        // v2 backups carry everything; merge by id, newest wins, nothing is dropped
        function mergeList(incoming, list, maker, label){
          if(!Array.isArray(incoming)) return;
          var n=0;
          incoming.forEach(function(o){
            if(!o || !o.id) return;
            var rec=maker(o);
            var mine=list.filter(function(x){ return x.id===rec.id; })[0];
            if(!mine){ list.push(rec); n++; }
            else if((rec.upd||0)>(mine.upd||0)){
              for(var k in rec) if(Object.prototype.hasOwnProperty.call(rec,k)) mine[k]=rec[k];
              n++;
            }
          });
          if(n) more.push(n+" "+label);
        }
        mergeList(p.notes, notes, newNote, "notes");
        mergeList(p.texts, texts, newText, "texts");
        mergeList(p.errs,  errs,  newErr,  "mistakes");
        if(typeof p.level==="string") level=p.level;
        if(typeof p.streak==="number" && p.streak>streak){ streak=p.streak; lastDay=p.lastDay||lastDay; }

        var inc=Array.isArray(p.cards)?p.cards:null;
        if(inc){
          inc.forEach(function(c){
            if(!c||typeof c.de!=="string") return;
            if(cards.some(function(x){ return fold(x.de)===fold(c.de)&&x.cat===c.cat; })) return;
            cards.push(newCard(c)); added++;
          });
        }else{
          ["der","das","die"].forEach(function(g){
            if(!Array.isArray(p[g])) return;
            p[g].forEach(function(w){
              if(!w||typeof w.s!=="string") return;
              if(cards.some(function(x){ return fold(x.de)===fold(w.s)&&x.cat==="noun"; })) return;
              cards.push(newCard({cat:"noun",art:g,de:cap(norm(w.s)),pl:cap(norm(w.p||""))}));
              added++;
            });
          });
        }
        save(); renderHome();
        var msg=added+" card"+(added===1?"":"s");
        if(more.length) msg += ", "+more.join(", ");
        toast(msg+" imported");
      }catch(err){ toast("Could not read that file"); }
      e.target.value="";
    };
    r.readAsText(fl);
  });

  /* ============ start ============ */
  // offline shell. registered late so it never delays the first paint.
  if("serviceWorker" in navigator){
    window.addEventListener("load", function(){
      navigator.serviceWorker.register("sw.js").catch(function(){});
    });
  }

  loadAuth();
  loadDay();
  loadLocal();
  $("lvl").value=level;
  $("f-ai").style.display = gOn()?"":"none";
  if(!sbOn()) seedTexts();                  // signed out: nothing to wait for
  go("home", { replace:true });

  window.addEventListener("scroll", function(){
    var stuck = window.scrollY > 4;
    document.querySelectorAll(".top").forEach(function(t){
      t.classList.toggle("stuck", stuck);
    });
  }, { passive:true });

  window.addEventListener("popstate", function(e){
    var st = e.state || { v:"home" };
    navBack=true;
    if(navDepth>0) navDepth--;
    if(st.w) wordId=st.w;
    render(st.v);

    if(st.v==="add"){
      var qb=$("q-word"), out=$("q-result");
      if(st.look){
        var hit=dictGet(st.look);
        if(qb) qb.value=st.look;
        setKind(""); paintKind();
        if(hit){
          var cc=cardFromDict(hit, st.look);
          cc._form = hit.form || "";
          showLookup(cc, st.look, true);
        }
        else if(out){ out.innerHTML=""; qStat("Press Look it up to see "+st.look+" again"); }
      }else{
        lookWord="";
        if(out) out.innerHTML="";
        if(qb) qb.value="";
        qStat(""); paintKind();
      }
    }
    navBack=false;
  });

  if(sbOn()){ doSync(); if(!cfg.model) warmUp(); } else syncNote("off");
})();
