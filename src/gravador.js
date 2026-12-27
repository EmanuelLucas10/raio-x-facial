// Grava a imagem (vídeo + anatomia + nomes), sem os controles da interface.
const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export class Recorder {
  constructor(onState) { this.on = onState; this.c = document.createElement('canvas'); this.g = this.c.getContext('2d', { alpha: false }); this.rec = null; }
  get active() { return !!this.rec; }
  async start(mic) {
    if (this.rec || this.starting) return; this.starting = true;
    try {
      const k = Math.min(devicePixelRatio, 1920 / innerWidth, 1080 / innerHeight); this.c.width = Math.round(innerWidth * k / 16) * 16; this.c.height = Math.floor(innerHeight * k / 16) * 16; // múltiplos de 16: senão o codificador deixa um fio verde na borda
      this.mic = mic ? await navigator.mediaDevices.getUserMedia({ audio: true }) : null;
      const st = this.c.captureStream(0); this.track = st.getVideoTracks()[0]; this.mic?.getAudioTracks().forEach(t => st.addTrack(t));
      const type = TYPES.find(t => MediaRecorder.isTypeSupported(t) && (mic || !/mp4a/.test(t))), chunks = []; this.type = type;
      const r = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 12e6 });
      r.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      r.onerror = e => { this.error = e.error?.message || 'erro desconhecido'; if (r.state !== 'inactive') r.stop(); };
      r.onstop = () => { this.mic?.getTracks().forEach(t => t.stop()); this.track.stop(); this.rec = null; const b = new Blob(chunks, { type: type.split(';')[0] }), err = this.error; this.error = null; this.on(false, b.size ? b : null, err); };
      r.start(1000); this.rec = r; this.t0 = performance.now(); this.on(true);
    } catch (e) { this.mic?.getTracks().forEach(t => t.stop()); throw e; } finally { this.starting = false; }
  }
  stop() { if (this.rec?.state === 'recording') this.rec.stop(); }
  /** Chamar logo após desenhar, no mesmo quadro. */
  frame(gl, rect, labels, mirror) {
    if (this.rec?.state !== 'recording') return; const g = this.g, W = this.c.width, H = this.c.height, a = W / innerWidth, b = H / innerHeight, k = Math.abs(a / b - 1) < .04 ? Math.max(a, b) : Math.min(a, b); // preenche; se a janela mudou de formato, mostra inteira
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#07090d'; g.fillRect(0, 0, W, H); g.setTransform(k, 0, 0, k, (W - innerWidth * k) / 2, (H - innerHeight * k) / 2);
    g.save(); g.beginPath(); g.rect(0, 0, innerWidth, innerHeight); g.clip(); if (mirror) { g.translate(innerWidth, 0); g.scale(-1, 1); } g.drawImage(gl, mirror ? innerWidth - rect.x - rect.w : rect.x, rect.y, rect.w, rect.h); g.restore();
    g.drawImage(labels, 0, 0, innerWidth, innerHeight); this.track.requestFrame();
  }
}
