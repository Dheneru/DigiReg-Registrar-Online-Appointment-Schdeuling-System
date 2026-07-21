import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  PieChart as RechartsPie, Pie, Cell,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
  Users, Clock, CheckCircle, XCircle, Search,
  Edit3, Calendar, FileText, Download, Activity,
  LogOut, PieChart, Menu, X, ChevronLeft, User, Eye, EyeOff, Plus, Trash2, RefreshCw,
  Loader, Lock, Mail, MoreVertical, Settings
} from 'lucide-react';
import { Bell } from 'lucide-react';
import useDashboardViewModel from '../hooks/useDashboardViewModel';
import { API_BASE, STATIC_BASE } from '../config/api';
import './Dashboard.css';

const RegistrarPanel = () => {
  const {
    appointments,
    isLoading,
    updateStatus,
    fetchAppointments
  } = useDashboardViewModel();

  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state && typeof location.state === 'object' ? location.state : {};
  const _storedSession = (() => { try { return JSON.parse(localStorage.getItem('digireg_session') || 'null'); } catch { return null; } })();
  const currentUser = (navState.user && typeof navState.user === 'object' ? navState.user : (Object.keys(navState).length > 1 ? navState : null)) || _storedSession;
  useEffect(() => { if (!currentUser?.id) navigate('/'); }, []);
  const initialActiveNav = navState.activeNav || 'Dashboard';
  const [searchTerm, setSearchTerm] = useState("");
  const [studentSearchTerm, setStudentSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'pending' | 'active' | 'done'
  const [apptPage, setApptPage] = useState(1);
  const APPT_PAGE_SIZE = 10;
  const [auditLogsPage, setAuditLogsPage] = useState(1);
  const AUDIT_LOGS_PAGE_SIZE = 10;
  const [editingApp, setEditingApp] = useState(null);
  const [editForm, setEditForm] = useState({ purpose: '', ready_date: '', admin_comment: '', isNewApproval: false, payment_amount: '' });
  const [rejectModal, setRejectModal] = useState({ show: false, app: null });
  const [rejectReason, setRejectReason] = useState('');
  const [doneModal, setDoneModal] = useState({ show: false, app: null });
  const [noShowModal, setNoShowModal] = useState({ show: false, app: null });
  const [noShowReason, setNoShowReason] = useState('');
  const [pendingActionsOpen, setPendingActionsOpen] = useState(null);

  // Incomplete requirements modal
  const MISSING_OPTIONS = [
    'Valid ID',
    'Payment Receipt',
    'Authorization Letter',
    'Request Form',
    'Certificate of Enrollment',
    'Clearance',
    'Passport / Birth Certificate',
  ];
  const [incompleteModal, setIncompleteModal] = useState({ show: false, app: null });
  const [missingItems, setMissingItems] = useState([]);
  const [customMissing, setCustomMissing] = useState('');
  const [returnByDate, setReturnByDate] = useState('');
  const [actionsPanel, setActionsPanel] = useState({ show: false, app: null });
  const [cancelModal, setCancelModal] = useState({ show: false, app: null });
  const [cancelReason, setCancelReason] = useState('');
  const [docUpdating, setDocUpdating] = useState({});
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 1024);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 1024);
  const [studentModal, setStudentModal] = useState({ show: false, student: null });
  const [activeNav, setActiveNav] = useState(initialActiveNav);
  const activeNavRef = useRef(initialActiveNav);
  useEffect(() => { activeNavRef.current = activeNav; }, [activeNav]);
  const [students, setStudents] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [readIds, setReadIds] = useState(() => new Set(JSON.parse(localStorage.getItem('registrar_read_ids') || '[]')));
  const [signOutModal, setSignOutModal] = useState({ show: false });
  const [quickConfirm, setQuickConfirm] = useState({ show: false, title: '', body: '', confirmText: '', confirmColor: '#166534', onConfirm: null });
  const [currentUserProfile, setCurrentUserProfile] = useState(currentUser && Object.keys(currentUser).length > 0 ? currentUser : null);

  // Weekend helpers
  const isWeekend = (dateStr) => {
    if (!dateStr) return false;
    const day = new Date(dateStr + 'T00:00:00').getDay();
    return day === 0 || day === 6;
  };
  const getTodayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
  const getTomorrowStr = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  const isFutureBirthday = (raw) => {
    const value = String(raw || '').trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    return value > getTodayStr();
  };
  const [resetPasswordModal, setResetPasswordModal] = useState({ show: false });
  const [resetPasswordForm, setResetPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [resetPasswordMsg, setResetPasswordMsg] = useState({ type: '', text: '' });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileFormData, setProfileFormData] = useState({
    contact_number: '',
    gender: '',
    birthday: '',
    address: ''
  });
  const [profileMessage, setProfileMessage] = useState({ type: '', text: '' });
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const ADDRESS_ALLOWED_REGEX = /^[A-Za-z0-9\s.,#\-\/()']+$/;
  const [paySettings, setPaySettings] = useState({ gcash_number: '', gcash_name: '', bdo_number: '', bdo_name: '' });
  const [regContact, setRegContact] = useState({ registrar_email: '', registrar_phone: '', registrar_mobile: '' });
  const [isSavingPaySettings, setIsSavingPaySettings] = useState(false);
  const [isSavingRegContact, setIsSavingRegContact] = useState(false);
  const [paySettingsMsg, setPaySettingsMsg] = useState(null);
  const [regContactMsg, setRegContactMsg] = useState(null);
  const [docTypesAdmin, setDocTypesAdmin] = useState([]);
  const [docTypesLoading, setDocTypesLoading] = useState(false);
  const [docTypesMessage, setDocTypesMessage] = useState(null);
  const [newDocForm, setNewDocForm] = useState({ name: '', price: '' });
  const [editingDocId, setEditingDocId] = useState(null);
  const [editingDocForm, setEditingDocForm] = useState({ name: '', price: '' });
  const [isSavingDoc, setIsSavingDoc] = useState(false);
  const [docTypesLegacyMode, setDocTypesLegacyMode] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLogsLoading, setAuditLogsLoading] = useState(false);
  const [auditLogsError, setAuditLogsError] = useState('');
  const [activeChartFilter, setActiveChartFilter] = useState(null); // e.g. 'pending' | 'approved' | etc.
  const unread = notifications.filter(n => !readIds.has(n.id)).length;

  // Actor object used for audit tracking on every appointment action
  const registrarActor = {
    name: `${currentUserProfile?.first_name || ''} ${currentUserProfile?.last_name || ''}`.trim() || 'Registrar',
    role: 'registrar',
  };
  const settingsAuthHeaders = useMemo(() => ({
    'X-User-Role': (currentUserProfile?.role || currentUser?.role || '').toLowerCase(),
    'X-User-Id': String(currentUserProfile?.id || currentUser?.id || ''),
  }), [currentUserProfile?.role, currentUserProfile?.id, currentUser?.role, currentUser?.id]);

  const STATUS_COLORS = {
    pending:      '#f59e0b',
    approved:     '#3b82f6',
    ready:        '#10b981',
    incomplete:   '#f97316',
    for_claiming: '#8b5cf6',
    completed:    '#22c55e',
    rejected:     '#ef4444',
    no_show:      '#6b7280',
    cancelled:    '#94a3b8',
  };

  const statsData = useMemo(() => {
    const groups = [
      { key: 'pending',      label: 'Pending',      statuses: ['pending'] },
      { key: 'approved',     label: 'Approved',     statuses: ['approved', 'ready'] },
      { key: 'active',       label: 'Active',       statuses: ['incomplete', 'for_claiming'] },
      { key: 'completed',    label: 'Completed',    statuses: ['completed'] },
      { key: 'rejected',     label: 'Rejected / Declined', statuses: ['rejected'] },
      { key: 'no_show',      label: 'No Show',      statuses: ['no_show'] },
      { key: 'cancelled',    label: 'Cancelled',    statuses: ['cancelled'] },
    ];
    const PIE_COLORS = ['#f59e0b','#3b82f6','#f97316','#22c55e','#ef4444','#6b7280','#94a3b8'];
    return groups.map((g, i) => ({
      ...g,
      value: appointments.filter(a => g.statuses.includes(a.status)).length,
      color: PIE_COLORS[i],
    })).filter(g => g.value > 0);
  }, [appointments]);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/appointments`);
      if (!res.ok) return;
      const appts = await res.json();
      const statusMsg = {
        pending:       (a) => `📋 New credential request from ${a.display_name || a.username || 'a student'} for "${a.purpose}"`,
        approved:      (a) => `✅ Approved: ${a.display_name || a.username}'s request for "${a.purpose}" — documents being prepared`,
        processing:    (a) => `🔄 Processing: ${a.display_name || a.username}'s request for "${a.purpose}"`,
        incomplete:    (a) => `⚠️ Incomplete requirements: ${a.display_name || a.username} — "${a.purpose}"`,
        ready:         (a) => `🏫 Ready for pickup: ${a.display_name || a.username}'s documents for "${a.purpose}"`,
        for_claiming:  (a) => `📦 Marked for claiming: ${a.display_name || a.username} — "${a.purpose}"`,
        completed:     (a) => `🎉 Completed: ${a.display_name || a.username}'s request for "${a.purpose}"`,
        cancelled:     (a) => `❌ Cancelled: ${a.display_name || a.username} — "${a.purpose}"`,
        rejected:      (a) => `❌ Rejected: ${a.display_name || a.username}'s request for "${a.purpose}"`,
        no_show:       (a) => `📭 No-show: ${a.display_name || a.username} missed pickup for "${a.purpose}"`,
      };
      // Build status-based notifications
      const statusNotifs = appts
        .filter(a => a.status && statusMsg[a.status.toLowerCase()])
        .map(a => ({
          id: `appt-${a.id}-${a.status}`,
          appointmentId: a.id,
          appointmentData: a,
          msg: statusMsg[a.status.toLowerCase()](a),
          time: a.updated_at || a.created_at,
          status: a.status.toLowerCase(),
          adminComment: a.admin_comment,
        }));
      // Detect payment proof submissions
      const paymentNotifs = appts
        .filter(a => a.payment_status === 'submitted')
        .map(a => ({
          id: `payment-${a.id}`,
          appointmentId: a.id,
          appointmentData: a,
          msg: `💳 Payment proof submitted by ${a.display_name || a.username} for "${a.purpose}" — needs verification`,
          time: a.updated_at || a.created_at,
          status: 'payment_submitted',
          adminComment: null,
        }));
      const suppressed = (() => { try { return new Set(JSON.parse(localStorage.getItem('registrar_suppressed_ids') || '[]')); } catch { return new Set(); } })();
      const notifs = [...statusNotifs, ...paymentNotifs]
        .sort((x, b) => new Date(b.time) - new Date(x.time))
        .filter(n => !suppressed.has(n.id))
        .slice(0, 25);
      setNotifications(notifs);
    } catch {}
  }, []);

  useEffect(() => { fetchNotifications(); }, [fetchNotifications]);

  const toggleNotif = () => {
    const opening = !notifOpen;
    setNotifOpen(opening);
    if (opening) {
      // mark all current as read
      const newIds = new Set([...readIds, ...notifications.map(n => n.id)]);
      setReadIds(newIds);
      localStorage.setItem('registrar_read_ids', JSON.stringify([...newIds]));
    }
  };

  const handleClearNotifications = async () => {
    const uid = currentUserProfile?.id || currentUser?.id;
    if (uid) {
      try { await fetch(`${API_BASE}/notifications/user/${uid}/clear-all`, { method: 'DELETE' }); } catch {}
    }
    try {
      const cur = new Set(JSON.parse(localStorage.getItem('registrar_suppressed_ids') || '[]'));
      notifications.forEach(n => cur.add(n.id));
      localStorage.setItem('registrar_suppressed_ids', JSON.stringify([...cur]));
    } catch {}
    setNotifications([]);
    setReadIds(new Set());
    localStorage.removeItem('registrar_read_ids');
  };

  const openStudentModal = async (app) => {
    console.log('Opening student modal for appointment:', app);
    console.log('Available students:', students.length);
    
    // Check if user_id exists, otherwise try to find user by display_name
    if (!app.user_id) {
      console.warn('No user_id found for appointment, trying to lookup by display_name:', app.display_name);
      
      // Try multiple matching strategies
      const displayNameLower = app.display_name?.toLowerCase().trim();
      let student = null;
      
      // Strategy 1: Exact match on full name
      student = students.find(s => {
        const fullName = `${s.first_name || ''} ${s.middle_name || ''} ${s.last_name || ''} ${s.extension_name || ''}`.trim().toLowerCase();
        const simpleName = `${s.first_name || ''} ${s.last_name || ''}`.trim().toLowerCase();
        return fullName === displayNameLower || simpleName === displayNameLower;
      });
      
      // Strategy 2: Partial match if exact fails
      if (!student) {
        student = students.find(s => {
          const fullName = `${s.first_name || ''} ${s.middle_name || ''} ${s.last_name || ''}`.toLowerCase();
          return fullName.includes(displayNameLower) || displayNameLower.includes(s.first_name?.toLowerCase() || '');
        });
      }
      
      // Strategy 3: Email match
      if (!student) {
        student = students.find(s => 
          s.email?.toLowerCase() === displayNameLower ||
          s.personal_email?.toLowerCase() === displayNameLower
        );
      }
      
      if (student) {
        console.log('Found student by name lookup:', student);
        setStudentModal({ show: true, student: student, appointment: app });
        return;
      }
      
      // If no student found, show modal with basic info from appointment
      console.warn('Could not find student in database, showing basic info');
      setStudentModal({ 
        show: true, 
        student: { 
          first_name: app.display_name?.split(' ')[0] || 'Unknown',
          last_name: app.display_name?.split(' ').slice(1).join(' ') || '',
          id: 'N/A'
        }, 
        appointment: app 
      });
      return;
    }
    
    try {
      const response = await fetch(`${API_BASE}/auth/profile/${app.user_id}`);
      const data = await response.json();
      if (data.success) {
        setStudentModal({ show: true, student: data.user, appointment: app });
      } else {
        // If API fails, try local lookup
        const localStudent = students.find(s => s.id === app.user_id);
        if (localStudent) {
          setStudentModal({ show: true, student: localStudent, appointment: app });
        }
      }
    } catch (error) {
      console.error('Error fetching student details:', error);
      // Try local lookup as fallback
      const localStudent = students.find(s => s.id === app.user_id);
      if (localStudent) {
        setStudentModal({ show: true, student: localStudent, appointment: app });
      }
    }
  };




  const openStudentById = async (userId) => {
    try {
      const response = await fetch(`${API_BASE}/auth/profile/${userId}`);
      const data = await response.json();
      const user = data?.user || data?.data?.user || data?.data || data;
      if (user && data?.success !== false) {
        setStudentModal({ show: true, student: user, appointment: null });
      }
    } catch {
      return;
    }
  };

  const today = new Date().toISOString().split('T')[0];

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 1024;
      setIsMobile(mobile);
      if (!mobile) setSidebarOpen(true);
      else { setSidebarOpen(false); setSidebarCollapsed(false); }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    fetchAppointments();
    // Poll every 3 s as a safety net — skip while Reports tab is open to stop chart flickering
    const interval = setInterval(() => { if (activeNavRef.current !== 'Reports') fetchAppointments(); }, 3000);
    // Also refresh immediately whenever another tab (e.g. StudentDashboard)
    // updates an appointment — eliminates the stale-state window entirely
    const handleCrossTabUpdate = (e) => {
      if (e.key === 'digireg-appointment-updated') fetchAppointments();
    };
    window.addEventListener('storage', handleCrossTabUpdate);
    return () => {
      clearInterval(interval);
      window.removeEventListener('storage', handleCrossTabUpdate);
    };
  }, [fetchAppointments]);

  useEffect(() => {
    const loadStudents = async () => {
      try {
        console.log('Loading all users...');
        const res = await fetch(`${API_BASE}/auth/users`, { headers: settingsAuthHeaders });
        if (!res.ok) {
          console.error('Failed to load users:', res.status, res.statusText);
          setStudents([]);
          return;
        }
        const data = await res.json();
        console.log('Users API response:', data);
        if (Array.isArray(data)) {
          console.log(`Loaded ${data.length} users:`, data.map(u => ({ id: u.id, role: u.role, name: `${u.first_name} ${u.last_name}` })));
          setStudents(data); // Show all users in Accounts tab
        } else {
          console.error('Invalid response format:', data);
        }
      } catch (err) {
        console.error('Error loading users:', err);
      }
    };
    loadStudents();
  }, [activeNav, settingsAuthHeaders]);

  useEffect(() => {
    const fetchUserProfile = async () => {
      if (currentUserProfile && Object.keys(currentUserProfile).length > 3) return;
      try {
        const storedUser = localStorage.getItem('user');
        if (storedUser) {
          const userData = JSON.parse(storedUser);
          if (userData.email) {
            setCurrentUserProfile(userData);
            return;
          }
        }
        const res = await fetch(`${API_BASE}/auth/users`, { headers: settingsAuthHeaders });
        if (res.ok) {
          const data = await res.json();
          const users = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
          if (users.length > 0) {
            const currentLoggedInUser = users.find(user => user.email === currentUser?.email) || users[0];
            console.log('User profile loaded:', currentLoggedInUser);
            setCurrentUserProfile(currentLoggedInUser);
            localStorage.setItem('user', JSON.stringify(currentLoggedInUser));
          }
        }
      } catch (err) {
        console.error('Error fetching user profile:', err);
      }
    };
    fetchUserProfile();
  }, [currentUser?.email, settingsAuthHeaders]);

  // Fresh fetch when entering Reports tab (polling is paused there)
  useEffect(() => {
    if (activeNav === 'Reports') fetchAppointments();
  }, [activeNav]);

  // Fetch profile data when Profile tab is clicked
  useEffect(() => {
    if (activeNav === 'Profile' && currentUserProfile && currentUserProfile.id) {
      // Check if we have profile data, if not fetch it
      const fullName = `${currentUserProfile.first_name || ''} ${currentUserProfile.last_name || ''}`;
      const hasFullData = currentUserProfile.contact_number !== undefined || currentUserProfile.gender !== undefined;
      
      if (hasFullData) {
        setProfileFormData({
          contact_number: currentUserProfile?.contact_number || '',
          gender: currentUserProfile?.gender || '',
          birthday: currentUserProfile?.birthday || '',
          address: currentUserProfile?.address || ''
        });
      } else {
        // Fetch full profile from API
        const fetchFullProfile = async () => {
          try {
            const res = await fetch(`${API_BASE}/auth/profile/${currentUserProfile.id}`);
            if (res.ok) {
              const data = await res.json();
              if (data.user) {
                setCurrentUserProfile(data.user);
                setProfileFormData({
                  contact_number: data.user?.contact_number || '',
                  gender: data.user?.gender || '',
                  birthday: data.user?.birthday || '',
                  address: data.user?.address || ''
                });
              }
            }
          } catch (err) {
            console.error('Error fetching profile:', err);
          }
        };
        fetchFullProfile();
      }
      setIsEditingProfile(false);
    }
  }, [activeNav, currentUserProfile]);

  const handleSaveProfile = async () => {
    const mobile = String(profileFormData.contact_number || '').replace(/\D/g, '');
    const address = String(profileFormData.address || '').trim();

    if (!/^\d{11}$/.test(mobile)) {
      setProfileMessage({ type: 'error', text: 'Mobile number must be exactly 11 digits.' });
      return;
    }
    if (address.length > 300) {
      setProfileMessage({ type: 'error', text: 'Address must be 300 characters or less.' });
      return;
    }
    if (address && !ADDRESS_ALLOWED_REGEX.test(address)) {
      setProfileMessage({ type: 'error', text: 'Address contains invalid characters. Use letters, numbers, spaces, and . , # - / ( ) only.' });
      return;
    }
    if (isFutureBirthday(profileFormData.birthday)) {
      setProfileMessage({ type: 'error', text: 'Birthday cannot be in the future.' });
      return;
    }

    setIsSavingProfile(true);
    try {
      const res = await fetch(`${API_BASE}/auth/profile/${currentUser?.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contact_number: mobile,
          gender: profileFormData.gender,
          birthday: profileFormData.birthday,
          address: address
        })
      });
      const data = await res.json();
      if (data.success) {
        setProfileMessage({ type: 'success', text: 'Profile updated successfully!' });
        setCurrentUserProfile(prev => ({...prev, ...profileFormData, contact_number: mobile, address}));
        setIsEditingProfile(false);
        setTimeout(() => setProfileMessage({ type: '', text: '' }), 3000);
      } else {
        setProfileMessage({ type: 'error', text: data.message || 'Failed to update profile' });
      }
    } catch (err) {
      console.error('Error saving profile:', err);
      setProfileMessage({ type: 'error', text: 'Error saving profile' });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleResetPassword = async () => {
    setResetPasswordMsg({ type: '', text: '' });
    
    if (!resetPasswordForm.currentPassword) {
      setResetPasswordMsg({ type: 'error', text: 'Current password is required' });
      return;
    }
    if (!resetPasswordForm.newPassword) {
      setResetPasswordMsg({ type: 'error', text: 'New password is required' });
      return;
    }
    if (resetPasswordForm.newPassword !== resetPasswordForm.confirmPassword) {
      setResetPasswordMsg({ type: 'error', text: 'Passwords do not match' });
      return;
    }
    if (resetPasswordForm.newPassword.length < 8) {
      setResetPasswordMsg({ type: 'error', text: 'Password must be at least 8 characters' });
      return;
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/.test(resetPasswordForm.newPassword)) {
      setResetPasswordMsg({ type: 'error', text: 'Password must be alphanumeric and include at least one letter and one number' });
      return;
    }

    try {
      const email = currentUserProfile?.email || currentUser?.email;
      if (!email) {
        setResetPasswordMsg({ type: 'error', text: 'Email not found. Please try logging in again.' });
        return;
      }

      const res = await fetch(`${API_BASE}/auth/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          email: email,
          currentPassword: resetPasswordForm.currentPassword,
          newPassword: resetPasswordForm.newPassword
        })
      });

      const data = await res.json();
      if (res.ok) {
        setResetPasswordMsg({ type: 'success', text: 'Password changed successfully' });
        setResetPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        setTimeout(() => {
          setResetPasswordModal({ show: false });
          setResetPasswordMsg({ type: '', text: '' });
          setShowCurrentPassword(false);
          setShowNewPassword(false);
          setShowConfirmPassword(false);
        }, 2000);
      } else {
        setResetPasswordMsg({ type: 'error', text: data.error || 'Failed to change password' });
      }
    } catch (err) {
      console.error('Error changing password:', err);
      setResetPasswordMsg({ type: 'error', text: 'Error changing password' });
    }
  };

  useEffect(() => {
    fetch(`${API_BASE}/settings`)
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          setPaySettings(prev => ({ ...prev, ...data.settings }));
          setRegContact(prev => ({
            registrar_email: data.settings.registrar_email || prev.registrar_email,
            registrar_phone: data.settings.registrar_phone || prev.registrar_phone,
            registrar_mobile: data.settings.registrar_mobile || prev.registrar_mobile,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const handleSavePaySettings = async () => {
    setIsSavingPaySettings(true);
    setPaySettingsMsg(null);
    try {
      const res = await fetch(`${API_BASE}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...settingsAuthHeaders },
        body: JSON.stringify(paySettings),
      });
      const data = await res.json();
      setPaySettingsMsg({ text: data.message || (data.success ? 'Saved.' : 'Error.'), type: data.success ? 'success' : 'error' });
    } catch {
      setPaySettingsMsg({ text: 'Network error.', type: 'error' });
    } finally {
      setIsSavingPaySettings(false);
      setTimeout(() => setPaySettingsMsg(null), 3000);
    }
  };

  const handleSaveRegContact = async () => {
    setIsSavingRegContact(true);
    setRegContactMsg(null);
    try {
      const res = await fetch(`${API_BASE}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...settingsAuthHeaders },
        body: JSON.stringify(regContact),
      });
      const data = await res.json();
      setRegContactMsg({ text: data.message || (data.success ? 'Saved.' : 'Error.'), type: data.success ? 'success' : 'error' });
    } catch {
      setRegContactMsg({ text: 'Network error.', type: 'error' });
    } finally {
      setIsSavingRegContact(false);
      setTimeout(() => setRegContactMsg(null), 3000);
    }
  };

  const parseApiJson = async (res) => {
    const raw = await res.text();
    const contentType = String(res.headers.get('content-type') || '').toLowerCase();
    const isJson = contentType.includes('application/json');

    if (!isJson) {
      if (res.status === 404 && raw.includes('Cannot GET /api/appointments/document-types/all')) {
        throw new Error('ENDPOINT_NOT_AVAILABLE');
      }
      throw new Error('Server returned a non-JSON response. Please ensure the backend API is running and then refresh.');
    }

    try {
      return JSON.parse(raw);
    } catch {
      throw new Error('Server returned invalid JSON. Please restart the backend API and refresh.');
    }
  };

  const fetchDocTypesAdmin = useCallback(async () => {
    setDocTypesLoading(true);
    setDocTypesMessage(null);
    try {
      const res = await fetch(`${API_BASE}/appointments/document-types/all`, {
        headers: { ...settingsAuthHeaders },
      });
      let data;

      try {
        data = await parseApiJson(res);
      } catch (err) {
        if (err?.message === 'ENDPOINT_NOT_AVAILABLE') {
          const fallbackRes = await fetch(`${API_BASE}/appointments/document-types`, {
            headers: { ...settingsAuthHeaders },
          });
          const fallbackData = await parseApiJson(fallbackRes);
          if (!fallbackRes.ok || !Array.isArray(fallbackData)) {
            throw new Error('Failed to load document types. Please restart the backend API.');
          }

          setDocTypesAdmin(
            fallbackData.map((d) => ({
              ...d,
              is_active: true,
            }))
          );
          setDocTypesLegacyMode(true);
          setDocTypesMessage({
            type: 'error',
            text: 'Your backend is running an older route set. Restart the backend server to enable full Credentials management.',
          });
          return;
        }
        throw err;
      }

      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to load document types.');
      }
      setDocTypesLegacyMode(false);
      setDocTypesAdmin(Array.isArray(data.data) ? data.data : []);
      setDocTypesMessage(null);
    } catch (err) {
      setDocTypesMessage({ type: 'error', text: err.message || 'Failed to load document types.' });
    } finally {
      setDocTypesLoading(false);
    }
  }, [settingsAuthHeaders]);

  const fetchRegistrarAuditLogs = useCallback(async () => {
    setAuditLogsLoading(true);
    setAuditLogsError('');
    try {
      const res = await fetch(`${API_BASE}/auth/logs/registrar?limit=500&offset=0`, {
        headers: { ...settingsAuthHeaders },
      });
      const data = await parseApiJson(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to load audit logs.');
      }
      setAuditLogs(Array.isArray(data?.logs) ? data.logs : []);
    } catch (err) {
      setAuditLogs([]);
      setAuditLogsError(err.message || 'Failed to load audit logs.');
    } finally {
      setAuditLogsLoading(false);
    }
  }, [settingsAuthHeaders]);

  useEffect(() => {
    fetchDocTypesAdmin();
  }, [fetchDocTypesAdmin]);

  useEffect(() => {
    if (activeNav === 'Audit Logs') {
      fetchRegistrarAuditLogs();
    }
  }, [activeNav, fetchRegistrarAuditLogs]);

  const handleCreateDocType = async () => {
    const name = newDocForm.name.trim();
    const price = Number(newDocForm.price);
    if (!name) {
      setDocTypesMessage({ type: 'error', text: 'Document name is required.' });
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setDocTypesMessage({ type: 'error', text: 'Price must be a valid non-negative number.' });
      return;
    }

    setIsSavingDoc(true);
    try {
      const res = await fetch(`${API_BASE}/appointments/document-types`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...settingsAuthHeaders },
        body: JSON.stringify({ name, price }),
      });
      const data = await parseApiJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to add document type.');
      }
      setNewDocForm({ name: '', price: '' });
      setDocTypesMessage({ type: 'success', text: 'Document type added successfully.' });
      await fetchDocTypesAdmin();
    } catch (err) {
      setDocTypesMessage({ type: 'error', text: err.message || 'Failed to add document type.' });
    } finally {
      setIsSavingDoc(false);
    }
  };

  const startEditDocType = (doc) => {
    setEditingDocId(doc.id);
    setEditingDocForm({ name: doc.name || '', price: String(doc.price ?? '') });
  };

  const cancelEditDocType = () => {
    setEditingDocId(null);
    setEditingDocForm({ name: '', price: '' });
  };

  const handleSaveDocType = async (id) => {
    const name = editingDocForm.name.trim();
    const price = Number(editingDocForm.price);
    if (!name) {
      setDocTypesMessage({ type: 'error', text: 'Document name is required.' });
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setDocTypesMessage({ type: 'error', text: 'Price must be a valid non-negative number.' });
      return;
    }

    setIsSavingDoc(true);
    try {
      const res = await fetch(`${API_BASE}/appointments/document-types/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...settingsAuthHeaders },
        body: JSON.stringify({ name, price }),
      });
      const data = await parseApiJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to update document type.');
      }
      cancelEditDocType();
      setDocTypesMessage({ type: 'success', text: 'Document type updated successfully.' });
      await fetchDocTypesAdmin();
    } catch (err) {
      setDocTypesMessage({ type: 'error', text: err.message || 'Failed to update document type.' });
    } finally {
      setIsSavingDoc(false);
    }
  };

  const handleToggleDocType = async (doc, nextActive) => {
    setIsSavingDoc(true);
    try {
      const endpoint = nextActive ? 'PUT' : 'DELETE';
      const res = await fetch(`${API_BASE}/appointments/document-types/${doc.id}`, {
        method: endpoint,
        headers: { 'Content-Type': 'application/json', ...settingsAuthHeaders },
        body: nextActive ? JSON.stringify({ is_active: true }) : undefined,
      });
      const data = await parseApiJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to update document type.');
      }
      setDocTypesMessage({ type: 'success', text: nextActive ? 'Document type restored.' : 'Document type archived.' });
      await fetchDocTypesAdmin();
    } catch (err) {
      setDocTypesMessage({ type: 'error', text: err.message || 'Failed to update document type.' });
    } finally {
      setIsSavingDoc(false);
    }
  };

  const handleDeleteDocType = async (doc) => {
    const confirmed = window.confirm(`Delete "${doc.name}" permanently? This cannot be undone.`);
    if (!confirmed) return;

    setIsSavingDoc(true);
    try {
      const res = await fetch(`${API_BASE}/appointments/document-types/${doc.id}/hard`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', ...settingsAuthHeaders },
      });
      const data = await parseApiJson(res);
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || 'Failed to delete document type.');
      }
      setDocTypesMessage({ type: 'success', text: 'Document type deleted permanently.' });
      await fetchDocTypesAdmin();
    } catch (err) {
      setDocTypesMessage({ type: 'error', text: err.message || 'Failed to delete document type.' });
    } finally {
      setIsSavingDoc(false);
    }
  };





  const formatDate = (dateString) => {
    if (!dateString) return '--';
    return new Date(dateString).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };
  const formatAuditLogDateTime = (dateString) => {
    if (!dateString) return '—';
    const parsed = new Date(dateString);
    if (Number.isNaN(parsed.getTime())) return '—';
    return parsed.toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  };

  const getAppointmentReference = (app) => {
    if (app?.reference_number) return app.reference_number;
    const numericId = Number(app?.id);
    if (Number.isFinite(numericId) && numericId > 0) {
      return `UP-${String(numericId).padStart(4, '0')}`;
    }
    return '—';
  };

  const formatAuditLogTarget = (target) => {
    const source = String(target || '').trim();
    if (!source) return '—';
    return source.replace(/Appointment\s*#\s*(\d+)/gi, (_, idText) => {
      const numericId = Number(idText);
      if (!Number.isFinite(numericId) || numericId <= 0) return `Appointment #${idText}`;
      return `Appointment UP-${String(numericId).padStart(4, '0')}`;
    });
  };
  const openEditModal = (app) => {
    setEditingApp(app);
    setEditForm({
      purpose: app.purpose,
      ready_date: app.ready_date ? new Date(app.ready_date).toISOString().split('T')[0] : '',
      admin_comment: app.admin_comment || '',
      isNewApproval: false,
      payment_amount: app.payment_amount || '',
    });
  };

  const openApproveModal = (app) => {
    setEditingApp(app);
    // Auto-compute total from document items
    const total = Array.isArray(app.document_items) && app.document_items.length > 0
      ? app.document_items.reduce((sum, d) => sum + parseFloat(d.price || 0), 0).toFixed(2)
      : '';
    setEditForm({
      purpose: app.purpose,
      ready_date: getTomorrowStr(),
      admin_comment: "Please bring your Student ID and current COR.",
      isNewApproval: true,
      payment_amount: total && parseFloat(total) > 0 ? total : '',
    });
  };

  const openRejectModal = (app) => {
    setRejectModal({ show: true, app });
    setRejectReason('');
  };

  const openCancelModal = (app) => {
    setCancelModal({ show: true, app });
    setCancelReason('');
  };

  const handleCancel = async () => {
    const success = await updateStatus(cancelModal.app.id, 'cancelled', {
      admin_comment: cancelReason.trim() || 'Appointment cancelled by the registrar.'
    }, registrarActor);
    if (success) {
      setCancelModal({ show: false, app: null });
      setCancelReason('');
    }
  };

  const handleReject = async () => {
    const success = await updateStatus(rejectModal.app.id, 'rejected', {
      admin_comment: rejectReason
    }, registrarActor);
    if (success) {
      setRejectModal({ show: false, app: null });
      setRejectReason('');
    }
  };

  const openDoneModal = (app) => {
    setDoneModal({ show: true, app });
  };

  const handleDone = async () => {
    const success = await updateStatus(doneModal.app.id, 'completed', {
      admin_comment: 'Document claimed successfully after face-to-face process.'
    }, registrarActor);
    if (success) {
      setDoneModal({ show: false, app: null });
    }
  };

  const openNoShowModal = (app) => {
    setNoShowModal({ show: true, app });
    setNoShowReason('');
  };

  const handleNoShow = async () => {
    const appId = noShowModal.app.id;
    const success = await updateStatus(appId, 'no_show', {
      admin_comment: `No-show: ${noShowReason || 'Student did not appear for face-to-face process.'}`
    }, registrarActor);
    if (success) {
      setNoShowModal({ show: false, app: null });
      setNoShowReason('');
      // Queue the Actions Panel to open once appointments list refreshes with the updated record
      setPendingActionsOpen(appId);
    }
  };

  const openIncompleteModal = (app) => {
    setIncompleteModal({ show: true, app });
    setMissingItems([]);
    setCustomMissing('');
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setReturnByDate(d.toISOString().split('T')[0]);
  };

  const closeIncompleteModal = () => {
    setIncompleteModal({ show: false, app: null });
    setMissingItems([]);
    setCustomMissing('');
    setReturnByDate('');
  };

  const toggleMissingItem = (item) => {
    setMissingItems(prev =>
      prev.includes(item) ? prev.filter(i => i !== item) : [...prev, item]
    );
  };

  const handleMarkIncomplete = async () => {
    const allMissing = [
      ...missingItems,
      ...(customMissing.trim() ? [customMissing.trim()] : [])
    ];
    if (allMissing.length === 0) return;
    const comment = `• ${allMissing.join('\n• ')}\n\nReturn by: ${returnByDate || 'As soon as possible'}`;
    const success = await updateStatus(incompleteModal.app.id, 'incomplete', {
      admin_comment: comment,
    }, registrarActor);
    if (success) closeIncompleteModal();
  };

  const handleUpdateDocStatus = async (appointmentId, docId, newDocStatus) => {
    setDocUpdating(prev => ({ ...prev, [docId]: true }));
    try {
      const res = await fetch(`${API_BASE}/appointments/${appointmentId}/documents/${docId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doc_status: newDocStatus }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchAppointments();
        // Refresh the actionsPanel app snapshot with updated data
        setActionsPanel(prev => {
          if (!prev.app || prev.app.id !== appointmentId) return prev;
          const fresh = appointments.find(x => x.id === appointmentId);
          if (!fresh) return prev;
          return { ...prev, app: fresh };
        });
      }
    } catch (e) { /* silent */ }
    finally { setDocUpdating(prev => { const n = {...prev}; delete n[docId]; return n; }); }
  };

  const handleSaveEdit = async () => {
    // Approve goes to 'approved' — student then books their pickup date/time.
    // Once they book, status becomes 'ready' and registrar sees Done/No-Show.
    const targetStatus = editForm.isNewApproval ? 'approved' : editingApp.status;

    // Payment rules:
    // - blank or 0 means FREE
    // - if FREE, ready date is required
    // - if payment is required (amount > 0 and not verified), ready date must be removed
    const rawPayment = String(editForm.payment_amount ?? '').trim();
    const paymentAmountNum = rawPayment === '' ? 0 : Number(rawPayment);
    const isNumericPayment = Number.isFinite(paymentAmountNum);

    if (!isNumericPayment || paymentAmountNum < 0) {
      setProfileMessage({ type: 'error', text: '⚠ Payment amount must be a valid non-negative number.' });
      setTimeout(() => setProfileMessage({ type: '', text: '' }), 4000);
      return;
    }

    const isFreeCredentials = rawPayment === '' || paymentAmountNum <= 0;
    const paymentVerified = editingApp?.payment_status === 'verified';
    const paymentRequiredNow = !isFreeCredentials && !paymentVerified;

    if (isFreeCredentials && !editForm.ready_date) {
      setProfileMessage({ type: 'error', text: '⚠ Ready date is required when credentials are free (blank or 0).' });
      setTimeout(() => setProfileMessage({ type: '', text: '' }), 4000);
      return;
    }

    const readyDateToSend = paymentRequiredNow ? '' : editForm.ready_date;

    // Guard: availability must be strictly after today
    if (readyDateToSend) {
      const today = new Date(); today.setHours(0,0,0,0);
      const picked = new Date(readyDateToSend + 'T00:00:00');
      if (picked <= today) {
        setProfileMessage({ type: 'error', text: '⚠ Invalid availability date. Please choose a future date (after today).' });
        setTimeout(() => setProfileMessage({ type: '', text: '' }), 4000);
        return;
      }
    }

    // Detect if the availability date changed.
    // If an availability date already exists, changing it is a reschedule attempt
    // and should always show the one-time warning modal.
    const originalDate = editingApp.ready_date
      ? new Date(editingApp.ready_date).toISOString().split('T')[0]
      : '';
    const hadBookedPickup = !!editingApp.student_pickup_date && !!editingApp.pickup_time;
    const shouldTreatAsReschedule = !!originalDate;
    const dateChanged = !!readyDateToSend && !!originalDate && readyDateToSend !== originalDate;

    // Only send fields belonging to this form — never touch pickup_time or
    // student_pickup_date that the student sets themselves.
    // Always send payment_amount so blank explicitly means FREE (0).
    // For free credentials, omit payment_status so backend clears it.
    const extraPaymentFields = isFreeCredentials
      ? { payment_amount: 0 }
      : {
          payment_amount: paymentAmountNum,
          payment_status: paymentVerified ? 'verified' : 'pending',
        };

    const commitSave = async () => {
      const result = await updateStatus(editingApp.id, targetStatus, {
        purpose: editForm.purpose,
        ready_date: readyDateToSend,
        admin_comment: editForm.admin_comment,
        ...extraPaymentFields,
      }, registrarActor, { withDetails: true });

      const success = !!result?.success;
      const updateError = result?.error || '';

      if (success) {
        // Push a local in-browser notification banner for immediate UI feedback
        if (dateChanged) {
          try {
            const existing = JSON.parse(localStorage.getItem('notifications') || '[]');
            const formattedNew = new Date(editForm.ready_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            const msg = editForm.isNewApproval
              ? `✅ Your request for "${editForm.purpose}" has been approved! You may now schedule your pickup from ${formattedNew}.`
              : `📅 Your availability date for "${editForm.purpose}" has been updated to ${formattedNew} by the Registrar.`;
            const newNotif = {
              id: Date.now(),
              appointmentId: editingApp.id,
              status: targetStatus,
              msg,
              type: 'info',
              time: new Date(),
              read: false
            };
            const updated = [newNotif, ...existing].slice(0, 20);
            localStorage.setItem('notifications', JSON.stringify(updated));
            window.dispatchEvent(new CustomEvent('student-notifications-updated', { detail: updated }));
          } catch (e) { /* silent */ }
        }
        setEditingApp(null);
      } else if (/reschedul(ed|e)? once|only be rescheduled once/i.test(updateError)) {
        setQuickConfirm({
          show: true,
          title: 'Reschedule Limit Reached',
          body: 'This request has already used its one allowed availability reschedule. Further rescheduling is blocked.',
          confirmText: 'Understood',
          confirmColor: '#b91c1c',
          onConfirm: async () => {
            setQuickConfirm(prev => ({ ...prev, show: false }));
          }
        });
      }
    };

    // Safety confirmation: only for true reschedules after availability lifecycle started.
    if (dateChanged && shouldTreatAsReschedule && !editForm.isNewApproval) {
      setQuickConfirm({
        show: true,
        title: 'Confirm Availability Reschedule',
        body: hadBookedPickup
          ? `This student already booked ${formatDate(editingApp.student_pickup_date)} at ${editingApp.pickup_time}. Rescheduling will clear that booking and require the student/guest to rebook. You can only reschedule availability once per request. Continue?`
          : 'This request already has an availability date. You can only reschedule availability once per request. The student/guest will be notified. Continue?',
        confirmText: '📅 Confirm Reschedule',
        confirmColor: '#1d4ed8',
        onConfirm: async () => {
          setQuickConfirm(prev => ({ ...prev, show: false }));
          await commitSave();
        }
      });
      return;
    }

    await commitSave();
  };

  // Keep actionsPanel.app in sync when appointments list refreshes
  useEffect(() => {
    if (!actionsPanel.show || !actionsPanel.app) return;
    const fresh = appointments.find(x => x.id === actionsPanel.app.id);
    if (fresh) setActionsPanel(prev => ({ ...prev, app: fresh }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointments]);

  // Auto-open Actions Panel after no-show is marked (waits for refreshed appointments)
  useEffect(() => {
    if (pendingActionsOpen === null) return;
    const found = appointments.find(a => a.id === pendingActionsOpen);
    if (found) {
      setActionsPanel({ show: true, app: found });
      setPendingActionsOpen(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointments, pendingActionsOpen]);

  // Debug: Log appointments to check date/time fields
  useEffect(() => {
    if (appointments.length > 0) {
      console.log('=== DASHBOARD APPOINTMENTS DEBUG ===');
      appointments.slice(0, 3).forEach((app, i) => {
        console.log(`Appointment ${i + 1} (ID: ${app.id}):`, {
          display_name: app.display_name,
          date: app.date,
          time: app.time,
          ready_date: app.ready_date,
          status: app.status
        });
      });
      console.log('=====================================');
    }
  }, [appointments]);


  const getPaymentDeadlineText = (deadline) => {
    if (!deadline) return null;
    const ms = new Date(deadline).getTime() - Date.now();
    if (ms <= 0) return { label: '⏰ Deadline passed', color: '#b91c1c', bg: '#fee2e2' };
    const h = Math.floor(ms / (1000 * 60 * 60));
    const m = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
    const urgent = h < 4;
    return {
      label: `⏳ Auto-cancels in ${h}h ${m}m`,
      color: urgent ? '#b91c1c' : '#92400e',
      bg: urgent ? '#fee2e2' : '#ffedd5',
    };
  };

  const filteredAppointments = useMemo(() => {
    // Helper: convert "2:30 PM" → minutes since midnight for sorting
    const timeToMinutes = (t) => {
      if (!t) return 0;
      const [time, period] = t.split(' ');
      const [h, m] = time.split(':').map(Number);
      const hours = period === 'PM' && h !== 12 ? h + 12 : period === 'AM' && h === 12 ? 0 : h;
      return hours * 60 + (m || 0);
    };

    const DONE_STATUSES = ['completed', 'rejected', 'cancelled'];
    const needsAvailabilityDate = (app) =>
      app.status === 'approved' &&
      !app.ready_date &&
      (!app.payment_amount || app.payment_status === 'verified');

    const filtered = appointments.filter(app => {
      // Text search
      const q = searchTerm.toLowerCase().trim();
      const matchesSearch = !q || [
        app.display_name,
        app.id?.toString(),
        app.reference_number,
        app.purpose,
        app.username,
        app.contact_number,
        app.student_id_number,
        app.course,
      ].some(val => val?.toLowerCase().includes(q));
      if (!matchesSearch) return false;

      // Status tab filter
      if (statusFilter === 'pending') return app.status === 'pending';
      if (statusFilter === 'active')  return ['approved', 'ready', 'incomplete', 'for_claiming', 'no_show'].includes(app.status);
      if (statusFilter === 'needs_date') return needsAvailabilityDate(app);
      if (statusFilter === 'done')    return DONE_STATUSES.includes(app.status);
      return true; // 'all'
    });

    // For 'done' and 'all' filters → latest updated/created on top
    if (statusFilter === 'done' || statusFilter === 'all') {
      return filtered.sort((a, b) => {
        const tA = new Date(a.updated_at || a.created_at).getTime();
        const tB = new Date(b.updated_at || b.created_at).getTime();
        return tB - tA;
      });
    }

    return filtered.sort((a, b) => {
      const aHasPickup = !!a.student_pickup_date;
      const bHasPickup = !!b.student_pickup_date;
      // Priority rows (booked pickup) come first
      if (aHasPickup && !bHasPickup) return -1;
      if (!aHasPickup && bHasPickup) return 1;
      // Both have pickup → sort by soonest date then time
      if (aHasPickup && bHasPickup) {
        const dateA = new Date(a.student_pickup_date).getTime();
        const dateB = new Date(b.student_pickup_date).getTime();
        if (dateA !== dateB) return dateA - dateB;
        return timeToMinutes(a.pickup_time) - timeToMinutes(b.pickup_time);
      }
      // Neither has pickup → sort by id descending (newest first)
      return b.id - a.id;
    });
  }, [appointments, searchTerm, statusFilter]);


  const filteredStudents = useMemo(() => {
    const currentRole = (currentUserProfile?.role || currentUser?.role || '').toLowerCase();
    const isAdmin = currentRole === 'admin';
    // Admin sees all accounts; registrar sees only student and guest accounts
    const roleFiltered = isAdmin
      ? students
      : students.filter(s => {
          const r = (s.role || '').toLowerCase();
          return r === 'student' || r === 'guest';
        });
    const q = studentSearchTerm.trim().toLowerCase();
    if (!q) return roleFiltered;
    return roleFiltered.filter((s) => {
      const fullName = `${s.first_name || ''} ${s.middle_name || ''} ${s.last_name || ''} ${s.extension_name || ''}`.toLowerCase();
      return (
        fullName.includes(q) ||
        String(s.id_number || '').toLowerCase().includes(q) ||
        String(s.employee_number || '').toLowerCase().includes(q) ||
        String(s.email || '').toLowerCase().includes(q) ||
        String(s.role || '').toLowerCase().includes(q)
      );
    });
  }, [students, studentSearchTerm, currentUserProfile, currentUser]);

  const filteredDocTypes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return docTypesAdmin;
    return docTypesAdmin.filter((d) =>
      String(d.name || '').toLowerCase().includes(q)
    );
  }, [docTypesAdmin, searchTerm]);

  const filteredRegistrarAuditLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((log) => {
      return [
        log.action,
        log.target,
        formatAuditLogTarget(log.target),
        log.performed_by,
        log.performed_by_role,
        log.performed_by_employee_number,
      ].some((value) => String(value || '').toLowerCase().includes(q));
    });
  }, [auditLogs, searchTerm]);

  const pagedRegistrarAuditLogs = useMemo(() => {
    const start = (auditLogsPage - 1) * AUDIT_LOGS_PAGE_SIZE;
    return filteredRegistrarAuditLogs.slice(start, start + AUDIT_LOGS_PAGE_SIZE);
  }, [filteredRegistrarAuditLogs, auditLogsPage]);

  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(filteredRegistrarAuditLogs.length / AUDIT_LOGS_PAGE_SIZE));
    if (auditLogsPage > totalPages) {
      setAuditLogsPage(totalPages);
    }
  }, [filteredRegistrarAuditLogs.length, auditLogsPage]);



  const exportToCSV = () => {
    const headers = ['Reference No.','Student','Document','Status','Booked Date','Booked Time','Available Date',"Registrar's Note"];
    const rows = appointments.map(a => [
      getAppointmentReference(a),
      `"${a.display_name || ''}"`,
      `"${a.purpose || ''}"`,
      a.status,
      a.date ? new Date(a.date).toLocaleDateString() : '',
      a.time || '',
      a.ready_date ? new Date(a.ready_date).toLocaleDateString() : '',
      `"${(a.admin_comment || '').replace(/"/g, '""')}"`
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `appointments_${new Date().toISOString().split('T')[0]}.csv`;
    a.click(); URL.revokeObjectURL(url);
  };


  return (
    <div className="dashboard-layout">
      {isMobile && sidebarOpen && (
        <div className="dashboard-sidebarOverlay" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className="dashboard-sidebar" data-collapsed={String(!isMobile && sidebarCollapsed)} style={{
        width: isMobile ? '270px' : (sidebarCollapsed ? '80px' : '270px'),
        transform: isMobile ? (sidebarOpen ? 'translateX(0)' : 'translateX(-100%)') : 'translateX(0)',
        position: isMobile ? 'fixed' : 'relative',
        zIndex: 1001,
        display: (sidebarOpen || !isMobile) ? 'flex' : 'none'
      }}>
        <div className="dashboard-sidebarBrand" style={{
          flexDirection: isMobile ? 'row' : 'column',
          alignItems: 'center',
          padding: isMobile ? '14px 16px' : '22px 16px 18px',
          gap: isMobile ? 10 : 8,
          justifyContent: isMobile ? 'flex-start' : 'center'
        }}>
          <img src="/logo.png" alt="DigiReg Logo" style={{width: isMobile ? '36px' : '95px', height: isMobile ? '36px' : '95px', objectFit: 'contain', flexShrink: 0}} />
          {(isMobile || !sidebarCollapsed) && (
            <div className="dashboard-navGroupLabel" style={{
              textAlign: isMobile ? 'left' : 'center',
              padding: '0',
              flex: isMobile ? 1 : undefined,
              minWidth: 0,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}>Registrar Panel</div>
          )}
          {isMobile && (
            <button onClick={() => setSidebarOpen(false)} className="dashboard-closeBtn" style={{flexShrink: 0}}>
              <X size={20} />
            </button>
          )}
        </div>

        <nav className="dashboard-sidebarNav">
          <div style={{display: (!sidebarCollapsed || isMobile) ? "block" : "none"}} className="dashboard-navGroupLabel">Menu</div>
          <div className={activeNav === 'Dashboard' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Dashboard')}><Activity size={18} /> {(isMobile || !sidebarCollapsed) && 'Dashboard'}</div>
          <div className={activeNav === 'Appointments' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Appointments')} style={{position:'relative'}}>
            <PieChart size={18} />
            {(isMobile || !sidebarCollapsed) && 'Appointments'}
            {appointments.filter(a => a.status === 'pending').length > 0 && (
              <span style={{
                position: 'absolute', top: 6, right: 10,
                background: '#ef4444', color: '#fff',
                borderRadius: '99px', minWidth: 18, height: 18,
                fontSize: '0.62rem', fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '0 4px', lineHeight: 1,
                boxShadow: '0 1px 4px rgba(0,0,0,0.18)'
              }}>{appointments.filter(a => a.status === 'pending').length}</span>
            )}
          </div>
          <div className={activeNav === 'Accounts' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Accounts')}><Users size={18} /> {(isMobile || !sidebarCollapsed) && 'Accounts'}</div>
          <div className={activeNav === 'Credentials' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Credentials')}><FileText size={18} /> {(isMobile || !sidebarCollapsed) && 'Credentials'}</div>
          <div className={activeNav === 'Information' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Information')}><Settings size={18} /> {(isMobile || !sidebarCollapsed) && 'Information'}</div>
          <div className={activeNav === 'Audit Logs' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Audit Logs')}><Activity size={18} /> {(isMobile || !sidebarCollapsed) && 'Audit Logs'}</div>
          <div className={activeNav === 'Reports' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Reports')}><FileText size={18} /> {(isMobile || !sidebarCollapsed) && 'Reports'}</div>
          <div className={activeNav === 'Profile' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Profile')}><User size={18} /> {(isMobile || !sidebarCollapsed) && 'My Profile'}</div>


          <div style={{marginTop: 'auto'}}>
            <div className="dashboard-navItemLogout" onClick={() => setSignOutModal({ show: true })} title="Sign Out">
              <LogOut size={18} /> {(isMobile || !sidebarCollapsed) && 'Sign Out'}
            </div>
          </div>

        </nav>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topBar">
          <div className="dashboard-topBarLeft">
            <button onClick={() => isMobile ? setSidebarOpen(!sidebarOpen) : setSidebarCollapsed(!sidebarCollapsed)} className="dashboard-menuToggle">
              <Menu size={20} />
            </button>
            <div className="dashboard-topBarTitleGroup">
              <h2 className="dashboard-welcomeText">{{ 'Dashboard': 'System Overview', 'Appointments': 'Appointments', 'Accounts': 'Accounts', 'Credentials': 'Credential Templates', 'Information': 'Information', 'Audit Logs': 'Audit Logs', 'Reports': 'Reports', 'Profile': 'My Profile' }[activeNav] || 'System Overview'}</h2>
              <p className="dashboard-subText">{{ 'Dashboard': 'Manage appointments and student credentials', 'Appointments': 'Review and process appointment requests', 'Accounts': 'Check Students and Guests accounts', 'Credentials': 'Add, edit, archive, or restore document templates', 'Information': 'Update contact info and payment credentials', 'Audit Logs': 'Registrar actions with performer details and employee numbers', 'Reports': 'View reports and analytics', 'Profile': 'Manage your profile settings' }[activeNav] || 'Manage appointments and student credentials'}</p>
            </div>
          </div>
          <div className="dashboard-searchContainer">
            <Search size={18} color="#94a3b8" />
            <input
              type="text"
              placeholder={activeNav === 'Accounts' ? "Search ID, name, or email..." : activeNav === 'Credentials' ? "Search document name..." : activeNav === 'Audit Logs' ? "Search action, target, performer, or employee no..." : "Search by reference no., name, purpose, ID no…"}
              className="dashboard-searchInput"
              value={activeNav === 'Accounts' ? studentSearchTerm : searchTerm}
              onChange={(e) => {
                if (activeNav === 'Accounts') {
                  setStudentSearchTerm(e.target.value);
                } else {
                  setSearchTerm(e.target.value);
                  if (activeNav === 'Appointments') setApptPage(1);
                  if (activeNav === 'Audit Logs') setAuditLogsPage(1);
                }
              }}
            />
          </div>

          <div style={{position: 'relative', marginLeft: 12}}>
            <button onClick={toggleNotif} style={{background: 'transparent', border: 'none', cursor: 'pointer', color: '#0f172a', position: 'relative'}} aria-label="Notifications">
              <Bell size={18} />
              {unread > 0 && <span style={{position: 'absolute', top: -6, right: -6, backgroundColor: '#ef4444', color: '#fff', borderRadius: 999, padding: '2px 6px', fontSize: '0.65rem', fontWeight: 700}}>{unread}</span>}
            </button>
            {notifOpen && (
              <div style={{position: 'absolute', right: 0, top: 34, width: 320, backgroundColor: '#fff', border: '1px solid rgba(148,163,184,0.18)', borderRadius: 12, boxShadow: '0 12px 30px rgba(2,6,23,0.12)', zIndex: 1500}}>
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderBottom: '1px solid #e2e8f0', backgroundColor: '#f8fafc', color: '#0f172a', fontWeight: 700}}>
                  <div style={{display:'flex', alignItems:'center', gap:6}}>
                    <Bell size={14}/> Notifications
                    {unread > 0 && <span style={{backgroundColor:'#ef4444', color:'#fff', borderRadius:999, padding:'1px 6px', fontSize:'0.65rem', fontWeight:700}}>{unread}</span>}
                  </div>
                  <div style={{display:'flex',gap:8}}>
                    <button onClick={() => fetchNotifications()} style={{background:'transparent', border:'none', color:'#4f46e5', cursor:'pointer', fontWeight:700, fontSize:'0.78rem'}}>↻ Refresh</button>
                    <button onClick={handleClearNotifications} style={{background:'transparent', border:'none', color:'#ef4444', cursor:'pointer', fontWeight:700, fontSize:'0.78rem'}}>Clear</button>
                  </div>
                </div>
                <div style={{maxHeight: 360, overflowY: 'auto'}}>
                  {notifications.length === 0 ? (
                    <div style={{padding: '24px 16px', color: '#94a3b8', textAlign:'center', fontSize:'0.85rem'}}>
                      <div style={{fontSize:'1.6rem', marginBottom:6}}>🔔</div>
                      No recent activity
                    </div>
                  ) : (
                    notifications.map(n => {
                      const isNew = !readIds.has(n.id);
                      const dotColors = {
                        pending:'#f59e0b', processing:'#f59e0b', incomplete:'#f59e0b',
                        approved:'#10b981', ready:'#3b82f6', for_claiming:'#8b5cf6',
                        completed:'#10b981', cancelled:'#ef4444', rejected:'#ef4444',
                        no_show:'#94a3b8', payment_submitted:'#6366f1',
                      };
                      const bgColors = {
                        pending:'#fef9c3', processing:'#fef9c3', incomplete:'#fef9c3',
                        approved:'#dcfce7', ready:'#dbeafe', for_claiming:'#f3e8ff',
                        completed:'#dcfce7', cancelled:'#fee2e2', rejected:'#fee2e2',
                        no_show:'#f1f5f9', payment_submitted:'#eef2ff',
                      };
                      const chipLabel = {
                        pending:'Pending', processing:'Processing', incomplete:'Incomplete',
                        approved:'Approved', ready:'Ready', for_claiming:'For Claiming',
                        completed:'Completed', cancelled:'Cancelled', rejected:'Rejected',
                        no_show:'No Show', payment_submitted:'Payment',
                      };
                      const dotC = dotColors[n.status] || '#94a3b8';
                      const bgC  = bgColors[n.status]  || '#f1f5f9';
                      return (
                        <div
                          key={n.id}
                          style={{
                            padding:'10px 14px', borderBottom:'1px solid rgba(148,163,184,0.08)',
                            backgroundColor: isNew ? '#f0f9ff' : '#fff',
                            borderLeft: isNew ? `3px solid ${dotC}` : '3px solid transparent',
                            display:'flex', gap:10, alignItems:'flex-start',
                            cursor:'pointer', transition:'background 0.15s',
                          }}
                          onMouseEnter={e => e.currentTarget.style.backgroundColor='#f8fafc'}
                          onMouseLeave={e => e.currentTarget.style.backgroundColor= isNew ? '#f0f9ff' : '#fff'}
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.appointmentData) {
                              setActiveNav('Appointments');
                              setActionsPanel({ show: true, app: n.appointmentData });
                            }
                          }}
                        >
                          <div style={{width:8, height:8, borderRadius:'50%', backgroundColor: dotC, marginTop:5, flexShrink:0}} />
                          <div style={{flex:1, minWidth:0}}>
                            <div style={{fontSize:'0.82rem', color:'#0f172a', lineHeight:1.4, fontWeight: isNew ? 600 : 400}}>{n.msg}</div>
                            {n.adminComment && <div style={{fontSize:'0.73rem', color:'#64748b', marginTop:2, lineHeight:1.3}}>Note: {n.adminComment}</div>}
                            <div style={{display:'flex', alignItems:'center', gap:5, marginTop:3}}>
                              <span style={{fontSize:'0.72rem', color:'#94a3b8'}}>{n.time ? new Date(n.time).toLocaleString() : ''}</span>
                              <span style={{padding:'1px 6px', borderRadius:999, backgroundColor: bgC, color: dotC, fontSize:'0.65rem', fontWeight:700}}>{chipLabel[n.status] || n.status}</span>
                              <span style={{fontSize:'0.65rem', color:'#94a3b8', marginLeft:'auto'}}>→ Open</span>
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
        </header>

        <main className="dashboard-content" key={activeNav}>
          {activeNav === 'Accounts' && (
            <div className="dashboard-tableSection">
              <div className="dashboard-tableHeader">
                <div className="dashboard-tableHeaderRow">
                  <h3 className="dashboard-cardTitle">Accounts</h3>
                  <div className="dashboard-pill">{filteredStudents.length} total</div>
                </div>
              </div>

              <div style={{overflowX:'auto'}}>
                <table className="dashboard-table">
                  <thead>
                    <tr className="dashboard-tr">
                      <th className="dashboard-th">ID Number</th>
                      <th className="dashboard-th">Name</th>
                      <th className="dashboard-th">Email/Contact</th>
                      <th className="dashboard-th">Status</th>
                      <th className="dashboard-th">Control</th>
                    </tr>

                  </thead>
                  <tbody>
                    {filteredStudents.length === 0 && (
                      <tr className="dashboard-tr">
                        <td style={{padding: '26px 20px', color: '#64748b'}} colSpan={5}>
                          No accounts found.
                        </td>
                      </tr>
                    )}

                    {filteredStudents.map(s => (
                    <tr key={s.id} className="dashboard-tr">
                        <td className="dashboard-td"><strong>{s.id_number || s.employee_number || '—'}</strong></td>
                        <td className="dashboard-td">
                          <div className="dashboard-primaryText">
                            {s.first_name} {s.middle_name} {s.last_name}{s.extension_name ? ' ' + s.extension_name : ''}
                          </div>
                          <div className="dashboard-subText">{s.role?.toUpperCase() || '—'}</div>
                        </td>
                        <td className="dashboard-td">
                          <div className="dashboard-subText">{s.email}</div>
                          <div className="dashboard-subText">{s.contact_number || '—'}</div>
                        </td>
                        <td className="dashboard-td">
                          <span className={(s.is_approved === 1 || s.is_approved === true) ? "dashboard-status-ok" : "dashboard-status-wait"}>
                            {(s.is_approved === 1 || s.is_approved === true) ? 'APPROVED' : 'PENDING'}
                          </span>
                        </td>
                        <td className="dashboard-td">
                          <button onClick={() => openStudentById(s.id)} className="dashboard-viewBtn">View</button>
                        </td>
                      </tr>

                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeNav === 'Information' && (
            <div className="dashboard-tableSection" style={{maxWidth: 860}}>
              <div className="dashboard-tableHeader">
                <div className="dashboard-tableHeaderRow">
                  <h3 className="dashboard-cardTitle">Information</h3>
                  <div className="dashboard-pill">Registrar-only</div>
                </div>
              </div>
              <div style={{padding:'20px 24px',display:'grid',gap:18}}>
                <div style={{background:'#f0fdf4',border:'1px solid #bbf7d0',borderRadius:12,padding:'16px 18px',display:'grid',gap:12}}>
                  <div style={{fontWeight:700,fontSize:'0.92rem',color:'#166534'}}>Payment Credentials</div>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                    <div>
                      <label className="dashboard-fieldLabel">GCash Number</label>
                      <input className="dashboard-modalInput" placeholder="e.g. 0917-123-4567"
                        value={paySettings.gcash_number}
                        onChange={e => setPaySettings(p => ({...p, gcash_number: e.target.value}))} />
                    </div>
                    <div>
                      <label className="dashboard-fieldLabel">GCash Name</label>
                      <input className="dashboard-modalInput" placeholder="e.g. Juan D. Registrar"
                        value={paySettings.gcash_name}
                        onChange={e => setPaySettings(p => ({...p, gcash_name: e.target.value}))} />
                    </div>
                    <div>
                      <label className="dashboard-fieldLabel">BDO Account Number</label>
                      <input className="dashboard-modalInput" placeholder="e.g. 1234-5678-9012"
                        value={paySettings.bdo_number}
                        onChange={e => setPaySettings(p => ({...p, bdo_number: e.target.value}))} />
                    </div>
                    <div>
                      <label className="dashboard-fieldLabel">BDO Account Name</label>
                      <input className="dashboard-modalInput" placeholder="e.g. PHINMA UPang Registrar Office"
                        value={paySettings.bdo_name}
                        onChange={e => setPaySettings(p => ({...p, bdo_name: e.target.value}))} />
                    </div>
                  </div>
                  <div style={{display:'flex',alignItems:'center',gap:12}}>
                    <button
                      onClick={handleSavePaySettings}
                      disabled={isSavingPaySettings}
                      className="dashboard-btnSave"
                      style={{maxWidth:220}}
                    >
                      {isSavingPaySettings ? 'Saving…' : 'Save Payment Credentials'}
                    </button>
                    {paySettingsMsg && (
                      <span style={{fontSize:'0.82rem',fontWeight:600,color:paySettingsMsg.type==='success'?'#16a34a':'#dc2626'}}>
                        {paySettingsMsg.type==='success'?'✓ ':'✕ '}{paySettingsMsg.text}
                      </span>
                    )}
                  </div>
                </div>

                <div style={{background:'#eff6ff',border:'1px solid #bfdbfe',borderRadius:12,padding:'16px 18px',display:'grid',gap:12}}>
                  <div style={{fontWeight:700,fontSize:'0.92rem',color:'#1e40af'}}>Registrar Contact Details</div>
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
                    <div>
                      <label className="dashboard-fieldLabel">Email Address</label>
                      <input className="dashboard-modalInput" placeholder="e.g. registrar@upang.edu.ph"
                        value={regContact.registrar_email}
                        onChange={e => setRegContact(p => ({...p, registrar_email: e.target.value}))} />
                    </div>
                    <div>
                      <label className="dashboard-fieldLabel">Landline Number</label>
                      <input className="dashboard-modalInput" placeholder="e.g. (075) 123-4567"
                        value={regContact.registrar_phone}
                        onChange={e => setRegContact(p => ({...p, registrar_phone: e.target.value}))} />
                    </div>
                    <div>
                      <label className="dashboard-fieldLabel">Mobile Number</label>
                      <input className="dashboard-modalInput" placeholder="e.g. 0917-000-0000"
                        value={regContact.registrar_mobile}
                        onChange={e => setRegContact(p => ({...p, registrar_mobile: e.target.value}))} />
                    </div>
                  </div>
                  <div style={{display:'flex',alignItems:'center',gap:12}}>
                    <button
                      onClick={handleSaveRegContact}
                      disabled={isSavingRegContact}
                      className="dashboard-btnSave"
                      style={{maxWidth:220}}
                    >
                      {isSavingRegContact ? 'Saving…' : 'Save Contact Details'}
                    </button>
                    {regContactMsg && (
                      <span style={{fontSize:'0.82rem',fontWeight:600,color:regContactMsg.type==='success'?'#16a34a':'#dc2626'}}>
                        {regContactMsg.type==='success'?'✓ ':'✕ '}{regContactMsg.text}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeNav === 'Credentials' && (
            <div className="dashboard-tableSection" style={{maxWidth: 980}}>
              <div className="dashboard-tableHeader" style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}>
                <div className="dashboard-tableHeaderRow" style={{margin:0}}>
                  <h3 className="dashboard-cardTitle">Credential Templates</h3>
                  <div className="dashboard-pill">{docTypesAdmin.filter(d => d.is_active).length} active</div>
                </div>
                <button
                  onClick={fetchDocTypesAdmin}
                  disabled={docTypesLoading}
                  className="dashboard-viewBtn"
                  style={{display:'inline-flex',alignItems:'center',gap:6,flex:'0 0 auto',width:'auto',maxWidth:140,padding:'8px 14px',justifyContent:'center'}}
                >
                  <RefreshCw size={14} /> Refresh
                </button>
              </div>

              <div style={{padding:'20px 24px',display:'grid',gap:16}}>
                <div style={{background:'#eff6ff',border:'1px solid #bfdbfe',borderRadius:12,padding:'14px 16px',display:'grid',gap:10}}>
                  <div style={{fontWeight:700,fontSize:'0.9rem',color:'#1e40af'}}>Add New Document Type</div>
                  <div style={{display:'grid',gridTemplateColumns:'2fr 1fr auto',gap:10}}>
                    <input
                      className="dashboard-modalInput"
                      placeholder="Document name"
                      value={newDocForm.name}
                      onChange={(e) => setNewDocForm((prev) => ({ ...prev, name: e.target.value }))}
                    />
                    <input
                      className="dashboard-modalInput"
                      placeholder="Price"
                      inputMode="decimal"
                      value={newDocForm.price}
                      onChange={(e) => setNewDocForm((prev) => ({ ...prev, price: e.target.value }))}
                    />
                    <button
                      className="dashboard-btnSave"
                      onClick={handleCreateDocType}
                      disabled={isSavingDoc || docTypesLegacyMode}
                      style={{maxWidth:160,display:'flex',alignItems:'center',justifyContent:'center',gap:6}}
                    >
                      <Plus size={14} /> Add
                    </button>
                  </div>
                </div>

                {docTypesMessage && (
                  <div style={{fontSize:'0.82rem',fontWeight:600,color:docTypesMessage.type==='success'?'#16a34a':'#dc2626'}}>
                    {docTypesMessage.type === 'success' ? '✓ ' : '✕ '}{docTypesMessage.text}
                  </div>
                )}

                {docTypesLegacyMode && (
                  <div style={{fontSize:'0.8rem',fontWeight:600,color:'#9a3412',background:'#ffedd5',border:'1px solid #fdba74',borderRadius:10,padding:'8px 10px'}}>
                    Backend restart required: listing works in compatibility mode, but add/edit/archive actions are temporarily disabled.
                  </div>
                )}

                <div style={{overflowX:'auto'}}>
                  <table className="dashboard-table">
                    <thead>
                      <tr className="dashboard-tr">
                        <th className="dashboard-th">Document Name</th>
                        <th className="dashboard-th">Price</th>
                        <th className="dashboard-th">Status</th>
                        <th className="dashboard-th">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {docTypesLoading ? (
                        <tr className="dashboard-tr"><td colSpan={4} className="dashboard-td" style={{textAlign:'center',color:'#64748b'}}>Loading document types...</td></tr>
                      ) : filteredDocTypes.length === 0 ? (
                        <tr className="dashboard-tr"><td colSpan={4} className="dashboard-td" style={{textAlign:'center',color:'#64748b'}}>No document types found.</td></tr>
                      ) : filteredDocTypes.map((doc) => {
                        const isEditing = editingDocId === doc.id;
                        return (
                          <tr key={doc.id} className="dashboard-tr">
                            <td className="dashboard-td" style={{minWidth:280}}>
                              {isEditing ? (
                                <input className="dashboard-modalInput" value={editingDocForm.name} onChange={(e) => setEditingDocForm((p) => ({ ...p, name: e.target.value }))} />
                              ) : (
                                <span style={{fontWeight:600,color:'#0f172a'}}>{doc.name}</span>
                              )}
                            </td>
                            <td className="dashboard-td" style={{minWidth:120}}>
                              {isEditing ? (
                                <input className="dashboard-modalInput" inputMode="decimal" value={editingDocForm.price} onChange={(e) => setEditingDocForm((p) => ({ ...p, price: e.target.value }))} />
                              ) : (
                                <span style={{fontWeight:700,color:'#4338ca'}}>₱{Number(doc.price || 0).toFixed(2)}</span>
                              )}
                            </td>
                            <td className="dashboard-td" style={{minWidth:110}}>
                              <span className={doc.is_active ? 'dashboard-status-ok' : 'dashboard-status-wait'}>{doc.is_active ? 'ACTIVE' : 'ARCHIVED'}</span>
                            </td>
                            <td className="dashboard-td" style={{minWidth:260}}>
                              <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
                                {isEditing ? (
                                  <>
                                    <button className="dashboard-viewBtn" onClick={() => handleSaveDocType(doc.id)} disabled={isSavingDoc || docTypesLegacyMode} style={{width:'auto',flex:'0 0 auto',padding:'6px 12px'}}>Save</button>
                                    <button className="dashboard-viewBtn" onClick={cancelEditDocType} style={{width:'auto',flex:'0 0 auto',padding:'6px 12px'}}>Cancel</button>
                                  </>
                                ) : (
                                  <button className="dashboard-viewBtn" onClick={() => startEditDocType(doc)} disabled={isSavingDoc || docTypesLegacyMode} style={{width:'auto',flex:'0 0 auto',padding:'6px 12px'}}>Edit</button>
                                )}

                                {doc.is_active ? (
                                  <button
                                    className="dashboard-viewBtn"
                                    onClick={() => handleToggleDocType(doc, false)}
                                    disabled={isSavingDoc || docTypesLegacyMode}
                                    style={{display:'inline-flex',alignItems:'center',gap:6,color:'#b91c1c',borderColor:'#fecaca',background:'#fff1f2',width:'auto',flex:'0 0 auto',padding:'6px 12px'}}
                                  >
                                    <Trash2 size={13} /> Archive
                                  </button>
                                ) : (
                                  <>
                                    <button className="dashboard-viewBtn" onClick={() => handleToggleDocType(doc, true)} disabled={isSavingDoc || docTypesLegacyMode} style={{width:'auto',flex:'0 0 auto',padding:'6px 12px'}}>Restore</button>
                                    <button
                                      className="dashboard-viewBtn"
                                      onClick={() => handleDeleteDocType(doc)}
                                      disabled={isSavingDoc || docTypesLegacyMode}
                                      style={{display:'inline-flex',alignItems:'center',gap:6,color:'#b91c1c',borderColor:'#fecaca',background:'#fff1f2',width:'auto',flex:'0 0 auto',padding:'6px 12px'}}
                                    >
                                      <XCircle size={13} /> Delete
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeNav === 'Dashboard' && (() => {
            const chartFiltered = activeChartFilter
              ? appointments.filter(a => {
                  const g = statsData.find(s => s.key === activeChartFilter);
                  return g ? g.statuses.includes(a.status) : true;
                })
              : appointments;
            const CustomTooltip = ({ active, payload }) => {
              if (active && payload && payload.length) {
                return (
                  <div style={{background:'#fff',border:'1px solid #e2e8f0',borderRadius:8,padding:'8px 14px',boxShadow:'0 4px 12px rgba(0,0,0,.08)'}}>
                    <p style={{margin:0,fontWeight:700,color:'#1e293b'}}>{payload[0].name}</p>
                    <p style={{margin:0,color:'#64748b',fontSize:'.85rem'}}>{payload[0].value} appointment{payload[0].value !== 1 ? 's' : ''}</p>
                  </div>
                );
              }
              return null;
            };
            const totalAppointments = appointments.length;
            const pendingCount  = appointments.filter(a => a.status === 'pending').length;
            const activeCount   = appointments.filter(a => ['approved','ready','incomplete','for_claiming','no_show'].includes(a.status)).length;
            const doneCount     = appointments.filter(a => ['completed','rejected','cancelled'].includes(a.status)).length;
            return (
              <div style={{padding:'0 4px'}}>
                {/* Summary Cards */}
                <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(140px,1fr))',gap:14,marginBottom:24}}>
                  {[
                    { label:'Total',    value: totalAppointments, color:'#1e3a5f', bg:'#eff6ff' },
                    { label:'Pending',  value: pendingCount,      color:'#b45309', bg:'#fffbeb' },
                    { label:'Active',   value: activeCount,       color:'#047857', bg:'#f0fdf4' },
                    { label:'Done',     value: doneCount,         color:'#4338ca', bg:'#eef2ff' },
                  ].map(card => (
                    <div key={card.label} style={{background:card.bg,border:`1.5px solid ${card.color}22`,borderRadius:12,padding:'18px 20px',display:'flex',flexDirection:'column',gap:4}}>
                      <span style={{fontSize:'.78rem',fontWeight:600,color:card.color,textTransform:'uppercase',letterSpacing:'.04em'}}>{card.label}</span>
                      <span style={{fontSize:'1.9rem',fontWeight:800,color:card.color,lineHeight:1}}>{card.value}</span>
                    </div>
                  ))}
                </div>

                {/* Charts Row */}
                <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))',gap:16,marginBottom:24}}>
                  {/* Pie Chart */}
                  <div style={{background:'#fff',border:'1px solid #e2e8f0',borderRadius:12,padding:'20px',boxShadow:'0 1px 4px rgba(0,0,0,.06)'}}>
                    <h3 style={{margin:'0 0 4px',fontSize:'.92rem',fontWeight:700,color:'#1e293b'}}>Status Breakdown</h3>
                    <p style={{margin:'0 0 12px',fontSize:'.75rem',color:'#94a3b8'}}>Click a slice to filter the list below</p>
                    {statsData.length === 0 ? (
                      <div style={{height:220,display:'flex',alignItems:'center',justifyContent:'center',color:'#94a3b8',fontSize:'.85rem'}}>No data yet</div>
                    ) : (
                      <ResponsiveContainer width="100%" height={220}>
                        <RechartsPie>
                          <Pie
                            data={statsData}
                            cx="50%" cy="50%"
                            innerRadius={55} outerRadius={90}
                            paddingAngle={3}
                            dataKey="value"
                            nameKey="label"
                            onClick={(entry) => setActiveChartFilter(prev => prev === entry.key ? null : entry.key)}
                            cursor="pointer"
                          >
                            {statsData.map((entry) => (
                              <Cell
                                key={entry.key}
                                fill={entry.color}
                                opacity={!activeChartFilter || activeChartFilter === entry.key ? 1 : 0.35}
                                stroke={activeChartFilter === entry.key ? '#1e293b' : 'none'}
                                strokeWidth={activeChartFilter === entry.key ? 2 : 0}
                              />
                            ))}
                          </Pie>
                          <Tooltip content={<CustomTooltip />} />
                          <Legend
                            iconType="circle"
                            iconSize={9}
                            formatter={(value, entry) => (
                              <span style={{fontSize:'.78rem',color: activeChartFilter && activeChartFilter !== entry.payload.key ? '#cbd5e1' : '#374151',fontWeight: activeChartFilter === entry.payload.key ? 700 : 400}}>
                                {value} ({entry.payload.value})
                              </span>
                            )}
                            onClick={(e) => setActiveChartFilter(prev => prev === e.payload.key ? null : e.payload.key)}
                          />
                        </RechartsPie>
                      </ResponsiveContainer>
                    )}
                  </div>

                  {/* Bar Chart */}
                  <div style={{background:'#fff',border:'1px solid #e2e8f0',borderRadius:12,padding:'20px',boxShadow:'0 1px 4px rgba(0,0,0,.06)'}}>
                    <h3 style={{margin:'0 0 4px',fontSize:'.92rem',fontWeight:700,color:'#1e293b'}}>Appointments by Status</h3>
                    <p style={{margin:'0 0 12px',fontSize:'.75rem',color:'#94a3b8'}}>Click a bar to filter the list below</p>
                    {statsData.length === 0 ? (
                      <div style={{height:220,display:'flex',alignItems:'center',justifyContent:'center',color:'#94a3b8',fontSize:'.85rem'}}>No data yet</div>
                    ) : (
                      <ResponsiveContainer width="100%" height={220}>
                        <BarChart data={statsData} onClick={(data) => { if (data?.activePayload?.[0]) { const key = data.activePayload[0].payload.key; setActiveChartFilter(prev => prev === key ? null : key); } }} style={{cursor:'pointer'}}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="label" fontSize={10} axisLine={false} tickLine={false} interval={0} tick={{fill:'#64748b'}} />
                          <YAxis fontSize={10} axisLine={false} tickLine={false} allowDecimals={false} />
                          <Tooltip content={<CustomTooltip />} cursor={{fill:'#f8fafc'}} />
                          <Bar dataKey="value" radius={[6,6,0,0]} barSize={36}>
                            {statsData.map((entry) => (
                              <Cell
                                key={entry.key}
                                fill={entry.color}
                                opacity={!activeChartFilter || activeChartFilter === entry.key ? 1 : 0.35}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                {/* Filtered List */}
                <div style={{background:'#fff',border:'1px solid #e2e8f0',borderRadius:12,padding:'20px',boxShadow:'0 1px 4px rgba(0,0,0,.06)'}}>
                  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:14,flexWrap:'wrap',gap:8}}>
                    <div>
                      <h3 style={{margin:0,fontSize:'.92rem',fontWeight:700,color:'#1e293b'}}>
                        {activeChartFilter ? `${statsData.find(s=>s.key===activeChartFilter)?.label || ''} Appointments` : 'All Appointments'}
                      </h3>
                      <p style={{margin:'2px 0 0',fontSize:'.75rem',color:'#94a3b8'}}>{chartFiltered.length} record{chartFiltered.length !== 1 ? 's' : ''}</p>
                    </div>
                    {activeChartFilter && (
                      <button onClick={() => setActiveChartFilter(null)} style={{background:'#f1f5f9',border:'1px solid #e2e8f0',borderRadius:6,padding:'4px 12px',fontSize:'.78rem',fontWeight:600,color:'#475569',cursor:'pointer'}}>
                        ✕ Clear filter
                      </button>
                    )}
                  </div>
                  {chartFiltered.length === 0 ? (
                    <div style={{textAlign:'center',padding:'32px 0',color:'#94a3b8',fontSize:'.85rem'}}>No appointments match this filter</div>
                  ) : (
                    <div style={{overflowX:'auto'}}>
                      <table style={{width:'100%',borderCollapse:'collapse',fontSize:'.82rem'}}>
                        <thead>
                          <tr style={{borderBottom:'2px solid #f1f5f9'}}>
                            {['#','Student','Purpose','Status','Date'].map(h => (
                              <th key={h} style={{padding:'8px 10px',textAlign:'left',color:'#64748b',fontWeight:600,fontSize:'.75rem',textTransform:'uppercase',letterSpacing:'.04em',whiteSpace:'nowrap'}}>{h}</th>
                            ))}
                            <th style={{padding:'8px 10px'}}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {chartFiltered.slice().sort((a,b) => new Date(b.created_at) - new Date(a.created_at)).map(app => {
                            const ss = getStatusStyles(app.status);
                            return (
                              <tr key={app.id} style={{borderBottom:'1px solid #f8fafc'}} onMouseEnter={e=>e.currentTarget.style.background='#f8fafc'} onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                                <td style={{padding:'9px 10px',color:'#94a3b8',fontWeight:500}}>{getAppointmentReference(app)}</td>
                                <td style={{padding:'9px 10px'}}>
                                  <button onClick={() => openStudentModal(app)} style={{background:'none',border:'none',padding:0,color:'#1e3a5f',fontWeight:600,cursor:'pointer',textAlign:'left',textDecoration:'underline',textDecorationColor:'#c7d7ed'}}>
                                    {app.display_name}
                                  </button>
                                </td>
                                <td style={{padding:'9px 10px',color:'#475569',maxWidth:180,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{app.purpose}</td>
                                <td style={{padding:'9px 10px'}}>
                                  <span style={{...ss,padding:'2px 8px',borderRadius:99,fontSize:'.72rem',fontWeight:700,border:`1px solid ${ss.borderColor}`}}>{app.status?.replace(/_/g,' ').toUpperCase()}</span>
                                </td>
                                <td style={{padding:'9px 10px',color:'#64748b',whiteSpace:'nowrap'}}>{app.created_at ? new Date(app.created_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : '—'}</td>
                                <td style={{padding:'9px 10px'}}>
                                  <button onClick={() => setActionsPanel({ show: true, app })} style={{background:'#1e3a5f',color:'#fff',border:'none',borderRadius:6,padding:'4px 12px',fontSize:'.76rem',fontWeight:600,cursor:'pointer'}}>View</button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
          {activeNav === 'Appointments' && (

          <>

          <div className="dashboard-tableSection">
            <div className="dashboard-tableHeader" style={{display:'flex', alignItems:'flex-start', justifyContent:'space-between', flexWrap:'wrap', gap:10}}>
              {/* Left: title + legend */}
              <div>
                <h3 className="dashboard-cardTitle">Appointment Requests</h3>
                <div style={{display:'flex', alignItems:'center', gap:'12px', flexWrap:'wrap', marginTop:'5px'}}>
                  <span style={{display:'flex', alignItems:'center', gap:'4px', fontSize:'0.73rem', color:'#15803d'}}>
                    <span style={{width:8, height:8, borderRadius:99, background:'#10b981', display:'inline-block'}}></span>
                    Pickup scheduled
                  </span>
                  <span style={{display:'flex', alignItems:'center', gap:'4px', fontSize:'0.73rem', color:'#c2410c'}}>
                    <span style={{width:8, height:8, borderRadius:99, background:'#f97316', display:'inline-block'}}></span>
                    Urgent (today / tomorrow)
                  </span>
                  <span style={{display:'flex', alignItems:'center', gap:'4px', fontSize:'0.73rem', color:'#b45309'}}>
                    <span style={{width:8, height:8, borderRadius:99, background:'#f59e0b', display:'inline-block'}}></span>
                    Date not set yet
                  </span>
                </div>
              </div>

              {/* Right: filter pills */}
              <div style={{display:'flex', gap:0, alignItems:'center', background:'#f1f5f9', borderRadius:8, padding:3, border:'1px solid #e2e8f0'}}>
                {[
                  { key:'all',     label:'All',       activeColor:'#1e3a5f' },
                  { key:'pending', label:'Pending',   activeColor:'#b45309' },
                  { key:'active',  label:'Active',    activeColor:'#047857' },
                  { key:'needs_date', label:'Needs Date', activeColor:'#b45309' },
                  { key:'done',    label:'Done',      activeColor:'#4338ca' },
                ].map(tab => (
                  <button
                    key={tab.key}
                    onClick={() => { setStatusFilter(tab.key); setApptPage(1); }}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      border: 'none',
                      background: statusFilter === tab.key ? tab.activeColor : 'transparent',
                      color: statusFilter === tab.key ? '#fff' : '#64748b',
                      fontWeight: 600,
                      fontSize: '0.72rem',
                      cursor: 'pointer',
                      transition: 'all .15s',
                      whiteSpace: 'nowrap',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    {tab.label}
                    {(() => {
                      const cnt = tab.key === 'all'
                        ? appointments.length
                        : tab.key === 'pending' ? appointments.filter(a=>a.status==='pending').length
                        : tab.key === 'active' ? appointments.filter(a=>['approved','ready','incomplete','for_claiming','no_show'].includes(a.status)).length
                        : tab.key === 'needs_date' ? appointments.filter(a => a.status==='approved' && !a.ready_date && (Number(a.payment_amount || 0) <= 0 || a.payment_status === 'verified')).length
                        : appointments.filter(a=>['completed','rejected','cancelled'].includes(a.status)).length;
                      return cnt > 0 ? (
                        <span style={{
                          background: statusFilter === tab.key ? 'rgba(255,255,255,0.25)' : '#ef4444',
                          color: '#fff',
                          borderRadius: '99px',
                          minWidth: 18, height: 18,
                          fontSize: '0.62rem', fontWeight: 700,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          padding: '0 4px', lineHeight: 1,
                        }}>{cnt}</span>
                      ) : null;
                    })()}
                  </button>
                ))}
              </div>
            </div>
            <div style={{overflowX: 'auto'}}>
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th className="dashboard-th">ID</th>
                    <th className="dashboard-th">Student Information</th>
                    <th className="dashboard-th">Schedule</th>
                    <th className="dashboard-th">Payment</th>
                    <th className="dashboard-th">Status</th>
                    <th className="dashboard-th">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading && filteredAppointments.length === 0 && (
                    <tr><td colSpan={6} style={{padding:'32px 16px',textAlign:'center',color:'#94a3b8'}}>
                      <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
                        <Loader size={16} style={{color:'#3b82f6',animation:'spin 1s linear infinite'}}/>
                        <span style={{fontSize:'0.87rem'}}>Loading appointments…</span>
                      </div>
                    </td></tr>
                  )}
                  {!isLoading && filteredAppointments.length === 0 && (
                    <tr><td colSpan={6} style={{padding:'40px 16px',textAlign:'center'}}>
                      <div style={{fontSize:'2rem',marginBottom:8}}>📋</div>
                      <div style={{fontWeight:600,color:'#374151',marginBottom:4}}>No appointments found</div>
                      <div style={{fontSize:'0.82rem',color:'#94a3b8'}}>
                        {statusFilter !== 'all' ? 'No appointments match the selected filter.' : searchTerm ? 'No results for your search.' : 'No requests have been submitted yet.'}
                      </div>
                    </td></tr>
                  )}
                  {filteredAppointments.slice((apptPage - 1) * APPT_PAGE_SIZE, apptPage * APPT_PAGE_SIZE).map((app, index) => {
                    const DONE_STATUSES_ROW = ['completed', 'cancelled', 'rejected', 'no_show'];
                    const needsDate = app.status === 'approved' && !app.ready_date && (!app.payment_amount || app.payment_status === 'verified');
                    // Only show priority/urgent badge for active (non-done) appointments with a booked slot
                    const isScheduled = !!app.student_pickup_date && !DONE_STATUSES_ROW.includes(app.status);
                    // Urgent = booked and pickup is today or tomorrow
                    const pickupMs = isScheduled ? new Date(app.student_pickup_date).setHours(0,0,0,0) : null;
                    const todayMs = new Date().setHours(0,0,0,0);
                    const isUrgent = isScheduled && (pickupMs - todayMs) <= 86400000; // ≤1 day away
                    const priorityRank = isScheduled
                      ? filteredAppointments.filter(a => !!a.student_pickup_date && !DONE_STATUSES_ROW.includes(a.status)).indexOf(app) + 1
                      : null;
                    return (
                    <tr key={app.id} className="dashboard-tr" style={{
                      background: isUrgent ? '#fff7ed' : needsDate ? '#fffbeb' : isScheduled ? '#f0fdf4' : undefined,
                      borderLeft: isUrgent ? '4px solid #f97316' : needsDate ? '4px solid #f59e0b' : isScheduled ? '4px solid #10b981' : '4px solid transparent',
                    }}>
                      <td className="dashboard-tdId">
                        <div style={{display:'flex', flexDirection:'column', alignItems:'flex-start', gap:'4px'}}>
                          <span>{getAppointmentReference(app)}</span>
                          {needsDate && (
                            <span style={{
                              fontSize: '0.65rem', fontWeight: 800, padding: '2px 7px', borderRadius: 99,
                              background: '#f59e0b', color: '#fff', letterSpacing: '0.04em', whiteSpace: 'nowrap'
                            }}>
                              📅 SET DATE
                            </span>
                          )}
                          {isScheduled && (
                            <span style={{
                              fontSize: '0.65rem', fontWeight: 700, padding: '2px 7px', borderRadius: 99,
                              background: isUrgent ? '#f97316' : '#10b981',
                              color: '#fff', letterSpacing: '0.04em', whiteSpace: 'nowrap'
                            }}>
                              {isUrgent ? '🔴 URGENT' : `🟢 #${priorityRank} PRIORITY`}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="dashboard-td">
                        <div className="dashboard-studentInfo">
                          <div className="dashboard-avatar">{app.display_name.charAt(0)}</div>
                          <div>
                            <div className="dashboard-studentName">
                              <button onClick={() => openStudentModal(app)} className="dashboard-studentLink">
                                {app.display_name}
                              </button>
                            </div>
                            <div className="dashboard-docName">{app.purpose}</div>
                            {app.student_id_number && (
                              <div style={{fontSize:'0.68rem',color:'#1d4ed8',background:'#eff6ff',border:'1px solid #bfdbfe',borderRadius:99,padding:'1px 7px',display:'inline-block',marginTop:2,fontWeight:600}}>🪪 {app.student_id_number}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="dashboard-td">
                        <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                          {needsDate && (
                            <div style={{display:'flex', alignItems:'center', gap:'5px', background:'#fffbeb', border:'1px solid #fcd34d', borderRadius:'7px', padding:'4px 9px', color:'#b45309', fontWeight:700, fontSize:'0.82rem'}}>
                              <Calendar size={13} /> Availability date not set yet
                            </div>
                          )}
                          {app.status === 'completed' && app.updated_at ? (
                            <div style={{display:'flex',alignItems:'center',gap:'5px',background:'#f0fdf4',border:'1px solid #86efac',borderRadius:'7px',padding:'4px 9px',color:'#15803d',fontWeight:700,fontSize:'0.82rem'}}>
                              <Calendar size={13} /> ✅ Completed: {formatDate(app.updated_at)}
                            </div>
                          ) : app.status === 'cancelled' && app.updated_at ? (
                            <div style={{display:'flex',alignItems:'center',gap:'5px',background:'#fef2f2',border:'1px solid #fecaca',borderRadius:'7px',padding:'4px 9px',color:'#b91c1c',fontWeight:700,fontSize:'0.82rem'}}>
                              <Calendar size={13} /> ✕ Cancelled: {formatDate(app.updated_at)}
                            </div>
                          ) : (
                            <>
                          {!(app.claiming_deadline) && app.status !== 'for_claiming' && app.student_pickup_date && (
                            <div style={{
                              display:'flex', alignItems:'center', gap:'5px',
                              background: isUrgent ? '#fff7ed' : '#dcfce7',
                              border: `1px solid ${isUrgent ? '#fdba74' : '#86efac'}`,
                              borderRadius: '7px', padding: '4px 9px',
                              color: isUrgent ? '#c2410c' : '#15803d', fontWeight: 700, fontSize: '0.82rem'
                            }}>
                              <Calendar size={13} /> 📅 Pickup: {formatDate(app.student_pickup_date)}{app.pickup_time ? ` at ${app.pickup_time}` : ''}
                            </div>
                          )}
                          {!(app.claiming_deadline) && app.status !== 'for_claiming' && app.ready_date && (
                            <div style={{color: '#64748b', fontSize: '0.82rem', display:'flex', alignItems:'center', gap:'4px'}}>
                              <Calendar size={13} color="#10b981" /> Available: {formatDate(app.ready_date)}
                            </div>
                          )}
                          {app.status === 'for_claiming' && app.claiming_deadline && (
                            <div style={{display:'flex',alignItems:'center',gap:'5px',background:'#fff7ed',border:'1px solid #fed7aa',borderRadius:'7px',padding:'4px 9px',color:'#b45309',fontWeight:700,fontSize:'0.82rem'}}>
                              <Calendar size={13} /> ⏰ Claim by: {new Date(app.claiming_deadline).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}
                            </div>
                          )}
                          {!app.claiming_deadline && app.status !== 'for_claiming' && !app.student_pickup_date && !app.ready_date && (
                            <div className="dashboard-dateCell">--</div>
                          )}
                          {app.status === 'for_claiming' && !app.claiming_deadline && (
                            <div style={{display:'flex',alignItems:'center',gap:'5px',background:'#f0fdf4',border:'1px solid #86efac',borderRadius:'7px',padding:'4px 9px',color:'#15803d',fontWeight:600,fontSize:'0.82rem'}}>
                              📦 Ready for walk-in claiming
                            </div>
                          )}
                            </>
                          )}
                        </div>
                      </td>

                      {/* ── PAYMENT COLUMN ── */}
                      <td className="dashboard-td">
                        {app.payment_amount ? (
                          <div style={{display:'flex',flexDirection:'column',gap:4}}>
                            <div style={{
                              fontSize:'0.72rem',fontWeight:700,padding:'3px 9px',borderRadius:99,display:'inline-flex',alignItems:'center',gap:4,alignSelf:'flex-start',
                              background: app.payment_status==='verified' ? '#dcfce7' : app.payment_status==='submitted' ? '#dbeafe' : app.payment_status==='rejected' ? '#fee2e2' : '#fef9c3',
                              color: app.payment_status==='verified' ? '#166534' : app.payment_status==='submitted' ? '#1d4ed8' : app.payment_status==='rejected' ? '#b91c1c' : '#854d0e'
                            }}>
                              {app.payment_status==='verified' ? '✓ Paid' : app.payment_status==='submitted' ? '🕐 Ref Submitted' : app.payment_status==='rejected' ? '✕ Ref Rejected' : `💳 ₱${Number(app.payment_amount).toFixed(2)} due`}
                            </div>
                            <div style={{fontSize:'0.75rem',color:'#64748b'}}>₱{Number(app.payment_amount).toFixed(2)}</div>
                            {app.payment_status === 'pending' && (() => { const d = getPaymentDeadlineText(app.payment_deadline); return d ? <div style={{fontSize:'0.7rem',fontWeight:700,color:d.color,background:d.bg,borderRadius:6,padding:'2px 7px',marginTop:2}}>{d.label}</div> : null; })()}
                            {app.payment_status === 'rejected' && (() => { const d = getPaymentDeadlineText(app.payment_deadline); return d ? <div style={{fontSize:'0.7rem',fontWeight:700,color:d.color,background:d.bg,borderRadius:6,padding:'2px 7px',marginTop:2}}>{d.label}</div> : null; })()}
                            {app.payment_reference && (
                              <div style={{fontSize:'0.72rem',color:'#475569',background:'#f1f5f9',border:'1px solid #e2e8f0',borderRadius:6,padding:'2px 7px',fontFamily:'monospace',wordBreak:'break-all'}}>
                                Ref: {app.payment_reference}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{color:'#cbd5e1',fontSize:'0.78rem'}}>—</span>
                        )}
                      </td>

                      <td className="dashboard-td">
                        <span style={{...getStatusStyles(app.status), display:'inline-block'}}>
                          {app.status.replace('_',' ')}
                        </span>
                        {app.status === 'incomplete' && app.admin_comment && (
                          <div style={{marginTop:5,background:'#fef3c7',border:'1px solid #fcd34d',borderRadius:6,padding:'4px 8px',fontSize:'0.72rem',color:'#92400e',maxWidth:180,lineHeight:1.4,whiteSpace:'pre-line'}}>
                            {app.admin_comment}
                          </div>
                        )}
                      </td>
                      <td className="dashboard-actionTd">
                        {app.status === 'pending' ? (
                          /* Pending: Approve + Reject inline — no extra clicks needed */
                          <div style={{display:'flex',flexDirection:'column',gap:4}}>
                            <button onClick={() => openApproveModal(app)} style={{padding:'5px 10px',borderRadius:7,background:'linear-gradient(135deg,#14532d,#16a34a)',color:'#fff',border:'none',fontWeight:700,fontSize:'0.72rem',cursor:'pointer',whiteSpace:'nowrap'}}>✓ Approve</button>
                            <button onClick={() => openRejectModal(app)} style={{padding:'5px 10px',borderRadius:7,background:'#fef2f2',color:'#b91c1c',border:'1px solid #fecaca',fontWeight:700,fontSize:'0.72rem',cursor:'pointer',whiteSpace:'nowrap'}}>✕ Reject</button>
                          </div>
                        ) : (
                          <div className="dashboard-actionGroup">
                            {!['completed','rejected','cancelled'].includes(app.status) && (
                              <button onClick={() => openEditModal(app)} className="dashboard-actionBtn" title="Edit details"><Edit3 size={16}/></button>
                            )}
                            {!['completed','rejected','cancelled'].includes(app.status) && (
                              <button
                                onClick={() => openCancelModal(app)}
                                title="Cancel appointment"
                                style={{width:30,height:30,borderRadius:'6px',background:'#fef2f2',color:'#b91c1c',border:'1px solid #fecaca',fontSize:'0.72rem',cursor:'pointer',fontWeight:700,display:'grid',placeItems:'center',flexShrink:0}}
                              ><X size={14}/></button>
                            )}
                            {!['completed','rejected','cancelled'].includes(app.status) && (
                              <button
                                onClick={() => setActionsPanel({ show: true, app })}
                                title="Process this appointment"
                                style={{width:30,height:30,borderRadius:'6px',background:'#1e3a5f',color:'#fff',border:'none',fontSize:'0.72rem',cursor:'pointer',fontWeight:700,display:'grid',placeItems:'center',flexShrink:0}}
                              ><MoreVertical size={15}/></button>
                            )}
                            {['completed','rejected','cancelled'].includes(app.status) && (
                              <button onClick={() => setActionsPanel({ show: true, app })} className="dashboard-actionBtn" title="View details"><Eye size={16}/></button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* Pagination */}
            {filteredAppointments.length > APPT_PAGE_SIZE && (() => {
              const totalPages = Math.ceil(filteredAppointments.length / APPT_PAGE_SIZE);
              const pages = [];
              for (let p = 1; p <= totalPages; p++) pages.push(p);
              const navBtnBaseStyle = {
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 'auto',
                minWidth: 82,
                height: 34,
                padding: '0 12px',
                borderRadius: 10,
                border: '1px solid #cbd5e1',
                fontWeight: 700,
                fontSize: '0.8rem',
                transition: 'all .18s ease',
                flex: '0 0 auto',
                whiteSpace: 'nowrap',
              };
              const pageBtnBaseStyle = {
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 34,
                height: 34,
                borderRadius: 10,
                border: '1px solid #e2e8f0',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
                flex: '0 0 auto',
                transition: 'all .18s ease',
              };
              return (
                <div style={{display:'flex',flexDirection:'column',gap:8,padding:'14px 0 4px'}}>
                  <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:10,flexWrap:'nowrap',overflowX:'auto',paddingBottom:2}}>
                    <button
                      onClick={() => setApptPage(p => Math.max(1, p - 1))}
                      disabled={apptPage === 1}
                      style={{
                        ...navBtnBaseStyle,
                        background: apptPage === 1 ? '#f8fafc' : '#ffffff',
                        color: apptPage === 1 ? '#cbd5e1' : '#334155',
                        cursor: apptPage === 1 ? 'default' : 'pointer',
                        boxShadow: apptPage === 1 ? 'none' : '0 2px 8px rgba(15,23,42,0.06)',
                      }}
                      onMouseEnter={e => { if (apptPage !== 1) { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.borderColor = '#94a3b8'; } }}
                      onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                      aria-label="Previous page"
                    >
                      &lt; Prev
                    </button>

                    <div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'nowrap'}}>
                      {pages.map(p => (
                        <button
                          key={p}
                          onClick={() => setApptPage(p)}
                          style={{
                            ...pageBtnBaseStyle,
                            borderColor: apptPage === p ? '#4318FF' : '#e2e8f0',
                            background: apptPage === p ? 'linear-gradient(135deg,#4318FF,#6D28D9)' : '#ffffff',
                            color: apptPage === p ? '#ffffff' : '#334155',
                            boxShadow: apptPage === p ? '0 6px 16px rgba(67,24,255,0.28)' : '0 1px 4px rgba(15,23,42,0.06)',
                          }}
                          onMouseEnter={e => { if (apptPage !== p) { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.borderColor = '#cbd5e1'; } }}
                          onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = apptPage === p ? '#4318FF' : '#e2e8f0'; }}
                          aria-label={`Go to page ${p}`}
                          aria-current={apptPage === p ? 'page' : undefined}
                        >{p}</button>
                      ))}
                    </div>

                    <button
                      onClick={() => setApptPage(p => Math.min(totalPages, p + 1))}
                      disabled={apptPage === totalPages}
                      style={{
                        ...navBtnBaseStyle,
                        background: apptPage === totalPages ? '#f8fafc' : '#ffffff',
                        color: apptPage === totalPages ? '#cbd5e1' : '#334155',
                        cursor: apptPage === totalPages ? 'default' : 'pointer',
                        boxShadow: apptPage === totalPages ? 'none' : '0 2px 8px rgba(15,23,42,0.06)',
                      }}
                      onMouseEnter={e => { if (apptPage !== totalPages) { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.borderColor = '#94a3b8'; } }}
                      onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                      aria-label="Next page"
                    >
                      Next &gt;
                    </button>
                  </div>
                  <span style={{fontSize:'0.76rem',color:'#94a3b8',textAlign:'center'}}>{((apptPage-1)*APPT_PAGE_SIZE)+1}–{Math.min(apptPage*APPT_PAGE_SIZE,filteredAppointments.length)} of {filteredAppointments.length}</span>
                </div>
              );
            })()}
          </div>
          </>
          )}

          {activeNav === 'Profile' && (
            <div style={{maxWidth:720, margin:'0 auto', display:'flex', flexDirection:'column', gap:20}}>

              {/* ── Hero card ── */}
              <div style={{borderRadius:18, overflow:'hidden', boxShadow:'0 2px 12px rgba(0,0,0,.07)', border:'1px solid #e8edf5', animation:'fadeSlideUp .38s cubic-bezier(.16,1,.3,1) both'}}>
                {/* banner */}
                <div style={{height:96, background:'linear-gradient(135deg,#0f0c29 0%,#1a1040 50%,#1e3a5f 100%)', position:'relative', overflow:'hidden'}}>
                  <div style={{position:'absolute',top:-40,right:-40,width:160,height:160,borderRadius:'50%',background:'rgba(99,102,241,.25)',filter:'blur(36px)'}}/>
                  <div style={{position:'absolute',bottom:-30,left:-20,width:120,height:120,borderRadius:'50%',background:'rgba(16,185,129,.18)',filter:'blur(28px)'}}/>
                </div>
                {/* avatar + meta */}
                <div style={{background:'#fff', padding:'0 28px 24px', position:'relative'}}>
                  <div style={{display:'flex', alignItems:'flex-end', justifyContent:'space-between', marginBottom:16}}>
                    <div style={{
                      width:72, height:72, borderRadius:'50%',
                      background:'linear-gradient(135deg,#4f46e5,#818cf8)',
                      display:'flex', alignItems:'center', justifyContent:'center',
                      fontSize:28, fontWeight:800, color:'#fff',
                      border:'4px solid #fff', boxShadow:'0 4px 16px rgba(99,102,241,.35)',
                      marginTop:-36, flexShrink:0,
                    }}>
                      {currentUserProfile?.first_name?.[0]?.toUpperCase() || 'R'}
                    </div>
                    {!isEditingProfile && (
                      <div className="reg-profile-hero-actions" style={{paddingTop:8}}>
                        <button onClick={() => setIsEditingProfile(true)} style={{
                          display:'flex', alignItems:'center', gap:6, padding:'9px 18px',
                          background:'linear-gradient(135deg,#4f46e5,#6366f1)', color:'#fff',
                          border:'none', borderRadius:10, fontSize:'0.83rem', fontWeight:700,
                          cursor:'pointer', boxShadow:'0 3px 10px rgba(99,102,241,.3)',
                          transition:'all .2s', width:'auto', height:'auto',
                        }}>
                          <Edit3 size={14}/> Edit Profile
                        </button>
                        <button onClick={() => setResetPasswordModal({ show: true })} style={{
                          display:'flex', alignItems:'center', gap:6, padding:'9px 18px',
                          background:'#fff', color:'#475569',
                          border:'2px solid #e2e8f0', borderRadius:10, fontSize:'0.83rem', fontWeight:700,
                          cursor:'pointer', transition:'all .2s', width:'auto', height:'auto',
                        }}>
                          <Lock size={14}/> Change Password
                        </button>
                      </div>
                    )}
                  </div>
                  <div>
                    <h2 style={{margin:'0 0 3px', fontSize:'1.25rem', fontWeight:800, color:'#0f172a'}}>
                      {`${currentUserProfile?.first_name||''} ${currentUserProfile?.middle_name||''} ${currentUserProfile?.last_name||''} ${currentUserProfile?.extension_name||''}`.replace(/\s+/g,' ').trim() || 'Loading...'}
                    </h2>
                    <div style={{display:'flex', alignItems:'center', gap:8}}>
                      <span style={{fontSize:'0.82rem', color:'#fff', background:'linear-gradient(135deg,#4f46e5,#6366f1)', padding:'2px 10px', borderRadius:99, fontWeight:600}}>Registrar Staff</span>
                      {currentUserProfile?.employee_number && (
                        <span style={{fontSize:'0.8rem', color:'#64748b', fontWeight:500}}>{currentUserProfile.employee_number}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* ── View Mode info cards ── */}
              {!isEditingProfile && currentUserProfile && (
                <div className="reg-profile-cards-grid" style={{animation:'fadeSlideUp .42s cubic-bezier(.16,1,.3,1) .07s both'}}>
                  {[
                    { icon:<Mail size={16}/>, label:'Email', value: currentUserProfile?.email, color:'#6366f1' },
                    { icon:<User size={16}/>, label:'Phone', value: currentUserProfile?.contact_number, color:'#10b981' },
                    { icon:<User size={16}/>, label:'Gender', value: currentUserProfile?.gender, color:'#f59e0b' },
                    { icon:<Calendar size={16}/>, label:'Birthday', value: currentUserProfile?.birthday ? new Date(currentUserProfile.birthday).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}) : null, color:'#ec4899' },
                    { icon:<FileText size={16}/>, label:'Address', value: currentUserProfile?.address, color:'#3b82f6', full:true },
                    currentUserProfile?.created_at ? { icon:<CheckCircle size={16}/>, label:'Member Since', value: new Date(currentUserProfile.created_at).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}), color:'#64748b' } : null,
                  ].filter(Boolean).map((item, i) => (
                    <div key={i} style={{
                      gridColumn: item.full ? '1 / -1' : undefined,
                      background:'#fff', borderRadius:14, padding:'16px 20px',
                      border:'1px solid #e8edf5', boxShadow:'0 1px 4px rgba(0,0,0,.04)',
                      display:'flex', alignItems:'flex-start', gap:14,
                      animation:`fadeSlideUp .38s cubic-bezier(.16,1,.3,1) ${.05+i*.05}s both`,
                    }}>
                      <div style={{width:36, height:36, borderRadius:10, background:`${item.color}15`, color:item.color, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0}}>
                        {item.icon}
                      </div>
                      <div style={{minWidth:0}}>
                        <div style={{fontSize:'0.7rem', fontWeight:700, color:'#94a3b8', textTransform:'uppercase', letterSpacing:'.06em', marginBottom:4}}>{item.label}</div>
                        <div style={{fontSize:'0.93rem', fontWeight:600, color:'#0f172a', wordBreak:'break-word'}}>{item.value || <span style={{color:'#cbd5e1',fontStyle:'italic',fontWeight:400}}>Not set</span>}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* ── Edit Mode ── */}
              {isEditingProfile && (
                <div style={{background:'#fff', borderRadius:18, border:'1px solid #e8edf5', boxShadow:'0 2px 12px rgba(0,0,0,.07)', padding:28, animation:'fadeSlideUp .35s cubic-bezier(.16,1,.3,1) both'}}>
                  <h3 style={{margin:'0 0 20px', fontSize:'1rem', fontWeight:800, color:'#1e293b', display:'flex', alignItems:'center', gap:8}}>
                    <Edit3 size={16} color="#6366f1"/> Edit Profile
                  </h3>

                  {profileMessage.text && (
                    <div style={{
                      padding:'11px 14px', borderRadius:10, marginBottom:18,
                      background: profileMessage.type==='success' ? '#f0fdf4' : '#fef2f2',
                      color: profileMessage.type==='success' ? '#166534' : '#991b1b',
                      border: `1.5px solid ${profileMessage.type==='success' ? '#bbf7d0' : '#fecaca'}`,
                      fontSize:'0.87rem', fontWeight:600,
                    }}>
                      {profileMessage.type==='success' ? '—' : '—'} {profileMessage.text}
                    </div>
                  )}

                  {/* read-only email */}
                  <div style={{marginBottom:16}}>
                    <label style={lbl}>Email</label>
                    <input className="dashboard-modalInput" value={currentUserProfile?.email||''} disabled style={{background:'#f8fafc', color:'#94a3b8', cursor:'not-allowed', width:'100%', boxSizing:'border-box'}}/>
                  </div>

                  <div className="reg-profile-edit-grid">
                    <div>
                      <label style={lbl}>Phone</label>
                      <input className="dashboard-modalInput"
                        value={profileFormData.contact_number}
                        onChange={e=>setProfileFormData({...profileFormData, contact_number:e.target.value.replace(/\D/g, '').slice(0, 11)})}
                        placeholder="e.g. 09XX-XXX-XXXX"
                        maxLength={11}
                        style={{width:'100%', boxSizing:'border-box'}}
                      />
                      <div style={{marginTop:4,fontSize:'0.72rem',color:'#94a3b8',textAlign:'right'}}>
                        {(profileFormData.contact_number || '').length}/11 digits
                      </div>
                    </div>
                    <div>
                      <label style={lbl}>Gender</label>
                      <select className="dashboard-modalInput"
                        value={profileFormData.gender}
                        onChange={e=>setProfileFormData({...profileFormData, gender:e.target.value})}
                        style={{width:'100%', boxSizing:'border-box'}}
                      >
                        <option value="">Select gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                      </select>
                    </div>
                    <div>
                      <label style={lbl}>Birthday</label>
                      <input type="date" className="dashboard-modalInput"
                        max={getTodayStr()}
                        value={profileFormData.birthday}
                        onChange={e=>setProfileFormData({...profileFormData, birthday:e.target.value})}
                        style={{width:'100%', boxSizing:'border-box'}}
                      />
                    </div>
                  </div>

                  <div style={{marginBottom:22}}>
                    <label style={lbl}>Address</label>
                    <textarea className="dashboard-modalTextArea"
                      value={profileFormData.address}
                      onChange={e=>setProfileFormData({...profileFormData, address:e.target.value})}
                      placeholder="Enter your address"
                      maxLength={300}
                      style={{width:'100%', boxSizing:'border-box', minHeight:90, resize:'vertical'}}
                    />
                    <div style={{marginTop:4,fontSize:'0.72rem',color:'#94a3b8',textAlign:'right'}}>
                      {(profileFormData.address || '').length}/300
                    </div>
                  </div>

                  <div style={{display:'flex', gap:12}}>
                    <button onClick={handleSaveProfile} disabled={isSavingProfile} style={{
                      flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:7,
                      padding:'12px 20px', background:'linear-gradient(135deg,#10b981,#059669)',
                      color:'#fff', border:'none', borderRadius:11, fontSize:'0.9rem', fontWeight:700,
                      cursor: isSavingProfile ? 'not-allowed' : 'pointer', opacity: isSavingProfile ? .7 : 1,
                      boxShadow:'0 3px 10px rgba(16,185,129,.3)', transition:'all .2s', width:'auto', height:'auto',
                    }}>
                      {isSavingProfile ? <><Loader size={14} className="spin"/> Saving...</> : <><CheckCircle size={14}/> Save Changes</>}
                    </button>
                    <button onClick={() => {
                      setIsEditingProfile(false);
                      setProfileFormData({
                        contact_number: currentUserProfile?.contact_number||'',
                        gender: currentUserProfile?.gender||'',
                        birthday: currentUserProfile?.birthday||'',
                        address: currentUserProfile?.address||''
                      });
                      setProfileMessage({ type:'', text:'' });
                    }} style={{
                      flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:7,
                      padding:'12px 20px', background:'#fff', color:'#64748b',
                      border:'2px solid #e2e8f0', borderRadius:11, fontSize:'0.9rem', fontWeight:700,
                      cursor:'pointer', transition:'all .2s', width:'auto', height:'auto',
                    }}>
                      <XCircle size={14}/> Cancel
                    </button>
                  </div>
                </div>
              )}

              {!currentUserProfile && (
                <div style={{background:'#fff', borderRadius:14, border:'1px solid #e8edf5', padding:'40px 0', textAlign:'center', color:'#94a3b8'}}>Loading profile...</div>
              )}
            </div>
          )}

          {activeNav === 'Reports' && (
            <>
              {/* ── export bar ── */}
              <div className="dash-reports-toolbar">
                <div>
                  <h3 className="dashboard-cardTitle">Reports</h3>
                  <p className="dash-reports-sub">Activity log of all appointment requests</p>
                </div>
                <button className="dash-export-btn" onClick={exportToCSV}>
                  <Download size={15} /> Export CSV
                </button>
              </div>

              {/* ── summary pills ── */}
              <div className="dash-reports-pills">
                {[
                  { label: 'Total', value: appointments.length, color: '#3b82f6' },
                  { label: 'Pending', value: appointments.filter(a => a.status === 'pending').length, color: '#f59e0b' },
                  { label: 'Approved', value: appointments.filter(a => a.status === 'approved' || a.status === 'ready').length, color: '#10b981' },
                  { label: 'Rejected', value: appointments.filter(a => a.status === 'rejected').length, color: '#ef4444' },
                  { label: 'Completed', value: appointments.filter(a => a.status === 'completed').length, color: '#6366f1' },
                ].map(s => (
                  <div key={s.label} className="dash-summary-pill" style={{'--pill-color': s.color}}>
                    <span className="dash-pill-value" style={{color: s.color}}>{s.value}</span>
                    <span className="dash-pill-label">{s.label}</span>
                  </div>
                ))}
              </div>

              {/* ── activity log table ── */}
              <div className="dashboard-tableSection">
                <div className="dashboard-tableHeader">
                  <div className="dashboard-tableHeaderRow">
                    <div style={{display:'flex', alignItems:'center', gap:8}}>
                      <Activity size={16} color="#3b82f6" />
                      <h3 className="dashboard-cardTitle">Activity Log</h3>
                    </div>
                    <div className="dashboard-pill">{appointments.length} records</div>
                  </div>
                </div>
                <div style={{overflowX:'auto'}}>
                  <table className="dashboard-table">
                    <thead>
                      <tr>
                        <th className="dashboard-th">#</th>
                        <th className="dashboard-th">Student</th>
                        <th className="dashboard-th">Document</th>
                        <th className="dashboard-th">Booked Date</th>
                        <th className="dashboard-th">Available Date</th>
                        <th className="dashboard-th">Status</th>
                        <th className="dashboard-th">Processed By</th>
                        <th className="dashboard-th">Registrar's Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {isLoading && (
                        <tr><td colSpan={8} style={{padding:'32px 16px',textAlign:'center',color:'#94a3b8'}}>
                          <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
                            <Loader size={16} style={{color:'#3b82f6',animation:'spin 1s linear infinite'}}/>
                            <span style={{fontSize:'0.87rem'}}>Loading appointments…</span>
                          </div>
                        </td></tr>
                      )}
                      {!isLoading && appointments.length === 0 && (
                        <tr><td colSpan={8} style={{padding:'40px 16px',textAlign:'center'}}>
                          <div style={{fontSize:'2rem',marginBottom:8}}>📋</div>
                          <div style={{fontWeight:600,color:'#374151',marginBottom:4}}>No appointments found</div>
                          <div style={{fontSize:'0.82rem',color:'#94a3b8'}}>No requests have been submitted yet.</div>
                        </td></tr>
                      )}
                      {!isLoading && [...appointments].reverse().map((app) => (
                        <tr key={app.id} className="dashboard-tr">
                          <td className="dashboard-tdId">{getAppointmentReference(app)}</td>
                          <td className="dashboard-td">
                            <div className="dashboard-studentInfo">
                              <div className="dashboard-avatar">{app.display_name?.charAt(0) || '?'}</div>
                              <span className="dashboard-primaryText">{app.display_name}</span>
                            </div>
                          </td>
                          <td className="dashboard-td"><span className="dash-doc-tag">{app.purpose}</span></td>
                          <td className="dashboard-td">
                            <div style={{fontSize:'0.82rem', color:'#475569'}}>{app.date ? formatDate(app.date) : '—'}</div>
                            {app.time && <div style={{fontSize:'0.75rem', color:'#94a3b8'}}>{app.time}</div>}
                          </td>
                          <td className="dashboard-td" style={{fontSize:'0.82rem', color:'#475569'}}>{app.ready_date ? formatDate(app.ready_date) : '—'}</td>
                          <td className="dashboard-td">
                            <span className="dash-status-badge" style={getStatusStyles(app.status)}>{app.status}</span>
                          </td>
                          <td className="dashboard-td" style={{fontSize:'0.78rem', color:'#374151', fontWeight: app.processed_by_name ? 600 : 400}}>
                            {app.processed_by_name || <span style={{color:'#94a3b8'}}>—</span>}
                          </td>
                          <td className="dashboard-td" style={{fontSize:'0.78rem', color:'#64748b', maxWidth:180}}>{app.admin_comment || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {activeNav === 'Audit Logs' && (
            <div className="dashboard-tableSection">
              <div className="dashboard-tableHeader">
                <div className="dashboard-tableHeaderRow">
                  <div style={{display:'flex', alignItems:'center', gap:8}}>
                    <Activity size={16} color="#3b82f6" />
                    <h3 className="dashboard-cardTitle">Registrar Audit Logs</h3>
                  </div>
                  <div className="dashboard-pill">{filteredRegistrarAuditLogs.length} records</div>
                </div>
              </div>

              {auditLogsError && (
                <div style={{margin:'10px 0 0', padding:'10px 12px', borderRadius:10, background:'#fef2f2', color:'#b91c1c', border:'1px solid #fecaca'}}>
                  {auditLogsError}
                </div>
              )}

              <div style={{overflowX:'auto', marginTop: 8}}>
                <table className="dashboard-table">
                  <thead>
                    <tr>
                      <th className="dashboard-th">Date &amp; Time</th>
                      <th className="dashboard-th">Action</th>
                      <th className="dashboard-th">Target</th>
                      <th className="dashboard-th">Performed By</th>
                      <th className="dashboard-th">Employee Number</th>
                      <th className="dashboard-th">Role</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogsLoading && (
                      <tr>
                        <td colSpan={6} className="dashboard-td" style={{textAlign:'center', color:'#64748b'}}>Loading audit logs...</td>
                      </tr>
                    )}

                    {!auditLogsLoading && filteredRegistrarAuditLogs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="dashboard-td" style={{textAlign:'center', color:'#64748b'}}>No registrar audit logs found.</td>
                      </tr>
                    )}

                    {!auditLogsLoading && pagedRegistrarAuditLogs.map((log) => (
                      <tr key={log.id} className="dashboard-tr">
                        <td className="dashboard-td">{formatAuditLogDateTime(log.created_at)}</td>
                        <td className="dashboard-td"><strong>{log.action || '—'}</strong></td>
                        <td className="dashboard-td">{formatAuditLogTarget(log.target)}</td>
                        <td className="dashboard-td">{log.performed_by || '—'}</td>
                        <td className="dashboard-td">{log.performed_by_employee_number || '—'}</td>
                        <td className="dashboard-td">
                          <span className={String(log.performed_by_role || '').toLowerCase() === 'registrar' ? 'dashboard-status-ok' : 'dashboard-status-wait'}>
                            {log.performed_by_role || '—'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!auditLogsLoading && filteredRegistrarAuditLogs.length > AUDIT_LOGS_PAGE_SIZE && (() => {
                const totalPages = Math.ceil(filteredRegistrarAuditLogs.length / AUDIT_LOGS_PAGE_SIZE);
                const pages = [];
                for (let p = 1; p <= totalPages; p++) pages.push(p);
                const navBtnBaseStyle = {
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 'auto',
                  minWidth: 82,
                  height: 34,
                  padding: '0 12px',
                  borderRadius: 10,
                  border: '1px solid #cbd5e1',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  transition: 'all .18s ease',
                  flex: '0 0 auto',
                  whiteSpace: 'nowrap',
                };
                const pageBtnBaseStyle = {
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  border: '1px solid #e2e8f0',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  flex: '0 0 auto',
                  transition: 'all .18s ease',
                };
                return (
                  <div style={{display:'flex',flexDirection:'column',gap:8,padding:'14px 0 4px'}}>
                    <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:10,flexWrap:'nowrap',overflowX:'auto',paddingBottom:2}}>
                      <button
                        onClick={() => setAuditLogsPage(p => Math.max(1, p - 1))}
                        disabled={auditLogsPage === 1}
                        style={{
                          ...navBtnBaseStyle,
                          background: auditLogsPage === 1 ? '#f8fafc' : '#ffffff',
                          color: auditLogsPage === 1 ? '#cbd5e1' : '#334155',
                          cursor: auditLogsPage === 1 ? 'default' : 'pointer',
                          boxShadow: auditLogsPage === 1 ? 'none' : '0 2px 8px rgba(15,23,42,0.06)',
                        }}
                        onMouseEnter={e => { if (auditLogsPage !== 1) { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.borderColor = '#94a3b8'; } }}
                        onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                        aria-label="Previous page"
                      >
                        &lt; Prev
                      </button>

                      <div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'nowrap'}}>
                        {pages.map(p => (
                          <button
                            key={p}
                            onClick={() => setAuditLogsPage(p)}
                            style={{
                              ...pageBtnBaseStyle,
                              borderColor: auditLogsPage === p ? '#4318FF' : '#e2e8f0',
                              background: auditLogsPage === p ? 'linear-gradient(135deg,#4318FF,#6D28D9)' : '#ffffff',
                              color: auditLogsPage === p ? '#ffffff' : '#334155',
                              boxShadow: auditLogsPage === p ? '0 6px 16px rgba(67,24,255,0.28)' : '0 1px 4px rgba(15,23,42,0.06)',
                            }}
                            onMouseEnter={e => { if (auditLogsPage !== p) { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.borderColor = '#cbd5e1'; } }}
                            onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = auditLogsPage === p ? '#4318FF' : '#e2e8f0'; }}
                            aria-label={`Go to page ${p}`}
                            aria-current={auditLogsPage === p ? 'page' : undefined}
                          >{p}</button>
                        ))}
                      </div>

                      <button
                        onClick={() => setAuditLogsPage(p => Math.min(totalPages, p + 1))}
                        disabled={auditLogsPage === totalPages}
                        style={{
                          ...navBtnBaseStyle,
                          background: auditLogsPage === totalPages ? '#f8fafc' : '#ffffff',
                          color: auditLogsPage === totalPages ? '#cbd5e1' : '#334155',
                          cursor: auditLogsPage === totalPages ? 'default' : 'pointer',
                          boxShadow: auditLogsPage === totalPages ? 'none' : '0 2px 8px rgba(15,23,42,0.06)',
                        }}
                        onMouseEnter={e => { if (auditLogsPage !== totalPages) { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.borderColor = '#94a3b8'; } }}
                        onMouseLeave={e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.borderColor = '#cbd5e1'; }}
                        aria-label="Next page"
                      >
                        Next &gt;
                      </button>
                    </div>
                    <span style={{fontSize:'0.76rem',color:'#94a3b8',textAlign:'center'}}>{((auditLogsPage - 1) * AUDIT_LOGS_PAGE_SIZE) + 1}–{Math.min(auditLogsPage * AUDIT_LOGS_PAGE_SIZE, filteredRegistrarAuditLogs.length)} of {filteredRegistrarAuditLogs.length}</span>
                  </div>
                );
              })()}
            </div>
          )}
        </main>
      </div>

      {editingApp && (() => {
        const ea = editingApp;
        const eaStatus = getStatusStyles(ea.status);
        const isApproval = !!editForm.isNewApproval;
        const weekendErr = isWeekend(editForm.ready_date);
        const totalPrice = Array.isArray(ea.document_items)
          ? ea.document_items.reduce((s, d) => s + parseFloat(d.price || 0), 0)
          : 0;
        const paymentRequired = editForm.payment_amount && parseFloat(editForm.payment_amount) > 0;
        const paymentVerified = ea.payment_status === 'verified';
        const canSetDate = !paymentRequired || paymentVerified;

        const fieldLabel = { fontSize:'0.68rem', fontWeight:800, color:'#94a3b8', letterSpacing:'.1em', textTransform:'uppercase', marginBottom:6, marginTop:0, display:'block' };
        const inputBase = { width:'100%', boxSizing:'border-box', padding:'10px 13px', borderRadius:10, border:'1.5px solid #e2e8f0', fontSize:'0.9rem', color:'#1e293b', background:'#fff', outline:'none', fontFamily:'inherit' };

        return (
          <div onClick={() => setEditingApp(null)} style={{position:'fixed',inset:0,background:'rgba(15,23,42,.55)',backdropFilter:'blur(4px)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9998,padding:'16px'}}>
            <div onClick={e => e.stopPropagation()} style={{background:'#fff',borderRadius:20,width:'100%',maxWidth:440,maxHeight:'92vh',display:'flex',flexDirection:'column',boxShadow:'0 32px 72px rgba(0,0,0,.3)',animation:'fadeScaleIn .18s ease'}}>

              {/* ── HEADER ── */}
              <div style={{background: isApproval ? 'linear-gradient(135deg,#14532d,#166534)' : 'linear-gradient(135deg,#0f172a,#1e293b)', borderRadius:'20px 20px 0 0', padding:'18px 20px 16px', position:'relative', flexShrink:0}}>
                <button onClick={() => setEditingApp(null)} style={{position:'absolute',top:14,right:14,background:'rgba(255,255,255,.12)',border:'none',borderRadius:8,width:30,height:30,cursor:'pointer',fontSize:'1rem',display:'grid',placeItems:'center',color:'#fff'}}>✕</button>
                <p style={{margin:'0 0 2px',fontSize:'0.72rem',fontWeight:700,color:'rgba(255,255,255,.5)',letterSpacing:'.1em',textTransform:'uppercase'}}>{isApproval ? '✓ Approving Request' : 'Editing Request'}</p>
                <p style={{margin:'0 0 6px',fontWeight:800,fontSize:'1.05rem',color:'#fff',paddingRight:40}}>{ea.display_name || ea.username}</p>
                <p style={{margin:'0 0 10px',fontSize:'0.82rem',color:'rgba(255,255,255,.6)'}}>{ea.purpose}</p>
                <span style={{...eaStatus, padding:'4px 12px', borderRadius:99, fontSize:'0.71rem', fontWeight:700, border:`1px solid ${eaStatus.borderColor}`, textTransform:'uppercase', letterSpacing:'.06em', display:'inline-block'}}>
                  {ea.status.replace(/_/g,' ')}
                </span>
              </div>

              {/* ── BODY ── */}
              <div style={{overflowY:'auto', flex:1, padding:'20px', display:'flex', flexDirection:'column', gap:16}}>

                {/* Availability Date — always shown; locked only when payment is still required */}
                <div>
                  <label style={fieldLabel}>Availability Date <span style={{fontWeight:400,color:'#cbd5e1',textTransform:'none',fontSize:'0.72rem'}}>(weekdays only)</span></label>
                  <input
                    type="date"
                    min={getTomorrowStr()}
                    value={editForm.ready_date}
                    onChange={(e) => setEditForm({...editForm, ready_date: e.target.value})}
                    disabled={!canSetDate}
                    style={{...inputBase, borderColor: !canSetDate ? '#fed7aa' : weekendErr ? '#ef4444' : '#e2e8f0', background: !canSetDate ? '#fff7ed' : weekendErr ? '#fef2f2' : '#fff', color: !canSetDate ? '#94a3b8' : '#1e293b', cursor: !canSetDate ? 'not-allowed' : 'text'}}
                  />
                  {!canSetDate && (
                    <p style={{margin:'6px 0 0', fontSize:'0.78rem', color:'#b45309', display:'flex', alignItems:'center', gap:5}}>
                      🔒 Set payment to blank/0 (free) or verify payment first to enable availability date.
                    </p>
                  )}
                  {canSetDate && weekendErr && (
                    <p style={{margin:'6px 0 0', fontSize:'0.78rem', color:'#ef4444', display:'flex', alignItems:'center', gap:5}}>
                      ⚠ Weekends not allowed — pick a weekday (Mon–Fri).
                    </p>
                  )}
                  {canSetDate && !weekendErr && editForm.ready_date && editForm.ready_date <= getTodayStr() && (
                    <p style={{margin:'6px 0 0', fontSize:'0.78rem', color:'#ef4444', display:'flex', alignItems:'center', gap:5}}>
                      ⚠ Availability date must be after today.
                    </p>
                  )}
                </div>

                {/* Payment — shown for new approvals or approved appointments where payment is NOT yet verified */}
                {(isApproval || ea.status === 'approved') && ea.payment_status !== 'verified' && (
                  <div>
                    <label style={fieldLabel}>Payment Amount <span style={{fontWeight:400,color:'#cbd5e1',textTransform:'none',fontSize:'0.72rem'}}>(leave blank if free)</span></label>
                    <div style={{display:'flex',alignItems:'center',border:'1.5px solid #e2e8f0',borderRadius:10,background:'#fff',overflow:'hidden'}}>
                      <span style={{padding:'0 10px',fontSize:'0.9rem',color:'#64748b',fontWeight:700,borderRight:'1.5px solid #e2e8f0',height:'100%',display:'flex',alignItems:'center',background:'#f8fafc',userSelect:'none',whiteSpace:'nowrap'}}>₱</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={editForm.payment_amount}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === '' || /^\d*\.?\d{0,2}$/.test(v)) setEditForm({...editForm, payment_amount: v});
                        }}
                        style={{flex:1,border:'none',outline:'none',padding:'10px 13px',fontSize:'0.9rem',color:'#1e293b',background:'transparent',fontFamily:'inherit'}}
                      />
                    </div>

                    {/* Price breakdown */}
                    {Array.isArray(ea.document_items) && ea.document_items.length > 0 && (
                      <div style={{marginTop:8, background:'#f8fafc', borderRadius:10, border:'1px solid #e2e8f0', overflow:'hidden'}}>
                        <div style={{padding:'8px 12px', borderBottom:'1px solid #e2e8f0', fontSize:'0.7rem', fontWeight:800, color:'#94a3b8', letterSpacing:'.08em', textTransform:'uppercase'}}>Price Breakdown</div>
                        {ea.document_items.map((d, i) => (
                          <div key={i} style={{display:'flex', justifyContent:'space-between', alignItems:'center', padding:'7px 12px', borderBottom: i < ea.document_items.length - 1 ? '1px solid #f1f5f9' : 'none', fontSize:'0.82rem', color:'#475569'}}>
                            <span>{d.document_name}</span>
                            <span style={{fontWeight:600, color:'#1e293b'}}>₱{parseFloat(d.price || 0).toFixed(2)}</span>
                          </div>
                        ))}
                        <div style={{display:'flex', justifyContent:'space-between', padding:'8px 12px', background:'#f1f5f9', fontSize:'0.85rem', fontWeight:800, color:'#0f172a'}}>
                          <span>Total</span>
                          <span>₱{totalPrice.toFixed(2)}</span>
                        </div>
                      </div>
                    )}

                    {/* Payment notice */}
                    {editForm.payment_amount && parseFloat(editForm.payment_amount) > 0 && (
                      <div style={{marginTop:8, background:'#f0f9ff', border:'1px solid #bae6fd', borderRadius:10, padding:'9px 13px', fontSize:'0.8rem', color:'#0369a1', display:'flex', alignItems:'center', gap:8}}>
                        <span style={{fontSize:'1.1rem'}}>💳</span>
                        <span>Student must pay <strong>₱{parseFloat(editForm.payment_amount).toFixed(2)}</strong> before scheduling pickup.</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Registrar's Note — hidden during initial approval to keep the form focused */}
                {!isApproval && (
                  <div>
                    <label style={fieldLabel}>Registrar's Note</label>
                    <textarea
                      value={editForm.admin_comment}
                      onChange={(e) => setEditForm({...editForm, admin_comment: e.target.value})}
                      rows={3}
                      placeholder="Optional note visible to the student…"
                      style={{...inputBase, resize:'vertical', lineHeight:1.5}}
                    />
                  </div>
                )}
              </div>

              {/* ── FOOTER ── */}
              <div style={{padding:'14px 20px 18px', borderTop:'1px solid #f1f5f9', display:'flex', flexDirection:'column', gap:8, flexShrink:0}}>
                <button
                  onClick={handleSaveEdit}
                  disabled={weekendErr && canSetDate}
                  style={{
                    padding:'13px', borderRadius:12, border:'none', fontWeight:700, fontSize:'0.92rem', cursor: (weekendErr && canSetDate) ? 'not-allowed' : 'pointer', width:'100%', textAlign:'center',
                    background: (weekendErr && canSetDate) ? '#e2e8f0' : isApproval ? 'linear-gradient(135deg,#14532d,#16a34a)' : 'linear-gradient(135deg,#1d4ed8,#2563eb)',
                    color: (weekendErr && canSetDate) ? '#94a3b8' : '#fff',
                    opacity: (weekendErr && canSetDate) ? 0.7 : 1,
                  }}
                >{isApproval ? '✓ Confirm Approval' : '💾 Save Changes'}</button>
                <button onClick={() => setEditingApp(null)} style={{padding:'11px', borderRadius:12, background:'#f8fafc', color:'#64748b', border:'1px solid #e2e8f0', fontWeight:600, fontSize:'0.87rem', cursor:'pointer', width:'100%', textAlign:'center'}}>Cancel</button>
              </div>

            </div>
          </div>
        );
      })()}

      {studentModal.show && studentModal.student && (
        <div onClick={() => setStudentModal({ show: false, student: null })} style={{position:'fixed',inset:0,background:'rgba(15,23,42,.55)',backdropFilter:'blur(6px)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9999,padding:'16px'}}>
          <div onClick={e => e.stopPropagation()} style={{background:'#fff',borderRadius:20,width:'100%',maxWidth:460,display:'flex',flexDirection:'column',boxShadow:'0 32px 72px rgba(0,0,0,.28)',animation:'fadeScaleIn .18s ease',overflow:'hidden',maxHeight:'92vh'}}>

            {/* ── Gradient Header ── */}
            <div style={{background:'linear-gradient(135deg,#1e3a5f,#1d4ed8)',padding:'22px 22px 18px',position:'relative',flexShrink:0}}>
              <button
                onClick={() => setStudentModal({ show: false, student: null })}
                style={{position:'absolute',top:14,right:14,background:'rgba(255,255,255,.15)',border:'none',borderRadius:8,width:30,height:30,cursor:'pointer',display:'grid',placeItems:'center',color:'#fff',fontSize:'1rem',lineHeight:1}}
              >✕</button>
              <div style={{display:'flex',alignItems:'center',gap:14}}>
                <div style={{width:52,height:52,borderRadius:'50%',background:'rgba(255,255,255,.2)',border:'2px solid rgba(255,255,255,.35)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'1.4rem',fontWeight:800,color:'#fff',flexShrink:0,textTransform:'uppercase'}}>
                  {studentModal.student.first_name?.charAt(0) || 'S'}
                </div>
                <div style={{minWidth:0}}>
                  <p style={{margin:'0 0 3px',fontWeight:800,fontSize:'1.05rem',color:'#fff',paddingRight:36,lineHeight:1.2}}>
                    {[studentModal.student.first_name, studentModal.student.middle_name, studentModal.student.last_name, studentModal.student.extension_name].filter(Boolean).join(' ')}
                  </p>
                  <span style={{display:'inline-block',padding:'2px 9px',borderRadius:20,background:'rgba(255,255,255,.18)',fontSize:'0.72rem',fontWeight:700,color:'rgba(255,255,255,.9)',textTransform:'capitalize',letterSpacing:'.03em'}}>
                    {studentModal.student.role || 'guest'}
                  </span>
                </div>
              </div>
            </div>

            {/* ── Scrollable Body ── */}
            <div style={{overflowY:'auto',padding:'18px 20px',display:'flex',flexDirection:'column',gap:14}}>

              {/* Info rows */}
              <div style={{background:'#f8fafc',borderRadius:12,border:'1px solid #e8edf5',padding:'14px 16px',display:'flex',flexDirection:'column',gap:8}}>
                {[
                  { label:'Contact',    value: studentModal.student.contact_number || 'Not provided' },
                  { label:'Email',      value: studentModal.student.personal_email || studentModal.student.email || 'N/A' },
                  studentModal.student.id_number
                    ? { label:'Student ID', value: studentModal.student.id_number }
                    : null,
                  { label:'Birthday',   value: studentModal.student.birthday ? new Date(studentModal.student.birthday).toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric'}) : 'Not provided' },
                  { label:'Address',    value: studentModal.student.address || 'Not provided' },
                ].filter(Boolean).map(row => (
                  <div key={row.label} style={{display:'flex',alignItems:'flex-start',gap:8,fontSize:'0.84rem'}}>
                    <span style={{color:'#64748b',fontWeight:600,minWidth:90,flexShrink:0}}>{row.label}:</span>
                    <span style={{color:'#1e293b',wordBreak:'break-word'}}>{row.value}</span>
                  </div>
                ))}
              </div>

              {/* Current Appointment card */}
              {studentModal.appointment && (
                <div style={{borderRadius:12,border:'1px solid #e0ecff',background:'#f0f6ff',overflow:'hidden'}}>
                  <div style={{padding:'9px 16px',background:'#dbeafe',borderBottom:'1px solid #bfdbfe',display:'flex',alignItems:'center',gap:7}}>
                    <span style={{fontSize:'0.75rem',fontWeight:800,color:'#1d4ed8',textTransform:'uppercase',letterSpacing:'.07em'}}>Current Appointment</span>
                  </div>
                  <div style={{padding:'13px 16px',display:'flex',flexDirection:'column',gap:9}}>
                    {[
                      { label:'Document',  value: studentModal.appointment.purpose },
                      { label:'Status',    value: (
                        <span style={{...getStatusStyles(studentModal.appointment.status),padding:'2px 10px',borderRadius:20,fontSize:'0.73rem',fontWeight:700,display:'inline-block'}}>
                          {studentModal.appointment.status}
                        </span>
                      )},
                      studentModal.appointment.date && studentModal.appointment.time
                        ? { label:'Student Schedule', value: `${formatDate(studentModal.appointment.date)} at ${studentModal.appointment.time}`, bold: true }
                        : null,
                      studentModal.appointment.ready_date
                        ? { label:'Available Date', value: formatDate(studentModal.appointment.ready_date) }
                        : null,
                      studentModal.appointment.admin_comment
                        ? { label:"Registrar's Note", value: studentModal.appointment.admin_comment }
                        : null,
                    ].filter(Boolean).map(row => (
                      <div key={row.label} style={{display:'flex',alignItems:'flex-start',gap:8,fontSize:'0.84rem'}}>
                        <span style={{color:'#3b82f6',fontWeight:700,minWidth:130,flexShrink:0}}>{row.label}:</span>
                        <span style={{color: row.bold ? '#0f172a' : '#374151', fontWeight: row.bold ? 600 : 400, wordBreak:'break-word', flex:1}}>
                          {row.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>

            {/* ── Footer ── */}
            <div style={{padding:'12px 20px 16px',flexShrink:0,display:'flex',justifyContent:'center'}}>
              <button
                onClick={() => setStudentModal({ show: false, student: null })}
                style={{width:'auto',minWidth:160,padding:'11px 32px',borderRadius:12,background:'#f1f5f9',color:'#475569',border:'1px solid #e2e8f0',fontWeight:600,fontSize:'0.88rem',cursor:'pointer',fontFamily:'inherit'}}
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

      {rejectModal.show && rejectModal.app && (
        <div className="dashboard-overlay">
          <div className="dashboard-modalCard">
            <div className="dashboard-modalHeader">
              <h3 style={{margin: 0, color: '#0f172a'}}>Reject Request {getAppointmentReference(rejectModal.app)}</h3>
              <button onClick={() => setRejectModal({ show: false, app: null })} className="dashboard-modalClose"><X size={16} /></button>
            </div>
            <div className="dashboard-modalBody">
              <label className="dashboard-fieldLabel">Reason for Rejection</label>
              <textarea
                className="dashboard-modalTextArea"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Please provide a reason for rejecting this request..."
              />
              <button onClick={handleReject} className="dashboard-modalSubmit">
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {doneModal.show && doneModal.app && (
        <div onClick={() => setDoneModal({ show: false, app: null })} style={{position:'fixed',inset:0,background:'rgba(15,23,42,.55)',backdropFilter:'blur(4px)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9999,padding:'16px'}}>
          <div onClick={e => e.stopPropagation()} style={{background:'#fff',borderRadius:20,width:'100%',maxWidth:400,display:'flex',flexDirection:'column',boxShadow:'0 32px 72px rgba(0,0,0,.3)',animation:'fadeScaleIn .18s ease'}}>
            <div style={{background:'linear-gradient(135deg,#14532d,#166534)',borderRadius:'20px 20px 0 0',padding:'18px 20px 16px',position:'relative'}}>
              <button onClick={() => setDoneModal({ show: false, app: null })} style={{position:'absolute',top:14,right:14,background:'rgba(255,255,255,.15)',border:'none',borderRadius:8,width:30,height:30,cursor:'pointer',display:'grid',placeItems:'center',color:'#fff'}}>✕</button>
              <p style={{margin:'0 0 2px',fontSize:'0.7rem',fontWeight:700,color:'rgba(255,255,255,.55)',letterSpacing:'.1em',textTransform:'uppercase'}}>Mark as Done</p>
              <p style={{margin:'0 0 4px',fontWeight:800,fontSize:'1.02rem',color:'#fff',paddingRight:36}}>{doneModal.app.display_name || doneModal.app.username}</p>
              <p style={{margin:0,fontSize:'0.81rem',color:'rgba(255,255,255,.65)'}}>{doneModal.app.purpose}</p>
            </div>
            <div style={{padding:'20px',display:'flex',flexDirection:'column',gap:12}}>
              <div style={{background:'#f0fdf4',border:'1px solid #86efac',borderRadius:10,padding:'10px 14px',fontSize:'0.82rem',color:'#166534',lineHeight:1.5}}>
                ✅ Confirm that the document has been successfully claimed by the student after the face-to-face process.
              </div>
            </div>
            <div style={{padding:'0 20px 18px',display:'flex',flexDirection:'column',gap:8}}>
              <button onClick={handleDone} style={{padding:'13px',borderRadius:12,background:'linear-gradient(135deg,#14532d,#16a34a)',color:'#fff',border:'none',fontWeight:700,fontSize:'0.9rem',cursor:'pointer',textAlign:'center'}}>✓ Yes, Mark as Done</button>
              <button onClick={() => setDoneModal({ show: false, app: null })} style={{padding:'11px',borderRadius:12,background:'#f8fafc',color:'#64748b',border:'1px solid #e2e8f0',fontWeight:600,fontSize:'0.87rem',cursor:'pointer',textAlign:'center'}}>Go Back</button>
            </div>
          </div>
        </div>
      )}

      {noShowModal.show && noShowModal.app && (
        <div onClick={() => setNoShowModal({ show: false, app: null })} style={{position:'fixed',inset:0,background:'rgba(15,23,42,.55)',backdropFilter:'blur(4px)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9999,padding:'16px'}}>
          <div onClick={e => e.stopPropagation()} style={{background:'#fff',borderRadius:20,width:'100%',maxWidth:400,display:'flex',flexDirection:'column',boxShadow:'0 32px 72px rgba(0,0,0,.3)',animation:'fadeScaleIn .18s ease'}}>
            {/* Header */}
            <div style={{background:'linear-gradient(135deg,#2e1065,#4c1d95)',borderRadius:'20px 20px 0 0',padding:'18px 20px 16px',position:'relative'}}>
              <button onClick={() => setNoShowModal({ show: false, app: null })} style={{position:'absolute',top:14,right:14,background:'rgba(255,255,255,.15)',border:'none',borderRadius:8,width:30,height:30,cursor:'pointer',display:'grid',placeItems:'center',color:'#fff'}}>✕</button>
              <p style={{margin:'0 0 2px',fontSize:'0.7rem',fontWeight:700,color:'rgba(255,255,255,.55)',letterSpacing:'.1em',textTransform:'uppercase'}}>Mark as No-Show</p>
              <p style={{margin:'0 0 4px',fontWeight:800,fontSize:'1.02rem',color:'#fff',paddingRight:36}}>{noShowModal.app.display_name || noShowModal.app.username}</p>
              <p style={{margin:0,fontSize:'0.81rem',color:'rgba(255,255,255,.65)'}}>{noShowModal.app.purpose}</p>
            </div>
            {/* Body */}
            <div style={{padding:'20px',display:'flex',flexDirection:'column',gap:12}}>
              <div style={{background:'#faf5ff',border:'1px solid #e9d5ff',borderRadius:10,padding:'10px 14px',fontSize:'0.82rem',color:'#5b21b6',lineHeight:1.5}}>
                The student did not appear for their scheduled appointment. This will move the appointment to No-Show status.
              </div>
              <div>
                <label style={{fontSize:'0.68rem',fontWeight:800,color:'#94a3b8',letterSpacing:'.1em',textTransform:'uppercase',display:'block',marginBottom:6}}>Reason <span style={{fontWeight:400,color:'#cbd5e1',textTransform:'none'}}>(optional)</span></label>
                <textarea
                  rows={3}
                  placeholder="e.g. Student did not appear for scheduled appointment…"
                  value={noShowReason}
                  onChange={e => setNoShowReason(e.target.value)}
                  style={{width:'100%',boxSizing:'border-box',padding:'10px 13px',borderRadius:10,border:'1.5px solid #e2e8f0',fontSize:'0.87rem',color:'#1e293b',fontFamily:'inherit',resize:'vertical',outline:'none'}}
                />
              </div>
            </div>
            {/* Footer */}
            <div style={{padding:'0 20px 18px',display:'flex',flexDirection:'column',gap:8}}>
              <button
                onClick={handleNoShow}
                style={{padding:'13px',borderRadius:12,background:'linear-gradient(135deg,#2e1065,#6d28d9)',color:'#fff',border:'none',fontWeight:700,fontSize:'0.9rem',cursor:'pointer',textAlign:'center'}}
              >Confirm No-Show</button>
              <button
                onClick={() => setNoShowModal({ show: false, app: null })}
                style={{padding:'11px',borderRadius:12,background:'#f8fafc',color:'#64748b',border:'1px solid #e2e8f0',fontWeight:600,fontSize:'0.87rem',cursor:'pointer',textAlign:'center'}}
              >Go Back</button>
            </div>
          </div>
        </div>
      )}

      {/* SIGN OUT CONFIRMATION MODAL */}
      {signOutModal.show && (
        <div style={{position:'fixed',inset:0,zIndex:9999,display:'flex',alignItems:'center',justifyContent:'center',backgroundColor:'rgba(0,0,0,0.5)',backdropFilter:'blur(4px)'}}>
          <div style={{backgroundColor:'#fff',borderRadius:'20px',padding:'36px 32px',width:320,textAlign:'center',boxShadow:'0 24px 64px rgba(0,0,0,0.35)',border:'1px solid rgba(239,68,68,0.2)'}}>
            <div style={{backgroundColor:'#fef2f2',color:'#ef4444',width:56,height:56,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 20px'}}>
              <LogOut size={24} />
            </div>
            <h3 style={{color:'#1e293b',marginBottom:8,fontWeight:700}}>Sign Out</h3>
            <p style={{color:'#64748b',marginBottom:'24px',fontSize:'0.9rem'}}>Are you sure you want to sign out?</p>
            <div style={{display:'flex',gap:'12px'}}>
              <button onClick={() => setSignOutModal({ show: false })} style={{flex:1,backgroundColor:'#f1f5f9',color:'#64748b',padding:'12px',borderRadius:'10px',border:'none',cursor:'pointer',fontWeight:600,fontSize:'0.9rem'}}>Cancel</button>
              <button onClick={() => { setSignOutModal({ show: false }); localStorage.removeItem('digireg_session'); localStorage.removeItem('user'); localStorage.removeItem('token'); navigate('/'); }} style={{flex:1,backgroundColor:'#ef4444',color:'#fff',padding:'12px',borderRadius:'10px',border:'none',cursor:'pointer',fontWeight:700,fontSize:'0.9rem'}}>Sign Out</button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK CONFIRM MODAL */}
      {quickConfirm.show && (
        <div onClick={() => setQuickConfirm(prev => ({...prev, show: false}))} style={{position:'fixed',inset:0,background:'rgba(15,23,42,.55)',backdropFilter:'blur(4px)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9999,padding:'16px'}}>
          <div onClick={e => e.stopPropagation()} style={{background:'#fff',borderRadius:20,width:'100%',maxWidth:400,display:'flex',flexDirection:'column',boxShadow:'0 32px 72px rgba(0,0,0,.3)'}}>
            <div style={{background:`linear-gradient(135deg,${quickConfirm.confirmColor},${quickConfirm.confirmColor}cc)`,borderRadius:'20px 20px 0 0',padding:'18px 20px 16px'}}>
              <p style={{margin:0,fontWeight:800,fontSize:'1rem',color:'#fff'}}>{quickConfirm.title}</p>
            </div>
            <div style={{padding:'20px'}}>
              <p style={{margin:0,fontSize:'0.88rem',color:'#1e293b'}}>{quickConfirm.body}</p>
            </div>
            <div style={{padding:'0 20px 18px',display:'flex',flexDirection:'column',gap:8}}>
              <button onClick={quickConfirm.onConfirm} style={{padding:'13px',borderRadius:12,background:quickConfirm.confirmColor,color:'#fff',border:'none',fontWeight:700,fontSize:'0.9rem',cursor:'pointer'}}>{quickConfirm.confirmText}</button>
              <button onClick={() => setQuickConfirm(prev => ({...prev, show: false}))} style={{padding:'11px',borderRadius:12,background:'#f8fafc',color:'#64748b',border:'1px solid #e2e8f0',fontWeight:600,fontSize:'0.87rem',cursor:'pointer'}}>Go Back</button>
            </div>
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {resetPasswordModal.show && (
        <div className="dashboard-overlay">
          <div className="dashboard-modalCard">
            <div className="dashboard-modalHeader">
              <h3 style={{margin: 0, color: '#0f172a'}}>Change Password</h3>
              <button onClick={() => { setResetPasswordModal({ show: false }); setResetPasswordMsg({ type: '', text: '' }); setShowCurrentPassword(false); setShowNewPassword(false); setShowConfirmPassword(false); }} className="dashboard-modalClose"><X size={16} /></button>
            </div>
            <div className="dashboard-modalBody">
              <label className="dashboard-fieldLabel">Current Password</label>
              <div style={{position: 'relative'}}>
                <input 
                  type={showCurrentPassword ? "text" : "password"}
                  style={{paddingRight: '45px'}}
                  placeholder="Enter your current password"
                  value={resetPasswordForm.currentPassword}
                  onChange={(e) => setResetPasswordForm({...resetPasswordForm, currentPassword: e.target.value})}
                />
                <button 
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    backgroundColor: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '24px',
                    height: '24px',
                    padding: '0',
                    pointerEvents: 'auto'
                  }}
                >
                  {showCurrentPassword ? <EyeOff size={18} color="#64748b" /> : <Eye size={18} color="#64748b" />}
                </button>
              </div>
              
              <label className="dashboard-fieldLabel">New Password</label>
              <div style={{position: 'relative'}}>
                <input 
                  type={showNewPassword ? "text" : "password"}
                  style={{paddingRight: '45px'}}
                  placeholder="Enter your new password"
                  value={resetPasswordForm.newPassword}
                  onChange={(e) => setResetPasswordForm({...resetPasswordForm, newPassword: e.target.value})}
                />
                <button 
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    backgroundColor: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '24px',
                    height: '24px',
                    padding: '0',
                    pointerEvents: 'auto'
                  }}
                >
                  {showNewPassword ? <EyeOff size={18} color="#64748b" /> : <Eye size={18} color="#64748b" />}
                </button>
              </div>
              
              <label className="dashboard-fieldLabel">Confirm Password</label>
              <div style={{position: 'relative'}}>
                <input 
                  type={showConfirmPassword ? "text" : "password"}
                  style={{paddingRight: '45px'}}
                  placeholder="Confirm your new password"
                  value={resetPasswordForm.confirmPassword}
                  onChange={(e) => setResetPasswordForm({...resetPasswordForm, confirmPassword: e.target.value})}
                />
                <button 
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    backgroundColor: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '24px',
                    height: '24px',
                    padding: '0',
                    pointerEvents: 'auto'
                  }}
                >
                  {showConfirmPassword ? <EyeOff size={18} color="#64748b" /> : <Eye size={18} color="#64748b" />}
                </button>
              </div>

              {resetPasswordMsg.text && (
                <div style={{
                  padding: '12px',
                  borderRadius: '8px',
                  fontSize: '0.9rem',
                  backgroundColor: resetPasswordMsg.type === 'error' ? '#fee2e2' : '#dcfce7',
                  color: resetPasswordMsg.type === 'error' ? '#991b1b' : '#166534',
                  border: `1px solid ${resetPasswordMsg.type === 'error' ? '#fca5a5' : '#86efac'}`
                }}>
                  {resetPasswordMsg.text}
                </div>
              )}

              <button onClick={handleResetPassword} className="dashboard-modalSubmit">
                Update Password
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CANCEL CONFIRMATION MODAL */}
      {cancelModal.show && cancelModal.app && (
        <div onClick={() => setCancelModal({ show: false, app: null })} style={{position:'fixed',inset:0,background:'rgba(15,23,42,.55)',backdropFilter:'blur(4px)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9999,padding:'16px'}}>
          <div onClick={e => e.stopPropagation()} style={{background:'#fff',borderRadius:20,width:'100%',maxWidth:400,display:'flex',flexDirection:'column',boxShadow:'0 32px 72px rgba(0,0,0,.3)',animation:'fadeScaleIn .18s ease'}}>
            {/* Header */}
            <div style={{background:'linear-gradient(135deg,#7f1d1d,#b91c1c)',borderRadius:'20px 20px 0 0',padding:'18px 20px 16px',position:'relative'}}>
              <button onClick={() => setCancelModal({ show: false, app: null })} style={{position:'absolute',top:14,right:14,background:'rgba(255,255,255,.15)',border:'none',borderRadius:8,width:30,height:30,cursor:'pointer',display:'grid',placeItems:'center',color:'#fff'}}>✕</button>
              <p style={{margin:'0 0 2px',fontSize:'0.7rem',fontWeight:700,color:'rgba(255,255,255,.55)',letterSpacing:'.1em',textTransform:'uppercase'}}>Cancel Appointment</p>
              <p style={{margin:'0 0 4px',fontWeight:800,fontSize:'1.02rem',color:'#fff',paddingRight:36}}>{cancelModal.app.display_name || cancelModal.app.username}</p>
              <p style={{margin:0,fontSize:'0.81rem',color:'rgba(255,255,255,.65)'}}>{cancelModal.app.purpose}</p>
            </div>
            {/* Body */}
            <div style={{padding:'20px',display:'flex',flexDirection:'column',gap:12}}>
              <div style={{background:'#fef2f2',border:'1px solid #fecaca',borderRadius:10,padding:'10px 14px',fontSize:'0.82rem',color:'#991b1b',lineHeight:1.5}}>
                ⚠ This will permanently cancel the appointment and notify the student.
              </div>
              <div>
                <label style={{fontSize:'0.68rem',fontWeight:800,color:'#94a3b8',letterSpacing:'.1em',textTransform:'uppercase',display:'block',marginBottom:6}}>Reason <span style={{fontWeight:400,color:'#cbd5e1',textTransform:'none'}}>(optional)</span></label>
                <textarea
                  rows={3}
                  placeholder="e.g. Incomplete requirements, duplicate request…"
                  value={cancelReason}
                  onChange={e => setCancelReason(e.target.value)}
                  style={{width:'100%',boxSizing:'border-box',padding:'10px 13px',borderRadius:10,border:'1.5px solid #e2e8f0',fontSize:'0.87rem',color:'#1e293b',fontFamily:'inherit',resize:'vertical',outline:'none'}}
                />
              </div>
            </div>
            {/* Footer */}
            <div style={{padding:'0 20px 18px',display:'flex',flexDirection:'column',gap:8}}>
              <button
                onClick={handleCancel}
                style={{padding:'13px',borderRadius:12,background:'linear-gradient(135deg,#7f1d1d,#b91c1c)',color:'#fff',border:'none',fontWeight:700,fontSize:'0.9rem',cursor:'pointer',textAlign:'center'}}
              >✕ Confirm Cancellation</button>
              <button
                onClick={() => setCancelModal({ show: false, app: null })}
                style={{padding:'11px',borderRadius:12,background:'#f8fafc',color:'#64748b',border:'1px solid #e2e8f0',fontWeight:600,fontSize:'0.87rem',cursor:'pointer',textAlign:'center'}}
              >Go Back</button>
            </div>
          </div>
        </div>
      )}

      {/* ACTIONS PANEL */}
      {actionsPanel.show && actionsPanel.app && (() => {
        const a = actionsPanel.app;
        const close = () => setActionsPanel({ show: false, app: null });
        const statusStyle = getStatusStyles(a.status);
        const isActive = a.status === 'approved' || a.status === 'ready' ||
          (a.student_pickup_date && !['completed','rejected','no_show','cancelled','for_claiming'].includes(a.status));
        const paymentAmountNum = Number(a.payment_amount || 0);
        const hasPaymentRequirement = Number.isFinite(paymentAmountNum) && paymentAmountNum > 0;
        const hasAvailabilityDate = !!a.ready_date;
        const needsAvailabilityFirst = (a.status === 'approved' || a.status === 'ready') && !hasAvailabilityDate;

        const statusOptions = [
          {value:'pending',   label:'⏳ Pending',    color:'#b45309', bg:'#fef9c3', border:'#fcd34d'},
          {value:'processing',label:'⚙ Processing',  color:'#7c3aed', bg:'#faf5ff', border:'#d8b4fe'},
          {value:'ready',     label:'✓ Ready',        color:'#15803d', bg:'#f0fdf4', border:'#86efac'},
        ];

        /* ---- shared button styles ---- */
        const btnPrimary = (color1, color2) => ({
          padding:'13px', borderRadius:12, background:`linear-gradient(135deg,${color1},${color2})`,
          color:'#fff', border:'none', fontWeight:700, fontSize:'0.9rem', cursor:'pointer',
          width:'100%', textAlign:'center',
        });
        const btnSecondary = {
          padding:'11px', borderRadius:12, background:'#f8fafc', color:'#64748b',
          border:'1px solid #e2e8f0', fontWeight:600, fontSize:'0.87rem',
          cursor:'pointer', width:'100%', textAlign:'center',
        };
        const disabledActionStyle = {
          opacity: 0.5,
          cursor: 'not-allowed',
          filter: 'grayscale(.15)',
        };
        const sectionLabel = {
          fontSize:'0.68rem', fontWeight:800, color:'#94a3b8',
          letterSpacing:'.1em', textTransform:'uppercase', marginBottom:8,
        };

        return (
          <div onClick={close} style={{position:'fixed',inset:0,background:'rgba(15,23,42,.55)',backdropFilter:'blur(4px)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:9998,padding:'16px'}}>
            <div onClick={e=>e.stopPropagation()} style={{background:'#fff',borderRadius:20,width:'100%',maxWidth:460,maxHeight:'92vh',display:'flex',flexDirection:'column',boxShadow:'0 32px 72px rgba(0,0,0,.32)',animation:'fadeScaleIn .18s ease'}}>

              {/* ── HEADER ── colored top bar with name + status */}
              <div style={{background:'linear-gradient(135deg,#0f172a,#1e293b)',borderRadius:'20px 20px 0 0',padding:'18px 20px 16px',position:'relative',flexShrink:0}}>
                <button onClick={close} style={{position:'absolute',top:14,right:14,background:'rgba(255,255,255,.12)',border:'none',borderRadius:8,width:30,height:30,cursor:'pointer',fontSize:'1rem',display:'grid',placeItems:'center',color:'#fff'}}>✕</button>
                <p style={{margin:'0 0 4px',fontWeight:800,fontSize:'1.05rem',color:'#fff',paddingRight:40}}>{a.display_name || a.username}</p>
                <p style={{margin:'0 0 10px',fontSize:'0.82rem',color:'#94a3b8'}}>{a.purpose}</p>
                <span style={{...statusStyle,padding:'4px 12px',borderRadius:99,fontSize:'0.71rem',fontWeight:700,border:`1px solid ${statusStyle.borderColor}`,textTransform:'uppercase',letterSpacing:'.06em',display:'inline-block'}}>
                  {a.status.replace(/_/g,' ')}
                </span>
              </div>

              {/* ── STEP INDICATOR ── */}
              {!['rejected','cancelled'].includes(a.status) && (() => {
                const steps = [{label:'Pending'},{label:'Approved'},{label:'Pickup Booked'},{label:'Done'}];
                const statusToStep = {pending:0,approved:1,ready:2,for_claiming:2,incomplete:1,no_show:2,completed:3};
                const cur = statusToStep[a.status] ?? 0;
                const isFailed = a.status === 'incomplete' || a.status === 'no_show';
                return (
                  <div style={{padding:'10px 20px 8px',background:'#f8fafc',borderBottom:'1px solid #f1f5f9',display:'flex',alignItems:'flex-start',flexShrink:0}}>
                    {steps.map((step,i) => {
                      const isFailedStep = isFailed && i === cur;
                      const circleBg = isFailedStep ? '#f59e0b' : cur>i ? '#10b981' : cur===i ? '#1e3a5f' : '#e2e8f0';
                      const circleColor = cur>=i || isFailedStep ? '#fff' : '#94a3b8';
                      const labelColor = isFailedStep ? '#b45309' : cur===i ? '#0f172a' : cur>i ? '#10b981' : '#94a3b8';
                      return (
                        <React.Fragment key={i}>
                          <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:3,flex:1}}>
                            <div style={{width:22,height:22,borderRadius:'50%',background:circleBg,color:circleColor,display:'flex',alignItems:'center',justifyContent:'center',fontSize:'0.62rem',fontWeight:800}}>
                              {isFailedStep ? '!' : cur>i ? '✓' : i+1}
                            </div>
                            <span style={{fontSize:'0.58rem',fontWeight:cur===i?700:400,color:labelColor,whiteSpace:'nowrap',textAlign:'center'}}>{step.label}</span>
                          </div>
                          {i<steps.length-1 && <div style={{flex:1,height:2,background:cur>i?'#10b981':'#e2e8f0',marginTop:10,maxWidth:28,flexShrink:0}}/>}
                        </React.Fragment>
                      );
                    })}
                  </div>
                );
              })()}

              {/* ── BODY (scrollable) ── */}
              <div style={{overflowY:'auto',flex:1,padding:'16px 20px',display:'flex',flexDirection:'column',gap:14}}>

                {/* Request details row */}
                <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
                  {a.status === 'completed' && a.updated_at && (
                    <div style={{background:'#f0fdf4',borderRadius:8,padding:'6px 12px',fontSize:'0.78rem',color:'#15803d',fontWeight:600}}>
                      ✅ Completed on &nbsp;<strong>{new Date(a.updated_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})}</strong>
                    </div>
                  )}
                  {a.status === 'cancelled' && a.updated_at && (
                    <div style={{background:'#fef2f2',border:'1px solid #fecaca',borderRadius:8,padding:'6px 12px',fontSize:'0.78rem',color:'#b91c1c',fontWeight:600}}>
                      ✕ Cancelled on &nbsp;<strong>{new Date(a.updated_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})}</strong>
                    </div>
                  )}
                  {a.status !== 'completed' && !a.claiming_deadline && a.status !== 'for_claiming' && a.status !== 'incomplete' && a.status !== 'no_show' && a.student_pickup_date && (
                    <div style={{background:'#f1f5f9',borderRadius:8,padding:'6px 12px',fontSize:'0.78rem',color:'#475569'}}>
                      📅 Pickup &nbsp;<strong>{new Date(a.student_pickup_date).toLocaleDateString()}</strong>
                    </div>
                  )}
                  {a.status !== 'completed' && !a.claiming_deadline && a.status !== 'for_claiming' && a.status !== 'incomplete' && a.status !== 'no_show' && a.ready_date && (
                    <div style={{background:'#f0fdf4',borderRadius:8,padding:'6px 12px',fontSize:'0.78rem',color:'#15803d'}}>
                      {a.student_pickup_date ? '✅ Ready by' : '📅 Available from'} &nbsp;<strong>{new Date(a.ready_date).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</strong>
                    </div>
                  )}
                  {a.status === 'incomplete' && (() => {
                    const match = a.admin_comment?.match(/Return by:\s*(.+)/);
                    const returnBy = match ? match[1].trim() : null;
                    return returnBy ? (
                      <div style={{background:'#fef3c7',border:'1px solid #fcd34d',borderRadius:8,padding:'6px 12px',fontSize:'0.78rem',color:'#92400e',fontWeight:600}}>
                        🗓 Return by &nbsp;<strong>{returnBy}</strong>
                      </div>
                    ) : null;
                  })()}
                  {a.status === 'for_claiming' && a.claiming_deadline && (
                    <div style={{background:'#fff7ed',border:'1px solid #fed7aa',borderRadius:8,padding:'6px 12px',fontSize:'0.78rem',color:'#b45309',fontWeight:600}}>
                      ⏰ Walk-in deadline: &nbsp;<strong>{new Date(a.claiming_deadline).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</strong>
                    </div>
                  )}
                  {a.course && (
                    <div style={{background:'#eff6ff',borderRadius:8,padding:'6px 12px',fontSize:'0.78rem',color:'#1d4ed8'}}>
                      🎓 &nbsp;<strong>{a.course}</strong>
                    </div>
                  )}
                </div>

                {/* Reason */}
                {a.reason && (
                  <div>
                    <p style={sectionLabel}>Reason</p>
                    <div style={{background:'#f8fafc',border:'1px solid #e2e8f0',borderRadius:10,padding:'10px 14px',fontSize:'0.82rem',color:'#475569',lineHeight:1.5}}>
                      {a.reason}
                    </div>
                  </div>
                )}

                {/* Admin comment */}
                {a.admin_comment && (
                  <div>
                    <p style={sectionLabel}>Registrar's Note</p>
                    <div style={{background:'#f8fafc',border:'1px solid #e2e8f0',borderRadius:10,padding:'10px 14px',fontSize:'0.82rem',color:'#475569',lineHeight:1.5}}>
                      💬 {a.admin_comment}
                    </div>
                  </div>
                )}

                {/* Former student ID + photo */}
                {(a.student_id_number || a.id_photo_path) && (
                  <div>
                    <p style={sectionLabel}>Student Verification</p>
                    <div style={{background:'#eff6ff',border:'1px solid #bfdbfe',borderRadius:10,padding:'10px 14px',display:'flex',flexDirection:'column',gap:8}}>
                      {a.student_id_number && (
                        <p style={{margin:0,fontSize:'0.82rem',color:'#1d4ed8'}}>🪪 Former Student ID: <strong>{a.student_id_number}</strong></p>
                      )}
                      {a.id_photo_path && (
                        <img
                          src={`${STATIC_BASE}${a.id_photo_path}`}
                          alt="Student ID"
                          style={{width:'100%',maxHeight:130,objectFit:'contain',borderRadius:8,border:'1px solid #bfdbfe',cursor:'pointer'}}
                          onClick={() => window.open(`${STATIC_BASE}${a.id_photo_path}`, '_blank')}
                        />
                      )}
                    </div>
                  </div>
                )}

                {/* Document Status */}
                {a.document_items && a.document_items.length > 0 && (
                  <div>
                    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
                      <p style={{...sectionLabel,marginBottom:0}}>Document Status</p>
                      {!a.document_items.every(d => d.doc_status === 'ready') && (
                        <button
                          disabled={Object.keys(docUpdating).length > 0}
                          onClick={async () => {
                            for (const doc of a.document_items.filter(d => d.doc_status !== 'ready')) {
                              await handleUpdateDocStatus(a.id, doc.id, 'ready');
                            }
                          }}
                          style={{
                            padding:'4px 12px',borderRadius:7,background:'linear-gradient(135deg,#14532d,#16a34a)',
                            color:'#fff',border:'none',fontWeight:700,fontSize:'0.72rem',cursor:'pointer',
                            opacity: Object.keys(docUpdating).length > 0 ? 0.6 : 1,
                            whiteSpace:'nowrap',
                          }}
                        >✓ Mark All Ready</button>
                      )}
                    </div>
                    <div style={{display:'flex',flexDirection:'column',gap:8}}>
                      {a.document_items.map(doc => {
                        const st = doc.doc_status || 'pending';
                        const isUpdating = !!docUpdating[doc.id];
                        const cur = statusOptions.find(o => o.value === st) || statusOptions[0];
                        return (
                          <div key={doc.id} style={{border:`1.5px solid ${cur.border}`,borderRadius:12,overflow:'hidden'}}>
                            {/* doc name + price */}
                            <div style={{display:'flex',alignItems:'center',gap:8,padding:'9px 12px',background:cur.bg}}>
                              <span style={{flex:1,minWidth:0,fontSize:'0.83rem',fontWeight:700,color:'#1e293b',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{doc.document_name}</span>
                              <span style={{fontSize:'0.82rem',fontWeight:800,color:cur.color,flexShrink:0}}>₱{parseFloat(doc.price).toFixed(2)}</span>
                            </div>
                            {/* status toggles */}
                            <div style={{display:'flex',borderTop:`1px solid ${cur.border}`,background:'#fff'}}>
                              {statusOptions.map((opt,i) => {
                                const isSelected = st === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    disabled={isUpdating}
                                    onClick={() => !isSelected && handleUpdateDocStatus(a.id, doc.id, opt.value)}
                                    style={{
                                      flex:1, padding:'7px 4px',
                                      borderRight: i < 2 ? `1px solid #f1f5f9` : 'none',
                                      border:'none',
                                      background: isSelected ? cur.bg : 'transparent',
                                      color: isSelected ? cur.color : '#94a3b8',
                                      fontWeight: isSelected ? 700 : 400,
                                      fontSize:'0.72rem',
                                      cursor: isUpdating || isSelected ? 'default' : 'pointer',
                                      opacity: isUpdating ? 0.5 : 1,
                                      transition:'all .12s',
                                      textAlign:'center',
                                    }}
                                  >{opt.label}</button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                      {a.document_items.every(d => d.doc_status === 'ready') && (
                        <div style={{background:'#dcfce7',border:'1px solid #86efac',borderRadius:10,padding:'8px 12px',fontSize:'0.8rem',fontWeight:700,color:'#15803d',textAlign:'center'}}>
                          ✅ All documents are ready for pickup
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Payment section */}
                {hasPaymentRequirement && (
                  <div>
                    <p style={sectionLabel}>Payment</p>
                    {/* Submitted — needs verification */}
                    {a.payment_status === 'submitted' && (
                      <div style={{border:'1.5px solid #86efac',borderRadius:12,overflow:'hidden'}}>
                        <div style={{background:'#f0fdf4',padding:'10px 14px',borderBottom:'1px solid #86efac'}}>
                          <p style={{margin:'0 0 2px',fontWeight:700,color:'#166534',fontSize:'0.85rem'}}>💳 Payment Reference Received</p>
                          <p style={{margin:'2px 0',fontSize:'0.8rem',color:'#15803d'}}>Amount: <strong>₱{paymentAmountNum.toFixed(2)}</strong></p>
                          <p style={{margin:'2px 0',fontSize:'0.8rem',color:'#15803d'}}>Ref: <strong>{a.payment_reference}</strong></p>
                        </div>
                        {a.payment_screenshot && (
                          <div style={{padding:'10px 14px',background:'#fff'}}>
                            <p style={{margin:'0 0 6px',fontSize:'0.75rem',fontWeight:600,color:'#64748b'}}>📷 Screenshot</p>
                            <img
                              src={`${STATIC_BASE}${a.payment_screenshot}`}
                              alt="Payment proof"
                              style={{width:'100%',maxHeight:160,objectFit:'contain',borderRadius:8,border:'1px solid #86efac',cursor:'pointer'}}
                              onClick={() => window.open(`${STATIC_BASE}${a.payment_screenshot}`, '_blank')}
                            />
                          </div>
                        )}
                        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:0,borderTop:'1px solid #86efac'}}>
                          <button
                            onClick={async () => { const ok = await updateStatus(a.id, 'approved', { payment_status: 'verified' }, registrarActor); if (ok) close(); }}
                            style={{padding:'11px',background:'linear-gradient(135deg,#166534,#15803d)',color:'#fff',border:'none',fontWeight:700,fontSize:'0.83rem',cursor:'pointer',borderRadius:'0 0 0 10px',textAlign:'center'}}
                          >✓ Verify</button>
                          <button
                            onClick={async () => { const ok = await updateStatus(a.id, 'cancelled', { payment_status: 'rejected', admin_comment: 'Your appointment has been cancelled: payment reference was rejected by the registrar.' }, registrarActor); if (ok) close(); }}
                            style={{padding:'11px',background:'#fef2f2',color:'#b91c1c',border:'none',borderLeft:'1px solid #fecaca',fontWeight:600,fontSize:'0.83rem',cursor:'pointer',borderRadius:'0 0 10px 0',textAlign:'center'}}
                          >✕ Reject</button>
                        </div>
                      </div>
                    )}
                    {/* Awaiting submission */}
                    {(!a.payment_status || a.payment_status === 'pending' || a.payment_status === 'rejected') && (
                      <div style={{background:'#fef9c3',border:'1.5px solid #fcd34d',borderRadius:12,padding:'10px 14px'}}>
                        <p style={{margin:'0 0 2px',fontWeight:700,color:'#854d0e',fontSize:'0.85rem'}}>⏳ Awaiting Student Payment</p>
                        <p style={{margin:'2px 0 0',fontSize:'0.8rem',color:'#713f12'}}>Required: <strong>₱{paymentAmountNum.toFixed(2)}</strong></p>
                        {a.payment_status === 'rejected' && <p style={{margin:'4px 0 0',fontSize:'0.76rem',color:'#b91c1c'}}>⚠ Previous reference rejected — student must resubmit.</p>}
                        {(() => { const d = getPaymentDeadlineText(a.payment_deadline); return d ? (
                          <p style={{margin:'8px 0 0',fontSize:'0.8rem',fontWeight:700,color:d.color,background:d.bg,borderRadius:8,padding:'5px 10px',display:'inline-block'}}>{d.label}</p>
                        ) : null; })()}
                      </div>
                    )}
                    {/* Verified */}
                    {a.payment_status === 'verified' && (
                      <details style={{background:'#f0fdf4',border:'1.5px solid #86efac',borderRadius:12,overflow:'hidden'}}>
                        <summary style={{cursor:'pointer',fontWeight:700,color:'#166534',fontSize:'0.84rem',display:'flex',alignItems:'center',gap:6,padding:'10px 14px',listStyle:'none'}}>
                          <span style={{flex:1}}>✓ Payment Verified — ₱{paymentAmountNum.toFixed(2)}</span>
                          <span style={{fontSize:'0.73rem',color:'#4ade80',fontWeight:400}}>details ▾</span>
                        </summary>
                        <div style={{borderTop:'1px solid #86efac',padding:'10px 14px',display:'flex',flexDirection:'column',gap:5}}>
                          {a.payment_reference && <p style={{margin:0,fontSize:'0.8rem',color:'#15803d'}}>Ref: <strong>{a.payment_reference}</strong></p>}
                          {a.payment_screenshot && (
                            <img
                              src={`${STATIC_BASE}${a.payment_screenshot}`}
                              alt="Payment proof"
                              style={{width:'100%',maxHeight:180,objectFit:'contain',borderRadius:8,border:'1px solid #86efac',cursor:'pointer'}}
                              onClick={() => window.open(`${STATIC_BASE}${a.payment_screenshot}`, '_blank')}
                            />
                          )}
                          {!a.payment_screenshot && <p style={{margin:0,fontSize:'0.76rem',color:'#86efac',fontStyle:'italic'}}>No screenshot uploaded.</p>}
                        </div>
                      </details>
                    )}
                  </div>
                )}
              </div>

              {/* ── FOOTER: action buttons ── */}
              <div style={{padding:'14px 20px 18px',borderTop:'1px solid #f1f5f9',display:'flex',flexDirection:'column',gap:8,flexShrink:0}}>

                {/* Context label */}
                {!['completed','rejected','cancelled'].includes(a.status) && (
                  <p style={{margin:'0 0 4px',fontSize:'0.68rem',fontWeight:800,color:'#94a3b8',letterSpacing:'.1em',textTransform:'uppercase'}}>
                    {a.status==='pending' ? '↓ Choose an action for this request'
                    : a.status==='incomplete' ? '↓ Update this incomplete request'
                    : a.status==='no_show' ? '↓ Handle missed appointment'
                    : a.status==='for_claiming' ? '↓ Finalize document claiming'
                    : '↓ Process this appointment'}
                  </p>
                )}

                {/* PENDING */}
                {a.status === 'pending' && !a.student_pickup_date && (
                  <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
                    <button onClick={()=>{close();openApproveModal(a);}} style={btnPrimary('#166534','#15803d')}>✓ Approve</button>
                    <button onClick={()=>{close();openRejectModal(a);}} style={btnPrimary('#991b1b','#b91c1c')}>✕ Reject</button>
                  </div>
                )}

                {/* ACTIVE (approved/ready with pickup date, payment cleared) */}
                {isActive && a.status !== 'incomplete' && (!hasPaymentRequirement || a.payment_status === 'verified') && (
                  <>
                    {/* Let registrar set/change availability date while student hasn't booked yet */}
                    {a.status === 'approved' && !a.student_pickup_date && (
                      <button onClick={()=>{close();openEditModal(a);}} style={btnPrimary('#1d4ed8','#2563eb')}>📅 Set Availability Date</button>
                    )}
                    {needsAvailabilityFirst && (
                      <div style={{background:'#fffbeb',border:'1px solid #fcd34d',borderRadius:10,padding:'8px 10px',fontSize:'0.78rem',color:'#92400e',fontWeight:600}}>
                        Set availability date first before using Done / No-Show / Incomplete actions.
                      </div>
                    )}
                    <button
                      onClick={()=>{ if (needsAvailabilityFirst) return; close();openDoneModal(a);} }
                      disabled={needsAvailabilityFirst}
                      style={{...btnPrimary('#166534','#15803d'), ...(needsAvailabilityFirst ? disabledActionStyle : {})}}
                    >✓ Mark as Done</button>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
                      <button
                        onClick={()=>{ if (needsAvailabilityFirst) return; close();openNoShowModal(a);} }
                        disabled={needsAvailabilityFirst}
                        style={{...btnPrimary('#4c1d95','#6d28d9'), ...(needsAvailabilityFirst ? disabledActionStyle : {})}}
                      >No-Show</button>
                      <button
                        onClick={()=>{ if (needsAvailabilityFirst) return; close();openIncompleteModal(a);} }
                        disabled={needsAvailabilityFirst}
                        style={{...btnPrimary('#b45309','#d97706'), ...(needsAvailabilityFirst ? disabledActionStyle : {})}}
                      >⚠ Incomplete</button>
                    </div>
                  </>
                )}

                {/* NO-SHOW */}
                {a.status === 'no_show' && (
                  <button
                    onClick={() => setQuickConfirm({
                      show: true,
                      title: 'Mark for Claiming (Walk-in)',
                      body: `Confirm that ${a.display_name || a.username}'s documents are ready at the Registrar's Office for walk-in claiming?`,
                      confirmText: '📦 Mark for Claiming',
                      confirmColor: '#92400e',
                      onConfirm: async () => {
                        const ok = await updateStatus(a.id, 'for_claiming', { admin_comment: "Your documents are ready and being held at the Registrar's Office. Please claim them during office hours." }, registrarActor);
                        setQuickConfirm(prev => ({...prev, show: false}));
                        if (ok) close();
                      }
                    })}
                    style={btnPrimary('#92400e','#d97706')}
                  >📦 Mark for Claiming (Walk-in)</button>
                )}

                {/* FOR CLAIMING */}
                {a.status === 'for_claiming' && (
                  <button
                    onClick={() => setQuickConfirm({
                      show: true,
                      title: 'Mark as Claimed',
                      body: `Confirm that ${a.display_name || a.username} has successfully claimed their document?`,
                      confirmText: '✓ Mark as Claimed',
                      confirmColor: '#166534',
                      onConfirm: async () => {
                        const ok = await updateStatus(a.id, 'completed', { admin_comment: 'Document successfully claimed at the Registrar\'s Office.' }, registrarActor);
                        setQuickConfirm(prev => ({...prev, show: false}));
                        if (ok) close();
                      }
                    })}
                    style={btnPrimary('#166534','#15803d')}
                  >✓ Mark as Claimed</button>
                )}

                {/* INCOMPLETE */}
                {a.status === 'incomplete' && (
                  <>
                    <button onClick={()=>{close();openDoneModal(a);}} style={btnPrimary('#166534','#15803d')}>✓ Mark as Complete</button>
                    <button onClick={()=>{close();openIncompleteModal(a);}} style={btnPrimary('#b45309','#d97706')}>⚠ Update Requirements</button>
                    <button onClick={()=>{close();openNoShowModal(a);}} style={btnPrimary('#4c1d95','#6d28d9')}>No-Show</button>
                  </>
                )}

                <button onClick={close} style={btnSecondary}>Close</button>
              </div>

            </div>
          </div>
        );
      })()}

      {/* INCOMPLETE REQUIREMENTS MODAL */}
      {incompleteModal.show && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.5)',backdropFilter:'blur(3px)',display:'grid',placeItems:'center',zIndex:9999}}>
          <div style={{background:'#fff',borderRadius:16,width:500,maxHeight:'90vh',overflowY:'auto',boxShadow:'0 20px 60px rgba(0,0,0,.25)'}}>
            <div style={{background:'linear-gradient(135deg,#b45309,#d97706)',padding:'16px 20px',borderRadius:'16px 16px 0 0',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
              <h3 style={{margin:0,color:'#fff',fontSize:'1rem'}}>⚠️ Incomplete Requirements</h3>
              <button onClick={closeIncompleteModal} style={{background:'rgba(255,255,255,.2)',border:'none',borderRadius:8,color:'#fff',width:28,height:28,cursor:'pointer',fontSize:'1rem',display:'grid',placeItems:'center'}}>✕</button>
            </div>
            <div style={{padding:'20px'}}>
              <div style={{background:'#fef3c7',border:'1px solid #fcd34d',borderRadius:8,padding:'10px 14px',marginBottom:18,fontSize:'0.85rem',color:'#92400e'}}>
                <strong>Student:</strong> {incompleteModal.app?.display_name || incompleteModal.app?.username}<br/>
                <strong>Document:</strong> {incompleteModal.app?.purpose}
              </div>
              <p style={{fontWeight:600,marginBottom:8,color:'#1e293b',fontSize:'0.82rem'}}>Select missing / incomplete requirements:</p>
              <div style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:14}}>
                {MISSING_OPTIONS.map(opt => (
                  <label key={opt} style={{display:'flex',alignItems:'center',gap:5,padding:'4px 10px',borderRadius:99,border:`1px solid ${missingItems.includes(opt)?'#fcd34d':'#e2e8f0'}`,background:missingItems.includes(opt)?'#fef3c7':'#f8fafc',cursor:'pointer',fontSize:'0.76rem',fontWeight:missingItems.includes(opt)?700:400,whiteSpace:'nowrap',userSelect:'none'}}>
                    <input type="checkbox" checked={missingItems.includes(opt)} onChange={() => toggleMissingItem(opt)} style={{accentColor:'#b45309',width:11,height:11}} />
                    {opt}
                  </label>
                ))}
              </div>
              <div style={{display:'flex',gap:10,marginBottom:10}}>
                <div style={{flex:1}}>
                  <label style={{display:'block',marginBottom:4,fontSize:'0.76rem',fontWeight:600,color:'#475569'}}>Other (specify):</label>
                  <input type="text" placeholder="e.g. Signed parent consent..." value={customMissing} onChange={e=>setCustomMissing(e.target.value)} style={{width:'100%',boxSizing:'border-box',padding:'6px 10px',border:'1px solid #e2e8f0',borderRadius:8,fontSize:'0.8rem'}} />
                </div>
                <div style={{flex:1}}>
                  <label style={{display:'block',marginBottom:4,fontSize:'0.76rem',fontWeight:600,color:'#475569'}}>Return-by date:</label>
                  <input type="date" value={returnByDate} onChange={e=>setReturnByDate(e.target.value)} min={new Date().toISOString().split('T')[0]} style={{width:'100%',boxSizing:'border-box',padding:'6px 10px',border:'1px solid #e2e8f0',borderRadius:8,fontSize:'0.8rem'}} />
                </div>
              </div>
              <p style={{fontSize:'0.72rem',color:'#94a3b8',marginBottom:14,marginTop:0}}>Appointment stays open — no rebooking needed.</p>
              <div style={{display:'flex',gap:8}}>
                <button onClick={closeIncompleteModal} style={{flex:1,padding:'8px',background:'#f1f5f9',color:'#64748b',border:'1px solid #e2e8f0',borderRadius:8,fontWeight:600,cursor:'pointer',fontSize:'0.8rem'}}>Cancel</button>
                <button
                  onClick={handleMarkIncomplete}
                  disabled={missingItems.length === 0 && !customMissing.trim()}
                  style={{flex:2,padding:'8px',background:'linear-gradient(135deg,#b45309,#d97706)',color:'#fff',border:'none',borderRadius:8,fontWeight:700,cursor:missingItems.length===0&&!customMissing.trim()?'not-allowed':'pointer',opacity:missingItems.length===0&&!customMissing.trim()?0.6:1,fontSize:'0.8rem'}}
                >⚠ Mark as Incomplete &amp; Notify Student</button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

const lbl = { fontSize:'0.72rem', fontWeight:700, color:'#64748b', textTransform:'uppercase', letterSpacing:'.06em', display:'block', marginBottom:6 };

const getStatusStyles = (status) => {
  switch(status) {
    case 'pending': return { backgroundColor: '#fff7ed', color: '#c2410c', borderColor: '#ffedd5' };
    case 'approved':
    case 'ready': return { backgroundColor: '#f0fdf4', color: '#15803d', borderColor: '#dcfce7' };
    case 'payment_submitted': return { backgroundColor: '#f0f9ff', color: '#0369a1', borderColor: '#bae6fd' };
    case 'payment_verified': return { backgroundColor: '#f0fdf4', color: '#15803d', borderColor: '#dcfce7' };
    case 'rejected': return { backgroundColor: '#fef2f2', color: '#b91c1c', borderColor: '#fee2e2' };
    case 'no_show': return { backgroundColor: '#faf5ff', color: '#7c3aed', borderColor: '#ede9fe' };
    case 'for_claiming': return { backgroundColor: '#fff7ed', color: '#b45309', borderColor: '#fed7aa' };
    case 'cancelled': return { backgroundColor: '#fef3c7', color: '#92400e', borderColor: '#fcd34d' };
    case 'incomplete': return { backgroundColor: '#fef3c7', color: '#b45309', borderColor: '#fcd34d' };
    case 'completed': return { backgroundColor: '#f8fafc', color: '#64748b', borderColor: '#e2e8f0' };
    default: return {};
  }
};

export default RegistrarPanel;
