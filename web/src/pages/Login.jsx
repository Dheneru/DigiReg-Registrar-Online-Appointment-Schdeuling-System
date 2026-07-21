import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, Mail, User, Eye, EyeOff, Loader, ChevronRight, Zap, Calendar, FileText, BriefcaseBusiness } from 'lucide-react';
import { API_BASE } from '../config/api';

const CSS = `
  @keyframes sldL { from{opacity:0;transform:translateX(-36px)} to{opacity:1;transform:translateX(0)} }
  @keyframes sldR { from{opacity:0;transform:translateX(36px)} to{opacity:1;transform:translateX(0)} }
  @keyframes toastIn { from{opacity:0;transform:translateX(56px)} to{opacity:1;transform:translateX(0)} }
  @keyframes spin { to{transform:rotate(360deg)} }

  @keyframes fadeUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
  @keyframes shake { 0%,100%{transform:translateX(0)} 20%,60%{transform:translateX(-7px)} 40%,80%{transform:translateX(7px)} }
  .lg-left  { animation: sldL .6s cubic-bezier(.16,1,.3,1) both }
  .lg-right { animation: sldR .6s cubic-bezier(.16,1,.3,1) .1s both }

  .spin { animation: spin .8s linear infinite }
  .shake { animation: shake .35s ease both }
  .f1 { animation: fadeUp .45s ease .05s both }
  .f2 { animation: fadeUp .45s ease .13s both }
  .f3 { animation: fadeUp .45s ease .21s both }
  .f4 { animation: fadeUp .45s ease .29s both }
  .f5 { animation: fadeUp .45s ease .37s both }
  .lg-group {
    display:flex; align-items:center; width:100%; border-radius:13px; border:2px solid #e2e8f0;
    background:#fff; overflow:hidden; transition:border-color .2s,box-shadow .2s; box-sizing:border-box;
  }
  .lg-group:focus-within { border-color:#6366f1; box-shadow:0 0 0 4px rgba(99,102,241,.11); }
  .lg-group-icon {
    display:flex; align-items:center; justify-content:center; padding:0 12px 0 14px;
    color:#94a3b8; flex-shrink:0; pointer-events:none;
  }
  .lg-in {
    flex:1; padding:14px 14px 14px 0; border:none; border-radius:0;
    font-size:14px; font-family:inherit; background:transparent; color:#1e293b; outline:none;
    box-sizing:border-box; min-width:0;
  }
  .lg-pw {
    flex:1; padding:14px 0; border:none; border-radius:0;
    font-size:14px; font-family:inherit; background:transparent; color:#1e293b; outline:none;
    box-sizing:border-box; min-width:0;
  }
  .lg-eye-btn {
    display:flex; align-items:center; justify-content:center; padding:0 12px;
    background:none; border:none; cursor:pointer; color:#94a3b8; flex-shrink:0; width:auto; height:auto;
  }
  .btn-p {
    display:flex; align-items:center; justify-content:center; gap:10px; width:100%;
    padding:15px; border-radius:13px; background:linear-gradient(135deg,#4f46e5 0%,#6366f1 100%); color:#fff;
    border:none; font-weight:700; font-size:15px; font-family:inherit; cursor:pointer; letter-spacing:.01em;
    transition:all .25s; box-shadow:0 4px 14px rgba(99,102,241,.35); margin-top:4px;
  }
  .btn-p:hover:not(:disabled) { transform:translateY(-2px); box-shadow:0 8px 22px rgba(99,102,241,.45); }
  .btn-p:active:not(:disabled) { transform:translateY(0); }
  .btn-p:disabled { opacity:.65; cursor:not-allowed; }
  .role-tab {
    flex:1; padding:11px 4px; border-radius:9px; font-size:13px; font-weight:600; font-family:inherit;
    border:none; cursor:pointer; transition:all .2s; color:#64748b; background:transparent;
  }
  .role-tab.active {
    background:linear-gradient(135deg,#4f46e5,#6366f1); color:#fff;
    box-shadow:0 4px 12px rgba(99,102,241,.35);
  }
  .role-tab:hover:not(.active) { color:#4f46e5; background:#eef2ff; }

  /* ===== RESPONSIVE ===== */
  @media (max-width: 768px) {
    .lg-left { display: none !important; }
    .lg-right { flex: none !important; width: 100% !important; padding: 40px 28px !important; }
  }
  @media (max-width: 480px) {
    .lg-right { padding: 32px 16px !important; }
    .pin-box { width: 42px !important; height: 50px !important; font-size: 18px !important; }
  }
`;

const Login = () => {
  const navigate = useNavigate();
  const [role, setRole] = useState('guest');
  const [creds, setCreds] = useState({ identifier: '', password: '' });
  const [shaking, setShaking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type) => { setToast({ msg, type }); setTimeout(() => setToast(null), 4000); };

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('digireg_session') || 'null');
      if (!stored?.id || !stored?.role) return;
      if (stored.must_change_password) {
        navigate('/profile', { replace: true, state: { user: stored, forcePasswordChange: true } });
        return;
      }
      if (stored.role === 'admin') navigate('/admin', { replace: true, state: stored });
      else if (stored.role === 'registrar') navigate('/dashboard', { replace: true, state: stored });
      else navigate('/ApplicantDashboard', { replace: true, state: stored });
    } catch (_) {
      // Ignore malformed storage payloads
    }
  }, [navigate]);

  const switchRole = (r) => { setRole(r); setCreds({ identifier: '', password: '' }); setShowPw(false); };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...creds, role }),
      });
      const data = await res.json();

      if (data.success) {
        // Persist session so pages survive a browser refresh
        try {
          localStorage.setItem('digireg_session', JSON.stringify(data.user));
          localStorage.setItem('user', JSON.stringify(data.user));
          if (data.token) localStorage.setItem('token', data.token);
        } catch (_) {}
        const dbRole = data.user.role;
        if (data.user.must_change_password) {
          navigate('/profile', { state: { user: data.user, forcePasswordChange: true } });
          return;
        }
        if (dbRole === 'admin') {
          navigate('/admin', { state: data.user });
        } else if (dbRole === 'registrar') {
          navigate('/dashboard', { state: data.user });
        } else {
          const profileRes = await fetch(`${API_BASE}/auth/profile/${data.user.id}`);
          const profileData = await profileRes.json();
          const complete = profileData.success && profileData.user.contact_number && profileData.user.gender && profileData.user.birthday && profileData.user.address;
          if (!complete) {
            navigate('/profile', { state: { user: data.user, isFirstLogin: true } });
          } else {
            navigate('/ApplicantDashboard', { state: { user: data.user, runIntro: true } });
          }
        }
      } else {
        setShaking(true);
        setTimeout(() => setShaking(false), 400);
        showToast(data.message || 'Invalid credentials.', 'error');
      }
    } catch {
      showToast('Server connection failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const idPlaceholder = role === 'student' ? 'Student ID' : role === 'employee' ? 'Employee ID' : 'Email Address';
  const idType = role === 'student' ? 'text' : role === 'employee' ? 'text' : 'email';
  const IdIcon = role === 'student' || role === 'employee' ? User : Mail;

  const features = [
    { icon: <Zap size={18} color="#10b981"/>, title: 'Instant Booking', desc: 'Real-time availability for all registrar services.' },
    { icon: <Calendar size={18} color="#818cf8"/>, title: 'Easy Scheduling', desc: 'Pick a date and time that works best for you.' },
    { icon: <FileText size={18} color="#f59e0b"/>, title: 'Request Documents', desc: 'Transcripts, certifications, and more — online.' },
  ];

  return (
    <div style={{ display:'flex', height:'100vh', width:'100vw', overflow:'hidden', fontFamily:"'Inter',system-ui,sans-serif" }}>
      <style>{CSS}</style>

      {/* Toast */}
      {toast && (
        <div style={{
          position:'fixed', top:20, right:20, zIndex:9999,
          background: toast.type==='error' ? '#fff1f2' : '#f0fdf4',
          border: `1.5px solid ${toast.type==='error' ? '#fecaca' : '#bbf7d0'}`,
          color: toast.type==='error' ? '#b91c1c' : '#065f46',
          borderRadius:13, padding:'13px 18px', maxWidth:320, fontSize:13, fontWeight:600,
          boxShadow:'0 8px 30px rgba(0,0,0,.12)', animation:'toastIn .3s ease both',
          display:'flex', alignItems:'center', gap:10,
        }}>
          <span style={{fontSize:16}}>{toast.type==='error' ? '✕' : '✓'}</span>
          {toast.msg}
        </div>
      )}

      {/* LEFT PANEL */}
      <div className="lg-left" style={{
        flex:1, position:'relative', display:'flex', alignItems:'center', justifyContent:'center',
        padding:'60px 48px', color:'#fff', overflow:'hidden',
        background:'linear-gradient(155deg,#0f0c29 0%,#1a1040 50%,#141e30 100%)',
      }}>
        {/* Blobs */}
        <div style={{position:'absolute',inset:0,overflow:'hidden',pointerEvents:'none'}}>
          <div style={{position:'absolute',top:'-70px',right:'-70px',width:280,height:280,borderRadius:'50%',background:'rgba(99,102,241,.22)',filter:'blur(60px)'}} />
          <div style={{position:'absolute',bottom:'-50px',left:'-40px',width:220,height:220,borderRadius:'50%',background:'rgba(16,185,129,.16)',filter:'blur(50px)'}} />
          <div style={{position:'absolute',top:'45%',left:'25%',width:140,height:140,borderRadius:'50%',background:'rgba(139,92,246,.13)',filter:'blur(40px)'}} />
        </div>

        {/* Main left content */}
        <div style={{maxWidth:440,zIndex:2,position:'relative'}}>
          <div style={{display:'inline-flex',alignItems:'center',gap:8,padding:'7px 14px',borderRadius:100,background:'rgba(255,255,255,.1)',border:'1px solid rgba(255,255,255,.18)',fontSize:12,fontWeight:600,marginBottom:28,color:'rgba(255,255,255,.85)'}}>
            <ShieldCheck size={14} color="#10b981"/>
            Secure Academic Portal
          </div>
          <h1 style={{fontSize:42,fontWeight:900,lineHeight:1.1,marginBottom:16,color:'#fff'}}>
            Effortless <span style={{color:'#818cf8'}}>Scheduling</span> for modern universities.
          </h1>
          <p style={{fontSize:15,color:'rgba(255,255,255,.6)',lineHeight:1.7,marginBottom:36,margin:'0 0 36px'}}>
            Access the Registrar Online Appointment System. Secure, fast, and organized booking for students and staff.
          </p>
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            {features.map((f,i) => (
              <div key={i} style={{display:'flex',alignItems:'center',gap:13,padding:'12px 14px',borderRadius:13,background:'rgba(255,255,255,.06)',border:'1px solid rgba(255,255,255,.1)'}}>
                <div style={{width:36,height:36,borderRadius:10,background:'rgba(255,255,255,.1)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                  {f.icon}
                </div>
                <div>
                  <div style={{fontSize:13,fontWeight:700,color:'#fff',marginBottom:2}}>{f.title}</div>
                  <div style={{fontSize:12,color:'rgba(255,255,255,.5)'}}>{f.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* RIGHT PANEL */}
      <div className="lg-right" style={{
        flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
        padding:'40px', background:'#fafbff', position:'relative', overflowY:'auto',
      }}>
        <div style={{width:'100%',maxWidth:420}}>

          {/* Header */}
          <div className="f1" style={{marginBottom:28}}>
            <h2 style={{fontSize:28,fontWeight:800,color:'#1e293b',margin:'0 0 6px'}}>Welcome back</h2>
            <p style={{fontSize:14,color:'#64748b',margin:0}}>Sign in to your account to continue</p>
          </div>

          {/* Role Tabs */}
          <div className="f2" style={{display:'flex',gap:4,background:'#f1f5f9',padding:4,borderRadius:12,marginBottom:22}}>
            {[
              { key:'employee', label:'Employee', icon:<BriefcaseBusiness size={13}/> },
              { key:'student',  label:'Student',  icon:<User size={13}/> },
              { key:'guest',    label:'Guest',    icon:<Mail size={13}/> },
            ].map(t => (
              <button key={t.key} className={`role-tab${role===t.key?' active':''}`} onClick={()=>switchRole(t.key)}>
                <span style={{display:'flex',alignItems:'center',justifyContent:'center',gap:5}}>
                  {t.icon}{t.label}
                </span>
              </button>
            ))}
          </div>

          {/* Form */}
          <form onSubmit={handleLogin} className={shaking ? 'shake' : ''} style={{display:'flex',flexDirection:'column',gap:13}}>

            {/* Identifier */}
            <div className="f3">
              <div className="lg-group">
                <span className="lg-group-icon"><IdIcon size={16}/></span>
                <input
                  className="lg-in"
                  type={idType}
                  placeholder={idPlaceholder}
                  required
                  value={creds.identifier}
                  onChange={e => setCreds({...creds, identifier: e.target.value})}
                />
              </div>
            </div>

            {/* Password */}
            <div className="f4">
              <div className="lg-group">
                <span className="lg-group-icon"><Lock size={16}/></span>
                <input
                  className="lg-pw"
                  type={showPw ? 'text' : 'password'}
                  placeholder="Password"
                  required
                  value={creds.password}
                  onChange={e => setCreds({...creds, password: e.target.value})}
                />
                <button type="button" className="lg-eye-btn" onClick={() => setShowPw(!showPw)}>
                  {showPw ? <EyeOff size={16}/> : <Eye size={16}/>}
                </button>
              </div>
            </div>

            {/* Forgot */}
            <div className="f4" style={{textAlign:'right',marginTop:-4}}>
              <span
                onClick={() => navigate('/reset-password')}
                style={{fontSize:13,fontWeight:600,color:'#6366f1',cursor:'pointer'}}
              >
                Forgot password?
              </span>
            </div>

            {/* Submit */}
            <div className="f5">
              <button type="submit" disabled={loading} className="btn-p">
                {loading
                  ? <><Loader size={15} className="spin"/> Signing in...</>
                  : <>Sign In <ChevronRight size={16}/></>
                }
              </button>
            </div>
          </form>

          {/* Footer */}
          <p className="f5" style={{textAlign:'center',marginTop:22,fontSize:14,color:'#64748b'}}>
            New here?{' '}
            <span onClick={() => navigate('/signup')} style={{color:'#6366f1',fontWeight:700,cursor:'pointer'}}>
              Create a guest account
            </span>
          </p>
        </div>

        <footer style={{position:'absolute',bottom:20,fontSize:12,color:'#94a3b8'}}>
          &copy; {new Date().getFullYear()} University of Pangasinan Inc. All rights reserved.
        </footer>
      </div>
    </div>
  );
};

export default Login;
