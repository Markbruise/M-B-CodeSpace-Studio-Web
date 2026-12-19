import React, { useEffect, useMemo, useState } from 'react';
import {
  AI_MAX_CONTEXT_LENGTH,
  AI_PROVIDER_TITLES,
  AI_TASK_META,
  AiAssistantService,
  AiConnectionDetails,
  AiProviderId,
  AiRequest,
  AiTask,
  buildAiConsentText,
  defaultEndpointForProvider,
  defaultModelForProvider,
  getProviderDescriptors,
} from '../core/aiAssistant';
import { Dialog } from './Dialog';

interface AiAssistantPanelProps {
  service: AiAssistantService;
  initialContext?: string;
  currentFileName?: string | null;
  onApplyResponse?: (contents: string) => void;
  onCreateProject?: (response: string) => void;
}

interface ChatTurn {
  user: string;
  assistant: string;
}

export function AiAssistantPanel({
  service,
  initialContext = '',
  currentFileName = null,
  onApplyResponse,
  onCreateProject,
}: AiAssistantPanelProps) {
  const descriptors = useMemo(() => getProviderDescriptors(), []);
  const [providerId, setProviderId] = useState<AiProviderId>(
    () => service.connectionDetails().providerId,
  );
  const [details, setDetails] = useState<AiConnectionDetails>(() =>
    service.connectionDetails(),
  );
  const [endpoint, setEndpoint] = useState(
    () => details.endpoint || defaultEndpointForProvider(providerId),
  );
  const [model, setModel] = useState(
    () => details.model || defaultModelForProvider(providerId),
  );
  const [apiKey, setApiKey] = useState('');
  const [task, setTask] = useState<AiTask>(AiTask.CHAT);
  const [userContext, setUserContext] = useState(initialContext);
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);
  const [pendingRequest, setPendingRequest] = useState<AiRequest | null>(null);
  const [pendingChatMessage, setPendingChatMessage] = useState('');
  const [response, setResponse] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmApply, setConfirmApply] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setUserContext(initialContext);
  }, [initialContext, currentFileName]);

  useEffect(() => {
    const nextDetails = service.connectionDetails(providerId);
    setDetails(nextDetails);
    setEndpoint(nextDetails.endpoint || defaultEndpointForProvider(providerId));
    setModel(nextDetails.model || defaultModelForProvider(providerId));
    setChatHistory([]);
    setResponse(null);
    setErrorMessage(null);
  }, [service, providerId]);

  const handleSaveProvider = () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      service.configure(providerId, endpoint, model, apiKey);
      setApiKey('');
      setDetails(service.connectionDetails(providerId));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not save AI provider settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      service.disconnect(providerId);
      setDetails({ endpoint: '', model: '', isConfigured: false, providerId });
      setApiKey('');
      setResponse(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not disconnect provider.');
    } finally {
      setBusy(false);
    }
  };

  const handleReviewAndSend = () => {
    const trimmed = userContext.trim();
    if (!trimmed) return;
    if (trimmed.length > AI_MAX_CONTEXT_LENGTH) {
      setErrorMessage(`Enter up to ${AI_MAX_CONTEXT_LENGTH} characters of context.`);
      return;
    }
    const requestContext =
      task === AiTask.CHAT && chatHistory.length > 0
        ? [
            ...chatHistory.map((t) => `User: ${t.user}\nAssistant: ${t.assistant}`),
            `User: ${trimmed}`,
          ].join('\n\n')
        : trimmed;
    setPendingChatMessage(trimmed);
    setPendingRequest({ task, userContext: requestContext });
    setErrorMessage(null);
  };

  const handleSendConfirmed = async () => {
    if (!pendingRequest) return;
    const req = pendingRequest;
    setPendingRequest(null);
    setBusy(true);
    setResponse(null);
    setErrorMessage(null);
    try {
      const output = await service.generate(providerId, req);
      setResponse(output);
      if (req.task === AiTask.CHAT) {
        setChatHistory((prev) => [...prev.slice(-19), { user: pendingChatMessage, assistant: output }]);
        setUserContext('');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'The AI provider request failed.');
    } finally {
      setBusy(false);
    }
  };

  const activeDescriptor = descriptors.find((d) => d.id === providerId);

  return (
    <div className="flex flex-col gap-3 text-xs">
      <div>
        <h3 className="text-sm font-semibold text-[var(--studio-text)]">AI Studio</h3>
        <p className="mt-1 text-[var(--studio-text-muted)]">
          Requests use only the context shown here and require confirmation. Project files are not sent automatically.
        </p>
      </div>

      {/* Provider selector */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {descriptors.map((desc) => {
          const selected = desc.id === providerId;
          const configured = selected && details.isConfigured;
          return (
            <button
              key={desc.id}
              type="button"
              disabled={busy}
              onClick={() => setProviderId(desc.id)}
              className={`min-w-[148px] shrink-0 rounded-lg border p-2.5 text-left transition-colors ${
                selected
                  ? 'border-[var(--studio-primary)] bg-[var(--studio-primary-container)]/40 text-[var(--studio-text)]'
                  : 'border-[var(--studio-outline)] bg-[var(--studio-surface-variant)]/50 text-[var(--studio-text)] hover:bg-[var(--studio-surface-variant)]'
              }`}
            >
              <div className="font-semibold whitespace-nowrap">{desc.title}</div>
              <div className="mt-0.5 text-[11px] text-[var(--studio-text-muted)] whitespace-nowrap">
                {configured
                  ? 'Configured'
                  : desc.available
                    ? 'Configure with your key'
                    : 'Awaiting sign-in'}
              </div>
            </button>
          );
        })}
      </div>

      {activeDescriptor && (
        <p className="text-[var(--studio-text-muted)]">{activeDescriptor.status}</p>
      )}

      {providerId === AiProviderId.GITHUB_COPILOT ? (
        <p className="rounded-lg border border-[var(--studio-outline)] bg-[var(--studio-surface-variant)] p-3 text-[var(--studio-tertiary)]">
          Copilot is not connected: this build has no approved Copilot sign-in or public provider API integration.
        </p>
      ) : (
        <>
          <div className="grid gap-2">
            <label className="grid gap-1">
              <span className="text-[var(--studio-text-muted)]">
                {providerId === AiProviderId.CUSTOM
                  ? 'HTTPS chat-completions endpoint'
                  : 'Provider HTTPS endpoint'}
              </span>
              <input
                type="url"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value.slice(0, 500))}
                disabled={providerId !== AiProviderId.OPENAI && providerId !== AiProviderId.CUSTOM}
                className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs text-[var(--studio-text)] disabled:opacity-65 focus:border-[var(--studio-primary)] focus:outline-none"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[var(--studio-text-muted)]">Model</span>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value.slice(0, 120))}
                className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--studio-text)] focus:border-[var(--studio-primary)] focus:outline-none"
              />
            </label>
            <label className="grid gap-1">
              <span className="text-[var(--studio-text-muted)]">
                {details.isConfigured ? 'Replace saved API key' : 'API key'}
              </span>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value.slice(0, 16384))}
                placeholder="Enter provider API key"
                className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs text-[var(--studio-text)] focus:border-[var(--studio-primary)] focus:outline-none"
              />
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy || !apiKey.trim()}
                onClick={handleSaveProvider}
                className="rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-primary-container)] hover:text-[var(--studio-on-primary-container)] disabled:opacity-40"
              >
                Save provider
              </button>
              <button
                type="button"
                disabled={busy || !details.isConfigured}
                onClick={handleDisconnect}
                className="rounded-md px-3 py-1.5 font-medium text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)] hover:text-[var(--studio-text)] disabled:opacity-40"
              >
                Disconnect
              </button>
            </div>
            <p className="text-[11px] text-[var(--studio-text-muted)]">
              {details.isConfigured
                ? `Provider configured: ${AI_PROVIDER_TITLES[providerId]}. Stored locally in browser storage.`
                : `${AI_PROVIDER_TITLES[providerId]} is not configured.`}
            </p>
          </div>

          {task === AiTask.CHAT && chatHistory.length > 0 && (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setChatHistory([]);
                  setResponse(null);
                }}
                className="self-start text-[var(--studio-primary)] hover:underline"
              >
                Clear chat
              </button>
              {chatHistory.map((turn, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-[var(--studio-outline)] bg-[var(--studio-surface-variant)]/60 p-2.5"
                >
                  <div className="font-semibold">You</div>
                  <div className="mt-0.5 whitespace-pre-wrap">{turn.user}</div>
                  <div className="mt-2 font-semibold">{AI_PROVIDER_TITLES[providerId]}</div>
                  <div className="mt-0.5 whitespace-pre-wrap font-mono text-[11px]">
                    {turn.assistant}
                  </div>
                </div>
              ))}
            </div>
          )}

          <label className="grid gap-1">
            <span className="text-[var(--studio-text-muted)]">Task</span>
            <select
              value={task}
              disabled={busy}
              onChange={(e) => setTask(e.target.value as AiTask)}
              className="rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] px-2.5 py-1.5 text-xs text-[var(--studio-text)] focus:border-[var(--studio-primary)] focus:outline-none"
            >
              {AI_TASK_META.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.title}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1">
            <span className="text-[var(--studio-text-muted)]">
              {task === AiTask.CHAT && currentFileName
                ? `Message with context from ${currentFileName}`
                : currentFileName
                  ? `Context for ${currentFileName} (review before sending)`
                  : 'Paste code, error text, or your request'}
            </span>
            <textarea
              value={userContext}
              onChange={(e) => setUserContext(e.target.value.slice(0, AI_MAX_CONTEXT_LENGTH))}
              rows={5}
              className="resize-y rounded-md border border-[var(--studio-outline)] bg-[var(--studio-bg)] p-2.5 font-mono text-xs text-[var(--studio-text)] focus:border-[var(--studio-primary)] focus:outline-none"
            />
          </label>

          <button
            type="button"
            disabled={busy || !details.isConfigured || !userContext.trim()}
            onClick={handleReviewAndSend}
            className="w-full rounded-md bg-[var(--studio-primary)] px-4 py-2 text-xs font-semibold text-[var(--studio-on-primary)] transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            Review and send
          </button>

          {busy && (
            <div className="text-[var(--studio-text-muted)]">Waiting for provider…</div>
          )}

          {errorMessage && (
            <div className="rounded-md bg-[var(--studio-error-container)] p-2.5 text-[var(--studio-on-error-container)]">
              {errorMessage}
            </div>
          )}

          {response && (
            <div className="flex flex-col gap-2">
              <div className="font-semibold">Provider response</div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--studio-outline)] bg-[var(--studio-surface-variant)] p-2.5 font-mono text-[11px]">
                {response}
              </pre>
              {onApplyResponse &&
                currentFileName &&
                (task === AiTask.EDIT_FILE || task === AiTask.AGENT) && (
                  <button
                    type="button"
                    onClick={() => setConfirmApply(true)}
                    className="self-start rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-primary-container)]"
                  >
                    Review replacement for {currentFileName}
                  </button>
                )}
              {onCreateProject && task === AiTask.CREATE_PROJECT && (
                <button
                  type="button"
                  onClick={() => onCreateProject(response)}
                  className="self-start rounded-md bg-[var(--studio-surface-variant)] px-3 py-1.5 font-medium text-[var(--studio-primary)] hover:bg-[var(--studio-primary-container)]"
                >
                  Review generated project files
                </button>
              )}
            </div>
          )}
        </>
      )}

      {/* Consent review dialog */}
      <Dialog
        open={Boolean(pendingRequest)}
        title="Review AI request"
        onClose={() => setPendingRequest(null)}
        maxWidthClass="max-w-xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPendingRequest(null)}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSendConfirmed}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
            >
              Send to provider
            </button>
          </>
        }
      >
        {pendingRequest && (
          <div className="flex flex-col gap-2 text-xs">
            <div>Provider: {AI_PROVIDER_TITLES[providerId]}</div>
            <div>Model: {details.model || 'Unavailable'}</div>
            <div className="mt-1 font-medium">Exact messages to be sent:</div>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-[var(--studio-outline)] bg-[var(--studio-surface-variant)] p-3 font-mono text-[11px]">
              {buildAiConsentText(pendingRequest)}
            </pre>
          </div>
        )}
      </Dialog>

      {/* Replace file confirmation dialog */}
      <Dialog
        open={confirmApply && Boolean(response && onApplyResponse && currentFileName)}
        title="Review file replacement"
        onClose={() => setConfirmApply(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmApply(false)}
              className="rounded-md px-3 py-1.5 text-xs font-medium text-[var(--studio-text-muted)] hover:bg-[var(--studio-surface-variant)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (response && onApplyResponse) onApplyResponse(response);
                setConfirmApply(false);
              }}
              className="rounded-md bg-[var(--studio-primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--studio-on-primary)]"
            >
              Use response in editor
            </button>
          </>
        }
      >
        <p className="text-sm text-[var(--studio-text-muted)]">
          Replace the editor contents of <span className="font-mono text-[var(--studio-text)]">{currentFileName}</span> with the complete AI response? Nothing is saved until you review and save the file.
        </p>
      </Dialog>
    </div>
  );
}
