import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import ReactDOM from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { useDarkMode } from '../components';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend 
} from 'recharts';
import { 
  Menu, X, LayoutDashboard, Users, FileText, Settings, 
  ShieldAlert, UserPlus, Search, LogOut, CheckCircle, Trash2, Clock,
  Eye, EyeOff, UserCircle, Phone, Calendar, User, MapPin, Edit3, Save, ShieldCheck, MoreVertical
} from 'lucide-react';
import { Bell } from 'lucide-react';
import { API_BASE } from '../config/api';
import './AdminPanel.css';

const AdminPanel = () => {
  const { isDark } = useDarkMode();
  const navigate = useNavigate();
  const location = useLocation();
  const _stored = (() => { try { return JSON.parse(localStorage.getItem('digireg_session') || 'null'); } catch { return null; } })();
  const currentUser = (location.state?.id ? location.state : null) || _stored || {};
  useEffect(() => { if (!currentUser?.id) navigate('/'); }, []);
  const [activeTab, setActiveTab] = useState('Dashboard');
  const [searchTerm, setSearchTerm] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 900);
  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth <= 900;
      setIsMobile(mobile);
      if (!mobile) setSidebarOpen(true);
      else setSidebarOpen(false);
    };
    window.addEventListener('resize', onResize);
    if (window.innerWidth <= 900) setSidebarOpen(false);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // States
  const [modal, setModal] = useState({ show: false, message: '', type: 'success' });
  const [pendingUsers, setPendingUsers] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLogsTotal, setAuditLogsTotal] = useState(0);
  const [logsRoleFilter, setLogsRoleFilter] = useState('all'); // 'all' | 'admin' | 'registrar'
  const [students, setStudents] = useState([]);
  const [studentDetail, setStudentDetail] = useState({ show: false, data: null });
  const [userFilter, setUserFilter] = useState('all');
  const [apptView, setApptView] = useState('active'); // 'active' | 'archive'
  const [apptFilter, setApptFilter] = useState('all');
  const [openActionMenuId, setOpenActionMenuId] = useState(null);

  const normalizeStatus = useCallback((status) => String(status || 'pending').toLowerCase().replace(/\s+/g, '_'), []);

  useEffect(() => {
    const onDocClick = (e) => {
      const inMenu = e.target.closest('.admin-apptMenuWrap');
      if (!inMenu) setOpenActionMenuId(null);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const adminAuthHeaders = useMemo(() => ({
    'X-User-Role': currentUser?.role || '',
    'X-User-Id': String(currentUser?.id || ''),
  }), [currentUser?.role, currentUser?.id]);

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const matchesSearch = (...values) => {
    if (!normalizedSearch) return true;
    return values.some((value) => String(value ?? '').toLowerCase().includes(normalizedSearch));
  };

  const toDateInputValue = (raw) => {
    if (!raw) return '';
    const text = String(raw).trim();
    if (!text) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;

    const parsed = new Date(text);
    if (Number.isNaN(parsed.getTime())) return '';

    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const isFutureBirthday = (raw) => {
    const ymd = toDateInputValue(raw);
    if (!ymd) return false;
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return ymd > `${y}-${m}-${d}`;
  };

  const formatBirthdayDisplay = (raw) => {
    const ymd = toDateInputValue(raw);
    if (!ymd) return '—';
    const [y, m, d] = ymd.split('-').map(Number);
    const localDate = new Date(y, m - 1, d);
    return localDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  const formatAuditLogTime = (raw) => {
    if (!raw) return '—';
    const source = String(raw).trim();
    if (!source) return '—';

    // Audit log timestamps are stored as wall-clock times. Parse without timezone
    // suffix so they render consistently with the actual logged local time.
    const normalized = source.replace(' ', 'T').replace(/([+-]\d{2}:?\d{2}|Z)$/i, '');
    const localDate = new Date(normalized);
    if (!Number.isNaN(localDate.getTime())) {
      return localDate.toLocaleString();
    }

    const fallback = new Date(source);
    return Number.isNaN(fallback.getTime()) ? source : fallback.toLocaleString();
  };

  const formatAuditLogTarget = (raw) => {
    const source = String(raw || '').trim();
    if (!source) return '—';
    return source.replace(/Appointment\s*#\s*(\d+)/gi, (_, idText) => {
      const numericId = Number(idText);
      if (!Number.isFinite(numericId) || numericId <= 0) return `Appointment #${idText}`;
      return `Appointment UP-${String(numericId).padStart(4, '0')}`;
    });
  };

  const [selectedUser, setSelectedUser] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [editingUserData, setEditingUserData] = useState({});
  const [editingUserNameErrors, setEditingUserNameErrors] = useState({});
  const [isSavingUser, setIsSavingUser] = useState(false);
  const [newAccount, setNewAccount] = useState({
    first_name: '', middle_name: '', last_name: '', extension_name: '', email: '', password: '', role: 'registrar', employee_number: ''
  });
  const [newAccountNameErrors, setNewAccountNameErrors] = useState({});
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);

  // Auto-fetch next ID when tab opens or role changes
  useEffect(() => {
    if (activeTab !== 'Account Management') return;
    if (!['admin', 'registrar', 'student'].includes(newAccount.role)) return;
    fetch(`${API_BASE}/auth/next-id/${newAccount.role}`, { headers: adminAuthHeaders })
      .then(r => r.json())
      .then(data => { if (data.success) setNewAccount(prev => ({ ...prev, employee_number: data.nextId })); })
      .catch(() => {});
  }, [activeTab, newAccount.role, adminAuthHeaders]);

  // Admin Profile states
  const [adminProfile, setAdminProfile] = useState({});
  const [profileFormData, setProfileFormData] = useState({
    contact_number: '',
    gender: '',
    birthday: '',
    address: ''
  });
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const ADDRESS_ALLOWED_REGEX = /^[A-Za-z0-9\s.,#\-\/()']+$/;
  const NAME_ALLOWED_REGEX = /^[a-zA-Z\s.\-]+$/;
  const NAME_MIN_LENGTH = 3;
  const NAME_MAX_LENGTH = 50;
  const EXT_MIN_LENGTH = 3;
  const EXT_MAX_LENGTH = 5;

  const validateEditUserNameFields = (data) => {
    const nextErrors = {};
    const firstName = String(data?.first_name || '').trim();
    const middleName = String(data?.middle_name || '').trim();
    const lastName = String(data?.last_name || '').trim();
    const extensionName = String(data?.extension_name || '').trim();

    const validateNameField = (value, label, required) => {
      if (!value) {
        return required ? `${label} is required` : '';
      }
      if (value.length < NAME_MIN_LENGTH || value.length > NAME_MAX_LENGTH) {
        return `${label} must be ${NAME_MIN_LENGTH}-${NAME_MAX_LENGTH} characters`;
      }
      if (!NAME_ALLOWED_REGEX.test(value)) {
        return `${label} can only contain letters, spaces, periods (.), and hyphens (-)`;
      }
      return '';
    };

    const validateExtField = (value) => {
      if (!value) return '';
      if (value.length < EXT_MIN_LENGTH || value.length > EXT_MAX_LENGTH) {
        return `Extension name must be ${EXT_MIN_LENGTH}-${EXT_MAX_LENGTH} characters`;
      }
      if (!NAME_ALLOWED_REGEX.test(value)) {
        return 'Extension name can only contain letters, spaces, periods (.), and hyphens (-)';
      }
      return '';
    };

    const firstNameErr = validateNameField(firstName, 'First name', true);
    const middleNameErr = validateNameField(middleName, 'Middle name', false);
    const lastNameErr = validateNameField(lastName, 'Last name', true);
    const extensionErr = validateExtField(extensionName);

    if (firstNameErr) nextErrors.first_name = firstNameErr;
    if (middleNameErr) nextErrors.middle_name = middleNameErr;
    if (lastNameErr) nextErrors.last_name = lastNameErr;
    if (extensionErr) nextErrors.extension_name = extensionErr;

    return nextErrors;
  };

  const updateEditUserNameField = (field, value, maxLength) => {
    const sliced = String(value || '').slice(0, maxLength);
    setEditingUserData(prev => ({ ...prev, [field]: sliced }));
    setEditingUserNameErrors(prev => ({ ...prev, [field]: '' }));
  };

  const validateCreateAccountNameFields = (data) => {
    const errors = {};
    const firstName = String(data?.first_name || '').trim();
    const middleName = String(data?.middle_name || '').trim();
    const lastName = String(data?.last_name || '').trim();
    const extensionName = String(data?.extension_name || '').trim();

    const validateName = (value, label, required) => {
      if (!value) return required ? `${label} is required` : '';
      if (value.length < NAME_MIN_LENGTH || value.length > NAME_MAX_LENGTH) {
        return `${label} must be ${NAME_MIN_LENGTH}-${NAME_MAX_LENGTH} characters`;
      }
      if (!NAME_ALLOWED_REGEX.test(value)) {
        return `${label} can only contain letters, spaces, periods (.), and hyphens (-)`;
      }
      return '';
    };

    const validateExt = (value) => {
      if (!value) return '';
      if (value.length < EXT_MIN_LENGTH || value.length > EXT_MAX_LENGTH) {
        return `Extension name must be ${EXT_MIN_LENGTH}-${EXT_MAX_LENGTH} characters`;
      }
      if (!NAME_ALLOWED_REGEX.test(value)) {
        return 'Extension name can only contain letters, spaces, periods (.), and hyphens (-)';
      }
      return '';
    };

    const firstErr = validateName(firstName, 'First name', true);
    const middleErr = validateName(middleName, 'Middle name', false);
    const lastErr = validateName(lastName, 'Last name', true);
    const extErr = validateExt(extensionName);

    if (firstErr) errors.first_name = firstErr;
    if (middleErr) errors.middle_name = middleErr;
    if (lastErr) errors.last_name = lastErr;
    if (extErr) errors.extension_name = extErr;
    return errors;
  };

  const updateCreateAccountNameField = (field, value, maxLength) => {
    const sliced = String(value || '').slice(0, maxLength);
    setNewAccount(prev => ({ ...prev, [field]: sliced }));
    setNewAccountNameErrors(prev => ({ ...prev, [field]: '' }));
  };
  const [profileMessage, setProfileMessage] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showPw, setShowPw] = useState({ current: false, newPw: false, confirm: false, tempPw: false, forceReset: false });
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [pwToast, setPwToast] = useState(null); // { message, type: 'error'|'success' }
  const [apptActionToast, setApptActionToast] = useState(null); // { message, type: 'error'|'success' }
  const showPwToast = (message, type = 'error') => {
    setPwToast({ message, type });
    setTimeout(() => setPwToast(null), 3500);
  };
  const showApptActionToast = (message, type = 'success') => {
    setApptActionToast({ message, type });
    setTimeout(() => setApptActionToast(null), 3200);
  };
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  const [confirmModal, setConfirmModal] = useState({ show: false, message: '', onConfirm: null, onCancel: null, isDanger: false });
  const [signOutModal, setSignOutModal] = useState({ show: false });
  const noteResolverRef = useRef(null);
  const [noteModal, setNoteModal] = useState({
    show: false,
    title: '',
    value: '',
    helper: 'Leave blank to use the default template note.'
  });

  const openNoteModal = useCallback((title, initialValue = '') => {
    return new Promise((resolve) => {
      noteResolverRef.current = resolve;
      setNoteModal({
        show: true,
        title,
        value: initialValue,
        helper: 'Leave blank to use the default template note.'
      });
    });
  }, []);

  const closeNoteModal = useCallback((valueOrNull) => {
    setNoteModal(prev => ({ ...prev, show: false }));
    if (noteResolverRef.current) {
      noteResolverRef.current(valueOrNull);
      noteResolverRef.current = null;
    }
  }, []);

  // --- Payment Settings ---
  const [paySettings, setPaySettings] = useState({
    gcash_number: '', gcash_name: '', bdo_number: '', bdo_name: ''
  });
  const [isSavingPaySettings, setIsSavingPaySettings] = useState(false);
  const [paySettingsMsg, setPaySettingsMsg] = useState(null); // { text, type }

  // --- Registrar Contact Settings ---
  const [regContact, setRegContact] = useState({ registrar_email: '', registrar_phone: '', registrar_mobile: '' });
  const [isSavingRegContact, setIsSavingRegContact] = useState(false);
  const [regContactMsg, setRegContactMsg] = useState(null);

  const handleSaveRegContact = async () => {
    setIsSavingRegContact(true);
    setRegContactMsg(null);
    try {
      const res = await fetch(`${API_BASE}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...adminAuthHeaders },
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
        headers: { 'Content-Type': 'application/json', ...adminAuthHeaders },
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

  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);

  const unread = notifications.filter(n => !n.read).length;

  useEffect(() => {
    try {
      const raw = localStorage.getItem('notifications');
      if (raw) setNotifications(JSON.parse(raw));
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('notifications', JSON.stringify(notifications));
      window.dispatchEvent(new CustomEvent('notifications-updated', { detail: notifications }));
    } catch {}
  }, [notifications]);

  const toggleNotif = () => {
    const opening = !notifOpen;
    setNotifOpen(opening);
    if (opening) setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const handleClearNotifications = () => {
    setNotifications([]);
    try { localStorage.removeItem('notifications'); } catch {}
    window.dispatchEvent(new CustomEvent('notifications-updated', { detail: [] }));
  };

  useEffect(() => {
    const onUpdate = (e) => { if (e && e.detail) setNotifications(e.detail); };
    window.addEventListener('notifications-updated', onUpdate);
    return () => window.removeEventListener('notifications-updated', onUpdate);
  }, []);
  
  // Statistics state
  const [userStats, setUserStats] = useState({ byRole: {}, totalActive: 0, totalUsers: 0 });
  const [appointmentStats, setAppointmentStats] = useState({ total: 0, byStatus: {} });


  // Appointment management states

  const [approveModal, setApproveModal] = useState({ show: false, appointment: null });
  const [selectedDate, setSelectedDate] = useState('');

  // Incomplete requirements modal state
  const MISSING_OPTIONS = [
    'Valid ID',
    'Payment Receipt',
    'Authorization Letter',
    'Request Form',
    'Certificate of Enrollment',
    'Clearance',
    'Passport / Birth Certificate',
  ];
  const [incompleteModal, setIncompleteModal] = useState({ show: false, appointment: null });
  const [missingItems, setMissingItems] = useState([]);
  const [customMissing, setCustomMissing] = useState('');
  const [returnByDate, setReturnByDate] = useState('');

  const showAlert = (message, type = 'success') => setModal({ show: true, message, type });

  const isAdminProfileComplete = () => {
    const profile = (adminProfile && Object.keys(adminProfile).length > 0) ? adminProfile : currentUser;
    return !!(
      String(profile?.contact_number || '').trim() &&
      String(profile?.gender || '').trim() &&
      profile?.birthday &&
      String(profile?.address || '').trim()
    );
  };

  const ensureAdminProfileCompleteForProcessing = () => {
    if (isAdminProfileComplete()) return true;
    showAlert('Please complete your profile first (contact number, gender, birthday, address) before processing requests.', 'error');
    setActiveTab('My Profile');
    return false;
  };

  // Helper function to check if user is suspended (handles MySQL 0/1 and boolean false/true)
  const isUserSuspended = (user) => {
    return user.is_active === 0 || user.is_active === false || user.is_active === '0';
  };

  // Fetch statistics
  const fetchStats = useCallback(async () => {
    try {
      const baseUrl = API_BASE;
      
      // Fetch user stats
      const userStatsRes = await fetch(`${baseUrl}/auth/stats`, { headers: adminAuthHeaders });
      if (userStatsRes.ok) {
        const userData = await userStatsRes.json();
        setUserStats(userData);
      }
      
      // Fetch appointment stats
      const apptStatsRes = await fetch(`${baseUrl}/appointments/stats/overview`);
      if (apptStatsRes.ok) {
        const apptData = await apptStatsRes.json();
        setAppointmentStats(apptData);
      }
    } catch (err) {
      console.error("Stats fetch error:", err);
    }
  }, [adminAuthHeaders]);



  const fetchData = useCallback(async () => {
    try {
      const baseUrl = API_BASE;
      
      // Helper function to fetch and handle responses
      const fetchData = async (url) => {
        try {
          const response = await fetch(url, { headers: adminAuthHeaders });
          if (!response.ok) {
            console.error(`HTTP error for ${url}:`, response.status, response.statusText);
            return [];
          }
          const data = await response.json();
          return Array.isArray(data) ? data : [];
        } catch (err) {
          console.error(`Fetch error for ${url}:`, err);
          return [];
        }
      };

      const fetchAuditLogs = async () => {
        try {
          const response = await fetch(`${baseUrl}/auth/logs?limit=500&offset=0`, { headers: adminAuthHeaders });
          if (!response.ok) {
            console.error('HTTP error for audit logs:', response.status, response.statusText);
            return { logs: [], total: 0 };
          }
          const data = await response.json();
          const logs = Array.isArray(data) ? data : Array.isArray(data?.logs) ? data.logs : [];
          const total = Array.isArray(data) ? logs.length : Number(data?.total || logs.length);
          return { logs, total };
        } catch (err) {
          console.error('Fetch error for audit logs:', err);
          return { logs: [], total: 0 };
        }
      };

      // Fetch all data in parallel with error handling
      const [pend, users, appts, logsPayload, studs] = await Promise.all([
        fetchData(`${baseUrl}/auth/pending`),
        fetchData(`${baseUrl}/auth/users`),
        fetchData(`${baseUrl}/appointments`),
        fetchAuditLogs(),
        fetchData(`${baseUrl}/auth/students`)

      ]);

      setPendingUsers(pend);
      setAllUsers(users);
      setAppointments(appts);
      setAuditLogs(logsPayload.logs);
      setAuditLogsTotal(logsPayload.total);
      setStudents(studs);

      
      console.log("Data fetched successfully:", { 
        pending: pend.length, 
        users: users.length, 
        appointments: appts.length, 
        logs: logsPayload.logs.length,
        logsTotal: logsPayload.total,
        students: studs.length
      });
      
      // Debug: Log actual user data if available
      if (users.length > 0) {
        console.log("Sample user:", users[0]);
      } else {
        console.warn("No users fetched from API!");
      }
    } catch (err) {
      console.error("Fetch failed:", err);
    }
  }, [adminAuthHeaders]);

  useEffect(() => {
    const t = setTimeout(() => { fetchData(); }, 0);
    return () => clearTimeout(t);
  }, [fetchData, activeTab]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Fetch admin profile when My Profile tab is active
  const fetchAdminProfile = useCallback(async () => {
    if (!currentUser?.id) return;
    try {
      const response = await axios.get(`${API_BASE}/auth/profile/${currentUser.id}`);
      const user = response.data.user || response.data;
      setAdminProfile(user);
      setProfileFormData({
        contact_number: user.contact_number || '',
        gender: user.gender || '',
        birthday: toDateInputValue(user.birthday),
        address: user.address || ''
      });
    } catch (error) {
      console.error('Error fetching profile:', error);
      setProfileMessage('Error loading profile');
    }
  }, [currentUser?.id]);

  useEffect(() => {
    if (activeTab === 'My Profile' && currentUser?.id) {
      fetchAdminProfile();
    }
  }, [activeTab, currentUser?.id]);

  const handleApproveUser = async (id) => {
    try {
      await axios.put(`${API_BASE}/auth/approve/${id}`, {}, { headers: adminAuthHeaders });
      showAlert("Account Authorized!");
      fetchData();
    } catch { showAlert("Approval failed", "error"); }
  };

  const handleDeclineUser = async (id) => {
    try {
      await axios.delete(`${API_BASE}/auth/decline/${id}`, { headers: adminAuthHeaders });
      showAlert("Account Declined", "error");
      fetchData();
    } catch { showAlert("Decline failed", "error"); }
  };

  const openStudentDetail = async (id) => {

    try {
      const res = await fetch(`${API_BASE}/auth/profile/${id}`);
      const data = await res.json();
      if (data && data.success !== false) setStudentDetail({ show: true, data });
    } catch {
      return;
    }
  };
  const closeStudentDetail = () => setStudentDetail({ show: false, data: null });

  const openUserDetail = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/auth/profile/${id}`);
      const data = await res.json();
      if (data && data.success !== false) setSelectedUser(data.user);
    } catch {
      return;
    }
  };

  const closeUserDetail = () => setSelectedUser(null);

  const openEditUser = (user) => {
    setEditingUser(user.id);
    setEditingUserNameErrors({});
    setShowPw(p => ({...p, forceReset: false}));
    setEditingUserData({
      first_name: user.first_name || '',
      middle_name: user.middle_name || '',
      last_name: user.last_name || '',
      extension_name: user.extension_name || '',
      email: user.email || '',
      id_number: user.id_number || '',
      contact_number: user.contact_number || '',
      gender: user.gender || '',
      birthday: toDateInputValue(user.birthday),
      address: user.address || '',
      new_password: ''
    });
  };

  const closeEditUser = () => {
    setEditingUser(null);
    setEditingUserData({});
    setEditingUserNameErrors({});
    setShowPw(p => ({...p, forceReset: false}));
  };

  const handleSaveUserEdit = async (userId) => {
    const validationErrors = validateEditUserNameFields(editingUserData);
    if (Object.keys(validationErrors).length > 0) {
      setEditingUserNameErrors(validationErrors);
      const firstMessage = validationErrors.first_name || validationErrors.middle_name || validationErrors.last_name || validationErrors.extension_name;
      showAlert(firstMessage || 'Please fix invalid name fields.', 'error');
      return;
    }

    setIsSavingUser(true);
    try {
      const payload = { ...editingUserData };
      payload.first_name = String(payload.first_name || '').trim();
      payload.middle_name = String(payload.middle_name || '').trim();
      payload.last_name = String(payload.last_name || '').trim();
      payload.extension_name = String(payload.extension_name || '').trim();
      payload.birthday = toDateInputValue(payload.birthday) || null;
      if (payload.birthday && isFutureBirthday(payload.birthday)) {
        showAlert('Birthday cannot be in the future.', 'error');
        return;
      }
      if (payload.new_password && payload.new_password.trim()) {
        payload.password = payload.new_password.trim();
      }
      delete payload.new_password;
      const response = await axios.put(
        `${API_BASE}/auth/profile/${userId}`,
        payload,
        { headers: adminAuthHeaders }
      );
      showAlert('User information updated successfully!');
      
      // Update the selectedUser with new data
      const { password: _ignoredPassword, ...safeResponseData } = response.data || {};
      setSelectedUser({ ...selectedUser, ...safeResponseData });
      setEditingUserData(prev => ({ ...prev, new_password: '' }));
      setShowPw(p => ({...p, forceReset: false}));
      closeEditUser();
      
      // Refresh user data
      fetchData();
    } catch (error) {
      console.error('Error saving user:', error);
      showAlert(error.response?.data?.message || 'Error updating user information', 'error');
    } finally {
      setIsSavingUser(false);
    }
  };

  const handleSuspendUser = async (id, currentStatus, userRole) => {
    // Prevent suspending admin accounts
    if (userRole === 'admin') {
      showAlert("Cannot suspend admin accounts!", "error");
      return;
    }
    // Check if currently suspended (0 or false)
    const isSuspended = currentStatus === 0 || currentStatus === false || currentStatus === '0';
    const newStatus = isSuspended ? 1 : 0;
    const action = isSuspended ? 'ACTIVATED' : 'SUSPENDED';

    try {
      await axios.put(`${API_BASE}/auth/toggle-status/${id}`, { is_active: newStatus }, { headers: adminAuthHeaders });
      showAlert(`User ${action} successfully!`);
      fetchData();
    } catch {
      showAlert("Failed to update user status", "error");
    }
  };
  const handleDeleteUser = (user) => {
    const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim();
    setConfirmModal({
      show: true,
      isDanger: true,
      message: `Delete ${fullName}? All their data will be permanently removed and this cannot be undone.`,
      onConfirm: async () => {
        setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null, isDanger: false });
        try {
          await axios.delete(`${API_BASE}/auth/delete-user/${user.id}`, { headers: adminAuthHeaders });
          showAlert("User deleted successfully!");
          fetchData();
        } catch {
          showAlert("Failed to delete user", "error");
        }
      },
      onCancel: () => {
        setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null, isDanger: false });
      }
    });
  };

  const handleSignOut = () => {
    setSignOutModal({ show: true });
  };

  const confirmSignOut = () => {
    setSignOutModal({ show: false });
    localStorage.removeItem('digireg_session');
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    navigate('/');
  };

  const cancelSignOut = () => {
    setSignOutModal({ show: false });
  };

  // Handle admin profile save
  const handleSaveProfile = async () => {
    if (!currentUser?.id) {
      setProfileMessage('Error: User ID not found');
      return;
    }

    const mobile = String(profileFormData.contact_number || '').replace(/\D/g, '');
    const address = String(profileFormData.address || '').trim();

    if (!/^\d{11}$/.test(mobile)) {
      setProfileMessage('Mobile number must be exactly 11 digits.');
      return;
    }
    if (address.length > 300) {
      setProfileMessage('Address must be 300 characters or less.');
      return;
    }
    if (address && !ADDRESS_ALLOWED_REGEX.test(address)) {
      setProfileMessage('Address contains invalid characters. Use letters, numbers, spaces, and . , # - / ( ) only.');
      return;
    }
    if (isFutureBirthday(profileFormData.birthday)) {
      setProfileMessage('Birthday cannot be in the future.');
      return;
    }

    setIsSavingProfile(true);
    try {
      const response = await axios.put(
        `${API_BASE}/auth/profile/${currentUser.id}`,
        {
          ...profileFormData,
          contact_number: mobile,
          address,
        }
      );
      setAdminProfile(response.data);
      await fetchAdminProfile();
      setIsEditingProfile(false);
      setProfileMessage('Profile updated successfully!');
      setTimeout(() => setProfileMessage(''), 3000);
    } catch (error) {
      console.error('Error saving profile:', error);
      setProfileMessage(error.response?.data?.message || 'Error saving profile');
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Handle password change
  const handleChangePassword = async () => {
    if (!passwordForm.currentPassword.trim()) {
      showPwToast('Please enter your current password.', 'error'); return;
    }
    if (!passwordForm.newPassword.trim()) {
      showPwToast('Please enter a new password.', 'error'); return;
    }
    if (passwordForm.currentPassword.trim() === passwordForm.newPassword.trim()) {
      showPwToast('New password must be different from current password.', 'error'); return;
    }
    if (passwordForm.newPassword.length < 8) {
      showPwToast('Password must be at least 8 characters.', 'error'); return;
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,}$/.test(passwordForm.newPassword)) {
      showPwToast('Password must contain at least one letter and one number.', 'error'); return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      showPwToast('New passwords do not match.', 'error'); return;
    }
    setIsChangingPassword(true);
    try {
      await axios.post(`${API_BASE}/auth/change-password`, {
        email: currentUser?.email,
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword
      });
      setShowPasswordModal(false);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setShowPw({ current: false, newPw: false, confirm: false });
      showPwToast('Password changed successfully!', 'success');
    } catch (error) {
      console.error('Error changing password:', error);
      showPwToast(error.response?.data?.error || error.response?.data?.message || 'Incorrect current password.', 'error');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();

    const validationErrors = validateCreateAccountNameFields(newAccount);
    if (Object.keys(validationErrors).length > 0) {
      setNewAccountNameErrors(validationErrors);
      const firstMessage = validationErrors.first_name || validationErrors.middle_name || validationErrors.last_name || validationErrors.extension_name;
      showAlert(firstMessage || 'Please fix invalid name fields.', 'error');
      return;
    }

    setIsCreatingAccount(true);
    try {
      const response = await fetch(`${API_BASE}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...adminAuthHeaders },
        body: JSON.stringify({
          first_name: String(newAccount.first_name || '').trim(),
          middle_name: String(newAccount.middle_name || '').trim(),
          last_name: String(newAccount.last_name || '').trim(),
          extension_name: String(newAccount.extension_name || '').trim(),
          email: newAccount.email,
          password: newAccount.password,
          role: newAccount.role,
          employee_number: newAccount.employee_number,
          is_admin_created: true
        })
      });
      const data = await response.json();
      if (data.success) {
        showAlert(data.message || "Account created successfully!");
        // Reset form — role stays 'registrar', useEffect will fetch next ID
        setNewAccount({ first_name: '', middle_name: '', last_name: '', extension_name: '', email: '', password: '', role: 'registrar', employee_number: '' });
        setNewAccountNameErrors({});
        fetchData();
      } else {
        showAlert(data.message || "Account creation failed", "error");
      }
    } catch {
      showAlert("Network error while creating account", "error");
    } finally {
      setIsCreatingAccount(false);
    }
  };


  // Appointment management functions
  const openApproveModal = (appointment) => {
    setApproveModal({ show: true, appointment });
    setSelectedDate('');
  };

  const closeApproveModal = () => {
    setApproveModal({ show: false, appointment: null });
    setSelectedDate('');
  };


  const handleDateChange = (e) => {
    // Do not validate while user is still interacting with the date picker.
    setSelectedDate(e.target.value);
  };

  const getLocalTodayYmd = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const parseDateInput = (dateString) => {
    const [year, month, day] = (dateString || '').split('-').map(Number);
    return new Date(year, month - 1, day);
  };

  const statusCommentByKey = {
    pending: 'Request was moved back to pending for re-evaluation.',
    approved: 'Your request was approved. Please wait for the ready date notification.',
    rejected: 'Your request was rejected. Please contact the registrar for details.',
    incomplete: 'Your request has missing requirements. Please comply before the deadline.',
    for_claiming: 'Your document is ready for claiming. Please claim within 7 days.',
    no_show: 'You were marked as no-show for pickup.',
    completed: 'Request completed. Document successfully claimed/released.',
    cancelled: 'Request was cancelled by admin action.',
  };

  const getStatusComment = (statusKey, fallback = '') => {
    const normalized = String(statusKey || '').toLowerCase().replace(/\s+/g, '_');
    return statusCommentByKey[normalized] || fallback || `Status updated to ${normalized}.`;
  };

  const resolveNoteForStatus = async (status, fallbackComment = '', askForInput = false) => {
    const template = getStatusComment(status, fallbackComment);
    if (!askForInput) return template;

    const entered = await openNoteModal('Add note for this status update', template);
    if (entered === null) return null;
    return entered.trim() || template;
  };

  const updateAppointmentStatus = async (id, status, extraPayload = {}, fallbackComment = '', options = { askForNote: false }) => {
    if (!ensureAdminProfileCompleteForProcessing()) return false;
    const note = await resolveNoteForStatus(status, fallbackComment, options?.askForNote === true);
    if (note === null) return false;
    const adminName = `${currentUser?.first_name || ''} ${currentUser?.last_name || ''}`.trim() || 'Admin';
    await axios.put(`${API_BASE}/appointments/${id}`, {
      status,
      admin_comment: note,
      performed_by_name: adminName,
      performed_by_role: 'admin',
      ...extraPayload,
    });
    return true;
  };

  const handleEditAppointmentNote = async (appointment) => {
    if (!ensureAdminProfileCompleteForProcessing()) return;
    const normalizedStatus = normalizeStatus(appointment.status);
    const defaultTemplate = getStatusComment(normalizedStatus, appointment.admin_comment || '');
    const entered = await openNoteModal('Edit appointment note', appointment.admin_comment || defaultTemplate);
    if (entered === null) return;

    const adminName = `${currentUser?.first_name || ''} ${currentUser?.last_name || ''}`.trim() || 'Admin';
    try {
      await axios.put(`${API_BASE}/appointments/${appointment.id}`, {
        admin_comment: entered.trim() || defaultTemplate,
        performed_by_name: adminName,
        performed_by_role: 'admin',
      });
      showApptActionToast('Note updated.');
      fetchData();
    } catch {
      showApptActionToast('Failed to update note', 'error');
    }
  };

  const getReadyDateError = (dateString) => {
    if (!dateString) return 'Please select a ready date';
    const selected = parseDateInput(dateString);
    if (Number.isNaN(selected.getTime())) return 'Please select a valid date';

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (selected < today) return 'Past dates are not allowed.';

    const day = selected.getDay();
    if (day === 0 || day === 6) return 'Weekends are not allowed. Please choose a weekday.';

    return '';
  };

  const handleRescheduleDateChange = (e) => {
    // Validate on submit only to avoid false warnings during date selection.
    setRescheduleDate(e.target.value);
  };

  const handleApproveAppointment = async () => {
    const dateError = getReadyDateError(selectedDate);
    if (dateError) {
      showApptActionToast(dateError, "error");
      return;
    }

    try {
      const ok = await updateAppointmentStatus(
        approveModal.appointment.id,
        'approved',
        { ready_date: selectedDate },
        `Your request was approved. Ready date is set to ${selectedDate}.`,
        { askForNote: true }
      );
      
      if (ok) {
        showApptActionToast("Appointment approved successfully! Student can now schedule pickup.");
        closeApproveModal();
        fetchData();
      }
    } catch (err) {
      const errorMsg = err.response?.data?.error || "Failed to approve appointment";
      showApptActionToast(errorMsg, "error");
    }
  };


  const handleRejectAppointment = async (id) => {
    try {
      const ok = await updateAppointmentStatus(id, 'rejected', {}, '', { askForNote: true });
      if (!ok) return;
      showApptActionToast("Appointment rejected!");
      fetchData();
    } catch {
      showApptActionToast("Failed to reject appointment", "error");
    }
  };

  const handleCompleteAppointment = (id) => {
    setConfirmModal({
      show: true,
      message: 'Mark this appointment as Completed? This confirms the document was successfully claimed/released.',
      onConfirm: async () => {
        setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
        try {
          const ok = await updateAppointmentStatus(id, 'completed', {}, '', { askForNote: true });
          if (!ok) return;
          showApptActionToast('Appointment marked as completed!');
          fetchData();
        } catch {
          showApptActionToast('Failed to update', 'error');
        }
      },
      onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
    });
  };

  const handleNoShowAppointment = (id) => {
    setConfirmModal({
      show: true,
      message: 'Mark this appointment as No Show? The student did not pick up their document.',
      onConfirm: async () => {
        setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
        try {
          const ok = await updateAppointmentStatus(id, 'no_show', {}, '', { askForNote: true });
          if (!ok) return;
          showApptActionToast('Appointment marked as No Show.');
          fetchData();
        } catch { showApptActionToast('Failed to update', 'error'); }
      },
      onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
    });
  };

  const handleMarkForClaiming = (id) => {
    setConfirmModal({
      show: true,
      message: 'Mark this appointment as For Claiming? This starts the 7-day claiming window.',
      onConfirm: async () => {
        setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
        try {
          const ok = await updateAppointmentStatus(id, 'for_claiming', {}, '', { askForNote: true });
          if (!ok) return;
          showApptActionToast('Marked as For Claiming. 7-day claiming window started.');
          fetchData();
        } catch {
          showApptActionToast('Failed to update', 'error');
        }
      },
      onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
    });
  };

  const handleRestoreAppointment = (id) => {
    setConfirmModal({
      show: true,
      message: 'Restore this appointment to Pending? The student will be notified.',
      onConfirm: async () => {
        setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
        try {
          const ok = await updateAppointmentStatus(id, 'pending', {}, '', { askForNote: true });
          if (!ok) return;
          showApptActionToast('Appointment restored to pending.');
          fetchData();
        } catch { showApptActionToast('Failed to restore', 'error'); }
      },
      onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
    });
  };

  const handleDeleteAllAppointments = () => {
    setConfirmModal({
      show: true,
      message: `Are you sure you want to DELETE ALL ${appointments.length} appointment(s)? This cannot be undone and the ID counter will reset to 1.`,
      onConfirm: async () => {
        setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
        try {
          await axios.delete(`${API_BASE}/appointments/delete-all`, { headers: adminAuthHeaders });
          showAlert(`All appointments deleted. ID counter reset to 1.`);
          fetchData();
        } catch {
          showAlert('Failed to delete all appointments', 'error');
        }
      },
      onCancel: () => {
        setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
      }
    });
  };

  const handleDeleteAppointment = (id) => {
    setConfirmModal({
      show: true,
      message: "Are you sure you want to delete this appointment? This action cannot be undone.",
      onConfirm: async () => {
        setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
        try {
          await axios.delete(`${API_BASE}/appointments/${id}`);
          showAlert("Appointment deleted successfully!");
          fetchData();
        } catch {
          showAlert("Failed to delete appointment", "error");
        }
      },
      onCancel: () => {
        setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
      }
    });
  };

  const [rescheduleModal, setRescheduleModal] = useState({ show: false, appointment: null });
  const [rescheduleDate, setRescheduleDate] = useState('');

  const openRescheduleModal = (appointment) => {
    setRescheduleModal({ show: true, appointment });
    setRescheduleDate(appointment.ready_date || '');
  };

  const closeRescheduleModal = () => {
    setRescheduleModal({ show: false, appointment: null });
    setRescheduleDate('');
  };

  const handleRescheduleAppointment = async () => {
    const dateError = getReadyDateError(rescheduleDate);
    if (dateError) {
      showApptActionToast(dateError, "error");
      return;
    }

    try {
      const ok = await updateAppointmentStatus(
        rescheduleModal.appointment.id,
        'approved',
        { ready_date: rescheduleDate },
        `Ready date was rescheduled to ${rescheduleDate}. Please book your pickup schedule.`,
        { askForNote: true }
      );
      
      if (ok) {
        showApptActionToast("Appointment rescheduled successfully!");
        closeRescheduleModal();
        fetchData();
      }
    } catch (err) {
      const errorMsg = err.response?.data?.error || "Failed to reschedule appointment";
      showApptActionToast(errorMsg, "error");
    }
  };

  const openIncompleteModal = (appointment) => {
    setIncompleteModal({ show: true, appointment });
    setMissingItems([]);
    setCustomMissing('');
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setReturnByDate(d.toISOString().split('T')[0]);
  };

  const closeIncompleteModal = () => {
    setIncompleteModal({ show: false, appointment: null });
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
    if (!ensureAdminProfileCompleteForProcessing()) return;
    const allMissing = [
      ...missingItems,
      ...(customMissing.trim() ? [customMissing.trim()] : [])
    ];
    if (allMissing.length === 0) {
      showApptActionToast('Please select at least one missing requirement.', 'error');
      return;
    }
    const comment = `• ${allMissing.join('\n• ')}\n\nReturn by: ${returnByDate || 'As soon as possible'}`;
    try {
      const adminName = `${currentUser?.first_name || ''} ${currentUser?.last_name || ''}`.trim() || 'Admin';
      await axios.put(`${API_BASE}/appointments/${incompleteModal.appointment.id}`, {
        status: 'incomplete',
        admin_comment: comment,
        performed_by_name: adminName,
        performed_by_role: 'admin',
      });
      showApptActionToast('Marked as incomplete. Student will be notified by email.');
      closeIncompleteModal();
      fetchData();
    } catch {
      showApptActionToast('Failed to update appointment.', 'error');
    }
  };

  const handleReopenCompletedAppointment = (id) => {
    setConfirmModal({
      show: true,
      message: 'Reopen this completed appointment to Pending? Use this only for correction purposes.',
      onConfirm: async () => {
        setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
        try {
          const ok = await updateAppointmentStatus(id, 'pending', {}, 'Record corrected by admin and reopened for processing.', { askForNote: true });
          if (!ok) return;
          showApptActionToast('Completed appointment reopened to pending.');
          fetchData();
        } catch {
          showApptActionToast('Failed to reopen appointment', 'error');
        }
      },
      onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
    });
  };

  const menuItems = [

    { id: 'Dashboard', icon: <LayoutDashboard size={18}/> },
    { id: 'User Requests', icon: <UserPlus size={18}/>, count: pendingUsers.length },
    { id: 'All Users', icon: <Users size={18}/>, count: allUsers.length },
    { id: 'Appointment Management', icon: <FileText size={18}/> },
    { id: 'Account Management', icon: <Settings size={18}/> },
    { id: 'Audit Logs', icon: <ShieldAlert size={18}/> },
    { id: 'My Profile', icon: <UserPlus size={18}/> },
  ];










  const apptPieData = [
    { name: 'Pending', value: appointments.filter(a => a.status === 'pending').length, color: '#f59e0b' },
    { name: 'Ready', value: appointments.filter(a => a.status === 'ready').length, color: '#10b981' },
    { name: 'Done', value: appointments.filter(a => a.status === 'completed').length, color: '#6366f1' },
  ];

  // User stats data for bar chart
  const userBarData = [
    { name: 'Admin', count: userStats.byRole.admin || 0, color: '#ef4444' },
    { name: 'Registrar', count: userStats.byRole.registrar || 0, color: '#3b82f6' },
    { name: 'Student', count: userStats.byRole.student || 0, color: '#10b981' },
    { name: 'Guest', count: userStats.byRole.guest || 0, color: '#f59e0b' },
  ].filter(item => item.count > 0);

  // Appointment stats data
  const apptStatsData = [
    { name: 'Total', count: appointmentStats.total, color: '#6366f1' },
    { name: 'Pending', count: appointmentStats.byStatus.pending || 0, color: '#f59e0b' },
    { name: 'Ready', count: appointmentStats.byStatus.ready || 0, color: '#10b981' },
    { name: 'Approved', count: appointmentStats.byStatus.approved || 0, color: '#3b82f6' },
    { name: 'Completed', count: appointmentStats.byStatus.completed || 0, color: '#8b5cf6' },
  ];


  return (
    <div style={{
      display: 'flex',
      height: '100vh',
      overflow: 'hidden',
      position: 'relative',
      backgroundImage: isDark ? 'linear-gradient(180deg, #1e293b, #0f172a)' : 'linear-gradient(180deg, #f8fafc, #f1f5f9)',
      backgroundColor: isDark ? '#0f172a' : '#f8fafc',
      color: isDark ? '#e2e8f0' : '#0f172a'
    }}>
      <style>{`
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

        @keyframes popIn {
          0% { opacity: 0; transform: scale(0.8); }
          50% { transform: scale(1.05); }
          100% { opacity: 1; transform: scale(1); }
        }

        button {
          -webkit-appearance: none;
          appearance: none;
          transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
        }

        button:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15) !important;
        }

        button:active {
          transform: translateY(0);
        }

        input:focus, select:focus, textarea:focus {
          outline: none;
          border-color: #3b82f6 !important;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1) !important;
          transition: all 0.3s ease;
        }

        input, select, textarea {
          transition: all 0.3s ease;
        }

        aside {
          animation: slideInLeft 0.4s ease-out;
        }

        tbody tr {
          transition: all 0.2s ease;
        }

        tbody tr:hover {
          background-color: rgba(99, 102, 241, 0.04);
        }

        .sidebar-nav {
          scrollbar-width: thin;
          scrollbar-color: #3d4563 rgba(255, 255, 255, 0.05) !important;
        }

        .sidebar-nav::-webkit-scrollbar {
          width: 10px;
        }

        .sidebar-nav::-webkit-scrollbar-track {
          background: transparent;
          border-radius: 10px;
        }

        .sidebar-nav::-webkit-scrollbar-thumb {
          background: #3d4563 !important;
          border-radius: 10px;
          cursor: pointer;
          min-height: 40px;
          border: 2px solid transparent;
          background-clip: padding-box;
        }

        .sidebar-nav::-webkit-scrollbar-thumb:hover {
          background: #525a7a !important;
          background-clip: padding-box;
        }

        .sidebar-nav::-webkit-scrollbar-thumb:active {
          background: #2a3141 !important;
          background-clip: padding-box;
        }
      `}</style>
      {/* ALERT MODAL */}
      {modal.show && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          backgroundColor: isDark ? 'rgba(0,0,0,0.7)' : 'rgba(0,0,0,0.5)',
          backdropFilter: 'blur(4px)'
        }}>
          <div style={{
            backgroundColor: isDark ? '#1e293b' : '#fff',
            borderTop: `6px solid ${modal.type === 'error' ? '#ef4444' : '#10b981'}`,
            borderRadius: '16px', padding: '32px', width: '320px', textAlign: 'center',
            boxShadow: '0 20px 60px rgba(0,0,0,0.3)', animation: 'popIn 0.3s cubic-bezier(0.34,1.56,0.64,1)'
          }}>
            <div style={{color: modal.type === 'error' ? '#ef4444' : '#10b981', fontSize: '2rem', marginBottom: '12px'}}>{modal.type === 'error' ? '✕' : '✓'}</div>
            <p style={{color: isDark ? '#cbd5e1' : '#475569', marginBottom: '20px'}}>{modal.message}</p>
            <button onClick={() => setModal({ ...modal, show: false })} style={{backgroundColor: isDark ? '#334155' : '#2B3674', color: '#fff', width: '100%', padding: '10px', borderRadius: '10px', border: 'none', fontWeight: 700, cursor: 'pointer'}}>Continue</button>
          </div>
        </div>
      )}

      {/* CONFIRM MODAL */}
      {confirmModal.show && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          backgroundColor: isDark ? 'rgba(0,0,0,0.7)' : 'rgba(0,0,0,0.5)',
          backdropFilter: 'blur(4px)'
        }}>
          <div style={{
            backgroundColor: isDark ? '#1e293b' : '#fff',
            borderTop: `6px solid ${confirmModal.isDanger ? '#ef4444' : '#f59e0b'}`,
            borderRadius: '16px', padding: '32px', width: '320px', textAlign: 'center',
            boxShadow: '0 20px 60px rgba(0,0,0,0.3)', animation: 'popIn 0.3s cubic-bezier(0.34,1.56,0.64,1)'
          }}>
            <div style={{backgroundColor: confirmModal.isDanger ? '#fef2f2' : '#fffbeb', color: confirmModal.isDanger ? '#ef4444' : '#f59e0b', width: 48, height: 48, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', fontSize: '1.5rem', fontWeight: 700}}>{confirmModal.isDanger ? '🗑️' : '?'}</div>
            <p style={{color: isDark ? '#cbd5e1' : '#475569', marginBottom: '20px', fontWeight: 600}}>{confirmModal.message}</p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={confirmModal.onCancel} style={{flex: 1, backgroundColor: '#94a3b8', color: '#fff', padding: '10px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: 600}}>Cancel</button>
              <button onClick={confirmModal.onConfirm} style={{flex: 1, backgroundColor: confirmModal.isDanger ? '#ef4444' : '#4318ff', color: '#fff', padding: '10px', borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: 600}}>{confirmModal.isDanger ? 'Delete' : 'Confirm'}</button>
            </div>
          </div>
        </div>
      )}

      {/* SIGN OUT CONFIRMATION MODAL */}
      {signOutModal.show && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          backgroundColor: isDark ? 'rgba(0,0,0,0.7)' : 'rgba(0,0,0,0.5)',
          backdropFilter: 'blur(4px)'
        }}>
          <div style={{
            backgroundColor: isDark ? '#1e293b' : '#fff',
            borderRadius: '20px', padding: '36px 32px', width: '320px', textAlign: 'center',
            boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
            animation: 'popIn 0.3s cubic-bezier(0.34,1.56,0.64,1)',
            border: '1px solid rgba(239,68,68,0.2)'
          }}>
            <div style={{backgroundColor: '#fef2f2', color: '#ef4444', width: 56, height: 56, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px'}}>
              <LogOut size={24} />
            </div>
            <h3 style={{color: isDark ? '#e2e8f0' : '#1e293b', marginBottom: 8, fontWeight: 700}}>Sign Out</h3>
            <p style={{color: isDark ? '#94a3b8' : '#64748b', marginBottom: '24px', fontSize: '0.9rem'}}>Are you sure you want to sign out?</p>
            <div style={{ display: 'flex', gap: '12px' }}>
              <button onClick={cancelSignOut} style={{flex: 1, backgroundColor: '#f1f5f9', color: '#64748b', padding: '12px', borderRadius: '10px', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem'}}>Cancel</button>
              <button onClick={confirmSignOut} style={{flex: 1, backgroundColor: '#ef4444', color: '#fff', padding: '12px', borderRadius: '10px', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem'}}>Sign Out</button>
            </div>
          </div>
        </div>
      )}

      {/* NOTE INPUT MODAL */}
      {noteModal.show && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 10000,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          backgroundColor: isDark ? 'rgba(0,0,0,0.7)' : 'rgba(0,0,0,0.5)',
          backdropFilter: 'blur(4px)'
        }}>
          <div style={{
            width: 'min(520px, 92vw)',
            backgroundColor: isDark ? '#111827' : '#ffffff',
            border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
            borderRadius: '16px',
            boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
            padding: '18px 18px 14px 18px'
          }}>
            <h4 style={{ margin: 0, marginBottom: 10, color: isDark ? '#e2e8f0' : '#0f172a' }}>{noteModal.title}</h4>
            <textarea
              value={noteModal.value}
              onChange={(e) => setNoteModal(prev => ({ ...prev, value: e.target.value }))}
              rows={4}
              style={{
                width: '100%', boxSizing: 'border-box', resize: 'vertical',
                borderRadius: 10, border: `1px solid ${isDark ? '#475569' : '#cbd5e1'}`,
                background: isDark ? '#0f172a' : '#ffffff',
                color: isDark ? '#e2e8f0' : '#0f172a', padding: '10px 12px', fontSize: '0.88rem'
              }}
            />
            <p style={{ margin: '8px 2px 0 2px', fontSize: '0.76rem', color: isDark ? '#94a3b8' : '#64748b' }}>{noteModal.helper}</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 14 }}>
              <button
                onClick={() => closeNoteModal(null)}
                style={{
                  width: 'auto', border: 'none', borderRadius: 9, padding: '8px 14px',
                  background: '#94a3b8', color: '#fff', cursor: 'pointer', fontWeight: 700
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => closeNoteModal(noteModal.value)}
                style={{
                  width: 'auto', border: 'none', borderRadius: 9, padding: '8px 14px',
                  background: '#2563eb', color: '#fff', cursor: 'pointer', fontWeight: 700
                }}
              >
                Save Note
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile sidebar overlay */}
      {isMobile && sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          style={{
            position: 'fixed',
            top: '70px',
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.45)',
            zIndex: 99,
            backdropFilter: 'blur(2px)'
          }}
        />
      )}

      {/* SIDEBAR */}
      <aside style={{
        width: isMobile ? '280px' : (sidebarOpen ? '280px' : '80px'),
        minWidth: isMobile ? '280px' : (sidebarOpen ? '280px' : '80px'),
        height: isMobile ? 'calc(100vh - 70px)' : '100vh',
        backgroundColor: '#0b1026',
        borderRight: '1px solid rgba(255,255,255,0.08)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        overflowY: 'auto',
        overflowX: 'hidden',
        transition: 'width 0.3s cubic-bezier(0.34,1.56,0.64,1), min-width 0.3s cubic-bezier(0.34,1.56,0.64,1), transform 0.3s cubic-bezier(0.34,1.56,0.64,1)',
        zIndex: 100,
        position: isMobile ? 'fixed' : 'relative',
        top: isMobile ? '70px' : 0,
        left: 0,
        transform: isMobile ? (sidebarOpen ? 'translateX(0)' : 'translateX(-100%)') : 'none',
      }}>
        <div className="admin-logoSection">
          <img
            src="/logo.png"
            alt="DigiReg Logo"
            style={{
              width: sidebarOpen ? '96px' : '48px',
              height: sidebarOpen ? '96px' : '48px',
              borderRadius: '12px',
              objectFit: 'contain',
              transition: 'all 0.3s ease'
            }}
          />
          {sidebarOpen && (
            <p className="admin-logoSub">Admin Panel</p>
          )}
        </div>

        <nav className="sidebar-nav" style={{
          borderTopColor: 'rgba(255,255,255,0.08)',
          maxHeight: isMobile ? 'calc(100vh - 250px)' : 'calc(100vh - 180px)',
          overflowY: 'auto'
        }}>
          {menuItems.map((item) => (
            <div
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={(activeTab === item.id) ? 'admin-nav-item-active' : 'admin-nav-item'}
              style={{
                color: (activeTab === item.id) ? '#fff' : '#cbd5e1'
              }}
            >
              {item.icon}
              {sidebarOpen && <span style={{flex: 1}}>{item.id}</span>}
              {sidebarOpen && item.count > 0 && <span className="admin-badge">{item.count}</span>}
            </div>
          ))}
        </nav>

        <div onClick={handleSignOut} style={{
          color: '#f87171',
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: 'rgba(139, 92, 246, 0.1)',
          backdropFilter: 'blur(10px)',
          borderTop: '2px solid rgba(248, 113, 113, 0.3)',
          padding: '16px 20px',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          cursor: 'pointer',
          transition: 'background 0.2s'
        }}
          onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(248,113,113,0.15)'}
          onMouseLeave={e => e.currentTarget.style.backgroundColor = 'rgba(139, 92, 246, 0.1)'}
        >
          <LogOut size={20} />
          {sidebarOpen && <span style={{flex: 1, fontWeight: '600'}}>Sign Out</span>}
        </div>

      </aside>



      {/* MAIN CONTENT */}
      <div className="admin-main">
        <header className="admin-header" style={{
          backgroundColor: isDark ? '#1e293b' : '#ffffff',
          borderBottomColor: isDark ? '#334155' : '#e8edf5'
        }}>
          <div style={{display: 'flex', alignItems: 'center', gap: '15px'}}>
            <button onClick={() => setSidebarOpen(!sidebarOpen)} style={{
              color: isDark ? '#cbd5e1' : undefined
            }}>
              <Menu size={20} />
            </button>
            <h1 style={{
              color: isDark ? '#e2e8f0' : undefined
            }}>{activeTab}</h1>
          </div>
          
          <div className="admin-headerRight">
            <div className="admin-searchBar" style={{
              borderBottomColor: isDark ? '#475569' : undefined,
            }}>
              <Search size={16} color={isDark ? '#64748b' : '#94a3b8'} />
              <input
                style={{
                  flex: 1,
                  backgroundColor: 'transparent',
                  color: isDark ? '#e2e8f0' : '#0f172a'
                }}
                placeholder="Search resources..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div style={{position: 'relative'}}>
              <button onClick={toggleNotif} style={{background: 'transparent', border: 'none', cursor: 'pointer', color: isDark ? '#e2e8f0' : '#0f172a'}} aria-label="Notifications">
                <Bell size={18} />
                {unread > 0 && <span style={{position: 'absolute', top: -6, right: -6, backgroundColor: '#ef4444', color: '#fff', borderRadius: 999, padding: '2px 6px', fontSize: '0.65rem', fontWeight: 700}}>{unread}</span>}
              </button>
              {notifOpen && (
                <div style={{position: 'absolute', right: 0, top: 34, width: 320, backgroundColor: isDark ? '#1e293b' : '#fff', border: `1px solid ${isDark ? '#334155' : 'rgba(148,163,184,0.18)'}`, borderRadius: 12, boxShadow: '0 12px 30px rgba(2,6,23,0.12)', zIndex: 1500}}>
                  <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderBottom: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`, backgroundColor: isDark ? '#0f172a' : '#f8fafc', color: isDark ? '#e2e8f0' : '#0f172a', fontWeight: 700}}>
                    <div>Notifications</div>
                    <button onClick={handleClearNotifications} style={{background: 'transparent', border: 'none', color: isDark ? '#f87171' : '#ef4444', cursor: 'pointer', fontWeight: 700, fontSize:'0.78rem'}}>Clear</button>
                  </div>
                  <div style={{maxHeight: 260, overflowY: 'auto'}}>
                    {notifications.length === 0 ? (
                      <div style={{padding: 16, color: isDark ? '#94a3b8' : '#64748b'}}>No notifications</div>
                    ) : (
                      notifications.map(n => (
                        <div key={n.id} style={{padding: 12, borderBottom: `1px solid ${isDark ? '#334155' : 'rgba(148,163,184,0.06)'}`, color: isDark ? '#e2e8f0' : '#0f172a', display: 'flex', justifyContent: 'space-between', gap: 8}}>
                          <div style={{fontSize: '0.9rem'}}>{n.msg}</div>
                          <div style={{fontSize: '0.75rem', color: isDark ? '#94a3b8' : '#94a3b8'}}>{new Date(n.time).toLocaleTimeString()}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="admin-headerUser" style={{
              backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
              color: isDark ? '#e2e8f0' : '#0f172a',
              border: isDark ? '1px solid #334155' : '1px solid #e2e8f0'
            }}>
              <div className="admin-headerUserAvatar">
                {(currentUser?.first_name || 'A')[0].toUpperCase()}
              </div>
              <span className="admin-headerUserName">
                {currentUser?.first_name
                  ? `${currentUser.first_name} ${currentUser.last_name || ''}`.trim()
                  : 'Admin'}
              </span>
            </div>
          </div>
        </header>

        <div className="admin-scrollArea">
          {/* USER REQUESTS TAB */}
          {activeTab === 'User Requests' && (
            <div className="admin-card">
              <h4 className="admin-cardTitle">Pending User Approvals</h4>
              <p className="admin-subText">Review and approve new student and staff account requests.</p>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th className="admin-th">ID</th>
                    <th className="admin-th">Name</th>
                    <th className="admin-th">Email/ID Number</th>
                    <th className="admin-th">Role</th>
                    <th className="admin-th">Request Date</th>
                    <th className="admin-th">Control</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingUsers.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{textAlign: 'center', padding: '40px'}}>
                        No pending user requests
                      </td>
                    </tr>
                  ) : (
                    pendingUsers
                      .filter(user => matchesSearch(user.id, user.first_name, user.last_name, user.email, user.id_number, user.role))
                      .map(user => (
                      <tr key={user.id} className="admin-tr">
                        <td className="admin-td"><strong>{user.id}</strong></td>
                        <td className="admin-td">
                          <div className="admin-primaryText">{user.first_name} {user.last_name}</div>
                        </td>
                        <td className="admin-td">
                          <div className="admin-subText">{user.email || user.id_number || '—'}</div>
                        </td>
                        <td className="admin-td">
                          <span style={{
                            backgroundColor: user.role === 'admin' ? '#fef2f2' : 
                                   user.role === 'registrar' ? '#eff6ff' :
                                   user.role === 'student' ? '#f0fdf4' : '#fffbeb',
                            color: user.role === 'admin' ? '#ef4444' : 
                                   user.role === 'registrar' ? '#3b82f6' :
                                   user.role === 'student' ? '#10b981' : '#f59e0b'
                          }}>
                            {user.role?.toUpperCase()}
                          </span>
                        </td>
                        <td className="admin-td">
                          <span className="admin-timeTag">{user.created_at ? new Date(user.created_at).toLocaleString() : '—'}</span>
                        </td>
                        <td className="admin-td">
                          <div style={{display: 'flex', gap: '8px'}}>
                            <button onClick={() => handleApproveUser(user.id)} className="admin-approveBtn">Approve</button>
                            <button onClick={() => handleDeclineUser(user.id)} className="admin-declineBtn">Decline</button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* DASHBOARD TAB */}
          {activeTab === 'Dashboard' && (

            <>
              <div className="admin-statsGrid">
                <StatCard title="Total Users" value={allUsers.length} sub="Active accounts" icon={<Users color="#6366f1"/>} />
                <StatCard title="Pending Review" value={pendingUsers.length} sub="Needs approval" icon={<Clock color="#f59e0b"/>} color="#f59e0b" />
                <StatCard title="System Logs" value={auditLogsTotal} sub="Actions tracked" icon={<ShieldAlert color="#10b981"/>} />
              </div>

              <div className="admin-chartGrid">
                <div className="admin-card">
                  <h4 className="admin-cardTitle">Appointment Distribution</h4>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie data={apptPieData} innerRadius={70} outerRadius={90} dataKey="value" paddingAngle={8}>
                        {apptPieData.map((e, i) => <Cell key={i} fill={e.color} stroke="none" />)}
                      </Pie>
                      <Tooltip cornerRadius={10} />
                      <Legend verticalAlign="bottom" height={36}/>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="admin-card">
                   <h4 className="admin-cardTitle">Quick Actions</h4>
                   <div className="admin-quickActionList">
                      <button className="admin-actionRowBtn" onClick={() => setActiveTab('Account Management')}>
                        <UserPlus size={16} /> Create New User Account
                      </button>
                      <button className="admin-actionRowBtn" onClick={() => setActiveTab('User Requests')}>
                        <CheckCircle size={16} /> Review Pending Students ({pendingUsers.length})
                      </button>
                      <button className="admin-actionRowBtn" onClick={() => setActiveTab('All Users')}>
                        <Users size={16} /> View All Users ({allUsers.length})
                      </button>
                      <button className="admin-actionRowBtn" onClick={() => setActiveTab('Appointment Management')}>
                        <FileText size={16} /> Manage Appointments ({appointments.length})
                      </button>
                      <button className="admin-actionRowBtn" onClick={() => { setActiveTab('All Users'); setUserFilter('suspended'); }}>
                        <ShieldAlert size={16} /> Suspended Users ({allUsers.filter(isUserSuspended).length})
                      </button>
                      <button className="admin-actionRowBtn" onClick={() => setActiveTab('Audit Logs')}>
                        <Clock size={16} /> View Audit Logs ({auditLogsTotal})
                      </button>
                   </div>
                </div>

              </div>

              {/* NEW STATISTICS SECTION */}
              <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px'}}>

                <div className="admin-card">
                  <h4 className="admin-cardTitle">Active Users by Role</h4>
                  <div style={{display: 'flex', alignItems: 'center', gap: '20px', marginBottom: '15px'}}>
                    <div style={{textAlign: 'center'}}>
                      <div style={{fontSize: '2rem', fontWeight: '800', color: '#10b981'}}>{userStats.totalActive}</div>
                      <div style={{fontSize: '0.8rem', color: '#64748b'}}>Active</div>
                    </div>
                    <div style={{textAlign: 'center'}}>
                      <div style={{fontSize: '2rem', fontWeight: '800', color: '#94a3b8'}}>{userStats.totalUsers}</div>
                      <div style={{fontSize: '0.8rem', color: '#64748b'}}>Total</div>
                    </div>
                  </div>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={userBarData} barSize={36} margin={{top: 4, right: 16, left: 0, bottom: 4}}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="name" tick={{fontSize: 12}} axisLine={false} tickLine={false} />
                      <YAxis tick={{fontSize: 12}} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip cursor={{fill: 'rgba(99,102,241,0.06)'}} />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                        {userBarData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="admin-card">
                  <h4 className="admin-cardTitle">Appointment Statistics</h4>
                  <div style={{textAlign: 'center', marginBottom: '15px'}}>
                    <div style={{fontSize: '2.5rem', fontWeight: '800', color: '#6366f1'}}>{appointmentStats.total}</div>
                    <div style={{fontSize: '0.9rem', color: '#64748b'}}>Total Appointments</div>
                  </div>
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={apptStatsData} layout="vertical" barSize={22} margin={{top: 4, right: 24, left: 0, bottom: 4}}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                      <XAxis type="number" tick={{fontSize: 12}} axisLine={false} tickLine={false} allowDecimals={false} domain={[0, dataMax => Math.max(dataMax + 2, 5)]} />
                      <YAxis dataKey="name" type="category" tick={{fontSize: 12}} width={72} axisLine={false} tickLine={false} />
                      <Tooltip cursor={{fill: 'rgba(99,102,241,0.06)'}} />
                      <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                        {apptStatsData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}




          {/* ALL USERS TAB */}
          {activeTab === 'All Users' && (
            <div className="admin-card">
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px'}}>
                <h4 className="admin-cardTitle">All Users</h4>
                <div style={{display: 'flex', gap: '8px'}}>
                  {['all', 'admin', 'registrar', 'student', 'guest', 'suspended'].map(role => (
                    <button
                      key={role}
                      onClick={() => setUserFilter(role)}
                      className="admin-filterBtn"
                      style={{
                        backgroundColor: userFilter === role ? '#4318FF' : '#f1f5f9',
                        color: userFilter === role ? '#fff' : '#64748b',
                        boxShadow: userFilter === role ? '0 4px 14px rgba(67,24,255,0.35)' : 'none',
                      }}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th className="admin-th">ID</th>
                    <th className="admin-th">Name</th>
                    <th className="admin-th">Email/ID Number</th>
                    <th className="admin-th">Role</th>
                    <th className="admin-th">Account Status</th>
                    <th className="admin-th">Control</th>
                  </tr>
                </thead>
                <tbody>
                  {allUsers
                    .filter(user => {
                      const roleMatch = userFilter === 'suspended'
                        ? isUserSuspended(user)
                        : (userFilter === 'all' || user.role === userFilter);
                      const searchMatch = matchesSearch(user.id, user.first_name, user.last_name, user.email, user.id_number, user.employee_number, user.role);
                      return roleMatch && searchMatch;
                    })
                    .map(user => (
                    <tr key={user.id} style={isUserSuspended(user) ? {} : {backgroundColor: '#f8fafc'}}>


                      <td className="admin-td"><strong>{user.id}</strong></td>
                      <td className="admin-td">
                        <div className="admin-primaryText">{user.first_name} {user.last_name}</div>
                      </td>
                      <td className="admin-td">
                        <div className="admin-subText">{user.email || user.id_number || '—'}</div>
                      </td>
                      <td className="admin-td">
                        <span style={{
                          backgroundColor: user.role === 'admin' ? '#fef2f2' : 
                                 user.role === 'registrar' ? '#eff6ff' :
                                 user.role === 'student' ? '#f0fdf4' : '#fffbeb',
                          color: user.role === 'admin' ? '#ef4444' : 
                                 user.role === 'registrar' ? '#3b82f6' :
                                 user.role === 'student' ? '#10b981' : '#f59e0b'
                        }}>
                          {user.role?.toUpperCase()}
                        </span>
                      </td>
                      <td className="admin-td">
                        <span className={isUserSuspended(user) ? 'admin-status-suspended' : (user.is_approved ? 'admin-status-ok' : 'admin-status-wait')}>
                          {isUserSuspended(user) ? 'SUSPENDED' : (user.is_approved ? 'ACTIVE' : 'PENDING')}
                        </span>
                      </td>


                      <td className="admin-td">
                        <div style={{display: 'flex', gap: '4px'}}>
                          <button 
                            onClick={() => openUserDetail(user.id)} 
                            className="admin-viewBtn"
                            onMouseEnter={(e) => {
                              e.target.style.backgroundColor = '#1e293b';
                              e.target.style.transform = 'scale(1.05)';
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.backgroundColor = '#2B3674';
                              e.target.style.transform = 'scale(1)';
                            }}
                          >
                            View
                          </button>
                          <button 
                            onClick={() => handleSuspendUser(user.id, user.is_active, user.role)} 
                            className={user.role === 'admin' ? '' : (isUserSuspended(user) ? 'admin-activateBtn' : 'admin-suspendBtn')}
                            style={{
                              backgroundColor: user.role === 'admin' ? '#e2e8f0' : undefined,
                              color: user.role === 'admin' ? '#94a3b8' : undefined,
                              cursor: user.role === 'admin' ? 'not-allowed' : 'pointer',
                              opacity: user.role === 'admin' ? 0.6 : 1,
                              padding: user.role === 'admin' ? '6px 14px' : undefined,
                              border: 'none', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 700,
                            }}
                            disabled={user.role === 'admin'}
                            title={user.role === 'admin' ? 'Cannot suspend admin' : (isUserSuspended(user) ? 'Click to activate' : 'Click to suspend')}
                          >
                            {user.role === 'admin' ? '—' : (isUserSuspended(user) ? 'Activate' : 'Suspend')}
                          </button>



                          <button 
                            onClick={() => handleDeleteUser(user)} 
                            className="admin-deleteBtn"
                            onMouseEnter={(e) => {
                              e.target.style.backgroundColor = '#dc2626';
                              e.target.style.transform = 'scale(1.05)';
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.backgroundColor = '#ef4444';
                              e.target.style.transform = 'scale(1)';
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {/* APPOINTMENT MANAGEMENT TAB */}

          {activeTab === 'Appointment Management' && (() => {
            const ACTIVE_STATUSES = ['pending', 'ready', 'approved', 'incomplete', 'no_show', 'for_claiming', 'for_pickup'];
            const ARCHIVE_STATUSES = ['completed', 'rejected', 'cancelled'];
            const baseList = appointments.filter(a =>
              apptView === 'active'
                ? ACTIVE_STATUSES.includes(normalizeStatus(a.status))
                : ARCHIVE_STATUSES.includes(normalizeStatus(a.status))
            );
            const filtered = (apptFilter === 'all' ? baseList : baseList.filter(a => normalizeStatus(a.status) === apptFilter))
              .filter(a => matchesSearch(a.reference_number, a.username, a.purpose, a.contact_number, a.status, a.admin_comment));
            const activeFilters = apptView === 'active'
              ? ['all', 'pending', 'ready', 'for_claiming', 'incomplete', 'no_show']
              : ['all', 'completed', 'rejected', 'cancelled'];
            const statusColor = (s) => ({
              ready: '#10b981', approved: '#10b981', completed: '#3b82f6',
              rejected: '#ef4444', cancelled: '#ef4444', no_show: '#7c3aed', incomplete: '#b45309', for_claiming: '#8b5cf6', for_pickup: '#8b5cf6'
            }[s] || '#f59e0b');
            return (
              <div className="admin-card">
                {/* Header */}
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:'14px',gap:'12px',flexWrap:'wrap'}}>
                  <div>
                    <h4 className="admin-cardTitle" style={{margin:0}}>Appointment Management</h4>
                    <span style={{fontSize:'0.78rem',color:'#94a3b8'}}>{filtered.length} of {appointments.length} appointments</span>
                  </div>
                  {appointments.length > 0 && (
                    <button onClick={handleDeleteAllAppointments} className="admin-declineBtn" style={{display:'flex',alignItems:'center',gap:'6px',whiteSpace:'nowrap',width:'auto'}}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
                      Delete All
                    </button>
                  )}
                </div>

                {/* Filters */}
                <div style={{display:'flex',alignItems:'center',gap:'4px',marginBottom:'16px',flexWrap:'wrap'}}>
                  {/* View toggle */}
                  <div style={{display:'flex',background:'#f1f5f9',borderRadius:20,padding:2,gap:1}}>
                    {[
                      { key: 'active', label: 'Active', count: appointments.filter(a => ACTIVE_STATUSES.includes(normalizeStatus(a.status))).length },
                      { key: 'archive', label: 'Archive', count: appointments.filter(a => ARCHIVE_STATUSES.includes(normalizeStatus(a.status))).length },
                    ].map(v => (
                      <button key={v.key} onClick={() => { setApptView(v.key); setApptFilter('all'); }}
                        style={{
                          width:'auto',padding:'3px 10px',borderRadius:20,fontSize:'0.7rem',fontWeight:600,border:'none',cursor:'pointer',whiteSpace:'nowrap',
                          backgroundColor: apptView === v.key ? '#fff' : 'transparent',
                          color: apptView === v.key ? '#0f172a' : '#94a3b8',
                          boxShadow: apptView === v.key ? '0 1px 3px rgba(15,23,42,0.1)' : 'none',
                        }}
                      >{v.label} ({v.count})</button>
                    ))}
                  </div>
                  <span style={{width:1,height:16,background:'#e2e8f0',flexShrink:0,margin:'0 2px'}} />
                  {/* Status pills — abbreviated labels */}
                  {activeFilters.map(f => {
                    const SHORT = { all:'All', pending:'Pend.', ready:'Ready', approved:'Ready', for_claiming:'Claiming', incomplete:'Incomp.', no_show:'No Show', completed:'Done', rejected:'Rejected', cancelled:'Cancelled' };
                    return (
                      <button key={f} onClick={() => setApptFilter(f)}
                        title={f.replace('_',' ').replace(/\b\w/g, c => c.toUpperCase())}
                        style={{
                          width:'auto',padding:'3px 8px',borderRadius:20,fontSize:'0.68rem',fontWeight:600,border:'none',cursor:'pointer',whiteSpace:'nowrap',
                          backgroundColor: apptFilter === f ? (f === 'all' ? '#0f172a' : statusColor(f)) : '#f1f5f9',
                          color: apptFilter === f ? '#fff' : '#64748b',
                        }}
                      >{SHORT[f] || f}</button>
                    );
                  })}
                </div>

                <table className="admin-table">
                  <thead>
                    <tr>
                      <th className="admin-th">Ref ID</th>
                      <th className="admin-th">Student Name</th>
                      <th className="admin-th">Document</th>
                      <th className="admin-th">Note</th>
                      <th className="admin-th">Ready Date</th>
                      <th className="admin-th">Pickup Date/Time</th>
                      <th className="admin-th">Status</th>
                      <th className="admin-th">Control</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 ? (
                      <tr>
                        <td colSpan="8" style={{textAlign:'center',padding:'40px',color:'#94a3b8'}}>
                          {apptView === 'archive' ? 'No archived appointments' : 'No active appointments'}
                        </td>
                      </tr>
                    ) : (
                      filtered.map(app => (
                        <tr key={app.id} className="admin-tr">
                          <td className="admin-td"><strong>{app.reference_number}</strong></td>
                          <td className="admin-td">
                            <div className="admin-primaryText">{app.username || 'N/A'}</div>
                          </td>
                          <td className="admin-td">
                            <div className="admin-primaryText">{app.purpose}</div>
                          </td>
                          <td className="admin-td">
                            <div className="admin-subText" style={{maxWidth:240, whiteSpace:'pre-line', lineHeight:1.35}}>
                              {app.admin_comment || getStatusComment(normalizeStatus(app.status))}
                            </div>
                          </td>
                          <td className="admin-td">
                            <div className="admin-subText">
                              {app.ready_date ? new Date(app.ready_date).toLocaleDateString() : '—'}
                            </div>
                          </td>
                          <td className="admin-td">
                            <div className="admin-subText">
                              {app.student_pickup_date ? new Date(app.student_pickup_date).toLocaleDateString() : 'Not booked yet'}
                              {app.student_pickup_date && app.pickup_time ? ` at ${app.pickup_time}` : ''}
                            </div>
                          </td>
                          <td className="admin-td">
                            {(() => {
                              const normalizedStatus = normalizeStatus(app.status);
                              return (
                                <span style={{color: statusColor(normalizedStatus), fontWeight:600}}>
                                  {normalizedStatus.replace('_',' ').toUpperCase()}
                                </span>
                              );
                            })()}
                            {app.status === 'incomplete' && app.admin_comment && (
                              <div style={{marginTop:5,background:'#fef3c7',border:'1px solid #fcd34d',borderRadius:6,padding:'4px 8px',fontSize:'0.72rem',color:'#92400e',maxWidth:200,lineHeight:1.4,whiteSpace:'pre-line'}}>
                                {app.admin_comment}
                              </div>
                            )}
                          </td>
                          <td className="admin-td">
                            <div className="admin-apptMenuWrap">
                              <button
                                className="admin-apptKebabBtn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenActionMenuId(prev => prev === app.id ? null : app.id);
                                }}
                                aria-label="Open appointment actions"
                              >
                                <MoreVertical size={16} />
                              </button>
                              {openActionMenuId === app.id && (() => {
                                const normalizedStatus = normalizeStatus(app.status);
                                return (
                                  <div className="admin-apptFloatingMenu">
                                    {normalizedStatus === 'pending' && (
                                      <>
                                        <button onClick={() => { setOpenActionMenuId(null); openApproveModal(app); }} className="admin-apptMenuItem">Approve</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleRejectAppointment(app.id); }} className="admin-apptMenuItem admin-apptMenuItem--danger">Reject</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleEditAppointmentNote(app); }} className="admin-apptMenuItem">Edit Note</button>
                                        <button onClick={() => {
                                          setOpenActionMenuId(null);
                                          setConfirmModal({
                                            show: true,
                                            message: 'Cancel this appointment?',
                                            onConfirm: async () => {
                                              setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
                                              try {
                                                const ok = await updateAppointmentStatus(app.id, 'cancelled', {}, '', { askForNote: true });
                                                if (!ok) return;
                                                showAlert('Appointment cancelled.');
                                                fetchData();
                                              } catch { showAlert('Failed to cancel appointment', 'error'); }
                                            },
                                            onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
                                          });
                                        }} className="admin-apptMenuItem admin-apptMenuItem--danger">Cancel</button>
                                      </>
                                    )}

                                    {(normalizedStatus === 'ready' || normalizedStatus === 'approved' || normalizedStatus === 'for_pickup') && (
                                      <>
                                        <button onClick={() => { setOpenActionMenuId(null); openRescheduleModal(app); }} className="admin-apptMenuItem">Reschedule Ready Date</button>
                                        <button onClick={() => { setOpenActionMenuId(null); openIncompleteModal(app); }} className="admin-apptMenuItem">Mark Incomplete</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleEditAppointmentNote(app); }} className="admin-apptMenuItem">Edit Note</button>
                                        {app.student_pickup_date && (
                                          <button onClick={() => { setOpenActionMenuId(null); handleNoShowAppointment(app.id); }} className="admin-apptMenuItem">Mark No Show</button>
                                        )}
                                        <button onClick={() => { setOpenActionMenuId(null); handleCompleteAppointment(app.id); }} className="admin-apptMenuItem">Mark Completed</button>
                                        <button onClick={() => {
                                          setOpenActionMenuId(null);
                                          setConfirmModal({
                                            show: true,
                                            message: 'Cancel this appointment?',
                                            onConfirm: async () => {
                                              setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
                                              try {
                                                const ok = await updateAppointmentStatus(app.id, 'cancelled', {}, '', { askForNote: true });
                                                if (!ok) return;
                                                showAlert('Appointment cancelled.');
                                                fetchData();
                                              } catch { showAlert('Failed to cancel appointment', 'error'); }
                                            },
                                            onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
                                          });
                                        }} className="admin-apptMenuItem admin-apptMenuItem--danger">Cancel</button>
                                      </>
                                    )}

                                    {normalizedStatus === 'incomplete' && (
                                      <>
                                        <button onClick={() => { setOpenActionMenuId(null); openIncompleteModal(app); }} className="admin-apptMenuItem">Update Incomplete</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleRejectAppointment(app.id); }} className="admin-apptMenuItem admin-apptMenuItem--danger">Reject</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleEditAppointmentNote(app); }} className="admin-apptMenuItem">Edit Note</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleCompleteAppointment(app.id); }} className="admin-apptMenuItem">Mark Completed</button>
                                        <button onClick={() => {
                                          setOpenActionMenuId(null);
                                          setConfirmModal({
                                            show: true,
                                            message: 'Cancel this appointment?',
                                            onConfirm: async () => {
                                              setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
                                              try {
                                                const ok = await updateAppointmentStatus(app.id, 'cancelled', {}, '', { askForNote: true });
                                                if (!ok) return;
                                                showAlert('Appointment cancelled.');
                                                fetchData();
                                              } catch { showAlert('Failed to cancel appointment', 'error'); }
                                            },
                                            onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
                                          });
                                        }} className="admin-apptMenuItem admin-apptMenuItem--danger">Cancel</button>
                                      </>
                                    )}

                                    {normalizedStatus === 'no_show' && (
                                      <>
                                        <button onClick={() => { setOpenActionMenuId(null); handleMarkForClaiming(app.id); }} className="admin-apptMenuItem">For Claiming (7 Days)</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleEditAppointmentNote(app); }} className="admin-apptMenuItem">Edit Note</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleRestoreAppointment(app.id); }} className="admin-apptMenuItem">Restore</button>
                                        <button onClick={() => {
                                          setOpenActionMenuId(null);
                                          setConfirmModal({
                                            show: true,
                                            message: 'Cancel this appointment?',
                                            onConfirm: async () => {
                                              setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
                                              try {
                                                const ok = await updateAppointmentStatus(app.id, 'cancelled', {}, '', { askForNote: true });
                                                if (!ok) return;
                                                showAlert('Appointment cancelled.');
                                                fetchData();
                                              } catch { showAlert('Failed to cancel appointment', 'error'); }
                                            },
                                            onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
                                          });
                                        }} className="admin-apptMenuItem admin-apptMenuItem--danger">Cancel</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleDeleteAppointment(app.id); }} className="admin-apptMenuItem admin-apptMenuItem--danger">Delete</button>
                                      </>
                                    )}

                                    {normalizedStatus === 'for_claiming' && (
                                      <>
                                        <button onClick={() => { setOpenActionMenuId(null); handleEditAppointmentNote(app); }} className="admin-apptMenuItem">Edit Note</button>
                                        {app.student_pickup_date && (
                                          <button onClick={() => { setOpenActionMenuId(null); handleNoShowAppointment(app.id); }} className="admin-apptMenuItem">Mark No Show</button>
                                        )}
                                        <button onClick={() => { setOpenActionMenuId(null); handleCompleteAppointment(app.id); }} className="admin-apptMenuItem">Mark Completed</button>
                                        <button onClick={() => {
                                          setOpenActionMenuId(null);
                                          setConfirmModal({
                                            show: true,
                                            message: 'Cancel this appointment?',
                                            onConfirm: async () => {
                                              setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
                                              try {
                                                const ok = await updateAppointmentStatus(app.id, 'cancelled', {}, '', { askForNote: true });
                                                if (!ok) return;
                                                showAlert('Appointment cancelled.');
                                                fetchData();
                                              } catch { showAlert('Failed to cancel appointment', 'error'); }
                                            },
                                            onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
                                          });
                                        }} className="admin-apptMenuItem admin-apptMenuItem--danger">Cancel</button>
                                      </>
                                    )}

                                    {normalizedStatus === 'completed' && (
                                      <>
                                        <button onClick={() => { setOpenActionMenuId(null); handleEditAppointmentNote(app); }} className="admin-apptMenuItem">Edit Note</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleReopenCompletedAppointment(app.id); }} className="admin-apptMenuItem">Reopen to Pending</button>
                                        <button onClick={() => {
                                          setOpenActionMenuId(null);
                                          setConfirmModal({
                                            show: true,
                                            message: 'Cancel this appointment?',
                                            onConfirm: async () => {
                                              setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
                                              try {
                                                const ok = await updateAppointmentStatus(app.id, 'cancelled', {}, '', { askForNote: true });
                                                if (!ok) return;
                                                showAlert('Appointment cancelled.');
                                                fetchData();
                                              } catch { showAlert('Failed to cancel appointment', 'error'); }
                                            },
                                            onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
                                          });
                                        }} className="admin-apptMenuItem admin-apptMenuItem--danger">Cancel</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleDeleteAppointment(app.id); }} className="admin-apptMenuItem admin-apptMenuItem--danger">Delete</button>
                                      </>
                                    )}

                                    {normalizedStatus === 'rejected' && (
                                      <>
                                        <button onClick={() => { setOpenActionMenuId(null); handleEditAppointmentNote(app); }} className="admin-apptMenuItem">Edit Note</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleRestoreAppointment(app.id); }} className="admin-apptMenuItem">Restore</button>
                                        <button onClick={() => {
                                          setOpenActionMenuId(null);
                                          setConfirmModal({
                                            show: true,
                                            message: 'Cancel this appointment?',
                                            onConfirm: async () => {
                                              setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null });
                                              try {
                                                const ok = await updateAppointmentStatus(app.id, 'cancelled', {}, '', { askForNote: true });
                                                if (!ok) return;
                                                showAlert('Appointment cancelled.');
                                                fetchData();
                                              } catch { showAlert('Failed to cancel appointment', 'error'); }
                                            },
                                            onCancel: () => setConfirmModal({ show: false, message: '', onConfirm: null, onCancel: null })
                                          });
                                        }} className="admin-apptMenuItem admin-apptMenuItem--danger">Cancel</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleDeleteAppointment(app.id); }} className="admin-apptMenuItem admin-apptMenuItem--danger">Delete</button>
                                      </>
                                    )}

                                    {normalizedStatus === 'cancelled' && (
                                      <>
                                        <button onClick={() => { setOpenActionMenuId(null); handleEditAppointmentNote(app); }} className="admin-apptMenuItem">Edit Note</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleRestoreAppointment(app.id); }} className="admin-apptMenuItem">Restore</button>
                                        <button onClick={() => { setOpenActionMenuId(null); handleDeleteAppointment(app.id); }} className="admin-apptMenuItem admin-apptMenuItem--danger">Delete</button>
                                      </>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            );
          })()}


           {/* ACCOUNT MANAGEMENT */}
           {activeTab === 'Account Management' && (
             <div className="admin-card" style={{maxWidth: '800px'}}>
                {/* Header */}
                <div style={{display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '24px', paddingBottom: '20px', borderBottom: '2px solid #f1f5f9'}}>
                  <div style={{width: '48px', height: '48px', background: 'linear-gradient(135deg, #4318FF, #6d28d9)', borderRadius: '14px', display: 'grid', placeItems: 'center', flexShrink: 0, boxShadow: '0 4px 14px rgba(67,24,255,0.3)'}}>
                    <UserPlus size={22} color="white" />
                  </div>
                  <div>
                    <h4 style={{margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a'}}>Account Registration</h4>
                    <p style={{margin: 0, marginTop: '3px', fontSize: '0.82rem', color: '#64748b'}}>Create new registrar, admin, or student accounts</p>
                  </div>
                </div>
                
                <form style={{display: 'flex', flexDirection: 'column', gap: '20px'}} onSubmit={handleCreateAccount}>
                  {/* Full Name */}
                  <div>
                    <label className="admin-formLabel">Full Name</label>
                    <div style={{display: 'grid', gridTemplateColumns: '1.2fr 0.8fr 1.2fr 0.6fr', gap: '10px'}}>
                      <div>
                        <input 
                          className="admin-formInput"
                          placeholder="First *"
                          value={newAccount.first_name}
                          maxLength={NAME_MAX_LENGTH}
                          onChange={(e) => updateCreateAccountNameField('first_name', e.target.value, NAME_MAX_LENGTH)}
                          required
                        />
                        <div style={{display:'flex',justifyContent:'space-between',marginTop:4,gap:8}}>
                          <span style={{fontSize:'0.73rem',color:'#ef4444'}}>{newAccountNameErrors.first_name || ''}</span>
                          <span style={{fontSize:'0.73rem',color:'#64748b'}}>{(newAccount.first_name || '').length}/{NAME_MAX_LENGTH}</span>
                        </div>
                      </div>
                      <div>
                        <input 
                          className="admin-formInput"
                          placeholder="Middle"
                          value={newAccount.middle_name}
                          maxLength={NAME_MAX_LENGTH}
                          onChange={(e) => updateCreateAccountNameField('middle_name', e.target.value, NAME_MAX_LENGTH)}
                        />
                        <div style={{display:'flex',justifyContent:'space-between',marginTop:4,gap:8}}>
                          <span style={{fontSize:'0.73rem',color:'#ef4444'}}>{newAccountNameErrors.middle_name || ''}</span>
                          <span style={{fontSize:'0.73rem',color:'#64748b'}}>{(newAccount.middle_name || '').length}/{NAME_MAX_LENGTH}</span>
                        </div>
                      </div>
                      <div>
                        <input 
                          className="admin-formInput"
                          placeholder="Last *"
                          value={newAccount.last_name}
                          maxLength={NAME_MAX_LENGTH}
                          onChange={(e) => updateCreateAccountNameField('last_name', e.target.value, NAME_MAX_LENGTH)}
                          required
                        />
                        <div style={{display:'flex',justifyContent:'space-between',marginTop:4,gap:8}}>
                          <span style={{fontSize:'0.73rem',color:'#ef4444'}}>{newAccountNameErrors.last_name || ''}</span>
                          <span style={{fontSize:'0.73rem',color:'#64748b'}}>{(newAccount.last_name || '').length}/{NAME_MAX_LENGTH}</span>
                        </div>
                      </div>
                      <div>
                        <input 
                          className="admin-formInput"
                          placeholder="Ext (Jr/Sr)"
                          value={newAccount.extension_name}
                          maxLength={EXT_MAX_LENGTH}
                          onChange={(e) => updateCreateAccountNameField('extension_name', e.target.value, EXT_MAX_LENGTH)}
                        />
                        <div style={{display:'flex',justifyContent:'space-between',marginTop:4,gap:8}}>
                          <span style={{fontSize:'0.73rem',color:'#ef4444'}}>{newAccountNameErrors.extension_name || ''}</span>
                          <span style={{fontSize:'0.73rem',color:'#64748b'}}>{(newAccount.extension_name || '').length}/{EXT_MAX_LENGTH}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Employee Number & Email */}
                  <div style={{display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '16px'}}>
                    <div>
                      <label className="admin-formLabel">
                        {newAccount.role === 'student' ? 'Student ID' : 'Employee Number'}
                      </label>
                      <input 
                        className="admin-formInput"
                        value={newAccount.employee_number}
                        readOnly
                        style={{background:'#f1f5f9', color:'#475569', cursor:'default', fontWeight:600, letterSpacing:'0.03em'}}
                      />
                    </div>
                    <div>
                      <label className="admin-formLabel">Work Email *</label>
                      <input 
                        className="admin-formInput"
                        placeholder="name@institution.edu"
                        type="email"
                        value={newAccount.email}
                        onChange={(e) => setNewAccount({...newAccount, email: e.target.value})}
                        required
                      />
                    </div>
                  </div>

                  {/* Role & Password */}
                  <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px'}}>
                    <div>
                      <label className="admin-formLabel">Role *</label>
                      <select 
                        className="admin-formInput"
                        style={{cursor: 'pointer'}}
                        value={newAccount.role}
                        onChange={(e) => setNewAccount({...newAccount, role: e.target.value})}
                      >
                        <option value="registrar">Registrar</option>
                        <option value="admin">Administrator</option>
                        <option value="student">Student</option>
                      </select>
                    </div>
                    <div>
                      <label className="admin-formLabel">Temporary Password *</label>
                      <div className="admin-pwInputWrap" style={{width:'100%'}}>
                        <input 
                          className="admin-formInput"
                          placeholder="Min 8 characters"
                          type={showPw.tempPw ? 'text' : 'password'}
                          style={{width:'100%',boxSizing:'border-box',paddingRight:'44px'}}
                          value={newAccount.password}
                          onChange={(e) => setNewAccount({...newAccount, password: e.target.value})}
                          required
                          minLength={8}
                        />
                        <button type="button" className="admin-pwEyeBtn" onClick={() => setShowPw(p => ({...p, tempPw: !p.tempPw}))}>
                          {showPw.tempPw ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Buttons */}
                  <div style={{display: 'flex', gap: '12px', paddingTop: '8px', borderTop: '1px solid #f1f5f9'}}>
                    <button 
                      type="button"
                      className="admin-clearBtn"
                      style={{flex: 1}}
                      onClick={() => {
                        setNewAccount({first_name: '', middle_name: '', last_name: '', extension_name: '', email: '', password: '', role: 'registrar', employee_number: ''});
                        setNewAccountNameErrors({});
                      }}
                    >
                      Clear
                    </button>
                    <button 
                      type="submit"
                      className="admin-createBtn"
                      style={{flex: 2, opacity: isCreatingAccount ? 0.7 : 1, cursor: isCreatingAccount ? 'not-allowed' : 'pointer'}}
                      disabled={isCreatingAccount}
                    >
                      {isCreatingAccount ? 'Creating...' : 'Create Account'}
                    </button>
                  </div>
                </form>
             </div>
          )}



          {/* AUDIT LOGS TAB */}
          {activeTab === 'My Profile' && (
            <div style={{maxWidth: '860px'}}>
              {/* HERO BANNER */}
              <div style={{borderRadius: '20px', overflow: 'hidden', boxShadow: '0 4px 20px rgba(15,23,42,0.10)', marginBottom: 20}}>
                <div style={{height: '90px', background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 40%, #4338ca 70%, #6366f1 100%)', position: 'relative'}}>
                  <div style={{position: 'absolute', top: -30, right: -30, width: 140, height: 140, borderRadius: '50%', background: 'rgba(255,255,255,0.05)'}} />
                  <div style={{position: 'absolute', top: 10, right: 60, width: 80, height: 80, borderRadius: '50%', background: 'rgba(255,255,255,0.04)'}} />
                </div>
                <div style={{backgroundColor: '#fff', padding: '0 28px 22px 28px', position: 'relative'}}>
                  <div style={{width: 76, height: 76, borderRadius: '50%', background: 'linear-gradient(135deg,#4f46e5,#7c3aed)', color: '#fff', fontSize: '1.7rem', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'absolute', top: -38, left: 28, border: '4px solid #fff', boxShadow: '0 4px 16px rgba(79,70,229,0.35)'}}>
                    {[adminProfile.first_name || currentUser?.first_name, adminProfile.last_name || currentUser?.last_name].filter(Boolean).map(n => n[0].toUpperCase()).join('') || 'A'}
                  </div>
                  <div style={{display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', paddingTop: 46, gap: 16, flexWrap: 'wrap'}}>
                    <div>
                      <h3 style={{margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a'}}>
                        {adminProfile.first_name ? `${adminProfile.first_name} ${adminProfile.middle_name ? adminProfile.middle_name + ' ' : ''}${adminProfile.last_name}${adminProfile.extension_name ? ' ' + adminProfile.extension_name : ''}`.trim() : currentUser?.first_name ? `${currentUser.first_name} ${currentUser.last_name || ''}`.trim() : 'Loading...'}
                      </h3>
                      <div style={{display: 'flex', alignItems: 'center', gap: 10, marginTop: 6}}>
                        <span style={{padding: '3px 12px', borderRadius: 999, backgroundColor: '#ede9fe', color: '#4f46e5', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em'}}>
                          {(adminProfile.role || currentUser?.role || 'admin').toUpperCase()}
                        </span>
                        <span style={{fontSize: '0.8rem', color: '#64748b'}}>{adminProfile.email || currentUser?.email || ''}</span>
                      </div>
                    </div>
                    {!isEditingProfile && (
                      <div style={{display: 'flex', gap: 10, flexShrink: 0}}>
                        <button
                          style={{display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', background: 'linear-gradient(135deg,#4318FF,#6d28d9)', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontSize: '0.84rem', width: 'auto', height: 'auto', boxShadow: '0 3px 10px rgba(99,102,241,0.3)', transition: 'all 0.2s'}}
                          onMouseEnter={e => { e.currentTarget.style.transform='translateY(-2px)'; e.currentTarget.style.boxShadow='0 6px 18px rgba(99,102,241,0.45)'; }}
                          onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)'; e.currentTarget.style.boxShadow='0 3px 10px rgba(99,102,241,0.3)'; }}
                          onClick={() => setIsEditingProfile(true)}>
                          ✎ Edit Profile
                        </button>
                        <button
                          style={{display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px', background: 'linear-gradient(135deg,#059669,#10b981)', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontSize: '0.84rem', width: 'auto', height: 'auto', boxShadow: '0 3px 10px rgba(16,185,129,0.3)', transition: 'all 0.2s'}}
                          onMouseEnter={e => { e.currentTarget.style.transform='translateY(-2px)'; e.currentTarget.style.boxShadow='0 6px 18px rgba(16,185,129,0.45)'; }}
                          onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)'; e.currentTarget.style.boxShadow='0 3px 10px rgba(16,185,129,0.3)'; }}
                          onClick={() => setShowPasswordModal(true)}>
                          🔒 Change Password
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {profileMessage && (
                <div style={{padding: '10px 15px', marginBottom: 16, borderRadius: '8px', backgroundColor: profileMessage.includes('Error') || profileMessage.includes('not') ? '#fee2e2' : '#dcfce7', color: profileMessage.includes('Error') || profileMessage.includes('not') ? '#991b1b' : '#166534', fontSize: '0.875rem', border: `1px solid ${profileMessage.includes('Error') || profileMessage.includes('not') ? '#fca5a5' : '#86efac'}`}}>{profileMessage}</div>
              )}

              {!isEditingProfile ? (
                <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16}}>
                  {/* Personal Info */}
                  <div style={{backgroundColor: '#fff', borderRadius: 16, padding: '20px 22px', boxShadow: '0 2px 10px rgba(15,23,42,0.07)', border: '1px solid rgba(148,163,184,0.1)'}}>
                    <div style={{display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16}}>
                      <div style={{width: 34, height: 34, borderRadius: 9, background: 'linear-gradient(135deg,#4338ca,#6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}><UserCircle size={15} color="#fff" /></div>
                      <div>
                        <p style={{margin: 0, fontWeight: 700, fontSize: '0.9rem', color: '#0f172a'}}>Personal Information</p>
                        <p style={{margin: 0, fontSize: '0.73rem', color: '#94a3b8'}}>Account &amp; identity</p>
                      </div>
                    </div>
                    <div style={{display: 'flex', flexDirection: 'column'}}>
                      {[
                        {label: 'Full Name', value: adminProfile.first_name ? `${adminProfile.first_name} ${adminProfile.middle_name || ''} ${adminProfile.last_name} ${adminProfile.extension_name || ''}`.trim() : '—'},
                        {label: 'Email', value: adminProfile.email || '—'},
                        {label: 'Employee No.', value: adminProfile.employee_number || '—'},
                        {label: 'Account Status', value: adminProfile.is_approved ? 'Approved ✓' : 'Pending'},
                      ].map(({label, value}, i, arr) => (
                        <div key={i} style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: i < arr.length - 1 ? '1px solid #f1f5f9' : 'none', gap: 8}}>
                          <span style={{fontSize: '0.81rem', color: '#64748b', fontWeight: 600, flexShrink: 0}}>{label}</span>
                          <span style={{fontSize: '0.84rem', color: '#0f172a', fontWeight: 700, textAlign: 'right', wordBreak: 'break-word', maxWidth: '60%'}}>{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Contact Details */}
                  <div style={{backgroundColor: '#fff', borderRadius: 16, padding: '20px 22px', boxShadow: '0 2px 10px rgba(15,23,42,0.07)', border: '1px solid rgba(148,163,184,0.1)'}}>
                    <div style={{display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16}}>
                      <div style={{width: 34, height: 34, borderRadius: 9, background: 'linear-gradient(135deg,#059669,#10b981)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}><Phone size={15} color="#fff" /></div>
                      <div>
                        <p style={{margin: 0, fontWeight: 700, fontSize: '0.9rem', color: '#0f172a'}}>Contact Details</p>
                        <p style={{margin: 0, fontSize: '0.73rem', color: '#94a3b8'}}>Editable information</p>
                      </div>
                    </div>
                    <div style={{display: 'flex', flexDirection: 'column'}}>
                      {[
                        {icon: <Phone size={13} color="#94a3b8" />, label: 'Mobile', value: adminProfile.contact_number || 'Not provided'},
                        {icon: <Calendar size={13} color="#94a3b8" />, label: 'Birthday', value: adminProfile.birthday ? new Date(adminProfile.birthday).toLocaleDateString('en-US', {year:'numeric',month:'long',day:'numeric'}) : 'Not specified'},
                        {icon: <User size={13} color="#94a3b8" />, label: 'Gender', value: adminProfile.gender || 'Not specified'},
                        {icon: <MapPin size={13} color="#94a3b8" />, label: 'Address', value: adminProfile.address || 'Not provided'},
                      ].map(({icon, label, value}, i) => (
                        <div key={i} style={{display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', padding: '9px 0', borderBottom: i < 3 ? '1px solid #f1f5f9' : 'none', gap: 8}}>
                          <span style={{display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.81rem', color: '#64748b', fontWeight: 600, flexShrink: 0}}>{icon} {label}</span>
                          <span style={{fontSize: '0.83rem', color: '#0f172a', fontWeight: 600, textAlign: 'right', maxWidth: '58%', wordBreak: 'break-word'}}>{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{backgroundColor: '#fff', borderRadius: 16, padding: '24px 26px', boxShadow: '0 2px 10px rgba(15,23,42,0.07)', border: '1px solid rgba(148,163,184,0.12)'}}>
                  <div style={{display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, paddingBottom: 16, borderBottom: '1px solid #f1f5f9'}}>
                    <div style={{width: 34, height: 34, borderRadius: 9, background: 'linear-gradient(135deg,#4338ca,#6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}><Edit3 size={15} color="#fff" /></div>
                    <div>
                      <p style={{margin: 0, fontWeight: 700, fontSize: '0.9rem', color: '#0f172a'}}>Edit Profile</p>
                      <p style={{margin: 0, fontSize: '0.73rem', color: '#94a3b8'}}>Update your contact details</p>
                    </div>
                  </div>
                  <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18}}>
                    <div>
                      <label className="admin-formLabel">Contact Number</label>
                      <input className="admin-formInput" type="tel" value={profileFormData.contact_number}
                        onChange={(e) => setProfileFormData({...profileFormData, contact_number: e.target.value.replace(/\D/g, '').slice(0, 11)})}
                        placeholder="Enter contact number" />
                      <div style={{marginTop:4,fontSize:'0.72rem',color:'#94a3b8',textAlign:'right'}}>
                        {(profileFormData.contact_number || '').length}/11 digits
                      </div>
                    </div>
                    <div>
                      <label className="admin-formLabel">Gender</label>
                      <select className="admin-formInput" style={{cursor:'pointer'}} value={profileFormData.gender}
                        onChange={(e) => setProfileFormData({...profileFormData, gender: e.target.value})}>
                        <option value="">Select gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="admin-formLabel">Birthday</label>
                      <input className="admin-formInput" type="date" value={profileFormData.birthday}
                        max={getLocalTodayYmd()}
                        onChange={(e) => setProfileFormData({...profileFormData, birthday: e.target.value})} />
                    </div>
                    <div>
                      <label className="admin-formLabel">Address</label>
                      <input className="admin-formInput" type="text" value={profileFormData.address}
                        onChange={(e) => setProfileFormData({...profileFormData, address: e.target.value})}
                        maxLength={300}
                        placeholder="Enter address" />
                      <div style={{marginTop:4,fontSize:'0.72rem',color:'#94a3b8',textAlign:'right'}}>
                        {(profileFormData.address || '').length}/300
                      </div>
                    </div>
                    <div style={{gridColumn: '1 / -1', display: 'flex', gap: 12, paddingTop: 8, borderTop: '1px solid #f1f5f9'}}>
                      <button type="button"
                        style={{flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '11px 0', background: 'linear-gradient(135deg,#1e1b4b,#4338ca)', color: '#fff', border: 'none', borderRadius: 10, fontWeight: 700, cursor: isSavingProfile ? 'not-allowed' : 'pointer', fontSize: '0.88rem', width: 'auto', height: 'auto', opacity: isSavingProfile ? 0.7 : 1, transition: 'all 0.2s'}}
                        onClick={handleSaveProfile} disabled={isSavingProfile}>
                        {isSavingProfile ? 'Saving...' : <><Save size={15} /> Save Changes</>}
                      </button>
                      <button type="button"
                        style={{flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '11px 0', background: '#f1f5f9', color: '#475569', border: 'none', borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontSize: '0.88rem', width: 'auto', height: 'auto', transition: 'all 0.2s'}}
                        onClick={() => {
                          setIsEditingProfile(false);
                          setProfileFormData({
                            contact_number: adminProfile.contact_number || '',
                            gender: adminProfile.gender || '',
                            birthday: adminProfile.birthday ? adminProfile.birthday.split('T')[0] : '',
                            address: adminProfile.address || ''
                          });
                        }}>Cancel</button>
                    </div>
                  </div>
                </div>
              )}

              {/* Change Password Modal */}
              {showPasswordModal && ReactDOM.createPortal(
                <div className="admin-modalOverlay" onClick={() => { setShowPasswordModal(false); setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); setShowPw({ current: false, newPw: false, confirm: false }); }}>
                  <div className="admin-pwModal" onClick={(e) => e.stopPropagation()}>
                    <div className="admin-pwModalHeader">
                      <h3 className="admin-pwModalTitle">Change Password</h3>
                      <button className="admin-pwCloseBtn"
                        onClick={() => { setShowPasswordModal(false); setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); setShowPw({ current: false, newPw: false, confirm: false }); }}>
                        <X size={16} />
                      </button>
                    </div>

                    <div className="admin-formGroup">
                      <label className="admin-label">Current Password</label>
                      <div style={{position:'relative',width:'100%'}}>
                        <input
                          type={showPw.current ? 'text' : 'password'}
                          className="admin-input"
                          style={{width:'100%',boxSizing:'border-box',paddingRight:'44px'}}
                          value={passwordForm.currentPassword}
                          onChange={(e) => setPasswordForm({...passwordForm, currentPassword: e.target.value})}
                          placeholder="Enter current password"
                        />
                        <button type="button" onClick={() => setShowPw(p => ({...p, current: !p.current}))}
                          style={{position:'absolute',right:'12px',top:'50%',transform:'translateY(-50%)',width:'auto',height:'auto',background:'none',border:'none',cursor:'pointer',color:'#94a3b8',display:'flex',alignItems:'center',padding:'4px',lineHeight:1,zIndex:2,margin:0}}>
                          {showPw.current ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    <div className="admin-formGroup">
                      <label className="admin-label">New Password</label>
                      <div style={{position:'relative',width:'100%'}}>
                        <input
                          type={showPw.newPw ? 'text' : 'password'}
                          className="admin-input"
                          style={{width:'100%',boxSizing:'border-box',paddingRight:'44px'}}
                          value={passwordForm.newPassword}
                          onChange={(e) => setPasswordForm({...passwordForm, newPassword: e.target.value})}
                          placeholder="Enter new password"
                        />
                        <button type="button" onClick={() => setShowPw(p => ({...p, newPw: !p.newPw}))}
                          style={{position:'absolute',right:'12px',top:'50%',transform:'translateY(-50%)',width:'auto',height:'auto',background:'none',border:'none',cursor:'pointer',color:'#94a3b8',display:'flex',alignItems:'center',padding:'4px',lineHeight:1,zIndex:2,margin:0}}>
                          {showPw.newPw ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    <div className="admin-formGroup">
                      <label className="admin-label">Confirm Password</label>
                      <div style={{position:'relative',width:'100%'}}>
                        <input
                          type={showPw.confirm ? 'text' : 'password'}
                          className="admin-input"
                          style={{width:'100%',boxSizing:'border-box',paddingRight:'44px'}}
                          value={passwordForm.confirmPassword}
                          onChange={(e) => setPasswordForm({...passwordForm, confirmPassword: e.target.value})}
                          placeholder="Confirm new password"
                        />
                        <button type="button" onClick={() => setShowPw(p => ({...p, confirm: !p.confirm}))}
                          style={{position:'absolute',right:'12px',top:'50%',transform:'translateY(-50%)',width:'auto',height:'auto',background:'none',border:'none',cursor:'pointer',color:'#94a3b8',display:'flex',alignItems:'center',padding:'4px',lineHeight:1,zIndex:2,margin:0}}>
                          {showPw.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    <div className="admin-modalFooter">
                      <button
                        onClick={() => { setShowPasswordModal(false); setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); setShowPw({ current: false, newPw: false, confirm: false }); }}
                        className="admin-declineBtn"
                      >
                        Cancel
                      </button>
                      <button onClick={handleChangePassword} className="admin-approveBtn" disabled={isChangingPassword}
                        style={{opacity: isChangingPassword ? 0.7 : 1, cursor: isChangingPassword ? 'not-allowed' : 'pointer'}}>
                        {isChangingPassword ? 'Processing...' : 'Change Password'}
                      </button>
                    </div>
                  </div>
                </div>
              , document.body)}

              {/* Password Toast */}
              {pwToast && ReactDOM.createPortal(
                <div style={{
                  position:'fixed', bottom:'32px', right:'32px', zIndex:99999,
                  background: pwToast.type === 'success' ? '#166534' : '#991b1b',
                  color:'#fff', padding:'14px 20px', borderRadius:'12px',
                  boxShadow:'0 8px 32px rgba(0,0,0,0.22)', fontSize:'0.92rem',
                  fontWeight:600, maxWidth:'340px', lineHeight:1.4,
                  display:'flex', alignItems:'center', gap:'10px',
                  animation:'slideUp 0.3s cubic-bezier(0.34,1.56,0.64,1)'
                }}>
                  <span style={{fontSize:'1.1rem'}}>{pwToast.type === 'success' ? '✓' : '✕'}</span>
                  {pwToast.message}
                </div>
              , document.body)}

              {/* Appointment action floating confirmation */}
              {apptActionToast && ReactDOM.createPortal(
                <div style={{
                  position:'fixed', bottom:'92px', right:'32px', zIndex:99998,
                  background: apptActionToast.type === 'success' ? '#0f766e' : '#b91c1c',
                  color:'#fff', padding:'14px 20px', borderRadius:'12px',
                  boxShadow:'0 8px 32px rgba(0,0,0,0.22)', fontSize:'0.92rem',
                  fontWeight:600, maxWidth:'420px', lineHeight:1.4,
                  display:'flex', alignItems:'center', gap:'10px',
                  animation:'slideUp 0.28s cubic-bezier(0.34,1.56,0.64,1)'
                }}>
                  <span style={{fontSize:'1.1rem'}}>{apptActionToast.type === 'success' ? '✓' : '✕'}</span>
                  {apptActionToast.message}
                </div>
              , document.body)}
            </div>
          )}

          {activeTab === 'Audit Logs' && (

            <div className="admin-card">
              <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16}}>
                <h4 className="admin-cardTitle">Audit Logs</h4>
                <span className="admin-badgeCount">{auditLogsTotal} total logs</span>
              </div>

              {/* Role filter tabs */}
              <div style={{display:'flex', gap:6, marginBottom:16, flexWrap:'wrap'}}>
                {[
                  { key:'all',       label:'All Logs' },
                  { key:'admin',     label:'Admin' },
                  { key:'registrar', label:'Registrar' },
                ].map(f => (
                  <button
                    key={f.key}
                    onClick={() => setLogsRoleFilter(f.key)}
                    style={{
                      width:'auto', padding:'5px 14px', borderRadius:20, fontSize:'0.78rem',
                      fontWeight:600, cursor:'pointer', border:'1.5px solid',
                      background: logsRoleFilter === f.key
                        ? (f.key === 'admin' ? '#eff6ff' : f.key === 'registrar' ? '#f0fdf4' : '#f8fafc')
                        : '#ffffff',
                      color: logsRoleFilter === f.key
                        ? (f.key === 'admin' ? '#1d4ed8' : f.key === 'registrar' ? '#166534' : '#0f172a')
                        : '#64748b',
                      borderColor: logsRoleFilter === f.key
                        ? (f.key === 'admin' ? '#93c5fd' : f.key === 'registrar' ? '#86efac' : '#cbd5e1')
                        : '#e2e8f0',
                    }}
                  >
                    {f.label}
                    {f.key !== 'all' && (
                      <span style={{marginLeft:5, opacity:0.75}}>
                        ({auditLogs.filter(l => (l.performed_by_role || 'system') === f.key).length})
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {(() => {
                const filtered = logsRoleFilter === 'all'
                  ? auditLogs
                  : auditLogs.filter(l => (l.performed_by_role || 'system') === logsRoleFilter);
                const searchedLogs = filtered.filter(log =>
                  matchesSearch(log.action, log.target, formatAuditLogTarget(log.target), log.performed_by, log.performed_by_role, log.created_at)
                );
                return searchedLogs.length === 0 ? (
                  <div className="admin-emptyState">
                    <div className="admin-emptyIcon">✓</div>
                    <p className="admin-emptyText">No audit logs found</p>
                  </div>
                ) : (
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th className="admin-th">Timestamp</th>
                        <th className="admin-th">Action</th>
                        <th className="admin-th">Target</th>
                        <th className="admin-th">Performed By</th>
                        <th className="admin-th">Role</th>
                      </tr>
                    </thead>
                    <tbody>
                      {searchedLogs.map(log => (
                        <tr key={log.id} className="admin-tr">
                          <td className="admin-td"><span className="admin-timeTag">{formatAuditLogTime(log.created_at)}</span></td>
                          <td className="admin-td">
                            <span style={{
                              backgroundColor: log.action.includes('Delete') || log.action.includes('DECLINED') || log.action.includes('SUSPENDED') || log.action.includes('REJECTED') || log.action.includes('NO_SHOW') ? '#fef2f2' : '#f0fdf4',
                              color: log.action.includes('Delete') || log.action.includes('DECLINED') || log.action.includes('SUSPENDED') || log.action.includes('REJECTED') || log.action.includes('NO_SHOW') ? '#ef4444' : '#10b981',
                            }}>
                              {log.action}
                            </span>
                          </td>
                          <td className="admin-td">{formatAuditLogTarget(log.target)}</td>
                          <td className="admin-td">
                            <span style={{fontWeight:600, color:'#374151'}}>{log.performed_by || 'System'}</span>
                          </td>
                          <td className="admin-td">
                            {(() => {
                              const role = (log.performed_by_role || 'system').toLowerCase();
                              const cfg = role === 'admin'
                                ? { bg:'#eff6ff', color:'#1d4ed8', label:'Admin' }
                                : role === 'registrar'
                                  ? { bg:'#f0fdf4', color:'#166534', label:'Registrar' }
                                  : { bg:'#f1f5f9', color:'#64748b', label:'System' };
                              return (
                                <span style={{
                                  display:'inline-block', padding:'2px 10px', borderRadius:20,
                                  fontSize:'0.72rem', fontWeight:700,
                                  backgroundColor: cfg.bg, color: cfg.color,
                                }}>
                                  {cfg.label}
                                </span>
                              );
                            })()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })()}
            </div>
          )}

        </div>
      </div>

      {studentDetail.show && (
        <div className="admin-overlay">
          <div className="admin-detailCard">
            <div className="admin-detailHeader">
              <h3 style={{margin:0}}>Student Biodata</h3>
              <button onClick={closeStudentDetail} className="admin-modalClose">✕</button>
            </div>
            <div className="admin-detailBody">
              <div className="admin-detailRow"><span className="admin-detailLabel">Name</span><span className="admin-detailValue">{studentDetail.data.first_name} {studentDetail.data.middle_name || ''} {studentDetail.data.last_name} {studentDetail.data.extension_name || ''}</span></div>
              <div className="admin-detailRow"><span className="admin-detailLabel">Student ID</span><span className="admin-detailValue">{studentDetail.data.id_number || '—'}</span></div>
              <div className="admin-detailRow"><span className="admin-detailLabel">Student Number</span><span className="admin-detailValue">{studentDetail.data.student_number || '—'}</span></div>
              <div className="admin-detailRow"><span className="admin-detailLabel">Contact</span><span className="admin-detailValue">{studentDetail.data.contact_number || '—'}</span></div>
              <div className="admin-detailRow"><span className="admin-detailLabel">Gender</span><span className="admin-detailValue">{studentDetail.data.gender || '—'}</span></div>
              <div className="admin-detailRow"><span className="admin-detailLabel">Birthday</span><span className="admin-detailValue">{formatBirthdayDisplay(studentDetail.data.birthday)}</span></div>
              <div className="admin-detailRow"><span className="admin-detailLabel">Address</span><span className="admin-detailValue">{studentDetail.data.address || '—'}</span></div>
            </div>
          </div>
        </div>
      )}

      {/* USER BIODATA MODAL */}
      {selectedUser && (
        <div className="admin-overlay">
          <div style={{maxWidth: editingUser === selectedUser.id ? '600px' : '400px'}}>
            <div className="admin-detailHeader">
              <h3 style={{margin:0}}>User Biodata</h3>
              <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
                {editingUser !== selectedUser.id && (
                  <button 
                    onClick={() => openEditUser(selectedUser)}
                    className="admin-editBtn"
                  >
                    Edit
                  </button>
                )}
                <button onClick={closeUserDetail} className="admin-modalClose">✕</button>
              </div>
            </div>

            {editingUser === selectedUser.id ? (
              // EDIT MODE
              <div style={{padding: '20px'}}>
                <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px'}}>
                  <div>
                    <label className="admin-formLabel">First Name</label>
                    <input
                      className="admin-formInput"
                      type="text"
                      maxLength={NAME_MAX_LENGTH}
                      value={editingUserData.first_name}
                      onChange={(e) => updateEditUserNameField('first_name', e.target.value, NAME_MAX_LENGTH)}
                    />
                    <div style={{display:'flex',justifyContent:'space-between',marginTop:4,gap:8}}>
                      <span style={{fontSize:'0.73rem',color:'#ef4444'}}>{editingUserNameErrors.first_name || ''}</span>
                      <span style={{fontSize:'0.73rem',color:'#64748b'}}>{(editingUserData.first_name || '').length}/{NAME_MAX_LENGTH}</span>
                    </div>
                  </div>
                  <div>
                    <label className="admin-formLabel">Middle Name</label>
                    <input
                      className="admin-formInput"
                      type="text"
                      maxLength={NAME_MAX_LENGTH}
                      value={editingUserData.middle_name}
                      onChange={(e) => updateEditUserNameField('middle_name', e.target.value, NAME_MAX_LENGTH)}
                    />
                    <div style={{display:'flex',justifyContent:'space-between',marginTop:4,gap:8}}>
                      <span style={{fontSize:'0.73rem',color:'#ef4444'}}>{editingUserNameErrors.middle_name || ''}</span>
                      <span style={{fontSize:'0.73rem',color:'#64748b'}}>{(editingUserData.middle_name || '').length}/{NAME_MAX_LENGTH}</span>
                    </div>
                  </div>
                  <div>
                    <label className="admin-formLabel">Last Name</label>
                    <input
                      className="admin-formInput"
                      type="text"
                      maxLength={NAME_MAX_LENGTH}
                      value={editingUserData.last_name}
                      onChange={(e) => updateEditUserNameField('last_name', e.target.value, NAME_MAX_LENGTH)}
                    />
                    <div style={{display:'flex',justifyContent:'space-between',marginTop:4,gap:8}}>
                      <span style={{fontSize:'0.73rem',color:'#ef4444'}}>{editingUserNameErrors.last_name || ''}</span>
                      <span style={{fontSize:'0.73rem',color:'#64748b'}}>{(editingUserData.last_name || '').length}/{NAME_MAX_LENGTH}</span>
                    </div>
                  </div>
                  <div>
                    <label className="admin-formLabel">Extension (Jr./Sr.)</label>
                    <input
                      className="admin-formInput"
                      type="text"
                      maxLength={EXT_MAX_LENGTH}
                      value={editingUserData.extension_name}
                      onChange={(e) => updateEditUserNameField('extension_name', e.target.value, EXT_MAX_LENGTH)}
                      placeholder="Jr., Sr., etc."
                    />
                    <div style={{display:'flex',justifyContent:'space-between',marginTop:4,gap:8}}>
                      <span style={{fontSize:'0.73rem',color:'#ef4444'}}>{editingUserNameErrors.extension_name || ''}</span>
                      <span style={{fontSize:'0.73rem',color:'#64748b'}}>{(editingUserData.extension_name || '').length}/{EXT_MAX_LENGTH}</span>
                    </div>
                  </div>
                  <div style={{gridColumn: '1 / -1'}}>
                    <label className="admin-formLabel">Email</label>
                    <input
                      className="admin-formInput"
                      type="email"
                      value={editingUserData.email}
                      onChange={(e) => setEditingUserData({...editingUserData, email: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="admin-formLabel">Contact Number</label>
                    <input
                      className="admin-formInput"
                      type="tel"
                      value={editingUserData.contact_number}
                      onChange={(e) => setEditingUserData({...editingUserData, contact_number: e.target.value})}
                    />
                  </div>
                  <div>
                    <label className="admin-formLabel">Gender</label>
                    <select
                      className="admin-formInput"
                      value={editingUserData.gender}
                      onChange={(e) => setEditingUserData({...editingUserData, gender: e.target.value})}
                      style={{cursor: 'pointer'}}
                    >
                      <option value="">Select gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="admin-formLabel">Birthday</label>
                    <input
                      className="admin-formInput"
                      type="date"
                      max={getLocalTodayYmd()}
                      value={toDateInputValue(editingUserData.birthday)}
                      onChange={(e) => setEditingUserData({...editingUserData, birthday: e.target.value})}
                    />
                  </div>
                  <div style={{gridColumn: '1 / -1'}}>
                    <label className="admin-formLabel">Address</label>
                    <input
                      className="admin-formInput"
                      type="text"
                      value={editingUserData.address}
                      onChange={(e) => setEditingUserData({...editingUserData, address: e.target.value})}
                    />
                  </div>
                  <div style={{gridColumn: '1 / -1', borderTop: '1px dashed #e2e8f0', paddingTop: '12px'}}>
                    <label className="admin-formLabel">Force Set Password <span style={{fontWeight: 400, color: '#94a3b8'}}>(leave blank to keep unchanged)</span></label>
                    <div className="admin-pwInputWrap">
                      <input
                        className="admin-formInput"
                        type={showPw.forceReset ? 'text' : 'password'}
                        value={editingUserData.new_password}
                        onChange={(e) => setEditingUserData({...editingUserData, new_password: e.target.value})}
                        placeholder="New password for this user"
                        autoComplete="new-password"
                        style={{paddingRight: '44px'}}
                      />
                      <button
                        type="button"
                        className="admin-pwEyeBtn"
                        onClick={() => setShowPw(p => ({...p, forceReset: !p.forceReset}))}
                      >
                        {showPw.forceReset ? <EyeOff size={16}/> : <Eye size={16}/>}
                      </button>
                    </div>
                  </div>
                </div>

                <div style={{display: 'flex', gap: '10px', paddingTop: '8px', borderTop: '1px solid #f1f5f9'}}>
                  <button
                    onClick={closeEditUser}
                    className="admin-clearBtn"
                    style={{flex: 1}}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleSaveUserEdit(selectedUser.id)}
                    disabled={isSavingUser}
                    className="admin-createBtn"
                    style={{flex: 2, opacity: isSavingUser ? 0.6 : 1, cursor: isSavingUser ? 'not-allowed' : 'pointer'}}
                  >
                    {isSavingUser ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            ) : (
              // VIEW MODE
              <div className="admin-detailBody">
                <div className="admin-detailRow"><span className="admin-detailLabel">ID</span><span className="admin-detailValue">{selectedUser.id}</span></div>
                <div className="admin-detailRow"><span className="admin-detailLabel">Name</span><span className="admin-detailValue">{selectedUser.first_name} {selectedUser.middle_name || ''} {selectedUser.last_name} {selectedUser.extension_name || ''}</span></div>
                <div className="admin-detailRow"><span className="admin-detailLabel">Email</span><span className="admin-detailValue">{selectedUser.email || '—'}</span></div>
                <div className="admin-detailRow"><span className="admin-detailLabel">ID Number</span><span className="admin-detailValue">{selectedUser.id_number || '—'}</span></div>
                <div className="admin-detailRow"><span className="admin-detailLabel">Employee Number</span><span className="admin-detailValue">{selectedUser.employee_number || '—'}</span></div>
                <div className="admin-detailRow"><span className="admin-detailLabel">Role</span><span className="admin-detailValue">{selectedUser.role?.toUpperCase()}</span></div>
                <div className="admin-detailRow"><span className="admin-detailLabel">Status</span><span className="admin-detailValue">{selectedUser.is_approved ? 'APPROVED' : 'PENDING'}</span></div>
                <div className="admin-detailRow"><span className="admin-detailLabel">Contact</span><span className="admin-detailValue">{selectedUser.contact_number || '—'}</span></div>
                <div className="admin-detailRow"><span className="admin-detailLabel">Gender</span><span className="admin-detailValue">{selectedUser.gender || '—'}</span></div>
                <div className="admin-detailRow"><span className="admin-detailLabel">Birthday</span><span className="admin-detailValue">{formatBirthdayDisplay(selectedUser.birthday)}</span></div>
                <div className="admin-detailRow"><span className="admin-detailLabel">Address</span><span className="admin-detailValue">{selectedUser.address || '—'}</span></div>
                <div className="admin-detailRow"><span className="admin-detailLabel">Created At</span><span className="admin-detailValue">{selectedUser.created_at ? new Date(selectedUser.created_at).toLocaleString() : '—'}</span></div>
              </div>
            )}


          </div>
        </div>
      )}


      {/* APPROVE APPOINTMENT MODAL */}
      {approveModal.show && (
        <div className="admin-overlay">
          <div className="admin-approveModalWrap">
            <div className="admin-detailHeader">
              <h3 style={{margin:0}}>Approve Appointment</h3>
              <button onClick={closeApproveModal} className="admin-modalClose">✕</button>
            </div>
            <div className="admin-approveModalBody">
              <div className="admin-approveSummary">
                <div><strong>Student:</strong> {approveModal.appointment?.username || 'N/A'}</div>
                <div><strong>Document:</strong> {approveModal.appointment?.purpose || 'N/A'}</div>
              </div>

              <div className="admin-approveField">
                <label className="admin-approveLabel">Document Ready Date</label>
                <input 
                  type="date" 
                  value={selectedDate}
                  onChange={handleDateChange}
                  className="admin-approveDateInput"
                  min={getLocalTodayYmd()}
                />
                <p className="admin-approveHint">
                  The student will be notified that their document will be ready on this date.
                </p>
              </div>

              <div className="admin-approveModalActions">
                <button 
                  onClick={closeApproveModal}
                  className="admin-approveCancelBtn"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleApproveAppointment}
                  disabled={!selectedDate}
                  className="admin-approveSubmitBtn"
                >
                  Confirm Approval
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RESCHEDULE APPOINTMENT MODAL */}
      {rescheduleModal.show && (
        <div className="admin-overlay">
          <div className="admin-approveModalWrap">
            <div className="admin-detailHeader">
              <h3 style={{margin:0}}>Reschedule Appointment</h3>
              <button onClick={closeRescheduleModal} className="admin-modalClose">✕</button>
            </div>
            <div className="admin-approveModalBody">
              <div className="admin-approveSummary">
                <div><strong>Student:</strong> {rescheduleModal.appointment?.username || 'N/A'}</div>
                <div><strong>Document:</strong> {rescheduleModal.appointment?.purpose || 'N/A'}</div>
              </div>
              
              <div className="admin-approveField">
                <label className="admin-approveLabel">New Ready Date</label>
                <input 
                  type="date" 
                  value={rescheduleDate}
                  onChange={handleRescheduleDateChange}
                  className="admin-approveDateInput"
                  min={getLocalTodayYmd()}
                />
              </div>

              <div className="admin-approveModalActions">
                <button 
                  onClick={closeRescheduleModal}
                  className="admin-approveCancelBtn"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleRescheduleAppointment}
                  disabled={!rescheduleDate}
                  className="admin-approveSubmitBtn"
                >
                  Confirm Reschedule
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* INCOMPLETE REQUIREMENTS MODAL */}
      {incompleteModal.show && (
        <div className="admin-overlay">
          <div className="admin-approveModalWrap" style={{maxHeight: '90vh', overflowY: 'auto'}}>
            <div className="admin-detailHeader" style={{background: 'linear-gradient(135deg, #b45309, #d97706)'}}>
              <h3 style={{margin: 0, color: '#fff'}}>⚠️ Incomplete Requirements</h3>
              <button onClick={closeIncompleteModal} className="admin-modalClose">✕</button>
            </div>
            <div className="admin-approveModalBody">
              <div style={{background: '#fef3c7', border: '1px solid #fcd34d', borderRadius: '8px', padding: '12px 16px', fontSize: '0.85rem', color: '#92400e'}}>
                <strong>Student:</strong> {incompleteModal.appointment?.username}<br/>
                <strong>Document:</strong> {incompleteModal.appointment?.purpose}
              </div>

              <p style={{fontWeight: 600, marginBottom: '8px', color: '#1e293b', fontSize: '0.82rem'}}>Select missing / incomplete requirements:</p>
              <div style={{display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px'}}>
                {MISSING_OPTIONS.map(opt => (
                  <label key={opt} style={{display: 'flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '99px', border: `1px solid ${missingItems.includes(opt) ? '#fcd34d' : '#e2e8f0'}`, background: missingItems.includes(opt) ? '#fef3c7' : '#f8fafc', cursor: 'pointer', fontSize: '0.76rem', fontWeight: missingItems.includes(opt) ? 700 : 400, whiteSpace: 'nowrap', userSelect: 'none'}}>
                    <input type="checkbox" checked={missingItems.includes(opt)} onChange={() => toggleMissingItem(opt)} style={{accentColor: '#b45309', width: 11, height: 11}} />
                    {opt}
                  </label>
                ))}
              </div>

              <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginBottom: '10px'}}>
                <div style={{flex: 1}}>
                  <label style={{display: 'block', marginBottom: '4px', fontSize: '0.76rem', fontWeight: 600, color: '#475569'}}>Other (specify):</label>
                  <input type="text" placeholder="e.g. Signed parent consent..." value={customMissing} onChange={e => setCustomMissing(e.target.value)} style={{width: '100%', boxSizing: 'border-box', padding: '6px 10px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.8rem'}} />
                </div>
                <div style={{flex: 1}}>
                  <label style={{display: 'block', marginBottom: '4px', fontSize: '0.76rem', fontWeight: 600, color: '#475569'}}>Return-by date:</label>
                  <input type="date" value={returnByDate} onChange={e => setReturnByDate(e.target.value)} style={{width: '100%', boxSizing: 'border-box', padding: '6px 10px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.8rem'}} min={getLocalTodayYmd()} />
                </div>
              </div>
              <p style={{fontSize: '0.72rem', color: '#94a3b8', marginBottom: '14px', marginTop: 0}}>Appointment stays open — no rebooking needed.</p>

              <div className="admin-approveModalActions" style={{marginTop: 0}}>
                <button onClick={closeIncompleteModal} className="admin-approveCancelBtn">Cancel</button>
                <button
                  onClick={handleMarkIncomplete}
                  className="admin-approveSubmitBtn"
                  style={{background: 'linear-gradient(135deg, #b45309, #d97706)'}}
                >⚠ Mark as Incomplete &amp; Notify Student</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// COMPONENT: STAT CARD
const StatCard = ({ title, value, sub, icon, color = '#1e293b' }) => (
  <div className="admin-statCard">
    <div className="admin-statInfo">
      <span className="admin-statTitle">{title}</span>
      <h2 style={{color}}>{value}</h2>
      <span className="admin-subText">{sub}</span>
    </div>
    <div className="admin-statIcon">{icon}</div>
  </div>
);



const modalStyles = {
  overlay: { position: 'fixed', inset: 0, backgroundColor: 'rgba(11, 20, 55, 0.6)', backdropFilter: 'blur(4px)', display: 'grid', placeItems: 'center', zIndex: 9999 },
  box: { backgroundColor: 'white', padding: '24px', borderRadius: '16px', textAlign: 'center', width: '280px' },
  icon: { width: '48px', height: '48px', backgroundColor: '#F4F7FE', borderRadius: '50%', display: 'grid', placeItems: 'center', margin: '0 auto 16px', fontSize: '1.25rem', fontWeight: 'bold' },
  text: { fontSize: '0.95rem', fontWeight: '700', color: '#2B3674', marginBottom: '20px' },
  okBtn: { width: '100%', padding: '10px', backgroundColor: '#2B3674', color: 'white', border: 'none', borderRadius: '10px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }

};


export default AdminPanel;