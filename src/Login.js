import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import './Login.css';

function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (event) => {
    event.preventDefault();
    try {
      const response = await axios.post('http://localhost:5000/login', { username, password });
      if (response.data.token) {
        localStorage.setItem('token', response.data.token);
        setMessage('Welcome back!');
        setError('');
        setTimeout(() => {
          navigate('/Homepage'); // Redirect to Homepage after displaying message
        }, 2000);
      } else {
        setError(response.data.message || 'Invalid credentials');
        setMessage('');
      }
    } catch (error) {
      // Log only the message: the full Axios error includes the submitted password
      console.error('Login error:', error.message);
      if (error.response) {
        setError(`Server error: ${error.response.data.message || error.response.status}`);
      } else if (error.request) {
        setError('Network error: No response received from server');
      } else {
        setError(`Error: ${error.message}`);
      }
      setMessage('');
    }
  };

  return (
    <div className="login">
      <h2>Login</h2>
      {message && <p className="message">{message}</p>}
      {error && <p className="error">{error}</p>}
      <img src="logo.png" alt="Social Logo" className="logo" />
      <form onSubmit={handleLogin}>
        <label htmlFor="username">Username (Email):</label>
        <input
          type="email"
          id="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />
        <label htmlFor="password">Password:</label>
        <input
          type="password"
          id="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button type="submit">Login</button>
      </form>
      <Link to="/CreateNewAcc">Don't have an account? Create one here.</Link>
    </div>
  );
}

export default Login;
