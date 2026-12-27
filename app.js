(function(){
const C=window.ELTAYP,$=s=>document.querySelector(s);
let products=[],cur="ج.م",cart={};
const KEY="eltayp_cart";
const OFFER={tiers:[[3,150],[2,50]],freeShip:1500};
try{cart=JSON.parse(localStorage.getItem(KEY)||"{}")}catch(e){}
const ev=(n,p)=>{try{window.fbq&&fbq("track",n,p)}catch(e){}};
const trackAdd=id=>{const p=products.find(x=>x.id===id);if(p)ev("AddToCart",{content_ids:[String(id)],content_type:"product",value:p.price,currency:"EGP"})};
const seen={};
function observeViews(){if(!("IntersectionObserver" in window))return;const io=new IntersectionObserver(es=>es.forEach(en=>{if(!en.isIntersecting)return;const b=en.target.querySelector("[data-id]");const id=b&&b.dataset.id;if(!id||seen[id])return;seen[id]=1;const p=products.find(x=>x.id===id);if(p)ev("ViewContent",{content_name:p.name,content_ids:[String(id)],content_type:"product",value:p.price,currency:"EGP"});io.unobserve(en.target)}),{threshold:.6});document.querySelectorAll("#products .card").forEach(c=>io.observe(c))}
const esc=t=>{const d=document.createElement("div");d.textContent=t;return d.innerHTML};
function renderSocial(){
  const n={instagram:"انستجرام",facebook:"فيسبوك",tiktok:"تيك توك"};
  $("#social").innerHTML=Object.keys(n).filter(k=>C.social[k]).map(k=>`<a href="${esc(C.social[k])}" target="_blank" rel="noopener">${n[k]}</a>`).join("");
}
function renderProducts(){
  const avail=products.filter(p=>(p.stock||0)>0);
  const rest=products.filter(p=>(p.stock||0)<=0);
  const live=avail.length>0&&C.ordersOpen;
  const cat=!live&&products.length>0&&C.catalogMode;
  document.body.classList.toggle("pre",!live&&!cat);
  document.body.classList.toggle("cat",!!(cat||live));
  $("#catalog").hidden=!(live||cat);$("#steps").hidden=!live;$("#openCart").hidden=!live;
  if(!(live||cat)){$("#products").innerHTML="";return}
  const H=t=>`<div class="grp" style="grid-column:1/-1;font-weight:600;color:var(--g);margin:8px 0 -2px">${t}</div>`;
  const card=p=>{
    const st=Math.max(0,Number(p.stock)||0),inCart=cart[p.id]||0;
    const act=(live&&st>0)?`<button type="button" class="add" data-id="${esc(p.id)}"${inCart>=st?" disabled":""}>${inCart>=st?"وصلت للكمية المتاحة":"أضف للسلة"}</button>`:`<a class="ask" href="/contact.html">${st>0?"متوفر · اسأل عنه":"تحت الطلب · اسأل عن التوفر"}</a>`;
    return `<div class="card">${p.image?`<img src="${esc(p.image)}" alt="${esc(p.name)}">`:""}<span class="tag">مستوحى</span><h4>${esc(p.name)}</h4>${p.name_en?`<div class="en">${esc(p.name_en)}</div>`:""}${p.copy?`<p class="cp"><b>نفحات العطر المرجعي:</b> ${esc(p.copy)}</p>`:""}${p.note?`<p class="nt">${esc(p.note)}</p>`:""}<div class="sz">${esc(p.size||"")}${st>0?` · متاح ${st} قطعة`:""}</div>${p.price?`<div class="price">${p.price} ${cur} <small>سعر مبدئي</small></div>`:""}${act}</div>`;
  };
  $("#products").innerHTML=(avail.length?H("متوفر دلوقتي")+avail.map(card).join(""):"")+(rest.length?H("تحت الطلب · بنأكد التوفر قبل التنفيذ")+rest.map(card).join(""):"");
  document.querySelectorAll("#products .add").forEach(b=>b.onclick=()=>{if(addOne(b.dataset.id)){trackAdd(b.dataset.id);renderCart();openDrawer()}else renderCart()});
}
const lines=()=>Object.keys(cart).map(id=>{const p=products.find(x=>x.id===id);return p?{id,name:p.name,price:p.price,qty:cart[id]}:null}).filter(Boolean);
const sub=()=>lines().reduce((s,l)=>s+l.price*l.qty,0);
const govFee=()=>{const g=($("#gov")||{}).value;const m=C.shipping||{};return g&&g in m?m[g]:undefined};
const qty=()=>lines().reduce((s,l)=>s+l.qty,0);
const scents=()=>lines().length;
const capOf=id=>{const p=products.find(x=>x.id===id);return p?Math.max(0,Number(p.stock)||0):0};
const addOne=id=>{const c=capOf(id);if(!c||(cart[id]||0)>=c)return false;cart[id]=(cart[id]||0)+1;return true};
const clampCart=()=>{Object.keys(cart).forEach(id=>{const c=capOf(id);if(c<=0)delete cart[id];else if(cart[id]>c)cart[id]=c})};
const disc=()=>{const n=scents();const t=OFFER.tiers.find(x=>n>=x[0]);return t?t[1]:0};
const net=()=>sub()-disc();
const ship=()=>{const f=govFee();if(typeof f!=="number")return 0;return net()>=OFFER.freeShip?0:f};
const total=()=>net()+ship();
function renderShip(){
  const f=govFee(),g=$("#gov").value,r=$("#shipRow");
  r.textContent=!g?"اختار المحافظة عشان يظهر سعر الشحن.":typeof f==="number"?(ship()===0&&f>0?"الشحن مجاني على طلبك":"الشحن التقديري لـ"+g+": "+f+" "+cur):"سعر الشحن لـ"+g+" هنأكده معاك.";
  $("#sub2").textContent=net();$("#total2").textContent=typeof f==="number"?total():"بعد تحديد الشحن";$("#total2").nextElementSibling.hidden=typeof f!=="number";
}
function renderCart(){
  clampCart();
  localStorage.setItem(KEY,JSON.stringify(cart));
  const L=lines();
  $("#count").textContent=L.reduce((s,l)=>s+l.qty,0);
  $("#cartEmpty").hidden=L.length>0;$("#toCheckout").disabled=!L.length||!C.ordersOpen;
  $("#cart").innerHTML=L.map(l=>`<li><span>${esc(l.name)}<br><small>${l.price} ${cur} · سعر مبدئي · متاح ${capOf(l.id)}</small></span><span><button type="button" data-d="${esc(l.id)}">−</button> ${l.qty} <button type="button" data-u="${esc(l.id)}"${l.qty>=capOf(l.id)?" disabled":""}>+</button></span></li>`).join("");
  $("#total").textContent=net();const on=$("#offerNote");if(on){const n=scents(),d=disc();on.textContent=!n?"":d?"تم خصم "+d+" "+cur+" من العرض":n===1?"ضيف عطر مختلف تاني وخد خصم ٥٠ ج.م":"ضيف عطر تالت مختلف وخد خصم ١٥٠ ج.م"}if($("#gov"))renderShip();
  document.querySelectorAll(".cur").forEach(e=>e.textContent=cur);
  document.querySelectorAll("[data-d]").forEach(b=>b.onclick=()=>{const i=b.dataset.d;if(--cart[i]<=0)delete cart[i];renderCart()});
  document.querySelectorAll("[data-u]").forEach(b=>b.onclick=()=>{addOne(b.dataset.u);renderCart()});
  document.querySelectorAll("#products .add").forEach(b=>{const c=capOf(b.dataset.id),q=cart[b.dataset.id]||0;b.disabled=c>0&&q>=c;b.textContent=c>0&&q>=c?"وصلت للكمية المتاحة":"أضف للسلة"});
}
const msg=(t,c)=>{const m=$("#msg");m.textContent=t;m.className=c||""};
function applySettings(s){
  const t=(sel,v)=>{if(typeof v==="string"&&v!==""){const e=document.querySelector(sel);if(e)e.textContent=v}};
  t(".reqbar",s.banner_req);t(".prebar",s.banner_pre);
  t(".storehero h1",s.hero_store_title);t(".storehero p",s.hero_store_sub);
  t(".cathero h1",s.hero_cat_title);t(".cathero p",s.hero_cat_sub);
  t(".prehero h1",s.hero_pre_title);t(".prehero p",s.hero_pre_sub);
  t(".fcols > div:first-child p",(s.footer_about||"").replace("وليست النسخ الأصلية","ومش تابعة لأي براند مرجعي"));
  if(s.orders_open==="false")C.ordersOpen=false;
  ["instagram","facebook","tiktok"].forEach(k=>{const v=s["social_"+k];if(typeof v==="string")C.social[k]=v});
  renderSocial();
}
function show(step){["step1","form","done"].forEach(i=>$("#"+i).hidden=i!==step);$("#dtitle").textContent=step==="form"?"بياناتك":step==="done"?"تم":"السلة";msg("")}
function openDrawer(){$("#drawer").classList.add("open");$("#shade").hidden=false;$("#drawer").setAttribute("aria-hidden","false");if(!$("#done").hidden)show("step1")}
function closeDrawer(){$("#drawer").classList.remove("open");$("#shade").hidden=true;$("#drawer").setAttribute("aria-hidden","true")}
async function submit(e){
  e.preventDefault();const d=Object.fromEntries(new FormData(e.target));
  if(d.website)return;
  const phone=(d.phone||"").replace(/[\s-]/g,"").replace(/[٠-٩]/g,x=>"٠١٢٣٤٥٦٧٨٩".indexOf(x));
  if(!d.name.trim()||!d.city.trim())return msg("كمّل الاسم والمحافظة.","err");
  if(!(d.city in (C.shipping||{})))return msg("اختار المحافظة من القايمة.","err");
  if(typeof govFee()!=="number")return msg("سعر الشحن للمحافظة دي لسه مش محدد.","err");
  if(!/^(\+?20|0)?1[0125]\d{8}$/.test(phone))return msg("رقم التليفون مش مظبوط.","err");
  clampCart();const L=lines();if(!L.length)return msg("السلة فاضية.","err");
  if(!C.supabaseUrl||!C.supabaseAnonKey)return msg("الطلب مش متفعّل لسه.","err");
  const b=$("#send");b.disabled=true;msg("بنبعت الطلب...");
  try{
    const r=await fetch(C.supabaseUrl+"/rest/v1/rpc/submit_web_order",{method:"POST",headers:{apikey:C.supabaseAnonKey,Authorization:"Bearer "+C.supabaseAnonKey,"Content-Type":"application/json"},body:JSON.stringify({customer_name:d.name.trim(),phone,city:d.city.trim(),address:d.address.trim()||"يتأكد مع العميل",notes:"[طلب مبدئي] "+(disc()?"[خصم العرض: "+disc()+"] ":"")+d.notes.trim(),items:L,shipping:ship(),total:total()})});
    if(!r.ok)throw new Error(r.status);
    const o=await r.json(),T=o.total,SH=o.shipping;cart={};renderCart();e.target.reset();{let rc=$("#receipt");if(!rc){rc=document.createElement("div");rc.id="receipt";rc.style.cssText="margin:12px 0;padding:12px;border:1px solid #ddd;border-radius:8px;text-align:right";const dn=$("#done");dn.insertBefore(rc,dn.querySelector("p"))}rc.innerHTML="<strong>رقم طلبك: #"+esc(String(o.id))+"</strong><ul>"+L.map(i=>"<li>"+esc(i.name)+" × "+i.qty+"</li>").join("")+"</ul><div>الشحن: "+SH+" "+cur+"</div><div><strong>الإجمالي: "+T+" "+cur+"</strong></div>"}show("done");ev("Lead",{value:T,currency:"EGP"});
  }catch(x){msg("حصلت مشكلة وطلبك ماوصلش. جرّب تاني بعد شوية.","err")}
  b.disabled=false;
}
async function init(){
  renderSocial();
  $("#gov").innerHTML+=Object.keys(C.shipping||{}).map(g=>`<option>${esc(g)}</option>`).join("");$("#gov").onchange=renderShip;
  try{
    let loaded=false;
    if(C.supabaseUrl&&C.supabaseAnonKey){
      try{
        const r=await fetch(C.supabaseUrl+"/rest/v1/web_products?select=id,name,name_en,size,price,copy,category,note,image_url,sort,stock_qty&in_stock=eq.true&order=sort.asc,id.asc",{headers:{apikey:C.supabaseAnonKey,Authorization:"Bearer "+C.supabaseAnonKey},cache:"no-store"});
        if(r.ok){const rows=await r.json();products=rows.map(p=>({id:p.id,name:p.name,name_en:p.name_en||"",size:p.size||"",price:p.price,copy:p.copy||"",category:p.category||"",note:p.note||"",image:p.image_url||"",stock:Math.max(0,Number(p.stock_qty)||0)}));loaded=true}
      }catch(e2){}
    }
    if(!loaded){const j=await (await fetch("products.json",{cache:"no-cache"})).json();products=j.products||[];cur=j.currency||cur}
  }catch(e){}
  try{
    if(C.supabaseUrl&&C.supabaseAnonKey){
      const r=await fetch(C.supabaseUrl+"/rest/v1/web_settings?select=key,value",{headers:{apikey:C.supabaseAnonKey,Authorization:"Bearer "+C.supabaseAnonKey},cache:"no-store"});
      if(r.ok){const s={};(await r.json()).forEach(x=>s[x.key]=x.value);applySettings(s)}
    }
  }catch(e){}
  cart=Object.fromEntries(Object.entries(cart).filter(([id])=>products.some(p=>p.id===id)));
  clampCart();
  renderProducts();renderCart();observeViews();
  $("#openCart").onclick=openDrawer;$("#closeCart").onclick=$("#shade").onclick=$("#closeDone").onclick=closeDrawer;
  $("#toCheckout").onclick=()=>{show("form");ev("InitiateCheckout",{value:total(),currency:"EGP",num_items:qty()})};$("#back").onclick=()=>show("step1");
  $("#form").addEventListener("submit",submit);
}
init();
})();
