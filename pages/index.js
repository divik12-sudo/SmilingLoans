import { useState, useEffect, useRef, useCallback } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';

// ─── EMI math ────────────────────────────────────────────────
function emiCalc(P, rate, months) {
  if (!P || !rate || !months) return 0;
  const r = rate / 12 / 100;
  return (P * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
}
function fmtINR(n) {
  if (!n) return '₹0';
  if (n >= 10000000) return '₹' + (n / 10000000).toFixed(1) + ' Cr';
  if (n >= 100000)   return '₹' + (n / 100000).toFixed(n % 100000 === 0 ? 0 : 1) + ' Lakh';
  return '₹' + Math.round(n).toLocaleString('en-IN');
}

// ─── Products list ───────────────────────────────────────────
const PRODUCTS = [
  { key:'home-loan',        icon:'🏠', name:'Home Loan',             desc:'Buy your dream home with the best rate from 70+ lenders.',       rate:'From 7.65%' },
  { key:'lap',              icon:'🏗️', name:'Loan Against Property', desc:'Unlock your property value for business or personal needs.',      rate:'From 8.50%' },
  { key:'balance-transfer', icon:'🔄', name:'Balance Transfer',       desc:'Switch to a lower rate and save lakhs in interest.',              rate:'Save ₹8L+' },
  { key:'construction',     icon:'🏛️', name:'Construction Loan',      desc:'Build your home exactly as you envision, stage by stage.',        rate:'From 7.90%' },
  { key:'plot-loan',        icon:'📐', name:'Plot Loan',               desc:'Finance your land purchase across Delhi NCR.',                    rate:'From 8.00%' },
  { key:'nri-loan',         icon:'✈️', name:'NRI Home Loan',           desc:'100% online home loan for NRIs. No India visit needed.',          rate:'From 7.80%' },
  { key:'topup-loan',       icon:'⬆️', name:'Top Up Loan',             desc:'Extra funds on your existing home loan at the same low rate.',    rate:'From 8.10%' },
  { key:'repair-loan',      icon:'🔧', name:'Home Repair Loan',        desc:'Renovate, extend or repair your home with easy financing.',       rate:'From 8.50%' },
];

const LENDERS = ['SBI','HDFC Bank','ICICI Bank','Axis Bank','LIC HFL','Bajaj Finserv','Kotak','Bank of Baroda','PNB Housing','Canara Bank','Yes Bank','Tata Capital','Aditya Birla','SMFG Housing','Aavas Financiers','India Bulls','L&T Finance','Federal Bank','Union Bank','IOB','RBL Bank','Shriram Housing'];

// ─── Main Website Component ─────────────────────────────────
export default function Home() {
  const router = useRouter();
  const [page, setPage] = useState('home');
  const [cms, setCms] = useState({});
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [showPopup, setShowPopup] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [showThankYou, setShowThankYou] = useState(false);
  const [activeTool, setActiveTool] = useState('emi');
  const [openFaq, setOpenFaq] = useState(null);
  const [popupProducts, setPopupProducts] = useState([]);

  // Apply form state
  const [applyForm, setApplyForm] = useState({ name:'', phone:'', email:'', loanType:'home_loan', loanAmount:'', employmentType:'salaried', source:'contact_form', consent:false });
  const [applyLoading, setApplyLoading] = useState(false);
  const [applyError, setApplyError] = useState('');

  // Schedule form state
  const [schedForm, setSchedForm] = useState({ name:'', phone:'', loanType:'home_loan', preferredTime:'morning', message:'', consent:false });
  const [schedLoading, setSchedLoading] = useState(false);
  const [schedError, setSchedError] = useState('');

  // EMI tool state
  const [emi, setEmi] = useState({ amt:5000000, rate:8.5, ten:20 });
  // Eligibility tool state
  const [elig, setElig] = useState({ income:100000, existing:0, rate:8.5, ten:20 });
  // Down payment tool state
  const [dp, setDp] = useState({ prop:8000000, stamp:7 });
  // BT tool state
  const [bt, setBt] = useState({ amt:4000000, curr:9.2, newRate:7.65, ten:15 });
  // Mini EMI widget
  const [ew, setEw] = useState({ amt:5000000, rate:7.1, ten:20 });

  // Load CMS content
  useEffect(() => {
    fetch('/api/cms').then(r => r.json()).then(d => setCms(d || {})).catch(() => {});
  }, []);

  // Scroll detection
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Fade-up observer
  useEffect(() => {
    const obs = new IntersectionObserver(entries => {
      entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
    }, { threshold: 0.12 });
    document.querySelectorAll('.ws-fade-up').forEach(el => obs.observe(el));
    return () => obs.disconnect();
  }, [page]);

  // Scroll to contact
  const scrollContact = () => {
    document.getElementById('ws-contact')?.scrollIntoView({ behavior:'smooth' });
    setMobileOpen(false);
  };

  const navigate = useCallback((p) => {
    if (p === 'login') { router.push('/login'); return; }
    if (p === 'track') { router.push('/login'); return; }
    setPage(p);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior:'smooth' });
  }, [router]);

  const goTool = (tool) => { setActiveTool(tool); navigate('tools'); };

  // Submit Apply / Contact form
  const submitApply = async (src = 'contact_form', extraData = {}) => {
    const formData = { ...applyForm, ...extraData, source: src };
    if (!formData.name?.trim() || !formData.phone) { setApplyError('Name and phone are required.'); return; }
    if (!/^[6-9]\d{9}$/.test(formData.phone.replace(/\D/g,'').replace(/^91/,''))) { setApplyError('Enter a valid 10-digit mobile number.'); return; }
    if (!formData.consent) { setApplyError('Please accept the terms to continue.'); return; }
    setApplyLoading(true); setApplyError('');
    try {
      const r = await fetch('/api/cases/submit', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ ...formData, phone: formData.phone.replace(/\D/g,'').replace(/^91/,'') }) });
      const d = await r.json();
      if (!r.ok) { setApplyError(d.error || 'Something went wrong.'); return; }
      setShowPopup(false); setShowSchedule(false); setShowThankYou(true);
      setApplyForm({ name:'', phone:'', email:'', loanType:'home_loan', loanAmount:'', employmentType:'salaried', source:'contact_form', consent:false });
    } catch { setApplyError('Network error. Please call us directly.'); }
    finally { setApplyLoading(false); }
  };

  const submitSchedule = async () => {
    if (!schedForm.name?.trim() || !schedForm.phone) { setSchedError('Name and phone required.'); return; }
    if (!schedForm.consent) { setSchedError('Please accept the terms.'); return; }
    setSchedLoading(true); setSchedError('');
    try {
      const r = await fetch('/api/cases/submit', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ name:schedForm.name, phone:schedForm.phone.replace(/\D/g,'').replace(/^91/,''), loanType:schedForm.loanType, source:'schedule_call', consent:schedForm.consent, message:schedForm.message }) });
      const d = await r.json();
      if (!r.ok) { setSchedError(d.error || 'Something went wrong.'); return; }
      setShowSchedule(false); setShowThankYou(true);
      setSchedForm({ name:'', phone:'', loanType:'home_loan', preferredTime:'morning', message:'', consent:false });
    } catch { setSchedError('Network error. Please call us directly.'); }
    finally { setSchedLoading(false); }
  };

  // CMS helpers
  const c = (section, key, fallback='') => cms[section]?.[key] ?? fallback;

  // ── EMI Calculations ──────────────────────────────────────
  const emiResult = Math.round(emiCalc(emi.amt, emi.rate, emi.ten * 12));
  const emiTotal  = emiResult * emi.ten * 12;
  const emiInterest = emiTotal - emi.amt;

  const foir = 0.5;
  const maxEmi = elig.income * foir - elig.existing;
  const eligAmt = maxEmi > 0 ? emiCalc(maxEmi, elig.rate, elig.ten * 12) : 0;
  // Actually reverse: P from EMI
  const eligLoan = maxEmi > 0 ? maxEmi * (Math.pow(1+elig.rate/1200, elig.ten*12)-1) / ((elig.rate/1200) * Math.pow(1+elig.rate/1200, elig.ten*12)) : 0;
  const ltv = dp.prop <= 3000000 ? 0.9 : dp.prop <= 7500000 ? 0.8 : 0.75;
  const bankLoan = dp.prop * ltv;
  const downAmt  = dp.prop - bankLoan;
  const stampAmt = dp.prop * (dp.stamp/100);
  const dpTotal  = downAmt + stampAmt;
  const btEold = Math.round(emiCalc(bt.amt, bt.curr, bt.ten*12));
  const btEnew = Math.round(emiCalc(bt.amt, bt.newRate, bt.ten*12));
  const btSavMo = btEold - btEnew;
  const btSavTotal = btSavMo * bt.ten * 12;
  const ewResult = Math.round(emiCalc(ew.amt, ew.rate, ew.ten * 12));

  // ── Render: Navbar ────────────────────────────────────────
  const Navbar = () => (
    <>
      <nav className={`ws-nav${scrolled?' scrolled':''}`}>
        <div className="ws-nav-inner">
          <div className="ws-nav-logo" onClick={() => navigate('home')}>
            <div className="ws-nav-logo-mark">SL</div>
            <span className="ws-nav-logo-text">Smiling<span>Loans</span></span>
          </div>
          <div className="ws-nav-links">
            <div className="ws-nav-dropdown">
              <div className="ws-nav-link">Products ↓</div>
              <div className="ws-nav-dd-menu">
                {PRODUCTS.map(p => (
                  <div key={p.key} className="ws-nav-dd-item" onClick={() => navigate(p.key)}>
                    <span className="ws-dd-icon">{p.icon}</span>{p.name}
                  </div>
                ))}
              </div>
            </div>
            <div className="ws-nav-link" onClick={() => navigate('tools')}>Tools</div>
            <div className="ws-nav-link" onClick={() => navigate('about')}>About Us</div>
            <div className="ws-nav-link" onClick={scrollContact}>Contact</div>
          </div>
          <div className="ws-nav-actions">
            <button className="ws-nav-login-btn" onClick={() => navigate('login')}>Login / Track</button>
            <button className="ws-nav-apply-btn" onClick={() => setShowPopup(true)}>Apply Now →</button>
          </div>
          <button className="ws-hamburger" onClick={() => setMobileOpen(o => !o)}>
            <span/><span/><span/>
          </button>
        </div>
      </nav>

      {/* Mobile Nav */}
      <div className={`ws-mobile-nav${mobileOpen?' open':''}`}>
        <div className="ws-mob-link" onClick={() => navigate('home')}>Home</div>
        <div className="ws-mob-link">Products</div>
        <div className="ws-mob-submenu">
          {PRODUCTS.map(p => <div key={p.key} className="ws-mob-link" onClick={() => navigate(p.key)}>{p.icon} {p.name}</div>)}
        </div>
        <div className="ws-mob-link" onClick={() => navigate('tools')}>EMI Tools</div>
        <div className="ws-mob-link" onClick={() => navigate('about')}>About Us</div>
        <div className="ws-mob-link" onClick={scrollContact}>Contact</div>
        <div className="ws-mob-actions">
          <button className="ws-btn ws-btn-ghost ws-btn-sm" onClick={() => navigate('login')}>Login / Track</button>
          <button className="ws-btn ws-btn-orange ws-btn-sm" onClick={() => { setShowPopup(true); setMobileOpen(false); }}>Apply Now</button>
        </div>
      </div>
    </>
  );

  // ── Apply Form shared fields ──────────────────────────────
  const ApplyFields = ({ prefix='' }) => (
    <>
      <div className="ws-form-group">
        <div className="ws-form-label">Full Name <span className="req">*</span></div>
        <input className="ws-form-input" placeholder="Your full name" value={applyForm.name} onChange={e=>setApplyForm({...applyForm,name:e.target.value})} />
      </div>
      <div className="ws-form-group">
        <div className="ws-form-label">Mobile Number <span className="req">*</span></div>
        <input className="ws-form-input" type="tel" placeholder="10-digit number" maxLength={10} value={applyForm.phone} onChange={e=>setApplyForm({...applyForm,phone:e.target.value.replace(/\D/g,'')})} />
      </div>
      <div className="ws-form-group">
        <div className="ws-form-label">Loan Type</div>
        <select className="ws-form-input" value={applyForm.loanType} onChange={e=>setApplyForm({...applyForm,loanType:e.target.value})}>
          {PRODUCTS.map(p=><option key={p.key} value={p.key.replace(/-/g,'_')}>{p.name}</option>)}
        </select>
      </div>
      <div className="ws-form-group">
        <div className="ws-form-label">Loan Amount Required</div>
        <input className="ws-form-input" placeholder="e.g. ₹50 Lakhs" value={applyForm.loanAmount} onChange={e=>setApplyForm({...applyForm,loanAmount:e.target.value})} />
      </div>
    </>
  );

  // ── Render: HOME page ─────────────────────────────────────
  const PageHome = () => (
    <>
      {/* HERO */}
      <section className="ws-hero">
        <div className="ws-container">
          <div className="ws-hero-grid">
            <div>
              <div className="ws-hero-badge"><span className="dot"></span><span>{c('hero','badge_text','Delhi NCR\'s Most Trusted Loan Partner')}</span></div>
              <h1 className="ws-hero-title">{c('hero','title_line1','Get the Best Home Loan Rate')} — <span className="highlight">{c('hero','title_highlight','Zero Commission')}</span></h1>
              <p className="ws-hero-sub">{c('hero','subtitle','We compare 70+ lenders so you get the perfect rate. Free. Fast. Trusted.')}</p>
              <div className="ws-hero-actions">
                <button className="ws-btn ws-btn-orange" onClick={() => setShowPopup(true)}>{c('hero','primary_cta_text','Apply for Free →')}</button>
                <button className="ws-btn ws-btn-outline" onClick={() => setShowSchedule(true)}>{c('hero','secondary_cta_text','Schedule a Call')}</button>
              </div>
              <div className="ws-hero-stats">
                <div><div className="ws-hero-stat-val">{c('hero','stat_1_number','70+')}</div><div className="ws-hero-stat-label">{c('hero','stat_1_label','Lenders Compared')}</div></div>
                <div className="ws-hero-stat-divider"/>
                <div><div className="ws-hero-stat-val">{c('hero','stat_2_number','₹0')}</div><div className="ws-hero-stat-label">{c('hero','stat_2_label','Commission from Customer')}</div></div>
                <div className="ws-hero-stat-divider"/>
                <div><div className="ws-hero-stat-val">{c('hero','stat_3_number','500+')}</div><div className="ws-hero-stat-label">{c('hero','stat_3_label','Loans Disbursed')}</div></div>
                <div className="ws-hero-stat-divider"/>
                <div><div className="ws-hero-stat-val">{c('hero','stat_4_number','5★')}</div><div className="ws-hero-stat-label">{c('hero','stat_4_label','Customer Rating')}</div></div>
              </div>
            </div>
            {/* Hero apply card */}
            <div className="ws-hero-card">
              <div className="ws-hero-card-title">Get Your Free Rate Analysis</div>
              <div className="ws-hero-form-row">
                <div className="ws-form-group"><div className="ws-form-label">Full Name <span style={{color:'var(--orange)'}}>*</span></div><input className="ws-form-input" placeholder="Your name" value={applyForm.name} onChange={e=>setApplyForm({...applyForm,name:e.target.value})} /></div>
                <div className="ws-form-group"><div className="ws-form-label">Mobile <span style={{color:'var(--orange)'}}>*</span></div><input className="ws-form-input" type="tel" maxLength={10} placeholder="10-digit" value={applyForm.phone} onChange={e=>setApplyForm({...applyForm,phone:e.target.value.replace(/\D/g,'')})} /></div>
              </div>
              <div className="ws-form-group"><div className="ws-form-label">Loan Type</div>
                <select className="ws-form-input" value={applyForm.loanType} onChange={e=>setApplyForm({...applyForm,loanType:e.target.value})}>
                  {PRODUCTS.map(p=><option key={p.key} value={p.key.replace(/-/g,'_')}>{p.name}</option>)}
                </select>
              </div>
              <div className="ws-form-group"><div className="ws-form-label">Loan Amount Required</div><input className="ws-form-input" placeholder="e.g. ₹50 Lakhs" value={applyForm.loanAmount} onChange={e=>setApplyForm({...applyForm,loanAmount:e.target.value})} /></div>
              <div className="ws-form-group"><div className="ws-form-label">Employment</div>
                <select className="ws-form-input" value={applyForm.employmentType} onChange={e=>setApplyForm({...applyForm,employmentType:e.target.value})}>
                  <option value="salaried">Salaried</option>
                  <option value="self_employed">Self Employed – Professional</option>
                  <option value="business_owner">Self Employed – Business</option>
                </select>
              </div>
              <div className="ws-popup-check">
                <input type="checkbox" id="hero-consent" checked={applyForm.consent} onChange={e=>setApplyForm({...applyForm,consent:e.target.checked})} />
                <label htmlFor="hero-consent">I agree to the <a href="/privacy" style={{color:'var(--purple)'}}>Privacy Policy</a> and consent to be contacted.</label>
              </div>
              {applyError && <div style={{color:'var(--orange)',fontSize:'.78rem',marginBottom:8}}>{applyError}</div>}
              <button className="ws-btn ws-btn-orange ws-btn-full" onClick={() => submitApply('contact_form')} disabled={applyLoading}>
                {applyLoading ? 'Submitting...' : 'Get Free Rate Analysis →'}
              </button>
              <div className="ws-hero-guarantee">🔒 No spam · Your data is safe · Zero cost</div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES STRIP */}
      <div className="ws-features-strip">
        <div className="ws-container">
          <div className="ws-features-grid">
            {[['⚡','48-Hour Sanction','For straightforward profiles'],['💰','₹0 Charges','Zero fees from customers'],['🏦','70+ Lenders','Best rate guaranteed'],['🛡️','RBI Registered DSA','Fully compliant & safe']].map(([icon,t,s])=>(
              <div key={t} className="ws-feature-item"><span className="ws-feature-icon">{icon}</span><div className="ws-feature-text"><strong>{t}</strong><span>{s}</span></div></div>
            ))}
          </div>
        </div>
      </div>

      {/* LENDERS MARQUEE */}
      <div className="ws-marquee-section">
        <div className="ws-marquee-label">Our Lending Partners</div>
        <div style={{overflow:'hidden'}}>
          <div className="ws-marquee-track" style={{display:'flex',gap:28,width:'max-content',animation:'marquee 28s linear infinite'}}>
            {[...LENDERS,...LENDERS].map((l,i)=><div key={i} className="ws-marquee-item">{l}</div>)}
          </div>
        </div>
      </div>

      {/* PRODUCTS */}
      <section className="ws-section">
        <div className="ws-container">
          <div className="ws-fade-up"><div className="ws-eyebrow">What We Offer</div><h2 className="ws-section-title">Every home loan solution — one place.</h2></div>
          <div className="ws-product-grid">
            {PRODUCTS.map(p=>(
              <div key={p.key} className="ws-product-card ws-fade-up" onClick={() => navigate(p.key)}>
                <div className="ws-product-icon">{p.icon}</div>
                <div className="ws-product-name">{p.name}</div>
                <div className="ws-product-desc">{p.desc}</div>
                <div className="ws-product-rate">{p.rate} →</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="ws-section ws-section-bg">
        <div className="ws-container">
          <div className="ws-fade-up" style={{textAlign:'center'}}><div className="ws-eyebrow center">How It Works</div><h2 className="ws-section-title" style={{textAlign:'center'}}>From enquiry to keys —<br/>in 4 simple steps.</h2></div>
          <div className="ws-how-grid">
            {[
              ['1',true,'Share Your Requirements','Tell us your income, property, and what you\'re looking for. Takes under 3 minutes online or on a call.'],
              ['2',false,'We Compare & Match','Our engine compares 70+ lenders and recommends the best 3–5 options tailored to your exact profile.'],
              ['3',false,'Documents & Sanction','Your dedicated advisor collects docs, files the application, and delivers sanction within 48 hours.'],
              ['4',false,'Disbursal & Celebration 🎉','Loan disbursed to builder or seller. You move into your new home. We celebrate together.'],
            ].map(([n,active,title,desc])=>(
              <div key={n} className="ws-how-step ws-fade-up">
                <div className={`ws-how-num${active?' go':''}`}><span>{n}</span></div>
                <h3>{title}</h3><p>{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* MINI EMI BAND */}
      <div className="ws-emi-band">
        <div className="ws-container">
          <div className="ws-emi-band-grid">
            <div className="ws-emi-band-text">
              <div className="ws-eyebrow light">Planning Tools</div>
              <h2>Know your EMI before<br/>you even apply.</h2>
              <p>Use our calculator suite to plan your home loan with complete clarity — EMI, affordability, down payment, and balance transfer savings.</p>
              <button className="ws-btn ws-btn-outline-white" onClick={() => navigate('tools')}>Open All 4 Calculators →</button>
            </div>
            <div className="ws-emi-widget">
              <div className="ws-ew-label"><span>Loan Amount</span><em>{fmtINR(ew.amt)}</em></div>
              <div className="ws-ew-slider"><input type="range" min={500000} max={10000000} value={ew.amt} step={100000} onChange={e=>setEw({...ew,amt:+e.target.value})} /></div>
              <div className="ws-ew-label"><span>Interest Rate</span><em>{ew.rate.toFixed(1)}%</em></div>
              <div className="ws-ew-slider"><input type="range" min={5} max={15} value={ew.rate} step={0.1} onChange={e=>setEw({...ew,rate:+e.target.value})} /></div>
              <div className="ws-ew-label"><span>Tenure</span><em>{ew.ten} Years</em></div>
              <div className="ws-ew-slider"><input type="range" min={1} max={30} value={ew.ten} step={1} onChange={e=>setEw({...ew,ten:+e.target.value})} /></div>
              <div className="ws-ew-result">
                <div className="ws-ew-val">₹{ewResult.toLocaleString('en-IN')}</div>
                <div className="ws-ew-sub">/month EMI</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* TESTIMONIALS */}
      <section className="ws-section ws-section-bg">
        <div className="ws-container">
          <div className="ws-fade-up" style={{textAlign:'center'}}><div className="ws-eyebrow center">Success Stories</div><h2 className="ws-section-title" style={{textAlign:'center'}}>Real families. Real savings.</h2></div>
          <div className="ws-t-grid">
            {[
              {av:'RK',name:'Rajesh Kumar',loc:'Dwarka, New Delhi',tag:'✓ ₹65L Home Loan — HDFC Bank',text:'"Getting 8.4% from my own bank. SmilingLoans found 7.65% from HDFC for me. On a ₹65 lakh loan for 25 years, that\'s nearly ₹10 lakh saved. The whole thing happened in 4 days. Completely blown away."'},
              {av:'PS',name:'Priya Sharma',loc:'London, UK (Property: Noida Sector 62)',tag:'✓ ₹85L NRI Loan — Axis Bank',text:'"NRI home loan from London sounded incredibly complex. My advisor handled everything remotely — documents, legal, registration. I didn\'t travel to India even once. Genuinely seamless experience."'},
              {av:'AG',name:'Anita Gupta',loc:'Indirapuram, Ghaziabad',tag:'✓ Balance Transfer — SBI',text:'"Had a loan running at 9.2% from an old NBFC. SmilingLoans transferred it to SBI at 7.30%. My EMI dropped by ₹6,400 per month. I call my advisor Vikram bhai — he\'s genuinely the best."'},
            ].map(t=>(
              <div key={t.name} className="ws-t-card ws-fade-up">
                <div className="ws-t-stars">★★★★★</div>
                <p className="ws-t-text">{t.text}</p>
                <div style={{display:'flex',alignItems:'center',gap:12}}>
                  <div className="ws-t-avatar">{t.av}</div>
                  <div><div className="ws-t-name">{t.name}</div><div className="ws-t-loc">{t.loc}</div><div className="ws-t-tag">{t.tag}</div></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* BANK MATCH */}
      <section className="ws-section">
        <div className="ws-container">
          <div className="ws-match-section">
            <div className="ws-match-grid">
              <div className="ws-match-text">
                <div className="ws-eyebrow">New Feature</div>
                <h3>Find Your Perfect Bank in 60 Seconds</h3>
                <p>Not sure which bank will approve you or give you the best rate? Answer 5 quick questions and we'll tell you exactly which 3 lenders to target — and why they'll say yes to you.</p>
                <div className="ws-match-tags">
                  {['Your CIBIL Score','Employment Type','Property Type','Loan Amount','Tenure Preferred'].map(t=><span key={t} className="ws-match-tag">{t}</span>)}
                </div>
                <button className="ws-btn ws-btn-primary" onClick={() => setShowPopup(true)}>Start 5-Question Quiz →</button>
              </div>
              <div className="ws-match-preview">
                <div style={{fontFamily:'Plus Jakarta Sans,sans-serif',fontSize:'.75rem',fontWeight:700,color:'var(--text-muted)',marginBottom:14,letterSpacing:'.05em'}}>SAMPLE RESULT FOR YOUR PROFILE</div>
                {[{icon:'🏆',name:'HDFC Bank — 7.65%',sub:'Best match — fastest approval',pct:'96%',color:'green',top:true},{icon:'🥈',name:'SBI — 7.70%',sub:'Govt. bank, strong approval odds',pct:'91%',color:'purple'},{icon:'🥉',name:'Axis Bank — 7.75%',sub:'Fast processing, good service',pct:'87%',color:'purple'}].map(m=>(
                  <div key={m.name} className={`ws-match-item${m.top?' top':''}`}>
                    <span className="ws-match-item-icon">{m.icon}</span>
                    <div><div className="ws-match-item-name">{m.name}</div><div className="ws-match-item-sub">{m.sub}</div></div>
                    <span className={`ws-match-pct ${m.color}`}>{m.pct}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="ws-section ws-section-bg">
        <div className="ws-container">
          <div className="ws-fade-up" style={{textAlign:'center'}}><div className="ws-eyebrow center">Common Questions</div><h2 className="ws-section-title" style={{textAlign:'center'}}>Questions we hear every day.</h2></div>
          <div className="ws-faq-list">
            {[
              ['How does SmilingLoans work?','SmilingLoans is a registered loan advisor (DSA) that helps you identify and apply for the right home loan from our network of 70+ lenders. We assess your profile, compare lender offers, and guide you through the entire process — from application to disbursal. We are registered with our lending partners and operate in full compliance with RBI guidelines for loan sourcing agents.'],
              ['How is SmilingLoans different from going to a bank directly?','When you go to one bank, you get that bank\'s offer — take it or leave it. With SmilingLoans, you get offers from 70+ lenders simultaneously, a professional to negotiate on your behalf, faster processing, and expert guidance on exactly which product suits your situation. More options, better outcomes, and a dedicated advisor with you at every step.'],
              ['How fast can I get my loan sanctioned?','For straightforward profiles (salaried, clear title, good CIBIL), we achieve sanction in 24–48 hours. Self-employed profiles or complex property documents may take 3–5 working days. From sanction to disbursal typically takes another 5–10 working days depending on the lender and property type.'],
              ['Will applying affect my CIBIL score?','No. Your eligibility check with us is a soft inquiry that has zero impact on your credit score. A hard inquiry only happens when we file the actual loan application with a lender — and we do that strategically, applying only to lenders most likely to approve you at the best rate.'],
              ['Which areas of Delhi NCR do you serve?','We serve all of Delhi NCR — all Delhi zones (North, South, East, West, Central, Dwarka, Rohini, Vasant Kunj), Noida, Greater Noida, Noida Extension, Ghaziabad, Indirapuram, Vaishali, Gurugram, Faridabad, Sonipat, Meerut, Hapur, and surrounding NCR districts in Haryana, UP, and Rajasthan.'],
              ['What documents do I need to get started?','To start, just your Aadhaar, PAN, income proof (salary slips or ITR), and 6 months bank statements. Property documents come in later once you\'ve selected your lender. Your advisor will guide you step by step — no document overload.'],
            ].map(([q,a],i)=>(
              <div key={i} className={`ws-faq-item${openFaq===i?' open':''}`}>
                <button className="ws-faq-q" onClick={()=>setOpenFaq(openFaq===i?null:i)}><span>{q}</span><div className="ws-faq-ico">+</div></button>
                <div className="ws-faq-a">{a}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );

  // ── Product Page Template ─────────────────────────────────
  const ProductPage = ({ product, stats, tableRows, eligCards, extraSections }) => (
    <>
      <section className="ws-product-hero">
        <div className="ws-container">
          <div className="ws-ph-grid">
            <div>
              <div className="ws-eyebrow">{product.name}</div>
              <h1 className="ws-ph-title">{product.headline}</h1>
              <p className="ws-ph-desc">{product.desc}</p>
              <div className="ws-ph-btns">
                <button className="ws-btn ws-btn-orange" onClick={() => setShowPopup(true)}>Apply Now →</button>
                <button className="ws-btn ws-btn-outline" onClick={() => navigate('tools')}>EMI Calculator</button>
              </div>
              <div className="ws-ph-stats">
                {stats.map(([val,label])=>(
                  <div key={label} className="ws-ph-stat"><div className="ws-ph-stat-val">{val}</div><div className="ws-ph-stat-label">{label}</div></div>
                ))}
              </div>
            </div>
            <div className="ws-ph-apply-card">
              <div className="ws-ph-apply-title">Get Expert Consultation</div>
              <ApplyFields />
              <div className="ws-popup-check">
                <input type="checkbox" id="prod-consent" checked={applyForm.consent} onChange={e=>setApplyForm({...applyForm,consent:e.target.checked})} />
                <label htmlFor="prod-consent">I agree to the Privacy Policy and consent to be contacted.</label>
              </div>
              {applyError && <div style={{color:'var(--orange)',fontSize:'.78rem',marginBottom:8}}>{applyError}</div>}
              <button className="ws-btn ws-btn-orange ws-btn-full" onClick={() => submitApply('contact_form')} disabled={applyLoading}>
                {applyLoading ? 'Submitting...' : 'Get Free Consultation →'}
              </button>
              <div style={{fontSize:'.7rem',color:'var(--text-muted)',textAlign:'center',marginTop:9}}>No spam · Your information is safe with us</div>
            </div>
          </div>
        </div>
      </section>
      {tableRows && (
        <section className="ws-section">
          <div className="ws-container">
            <div className="ws-eyebrow">Current Rates</div>
            <h2 className="ws-section-title">{product.name} Interest Rates — {new Date().toLocaleDateString('en-IN',{month:'long',year:'numeric'})}</h2>
            <p className="ws-section-desc">Indicative rates. Actual rates depend on your profile and our negotiation.</p>
            <div style={{overflowX:'auto'}}>
              <table className="ws-rate-table">
                <thead><tr><th>Bank / NBFC</th><th>Interest Rate</th><th>Processing Fee</th><th>Max Tenure</th><th>Max LTV</th></tr></thead>
                <tbody>{tableRows.map(([bank,rate,fee,tenure,ltv,badge])=>(
                  <tr key={bank}><td>{bank}{badge&&<span className="ws-rate-badge">{badge}</span>}</td><td className="ws-rate-val">{rate}</td><td>{fee}</td><td>{tenure}</td><td>{ltv}</td></tr>
                ))}</tbody>
              </table>
            </div>
            <div style={{fontSize:'.75rem',color:'var(--text-muted)',marginTop:12}}>*Rates are indicative. Get your personalised quote from our advisor.</div>
          </div>
        </section>
      )}
      {eligCards && (
        <section className="ws-section ws-section-bg">
          <div className="ws-container">
            <div className="ws-eyebrow">Eligibility</div>
            <h2 className="ws-section-title">Who can apply?</h2>
            <div className="ws-elig-grid">
              {eligCards.map(([title,items])=>(
                <div key={title} className="ws-elig-card">
                  <h3>{title}</h3>
                  {items.map(item=><div key={item} className="ws-elig-item"><span className="ws-ck">✓</span>{item}</div>)}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
      {extraSections}
    </>
  );

  // ── Tools Page ────────────────────────────────────────────
  const PageTools = () => (
    <>
      <div className="ws-tools-hero">
        <div className="ws-container">
          <div className="ws-eyebrow">Planning Tools</div>
          <h1 className="ws-section-title">4 Free Calculators for Smart Home Loan Planning</h1>
          <p className="ws-section-desc">Plan your EMI, check eligibility, calculate your down payment, and discover how much you save with a balance transfer — all in one place.</p>
        </div>
      </div>
      <section className="ws-section">
        <div className="ws-container">
          <div className="ws-tool-tabs">
            {[['emi','EMI Calculator'],['elig','Eligibility Calculator'],['down','Down Payment Planner'],['bt','Balance Transfer Calculator']].map(([k,l])=>(
              <button key={k} className={`ws-tool-tab${activeTool===k?' active':''}`} onClick={()=>setActiveTool(k)}>{l}</button>
            ))}
          </div>

          {/* EMI */}
          <div className={`ws-tool-panel${activeTool==='emi'?' active':''}`}>
            <div className="ws-tool-inputs">
              <h3>EMI Calculator</h3>
              {[['Loan Amount',fmtINR(emi.amt),500000,20000000,100000,'amt',v=>setEmi({...emi,amt:+v})],['Interest Rate (% p.a.)',emi.rate.toFixed(2)+'%',5,20,0.05,'rate',v=>setEmi({...emi,rate:+v})],['Tenure (Years)',emi.ten+' Years',1,30,1,'ten',v=>setEmi({...emi,ten:+v})]].map(([label,disp,min,max,step,k,fn])=>(
                <div key={k} className="ws-tool-slider-row">
                  <div className="ws-tsr-header"><span className="ws-tsr-label">{label}</span><span className="ws-tsr-val">{disp}</span></div>
                  <input type="range" min={min} max={max} value={emi[k]} step={step} onChange={e=>fn(e.target.value)}/>
                  <div className="ws-tsr-range"><span>{min===500000?'₹5L':min+''}</span><span>{max===20000000?'₹2Cr':max+(k==='rate'?'%':k==='ten'?' Yrs':'')}</span></div>
                </div>
              ))}
            </div>
            <div className="ws-tool-result">
              <h3>Monthly EMI</h3>
              <div className="ws-tr-main">₹{emiResult.toLocaleString('en-IN')}</div>
              <div className="ws-tr-sub">per month</div>
              <div className="ws-tr-row"><span className="label">Loan Amount</span><span className="val">{fmtINR(emi.amt)}</span></div>
              <div className="ws-tr-row"><span className="label">Total Interest</span><span className="val">{fmtINR(emiInterest)}</span></div>
              <div className="ws-tr-row"><span className="label">Total Payment</span><span className="val">{fmtINR(emiTotal)}</span></div>
              <div className="ws-tr-row"><span className="label">Tenure</span><span className="val">{emi.ten} years ({emi.ten*12} EMIs)</span></div>
              <div style={{marginTop:18}}><button className="ws-btn ws-btn-outline-white ws-btn-full ws-btn-sm" onClick={() => setShowSchedule(true)}>Get This Rate for Real →</button></div>
            </div>
            <div className="ws-tool-article">
              <h2>How Home Loan EMI is Calculated</h2>
              <p>EMI = [P × R × (1+R)^N] / [(1+R)^N – 1] where P = Principal, R = Monthly interest rate, N = Months. The formula uses compound interest on a reducing balance basis — meaning your interest is calculated on the remaining loan balance each month, not the original amount.</p>
              <h3>How to reduce your EMI</h3>
              <p>Increase your tenure, negotiate a lower rate (we help with this), make a larger down payment, or add a co-applicant to qualify for a lower rate bracket. Even a 0.25% rate reduction on ₹50L over 20 years saves you over ₹1.5 lakh.</p>
            </div>
          </div>

          {/* Eligibility */}
          <div className={`ws-tool-panel${activeTool==='elig'?' active':''}`}>
            <div className="ws-tool-inputs">
              <h3>Home Loan Eligibility Calculator</h3>
              {[['Gross Monthly Income',fmtINR(elig.income),25000,1000000,5000,'income',v=>setElig({...elig,income:+v})],['Existing Monthly EMIs',fmtINR(elig.existing),0,200000,1000,'existing',v=>setElig({...elig,existing:+v})],['Expected Interest Rate (%)',elig.rate.toFixed(2)+'%',6,15,0.05,'rate',v=>setElig({...elig,rate:+v})],['Desired Tenure (Years)',elig.ten+' Years',5,30,1,'ten',v=>setElig({...elig,ten:+v})]].map(([label,disp,min,max,step,k,fn])=>(
                <div key={k} className="ws-tool-slider-row">
                  <div className="ws-tsr-header"><span className="ws-tsr-label">{label}</span><span className="ws-tsr-val">{disp}</span></div>
                  <input type="range" min={min} max={max} value={elig[k]} step={step} onChange={e=>fn(e.target.value)}/>
                </div>
              ))}
            </div>
            <div className="ws-tool-result">
              <h3>Eligible Loan Amount</h3>
              <div className="ws-tr-main">{eligLoan > 0 ? fmtINR(Math.round(eligLoan)) : '—'}</div>
              <div className="ws-tr-sub">estimated maximum</div>
              <div className="ws-tr-row"><span className="label">Max EMI capacity</span><span className="val">₹{Math.max(0,Math.round(elig.income*0.5-elig.existing)).toLocaleString('en-IN')}</span></div>
              <div className="ws-tr-row"><span className="label">Income (50% FOIR)</span><span className="val">{fmtINR(elig.income)}</span></div>
              <div className="ws-tr-row"><span className="label">Existing EMIs</span><span className="val">{fmtINR(elig.existing)}</span></div>
              <div style={{marginTop:18}}><button className="ws-btn ws-btn-outline-white ws-btn-full ws-btn-sm" onClick={() => setShowPopup(true)}>Increase My Eligibility →</button></div>
            </div>
            <div className="ws-tool-article">
              <h2>How Much Home Loan Can You Get?</h2>
              <p>Most lenders allow 40–55% of your gross monthly income as total EMI obligations (FOIR). This calculator uses 50% as a conservative benchmark. If you earn ₹1 lakh/month with no existing EMIs, your maximum EMI capacity would be ₹50,000.</p>
              <h3>How to increase your eligibility</h3>
              <p>Adding a co-applicant (spouse or parent), closing existing loans, improving CIBIL score, or choosing a longer tenure can increase your eligible loan amount significantly. Our advisors can often increase eligibility by 20–30% through smart structuring of your application.</p>
            </div>
          </div>

          {/* Down Payment */}
          <div className={`ws-tool-panel${activeTool==='down'?' active':''}`}>
            <div className="ws-tool-inputs">
              <h3>Down Payment Planner</h3>
              <div className="ws-tool-slider-row">
                <div className="ws-tsr-header"><span className="ws-tsr-label">Property Value</span><span className="ws-tsr-val">{fmtINR(dp.prop)}</span></div>
                <input type="range" min={1000000} max={50000000} value={dp.prop} step={500000} onChange={e=>setDp({...dp,prop:+e.target.value})}/>
                <div className="ws-tsr-range"><span>₹10L</span><span>₹5 Cr</span></div>
              </div>
              <div className="ws-tool-slider-row">
                <div className="ws-tsr-header"><span className="ws-tsr-label">Max Bank Funding (RBI)</span><span className="ws-tsr-val">{Math.round(ltv*100)}%</span></div>
                <div style={{background:'var(--bg3)',border:'1px solid var(--border)',borderRadius:8,padding:'10px 14px',fontSize:'.82rem',color:'var(--text-soft)',lineHeight:1.5}}>
                  Auto-set per RBI: <strong style={{color:'var(--primary)'}}>≤₹30L → 90% | ₹30L–₹75L → 80% | {'>'} ₹75L → 75%</strong>
                </div>
              </div>
              <div className="ws-tool-slider-row">
                <div className="ws-tsr-header"><span className="ws-tsr-label">Stamp Duty (% of value)</span><span className="ws-tsr-val">{dp.stamp}%</span></div>
                <input type="range" min={4} max={10} value={dp.stamp} step={0.5} onChange={e=>setDp({...dp,stamp:+e.target.value})}/>
                <div className="ws-tsr-range"><span>4%</span><span>10%</span></div>
              </div>
            </div>
            <div className="ws-tool-result">
              <h3>Down Payment Required</h3>
              <div className="ws-tr-main">{fmtINR(Math.round(downAmt))}</div>
              <div className="ws-tr-sub">your own contribution</div>
              <div className="ws-tr-row"><span className="label">Property Value</span><span className="val">{fmtINR(dp.prop)}</span></div>
              <div className="ws-tr-row"><span className="label">Max Bank Loan (RBI)</span><span className="val">{fmtINR(Math.round(bankLoan))}</span></div>
              <div className="ws-tr-row"><span className="label">Stamp Duty + Reg</span><span className="val">~{fmtINR(Math.round(stampAmt))}</span></div>
              <div className="ws-tr-row"><span className="label">Total Funds Needed</span><span className="val">{fmtINR(Math.round(dpTotal))}</span></div>
              <div style={{marginTop:18}}><button className="ws-btn ws-btn-outline-white ws-btn-full ws-btn-sm" onClick={() => setShowSchedule(true)}>Plan with an Advisor →</button></div>
            </div>
            <div className="ws-tool-article">
              <h2>Planning Your Down Payment</h2>
              <p>As per RBI guidelines, the maximum LTV depends on your loan amount: up to 90% for loans up to ₹30 lakh, up to 80% for ₹30L–₹75L, and up to 75% for loans above ₹75 lakh. The remaining amount — plus registration costs — must come from your own funds.</p>
              <h3>Smart strategies if you're short on down payment</h3>
              <p>Consider a co-applicant's income to increase loan eligibility, look at properties slightly lower-priced to keep the down payment manageable, or explore a family loan for the gap. Our advisors help you structure this optimally.</p>
            </div>
          </div>

          {/* BT */}
          <div className={`ws-tool-panel${activeTool==='bt'?' active':''}`}>
            <div className="ws-tool-inputs">
              <h3>Balance Transfer Calculator</h3>
              {[['Outstanding Loan',fmtINR(bt.amt),500000,30000000,100000,'amt',v=>setBt({...bt,amt:+v})],['Current Interest Rate',bt.curr.toFixed(2)+'%',6,15,0.1,'curr',v=>setBt({...bt,curr:+v})],['New Rate (After Transfer)',bt.newRate.toFixed(2)+'%',5,12,0.05,'newRate',v=>setBt({...bt,newRate:+v})],['Remaining Tenure',bt.ten+' Years',1,25,1,'ten',v=>setBt({...bt,ten:+v})]].map(([label,disp,min,max,step,k,fn])=>(
                <div key={k} className="ws-tool-slider-row">
                  <div className="ws-tsr-header"><span className="ws-tsr-label">{label}</span><span className="ws-tsr-val">{disp}</span></div>
                  <input type="range" min={min} max={max} value={bt[k]} step={step} onChange={e=>fn(e.target.value)}/>
                </div>
              ))}
            </div>
            <div className="ws-tool-result">
              <h3>Monthly EMI Savings</h3>
              <div className="ws-tr-main">₹{Math.max(0,btSavMo).toLocaleString('en-IN')}</div>
              <div className="ws-tr-sub">per month after transfer</div>
              <div className="ws-tr-row"><span className="label">Old EMI</span><span className="val">₹{btEold.toLocaleString('en-IN')}</span></div>
              <div className="ws-tr-row"><span className="label">New EMI</span><span className="val">₹{btEnew.toLocaleString('en-IN')}</span></div>
              <div className="ws-tr-row"><span className="label">Total Interest Saved</span><span className="val">{fmtINR(Math.max(0,btSavTotal))}</span></div>
              <div className="ws-tr-row"><span className="label">Break-even Period</span><span className="val">~{btSavMo > 0 ? Math.ceil(40000/btSavMo) : '—'} months</span></div>
              <div style={{marginTop:18}}><button className="ws-btn ws-btn-outline-white ws-btn-full ws-btn-sm" onClick={() => setShowSchedule(true)}>Start Balance Transfer →</button></div>
            </div>
            <div className="ws-tool-article">
              <h2>Is Balance Transfer Worth It?</h2>
              <p>A BT makes financial sense when the interest savings over the remaining tenure exceed the transfer costs. Our rule of thumb: if the rate difference is ≥ 0.5% and 10+ years remain, a BT almost always pays off handsomely.</p>
              <h3>Typical costs to account for</h3>
              <p>Processing fee at new bank (0.25–0.5% of loan), legal/valuation charges (₹5,000–₹15,000), and foreclosure statement from current lender. Total BT cost is usually ₹20,000–₹60,000 — recovered within 3–8 months of the lower new EMI.</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );

  // ── About Page ────────────────────────────────────────────
  const PageAbout = () => (
    <>
      <section className="ws-about-hero">
        <div className="ws-container">
          <div className="ws-eyebrow light center">Our Story</div>
          <h1>We Started SmilingLoans<br/>Because Home Loans Were Broken.</h1>
          <p>In 2020, our founders went through the painful, opaque process of getting a home loan. They were charged fees they didn't know about, pushed toward lenders they didn't need, and given rates far worse than what was available. That experience became our purpose.</p>
          <div className="ws-about-stats-bar">
            {[['70+','Lender Partners'],['500+','Families Helped'],['48 Hrs','To Sanction'],['2020','Founded']].map(([num,label])=>(
              <div key={label} className="ws-about-stat-item"><div className="ws-about-stat-num">{num}</div><div className="ws-about-stat-label">{label}</div></div>
            ))}
          </div>
        </div>
      </section>
      <section className="ws-section">
        <div className="ws-container">
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:60,alignItems:'center'}}>
            <div>
              <div className="ws-eyebrow">Our Mission</div>
              <h2 className="ws-section-title">Make every home loan transparent, fast, and fair.</h2>
              <p className="ws-section-desc">Every Indian family deserves to know exactly what loan they're getting, why they're getting it, and what it will cost — without surprises. That's not the industry standard. It's our standard.</p>
              <div style={{marginTop:26,display:'flex',flexDirection:'column',gap:13}}>
                {[['✓','var(--orange-pale)','Transparent — always.','Every rate, every fee, every option is laid out clearly before you sign anything.'],['✓','var(--purple-pale)','Fast — always.','No bureaucracy, no unnecessary delays. We respect your time and your deadline.'],['✓','var(--green-pale)','Your interest, first.','Our advisors are measured by one metric only — did you get the best possible loan for your profile?']].map(([ic,bg,t,d])=>(
                  <div key={t} style={{display:'flex',gap:12,alignItems:'flex-start'}}>
                    <span style={{width:26,height:26,background:bg,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,fontSize:'.82rem',marginTop:1}}>{ic}</span>
                    <div><strong style={{fontFamily:'Plus Jakarta Sans,sans-serif',color:'var(--primary)'}}>{t}</strong><span style={{fontSize:'.87rem',color:'var(--text-soft)'}}> {d}</span></div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{background:'linear-gradient(135deg,var(--orange-pale),var(--purple-pale))',borderRadius:'var(--r-xl)',padding:38}}>
              <div style={{fontFamily:'Plus Jakarta Sans,sans-serif',fontSize:'1.2rem',fontWeight:800,color:'var(--primary)',lineHeight:1.45,fontStyle:'italic',marginBottom:20}}>"Every family deserves the best home loan — not just whoever walks into the right bank on the right day."</div>
              <div style={{display:'flex',alignItems:'center',gap:12}}>
                <div style={{width:44,height:44,borderRadius:'50%',background:'var(--orange)',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'Plus Jakarta Sans,sans-serif',fontWeight:800,color:'#fff',fontSize:'.9rem'}}>TG</div>
                <div><div style={{fontFamily:'Plus Jakarta Sans,sans-serif',fontWeight:700,color:'var(--primary)'}}>Tarang Goel</div><div style={{fontSize:'.76rem',color:'var(--text-soft)'}}>Founder, SmilingLoans</div></div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section className="ws-section ws-section-bg">
        <div className="ws-container">
          <div style={{textAlign:'center'}}><div className="ws-eyebrow center">Our Team</div><h2 className="ws-section-title" style={{textAlign:'center',marginTop:4}}>The humans behind<br/>every successful loan.</h2></div>
          <div className="ws-team-grid">
            {[{av:'TG',name:'Tarang Goel',role:'Founder & CEO',bg:'var(--orange-pale)',color:'var(--orange)',desc:'23+ years across Housing Finance, Construction Finance, and Retail Mortgage. Held leadership roles at HSBC, ABN AMRO, Citi, Standard Chartered, DCB Bank, and SMFG Housing Finance.'},
              {av:'DG',name:'Divik Goel',role:'Co-Founder',bg:'var(--purple-pale)',color:'var(--purple)',desc:'Description coming soon.'}].map(t=>(
              <div key={t.name} className="ws-team-card">
                <div className="ws-team-avatar" style={{background:t.bg,color:t.color}}>{t.av}</div>
                <h3>{t.name}</h3><div className="ws-team-role">{t.role}</div><p>{t.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="ws-section">
        <div className="ws-container">
          <div style={{textAlign:'center'}}><div className="ws-eyebrow center">Our Values</div><h2 className="ws-section-title" style={{textAlign:'center',marginTop:4}}>What we stand for.</h2></div>
          <div className="ws-values-grid">
            {[['🔍','Radical Transparency','Every rate, every fee, every option visible before you sign anything. No fine print surprises — ever.'],['⚡','Speed Without Compromise','48-hour sanction is not a marketing claim. It\'s a commitment built on deep lender relationships and smart systems.'],['🎯','Your Interest First','Our advisors are evaluated on one metric only: did the client get the best possible loan? Outcomes drive everything we do.'],['🤝','Relationships Over Transactions','We\'re not here for one loan. We\'re your financial partner for life — for your top-up, BT, LAP, and your children\'s loans too.'],['🌐','Local Expertise','Delhi NCR is all we do. That focus means deeper relationships, better rates, and smarter property advice than any national platform.'],['💚','Celebration, Always','Getting a home loan approved is a big deal. We mark every sanction and every disbursal — because you deserve a moment to smile.']].map(([icon,title,desc])=>(
              <div key={title} className="ws-value-card"><div className="ws-value-icon">{icon}</div><h3>{title}</h3><p>{desc}</p></div>
            ))}
          </div>
        </div>
      </section>
    </>
  );

  // ── Contact Section ───────────────────────────────────────
  const ContactSection = () => (
    <section id="ws-contact" className="ws-contact-section">
      <div className="ws-container">
        <div className="ws-cs-grid">
          <div className="ws-cs-left">
            <h2>Ready to Get Your Best Loan Rate?</h2>
            <p>Talk to a real advisor. No chatbots, no wait times. We're here Mon–Sat, 9AM to 8PM.</p>
            {[['📞','Call Us',<><a href={`tel:${c('contact','phone','+91 9650062354')}`}>{c('contact','phone','+91 9650062354')}</a></>],['💬','WhatsApp',<a href={`https://wa.me/${c('contact','whatsapp_number','919650062354')}`} target="_blank" rel="noreferrer">Chat on WhatsApp</a>],['📧','Email',<a href={`mailto:${c('contact','email','info@smilingloans.in')}`}>{c('contact','email','info@smilingloans.in')}</a>],['📍','Office',c('contact','address','Delhi NCR, India')],['🕐','Hours',c('contact','working_hours','Mon-Sat: 9AM to 8PM')]].map(([icon,label,val])=>(
              <div key={label} className="ws-contact-item">
                <div className="ws-contact-icon">{icon}</div>
                <div><div className="ws-contact-label">{label}</div><div className="ws-contact-val">{val}</div></div>
              </div>
            ))}
          </div>
          <div className="ws-cs-form">
            <h3 style={{fontFamily:'Plus Jakarta Sans,sans-serif',fontWeight:800,color:'#fff',marginBottom:4,fontSize:'1.05rem'}}>Send us a Message</h3>
            <p style={{fontSize:'.82rem',color:'rgba(255,255,255,.55)',marginBottom:18}}>We'll get back to you within 2 hours.</p>
            <div className="ws-cs-form-row">
              <div className="ws-form-group"><div className="ws-form-label">Your Name *</div><input className="ws-form-input" placeholder="Full name" value={schedForm.name} onChange={e=>setSchedForm({...schedForm,name:e.target.value})} /></div>
              <div className="ws-form-group"><div className="ws-form-label">Mobile *</div><input className="ws-form-input" type="tel" maxLength={10} placeholder="10-digit" value={schedForm.phone} onChange={e=>setSchedForm({...schedForm,phone:e.target.value.replace(/\D/g,'')})} /></div>
            </div>
            <div className="ws-form-group"><div className="ws-form-label">Interested In</div>
              <select className="ws-form-input" value={schedForm.loanType} onChange={e=>setSchedForm({...schedForm,loanType:e.target.value})}>
                {PRODUCTS.map(p=><option key={p.key} value={p.key.replace(/-/g,'_')}>{p.name}</option>)}
              </select>
            </div>
            <div className="ws-form-group"><div className="ws-form-label">Message (Optional)</div><textarea className="ws-form-input" rows={3} style={{resize:'none'}} placeholder="Tell us a bit about your requirement..." value={schedForm.message} onChange={e=>setSchedForm({...schedForm,message:e.target.value})} /></div>
            <div className="ws-popup-check">
              <input type="checkbox" id="cs-consent" checked={schedForm.consent} onChange={e=>setSchedForm({...schedForm,consent:e.target.checked})} />
              <label htmlFor="cs-consent" style={{color:'rgba(255,255,255,.55)'}}>I agree to the Privacy Policy and consent to be contacted.</label>
            </div>
            {schedError && <div style={{color:'#fca5a5',fontSize:'.78rem',marginBottom:8}}>{schedError}</div>}
            <button className="ws-btn ws-btn-orange ws-btn-full" onClick={submitSchedule} disabled={schedLoading}>
              {schedLoading ? 'Sending...' : 'Send Message →'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );

  // ── Footer ────────────────────────────────────────────────
  const Footer = () => (
    <footer className="ws-footer">
      <div className="ws-container">
        <div className="ws-footer-grid">
          <div className="ws-footer-brand">
            <div className="ws-nav-logo"><div className="ws-nav-logo-mark">SL</div><span className="ws-nav-logo-text" style={{color:'rgba(255,255,255,.8)'}}>Smiling<span>Loans</span></span></div>
            <p>{c('footer','description','Delhi NCR\'s trusted home loan broker. Compare 70+ lenders at zero cost.')}</p>
            <div className="ws-footer-badges" style={{marginTop:14}}>
              {['RBI Compliant DSA','ISO 27001','IRDAI Registered'].map(b=><span key={b} className="ws-footer-badge">{b}</span>)}
            </div>
          </div>
          <div className="ws-footer-col"><h4>Products</h4>
            {PRODUCTS.slice(0,5).map(p=><span key={p.key} className="ws-footer-link" onClick={() => navigate(p.key)}>{p.name}</span>)}
          </div>
          <div className="ws-footer-col"><h4>Tools</h4>
            {[['emi','EMI Calculator'],['elig','Eligibility Calculator'],['down','Down Payment'],['bt','Balance Transfer']].map(([k,l])=>(
              <span key={k} className="ws-footer-link" onClick={()=>goTool(k)}>{l}</span>
            ))}
          </div>
          <div className="ws-footer-col"><h4>Company</h4>
            <span className="ws-footer-link" onClick={() => navigate('about')}>About Us</span>
            <span className="ws-footer-link" onClick={scrollContact}>Contact</span>
            <span className="ws-footer-link" onClick={() => navigate('login')}>Login / Track Case</span>
            <a href={`tel:${c('contact','phone','+91 9650062354')}`} className="ws-footer-link">{c('contact','phone','+91 9650062354')}</a>
          </div>
        </div>
        <div className="ws-footer-bottom">
          <div>{c('footer','copyright','© 2026 SmilingLoans. All rights reserved.')}</div>
          <div style={{display:'flex',gap:16}}>
            <span className="ws-footer-link">Privacy Policy</span>
            <span className="ws-footer-link">Terms of Use</span>
            <span className="ws-footer-link">Disclaimer</span>
          </div>
        </div>
      </div>
    </footer>
  );

  // ── Modals ────────────────────────────────────────────────
  const PopupModal = () => (
    <div className={`ws-popup-overlay${showPopup?' show':''}`} onClick={e=>e.target===e.currentTarget&&setShowPopup(false)}>
      <div className="ws-popup-grid">
        <div className="ws-popup-left">
          <h2>Get Your <span>Best Rate</span><br/>in 24 Hours.</h2>
          <p style={{fontSize:'.78rem',color:'rgba(255,255,255,.5)',marginBottom:28}}>Free. No hidden charges. Ever.</p>
          {[['70+','Lender Network'],['₹0','Customer Charges'],['48 Hrs','Avg. Sanction Time'],['500+','Happy Families']].map(([v,l])=>(
            <div key={l} className="ws-popup-stat"><div className="ws-popup-stat-val">{v}</div><div className="ws-popup-stat-label">{l}</div></div>
          ))}
        </div>
        <div className="ws-popup-right">
          <button className="ws-popup-close" onClick={() => setShowPopup(false)}>✕</button>
          <h3>Free Loan Consultation</h3>
          <p>Our advisor will analyse your profile and share the best 3 lender options — usually within 2 hours.</p>
          <ApplyFields />
          <div className="ws-popup-check">
            <input type="checkbox" id="popup-consent" checked={applyForm.consent} onChange={e=>setApplyForm({...applyForm,consent:e.target.checked})} />
            <label htmlFor="popup-consent">I agree to the <a href="/privacy">Privacy Policy</a> and consent to be contacted by SmilingLoans.</label>
          </div>
          {applyError && <div style={{color:'var(--orange)',fontSize:'.78rem',marginBottom:8}}>{applyError}</div>}
          <button className="ws-btn ws-btn-orange ws-btn-full" onClick={() => submitApply('contact_form')} disabled={applyLoading}>
            {applyLoading ? 'Submitting...' : 'Get My Free Analysis →'}
          </button>
        </div>
      </div>
    </div>
  );

  const ScheduleModal = () => (
    <div className={`ws-modal-overlay${showSchedule?' show':''}`} onClick={e=>e.target===e.currentTarget&&setShowSchedule(false)}>
      <div className="ws-modal-box">
        <button className="ws-modal-close" onClick={() => setShowSchedule(false)}>✕</button>
        <h2>Schedule a Callback</h2>
        <p style={{fontSize:'.83rem',color:'var(--text-soft)',marginBottom:22}}>Our advisor will call you within the selected time window.</p>
        <div className="ws-form-group"><div className="ws-form-label">Full Name *</div><input className="ws-form-input" value={schedForm.name} onChange={e=>setSchedForm({...schedForm,name:e.target.value})} placeholder="Your name" /></div>
        <div className="ws-form-group"><div className="ws-form-label">Mobile Number *</div><input className="ws-form-input" type="tel" maxLength={10} value={schedForm.phone} onChange={e=>setSchedForm({...schedForm,phone:e.target.value.replace(/\D/g,'')})} placeholder="10-digit" /></div>
        <div className="ws-form-group"><div className="ws-form-label">Loan Type</div>
          <select className="ws-form-input" value={schedForm.loanType} onChange={e=>setSchedForm({...schedForm,loanType:e.target.value})}>
            {PRODUCTS.map(p=><option key={p.key} value={p.key.replace(/-/g,'_')}>{p.name}</option>)}
          </select>
        </div>
        <div className="ws-form-group"><div className="ws-form-label">Preferred Time Slot</div>
          <select className="ws-form-input" value={schedForm.preferredTime} onChange={e=>setSchedForm({...schedForm,preferredTime:e.target.value})}>
            <option value="morning">Morning (9AM – 12PM)</option>
            <option value="afternoon">Afternoon (12PM – 4PM)</option>
            <option value="evening">Evening (4PM – 8PM)</option>
          </select>
        </div>
        <div className="ws-popup-check">
          <input type="checkbox" id="sched-consent" checked={schedForm.consent} onChange={e=>setSchedForm({...schedForm,consent:e.target.checked})} />
          <label htmlFor="sched-consent">I agree to the Privacy Policy and consent to be contacted.</label>
        </div>
        {schedError && <div style={{color:'var(--orange)',fontSize:'.78rem',marginBottom:8}}>{schedError}</div>}
        <button className="ws-btn ws-btn-orange ws-btn-full" onClick={submitSchedule} disabled={schedLoading}>
          {schedLoading ? 'Booking...' : 'Book My Callback →'}
        </button>
      </div>
    </div>
  );

  const ThankYouModal = () => (
    <div className={`ws-modal-overlay${showThankYou?' show':''}`} onClick={e=>e.target===e.currentTarget&&setShowThankYou(false)}>
      <div className="ws-modal-box" style={{textAlign:'center',padding:'48px 36px'}}>
        <div style={{fontSize:'3rem',marginBottom:14}}>🎉</div>
        <h2 style={{marginBottom:8}}>You're All Set!</h2>
        <p style={{fontSize:'.9rem',color:'var(--text-soft)',lineHeight:1.7,marginBottom:22}}>
          Your enquiry has been received. Our advisor will call you within <strong>24 hours</strong> with personalised lender options.
        </p>
        <div style={{background:'var(--bg2)',borderRadius:'var(--r-lg)',padding:'16px 20px',marginBottom:22,textAlign:'left'}}>
          <div style={{fontSize:'.78rem',color:'var(--text-muted)',marginBottom:6}}>While you wait, you can also:</div>
          <div style={{fontSize:'.85rem',color:'var(--primary)',fontWeight:600}}>📞 Call us directly: <a href={`tel:${c('contact','phone','+91 9650062354')}`} style={{color:'var(--orange)'}}>{c('contact','phone','+91 9650062354')}</a></div>
          <div style={{fontSize:'.85rem',color:'var(--primary)',fontWeight:600,marginTop:6}}>💬 <a href={`https://wa.me/${c('contact','whatsapp_number','919650062354')}`} target="_blank" rel="noreferrer" style={{color:'var(--orange)'}}>Chat on WhatsApp</a></div>
        </div>
        <button className="ws-btn ws-btn-orange ws-btn-full" onClick={() => setShowThankYou(false)}>Close</button>
      </div>
    </div>
  );

  // ── Main render ───────────────────────────────────────────
  return (
    <>
      <Head>
        <title>{c('seo','title','SmilingLoans — Best Home Loan Rates in Delhi NCR')}</title>
        <meta name="description" content={c('seo','description','Compare home loan rates from 70+ lenders. Zero commission. 48-hour sanction. Delhi NCR\'s most trusted loan advisor.')} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.ico" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </Head>

      <style>{`html{padding-top:0}`}</style>

      <Navbar />

      <main style={{paddingTop:page !== 'home' ? 0 : 0}}>
        {page === 'home'             && <PageHome />}
        {page === 'home-loan'        && <ProductPage product={{ key:'home-loan', name:'Home Loan', headline:'Lowest Home Loan Rates in Delhi NCR — Guaranteed.', desc:'We compare offers from SBI, HDFC, ICICI, Axis, and 66+ more lenders. Our advisors negotiate on your behalf to get you the best possible rate for your exact profile.' }} stats={[['7.10%','Lowest Rate'],['30 Yrs','Max Tenure'],['90%','Max LTV']]} tableRows={[['SBI Home Loan','7.70% – 8.05%','0.35% + GST','30 Years','90%','Govt Bank'],['HDFC Bank','7.65% – 8.20%','0.5% + GST','30 Years','90%','Popular'],['ICICI Bank','7.75% – 8.35%','0.5% + GST','30 Years','90%'],['Axis Bank','7.75% – 8.40%','1% + GST','30 Years','90%'],['LIC Housing Finance','7.50% – 8.10%','0.25% + GST','30 Years','90%'],['Bajaj Finserv','7.10% – 8.30%','0.5% + GST','32 Years','75%','Lowest'],['Kotak Mahindra','7.99% – 8.50%','0.5% + GST','20 Years','90%'],['Bank of Baroda','7.70% – 8.20%','0.25% + GST','30 Years','90%'],['PNB Housing Finance','7.99% – 8.75%','0.5% + GST','30 Years','90%'],['Canara Bank','7.80% – 8.30%','0.5% + GST','30 Years','90%']]} eligCards={[['👔 Salaried',['Age: 21–58 years','Min income: ₹25,000/month','Min 1 year current employment','CIBIL score: 700+ preferred','Form 16 / salary slips required']],['💼 Self-Employed',['Age: 21–65 years','Business in profit for 3 years','ITR for last 2–3 years','CIBIL score: 680+ preferred','Business continuity proof']],['✈️ NRI',['Indian passport or OCI card','Min 6 months abroad employment','NRE / NRO bank account','POA allowed for documentation','100% online processing available']]]} />}
        {page === 'lap'              && <ProductPage product={{ key:'lap', name:'Loan Against Property', headline:'Unlock the Hidden Value of Your Property.', desc:'Your property has untapped value. Use it to grow your business, fund education, or handle any major financial requirement — at home loan rates, not personal loan rates.' }} stats={[['8.50%','Starting Rate'],['60%','Max LTV'],['15 Yrs','Max Tenure']]} tableRows={[['SBI LAP','9.00% – 10.50%','0.35% + GST','15 Years','60%'],['HDFC Bank LAP','9.50% – 11.00%','0.5% + GST','15 Years','55%'],['ICICI Bank LAP','9.75% – 11.25%','0.5% + GST','15 Years','55%'],['Bajaj Finserv','8.50% – 11.50%','0.5% + GST','20 Years','60%']]} />}
        {page === 'balance-transfer' && <ProductPage product={{ key:'balance-transfer', name:'Balance Transfer', headline:'Switch Banks. Save Lakhs. It\'s That Simple.', desc:'If your current home loan rate is above 8.5%, you could be overpaying lakhs in interest. Transfer to a better lender and immediately lower your EMI or tenure.' }} stats={[['₹8L+','Typical Savings'],['7 Days','Transfer Time'],['70+','Lender Options']]} tableRows={[['SBI BT','7.70% – 8.05%','0.35% + GST','30 Years','90%','Top Pick'],['HDFC Bank','7.65% – 8.20%','0.5% + GST','30 Years','90%'],['LIC HFL BT','7.50% – 8.10%','0.25% + GST','30 Years','90%']]} />}
        {page === 'construction'     && <ProductPage product={{ key:'construction', name:'Construction Loan', headline:'Build Your Dream Home, Your Way.', desc:'Finance the construction of your home stage by stage. Disbursals linked to construction progress mean you only pay interest on what you use.' }} stats={[['7.90%','Starting Rate'],['25 Yrs','Max Tenure'],['75%','Max LTV']]} />}
        {page === 'plot-loan'        && <ProductPage product={{ key:'plot-loan', name:'Plot Loan', headline:'Own Your Land in Delhi NCR.', desc:'Finance your residential plot purchase across Delhi, Noida, Gurgaon, Ghaziabad and surrounding NCR areas.' }} stats={[['8.00%','Starting Rate'],['15 Yrs','Max Tenure'],['75%','Max LTV']]} />}
        {page === 'nri-loan'         && <ProductPage product={{ key:'nri-loan', name:'NRI Home Loan', headline:'Buy Your Dream Home in India. 100% Online.', desc:'We specialise in NRI home loans with dedicated remote-only processing. No India travel required. From London to Singapore to Dubai — we\'ve done it all.' }} stats={[['7.80%','Starting Rate'],['30 Yrs','Max Tenure'],['80%','Max LTV']]} />}
        {page === 'topup-loan'       && <ProductPage product={{ key:'topup-loan', name:'Top Up Loan', headline:'Extra Funds at Home Loan Rates.', desc:'Already have a home loan with us or another lender? Get additional funds at home loan interest rates — far cheaper than personal loans or credit cards.' }} stats={[['8.10%','Starting Rate'],['20 Yrs','Max Tenure'],['75%','Max LTV']]} />}
        {page === 'repair-loan'      && <ProductPage product={{ key:'repair-loan', name:'Home Repair Loan', headline:'Renovate, Repair or Extend Your Home.', desc:'From a full home renovation to bathroom repair to an additional floor — finance your home improvement goals with simple, affordable EMIs.' }} stats={[['8.50%','Starting Rate'],['15 Yrs','Max Tenure'],['80%','Max LTV']]} />}
        {page === 'tools'            && <PageTools />}
        {page === 'about'            && <PageAbout />}
      </main>

      <ContactSection />
      <Footer />
      <PopupModal />
      <ScheduleModal />
      <ThankYouModal />
    </>
  );
}
