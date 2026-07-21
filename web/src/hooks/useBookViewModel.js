import { useState } from 'react';
import axios from 'axios';

const useBookViewModel = () => {
  const [formData, setFormData] = useState({ 
    username: '', 
    purpose: '', 
    reason: '',
    user_id: null,
    student_id_number: ''
  });

  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e, documentTypeIds = []) => {
    if (e) e.preventDefault();
    
    if (!formData.username) {
      alert("Your profile is not loaded. Please log in again.");
      return false;
    }

    setLoading(true);

    const payload = {
      username: formData.username,
      purpose: formData.purpose || '',
      contact_number: '',
      reason: formData.reason || '',
      status: 'pending',
      user_id: formData.user_id || null,
      document_type_ids: documentTypeIds,
      student_id_number: formData.student_id_number || null,
    };

    try {
      const res = await axios.post('/api/appointments', payload);
      const newId = res.data?.id || null;
      setFormData(prev => ({ ...prev, purpose: '', reason: '', student_id_number: '' }));
      setLoading(false);
      return newId || true;
    } catch (err) {
      console.error("DETAILED SERVER ERROR:", err.response?.data);
      setLoading(false);
      return err.response?.data?.error || 'Submission failed. Please make sure the server is running and try again.';
    }
  };



  return { formData, setFormData, handleSubmit, loading };
};

export default useBookViewModel;
