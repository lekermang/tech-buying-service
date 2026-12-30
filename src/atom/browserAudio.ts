// For installations without the original audio class. No second recognizer,
// third-party media service, browser speech synthesis or client API key.
import { endpointSeconds, type SiteAudio, type Timing } from "./site.ts";
import { makeAtomMeter } from "./particles.ts";
import { boundary } from "./streaming.ts";
import { PhraseCache } from "./voice/PhraseCache.ts";
import { VoiceTurn } from "./voice/VoiceTurn.ts";
import { resolveAccount } from "./memory/ConversationMemory.ts";
import { newRequestId, payloadKey, requestGuard } from "./cost/RequestGuard.ts";

export function wav16(blocks: Float32Array[], rate: number) {
  const samples = blocks.reduce((sum, b) => sum + b.length, 0);
  const source = new Float32Array(samples);
  let offset = 0;
  for (const block of blocks) {
    source.set(block, offset);
    offset += block.length;
  }
  const length = Math.floor((samples * 16000) / rate);
  const data = new DataView(new ArrayBuffer(44 + length * 2));
  function tag(pos: number, s: string) {
    for (let i = 0; i < s.length; i++) data.setUint8(pos + i, s.charCodeAt(i));
  }
  tag(0, "RIFF");
  data.setUint32(4, 36 + length * 2, true);
  tag(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, 16000, true);
  data.setUint32(28, 32000, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  tag(36, "data");
  data.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const first = Math.floor((i * rate) / 16000);
    const end = Math.max(first + 1, Math.floor(((i + 1) * rate) / 16000));
    let sum = 0;
    for (let j = first; j < end; j++) sum += source[j];
    const value = Math.min(1, Math.max(-1, sum / (end - first)));
    data.setInt16(44 + 2 * i, Math.round(value * (value < 0 ? 32768 : 32767)), true);
  }
  return new Blob([data.buffer], { type: "audio/wav" });
}

export function speechGate(
  rate: number,
  start: () => void,
  submit: (frames: Float32Array[], tail: number) => void,
  fast = true,
) {
  let frames: Float32Array[] = [],
    floor = 0.004,
    loud = 0,
    quiet = 0,
    open = false,
    duration = 0;
  return function push(block: Float32Array, playing: boolean) {
    let energy = 0;
    for (const n of block) energy += n * n;
    const rms = Math.sqrt(energy / block.length);
    const seconds = block.length / rate;
    const high = rms > Math.max(playing ? 0.035 : 0.012, floor * (playing ? 6 : 2.8));
    if (!open && !playing && !high) floor += (rms - floor) * 0.07;
    frames.push(block);
    if (!open) {
      if (frames.length > Math.ceil(0.35 / seconds)) frames.shift();
      loud = high ? loud + seconds : Math.max(0, loud - seconds);
      if (loud < (playing ? 0.25 : 0.12)) return;
      open = true;
      quiet = 0;
      duration = frames.length * seconds;
      start();
      return;
    }
    duration += seconds;
    quiet = high ? 0 : quiet + seconds;
    if (quiet < endpointSeconds(duration, quiet, fast) && duration < 14) return;
    const captured = frames;
    frames = [];
    open = false;
    loud = 0;
    submit(captured, quiet);
  };
}

export function browserAudio(timing: Timing, fast = true): SiteAudio {
  let ctx: AudioContext;
  let stream: MediaStream | undefined, node: AudioWorkletNode | undefined;
  const turn = new VoiceTurn();
  const phraseCache = new PhraseCache<AudioBuffer>();
  let playing: AudioBufferSourceNode | undefined;
  let disposed = false,
    micLevel = 0,
    lastText = "",
    lastSound = -Infinity,
    sequence = 0;
  let meter = () => 0;
  const stopAudio = () => {
    if (playing) {
      try {
        playing.stop();
      } catch {
        /* source already ended */
      }
      playing = undefined;
      lastSound = performance.now();
    }
  };
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    turn.bargeIn();
    stopAudio();
    if (node) {
      node.port.onmessage = null;
      node.port.close();
      node.disconnect();
    }
    stream?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    if (ctx) void ctx.close().catch(() => {});
  };
  async function synthesize(text: string, signal: AbortSignal) {
    signal.throwIfAborted();
    const cached = phraseCache.get(text);
    if (cached) return cached;
    const r = await requestGuard.send(
      "/api/atom/tts",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        redirect: "error",
        cache: "no-store",
      },
      {
        kind: "tts",
        key: resolveAccount().id + ":" + payloadKey(text),
        requestId: newRequestId("tts"),
        timeoutMs: 25000,
        chars: text.length,
        signal,
      },
    );
    if (!r.ok) throw new Error("tts");
    const buf = await r.arrayBuffer();
    signal.throwIfAborted();
    const decoded = await ctx.decodeAudioData(buf);
    phraseCache.set(text, decoded);
    return decoded;
  }
  async function play(data: AudioBuffer, signal: AbortSignal) {
    signal.throwIfAborted();
    if (ctx.state === "suspended") await ctx.resume();
    signal.throwIfAborted();
    const source = ctx.createBufferSource();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    meter = makeAtomMeter(analyser);
    source.buffer = data;
    source.connect(analyser).connect(ctx.destination);
    playing = source;
    await new Promise<void>((ok, fail) => {
      function clean() {
        signal.removeEventListener("abort", cancel);
        source.onended = null;
        source.disconnect();
        analyser.disconnect();
        if (playing === source) playing = undefined;
        lastSound = performance.now();
      }
      function cancel() {
        try {
          source.stop();
        } catch {
          /* already stopped */
        }
        clean();
        ok();
      }
      signal.addEventListener("abort", cancel, { once: true });
      source.onended = () => {
        clean();
        ok();
      };
      try {
        source.start();
        timing.playing();
      } catch (e) {
        clean();
        fail(e);
      }
    });
  }
  return {
    unlock() {
      ctx = new AudioContext({ latencyHint: "interactive" });
      void ctx.resume().catch(() => {});
    },
    async ensureMic() {
      if (!ctx.audioWorklet || !navigator.mediaDevices?.getUserMedia) throw new Error("audio-unavailable");
      const mic = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: { channelCount: 1, autoGainControl: true, echoCancellation: true, noiseSuppression: true },
      });
      if (disposed) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = mic;
      await ctx.audioWorklet.addModule("/atom-mic.js");
      if (disposed) return;
      if (ctx.state === "suspended") await ctx.resume();
    },
    startRec(result, error, start) {
      if (!stream || disposed || node) return false;
      const submit = async (blocks: Float32Array[], tail: number) => {
        const id = newRequestId("stt") + "-" + ++sequence;
        timing.committed(tail, id);
        const ctrl = turn.beginStt();
        const timer = setTimeout(() => ctrl.abort(), 20000);
        try {
          const wav = wav16(blocks, ctx.sampleRate);
          const r = await requestGuard.send(
            "/api/atom/stt",
            {
              method: "POST",
              redirect: "error",
              cache: "no-store",
              headers: { "Content-Type": "audio/wav" },
              body: wav,
            },
            {
              kind: "stt",
              key: id,
              requestId: id,
              timeoutMs: 20000,
              audioMs: Math.round((blocks.reduce((n, b) => n + b.length, 0) / ctx.sampleRate) * 1000),
              signal: ctrl.signal,
            },
          );
          if (!r.ok) throw new Error("stt");
          const body = await r.json();
          if (turn.sttSignal === ctrl.signal && !disposed)
            result(typeof body.text === "string" ? body.text : "", true, id);
        } catch {
          if (turn.sttSignal === ctrl.signal && !disposed) error("stt:request");
        } finally {
          clearTimeout(timer);
        }
      };
      const gate = speechGate(
        ctx.sampleRate,
        () => {
          turn.abortStt();
          start();
        },
        submit,
        fast,
      );
      const source = ctx.createMediaStreamSource(stream);
      node = new AudioWorkletNode(ctx, "s24-atom-mic", {
        channelCount: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      node.onprocessorerror = () => {
        if (!disposed) error("mic");
      };
      stream.getAudioTracks().forEach((t) => {
        t.onended = () => {
          if (!disposed) error("mic");
        };
      });
      node.port.onmessage = ({ data }) => {
        if (disposed || !(data instanceof Float32Array)) return;
        let sum = 0;
        for (const n of data) sum += n * n;
        micLevel = Math.sqrt(sum / data.length);
        gate(data, !!playing);
      };
      source.connect(node).connect(ctx.destination);
      return true;
    },
    isEcho(text) {
      if (!playing && performance.now() - lastSound > 1100) return false;
      const words = text.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
      return words.length >= 3 && words.filter((w) => lastText.includes(w)).length >= 0.8 * words.length;
    },
    frame() {
      return playing ? { role: "output", rms: meter() } : { role: "input", rms: micLevel };
    },
    async speak(text, signal) {
      lastText = text.toLowerCase();
      const controller = turn.beginSpeech(signal);
      const stop = () => controller.abort();
      signal.throwIfAborted();
      // Bound each network call independently of playback duration.
      const prepare = async (phrase: string) => {
        const timer = setTimeout(stop, 25000);
        try {
          return await synthesize(phrase, controller.signal);
        } finally {
          clearTimeout(timer);
        }
      };
      try {
        const chunks: string[] = [];
        let rest = text.trim();
        while (rest) {
          const end = boundary(rest) || rest.length;
          chunks.push(rest.slice(0, end).trim());
          rest = rest.slice(end).trim();
        }
        if (!chunks.length) return;
        let ready = prepare(chunks[0]);
        for (let i = 0; i < chunks.length; i++) {
          const data = await ready;
          controller.signal.throwIfAborted();
          if (i === 0) timing.ready?.();
          if (i + 1 < chunks.length) {
            ready = prepare(chunks[i + 1]);
            void ready.catch(() => {});
          }
          await play(data, controller.signal);
        }
      } finally {
        stop();
      }
    },
    stopAudio: () => {
      turn.bargeIn();
      stopAudio();
    },
    dispose,
  };
}
