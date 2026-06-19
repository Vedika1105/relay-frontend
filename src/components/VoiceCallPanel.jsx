import { useState, useEffect, useRef } from 'react';
import AgoraRTC from 'agora-rtc-sdk-ng';
import client, { avatarUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Avatar from './Avatar';
import { Mic, MicOff, Video as VideoIcon, VideoOff, PhoneOff, PhoneCall } from 'lucide-react';

// A single participant's tile — its own component so the video track can be
// played into a ref with a proper useEffect, instead of an inline callback
// ref that would re-fire on every unrelated re-render of the grid.
function ParticipantTile({ username, avatarSrc, videoTrack, mutedLabel }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (videoTrack && containerRef.current) {
      videoTrack.play(containerRef.current);
    }
    return () => {
      videoTrack?.stop();
    };
  }, [videoTrack]);

  return (
    <div className="aspect-video bg-base-300 rounded-lg flex items-center justify-center relative overflow-hidden">
      {videoTrack ? (
        <div ref={containerRef} className="w-full h-full" />
      ) : (
        <Avatar username={username} src={avatarSrc} size={88} />
      )}
      <span className="absolute bottom-1 left-1 text-xs bg-black/50 rounded px-1.5 py-0.5">
        {username}{mutedLabel}
      </span>
    </div>
  );
}

export default function VoiceCallPanel({ channel, members }) {
  const { user } = useAuth();
  const isVideo = channel.channel_type === 'video';

  const [status, setStatus] = useState('idle'); // idle | joining | joined | error
  const [error, setError] = useState('');
  const [mediaWarning, setMediaWarning] = useState('');
  const [remoteUsers, setRemoteUsers] = useState([]); // [{ uid, videoTrack, audioTrack }]
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  const agoraClientRef = useRef(null);
  const localAudioTrackRef = useRef(null);
  const localVideoTrackRef = useRef(null);

  function findMember(uid) {
    return members.find((m) => String(m.user_id) === String(uid));
  }

  async function leaveCall() {
    localAudioTrackRef.current?.close();
    localVideoTrackRef.current?.close();
    localAudioTrackRef.current = null;
    localVideoTrackRef.current = null;
    try {
      await agoraClientRef.current?.leave();
    } catch {
      // already disconnected or never fully joined — nothing more to do
    }
    agoraClientRef.current = null;
    setRemoteUsers([]);
    setStatus('idle');
    setMicMuted(false);
    setCameraOff(false);
    setMediaWarning('');
  }

  // Switching away from this channel (or unmounting) should hang up too —
  // nobody wants to stay connected to a call in the background unknowingly.
  useEffect(() => {
    return () => { leaveCall(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel.id]);

  // Belt-and-suspenders presence check: rather than betting everything on
  // exactly one of 'user-joined' / 'user-info-updated' / the at-join-time
  // check reliably firing, periodically reconcile against the SDK's own
  // ground truth (client.remoteUsers) directly. This is the one source
  // that's always correct regardless of which signaling event did or
  // didn't fire, so it guarantees the tile list catches up within a
  // couple of seconds no matter what — for example, if someone's mic or
  // camera fails entirely and they never end up publishing any media.
  useEffect(() => {
    if (status !== 'joined') return;
    const interval = setInterval(() => {
      const rtcClient = agoraClientRef.current;
      if (!rtcClient) return;
      const liveUsers = rtcClient.remoteUsers;
      const liveUids = liveUsers.map((u) => u.uid);
      setRemoteUsers((prev) => {
        const stillPresent = prev.filter((u) => liveUids.includes(u.uid));
        const newOnes = liveUsers
          .filter((ru) => !stillPresent.find((u) => u.uid === ru.uid))
          .map((ru) => ({ uid: ru.uid, videoTrack: null, audioTrack: null }));
        return newOnes.length > 0 || stillPresent.length !== prev.length
          ? [...stillPresent, ...newOnes]
          : prev;
      });
    }, 1500);
    return () => clearInterval(interval);
  }, [status]);

  function describeMediaError(err) {
    if (err?.code === 'PERMISSION_DENIED') return 'permission denied';
    if (err?.code === 'DEVICE_NOT_FOUND') return 'no device found';
    return 'unavailable';
  }

  async function joinCall() {
    setStatus('joining');
    setError('');
    setMediaWarning('');
    try {
      const res = await client.get(`/calls/${channel.id}/token/`);
      const { app_id, token, channel_name, uid } = res.data;

      const rtcClient = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
      agoraClientRef.current = rtcClient;

      // Adds a participant the moment they're present in the channel,
      // regardless of whether they ever publish any media — this matters
      // for someone with no working mic in an audio channel, since they'd
      // never call publish() at all, and 'user-published' would never
      // fire for them even though they're genuinely connected.
      function addPresence(remoteUser) {
        setRemoteUsers((prev) =>
          prev.find((u) => u.uid === remoteUser.uid)
            ? prev
            : [...prev, { uid: remoteUser.uid, videoTrack: null, audioTrack: null }]
        );
      }

      // Shared by both paths below: people who publish AFTER we've joined
      // (caught via the event) and people who were already publishing
      // BEFORE we joined (checked explicitly right after join succeeds).
      async function subscribeAndTrack(remoteUser, mediaType) {
        await rtcClient.subscribe(remoteUser, mediaType);
        if (mediaType === 'audio') remoteUser.audioTrack?.play();
        setRemoteUsers((prev) => {
          const existing = prev.find((u) => u.uid === remoteUser.uid);
          const updated = {
            uid: remoteUser.uid,
            videoTrack: mediaType === 'video' ? remoteUser.videoTrack : existing?.videoTrack ?? null,
            audioTrack: mediaType === 'audio' ? remoteUser.audioTrack : existing?.audioTrack ?? null,
          };
          return existing
            ? prev.map((u) => (u.uid === remoteUser.uid ? updated : u))
            : [...prev, updated];
        });
      }

      rtcClient.on('user-joined', (remoteUser) => addPresence(remoteUser));
      rtcClient.on('user-published', (remoteUser, mediaType) => subscribeAndTrack(remoteUser, mediaType));

      // A third, redundant presence signal alongside 'user-joined' and the
      // already-present check below — this fires for mute/unmute-style
      // signaling messages even from users who never end up publishing
      // anything, so it can catch a present participant the other two
      // paths might miss.
      rtcClient.on('user-info-updated', (uid) => {
        setRemoteUsers((prev) =>
          prev.find((u) => u.uid === uid) ? prev : [...prev, { uid, videoTrack: null, audioTrack: null }]
        );
      });

      rtcClient.on('user-unpublished', (remoteUser, mediaType) => {
        setRemoteUsers((prev) => prev.map((u) =>
          u.uid === remoteUser.uid
            ? { ...u, [mediaType === 'video' ? 'videoTrack' : 'audioTrack']: null }
            : u
        ));
      });

      rtcClient.on('user-left', (remoteUser) => {
        setRemoteUsers((prev) => prev.filter((u) => u.uid !== remoteUser.uid));
      });

      // The channel join itself is the one step that's truly fatal if it
      // fails — it means the token/credentials/connection are bad, not
      // just that this machine lacks a mic or camera.
      await rtcClient.join(app_id, channel_name, token, uid);

      // Anyone who joined before us needs the same two things: an
      // immediate presence entry, and a subscribe for anything they'd
      // already published before we got here.
      for (const remoteUser of rtcClient.remoteUsers) {
        addPresence(remoteUser);
        if (remoteUser.hasAudio) await subscribeAndTrack(remoteUser, 'audio');
        if (remoteUser.hasVideo) await subscribeAndTrack(remoteUser, 'video');
      }

      // Local capture devices degrade gracefully instead of failing the
      // whole call — a missing mic or camera just means you can watch and
      // listen without being able to speak or show video, same as most
      // real calling apps behave when a device isn't available.
      const tracksToPublish = [];
      const warnings = [];

      try {
        const audioTrack = await AgoraRTC.createMicrophoneAudioTrack();
        localAudioTrackRef.current = audioTrack;
        tracksToPublish.push(audioTrack);
      } catch (micErr) {
        console.warn('Microphone unavailable:', micErr);
        warnings.push(`microphone ${describeMediaError(micErr)}`);
      }

      if (isVideo) {
        try {
          const videoTrack = await AgoraRTC.createCameraVideoTrack();
          localVideoTrackRef.current = videoTrack;
          tracksToPublish.push(videoTrack);
        } catch (camErr) {
          console.warn('Camera unavailable:', camErr);
          warnings.push(`camera ${describeMediaError(camErr)}`);
        }
      }

      if (tracksToPublish.length > 0) {
        await rtcClient.publish(tracksToPublish);
      }

      if (warnings.length > 0) {
        setMediaWarning(`Joined, but ${warnings.join(' and ')} — you can still watch and listen.`);
      }
      setStatus('joined');
    } catch (err) {
      console.error(err);
      // The channel join may have already succeeded before this failed —
      // leave it cleanly so we don't strand a phantom connection that
      // other participants would still see as present.
      try { await agoraClientRef.current?.leave(); } catch {}
      agoraClientRef.current = null;
      setError(err.response?.data?.error || 'Could not join the call — check your connection and try again.');
      setStatus('error');
    }
  }

  async function toggleMic() {
    if (!localAudioTrackRef.current) return;
    const next = !micMuted;
    await localAudioTrackRef.current.setEnabled(!next);
    setMicMuted(next);
  }

  async function toggleCamera() {
    if (!localVideoTrackRef.current) return;
    const next = !cameraOff;
    await localVideoTrackRef.current.setEnabled(!next);
    setCameraOff(next);
  }

  if (status === 'idle' || status === 'error') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center px-6">
        <div className="w-16 h-16 rounded-full bg-secondary/20 flex items-center justify-center">
          <PhoneCall size={28} className="text-secondary" />
        </div>
        <p className="font-display text-lg font-semibold">{isVideo ? 'Video' : 'Voice'} channel — #{channel.name}</p>
        {error && <p className="text-error text-sm max-w-xs">{error}</p>}
        <button onClick={joinCall} className="btn btn-secondary gap-2">
          <PhoneCall size={16} /> Join call
        </button>
      </div>
    );
  }

  if (status === 'joining') {
    return (
      <div className="flex-1 flex items-center justify-center text-base-content/50">
        Joining call…
      </div>
    );
  }

  const allParticipants = [{ uid: 'local', isLocal: true }, ...remoteUsers];

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {mediaWarning && (
        <div className="px-4 py-2 text-xs text-warning bg-warning/10 border-b border-base-300">{mediaWarning}</div>
      )}
      <div className="flex-1 overflow-y-auto p-4 grid gap-4 grid-cols-1 sm:grid-cols-2 content-start">
        {allParticipants.map((p) => {
          const member = p.isLocal ? null : findMember(p.uid);
          const username = p.isLocal
            ? (user?.display_name || user?.username)
            : (member?.display_name || member?.username || `User ${p.uid}`);
          const avatarSrc = p.isLocal ? avatarUrl(user?.avatar) : avatarUrl(member?.avatar);
          const videoTrack = isVideo
            ? (p.isLocal ? (cameraOff ? null : localVideoTrackRef.current) : p.videoTrack)
            : null;
          const isMuted = p.isLocal ? (micMuted || !localAudioTrackRef.current) : !p.audioTrack;

          return (
            <ParticipantTile
              key={p.uid}
              username={username}
              avatarSrc={avatarSrc}
              videoTrack={videoTrack}
              mutedLabel={isMuted ? ' (muted)' : ''}
            />
          );
        })}
      </div>

      <div className="p-4 border-t border-base-300 flex items-center justify-center gap-3">
        <button
          onClick={toggleMic}
          disabled={!localAudioTrackRef.current}
          title={!localAudioTrackRef.current ? 'No microphone detected' : undefined}
          className={`btn btn-circle ${!localAudioTrackRef.current ? 'btn-disabled' : micMuted ? 'btn-error' : 'btn-ghost'}`}
        >
          {!localAudioTrackRef.current || micMuted ? <MicOff size={18} /> : <Mic size={18} />}
        </button>
        {isVideo && (
          <button
            onClick={toggleCamera}
            disabled={!localVideoTrackRef.current}
            title={!localVideoTrackRef.current ? 'No camera detected' : undefined}
            className={`btn btn-circle ${!localVideoTrackRef.current ? 'btn-disabled' : cameraOff ? 'btn-error' : 'btn-ghost'}`}
          >
            {!localVideoTrackRef.current || cameraOff ? <VideoOff size={18} /> : <VideoIcon size={18} />}
          </button>
        )}
        <button onClick={leaveCall} className="btn btn-circle btn-error">
          <PhoneOff size={18} />
        </button>
      </div>
    </div>
  );
}