import { useState, useCallback, useRef } from 'react'; 
import axios from 'axios';
import { API_BASE } from '../config/api';

const useDashboardViewModel = () => {
  const [appointments, setAppointments] = useState([]);
  const [notification, setNotification] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const hasLoadedOnce = useRef(false);

  const fetchAppointments = useCallback(async () => {
    // Only show spinner on the very first load; subsequent polls are silent
    if (!hasLoadedOnce.current) setIsLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/appointments`);

      const processedData = res.data.map(app => ({
        ...app,
        display_name: app.username || (app.first_name ? `${app.first_name} ${app.last_name}` : "Unknown Student"),
        status: app.status ? app.status.toLowerCase() : 'pending'
      }));

      setAppointments(processedData);
      hasLoadedOnce.current = true;
    } catch (err) {
      console.error("Fetch error:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const showNotify = (msg, type = 'success') => {
    setNotification({ msg, type });
  };

  const updateStatus = async (id, status, extraData = {}, actor = {}, options = {}) => {
    const withDetails = options && options.withDetails === true;
    try {
      console.log('Frontend - updateStatus called:', { id, status, extraData });
      const requestBody = {
        status: status,
        ...extraData,
        ...(actor.name ? { performed_by_name: actor.name } : {}),
        ...(actor.role ? { performed_by_role: actor.role } : {}),
      };
      console.log('Frontend - Request body:', requestBody);
      
      const response = await axios.put(`${API_BASE}/appointments/${id}`, requestBody);
      console.log('Frontend - Response:', response.data);

      // Await so this component's state is immediately current
      await fetchAppointments();

      // Signal other tabs (e.g. RegistrarPanel) to also re-fetch right away
      try {
        localStorage.setItem('digireg-appointment-updated', Date.now().toString());
      } catch (_) {}

      return withDetails ? { success: true, error: null } : true;
    } catch (err) {
      const serverMessage = err?.response?.data?.error || err?.response?.data?.message || err?.message || 'Failed to update appointment.';
      console.error("Update error detail:", err.response?.data);
      showNotify(serverMessage, "error");
      return withDetails ? { success: false, error: serverMessage } : false;
    }
  };

  const promptReject = (id) => {
    const reason = window.prompt("Enter Rejection Reason:");
    if (reason) {
      updateStatus(id, 'rejected', { admin_comment: reason });
    }
  };

  const cancelAppointment = async (id) => {
    try {
      await axios.put(`${API_BASE}/appointments/${id}/cancel`);

      showNotify("Request canceled successfully.", "success");
      fetchAppointments(); // Refresh the list after successful cancellation
      return true;
    } catch (err) {
      console.error("Cancel error:", err.response?.data);
      showNotify(err.response?.data?.message || "Failed to cancel request.", "error");
      return false;
    }
  };

  return {
    appointments,
    isLoading,
    updateStatus,
    promptReject,
    cancelAppointment,
    notification,
    fetchAppointments,
    setNotification
  };
};

export default useDashboardViewModel;
