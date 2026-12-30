import CopyGameLink from './CopyGameLink';
import Icon from './Icon';
import InstallSteps from './InstallSteps';
import type { useInstall } from './hooks/useInstall';
import Modal from './Modal';

export default function InstallDialog({ install, onDismiss }: {
  install: ReturnType<typeof useInstall>; onDismiss: () => void;
}) {
  const native = install.canPrompt || install.pending;
  return <Modal titleId="install-title" className="install-dialog" onShow={install.clearMessage} onDismiss={onDismiss}>
    <div className="dialog-heading">
      <img className="app-icon" src={`${import.meta.env.BASE_URL}icons/glow-192.png`} alt="" />
      <h2 id="install-title">Install Glow Words</h2>
    </div>
    <p>Keep Glow Words on your home screen and play offline after your first visit.</p>
    {!native && <>
      <InstallSteps embedded={install.embedded} />
      <details className="install-copy" open={install.embedded}>
        <summary>Copy the game link</summary>
        <CopyGameLink showLabel={false} />
      </details>
    </>}
    {native && <button autoFocus={!install.embedded} className="primary-button" aria-disabled={install.pending} onClick={install.request}><Icon name="install" />{install.pending ? 'Installing…' : 'Install app'}</button>}
    <div role="status">{install.message}</div>
    <button type="button" className="quiet-button" onClick={onDismiss}>Not now</button>
  </Modal>;
}
