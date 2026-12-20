import React from 'react';
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import './App.css';
import Login from './Login';
import ForgotPassword from './ForgotPassword';
import CreateNewAccount from './CreateNewAcc';
import HomePage from './Homepage';
import Create from './Create';  // Import the Create page component

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/ForgotPassword" element={<ForgotPassword />} />
        <Route path="/Login" element={<Login />} />
        <Route path="/CreateNewAcc" element={<CreateNewAccount />} />
        <Route path="/Homepage" element={<HomePage />} />
        <Route path="/create" element={<Create />} /> {/* Add route for Create page */}
      </Routes>
    </Router>
  );
}

export default App;
