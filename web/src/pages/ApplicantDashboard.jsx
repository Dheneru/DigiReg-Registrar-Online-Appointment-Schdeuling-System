import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Bell,
  Printer,
  Clock,
  CheckCircle,
  AlertCircle,
  FileText,
  Menu,
  X,
  Upload,
  Loader,
  Mail,
  Phone,
  Smartphone
} from 'lucide-react';
import useDashboardViewModel from '../hooks/useDashboardViewModel';
import { API_BASE } from '../config/api';
import { useSidebar } from '../components';
import './ApplicantDashboard.css';

// Status Timeline Component
const StatusTimeline = ({ request }) => {
  const statuses = ['pending', 'approved', 'ready', 'completed'];
  const statusLabels = { pending: 'Submitted', approved: 'Under Review', ready: 'Ready', completed: 'Completed' };
  const statusColors = { pending: '#f59e0b', approved: '#3b82f6', ready: '#10b981', completed: '#8b5cf6' };
  const statusBg = { pending: '#fffbeb', approved: '#eff6ff', ready: '#f0fdf4', completed: '#f5f3ff' };

  const currentIdx = statuses.indexOf(request.status === 'rejected' ? 'pending' : (request.status || 'pending'));

  return (
    <div style={{padding: '14px 0 4px 0'}}>
      <div style={{display: 'flex', alignItems: 'center', position: 'relative'}}>
        {/* track line */}
        <div style={{position: 'absolute', top: 16, left: '12.5%', right: '12.5%', height: 3, backgroundColor: '#e5e7eb', borderRadius: 2, zIndex: 0}} />
        <div style={{position: 'absolute', top: 16, left: '12.5%', height: 3, borderRadius: 2, zIndex: 1, transition: 'width 0.4s ease',
          backgroundColor: statusColors[request.status] || '#e5e7eb',
          width: currentIdx <= 0 ? '0%' : currentIdx <= 1 ? '25%' : currentIdx <= 2 ? '50%' : '75%'
        }} />
        {statuses.map((s, idx) => {
          const done = idx < currentIdx;
          const active = idx === currentIdx;
          return (
            <div key={s} style={{flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, position: 'relative', zIndex: 2}}>
              <div style={{
                width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                backgroundColor: done || active ? statusColors[s] : '#e5e7eb',
                color: done || active ? '#fff' : '#94a3b8',
                fontSize: '0.72rem', fontWeight: 700,
                boxShadow: active ? `0 0 0 4px ${(statusBg[s])}` : 'none',
                transition: 'all 0.3s'
              }}>
                {done ? '✓' : active ? '●' : '○'}
              </div>
              <span style={{fontSize: '0.68rem', fontWeight: active ? 700 : 500, color: active ? statusColors[s] : done ? '#64748b' : '#94a3b8', textAlign: 'center', lineHeight: 1.2}}>{statusLabels[s]}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const STATUS_BADGE_ICONS = {
  pending: '⏳',
  approved: '🔎',
  ready: '📦',
  completed: '✅',
  rejected: '❌',
  incomplete: '⚠️',
  no_show: '🚫',
  cancelled: '🛑',
  for_claiming: '🏫'
};

// Floating Time Slot Modal Component
const TimeSlotModal = ({ isOpen, onClose, req, selectedDate, selectedTime, availableSlots, loadingSlots, onDateSelect, onTimeSelect, onConfirm }) => {
  const [localDate, setLocalDate] = useState(selectedDate || "");
  const [localTime, setLocalTime] = useState(selectedTime || "");
  const [confirmSlot, setConfirmSlot] = useState(null);
  const toYmd = (value) => (value ? String(value).slice(0, 10) : '');
  const getTodayYmd = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };
  const readyYmd = toYmd(req?.ready_date);
  const readyDisplay = readyYmd ? new Date(`${readyYmd}T00:00:00`).toLocaleDateString() : 'today';
  
  const getMinDate = () => {
    const todayYmd = getTodayYmd();
    if (!readyYmd) return todayYmd;
    return readyYmd > todayYmd ? readyYmd : todayYmd;
  };


  const getMaxDate = () => {
    // Limit to 1 year from now to prevent extreme dates like year 275760
    const maxDate = new Date();
    maxDate.setFullYear(maxDate.getFullYear() + 1);
    return maxDate.toISOString().split('T')[0];
  };



  const handleDateChange = (e) => {
    const dateStr = e.target.value;
    setLocalDate(dateStr);
    onDateSelect(dateStr);
  };

  const isWeekend = (dateStr) => {
    if (!dateStr) return false;
    const day = new Date(dateStr + 'T00:00:00').getDay(); // 0=Sun, 6=Sat
    return day === 0 || day === 6;
  };

  const getDateError = () => {
    if (!localDate) return null;
    if (isWeekend(localDate)) {
      return 'Weekends are not available. Please select a weekday (Monday–Friday).';
    }
    if (!readyYmd) return null;
    if (localDate < readyYmd) {
      return `Cannot select date before ${readyDisplay}. Please select a date on or after the available date.`;
    }
    return null;
  };

  const isDateValid = () => {
    if (!localDate) return false;
    if (isWeekend(localDate)) return false;
    if (!readyYmd) return true;
    return localDate >= readyYmd;
  };

  const handleTimeSelect = (time) => {
    setLocalTime(time);
    onTimeSelect(time);
    setConfirmSlot(time);
  };

  const handleConfirmSlot = () => {
    if (!confirmSlot || !isDateValid()) return;
    onConfirm(confirmSlot);
    setConfirmSlot(null);
    onClose();
  };



  if (!isOpen) return null;

  return (
    <div className="student-modalOverlay" onClick={onClose}>
      <div className="student-timeSlotModal" onClick={(e) => e.stopPropagation()}>
        <div className="student-modalHeaderBar">
          <h3 className="student-modalTitle">Schedule Pickup</h3>
          <button onClick={onClose} className="student-closeBtn">×</button>
        </div>
        
        <div className="student-modalBody">
          <div className="student-documentInfo">
            <FileText size={16} />
            <span>{req?.purpose}</span>
          </div>
          
          <div className="student-pickerSection">
            <label className="student-pickerLabel">Select Date — weekdays only (on or after {readyDisplay}):</label>
            <input
              type="date"
              style={{
                borderColor: getDateError() ? '#ef4444' : '#e2e8f0',
                backgroundColor: getDateError() ? '#fef2f2' : '#f8fafc'
              }}
              value={localDate || ""}
              min={getMinDate()}
              max={getMaxDate()}
              onChange={handleDateChange}
            />
            {getDateError() && (
              <div style={{color: '#ef4444', fontSize: '0.8rem', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '4px'}}>
                <AlertCircle size={14} /> {getDateError()}
              </div>
            )}
          </div>
          
          {localDate && !getDateError() && (

            <div className="student-timeSection">

              <div className="student-timeGridTitle">
                {loadingSlots ? 'Loading slots...' : `Available Times for ${new Date(localDate).toLocaleDateString()}`}
              </div>
              
              {!loadingSlots && availableSlots.length > 0 && (
                <>
                  <div className="student-timeGrid">
                    {availableSlots.map((slot) => (
                      <div
                        key={slot.time}
                        style={{
                          padding: "12px 16px",
                          borderRadius: "8px",
                          border: localTime === slot.time ? "2px solid #3b82f6" : (slot.available ? "1px solid #22c55e" : "1px solid #9ca3af"),
                          backgroundColor: localTime === slot.time ? "#dbeafe" : (slot.available ? "#f0fdf4" : "#f3f4f6"),
                          textAlign: "center",
                          cursor: slot.available ? "pointer" : "not-allowed",
                          transition: "all 0.2s",
                          fontSize: "0.85rem",
                          fontWeight: localTime === slot.time ? "600" : "400"
                        }}
                        onClick={() => slot.available && handleTimeSelect(slot.time)}
                      >
                        {slot.time}
                      </div>
                    ))}
                  </div>
                  
                  <div className="student-availabilityLegend">
                    <div className="student-legendItem">
                      <div style={{width: '12px', height: '12px', borderRadius: '4px', backgroundColor: '#22c55e'}}></div>
                      <span>Available</span>
                    </div>
                    <div className="student-legendItem">
                      <div style={{width: '12px', height: '12px', borderRadius: '4px', backgroundColor: '#9ca3af'}}></div>
                      <span>Booked</span>
                    </div>
                  </div>
                </>
              )}
              
              {!loadingSlots && availableSlots.length === 0 && (
                <div style={{padding: '20px', textAlign: 'center', color: '#64748b'}}>
                  No available slots for this date. Please select another date.
                </div>
              )}

              {confirmSlot && (
                <div style={{marginTop:14,padding:'14px',borderRadius:12,border:'1px solid #bfdbfe',background:'#eff6ff'}}>
                  <div style={{fontSize:'0.84rem',fontWeight:700,color:'#1e3a8a',marginBottom:8}}>Confirm Pickup Schedule</div>
                  <div style={{fontSize:'0.82rem',color:'#1e40af',lineHeight:1.5,marginBottom:10}}>
                    Date: {new Date(localDate).toLocaleDateString()}<br />
                    Time: {confirmSlot}
                  </div>
                  <div style={{display:'flex',gap:8}}>
                    <button
                      type="button"
                      onClick={() => setConfirmSlot(null)}
                      style={{flex:1,padding:'9px 10px',borderRadius:8,border:'1px solid #93c5fd',background:'#fff',color:'#1d4ed8',fontWeight:700,cursor:'pointer'}}
                    >
                      Change Slot
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSlot}
                      style={{flex:1,padding:'9px 10px',borderRadius:8,border:'none',background:'#2563eb',color:'#fff',fontWeight:700,cursor:'pointer'}}
                    >
                      Confirm Schedule
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        
        <div className="student-modalFooter">
          <button onClick={onClose} className="student-cancelModalBtn">Cancel</button>
        </div>
      </div>
    </div>
  );
};

// Floating Payment Modal
const PaymentModal = ({ isOpen, onClose, req, paySettings = {}, onSuccess, onError }) => {
  const gc_num  = paySettings.gcash_number || '—';
  const gc_name = paySettings.gcash_name   || '—';
  const bd_num  = paySettings.bdo_number   || '—';
  const bd_name = paySettings.bdo_name     || '—';
  const [refNum, setRefNum] = useState('');
  const [refError, setRefError] = useState('');
  const [screenshotFile, setScreenshotFile] = useState(null);
  const [screenshotPreview, setScreenshotPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      // Pre-fill existing reference if re-submitting after rejection
      setRefNum(req?.payment_status === 'rejected' && req?.payment_reference ? req.payment_reference : '');
      setRefError('');
      setScreenshotFile(null);
      setScreenshotPreview(null);
    }
  }, [isOpen, req?.id]);

  if (!isOpen || !req) return null;

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setScreenshotFile(file);
    const reader = new FileReader();
    reader.onload = (ev) => setScreenshotPreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    const cleanedRef = refNum.trim();
    if (!cleanedRef) {
      setRefError('Reference number is required.');
      onError('Please enter your GCash / bank reference number.');
      return;
    }
    if (!/^\d+$/.test(cleanedRef)) {
      setRefError('Invalid reference number. Digits only (0-9).');
      onError('Invalid reference number. Digits only (0-9).');
      return;
    }
    if (!/^\d{11}$/.test(cleanedRef)) {
      setRefError('Invalid reference number. Use exactly 11 digits.');
      onError('Reference number must be exactly 11 digits.');
      return;
    }
    setRefError('');
    setSubmitting(true);
    try {
      if (screenshotFile) {
        const fd = new FormData();
        fd.append('screenshot', screenshotFile);
        await fetch(`${API_BASE}/appointments/${req.id}/upload-proof`, { method: 'POST', body: fd });
      }
      const res = await fetch(`${API_BASE}/appointments/${req.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_reference: cleanedRef, payment_status: 'submitted' })
      });
      const data = await res.json();
      if (data.success) { onSuccess('\u2705 Payment proof submitted! Waiting for registrar to verify.'); }
      else { onError('Failed to submit. Please try again.'); }
    } catch { onError('Network error. Please try again.'); }
    finally { setSubmitting(false); }
  };

  return (
    <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.6)',zIndex:9999,display:'flex',alignItems:'center',justifyContent:'center',padding:'16px'}} onClick={onClose}>
      <div style={{background:'#fff',borderRadius:16,width:'100%',maxWidth:420,maxHeight:'90vh',display:'flex',flexDirection:'column',boxShadow:'0 20px 60px rgba(0,0,0,0.35)'}} onClick={e=>e.stopPropagation()}>

        {/* Fixed header */}
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'16px 20px',background:'linear-gradient(135deg,#1e3a8a,#2563eb)',borderRadius:'16px 16px 0 0',flexShrink:0}}>
          <div>
            <div style={{fontWeight:700,color:'#fff',fontSize:'1rem'}}>💳 Payment Required</div>
            <div style={{fontSize:'0.75rem',color:'#bfdbfe',marginTop:2}}>{req.purpose}</div>
            {req.payment_deadline && (() => {
              const diff = new Date(req.payment_deadline).getTime() - Date.now();
              if (diff <= 0) return <div style={{fontSize:'0.72rem',color:'#fca5a5',marginTop:3,fontWeight:700}}>⚠️ Deadline passed</div>;
              const h = Math.floor(diff / 3600000), m = Math.floor((diff % 3600000) / 60000);
              return <div style={{fontSize:'0.72rem',color:'#fde68a',marginTop:3,fontWeight:700}}>⏰ {h > 0 ? `${h}h ${m}m` : `${m}m`} remaining</div>;
            })()}
          </div>
          <button onClick={onClose} style={{background:'rgba(255,255,255,0.15)',border:'none',borderRadius:8,width:32,height:32,cursor:'pointer',color:'#fff',fontSize:'1.1rem',display:'flex',alignItems:'center',justifyContent:'center'}}>
            <X size={16} />
          </button>
        </div>

        {/* Scrollable body */}
        <div style={{padding:'20px',display:'flex',flexDirection:'column',gap:14,overflowY:'auto',flex:1}}>
          <div style={{background:'#eff6ff',border:'1px solid #bfdbfe',borderRadius:10,padding:'12px 16px',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
            <span style={{fontSize:'0.87rem',color:'#1e40af',fontWeight:600}}>Amount Due</span>
            <span style={{fontSize:'1.3rem',fontWeight:800,color:'#1e3a8a'}}>₱{Number(req.payment_amount).toFixed(2)}</span>
          </div>
          {req.payment_status === 'rejected' && (
            <div style={{background:'#fef2f2',border:'1px solid #fecaca',borderRadius:8,padding:'10px 12px',fontSize:'0.81rem',color:'#b91c1c',fontWeight:600}}>
              ⚠ Your previous reference was rejected. Please submit a correct one.
            </div>
          )}
          <div style={{background:'#f8fafc',border:'1px solid #e2e8f0',borderRadius:10,padding:'12px 14px',fontSize:'0.8rem',color:'#475569',lineHeight:1.7}}>
            <div style={{fontWeight:700,color:'#0f172a',marginBottom:4}}>📋 Payment Instructions</div>
            Pay via <strong>GCash or bank transfer</strong> to the Registrar&#39;s official account.<br/>
            <div style={{marginTop:8,display:'flex',flexDirection:'column',gap:5}}>
              <div style={{background:'#fff',border:'1px solid #d1d5db',borderRadius:7,padding:'7px 11px',display:'flex',alignItems:'center',gap:8}}>
                <span style={{fontSize:'1rem'}}>📱</span>
                <span><strong>GCash:</strong> <span style={{fontFamily:'monospace',fontSize:'0.9rem',letterSpacing:'0.05em',color:'#0f172a'}}>{gc_num}</span> &nbsp;·&nbsp; <span style={{color:'#64748b'}}>{gc_name}</span></span>
              </div>
              <div style={{background:'#fff',border:'1px solid #d1d5db',borderRadius:7,padding:'7px 11px',display:'flex',alignItems:'center',gap:8}}>
                <span style={{fontSize:'1rem'}}>🏦</span>
                <span><strong>BancNet / BDO:</strong> <span style={{fontFamily:'monospace',fontSize:'0.9rem',letterSpacing:'0.05em',color:'#0f172a'}}>{bd_num}</span> &nbsp;·&nbsp; <span style={{color:'#64748b'}}>{bd_name}</span></span>
              </div>
            </div>
            <div style={{marginTop:6,color:'#64748b'}}>Then enter your reference number and optionally upload a screenshot as proof.</div>
          </div>
          <div>
            <label style={{display:'block',fontSize:'0.82rem',fontWeight:600,color:'#374151',marginBottom:5}}>Reference Number <span style={{color:'#ef4444'}}>*</span></label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="e.g. 09123456789 (11 digits)"
              value={refNum}
              onChange={e => {
                const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 11);
                setRefNum(digitsOnly);
                if (refError) setRefError('');
              }}
              maxLength={11}
              style={{
                width:'100%',
                border:`1.5px solid ${refError ? '#ef4444' : '#e2e8f0'}`,
                borderRadius:8,
                padding:'10px 12px',
                fontSize:'0.87rem',
                outline:'none',
                boxSizing:'border-box'
              }}
            />
            {refError && <div style={{fontSize:'0.75rem',color:'#b91c1c',marginTop:5,fontWeight:600}}>{refError}</div>}
            <div style={{fontSize:'0.75rem',color:'#94a3b8',marginTop:4}}>Enter the 11-digit reference number from your GCash or bank transaction.</div>
          </div>
          <div>
            <label style={{display:'block',fontSize:'0.82rem',fontWeight:600,color:'#374151',marginBottom:5}}>
              Payment Screenshot <span style={{fontWeight:400,color:'#64748b'}}>(recommended)</span>
            </label>
            <label style={{display:'flex',alignItems:'center',gap:10,border:'1.5px dashed #94a3b8',borderRadius:8,padding:'10px 14px',cursor:'pointer',background:screenshotPreview?'#f0fdf4':'#f8fafc'}}>
              <Upload size={16} color={screenshotPreview?'#16a34a':'#64748b'} />
              <span style={{fontSize:'0.82rem',color:screenshotPreview?'#16a34a':'#64748b'}}>
                {screenshotPreview ? '\u2713 Screenshot selected \u2014 tap to change' : 'Tap to upload screenshot (JPG / PNG)'}
              </span>
              <input type="file" accept="image/*" onChange={handleFileChange} style={{display:'none'}} />
            </label>
            {screenshotPreview && (
              <img src={screenshotPreview} alt="Payment proof preview" style={{marginTop:8,width:'100%',maxHeight:200,objectFit:'contain',borderRadius:8,border:'1px solid #e2e8f0'}} />
            )}
          </div>
        </div>

        {/* Pinned footer with submit button */}
        <div style={{padding:'14px 20px 18px',borderTop:'1px solid #f1f5f9',flexShrink:0}}>
          <button onClick={handleSubmit} disabled={submitting}
            style={{padding:'13px',borderRadius:10,background:submitting?'#93c5fd':'linear-gradient(135deg,#1e3a8a,#2563eb)',color:'#fff',border:'none',fontWeight:700,fontSize:'0.92rem',cursor:submitting?'not-allowed':'pointer',width:'100%',textAlign:'center'}}>
            {submitting ? '\u23f3 Submitting...' : '\u2713 Submit Payment Proof'}
          </button>
        </div>

      </div>
    </div>
  );
};


const ApplicantDashboard = () => {
  const { appointments, isLoading, updateStatus, fetchAppointments, cancelAppointment } = useDashboardViewModel();
  const { state } = useLocation();
  const navState = state && typeof state === 'object' ? state : {};
  const runIntroAnimations = navState?.runIntro === true;
  const _storedSession = (() => { try { return JSON.parse(localStorage.getItem('digireg_session') || 'null'); } catch { return null; } })();
  const _initialUser = (navState.user && typeof navState.user === 'object' ? navState.user : (Object.keys(navState).length > 1 ? navState : null)) || _storedSession;
  const [currentUser, setCurrentUser] = useState(_initialUser);
  const navigate = useNavigate();
  useEffect(() => { if (!currentUser?.id) navigate('/'); }, []);

  // Re-read profile from localStorage when window regains focus (e.g. after Profile page save)
  useEffect(() => {
    const onFocus = () => {
      try {
        const fresh = JSON.parse(localStorage.getItem('digireg_session') || 'null');
        if (fresh) setCurrentUser(prev => ({ ...prev, ...fresh }));
      } catch {}
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);
  const [selectedTimes, setSelectedTimes] = useState({});
  const [selectedDates, setSelectedDates] = useState({});
  const [bookedSlots, setBookedSlots] = useState({});
  const [availableSlots, setAvailableSlots] = useState({});
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [notification, setNotification] = useState(null);
  const { toggleSidebar } = useSidebar();
  const [cancelModal, setCancelModal] = useState({ show: false, appointmentId: null });
  const [timeSlotModal, setTimeSlotModal] = useState({ show: false, appointmentId: null });
  const [showHelpModal, setShowHelpModal] = useState(false);
  const getNotifPrefsKey = useCallback((uid) => `digireg_notif_prefs_${uid || 'anon'}`, []);
  const [paymentRefs, setPaymentRefs] = useState({});
  const [paymentModal, setPaymentModal] = useState({ show: false, req: null });
  const [registrarContact, setRegistrarContact] = useState({
    email: 'registrar@upang.edu.ph',
    phone: '(075) 123-4567',
    mobile: '0917-000-0000',
  });
  const [paySettings, setPaySettings] = useState({
    gcash_number: '0917-123-4567', gcash_name: 'Juan D. Registrar',
    bdo_number: '1234-5678-9012', bdo_name: 'PHINMA UPang Registrar Office'
  });
  const fetchPaySettings = useCallback(() => {
    fetch(`${API_BASE}/settings`, { cache: 'no-store' })
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          setPaySettings(prev => ({ ...prev, ...data.settings }));
          setRegistrarContact(prev => ({
            email:  data.settings.registrar_email  || prev.email,
            phone:  data.settings.registrar_phone  || prev.phone,
            mobile: data.settings.registrar_mobile || prev.mobile,
          }));
        }
      })
      .catch(() => {});
  }, []);
  // Initial fetch on mount
  useEffect(() => { fetchPaySettings(); }, [fetchPaySettings]);
  // Keep contact/payment settings fresh while screen stays open
  useEffect(() => {
    const handleFocus = () => fetchPaySettings();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') fetchPaySettings();
    };
    const intervalId = setInterval(fetchPaySettings, 15000);

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchPaySettings]);
  // Re-fetch every time the payment modal opens so credentials are always current
  useEffect(() => { if (paymentModal.show) fetchPaySettings(); }, [paymentModal.show, fetchPaySettings]);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [readIds, setReadIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('notif_read_ids') || '[]')); } catch { return new Set(); }
  });

  const normalizeNotificationPrefs = useCallback((raw) => ({
    statusUpdates: raw?.statusUpdates !== false,
    readyPickup: raw?.readyPickup !== false,
  }), []);

  const fetchNotificationPrefs = useCallback(async (uid) => {
    try {
      const res = await fetch(`${API_BASE}/auth/profile/${uid}/notification-preferences`);
      const data = await res.json();
      if (res.ok && data?.success && data?.preferences) {
        const normalized = normalizeNotificationPrefs(data.preferences);
        try { localStorage.setItem(getNotifPrefsKey(uid), JSON.stringify(normalized)); } catch {}
        return normalized;
      }
    } catch {}

    const prefsKey = getNotifPrefsKey(uid);
    try {
      const raw = localStorage.getItem(prefsKey);
      if (raw) return normalizeNotificationPrefs(JSON.parse(raw));
    } catch {}
    return { statusUpdates: true, readyPickup: true };
  }, [getNotifPrefsKey, normalizeNotificationPrefs]);

  // Live clock for payment deadline countdowns (ticks every 30s)
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(iv);
  }, []);

  const formatDeadline = (deadline) => {
    if (!deadline) return null;
    const diff = new Date(deadline).getTime() - now;
    if (diff <= 0) return { text: 'Deadline passed', expired: true };
    const hrs = Math.floor(diff / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    if (hrs > 0) return { text: `${hrs}h ${mins}m remaining`, expired: false };
    return { text: `${mins}m remaining`, expired: false };
  };


  // Scroll to a specific request card if navigated here from Bookings with scrollToId
  useEffect(() => {
    const sid = navState?.scrollToId;
    if (!sid) return;
    const tryScroll = (attempt = 0) => {
      const el = document.getElementById(`req-card-${sid}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.style.outline = '2px solid #3b82f6';
        el.style.borderRadius = '8px';
        setTimeout(() => { el.style.outline = ''; }, 2000);
      } else if (attempt < 10) {
        setTimeout(() => tryScroll(attempt + 1), 300);
      }
    };
    setTimeout(() => tryScroll(), 400);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const firstName = currentUser?.first_name || "Student";
  const fullName = `${currentUser?.first_name || ""} ${currentUser?.middle_name || ""} ${currentUser?.last_name || ""} ${currentUser?.extension_name || ""}`.replace(/\s+/g, ' ').trim();

  // Generate time slots
  const generateTimeSlots = () => {
    const slots = [];
    // Morning: 8:30 AM - 12:00 PM
    for (let hour = 8; hour <= 11; hour++) {
      for (let min = 0; min < 60; min += 10) {
        if (hour === 8 && min < 30) continue; // Start at 8:30
        const period = hour >= 12 ? 'PM' : 'AM';
        const displayHour = hour > 12 ? hour - 12 : hour;
        const displayMin = min.toString().padStart(2, '0');
        slots.push(`${displayHour}:${displayMin} ${period}`);
      }
    }
    // Add 12:00 PM
    slots.push("12:00 PM");
    
    // Afternoon: 1:30 PM - 4:30 PM
    for (let hour = 13; hour <= 16; hour++) {
      for (let min = 0; min < 60; min += 10) {
        if (hour === 13 && min < 30) continue; // Start at 1:30
        if (hour === 16 && min > 30) continue; // End at 4:30
        const period = 'PM';
        const displayHour = hour - 12;
        const displayMin = min.toString().padStart(2, '0');
        slots.push(`${displayHour}:${displayMin} ${period}`);
      }
    }
    return slots;
  };

  const timeSlots = generateTimeSlots();



  const formatDate = (dateString) => {
    if (!dateString) return 'TBA';
    try {
      const date = new Date(dateString);
      // Check if date is valid
      if (isNaN(date.getTime())) return 'TBA';
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (e) {
      return 'TBA';
    }
  };


  // Fetch booked slots from database
  const fetchBookedSlots = async () => {
    try {
      const response = await fetch(`${API_BASE}/appointments/booked-slots`);
      const data = await response.json();
      setBookedSlots(data.bookedSlots || {});
    } catch (err) {
      console.error("Error fetching booked slots:", err);
    }
  };

  // Sort time strings like "8:30 AM" / "2:20 PM" chronologically
  const parseTimeToMinutes = (timeStr) => {
    const [time, period] = (timeStr || '').split(' ');
    const [hoursRaw, minutesRaw] = time.split(':').map(Number);
    const hours = period === 'PM' && hoursRaw !== 12 ? hoursRaw + 12
                : period === 'AM' && hoursRaw === 12 ? 0
                : hoursRaw;
    return hours * 60 + (minutesRaw || 0);
  };

  const sortSlots = (slots) =>
    [...slots].sort((a, b) => parseTimeToMinutes(a.time) - parseTimeToMinutes(b.time));

  // Fetch available slots for a specific date from the time_slots collection
  const fetchAvailableSlots = async (date) => {
    setLoadingSlots(true);
    try {
      // Use the new time-slots endpoint for dedicated time slot management
      const response = await fetch(`${API_BASE}/appointments/time-slots/${date}`);
      const data = await response.json();
      // Map the slots to the format expected by the UI
      const formattedSlots = sortSlots(data.slots.map(slot => ({
        time: slot.time,
        available: slot.available
      })));
      setAvailableSlots(prev => ({ ...prev, [date]: formattedSlots || [] }));
    } catch (err) {
      console.error("Error fetching available slots:", err);
      // Fallback to the old endpoint if the new one fails
      try {
        const fallbackResponse = await fetch(`${API_BASE}/appointments/timeslots/${date}`);
        const fallbackData = await fallbackResponse.json();
        setAvailableSlots(prev => ({ ...prev, [date]: sortSlots(fallbackData.slots || []) }));
      } catch (fallbackErr) {
        console.error("Fallback also failed:", fallbackErr);
      }
    } finally {
      setLoadingSlots(false);
    }
  };



  // Calendar helper functions
  const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (year, month) => new Date(year, month, 1).getDay();
  
  const getSlotStatusForDate = (dateStr) => {
    const slots = availableSlots[dateStr];
    if (!slots) return 'unknown';
    const availableCount = slots.filter(s => s.available).length;
    if (availableCount === 0) return 'full';
    if (availableCount < 10) return 'limited';
    return 'available';
  };

  const handleDateSelect = (dateStr, reqId) => {
    setSelectedDates({...selectedDates, [reqId]: dateStr});
    fetchAvailableSlots(dateStr);
  };

  const isDateDisabled = (dateStr, minDate) => {
    if (dateStr < minDate) return true;
    const day = new Date(dateStr + 'T00:00:00').getDay();
    return day === 0 || day === 6; // block Saturday (6) and Sunday (0)
  };


  useEffect(() => {
    fetchAppointments();
    fetchBookedSlots();
    const interval = setInterval(() => {
      fetchAppointments();
      fetchBookedSlots();
    }, 5000);
    return () => clearInterval(interval);
  }, [fetchAppointments]);

  const myRequests = useMemo(() => {
    const normalizedCurrentUserId = String(currentUser?.id || '').trim();
    return appointments.filter((app) => {
      const appUserId = String(app.user_id || app.userId || '').trim();
      if (normalizedCurrentUserId && appUserId) {
        return appUserId === normalizedCurrentUserId;
      }

      // Fallback for legacy rows where user_id may be missing.
      return (
        (app.username || "").toLowerCase().trim() === fullName.toLowerCase().trim() ||
        (app.display_name || "").toLowerCase().trim() === fullName.toLowerCase().trim()
      );
    });
  }, [appointments, currentUser?.id, fullName]);

  const stats = useMemo(() => {
    const completed = myRequests.filter(r => (r.status || '').toLowerCase() === 'completed').length;
    const pending = myRequests.filter(r => (r.status || '').toLowerCase() === 'pending').length;
    const ready = myRequests.filter(r => ['ready', 'approved'].includes((r.status || '').toLowerCase())).length;

    // Calculate average processing time for completed requests
    const completedRequests = myRequests.filter(r => (r.status || '').toLowerCase() === 'completed' && r.created_at);
    let avgProcessingTime = 0;
    if (completedRequests.length > 0) {
      const totalTime = completedRequests.reduce((sum, r) => {
        const start = new Date(r.created_at).getTime();
        const end = new Date(r.updated_at || Date.now()).getTime();
        return sum + (end - start);
      }, 0);
      avgProcessingTime = Number((totalTime / completedRequests.length / (1000 * 60 * 60 * 24)).toFixed(1));
    }

    return {
      total: myRequests.length,
      pending,
      ready,
      completed,
      avgProcessingTime: avgProcessingTime || '--'
    };
  }, [myRequests]);

  // Fetch notifications from DB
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
      const terminalStatuses = new Set(['completed', 'cancelled', 'rejected', 'no_show']);
      const activeAppointments = appts.filter(a => !terminalStatuses.has((a?.status || '').toLowerCase()));
      const statusMsg = {
        pending:       (p) => `📋 Your request for "${p}" has been received and is pending review.`,
        confirmed:     (p) => `✅ Your appointment for "${p}" has been confirmed.`,
        approved:      (p) => `✅ Your request for "${p}" has been approved! Documents are being prepared.`,
        processing:    (p) => `🔄 Your request for "${p}" is now being processed.`,
        incomplete:    (p) => `⚠️ Your request for "${p}" has incomplete requirements — check the registrar's note.`,
        ready:         (p) => `🏫 Your document for "${p}" is ready — please schedule your pickup.`,
        for_claiming:  (p) => `🏫 Your documents for "${p}" are ready for pickup at the Registrar's Office!`,
        'for pickup':  (p) => `🏫 Document for "${p}" is ready for pickup!`,
      };
      const notifs = activeAppointments
        .filter(a => statusMsg[a.status?.toLowerCase()])
        .map(a => ({
          id: `appt-${a.id}-${a.status}`,
          appointmentId: a.id,
          msg: statusMsg[a.status.toLowerCase()](a.purpose),
          time: a.updated_at || a.created_at,
          status: a.status.toLowerCase(),
          adminComment: a.admin_comment,
        }));
      // Add payment-pending notifications only when proof has NOT been submitted yet
      const paymentNotifs = activeAppointments
        .filter(a => a.payment_amount && a.payment_status === 'pending')
        .map(a => ({
          id: `payment-pending-${a.id}`,
          appointmentId: a.id,
          paymentStatus: a.payment_status,
          msg: `💳 Payment of ₱${parseFloat(a.payment_amount).toFixed(2)} is required for "${a.purpose}" before your documents can be processed. Tap to submit your Payment proof.`,
          time: a.updated_at || a.created_at,
          status: 'payment_pending',
          adminComment: null,
        }));
      // Add a "waiting for verification" notif for submitted-but-not-yet-verified payments
      const paymentSubmittedNotifs = activeAppointments
        .filter(a => a.payment_amount && a.payment_status === 'submitted')
        .map(a => ({
          id: `payment-submitted-${a.id}`,
          appointmentId: a.id,
          paymentStatus: a.payment_status,
          msg: `🕐 Payment proof submitted for "${a.purpose}" — waiting for the registrar to verify.`,
          time: a.updated_at || a.created_at,
          status: 'payment_submitted',
          adminComment: null,
        }));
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
      const prefs = await fetchNotificationPrefs(uid);

      let combined = [...notifs, ...paymentNotifs, ...paymentSubmittedNotifs, ...dbNotifs]
        .sort((a, b) => new Date(b.time) - new Date(a.time))
        .filter(n => !suppressed.has(n.id))
        .slice(0, 20);

      if (!prefs.statusUpdates) {
        combined = [];
      } else if (!prefs.readyPickup) {
        combined = combined.filter(n => !['ready', 'for_claiming', 'for pickup'].includes(n.status));
      }

      setNotifications(combined);
    } catch {}
  }, [fetchNotificationPrefs]);

  useEffect(() => {
    if (currentUser?.id) fetchNotifications(currentUser.id);
  }, [currentUser?.id, fetchNotifications]);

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

  const handleTimeConfirm = async (id, overrideTime) => {
    const time = overrideTime || selectedTimes[id];
    const date = selectedDates[id];
    const req = myRequests.find(r => r.id === id);

    // Guard: payment must be verified before scheduling is allowed
    if (req?.payment_amount && req?.payment_status !== 'verified') {
      setNotification({ msg: '💳 Payment must be verified by the registrar before scheduling.', type: 'error' });
      return;
    }

    // Guard: refuse double-booking if student already has a confirmed pickup
    if (req?.student_pickup_date) {
      setNotification({ msg: 'You already have a scheduled pickup for this request.', type: 'error' });
      return;
    }
    
    if (!time || !date) {
      return setNotification({ msg: "Please select both date and time.", type: 'error' });
    }
    
    // Validate that selected date is not before ready_date (date-only compare)
    const readyYmd = req?.ready_date ? String(req.ready_date).slice(0, 10) : '';
    if (readyYmd && date < readyYmd) {
      return setNotification({
        msg: `Cannot book before the available date. Please select a date on or after ${new Date(`${readyYmd}T00:00:00`).toLocaleDateString()}.`,
        type: 'error'
      });
    }

    
    try {
      // Server-side booking endpoint atomically sets status/date/time on success.
      const bookSlotResponse = await fetch(`${API_BASE}/appointments/time-slots/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          time,
          appointment_id: id,
          username: req?.username || fullName
        })
      });
      const slotPayload = await bookSlotResponse.json().catch(() => ({}));
      if (!bookSlotResponse.ok || slotPayload?.success === false) {
        return setNotification({
          msg: slotPayload?.error || slotPayload?.message || 'Failed to schedule pickup. Please choose another date/time.',
          type: 'error'
        });
      }

      setNotification({ msg: "Pickup scheduled! Access your stub below.", type: 'success' });
      await fetchAppointments();
      fetchBookedSlots();
    } catch (err) {
      console.error("Error booking time slot:", err);
      setNotification({ msg: err.message || "Failed to schedule pickup. Please try again.", type: 'error' });
    }
  };



  const handlePrintStub = (req) => {
    const fmtDate = (raw) => {
      if (!raw) return '—';
      try {
        const d = new Date(raw.substring(0, 10) + 'T00:00:00');
        return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      } catch { return raw; }
    };

    const refId       = req.reference_number || '—';
    const student     = fullName      || '—';
    const document    = req.purpose   ?? '—';
    const availDate   = fmtDate(req.ready_date);
    const pickupDate  = fmtDate(req.student_pickup_date);
    const pickupTime  = req.pickup_time ?? '—';
    const status      = (req.status ?? '—').toUpperCase();
    const printedAt   = new Date().toLocaleString('en-US', { dateStyle: 'long', timeStyle: 'short' });

    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8"/>
        <title>Claim Stub — Ref #${refId}</title>
        <style>
          @media print { body { margin: 0; } }
          body {
            font-family: Arial, sans-serif;
            margin: 40px;
            background: #f5f5f5;
          }
          .stub {
            border: 2px dashed #1e3a5f;
            border-radius: 10px;
            padding: 30px;
            max-width: 480px;
            margin: auto;
            background: #fff;
            box-shadow: 0 2px 12px rgba(0,0,0,0.08);
          }
          h2 {
            text-align: center;
            color: #1e3a5f;
            margin: 0 0 4px 0;
            font-size: 18px;
            letter-spacing: 1px;
          }
          .subtitle {
            text-align: center;
            color: #666;
            font-size: 12px;
            margin-bottom: 20px;
          }
          hr {
            border: none;
            border-top: 1px solid #ccc;
            margin: 16px 0;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 14px;
          }
          td {
            padding: 9px 4px;
            vertical-align: top;
          }
          td:first-child {
            color: #555;
            width: 38%;
            font-weight: bold;
          }
          .status-badge {
            display: inline-block;
            padding: 4px 14px;
            background: #1e3a5f;
            color: #fff;
            border-radius: 99px;
            font-size: 11px;
            font-weight: bold;
            letter-spacing: 0.5px;
          }
          .footer {
            text-align: center;
            color: #999;
            font-size: 11px;
            margin-top: 20px;
            line-height: 1.6;
          }
        </style>
      </head>
      <body>
        <div class="stub">
          <h2>REGISTRAR CLAIM STUB</h2>
          <div class="subtitle">University of Pangasinan — Registrar's Office</div>
          <hr/>
          <table>
            <tr><td>Ref ID:</td><td>#${refId}</td></tr>
            <tr><td>Student:</td><td>${student}</td></tr>
            <tr><td>Document:</td><td>${document}</td></tr>
            <tr><td>Available From:</td><td>${availDate}</td></tr>
            <tr><td>Pickup Date:</td><td>${pickupDate}</td></tr>
            <tr><td>Pickup Time:</td><td>${pickupTime}</td></tr>
            <tr><td>Status:</td><td><span class="status-badge">${status}</span></td></tr>
          </table>
          <hr/>
          <div class="footer">
            Please bring this stub and a valid ID when claiming your document.<br/>
            <span style="color:#bbb;">Printed: ${printedAt}</span>
          </div>
        </div>
      </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
  };

  const submitPayment = async (req, refNum) => {
    if (!refNum?.trim()) {
      setNotification({ msg: 'Please enter your GCash / bank reference number.', type: 'error' });
      return;
    }
    if (!/^\d{11}$/.test(refNum.replace(/[-\s]/g, ''))) {
      setNotification({ msg: 'Reference number must be exactly 11 digits.', type: 'error' });
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/appointments/${req.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: req.status,
          payment_reference: refNum.trim(),
          payment_status: 'submitted'
        })
      });
      const data = await res.json();
      if (data.success) {
        setNotification({ msg: '✅ Payment reference submitted! Waiting for registrar to verify.', type: 'success' });
        fetchAppointments();
      } else {
        setNotification({ msg: 'Failed to submit. Please try again.', type: 'error' });
      }
    } catch (e) {
      setNotification({ msg: 'Network error. Please try again.', type: 'error' });
    }
  };

  const handleCancelRequest = async () => {
    if (cancelModal.appointmentId) {
      const success = await cancelAppointment(cancelModal.appointmentId);
      if (success) {
        setCancelModal({ show: false, appointmentId: null });
        fetchAppointments();
      }
    }
  };

  return (
    <main className="student-mainArea">
        <header className="student-topNav">
          <div className="student-topNavLeft">
            <button
              className="student-hamburger"
              onClick={toggleSidebar}
              aria-label="Toggle sidebar"
            >
              <Menu size={20} />
            </button>
            <div style={{display: 'flex', flexDirection: 'column', justifyContent: 'center'}}>
              <h1 className="student-greeting">Hello, {firstName}!</h1>
              <p className="student-dateToday">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            </div>
          </div>
          <div className="student-topNavActions">
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => {
                  const opening = !notificationsOpen;
                  setNotificationsOpen(opening);
                  if (opening) {
                    const newIds = new Set([...readIds, ...notifications.map(n => n.id)]);
                    setReadIds(newIds);
                    localStorage.setItem('notif_read_ids', JSON.stringify([...newIds]));
                  }
                }}
                className="student-notifIcon"
              >
                <Bell size={20} />
                {notifications.filter(n => !readIds.has(n.id)).length > 0 && (
                  <div className="student-notifBadge">{notifications.filter(n => !readIds.has(n.id)).length}</div>
                )}
              </button>

              {notificationsOpen && (
                <div className="student-notifDropdown">
                  <div className="student-notifHeader">
                    <span style={{fontWeight:700,fontSize:'0.9rem',color:'#1e293b'}}>Notifications</span>
                    <div style={{display:'flex',gap:8}}>
                      <button
                        onClick={() => fetchNotifications(currentUser?.id)}
                        style={{background:'transparent',border:'none',cursor:'pointer',fontSize:'0.75rem',color:'#6366f1',fontWeight:600,width:'auto',height:'auto'}}
                      >↻ Refresh</button>
                      <button
                        onClick={handleClearNotifications}
                        style={{background:'transparent',border:'none',cursor:'pointer',fontSize:'0.75rem',color:'#ef4444',fontWeight:600,width:'auto',height:'auto'}}
                      >Clear</button>
                    </div>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="student-notifEmpty" style={{textAlign:'center', padding:'24px 16px', color:'#94a3b8'}}>
                      <div style={{fontSize:'1.5rem', marginBottom:'6px'}}>🔔</div>
                      No appointment updates yet
                    </div>
                  ) : (
                    <div style={{maxHeight:340,overflowY:'auto'}}>
                      {notifications.map(notif => {
                        const dotColor = {pending:'#3b82f6', confirmed:'#10b981', approved:'#10b981', processing:'#f59e0b', incomplete:'#f59e0b', ready:'#f59e0b', for_claiming:'#8b5cf6', completed:'#8b5cf6', cancelled:'#ef4444', rejected:'#ef4444', no_show:'#94a3b8', 'for pickup':'#8b5cf6', payment_pending:'#f59e0b', payment_submitted:'#64748b', availability_rescheduled:'#0ea5e9', appointment:'#0ea5e9', info:'#64748b'}[notif.status] || '#94a3b8';
                        const chipColor = {pending:'#dbeafe', confirmed:'#dcfce7', approved:'#dcfce7', processing:'#fef3c7', incomplete:'#fef3c7', ready:'#fef3c7', for_claiming:'#f3e8ff', completed:'#ede9fe', cancelled:'#fee2e2', rejected:'#fee2e2', no_show:'#f1f5f9', 'for pickup':'#f3e8ff', payment_pending:'#fef3c7', payment_submitted:'#f1f5f9', availability_rescheduled:'#e0f2fe', appointment:'#e0f2fe', info:'#f1f5f9'}[notif.status] || '#f1f5f9';
                        const chipText = {pending:'Pending', confirmed:'Confirmed', approved:'Approved', processing:'Processing', incomplete:'Incomplete', ready:'Ready', for_claiming:'For Claiming', completed:'Completed', cancelled:'Cancelled', rejected:'Rejected', no_show:'No Show', 'for pickup':'For Pickup', payment_pending:'Payment Required', payment_submitted:'Awaiting Verification', availability_rescheduled:'Rescheduled', appointment:'Update', info:'Info'}[notif.status] || notif.status;
                        const isUnread = !(notif.read || readIds.has(notif.id));
                        const isPaymentPending = notif.status === 'payment_pending';
                        const isPaymentSubmitted = notif.status === 'payment_submitted';
                        return (
                          <div
                            key={notif.id}
                            className="student-notifItem"
                            style={{display:'flex', gap:'9px', alignItems:'flex-start', padding:'10px 14px', borderBottom:'1px solid #f1f5f9', cursor: isPaymentSubmitted ? 'default' : 'pointer', background: isPaymentPending ? '#fffbeb' : isPaymentSubmitted ? '#f8fafc' : (isUnread ? '#f0f9ff' : '#fff'), borderLeft: isPaymentPending ? `3px solid #f59e0b` : isPaymentSubmitted ? '3px solid #94a3b8' : (isUnread ? `3px solid ${dotColor}` : '3px solid transparent')}}
                            onClick={() => {
                              if (isPaymentSubmitted) return; // Already submitted — not tappable
                              setNotificationsOpen(false);
                              if (isPaymentPending) {
                                const req = myRequests.find(r => r.id === notif.appointmentId);
                                if (req) setTimeout(() => setPaymentModal({ show: true, req }), 50);
                                return;
                              }
                              if (!notif.appointmentId) return;
                              // Defer scroll so the dropdown has time to close first
                              setTimeout(() => {
                                const el = document.getElementById(`req-card-${notif.appointmentId}`);
                                if (el) { el.scrollIntoView({ behavior:'smooth', block:'center' }); el.style.outline = '2px solid #3b82f6'; setTimeout(() => { el.style.outline = ''; }, 1800); }
                              }, 50);
                            }}
                          >
                            {isUnread && <div style={{width:'6px', height:'6px', borderRadius:'50%', background:'#3b82f6', marginTop:'7px', flexShrink:0}} />}
                            {!isUnread && <div style={{width:'6px', height:'6px', borderRadius:'50%', background:dotColor, marginTop:'7px', flexShrink:0}} />}
                            <div style={{flex:1, minWidth:0}}>
                              <p className="student-notifMessage" style={{margin:'0 0 4px', fontSize:'0.82rem', color:'#1e293b', lineHeight:'1.4', fontWeight: isUnread ? 600 : 400}}>{notif.msg}</p>
                              {notif.adminComment && <p style={{margin:'0 0 4px', fontSize:'0.75rem', color:'#64748b', lineHeight:'1.3'}}>Note: {notif.adminComment}</p>}
                              <div style={{display:'flex', alignItems:'center', gap:'6px'}}>
                                <span style={{fontSize:'0.7rem', color:'#94a3b8'}}>{new Date(notif.time).toLocaleString()}</span>
                                <span style={{fontSize:'0.68rem', padding:'1px 7px', borderRadius:'99px', background:chipColor, color:dotColor, fontWeight:600}}>{chipText}</span>
                                <span style={{fontSize:'0.68rem', color:'#94a3b8', marginLeft:'auto'}}>→ View</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="student-userBadge">
              <div className="student-avatarMini">{firstName[0]}</div>
              <span className="student-userNameMini">{fullName}</span>
            </div>
          </div>
        </header>

        <section className="student-scrollContent">
          {/* PROFILE INCOMPLETE BANNER */}
          {(!currentUser.contact_number || !currentUser.gender || !currentUser.birthday || !currentUser.address) && (
            <div onClick={() => navigate('/profile', { state: { user: currentUser } })} style={{
              display: 'flex', alignItems: 'center', gap: '12px',
              background: 'linear-gradient(135deg, #fffbeb, #fef3c7)',
              border: '1.5px solid #fbbf24', borderRadius: '12px',
              padding: '14px 18px', marginBottom: '18px', cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(251,191,36,0.15)'
            }}>
              <span style={{fontSize: '1.3rem', flexShrink: 0}}>⚠️</span>
              <div style={{flex: 1}}>
                <p style={{margin: 0, fontWeight: 700, color: '#92400e', fontSize: '0.9rem'}}>Complete your profile to enable document requests</p>
                <p style={{margin: '2px 0 0', color: '#b45309', fontSize: '0.8rem'}}>Missing: {[!currentUser.contact_number && 'contact number', !currentUser.gender && 'gender', !currentUser.birthday && 'birthday', !currentUser.address && 'address'].filter(Boolean).join(', ')} — Click here to update</p>
              </div>
              <span style={{color: '#d97706', fontWeight: 700, fontSize: '0.85rem', flexShrink: 0}}>Update →</span>
            </div>
          )}
          {/* STATS OVERVIEW */}
          <div className="student-statsRow">
            <div className="student-statCard" style={{borderLeft: '4px solid #3b82f6'}}>
              <span className="student-statLabel">Total Requests</span>
              <span className="student-statValue">{stats.total}</span>
            </div>
            <div className="student-statCard" style={{borderLeft: '4px solid #f59e0b'}}>
              <span className="student-statLabel">Processing</span>
              <span className="student-statValue">{stats.pending}</span>
            </div>
            <div className="student-statCard" style={{borderLeft: '4px solid #10b981'}}>
              <span className="student-statLabel">Ready for Pickup</span>
              <span className="student-statValue">{stats.ready}</span>
            </div>
            <div className="student-statCard" style={{borderLeft: '4px solid #8b5cf6'}}>
              <span className="student-statLabel">Completed</span>
              <span className="student-statValue">{stats.completed}</span>
            </div>
            <div className="student-statCard" style={{borderLeft: '4px solid #06b6d4'}}>
              <span className="student-statLabel">Avg Processing Time</span>
              <span className="student-statValue">{stats.avgProcessingTime === '--' ? '--' : stats.avgProcessingTime}</span>
              <span className="student-statSub">days</span>
            </div>
          </div>

          <div className="student-sectionHeader">
            <h2 className="student-sectionTitle">Document Requests</h2>
          </div>

          {isLoading ? (
            <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',padding:'64px 16px',gap:16}}>
              <Loader size={32} style={{color:'#3b82f6',animation:'spin 1s linear infinite'}}/>
              <p style={{margin:0,fontSize:'0.95rem',color:'#64748b',fontWeight:500}}>Loading your requests…</p>
            </div>
          ) : myRequests.length === 0 ? (
            <div className="student-emptyState">
              <div className="student-emptyIcon">📋</div>
              <h3 style={{fontSize: '1.3rem', fontWeight: '700', color: '#0f172a', margin: '16px 0 8px 0'}}>No Requests Yet</h3>
              <p style={{fontSize: '0.9rem', color: '#64748b', margin: '0 0 32px 0'}}>Start your first document request to see them here</p>

              <div style={{display: 'grid', gap: '20px', marginBottom: '32px', width: '100%', maxWidth: '400px'}}>
                <div style={{display: 'flex', gap: '12px', padding: '16px', backgroundColor: '#f0f9ff', borderRadius: '12px', border: '1px solid #e0f2fe'}}>
                  <span style={{fontSize: '1.2rem', minWidth: '24px'}}>1️⃣</span>
                  <div style={{flex: 1}}>
                    <p style={{margin: '0 0 4px 0', fontSize: '0.9rem', fontWeight: '600', color: '#0f172a'}}>Choose Document Type</p>
                    <p style={{margin: 0, fontSize: '0.8rem', color: '#64748b'}}>Select the document you need</p>
                  </div>
                </div>
                <div style={{display: 'flex', gap: '12px', padding: '16px', backgroundColor: '#fef3c7', borderRadius: '12px', border: '1px solid #fed7aa'}}>
                  <span style={{fontSize: '1.2rem', minWidth: '24px'}}>2️⃣</span>
                  <div style={{flex: 1}}>
                    <p style={{margin: '0 0 4px 0', fontSize: '0.9rem', fontWeight: '600', color: '#0f172a'}}>Submit Request</p>
                    <p style={{margin: 0, fontSize: '0.8rem', color: '#64748b'}}>Our office will process it quickly</p>
                  </div>
                </div>
                <div style={{display: 'flex', gap: '12px', padding: '16px', backgroundColor: '#dbeafe', borderRadius: '12px', border: '1px solid #bfdbfe'}}>
                  <span style={{fontSize: '1.2rem', minWidth: '24px'}}>3️⃣</span>
                  <div style={{flex: 1}}>
                    <p style={{margin: '0 0 4px 0', fontSize: '0.9rem', fontWeight: '600', color: '#0f172a'}}>Schedule Pickup</p>
                    <p style={{margin: 0, fontSize: '0.8rem', color: '#64748b'}}>Pick up your document at a time that suits you</p>
                  </div>
                </div>
              </div>

              <button className="student-emptyBtn" onClick={() => {
                const u = currentUser;
                if (!u.contact_number || !u.gender || !u.birthday || !u.address) {
                  setNotification({ msg: '⚠️ Please complete your profile (contact, gender, birthday, address) before booking.', type: 'error' });
                  setTimeout(() => navigate('/profile', { state: { user: currentUser } }), 2000);
                  return;
                }
                navigate('/book', { state: { user: currentUser } });
              }}>Create Your First Request</button>
            </div>
          ) : (
            <div className="student-cardGrid">
              {myRequests.map((req) => (
                <div key={req.id} id={`req-card-${req.id}`} className="student-reqCard" style={{transition:'outline 0.3s'}}>
                  {/* Card header */}
                  <div className="student-reqCardHeader">
                    <span className="student-reqId">REF ID: {req.reference_number}</span>
                    <span className={`student-statusBadge student-status-${req.status}`}>
                      <span className="student-statusIcon">{STATUS_BADGE_ICONS[req.status] || '📌'}</span>
                      {req.status.replace('_',' ').toUpperCase()}
                    </span>
                  </div>

                  {/* Document title */}
                  <h3 className="student-docTitle">{req.purpose}</h3>

                  {/* Per-document status breakdown */}
                  {req.document_items && req.document_items.length > 0 && (
                    <div style={{display:'flex',flexDirection:'column',gap:4,marginBottom:4}}>
                      {req.document_items.map(doc => {
                        const st = doc.doc_status || 'pending';
                        const color = st === 'ready' ? '#15803d' : st === 'processing' ? '#9333ea' : '#b45309';
                        const bg   = st === 'ready' ? '#f0fdf4' : st === 'processing' ? '#faf5ff' : '#fef9c3';
                        const icon = st === 'ready' ? '✓' : st === 'processing' ? '⚙' : '⏳';
                        return (
                          <div key={doc.id} style={{display:'flex',alignItems:'center',justifyContent:'space-between',background:bg,border:`1px solid ${color}33`,borderRadius:7,padding:'5px 10px',fontSize:'0.78rem'}}>
                            <span style={{color:'#374151',flex:1}}>{doc.document_name}</span>
                            <span style={{fontWeight:700,color,marginLeft:8,whiteSpace:'nowrap'}}>{icon} {st.charAt(0).toUpperCase()+st.slice(1)}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Inline stepper */}
                  <StatusTimeline request={req} />

                  {/* Action area */}
                  <div className="student-reqBody">
                    {(() => { const st = (req.status || '').toLowerCase().trim(); return (
                    st === 'rejected' ? (
                      <div className="student-alertBox student-alertBox--red">
                        <AlertCircle size={14} style={{flexShrink:0}} />
                        <span>{req.admin_comment || "Request rejected by registrar."}</span>
                      </div>
                    ) : (st === 'approved' || st === 'ready') ? (
                      <div style={{display:'flex', flexDirection:'column', gap:10}}>
                        {req.admin_comment && (
                          <div className="student-alertBox student-alertBox--blue">
                            <AlertCircle size={14} style={{flexShrink:0}} />
                            <span>{req.admin_comment}</span>
                          </div>
                        )}

                        {/* ── Payment gate ── */}
                        {st === 'approved' && req.payment_amount && req.payment_status !== 'verified' ? (
                          req.payment_status === 'submitted' ? (
                            /* Pending verification badge */
                            <div style={{background:'#f0f9ff',border:'1px solid #bae6fd',borderRadius:10,padding:'12px 14px'}}>
                              <div style={{fontWeight:700,color:'#0369a1',fontSize:'0.88rem',marginBottom:4}}>🕐 Payment Submitted — Pending Verification</div>
                              <div style={{fontSize:'0.81rem',color:'#0c4a6e',marginBottom:2}}>Amount: <strong>₱{Number(req.payment_amount).toFixed(2)}</strong></div>
                              <div style={{fontSize:'0.81rem',color:'#0c4a6e',marginBottom:2}}>Reference: <strong>{req.payment_reference}</strong></div>
                              {req.payment_screenshot && <div style={{fontSize:'0.77rem',color:'#0369a1',marginTop:2}}>📷 Screenshot submitted ✓</div>}
                              <div style={{fontSize:'0.77rem',color:'#64748b',marginTop:6}}>Awaiting registrar verification. You will be able to schedule once verified.</div>
                            </div>
                          ) : (
                            /* Pay Now — opens floating modal */
                            <div style={{display:'flex',flexDirection:'column',gap:6}}>
                              <div style={{background:'#fef9c3',border:'1px solid #fde047',borderRadius:10,padding:'10px 14px'}}>
                                <div style={{fontWeight:700,color:'#854d0e',fontSize:'0.88rem',marginBottom:2}}>💳 Payment Required</div>
                                <div style={{fontSize:'0.84rem',color:'#713f12'}}>Amount due: <strong>₱{Number(req.payment_amount).toFixed(2)}</strong></div>
                                {req.payment_status === 'rejected' && (
                                  <div style={{marginTop:4,fontSize:'0.77rem',color:'#b91c1c',fontWeight:600}}>⚠ Previous reference rejected — please resubmit.</div>
                                )}
                                {(() => {
                                  const dl = formatDeadline(req.payment_deadline);
                                  if (!dl) return null;
                                  return (
                                    <div style={{marginTop:6,fontSize:'0.79rem',fontWeight:700,color: dl.expired ? '#b91c1c' : '#92400e'}}>
                                      {dl.expired ? '⚠️ ' : '⏰ '}{dl.text}
                                    </div>
                                  );
                                })()}
                              </div>
                              <button
                                onClick={() => setPaymentModal({ show: true, req })}
                                style={{padding:'11px',borderRadius:8,background:'linear-gradient(135deg,#1e3a8a,#2563eb)',color:'#fff',border:'none',fontWeight:700,fontSize:'0.88rem',cursor:'pointer',textAlign:'center',width:'100%'}}
                              >💳 Pay Now</button>
                            </div>
                          )
                        ) : (
                          /* No payment required, or payment verified → show scheduling */
                          <>
                            <div className="student-dateHighlight">
                              <Clock size={14} />
                              Available from: <strong>{req.ready_date ? new Date(req.ready_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'TBA'}</strong>
                            </div>
                            {req.payment_status === 'verified' && (
                              <div style={{display:'flex', alignItems:'center', gap:6, background:'#f0fdf4', border:'1px solid #86efac', borderRadius:6, padding:'6px 10px', fontSize:'0.8rem', color:'#166534', fontWeight:600}}>
                                <CheckCircle size={13} /> Payment verified ✓
                              </div>
                            )}
                            {!req.student_pickup_date ? (
                              !req.ready_date ? (
                                <div style={{background:'#f1f5f9',border:'1px solid #e2e8f0',borderRadius:8,padding:'10px 12px',fontSize:'0.82rem',color:'#64748b',textAlign:'center',lineHeight:1.5}}>
                                  ⏳ The registrar hasn't set an availability date yet. You'll be able to schedule your pickup once it's been set.
                                </div>
                              ) : (
                              <button
                                onClick={() => {
                                  // Extra guard: block scheduling if payment is required but not yet verified
                                  if (req.payment_amount && req.payment_status !== 'verified') {
                                    setNotification({ msg: '💳 Payment must be verified by the registrar before you can schedule.', type: 'error' });
                                    return;
                                  }
                                  setTimeSlotModal({ show: true, appointmentId: req.id });
                                }}
                                className="student-schedulePickupBtn"
                              >
                                <Clock size={15} /> Schedule Pickup
                              </button>
                              )
                            ) : (
                              <div className="student-confirmedRow">
                                <div className="student-confirmedLabel">
                                  <CheckCircle size={14} />
                                  Scheduled: {formatDate(req.student_pickup_date)} at {req.pickup_time}
                                </div>
                                <button onClick={() => handlePrintStub(req)} className="student-printBtnSmall">
                                  <Printer size={14} /> Print Stub
                                </button>
                              </div>
                            )}
                            <div style={{fontSize:'0.74rem', color:'#b45309', background:'#fef3c7', border:'1px solid #fcd34d', borderRadius:6, padding:'6px 10px', lineHeight:1.5}}>
                              ⏰ Please arrive <strong>5 minutes early</strong>. Students arriving more than 5 minutes late may be marked as <strong>No-Show</strong>.
                            </div>
                          </>
                        )}
                      </div>
                    ) : st === 'completed' ? (
                      <div style={{display:'flex', flexDirection:'column', gap:8}}>
                        <div className="student-alertBox student-alertBox--green">
                          <CheckCircle size={14} style={{flexShrink:0}} />
                          <span>{req.admin_comment || "Document successfully claimed."}</span>
                        </div>
                        {req.updated_at && (
                          <div style={{display:'flex', alignItems:'center', gap:6, fontSize:'0.8rem', color:'#15803d', fontWeight:600}}>
                            <Clock size={13}/> Completed on {new Date(req.updated_at).toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit'})}
                          </div>
                        )}
                        <div className="student-completedLabel">
                          <CheckCircle size={15} color="#10b981" /> Document Completed
                        </div>
                      </div>
                    ) : st === 'no_show' ? (
                      <div style={{display:'flex', flexDirection:'column', gap:8, background:'#fff7ed', border:'1px solid #fed7aa', borderRadius:10, padding:'10px 13px'}}>
                        <div style={{display:'flex', alignItems:'center', gap:6, fontWeight:700, color:'#b45309', fontSize:'0.88rem'}}>🏫 Missed Pickup — Waiting for Registrar Action</div>
                        {req.admin_comment && (
                          <div style={{fontSize:'0.8rem', background:'#fef3c7', border:'1px solid #fcd34d', borderRadius:6, padding:'7px 10px', color:'#92400e', lineHeight:1.5}}>
                            <strong>Note:</strong> {req.admin_comment.replace(/^No-show:\s*/i, '')}
                          </div>
                        )}
                        <div style={{fontSize:'0.78rem', color:'#92400e', lineHeight:1.5}}>
                          ⏳ Please wait for the registrar to mark your request as <strong>for claiming</strong>.
                          The 7-day auto-cancel countdown starts only after that step.
                        </div>
                      </div>
                    ) : st === 'incomplete' ? (
                      <div style={{display:'flex', flexDirection:'column', gap:8}}>
                        <div style={{background:'#fef3c7', border:'1px solid #fcd34d', borderRadius:8, padding:'10px 14px', display:'flex', flexDirection:'column', gap:6}}>
                          <div style={{display:'flex', alignItems:'center', gap:6, fontWeight:700, color:'#b45309', fontSize:'0.88rem'}}>⚠️ Incomplete Requirements</div>
                          {req.admin_comment ? (
                            <div style={{fontSize:'0.82rem', color:'#92400e', whiteSpace:'pre-line', lineHeight:1.6}}>{req.admin_comment}</div>
                          ) : (
                            <div style={{fontSize:'0.82rem', color:'#92400e'}}>Please submit the missing requirements to the registrar's office.</div>
                          )}
                        </div>
                        <div style={{fontSize:'0.78rem', color:'#64748b', textAlign:'center'}}>Your appointment is still open — no need to rebook.</div>
                      </div>
                    ) : st === 'for_claiming' ? (
                      <div style={{background:'#fff7ed',border:'1.5px solid #fd8f2e',borderRadius:10,padding:'12px 14px',display:'flex',flexDirection:'column',gap:8}}>
                        <div style={{fontWeight:700,color:'#b45309',fontSize:'0.92rem'}}>📦 Documents Ready — Please Claim at the Office</div>
                        <div style={{fontSize:'0.82rem',color:'#92400e',lineHeight:1.6}}>
                          {req.admin_comment || 'Your documents are processed and ready for pickup.'}
                        </div>
                        {(() => {
                          const deadlineMs = req.claiming_deadline ? new Date(req.claiming_deadline).getTime() : null;
                          const diffMs = deadlineMs ? deadlineMs - Date.now() : null;
                          const diffDays = diffMs ? Math.ceil(diffMs / (1000 * 60 * 60 * 24)) : null;
                          if (deadlineMs && diffMs > 0) return (
                            <div style={{background:'#fff',border:'1.5px solid #f97316',borderRadius:8,padding:'10px 13px',display:'flex',flexDirection:'column',gap:4}}>
                              <div style={{fontWeight:700,color:'#c2410c',fontSize:'0.85rem'}}>⏰ {diffDays} day{diffDays !== 1 ? 's' : ''} left to claim</div>
                              <div style={{fontSize:'0.78rem',color:'#9a3412',lineHeight:1.5}}>
                                Claim by <strong>{new Date(deadlineMs).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'})}</strong> or your request will be <strong>automatically cancelled</strong>.
                              </div>
                            </div>
                          );
                          if (deadlineMs && diffMs <= 0) return (
                            <div style={{fontSize:'0.8rem',color:'#b91c1c',background:'#fef2f2',border:'1px solid #fecaca',borderRadius:7,padding:'8px 12px'}}>
                              ⚠️ The claiming deadline has passed. Your request will be cancelled shortly.
                            </div>
                          );
                          return null;
                        })()}
                        <div style={{background:'#fef3c7',border:'1px solid #fcd34d',borderRadius:7,padding:'8px 12px',fontSize:'0.8rem',color:'#854d0e'}}>
                          🏢 <strong>Walk-in Claim</strong> — Please proceed to the Registrar&#39;s Office during office hours.<br/>
                          <span style={{fontSize:'0.76rem',color:'#78350f',marginTop:2,display:'block'}}>Mon–Fri &nbsp;|&nbsp; 8:00 AM – 5:00 PM &nbsp;|&nbsp; Bring a valid ID.</span>
                        </div>
                      </div>
                    ) : st === 'cancelled' ? (
                      <div style={{background:'#fef2f2',border:'1px solid #fecaca',borderRadius:10,padding:'12px 14px',display:'flex',flexDirection:'column',gap:6}}>
                        <div style={{fontWeight:700,color:'#b91c1c',fontSize:'0.88rem'}}>✕ Appointment Cancelled</div>
                        {req.updated_at && (
                          <div style={{fontSize:'0.79rem',color:'#b91c1c',display:'flex',alignItems:'center',gap:5}}>
                            🗓 Cancelled on {new Date(req.updated_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})}
                          </div>
                        )}
                        <div style={{fontSize:'0.81rem',color:'#991b1b',lineHeight:1.6}}>{req.admin_comment || 'Your appointment has been cancelled.'}</div>
                      </div>
                    ) : (
                      <div className="student-processingState">
                        <span style={{fontSize: '0.82rem', color: '#1d4ed8', fontWeight: 500}}>Waiting for Registrar's Approval</span>
                        <button
                          onClick={() => setCancelModal({ show: true, appointmentId: req.id })}
                          className="student-cancelBtn"
                        >
                          Cancel
                        </button>
                      </div>
                    )); })()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

      {/* MODAL */}
      {notification && (
        <div className="student-overlay" onClick={() => setNotification(null)}>
          <div className="student-toastModal" onClick={e => e.stopPropagation()}>
            <div className={`student-toastIcon ${notification.type === 'error' ? 'student-toastIcon--red' : 'student-toastIcon--green'}`}>
              {notification.type === 'error'
                ? <AlertCircle size={28} color="#ef4444" />
                : <CheckCircle size={28} color="#10b981" />}
            </div>
            <div className="student-toastTitle">
              {notification.type === 'error' ? 'Something went wrong' : 'Success!'}
            </div>
            <p className="student-toastMsg">{notification.msg}</p>
            <button
              onClick={() => setNotification(null)}
              className={`student-toastBtn ${notification.type === 'error' ? 'student-toastBtn--red' : 'student-toastBtn--green'}`}
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* TIME SLOT MODAL */}
      <TimeSlotModal 
        isOpen={timeSlotModal.show}
        onClose={() => setTimeSlotModal({ show: false, appointmentId: null })}
        req={myRequests.find(r => r.id === timeSlotModal.appointmentId)}
        selectedDate={selectedDates[timeSlotModal.appointmentId]}
        selectedTime={selectedTimes[timeSlotModal.appointmentId]}
        availableSlots={availableSlots[selectedDates[timeSlotModal.appointmentId]] || []}
        loadingSlots={loadingSlots}
        onDateSelect={(date) => handleDateSelect(date, timeSlotModal.appointmentId)}
        onTimeSelect={(time) => setSelectedTimes({...selectedTimes, [timeSlotModal.appointmentId]: time})}
        onConfirm={(time) => handleTimeConfirm(timeSlotModal.appointmentId, time)}
      />

      {/* PAYMENT MODAL */}
      <PaymentModal
        isOpen={paymentModal.show}
        onClose={() => setPaymentModal({ show: false, req: null })}
        req={paymentModal.req}
        paySettings={paySettings}
        onSuccess={(msg) => {
          setNotification({ msg, type: 'success' });
          fetchAppointments();
          setPaymentModal({ show: false, req: null });
        }}
        onError={(msg) => setNotification({ msg, type: 'error' })}
      />

      {/* CANCEL MODAL */}
      {cancelModal.show && (
        <div className="student-overlay" onClick={() => setCancelModal({ show: false, appointmentId: null })}>
          <div className="student-toastModal" onClick={e => e.stopPropagation()}>
            <div className="student-toastIcon student-toastIcon--yellow">
              <AlertCircle size={28} color="#f59e0b" />
            </div>
            <div className="student-toastTitle">Cancel Request?</div>
            <p className="student-toastMsg">Are you sure you want to cancel this request? This action cannot be undone.</p>
            <div style={{display:'flex', gap:10, width:'100%'}}>
              <button
                onClick={() => setCancelModal({ show: false, appointmentId: null })}
                className="student-toastBtn student-toastBtn--outline"
                style={{flex:1}}
              >Keep Request</button>
              <button
                onClick={handleCancelRequest}
                className="student-toastBtn student-toastBtn--red"
                style={{flex:1}}
              >Yes, Cancel</button>
            </div>
          </div>
        </div>
      )}

      <style>{`

        @keyframes fadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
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

        .pulse-dot {
          width: 8px;
          height: 8px;
          background: #3b82f6;
          border-radius: 50%;
          animation: pulse 1.5s infinite;
          margin-right: 10px;
        }

        @keyframes pulse {
          0% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(1.2); }
          100% { opacity: 1; transform: scale(1); }
        }

        ${runIntroAnimations ? `
        /* Card animations (login entry only) */
        [style*="backgroundColor: rgba(255,255,255,0.95)"] {
          animation: slideUp 0.4s ease-out;
        }
        ` : ''}

        /* Sidebar nav item hover */
        aside button {
          position: relative;
        }

        aside button[style*="color: #94a3b8"]:hover {
          background-color: rgba(255, 255, 255, 0.08);
          color: #cbd5e1;
          transition: all 0.3s ease;
        }

        aside button[style*="color: #f87171"]:hover {
          background-color: rgba(248, 113, 113, 0.1);
          color: #fca5a5;
          transition: all 0.3s ease;
        }

        /* Button hover effects */
        button {
          transition: all 0.3s ease;
        }

        button:hover:not(:disabled) {
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08) !important;
        }

        /* Exclude menuToggle from hover effects */
        [style*="cursor: default"] {
          pointer-events: none;
        }

        [style*="cursor: default"]:hover {
          transform: none !important;
          box-shadow: none !important;
        }

        button:active {
          transform: translateY(0);
        }

        /* Input focus animation */
        input:focus, select:focus, textarea:focus {
          outline: none;
          border-color: #3b82f6 !important;
          background-color: #fff !important;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1) !important;
          transition: all 0.3s ease;
        }

        /* Notification dropdown animation */
        [style*="position: absolute"][style*="top: 50px"] {
          animation: slideUp 0.3s ease-out;
          transform-origin: top right;
        }

        /* Stats card hover */
        [style*="cursor: pointer"] {
          transition: all 0.3s ease;
        }

        [style*="cursor: pointer"]:hover {
          box-shadow: 0 8px 20px rgba(59, 130, 246, 0.08) !important;
        }

        ${runIntroAnimations ? `
        /* Smooth page transitions (login entry only) */
        section {
          animation: fadeIn 0.4s ease-out;
        }
        ` : ''}

        /* Notification badge pulse */
        [style*="backgroundColor: #ef4444"][style*="width: 24px"] {
          animation: pulse 2s infinite;
        }

        /* Timeline progress animation */
        [style*="height: 2px"][style*="backgroundColor"] {
          animation: slideUp 0.6s ease-out;
        }

        /* Smooth text animations */
        h1, h2, h3, h4, h5, h6, p {
          transition: color 0.3s ease;
        }

        /* Loading states */
        @keyframes shimmer {
          0% { opacity: 0.6; }
          50% { opacity: 1; }
          100% { opacity: 0.6; }
        }

        .loading {
          animation: shimmer 1.5s infinite;
        }
      `}</style>

      {/* Floating Help Button */}
      <button
        onClick={() => setShowHelpModal(true)}
        title="Contact the Registrar"
        className="student-helpFab"
      >
        <Phone size={20} />
      </button>

      {/* Help / Contact Modal */}
      {showHelpModal && (
        <div
          onClick={() => setShowHelpModal(false)}
          className="student-helpOverlay"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="student-helpModal"
          >
            <div className="student-helpHeader">
              <div className="student-helpTitleWrap">
                <div className="student-helpTitle">Contact the Registrar</div>
                <div className="student-helpSubtitle">Registrar&apos;s Office contact details</div>
              </div>
              <button
                onClick={() => setShowHelpModal(false)}
                className="student-helpClose"
                aria-label="Close contact modal"
              >
                <X size={16} />
              </button>
            </div>
            <div className="student-helpContactList">
              <a
                href={`mailto:${registrarContact.email}`}
                className="student-helpContactItem"
              >
                <div className="student-helpContactIcon"><Mail size={16} /></div>
                <div className="student-helpContactTextWrap">
                  <div className="student-helpContactLabel">Email</div>
                  <div className="student-helpContactValue">{registrarContact.email}</div>
                </div>
              </a>
              <a
                href={`tel:${registrarContact.phone.replace(/[^\d+]/g, '')}`}
                className="student-helpContactItem"
              >
                <div className="student-helpContactIcon"><Phone size={16} /></div>
                <div className="student-helpContactTextWrap">
                  <div className="student-helpContactLabel">Landline</div>
                  <div className="student-helpContactValue">{registrarContact.phone}</div>
                </div>
              </a>
              <a
                href={`tel:${registrarContact.mobile.replace(/[^\d+]/g, '')}`}
                className="student-helpContactItem"
              >
                <div className="student-helpContactIcon"><Smartphone size={16} /></div>
                <div className="student-helpContactTextWrap">
                  <div className="student-helpContactLabel">Mobile</div>
                  <div className="student-helpContactValue">{registrarContact.mobile}</div>
                </div>
              </a>
            </div>
            <div className="student-helpFooter">Office Hours: Mon-Fri, 8:00 AM - 5:00 PM</div>
          </div>
        </div>
      )}
    </main>
  );
};

export default ApplicantDashboard;