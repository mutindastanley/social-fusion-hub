import React, { useState, useEffect } from 'react';
import { Calendar, momentLocalizer } from 'react-big-calendar';
import moment from 'moment';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import './Homepage.css';
import { Link } from 'react-router-dom'; // Import Link from react-router-dom

const localizer = momentLocalizer(moment);

const Homepage = () => {
  const [view, setView] = useState('month');
  const [events, setEvents] = useState([]);
  const [user, setUser] = useState({ username: '', email: '', profilePicture: '' });
  const [dropdownVisible, setDropdownVisible] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);

  // Social media connection state
  const [connectedAccounts] = useState({
    facebook: false,
    twitter: false,
    instagram: false,
    linkedin: false,
    whatsapp: false,
    tiktok: false,
    youtube: false,
  });

  // Fetch user data from the database on component mount
  useEffect(() => {
    fetch('/api/getUserDetails') // Replace with your actual API endpoint
      .then(response => response.json())
      .then(data => {
        setUser(data);
      })
      .catch(error => console.error('Error fetching user data:', error));
  }, []);

  const handleViewChange = (newView) => {
    setView(newView);
  };

  const handleSelectSlot = ({ start, end }) => {
    const title = window.prompt('Enter Event Title');
    if (title) {
      setEvents([...events, { start, end, title }]);
    }
  };

  const toggleDropdown = () => {
    setDropdownVisible(!dropdownVisible);
  };

  const handleEditProfile = () => {
    setEditingProfile(!editingProfile);
  };

  const handleProfilePictureChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setUser({ ...user, profilePicture: reader.result });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleConnectAccount = (platform) => {
    // Trigger the OAuth flow by redirecting to the OAuth endpoint
    window.location.href = `/auth/${platform}`;
  };

  // Function to save the user's profile changes
  const handleSaveProfile = () => {
    // You would typically make an API call here to save the changes
    console.log('Profile saved:', user);
    setEditingProfile(false);
  };

  // Function to sign the user out
  const handleSignOut = () => {
    // You would typically make an API call here to sign the user out
    console.log('User signed out');
    // Redirect or update the state to reflect the user is signed out
  };

  return (
    <div className="header">
      <header className="classic-header">
        <img src="logo.png" alt="Social Logo" className="logo" />
        <nav>
          <ul className="nav-list">
            <li>
              <Link to="/create">Create</Link>
            </li>
            <li>
              <Link to="/Homepage" className="active">Publish</Link>
            </li>
            <li>
              <span className="nav-soon" title="Coming soon">Analyze</span>
            </li>
            <li>
              <span className="nav-soon" title="Coming soon">Engage</span>
            </li>
          </ul>
        </nav>
        <div className="user-profile" onClick={toggleDropdown}>
          <label htmlFor="profilePictureInput">
            <img
              src={user.profilePicture || 'default-profile.png'}
              alt="User Profile"
              className="logo clickable-logo"
            />
          </label>
          <input
            id="profilePictureInput"
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleProfilePictureChange}
          />
          <span>{user.username}</span>
          {dropdownVisible && (
            <div className="dropdown-menu">
              <div className="user-details">
                <p>Username: {user.username}</p>
                <p>Email: {user.email}</p>
                {editingProfile ? (
                  <>
                    <input
                      type="text"
                      value={user.username}
                      onChange={(e) => setUser({ ...user, username: e.target.value })}
                    />
                    <input
                      type="email"
                      value={user.email}
                      onChange={(e) => setUser({ ...user, email: e.target.value })}
                    />
                    <input
                      type="tel"
                      placeholder="Add phone number"
                      onChange={(e) => setUser({ ...user, phone: e.target.value })}
                    />
                    <input type="file" onChange={handleProfilePictureChange} />
                    <button onClick={handleSaveProfile}>Save Profile</button>
                  </>
                ) : (
                  <button onClick={handleEditProfile}>Edit Profile</button>
                )}
              </div>
              <button onClick={handleSignOut}>Sign Out</button>
            </div>
          )}
        </div>
      </header>

      <main className="main-content">
        <aside className="channels">
          <h2>Channels</h2>
          <ul>
            <li>
              <button onClick={() => handleConnectAccount('facebook')}>
                Facebook {connectedAccounts.facebook ? '✓' : '+'}
              </button>
            </li>
            <li>
              <button onClick={() => handleConnectAccount('twitter')}>
                Twitter {connectedAccounts.twitter ? '✓' : '+'}
              </button>
            </li>
            <li>
              <button onClick={() => handleConnectAccount('instagram')}>
                Instagram {connectedAccounts.instagram ? '✓' : '+'}
              </button>
            </li>
            <li>
              <button onClick={() => handleConnectAccount('linkedin')}>
                LinkedIn {connectedAccounts.linkedin ? '✓' : '+'}
              </button>
            </li>
            <li>
              <button onClick={() => handleConnectAccount('whatsapp')}>
                WhatsApp {connectedAccounts.whatsapp ? '✓' : '+'}
              </button>
            </li>
            <li>
              <button onClick={() => handleConnectAccount('tiktok')}>
                TikTok {connectedAccounts.tiktok ? '✓' : '+'}
              </button>
            </li>
            <li>
              <button onClick={() => handleConnectAccount('youtube')}>
                YouTube {connectedAccounts.youtube ? '✓' : '+'}
              </button>
            </li>
          </ul>
        </aside>
        <section className="calendar-container">
          <h2>Calendar</h2>
          <Calendar
            localizer={localizer}
            events={events}
            startAccessor="start"
            endAccessor="end"
            onView={handleViewChange}
            onSelectSlot={handleSelectSlot}
            selectable
            style={{ height: '500px', margin: '50px' }}
            defaultView={view}
          />
        </section>
      </main>
    </div>
  );
};

export default Homepage;
