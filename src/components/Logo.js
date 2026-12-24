import React from 'react';

// The mark beside the name. The browser and home-screen icons in public/ are made from the same file.
function Logo({ className = 'logo' }) {
  return (
    <span className={className}>
      <img src={`${process.env.PUBLIC_URL}/logo.svg`} alt="" />
      Velquista
    </span>
  );
}

export default Logo;
