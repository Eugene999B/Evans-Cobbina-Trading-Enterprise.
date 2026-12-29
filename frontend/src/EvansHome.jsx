import { Link } from "react-router";
import photos from "./data/catalogueReferencePhotos.json";
import equipment from "./data/businessReferencePhotos.json";
const range = [
  {title:"Replacement parts",detail:"Filters, seals, hoses and machine components.",photo:photos["35"]},
  {title:"Tyres & wheels",detail:"Tyres for road-going vehicles and heavy-duty equipment."},
  {title:"Iron rods",detail:"Steel reinforcement and construction supply essentials."},
  {title:"Excavator essentials",detail:"Lubrication, maintenance tools and hydraulic accessories.",photo:photos["97"]},
];
export function Brand(){return <Link to="/" className="ev-brand" aria-label="Evans Cobbina Trading Enterprise home"><img src="/evans-brand.svg" alt="Evans Cobbina Trading Enterprise" width="240" height="56"/></Link>}
export default function EvansHome(){
 return <div className="ev-home">
 <header className="ev-header"><Brand/><nav aria-label="Main navigation"><a href="#supplies">Our supplies</a><a href="#branches">Branches</a><Link to="/login" className="ev-dark-btn">Staff access <span aria-hidden="true">↗</span></Link></nav></header>
 <main>
 <section className="ev-hero"><div className="ev-hero-copy"><p className="ev-kicker"><span/> Industrial & construction supplies</p><h1>Keep your<br/>work<br/><em>moving.</em></h1><p className="ev-lead">Dependable equipment essentials for the people who build, repair and keep Ghana working.</p><a href="#supplies" className="ev-amber-btn">Explore our range <span aria-hidden="true">↓</span></a><div className="ev-hero-locations">TAKYIKROM <span/> BESEASE</div></div><div className="ev-hero-visual"><img src="/images/business/longReach.webp" alt="Heavy-duty excavator with extended reach"/><div className="ev-image-caption">Equipment supplies for demanding work.</div></div></section>
 <section className="ev-range" id="supplies"><div className="ev-section-heading"><h2>Built around<br/>your work.</h2><p>Find the essentials for equipment maintenance, construction and everyday workshop operations.</p></div><div className="ev-product-grid">{range.map((item,i)=><article className="ev-product" key={item.title}><div className={"ev-product-visual ev-product-visual-"+i}>{item.photo?<img src={item.photo.localSrc} alt={item.photo.alt} loading="lazy"/>:<div aria-hidden="true" className={i===1?"ev-tread":"ev-steel"} />}</div><div className="ev-product-text"><h3>{item.title}</h3><p>{item.detail}</p></div></article>)}</div><p className="ev-note">Confirm specifications and availability at your nearest branch before purchasing.</p></section>
 <section className="ev-branches" id="branches"><div><p className="ev-kicker"><span/> Our locations</p><h2>Two branches.<br/>One commitment.</h2><p>Visit your nearest Evans Cobbina trading branch for assistance with product selection and availability.</p></div><div className="ev-branch-list">{["Takyikrom","Besease"].map(name=><article key={name}><span className="ev-pin" aria-hidden="true">⌖</span><div><h3>{name}</h3><p>Trading & supplies</p></div></article>)}</div></section>
 </main><footer className="ev-footer"><Brand/><span>© {new Date().getFullYear()} Evans Cobbina Trading Enterprise.</span><Link to="/login">Employee sign-in ↗</Link></footer>
 <div className="ev-credits"><details><summary>Image credits</summary>{[photos["35"],photos["97"]].map(p=><p key={p.source}><a href={p.source} target="_blank" rel="noreferrer">{p.name}</a> — {p.credit}, <a href={p.licenseUrl}>{p.license}</a>. {p.changes}.</p>)}<p><a href={equipment.longReach.source}>Excavator photograph</a> — {equipment.longReach.credit}, <a href={equipment.longReach.licenseUrl}>{equipment.longReach.license}</a>. {equipment.longReach.changes}.</p></details></div></div>
}
