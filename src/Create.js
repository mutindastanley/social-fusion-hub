import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Create.css';

function Create() {
  const [selectedChannels, setSelectedChannels] = useState([]);
  const [videoPreview, setVideoPreview] = useState(null);
  const [description, setDescription] = useState('');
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
    if (file) {
      const videoURL = URL.createObjectURL(file);
      setVideoPreview(videoURL);
    }
  };

  const handlePost = () => {
    // Placeholder function for handling post action
    console.log('Post submitted with description:', description);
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
                <button className="post-button" onClick={handlePost}>
                  Post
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
