export type Spectrum = {
  rms: number;
  low: number;
  mid: number;
  high: number;
  vad: boolean;
};

export function emptySpectrum(): Spectrum {
  return { rms: 0, low: 0, mid: 0, high: 0, vad: false };
}

export function readAnalyser(analyser: AnalyserNode, time: Float32Array<ArrayBuffer>, freq: Uint8Array<ArrayBuffer>): Spectrum {
  analyser.getFloatTimeDomainData(time);
  analyser.getByteFrequencyData(freq);
  let sum = 0;
  for (let i = 0; i < time.length; i++) sum += time[i] * time[i];
  const rms = Math.sqrt(sum / time.length);
  const band = (from: number, to: number) => {
    let acc = 0;
    const a = Math.max(0, from);
    const b = Math.min(freq.length, to);
    for (let i = a; i < b; i++) acc += freq[i];
    return b > a ? acc / ((b - a) * 255) : 0;
  };
  const low = band(1, 8);
  const mid = band(8, 32);
  const high = band(32, 80);
  return { rms, low, mid, high, vad: rms > 0.018 };
}

export class AtomAudioAnalyser {
  input = emptySpectrum();
  output = emptySpectrum();
  private inputSmooth = emptySpectrum();
  private outputSmooth = emptySpectrum();

  attach(kind: "input" | "output", analyser: AnalyserNode) {
    const time = new Float32Array(analyser.fftSize);
    const freq = new Uint8Array(analyser.frequencyBinCount);
    return () => {
      const next = readAnalyser(analyser, time, freq);
      if (kind === "input") this.inputSmooth = smooth(this.inputSmooth, next);
      else this.outputSmooth = smooth(this.outputSmooth, next);
      this.input = this.inputSmooth;
      this.output = this.outputSmooth;
    };
  }

  fromRms(kind: "input" | "output", rms: number) {
    const next = { rms, low: rms * 0.7, mid: rms, high: rms * 0.4, vad: rms > 0.018 };
    if (kind === "input") this.inputSmooth = smooth(this.inputSmooth, next);
    else this.outputSmooth = smooth(this.outputSmooth, next);
    this.input = this.inputSmooth;
    this.output = this.outputSmooth;
  }
}

function smooth(prev: Spectrum, next: Spectrum): Spectrum {
  const k = next.rms > prev.rms ? 0.38 : 0.16;
  return {
    rms: prev.rms + (next.rms - prev.rms) * k,
    low: prev.low + (next.low - prev.low) * k,
    mid: prev.mid + (next.mid - prev.mid) * k,
    high: prev.high + (next.high - prev.high) * k,
    vad: next.vad,
  };
}
