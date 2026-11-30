// Browser speech in and out. Uses the Web Speech API — no API key needed.
// Recognition works in Chrome / Edge / Android Chrome; elsewhere the app falls back to typing and tap buttons.

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const SILENCE_MS = 6000;

export class Voice {
  constructor({ onResult, onInterim, onState, onError, canvas }) {
    Object.assign(this, { onResult, onInterim, onState, onError, canvas });
    this.listening = false;
    this.levels = [];
    this.muted = false;
  }

  get supported() { return Boolean(SR); }

  start(lang = 'hi-IN') {
    if (!SR) return this.onError?.('unsupported');
    if (this.listening) return;
    window.speechSynthesis?.cancel();
    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    rec.continuous = false;
    this.rec = rec;
    this.levels = [];
    this.reportedSilence = false;
    let gotSpeech = false;

    rec.onstart = () => { this.listening = true; this.onState?.('listening'); this.meter(); };
    rec.onresult = (e) => {
      gotSpeech = true;
      clearTimeout(this.silenceTimer);
      const res = e.results[e.results.length - 1];
      if (!res.isFinal) return this.onInterim?.(res[0].transcript);
      const alts = Array.from(res).map(a => ({ transcript: a.transcript, confidence: a.confidence }));
      this.onResult?.(alts, { noisy: this.isNoisy() });
    };
    rec.onerror = (e) => {
      if (e.error === 'aborted') return;
      const map = { 'no-speech': 'silence', 'not-allowed': 'denied', 'service-not-allowed': 'denied', network: 'network', 'audio-capture': 'nomic' };
      if (this.reportedSilence && e.error === 'no-speech') return;
      this.reportedSilence = true; // onend must not report a second error
      this.onError?.(map[e.error] || e.error);
    };
    rec.onend = () => {
      this.listening = false;
      clearTimeout(this.silenceTimer);
      this.stopMeter();
      this.onState?.('idle');
      if (!gotSpeech && !this.reportedSilence) this.onError?.('silence');
      this.reportedSilence = false;
    };
    this.silenceTimer = setTimeout(() => {
      if (gotSpeech) return;
      this.reportedSilence = true;
      this.onError?.('silence');
      this.stop();
    }, SILENCE_MS);
    try { rec.start(); } catch { /* already started */ }
  }

  stop() { try { this.rec?.stop(); } catch { /* ignore */ } }

  // Mic level meter: draws the waveform and estimates background noise.
  async meter() {
    if (!this.canvas || !navigator.mediaDevices?.getUserMedia) return;
    try {
      this.stream ??= await navigator.mediaDevices.getUserMedia({ audio: true });
      this.ctx ??= new AudioContext();
      const src = this.ctx.createMediaStreamSource(this.stream);
      const an = this.ctx.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      const buf = new Uint8Array(an.fftSize);
      const g = this.canvas.getContext('2d');
      const draw = () => {
        if (!this.listening) return;
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += ((v - 128) / 128) ** 2;
        const rms = Math.sqrt(sum / buf.length);
        this.levels.push(rms);
        const { width: w, height: h } = this.canvas;
        g.clearRect(0, 0, w, h);
        g.fillStyle = getComputedStyle(this.canvas).color;
        const bars = 32, recent = this.levels.slice(-bars);
        recent.forEach((l, i) => {
          const bh = Math.max(3, Math.min(h, l * h * 4));
          g.fillRect(i * (w / bars) + 2, (h - bh) / 2, w / bars - 4, bh);
        });
        this.raf = requestAnimationFrame(draw);
      };
      this.src = src;
      draw();
    } catch { /* meter is optional */ }
  }

  stopMeter() {
    cancelAnimationFrame(this.raf);
    try { this.src?.disconnect(); } catch { /* ignore */ }
  }

  // Background noise = the quieter 30% of samples; speech pauses still carry the shop's noise floor.
  isNoisy() {
    if (this.levels.length < 10) return false;
    const sorted = [...this.levels].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.3)] > 0.06;
  }

  // Voices worth offering: Hindi, Indian English, and Google's English voices (skips novelty voices like "Bubbles").
  voices() {
    return (window.speechSynthesis?.getVoices() ?? [])
      .filter(v => /^hi/i.test(v.lang) || /^en[-_]IN$/i.test(v.lang) || (/^en/i.test(v.lang) && /google/i.test(v.name)));
  }

  // Which voice to use. Local OS Hindi voices (e.g. macOS "Lekha") are often listed but not downloaded;
  // the OS then falls back to an English voice that reads Devanagari as only digits and punctuation.
  // So the automatic choice is: Chrome/Edge online Hindi voice → Indian-English voice reading Roman Hinglish.
  // A local Hindi voice is used only when the user picks it.
  pickVoice() {
    const all = this.voices();
    if (this.voiceName) {
      const chosen = all.find(v => v.name === this.voiceName);
      if (chosen) return chosen;
    }
    const isHi = (v) => /^hi/i.test(v.lang);
    const isEnIn = (v) => /^en[-_]IN$/i.test(v.lang);
    return all.find(v => isHi(v) && /google/i.test(v.name))
      ?? all.find(v => isHi(v) && /microsoft.*online/i.test(v.name))
      ?? all.find(v => isEnIn(v) && /google/i.test(v.name))
      ?? all.find(isEnIn)
      ?? all.find(v => /^en/i.test(v.lang))
      ?? null;
  }

  // Speaks Devanagari only with a Hindi voice; every other voice gets the Roman Hinglish text.
  speak({ text, say }) {
    const synth = window.speechSynthesis;
    if (!synth || this.muted) return Promise.resolve();
    synth.cancel();
    const v = this.pickVoice();
    const hindi = Boolean(v && /^hi/i.test(v.lang) && say);
    const u = new SpeechSynthesisUtterance(hindi ? speakableHindi(say) : speakableRoman(text));
    if (v) u.voice = v;
    u.lang = hindi ? 'hi-IN' : (v?.lang ?? 'en-IN');
    u.rate = 1;
    return new Promise(resolve => {
      const done = () => { clearTimeout(t); resolve(); };
      const t = setTimeout(done, 9000);
      u.onend = done; u.onerror = done;
      synth.speak(u);
    });
  }
}

// Symbols a voice would read aloud as "question mark", "dash" etc. become words or pauses.
export function speakableRoman(text) {
  return String(text)
    .replace(/₹\s?([\d,.]+)/g, '$1 rupaye')
    .replace(/(\d)%/g, '$1 percent')
    .replace(/\+(\d)/g, 'plus $1')
    .replace(/[—–·→]/g, ', ')
    .replace(/["“”'‘’()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function speakableHindi(text) {
  return String(text)
    .replace(/₹\s?([\d,.]+)/g, '$1 रुपये')
    .replace(/(\d)%/g, '$1 प्रतिशत')
    .replace(/[—–·→]/g, ', ')
    .replace(/["“”'‘’()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Short confirmation chime (no audio file needed).
export function chime(ok = true) {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = ok ? 880 : 300;
    g.gain.setValueAtTime(0.15, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    o.connect(g).connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + 0.25);
  } catch { /* no audio */ }
}
