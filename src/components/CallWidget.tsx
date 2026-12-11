import { useEffect, useRef } from 'react';
import { Phone, PhoneOff, Mic, MicOff, User, X, PhoneIncoming, PhoneOutgoing, ShieldAlert } from 'lucide-react';
import { useI18n } from '../i18n';
import { useCall } from '../context/CallContext';
import type { CallStatus } from '../hooks/useWebRTC';

const FINAL: CallStatus[] = ['ended', 'missed', 'declined', 'busy', 'failed', 'no_webrtc'];

function mmss(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Карточка активного звонка. Состояние берётся из CallProvider, поэтому
 * разговор живёт поверх любой страницы и не рвётся при смене раздела.
 */
export default function CallWidget() {
  const { t } = useI18n();
  const { call, remoteStream, accept, reject, hangup, toggleMute, dismiss } = useCall();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // srcObject выставляется императивно: React не умеет биндить MediaStream.
  useEffect(() => {
    const el = audioRef.current;
    if (el) el.srcObject = remoteStream;
  }, [remoteStream]);

  // Esc закрывает финальную карточку.
  useEffect(() => {
    if (!call || !FINAL.includes(call.status)) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [call, dismiss]);

  if (!call) return null;

  const status = call.status;
  const isFinal = FINAL.includes(status);
  const isIncoming = status === 'incoming';
  const isConnected = status === 'connected';
  const name = call.peerName || call.peerId;

  const statusLine = () => {
    switch (status) {
      case 'calling':
        return t('messages.calling');
      case 'incoming':
        return t('messages.ringing');
      case 'connecting':
        return t('messages.connecting');
      case 'connected':
        return mmss(call.secs);
      case 'busy':
        return t('messages.busy');
      case 'missed':
        return call.outgoing ? t('messages.noanswer') : t('messages.missedCall');
      case 'declined':
        return t('messages.declined');
      case 'no_webrtc':
        return t('messages.noWebrtc');
      case 'failed':
        return t('messages.callFailed');
      case 'ended':
        return t('messages.ended');
      default:
        return '';
    }
  };

  return (
    <>
      {/* Скрытый аудиоплеер собеседника. playsInline обязательно для iOS. */}
      <audio ref={audioRef} autoPlay playsInline />

      {isIncoming ? (
        // Входящий — полноэкранная «звонилка», чтобы её невозможно было промахнуться мимо кнопки.
        <div className="fixed inset-0 z-[100] bg-bark/80 dark:bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-sm rounded-[2rem] bg-white dark:bg-[#232020] shadow-warm-lg p-6 text-center animate-slide-up">
            <div className="relative w-24 h-24 mx-auto mb-4">
              <span className="absolute inset-0 rounded-full bg-sage/30 animate-pulse-ring" />
              <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-sage to-terra flex items-center justify-center text-white shadow-warm">
                <User size={40} />
              </div>
            </div>
            <p className="text-xs uppercase tracking-wider text-sage font-semibold mb-1">{t('messages.incoming').replace('{name}', name)}</p>
            <h3 className="font-serif text-2xl text-bark dark:text-white mb-6 break-words">{name}</h3>
            <div className="flex items-center justify-center gap-8">
              <button
                onClick={reject}
                className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition active:scale-90 shadow-warm"
                aria-label={t('messages.decline')}
              >
                <PhoneOff size={26} />
              </button>
              <button
                onClick={() => void accept()}
                className="w-16 h-16 rounded-full bg-sage hover:bg-sageDark text-white flex items-center justify-center transition active:scale-90 shadow-warm animate-float"
                aria-label={t('messages.answer')}
              >
                <Phone size={26} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] md:bottom-6 right-3 md:right-6 z-[100] w-[min(320px,calc(100vw-1.5rem))] rounded-[1.5rem] bg-white dark:bg-[#232020] border border-bark/10 dark:border-white/10 shadow-warm-lg overflow-hidden animate-slide-up">
          <div
            className={`px-4 py-3 text-white ${
              isFinal ? 'bg-gradient-to-r from-barkLight to-bark dark:from-[#3a352f] dark:to-[#2a2624]' : 'bg-gradient-to-r from-terra to-terraDark'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="relative w-10 h-10 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                {isFinal ? (
                  <ShieldAlert size={18} />
                ) : (
                  <span className={call.outgoing ? '' : 'rotate-180'}>
                    <PhoneOutgoing size={18} />
                  </span>
                )}
                {isConnected && <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-green-400 border-2 border-white" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-sm truncate">{name}</p>
                <p className="text-[11px] text-white/85 truncate">{statusLine()}</p>
              </div>
              {isFinal && (
                <button onClick={dismiss} className="p-1.5 rounded-lg hover:bg-white/15 text-white/80" aria-label={t('common.close')}>
                  <X size={16} />
                </button>
              )}
            </div>
          </div>

          {!isFinal && (
            <div className="p-3 flex items-center justify-center gap-3 bg-cream/60 dark:bg-black/20">
              {status !== 'calling' && (
                <button
                  onClick={toggleMute}
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition active:scale-90 ${
                    call.muted ? 'bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-300' : 'bg-white dark:bg-black/40 text-bark dark:text-white border border-bark/10 dark:border-white/10'
                  }`}
                  title={call.muted ? t('messages.unmute') : t('messages.mute')}
                >
                  {call.muted ? <MicOff size={18} /> : <Mic size={18} />}
                </button>
              )}
              <button
                onClick={hangup}
                className="w-12 h-12 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition active:scale-90 shadow-warm"
                title={t('messages.hangup')}
              >
                <PhoneOff size={20} />
              </button>
              {isIncoming && (
                <button
                  onClick={() => void accept()}
                  className="w-11 h-11 rounded-full bg-sage text-white flex items-center justify-center transition active:scale-90"
                  title={t('messages.answer')}
                >
                  <PhoneIncoming size={18} />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
