import { useState, useRef, useCallback, type DragEvent } from 'react';
import { checkUpload, confirmUpload, cancelUploadCheck, type CheckUploadResult } from '../../api/client';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { UploadIcon } from '../Icons';

interface Props {
  onUploaded: (chatId: number) => void;
}

type FileStatus = 'pending' | 'uploading' | 'processing' | 'done' | 'error' | 'skipped';

interface FileEntry {
  id: string;
  file: File;
  status: FileStatus;
  progress: number;
  error?: string;
}

type UploadPhase =
  | { phase: 'idle' }
  | { phase: 'uploading'; fileId: string }
  | { phase: 'awaiting-merge'; fileId: string; result: CheckUploadResult }
  | { phase: 'processing'; fileId: string };

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace('.', ',')}k`;
  return String(n);
}

let entryId = 0;
function makeId(): string {
  return `f-${Date.now()}-${++entryId}`;
}

function statusIcon(status: FileStatus): string {
  switch (status) {
    case 'done': return '\u2705';
    case 'error': return '\u274C';
    case 'skipped': return '\u23ED\uFE0F';
    case 'uploading': case 'processing': return '\u23F3';
    default: return '';
  }
}

export function UploadPanel({ onUploaded }: Props) {
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [myName, setMyName] = useState(() => localStorage.getItem('whatsapp-my-name') || '');
  const [dragging, setDragging] = useState(false);
  const [uploadState, setUploadState] = useState<UploadPhase>({ phase: 'idle' });
  const inputRef = useRef<HTMLInputElement>(null);
  const mergeResolveRef = useRef<((action: 'merge' | 'skip') => void) | null>(null);

  const isProcessing = uploadState.phase !== 'idle';

  const addFiles = useCallback((newFiles: File[]) => {
    const zips = newFiles.filter(f => f.name.endsWith('.zip'));
    if (zips.length === 0) return;
    setFiles(prev => [
      ...prev,
      ...zips.map(file => ({ id: makeId(), file, status: 'pending' as FileStatus, progress: 0 })),
    ]);
  }, []);

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const dropped = Array.from(e.dataTransfer.files);
    addFiles(dropped);
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const updateFile = (id: string, patch: Partial<FileEntry>) => {
    setFiles(prev => prev.map(f => f.id === id ? { ...f, ...patch } : f));
  };

  const handleUpload = async () => {
    if (isProcessing) return;

    const pendingIds = files.filter(f => f.status === 'pending').map(f => f.id);

    for (const fileId of pendingIds) {
      const entry = await new Promise<FileEntry | undefined>(resolve => {
        setFiles(prev => {
          resolve(prev.find(f => f.id === fileId));
          return prev;
        });
      });
      if (!entry || entry.status !== 'pending') continue;

      setUploadState({ phase: 'uploading', fileId });
      updateFile(fileId, { status: 'uploading', progress: 0 });

      try {
        const result = await checkUpload(entry.file, myName, (pct) => {
          updateFile(fileId, { progress: pct });
        });

        if (!result.exists) {
          setUploadState({ phase: 'processing', fileId });
          updateFile(fileId, { status: 'processing', progress: 100 });
          const { chatId } = await confirmUpload(result.uploadToken, myName);
          updateFile(fileId, { status: 'done' });
          onUploaded(chatId);
        } else {
          updateFile(fileId, { status: 'uploading', progress: 100 });
          setUploadState({ phase: 'awaiting-merge', fileId, result });

          const action = await new Promise<'merge' | 'skip'>((resolve) => {
            mergeResolveRef.current = resolve;
          });

          if (action === 'merge') {
            setUploadState({ phase: 'processing', fileId });
            updateFile(fileId, { status: 'processing' });
            const { chatId } = await confirmUpload(result.uploadToken, myName);
            updateFile(fileId, { status: 'done' });
            onUploaded(chatId);
          } else {
            try { await cancelUploadCheck(result.uploadToken); } catch { /* ignore */ }
            updateFile(fileId, { status: 'skipped' });
          }
        }
      } catch (err: any) {
        updateFile(fileId, { status: 'error', error: err.message });
      }
    }

    setUploadState({ phase: 'idle' });

    setTimeout(() => {
      setFiles(prev => {
        const allFinished = prev.every(f => f.status === 'done' || f.status === 'error' || f.status === 'skipped');
        return allFinished ? [] : prev;
      });
    }, 1500);
  };

  const handleConfirmMerge = () => {
    mergeResolveRef.current?.('merge');
    mergeResolveRef.current = null;
  };

  const handleCancelMerge = () => {
    mergeResolveRef.current?.('skip');
    mergeResolveRef.current = null;
  };

  const mergeInfo = uploadState.phase === 'awaiting-merge' ? uploadState.result : null;
  const mergeModalRef = useFocusTrap<HTMLDivElement>(!!mergeInfo);
  const pendingCount = files.filter(f => f.status === 'pending').length;
  const hasFiles = files.length > 0;

  return (
    <div className="upload-state">
      <div className="brand-hero">
        <h2>WhatsApp Viewer</h2>
        <span>Chat Parser</span>
      </div>

      <div className="input-wrapper">
        <label>Seu nome no chat</label>
        <input
          type="text"
          value={myName}
          onChange={e => {
            setMyName(e.target.value);
            localStorage.setItem('whatsapp-my-name', e.target.value);
          }}
          placeholder="Seu nome exato no chat"
        />
      </div>

      <div
        className={`drop-target${hasFiles ? ' drop-target-compact' : ''}`}
        style={dragging ? { borderColor: 'var(--primary)', background: 'rgba(0,168,132,0.1)' } : undefined}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
      >
        <UploadIcon size={hasFiles ? 22 : 32} />
        <p>{hasFiles ? 'Arraste mais .zip aqui' : <>Arraste um <strong>.zip</strong> aqui</>}</p>
        <input
          ref={inputRef}
          type="file"
          accept=".zip"
          multiple
          hidden
          onChange={e => {
            const selected = e.target.files;
            if (selected) addFiles(Array.from(selected));
            e.target.value = '';
          }}
        />
        <button className="btn-secondary" onClick={e => { e.stopPropagation(); inputRef.current?.click(); }}>
          Procurar
        </button>
      </div>

      {hasFiles && (
        <div className="file-list">
          {files.map(entry => (
            <div key={entry.id} className={`file-item file-item-${entry.status}`}>
              <div className="file-item-info">
                <span className="file-item-name">{entry.file.name}</span>
                <span className="file-item-size">{formatFileSize(entry.file.size)}</span>
              </div>
              <div className="file-item-status">
                {entry.status === 'uploading' && (
                  <div className="file-item-progress">
                    <div className="file-item-progress-fill" style={{ width: `${entry.progress}%` }} />
                  </div>
                )}
                {entry.status === 'error' && (
                  <span className="file-item-error" title={entry.error}>{entry.error}</span>
                )}
                {(entry.status === 'done' || entry.status === 'skipped' || entry.status === 'processing') && (
                  <span className="file-item-icon">{statusIcon(entry.status)}</span>
                )}
              </div>
              {entry.status === 'pending' && !isProcessing && (
                <button
                  className="file-item-remove"
                  onClick={() => removeFile(entry.id)}
                  title="Remover"
                >
                  \u00D7
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <button
        className="btn-primary"
        onClick={handleUpload}
        disabled={pendingCount === 0 || isProcessing}
      >
        {isProcessing
          ? 'Importando...'
          : `Importar ${pendingCount} Chat${pendingCount !== 1 ? 's' : ''}`}
      </button>

      {mergeInfo && (
        <div className="merge-confirm-overlay" onClick={handleCancelMerge}>
          <div ref={mergeModalRef} className="merge-confirm-modal" onClick={e => e.stopPropagation()}>
            <h3>Chat j&aacute; existe</h3>
            <p>
              O chat <strong>&quot;{mergeInfo.chatName}&quot;</strong> j&aacute; possui{' '}
              <strong>{formatCount(mergeInfo.existingMessageCount)}</strong> mensagens.
            </p>
            <p>
              <strong>{formatCount(mergeInfo.newMessageCount)}</strong> novas mensagens ser&atilde;o adicionadas.
            </p>
            <div className="merge-confirm-actions">
              <button className="btn-secondary" onClick={handleCancelMerge}>
                Pular
              </button>
              <button className="btn-primary" onClick={handleConfirmMerge}>
                Importar e Mesclar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
