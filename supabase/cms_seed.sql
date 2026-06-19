-- ============================================================
-- SMILINGLOANS CMS — Full website content seed
-- Run this in Supabase SQL Editor AFTER schema.sql
-- Every field here is editable from Admin → Website CMS tab
-- ============================================================

-- Clear existing and re-seed with complete set
DELETE FROM website_content;

INSERT INTO website_content (section, field_key, field_value, field_type, sort_order) VALUES

-- ── SEO ──────────────────────────────────────────────────────
('seo','title','SmilingLoans — Best Home Loan Rates in Delhi NCR','text',1),
('seo','description','Compare home loan rates from 70+ lenders. Zero commission. 48-hour sanction. Delhi NCRs most trusted home loan advisor.','text',2),
('seo','og_image','','image_url',3),
('seo','keywords','home loan delhi ncr, best home loan rate, hdfc home loan, sbi home loan, loan against property','text',4),

-- ── NAVBAR ───────────────────────────────────────────────────
('navbar','login_btn_text','Login / Track','text',1),
('navbar','apply_btn_text','Apply Now →','text',2),

-- ── HERO ─────────────────────────────────────────────────────
('hero','badge_text','Delhi NCRs Most Trusted Loan Partner','text',1),
('hero','title_line1','Get the Best Home Loan Rate','text',2),
('hero','title_highlight','Zero Commission','text',3),
('hero','subtitle','We compare 70+ lenders so you get the perfect rate. Free. Fast. Trusted.','text',4),
('hero','primary_cta_text','Apply for Free →','text',5),
('hero','secondary_cta_text','Schedule a Call','text',6),
('hero','stat_1_number','70+','text',7),
('hero','stat_1_label','Lenders Compared','text',8),
('hero','stat_2_number','₹0','text',9),
('hero','stat_2_label','Commission from Customer','text',10),
('hero','stat_3_number','500+','text',11),
('hero','stat_3_label','Loans Disbursed','text',12),
('hero','stat_4_number','5★','text',13),
('hero','stat_4_label','Customer Rating','text',14),
('hero','form_card_title','Get Your Free Rate Analysis','text',15),
('hero','guarantee_text','No spam · Your data is safe · Zero cost','text',16),

-- ── FEATURES STRIP ───────────────────────────────────────────
('features','item_1_icon','⚡','text',1),
('features','item_1_title','48-Hour Sanction','text',2),
('features','item_1_sub','For straightforward profiles','text',3),
('features','item_2_icon','💰','text',4),
('features','item_2_title','₹0 Charges','text',5),
('features','item_2_sub','Zero fees from customers','text',6),
('features','item_3_icon','🏦','text',7),
('features','item_3_title','70+ Lenders','text',8),
('features','item_3_sub','Best rate guaranteed','text',9),
('features','item_4_icon','🛡️','text',10),
('features','item_4_title','RBI Registered DSA','text',11),
('features','item_4_sub','Fully compliant and safe','text',12),

-- ── HOW IT WORKS ─────────────────────────────────────────────
('how','eyebrow','How It Works','text',1),
('how','title','From enquiry to keys — in 4 simple steps.','text',2),
('how','step_1_title','Share Your Requirements','text',3),
('how','step_1_desc','Tell us your income, property, and what you are looking for. Takes under 3 minutes online or on a call.','text',4),
('how','step_2_title','We Compare and Match','text',5),
('how','step_2_desc','Our engine compares 70+ lenders and recommends the best 3-5 options tailored to your exact profile.','text',6),
('how','step_3_title','Documents and Sanction','text',7),
('how','step_3_desc','Your dedicated advisor collects docs, files the application, and delivers sanction within 48 hours.','text',8),
('how','step_4_title','Disbursal and Celebration 🎉','text',9),
('how','step_4_desc','Loan disbursed to builder or seller. You move into your new home. We celebrate together.','text',10),

-- ── EMI BAND ─────────────────────────────────────────────────
('emi_band','eyebrow','Planning Tools','text',1),
('emi_band','title','Know your EMI before you even apply.','text',2),
('emi_band','desc','Use our calculator suite to plan your home loan with complete clarity — EMI, affordability, down payment, and balance transfer savings.','text',3),
('emi_band','cta_text','Open All 4 Calculators →','text',4),

-- ── TESTIMONIALS ─────────────────────────────────────────────
('testimonials','eyebrow','Success Stories','text',1),
('testimonials','title','Real families. Real savings.','text',2),
('testimonials','t1_name','Rajesh Kumar','text',3),
('testimonials','t1_location','Dwarka, New Delhi','text',4),
('testimonials','t1_tag','✓ ₹65L Home Loan — HDFC Bank','text',5),
('testimonials','t1_text','Getting 8.4% from my own bank. SmilingLoans found 7.65% from HDFC for me. On a ₹65 lakh loan for 25 years, thats nearly ₹10 lakh saved. The whole thing happened in 4 days. Completely blown away.','text',6),
('testimonials','t1_initials','RK','text',7),
('testimonials','t2_name','Priya Sharma','text',8),
('testimonials','t2_location','London, UK (Property: Noida Sector 62)','text',9),
('testimonials','t2_tag','✓ ₹85L NRI Loan — Axis Bank','text',10),
('testimonials','t2_text','NRI home loan from London sounded incredibly complex. My advisor handled everything remotely — documents, legal, registration. I did not travel to India even once. Genuinely seamless experience.','text',11),
('testimonials','t2_initials','PS','text',12),
('testimonials','t3_name','Anita Gupta','text',13),
('testimonials','t3_location','Indirapuram, Ghaziabad','text',14),
('testimonials','t3_tag','✓ Balance Transfer — SBI','text',15),
('testimonials','t3_text','Had a loan running at 9.2% from an old NBFC. SmilingLoans transferred it to SBI at 7.30%. My EMI dropped by ₹6,400 per month. Completely life-changing.','text',16),
('testimonials','t3_initials','AG','text',17),

-- ── BANK MATCH SECTION ────────────────────────────────────────
('bank_match','eyebrow','New Feature','text',1),
('bank_match','title','Find Your Perfect Bank in 60 Seconds','text',2),
('bank_match','desc','Not sure which bank will approve you or give you the best rate? Answer 5 quick questions and we will tell you exactly which 3 lenders to target — and why they will say yes to you.','text',3),
('bank_match','cta_text','Start 5-Question Quiz →','text',4),
('bank_match','sample_label','SAMPLE RESULT FOR YOUR PROFILE','text',5),
('bank_match','result_1_bank','HDFC Bank — 7.65%','text',6),
('bank_match','result_1_sub','Best match — fastest approval','text',7),
('bank_match','result_1_pct','96%','text',8),
('bank_match','result_2_bank','SBI — 7.70%','text',9),
('bank_match','result_2_sub','Govt. bank, strong approval odds','text',10),
('bank_match','result_2_pct','91%','text',11),
('bank_match','result_3_bank','Axis Bank — 7.75%','text',12),
('bank_match','result_3_sub','Fast processing, good service','text',13),
('bank_match','result_3_pct','87%','text',14),

-- ── FAQ ──────────────────────────────────────────────────────
('faq','eyebrow','Common Questions','text',1),
('faq','title','Questions we hear every day.','text',2),
('faq','q1','How does SmilingLoans work?','text',3),
('faq','a1','SmilingLoans is a registered loan advisor (DSA) that helps you identify and apply for the right home loan from our network of 70+ lenders. We assess your profile, compare lender offers, and guide you through the entire process — from application to disbursal. We are registered with our lending partners and operate in full compliance with RBI guidelines.','text',4),
('faq','q2','How is SmilingLoans different from going to a bank directly?','text',5),
('faq','a2','When you go to one bank, you get that banks offer — take it or leave it. With SmilingLoans, you get offers from 70+ lenders simultaneously, a professional to negotiate on your behalf, faster processing, and expert guidance on exactly which product suits your situation.','text',6),
('faq','q3','How fast can I get my loan sanctioned?','text',7),
('faq','a3','For straightforward profiles (salaried, clear title, good CIBIL), we achieve sanction in 24–48 hours. Self-employed profiles or complex property documents may take 3–5 working days. From sanction to disbursal typically takes another 5–10 working days.','text',8),
('faq','q4','Will applying affect my CIBIL score?','text',9),
('faq','a4','No. Your eligibility check with us is a soft inquiry that has zero impact on your credit score. A hard inquiry only happens when we file the actual loan application with a lender — and we do that strategically.','text',10),
('faq','q5','Which areas of Delhi NCR do you serve?','text',11),
('faq','a5','We serve all of Delhi NCR — all Delhi zones, Noida, Greater Noida, Ghaziabad, Indirapuram, Vaishali, Gurugram, Faridabad, Sonipat, Meerut, Hapur, and surrounding NCR districts in Haryana, UP, and Rajasthan.','text',12),
('faq','q6','What documents do I need to get started?','text',13),
('faq','a6','To start, just your Aadhaar, PAN, income proof (salary slips or ITR), and 6 months bank statements. Property documents come in later once you have selected your lender.','text',14),

-- ── CONTACT ──────────────────────────────────────────────────
('contact','section_title','Ready to Get Your Best Loan Rate?','text',1),
('contact','section_desc','Talk to a real advisor. No chatbots, no wait times. We are here Mon–Sat, 9AM to 8PM.','text',2),
('contact','phone','+91 9650062354','text',3),
('contact','whatsapp_number','919650062354','text',4),
('contact','email','info@smilingloans.in','text',5),
('contact','address','Delhi NCR, India','text',6),
('contact','working_hours','Mon-Sat: 9AM to 8PM','text',7),
('contact','form_title','Send us a Message','text',8),
('contact','form_desc','We will get back to you within 2 hours.','text',9),

-- ── ABOUT ────────────────────────────────────────────────────
('about','hero_eyebrow','Our Story','text',1),
('about','hero_title','We Started SmilingLoans Because Home Loans Were Broken.','text',2),
('about','hero_desc','In 2020, our founders went through the painful, opaque process of getting a home loan. That experience became our purpose.','text',3),
('about','stat_lenders','70+','text',4),
('about','stat_families','500+','text',5),
('about','stat_hours','48 Hrs','text',6),
('about','founded','2020','text',7),
('about','mission_title','Make every home loan transparent, fast, and fair.','text',8),
('about','mission_desc','Every Indian family deserves to know exactly what loan they are getting, why they are getting it, and what it will cost — without surprises.','text',9),
('about','founder_quote','Every family deserves the best home loan — not just whoever walks into the right bank on the right day.','text',10),
('about','founder_name','Tarang Goel','text',11),
('about','founder_role','Founder, SmilingLoans','text',12),
('about','team_1_name','Tarang Goel','text',13),
('about','team_1_role','Founder & CEO','text',14),
('about','team_1_desc','23+ years across Housing Finance, Construction Finance, and Retail Mortgage. Held leadership roles at HSBC, ABN AMRO, Citi, Standard Chartered, DCB Bank, and SMFG Housing Finance.','text',15),
('about','team_2_name','Divik Goel','text',16),
('about','team_2_role','Co-Founder','text',17),
('about','team_2_desc','Description coming soon.','text',18),

-- ── FOOTER ───────────────────────────────────────────────────
('footer','description','Delhi NCRs trusted home loan broker. Compare 70+ lenders at zero cost.','text',1),
('footer','copyright','© 2026 SmilingLoans. All rights reserved.','text',2),
('footer','badge_1','RBI Compliant DSA','text',3),
('footer','badge_2','ISO 27001','text',4),
('footer','badge_3','IRDAI Registered','text',5),

-- ── HOME LOAN PRODUCT PAGE ────────────────────────────────────
('product_home_loan','headline','Lowest Home Loan Rates in Delhi NCR — Guaranteed.','text',1),
('product_home_loan','desc','We compare offers from SBI, HDFC, ICICI, Axis, and 66+ more lenders. Our advisors negotiate on your behalf to get you the best possible rate for your exact profile.','text',2),
('product_home_loan','stat_1_val','7.10%','text',3),
('product_home_loan','stat_1_label','Lowest Rate','text',4),
('product_home_loan','stat_2_val','30 Yrs','text',5),
('product_home_loan','stat_2_label','Max Tenure','text',6),
('product_home_loan','stat_3_val','90%','text',7),
('product_home_loan','stat_3_label','Max LTV','text',8),
('product_home_loan','rate_updated','June 2026','text',9),
('product_home_loan','rate_disclaimer','*Rates are indicative as of June 2026. Get your personalized quote from our advisor.','text',10),

-- ── LAP PRODUCT PAGE ─────────────────────────────────────────
('product_lap','headline','Unlock the Hidden Value of Your Property.','text',1),
('product_lap','desc','Your property has untapped value. Use it to grow your business, fund education, or handle any major financial requirement — at home loan rates, not personal loan rates.','text',2),

-- ── BALANCE TRANSFER PAGE ─────────────────────────────────────
('product_bt','headline','Switch Banks. Save Lakhs. It is That Simple.','text',1),
('product_bt','desc','If your current home loan rate is above 8.5%, you could be overpaying lakhs in interest. Transfer to a better lender and immediately lower your EMI or tenure.','text',2),

-- ── POPUP MODAL ──────────────────────────────────────────────
('popup','title_line1','Get Your'),
('popup','title_highlight','Best Rate'),
('popup','title_line2','in 24 Hours.','text',3),
('popup','subtitle','Free. No hidden charges. Ever.','text',4),
('popup','form_title','Free Loan Consultation','text',5),
('popup','form_desc','Our advisor will analyse your profile and share the best 3 lender options — usually within 2 hours.','text',6),
('popup','cta_text','Get My Free Analysis →','text',7);
