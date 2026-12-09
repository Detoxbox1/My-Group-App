/** Mock data for Phase 1 UI. Replaced by Supabase queries from Phase 2 onward. */

export interface MockUser {
  id: string;
  name: string;
  username: string;
  initials: string;
  color: string;
  online: boolean;
}

export const me: MockUser = {
  id: 'me',
  name: 'Rafi Ahmed',
  username: 'rafi_ahmed',
  initials: 'RA',
  color: '#086BFA',
  online: true,
};

export const friends: MockUser[] = [
  { id: 'u1', name: 'Sadia Islam', username: 'sadia.i', initials: 'SI', color: '#742BEB', online: true },
  { id: 'u2', name: 'Tanvir Hasan', username: 'tanvir_h', initials: 'TH', color: '#086BFA', online: true },
  { id: 'u3', name: 'Nusrat Jahan', username: 'nusratj', initials: 'NJ', color: '#FF6B6B', online: false },
  { id: 'u4', name: 'Imran Kabir', username: 'imran.k', initials: 'IK', color: '#2ED573', online: true },
  { id: 'u5', name: 'Farhana Akter', username: 'farhana.a', initials: 'FA', color: '#FFA502', online: false },
  { id: 'u6', name: 'Shakib Rahman', username: 'shakib.r', initials: 'SR', color: '#00C2D1', online: true },
];

export interface MockChat {
  id: string;
  user: MockUser;
  lastMessage: string;
  time: string;
  unread: number;
  pinned?: boolean;
  muted?: boolean;
  typing?: boolean;
}

export const chats: MockChat[] = [
  { id: 'c1', user: friends[0], lastMessage: 'The design looks amazing! 🔥', time: '2m', unread: 2, pinned: true, typing: true },
  { id: 'c2', user: friends[1], lastMessage: 'See you at the meeting tonight', time: '18m', unread: 0, pinned: true },
  { id: 'c3', user: friends[3], lastMessage: 'Photo', time: '1h', unread: 1 },
  { id: 'c4', user: friends[5], lastMessage: 'Thanks for the update!', time: '3h', unread: 0, muted: true },
  { id: 'c5', user: friends[2], lastMessage: 'Let me check and call you back', time: '1d', unread: 0 },
  { id: 'c6', user: friends[4], lastMessage: 'Voice message', time: '2d', unread: 0 },
];

export interface MockRequest {
  user: MockUser;
  mutual: number;
}

export const friendRequests: MockRequest[] = [
  { user: { id: 'r1', name: 'Rakib Sarker', username: 'rakib.s', initials: 'RS', color: '#742BEB', online: true }, mutual: 8 },
  { user: { id: 'r2', name: 'Mim Chowdhury', username: 'mim.c', initials: 'MC', color: '#FF6B6B', online: false }, mutual: 3 },
];

export interface MockGroup {
  id: string;
  name: string;
  members: number;
  initials: string;
  color: string;
  lastMessage: string;
  time: string;
  unread: number;
}

export const groups: MockGroup[] = [
  { id: 'g1', name: 'My Group — Dev Team', members: 12, initials: 'MG', color: '#086BFA', lastMessage: 'Nusrat: Pushed the new build ✅', time: '5m', unread: 4 },
  { id: 'g2', name: 'Family', members: 8, initials: 'FM', color: '#2ED573', lastMessage: 'Mom: Dinner at 8', time: '1h', unread: 0 },
  { id: 'g3', name: 'UI/UX Bangladesh', members: 240, initials: 'UX', color: '#742BEB', lastMessage: 'Tanvir: New Figma plugin', time: '5h', unread: 12, },
  { id: 'g4', name: 'Weekend Football', members: 16, initials: 'WF', color: '#FFA502', lastMessage: 'Imran: Field booked for Friday', time: '1d', unread: 0 },
];

export interface MockMessage {
  id: string;
  text: string;
  mine: boolean;
  time: string;
  status?: 'sent' | 'delivered' | 'seen';
  reaction?: string;
}

export const messages: MockMessage[] = [
  { id: 'm1', text: 'Hey! Did you see the new My Group designs?', mine: false, time: '9:41 AM' },
  { id: 'm2', text: 'Yes! The dark navy theme looks so premium 🔥', mine: true, time: '9:42 AM', status: 'seen' },
  { id: 'm3', text: 'The electric blue accents are perfect', mine: true, time: '9:42 AM', status: 'seen', reaction: '❤️' },
  { id: 'm4', text: 'Exactly what we planned. Can we add the stories row to the home screen too?', mine: false, time: '9:44 AM' },
  { id: 'm5', text: 'Already on the list — coming in v1.5 along with the feed.', mine: true, time: '9:45 AM', status: 'delivered' },
  { id: 'm6', text: 'The design looks amazing! 🔥', mine: false, time: '9:47 AM' },
];

export const stories = [
  { id: 's0', user: me, mine: true, hasNew: false },
  { id: 's1', user: friends[0], mine: false, hasNew: true },
  { id: 's2', user: friends[1], mine: false, hasNew: true },
  { id: 's3', user: friends[3], mine: false, hasNew: true },
  { id: 's4', user: friends[5], mine: false, hasNew: false },
  { id: 's5', user: friends[2], mine: false, hasNew: true },
];

export const notifications = [
  { id: 'n1', icon: 'person-add', color: '#086BFA', text: 'Rakib Sarker sent you a friend request', time: '10m' },
  { id: 'n2', icon: 'chatbubble', color: '#742BEB', text: 'Sadia Islam sent you 2 messages', time: '15m' },
  { id: 'n3', icon: 'people', color: '#2ED573', text: 'You were added to "UI/UX Bangladesh"', time: '1h' },
  { id: 'n4', icon: 'heart', color: '#FF6B6B', text: 'Tanvir liked your post', time: '2h' },
];
