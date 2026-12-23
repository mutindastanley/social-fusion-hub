import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, GuestOnly, RequireAuth } from './AuthContext';
import Layout from './components/Layout';
import CalendarPage from './pages/CalendarPage';
import Channels from './pages/Channels';
import ForgotPassword from './pages/ForgotPassword';
import Home from './pages/Home';
import Login from './pages/Login';
import PostEditor from './pages/PostEditor';
import Posts from './pages/Posts';
import Profile from './pages/Profile';
import SignUp from './pages/SignUp';
import Welcome from './pages/Welcome';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<GuestOnly><Welcome /></GuestOnly>} />
          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/signup" element={<GuestOnly><SignUp /></GuestOnly>} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route element={<RequireAuth><Layout /></RequireAuth>}>
            <Route path="/home" element={<Home />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/create" element={<PostEditor key="new" />} />
            <Route path="/posts" element={<Posts />} />
            <Route path="/posts/:id" element={<PostEditor key="edit" />} />
            <Route path="/channels" element={<Channels />} />
            <Route path="/profile" element={<Profile />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
