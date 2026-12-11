import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useWebRTC } from '../hooks/useWebRTC';
import type { CallInfo, CallStatus } from '../hooks/useWebRTC';

interface CallContextValue {
  call: CallInfo | null;
  remoteStream: MediaStream | null;
  status: CallStatus;
  supported: boolean;
  callPeer: (peerId: string, peerName: string) => Promise<void>;
  accept: () => Promise<void>;
  reject: () => void;
  hangup: () => void;
  toggleMute: () => void;
  dismiss: () => void;
  /** Занято, если есть активный/соединяемый звонок — второй запускать нельзя. */
  busy: boolean;
}

const Ctx = createContext<CallContextValue | null>(null);

/**
 * Одна WebRTC-сессия на всё приложение: живёт над роутером страниц, поэтому
 * входящий звонок показывается, даже когда пользователь в древе или альбоме,
 * и разговор не рвётся при переключении между чатами.
 */
export function CallProvider({
  myId,
  myName,
  children,
}: {
  myId: string | undefined;
  myName: string;
  children: ReactNode;
}) {
  const webrtc = useWebRTC(myId, myName);

  const value = useMemo<CallContextValue>(
    () => ({
      call: webrtc.call,
      remoteStream: webrtc.remoteStream,
      status: webrtc.call?.status ?? 'idle',
      supported: webrtc.supported,
      callPeer: webrtc.callPeer,
      accept: webrtc.accept,
      reject: webrtc.reject,
      hangup: webrtc.hangup,
      toggleMute: webrtc.toggleMute,
      dismiss: webrtc.dismiss,
      busy: !!webrtc.call && !['ended', 'missed', 'declined', 'busy', 'failed', 'no_webrtc'].includes(webrtc.call.status),
    }),
    [webrtc],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCall(): CallContextValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCall должен использоваться внутри CallProvider');
  return ctx;
}
