import {ThemeToggle} from "./workspace/Theme";
import {useState} from "react";
import Icon from "./workspace/Icon";
import {Link} from "react-router";
import {API_BASE_URL} from "./api/apiBaseUrl";
import "./styles/evansPublic.css";
import "./styles/evansCorporate.css";
import photos from "./data/catalogueReferencePhotos.json";

const hero={src:"/images/business/evans-excavator.webp",alt:"A tracked excavator at a construction site",source:"https://commons.wikimedia.org/wiki/File:Cat_Excavator.jpg",credit:"Bill Jacobus",license:"CC BY 2.0",licenseUrl:"https://creativecommons.org/licenses/by/2.0/",changes:"Resized and converted to WebP"};
const tyre={src:"/images/catalogue/evans-tyres.webp",alt:"Close view of an all-terrain tyre",source:"https://commons.wikimedia.org/wiki/File:Big_O_Tires_Bigfoot_AT.jpg",credit:"Alan Levine",license:"CC BY 2.0",licenseUrl:"https://creativecommons.org/licenses/by/2.0/",changes:"Resized and converted to WebP"};
const steel={src:"/images/catalogue/evans-rebar.webp",alt:"Bundles of reinforcing steel rods",source:"https://commons.wikimedia.org/wiki/File:Rebarbundles.jpg",credit:"Useradd",license:"CC BY-SA 3.0",licenseUrl:"https://creativecommons.org/licenses/by-sa/3.0/",changes:"Resized and converted to WebP; image remains CC BY-SA 3.0"};
const range=[
 {key:"parts",title:"Spare parts",detail:"Replacement components for everyday repairs and machine maintenance.",photo:photos["201"],items:["Engine components","Filters and seals","Hoses and fittings"],tip:"Bring the machine model or existing part number so the branch can help identify a suitable replacement."},
 {key:"tyres",title:"Tyres & wheels",detail:"Tyres for vehicles and equipment working in demanding conditions.",photo:tyre,items:["Vehicle tyres","Heavy-duty equipment tyres","Wheel and tyre specifications"],tip:"Check your tyre size, load rating and intended application before choosing a replacement."},
 {key:"steel",title:"Iron rods",detail:"Reinforcement steel and essentials for construction projects.",photo:steel,items:["Reinforcement rods","Construction steel supplies","Project quantity enquiries"],tip:"Bring your required rod diameter, length and quantity to confirm availability."},
 {key:"excavators",title:"Excavator essentials",detail:"Ground-engaging tools, hydraulic accessories and maintenance supplies.",photo:photos["656"],items:["Buckets and ground-engaging components","Hydraulic hoses and accessories","Lubrication and workshop essentials"],tip:"Have the excavator make, model and attachment measurements ready when asking for a suitable part."}
];
const branches=["Takyikrom","Besease"];
export function Arrow({direction="right",className=""}){return <svg className={"ev-icon "+className} width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{direction==="up"?<path d="M6 18 18 6M8 6h10v10"/>:direction==="down"?<path d="M12 4v16m-6-6 6 6 6-6"/>:direction==="left"?<path d="M20 12H4m6-6-6 6 6 6"/>:<path d="M4 12h16m-6-6 6 6-6 6"/>}</svg>}
export function Pin(){return <svg className="ev-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>}
export function Lock(){return <svg className="ev-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3"/></svg>}
export function Brand(){return <Link to="/" className="ev-brand" aria-label="Evans Cobbina Trading Enterprise home"><img src="/images/business/evans-trading-logo.webp" alt="" width="150" height="101"/><span className="ev-brand-type"><strong>Evans Cobbina</strong><small>Trading Enterprise</small></span></Link>}
function Credit({photo}){return <li><a href={photo.source} target="_blank" rel="noreferrer">{photo.alt}</a> — {photo.credit}, <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a>. {photo.changes}.</li>}
const MAIN_ORIGIN="https://evanscobbinatradingenterprise.com";
const CATALOGUE_ORIGIN="https://spareparts.evanscobbinatradingenterprise.com";
const isCatalogueHost=()=>typeof window!=="undefined"&&window.location.hostname==="spareparts.evanscobbinatradingenterprise.com";
const isCompanyHost=()=>typeof window!=="undefined"&&["evanscobbinatradingenterprise.com","www.evanscobbinatradingenterprise.com","evans-frontend-production.up.railway.app"].includes(window.location.hostname);
export function PublicLink({to,children,...props}){
 return isCompanyHost()&&to.startsWith("/shop")?<a href={CATALOGUE_ORIGIN+to} {...props}>{children}</a>:isCatalogueHost()&&!to.startsWith("/shop")?<a href={MAIN_ORIGIN+to} {...props}>{children}</a>:to.includes("#")?<a href={to} {...props}>{children}</a>:<Link to={to} {...props}>{children}</Link>;
}
export function PublicHeader({shop=false}){
 const [menu,setMenu]=useState(false);
 return <><a href="#ev-main" className="ev-skip">Skip to content</a><div className="ep-topline"><div className="ep-wrap"><span><Pin/> Takyikrom & Besease, Ghana</span><span>Industrial supplies · Trading · Spare parts</span></div></div><header className="ep-header"><div className="ep-wrap ep-header-row"><PublicLink to="/" className="ep-brand"><img src="/images/business/evans-trading-icon.png" width="52" height="52" alt=""/><span><strong>Evans Cobbina</strong><small>Trading Enterprise</small></span></PublicLink><button type="button" className="ep-menu" onClick={()=>setMenu(v=>!v)} aria-expanded={menu} aria-label={menu?"Close menu":"Open menu"}>☰</button><nav className={menu?"ep-nav open":"ep-nav"} aria-label="Main navigation"><PublicLink to="/" onClick={()=>setMenu(false)}>Home</PublicLink><PublicLink to="/shop" className={shop?"active":""} onClick={()=>setMenu(false)}>Product catalogue</PublicLink><PublicLink to="/#supplies" onClick={()=>setMenu(false)}>Our supplies</PublicLink><PublicLink to="/#branches" onClick={()=>setMenu(false)}>Branches</PublicLink></nav><div className="ep-header-actions"><ThemeToggle/><PublicLink className="ep-staff" to="/login"><Lock/><span>Staff portal</span><Arrow direction="up"/></PublicLink></div></div></header></>;
}
export function PublicFooter({corporate=false}){
 return <footer className="ep-footer"><div className="ep-wrap ep-footer-grid"><div><PublicLink to="/" className="ep-brand"><img src="/images/business/evans-trading-icon.png" alt="" width="52" height="52"/><span><strong>Evans Cobbina</strong><small>Trading Enterprise</small></span></PublicLink><p>Supporting workshops, construction projects and the people keeping Ghana moving.</p></div><div><h3>Explore</h3><PublicLink to="/shop">Product catalogue</PublicLink><PublicLink to="/#supplies">Supply range</PublicLink><PublicLink to="/#branches">Visit a branch</PublicLink></div><div><h3>Business services</h3><PublicLink to="/verify">Verify a document</PublicLink><PublicLink to="/login">Secure staff portal</PublicLink></div><div><h3>Our branches</h3>{branches.map(b=><a key={b} href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(b+", Ghana")} target="_blank" rel="noreferrer"><Pin/> {b}</a>)}</div></div><div className="ep-wrap ep-footer-bottom"><span>© {new Date().getFullYear()} Evans Cobbina Trading Enterprise</span><details className="ep-credits"><summary>Image credits</summary><p>Supply photographs are illustrative. {corporate?"The homepage hero is a conceptual industrial image, not a photograph of an Evans branch. ":""}Catalogue photographs are uploaded by authorised staff.</p><ul>{[hero,tyre,steel,photos["201"],photos["656"],photos["97"]].map(p=><Credit key={p.source} photo={p}/>)}</ul></details></div></footer>;
}
export const priceText=price=>new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS",minimumFractionDigits:2}).format(price);
export const publicImage=path=>API_BASE_URL+path.replace(/^\/api/,"");
export function CatalogueCard({item,onOpen}){
 return <article className="ep-catalogue-card"><button type="button" className="ep-card-photo" onClick={()=>onOpen(item)}><img src={publicImage(item.image)} alt={item.name} loading="lazy" decoding="async"/><span className="ep-card-branch"><Pin/> {item.branch}</span></button><div className="ep-card-body"><small>{item.category}</small><button type="button" className="ep-card-title" onClick={()=>onOpen(item)}>{item.name}</button>{item.size&&<p>{item.size}</p>}<div className="ep-card-stock"><span className={item.available?"available":"enquire"}/>{item.available?"Available at branch":"Enquire about availability"}</div><div className="ep-card-bottom"><div>{item.price!==undefined?<><strong>{priceText(item.price)}</strong><small>per {item.unit||"piece"}</small></>:<strong className="ep-enquire-price">Price on enquiry</strong>}</div><button aria-label={"View "+item.name} onClick={()=>onOpen(item)}><Arrow/></button></div></div></article>;
}
function CorporateHeader(){
 const [menu,setMenu]=useState(false);
 return <><a href="#ev-main" className="ev-skip">Skip to content</a><div className="ec-utility"><div className="ec-shell"><span><Pin/> Serving Takyikrom & Besease, Ghana</span><PublicLink to="/verify"><Icon name="shield" size={15}/> Verify a document <Arrow direction="up"/></PublicLink></div></div><header className="ec-header"><div className="ec-shell ec-nav-row"><PublicLink to="/" className="ec-brand" aria-label="Evans Cobbina Trading Enterprise home"><img src="/images/business/evans-trading-icon.png" alt="" width="58" height="58"/><span><strong>Evans Cobbina</strong><small>Trading Enterprise</small></span></PublicLink><nav aria-label="Company navigation" id="ec-nav" className={menu?"ec-nav is-open":"ec-nav"}><a href="#ev-main" onClick={()=>setMenu(false)}>Home</a><a href="#supplies" onClick={()=>setMenu(false)}>What we supply</a><a href="#about" onClick={()=>setMenu(false)}>About us</a><a href="#branches" onClick={()=>setMenu(false)}>Our branches</a><PublicLink to="/shop" className="ec-mobile-catalogue" onClick={()=>setMenu(false)}>Spare parts catalogue <Arrow direction="up"/></PublicLink></nav><div className="ec-nav-actions"><PublicLink to="/shop" className="ec-nav-catalogue">Spare parts <Arrow direction="up"/></PublicLink><ThemeToggle/><PublicLink to="/login" className="ec-staff" title="Staff portal" aria-label="Staff portal"><Lock/><span>Staff portal</span></PublicLink></div><button type="button" className="ec-menu" aria-label={menu?"Close navigation":"Open navigation"} aria-controls="ec-nav" aria-expanded={menu} onClick={()=>setMenu(v=>!v)}><Icon name={menu?"close":"menu"} size={24}/></button></div></header></>;
}
const categoryTerms={parts:"",tyres:"tyre",steel:"rod",excavators:"excavator"};
const shopPath=(key)=>"/shop"+(categoryTerms[key]?"?q="+encodeURIComponent(categoryTerms[key]):"");
const branchPath=(branch)=>"/shop?branch="+branch.toUpperCase();
const FAQs=[
 ["What products can I find at Evans?","We supply spare parts, tyres, iron rods and excavator essentials. The online catalogue shows individual products published by our branches."],
 ["Can I check products and prices online?","Visit the spare parts catalogue to see published products, their photographs, specifications and branch. If the branch has enabled selling prices, those prices will be listed; otherwise, enquire at the branch."],
 ["How do I know which branch has an item?","Select Takyikrom or Besease in the catalogue. Listings are assigned to their own branch, so check the product and confirm availability before travelling."],
 ["What should I bring when choosing a replacement part?","Bring the original part number, machine make and model, dimensions, or a clear photograph of the component. For tyres, check the size and application. For iron rods, know the diameter, length and quantity."]
];
export default function EvansHome(){
 return <div className="ev-home ep-public ec-home"><CorporateHeader/><main id="ev-main">
  <section className="ec-hero">
   <div className="ec-shell ec-hero-frame">
    <div className="ec-hero-copy">
     <p className="ec-overline"><span/> Industrial & construction supplies</p>
     <h1>Built for the work.<br/><em>Ready for more.</em></h1>
     <p className="ec-hero-lead">From essential machine parts to heavy-duty tyres and construction supplies, Evans Cobbina Trading Enterprise is here for the work that moves Ghana forward.</p>
     <div className="ec-hero-actions"><PublicLink to="/shop" className="ec-button ec-button-gold">Explore spare parts <Arrow direction="up"/></PublicLink><a href="#supplies" className="ec-button ec-button-outline">Discover our range <Arrow direction="down"/></a></div>
     <div className="ec-hero-locations"><Pin/><span>Find us in <strong>Takyikrom</strong> and <strong>Besease</strong></span></div>
    </div>
    <div className="ec-hero-image">
     <img src="/images/business/evans-industrial-hero.webp" alt="Illustrative industrial workshop scene with heavy-duty components and equipment" fetchPriority="high" decoding="async" width="1600" height="900" />
     <div className="ec-image-caption"><span>Industrial supplies</span><strong>Made for real work.</strong></div>
    </div>
   </div>
   <div className="ec-shell ec-hero-foundation">
    <a href="#supplies"><span className="ec-foundation-icon"><Icon name="box" size={26}/></span><div><strong>A diverse supply range</strong><small>Components, tyres, steel and more</small></div><Arrow direction="down"/></a>
    <PublicLink to="/shop"><span className="ec-foundation-icon"><Icon name="grid" size={26}/></span><div><strong>Browse online</strong><small>Explore products by branch</small></div><Arrow direction="up"/></PublicLink>
    <a href="#branches"><span className="ec-foundation-icon"><Pin/></span><div><strong>Two trading locations</strong><small>Takyikrom & Besease</small></div><Arrow direction="down"/></a>
   </div>
  </section>
  <section className="ec-shell ec-section ec-range" id="supplies">
   <div className="ec-section-title"><div><p className="ec-overline"><span/> Our supply range</p><h2>Everything starts<br className="ec-desktop-only"/> with the <em>right supplies.</em></h2></div><p>Explore four key areas of our business. Whether you're repairing equipment, maintaining a workshop or preparing for construction, we have a range for the job.</p></div>
   <div className="ec-range-grid">{range.map(item=><PublicLink to={shopPath(item.key)} className={"ec-range-card ec-range-"+item.key} key={item.key}>
    <div className="ec-range-visual"><img src={item.photo.src||item.photo.localSrc} alt={item.photo.alt} loading="lazy" decoding="async"/></div>
    <div className="ec-range-content"><div><h3>{item.title}</h3><p>{item.detail}</p><ul>{item.items.slice(0,2).map(x=><li key={x}>{x}</li>)}</ul></div><span className="ec-range-link">Explore range <span><Arrow direction="up"/></span></span></div>
   </PublicLink>)}</div>
  </section>
  <section className="ec-company" id="about"><div className="ec-shell ec-company-inner">
   <div className="ec-company-photo"><img src={hero.src} alt={hero.alt} loading="lazy" decoding="async"/><div className="ec-company-detail"><img src={photos["97"].localSrc} alt={photos["97"].alt} loading="lazy" decoding="async"/></div><div className="ec-company-tag"><Icon name="truck" size={26}/><span>Workshop.<br/>Worksite.<br/>Everyday needs.</span></div></div>
   <div className="ec-company-copy"><p className="ec-overline"><span/> About Evans</p><h2>Supporting the people who keep things <em>moving.</em></h2><p>Evans Cobbina Trading Enterprise brings industrial, automotive and construction supplies closer to the communities we serve. Our focus is practical: helping customers identify the supplies they need for their machines, vehicles and projects.</p><div className="ec-company-list">
    <article><span><Icon name="settings" size={24}/></span><div><strong>Repairs & maintenance</strong><p>Replacement components, filters, fittings and other workshop essentials.</p></div></article>
    <article><span><Icon name="truck" size={24}/></span><div><strong>Vehicles & heavy equipment</strong><p>Tyres, excavator accessories and components for demanding applications.</p></div></article>
    <article><span><Icon name="box" size={24}/></span><div><strong>Construction supply</strong><p>Reinforcement rods and steel supplies for your project requirements.</p></div></article>
   </div><PublicLink to="/#branches" className="ec-text-link">Get to know our branches <Arrow/></PublicLink></div>
  </div></section>
  <section className="ec-shell ec-section ec-digital-section">
   <div className="ec-digital"><div className="ec-digital-copy"><p className="ec-overline"><span/> Evans spare parts</p><h2>Your branch.<br/>Your next part.<br/><em>One online catalogue.</em></h2><p>Discover published products, real product photographs and branch-specific listings from our dedicated spare-parts website.</p><PublicLink className="ec-button ec-button-gold" to="/shop">Visit spare parts website <Arrow direction="up"/></PublicLink></div><div className="ec-digital-visual">
    <div className="ec-digital-card ec-digital-card-primary"><img src={photos["201"].localSrc} alt={photos["201"].alt} loading="lazy" decoding="async"/><strong>Machine components</strong></div>
    <div className="ec-digital-card ec-digital-card-secondary"><img src={tyre.src} alt={tyre.alt} loading="lazy" decoding="async"/><strong>Tyres & wheels</strong></div>
    <div className="ec-digital-card ec-digital-card-third"><img src={photos["656"].localSrc} alt={photos["656"].alt} loading="lazy" decoding="async"/><strong>Equipment essentials</strong></div>
    <div className="ec-digital-label"><Icon name="grid" size={21}/><span>Product photos · Branch listings</span></div>
   </div></div>
  </section>
  <section className="ec-locations" id="branches"><div className="ec-shell ec-section">
   <div className="ec-section-title"><div><p className="ec-overline"><span/> Visit Evans</p><h2>Two branches.<br/>One <em>commitment.</em></h2></div><p>Find your nearest Evans branch, browse its published products and confirm the supplies you need before visiting.</p></div>
   <div className="ec-branch-grid">{branches.map((name,i)=><article className={"ec-branch ec-branch-"+i} key={name}><div className="ec-branch-banner"><div className="ec-branch-icon"><Pin/></div><span>EVANS COBBINA</span></div><div className="ec-branch-content"><div><p>Trading branch · Ghana</p><h3>{name}</h3><p>Spare parts, tyres, iron rods & excavator essentials.</p></div><div className="ec-branch-cta"><PublicLink to={branchPath(name)} className="ec-button">Browse {name} products <Arrow/></PublicLink><a href={"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(name+", Ghana")} target="_blank" rel="noreferrer" className="ec-map-link"><Pin/> View area on map <Arrow direction="up"/></a></div></div></article>)}</div>
  </div></section>
  <section className="ec-shell ec-section ec-help"><div className="ec-help-intro"><p className="ec-overline"><span/> Before you visit</p><h2>Here to help you get it <em>right.</em></h2><p>Answers to common questions about our products, branches and online catalogue.</p><PublicLink to="/shop" className="ec-text-link">Explore the spare parts catalogue <Arrow direction="up"/></PublicLink></div><div className="ec-faq">{FAQs.map(([q,a])=><details key={q}><summary>{q}<span aria-hidden="true">+</span></summary><p>{a}</p></details>)}</div></section>
  <section className="ec-end"><div className="ec-shell ec-end-inner"><div><h2>Ready for your next job?</h2><p>Discover our supply range and find your nearest Evans branch.</p></div><PublicLink to="/shop" className="ec-button ec-button-gold">Explore spare parts <Arrow direction="up"/></PublicLink></div></section>
 </main><PublicFooter corporate/></div>;
}
