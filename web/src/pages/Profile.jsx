import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  LayoutDashboard, FilePlus, UserCircle, User, LogOut, Save, Mail, Phone, ShieldCheck,
  Camera, MapPin, Calendar, Eye, EyeOff, GraduationCap, Users, FileText, Clock,
  CheckCircle, BarChart3, Menu, X, Smartphone } from 'lucide-react';
import { Bell } from 'lucide-react';
import { API_BASE } from '../config/api';
import './Profile.css';

const DEFAULT_NOTIFICATION_PREFS = {
  statusUpdates: true,
  readyPickup: true,
};

const normalizeNotificationPrefs = (rawPrefs) => {
  const toBool = (value, fallback = true) => {
    if (value === undefined || value === null) return fallback;
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();
      if (normalized === 'true') return true;
      if (normalized === 'false') return false;
    }
    if (typeof value === 'number') return value !== 0;
    return fallback;
  };

  return {
    statusUpdates: toBool(rawPrefs?.statusUpdates, true),
    readyPickup: toBool(rawPrefs?.readyPickup, true),
  };
};

const ADDRESS_ALLOWED_REGEX = /^[A-Za-z0-9\s.,#\-\/()']+$/;
const getLocalTodayYmd = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const isFutureBirthday = (raw) => {
  const value = String(raw || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return value > getLocalTodayYmd();
};

const ProfileContent = () => {
  const { state } = useLocation();
  const navigate = useNavigate();
  const { userId } = useParams();

  // Extract user data from navigation state
  const navState = state && typeof state === 'object' ? state : {};
  const storedSession = (() => {
    try {
      return JSON.parse(localStorage.getItem('digireg_session') || 'null');
    } catch {
      return null;
    }
  })();
  const currentUser =
    (navState.user && typeof navState.user === 'object' ? navState.user : null) ||
    (navState && navState.id ? navState : null) ||
    storedSession ||
    {};
  const isForcedPasswordChange = !!(navState.forcePasswordChange || currentUser.must_change_password);
  // Determine which user profile to view
  const profileUserId = userId || currentUser.id;
  const isViewingOwnProfile = !userId || userId === currentUser.id?.toString();
  const isRegistrar = currentUser.role === 'registrar' || currentUser.role === 'admin';
  const [sideCollapsed, setSideCollapsed] = useState(() => localStorage.getItem('sidebarCollapsed') === 'true');
  const [sideHasInteracted, setSideHasInteracted] = useState(false);


  // State for the profile being viewed
  const [user, setUser] = useState(currentUser);

  const firstName = user.first_name || "User";
  const fullName = `${user.first_name || ""} ${user.middle_name || ""} ${user.last_name || ""} ${user.extension_name || ""}`.replace(/\s+/g, ' ').trim();

  // Local state for editable fields

  const [profile, setProfile] = useState({
    email: user.email || "",
    contact_number: user.contact_number || "",
    gender: user.gender || "",
    birthday: user.birthday || "",
    address: user.address || "",
    student_number: user.student_number || "",
    password: ""
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(isForcedPasswordChange);
  const [showPasswordFields, setShowPasswordFields] = useState({
    current: false,
    new: false,
    confirm: false
  });
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState(null);
  const [message, setMessage] = useState(null);
  const [, setLoading] = useState(true);
  const [userStats, setUserStats] = useState({
    requestsSubmitted: 0,
    documentsCompleted: 0,
    averageProcessingTime: '0 days',
    memberSince: user.created_at || new Date().toISOString()
  });

  // Staff stats for registrar/admin
  const [staffStats, setStaffStats] = useState({
    appointmentsProcessed: 0,
    studentsAssisted: 0,
    avgResponseTime: '0 hours',
    memberSince: user.created_at || new Date().toISOString()
  });

  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    if (isForcedPasswordChange) {
      setShowChangePassword(true);
    }
  }, [isForcedPasswordChange]);

  const fetchUserStats = useCallback(async (userId) => {
    try {
      const response = await fetch(`${API_BASE}/appointments/user/${userId}`);
      const data = await response.json();
      const appointments = Array.isArray(data) ? data : data.appointments || [];
      
      // Calculate stats from appointments
      const completed = appointments.filter(a => a.status === 'completed' || a.status === 'COMPLETED').length;
      const submitted = appointments.length;
      const memberSince = user.created_at || new Date().toISOString();
      
      // Calculate average processing time (same approach as ApplicantDashboard)
      const completedRequests = appointments.filter((a) =>
        (a.status || '').toLowerCase() === 'completed' && a.created_at
      );
      let avgTime = 0;
      if (completedRequests.length > 0) {
        const totalMs = completedRequests.reduce((sum, a) => {
          const start = new Date(a.created_at).getTime();
          const end = new Date(a.updated_at || Date.now()).getTime();
          return sum + (end - start);
        }, 0);
        avgTime = Number((totalMs / completedRequests.length / (1000 * 60 * 60 * 24)).toFixed(1));
      }
      
      setUserStats({
        requestsSubmitted: submitted,
        documentsCompleted: completed,
        averageProcessingTime: `${avgTime} days`,
        memberSince: memberSince
      });
    } catch (err) {
      console.log('Could not fetch appointment stats:', err);
      // Keep default values
    }
  }, [user.created_at]);

  const fetchProfile = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/auth/profile/${profileUserId}`);
      const data = await response.json();
      if (data.success) {
        setUser(data.user);
        setProfile(prev => ({ ...prev, ...data.user, password: '' }));
        // Fetch stats after user is loaded
        if (data.user.role !== 'registrar' && data.user.role !== 'admin') {
          fetchUserStats(data.user.id);
        }
      } else {
        setMessage({ msg: data.message || 'Failed to load profile', type: 'error' });
      }
    } catch {
      setMessage({ msg: 'Network error while loading profile', type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [profileUserId, fetchUserStats]);

  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [readIds, setReadIds] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('notif_read_ids') || '[]')); } catch { return new Set(); }
  });
  const [signOutModal, setSignOutModal] = useState({ show: false });
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteStep, setDeleteStep] = useState(1);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePin, setDeletePin] = useState('');
  const [deletePinVerified, setDeletePinVerified] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [notificationPrefs, setNotificationPrefs] = useState(DEFAULT_NOTIFICATION_PREFS);
  const [notifPrefsDirty, setNotifPrefsDirty] = useState(false);
  const [notifPrefsSaving, setNotifPrefsSaving] = useState(false);
  const [notifPrefsMessage, setNotifPrefsMessage] = useState('');
  const [registrarContact, setRegistrarContact] = useState({
    email: 'registrar@upang.edu.ph',
    phone: '(075) 123-4567',
    mobile: '0917-000-0000',
  });
  const unread = notifications.filter(n => !readIds.has(n.id)).length;
  const isGuestOwnProfile = isViewingOwnProfile && String(user?.role || '').toLowerCase() === 'guest';

  const getNotifPrefsKey = useCallback((uid) => `digireg_notif_prefs_${uid || 'anon'}`, []);
  const resolvedNotifUserId = user?.id || currentUser?.id;
  const notifPrefsKey = getNotifPrefsKey(resolvedNotifUserId);

  useEffect(() => {
    const loadPrefs = async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/profile/${resolvedNotifUserId}/notification-preferences`);
        const data = await res.json();
        if (res.ok && data?.success && data?.preferences) {
          const normalized = normalizeNotificationPrefs(data.preferences);
          setNotificationPrefs(normalized);
          try { localStorage.setItem(notifPrefsKey, JSON.stringify(normalized)); } catch {}
          setNotifPrefsDirty(false);
          return;
        }
      } catch {}

      try {
        const raw = localStorage.getItem(notifPrefsKey);
        if (raw) setNotificationPrefs(normalizeNotificationPrefs(JSON.parse(raw)));
        else setNotificationPrefs(DEFAULT_NOTIFICATION_PREFS);
      } catch {
        setNotificationPrefs(DEFAULT_NOTIFICATION_PREFS);
      }
      setNotifPrefsDirty(false);
    };

    if (!resolvedNotifUserId) return;
    loadPrefs();
  }, [notifPrefsKey]);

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

  useEffect(() => {
    try {
      localStorage.setItem(notifPrefsKey, JSON.stringify(notificationPrefs));
    } catch {}
  }, [notifPrefsKey, notificationPrefs]);

  const updateNotificationPref = useCallback((keyName, value) => {
    setNotificationPrefs(prev => ({ ...prev, [keyName]: Boolean(value) }));
    setNotifPrefsDirty(true);
    setNotifPrefsMessage('');
  }, []);

  const saveNotificationPrefs = useCallback(async () => {
    if (!resolvedNotifUserId || notifPrefsSaving) return;
    setNotifPrefsSaving(true);
    setNotifPrefsMessage('');
    try {
      const res = await fetch(`${API_BASE}/auth/profile/${resolvedNotifUserId}/notification-preferences`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(notificationPrefs),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) throw new Error(data?.message || 'Failed to save');

      const normalized = normalizeNotificationPrefs(data.preferences || notificationPrefs);
      setNotificationPrefs(normalized);
      try { localStorage.setItem(notifPrefsKey, JSON.stringify(normalized)); } catch {}
      setNotifPrefsDirty(false);
      setNotifPrefsMessage('Preferences saved');
    } catch {
      setNotifPrefsMessage('Failed to save preferences');
    } finally {
      setNotifPrefsSaving(false);
    }
  }, [resolvedNotifUserId, notifPrefsSaving, notificationPrefs, notifPrefsKey]);

  // Fetch real notifications from appointment status changes in DB
  const fetchNotifications = useCallback(async (uid) => {
    try {
      const res = await fetch(`${API_BASE}/appointments/user/${uid}`);
      const data = await res.json();
      const appts = Array.isArray(data) ? data : [];
      const terminalStatuses = new Set(['completed', 'cancelled', 'rejected', 'no_show']);
      const activeAppointments = appts.filter(a => !terminalStatuses.has((a?.status || '').toLowerCase()));
      const statusMsg = {
        pending:       (p) => `📋 Your request for "${p}" has been received and is pending review.`,
        confirmed:     (p) => `✅ Your appointment for "${p}" has been confirmed.`,
        approved:      (p) => `✅ Your request for "${p}" has been approved! Documents are being prepared.`,
        processing:    (p) => `🔄 Your request for "${p}" is now being processed.`,
        incomplete:    (p) => `⚠️ Your request for "${p}" has incomplete requirements — check the registrar's note.`,
        ready:         (p) => `🏫 Your document for "${p}" is ready — please schedule your pickup.`,
        for_claiming:  (p) => `📦 Your documents for "${p}" are ready for pickup at the Registrar's Office!`,
        'for pickup':  (p) => `🏫 Document for "${p}" is ready for pickup!`,
      };
      let notifs = activeAppointments
        .filter(a => a.status && statusMsg[a.status.toLowerCase()])
        .map(a => ({
          id: `appt-${a.id}-${a.status}`,
          appointmentId: a.id,
          msg: statusMsg[a.status.toLowerCase()](a.purpose || 'document'),
          time: a.updated_at || a.created_at,
          status: a.status.toLowerCase(),
          adminComment: a.admin_comment,
        }))
        .sort((a, b) => new Date(b.time) - new Date(a.time));

      const uid = user?.id || currentUser?.id;
      const prefsKey = getNotifPrefsKey(uid);
      let prefs = DEFAULT_NOTIFICATION_PREFS;
      try {
        const raw = localStorage.getItem(prefsKey);
        if (raw) {
          prefs = normalizeNotificationPrefs(JSON.parse(raw));
        }
      } catch {}

      if (!prefs.statusUpdates) {
        notifs = [];
      } else if (!prefs.readyPickup) {
        notifs = notifs.filter(n => !['ready', 'for_claiming', 'for pickup'].includes(n.status));
      }

      notifs = notifs.slice(0, 20);
      const suppressed = (() => { try { return new Set(JSON.parse(localStorage.getItem('notif_suppressed_ids') || '[]')); } catch { return new Set(); } })();
      const filtered = notifs.filter(n => !suppressed.has(n.id));
      setNotifications(filtered);
    } catch (e) {
      console.log('Could not fetch notifications:', e);
    }
  }, []);

  useEffect(() => {
    if (user?.id) fetchNotifications(user.id);
  }, [user?.id, fetchNotifications]);

  const toggleNotif = () => {
    const opening = !notifOpen;
    setNotifOpen(opening);
    if (opening) {
      const newIds = new Set([...readIds, ...notifications.map(n => n.id)]);
      setReadIds(newIds);
      try { localStorage.setItem('notif_read_ids', JSON.stringify([...newIds])); } catch {}
    }
  };

  const handleClearNotifications = async () => {
    const uid = user?.id;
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
    try { localStorage.removeItem('notif_read_ids'); } catch {}
  };

  useEffect(() => {
    if (profileUserId) {
      fetchProfile();
    } else {
      setMessage({ msg: 'User session expired. Please login again.', type: 'error' });
      setLoading(false);
    }
  }, [profileUserId, fetchProfile]);

  const handleSave = async () => {
    const mobile = String(profile.contact_number || '').replace(/\D/g, '');
    const address = String(profile.address || '').trim();

    if (!/^\d{11}$/.test(mobile)) {
      setMessage({ msg: 'Mobile number must be exactly 11 digits.', type: 'error' });
      setTimeout(() => setMessage(null), 3000);
      return;
    }
    if (address.length > 300) {
      setMessage({ msg: 'Address must be 300 characters or less.', type: 'error' });
      setTimeout(() => setMessage(null), 3000);
      return;
    }
    if (address && !ADDRESS_ALLOWED_REGEX.test(address)) {
      setMessage({ msg: 'Address contains invalid characters. Use letters, numbers, spaces, and . , # - / ( ) only.', type: 'error' });
      setTimeout(() => setMessage(null), 3000);
      return;
    }
    if (isFutureBirthday(profile.birthday)) {
      setMessage({ msg: 'Birthday cannot be in the future.', type: 'error' });
      setTimeout(() => setMessage(null), 3000);
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch(`${API_BASE}/auth/profile/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contact_number: mobile,
          gender: profile.gender,
          birthday: profile.birthday,
          address: address,
          student_number: profile.student_number,
          password: profile.password || undefined
        })
      });
      const data = await response.json();
      if (data.success) {
        // Update local user state with new profile data
        const updatedUser = {
          ...user,
          contact_number: mobile,
          gender: profile.gender,
          birthday: profile.birthday,
          address: address,
          student_number: profile.student_number
        };
        setUser(updatedUser);
        // Persist to localStorage so other pages (Dashboard) see the updated fields
        try { localStorage.setItem('digireg_session', JSON.stringify(updatedUser)); } catch {}
        setMessage({ msg: "Profile updated successfully!", type: 'success' });
        setTimeout(() => setMessage(null), 3000);
      } else {
        setMessage({ msg: data.message || "Failed to update profile", type: 'error' });
        setTimeout(() => setMessage(null), 3000);
      }
    } catch {
      setMessage({ msg: "Network error while updating profile", type: 'error' });
      setTimeout(() => setMessage(null), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async () => {
    setPasswordMessage(null);

    // Validation
    if (!currentPassword.trim()) {
      setPasswordMessage({ msg: 'Please enter your current password', type: 'error' });
      return;
    }
    if (!newPassword.trim()) {
      setPasswordMessage({ msg: 'Please enter a new password', type: 'error' });
      return;
    }
    if (!confirmPassword.trim()) {
      setPasswordMessage({ msg: 'Please confirm your new password', type: 'error' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ msg: 'New passwords do not match', type: 'error' });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordMessage({ msg: 'Password must be at least 8 characters', type: 'error' });
      return;
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d)\S{8,}$/.test(newPassword)) {
      setPasswordMessage({ msg: 'Password must include at least one letter and one number (special characters are allowed)', type: 'error' });
      return;
    }
    if (currentPassword === newPassword) {
      setPasswordMessage({ msg: 'New password must be different from current password', type: 'error' });
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch(`${API_BASE}/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          currentPassword: currentPassword,
          newPassword: newPassword
        })
      });
      const data = await response.json();
      if (data.success || response.ok) {
        const updatedUser = { ...user, must_change_password: false };
        setUser(updatedUser);
        try {
          localStorage.setItem('digireg_session', JSON.stringify(updatedUser));
          localStorage.setItem('user', JSON.stringify(updatedUser));
        } catch {}
        setMessage({ msg: "Password changed successfully!", type: 'success' });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        if (isForcedPasswordChange) {
          const role = updatedUser.role;
          if (role === 'admin') navigate('/admin', { replace: true, state: updatedUser });
          else if (role === 'registrar') navigate('/dashboard', { replace: true, state: updatedUser });
          else navigate('/ApplicantDashboard', { replace: true, state: updatedUser });
        } else {
          setShowChangePassword(false);
        }
        setPasswordMessage(null);
        setTimeout(() => setMessage(null), 3000);
      } else {
        setPasswordMessage({ msg: data.message || 'Failed to change password', type: 'error' });
      }
    } catch (err) {
      setPasswordMessage({ msg: 'Network error while changing password', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  const resetDeleteFlow = () => {
    setShowDeleteModal(false);
    setDeleteStep(1);
    setDeleteConfirmText('');
    setDeletePin('');
    setDeletePinVerified(false);
    setDeleteBusy(false);
  };

  const handleRequestDeletePin = async () => {
    if (!user?.id || !user?.email) {
      setMessage({ msg: 'Missing account information. Please log in again.', type: 'error' });
      return;
    }
    setDeleteBusy(true);
    try {
      const response = await fetch(`${API_BASE}/auth/account-deletion/request-pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, email: user.email }),
      });
      const data = await response.json();
      if (!response.ok || !data?.success) throw new Error(data?.message || 'Failed to request deletion PIN');
      setDeleteStep(3);
      setMessage({ msg: 'Deletion PIN sent to your email.', type: 'success' });
      setTimeout(() => setMessage(null), 2500);
    } catch (err) {
      setMessage({ msg: err.message || 'Failed to request deletion PIN.', type: 'error' });
      setTimeout(() => setMessage(null), 3000);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleVerifyDeletePin = async () => {
    if (!/^\d{6}$/.test(deletePin)) {
      setMessage({ msg: 'Please enter a valid 6-digit PIN.', type: 'error' });
      return;
    }
    setDeleteBusy(true);
    try {
      const response = await fetch(`${API_BASE}/auth/account-deletion/verify-pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, email: user.email, pin: deletePin }),
      });
      const data = await response.json();
      if (!response.ok || !data?.success) throw new Error(data?.message || 'Invalid or expired PIN');
      setDeletePinVerified(true);
      setDeleteStep(4);
      setMessage({ msg: 'PIN verified. Final confirmation required.', type: 'success' });
      setTimeout(() => setMessage(null), 2500);
    } catch (err) {
      setMessage({ msg: err.message || 'Failed to verify PIN.', type: 'error' });
      setTimeout(() => setMessage(null), 3000);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleDeleteGuestAccount = async () => {
    if (!deletePinVerified) {
      setMessage({ msg: 'Please verify your PIN first.', type: 'error' });
      return;
    }
    setDeleteBusy(true);
    try {
      const response = await fetch(`${API_BASE}/auth/account-deletion/${user.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, pin: deletePin }),
      });
      const data = await response.json();
      if (!response.ok || !data?.success) throw new Error(data?.message || 'Failed to delete account');

      localStorage.removeItem('digireg_session');
      localStorage.removeItem('user');
      localStorage.removeItem('token');
      resetDeleteFlow();
      navigate('/', { replace: true });
    } catch (err) {
      setMessage({ msg: err.message || 'Failed to delete account.', type: 'error' });
      setTimeout(() => setMessage(null), 3000);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="profile-layout">
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(30px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideUpModal {
          from { opacity: 0; transform: translate(-50%, calc(-50% + 30px)); }
          to { opacity: 1; transform: translate(-50%, -50%); }
        }
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes popIn {
          0% { opacity: 0; transform: scale(0.85); }
          70% { transform: scale(1.04); }
          100% { opacity: 1; transform: scale(1); }
        }
        input[type="text"]:focus, input[type="password"]:focus, input[type="date"]:focus, textarea:focus, select:focus {
          border-color: #4318FF !important;
          box-shadow: 0 0 0 3px rgba(67, 24, 255, 0.1) !important;
          background-color: #fff !important;
        }
      `}</style>
      {/* SIDEBAR - Dashboard Style for Registrar */}
      <aside className={`${isRegistrar ? 'profile-sidebarRegistrar' : 'profile-sidebar'}${sideCollapsed ? ' collapsed' : ''}${sideHasInteracted ? ' animate' : ''}`}>
        <div className={isRegistrar ? 'profile-sidebarBrandRegistrar' : 'profile-sidebarBrand'}>
          <img src="/logo.png" alt="DigiReg Logo" style={{width: '72px', height: '72px', borderRadius: '10px', objectFit: 'contain'}} />
          <div style={{ flex: 1 }}>
            <div className={isRegistrar ? 'profile-brandTitleRegistrar' : 'profile-brandTitle'}>{isRegistrar ? 'Registrar Panel' : 'Student Portal'}</div>
          </div>
        </div>

        <nav className={isRegistrar ? 'profile-sideNavRegistrar' : 'profile-sideNav'}>
          {isRegistrar ? (
            <>
              <div className="profile-navLabelRegistrar">Menu</div>
              <button className="profile-navItemRegistrar" title="Dashboard" onClick={() => navigate('/dashboard', { state: { user } })}>
                <LayoutDashboard size={18} /><span className="profile-navText"> Dashboard</span>
              </button>
              <button className="profile-navItemRegistrar" title="Students" onClick={() => navigate('/dashboard', { state: { user, activeNav: 'Students' } })}>
                <Users size={18} /><span className="profile-navText"> Students</span>
              </button>
              <button className="profile-navItemRegistrar" title="Reports"><FileText size={18} /><span className="profile-navText"> Reports</span></button>
              <button className="profile-navItemActiveRegistrar" title="My Profile">
                <UserCircle size={18} /><span className="profile-navText"> My Profile</span>
              </button>
              <div className="profile-sidebarBottom">
                <button className="profile-navItemLogoutRegistrar" title="Sign Out" onClick={() => setSignOutModal({ show: true })}>
                  <LogOut size={18} /><span className="profile-navText"> Sign Out</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="profile-navGroupLabel">Main Menu</div>
              <button className="profile-navItem" title="Dashboard" onClick={() => navigate('/ApplicantDashboard', { state: { user } })}>
                <LayoutDashboard size={18} /><span className="profile-navText"> Dashboard</span>
              </button>
              <button className="profile-navItem" title="Request Document" onClick={() => navigate('/book', { state: { user } })}>
                <FilePlus size={18} /><span className="profile-navText"> Request Document</span>
              </button>
              <div className="profile-navGroupLabel">Account</div>
              <button className="profile-navItemActive" title="My Profile">
                <UserCircle size={18} /><span className="profile-navText"> My Profile</span>
              </button>
              <div className="profile-sidebarBottom">
                <button className="profile-navItemLogout" title="Sign Out" onClick={() => setSignOutModal({ show: true })}>
                  <LogOut size={18} /><span className="profile-navText"> Sign Out</span>
                </button>
              </div>
            </>
          )}
        </nav>
      </aside>


      <main className="profile-mainArea">
        <header className="profile-topNav">
          <div style={{display:'flex',alignItems:'center',gap:'14px'}}>
            <button
              className="profile-hamburger"
              onClick={() => { setSideHasInteracted(true); setSideCollapsed(c => { const next = !c; localStorage.setItem('sidebarCollapsed', String(next)); return next; }); }}
              aria-label="Toggle sidebar"
            >
              <Menu size={20} />
            </button>
            <h1 className="profile-pageTitle">Account Settings</h1>
          </div>
          <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
            <div style={{position: 'relative'}}>
              <button onClick={toggleNotif} className="student-notifIcon" aria-label="Notifications">
                <Bell size={20} />
                {unread > 0 && <div className="student-notifBadge">{unread}</div>}
              </button>
              {notifOpen && (
                <div style={{position: 'absolute', right: 0, top: 34, width: 320, backgroundColor: '#fff', border: '1px solid rgba(148,163,184,0.18)', borderRadius: 12, boxShadow: '0 12px 30px rgba(2,6,23,0.12)', zIndex: 1500}}>
                  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'12px 14px',borderBottom:'1px solid #e2e8f0',backgroundColor:'#f8fafc',color:'#0f172a',fontWeight:700}}>
                    <div style={{display:'flex',alignItems:'center',gap:6}}><Bell size={14}/> Notifications {unread > 0 && <span style={{backgroundColor:'#ef4444',color:'#fff',borderRadius:999,padding:'1px 6px',fontSize:'0.65rem',fontWeight:700}}>{unread}</span>}</div>
                    <div style={{display:'flex',gap:8}}>
                      <button onClick={() => { fetchNotifications(user.id); }} style={{background: 'transparent', border: 'none', color: '#4f46e5', cursor: 'pointer', fontWeight: 700, fontSize:'0.78rem'}}>↻ Refresh</button>
                      <button onClick={handleClearNotifications} style={{background:'transparent',border:'none',color:'#ef4444',cursor:'pointer',fontWeight:700,fontSize:'0.78rem'}}>Clear</button>
                    </div>
                  </div>
                  <div style={{maxHeight: 340, overflowY: 'auto'}}>
                    {notifications.length === 0 ? (
                      <div style={{padding: '24px 16px', color: '#94a3b8', textAlign:'center', fontSize:'0.85rem'}}>
                        <div style={{fontSize:'1.6rem',marginBottom:6}}>🔔</div>
                        No appointment updates yet
                      </div>
                    ) : (
                      notifications.map(n => {
                        const isNew = !readIds.has(n.id);
                        const dotColor = {pending:'#3b82f6',confirmed:'#10b981',approved:'#10b981',processing:'#f59e0b',incomplete:'#f59e0b',ready:'#f59e0b',for_claiming:'#8b5cf6',completed:'#10b981',cancelled:'#ef4444',rejected:'#ef4444',no_show:'#94a3b8','for pickup':'#8b5cf6'}[n.status]||'#94a3b8';
                        const chipBg = {pending:'#dbeafe',confirmed:'#dcfce7',approved:'#dcfce7',processing:'#fef3c7',incomplete:'#fef3c7',ready:'#fef3c7',for_claiming:'#f3e8ff',completed:'#dcfce7',cancelled:'#fee2e2',rejected:'#fee2e2',no_show:'#f1f5f9','for pickup':'#f3e8ff'}[n.status]||'#f1f5f9';
                        const chipLabel = {pending:'Pending',confirmed:'Confirmed',approved:'Approved',processing:'Processing',incomplete:'Incomplete',ready:'Ready',for_claiming:'For Claiming',completed:'Completed',cancelled:'Cancelled',rejected:'Rejected',no_show:'No Show','for pickup':'For Pickup'}[n.status]||n.status;
                        return (
                          <div
                            key={n.id}
                            style={{padding:'10px 14px',borderBottom:'1px solid rgba(148,163,184,0.08)',backgroundColor:isNew?'#f0f9ff':'#fff',borderLeft:isNew?`3px solid ${dotColor}`:'3px solid transparent',display:'flex',gap:10,alignItems:'flex-start',cursor:'pointer',transition:'background 0.15s'}}
                            onMouseEnter={e => e.currentTarget.style.backgroundColor='#f8fafc'}
                            onMouseLeave={e => e.currentTarget.style.backgroundColor=isNew?'#f0f9ff':'#fff'}
                            onClick={() => {
                              setNotifOpen(false);
                              navigate('/ApplicantDashboard', { state: { user, scrollToId: n.appointmentId } });
                            }}
                          >
                            <div style={{width:8,height:8,borderRadius:'50%',backgroundColor:dotColor,marginTop:5,flexShrink:0}} />
                            <div style={{flex:1,minWidth:0}}>
                              <div style={{fontSize:'0.82rem',color:'#0f172a',lineHeight:1.4,fontWeight:isNew?600:400}}>{n.msg}</div>
                              {n.adminComment && <div style={{fontSize:'0.73rem',color:'#64748b',marginTop:2,lineHeight:1.3}}>Note: {n.adminComment}</div>}
                              <div style={{display:'flex',alignItems:'center',gap:5,marginTop:3}}>
                                <span style={{fontSize:'0.72rem',color:'#94a3b8'}}>{n.time ? new Date(n.time).toLocaleString() : ''}</span>
                                <span style={{padding:'1px 6px',borderRadius:999,backgroundColor:chipBg,color:dotColor,fontSize:'0.65rem',fontWeight:700}}>{chipLabel}</span>
                                <span style={{fontSize:'0.65rem',color:'#94a3b8',marginLeft:'auto'}}>→ View</span>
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
            {message && (
              <div style={{padding: '12px 20px', borderRadius: '10px', fontSize: '0.85rem', fontWeight: '600', color: message.type === 'success' ? '#166534' : '#991b1b', backgroundColor: message.type === 'success' ? '#dcfce7' : '#fee2e2'}}>
                {message.msg}
              </div>
            )}
          </div>
        </header>

        {/* HERO BANNER — pinned outside scroll area, always visible at any zoom */}
        <div style={{padding: '18px 28px 0 28px', background: '#f0f4fa', flexShrink: 0}}>
          <div style={{borderRadius: '20px', overflow: 'hidden', boxShadow: '0 4px 20px rgba(15,23,42,0.10)'}}>
            <div style={{height: '120px', background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 40%, #4338ca 70%, #6366f1 100%)', position: 'relative'}}>
              <div style={{position: 'absolute', top: -30, right: -30, width: 140, height: 140, borderRadius: '50%', background: 'rgba(255,255,255,0.05)'}} />
              <div style={{position: 'absolute', top: 10, right: 60, width: 80, height: 80, borderRadius: '50%', background: 'rgba(255,255,255,0.04)'}} />
            </div>
            <div style={{backgroundColor: '#fff', padding: '0 28px 16px 28px', position: 'relative'}}>
              <div style={{width: 72, height: 72, borderRadius: '50%', background: 'linear-gradient(135deg, #4f46e5, #7c3aed)', color: '#fff', fontSize: '1.6rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'absolute', top: -36, left: 28, border: '4px solid #fff', boxShadow: '0 4px 16px rgba(79,70,229,0.35)'}}>
                {firstName[0]}
              </div>
              <div style={{display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', paddingTop: 42, gap: 16, flexWrap: 'wrap'}}>
                <div>
                  <h2 style={{margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a'}}>{fullName}</h2>
                  <div style={{display: 'flex', alignItems: 'center', gap: 10, marginTop: 5}}>
                    <span style={{padding: '3px 12px', borderRadius: 999, backgroundColor: '#ede9fe', color: '#4f46e5', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em'}}>
                      {isRegistrar ? 'Registrar Staff' : (user.role === 'guest' ? 'Guest User' : 'Student')}
                    </span>
                    <span style={{display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.76rem', color: '#10b981', fontWeight: 600}}>
                      <ShieldCheck size={12} /> Verified
                    </span>
                  </div>
                </div>
                <div style={{display: 'flex', gap: 10, flexShrink: 0, flexWrap: 'wrap'}}>
                  <button
                    onClick={() => setIsEditing(v => !v)}
                    style={{display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', background: isEditing ? '#6b7280' : 'linear-gradient(135deg,#4318FF,#6d28d9)', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontSize: '0.84rem', width: 'auto', height: 'auto', boxShadow: '0 3px 10px rgba(99,102,241,0.28)', transition: 'all 0.2s'}}
                    onMouseEnter={e => { e.currentTarget.style.transform='translateY(-2px)'; }}
                    onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)'; }}
                  >
                    ✎ {isEditing ? 'Cancel Edit' : 'Edit Profile'}
                  </button>
                  <button
                    onClick={() => {
                      if (isForcedPasswordChange) return;
                      setShowChangePassword(!showChangePassword);
                    }}
                    style={{display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', background: showChangePassword ? '#6b7280' : 'linear-gradient(135deg,#059669,#10b981)', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, cursor: isForcedPasswordChange ? 'not-allowed' : 'pointer', fontSize: '0.84rem', width: 'auto', height: 'auto', boxShadow: '0 3px 10px rgba(16,185,129,0.28)', transition: 'all 0.2s', opacity: isForcedPasswordChange ? 0.75 : 1}}
                    onMouseEnter={e => { e.currentTarget.style.transform='translateY(-2px)'; }}
                    onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)'; }}
                  >
                    🔒 {showChangePassword ? 'Cancel' : 'Change Password'}
                  </button>
                  {isGuestOwnProfile && (
                    <button
                      onClick={() => setShowDeleteModal(true)}
                      style={{display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', background: 'linear-gradient(135deg,#b91c1c,#ef4444)', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontSize: '0.84rem', width: 'auto', height: 'auto', boxShadow: '0 3px 10px rgba(239,68,68,0.28)', transition: 'all 0.2s'}}
                      onMouseEnter={e => { e.currentTarget.style.transform='translateY(-2px)'; }}
                      onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)'; }}
                    >
                      🗑 Delete Account
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <section className="profile-content" style={{padding: '16px 28px 24px 28px', display: 'flex', flexDirection: 'column', gap: '22px'}}>

          {/* INFO + EDIT GRID */}
          <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16}}>
            {/* Personal Info card */}
            <div style={{backgroundColor: '#fff', borderRadius: 16, padding: '20px 22px', boxShadow: '0 2px 10px rgba(15,23,42,0.07)', border: '1px solid rgba(148,163,184,0.1)'}}>
              <div style={{display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16}}>
                <div style={{width: 34, height: 34, borderRadius: 9, background: 'linear-gradient(135deg,#4338ca,#6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}><UserCircle size={15} color="#fff" /></div>
                <div>
                  <p style={{margin: 0, fontWeight: 700, fontSize: '0.9rem', color: '#0f172a'}}>Personal Information</p>
                  <p style={{margin: 0, fontSize: '0.73rem', color: '#94a3b8'}}>Official registrar details</p>
                </div>
              </div>
              <div style={{display: 'flex', flexDirection: 'column'}}>
                {[
                  {label: 'Full Name', value: fullName},
                  {label: 'Email', value: profile.email || user.email || '—'},
                  ...(user.role === 'guest'
                    ? []
                    : [{label: user.role === 'student' ? 'Student ID' : 'Employee No.', value: user.role === 'student' ? (user.id_number || '—') : (user.employee_number || '—')}]),
                  {label: 'Role', value: (user.role || '—').replace(/^\w/, c => c.toUpperCase())},
                ].map(({label, value}, i, arr) => (
                  <div key={i} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: i < arr.length - 1 ? '1px solid #f1f5f9' : 'none', gap: 8}}>
                    <span style={{fontSize: '0.81rem', color: '#64748b', fontWeight: 600, flexShrink: 0}}>{label}</span>
                    <span style={{fontSize: '0.84rem', color: '#0f172a', fontWeight: 700, textAlign: 'right', wordBreak: 'break-word', maxWidth: '60%'}}>{value}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Contact Details card — view/edit */}
            <div style={{backgroundColor: '#fff', borderRadius: 16, padding: '20px 22px', boxShadow: '0 2px 10px rgba(15,23,42,0.07)', border: '1px solid rgba(148,163,184,0.1)'}}>
              <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16}}>
                <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
                  <div style={{width: 34, height: 34, borderRadius: 9, background: 'linear-gradient(135deg,#059669,#10b981)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}><Phone size={15} color="#fff" /></div>
                  <div>
                    <p style={{margin: 0, fontWeight: 700, fontSize: '0.9rem', color: '#0f172a'}}>Contact Details</p>
                    <p style={{margin: 0, fontSize: '0.73rem', color: '#94a3b8'}}>Appointment updates</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsEditing(v => !v)}
                  style={{display: 'flex', alignItems: 'center', gap: 5, padding: '5px 13px', background: isEditing ? '#fee2e2' : '#f1f5f9', color: isEditing ? '#ef4444' : '#475569', border: 'none', borderRadius: 7, fontWeight: 700, cursor: 'pointer', fontSize: '0.77rem', width: 'auto', height: 'auto', transition: 'all 0.2s'}}
                >
                  {isEditing ? '✕ Cancel' : '✎ Edit'}
                </button>
              </div>
              {!isEditing ? (
                <div style={{display: 'flex', flexDirection: 'column'}}>
                  {[
                    {icon: <Phone size={13} color="#94a3b8" />, label: 'Mobile', value: profile.contact_number || 'Not provided'},
                    {icon: <Calendar size={13} color="#94a3b8" />, label: 'Birthday', value: profile.birthday ? new Date(profile.birthday.split('T')[0] + 'T00:00:00').toLocaleDateString('en-US', {year:'numeric',month:'long',day:'numeric'}) : 'Not provided'},
                    {icon: <User size={13} color="#94a3b8" />, label: 'Gender', value: profile.gender || 'Not specified'},
                    {icon: <MapPin size={13} color="#94a3b8" />, label: 'Address', value: profile.address || 'Not provided'},
                  ].map(({icon, label, value}, i) => (
                    <div key={i} style={{display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', padding: '9px 0', borderBottom: i < 3 ? '1px solid #f1f5f9' : 'none', gap: 8}}>
                      <span style={{display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.81rem', color: '#64748b', fontWeight: 600, flexShrink: 0}}>{icon} {label}</span>
                      <span style={{fontSize: '0.83rem', color: '#0f172a', fontWeight: 600, textAlign: 'right', maxWidth: '58%', wordBreak: 'break-word'}}>{value}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{display: 'flex', flexDirection: 'column', gap: 10}}>
                  {[
                    {label: 'Mobile Number', icon: <Phone size={14} />, type: 'text', val: profile.contact_number, fkey: 'contact_number'},
                    {label: 'Birthday', icon: <Calendar size={14} />, type: 'date', val: profile.birthday ? profile.birthday.split('T')[0] : '', fkey: 'birthday'},
                  ].map(f => (
                    <div key={f.fkey}>
                      <label style={{fontSize: '0.76rem', fontWeight: 700, color: '#64748b', display: 'block', marginBottom: 4}}>{f.label}</label>
                      <div style={{display: 'flex', alignItems: 'center', background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: 8, overflow: 'hidden'}}>
                        <span style={{padding: '8px 10px', color: '#94a3b8', flexShrink: 0, display: 'flex'}}>{f.icon}</span>
                        <input
                          type={f.type}
                          style={{flex: 1, border: 'none', background: 'transparent', padding: '8px 8px 8px 0', fontSize: '0.86rem', outline: 'none', minWidth: 0}}
                          value={f.val}
                          max={f.fkey === 'birthday' ? getLocalTodayYmd() : undefined}
                          maxLength={f.fkey === 'contact_number' ? 11 : undefined}
                          onChange={e => {
                            const value = f.fkey === 'contact_number' ? e.target.value.replace(/\D/g, '').slice(0, 11) : e.target.value;
                            setProfile({...profile, [f.fkey]: value});
                          }}
                        />
                      </div>
                      {f.fkey === 'contact_number' && (
                        <div style={{marginTop:4,fontSize:'0.72rem',color:'#94a3b8',textAlign:'right'}}>
                          {(profile.contact_number || '').length}/11 digits
                        </div>
                      )}
                    </div>
                  ))}
                  <div>
                    <label style={{fontSize: '0.76rem', fontWeight: 700, color: '#64748b', display: 'block', marginBottom: 4}}>Gender</label>
                    <div style={{display: 'flex', alignItems: 'center', background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: 8, overflow: 'hidden'}}>
                      <span style={{padding: '8px 10px', color: '#94a3b8', flexShrink: 0, display: 'flex'}}><User size={14} /></span>
                      <select style={{flex: 1, border: 'none', background: 'transparent', padding: '8px 8px 8px 0', fontSize: '0.86rem', outline: 'none', cursor: 'pointer', minWidth: 0}} value={profile.gender} onChange={e => setProfile({...profile, gender: e.target.value})}>
                        <option value="">Select</option><option value="Male">Male</option><option value="Female">Female</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label style={{fontSize: '0.76rem', fontWeight: 700, color: '#64748b', display: 'block', marginBottom: 4}}>Address</label>
                    <div style={{display: 'flex', alignItems: 'flex-start', background: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: 8, overflow: 'hidden'}}>
                      <span style={{padding: '8px 10px', paddingTop: 10, color: '#94a3b8', flexShrink: 0, display: 'flex'}}><MapPin size={14} /></span>
                      <textarea rows={2} maxLength={300} style={{flex: 1, border: 'none', background: 'transparent', padding: '8px 8px 8px 0', fontSize: '0.86rem', outline: 'none', resize: 'none', minWidth: 0}} value={profile.address} onChange={e => setProfile({...profile, address: e.target.value})} />
                    </div>
                    <div style={{marginTop:4,fontSize:'0.72rem',color:'#94a3b8',textAlign:'right'}}>
                      {(profile.address || '').length}/300
                    </div>
                  </div>
                  <button
                    onClick={() => { handleSave(); setIsEditing(false); }}
                    disabled={isSaving}
                    style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '10px 0', background: 'linear-gradient(135deg,#1e1b4b,#4338ca)', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, cursor: isSaving ? 'not-allowed' : 'pointer', fontSize: '0.86rem', width: 'auto', height: 'auto', opacity: isSaving ? 0.7 : 1, transition: 'all 0.2s'}}
                  >
                    {isSaving ? 'Saving...' : <><Save size={14} /> Save Changes</>}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* STATS ROW */}
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14}}>
            {(isRegistrar ? [
              {icon: <Users size={17} color="#3b82f6" />, label: 'Students Assisted', value: staffStats.studentsAssisted, bg: '#eff6ff'},
              {icon: <FileText size={17} color="#10b981" />, label: 'Appts Processed', value: staffStats.appointmentsProcessed, bg: '#f0fdf4'},
              {icon: <Clock size={17} color="#f59e0b" />, label: 'Avg Response', value: staffStats.avgResponseTime, bg: '#fffbeb', sm: true},
              {icon: <BarChart3 size={17} color="#8b5cf6" />, label: 'Member Since', value: new Date(staffStats.memberSince).toLocaleDateString(), bg: '#f5f3ff', sm: true},
            ] : [
              {icon: <FileText size={17} color="#3b82f6" />, label: 'Requests', value: userStats.requestsSubmitted, bg: '#eff6ff'},
              {icon: <CheckCircle size={17} color="#10b981" />, label: 'Completed', value: userStats.documentsCompleted, bg: '#f0fdf4'},
              {icon: <Clock size={17} color="#f59e0b" />, label: 'Avg Time', value: userStats.averageProcessingTime, bg: '#fffbeb', sm: true},
              {icon: <BarChart3 size={17} color="#8b5cf6" />, label: 'Member Since', value: new Date(userStats.memberSince).toLocaleDateString(), bg: '#f5f3ff', sm: true},
            ]).map((s, i) => (
              <div key={i} style={{backgroundColor: '#fff', borderRadius: 14, padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 2px 10px rgba(15,23,42,0.07)', border: '1px solid rgba(148,163,184,0.1)'}}>
                <div style={{width: 36, height: 36, borderRadius: 9, backgroundColor: s.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>{s.icon}</div>
                <div style={{minWidth: 0}}>
                  <div style={{fontSize: '0.58rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 2}}>{s.label}</div>
                  <div style={{fontSize: s.sm ? '0.88rem' : '1.3rem', fontWeight: 800, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{s.value}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Preferences / Staff Settings */}
          {!isRegistrar ? (
            <div style={{backgroundColor: '#fff', borderRadius: 16, padding: '20px 22px', boxShadow: '0 2px 10px rgba(15,23,42,0.07)', border: '1px solid rgba(148,163,184,0.1)'}}>
                <div style={{display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16}}>
                  <div style={{width: 34, height: 34, borderRadius: 9, background: 'linear-gradient(135deg,#f59e0b,#d97706)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}><Bell size={15} color="#fff" /></div>
                  <div>
                    <p style={{margin: 0, fontWeight: 700, fontSize: '0.9rem', color: '#0f172a'}}>Notification Preferences</p>
                    <p style={{margin: 0, fontSize: '0.73rem', color: '#94a3b8'}}>Choose how you receive updates</p>
                  </div>
                </div>
                <div style={{display: 'flex', flexDirection: 'column', gap: 10}}>
                  <label style={{display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.87rem', color: '#374151'}}>
                    <input
                      className="profile-notif-checkbox"
                      type="checkbox"
                      checked={notificationPrefs.statusUpdates}
                      onChange={(e) => updateNotificationPref('statusUpdates', e.target.checked)}
                    />
                    Send status update notifications
                  </label>
                  <label style={{display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.87rem', color: '#374151'}}>
                    <input
                      className="profile-notif-checkbox"
                      type="checkbox"
                      checked={notificationPrefs.readyPickup}
                      onChange={(e) => updateNotificationPref('readyPickup', e.target.checked)}
                    />
                    Notify when document is ready for pickup
                  </label>
                  <div style={{display: 'flex', alignItems: 'center', gap: 10, paddingTop: 6}}>
                    <button
                      onClick={saveNotificationPrefs}
                      disabled={!notifPrefsDirty || notifPrefsSaving}
                      style={{
                        width: 'auto',
                        height: 'auto',
                        border: 'none',
                        borderRadius: 8,
                        padding: '7px 12px',
                        background: (!notifPrefsDirty || notifPrefsSaving) ? '#cbd5e1' : '#2563eb',
                        color: '#fff',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: (!notifPrefsDirty || notifPrefsSaving) ? 'not-allowed' : 'pointer',
                      }}
                    >
                      {notifPrefsSaving ? 'Saving...' : 'Save Preferences'}
                    </button>
                    {notifPrefsMessage && (
                      <span style={{fontSize: '0.76rem', color: notifPrefsMessage.includes('Failed') ? '#dc2626' : '#15803d', fontWeight: 600}}>
                        {notifPrefsMessage}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{backgroundColor: '#fff', borderRadius: 16, padding: '20px 22px', boxShadow: '0 2px 10px rgba(15,23,42,0.07)', border: '1px solid rgba(148,163,184,0.1)'}}>
                <div style={{display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16}}>
                  <div style={{width: 34, height: 34, borderRadius: 9, background: 'linear-gradient(135deg,#0891b2,#0284c7)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}><ShieldCheck size={15} color="#fff" /></div>
                  <div>
                    <p style={{margin: 0, fontWeight: 700, fontSize: '0.9rem', color: '#0f172a'}}>Staff Settings</p>
                    <p style={{margin: 0, fontSize: '0.73rem', color: '#94a3b8'}}>Configure registrar preferences</p>
                  </div>
                </div>
                <div style={{display: 'flex', flexDirection: 'column', gap: 10}}>
                  {[
                    ['Receive email notifications for new appointments', true],
                    ['Receive alerts for urgent document requests', true],
                    ['Enable auto-assignment of pending requests', false],
                    ['Show availability status to students', true],
                  ].map(([lbl, chk], i) => (
                    <label key={i} style={{display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.87rem', color: '#374151'}}>
                      <input type="checkbox" defaultChecked={chk} style={{width: 15, height: 15, cursor: 'pointer', accentColor: '#4f46e5'}} />
                      {lbl}
                    </label>
                  ))}
                </div>
              </div>
            )}

          {/* CHANGE PASSWORD MODAL */}
          {isViewingOwnProfile && showChangePassword && (
            <>
              <div style={{position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 999, animation: 'fadeIn 0.3s ease-out', backdropFilter: 'blur(4px)'}} onClick={() => {
                if (isForcedPasswordChange) return;
                setShowChangePassword(false);
                setPasswordMessage(null);
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
              }} />
              <div style={{position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', backgroundColor: '#fff', borderRadius: '20px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', zIndex: 1000, width: '90%', maxWidth: '420px', padding: '36px', animation: 'slideUpModal 0.4s cubic-bezier(0.34,1.56,0.64,1)'}}>
                <h3 style={{margin: '0 0 24px 0', fontSize: '1.2rem', fontWeight: 800, color: '#0f172a'}}>Change Password</h3>
                {passwordMessage && (
                  <div style={{marginBottom: 14, backgroundColor: passwordMessage.type === 'success' ? '#dcfce7' : '#fee2e2', border: `1px solid ${passwordMessage.type === 'success' ? '#86efac' : '#fecaca'}`, color: passwordMessage.type === 'success' ? '#166534' : '#991b1b', borderRadius: 10, padding: '10px 12px', fontSize: '0.83rem', fontWeight: 600}}>
                    {passwordMessage.msg}
                  </div>
                )}
                {isForcedPasswordChange && (
                  <div style={{marginBottom: 14, backgroundColor: '#fff7ed', border: '1px solid #fdba74', color: '#9a3412', borderRadius: 10, padding: '10px 12px', fontSize: '0.83rem', fontWeight: 600}}>
                    Password update is required before you can continue.
                  </div>
                )}
                {[
                  {label: 'Current Password', val: currentPassword, set: setCurrentPassword, vis: showPasswordFields.current, key: 'current'},
                  {label: 'New Password', val: newPassword, set: setNewPassword, vis: showPasswordFields.new, key: 'new'},
                  {label: 'Confirm Password', val: confirmPassword, set: setConfirmPassword, vis: showPasswordFields.confirm, key: 'confirm'},
                ].map(f => (
                  <div key={f.key} style={{marginBottom: 18}}>
                    <label style={{fontSize: '0.88rem', fontWeight: 700, color: '#0f172a', display: 'block', marginBottom: 6}}>{f.label}</label>
                    <div style={{display: 'flex', alignItems: 'center', backgroundColor: '#f8fafc', border: '1.5px solid #e2e8f0', borderRadius: 9, overflow: 'hidden'}}>
                      <input
                        type={f.vis ? 'text' : 'password'}
                        value={f.val}
                        onChange={e => f.set(e.target.value)}
                        placeholder={`Enter ${f.label.toLowerCase()}`}
                        style={{flex: 1, border: 'none', background: 'transparent', padding: '10px 12px', fontSize: '0.9rem', outline: 'none', minWidth: 0}}
                      />
                      <span onClick={() => setShowPasswordFields({...showPasswordFields, [f.key]: !showPasswordFields[f.key]})}
                        style={{padding: '10px 12px', cursor: 'pointer', color: '#64748b', display: 'flex', alignItems: 'center', flexShrink: 0}}>
                        {f.vis ? <EyeOff size={17} /> : <Eye size={17} />}
                      </span>
                    </div>
                  </div>
                ))}
                <div style={{display: 'flex', gap: 10, marginTop: 8}}>
                  <button onClick={handleChangePassword} disabled={isSaving}
                    style={{flex: 1, padding: '11px', background: 'linear-gradient(135deg,#4338ca,#6366f1)', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, cursor: isSaving ? 'not-allowed' : 'pointer', fontSize: '0.9rem', width: 'auto', height: 'auto', opacity: isSaving ? 0.6 : 1, transition: 'all 0.2s'}}>
                    {isSaving ? 'Updating...' : 'Update Password'}
                  </button>
                  {!isForcedPasswordChange && (
                    <button onClick={() => { setShowChangePassword(false); setPasswordMessage(null); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); }}
                      style={{flex: 1, padding: '11px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontSize: '0.9rem', width: 'auto', height: 'auto', transition: 'all 0.2s'}}>
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </main>

      {/* SIGN OUT CONFIRMATION MODAL */}
      {signOutModal.show && (
        <div style={{position:'fixed',inset:0,zIndex:9999,display:'flex',alignItems:'center',justifyContent:'center',backgroundColor:'rgba(0,0,0,0.5)',backdropFilter:'blur(4px)'}}>
          <div style={{backgroundColor:'#fff',borderRadius:'20px',padding:'36px 32px',width:320,textAlign:'center',boxShadow:'0 24px 64px rgba(0,0,0,0.35)',border:'1px solid rgba(239,68,68,0.2)'}}>
            <div style={{backgroundColor:'#fef2f2',color:'#ef4444',width:56,height:56,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 20px'}}>
              <LogOut color="#ef4444" size={24} />
            </div>
            <h3 style={{color:'#1e293b',marginBottom:8,fontWeight:700}}>Sign Out</h3>
            <p style={{color:'#64748b',marginBottom:'24px',fontSize:'0.9rem'}}>Are you sure you want to sign out?</p>
            <div style={{display:'flex',gap:'12px'}}>
              <button
                onClick={() => setSignOutModal({ show: false })}
                style={{flex:1,backgroundColor:'#f1f5f9',color:'#64748b',padding:'12px',borderRadius:'10px',border:'none',cursor:'pointer',fontWeight:600,fontSize:'0.9rem'}}
              >Cancel</button>
              <button
                onClick={() => { setSignOutModal({ show: false }); localStorage.removeItem('digireg_session'); localStorage.removeItem('user'); localStorage.removeItem('token'); navigate('/'); }}
                style={{flex:1,backgroundColor:'#ef4444',color:'#fff',padding:'12px',borderRadius:'10px',border:'none',cursor:'pointer',fontWeight:700,fontSize:'0.9rem'}}
              >Sign Out</button>
            </div>
          </div>
        </div>
      )}

      {showDeleteModal && isGuestOwnProfile && (
        <div style={{position:'fixed',inset:0,zIndex:10001,display:'flex',alignItems:'center',justifyContent:'center',backgroundColor:'rgba(0,0,0,0.55)',backdropFilter:'blur(4px)'}}>
          <div style={{background:'#fff',borderRadius:18,padding:'26px 24px',width:'92%',maxWidth:420,boxShadow:'0 25px 50px rgba(0,0,0,0.3)'}}>
            <h3 style={{margin:'0 0 10px 0',fontWeight:800,color:'#111827'}}>Delete Your Account</h3>
            {deleteStep === 1 && (
              <>
                <p style={{margin:'0 0 14px 0',color:'#4b5563',fontSize:'0.9rem'}}>This action is permanent. All your guest account access will be removed.</p>
                <div style={{display:'flex',gap:10}}>
                  <button onClick={resetDeleteFlow} style={{flex:1,padding:'11px',border:'none',borderRadius:10,background:'#e5e7eb',color:'#374151',fontWeight:700,cursor:'pointer'}}>Cancel</button>
                  <button onClick={() => setDeleteStep(2)} style={{flex:1,padding:'11px',border:'none',borderRadius:10,background:'#dc2626',color:'#fff',fontWeight:700,cursor:'pointer'}}>Continue</button>
                </div>
              </>
            )}
            {deleteStep === 2 && (
              <>
                <p style={{margin:'0 0 8px 0',color:'#4b5563',fontSize:'0.9rem'}}>Type <strong>DELETE</strong> to confirm you understand this is irreversible.</p>
                <input
                  type="text"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value.toUpperCase())}
                  placeholder="Type DELETE"
                  style={{width:'100%',padding:'10px 12px',borderRadius:10,border:'1.5px solid #e5e7eb',outline:'none',fontWeight:700,marginBottom:12}}
                />
                <div style={{display:'flex',gap:10}}>
                  <button onClick={() => setDeleteStep(1)} style={{flex:1,padding:'11px',border:'none',borderRadius:10,background:'#e5e7eb',color:'#374151',fontWeight:700,cursor:'pointer'}}>Back</button>
                  <button
                    onClick={handleRequestDeletePin}
                    disabled={deleteConfirmText !== 'DELETE' || deleteBusy}
                    style={{flex:1,padding:'11px',border:'none',borderRadius:10,background:(deleteConfirmText !== 'DELETE' || deleteBusy)?'#cbd5e1':'#dc2626',color:'#fff',fontWeight:700,cursor:(deleteConfirmText !== 'DELETE' || deleteBusy)?'not-allowed':'pointer'}}
                  >
                    {deleteBusy ? 'Sending PIN...' : 'Send PIN'}
                  </button>
                </div>
              </>
            )}
            {deleteStep === 3 && (
              <>
                <p style={{margin:'0 0 8px 0',color:'#4b5563',fontSize:'0.9rem'}}>Enter the 6-digit PIN sent to your email.</p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={deletePin}
                  onChange={(e) => setDeletePin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit PIN"
                  style={{width:'100%',padding:'10px 12px',borderRadius:10,border:'1.5px solid #e5e7eb',outline:'none',fontWeight:700,letterSpacing:'0.2em',textAlign:'center',marginBottom:12}}
                />
                <div style={{display:'flex',gap:10}}>
                  <button onClick={() => setDeleteStep(2)} style={{flex:1,padding:'11px',border:'none',borderRadius:10,background:'#e5e7eb',color:'#374151',fontWeight:700,cursor:'pointer'}}>Back</button>
                  <button
                    onClick={handleVerifyDeletePin}
                    disabled={deletePin.length !== 6 || deleteBusy}
                    style={{flex:1,padding:'11px',border:'none',borderRadius:10,background:(deletePin.length !== 6 || deleteBusy)?'#cbd5e1':'#2563eb',color:'#fff',fontWeight:700,cursor:(deletePin.length !== 6 || deleteBusy)?'not-allowed':'pointer'}}
                  >
                    {deleteBusy ? 'Verifying...' : 'Verify PIN'}
                  </button>
                </div>
              </>
            )}
            {deleteStep === 4 && (
              <>
                <p style={{margin:'0 0 14px 0',color:'#991b1b',fontSize:'0.9rem',fontWeight:700}}>Final confirmation: delete your guest account now?</p>
                <div style={{display:'flex',gap:10}}>
                  <button onClick={resetDeleteFlow} style={{flex:1,padding:'11px',border:'none',borderRadius:10,background:'#e5e7eb',color:'#374151',fontWeight:700,cursor:'pointer'}}>Cancel</button>
                  <button
                    onClick={handleDeleteGuestAccount}
                    disabled={!deletePinVerified || deleteBusy}
                    style={{flex:1,padding:'11px',border:'none',borderRadius:10,background:(!deletePinVerified || deleteBusy)?'#cbd5e1':'#b91c1c',color:'#fff',fontWeight:700,cursor:(!deletePinVerified || deleteBusy)?'not-allowed':'pointer'}}
                  >
                    {deleteBusy ? 'Deleting...' : 'Delete Permanently'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <style>{`
        input:focus, select:focus, textarea:focus {
          outline: none;
          border-color: #3b82f6 !important;
          background-color: #fff !important;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1) !important;
          transition: all 0.3s ease;
        }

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
        className="profile-helpFab"
      ><Phone size={20} /></button>

      {/* Help / Contact Modal */}
      {showHelpModal && (
        <div
          onClick={() => setShowHelpModal(false)}
          className="profile-helpOverlay"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="profile-helpModal"
          >
            <div className="profile-helpHeader">
              <div className="profile-helpTitleWrap">
                <div className="profile-helpTitle">Contact the Registrar</div>
                <div className="profile-helpSubtitle">Registrar&apos;s Office contact details</div>
              </div>
              <button
                onClick={() => setShowHelpModal(false)}
                className="profile-helpClose"
                aria-label="Close contact modal"
              ><X size={16} /></button>
            </div>
            <div className="profile-helpContactList">
              <a
                href={`mailto:${registrarContact.email}`}
                className="profile-helpContactItem"
              >
                <div className="profile-helpContactIcon"><Mail size={16} /></div>
                <div className="profile-helpContactTextWrap">
                  <div className="profile-helpContactLabel">Email</div>
                  <div className="profile-helpContactValue">{registrarContact.email}</div>
                </div>
              </a>
              <a
                href={`tel:${registrarContact.phone.replace(/[^\d+]/g, '')}`}
                className="profile-helpContactItem"
              >
                <div className="profile-helpContactIcon"><Phone size={16} /></div>
                <div className="profile-helpContactTextWrap">
                  <div className="profile-helpContactLabel">Landline</div>
                  <div className="profile-helpContactValue">{registrarContact.phone}</div>
                </div>
              </a>
              <a
                href={`tel:${registrarContact.mobile.replace(/[^\d+]/g, '')}`}
                className="profile-helpContactItem"
              >
                <div className="profile-helpContactIcon"><Smartphone size={16} /></div>
                <div className="profile-helpContactTextWrap">
                  <div className="profile-helpContactLabel">Mobile</div>
                  <div className="profile-helpContactValue">{registrarContact.mobile}</div>
                </div>
              </a>
            </div>
            <div className="profile-helpFooter">Office Hours: Mon-Fri, 8:00 AM - 5:00 PM</div>
          </div>
        </div>
      )}
    </div>
  );
};

// Profile component without DarkModeToggle
const Profile = () => {
  return <ProfileContent />;
};

export default Profile;



