import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Phone, PhoneCall, PhoneOff, Video, VideoOff, X } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { startIncomingCallRingtone, stopIncomingCallRingtone } from '../lib/notificationSound';

const LIVEKIT_CLIENT_MODULE = 'https://esm.sh/livekit-client@2.26.3';
type CallKind = 'voice' | 'video';
type CallRecord = {
  id: string;
  caller_id: string;
  conversation_id?: string | null;
  room_name: string;
  call_type: CallKind;
  status: string;
  created_at?: string;
  ringing_expires_at?: string;
  started_at?: string | null;
  duration_seconds?: number;
};
type CallPeer = { id: string; full_name?: string; display_name?: string; avatar_url?: string };
type LiveKitRoom = any;
type Props = { user: { id: string }; targetUser?: CallPeer | null; conversationId?: string };

type ActiveCall = { call: CallRecord; peer: CallPeer; direction: 'incoming' | 'outgoing' };

export const KonectaCallManager: React.FC<Props> = ({ user, targetUser, conversationId }) => {
  const [incoming, setIncoming] = useState<{ call: CallRecord; peer: CallPeer } | null>(null);
  const [active, setActive] = useState<ActiveCall | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [serverAccepted, setServerAccepted] = useState(false);
  const [remoteJoined, setRemoteJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [speakerReady, setSpeakerReady] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState('');
  const roomRef = useRef<LiveKitRoom | null>(null);
  const sdkRef = useRef<any>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<ActiveCall | null>(null);
  const busyRef = useRef(false);
  const joinedSentRef = useRef(false);

  useEffect(() => { activeRef.current = active; }, [active]);

  useEffect(() => {
    if (!incoming || active) {
      stopIncomingCallRingtone();
      return;
    }
    startIncomingCallRingtone();
    return () => stopIncomingCallRingtone();
  }, [incoming?.call.id, Boolean(active)]);

  const callApi = useCallback(async (payload: Record<string, unknown>) => {
    const { data, error: invokeError } = await supabase.functions.invoke('konecta-calls', { body: payload });
    if (invokeError) throw new Error(invokeError.message || 'Não foi possível contactar o serviço de chamadas.');
    if (data?.error) throw new Error(data.error);
    return data;
  }, []);

  const peerName = (peer?: CallPeer | null) => peer?.full_name || peer?.display_name || 'Utilizador KONECTA';

  const attachTrack = useCallback((track: any, participant: any, isLocal = false) => {
    const container = mediaRef.current;
    if (!container) return;
    const element = track.attach();
    element.dataset.participant = participant?.identity || (isLocal ? 'local' : 'remote');
    if (track.kind === 'video') {
      (element as HTMLVideoElement).playsInline = true;
      element.autoplay = true;
      element.className = isLocal
        ? 'absolute right-4 top-4 z-20 h-36 w-28 rounded-2xl border-2 border-white/80 bg-black object-cover shadow-2xl sm:h-44 sm:w-36'
        : 'h-full w-full rounded-2xl bg-black object-cover';
      if (isLocal) element.dataset.local = 'true';
    } else {
      element.autoplay = true;
      element.className = 'hidden';
    }
    container.appendChild(element);
    if (track.kind === 'audio') void element.play?.().catch(() => setSpeakerReady(false));
  }, []);

  const markLiveKitJoined = useCallback(async (callId: string) => {
    if (joinedSentRef.current) return;
    joinedSentRef.current = true;
    try {
      await callApi({ action: 'joined', callId });
    } catch (e) {
      joinedSentRef.current = false;
      console.warn('Não foi possível registar a entrada na sala LiveKit:', e);
    }
  }, [callApi]);

  const loadIncoming = useCallback(async () => {
    if (!user?.id || activeRef.current) return;
    const { data: rows, error: queryError } = await supabase
      .from('konecta_call_participants')
      .select('call_id, role, status')
      .eq('user_id', user.id)
      .eq('role', 'participant')
      .eq('status', 'ringing')
      .limit(1);
    if (queryError || !rows?.length) return;
    const { data: call } = await supabase.from('konecta_calls').select('*').eq('id', rows[0].call_id).maybeSingle();
    if (!call || call.status !== 'ringing') return;
    if (call.ringing_expires_at && new Date(call.ringing_expires_at).getTime() <= Date.now()) {
      try { await callApi({ action: 'expire', callId: call.id }); } catch { /* the next refresh can retry */ }
      return;
    }
    const { data: profile } = await supabase.from('profiles').select('user_id, full_name, display_name, avatar_url').eq('user_id', call.caller_id).maybeSingle();
    setIncoming({ call: call as CallRecord, peer: { id: call.caller_id, ...(profile || {}) } });
  }, [user?.id, callApi]);

  useEffect(() => {
    if (!user?.id) return;
    void loadIncoming();
    const timer = window.setInterval(() => void loadIncoming(), 3000);
    const channel = supabase.channel(`konecta-calls-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'konecta_call_participants', filter: `user_id=eq.${user.id}` }, () => void loadIncoming())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'konecta_calls' }, (payload: any) => {
        const call = payload.new as CallRecord | undefined;
        if (call?.caller_id === user.id && call.status === 'ongoing') {
          setServerAccepted(true);
          setActive(current => current?.call.id === call.id ? { ...current, call } : current);
        }
        if (call?.id === activeRef.current?.call.id && ['ended', 'rejected', 'missed', 'cancelled'].includes(call.status)) {
          void finishLocalCall();
        }
      })
      .subscribe();
    return () => { window.clearInterval(timer); void supabase.removeChannel(channel); };
  }, [user?.id, loadIncoming]);

  const finishLocalCall = async () => {
    const room = roomRef.current;
    roomRef.current = null;
    if (room) await room.disconnect();
    if (mediaRef.current) mediaRef.current.replaceChildren();
    setActive(null); setIncoming(null); setConnected(false); setRemoteJoined(false); setServerAccepted(false);
    setConnecting(false); setMuted(false); setCameraOn(false); setElapsedSeconds(0); joinedSentRef.current = false;
  };

  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(() => setElapsedSeconds(value => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [connected]);

  const formattedDuration = `${Math.floor(elapsedSeconds / 60).toString().padStart(2, '0')}:${(elapsedSeconds % 60).toString().padStart(2, '0')}`;

  // If nobody answers before the database expiry time, persist a missed call.
  useEffect(() => {
    if (!active || active.direction !== 'outgoing' || serverAccepted || !active.call.ringing_expires_at) return;
    const expireIfNeeded = async () => {
      if (new Date(active.call.ringing_expires_at!).getTime() <= Date.now()) {
        try { await callApi({ action: 'expire', callId: active.call.id }); }
        catch (e) { console.warn('Não foi possível marcar a chamada como perdida:', e); }
      }
    };
    const timer = window.setInterval(() => void expireIfNeeded(), 1500);
    void expireIfNeeded();
    return () => window.clearInterval(timer);
  }, [active?.call.id, active?.call.ringing_expires_at, active?.direction, serverAccepted, callApi]);

  const connectRoom = async (callId: string, kind: CallKind) => {
    setConnecting(true);
    setConnected(false);
    setRemoteJoined(false);
    setElapsedSeconds(0);
    setError('');
    joinedSentRef.current = false;
    try {
      const credentials = await callApi({ action: 'token', callId });
      // The LiveKit browser SDK is loaded on demand; all media signaling remains in the official SDK.
      const sdk = await import(/* @vite-ignore */ LIVEKIT_CLIENT_MODULE);
      sdkRef.current = sdk;
      const room = new sdk.Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;

      const onRemoteJoined = (participant: any) => {
        if (!participant) return;
        setRemoteJoined(true);
        setConnected(true);
        void markLiveKitJoined(callId);
      };
      room.on(sdk.RoomEvent.ParticipantConnected, onRemoteJoined);
      if (sdk.RoomEvent.ParticipantActive) room.on(sdk.RoomEvent.ParticipantActive, onRemoteJoined);
      room.on(sdk.RoomEvent.TrackSubscribed, (track: any, publication: any, participant: any) => {
        attachTrack(track, participant);
        setRemoteJoined(true);
        setConnected(true);
        void markLiveKitJoined(callId);
      });
      room.on(sdk.RoomEvent.TrackUnsubscribed, (track: any) => track.detach().forEach((el: HTMLElement) => el.remove()));
      room.on(sdk.RoomEvent.ParticipantDisconnected, () => {
        const stillHasPeer = room.remoteParticipants.size > 0;
        setRemoteJoined(stillHasPeer);
        setConnected(stillHasPeer && room.state === 'connected');
      });
      room.on(sdk.RoomEvent.Disconnected, () => { setConnected(false); setRemoteJoined(false); });
      room.on(sdk.RoomEvent.Reconnecting, () => setConnected(false));
      room.on(sdk.RoomEvent.Reconnected, () => {
        if (room.remoteParticipants.size > 0) onRemoteJoined([...room.remoteParticipants.values()][0]);
      });
      room.on(sdk.RoomEvent.AudioPlaybackStatusChanged, () => setSpeakerReady(room.canPlaybackAudio));

      await room.connect(credentials.serverUrl, credentials.token);
      await room.localParticipant.setMicrophoneEnabled(true);
      if (kind === 'video') {
        await room.localParticipant.setCameraEnabled(true);
        setCameraOn(true);
        const localCamera = room.localParticipant.getTrackPublication(sdk.Track.Source.Camera)?.videoTrack;
        if (localCamera) attachTrack(localCamera, room.localParticipant, true);
      }
      for (const participant of room.remoteParticipants.values()) {
        for (const publication of participant.trackPublications.values()) {
          if (publication.track) attachTrack(publication.track, participant);
        }
        onRemoteJoined(participant);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao ligar à chamada.');
    } finally {
      setConnecting(false);
    }
  };

  const startCall = async (kind: CallKind) => {
    if (!targetUser?.id || busyRef.current || active) return;
    busyRef.current = true;
    setError(''); setServerAccepted(false); setRemoteJoined(false); setConnected(false); setElapsedSeconds(0);
    try {
      const data = await callApi({ action: 'create', targetUserId: targetUser.id, callType: kind, conversationId });
      const call = data.call as CallRecord;
      setActive({ call, peer: targetUser, direction: 'outgoing' });
      setIncoming(null);
      await connectRoom(call.id, kind);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível iniciar a chamada.');
    } finally { busyRef.current = false; }
  };

  // The chat header dispatches these events so call controls stay beside the contact name.
  useEffect(() => {
    const voice = () => void startCall('voice');
    const video = () => void startCall('video');
    window.addEventListener('konecta:start-voice-call', voice);
    window.addEventListener('konecta:start-video-call', video);
    return () => {
      window.removeEventListener('konecta:start-voice-call', voice);
      window.removeEventListener('konecta:start-video-call', video);
    };
  });

  const acceptCall = async () => {
    if (!incoming || busyRef.current) return;
    stopIncomingCallRingtone();
    busyRef.current = true;
    setRemoteJoined(false); setConnected(false); setElapsedSeconds(0);
    try {
      await callApi({ action: 'accept', callId: incoming.call.id });
      setServerAccepted(true);
      setActive({ ...incoming, call: { ...incoming.call, status: 'ongoing' }, direction: 'incoming' });
      setIncoming(null);
      await connectRoom(incoming.call.id, incoming.call.call_type);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível atender.');
    } finally { busyRef.current = false; }
  };

  const endCall = async () => {
    stopIncomingCallRingtone();
    const current = activeRef.current;
    if (current) {
      try {
        const shouldCancel = current.direction === 'outgoing' && !serverAccepted && !remoteJoined;
        await callApi({ action: shouldCancel ? 'cancel' : 'end', callId: current.call.id });
      } catch (e) { console.warn('Falha ao encerrar chamada no servidor', e); }
    }
    await finishLocalCall();
  };

  const rejectCall = async () => {
    if (!incoming) return;
    stopIncomingCallRingtone();
    try { await callApi({ action: 'reject', callId: incoming.call.id }); }
    catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível recusar.'); }
    setIncoming(null);
  };

  const toggleMute = async () => {
    const next = !muted;
    try { await roomRef.current?.localParticipant.setMicrophoneEnabled(!next); setMuted(next); }
    catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível alterar o microfone.'); }
  };

  const toggleCamera = async () => {
    const next = !cameraOn;
    try {
      await roomRef.current?.localParticipant.setCameraEnabled(next);
      setCameraOn(next);
      if (!next && mediaRef.current) mediaRef.current.querySelectorAll('[data-local="true"]').forEach(el => el.remove());
      if (next && roomRef.current && mediaRef.current) {
        const sdk = sdkRef.current;
        const track = roomRef.current.localParticipant.getTrackPublication(sdk.Track.Source.Camera)?.videoTrack;
        if (track) attachTrack(track, roomRef.current.localParticipant, true);
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível alterar a câmara.'); }
  };

  useEffect(() => () => { void roomRef.current?.disconnect(); }, []);

  const callStatus = connected
    ? 'Em curso'
    : connecting
      ? 'A ligar…'
      : active?.direction === 'outgoing' && !serverAccepted
        ? 'A chamar…'
        : serverAccepted
          ? 'A estabelecer ligação…'
          : 'A aguardar resposta…';

  return <>
    {error && !active && !incoming && <div className="fixed bottom-24 right-4 z-[150] max-w-xs rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 shadow-lg">{error}</div>}

    {incoming && !active && (
      <div className="fixed inset-0 z-[250] flex items-center justify-center bg-[#041329]/75 p-4 backdrop-blur-md">
        <div className="w-full max-w-sm rounded-[2rem] border border-white/60 bg-white p-7 text-center shadow-2xl">
          <div className="mx-auto mb-5 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-blue-100 bg-blue-50 text-konecta-navy shadow-lg">
            {incoming.peer.avatar_url ? <img src={incoming.peer.avatar_url} alt="" className="h-full w-full object-cover" /> : <PhoneCall size={34} />}
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[.22em] text-blue-600">KONECTA · Chamada recebida</p>
          <h3 className="mt-2 text-2xl font-bold text-slate-900">{peerName(incoming.peer)}</h3>
          <p className="mt-1 text-sm text-slate-500">{incoming.call.call_type === 'video' ? 'Videochamada' : 'Chamada de voz'}</p>
          <p className="mt-4 text-xs text-slate-400">Atende para iniciar a ligação.</p>
          <div className="mt-7 flex justify-center gap-10">
            <button onClick={() => void rejectCall()} className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-200 transition hover:scale-105" aria-label="Recusar chamada"><PhoneOff size={25} /></button>
            <button onClick={() => void acceptCall()} className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-200 transition hover:scale-105" aria-label="Atender chamada"><Phone size={25} /></button>
          </div>
          {error && <p className="mt-4 text-xs text-red-600">{error}</p>}
        </div>
      </div>
    )}

    {active && (
      <div className="fixed inset-0 z-[260] flex items-center justify-center bg-[#020817]/95 p-0 backdrop-blur-xl sm:p-5">
        <div className="relative flex h-[100dvh] max-h-[960px] w-full max-w-5xl flex-col overflow-hidden bg-gradient-to-b from-[#153d6d] via-[#0b2343] to-[#06152b] text-white shadow-2xl sm:h-[min(94dvh,900px)] sm:rounded-[2rem] sm:border sm:border-white/10">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(74,150,226,.3),transparent_72%)]" />
          <header className="relative z-10 flex items-center justify-between px-5 py-5 sm:px-8">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15">{active.call.call_type === 'video' ? <Video size={20} /> : <Phone size={20} />}</div>
              <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-blue-200/75">KONECTA · {active.call.call_type === 'video' ? 'Videochamada' : 'Chamada de voz'}</p><h3 className="mt-0.5 font-semibold">{peerName(active.peer)}</h3></div>
            </div>
            <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-[11px] font-semibold ${connected ? 'border-emerald-300/20 bg-emerald-400/15 text-emerald-200' : 'border-amber-200/15 bg-amber-300/10 text-amber-100'}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-300' : 'animate-pulse bg-amber-300'}`} />{callStatus}
            </span>
          </header>

          <main className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-3 pb-3 sm:px-7">
            {active.call.call_type === 'video' ? (
              <div className="relative h-full max-h-[700px] w-full overflow-hidden rounded-[1.7rem] bg-[#020813] ring-1 ring-white/10 shadow-2xl">
                <div ref={mediaRef} className="relative h-full w-full [&_video:not([data-local])]:h-full [&_video:not([data-local])]:w-full [&_video:not([data-local])]:object-cover" />
                {!remoteJoined && <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#143b68] to-[#06152b]">
                  <div className="mb-5 flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-white/10 text-3xl font-bold shadow-xl">{active.peer.avatar_url ? <img src={active.peer.avatar_url} alt="" className="h-full w-full object-cover" /> : peerName(active.peer).slice(0, 1).toUpperCase()}</div>
                  <p className="text-xl font-semibold">{peerName(active.peer)}</p><p className="mt-2 text-sm text-blue-100/70">{callStatus === 'A chamar…' ? 'A aguardar que atenda…' : 'A estabelecer ligação segura…'}</p>
                </div>}
                <div className="absolute bottom-4 left-4 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-xs backdrop-blur">{connected ? formattedDuration : '00:00'}</div>
              </div>
            ) : (
              <div ref={mediaRef} className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[1.7rem]">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(75,139,203,.25),transparent_55%)]" />
                <div className={`relative flex h-36 w-36 items-center justify-center overflow-hidden rounded-full border-[3px] border-white/20 bg-white/10 text-4xl font-bold shadow-[0_0_80px_rgba(69,145,220,.24)] ${connected ? 'ring-4 ring-emerald-300/20' : ''}`}>
                  {active.peer.avatar_url ? <img src={active.peer.avatar_url} alt="" className="h-full w-full object-cover" /> : peerName(active.peer).slice(0, 1).toUpperCase()}
                </div>
                <h2 className="relative mt-6 text-2xl font-bold">{peerName(active.peer)}</h2>
                <p className="relative mt-2 text-sm text-blue-100/70">{connected ? 'Ligação segura estabelecida' : callStatus === 'A chamar…' ? 'A chamar · à espera de resposta' : 'A estabelecer ligação…'}</p>
                <div className="relative mt-5 rounded-full border border-white/10 bg-white/10 px-6 py-2 font-mono text-lg tracking-[.18em]">{connected ? formattedDuration : '— — : — —'}</div>
                
              </div>
            )}
          </main>

          <footer className="relative z-10 flex items-center justify-center gap-5 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 sm:pb-7">
            <div className="flex flex-col items-center gap-2"><button onClick={() => void toggleMute()} disabled={!connected} className={`flex h-14 w-14 items-center justify-center rounded-full ring-1 ring-white/10 transition ${muted ? 'bg-white text-slate-900' : 'bg-white/10 hover:bg-white/20'} disabled:opacity-40`} aria-label={muted ? 'Ativar microfone' : 'Silenciar microfone'}>{muted ? <MicOff /> : <Mic />}</button><span className="text-[10px] text-blue-100/70">{muted ? 'Silenciado' : 'Microfone'}</span></div>
            {active.call.call_type === 'video' && <div className="flex flex-col items-center gap-2"><button onClick={() => void toggleCamera()} disabled={!connected} className={`flex h-14 w-14 items-center justify-center rounded-full ring-1 ring-white/10 transition ${!cameraOn ? 'bg-white text-slate-900' : 'bg-white/10 hover:bg-white/20'} disabled:opacity-40`} aria-label={cameraOn ? 'Desligar câmara' : 'Ligar câmara'}>{cameraOn ? <Video /> : <VideoOff />}</button><span className="text-[10px] text-blue-100/70">Câmara</span></div>}
            <div className="flex flex-col items-center gap-2"><button onClick={() => void endCall()} className="flex h-[4.25rem] w-[4.25rem] rotate-[135deg] items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-950/40 transition hover:scale-105 hover:bg-rose-500" aria-label="Terminar chamada"><PhoneOff size={25} /></button><span className="text-[10px] text-blue-100/70">Terminar</span></div>
            {!speakerReady && <button onClick={() => { void roomRef.current?.startAudio().then(() => setSpeakerReady(true)); }} className="rounded-full bg-amber-400 px-3 py-2 text-xs font-semibold text-slate-900">Ativar áudio</button>}
            <button onClick={() => void endCall()} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-300 hover:bg-white/10" aria-label="Fechar"><X /></button>
          </footer>
          {error && <p className="absolute bottom-28 left-4 right-4 z-20 rounded-xl bg-red-950/90 p-3 text-center text-sm text-red-100">{error}</p>}
        </div>
      </div>
    )}
  </>;
};
