import { AppProvider, useApp } from './store';
import { I18nProvider } from './i18n';
import { CallProvider } from './context/CallContext';
import { ToastProvider } from './context/ToastContext';
import Register from './components/Register';
import Layout from './components/Layout';
import CallWidget from './components/CallWidget';

function Shell() {
  const { currentUser, passwordRecoveryPending } = useApp();
  return currentUser && !passwordRecoveryPending ? <Layout /> : <Register />;
}

export default function App() {
  return (
    <I18nProvider>
      <ToastProvider>
        <AppProvider>
          <ShellInner />
        </AppProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

/**
 * Встраиваем CallProvider в Shell, чтобы он имел доступ к currentUser
 * и мог передавать myId/myName в useWebRTC.
 */
function ShellInner() {
  const { currentUser, passwordRecoveryPending } = useApp();
  if (!currentUser || passwordRecoveryPending) return <Shell />;
  return (
    <CallProvider myId={currentUser.id} myName={currentUser.full_name}>
      <Shell />
      <CallWidget />
    </CallProvider>
  );
}