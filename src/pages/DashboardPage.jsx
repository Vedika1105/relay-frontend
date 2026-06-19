import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import client, { avatarUrl } from '../api/client';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';
import ChatPanel from '../components/ChatPanel';
import VoiceCallPanel from '../components/VoiceCallPanel';
import {
  Plus, Hash, Volume2, Video, ArrowLeft, LogOut, UserPlus, Users,
  Settings, Copy, Check, Camera, UserX, Ban, Crown, MessageSquare, MoreVertical, Trash2,
} from 'lucide-react';

export default function DashboardPage() {
  const { user, logout, updateUser } = useAuth();
  const [servers, setServers] = useState([]);
  const [selectedServer, setSelectedServer] = useState(null);
  const [channels, setChannels] = useState([]);
  const [selectedChannel, setSelectedChannel] = useState(null);
  const [members, setMembers] = useState([]);
  const [bans, setBans] = useState([]);

  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [showNewChannel, setShowNewChannel] = useState(false);
  const [showMembersMobile, setShowMembersMobile] = useState(false);
  const [showServerSettings, setShowServerSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [formError, setFormError] = useState('');
  const [memberError, setMemberError] = useState('');
  const [copied, setCopied] = useState(false);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);

  // Load the user's servers once, and — since most people only ever
  // belong to one or two — automatically drop them straight into the
  // first one rather than making them click through an empty state.
  useEffect(() => {
    let isCurrent = true;
    client.get('/servers/my/').then((res) => {
      if (!isCurrent) return;
      setServers(res.data);
      if (res.data.length > 0) setSelectedServer(res.data[0]);
    });
    return () => { isCurrent = false; };
  }, []);

  useEffect(() => {
    if (!selectedServer) return;
    let isCurrent = true;
    client.get(`/servers/${selectedServer.id}/channels/`).then((res) => {
      if (!isCurrent) return;
      setChannels(res.data);
      const firstText = res.data.find((c) => c.channel_type === 'text');
      setSelectedChannel(firstText || null);
    });
    client.get(`/servers/${selectedServer.id}/members/`).then((res) => {
      if (!isCurrent) return;
      setMembers(res.data);
    });
    return () => { isCurrent = false; };
  }, [selectedServer]);

  // Called from ChatPanel whenever a 'presence' event arrives over the
  // WebSocket — updates that member's live status in the panel, and if
  // it's about the logged-in user themselves, updates the cached user
  // object too so the footer reflects it without a manual profile refetch.
  function handlePresence(username, status) {
    setMembers((m) => m.map((mem) => (mem.username === username ? { ...mem, status } : mem)));
    if (username === user?.username) updateUser({ status });
  }

  // The logged-in user's own role in the currently selected server —
  // drives which member-management actions are even shown.
  const myMembership = members.find((m) => m.username === user?.username);
  const myRole = myMembership?.role;

  async function handleCreateServer(e) {
    e.preventDefault();
    setFormError('');
    const name = e.target.name.value;
    try {
      const res = await client.post('/servers/', { name, description: '' });
      setServers((s) => [...s, res.data]);
      setSelectedServer(res.data);
      setShowCreate(false);
    } catch {
      setFormError('Could not create server.');
    }
  }

  async function handleJoinServer(e) {
    e.preventDefault();
    setFormError('');
    const invite_code = e.target.invite_code.value;
    try {
      const res = await client.post('/servers/join/', { invite_code });
      setServers((s) => [...s, res.data]);
      setSelectedServer(res.data);
      setShowJoin(false);
    } catch {
      setFormError('Invalid invite code.');
    }
  }

  async function handleCreateChannel(e) {
    e.preventDefault();
    setFormError('');
    const name = e.target.name.value;
    const channel_type = e.target.channel_type.value;
    try {
      const res = await client.post(`/servers/${selectedServer.id}/channels/`, { name, channel_type, is_private: false });
      setChannels((c) => [...c, res.data]);
      setShowNewChannel(false);
    } catch {
      setFormError('Could not create channel — names must be lowercase with hyphens, no spaces.');
    }
  }

  function openProfileModal() {
    setAvatarFile(null);
    setAvatarPreview(null);
    setFormError('');
    setShowProfile(true);
  }

  function handleAvatarChange(e) {
    const file = e.target.files[0];
    if (file) {
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  }

  async function handleUpdateProfile(e) {
    e.preventDefault();
    setFormError('');
    const formData = new FormData();
    formData.append('display_name', e.target.display_name.value);
    formData.append('bio', e.target.bio.value);
    if (avatarFile) formData.append('avatar', avatarFile);
    try {
      const res = await client.put('/users/profile/', formData);
      // status is excluded deliberately — it's a live value owned by the
      // open WebSocket connection, not by this REST snapshot, so merging
      // it in here would overwrite a correct "online" with a stale read.
      const { status, ...profileFields } = res.data;
      // Django saves a new avatar upload to the same filename each time
      // (the standard pattern, so old versions don't pile up on disk),
      // which means the URL string never actually changes — so without
      // this, neither React nor the browser's cache would ever treat a
      // freshly uploaded picture as something new to fetch.
      if (profileFields.avatar) {
        profileFields.avatar = `${profileFields.avatar.split('?')[0]}?v=${Date.now()}`;
      }
      updateUser(profileFields);
      setShowProfile(false);
    } catch {
      setFormError('Could not update profile.');
    }
  }

  function handleLogoutClick(e) {
    e.stopPropagation();
    if (window.confirm('Are you sure you want to log out?')) {
      logout();
    }
  }

  function copyInviteCode() {
    navigator.clipboard.writeText(selectedServer.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function openServerSettings() {
    setShowServerSettings(true);
    if (myRole === 'owner' || myRole === 'admin') {
      try {
        const res = await client.get(`/servers/${selectedServer.id}/bans/`);
        setBans(res.data);
      } catch {
        setBans([]);
      }
    }
  }

  async function handleChangeRole(userId, role) {
    setMemberError('');
    try {
      await client.put(`/servers/${selectedServer.id}/members/${userId}/role/`, { role });
      setMembers((m) => m.map((mem) => (mem.user_id === userId ? { ...mem, role } : mem)));
    } catch (err) {
      setMemberError(err.response?.data?.error || 'Could not change role.');
    }
  }

  async function handleKick(userId, username) {
    if (!window.confirm(`Kick ${username} from this server?`)) return;
    setMemberError('');
    try {
      await client.post(`/servers/${selectedServer.id}/members/${userId}/kick/`);
      setMembers((m) => m.filter((mem) => mem.user_id !== userId));
    } catch (err) {
      setMemberError(err.response?.data?.error || 'Could not kick member.');
    }
  }

  async function handleBan(userId, username) {
    if (!window.confirm(`Ban ${username} from this server? They won't be able to rejoin with the invite code.`)) return;
    setMemberError('');
    try {
      await client.post(`/servers/${selectedServer.id}/members/${userId}/ban/`);
      setMembers((m) => m.filter((mem) => mem.user_id !== userId));
    } catch (err) {
      setMemberError(err.response?.data?.error || 'Could not ban member.');
    }
  }

  async function handleUnban(userId) {
    try {
      await client.post(`/servers/${selectedServer.id}/members/${userId}/unban/`);
      setBans((b) => b.filter((ban) => ban.user_id !== userId));
    } catch {
      // ban list will simply still show it; not worth a hard failure here
    }
  }

  async function handleTransferOwnership(userId, username) {
    if (!window.confirm(`Make ${username} the new owner? You'll become an admin instead.`)) return;
    setMemberError('');
    try {
      await client.post(`/servers/${selectedServer.id}/transfer-ownership/`, { new_owner_id: userId });
      setMembers((m) => m.map((mem) => {
        if (mem.user_id === userId) return { ...mem, role: 'owner' };
        if (mem.username === user?.username) return { ...mem, role: 'admin' };
        return mem;
      }));
    } catch (err) {
      setMemberError(err.response?.data?.error || 'Could not transfer ownership.');
    }
  }

  async function handleDeleteChannel(channelId, channelName) {
    if (!window.confirm(`Delete #${channelName}? This permanently deletes all its messages too.`)) return;
    try {
      await client.delete(`/servers/${selectedServer.id}/channels/${channelId}/`);
      setChannels((c) => c.filter((ch) => ch.id !== channelId));
      if (selectedChannel?.id === channelId) setSelectedChannel(null);
    } catch (err) {
      alert(err.response?.data?.error || 'Could not delete channel.');
    }
  }

  async function handleDeleteServer() {
    if (!window.confirm(`Delete "${selectedServer.name}" permanently? This deletes every channel and message in it and removes all members. This cannot be undone.`)) return;
    try {
      await client.delete(`/servers/${selectedServer.id}/`);
      const remaining = servers.filter((s) => s.id !== selectedServer.id);
      setServers(remaining);
      setSelectedServer(remaining.length > 0 ? remaining[0] : null);
      setShowServerSettings(false);
    } catch (err) {
      alert(err.response?.data?.error || 'Could not delete server.');
    }
  }

  function channelIcon(type) {
    if (type === 'voice') return <Volume2 size={16} />;
    if (type === 'video') return <Video size={16} />;
    return <Hash size={16} />;
  }

  function roleLabel(role) {
    return role.charAt(0).toUpperCase() + role.slice(1);
  }

  function statusLabel(status) {
    if (status === 'online') return 'Online';
    if (status === 'idle') return 'Idle';
    if (status === 'dnd') return 'Do not disturb';
    return 'Offline';
  }

  const mobileView = selectedChannel ? 'chat' : selectedServer ? 'channels' : 'servers';
  const canManageChannels = myRole === 'owner' || myRole === 'admin';

  const ROLE_RANK = { owner: 4, admin: 3, moderator: 2, member: 1 };

  const MembersList = (
    <>
      <div className="p-4 border-b border-base-300 font-display font-semibold text-sm">
        Members — {members.length}
      </div>
      {memberError && <div className="px-4 py-2 text-xs text-error">{memberError}</div>}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-1">
        {members.map((m) => {
          const isSelf = m.username === user?.username;
          const isTargetOwner = m.role === 'owner';
          const isTargetAdmin = m.role === 'admin';

          // An admin can manage moderators/members freely, but can never
          // touch another admin or promote anyone to admin — only the
          // owner can do either of those. This mirrors the backend's
          // UpdateMemberRoleView/BanMemberView checks exactly, so the UI
          // never offers an action that would just come back as a 403.
          const canManage = !isSelf && !isTargetOwner && (myRole === 'owner' || (myRole === 'admin' && !isTargetAdmin));
          const canEditRole = canManage;
          const canBan = canManage;
          const canKick = !isSelf && (ROLE_RANK[myRole] ?? 0) > (ROLE_RANK[m.role] ?? 0);
          const canMakeOwner = !isSelf && !isTargetOwner && myRole === 'owner';
          // Admins can only hand out moderator/member — promoting to
          // admin is reserved for the owner alone. Current role excluded
          // since "change to the role they already have" isn't an action.
          const roleOptions = (myRole === 'owner' ? ['admin', 'moderator', 'member'] : ['moderator', 'member'])
            .filter((r) => r !== m.role);

          return (
            <div key={m.id} className="flex items-center gap-2 py-1.5 px-1 rounded-md hover:bg-base-300/30">
              <Avatar username={m.username} src={avatarUrl(m.avatar)} status={m.status} size={30} />
              <div className="flex-1 min-w-0">
                <div className="text-sm truncate">{m.display_name || m.username}</div>
                <div className="text-xs text-base-content/50 truncate">{statusLabel(m.status)}</div>
              </div>

              <span className="badge badge-sm badge-secondary badge-outline shrink-0">{roleLabel(m.role)}</span>

              {(canEditRole || canKick || canBan || canMakeOwner) && (
                <div className="dropdown dropdown-end shrink-0">
                  <label tabIndex={0} className="btn btn-ghost btn-xs btn-circle">
                    <MoreVertical size={14} />
                  </label>
                  <ul tabIndex={0} className="dropdown-content menu menu-sm bg-base-300 rounded-box z-10 w-48 p-2 shadow gap-1">
                    {canEditRole && roleOptions.map((r) => (
                      <li key={r}>
                        <button onClick={() => handleChangeRole(m.user_id, r)}>Make {roleLabel(r)}</button>
                      </li>
                    ))}
                    {canMakeOwner && (
                      <li><button onClick={() => handleTransferOwnership(m.user_id, m.username)} className="text-warning"><Crown size={14} /> Make owner</button></li>
                    )}
                    {canBan && (
                      <li><button onClick={() => handleBan(m.user_id, m.username)} className="text-error"><Ban size={14} /> Ban</button></li>
                    )}
                    {canKick && (
                      <li><button onClick={() => handleKick(m.user_id, m.username)} className="text-error"><UserX size={14} /> Kick</button></li>
                    )}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );

  return (
    <div className="h-screen flex bg-base-100 text-base-content font-body overflow-hidden">

      {/* Servers panel */}
      <div className={`${mobileView === 'servers' ? 'flex' : 'hidden'} md:flex w-full md:w-16 flex-col bg-base-200 border-r border-base-300 md:items-center py-3`}>
        <div className="md:hidden px-4 pb-3 font-display font-semibold text-lg flex items-center gap-2">
          <MessageSquare size={20} className="text-secondary" /> Relay
        </div>
        {servers.map((s) => (
          <button
            key={s.id}
            onClick={() => setSelectedServer(s)}
            title={s.name}
            className={`flex items-center gap-3 md:gap-0 md:justify-center w-full md:w-11 md:h-11 px-4 md:px-0 py-2.5 md:py-0 rounded-xl md:rounded-2xl md:mb-2 font-display font-semibold transition ${selectedServer?.id === s.id ? 'bg-secondary text-secondary-content' : 'bg-base-300 hover:bg-base-300/70'}`}
          >
            <span className="w-9 h-9 md:w-full md:h-full flex items-center justify-center">{s.name[0].toUpperCase()}</span>
            <span className="md:hidden">{s.name}</span>
          </button>
        ))}
        <div className="flex md:flex-col gap-2 px-4 md:px-0 mt-2 md:mt-2">
          <button onClick={() => setShowCreate(true)} className="md:w-11 md:h-11 md:rounded-2xl bg-base-300 flex items-center justify-center text-success px-3 py-2 md:px-0 md:py-0 rounded-lg gap-2">
            <Plus size={18} /><span className="md:hidden">Create a server</span>
          </button>
          <button onClick={() => setShowJoin(true)} className="md:w-11 md:h-11 md:rounded-2xl bg-base-300 flex items-center justify-center px-3 py-2 md:px-0 md:py-0 rounded-lg gap-2">
            <UserPlus size={18} /><span className="md:hidden">Join a server</span>
          </button>
        </div>
      </div>

      {/* Channels panel */}
      <div className={`${mobileView === 'channels' ? 'flex' : 'hidden'} md:flex w-full md:w-60 flex-col bg-base-200/60 border-r border-base-300`}>
        <div className="p-4 border-b border-base-300 flex items-center gap-2 font-display font-semibold truncate">
          <button onClick={() => setSelectedServer(null)} className="md:hidden btn btn-ghost btn-xs btn-circle">
            <ArrowLeft size={16} />
          </button>
          <span className="flex-1 truncate">{selectedServer ? selectedServer.name : 'Select a server'}</span>
          {selectedServer && (
            <button onClick={openServerSettings} className="btn btn-ghost btn-xs btn-circle" title="Server settings">
              <Settings size={15} />
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {channels.map((c) => (
            <div key={c.id} className="group flex items-center gap-1">
              <button
                onClick={() => setSelectedChannel(c)}
                className={`flex-1 flex items-center gap-2 text-left px-3 py-2 rounded-md text-sm mb-1 transition ${selectedChannel?.id === c.id ? 'bg-base-300 text-base-content' : 'text-base-content/60 hover:bg-base-300/50 hover:text-base-content'}`}
              >
                <span className="opacity-70">{channelIcon(c.channel_type)}</span> {c.name}
              </button>
              {canManageChannels && (
                <button
                  onClick={() => handleDeleteChannel(c.id, c.name)}
                  className="opacity-0 group-hover:opacity-100 btn btn-ghost btn-xs btn-circle text-error shrink-0"
                  title="Delete channel"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          ))}
          {selectedServer && (
            <button onClick={() => setShowNewChannel(true)} className="w-full flex items-center gap-2 text-left px-3 py-2 rounded-md text-sm text-base-content/40 hover:text-base-content hover:bg-base-300/50 transition">
              <Plus size={16} /> Add channel
            </button>
          )}
        </div>
        <button onClick={openProfileModal} className="p-3 border-t border-base-300 flex items-center gap-2 hover:bg-base-300/50 transition text-left">
          <Avatar username={user?.username} src={avatarUrl(user?.avatar)} status={user?.status} size={32} />
          <div className="flex-1 min-w-0">
            <div className="text-sm truncate">{user?.display_name || user?.username}</div>
            <div className="text-xs text-base-content/50 truncate">{statusLabel(user?.status)}</div>
          </div>
          <span onClick={handleLogoutClick} title="Log out" className="btn btn-ghost btn-xs btn-circle"><LogOut size={14} /></span>
        </button>
      </div>

      {/* Chat / main panel */}
      <div className={`${mobileView === 'chat' ? 'flex' : 'hidden'} md:flex flex-1 flex-col`}>
        {selectedServer ? (
          selectedChannel ? (
            <>
              <div className="p-3 border-b border-base-300 flex items-center gap-2 font-display font-semibold">
                <button onClick={() => setSelectedChannel(null)} className="md:hidden btn btn-ghost btn-xs btn-circle">
                  <ArrowLeft size={16} />
                </button>
                {channelIcon(selectedChannel.channel_type)}
                <span className="flex-1">{selectedChannel.name}</span>
                <button onClick={() => setShowMembersMobile(true)} className="lg:hidden btn btn-ghost btn-xs btn-circle">
                  <Users size={16} />
                </button>
              </div>
              {selectedChannel.channel_type === 'text' ? (
                <ChatPanel channel={selectedChannel} onPresence={handlePresence} />
              ) : (
                <VoiceCallPanel channel={selectedChannel} members={members} />
              )}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-base-content/40">
              {channels.length === 0 ? 'Create a channel to get started' : 'Select a channel from the sidebar'}
            </div>
          )
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center px-6">
            <div className="w-16 h-16 rounded-full bg-secondary/20 flex items-center justify-center">
              <MessageSquare size={28} className="text-secondary" />
            </div>
            <p className="font-display text-xl font-semibold">Welcome to Relay</p>
            <p className="text-base-content/50 text-sm max-w-xs">Create your own server or join one with an invite code to get started.</p>
            <div className="flex gap-3">
              <button onClick={() => setShowCreate(true)} className="btn btn-secondary btn-sm gap-2"><Plus size={16} /> Create a server</button>
              <button onClick={() => setShowJoin(true)} className="btn btn-outline btn-sm gap-2"><UserPlus size={16} /> Join a server</button>
            </div>
          </div>
        )}
      </div>

      {/* Members panel — desktop only, always visible when a server is selected */}
      {selectedServer && (
        <div className="hidden lg:flex w-60 flex-col bg-base-200/60 border-l border-base-300">
          {MembersList}
        </div>
      )}

      {/* Members panel — mobile/tablet, opens as an overlay instead of a permanent column */}
      {showMembersMobile && (
        <div className="lg:hidden fixed inset-0 bg-black/60 z-40 flex justify-end">
          <div className="w-72 h-full bg-base-200 flex flex-col">
            <div className="flex items-center justify-between p-3 border-b border-base-300">
              <span className="font-display font-semibold text-sm">Members</span>
              <button onClick={() => setShowMembersMobile(false)} className="btn btn-ghost btn-xs btn-circle">×</button>
            </div>
            {MembersList}
          </div>
        </div>
      )}

      {showCreate && (
        <Modal title="Create a server" onClose={() => setShowCreate(false)}>
          <form onSubmit={handleCreateServer} className="flex flex-col gap-3">
            <input name="name" placeholder="Server name" required className="input input-bordered w-full" />
            {formError && <p className="text-error text-xs">{formError}</p>}
            <button type="submit" className="btn btn-secondary w-full">Create</button>
          </form>
        </Modal>
      )}

      {showJoin && (
        <Modal title="Join a server" onClose={() => setShowJoin(false)}>
          <form onSubmit={handleJoinServer} className="flex flex-col gap-3">
            <input name="invite_code" placeholder="Invite code" required className="input input-bordered w-full" />
            {formError && <p className="text-error text-xs">{formError}</p>}
            <button type="submit" className="btn btn-secondary w-full">Join</button>
          </form>
        </Modal>
      )}

      {showNewChannel && (
        <Modal title="Create a channel" onClose={() => setShowNewChannel(false)}>
          <form onSubmit={handleCreateChannel} className="flex flex-col gap-3">
            <input name="name" placeholder="channel-name (lowercase-hyphens)" required className="input input-bordered w-full" />
            <select name="channel_type" className="select select-bordered w-full">
              <option value="text">Text</option>
              <option value="voice">Voice</option>
              <option value="video">Video</option>
            </select>
            {formError && <p className="text-error text-xs">{formError}</p>}
            <button type="submit" className="btn btn-secondary w-full">Create</button>
          </form>
        </Modal>
      )}

      {showServerSettings && selectedServer && (
        <Modal title={selectedServer.name} onClose={() => setShowServerSettings(false)}>
          <p className="text-xs text-base-content/50 mb-2">Share this invite code so others can join</p>
          <div className="flex items-center gap-2 mb-4">
            <input readOnly value={selectedServer.invite_code} className="input input-bordered w-full text-xs" />
            <button onClick={copyInviteCode} className="btn btn-secondary btn-square">
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
          </div>

          {(myRole === 'owner' || myRole === 'admin') && (
            <>
              <p className="text-xs text-base-content/50 mb-2">Banned users</p>
              {bans.length === 0 ? (
                <p className="text-xs text-base-content/30">No one is banned.</p>
              ) : (
                <div className="flex flex-col gap-1">
                  {bans.map((b) => (
                    <div key={b.id} className="flex items-center justify-between text-sm bg-base-300/40 rounded-md px-2 py-1">
                      <span>{b.username}</span>
                      <button onClick={() => handleUnban(b.user_id)} className="btn btn-ghost btn-xs">Unban</button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {myRole === 'owner' && (
            <div className="mt-4 pt-4 border-t border-base-300">
              <button onClick={handleDeleteServer} className="btn btn-error btn-outline btn-sm w-full gap-2">
                <Trash2 size={14} /> Delete this server
              </button>
            </div>
          )}
        </Modal>
      )}

      {showProfile && (
        <Modal title="Edit profile" onClose={() => setShowProfile(false)}>
          <form onSubmit={handleUpdateProfile} className="flex flex-col gap-3">
            <div className="flex justify-center mb-1">
              <label className="cursor-pointer relative group">
                <Avatar username={user?.username} src={avatarPreview || avatarUrl(user?.avatar)} size={64} />
                <div className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition">
                  <Camera size={20} />
                </div>
                <input type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
              </label>
            </div>
            <input
              name="display_name"
              placeholder="Display name"
              defaultValue={user?.display_name || ''}
              className="input input-bordered w-full"
            />
            <textarea
              name="bio"
              placeholder="Bio"
              defaultValue={user?.bio || ''}
              className="textarea textarea-bordered w-full"
              rows={3}
            />
            {formError && <p className="text-error text-xs">{formError}</p>}
            <button type="submit" className="btn btn-secondary w-full">Save</button>
          </form>
        </Modal>
      )}
    </div>
  );
}