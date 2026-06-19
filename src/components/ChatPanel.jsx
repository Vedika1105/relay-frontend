import { useState, useEffect, useRef } from 'react';
import client, { buildWsUrl, avatarUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Avatar from './Avatar';
import { Send, Trash2, Pencil, X, Check, Paperclip, File as FileIcon } from 'lucide-react';

const IMAGE_EXTENSIONS    = ['.jpg', '.jpeg', '.png'];
const ALLOWED_EXTENSIONS  = [...IMAGE_EXTENSIONS, '.pdf', '.txt', '.doc', '.docx', '.zip'];
const MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_MESSAGE_LENGTH  = 2000;

function getExtension(filename) {
  const idx = filename.lastIndexOf('.');
  return idx === -1 ? '' : filename.slice(idx).toLowerCase();
}

function isImageAttachment(filename) {
  return IMAGE_EXTENSIONS.includes(getExtension(filename || ''));
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ChatPanel({ channel, onPresence }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [input, setInput] = useState('');
  const [wsError, setWsError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [attachFile, setAttachFile] = useState(null);
  const [attachError, setAttachError] = useState('');
  const [uploading, setUploading] = useState(false);
  const wsRef = useRef(null);
  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    let isCurrent = true;
    let didOpen = false;
    setMessages([]);
    setWsError('');
    setAttachFile(null);
    setAttachError('');

    client.get(`/messages/${channel.id}/`).then((res) => {
      if (!isCurrent) return;
      setMessages(res.data.results.map((m) => ({ ...m, attachment_url: m.attachment })));
      setNextCursor(res.data.next_cursor);
      setHasMore(res.data.has_more);
    });

    const ws = new WebSocket(buildWsUrl(channel.id));
    wsRef.current = ws;

    ws.onopen = () => {
      didOpen = true;
      onPresence?.(user?.username, 'online');
    };

    ws.onmessage = (e) => {
      if (!isCurrent) return;
      const data = JSON.parse(e.data);

      if (data.error) {
        setWsError(data.error);
        return;
      }

      if (data.event === 'send') {
        setMessages((m) => [...m, {
          id: data.message_id,
          content: data.content,
          sender_username: data.sender,
          created_at: data.created_at,
          is_edited: false,
          attachment_url: data.attachment_url,
          attachment_name: data.attachment_name,
          attachment_size: data.attachment_size,
        }]);
      } else if (data.event === 'delete') {
        setMessages((m) => m.filter((msg) => msg.id !== data.message_id));
      } else if (data.event === 'edit') {
        setMessages((m) => m.map((msg) =>
          msg.id === data.message_id ? { ...msg, content: data.content, is_edited: true } : msg
        ));
      } else if (data.event === 'presence' && data.user !== user?.username) {
        onPresence?.(data.user, data.status);
      }
    };

    ws.onclose = () => {
      if (!isCurrent) return;
      if (!didOpen) {
        setWsError('Could not connect to this channel.');
      } else {
        onPresence?.(user?.username, 'offline');
      }
    };

    return () => {
      isCurrent = false;
      ws.close();
    };
  }, [channel.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  function loadOlder() {
    client.get(`/messages/${channel.id}/?before=${nextCursor}`).then((res) => {
      setMessages((m) => [...res.data.results.map((r) => ({ ...r, attachment_url: r.attachment })), ...m]);
      setNextCursor(res.data.next_cursor);
      setHasMore(res.data.has_more);
    });
  }

  function handleAttachChange(e) {
    const file = e.target.files[0];
    if (!file) return;

    if (file.name.split('.').length !== 2) {
      setAttachError('Filename must have exactly one extension.');
      e.target.value = '';
      return;
    }
    if (!ALLOWED_EXTENSIONS.includes(getExtension(file.name))) {
      setAttachError('That file type is not allowed.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_ATTACHMENT_SIZE) {
      setAttachError('File must be smaller than 5MB.');
      e.target.value = '';
      return;
    }

    setAttachError('');
    setAttachFile(file);
  }

  async function send() {
    const content = input.trim();
    if (!content && !attachFile) return;

    if (content.length > MAX_MESSAGE_LENGTH) {
      setAttachError(`Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }

    if (attachFile) {
      setUploading(true);
      setAttachError('');
      try {
        const formData = new FormData();
        formData.append('attachment', attachFile);
        if (content) formData.append('content', content);
        await client.post(`/messages/${channel.id}/attachment/`, formData);
        setInput('');
        setAttachFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
      } catch (err) {
        setAttachError(err.response?.data?.error || 'Could not send attachment.');
      } finally {
        setUploading(false);
      }
      return;
    }

    if (wsRef.current?.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'send', content }));
    setInput('');
  }

  function deleteMessage(id) {
    wsRef.current?.send(JSON.stringify({ type: 'delete', message_id: id }));
  }

  function startEdit(m) {
    setEditingId(m.id);
    setEditValue(m.content);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditValue('');
  }

  function submitEdit() {
    const content = editValue.trim();
    if (!content) return;
    if (content.length > MAX_MESSAGE_LENGTH) {
      setAttachError(`Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }
    wsRef.current?.send(JSON.stringify({ type: 'edit', message_id: editingId, content }));
    cancelEdit();
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {hasMore && (
          <button onClick={loadOlder} className="btn btn-ghost btn-xs w-full mb-3">
            Load older messages
          </button>
        )}
        {messages.map((m) => (
          <div key={m.id} className="group flex gap-3 py-1.5 hover:bg-base-200/40 rounded-md px-2 -mx-2">
            <Avatar username={m.sender_username} src={avatarUrl(m.sender_avatar)} size={36} />
            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-semibold text-sm">{m.sender_username}</span>
                <span className="text-xs text-base-content/40">
                  {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                {m.is_edited && <span className="text-xs text-base-content/30">(edited)</span>}
              </div>
              {editingId === m.id ? (
                <div className="flex items-center gap-2 mt-1">
                  <input
                    autoFocus
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') submitEdit();
                      if (e.key === 'Escape') cancelEdit();
                    }}
                    className="input input-bordered input-sm flex-1"
                  />
                  <button onClick={submitEdit} className="btn btn-ghost btn-xs btn-circle text-success"><Check size={14} /></button>
                  <button onClick={cancelEdit} className="btn btn-ghost btn-xs btn-circle"><X size={14} /></button>
                </div>
              ) : (
                <>
                  {m.content && <p className="text-sm break-words">{m.content}</p>}
                  {m.attachment_url && (
                    isImageAttachment(m.attachment_name) ? (
                      <a href={avatarUrl(m.attachment_url)} target="_blank" rel="noopener noreferrer" className="inline-block mt-1">
                        <img
                          src={avatarUrl(m.attachment_url)}
                          alt={m.attachment_name}
                          className="max-w-xs max-h-60 rounded-lg border border-base-300"
                        />
                      </a>
                    ) : (
                      <a
                        href={avatarUrl(m.attachment_url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-2 px-3 py-2 bg-base-200 rounded-lg text-sm hover:bg-base-300 transition max-w-xs"
                      >
                        <FileIcon size={16} className="text-base-content/60 flex-shrink-0" />
                        <span className="truncate">{m.attachment_name}</span>
                        <span className="text-xs text-base-content/40 flex-shrink-0">{formatFileSize(m.attachment_size)}</span>
                      </a>
                    )
                  )}
                </>
              )}
            </div>
            {m.sender_username === user?.username && editingId !== m.id && (
              <div className="opacity-0 group-hover:opacity-100 flex gap-1 self-start">
                <button onClick={() => startEdit(m)} className="btn btn-ghost btn-xs btn-circle">
                  <Pencil size={14} />
                </button>
                <button onClick={() => deleteMessage(m.id)} className="btn btn-ghost btn-xs btn-circle text-error">
                  <Trash2 size={14} />
                </button>
              </div>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {wsError && <div className="px-4 py-1 text-xs text-error">{wsError}</div>}
      {attachError && <div className="px-4 py-1 text-xs text-error">{attachError}</div>}

      <div className="p-3 border-t border-base-300">
        {attachFile && (
          <div className="flex items-center gap-2 mb-2 px-2 py-1 bg-base-200 rounded-lg text-sm w-fit">
            <span className="truncate max-w-[200px]">{attachFile.name}</span>
            <span className="text-xs text-base-content/40">{formatFileSize(attachFile.size)}</span>
            <button
              onClick={() => { setAttachFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
              className="btn btn-ghost btn-xs btn-circle"
            >
              <X size={12} />
            </button>
          </div>
        )}
        <div className="flex gap-2">
          <input ref={fileInputRef} type="file" onChange={handleAttachChange} className="hidden" />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            title="Attach a file"
            className="btn btn-ghost btn-square"
          >
            <Paperclip size={18} />
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && send()}
            placeholder={`Message #${channel.name}`}
            disabled={uploading}
            className="input input-bordered flex-1"
          />
          {input.length > 1800 && (
            <span className={`text-xs self-center ${input.length > MAX_MESSAGE_LENGTH ? 'text-error' : 'text-base-content/40'}`}>
              {input.length}/{MAX_MESSAGE_LENGTH}
            </span>
          )}
          <button onClick={send} disabled={uploading} className="btn btn-secondary btn-square">
            <Send size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}