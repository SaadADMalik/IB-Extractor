"use client";
import { useState, useEffect, useRef } from "react";
import { Paperclip, Mic, Square, X, ZoomIn } from "lucide-react";
import { mediaSamples, type Attachment } from "../shared";
export type Selected = {
  url: string;
  name: string;
  audio: boolean;
  media?: Attachment;
  demo?: keyof typeof mediaSamples;
};
export function Preview({ url, audio }: { url: string; audio: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(1);
  if (audio) return <audio controls preload="metadata" src={url} />;
  return (
    <>
      <button
        className="photo"
        aria-label="Enlarge receipt"
        onClick={() => dialog.current?.showModal()}
      >
        <img src={url} alt="Attached document" />
        <ZoomIn />
      </button>
      <dialog
        className="zoom"
        ref={dialog}
        aria-label="Original document"
        onClose={() => setZoom(1)}
      >
        <div className="zoomTools">
          <button
            disabled={zoom <= 1}
            onClick={() => setZoom(zoom - 0.5)}
            aria-label="Zoom out"
          >
            −
          </button>
          <output>{Math.round(zoom * 100)}%</output>
          <button
            disabled={zoom >= 4}
            onClick={() => setZoom(zoom + 0.5)}
            aria-label="Zoom in"
          >
            +
          </button>
          <button onClick={() => dialog.current?.close()}>
            <X />
            Close
          </button>
        </div>
        <div className="zoomCanvas">
          <img
            style={{ width: zoom * 100 + "%" }}
            src={url}
            alt="Original attachment"
          />
        </div>
      </dialog>
    </>
  );
}
export function Evidence({ id, audio }: { id: string; audio: boolean }) {
  const [url, set] = useState("");
  useEffect(() => {
    let stopped = false;
    fetch("/api/attachment", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const file: Attachment = await r.json();
        if (!stopped) set("data:" + file.mime + ";base64," + file.data);
      })
      .catch(() => {
        if (!stopped) set("error");
      });
    return () => {
      stopped = true;
    };
  }, [id]);
  return (
    <div className="attachment">
      <small>{audio ? "Voice note" : "Original image"}</small>
      {url && url !== "error" ? (
        <Preview audio={audio} url={url} />
      ) : (
        <p>{url ? "Attachment unavailable" : "Loading attachment…"}</p>
      )}
      <small>
        {audio ? "Voice transcript" : "Text read from image"} · Check against
        original
      </small>
    </div>
  );
}
export function Capture({
  value,
  set,
  busy,
  warn,
  recording,
  record,
}: {
  value?: Selected;
  set: (s?: Selected) => void;
  busy: boolean;
  warn: (s: string) => void;
  recording: boolean;
  record: (b: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    rec = useRef<MediaRecorder | null>(null);
  const [seconds, tick] = useState(0);
  useEffect(
    () => () => {
      if (rec.current) {
        rec.current.onstop = null;
        rec.current.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );
  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => tick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);
  useEffect(() => {
    if (seconds >= 90 && rec.current?.state === "recording") rec.current.stop();
  }, [seconds]);
  async function attach(file: File) {
    warn("");
    try {
      if (file.size > 5 * 1024 * 1024 || !file.size)
        throw Error("Choose a non-empty file up to 5 MB.");
      if (/^audio\/(webm|mp4|x-m4a)/.test(file.type)) file = await wav(file);
      const mime = file.type
        .split(";")[0]
        .replace("audio/x-wav", "audio/wav")
        .replace("audio/x-m4a", "audio/mp4")
        .replace("audio/mp3", "audio/mpeg");
      if (
        !/^(image\/(jpeg|png|webp)|audio\/(wav|mpeg|webm|ogg|mp4|aac|flac))$/.test(
          mime,
        )
      )
        throw Error("Use JPEG, PNG, WebP or a supported voice note.");
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      set({
        name: file.name,
        audio: mime.startsWith("audio"),
        url,
        media: { mime, data: url.split(",")[1] },
      });
    } catch (e) {
      warn((e as Error).message);
    }
  }
  async function start() {
    warn("");
    tick(0);
    record(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.current = recorder;
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = async () => {
        recorder.stream.getTracks().forEach((t) => t.stop());
        await attach(
          new File(chunks, "Voice note", { type: recorder.mimeType }),
        );
        record(false);
        rec.current = null;
      };
      recorder.start();
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      record(false);
      warn("Microphone unavailable. Allow access or upload a voice note.");
    }
  }
  if (value)
    return (
      <div className="attachment">
        <button disabled={busy} onClick={() => set()}>
          <X />
          Remove · {value.name}
        </button>
        <Preview url={value.url} audio={value.audio} />
      </div>
    );
  if (recording)
    return (
      <button
        className="stop"
        onClick={() => {
          if (rec.current?.state === "recording") rec.current.stop();
        }}
      >
        <Square />
        Stop recording · {seconds}s / 90s
      </button>
    );
  return (
    <div className="capture">
      <input
        hidden
        ref={input}
        aria-label="Attachment"
        type="file"
        accept="image/png,image/jpeg,image/webp,audio/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void attach(f);
          e.target.value = "";
        }}
      />
      <button disabled={busy} onClick={() => input.current?.click()}>
        <Paperclip />
        Attach file
      </button>
      <button disabled={busy} onClick={start}>
        <Mic />
        Record voice
      </button>
      <span>Photo or audio · 5 MB</span>
    </div>
  );
}
export function demoSelection(key: keyof typeof mediaSamples): Selected {
  const item = mediaSamples[key];
  return {
    url: "/samples/" + item.file,
    name: item.file,
    audio: key === "voice",
    demo: key,
  };
}

// Normalize browser recordings to 16 kHz mono PCM so phones and desktops send the same format.
async function wav(file: File) {
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    const decoded = await context.decodeAudioData(await file.arrayBuffer());
    if (decoded.duration > 150) throw Error("Choose a clip under 150 seconds.");
    const samples = decoded.getChannelData(0);
    const buffer = new ArrayBuffer(44 + samples.length * 2),
      view = new DataView(buffer);
    function word(offset: number, value: string) {
      for (let j = 0; j < value.length; j++)
        view.setUint8(offset + j, value.charCodeAt(j));
    }
    word(0, "RIFF");
    view.setUint32(4, buffer.byteLength - 8, true);
    word(8, "WAVEfmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, decoded.sampleRate, true);
    view.setUint32(28, decoded.sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    word(36, "data");
    view.setUint32(40, buffer.byteLength - 44, true);
    samples.forEach((sample, j) =>
      view.setInt16(
        44 + j * 2,
        Math.max(-1, Math.min(1, sample)) * 32767,
        true,
      ),
    );
    return new File([buffer], file.name, { type: "audio/wav" });
  } finally {
    await context.close();
  }
}
