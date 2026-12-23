import React from 'react';

const paths = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  calendar: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',
  plus: 'M12 5v14M5 12h14',
  posts: 'M5 5h14v14H5zM8 9h8M8 12h8M8 15h5',
  profile: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c1-4 4-6 8-6s7 2 8 6',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
};

function Icon({ name }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export default Icon;
