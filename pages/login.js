import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';

export default function Login() {
  const router = useRouter();
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(['','','','','','']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const otpRefs = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => { return () => { if (timerRef.current) clearInterval(timerRef.current); }; }, []);

  const startCooldown = (secs=60) => {
    setCooldown(secs);
    timerRef.current = setInterval(() => {
      setCooldown((c) => { if(c<=1){ clearInterval(timerRef.current); return 0; } return c-1; });
    }, 1000);
  };

  const sendOtp = async (e) => {
    e?.preventDefault();
    setError('');
    const clean = phone.replace(/\D/g,'').replace(/^91/,'').slice(0,10);
    if(!/^[6-9]\d{9}$/.test(clean)){ setError('Enter a valid 10-digit Indian mobile number.'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/send-otp',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:clean})});
      const data = await res.json();
      if(!res.ok){ setError(data.error||'Failed to send OTP'); if(data.waitSeconds) startCooldown(data.waitSeconds); return; }
      setStep('otp'); startCooldown(60);
      if(data.devOtp){ setOtp(String(data.devOtp).split('')); }
    } catch { setError('Network error. Check your connection.'); }
    finally { setLoading(false); }
  };

  const handleOtpChange = (i, v) => {
    if(!/^\d?$/.test(v)) return;
    const n=[...otp]; n[i]=v; setOtp(n);
    if(v&&i<5) otpRefs.current[i+1]?.focus();
    if(n.every((d)=>d)&&n.join('').length===6) verifyOtp(n.join(''));
  };

  const handleOtpKeyDown = (i,e) => { if(e.key==='Backspace'&&!otp[i]&&i>0) otpRefs.current[i-1]?.focus(); };

  const handleOtpPaste = (e) => {
    const p=e.clipboardData.getData('text').replace(/\D/g,'').slice(0,6);
    if(p.length===6){ setOtp(p.split('')); otpRefs.current[5]?.focus(); setTimeout(()=>verifyOtp(p),100); }
  };

  const verifyOtp = async (code) => {
    setError(''); setLoading(true);
    try {
      const clean=phone.replace(/\D/g,'').replace(/^91/,'').slice(0,10);
      const res=await fetch('/api/auth/verify-otp',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'include',body:JSON.stringify({phone:clean,otp:code})});
      const data=await res.json();
      if(!res.ok){ setError(data.error||'Invalid OTP'); setOtp(['','','','','','']); otpRefs.current[0]?.focus(); return; }
      const next=router.query.next;
      router.push(next&&next.startsWith('/dashboard')?next:data.redirect||'/dashboard/customer');
    } catch { setError('Network error. Try again.'); }
    finally { setLoading(false); }
  };

  const handleVerifySubmit = (e) => { e?.preventDefault(); const code=otp.join(''); if(code.length!==6){setError('Enter all 6 digits');return;} verifyOtp(code); };

  return (
    <>
      <Head><title>Login - SmilingLoans</title><meta name="viewport" content="width=device-width,initial-scale=1"/></Head>
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-indigo-50 flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-blue-600 rounded-2xl shadow-lg mb-3">
              <span className="text-white font-black text-xl">SL</span>
            </div>
            <h1 className="text-2xl font-black text-gray-900">SmilingLoans</h1>
            <p className="text-sm text-gray-500 mt-1">{step==='phone'?'Enter your mobile number to continue':'OTP sent to +91 '+phone.replace(/\D/g,'').replace(/^91/,'').slice(0,10)}</p>
          </div>
          <div className="bg-white rounded-2xl shadow-xl border border-gray-100 p-6">
            {step==='phone'&&(
              <form onSubmit={sendOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1.5">Mobile Number</label>
                  <div className="flex gap-2">
                    <div className="flex items-center bg-gray-50 border border-gray-300 rounded-lg px-3 text-sm text-gray-500 font-medium">+91</div>
                    <input type="tel" className="sl-input flex-1" placeholder="9XXXXXXXXX" value={phone} onChange={(e)=>setPhone(e.target.value.replace(/\D/g,'').slice(0,10))} maxLength={10} autoFocus inputMode="numeric"/>
                  </div>
                </div>
                {error&&<div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-lg">{error}</div>}
                <button type="submit" disabled={loading||phone.length<10} className="btn-primary w-full justify-center">
                  {loading?<><span className="spinner"/>Sending...</>:'Send OTP'}
                </button>
                <p className="text-xs text-center text-gray-400">By continuing you agree to our <a href="/privacy" className="text-blue-600 hover:underline">Privacy Policy</a></p>
              </form>
            )}
            {step==='otp'&&(
              <form onSubmit={handleVerifySubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-3 text-center">Enter 6-digit OTP</label>
                  <div className="flex gap-2 justify-center" onPaste={handleOtpPaste}>
                    {otp.map((d,i)=>(
                      <input key={i} ref={(el)=>(otpRefs.current[i]=el)} type="tel" inputMode="numeric" maxLength={1} value={d}
                        onChange={(e)=>handleOtpChange(i,e.target.value)} onKeyDown={(e)=>handleOtpKeyDown(i,e)}
                        className={'w-11 h-12 text-center text-xl font-bold border-2 rounded-xl outline-none transition-all '+(d?'border-blue-500 bg-blue-50 text-blue-700':'border-gray-300 bg-white')+' focus:border-blue-500'}
                        autoFocus={i===0}/>
                    ))}
                  </div>
                  <p className="text-xs text-center text-gray-400 mt-2">OTP valid for 5 minutes</p>
                </div>
                {error&&<div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-lg text-center">{error}</div>}
                <button type="submit" disabled={loading||otp.join('').length<6} className="btn-primary w-full justify-center">
                  {loading?<><span className="spinner"/>Verifying...</>:'Verify & Login'}
                </button>
                <div className="flex items-center justify-between text-sm">
                  <button type="button" onClick={()=>{setStep('phone');setError('');setOtp(['','','','','','']);}} className="text-gray-500 hover:text-gray-700">Change number</button>
                  <button type="button" onClick={()=>sendOtp()} disabled={cooldown>0||loading} className={'font-medium '+(cooldown>0?'text-gray-400 cursor-not-allowed':'text-blue-600 hover:underline')}>
                    {cooldown>0?'Resend in '+cooldown+'s':'Resend OTP'}
                  </button>
                </div>
              </form>
            )}
          </div>
          <div className="text-center mt-5 space-y-1">
            <p className="text-xs text-gray-400">New here? <a href="/" className="text-blue-600 hover:underline font-medium">Apply for a home loan</a></p>
            <p className="text-xs text-gray-400">Need help? <a href="tel:+919650062354" className="text-blue-600 hover:underline">+91 96500 62354</a></p>
          </div>
        </div>
      </div>
    </>
  );
}
