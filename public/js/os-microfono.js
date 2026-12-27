// public/js/os-microfono.js — runs in the audio thread for js/os-registratore.js: gives what the microphone hears as numbers, with the time of the first one on the clock of the sounds.
registerProcessor('vb-mic', class extends AudioWorkletProcessor {
    constructor() {
        super();
        this.box = new Float32Array(1024); this.n = 0; this.over = false;
        this.port.onmessage = () => { this.over = true; };
    }

    process([[x]]) {
        if (this.n && currentFrame !== this.next) this.n = 0;   // the browser skips some moments, above all at the start
        this.next = currentFrame + 128;
        if (!this.n) this.at = currentTime;
        if (x) this.box.set(x, this.n);   // nothing yet: silence, or what comes later would be too early
        this.n += 128;
        if (this.n === this.box.length) {
            this.port.postMessage({ at: this.at, x: this.box }, [this.box.buffer]);
            this.box = new Float32Array(1024); this.n = 0;
        }
        return !this.over;
    }
});
