import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell 
} from 'recharts';
import {
  Users, Clock, CheckCircle, XCircle, Search,
  Edit3, Calendar, FileText, Download, Activity,
  LogOut, PieChart, Menu, X, ChevronLeft, User, Eye, EyeOff
} from 'lucide-react';
import { Bell } from 'lucide-react';
import useDashboardViewModel from '../hooks/useDashboardViewModel';
import { API_BASE } from '../config/api';
import './Dashboard.css';

const RegistrarPanel = () => {
  const {
    appointments,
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
  const [editingApp, setEditingApp] = useState(null);
  const [editForm, setEditForm] = useState({ purpose: '', ready_date: '', admin_comment: '', isNewApproval: false });
  const [rejectModal, setRejectModal] = useState({ show: false, app: null });
  const [rejectReason, setRejectReason] = useState('');
  const [doneModal, setDoneModal] = useState({ show: false, app: null });
  const [noShowModal, setNoShowModal] = useState({ show: false, app: null });
  const [noShowReason, setNoShowReason] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 1024);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 1024);
  const [studentModal, setStudentModal] = useState({ show: false, student: null });
  const [activeNav, setActiveNav] = useState(initialActiveNav);
  const [students, setStudents] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [signOutModal, setSignOutModal] = useState({ show: false });
  const [currentUserProfile, setCurrentUserProfile] = useState(currentUser && Object.keys(currentUser).length > 0 ? currentUser : null);

  // Weekend helpers
  const isWeekend = (dateStr) => {
    if (!dateStr) return false;
    const day = new Date(dateStr + 'T00:00:00').getDay();
    return day === 0 || day === 6;
  };
  const getTodayStr = () => new Date().toISOString().split('T')[0];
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
  const getTomorrowStr = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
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

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 1024;
      setIsMobile(mobile);
      if (!mobile) setSidebarOpen(true);
      else setSidebarOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    fetchAppointments();
    const interval = setInterval(() => fetchAppointments(), 5000);
    return () => clearInterval(interval);
  }, [fetchAppointments]);

  useEffect(() => {
    const loadStudents = async () => {
      try {
        console.log('Loading all users...');
        const res = await fetch(`${API_BASE}/auth/users`);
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
  }, [activeNav]);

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
        const res = await fetch(`${API_BASE}/auth/users`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
          }
        });
        if (res.ok) {
          const data = await res.json();
          if (data.data && data.data.length > 0) {
            const currentLoggedInUser = data.data.find(user => user.email === currentUser?.email) || data.data[0];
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
  }, [currentUser?.email]);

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
          contact_number: profileFormData.contact_number,
          gender: profileFormData.gender,
          birthday: profileFormData.birthday,
          address: profileFormData.address
        })
      });
      const data = await res.json();
      if (data.success) {
        setProfileMessage({ type: 'success', text: 'Profile updated successfully!' });
        setCurrentUserProfile(prev => ({...prev, ...profileFormData}));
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





  const formatDate = (dateString) => {
    if (!dateString) return '--';
    return new Date(dateString).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };
  const openEditModal = (app) => {
    setEditingApp(app);
    setEditForm({
      purpose: app.purpose,
      ready_date: app.ready_date ? new Date(app.ready_date).toISOString().split('T')[0] : '',
      admin_comment: app.admin_comment || '',
      isNewApproval: false
    });
  };

  const isRegistrarProfileComplete = () => {
    const profile = currentUserProfile || currentUser || {};
    return !!(
      String(profile.contact_number || '').trim() &&
      String(profile.gender || '').trim() &&
      profile.birthday &&
      String(profile.address || '').trim()
    );
  };

  const ensureRegistrarProfileCompleteForProcessing = () => {
    if (isRegistrarProfileComplete()) return true;
    window.alert('Please complete your profile first (contact number, gender, birthday, address) before processing requests.');
    setActiveNav('Profile');
    return false;
  };

  const openApproveModal = (app) => {
    if (!ensureRegistrarProfileCompleteForProcessing()) return;
    setEditingApp(app);
    setEditForm({
      purpose: app.purpose,
      ready_date: getTomorrowStr(),
      admin_comment: "Please bring your Student ID and current COR.",
      isNewApproval: true,
    });
  };

  const openRejectModal = (app) => {
    if (!ensureRegistrarProfileCompleteForProcessing()) return;
    setRejectModal({ show: true, app });
    setRejectReason('');
  };

  const handleReject = async () => {
    if (!ensureRegistrarProfileCompleteForProcessing()) return;
    const success = await updateStatus(rejectModal.app.id, 'rejected', {
      admin_comment: rejectReason
    });
    if (success) {
      setRejectModal({ show: false, app: null });
      setRejectReason('');
    }
  };

  const openDoneModal = (app) => {
    if (!ensureRegistrarProfileCompleteForProcessing()) return;
    setDoneModal({ show: true, app });
  };

  const handleDone = async () => {
    const success = await updateStatus(doneModal.app.id, 'completed', {
      admin_comment: 'Document claimed successfully after face-to-face process.'
    });
    if (success) {
      setDoneModal({ show: false, app: null });
    }
  };

  const openNoShowModal = (app) => {
    if (!ensureRegistrarProfileCompleteForProcessing()) return;
    setNoShowModal({ show: true, app });
    setNoShowReason('');
  };

  const handleNoShow = async () => {
    const success = await updateStatus(noShowModal.app.id, 'no_show', {
      admin_comment: `No-show: ${noShowReason || 'Student did not appear for face-to-face process.'}`
    });
    if (success) {
      setNoShowModal({ show: false, app: null });
      setNoShowReason('');
    }
  };

  const handleSaveEdit = async () => {
    if (!ensureRegistrarProfileCompleteForProcessing()) return;
    // When approving a new request, skip 'approved' and go straight to 'ready'.
    // Also auto-set student_pickup_date = ready_date so the student never needs
    // to manually book a pickup date — that double-booking step is eliminated.
    const targetStatus = editForm.isNewApproval ? 'ready' : editingApp.status;

    if (editForm.ready_date) {
      const todayDate = new Date();
      todayDate.setHours(0, 0, 0, 0);
      const picked = new Date(`${editForm.ready_date}T00:00:00`);
      if (picked <= todayDate) {
        window.alert('Invalid availability date. Please choose a future date (after today).');
        return;
      }
    }

    // Detect if the availability date changed (for notification purposes only)
    const originalDate = editingApp.ready_date
      ? new Date(editingApp.ready_date).toISOString().split('T')[0]
      : '';
    const dateChanged = editForm.ready_date && editForm.ready_date !== originalDate;

    const success = await updateStatus(editingApp.id, targetStatus, {
      purpose: editForm.purpose,
      ready_date: editForm.ready_date,
      admin_comment: editForm.admin_comment,
      // On approval, auto-fill the student's pickup date with the availability date
      ...(editForm.isNewApproval && editForm.ready_date && {
        student_pickup_date: editForm.ready_date,
      }),
    });

    if (success) {
      // Push a notification so the student is informed when availability date changes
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
          window.dispatchEvent(new CustomEvent('notifications-updated', { detail: updated }));
        } catch (e) { /* silent */ }
      }
      setEditingApp(null);
    }
  };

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

  const filteredAppointments = useMemo(() => {
    // Helper: convert "2:30 PM" → minutes since midnight for sorting
    const timeToMinutes = (t) => {
      if (!t) return 0;
      const [time, period] = t.split(' ');
      const [h, m] = time.split(':').map(Number);
      const hours = period === 'PM' && h !== 12 ? h + 12 : period === 'AM' && h === 12 ? 0 : h;
      return hours * 60 + (m || 0);
    };

    const filtered = appointments.filter(app =>
      app.display_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      app.id.toString().includes(searchTerm)
    );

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
  }, [appointments, searchTerm]);


  const filteredStudents = useMemo(() => {
    // Show all users (all roles)
    const q = studentSearchTerm.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) => {
      const fullName = `${s.first_name || ''} ${s.middle_name || ''} ${s.last_name || ''} ${s.extension_name || ''}`.toLowerCase();
      return (
        fullName.includes(q) ||
        String(s.id_number || '').toLowerCase().includes(q) ||
        String(s.student_number || '').toLowerCase().includes(q) ||
        String(s.email || '').toLowerCase().includes(q) ||
        String(s.role || '').toLowerCase().includes(q)
      );
    });
  }, [students, studentSearchTerm]);



  const exportToCSV = () => {
    const headers = ['ID','Student','Document','Status','Booked Date','Booked Time','Available Date',"Registrar's Note"];
    const rows = appointments.map(a => [
      a.id,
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

  const statsData = useMemo(() => {
    const counts = {
      pending: appointments.filter(a => a.status === 'pending').length,
      approved: appointments.filter(a => a.status === 'approved' || a.status === 'ready').length,
      rejected: appointments.filter(a => a.status === 'rejected').length,
      completed: appointments.filter(a => a.status === 'completed').length,
    };
    return [
      { name: 'Pending', value: counts.pending, color: '#f59e0b', icon: <Clock size={18}/> },
      { name: 'Approved', value: counts.approved, color: '#10b981', icon: <CheckCircle size={18}/> },
      { name: 'Rejected', value: counts.rejected, color: '#ef4444', icon: <XCircle size={18}/> },
      { name: 'Done', value: counts.completed, color: '#6366f1', icon: <Users size={18}/> },
    ];
  }, [appointments]);

  return (
    <div className="dashboard-layout">
      {isMobile && sidebarOpen && (
        <div className="dashboard-sidebarOverlay" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className="dashboard-sidebar" style={{
        width: isMobile ? '270px' : (sidebarCollapsed ? '80px' : '270px'),
        transform: isMobile ? (sidebarOpen ? 'translateX(0)' : 'translateX(-100%)') : 'translateX(0)',
        position: isMobile ? 'fixed' : 'relative',
        zIndex: 1001,
        display: (isMobile || sidebarOpen) ? 'flex' : 'none'
      }}>
        <div className="dashboard-sidebarBrand" style={{flexDirection: 'column', alignItems: 'center', padding: '22px 16px 18px', gap: 8}}>
          <img src="/logo.png" alt="DigiReg Logo" style={{width: '95px', height: '95px', objectFit: 'contain'}} />
          {!sidebarCollapsed && (
            <div className="dashboard-navGroupLabel" style={{textAlign: 'center', padding: '0'}}>Registrar Panel</div>
          )}
          {isMobile && (
            <button onClick={() => setSidebarOpen(false)} className="dashboard-closeBtn" style={{position: 'absolute', top: 12, right: 12}}>
              <X size={20} />
            </button>
          )}
        </div>

        <nav className="dashboard-sidebarNav">
          <div style={{display: sidebarCollapsed ? "none" : "block"}} className="dashboard-navGroupLabel">Menu</div>
          <div className={activeNav === 'Dashboard' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Dashboard')}><PieChart size={18} /> {!sidebarCollapsed && 'Dashboard'}</div>
          <div className={activeNav === 'Accounts' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Accounts')}><Users size={18} /> {!sidebarCollapsed && 'Accounts'}</div>

          <div className={activeNav === 'Reports' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Reports')}><FileText size={18} /> {!sidebarCollapsed && 'Reports'}</div>
          <div className={activeNav === 'Profile' ? "dashboard-navItemActive" : "dashboard-navItem"} onClick={() => setActiveNav('Profile')}><User size={18} /> {!sidebarCollapsed && 'My Profile'}</div>


          <div style={{marginTop: 'auto'}}>
            <div className="dashboard-navItemLogout" onClick={() => setSignOutModal({ show: true })}>
              <LogOut size={18} /> Sign Out
            </div>
          </div>

        </nav>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topBar">
          <div className="dashboard-topBarLeft">
            <button onClick={() => isMobile ? setSidebarOpen(!sidebarOpen) : setSidebarCollapsed(!sidebarCollapsed)} className="dashboard-menuToggle">
              {isMobile ? <Menu size={20} /> : (sidebarCollapsed ? <Menu size={20} /> : <ChevronLeft size={20} />)}
            </button>
            <div>
              <h2 className="dashboard-welcomeText">System Overview</h2>
              <p className="dashboard-subText">Manage appointments and student credentials</p>
            </div>
          </div>
          <div className="dashboard-searchContainer">
            <Search size={18} color="#94a3b8" />
            <input
              type="text"
              placeholder={activeNav === 'Accounts' ? "Search ID, name, or email..." : "Search appointment ID or name..."}
              className="dashboard-searchInput"
              value={activeNav === 'Accounts' ? studentSearchTerm : searchTerm}
              onChange={(e) => (activeNav === 'Accounts' ? setStudentSearchTerm(e.target.value) : setSearchTerm(e.target.value))}
            />
          </div>

          <div style={{position: 'relative', marginLeft: 12}}>
            <button onClick={toggleNotif} style={{background: 'transparent', border: 'none', cursor: 'pointer', color: '#0f172a'}} aria-label="Notifications">
              <Bell size={18} />
              {unread > 0 && <span style={{position: 'absolute', top: -6, right: -6, backgroundColor: '#ef4444', color: '#fff', borderRadius: 999, padding: '2px 6px', fontSize: '0.65rem', fontWeight: 700}}>{unread}</span>}
            </button>
            {notifOpen && (
              <div style={{position: 'absolute', right: 0, top: 34, width: 320, backgroundColor: '#fff', border: '1px solid rgba(148,163,184,0.18)', borderRadius: 12, boxShadow: '0 12px 30px rgba(2,6,23,0.12)', zIndex: 1500}}>
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'12px 14px',borderBottom:'1px solid #e2e8f0',backgroundColor:'#f8fafc',color:'#0f172a',fontWeight:700}}>
                  <div style={{display:'flex',alignItems:'center',gap:6}}><Bell size={14}/> Notifications {unread > 0 && <span style={{backgroundColor:'#ef4444',color:'#fff',borderRadius:999,padding:'1px 6px',fontSize:'0.65rem',fontWeight:700}}>{unread}</span>}</div>
                  <button onClick={handleClearNotifications} style={{background:'transparent',border:'none',color:'#ef4444',cursor:'pointer',fontWeight:700,fontSize:'0.78rem'}}>Clear</button>
                </div>
                <div style={{maxHeight: 260, overflowY: 'auto'}}>
                  {notifications.length === 0 ? (
                    <div style={{padding: 16, color: '#64748b'}}>No notifications</div>
                  ) : (
                    notifications.map(n => (
                      <div key={n.id} style={{padding: 12, borderBottom: '1px solid rgba(148,163,184,0.06)', color: '#0f172a', display: 'flex', justifyContent: 'space-between', gap: 8}}>
                        <div style={{fontSize: '0.9rem'}}>{n.msg}</div>
                        <div style={{fontSize: '0.75rem', color: '#94a3b8'}}>{new Date(n.time).toLocaleTimeString()}</div>
                      </div>
                    ))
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
                        <td className="dashboard-td"><strong>{s.id_number || s.employee_number || 'â€”'}</strong></td>
                        <td className="dashboard-td">
                          <div className="dashboard-primaryText">
                            {s.first_name} {s.middle_name} {s.last_name}{s.extension_name ? ' ' + s.extension_name : ''}
                          </div>
                          <div className="dashboard-subText">{s.role?.toUpperCase() || 'â€”'}</div>
                        </td>
                        <td className="dashboard-td">
                          <div className="dashboard-subText">{s.email}</div>
                          <div className="dashboard-subText">{s.contact_number || 'â€”'}</div>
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
          {activeNav === 'Dashboard' && (

          <>
          <div className="dashboard-statsGrid">
            <div className="dashboard-chartSection">
              <div className="dashboard-cardHeader"><h3 className="dashboard-cardTitle">Live Analytics</h3></div>
              <div style={{ height: '200px', marginTop: '15px', minHeight: '200px', minWidth: '300px' }}>
                <ResponsiveContainer width="100%" height="100%" minWidth={300} minHeight={200}>
                  <BarChart data={statsData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="name" fontSize={11} axisLine={false} tickLine={false} />
                    <YAxis fontSize={11} axisLine={false} tickLine={false} />
                    <Tooltip cursor={{fill: '#f8fafc'}} contentclassName="dashboard-tooltip" />
                    <Bar dataKey="value" radius={[6, 6, 0, 0]} barSize={45}>
                      {statsData.map((entry, index) => <Cell key={index} fill={entry.color} fillOpacity={0.8} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="dashboard-miniCardsGrid">
              {statsData.map((stat) => (
                <div key={stat.name} className="dashboard-statCard">
                  <div style={{color: stat.color, backgroundColor: `${stat.color}15`}}>
                    {stat.icon}
                  </div>
                  <div>
                    <div className="dashboard-statName">{stat.name}</div>
                    <div className="dashboard-statValue">{stat.value}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="dashboard-tableSection">
            <div className="dashboard-tableHeader">
              <h3 className="dashboard-cardTitle">Appointment Requests</h3>
              <div style={{display:'flex', alignItems:'center', gap:'12px', flexWrap:'wrap', marginTop:'6px'}}>
                <span style={{display:'flex', alignItems:'center', gap:'5px', fontSize:'0.78rem', color:'#15803d'}}>
                  <span style={{width:10, height:10, borderRadius:99, background:'#10b981', display:'inline-block'}}></span>
                  Pickup scheduled
                </span>
                <span style={{display:'flex', alignItems:'center', gap:'5px', fontSize:'0.78rem', color:'#c2410c'}}>
                  <span style={{width:10, height:10, borderRadius:99, background:'#f97316', display:'inline-block'}}></span>
                  Urgent (today / tomorrow)
                </span>
              </div>
            </div>
            <div style={{overflowX: 'auto'}}>
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th className="dashboard-th">ID</th>
                    <th className="dashboard-th">Student Information</th>
                    <th className="dashboard-th">Schedule</th>
                    <th className="dashboard-th">Status</th>
                    <th className="dashboard-th">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAppointments.map((app, index) => {
                    const doneStatuses = new Set(['completed', 'cancelled', 'rejected', 'no_show']);
                    const isScheduled = !!app.student_pickup_date && !doneStatuses.has(app.status);
                    const pickupMs = isScheduled ? new Date(app.student_pickup_date).setHours(0,0,0,0) : null;
                    const todayMs = new Date().setHours(0,0,0,0);
                    const isOverdue = isScheduled && pickupMs < todayMs;  // past pickup date
                    const isUrgent = isScheduled && !isOverdue && (pickupMs - todayMs) <= 86400000; // ≤1 day away, not yet past
                    const priorityRank = isScheduled
                      ? filteredAppointments.filter(a => !!a.student_pickup_date && !doneStatuses.has(a.status)).indexOf(app) + 1
                      : null;
                    return (
                    <tr key={app.id} className="dashboard-tr" style={{
                      background: isOverdue ? '#fef2f2' : isUrgent ? '#fff7ed' : isScheduled ? '#f0fdf4' : undefined,
                      borderLeft: isOverdue ? '4px solid #ef4444' : isUrgent ? '4px solid #f97316' : isScheduled ? '4px solid #10b981' : '4px solid transparent',
                    }}>
                      <td className="dashboard-tdId">
                        <div style={{display:'flex', flexDirection:'column', alignItems:'flex-start', gap:'4px'}}>
                          <span>{app.reference_number}</span>
                          {isScheduled && (
                            <span style={{
                              fontSize: '0.65rem', fontWeight: 700, padding: '2px 7px', borderRadius: 99,
                              background: isOverdue ? '#ef4444' : isUrgent ? '#f97316' : '#10b981',
                              color: '#fff', letterSpacing: '0.04em', whiteSpace: 'nowrap'
                            }}>
                              {isOverdue ? '⛔ OVERDUE' : isUrgent ? '🔴 URGENT' : `🟢 #${priorityRank} PRIORITY`}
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
                          </div>
                        </div>
                      </td>
                      <td className="dashboard-td">
                        <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                          {app.student_pickup_date && (
                            <div style={{
                              display:'flex', alignItems:'center', gap:'5px',
                              background: isOverdue ? '#fef2f2' : isUrgent ? '#fff7ed' : '#dcfce7',
                              border: `1px solid ${isOverdue ? '#fca5a5' : isUrgent ? '#fdba74' : '#86efac'}`,
                              borderRadius: '7px', padding: '4px 9px',
                              color: isOverdue ? '#dc2626' : isUrgent ? '#c2410c' : '#15803d', fontWeight: 700, fontSize: '0.82rem'
                            }}>
                              <Calendar size={13} /> {isOverdue ? '⚠️' : '📅'} Pickup: {formatDate(app.student_pickup_date)}{app.pickup_time ? ` at ${app.pickup_time}` : ''}
                            </div>
                          )}
                          {app.ready_date && (
                            <div style={{color: '#64748b', fontSize: '0.82rem', display:'flex', alignItems:'center', gap:'4px'}}>
                              <Calendar size={13} color="#10b981" /> Available: {formatDate(app.ready_date)}
                            </div>
                          )}
                          {!app.student_pickup_date && !app.ready_date && (
                            <div className="dashboard-dateCell">--</div>
                          )}
                        </div>
                      </td>


                      <td className="dashboard-td">
                        <span style={{...getStatusStyles(app.status)}}>
                          {app.status}
                        </span>
                      </td>
                      <td className="dashboard-actionTd">
                        <div className="dashboard-actionGroup">
                          <button onClick={() => openEditModal(app)} className="dashboard-actionBtn"><Edit3 size={16}/></button>
                          {app.status === 'pending' && (
                            <>
                              <button onClick={() => openApproveModal(app)} className="dashboard-approveBtn">Approve</button>
                              <button onClick={() => openRejectModal(app)} className="dashboard-rejectBtn">Reject</button>
                            </>
                          )}
                          {(app.status === 'approved' || app.status === 'ready' || isOverdue) && (
                            <>
                              <button onClick={() => openDoneModal(app)} className="dashboard-doneBtn">Done</button>
                              <button onClick={() => openNoShowModal(app)} className="dashboard-noShowBtn">No-Show</button>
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
          </>
          )}

          {activeNav === 'Profile' && (
            <div style={{maxWidth: '700px', margin: '0 auto'}}>
              <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                <h3 className="dashboard-cardTitle">My Profile</h3>
                {!isEditingProfile && (
                  <button
                    onClick={() => setIsEditingProfile(true)}
                    style={{
                      padding: '10px 20px',
                      backgroundColor: '#3b82f6',
                      color: 'white',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '0.95rem',
                      fontWeight: '600',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                    onMouseOver={(e) => e.target.style.backgroundColor = '#2563eb'}
                    onMouseOut={(e) => e.target.style.backgroundColor = '#3b82f6'}
                  >
                    Change
                  </button>
                )}
              </div>
              <div style={{padding: '32px'}}>
                {currentUserProfile ? (
                  <div>
                    <div className="dashboard-studentProfile">
                      <div className="dashboard-studentAvatar">{currentUserProfile?.first_name?.[0]?.toUpperCase() || 'A'}</div>
                      <div className="dashboard-studentDetails">
                        <h2 className="dashboard-studentName">{`${currentUserProfile?.first_name || ''} ${currentUserProfile?.middle_name || ''} ${currentUserProfile?.last_name || ''} ${currentUserProfile?.extension_name || ''}`.replace(/\s+/g, ' ').trim()}</h2>
                        <p style={{fontSize: '0.9rem', color: '#64748b', margin: '4px 0'}}>Registrar Staff</p>
                      </div>
                    </div>

                    {!isEditingProfile ? (
                      // View Mode
                      <div style={{borderTop: '1px solid rgba(148,163,184,0.25)', paddingTop: '24px', marginTop: '24px'}}>
                        <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px'}}>
                          <div>
                            <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px'}}>Email</label>
                            <p style={{margin: 0, color: '#0f172a', fontSize: '0.95rem', wordBreak: 'break-all'}}>{currentUserProfile?.email || 'N/A'}</p>
                          </div>
                          <div>
                            <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px'}}>Phone</label>
                            <p style={{margin: 0, color: '#0f172a', fontSize: '0.95rem'}}>{currentUserProfile?.contact_number || 'N/A'}</p>
                          </div>
                          <div>
                            <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px'}}>Employee Number</label>
                            <p style={{margin: 0, color: '#0f172a', fontSize: '0.95rem'}}>{currentUserProfile?.employee_number || 'N/A'}</p>
                          </div>
                          <div>
                            <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px'}}>Gender</label>
                            <p style={{margin: 0, color: '#0f172a', fontSize: '0.95rem'}}>{currentUserProfile?.gender || 'N/A'}</p>
                          </div>
                          <div>
                            <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px'}}>Birthday</label>
                            <p style={{margin: 0, color: '#0f172a', fontSize: '0.95rem'}}>{currentUserProfile?.birthday ? new Date(currentUserProfile.birthday).toLocaleDateString() : 'N/A'}</p>
                          </div>
                          {currentUserProfile?.created_at && (
                            <div>
                              <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px'}}>Member Since</label>
                              <p style={{margin: 0, color: '#0f172a', fontSize: '0.95rem'}}>{new Date(currentUserProfile?.created_at).toLocaleDateString()}</p>
                            </div>
                          )}
                        </div>
                        <div style={{marginBottom: '24px'}}>
                          <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '8px'}}>Address</label>
                          <p style={{margin: 0, color: '#0f172a', fontSize: '0.95rem'}}>{currentUserProfile?.address || 'N/A'}</p>
                        </div>
                      </div>
                    ) : (
                      // Edit Mode
                      <div style={{borderTop: '1px solid rgba(148,163,184,0.25)', paddingTop: '24px', marginTop: '24px'}}>
                        {profileMessage.text && (
                          <div style={{
                            padding: '12px 16px',
                            borderRadius: '8px',
                            marginBottom: '20px',
                            backgroundColor: profileMessage.type === 'success' ? '#dcfce7' : '#fee2e2',
                            color: profileMessage.type === 'success' ? '#166534' : '#991b1b',
                            fontSize: '0.9rem',
                            border: `1px solid ${profileMessage.type === 'success' ? '#86efac' : '#fca5a5'}`
                          }}>
                            {profileMessage.text}
                          </div>
                        )}
                        
                        <div style={{marginBottom: '16px'}}>
                          <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '6px'}}>Email</label>
                          <input style={{width: '100%', boxSizing: 'border-box', backgroundColor: '#f1f5f9', cursor: 'not-allowed'}} value={currentUserProfile?.email || ''} disabled />
                        </div>

                        <div style={{marginBottom: '16px'}}>
                          <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '6px'}}>Phone</label>
                          <input 
                            style={{width: '100%', boxSizing: 'border-box'}}
                            value={profileFormData.contact_number}
                            onChange={(e) => setProfileFormData({...profileFormData, contact_number: e.target.value})}
                            placeholder="Enter phone number"
                          />
                        </div>

                        <div style={{marginBottom: '16px'}}>
                          <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '6px'}}>Gender</label>
                          <select 
                            style={{width: '100%', boxSizing: 'border-box'}}
                            value={profileFormData.gender}
                            onChange={(e) => setProfileFormData({...profileFormData, gender: e.target.value})}
                          >
                            <option value="">Select</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                          </select>
                        </div>

                        <div style={{marginBottom: '16px'}}>
                          <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '6px'}}>Birthday</label>
                          <input 
                            type="date"
                            style={{width: '100%', boxSizing: 'border-box'}}
                            max={getLocalTodayYmd()}
                            value={profileFormData.birthday}
                            onChange={(e) => setProfileFormData({...profileFormData, birthday: e.target.value})}
                          />
                        </div>

                        <div style={{marginBottom: '20px'}}>
                          <label style={{fontSize: '0.75rem', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '6px'}}>Address</label>
                          <textarea 
                            style={{width: '100%', boxSizing: 'border-box', minHeight: '100px'}}
                            value={profileFormData.address}
                            onChange={(e) => setProfileFormData({...profileFormData, address: e.target.value})}
                            placeholder="Enter your address"
                          />
                        </div>

                        <div style={{display: 'flex', gap: '12px'}}>
                          <button 
                            onClick={handleSaveProfile}
                            disabled={isSavingProfile}
                            style={{
                              flex: 1,
                              padding: '12px 20px',
                              backgroundColor: '#10b981',
                              color: 'white',
                              border: 'none',
                              borderRadius: '8px',
                              fontSize: '0.95rem',
                              fontWeight: '600',
                              cursor: isSavingProfile ? 'not-allowed' : 'pointer',
                              opacity: isSavingProfile ? 0.7 : 1,
                              transition: 'all 0.2s ease'
                            }}
                          >
                            {isSavingProfile ? 'Saving...' : 'Save Changes'}
                          </button>
                          <button 
                            onClick={() => {
                              setIsEditingProfile(false);
                              setProfileFormData({
                                contact_number: currentUserProfile?.contact_number || '',
                                gender: currentUserProfile?.gender || '',
                                birthday: currentUserProfile?.birthday || '',
                                address: currentUserProfile?.address || ''
                              });
                              setProfileMessage({ type: '', text: '' });
                            }}
                            style={{
                              flex: 1,
                              padding: '12px 20px',
                              backgroundColor: '#ef4444',
                              color: 'white',
                              border: 'none',
                              borderRadius: '8px',
                              fontSize: '0.95rem',
                              fontWeight: '600',
                              cursor: 'pointer',
                              transition: 'all 0.2s ease'
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <p style={{textAlign: 'center', color: '#64748b', padding: '40px 0'}}>Loading profile...</p>
                )}
                {!isEditingProfile && (
                  <div style={{marginTop: '32px', paddingTop: '24px', borderTop: '1px solid rgba(148,163,184,0.25)'}}>
                    <button 
                      onClick={() => setResetPasswordModal({ show: true })}
                      style={{
                        width: '100%',
                        padding: '12px 20px',
                        backgroundColor: '#3b82f6',
                        color: 'white',
                        border: 'none',
                        borderRadius: '8px',
                        fontSize: '0.95rem',
                        fontWeight: '600',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease'
                      }}
                      onMouseOver={(e) => e.target.style.backgroundColor = '#2563eb'}
                      onMouseOut={(e) => e.target.style.backgroundColor = '#3b82f6'}
                    >
                      Change Password
                    </button>
                  </div>
                )}
              </div>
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
                        <th className="dashboard-th">Registrar's Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {appointments.length === 0 && (
                        <tr><td colSpan={7} style={{padding:'26px 16px', color:'#94a3b8', textAlign:'center'}}>No records found.</td></tr>
                      )}
                      {[...appointments].reverse().map((app) => (
                        <tr key={app.id} className="dashboard-tr">
                          <td className="dashboard-tdId">{app.reference_number}</td>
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
                          <td className="dashboard-td" style={{fontSize:'0.78rem', color:'#64748b', maxWidth:180}}>{app.admin_comment || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </main>
      </div>

      {editingApp && (
        <div className="dashboard-overlay">
          <div className="dashboard-modalCard">
            <div className="dashboard-modalHeader">
              <h3 style={{margin: 0, color: '#0f172a'}}>Process Request {editingApp.reference_number}</h3>
              <button onClick={() => setEditingApp(null)} className="dashboard-modalClose"><X size={16} /></button>
            </div>
            <div className="dashboard-modalBody">
               <label className="dashboard-fieldLabel">Document Type</label>
               <input className="dashboard-modalInput" value={editForm.purpose} onChange={(e) => setEditForm({...editForm, purpose: e.target.value})} />
               <label className="dashboard-fieldLabel">Availability Date <span style={{fontWeight:400, color:'#64748b'}}>(weekdays only)</span></label>
               <input
                 type="date"
                 className="dashboard-modalInput"
                 min={getTomorrowStr()}
                 value={editForm.ready_date}
                 onChange={(e) => setEditForm({...editForm, ready_date: e.target.value})}
                 style={isWeekend(editForm.ready_date) || editForm.ready_date <= getTodayStr() ? {borderColor:'#ef4444', background:'#fef2f2'} : {}}
               />
               {isWeekend(editForm.ready_date) && (
                 <p style={{color:'#ef4444', fontSize:'0.78rem', margin:'4px 0 0', display:'flex', alignItems:'center', gap:'4px'}}>
                   ⚠ Weekends are not allowed. Please choose a weekday (Mon–Fri).
                 </p>
               )}
               {!isWeekend(editForm.ready_date) && editForm.ready_date && editForm.ready_date <= getTodayStr() && (
                 <p style={{color:'#ef4444', fontSize:'0.78rem', margin:'4px 0 0', display:'flex', alignItems:'center', gap:'4px'}}>
                   ⚠ Availability date must be after today.
                 </p>
               )}
               <label className="dashboard-fieldLabel">Registrar's Note</label>
               <textarea className="dashboard-modalTextArea" value={editForm.admin_comment} onChange={(e) => setEditForm({...editForm, admin_comment: e.target.value})} />
               <button
                 onClick={handleSaveEdit}
                 className="dashboard-modalSubmit"
                 disabled={isWeekend(editForm.ready_date) || (editForm.ready_date && editForm.ready_date <= getTodayStr())}
                 style={isWeekend(editForm.ready_date) || (editForm.ready_date && editForm.ready_date <= getTodayStr()) ? {opacity: 0.5, cursor: 'not-allowed'} : {}}
               >
                  {editForm.isNewApproval ? 'Confirm Approval' : 'Update Record'}
               </button>
            </div>
          </div>
        </div>
      )}

      {studentModal.show && studentModal.student && (
        <div className="dashboard-overlay">
          <div className="dashboard-modalCard">
            <div className="dashboard-modalHeader">
              <h3 style={{margin: 0, color: '#0f172a'}}>Student Information</h3>
              <button onClick={() => setStudentModal({ show: false, student: null })} className="dashboard-modalClose"><X size={16} /></button>
            </div>
            <div className="dashboard-modalBody">
              <div className="dashboard-studentProfile">
                <div className="dashboard-studentAvatar">
                  {studentModal.student.first_name?.charAt(0) || 'S'}
                </div>
                <div className="dashboard-studentDetails">
                  <h4 className="dashboard-studentName">
                    {studentModal.student.first_name} {studentModal.student.middle_name} {studentModal.student.last_name} {studentModal.student.extension_name}
                  </h4>
                  <p className="dashboard-studentPhone">Contact: {studentModal.student.contact_number || 'Not provided'}</p>
                  <p className="dashboard-studentId">
                    {studentModal.student.id_number 
                      ? `Student ID: ${studentModal.student.id_number}` 
                      : `Email: ${studentModal.student.personal_email || studentModal.student.email || 'N/A'}`
                    }
                  </p>
                  <p className="dashboard-studentRole">Role: {studentModal.student.role || 'N/A'}</p>


                  <p className="dashboard-studentBirthday">Birthday: {studentModal.student.birthday ? new Date(studentModal.student.birthday).toLocaleDateString() : 'Not provided'}</p>
                  <p className="dashboard-studentAddress">Address: {studentModal.student.address || 'Not provided'}</p>


                </div>
              </div>
              {studentModal.appointment && (
                <div className="dashboard-appointmentInfo">
                  <h5 className="dashboard-appointmentTitle">Current Appointment</h5>
                  <p style={{color: '#475569'}}><strong>Document:</strong> {studentModal.appointment.purpose}</p>
                  <p style={{color: '#475569'}}><strong>Status:</strong> <span style={{...getStatusStyles(studentModal.appointment.status)}}>{studentModal.appointment.status}</span></p>
                  
                  {/* Student's chosen schedule */}
                  {studentModal.appointment.date && studentModal.appointment.time && (
                    <p style={{color: '#0f172a', fontWeight: 600}}>
                      <strong>Student Schedule:</strong> {formatDate(studentModal.appointment.date)} at {studentModal.appointment.time}
                    </p>
                  )}
                  
                  {/* Registrar's available date */}
                  {studentModal.appointment.ready_date && (
                    <p style={{color: '#64748b'}}>
                      <strong>Available Date:</strong> {formatDate(studentModal.appointment.ready_date)}
                    </p>
                  )}
                  
                  {studentModal.appointment.admin_comment && (
                    <p style={{color: '#475569'}}><strong>Registrar's Note:</strong> {studentModal.appointment.admin_comment}</p>
                  )}
                </div>
              )}


            </div>
          </div>
        </div>
      )}

      {rejectModal.show && rejectModal.app && (
        <div className="dashboard-overlay">
          <div className="dashboard-modalCard">
            <div className="dashboard-modalHeader">
              <h3 style={{margin: 0, color: '#0f172a'}}>Reject Request {rejectModal.app.reference_number}</h3>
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
        <div className="dashboard-overlay">
          <div className="dashboard-modalCard">
            <div className="dashboard-modalHeader">
              <h3 style={{margin: 0, color: '#0f172a'}}>Confirm Completion {doneModal.app.reference_number}</h3>
              <button onClick={() => setDoneModal({ show: false, app: null })} className="dashboard-modalClose"><X size={16} /></button>
            </div>
            <div className="dashboard-modalBody">
              <p style={{margin: '10px 0', color: '#64748b'}}>Are you sure this document has been successfully claimed after the face-to-face process?</p>
              <button onClick={handleDone} className="dashboard-modalSubmit">
                Yes, Mark as Done
              </button>
            </div>
          </div>
        </div>
      )}

      {noShowModal.show && noShowModal.app && (
        <div className="dashboard-overlay">
          <div className="dashboard-modalCard">
            <div className="dashboard-modalHeader">
              <h3 style={{margin: 0, color: '#0f172a'}}>Mark as No-Show {noShowModal.app.reference_number}</h3>
              <button onClick={() => setNoShowModal({ show: false, app: null })} className="dashboard-modalClose"><X size={16} /></button>
            </div>
            <div className="dashboard-modalBody">
              <label className="dashboard-fieldLabel">Reason for Cancellation</label>
              <textarea
                className="dashboard-modalTextArea"
                value={noShowReason}
                onChange={(e) => setNoShowReason(e.target.value)}
                placeholder="Enter reason (e.g., Student did not appear for scheduled appointment)"
              />
              <button onClick={handleNoShow} className="dashboard-modalSubmit" style={{backgroundColor: '#ef4444'}}>
                Confirm No-Show
              </button>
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

    </div>

  );
};

const getStatusStyles = (status) => {
  switch(status) {
    case 'pending': return { backgroundColor: '#fff7ed', color: '#c2410c', borderColor: '#ffedd5' };
    case 'approved': 
    case 'ready': return { backgroundColor: '#f0fdf4', color: '#15803d', borderColor: '#dcfce7' };
    case 'rejected': return { backgroundColor: '#fef2f2', color: '#b91c1c', borderColor: '#fee2e2' };
    case 'no_show': return { backgroundColor: '#faf5ff', color: '#7c3aed', borderColor: '#ede9fe' };
    case 'cancelled': return { backgroundColor: '#fef3c7', color: '#92400e', borderColor: '#fcd34d' };
    case 'completed': return { backgroundColor: '#f8fafc', color: '#64748b', borderColor: '#e2e8f0' };
    default: return {};
  }
};

export default RegistrarPanel;