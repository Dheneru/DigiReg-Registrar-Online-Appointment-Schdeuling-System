import React, { useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  CheckCircle, 
  AlertCircle, 
  FileText, 
  Info,
  ChevronRight,
  Menu,
  Bell,
  X,
  Mail,
  Phone,
  Smartphone
} from 'lucide-react';
import useBookViewModel from '../hooks/useBookViewModel';
import { useSidebar } from '../components';
import { API_BASE } from '../config/api';
import './Bookings.css';

const QUICK_REMINDERS = [
  { icon: '🕐', text: 'Processing takes 3-5 working days.' },
  { icon: '✅', text: 'No pending financial clearances required.' },
  { icon: '🔔', text: 'You will be notified once your document is ready for pickup.' },
  { icon: '🪪', text: 'Bring a valid ID when claiming your document.' },
  { icon: '📝', text: 'If the requestor is not present during claiming, an authorization letter is required.' },
];

const GUEST_STUDENT_ID_MAX_LENGTH = 50;
const GUEST_STUDENT_ID_FORBIDDEN_REGEX = /[\^$#&*()]/;
const GUEST_STUDENT_ID_SANITIZE_REGEX = /[\^$#&*()]/g;

const sanitizeGuestStudentId = (value = '') =>
  value.replace(GUEST_STUDENT_ID_SANITIZE_REGEX, '').slice(0, GUEST_STUDENT_ID_MAX_LENGTH);

const Bookings = () => {
  const { state } = useLocation();
  const navState = state && typeof state === 'object' ? state : {};
  const currentUser = navState.user && typeof navState.user === 'object' ? navState.user : navState;
  const navigate = useNavigate();
  const { formData, setFormData, handleSubmit, loading } = useBookViewModel();
  
  const [notification, setNotification] = useState(null);
  const [docTypes, setDocTypes] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState(new Set());
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [docFetchError, setDocFetchError] = useState(false);
  const [idPhotoFile, setIdPhotoFile] = useState(null);
  const [idPhotoPreview, setIdPhotoPreview] = useState(null);
  const isGuest = currentUser?.role === 'guest' || !currentUser?.id;

  const fetchDocTypes = useCallback((silent = false) => {
    if (!silent) {
      setLoadingDocs(true);
      setDocFetchError(false);
    }

    fetch(`${API_BASE}/appointments/document-types`, { cache: 'no-store' })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(data => {
        const next = Array.isArray(data) ? data : [];
        setDocTypes(next);
        setSelectedDocIds(prev => {
          const validIds = new Set(next.map(d => d.id));
          const filtered = [...prev].filter(id => validIds.has(id));
          return new Set(filtered);
        });
      })
      .catch(() => {
        if (!silent) {
          setDocTypes([]);
          setDocFetchError(true);
        }
      })
      .finally(() => {
        if (!silent) setLoadingDocs(false);
      });
  }, []);

  useEffect(() => {
    fetchDocTypes();
  }, [fetchDocTypes]);

  useEffect(() => {
    const pollId = setInterval(() => {
      fetchDocTypes(true);
    }, 8000);
    return () => clearInterval(pollId);
  }, [fetchDocTypes]);

  const toggleDoc = (id) => {
    setSelectedDocIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); }
      else if (next.size < 3) { next.add(id); }
      return next;
    });
  };

  const selectedDocs = docTypes.filter(d => selectedDocIds.has(d.id));
  const totalAmount = selectedDocs.reduce((s, d) => s + parseFloat(d.price), 0);

  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [readIds, setReadIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('notif_read_ids') || '[]')); } catch { return new Set(); }
  });
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showSubmitConfirmModal, setShowSubmitConfirmModal] = useState(false);
  const [registrarContact, setRegistrarContact] = useState({
    email: 'registrar@upang.edu.ph',
    phone: '(075) 123-4567',
    mobile: '0917-000-0000',
  });
  const { toggleSidebar } = useSidebar();

  const fetchRegistrarSettings = useCallback(() => {
    fetch(`${API_BASE}/settings`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (!data?.success || !data?.settings) return;
        setRegistrarContact((prev) => ({
          email: data.settings.registrar_email || prev.email,
          phone: data.settings.registrar_phone || prev.phone,
          mobile: data.settings.registrar_mobile || prev.mobile,
        }));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchRegistrarSettings();
    const handleFocus = () => fetchRegistrarSettings();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') fetchRegistrarSettings();
    };
    const intervalId = setInterval(fetchRegistrarSettings, 15000);

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchRegistrarSettings]);

  const unread = notifications.filter(n => !(n.read || readIds.has(n.id))).length;

  const fetchNotifications = useCallback(async (uid) => {
    try {
      const [apptRes, dbNotifRes] = await Promise.all([
        fetch(`${API_BASE}/appointments/user/${uid}`),
        fetch(`${API_BASE}/notifications/user/${uid}`)
      ]);
      if (!apptRes.ok) return;
      const appts = await apptRes.json();
      const dbPayload = dbNotifRes.ok ? await dbNotifRes.json() : { notifications: [] };
      const dbRows = Array.isArray(dbPayload?.notifications) ? dbPayload.notifications : [];
      const statusMsg = {
        pending:       (p) => `📋 Your request for "${p}" has been received and is pending review.`,
        confirmed:     (p) => `✅ Your appointment for "${p}" has been confirmed.`,
        approved:      (p) => `✅ Your request for "${p}" has been approved! Documents are being prepared.`,
        processing:    (p) => `🔄 Your request for "${p}" is now being processed.`,
        incomplete:    (p) => `⚠️ Your request for "${p}" has incomplete requirements — check the registrar's note.`,
        ready:         (p) => `🏫 Your document for "${p}" is ready — please schedule your pickup.`,
        for_claiming:  (p) => `🏫 Your documents for "${p}" are ready for pickup at the Registrar's Office!`,
        completed:     (p) => `🎉 Your request for "${p}" has been completed. Thank you!`,
        cancelled:     (p) => `❌ Your appointment for "${p}" was cancelled.`,
        rejected:      (p) => `❌ Your request for "${p}" was rejected.`,
        no_show:       (p) => `📭 You were marked no-show for "${p}". Please contact the Registrar.`,
        'for pickup':  (p) => `🏫 Document for "${p}" is ready for pickup!`,
      };
      const notifs = appts
        .filter(a => statusMsg[a.status?.toLowerCase()])
        .map(a => ({
          id: `appt-${a.id}-${a.status}`,
          appointmentId: a.id,
          msg: statusMsg[a.status.toLowerCase()](a.purpose),
          time: a.updated_at || a.created_at,
          status: a.status.toLowerCase(),
          adminComment: a.admin_comment,
        }))
      const dbNotifs = dbRows.map((n) => {
        const message = n.message || n.title || 'New update from registrar.';
        const looksReschedule = /reschedul|availability changed|availability rescheduled/i.test(message);
        return {
          id: `db-${n.id}-${n.updated_at || n.created_at}`,
          appointmentId: null,
          msg: message,
          time: n.updated_at || n.created_at,
          status: looksReschedule ? 'availability_rescheduled' : (n.type || 'info'),
          adminComment: null,
          read: n.is_read === true,
        };
      });
      const suppressed = (() => { try { return new Set(JSON.parse(localStorage.getItem('notif_suppressed_ids') || '[]')); } catch { return new Set(); } })();
      const filtered = [...notifs, ...dbNotifs]
        .sort((a, b) => new Date(b.time) - new Date(a.time))
        .filter(n => !suppressed.has(n.id))
        .slice(0, 20);
      setNotifications(filtered);
    } catch {}
  }, []);

  useEffect(() => {
    if (currentUser?.id) fetchNotifications(currentUser.id);
  }, [currentUser?.id, fetchNotifications]);

  const toggleNotif = () => {
    const opening = !notifOpen;
    setNotifOpen(opening);
    if (opening) {
      const newIds = new Set([...readIds, ...notifications.map(n => n.id)]);
      setReadIds(newIds);
      localStorage.setItem('notif_read_ids', JSON.stringify([...newIds]));
    }
  };

  const handleClearNotifications = async () => {
    const uid = currentUser?.id;
    if (uid) {
      try { await fetch(`${API_BASE}/notifications/user/${uid}/clear-all`, { method: 'DELETE' }); } catch {}
    }
    try {
      const cur = new Set(JSON.parse(localStorage.getItem('notif_suppressed_ids') || '[]'));
      notifications.forEach(n => cur.add(n.id));
      localStorage.setItem('notif_suppressed_ids', JSON.stringify([...cur]));
    } catch {}
    setNotifications([]);
    setReadIds(new Set());
    localStorage.removeItem('notif_read_ids');
  };



  const firstName = currentUser?.first_name || "Guest";
  const fullName = `${currentUser?.first_name || ""} ${currentUser?.middle_name || ""} ${currentUser?.last_name || ""} ${currentUser?.extension_name || ""}`.replace(/\s+/g, ' ').trim();

  useEffect(() => {
    if (fullName) {
      setFormData(prev => ({ ...prev, username: fullName, user_id: currentUser?.id || null }));
    }
  }, [fullName, setFormData]);

  const validateSubmission = () => {
    if (selectedDocIds.size === 0) {
      setNotification({ msg: 'Please select at least one document.', type: 'error' });
      return false;
    }
    if (!formData.reason || !formData.reason.trim()) {
      setNotification({ msg: 'Please provide a purpose for your request.', type: 'error' });
      return false;
    }
    const guestStudentId = formData.student_id_number?.trim() || '';
    if (isGuest && !guestStudentId) {
      setNotification({ msg: 'Please enter your former Student ID number.', type: 'error' });
      return false;
    }
    if (isGuest && guestStudentId.length > GUEST_STUDENT_ID_MAX_LENGTH) {
      setNotification({ msg: `Former Student ID must be at most ${GUEST_STUDENT_ID_MAX_LENGTH} characters.`, type: 'error' });
      return false;
    }
    if (isGuest && GUEST_STUDENT_ID_FORBIDDEN_REGEX.test(guestStudentId)) {
      setNotification({ msg: 'Former Student ID cannot contain ^ $ # & * ( ).', type: 'error' });
      return false;
    }
    return true;
  };

  const submitApplication = async () => {
    const result = await handleSubmit(null, [...selectedDocIds]);
    if (typeof result === 'number' || result === true) {
      const newId = typeof result === 'number' ? result : null;
      // Upload ID photo if provided
      if (newId && idPhotoFile) {
        const fd = new FormData();
        fd.append('id_photo', idPhotoFile);
        await fetch(`/api/appointments/${newId}/upload-id-photo`, { method: 'POST', body: fd }).catch(() => {});
      }
      setNotification({ msg: 'Application received! Our registrar will review it shortly.', type: 'success' });
      setSelectedDocIds(new Set());
      setIdPhotoFile(null);
      setIdPhotoPreview(null);
    } else {
      setNotification({ msg: typeof result === 'string' ? result : 'Submission failed. Please make sure the server is running and try again.', type: 'error' });
    }
  };

  const onFormSubmit = (e) => {
    e.preventDefault();
    if (!validateSubmission()) return;
    setShowSubmitConfirmModal(true);
  };



  return (
    <>
      <div className="bookings-main">
        {/* HEADER */}
        <header className="bookings-topNav">
          <div style={{display:'flex',alignItems:'center',gap:'14px'}}>
            <button
              className="bookings-hamburger"
              onClick={toggleSidebar}
              aria-label="Toggle sidebar"
            >
              <Menu size={20} />
            </button>
            <div>
              <h1 className="bookings-topNavTitle">Document Request</h1>
              <p className="bookings-topNavSub">Complete the form below to apply for credentials.</p>
            </div>
          </div>
          <div style={{display: 'flex', alignItems: 'center', gap: '12px'}}>
            <div style={{position: 'relative'}}>
              <button onClick={toggleNotif} className="student-notifIcon" aria-label="Notifications">
                <Bell size={20} />
                {unread > 0 && <div className="student-notifBadge">{unread}</div>}
              </button>
              {notifOpen && (
                <div className="bookings-notifDropdown">
                  <div className="bookings-notifHeader" style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
                    <span style={{fontWeight:700,fontSize:'0.9rem',color:'#1e293b'}}>Notifications</span>
                    <div style={{display:'flex',gap:8}}>
                      <button onClick={() => fetchNotifications(currentUser?.id)} style={{background:'transparent',border:'none',cursor:'pointer',fontSize:'0.75rem',color:'#6366f1',fontWeight:600,width:'auto',height:'auto'}}>↻ Refresh</button>
                      <button onClick={handleClearNotifications} style={{background:'transparent',border:'none',cursor:'pointer',fontSize:'0.75rem',color:'#ef4444',fontWeight:600,width:'auto',height:'auto'}}>Clear</button>
                    </div>
                  </div>
                  <div style={{maxHeight:340,overflowY:'auto'}}>
                    {notifications.length === 0 ? (
                      <div className="bookings-notifEmpty">
                        <div style={{fontSize:'1.4rem',marginBottom:'4px'}}>🔔</div>
                        No appointment updates yet
                      </div>
                    ) : (
                      notifications.map(n => {
                        const dotColor = {pending:'#3b82f6',confirmed:'#10b981',approved:'#10b981',processing:'#f59e0b',incomplete:'#f59e0b',ready:'#f59e0b',for_claiming:'#8b5cf6',completed:'#8b5cf6',cancelled:'#ef4444',rejected:'#ef4444',no_show:'#94a3b8','for pickup':'#8b5cf6',availability_rescheduled:'#0ea5e9',appointment:'#0ea5e9',info:'#64748b'}[n.status]||'#94a3b8';
                        const chipBg = {pending:'#dbeafe',confirmed:'#dcfce7',approved:'#dcfce7',processing:'#fef3c7',incomplete:'#fef3c7',ready:'#fef3c7',for_claiming:'#f3e8ff',completed:'#ede9fe',cancelled:'#fee2e2',rejected:'#fee2e2',no_show:'#f1f5f9','for pickup':'#f3e8ff',availability_rescheduled:'#e0f2fe',appointment:'#e0f2fe',info:'#f1f5f9'}[n.status]||'#f1f5f9';
                        const chipLabel = {pending:'Pending',confirmed:'Confirmed',approved:'Approved',processing:'Processing',incomplete:'Incomplete',ready:'Ready',for_claiming:'For Claiming',completed:'Completed',cancelled:'Cancelled',rejected:'Rejected',no_show:'No Show','for pickup':'For Pickup',availability_rescheduled:'Rescheduled',appointment:'Update',info:'Info'}[n.status]||n.status;
                        const isUnread = !(n.read || readIds.has(n.id));
                        return (
                          <div
                            key={n.id}
                            className="bookings-notifItem"
                            style={{display:'flex',gap:'9px',alignItems:'flex-start',cursor:'pointer',background:isUnread?'#f0f9ff':'#fff',borderLeft: isUnread ? `3px solid ${dotColor}` : '3px solid transparent'}}
                            onClick={() => {
                              setNotifOpen(false);
                              if (!n.appointmentId) return;
                              navigate('/ApplicantDashboard', { state: { user: currentUser, scrollToId: n.appointmentId } });
                            }}
                          >
                            <div style={{width:'7px',height:'7px',borderRadius:'50%',background:dotColor,marginTop:'5px',flexShrink:0}} />
                            <div style={{flex:1,minWidth:0}}>
                              <div style={{fontSize:'0.8rem',color:'#1e293b',lineHeight:'1.4',marginBottom:'3px',fontWeight:isUnread?600:400}}>{n.msg}</div>
                              {n.adminComment && <div style={{fontSize:'0.73rem',color:'#64748b',marginBottom:'3px',lineHeight:1.3}}>Note: {n.adminComment}</div>}
                              <div style={{display:'flex',alignItems:'center',gap:'5px'}}>
                                <span className="bookings-notifTime">{new Date(n.time).toLocaleString()}</span>
                                <span style={{fontSize:'0.65rem',padding:'1px 6px',borderRadius:'99px',background:chipBg,color:dotColor,fontWeight:600}}>{chipLabel}</span>
                                <span style={{fontSize:'0.65rem',color:'#94a3b8',marginLeft:'auto'}}>→ Go to request</span>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="bookings-userBadge">
              <div className="bookings-avatarMini">{firstName[0]}</div>
              <span className="bookings-userNameMini">{fullName}</span>
            </div>
          </div>
        </header>

        {/* FORM CONTENT */}
        <main className="bookings-content">
          {/* HERO BANNER */}
          <div style={{
            background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 40%, #4f46e5 80%, #6366f1 100%)',
            borderRadius: '18px',
            padding: '28px 32px',
            marginBottom: '28px',
            display: 'flex',
            alignItems: 'center',
            gap: '22px',
            boxShadow: '0 8px 32px rgba(79,70,229,0.22)'
          }}>
            <div style={{width:'56px',height:'56px',borderRadius:'16px',background:'rgba(255,255,255,0.14)',backdropFilter:'blur(8px)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
              <FileText size={28} color="#fff" />
            </div>
            <div style={{flex:1,minWidth:0}}>
              <h2 style={{margin:'0 0 4px',fontSize:'1.25rem',fontWeight:800,color:'#fff',letterSpacing:'-0.01em'}}>Document Request</h2>
              <p style={{margin:0,fontSize:'0.82rem',color:'rgba(199,210,254,0.9)',lineHeight:'1.5'}}>Fill in the form below and our registrar will process it within 3–5 working days.</p>
            </div>
          </div>

          <div className="bookings-formSplit">
            <div className="bookings-formCard">
              <div style={{display:'flex',alignItems:'center',gap:'10px',marginBottom:'4px'}}>
                <FileText size={20} color="#4318FF" />
                <h2 className="bookings-formTitle">Application Details</h2>
              </div>
              <p className="bookings-formSub">Select the document(s) you need and briefly explain your purpose.</p>

              <form onSubmit={onFormSubmit} style={{display:'flex',flexDirection:'column',gap:'20px'}}>

                {/* ── STEP 1: Documents ── */}
                <div>
                  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}}>
                    <div style={{display:'flex',alignItems:'center',gap:8}}>
                      <span style={{width:22,height:22,borderRadius:'50%',background:'#4318FF',color:'#fff',fontSize:'0.72rem',fontWeight:800,display:'grid',placeItems:'center',flexShrink:0}}>1</span>
                      <span style={{fontWeight:700,fontSize:'0.9rem',color:'#0f172a'}}>Choose Document(s)</span>
                      <span style={{fontSize:'0.75rem',color:'#94a3b8',fontWeight:400}}>up to 3</span>
                    </div>
                    {selectedDocIds.size > 0 && (
                      <span style={{fontSize:'0.72rem',background:'#ede9fe',color:'#5b21b6',padding:'2px 9px',borderRadius:99,fontWeight:700}}>
                        {selectedDocIds.size} selected · ₱{totalAmount.toFixed(2)}
                      </span>
                    )}
                  </div>

                  {loadingDocs ? (
                    <div style={{color:'#94a3b8',fontSize:'0.85rem',padding:'16px 0',textAlign:'center'}}>Loading documents…</div>
                  ) : docFetchError ? (
                    <div style={{padding:'12px 14px',borderRadius:10,background:'#fef2f2',border:'1.5px solid #fca5a5',color:'#991b1b',fontSize:'0.84rem',display:'flex',alignItems:'center',gap:10}}>
                      ⚠ Could not load document types.
                      <button onClick={fetchDocTypes} style={{marginLeft:'auto',padding:'4px 12px',borderRadius:6,border:'1px solid #f87171',background:'#fff',color:'#dc2626',cursor:'pointer',fontSize:'0.8rem',fontWeight:600}}>Retry</button>
                    </div>
                  ) : docTypes.length === 0 ? (
                    <div style={{color:'#94a3b8',fontSize:'0.85rem',padding:'16px 0',textAlign:'center'}}>No document types available.</div>
                  ) : (
                    <div style={{maxHeight:250,overflowY:'auto',overflowX:'hidden',paddingRight:4,border:'1px solid #eef2ff',borderRadius:12,padding:8}}>
                      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
                      {docTypes.map(dt => {
                        const checked = selectedDocIds.has(dt.id);
                        const disabled = !checked && selectedDocIds.size >= 3;
                        return (
                          <button
                            key={dt.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => !disabled && toggleDoc(dt.id)}
                            style={{
                              display:'flex',flexDirection:'column',alignItems:'flex-start',
                              gap:4,padding:'12px 14px',borderRadius:12,cursor:disabled?'not-allowed':'pointer',
                              border: checked ? '2px solid #4318FF' : '1.5px solid #e2e8f0',
                              background: checked ? 'linear-gradient(135deg,#ede9fe,#ddd6fe)' : disabled ? '#f8fafc' : '#fff',
                              opacity: disabled ? 0.45 : 1,
                              transition:'all 0.15s',
                              textAlign:'left',
                              boxShadow: checked ? '0 2px 10px rgba(67,24,255,0.12)' : 'none',
                              position:'relative',
                              overflow:'hidden',
                            }}
                          >
                            {checked && (
                              <span style={{position:'absolute',top:6,right:8,background:'#4318FF',color:'#fff',borderRadius:'50%',width:16,height:16,display:'grid',placeItems:'center',fontSize:'0.6rem',fontWeight:800}}>✓</span>
                            )}
                            <span style={{fontSize:'0.82rem',fontWeight:checked?700:500,color:checked?'#3730a3':'#334155',lineHeight:1.3,paddingRight:checked?18:0}}>
                              {dt.name}
                            </span>
                            <span style={{fontSize:'0.88rem',fontWeight:700,color: checked ? '#4318FF' : '#6366f1'}}>
                              ₱{parseFloat(dt.price).toFixed(2)}
                            </span>
                          </button>
                        );
                      })}
                      </div>
                    </div>
                  )}

                  {selectedDocs.length > 0 && (
                    <div style={{marginTop:10,padding:'10px 14px',background:'linear-gradient(135deg,rgba(67,24,255,0.05),rgba(124,58,237,0.07))',border:'1.5px solid #c4b5fd',borderRadius:10,display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:6}}>
                      <div style={{fontSize:'0.8rem',color:'#5b21b6'}}>
                        {selectedDocs.map(d => d.name).join(' + ')}
                      </div>
                      <div style={{fontWeight:800,fontSize:'0.92rem',color:'#3730a3',whiteSpace:'nowrap'}}>
                        Total: ₱{totalAmount.toFixed(2)}
                      </div>
                    </div>
                  )}
                  {selectedDocIds.size >= 3 && (
                    <div style={{fontSize:'0.74rem',color:'#f59e0b',marginTop:5,fontWeight:600}}>⚠ Maximum 3 documents per request.</div>
                  )}
                </div>

                {/* ── STEP 2: Purpose ── */}
                <div>
                  <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:8}}>
                    <span style={{width:22,height:22,borderRadius:'50%',background:'#4318FF',color:'#fff',fontSize:'0.72rem',fontWeight:800,display:'grid',placeItems:'center',flexShrink:0}}>2</span>
                    <span style={{fontWeight:700,fontSize:'0.9rem',color:'#0f172a'}}>Purpose of Request</span>
                  </div>
                  <div style={{position:'relative'}}>
                    <textarea
                      required
                      className="bookings-textarea"
                      placeholder="e.g. Transferring to another school, Job application, Board exam requirement…"
                      value={formData.reason}
                      maxLength={150}
                      rows={3}
                      onChange={(e) => setFormData({...formData, reason: e.target.value})}
                      style={{resize:'none',paddingBottom:24}}
                    />
                    <span style={{
                      position:'absolute',bottom:8,right:10,
                      fontSize:'0.7rem',
                      color: (formData.reason?.length || 0) >= 150 ? '#ef4444' : (formData.reason?.length || 0) >= 130 ? '#f59e0b' : '#94a3b8',
                      pointerEvents:'none',
                    }}>
                      {formData.reason?.length || 0}/150
                    </span>
                  </div>
                </div>

                {/* ── STEP 3: Identity ── */}
                <div>
                  <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:8}}>
                    <span style={{width:22,height:22,borderRadius:'50%',background:'#4318FF',color:'#fff',fontSize:'0.72rem',fontWeight:800,display:'grid',placeItems:'center',flexShrink:0}}>3</span>
                    <span style={{fontWeight:700,fontSize:'0.9rem',color:'#0f172a'}}>{isGuest ? 'Identity Verification' : 'Student ID'}</span>
                    <span style={{fontSize:'0.74rem',color: isGuest ? '#ef4444' : '#94a3b8',fontWeight:isGuest?600:400}}>{isGuest ? 'required' : 'optional'}</span>
                  </div>

                  <div style={{display:'flex',flexDirection:'column',gap:8}}>
                    {isGuest && (
                      <input
                        type="text"
                        className="bookings-input"
                        placeholder="Former Student ID No. (e.g. 2019-00123)"
                        value={formData.student_id_number || ''}
                        maxLength={GUEST_STUDENT_ID_MAX_LENGTH}
                        onChange={e => setFormData({...formData, student_id_number: sanitizeGuestStudentId(e.target.value)})}
                        style={{margin:0}}
                      />
                    )}

                    {/* ID photo upload */}
                    {idPhotoPreview ? (
                      <div style={{position:'relative',display:'flex',alignItems:'center',gap:12,padding:'10px 14px',borderRadius:10,border:'1.5px solid #86efac',background:'#f0fdf4'}}>
                        <img src={idPhotoPreview} alt="ID preview" style={{width:52,height:38,borderRadius:6,objectFit:'cover',border:'1px solid #86efac',flexShrink:0}} />
                        <span style={{fontSize:'0.83rem',color:'#15803d',fontWeight:600,flex:1}}>ID photo attached ✓</span>
                        <button type="button" onClick={()=>{setIdPhotoFile(null);setIdPhotoPreview(null);}}
                          style={{background:'#fee2e2',color:'#ef4444',border:'none',borderRadius:6,padding:'3px 8px',cursor:'pointer',fontSize:'0.75rem',fontWeight:700,flexShrink:0}}>
                          Remove
                        </button>
                      </div>
                    ) : (
                      <label style={{
                        display:'flex',alignItems:'center',gap:10,padding:'11px 14px',
                        border:'1.5px dashed #cbd5e1',borderRadius:10,cursor:'pointer',
                        background:'#f8fafc',transition:'all .15s'
                      }}>
                        <input type="file" accept="image/*" style={{display:'none'}}
                          onChange={e => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setIdPhotoFile(file);
                            setIdPhotoPreview(URL.createObjectURL(file));
                          }}
                        />
                        <span style={{fontSize:'1.1rem'}}>📷</span>
                        <span style={{fontSize:'0.83rem',color:'#64748b'}}>
                          {isGuest ? 'Attach old school / government ID photo' : 'Attach current Student ID photo'}
                        </span>
                      </label>
                    )}
                    <p style={{margin:0,fontSize:'0.72rem',color:'#94a3b8',lineHeight:1.4}}>
                      {isGuest
                        ? 'Upload a clear photo of your old PUP/PHINMA ID or any government-issued ID.'
                        : 'Upload a photo of your PHINMA UPang Student ID for verification.'}
                    </p>
                  </div>
                </div>

                <button type="submit" disabled={loading} className="bookings-submitBtn" style={{width:'100%',display:'flex',alignItems:'center',justifyContent:'center',gap:'8px',padding:'13px 20px',fontSize:'0.93rem',borderRadius:12}}>
                  {loading ? (
                    <span className="bookings-loader"></span>
                  ) : (
                    <>Submit Application <ChevronRight size={16} /></>
                  )}
                </button>
              </form>
            </div>

            <div className="bookings-infoCard">
              <div className="bookings-infoTitle">
                <div className="bookings-infoTitleIcon"><Info size={15} /></div>
                Quick Reminders
              </div>
              <div style={{display:'flex',flexDirection:'column',gap:'10px'}}>
                {QUICK_REMINDERS.map((item, i) => (
                  <div key={i} style={{display:'flex',gap:'10px',alignItems:'flex-start',fontSize:'0.82rem',color:'#475569',lineHeight:'1.45'}}>
                    <span style={{fontSize:'0.95rem',flexShrink:0,marginTop:'1px'}}>{item.icon}</span>
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>
              <div className="bookings-infoDivider"></div>
              <div className="bookings-scheduleNote">
                <div style={{display:'flex',alignItems:'center',gap:'6px',fontWeight:600,color:'#334155',marginBottom:'3px'}}>
                  <span>📅</span> Office Hours
                </div>
                <div style={{fontSize:'0.78rem',color:'#64748b'}}>Mon – Fri &nbsp;|&nbsp; 8:00 AM – 5:00 PM</div>
                <div style={{fontSize:'0.75rem',color:'#94a3b8',marginTop:'2px'}}>Closed on weekends &amp; holidays</div>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* MODAL NOTIFICATION */}
      {notification && (
        <div className="bookings-modalOverlay">
          <div className="bookings-modal">
            <div className={`bookings-modalIconWrap ${notification.type === 'error' ? 'bookings-modalIconError' : 'bookings-modalIconSuccess'}`}>
              {notification.type === 'error' ? <AlertCircle color="#ef4444" size={32} /> : <CheckCircle color="#10b981" size={32} />}
            </div>
            <h3 className="bookings-modalTitle">{notification.type === 'success' ? 'Submitted!' : 'Oops!'}</h3>
            <p className="bookings-modalText">{notification.msg}</p>
            <div className="bookings-modalActions">
              <button
                className="bookings-modalBtnPrimary"
                onClick={() => {
                  const type = notification.type;
                  setNotification(null);
                  if (type === 'success') navigate('/ApplicantDashboard', { state });
                }}
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {showSubmitConfirmModal && (
        <div className="bookings-modalOverlay" onClick={() => setShowSubmitConfirmModal(false)}>
          <div className="bookings-modal" onClick={(e) => e.stopPropagation()} style={{maxWidth: 480, textAlign: 'left'}}>
            <div className="bookings-modalIconWrap bookings-modalIconSuccess">
              <CheckCircle color="#10b981" size={32} />
            </div>
            <h3 className="bookings-modalTitle" style={{textAlign:'center'}}>Confirm Application Submission</h3>
            <p className="bookings-modalText" style={{textAlign:'center'}}>Please review your request before you submit.</p>

            <div style={{background:'#f8fafc',border:'1px solid #e2e8f0',borderRadius:12,padding:'12px 14px',marginTop:8,marginBottom:12}}>
              <div style={{fontSize:'0.78rem',color:'#64748b',marginBottom:6,fontWeight:700}}>REQUEST SUMMARY</div>
              <div style={{fontSize:'0.85rem',color:'#0f172a',lineHeight:1.5}}>
                <div><strong>Document(s):</strong> {selectedDocs.map(d => d.name).join(', ')}</div>
                <div><strong>Purpose:</strong> {formData.reason?.trim()}</div>
                <div><strong>Total Amount:</strong> ₱{totalAmount.toFixed(2)}</div>
              </div>
            </div>

            <div style={{background:'#fff7ed',border:'1px solid #fed7aa',borderRadius:12,padding:'12px 14px',marginBottom:12}}>
              <div style={{fontSize:'0.78rem',color:'#9a3412',marginBottom:6,fontWeight:700}}>QUICK REMINDERS</div>
              <div style={{display:'flex',flexDirection:'column',gap:7}}>
                {QUICK_REMINDERS.map((item, idx) => (
                  <div key={idx} style={{display:'flex',alignItems:'flex-start',gap:8,fontSize:'0.8rem',color:'#7c2d12',lineHeight:1.45}}>
                    <span style={{marginTop:1}}>{item.icon}</span>
                    <span>{item.text}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bookings-modalActions" style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
              <button
                className="bookings-modalBtnPrimary"
                style={{background:'#e2e8f0',color:'#334155'}}
                onClick={() => setShowSubmitConfirmModal(false)}
              >
                Review Again
              </button>
              <button
                className="bookings-modalBtnPrimary"
                onClick={async () => {
                  setShowSubmitConfirmModal(false);
                  await submitApplication();
                }}
              >
                Confirm & Submit
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        input:focus, select:focus, textarea:focus {

          outline: none;
          border-color: #3b82f6 !important;
          background-color: transparent !important;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1) !important;
          transition: all 0.3s ease;
        }

        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }

        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes slideInLeft {
          from {
            opacity: 0;
            transform: translateX(-30px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }

        @keyframes scaleIn {
          from {
            opacity: 0;
            transform: scale(0.95);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }

        button {
          -webkit-appearance: none;
          appearance: none;
          transition: all 0.3s ease;
        }

        button:hover:not(:disabled) {
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08) !important;
        }

        button:active {
          transform: translateY(0);
        }

        /* Sidebar navigation hover effects */
        aside button[style*="navItem"]:not([style*="navItemActive"]):hover {
          background-color: rgba(255, 255, 255, 0.08);
          color: #cbd5e1;
          transition: all 0.3s ease;
        }

        aside button[style*="navItemLogout"]:hover {
          background-color: rgba(248, 113, 113, 0.1);
          color: #fca5a5;
          transition: all 0.3s ease;
        }

        /* Smooth scrolling */
        * {
          scroll-behavior: smooth;
        }

        /* Form fields animation */
        input, select, textarea {
          transition: all 0.3s ease;
        }

        input:hover, select:hover, textarea:hover {
          border-color: #cbd5e1 !important;
        }

        /* Smooth text animations */
        h1, h2, h3, h4, h5, h6, p {
          transition: color 0.3s ease;
        }
      `}</style>

      {/* Floating Help Button */}
      <button
        onClick={() => setShowHelpModal(true)}
        title="Contact the Registrar"
        className="bookings-helpFab"
      ><Phone size={20} /></button>

      {/* Help / Contact Modal */}
      {showHelpModal && (
        <div
          onClick={() => setShowHelpModal(false)}
          className="bookings-helpOverlay"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="bookings-helpModal"
          >
            <div className="bookings-helpHeader">
              <div className="bookings-helpTitleWrap">
                <div className="bookings-helpTitle">Contact the Registrar</div>
                <div className="bookings-helpSubtitle">Registrar&apos;s Office contact details</div>
              </div>
              <button
                onClick={() => setShowHelpModal(false)}
                className="bookings-helpClose"
                aria-label="Close contact modal"
              ><X size={16} /></button>
            </div>
            <div className="bookings-helpContactList">
              <a
                href={`mailto:${registrarContact.email}`}
                className="bookings-helpContactItem"
              >
                <div className="bookings-helpContactIcon"><Mail size={16} /></div>
                <div className="bookings-helpContactTextWrap">
                  <div className="bookings-helpContactLabel">Email</div>
                  <div className="bookings-helpContactValue">{registrarContact.email}</div>
                </div>
              </a>
              <a
                href={`tel:${registrarContact.phone.replace(/[^\d+]/g, '')}`}
                className="bookings-helpContactItem"
              >
                <div className="bookings-helpContactIcon"><Phone size={16} /></div>
                <div className="bookings-helpContactTextWrap">
                  <div className="bookings-helpContactLabel">Landline</div>
                  <div className="bookings-helpContactValue">{registrarContact.phone}</div>
                </div>
              </a>
              <a
                href={`tel:${registrarContact.mobile.replace(/[^\d+]/g, '')}`}
                className="bookings-helpContactItem"
              >
                <div className="bookings-helpContactIcon"><Smartphone size={16} /></div>
                <div className="bookings-helpContactTextWrap">
                  <div className="bookings-helpContactLabel">Mobile</div>
                  <div className="bookings-helpContactValue">{registrarContact.mobile}</div>
                </div>
              </a>
            </div>
            <div className="bookings-helpFooter">Office Hours: Mon-Fri, 8:00 AM - 5:00 PM</div>
          </div>
        </div>
      )}
    </>
  );
};



export default Bookings;




