import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../supabaseClient';

export type CallStatus =
  | 'idle'
  | 'calling'
  | 'incoming'
  | 'connecting'
  | 'connected'
  | 'failed'
  | 'busy'
  | 'no_webrtc'
  /** Промежуточные итоги: карточка держит их пару секунд и закрывается сама. */
  | 'declined'
  | 'missed'
  | 'ended';

export interface CallInfo {
  peerId: string;
  peerName: string;
  status: CallStatus;
  /** Длительность разговора в секундах. */
  secs: number;
  muted: boolean;
  outgoing: boolean;
}

/**
 * Signal message. Every user owns one realtime channel `call-<user_id>`, so all
 * signalling travels point-to-point through the callee's channel.
 */
type Signal =
  | { kind: 'ringing'; callId: string; from: string; fromName: string }
  | { kind: 'offer'; callId: string; from: string; fromName: string; sdp: string; ice: RTCIceCandidateInit[] }
  | { kind: 'answer'; callId: string; from: string; sdp: string; ice: RTCIceCandidateInit[] }
  | { kind: 'ice'; callId: string; from: string; candidate: RTCIceCandidateInit }
  | { kind: 'bye'; callId: string; from: string }
  | { kind: 'busy'; callId: string; from: string };

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const ECHO_TRACK: MediaStreamConstraints = {
  audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
};

/** Сколько карточка висит в финальном состоянии (ended/missed/busy/…). */
const FINAL_HOLD_MS = 3500;
/** Не взяли трубку — закрываем вызов. */
const CALL_TIMEOUT_MS = 40000;

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const isSupported = () =>
  typeof RTCPeerConnection !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

/** Кандидаты, уже «приросшие» к SDP — отправляем их вместе с offer/answer. */
function candidatesFromSdp(sdp: string): RTCIceCandidateInit[] {
  return (sdp.match(/a=candidate:.+/g) ?? []).map((line) => ({ candidate: line.slice(2) }));
}

export function useWebRTC(myId: string | undefined, myName: string) {
  const [call, setCall] = useState<CallInfo | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const channelRef = useRef<any>(null);
  const holdTimerRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);

  /** Актуальное состояние для async-колбэков — иначе читаем устаревший стейт. */
  const stRef = useRef<{ callId: string | null; status: CallStatus }>({ callId: null, status: 'idle' });
  const peerRef = useRef<{ id: string; name: string; outgoing: boolean }>({ id: '', name: '', outgoing: false });
  const secsRef = useRef(0);
  const pendingOfferRef = useRef<Extract<Signal, { kind: 'offer' }> | null>(null);
  const iceQueueRef = useRef<RTCIceCandidateInit[]>([]);
  const identityRef = useRef({ id: myId ?? '', name: myName });
  identityRef.current = { id: myId ?? '', name: myName };

  const setStatus = useCallback((status: CallStatus) => {
    stRef.current.status = status;
    setCall((prev) => (prev ? { ...prev, status } : prev));
  }, []);

  const clearHold = useCallback(() => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const stopTick = useCallback(() => {
    if (tickRef.current) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }, []);

  const closeResources = useCallback(() => {
    stopTick();
    clearHold();
    try {
      pcRef.current?.close();
    } catch {
      /* уже закрыт */
    }
    pcRef.current = null;
    micRef.current?.getTracks().forEach((t) => t.stop());
    micRef.current = null;
    setRemoteStream(null);
    pendingOfferRef.current = null;
    iceQueueRef.current = [];
    secsRef.current = 0;
  }, [stopTick, clearHold]);

  /** Полная остановка без показа финального статуса. */
  const teardown = useCallback(() => {
    closeResources();
    stRef.current = { callId: null, status: 'idle' };
    peerRef.current = { id: '', name: '', outgoing: false };
    setCall(null);
  }, [closeResources]);

  /** Показываем финальный статус и сами убираем карточку через FINAL_HOLD_MS. */
  const finishWith = useCallback(
    (status: CallStatus) => {
      stopTick();
      clearHold();
      closeResources();
      const { id, name, outgoing } = peerRef.current;
      stRef.current = { callId: null, status };
      setCall({ peerId: id, peerName: name, status, secs: secsRef.current, muted: false, outgoing });
      holdTimerRef.current = window.setTimeout(() => {
        stRef.current = { callId: null, status: 'idle' };
        peerRef.current = { id: '', name: '', outgoing: false };
        setCall(null);
      }, FINAL_HOLD_MS);
    },
    [closeResources, stopTick, clearHold],
  );

  const send = useCallback(async (payload: Signal) => {
    const ch = channelRef.current;
    if (!ch) return;
    try {
      await ch.send({ type: 'broadcast', event: 'call', payload });
    } catch {
      /* канал ещё не подписан: сигнал потеряется, но есть повторные */
    }
  }, []);

  const startTick = useCallback(() => {
    stopTick();
    tickRef.current = window.setInterval(() => {
      secsRef.current += 1;
      setCall((prev) => (prev && prev.status === 'connected' ? { ...prev, secs: secsRef.current } : prev));
    }, 1000);
  }, [stopTick]);

  const flushIce = useCallback(async (pc: RTCPeerConnection) => {
    const queue = iceQueueRef.current;
    iceQueueRef.current = [];
    for (const c of queue) {
      try {
        await pc.addIceCandidate(c);
      } catch {
        /* один плохой кандидат не рвёт звонок */
      }
    }
  }, []);

  const makePeer = useCallback(
    () => {
      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;

      if (micRef.current) {
        micRef.current.getTracks().forEach((t) => pc.addTrack(t, micRef.current!));
      }

      const remote = new MediaStream();
      setRemoteStream(remote);
      pc.ontrack = (e) => {
        e.streams[0]?.getTracks().forEach((t) => remote.addTrack(t));
        // addTrack к существующему MediaStream не триггерит React — перевыставляем.
        setRemoteStream(new MediaStream(remote.getTracks()));
      };

      pc.onicecandidate = (e) => {
        if (!e.candidate || !stRef.current.callId) return;
        void send({
          kind: 'ice',
          callId: stRef.current.callId,
          from: identityRef.current.id,
          candidate: e.candidate.toJSON(),
        });
      };

      pc.onconnectionstatechange = () => {
        const s = pc.connectionState;
        if (s === 'connected') {
          setStatus('connected');
          startTick();
        } else if (s === 'failed') {
          setStatus('failed');
          finishWith('failed');
        } else if (s === 'disconnected') {
          // WebRTC иногда восстанавливается сам: даём 5 секунд, потом рвём.
          window.setTimeout(() => {
            if (pcRef.current === pc && pc.connectionState === 'disconnected') finishWith('ended');
          }, 5000);
        }
      };

      return pc;
    },
    [send, setStatus, startTick, finishWith],
  );

  const getMic = useCallback(async (): Promise<MediaStream> => {
    if (micRef.current) return micRef.current;
    const stream = await navigator.mediaDevices.getUserMedia(ECHO_TRACK);
    micRef.current = stream;
    return stream;
  }, []);

  /** Кратковременная карточка с ошибкой без запуска RTCPeerConnection. */
  const showQuickStatus = useCallback(
    (status: CallStatus, peerId: string, peerName: string) => {
      peerRef.current = { id: peerId, name: peerName, outgoing: true };
      stRef.current = { callId: null, status };
      setCall({ peerId, peerName, status, secs: 0, muted: false, outgoing: true });
      holdTimerRef.current = window.setTimeout(() => {
        stRef.current = { callId: null, status: 'idle' };
        peerRef.current = { id: '', name: '', outgoing: false };
        setCall(null);
      }, FINAL_HOLD_MS);
    },
    [],
  );

  // === Исходящий ===

  const callPeer = useCallback(
    async (peerId: string, peerName: string) => {
      const me = identityRef.current.id;
      if (!me) return;
      if (stRef.current.status !== 'idle') return;
      if (!isSupported()) {
        showQuickStatus('no_webrtc', peerId, peerName);
        return;
      }

      try {
        await getMic();
      } catch {
        showQuickStatus('failed', peerId, peerName);
        return;
      }

      const callId = uid();
      peerRef.current = { id: peerId, name: peerName, outgoing: true };
      stRef.current = { callId, status: 'calling' };
      setCall({ peerId, peerName, status: 'calling', secs: 0, muted: false, outgoing: true });

      const pc = makePeer();

      // Сначала «звонок», чтобы собеседник показал UI до начала переговоров.
      await send({ kind: 'ringing', callId, from: me, fromName: identityRef.current.name });

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
      } catch {
        finishWith('failed');
        return;
      }

      // Даём ICE-сбору собраться: offer уйдёт уже с кандидатами, что спасает
      // в сетях, где у собеседника нет собственного STUN-пути.
      await new Promise((r) => window.setTimeout(r, 1200));
      if (stRef.current.callId !== callId) return;

      await send({
        kind: 'offer',
        callId,
        from: me,
        fromName: identityRef.current.name,
        sdp: pc.localDescription?.sdp ?? '',
        ice: candidatesFromSdp(pc.localDescription?.sdp ?? ''),
      });

      window.setTimeout(() => {
        if (stRef.current.callId === callId && stRef.current.status === 'calling') {
          void send({ kind: 'bye', callId, from: identityRef.current.id });
          finishWith('missed');
        }
      }, CALL_TIMEOUT_MS);
    },
    [getMic, makePeer, send, finishWith, showQuickStatus],
  );

  // === Входящий ===

  const accept = useCallback(async () => {
    const offer = pendingOfferRef.current;
    const st = stRef.current;
    if (!offer || !st.callId) return;

    try {
      await getMic();
    } catch {
      void send({ kind: 'bye', callId: st.callId, from: identityRef.current.id });
      finishWith('failed');
      return;
    }

    const pc = makePeer();
    setStatus('connecting');

    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
      for (const c of offer.ice) {
        try {
          await pc.addIceCandidate(c);
        } catch {
          /* ignore */
        }
      }
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
    } catch {
      finishWith('failed');
      return;
    }

    await new Promise((r) => window.setTimeout(r, 800));
    if (stRef.current.callId !== offer.callId) return;

    pendingOfferRef.current = null;
    await send({
      kind: 'answer',
      callId: offer.callId,
      from: identityRef.current.id,
      sdp: pc.localDescription?.sdp ?? '',
      ice: candidatesFromSdp(pc.localDescription?.sdp ?? ''),
    });
    void flushIce(pc);
  }, [flushIce, getMic, makePeer, send, setStatus, finishWith]);

  const reject = useCallback(() => {
    const st = stRef.current;
    if (st.callId) void send({ kind: 'bye', callId: st.callId, from: identityRef.current.id });
    pendingOfferRef.current = null;
    finishWith('declined');
  }, [finishWith, send]);

  const hangup = useCallback(() => {
    const st = stRef.current;
    if (st.callId) void send({ kind: 'bye', callId: st.callId, from: identityRef.current.id });
    finishWith(st.status === 'connected' ? 'ended' : 'declined');
  }, [finishWith, send]);

  const toggleMute = useCallback(() => {
    const stream = micRef.current;
    if (!stream) return;
    const next = !stream.getAudioTracks().some((t) => t.enabled);
    stream.getAudioTracks().forEach((t) => (t.enabled = next));
    setCall((prev) => (prev ? { ...prev, muted: next } : prev));
  }, []);

  const dismiss = useCallback(() => {
    teardown();
  }, [teardown]);

  // === Роутер входящих сигналов ===

  const handleSignalRef = useRef<(msg: Signal) => void>(() => undefined);
  handleSignalRef.current = (msg: Signal) => {
    const me = identityRef.current.id;
    if (!me || msg.from === me) return;
    const st = stRef.current;

    if (msg.kind === 'ringing') {
      if (st.status === 'idle') {
        peerRef.current = { id: msg.from, name: msg.fromName, outgoing: false };
        stRef.current = { callId: msg.callId, status: 'incoming' };
        setCall({ peerId: msg.from, peerName: msg.fromName, status: 'incoming', secs: 0, muted: false, outgoing: false });
      } else if (st.callId !== msg.callId) {
        void send({ kind: 'busy', callId: msg.callId, from: me });
      }
      return;
    }

    if (msg.kind === 'offer') {
      if (st.status === 'connected' || st.status === 'connecting') {
        void send({ kind: 'busy', callId: msg.callId, from: me });
        return;
      }
      pendingOfferRef.current = msg;
      peerRef.current = { id: msg.from, name: msg.fromName, outgoing: false };
      stRef.current = { callId: msg.callId, status: 'incoming' };
      setCall({ peerId: msg.from, peerName: msg.fromName, status: 'incoming', secs: 0, muted: false, outgoing: false });
      window.setTimeout(() => {
        if (stRef.current.callId === msg.callId && stRef.current.status === 'incoming') {
          void send({ kind: 'bye', callId: msg.callId, from: identityRef.current.id });
          finishWith('missed');
        }
      }, CALL_TIMEOUT_MS);
      return;
    }

    if (msg.kind === 'answer') {
      if (msg.callId !== st.callId) return;
      const pc = pcRef.current;
      if (!pc) return;
      setStatus('connecting');
      void (async () => {
        try {
          await pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp });
          for (const c of msg.ice) {
            try {
              await pc.addIceCandidate(c);
            } catch {
              /* ignore */
            }
          }
          await flushIce(pc);
        } catch {
          finishWith('failed');
        }
      })();
      return;
    }

    if (msg.kind === 'ice') {
      if (msg.callId !== st.callId) return;
      const pc = pcRef.current;
      if (pc && pc.remoteDescription) {
        void pc.addIceCandidate(msg.candidate).catch(() => undefined);
      } else {
        iceQueueRef.current.push(msg.candidate);
      }
      return;
    }

    // bye / busy
    if (st.callId && msg.callId !== st.callId) return;
    if (msg.kind === 'busy') {
      finishWith('busy');
    } else {
      finishWith(st.status === 'connected' ? 'ended' : 'missed');
    }
  };

  // Один персональный канал на весь сеанс — звонок виден на любой странице.
  useEffect(() => {
    if (!myId) return;
    const channel = supabase.channel(`call-${myId}`, { config: { broadcast: { self: false } } });
    channel.on('broadcast', { event: 'call' }, ({ payload }: any) => {
      if (payload && typeof payload === 'object' && typeof payload.kind === 'string') {
        handleSignalRef.current(payload as Signal);
      }
    });
    channel.subscribe();
    channelRef.current = channel;

    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current);
      channelRef.current = null;
      teardown();
    };
  }, [myId, teardown]);

  return {
    call,
    remoteStream,
    supported: isSupported(),
    callPeer,
    accept,
    reject,
    hangup,
    toggleMute,
    dismiss,
  };
}
