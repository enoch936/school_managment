'use client';

import { useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  Paperclip,
  Pause,
  Play,
  Send,
  Square,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type {
  CommunicationAttachment,
  CommunicationMessageCategory,
  CommunicationMessageView,
  CommunicationPolicy,
  CommunicationUploadResult,
} from '@/lib/api/domain';
import { downloadBlob } from '@/lib/api/download';
import { getRequestHeaders, resolveApiUrl } from '@/lib/api/client';
import type { MessagePayload } from './api';

const DOCUMENT_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];

export type CommunicationAttachmentInput = Pick<
  CommunicationAttachment,
  'key' | 'name' | 'mimeType' | 'sizeBytes' | 'isVoice'
>;

type Uploader = (payload: {
  filename: string;
  mimeType: string;
  contentBase64: string;
  isVoice?: boolean;
}) => Promise<CommunicationUploadResult>;

export const STUDENT_CATEGORIES: Array<{ value: CommunicationMessageCategory; label: string }> = [
  { value: 'GENERAL', label: 'General' },
  { value: 'LESSON', label: 'Lesson question' },
  { value: 'ASSIGNMENT', label: 'Assignment question' },
  { value: 'RESULT', label: 'Result question' },
  { value: 'ASSISTANCE', label: 'Assistance request' },
];

export const TEACHER_CATEGORIES: Array<{ value: CommunicationMessageCategory; label: string }> = [
  ...STUDENT_CATEGORIES,
  { value: 'FEEDBACK', label: 'Teacher feedback' },
  { value: 'ANNOUNCEMENT', label: 'Subject announcement' },
];

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function readBase64(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function uploadOne(
  uploader: Uploader,
  file: File,
  isVoice = false,
): Promise<CommunicationAttachmentInput> {
  if (file.size < 1 || file.size > 4 * 1024 * 1024) {
    throw new Error(`${file.name} must be between 1 byte and 4 MiB`);
  }
  if (!isVoice && !DOCUMENT_TYPES.includes(file.type)) {
    throw new Error(`${file.name} must be a PDF, PNG, JPEG, or WebP file`);
  }
  if (isVoice && !['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4'].includes(file.type)) {
    throw new Error(`${file.name} is not a supported voice recording`);
  }
  const contentBase64 = await readBase64(file);
  const uploaded = await uploader({
    filename: file.name,
    mimeType: file.type,
    contentBase64,
    isVoice,
  });
  return {
    key: uploaded.key,
    name: uploaded.name,
    mimeType: uploaded.mimeType,
    sizeBytes: uploaded.sizeBytes,
    isVoice: uploaded.isVoice,
  };
}

export function MessageComposer({
  onSend,
  uploader,
  policy,
  allowAnnouncement = false,
  disabled = false,
}: {
  onSend: (payload: MessagePayload) => Promise<void>;
  uploader: Uploader;
  policy: CommunicationPolicy;
  allowAnnouncement?: boolean;
  disabled?: boolean;
}) {
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<CommunicationMessageCategory>('GENERAL');
  const [files, setFiles] = useState<File[]>([]);
  const [voiceBlob, setVoiceBlob] = useState<Blob | null>(null);
  const [recording, setRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const categories = allowAnnouncement ? TEACHER_CATEGORIES : STUDENT_CATEGORIES;

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setVoiceBlob(blob);
        stream.getTracks().forEach((track) => track.stop());
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      toast.error('Microphone access is required to record a voice message');
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  };

  const send = async () => {
    if (disabled || sending) return;
    if (!body.trim() && !files.length && !voiceBlob) {
      toast.error('Write a message or attach a file');
      return;
    }
    setSending(true);
    try {
      const attachments: CommunicationAttachmentInput[] = [];
      for (const file of files) {
        attachments.push(await uploadOne(uploader, file));
      }
      if (voiceBlob) {
        const extension = voiceBlob.type.includes('ogg')
          ? 'ogg'
          : voiceBlob.type.includes('mp4')
            ? 'm4a'
            : 'webm';
        attachments.push(
          await uploadOne(
            uploader,
            new File([voiceBlob], `voice-note-${Date.now()}.${extension}`, {
              type: voiceBlob.type,
            }),
            true,
          ),
        );
      }
      await onSend({
        body: body.trim() || undefined,
        category,
        attachments: attachments.length ? attachments : undefined,
      });
      setBody('');
      setFiles([]);
      setVoiceBlob(null);
      setCategory('GENERAL');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={category}
          onChange={(event) => setCategory(event.target.value as CommunicationMessageCategory)}
          className="rounded-md border border-input bg-background px-2 py-1.5 text-sm"
          aria-label="Message category"
        >
          {categories.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        {policy.fileSharing && (
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1.5 text-sm">
            <Paperclip className="h-4 w-4" />
            Attach
            <input
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              className="hidden"
              onChange={(event) => {
                const selected = Array.from(event.target.files ?? []);
                setFiles((current) => [...current, ...selected].slice(0, 10));
                event.target.value = '';
              }}
            />
          </label>
        )}
        {policy.voiceMessages && (
          <Button
            type="button"
            variant={recording ? 'destructive' : 'outline'}
            size="sm"
            onClick={recording ? stopRecording : startRecording}
          >
            {recording ? <Square className="mr-2 h-4 w-4" /> : <Mic className="mr-2 h-4 w-4" />}
            {recording ? 'Stop recording' : 'Record voice'}
          </Button>
        )}
      </div>

      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((file, index) => (
            <Badge key={`${file.name}-${index}`} variant="outline" className="gap-1">
              {file.name}
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      {voiceBlob && (
        <Badge variant="outline" className="gap-1">
          Voice note ready
          <button type="button" aria-label="Remove voice note" onClick={() => setVoiceBlob(null)}>
            <X className="h-3 w-3" />
          </button>
        </Badge>
      )}

      <textarea
        rows={3}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder={recording ? 'Recording a voice note...' : 'Write a message'}
        className="w-full rounded-md border border-input bg-background p-2 text-sm"
        maxLength={5000}
      />
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">{body.length}/5000</span>
        <Button type="button" onClick={send} disabled={disabled || sending || recording}>
          {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
          Send
        </Button>
      </div>
    </div>
  );
}

export function AttachmentLinks({ attachments }: { attachments: CommunicationAttachment[] }) {
  const [playing, setPlaying] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const download = (attachment: CommunicationAttachment) => {
    if (!attachment.url) {
      toast.error('This attachment is not available');
      return;
    }
    void downloadBlob(attachment.url, { filename: attachment.name }).catch((error: Error) => {
      toast.error(error.message || 'Unable to download attachment');
    });
  };

  const play = async (attachment: CommunicationAttachment) => {
    if (!attachment.url) {
      toast.error('This voice note is not available');
      return;
    }
    if (playing === attachment.key) {
      setPlaying(null);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
      return;
    }
    try {
      const response = await fetch(resolveApiUrl(attachment.url), {
        headers: getRequestHeaders(),
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Unable to load voice note');
      const blob = await response.blob();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(blob));
      setPlaying(attachment.key);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to play voice note');
    }
  };

  if (!attachments.length) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {attachments.map((attachment) =>
          attachment.isVoice ? (
            <Button
              key={attachment.key}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void play(attachment)}
            >
              {playing === attachment.key ? (
                <Pause className="mr-2 h-3.5 w-3.5" />
              ) : (
                <Play className="mr-2 h-3.5 w-3.5" />
              )}
              Voice note
            </Button>
          ) : (
            <Button
              key={attachment.key}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => download(attachment)}
            >
              <Paperclip className="mr-2 h-3.5 w-3.5" />
              {attachment.name}
            </Button>
          ),
        )}
      </div>
      {audioUrl && playing && (
        <audio
          key={audioUrl}
          src={audioUrl}
          controls
          autoPlay
          onEnded={() => {
            setPlaying(null);
            URL.revokeObjectURL(audioUrl);
            setAudioUrl(null);
          }}
        />
      )}
    </div>
  );
}

export function MessageRow({
  message,
  onReport,
  onPin,
}: {
  message: CommunicationMessageView;
  onReport?: () => void;
  onPin?: () => void;
}) {
  return (
    <div
      className={`rounded-md border p-3 text-sm ${
        message.sender.isMine ? 'border-primary/30 bg-primary/5' : 'bg-background'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">
            {message.sender.name}
            {message.isPinned && (
              <Badge variant="outline" className="ml-2 text-[10px]">
                Pinned
              </Badge>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            {message.categoryLabel} · {formatDateTime(message.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {message.sender.isMine && (
            <Badge variant="outline" className="text-[10px]">
              {message.deliveryState}
            </Badge>
          )}
          {onPin && (
            <Button type="button" variant="ghost" size="sm" onClick={onPin}>
              {message.isPinned ? 'Unpin' : 'Pin'}
            </Button>
          )}
          {onReport && (
            <Button type="button" variant="ghost" size="sm" onClick={onReport}>
              Report
            </Button>
          )}
        </div>
      </div>
      {message.body && <p className="mt-2 whitespace-pre-wrap">{message.body}</p>}
      <div className="mt-2">
        <AttachmentLinks attachments={message.attachments} />
      </div>
    </div>
  );
}
