import React, { useState, createContext, useContext, useEffect } from 'react';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import { LayoutDashboard, FilePlus, UserCircle, LogOut, Menu, AlertCircle } from 'lucide-react';
import '../pages/ApplicantDashboard.css';

const SidebarContext = createContext({});
export const useSidebar = () => useContext(SidebarContext);

const isProfileComplete = (user) => {
  if (!user) return false;
  return !!(user.contact_number && user.gender && user.birthday && user.address);
};

const StudentLayout = () => {
  const navigate = useNavigate();
  const { state, pathname } = useLocation();

  // Resolve currentUser from nav state or localStorage fallback
  const navState = state && typeof state === 'object' ? state : {};
  const userFromState = navState.user && typeof navState.user === 'object'
    ? navState.user
    : (Object.keys(navState).length && navState.id ? navState : null);
  const currentUser = userFromState || JSON.parse(localStorage.getItem('user') || '{}');

  const [profileWarning, setProfileWarning] = useState(false);

  // Persist user so it survives refreshes
  useEffect(() => {
    if (currentUser && currentUser.id) {
      localStorage.setItem('user', JSON.stringify(currentUser));
    }
  }, [currentUser?.id]);

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 900);
  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth <= 900;
      setIsMobile(mobile);
      // When switching to desktop, restore sidebar
      if (!mobile) setSideCollapsed(false);
      else setSideCollapsed(true);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [sideCollapsed, setSideCollapsed] = useState(
    () => window.innerWidth <= 900 || localStorage.getItem('sidebarCollapsed') === 'true'
  );
  const [hasInteracted, setHasInteracted] = useState(false);
  const [signOutModal, setSignOutModal] = useState(false);

  const toggleSidebar = () => {
    setHasInteracted(true);
    setSideCollapsed(c => {
      const next = !c;
      if (!isMobile) localStorage.setItem('sidebarCollapsed', String(next));
      return next;
    });
  };

  const isActive = path => pathname === path || pathname.toLowerCase() === path.toLowerCase();

  return (
    <SidebarContext.Provider value={{ sideCollapsed, toggleSidebar, currentUser }}>
      <div className="student-layout">
        {/* Mobile overlay behind sidebar */}
        {isMobile && !sideCollapsed && (
          <div className="student-sidebarOverlay" onClick={toggleSidebar} />
        )}
        {/* ── PERSISTENT SIDEBAR ── */}
        <aside className={`student-sidebar${sideCollapsed ? ' collapsed' : ''}${hasInteracted ? ' animate' : ''}`}>
          <div className="student-sidebarBrand">
            <img
              src="/logo.png"
              alt="DigiReg Logo"
              style={{ width: '72px', height: '72px', borderRadius: '10px', objectFit: 'contain' }}
            />
            <p className="student-sidebarSub">Student Portal</p>
          </div>

          <nav className="student-sideNav">
            <div className="student-navGroupLabel">Main Menu</div>
            <button
              className={isActive('/ApplicantDashboard') ? 'student-navItemActive' : 'student-navItem'}
              title="Dashboard"
              onClick={() => navigate('/ApplicantDashboard', { state: { user: currentUser } })}
            >
              <LayoutDashboard size={18} />
              <span className="student-navText"> Dashboard</span>
            </button>
            <button
              className={isActive('/book') ? 'student-navItemActive' : 'student-navItem'}
              title="Request Document"
              onClick={() => {
                if (!isProfileComplete(currentUser)) {
                  setProfileWarning(true);
                  setTimeout(() => setProfileWarning(false), 4000);
                  return;
                }
                navigate('/book', { state: { user: currentUser } });
              }}
            >
              <FilePlus size={18} />
              <span className="student-navText"> Request Document</span>
            </button>

            <div className="student-navGroupLabel">Account</div>
            <button
              className="student-navItem"
              title="My Profile"
              onClick={() => navigate('/profile', { state: { user: currentUser, isFirstLogin: false } })}
            >
              <UserCircle size={18} />
              <span className="student-navText"> My Profile</span>
            </button>

            <div className="student-sidebarBottom">
              <button
                className="student-navItemLogout"
                title="Sign Out"
                onClick={() => setSignOutModal(true)}
              >
                <LogOut size={18} />
                <span className="student-navText"> Sign Out</span>
              </button>
            </div>
          </nav>
        </aside>

        {/* ── PAGE CONTENT (swaps without remounting sidebar) ── */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <Outlet />
        </div>
      </div>

      {/* ── PROFILE INCOMPLETE WARNING ── */}
      {profileWarning && (
        <div style={{
          position: 'fixed', bottom: '28px', left: '50%', transform: 'translateX(-50%)',
          zIndex: 99999, background: '#1e293b', color: '#fff',
          padding: '16px 24px', borderRadius: '14px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
          display: 'flex', alignItems: 'center', gap: '12px',
          fontSize: '0.93rem', fontWeight: 600, maxWidth: '420px', width: '90%'
        }}>
          <AlertCircle size={20} color="#f59e0b" style={{flexShrink: 0}} />
          <span style={{flex: 1}}>Please complete your profile before booking.
            <span style={{color: '#f59e0b', cursor: 'pointer', marginLeft: 6}}
              onClick={() => { setProfileWarning(false); navigate('/profile', { state: { user: currentUser } }); }}>
              Go to Profile →
            </span>
          </span>
          <button onClick={() => setProfileWarning(false)}
            style={{background:'none',border:'none',color:'#94a3b8',cursor:'pointer',padding:'2px',width:'auto',height:'auto',flexShrink:0,lineHeight:1}}>✕</button>
        </div>
      )}

      {/* ── SIGN OUT MODAL ── */}
      {signOutModal && (
        <div className="student-overlay">
          <div className="student-signOutModal">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <LogOut color="#ef4444" size={20} />
              </div>
              <p className="student-modalTitle">Sign Out</p>
            </div>
            <p className="student-modalSubtitle">Are you sure you want to sign out of your account?</p>
            <div className="student-modalActions" style={{ marginTop: 20 }}>
              <button onClick={() => setSignOutModal(false)} className="student-modalBtnSecondary">Cancel</button>
              <button onClick={() => { setSignOutModal(false); localStorage.removeItem('digireg_session'); localStorage.removeItem('user'); localStorage.removeItem('token'); navigate('/'); }} className="student-modalBtnDanger">Sign Out</button>
            </div>
          </div>
        </div>
      )}
    </SidebarContext.Provider>
  );
};

export default StudentLayout;
