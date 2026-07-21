import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserPlus, Mail, Lock, User, Eye, EyeOff, CheckCircle, XCircle, Loader, ShieldCheck, ArrowLeft } from 'lucide-react';
import { API_BASE } from '../config/api';

const EMAIL_REGEX = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d@]{8,}$/;
const NAME_MIN_LENGTH = 3;
const NAME_MAX_LENGTH = 50;
const EXTENSION_MIN_LENGTH = 3;
const EXTENSION_MAX_LENGTH = 5;

const CSS = `
  @keyframes fadeUp { from{opacity:0;transform:translateY(22px)} to{opacity:1;transform:translateY(0)} }
  @keyframes sldR { from{opacity:0;transform:translateX(36px)} to{opacity:1;transform:translateX(0)} }
  @keyframes sldL { from{opacity:0;transform:translateX(-36px)} to{opacity:1;transform:translateX(0)} }
  @keyframes toastIn { from{opacity:0;transform:translateX(56px)} to{opacity:1;transform:translateX(0)} }
  @keyframes spin { to{transform:rotate(360deg)} }
  @keyframes popIn { 0%{transform:scale(.5);opacity:0} 70%{transform:scale(1.08)} 100%{transform:scale(1);opacity:1} }

  @keyframes shimmer { 0%{background-position:-200%} 100%{background-position:200%} }
  .sg-left { animation: sldL .6s cubic-bezier(.16,1,.3,1) both }
  .sg-right { animation: sldR .6s cubic-bezier(.16,1,.3,1) .1s both }

  .spin { animation: spin .8s linear infinite }
  .f1 { animation: fadeUp .45s ease .05s both }
  .f2 { animation: fadeUp .45s ease .12s both }
  .f3 { animation: fadeUp .45s ease .19s both }
  .f4 { animation: fadeUp .45s ease .26s both }
  .f5 { animation: fadeUp .45s ease .33s both }
  .sg-group {
    display:flex; align-items:center; width:100%; border-radius:13px; border:2px solid #e2e8f0;
    background:#fff; overflow:hidden; transition:border-color .2s,box-shadow .2s; box-sizing:border-box;
  }
  .sg-group:focus-within { border-color:#6366f1; box-shadow:0 0 0 4px rgba(99,102,241,.1); }
  .sg-group.err { border-color:#ef4444; }
  .sg-group.err:focus-within { border-color:#ef4444; box-shadow:0 0 0 4px rgba(239,68,68,.1); }
  .sg-group-icon {
    display:flex; align-items:center; justify-content:center; padding:0 11px 0 13px;
    color:#94a3b8; flex-shrink:0; pointer-events:none;
  }
  .sg-in {
    flex:1; padding:13px 14px 13px 0; border:none; border-radius:0;
    font-size:14px; font-family:inherit; background:transparent; color:#1e293b; outline:none;
    box-sizing:border-box; min-width:0;
  }
  .sg-in-plain {
    width:100%; padding:13px 14px; border-radius:13px; border:2px solid #e2e8f0;
    font-size:14px; font-family:inherit; background:#fff; color:#1e293b; outline:none;
    transition:border-color .2s,box-shadow .2s; box-sizing:border-box;
  }
  .sg-in-plain:focus { border-color:#6366f1; box-shadow:0 0 0 4px rgba(99,102,241,.1); }
  .sg-in-plain.err { border-color:#ef4444; }
  .sg-pw {
    flex:1; padding:13px 0; border:none; border-radius:0;
    font-size:14px; font-family:inherit; background:transparent; color:#1e293b; outline:none;
    box-sizing:border-box; min-width:0;
  }
  .sg-eye-btn {
    display:flex; align-items:center; justify-content:center; padding:0 12px;
    background:none; border:none; cursor:pointer; color:#94a3b8; flex-shrink:0; width:auto; height:auto;
  }
  .btn-p {
    display:flex; align-items:center; justify-content:center; gap:10px; width:100%;
    padding:15px; border-radius:13px; background:linear-gradient(135deg,#4f46e5,#6366f1); color:#fff;
    border:none; font-weight:700; font-size:15px; font-family:inherit; cursor:pointer;
    transition:all .25s; box-shadow:0 4px 14px rgba(99,102,241,.35); margin-top:8px; letter-spacing:.01em;
  }
  .btn-p:hover:not(:disabled) { transform:translateY(-2px); box-shadow:0 8px 22px rgba(99,102,241,.45); }
  .btn-p:active:not(:disabled) { transform:translateY(0); }
  .btn-p:disabled { opacity:.65; cursor:not-allowed; }
  .btn-sec {
    display:flex; align-items:center; justify-content:center; gap:8px;
    padding:11px 18px; border-radius:11px; background:transparent; color:#6366f1;
    border:none; font-weight:600; font-size:13px; font-family:inherit; cursor:pointer;
    transition:all .2s;
  }
  .btn-sec:hover { background:#eef2ff; }
  .btn-sec:disabled { opacity:.5; cursor:not-allowed; }
  .pin-box {
    width:50px; height:58px; border-radius:13px; border:2px solid #e2e8f0;
    font-size:22px; font-weight:700; font-family:inherit; text-align:center; color:#1e293b;
    background:#fff; outline:none; caret-color:transparent;
    transition:border-color .2s,box-shadow .2s,transform .15s,background .2s;
  }
  .pin-box:focus { border-color:#6366f1; box-shadow:0 0 0 4px rgba(99,102,241,.11); transform:scale(1.05); }
  .pin-box.v { border-color:#10b981; background:#f0fdf4; color:#065f46; }

  /* ===== RESPONSIVE ===== */
  @media (max-width: 768px) {
    .sg-left { display: none !important; }
    .sg-right { flex: none !important; width: 100% !important; padding: 36px 28px !important; }
  }
  @media (max-width: 480px) {
    .sg-right { padding: 28px 16px !important; }
    .pin-box { width: 42px !important; height: 50px !important; font-size: 18px !important; }
  }
`;

const Field = ({ name, placeholder, type='text', icon, half=false, noIcon=false, form, errors, touched, onChange, onBlur, maxLength }) => (
  <div style={{position:'relative',flex:half?1:undefined}}>
    {!noIcon && icon ? (
      <div className={`sg-group${errors[name]&&touched[name]?' err':''}`}>
        <span className="sg-group-icon">{React.cloneElement(icon, { size:16 })}</span>
        <input
          name={name} type={type} placeholder={placeholder}
          className="sg-in"
          maxLength={maxLength}
          value={form[name]} onChange={onChange} onBlur={onBlur}
        />
      </div>
    ) : (
      <input
        name={name} type={type} placeholder={placeholder}
        className={`sg-in-plain${errors[name]&&touched[name]?' err':''}`}
        maxLength={maxLength}
        value={form[name]} onChange={onChange} onBlur={onBlur}
      />
    )}
    {(errors[name] && touched[name]) || maxLength ? (
      <div style={{position:'absolute',bottom:-18,left:0,right:0,display:'flex',justifyContent:'space-between',gap:8}}>
        <span style={{fontSize:11,fontWeight:600,color:'#ef4444',whiteSpace:'nowrap',visibility:errors[name] && touched[name] ? 'visible' : 'hidden'}}>
          {errors[name] || ''}
        </span>
        {maxLength ? (
          <span style={{marginLeft:'auto',fontSize:11,fontWeight:600,color:'#64748b'}}>{(form[name] || '').length}/{maxLength}</span>
        ) : null}
      </div>
    ) : null}
  </div>
);

const Signup = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ first_name:'', middle_name:'', last_name:'', extension_name:'', email:'', password:'' });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [pinModal, setPinModal] = useState(false);
  const [pinDigits, setPinDigits] = useState(['','','','','','']);
  const [verifying, setVerifying] = useState(false);
  const [pinErr, setPinErr] = useState('');
  const [pinSent, setPinSent] = useState(false);
  const [done, setDone] = useState(false);
  const pinRefs = React.useRef([]);

  const pwStr = (p) => {
    if (!p) return { w:'0%', c:'#e2e8f0', t:'' };
    if (p.length < 8) return { w:'25%', c:'#ef4444', t:'Too short' };
    if (PASSWORD_REGEX.test(p)) return { w:'100%', c:'#10b981', t:'Strong' };
    return { w:'55%', c:'#f59e0b', t:'Fair' };
  };
  const str = pwStr(form.password);

  const showToast = (msg, type) => { setToast({ msg, type }); setTimeout(() => setToast(null), 4500); };
  const normalizeEmail = (value) => (value || '').trim().toLowerCase();

  const checkEmailInUse = async (email) => {
    const normalized = normalizeEmail(email);
    const response = await fetch(`${API_BASE}/auth/check-email?email=${encodeURIComponent(normalized)}`);
    const data = await response.json();
    return Boolean(data.exists);
  };

  const validate = (name, val) => {
    const trimmed = val?.trim() || '';

    if (name === 'first_name' || name === 'last_name') {
      if (!trimmed) return `${name === 'first_name' ? 'First' : 'Last'} name is required`;
      if (trimmed.length < NAME_MIN_LENGTH || trimmed.length > NAME_MAX_LENGTH) {
        return `Must be ${NAME_MIN_LENGTH}-${NAME_MAX_LENGTH} characters`;
      }
      if (!/^[a-zA-Z\s.\-]+$/.test(trimmed)) return 'Only letters, spaces, . and - allowed';
    }
    if (name === 'middle_name') {
      if (trimmed) {
        if (trimmed.length < NAME_MIN_LENGTH || trimmed.length > NAME_MAX_LENGTH) {
          return `Must be ${NAME_MIN_LENGTH}-${NAME_MAX_LENGTH} characters`;
        }
        if (!/^[a-zA-Z\s.\-]+$/.test(trimmed)) return 'Only letters, spaces, . and - allowed';
      }
    }
    if (name === 'extension_name') {
      if (trimmed) {
        if (trimmed.length < EXTENSION_MIN_LENGTH || trimmed.length > EXTENSION_MAX_LENGTH) {
          return `Must be ${EXTENSION_MIN_LENGTH}-${EXTENSION_MAX_LENGTH} characters`;
        }
        if (!/^[a-zA-Z\s.\-]+$/.test(trimmed)) return 'Only letters, spaces, . and - allowed';
      }
    }
    if (name === 'email') {
      if (!val?.trim()) return 'Email is required';
      if (!EMAIL_REGEX.test(normalizeEmail(val))) return 'Enter a valid email (letters, numbers, ., _, and - only)';
    }
    if (name === 'password') {
      if (!val?.trim()) return 'Password is required';
      if (val.length < 8) return 'At least 8 characters required';
      if (!PASSWORD_REGEX.test(val)) return 'Use letters, numbers, and @ only (must include at least 1 letter and 1 number)';
    }
    return '';
  };

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm({ ...form, [name]: value });
    if (touched[name]) setErrors({ ...errors, [name]: validate(name, value) });
  };

  const onBlur = async (e) => {
    const { name, value } = e.target;
    const nextError = validate(name, value);
    setTouched({ ...touched, [name]: true });
    setErrors({ ...errors, [name]: nextError });

    if (name === 'email' && !nextError) {
      try {
        setCheckingEmail(true);
        const emailExists = await checkEmailInUse(value);
        if (emailExists) {
          setErrors(prev => ({ ...prev, email: 'Email is already in use' }));
        }
      } catch {
        // Keep UX smooth; backend will still enforce duplicate checks.
      } finally {
        setCheckingEmail(false);
      }
    }
  };

  const validateAll = () => {
    const e = {};
    Object.keys(form).forEach(k => { e[k] = validate(k, form[k]); });
    setErrors(e);
    setTouched({ first_name:true, middle_name:true, last_name:true, extension_name:true, email:true, password:true });
    return Object.values(e).every(v => !v);
  };

  const requestPin = async () => {
    if (!form.email || !form.first_name) { showToast('Please fill in your name and email first.','error'); return; }
    const emailErr = validate('email', form.email);
    if (emailErr) { showToast(emailErr, 'error'); return; }
    setLoading(true);
    try {
      const emailExists = await checkEmailInUse(form.email);
      if (emailExists) {
        setErrors(prev => ({ ...prev, email: 'Email is already in use' }));
        setTouched(prev => ({ ...prev, email: true }));
        showToast('Email is already in use', 'error');
        return;
      }

      const r = await fetch(`${API_BASE}/auth/request-email-verification-pin`,{
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ email: normalizeEmail(form.email), first_name: form.first_name }),
      });
      const d = await r.json();
      if (d.success) {
        setPinSent(true);
        setPinErr('');

        // Defense/demo fallback: backend can return debugPin in non-production.
        // Auto-fill it so registration can continue even when inbox delivery lags.
        const debugPin = String(d?.debugPin || '').trim();
        if (/^\d{6}$/.test(debugPin)) {
          setPinDigits(debugPin.split(''));
          showToast('Email delayed? Demo PIN auto-filled.', 'success');
        }
      }
      else showToast(d.message,'error');
    } catch { showToast('Failed to send PIN.','error'); }
    finally { setLoading(false); }
  };

  const onPinChange = (i, v) => {
    const d = v.replace(/\D/g,'').slice(-1);
    const n = [...pinDigits]; n[i] = d; setPinDigits(n);
    if (d && i < 5) pinRefs.current[i+1]?.focus();
  };
  const onPinKey = (i, e) => {
    if (e.key==='Backspace'&&!pinDigits[i]&&i>0) pinRefs.current[i-1]?.focus();
    if (e.key==='ArrowLeft'&&i>0) pinRefs.current[i-1]?.focus();
    if (e.key==='ArrowRight'&&i<5) pinRefs.current[i+1]?.focus();
  };
  const onPinPaste = (e) => {
    e.preventDefault();
    const p = e.clipboardData.getData('text').replace(/\D/g,'').slice(0,6);
    const n=['','','','','','']; for(let i=0;i<p.length;i++) n[i]=p[i];
    setPinDigits(n); pinRefs.current[Math.min(p.length,5)]?.focus();
  };

  const verifyAndRegister = async () => {
    const pin = pinDigits.join('');
    if (pin.length !== 6) { setPinErr('Enter the complete 6-digit PIN'); return; }
    setVerifying(true); setPinErr('');
    try {
      const r = await fetch(`${API_BASE}/auth/verify-email-pin`,{
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ email: normalizeEmail(form.email), pin }),
      });
      const d = await r.json();
      if (d.success && d.verified) {
        setPinModal(false);
        await completeReg();
      } else setPinErr(d.message || 'Invalid PIN');
    } catch { setPinErr('Failed to verify PIN.'); }
    finally { setVerifying(false); }
  };

  const completeReg = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API_BASE}/auth/register`,{
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ ...form, email: normalizeEmail(form.email), email_verified: true }),
      });
      const d = await r.json();
      if (d.success) { setDone(true); setTimeout(() => navigate('/'), 3500); }
      else showToast(d.message,'error');
    } catch { showToast('Server connection failed.','error'); }
    finally { setLoading(false); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateAll()) { showToast('Please fix the errors in the form.','error'); return; }
    try {
      setCheckingEmail(true);
      const emailExists = await checkEmailInUse(form.email);
      if (emailExists) {
        setErrors(prev => ({ ...prev, email: 'Email is already in use' }));
        setTouched(prev => ({ ...prev, email: true }));
        showToast('Email is already in use', 'error');
        return;
      }
    } catch {
      showToast('Unable to validate email right now. Please try again.', 'error');
      return;
    } finally {
      setCheckingEmail(false);
    }

    setPinModal(true); setPinDigits(['','','','','','']); setPinErr(''); setPinSent(false);
    requestPin();
  };

  return (
    <div style={{ display:'flex', height:'100vh', width:'100vw', overflow:'hidden', fontFamily:"'Inter',system-ui,sans-serif" }}>
      <style>{CSS}</style>

      {/* Toast */}
      {toast && (
        <div style={{ position:'fixed',top:22,right:22,zIndex:9999,display:'flex',alignItems:'center',gap:11,
          padding:'13px 18px',borderRadius:13,
          background:toast.type==='error'?'#fef2f2':'#f0fdf4',
          border:`1.5px solid ${toast.type==='error'?'#fecaca':'#bbf7d0'}`,
          boxShadow:'0 8px 28px rgba(0,0,0,.12)',animation:'toastIn .3s cubic-bezier(.16,1,.3,1) both',maxWidth:370 }}>
          {toast.type==='error'?<XCircle size={19} color="#ef4444" style={{flexShrink:0}}/>:<CheckCircle size={19} color="#10b981" style={{flexShrink:0}}/>}
          <span style={{fontSize:13.5,fontWeight:600,color:toast.type==='error'?'#991b1b':'#065f46',lineHeight:1.4}}>{toast.msg}</span>
        </div>
      )}

      {/* PIN Modal */}
      {pinModal && (
        <div style={{ position:'fixed',inset:0,background:'rgba(15,12,41,.6)',backdropFilter:'blur(6px)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:999,animation:'fadeUp .2s ease both' }}>
          <div style={{ background:'#fff',borderRadius:22,padding:'36px 32px',width:380,boxShadow:'0 30px 60px rgba(0,0,0,.2)',animation:'popIn .35s cubic-bezier(.16,1,.3,1) both',textAlign:'center',maxWidth:'90vw' }}>
            <div style={{width:58,height:58,borderRadius:16,background:'linear-gradient(135deg,#4f46e5,#6366f1)',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 18px',boxShadow:'0 8px 24px rgba(99,102,241,.3)'}}>
              <Mail size={24} color="#fff" />
            </div>
            <h3 style={{fontSize:20,fontWeight:800,color:'#1e293b',marginBottom:8}}>Verify Your Email</h3>
            <p style={{fontSize:13,color:'#64748b',marginBottom:22,lineHeight:1.6}}>
              We sent a 6-digit PIN to <strong style={{color:'#1e293b'}}>{form.email}</strong>
            </p>

            {/* PIN boxes */}
            <div style={{display:'flex',gap:7,justifyContent:'center',marginBottom:14}}>
              {pinDigits.map((d,i) => (
                <input key={i} ref={el=>pinRefs.current[i]=el}
                  className={`pin-box${d?' v':''}`}
                  type="text" inputMode="numeric" maxLength={1}
                  value={d} onChange={e=>onPinChange(i,e.target.value)}
                  onKeyDown={e=>onPinKey(i,e)}
                  onPaste={i===0?onPinPaste:undefined} autoFocus={i===0} />
              ))}
            </div>

            {pinErr && <p style={{color:'#ef4444',fontSize:13,fontWeight:600,marginBottom:12}}>{pinErr}</p>}

            <p style={{fontSize:12,color:'#94a3b8',marginBottom:22}}>Check your inbox and spam folder. Valid for 15 minutes.</p>

            <div style={{display:'flex',gap:9}}>
              <button onClick={()=>setPinModal(false)} style={{flex:1,padding:'12px',borderRadius:11,background:'#f1f5f9',color:'#64748b',border:'none',fontWeight:600,fontSize:14,fontFamily:'inherit',cursor:'pointer',transition:'all .2s'}}
                onMouseEnter={e=>e.currentTarget.style.background='#e2e8f0'}
                onMouseLeave={e=>e.currentTarget.style.background='#f1f5f9'}>
                Cancel
              </button>
              <button onClick={verifyAndRegister} disabled={verifying||pinDigits.join('').length!==6}
                className="btn-p" style={{flex:2,margin:0,padding:'12px'}}>
                {verifying?<><Loader size={15} className="spin"/> Verifying…</>:'Verify & Register'}
              </button>
            </div>

            <button onClick={requestPin} disabled={loading} className="btn-sec" style={{marginTop:12,width:'100%'}}>
              {loading?<><Loader size={13} className="spin"/> Sending…</>:'Resend PIN'}
            </button>
          </div>
        </div>
      )}

      {/* ───── LEFT PANEL ───── */}
      <div className="sg-left" style={{ flex:1, background:'linear-gradient(155deg,#0f0c29,#1a1040,#141e30)',
        display:'flex', alignItems:'center', justifyContent:'center', padding:'52px 44px',
        position:'relative', overflow:'hidden', color:'#fff' }}>

        {/* blobs */}
        <div style={{position:'absolute',inset:0,overflow:'hidden',pointerEvents:'none'}}>
          <div style={{position:'absolute',top:'-70px',right:'-70px',width:260,height:260,borderRadius:'50%',background:'rgba(99,102,241,.22)',filter:'blur(55px)'}} />
          <div style={{position:'absolute',bottom:'-50px',left:'-40px',width:210,height:210,borderRadius:'50%',background:'rgba(16,185,129,.16)',filter:'blur(48px)'}} />
          <div style={{position:'absolute',top:'45%',left:'22%',width:130,height:130,borderRadius:'50%',background:'rgba(139,92,246,.13)',filter:'blur(38px)'}} />
        </div>

        <div style={{position:'relative',zIndex:2,maxWidth:380}}>
          <div style={{display:'inline-flex',alignItems:'center',gap:7,padding:'5px 13px',borderRadius:100,background:'rgba(99,102,241,.2)',border:'1px solid rgba(99,102,241,.35)',marginBottom:24}}>
            <div style={{width:5,height:5,borderRadius:'50%',background:'#818cf8'}} />
            <span style={{fontSize:11,fontWeight:700,color:'rgba(255,255,255,.78)',letterSpacing:'.05em'}}>GUEST REGISTRATION</span>
          </div>

          <h1 style={{fontSize:36,fontWeight:900,lineHeight:1.1,color:'#fff',marginBottom:14}}>
            Join the<br/>
            <span style={{background:'linear-gradient(135deg,#818cf8,#a78bfa)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',backgroundClip:'text'}}>community</span>
          </h1>
          <p style={{fontSize:14,color:'rgba(255,255,255,.48)',lineHeight:1.72,marginBottom:36}}>
            Create your guest account to access the scheduling system. Your identity is protected by our enterprise-grade security.
          </p>

          {/* feature list */}
          <div style={{display:'flex',flexDirection:'column',gap:12}}>
            {[
              { icon:'🔒', t:'Secure registration', s:'Email verified with 6-digit PIN' },
              { icon:'📄', t:'Request documents', s:'Schedule pickups and track requests' },
              { icon:'⚡', t:'Instant access', s:'Get started in under 2 minutes' },
            ].map((f,i) => (
              <div key={i} style={{display:'flex',alignItems:'center',gap:12,padding:'10px 14px',borderRadius:12,background:'rgba(255,255,255,.05)',border:'1px solid rgba(255,255,255,.08)'}}>
                <span style={{fontSize:18,flexShrink:0}}>{f.icon}</span>
                <div>
                  <div style={{fontSize:13,fontWeight:700,color:'rgba(255,255,255,.88)',marginBottom:1}}>{f.t}</div>
                  <div style={{fontSize:12,color:'rgba(255,255,255,.4)'}}>{f.s}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ───── RIGHT PANEL ───── */}
      <div className="sg-right" style={{ flex:1.1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'36px 40px', background:'#fafbff', overflowY:'auto' }}>
        <div style={{width:'100%',maxWidth:480}}>

          {done ? (
            <div style={{textAlign:'center',animation:'fadeUp .5s ease both'}}>
              <div style={{width:86,height:86,borderRadius:'50%',background:'linear-gradient(135deg,#10b981,#059669)',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 22px',animation:'popIn .5s cubic-bezier(.16,1,.3,1) both',boxShadow:'0 18px 38px rgba(16,185,129,.3)'}}>
                <CheckCircle size={40} color="#fff" />
              </div>
              <h2 style={{fontSize:25,fontWeight:800,color:'#1e293b',marginBottom:9}}>Account Created!</h2>
              <p style={{fontSize:14,color:'#64748b',lineHeight:1.6,marginBottom:26}}>Your account is pending admin approval. Redirecting to login…</p>
            </div>
          ) : (
            <>
              <div className="f1" style={{marginBottom:26}}>
                <h2 style={{fontSize:26,fontWeight:800,color:'#1e293b',marginBottom:5}}>Create Account</h2>
                <p style={{fontSize:14,color:'#64748b',margin:0}}>Fill in your details to get started</p>
              </div>

              <form onSubmit={handleSubmit} noValidate style={{display:'flex',flexDirection:'column',gap:20}}>

                {/* Row 1: First + Middle */}
                <div className="f2" style={{display:'flex',gap:10,paddingBottom:2}}>
                  <Field name="first_name" placeholder="First Name" icon={<User/>} half maxLength={NAME_MAX_LENGTH} form={form} errors={errors} touched={touched} onChange={onChange} onBlur={onBlur} />
                  <Field name="middle_name" placeholder="Middle Name (opt.)" noIcon half maxLength={NAME_MAX_LENGTH} form={form} errors={errors} touched={touched} onChange={onChange} onBlur={onBlur} />
                </div>

                {/* Row 2: Last + Extension */}
                <div className="f2" style={{display:'flex',gap:10,paddingBottom:2}}>
                  <div style={{flex:2,position:'relative'}}>
                    <input name="last_name" placeholder="Last Name" className={`sg-in-plain${errors.last_name&&touched.last_name?' err':''}`}
                      maxLength={NAME_MAX_LENGTH}
                      value={form.last_name} onChange={onChange} onBlur={onBlur} />
                    <div style={{position:'absolute',bottom:-18,left:0,right:0,display:'flex',justifyContent:'space-between',gap:8}}>
                      <span style={{fontSize:11,fontWeight:600,color:'#ef4444',whiteSpace:'nowrap',visibility:errors.last_name&&touched.last_name ? 'visible' : 'hidden'}}>{errors.last_name || ''}</span>
                      <span style={{marginLeft:'auto',fontSize:11,fontWeight:600,color:'#64748b'}}>{(form.last_name || '').length}/{NAME_MAX_LENGTH}</span>
                    </div>
                  </div>
                  <div style={{flex:1,position:'relative'}}>
                    <input name="extension_name" placeholder="Ext (Jr/Sr)" className={`sg-in-plain${errors.extension_name&&touched.extension_name?' err':''}`}
                      maxLength={EXTENSION_MAX_LENGTH}
                      value={form.extension_name} onChange={onChange} onBlur={onBlur} />
                    <div style={{position:'absolute',bottom:-18,left:0,right:0,display:'flex',justifyContent:'space-between',gap:8}}>
                      <span style={{fontSize:11,fontWeight:600,color:'#ef4444',whiteSpace:'nowrap',visibility:errors.extension_name&&touched.extension_name ? 'visible' : 'hidden'}}>{errors.extension_name || ''}</span>
                      <span style={{marginLeft:'auto',fontSize:11,fontWeight:600,color:'#64748b'}}>{(form.extension_name || '').length}/{EXTENSION_MAX_LENGTH}</span>
                    </div>
                  </div>
                </div>

                {/* Email */}
                <div className="f3" style={{position:'relative'}}>
                  <div className={`sg-group${errors.email&&touched.email?' err':''}`}>
                    <span className="sg-group-icon"><Mail size={16}/></span>
                    <input name="email" type="email" placeholder="Email Address"
                      className="sg-in"
                      value={form.email} onChange={onChange} onBlur={onBlur} />
                  </div>
                  {checkingEmail && !errors.email && <span style={{position:'absolute',bottom:-18,left:0,fontSize:11,fontWeight:600,color:'#64748b'}}>Checking email...</span>}
                  {errors.email&&touched.email&&<span style={{position:'absolute',bottom:-18,left:0,fontSize:11,fontWeight:600,color:'#ef4444'}}>{errors.email}</span>}
                </div>

                {/* Password */}
                <div className="f4">
                  <div className={`sg-group${errors.password&&touched.password?' err':''}`}>
                    <span className="sg-group-icon"><Lock size={16}/></span>
                    <input name="password" type={showPw?'text':'password'} placeholder="Password"
                      className="sg-pw"
                      value={form.password} onChange={onChange} onBlur={onBlur} />
                    <button type="button" onClick={()=>setShowPw(!showPw)} className="sg-eye-btn">
                      {showPw?<EyeOff size={16}/>:<Eye size={16}/>}
                    </button>
                  </div>
                  {errors.password&&touched.password&&<span style={{fontSize:11,fontWeight:600,color:'#ef4444',marginTop:4,display:'block'}}>{errors.password}</span>}
                  {form.password && (
                    <div style={{marginTop:8}}>
                      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:4}}>
                        <span style={{fontSize:11,color:'#94a3b8'}}>Password strength</span>
                        <span style={{fontSize:11,fontWeight:700,color:str.c}}>{str.t}</span>
                      </div>
                      <div style={{height:4,background:'#e2e8f0',borderRadius:4,overflow:'hidden'}}>
                        <div style={{height:'100%',width:str.w,background:str.c,borderRadius:4,transition:'width .4s,background .3s'}}/>
                      </div>
                    </div>
                  )}
                </div>

                <div className="f5">
                  <button type="submit" disabled={loading} className="btn-p">
                    {loading?<><Loader size={16} className="spin"/> Processing…</>:<><UserPlus size={16}/> Create Account</>}
                  </button>
                </div>
              </form>

              <p style={{textAlign:'center',marginTop:22,fontSize:13,color:'#94a3b8',animation:'fadeUp .5s ease .4s both'}}>
                Already have an account?{' '}
                <span onClick={()=>navigate('/')} style={{color:'#6366f1',fontWeight:600,cursor:'pointer',marginLeft:3}}>Log In →</span>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Signup;
