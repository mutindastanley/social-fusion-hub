import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import './Create.css';

const MAX_VIDEO_MB = 200; // keep in sync with server/server.js

function Create() {
  const [selectedChannels, setSelectedChannels] = useState([]);
  const [videoFile, setVideoFile] = useState(null);
  const [videoPreview, setVideoPreview] = useState(null);
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [needsLogin, setNeedsLogin] = useState(false);
  const navigate = useNavigate();

  const channels = [
    'Facebook',
    'Twitter/X',
    'Instagram',
    'LinkedIn',
    'WhatsApp',
    'TikTok',
    'YouTube'
  ];

  const handleChannelToggle = (channel) => {
    setSelectedChannels((prevSelected) =>
      prevSelected.includes(channel)
        ? prevSelected.filter((ch) => ch !== channel)
        : [...prevSelected, channel]
    );
  };

  const handleUpload = (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // lets the same file be selected again
    if (!file) return;
    setMessage('');
    setError('');
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      setError(`Video is too large. The limit is ${MAX_VIDEO_MB} MB.`);
      return;
    }
    setVideoFile(file);
    setVideoPreview(URL.createObjectURL(file));
  };

  const handlePost = async () => {
    setError('');
    setNeedsLogin(false);

    if (selectedChannels.length === 0) {
      setError('Select at least one channel.');
      return;
    }
    const token = localStorage.getItem('token');
    if (!token) {
      setError('Please log in to upload.');
      setNeedsLogin(true);
      return;
    }

    const formData = new FormData();
    formData.append('selectedChannels', JSON.stringify(selectedChannels));
    formData.append('description', description);
    formData.append('videoFile', videoFile);

    setUploading(true);
    try {
      await axios.post('http://localhost:5000/api/upload', formData, {
        headers: { Authorization: `Bearer ${token}` },
      });
      URL.revokeObjectURL(videoPreview);
      setVideoFile(null);
      setVideoPreview(null);
      setDescription('');
      setSelectedChannels([]);
      setMessage('Video uploaded and saved. Publishing to channels is coming soon.');
    } catch (err) {
      if (err.response) {
        if (err.response.status === 401) {
          localStorage.removeItem('token');
          setNeedsLogin(true);
        }
        setError(err.response.data.message || `Server error: ${err.response.status}`);
      } else {
        setError('Network error: No response received from server');
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="create-container">
      <header className="create-header">
        <img src="logo.png" alt="Social Logo" className="logo" />
        <div className="header-title">Create</div>
        <div className="profile-picture">👤</div>
      </header>

      <div className="content-wrapper">
        <nav className="create-nav">
          <ul>
            <li onClick={() => navigate('/Homepage')}>
              <span className="icon">🏠</span> Home
            </li>
            <li className="inactive">
              <span className="icon">📝</span> Posts
            </li>
            <li className="inactive">
              <span className="icon">💬</span> Comments
            </li>
            <li className="inactive">
              <span className="icon">📊</span> Analytics
            </li>
            <li onClick={() => navigate('/Homepage')}>
              <span className="icon">📅</span> Back to Calendar
            </li>
            <li className="channels-section">
              <span className="icon">🔗</span> Channels
              <ul className="channels-list">
                {channels.map((channel) => (
                  <li key={channel} onClick={() => handleChannelToggle(channel)}>
                    {channel}
                    <span className="toggle-icon">
                      {selectedChannels.includes(channel) ? 'X' : '+'}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          </ul>
        </nav>

        <main className="create-main">
          <div className="upload-area">
            {message && <p className="upload-message" role="status">{message}</p>}
            {error && (
              <p className="upload-error" role="alert">
                {error} {needsLogin && <Link to="/Login">Log in</Link>}
              </p>
            )}

            {!videoPreview && (
              <label htmlFor="videoUpload" className="upload-label">
                <div className="cloud-icon">☁️</div>
                <div>Select video to upload</div>
                <div>Or drag and drop it here</div>
              </label>
            )}

            <input
              type="file"
              accept="video/*"
              onChange={handleUpload}
              style={{ display: 'none' }}
              id="videoUpload"
            />

            {videoPreview && (
              <div className="video-preview">
                <video controls src={videoPreview} className="video-player" />
                <textarea
                  className="video-description"
                  placeholder="Add a description, caption, or hashtag..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                ></textarea>
                <button className="post-button" onClick={handlePost} disabled={uploading}>
                  {uploading ? 'Uploading...' : 'Post'}
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default Create;
