import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { DarkModeProvider, StudentLayout } from "./components";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./pages/Login";
import RegistrarPanel from "./pages/RegistrarPanel";
import ApplicantDashboard from "./pages/ApplicantDashboard";
import Bookings from "./pages/Bookings";
import AdminPanel from "./pages/AdminPanel";
import Signup from './pages/Signup';
import Profile from './pages/Profile';
import ResetPassword from './pages/ResetPassword';
import './index.css'

function App() {
  return (
    <DarkModeProvider>
      <Router>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/profile/:userId" element={<Profile />} />

        {/* Student/guest pages — protected to student and guest roles only */}
        <Route element={<ProtectedRoute allowedRoles={['student', 'guest']}><StudentLayout /></ProtectedRoute>}>
          <Route path="/book" element={<Bookings />} />
          <Route path="/ApplicantDashboard" element={<ApplicantDashboard />} />
        </Route>
        
        <Route path="/dashboard" element={<ProtectedRoute allowedRoles={['registrar']}><RegistrarPanel /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><AdminPanel /></ProtectedRoute>} />
        <Route path="/AdminPanel" element={<ProtectedRoute allowedRoles={['admin']}><AdminPanel /></ProtectedRoute>} />
        <Route path="/reset-password" element={<ResetPassword />} />
      </Routes>
      
    </Router>
    </DarkModeProvider>
  );
}

export default App;
