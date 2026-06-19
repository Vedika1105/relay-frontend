import { useState, useEffect } from 'react';

// Shows the user's uploaded avatar if they have one, otherwise
// auto-generates a consistent identicon from their username via DiceBear —
// no upload flow needed, no backend changes, just a URL.
export default function Avatar({ username, src, size = 36, status }) {
  const fallback = `https://api.dicebear.com/7.x/identicon/svg?seed=${encodeURIComponent(username || 'user')}&backgroundColor=2a2139`;
  const [failed, setFailed] = useState(false);

  // If a different avatar URL comes in (new upload, different user),
  // give it a fresh chance rather than staying stuck on a past failure.
  useEffect(() => setFailed(false), [src]);

  const imgSrc = (!src || failed) ? fallback : src;

  const statusColor =
    status === 'online' ? 'bg-success' :
    status === 'idle' ? 'bg-warning' :
    status === 'dnd' ? 'bg-error' : 'bg-base-300';

  return (
    <div className="relative inline-block" style={{ width: size, height: size }}>
      <img
        src={imgSrc}
        alt={username}
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className="rounded-full object-cover bg-base-300"
      />
      {status && (
        <span
          className={`absolute bottom-0 right-0 rounded-full border-2 border-base-200 ${statusColor}`}
          style={{ width: size * 0.32, height: size * 0.32 }}
        />
      )}
    </div>
  );
}