import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import Icon from './Icon';
import Logo from './Logo';

const links = [
  { to: '/home', label: 'Home', icon: 'home' },
  { to: '/calendar', label: 'Calendar', icon: 'calendar' },
  { to: '/create', label: 'Create', icon: 'plus' },
  { to: '/posts', label: 'Posts', icon: 'posts' },
  { to: '/profile', label: 'Profile', icon: 'profile' },
];

function Layout() {
  return (
    <div className="shell">
      <nav className="nav" aria-label="Main">
        <Logo className="wordmark" />
        {links.map(({ to, label, icon }) => (
          <NavLink key={to} to={to} className={`nav-link nav-${icon}`}>
            <span className="nav-icon"><Icon name={icon} /></span>
            {label}
          </NavLink>
        ))}
      </nav>
      <main className="page"><Outlet /></main>
    </div>
  );
}

export default Layout;
