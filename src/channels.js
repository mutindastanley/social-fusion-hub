// Channels marked "available" can be chosen for a post. Keep in sync with server/posts.js
const channels = [
  { id: 'facebook', name: 'Facebook Page', available: true },
  { id: 'instagram', name: 'Instagram', available: true },
  { id: 'linkedin', name: 'LinkedIn', available: false },
  { id: 'tiktok', name: 'TikTok', available: false },
  { id: 'youtube', name: 'YouTube', available: false },
  { id: 'x', name: 'X', available: false },
];

export const availableChannels = channels.filter((channel) => channel.available);
export default channels;
