import { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { API_BASE } from '../config/api';

const useAuthViewModel = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    try {
      // Talking to your Node.js API
      const response = await axios.post(`${API_BASE}/auth/login`, { email, password });
      
      const user = response.data;
      if (user.role === 'admin' || user.role === 'registrar') {
        navigate('/dashboard'); 
      } else {
        navigate('/book');
      }
    } catch {
      setError("Invalid email or password. Please try again.");
    }
  };

  return { email, setEmail, password, setPassword, error, handleLogin };
};

export default useAuthViewModel;
