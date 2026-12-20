import React, { useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import './CreateNewAcc.css';

function CreateNewAccount() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    try {
      console.log('Sending registration request:', { username, password });
      const response = await axios.post('http://localhost:5000/register', { username, password });
      setMessage(response.data.message || 'Registration successful');
      setError('');
    } catch (error) {
      console.error('Error in registration request:', error);
      if (error.response) {
        setError(`Server error: ${error.response.data.message || error.response.status}`);
      } else if (error.request) {
        console.error('Error request details:', error.request);
        setError('Network error: No response received from server');
      } else {
        console.error('Error message:', error.message);
        setError(`Error: ${error.message}`);
      }
      setMessage('');
    }
  };

  return (
    <div className="create-account">
      <h2>Create New Account</h2>
      {error && <p className="error">{error}</p>}
      {message && <p className="message">{message}</p>}
      <form onSubmit={handleSubmit}>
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
        <label htmlFor="confirm-password">Confirm Password:</label>
        <input
          type="password"
          id="confirm-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />
        <button type="submit">Create Account</button>
      </form>
      <Link to="/login">Already have an account? Login here.</Link>
    </div>
  );
}

export default CreateNewAccount;
