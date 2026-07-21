import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, Mail, User, ArrowLeft, Eye, EyeOff, CheckCircle, XCircle, Loader } from 'lucide-react';
import { API_BASE } from '../config/api';

const CSS = `
  @keyframes fadeUp { from{opacity:0;transform:translateY(22px)} to{opacity:1;transform:translateY(0)} }
  @keyframes sldR { from{opacity:0;transform:translateX(36px)} to{opacity:1;transform:translateX(0)} }
  @keyframes sldL { from{opacity:0;transform:translateX(-36px)} to{opacity:1;transform:translateX(0)} }
  @keyframes toastIn { from{opacity:0;transform:translateX(56px)} to{opacity:1;transform:translateX(0)} }
  @keyframes spin { to{transform:rotate(360deg)} }
  @keyframes progFill { from{width:0%} to{width:100%} }
  @keyframes popIn { 0%{transform:scale(.5);opacity:0} 70%{transform:scale(1.08)} 100%{transform:scale(1);opacity:1} }
  @keyframes pulse { 0%{transform:scale(1);opacity:.6} 100%{transform:scale(1.55);opacity:0} }

  .rp-left  { animation: sldL .6s cubic-bezier(.16,1,.3,1) both }
  .rp-right { animation: sldR .6s cubic-bezier(.16,1,.3,1) .1s both }
  .sf { animation: sldR .26s cubic-bezier(.16,1,.3,1) both }
  .sb { animation: sldL .26s cubic-bezier(.16,1,.3,1) both }

  .spin { animation: spin .8s linear infinite }
  .rp-group {
    display:flex; align-items:center; width:100%; border-radius:13px; border:2px solid #e2e8f0;
    background:#fff; overflow:hidden; transition:border-color .2s,box-shadow .2s; box-sizing:border-box;
  }
  .rp-group:focus-within { border-color:#6366f1; box-shadow:0 0 0 4px rgba(99,102,241,.11); }
  .rp-group-icon {
    display:flex; align-items:center; justify-content:center; padding:0 12px 0 14px;
    color:#94a3b8; flex-shrink:0; pointer-events:none;
  }
  .rp-in {
    flex:1; padding:14px 16px 14px 0; border:none; border-radius:0;
    font-size:14px; font-family:inherit; background:transparent; color:#1e293b; outline:none;
    box-sizing:border-box; min-width:0;
  }
  .rp-pw {
    flex:1; padding:14px 0; border:none; border-radius:0;
    font-size:14px; font-family:inherit; background:transparent; color:#1e293b; outline:none;
    box-sizing:border-box; min-width:0;
  }
  .rp-sel {
    flex:1; padding:14px 16px 14px 0; border:none; border-radius:0;
    font-size:14px; font-family:inherit; background:transparent; color:#1e293b; outline:none; cursor:pointer;
    box-sizing:border-box; -webkit-appearance:none; appearance:none; min-width:0;
  }
  .rp-eye-btn {
    display:flex; align-items:center; justify-content:center; padding:0 12px;
    background:none; border:none; cursor:pointer; color:#94a3b8; flex-shrink:0; width:auto; height:auto;
  }
  .btn-p {
    display:flex; align-items:center; justify-content:center; gap:10px; width:100%;
    padding:15px; border-radius:13px; background:linear-gradient(135deg,#4f46e5 0%,#6366f1 100%); color:#fff;
    border:none; font-weight:700; font-size:15px; font-family:inherit; cursor:pointer; letter-spacing:.01em;
    transition:all .25s; box-shadow:0 4px 14px rgba(99,102,241,.35); margin-top:8px;
  }
  .btn-p:hover:not(:disabled) { transform:translateY(-2px); box-shadow:0 8px 22px rgba(99,102,241,.45); }
  .btn-p:active:not(:disabled) { transform:translateY(0); }
  .btn-p:disabled { opacity:.65; cursor:not-allowed; }
  .btn-g {
    display:flex; align-items:center; justify-content:center; gap:8px; width:100%;
    padding:13px; border-radius:13px; background:transparent; color:#64748b;
    border:2px solid #e2e8f0; font-weight:600; font-size:14px; font-family:inherit; cursor:pointer;
    transition:all .2s; margin-top:4px;
  }
  .btn-g:hover { border-color:#c7d2fe; color:#6366f1; background:#f5f7ff; }
  .pin-box {
    width:50px; height:58px; border-radius:13px; border:2px solid #e2e8f0;
    font-size:21px; font-weight:700; font-family:inherit; text-align:center; color:#1e293b;
    background:#fff; outline:none; caret-color:transparent;
    transition:border-color .2s,box-shadow .2s,transform .15s,background .2s;
  }
  .pin-box:focus { border-color:#6366f1; box-shadow:0 0 0 4px rgba(99,102,241,.11); transform:scale(1.05); }
  .pin-box.v { border-color:#10b981; background:#f0fdf4; color:#065f46; }

  /* ===== RESPONSIVE ===== */
  @media (max-width: 768px) {
    .rp-left { display: none !important; }
    .rp-right { flex: none !important; width: 100% !important; padding: 40px 28px !important; }
  }
  @media (max-width: 480px) {
    .rp-right { padding: 32px 16px !important; }
    .pin-box { width: 42px !important; height: 50px !important; font-size: 18px !important; }
  }
`;

const ResetPassword = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [animDir, setAnimDir] = useState('f');
  const [role, setRole] = useState('student');
  const [email, setEmail] = useState('');
  const [pinDigits, setPinDigits] = useState(['','','','','','']);
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConf, setShowConf] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [reqId, setReqId] = useState(null);
  const [done, setDone] = useState(false);
  const refs = useRef([]);

  const pwStrength = (p) => {
    if (!p) return { w: '0%', c: '#e2e8f0', t: '' };
    if (p.length < 8) return { w: '25%', c: '#ef4444', t: 'Too short' };
    if (/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/.test(p)) return { w: '100%', c: '#10b981', t: 'Strong' };
    return { w: '35%', c: '#f59e0b', t: 'Weak' };
  };
  const str = pwStrength(newPw);

  const showToast = (msg, type) => { setToast({ msg, type }); setTimeout(() => setToast(null), 4000); };

  const goTo = (t) => {
    setAnimDir(t > step ? 'f' : 'b');
    setTimeout(() => setStep(t), 10);
  };

  const onPinChange = (i, v) => {
    const d = v.replace(/\D/g, '').slice(-1);
    const n = [...pinDigits]; n[i] = d; setPinDigits(n);
    if (d && i < 5) refs.current[i + 1]?.focus();
  };
  const onPinKey = (i, e) => {
    if (e.key === 'Backspace' && !pinDigits[i] && i > 0) refs.current[i - 1]?.focus();
    if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus();
    if (e.key === 'ArrowRight' && i < 5) refs.current[i + 1]?.focus();
  };
  const onPinPaste = (e) => {
    e.preventDefault();
    const p = e.clipboardData.getData('text').replace(/\D/g,'').slice(0,6);
    const n = ['','','','','','']; for (let i=0;i<p.length;i++) n[i]=p[i];
    setPinDigits(n); refs.current[Math.min(p.length,5)]?.focus();
  };

  const sendPin = async (e) => {
    e.preventDefault();
    if (!email) { showToast('Please enter your email address.','error'); return; }
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/auth/request-reset-pin`,{
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ role, identifier: email, email }),
      });
      const d = await r.json();
      if (d.success) { setReqId(d.requestId); showToast('PIN sent! Check your email.','success'); setTimeout(() => goTo(2), 800); }
      else showToast(d.message,'error');
    } catch { showToast('Server connection failed.','error'); }
    finally { setLoading(false); }
  };

  const verifyPin = async (e) => {
    e.preventDefault();
    const pin = pinDigits.join('');
    if (pin.length !== 6) { showToast('Enter the complete 6-digit PIN.','error'); refs.current[0]?.focus(); return; }
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/auth/verify-pin`,{
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ requestId: reqId, pin }),
      });
      const d = await r.json();
      if (d.success) { showToast('PIN verified!','success'); setTimeout(() => goTo(3), 600); }
      else { showToast(d.message,'error'); setPinDigits(['','','','','','']); refs.current[0]?.focus(); }
    } catch { showToast('Server connection failed.','error'); }
    finally { setLoading(false); }
  };

  const resetPw = async (e) => {
    e.preventDefault();
    if (!/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/.test(newPw)) { showToast('Password must be alphanumeric and include letters and numbers.','error'); return; }
    if (newPw.length < 8) { showToast('Password must be at least 8 characters.','error'); return; }
    if (newPw !== confirmPw) { showToast('Passwords do not match.','error'); return; }
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/auth/reset-password`,{
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ requestId: reqId, newPassword: newPw }),
      });
      const d = await r.json();
      if (d.success) { setDone(true); setTimeout(() => navigate('/'), 3200); }
      else showToast(d.message,'error');
    } catch { showToast('Server connection failed.','error'); }
    finally { setLoading(false); }
  };

  const titles = [
    { h: 'Forgot Password?', s: 'Enter your email to receive a verification PIN', b: 'Step 1 of 3' },
    { h: 'Enter Your PIN', s: email ? `We sent a 6-digit PIN to ${email}` : 'Enter the PIN sent to your email', b: 'Step 2 of 3' },
    { h: 'New Password', s: 'Create a strong password for your account', b: 'Step 3 of 3' },
  ];
  const meta = titles[step - 1];

  return (
    <div style={{ display:'flex', height:'100vh', width:'100vw', overflow:'hidden', fontFamily:"'Inter',system-ui,sans-serif" }}>
      <style>{CSS}</style>

      {/* Toast */}
      {toast && (
        <div style={{ position:'fixed', top:22, right:22, zIndex:9999, display:'flex', alignItems:'center', gap:11,
          padding:'13px 18px', borderRadius:13,
          background: toast.type==='error' ? '#fef2f2' : '#f0fdf4',
          border: `1.5px solid ${toast.type==='error' ? '#fecaca' : '#bbf7d0'}`,
          boxShadow:'0 8px 28px rgba(0,0,0,.12)', animation:'toastIn .3s cubic-bezier(.16,1,.3,1) both', maxWidth:370 }}>
          {toast.type==='error'
            ? <XCircle size={19} color="#ef4444" style={{flexShrink:0}} />
            : <CheckCircle size={19} color="#10b981" style={{flexShrink:0}} />}
          <span style={{ fontSize:13.5, fontWeight:600, color: toast.type==='error'?'#991b1b':'#065f46', lineHeight:1.4 }}>{toast.msg}</span>
        </div>
      )}

      {/* ───── LEFT PANEL ───── */}
      <div className="rp-left" style={{ flex:1, background:'linear-gradient(155deg,#0f0c29,#1a1040,#141e30)',
        display:'flex', alignItems:'center', justifyContent:'center', padding:'52px 44px',
        position:'relative', overflow:'hidden', color:'#fff' }}>

        {/* blobs */}
        <div style={{position:'absolute',inset:0,overflow:'hidden',pointerEvents:'none'}}>
          <div style={{position:'absolute',top:'-70px',right:'-70px',width:260,height:260,borderRadius:'50%',background:'rgba(99,102,241,.22)',filter:'blur(55px)'}} />
          <div style={{position:'absolute',bottom:'-50px',left:'-40px',width:210,height:210,borderRadius:'50%',background:'rgba(16,185,129,.16)',filter:'blur(48px)'}} />
          <div style={{position:'absolute',top:'45%',left:'22%',width:130,height:130,borderRadius:'50%',background:'rgba(139,92,246,.13)',filter:'blur(38px)'}} />
        </div>

        <div style={{position:'relative',zIndex:2,maxWidth:380}}>
          {/* badge */}
          <div style={{display:'inline-flex',alignItems:'center',gap:7,padding:'5px 13px',borderRadius:100,background:'rgba(99,102,241,.2)',border:'1px solid rgba(99,102,241,.35)',marginBottom:24}}>
            <div style={{width:5,height:5,borderRadius:'50%',background:'#818cf8'}} />
            <span style={{fontSize:11,fontWeight:700,color:'rgba(255,255,255,.78)',letterSpacing:'.05em'}}>ACCOUNT RECOVERY</span>
          </div>

          <h1 style={{fontSize:36,fontWeight:900,lineHeight:1.1,color:'#fff',marginBottom:14}}>
            Regain access to<br/>
            <span style={{background:'linear-gradient(135deg,#818cf8,#a78bfa)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>your account</span>
          </h1>
          <p style={{fontSize:14,color:'rgba(255,255,255,.48)',lineHeight:1.72,marginBottom:38}}>
            {step===1 ? "We'll send a secure PIN to your email to verify your identity before resetting."
              : step===2 ? "Enter the 6-digit PIN sent to your email to continue the recovery process."
              : "Almost there — set a new strong password to secure your account."}
          </p>

          {/* step tracker */}
          <div>
            <div style={{display:'flex',alignItems:'center',marginBottom:10}}>
              {[1,2,3].map((s,i) => (
                <React.Fragment key={s}>
                  <div style={{ width:32,height:32,borderRadius:'50%',flexShrink:0,position:'relative',
                    background:step>s?'linear-gradient(135deg,#10b981,#059669)':step===s?'linear-gradient(135deg,#6366f1,#8b5cf6)':'rgba(255,255,255,.1)',
                    display:'flex',alignItems:'center',justifyContent:'center',fontSize:13,fontWeight:700,color:'#fff',
                    boxShadow:step===s?'0 0 0 5px rgba(99,102,241,.24)':'none',transition:'all .4s' }}>
                    {step>s?'✓':s}
                    {step===s && <div style={{position:'absolute',inset:-4,borderRadius:'50%',border:'2px solid rgba(99,102,241,.4)',animation:'pulse 1.5s ease-out infinite'}} />}
                  </div>
                  {i<2 && <div style={{flex:1,height:2,margin:'0 5px',transition:'all .4s',
                    background:step>i+1?'linear-gradient(90deg,#10b981,#059669)':'rgba(255,255,255,.11)'}} />}
                </React.Fragment>
              ))}
            </div>
            <div style={{display:'flex',justifyContent:'space-between',paddingLeft:5,paddingRight:3}}>
              {['Send PIN','Verify','Reset'].map((l,i) => (
                <span key={i} style={{fontSize:11,fontWeight:step===i+1?700:500,letterSpacing:'.01em',transition:'all .3s',
                  color:step>i+1?'#34d399':step===i+1?'#a5b4fc':'rgba(255,255,255,.28)'}}>{l}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ───── RIGHT PANEL ───── */}
      <div className="rp-right" style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'40px', background:'#fafbff', overflowY:'auto' }}>
        <div style={{width:'100%',maxWidth:410}}>

          {done ? (
            <div style={{textAlign:'center',animation:'fadeUp .5s ease both'}}>
              <div style={{width:86,height:86,borderRadius:'50%',background:'linear-gradient(135deg,#10b981,#059669)',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 22px',animation:'popIn .5s cubic-bezier(.16,1,.3,1) both',boxShadow:'0 18px 38px rgba(16,185,129,.3)'}}>
                <CheckCircle size={40} color="#fff" />
              </div>
              <h2 style={{fontSize:25,fontWeight:800,color:'#1e293b',marginBottom:9}}>Password Reset!</h2>
              <p style={{fontSize:14,color:'#64748b',lineHeight:1.6,marginBottom:26}}>Your password has been updated. Redirecting to login…</p>
              <div style={{height:4,borderRadius:2,background:'#e2e8f0',overflow:'hidden'}}>
                <div style={{height:'100%',background:'linear-gradient(90deg,#10b981,#059669)',borderRadius:2,animation:'progFill 3.2s linear both'}} />
              </div>
            </div>
          ) : (
            <>
              {/* header */}
              <div style={{marginBottom:28,animation:'fadeUp .45s ease .1s both'}}>
                <div style={{display:'inline-block',padding:'3px 11px',borderRadius:7,background:'#eef2ff',marginBottom:11}}>
                  <span style={{fontSize:11,fontWeight:700,color:'#6366f1',letterSpacing:'.04em'}}>{meta.b}</span>
                </div>
                <h2 style={{fontSize:26,fontWeight:800,color:'#1e293b',marginBottom:5}}>{meta.h}</h2>
                <p style={{fontSize:14,color:'#64748b',lineHeight:1.5,margin:0}}>{meta.s}</p>
              </div>

              <div className={animDir === 'f' ? 'sf' : 'sb'} key={step}>

                {/* STEP 1 */}
                {step===1 && (
                  <form onSubmit={sendPin} style={{display:'flex',flexDirection:'column',gap:13}}>
                    <div className="rp-group">
                      <span className="rp-group-icon"><User size={16}/></span>
                      <select className="rp-sel" value={role} onChange={e=>setRole(e.target.value)}>
                        <option value="student">Student</option>
                        <option value="guest">Guest</option>
                        <option value="admin">Admin</option>
                        <option value="registrar">Registrar</option>
                      </select>
                    </div>
                    <div className="rp-group">
                      <span className="rp-group-icon"><Mail size={16}/></span>
                      <input className="rp-in" type="email" required placeholder="Registered email address" value={email} onChange={e=>setEmail(e.target.value)} />
                    </div>
                    <div style={{padding:'12px 14px',borderRadius:12,background:'#f8faff',border:'1.5px solid #dde3ff',display:'flex',gap:9,alignItems:'flex-start'}}>
                      <ShieldCheck size={14} color="#6366f1" style={{flexShrink:0,marginTop:1}} />
                      <p style={{fontSize:13,color:'#4338ca',lineHeight:1.5,margin:0}}>
                        A <strong>6-digit PIN</strong> will be sent to your email. Valid for <strong>15 minutes</strong>.
                      </p>
                    </div>
                    <button type="submit" disabled={loading} className="btn-p">
                      {loading ? <><Loader size={15} className="spin" /> Sending...</> : <>Send PIN <span style={{fontSize:17}}>→</span></>}
                    </button>
                  </form>
                )}

                {/* STEP 2 */}
                {step===2 && (
                  <form onSubmit={verifyPin} style={{display:'flex',flexDirection:'column',gap:15}}>
                    <div>
                      <p style={{fontSize:13,color:'#64748b',marginBottom:13,textAlign:'center'}}>Sent to <strong style={{color:'#1e293b'}}>{email}</strong></p>
                      <div style={{display:'flex',gap:7,justifyContent:'center'}}>
                        {pinDigits.map((d,i) => (
                          <input key={i} ref={el=>refs.current[i]=el}
                            className={`pin-box${d?' v':''}`}
                            type="text" inputMode="numeric" maxLength={1}
                            value={d} onChange={e=>onPinChange(i,e.target.value)}
                            onKeyDown={e=>onPinKey(i,e)}
                            onPaste={i===0?onPinPaste:undefined} />
                        ))}
                      </div>
                    </div>
                    <div style={{padding:'11px 13px',borderRadius:11,background:'#f0fdf4',border:'1.5px solid #bbf7d0',display:'flex',gap:8,alignItems:'center'}}>
                      <Mail size={13} color="#10b981" style={{flexShrink:0}} />
                      <p style={{fontSize:12,color:'#065f46',margin:0,lineHeight:1.5}}>Check inbox and spam. PIN expires in 15 minutes.</p>
                    </div>
                    <button type="submit" disabled={loading||pinDigits.join('').length!==6} className="btn-p">
                      {loading ? <><Loader size={15} className="spin" /> Verifying...</> : <>Verify PIN <span style={{fontSize:17}}>→</span></>}
                    </button>
                    <button type="button" onClick={()=>goTo(1)} className="btn-g"><ArrowLeft size={14}/> Back</button>
                  </form>
                )}

                {/* STEP 3 */}
                {step===3 && (
                  <form onSubmit={resetPw} style={{display:'flex',flexDirection:'column',gap:13}}>
                    <div>
                      <div className="rp-group">
                        <span className="rp-group-icon"><Lock size={16}/></span>
                        <input className="rp-pw" type={showNew?'text':'password'} required placeholder="New password" value={newPw} onChange={e=>setNewPw(e.target.value)} />
                        <button type="button" onClick={()=>setShowNew(!showNew)} className="rp-eye-btn">
                          {showNew?<EyeOff size={16}/>:<Eye size={16}/>}
                        </button>
                      </div>
                      {newPw && (
                        <div style={{marginTop:7}}>
                          <div style={{height:3,background:'#e2e8f0',borderRadius:3,overflow:'hidden'}}>
                            <div style={{height:'100%',width:str.w,background:str.c,borderRadius:3,transition:'width .4s,background .3s'}}/>
                          </div>
                          <div style={{display:'flex',justifyContent:'flex-end',marginTop:3}}>
                            <span style={{fontSize:11,fontWeight:700,color:str.c}}>{str.t}</span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="rp-group">
                      <span className="rp-group-icon"><Lock size={16}/></span>
                      <input className="rp-pw" type={showConf?'text':'password'} required placeholder="Confirm new password" value={confirmPw} onChange={e=>setConfirmPw(e.target.value)} />
                      {confirmPw && newPw && (
                        <span style={{display:'flex',alignItems:'center',paddingRight:6,pointerEvents:'none'}}>
                          {newPw===confirmPw?<CheckCircle size={14} color="#10b981"/>:<XCircle size={14} color="#ef4444"/>}
                        </span>
                      )}
                      <button type="button" onClick={()=>setShowConf(!showConf)} className="rp-eye-btn">
                        {showConf?<EyeOff size={16}/>:<Eye size={16}/>}
                      </button>
                    </div>

                    {/* checklist */}
                    <div style={{padding:'11px 13px',borderRadius:11,background:'#fafafa',border:'1.5px solid #e2e8f0'}}>
                      {[
                        { l:'At least 8 characters', ok: newPw.length>=8 },
                        { l:'Contains letters and numbers only', ok: /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]+$/.test(newPw) },
                        { l:'Passwords match', ok: !!newPw && newPw===confirmPw },
                      ].map((r,i) => (
                        <div key={i} style={{display:'flex',alignItems:'center',gap:7,padding:'3px 0'}}>
                          <div style={{width:15,height:15,borderRadius:'50%',background:r.ok?'#10b981':'#e2e8f0',display:'flex',alignItems:'center',justifyContent:'center',transition:'all .25s',flexShrink:0}}>
                            {r.ok && <span style={{color:'#fff',fontSize:9,lineHeight:1,fontWeight:700}}>✓</span>}
                          </div>
                          <span style={{fontSize:12,fontWeight:r.ok?600:400,color:r.ok?'#065f46':'#94a3b8',transition:'all .25s'}}>{r.l}</span>
                        </div>
                      ))}
                    </div>

                    <button type="submit" disabled={loading} className="btn-p">
                      {loading?<><Loader size={15} className="spin"/> Resetting…</>:<>Reset Password <span style={{fontSize:17}}>→</span></>}
                    </button>
                  </form>
                )}
              </div>

              <p style={{textAlign:'center',marginTop:26,fontSize:13,color:'#94a3b8',animation:'fadeUp .5s ease .3s both'}}>
                <span onClick={()=>navigate('/')} style={{color:'#6366f1',fontWeight:600,cursor:'pointer',display:'inline-flex',alignItems:'center',gap:4}}>
                  <ArrowLeft size={13}/> Back to Login
                </span>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;
