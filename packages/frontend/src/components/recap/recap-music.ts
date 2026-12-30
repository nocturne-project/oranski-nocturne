/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

// ふりかえりの曲と効果音。Web Audio で作るオリジナル(音源ファイルは使わない)。

const STEP = 60 / 128 / 4;
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class RecapMusic {
	private ac: AudioContext;
	private out: AudioNode;
	private noise: AudioBuffer;
	private timer: number | null = null;
	private step = 0;
	private nextAt = 0;
	private muted = false;
	private paused = false;

	constructor() {
		this.ac = new AudioContext();
		const master = this.ac.createGain();
		master.gain.value = 0.5;
		const comp = this.ac.createDynamicsCompressor();
		master.connect(comp);
		comp.connect(this.ac.destination);
		this.out = master;
		this.noise = this.ac.createBuffer(1, this.ac.sampleRate, this.ac.sampleRate);
		const data = this.noise.getChannelData(0);
		for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
	}

	private sync() {
		if (this.muted || this.paused) {
			if (this.timer != null) window.clearInterval(this.timer);
			this.timer = null;
			void this.ac.suspend();
		} else {
			void this.ac.resume();
			if (this.timer != null) return;
			this.nextAt = this.ac.currentTime + 0.05;
			this.timer = window.setInterval(() => this.schedule(), 25);
		}
	}

	public start() {
		this.paused = false;
		this.sync();
	}

	public pause() {
		this.paused = true;
		this.sync();
	}

	public setMuted(muted: boolean) {
		this.muted = muted;
		this.sync();
	}

	public dispose() {
		if (this.timer != null) window.clearInterval(this.timer);
		this.timer = null;
		void this.ac.close();
	}

	private tone(freq: number, at: number, dur: number, type: OscillatorType, vol: number, cut?: number) {
		const osc = this.ac.createOscillator();
		const gain = this.ac.createGain();
		osc.type = type;
		osc.frequency.value = freq;
		gain.gain.setValueAtTime(vol, at);
		gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
		if (cut != null) {
			const filter = this.ac.createBiquadFilter();
			filter.type = 'lowpass';
			filter.frequency.value = cut;
			osc.connect(filter);
			filter.connect(gain);
		} else {
			osc.connect(gain);
		}
		gain.connect(this.out);
		osc.start(at);
		osc.stop(at + dur + 0.02);
	}

	private hiss(at: number, dur: number, type: BiquadFilterType, from: number, to: number, vol: number) {
		const src = this.ac.createBufferSource();
		const filter = this.ac.createBiquadFilter();
		const gain = this.ac.createGain();
		src.buffer = this.noise;
		filter.type = type;
		filter.frequency.setValueAtTime(from, at);
		filter.frequency.exponentialRampToValueAtTime(to, at + dur);
		gain.gain.setValueAtTime(vol, at);
		gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
		src.connect(filter);
		filter.connect(gain);
		gain.connect(this.out);
		src.start(at);
		src.stop(at + dur + 0.02);
	}

	private kick(at: number) {
		const osc = this.ac.createOscillator();
		const gain = this.ac.createGain();
		osc.frequency.setValueAtTime(150, at);
		osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
		gain.gain.setValueAtTime(0.9, at);
		gain.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
		osc.connect(gain);
		gain.connect(this.out);
		osc.start(at);
		osc.stop(at + 0.24);
	}

	private schedule() {
		while (this.nextAt < this.ac.currentTime + 0.15) {
			this.play(this.step, this.nextAt);
			this.step++;
			this.nextAt += STEP;
		}
	}

	private play(step: number, at: number) {
		const n = step % 16;
		const bar = Math.floor(step / 16);
		const c = CHORDS[bar % 4];
		if (n % 4 === 0) this.kick(at);
		if (n === 4 || n === 12) this.hiss(at, 0.14, 'bandpass', 1800, 1500, 0.5);
		if (n % 4 === 2) this.hiss(at, 0.07, 'highpass', 8000, 9000, 0.28);
		else if (n % 2 === 1) this.hiss(at, 0.03, 'highpass', 9000, 9000, 0.1);
		if (n % 4 === 2 || n === 15) this.tone(hz(c[0] - 24), at, 0.2, 'sawtooth', 0.35, 700);
		if (n === 0 || n === 6 || n === 10) for (const m of c) this.tone(hz(m), at, 0.25, 'sawtooth', 0.07, 2600);
		if (bar % 8 >= 2) {
			const arp = [c[0], c[1], c[2], c[0] + 12, c[2], c[1]];
			this.tone(hz(arp[n % 6] + 12), at, 0.11, 'square', 0.06, 4000);
		}
	}

	// 場面が替わる音。場面ごとに高さを変え、まとめの場面ではクラッカーを鳴らす
	public whoosh(i: number, last: boolean) {
		if (this.muted || this.paused) return;
		const at = this.ac.currentTime + 0.01;
		this.hiss(at, 0.55, 'bandpass', 300 + (i % 5) * 150, 5000 + (i % 4) * 900, 0.45);
		this.tone(220 * Math.pow(2, (i % 7) / 7), at + 0.45, 0.5, i % 2 ? 'triangle' : 'sine', 0.35);
		this.hiss(at + 0.5, 0.9, 'highpass', 6000, 3000, 0.25);
		if (!last) return;
		for (const d of [0.75, 1.2, 1.65]) {
			this.hiss(at + d, 0.09, 'bandpass', 2400, 900, 0.9);
			this.hiss(at + d + 0.03, 0.5, 'highpass', 5000, 8000, 0.22);
		}
	}
}
