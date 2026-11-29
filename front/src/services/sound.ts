class SoundService {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private volume = 0.95;

  private ensureCtx(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.volume : 0;

      // 連続ヒットや重なりで音量が潰れないようコンプレッサーを挟む
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 16;
      this.compressor.ratio.value = 7;
      this.compressor.attack.value = 0.002;
      this.compressor.release.value = 0.14;

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(val: boolean): void {
    this.enabled = val;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.enabled ? this.volume : 0,
        this.ctx.currentTime,
        0.015,
      );
    }
  }

  public setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, Number(val)));
    if (this.masterGain && this.ctx && this.enabled) {
      this.masterGain.gain.setTargetAtTime(
        this.volume,
        this.ctx.currentTime,
        0.015,
      );
    }
  }

  // 敵ヒット＆ジェム回収風の「ザクッ・ピコン！」
  public playPlace(combo = 1): void {
    if (!this.enabled) return;
    this.ensureCtx();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const step = Math.min(combo, 14);
    const gemScale = [
      523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1567.98,
      1760.0, 2093.0,
    ];
    const gemFreq =
      gemScale[step % gemScale.length] * (step >= gemScale.length ? 1.5 : 1);

    // 1. 武器ヒットの低中音パンチ
    const hit = this.ctx.createOscillator();
    const hitGain = this.ctx.createGain();
    hit.type = "triangle";
    hit.frequency.setValueAtTime(175, now);
    hit.frequency.exponentialRampToValueAtTime(42, now + 0.14);

    hitGain.gain.setValueAtTime(0.001, now);
    hitGain.gain.linearRampToValueAtTime(0.72, now + 0.004);
    hitGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    hit.connect(hitGain);
    hitGain.connect(this.masterGain);
    hit.start(now);
    hit.stop(now + 0.17);

    // 2. ザクッとした短いノイズ
    const nLen = Math.floor(this.ctx.sampleRate * 0.065);
    const nBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
    const nData = nBuf.getChannelData(0);
    for (let i = 0; i < nLen; i++) {
      nData[i] =
        (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.018));
    }
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = nBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1900, now);
    bp.Q.value = 1.6;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.45, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    nSrc.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    nSrc.start(now);

    // 3. ジェム／XP回収風の「ピコン！」上昇音
    const tGem = now + 0.025;
    const gem = this.ctx.createOscillator();
    const gemGain = this.ctx.createGain();
    gem.type = "square";
    gem.frequency.setValueAtTime(gemFreq, tGem);
    gem.frequency.setValueAtTime(gemFreq * 1.25, tGem + 0.045);

    gemGain.gain.setValueAtTime(0.001, tGem);
    gemGain.gain.linearRampToValueAtTime(0.42, tGem + 0.005);
    gemGain.gain.setValueAtTime(0.32, tGem + 0.08);
    gemGain.gain.exponentialRampToValueAtTime(0.001, tGem + 0.19);

    gem.connect(gemGain);
    gemGain.connect(this.masterGain);
    gem.start(tGem);
    gem.stop(tGem + 0.2);
  }

  // 群れへの連続ヒット／連鎖ステップ（リズムよく音階が上がる）
  public playFlipStep(index: number, combo = 1): void {
    if (!this.enabled) return;
    this.ensureCtx();
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime + index * 0.052;
    const pentatonic = [
      523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1567.98,
      1760.0,
    ];
    const freq =
      pentatonic[
        Math.min(pentatonic.length - 1, index + Math.floor(combo / 2))
      ];

    // チップチューン風の矩形波
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.setValueAtTime(freq * 1.5, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 0.005);
    gain.gain.setValueAtTime(0.34, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);

    // 軽いヒット芯
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = "triangle";
    thud.frequency.setValueAtTime(140, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.08);

    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.45, now + 0.004);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.1);
  }

  // 範囲攻撃・一掃時の「バシュッ＋ピロロロッ！」
  public playMultiBurst(count: number): void {
    if (!this.enabled) return;
    this.ensureCtx();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 1. 一掃インパクトの重低音
    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = "triangle";
    boom.frequency.setValueAtTime(160, now);
    boom.frequency.exponentialRampToValueAtTime(34, now + 0.36);

    boomGain.gain.setValueAtTime(0.001, now);
    boomGain.gain.linearRampToValueAtTime(0.85, now + 0.006);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    boom.connect(boomGain);
    boomGain.connect(this.masterGain);
    boom.start(now);
    boom.stop(now + 0.42);

    // 2. 派手な上昇アルペジオ
    const notes =
      count >= 5
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0]
        : [523.25, 659.25, 783.99, 1046.5, 1318.5];

    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + i * 0.042;
      const isLast = i === notes.length - 1;
      const dur = isLast ? 0.38 : 0.16;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i % 2 === 0 ? "square" : "sawtooth";
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(isLast ? 0.5 : 0.38, t + 0.006);
      gain.gain.setValueAtTime(isLast ? 0.38 : 0.25, t + dur * 0.55);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  // 宝箱オープン・進化・ボス撃破風の「ドーン＋ジャララッ・キラーン！」
  public playCornerExplosion(): void {
    if (!this.enabled) return;
    this.ensureCtx();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 1. ズシンと響く重低音
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(125, now);
    sub.frequency.exponentialRampToValueAtTime(29, now + 0.7);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.95, now + 0.008);
    subGain.gain.setValueAtTime(0.65, now + 0.25);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.82);

    // 2. 宝箱が開くような高速アルペジオから高音和音へ
    const sparkleNotes = [
      523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0,
    ];
    sparkleNotes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.04 + i * 0.045;
      const isLast = i === sparkleNotes.length - 1;
      const dur = isLast ? 0.75 : 0.16;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isLast ? "triangle" : "square";
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(isLast ? 0.55 : 0.36, t + 0.007);
      gain.gain.setValueAtTime(isLast ? 0.42 : 0.22, t + dur * 0.6);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  // 被弾・ミス風の「ブッ・ズンッ」
  public playPass(): void {
    if (!this.enabled) return;
    this.ensureCtx();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.setValueAtTime(165, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.34);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.45, now + 0.006);
    gain.gain.setValueAtTime(0.32, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  // 4隅に置いたとき用の特別な音（重低音ドン＋確定キィーン＋きらめきアルペジオ）
  public playCornerPlace(combo = 1): void {
    if (!this.enabled) return;
    this.ensureCtx();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const pitchScale = Math.pow(2, Math.min(combo, 12) / 14);

    // 1. ズシンと重いインパクト
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 0.55);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.95, now + 0.008);
    subGain.gain.setValueAtTime(0.65, now + 0.18);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.65);

    // 2. 4隅確定の伸びる高音「キィィーン！」
    const tKyuin = now + 0.03;
    const kyuin = this.ctx.createOscillator();
    const kyuinGain = this.ctx.createGain();
    kyuin.type = "square";
    kyuin.frequency.setValueAtTime(1046.5 * pitchScale, tKyuin);
    kyuin.frequency.exponentialRampToValueAtTime(
      2093.0 * pitchScale,
      tKyuin + 0.14,
    );
    kyuin.frequency.setValueAtTime(2093.0 * pitchScale, tKyuin + 0.36);

    kyuinGain.gain.setValueAtTime(0.001, tKyuin);
    kyuinGain.gain.linearRampToValueAtTime(0.46, tKyuin + 0.012);
    kyuinGain.gain.setValueAtTime(0.36, tKyuin + 0.34);
    kyuinGain.gain.exponentialRampToValueAtTime(0.001, tKyuin + 0.58);

    kyuin.connect(kyuinGain);
    kyuinGain.connect(this.masterGain);
    kyuin.start(tKyuin);
    kyuin.stop(tKyuin + 0.6);

    // 3. 上昇アルペジオで特別感を強調
    const arp = [783.99, 1046.5, 1318.5, 1567.98, 2093.0];
    arp.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.05 + i * 0.042;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f * pitchScale, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.42, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }
  // ゲーム終了時：約8秒の多層パチスロ確定演出（短いSEを次々と展開）
  // 前の音が残っているところに次の音・ハモリ・ロール・クラッシュを被せて厚みと疾走感を出す
  public playVictory(): void {
    if (!this.enabled) return;
    this.ensureCtx();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // =========================================================
    // レイヤーA [0.0s - 2.6s] 「キィーン！」告知音（長めに残して後ろの展開と重ねる）
    // =========================================================
    const kyuin = this.ctx.createOscillator();
    const kyuinVib = this.ctx.createOscillator();
    const kyuinVibG = this.ctx.createGain();
    const kyuinG = this.ctx.createGain();

    kyuinVib.type = "sine";
    kyuinVib.frequency.setValueAtTime(28, now);
    kyuinVibG.gain.setValueAtTime(22, now);
    kyuinVib.connect(kyuinVibG);
    kyuinVibG.connect(kyuin.frequency);

    kyuin.type = "triangle";
    kyuin.frequency.setValueAtTime(1567.98, now);
    kyuin.frequency.exponentialRampToValueAtTime(2637.02, now + 0.16);
    kyuin.frequency.setValueAtTime(2637.02, now + 1.8);
    kyuin.frequency.exponentialRampToValueAtTime(2093.0, now + 2.55);

    kyuinG.gain.setValueAtTime(0.001, now);
    kyuinG.gain.linearRampToValueAtTime(0.45, now + 0.03);
    kyuinG.gain.setValueAtTime(0.32, now + 1.7);
    kyuinG.gain.exponentialRampToValueAtTime(0.001, now + 2.6);

    kyuin.connect(kyuinG);
    kyuinG.connect(this.masterGain);
    kyuinVib.start(now);
    kyuin.start(now);
    kyuinVib.stop(now + 2.65);
    kyuin.stop(now + 2.65);

    // =========================================================
    // レイヤーB [0.65s - 4.4s] ドラムロール＋低音うねり＋オクターブハモリ重ね
    // =========================================================
    const tRoll = now + 0.4;
    for (let i = 0; i < 24; i++) {
      const p = i / 23;
      const t = tRoll + i * (0.085 - p * 0.03);

      // スネア／クラップ系ノイズ
      const nLen = Math.floor(this.ctx.sampleRate * 0.04);
      const nBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
      const nData = nBuf.getChannelData(0);
      for (let j = 0; j < nLen; j++) {
        nData[j] =
          (Math.random() * 2 - 1) *
          Math.exp(-j / (this.ctx.sampleRate * 0.012));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = nBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1000 + p * 1400, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22 + p * 0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t);

      // 2拍おきに短いベース音を被せる
      if (i % 2 === 0) {
        const bOsc = this.ctx.createOscillator();
        const bG = this.ctx.createGain();
        bOsc.type = "triangle";
        bOsc.frequency.setValueAtTime(85 + p * 75, t);
        bOsc.frequency.exponentialRampToValueAtTime(45, t + 0.09);
        bG.gain.setValueAtTime(0.45, t);
        bG.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
        bOsc.connect(bG);
        bG.connect(this.masterGain);
        bOsc.start(t);
        bOsc.stop(t + 0.1);
      }
    }

    // =========================================================
    // レイヤーC [1.8s - 3.6s] リール停止3連発（余韻が次の停止・次の音と重なる）
    // =========================================================
    [1.8, 2.25, 2.7].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + offset;
      const base = [523.25, 659.25, 1046.5][idx];

      // 重低音ドン（0.55s残して次と重ねる）
      const sub = this.ctx.createOscillator();
      const subG = this.ctx.createGain();
      sub.type = "triangle";
      sub.frequency.setValueAtTime(150, t);
      sub.frequency.exponentialRampToValueAtTime(30, t + 0.52);
      subG.gain.setValueAtTime(0.85, t);
      subG.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      sub.connect(subG);
      subG.connect(this.masterGain);
      sub.start(t);
      sub.stop(t + 0.58);

      // ベル音＋5度ハモリ同時発音
      [base, base * 1.498].forEach((freq, hIdx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = hIdx === 0 ? "square" : "sawtooth";
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.setValueAtTime(freq * 1.25, t + 0.06);
        g.gain.setValueAtTime(hIdx === 0 ? 0.38 : 0.24, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.48);
      });
    });

    // =========================================================
    // レイヤーD [2.9s - 6.3s] 高速ピロピロ連打 × 2パートのハモリ重ね
    // =========================================================
    const tPiro = now + 2.9;
    const scale = [
      587.33, 739.99, 880.0, 1174.66, 1479.98, 1760.0, 2349.32, 2959.96,
    ];

    for (let i = 0; i < 36; i++) {
      const p = i / 35;
      const t = tPiro + i * (0.095 - p * 0.032);
      const note = scale[i % scale.length] * (1 + p * 0.25);

      // 主線（矩形波、少し長めに0.14s残して次と重ねる）
      const osc1 = this.ctx.createOscillator();
      const g1 = this.ctx.createGain();
      osc1.type = "square";
      osc1.frequency.setValueAtTime(note, t);
      g1.gain.setValueAtTime(0.34, t);
      g1.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc1.connect(g1);
      g1.connect(this.masterGain);
      osc1.start(t);
      osc1.stop(t + 0.15);

      // 上ハモリ（ノコギリ波、少しずらして重ねる）
      const osc2 = this.ctx.createOscillator();
      const g2 = this.ctx.createGain();
      osc2.type = "sawtooth";
      osc2.frequency.setValueAtTime(note * 1.5, t + 0.02);
      g2.gain.setValueAtTime(0.22, t + 0.02);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc2.connect(g2);
      g2.connect(this.masterGain);
      osc2.start(t + 0.02);
      osc2.stop(t + 0.16);
    }

    // =========================================================
    // レイヤーE [4.6s - 6.4s] ピロピロの裏で「ピシュイィィーン！」スイープ重ね
    // =========================================================
    const tSweep = now + 4.6;
    const sweep = this.ctx.createOscillator();
    const sweepG = this.ctx.createGain();
    sweep.type = "sawtooth";
    sweep.frequency.setValueAtTime(380, tSweep);
    sweep.frequency.exponentialRampToValueAtTime(3400, tSweep + 1.55);
    sweepG.gain.setValueAtTime(0.001, tSweep);
    sweepG.gain.linearRampToValueAtTime(0.36, tSweep + 0.25);
    sweepG.gain.exponentialRampToValueAtTime(0.001, tSweep + 1.75);
    sweep.connect(sweepG);
    sweepG.connect(this.masterGain);
    sweep.start(tSweep);
    sweep.stop(tSweep + 1.8);

    // =========================================================
    // レイヤーF [5.9s - 8.2s] 「ガシャーン！」＋確定ファンファーレを同時発火で被せる
    // =========================================================
    // =========================================================
    // レイヤーF [5.9s - 8.2s] サイバーパンク × ドーパミン × サイケガバ（メロディなし）
    // =========================================================
    const tClimax = now + 5.9;

    // 1. サイケガバ風の高速ハードキック＆アシッドうねり（[5.9s - 6.7s]）
    const kickTimes = [0.0, 0.14, 0.28, 0.42, 0.56, 0.66];
    kickTimes.forEach((kOffset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = tClimax + kOffset;
      const isLastKick = idx === kickTimes.length - 1;

      // 歪み・アタック強めのガバキック
      const kOsc = this.ctx.createOscillator();
      const kShaper = this.ctx.createWaveShaper();
      const kGain = this.ctx.createGain();

      const curve = new Float32Array(512);
      for (let i = 0; i < 512; i++) {
        const x = (i * 2) / 512 - 1;
        curve[i] = Math.tanh(x * 4.5);
      }
      kShaper.curve = curve;

      kOsc.type = "sine";
      kOsc.frequency.setValueAtTime(isLastKick ? 240 : 190, t);
      kOsc.frequency.exponentialRampToValueAtTime(34, t + 0.13);

      kGain.gain.setValueAtTime(0.001, t);
      kGain.gain.linearRampToValueAtTime(isLastKick ? 1.0 : 0.85, t + 0.004);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      kOsc.connect(kShaper);
      kShaper.connect(kGain);
      kGain.connect(this.masterGain);
      kOsc.start(t);
      kOsc.stop(t + 0.15);

      // サイバー／アシッド系のレゾナンス・ザップ音
      const acid = this.ctx.createOscillator();
      const acidFilter = this.ctx.createBiquadFilter();
      const acidGain = this.ctx.createGain();

      acid.type = "sawtooth";
      acid.frequency.setValueAtTime(110 * (1 + idx * 0.18), t);
      acid.frequency.exponentialRampToValueAtTime(
        55 * (1 + idx * 0.15),
        t + 0.12,
      );

      acidFilter.type = "bandpass";
      acidFilter.frequency.setValueAtTime(600 + idx * 550, t);
      acidFilter.frequency.exponentialRampToValueAtTime(3600, t + 0.12);
      acidFilter.Q.value = 9.0;

      acidGain.gain.setValueAtTime(0.001, t);
      acidGain.gain.linearRampToValueAtTime(0.45, t + 0.006);
      acidGain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

      acid.connect(acidFilter);
      acidFilter.connect(acidGain);
      acidGain.connect(this.masterGain);
      acid.start(t);
      acid.stop(t + 0.14);
    });

    // 2. 「ガシャーン！」サイバークラッシュ（高域ノイズ＋金属的FM/リング風の鋭い音）
    const tCrash = tClimax + 0.62;

    const cLen = Math.floor(this.ctx.sampleRate * 0.85);
    const cBuf = this.ctx.createBuffer(1, cLen, this.ctx.sampleRate);
    const cData = cBuf.getChannelData(0);
    for (let j = 0; j < cLen; j++) {
      const env = Math.exp(-j / (this.ctx.sampleRate * 0.22));
      cData[j] = (Math.random() * 2 - 1) * env;
    }
    const cSrc = this.ctx.createBufferSource();
    cSrc.buffer = cBuf;

    const cFilter = this.ctx.createBiquadFilter();
    cFilter.type = "bandpass";
    cFilter.frequency.setValueAtTime(3400, tCrash);
    cFilter.frequency.exponentialRampToValueAtTime(520, tCrash + 0.8);
    cFilter.Q.value = 1.4;

    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.001, tCrash);
    cGain.gain.linearRampToValueAtTime(0.95, tCrash + 0.006);
    cGain.gain.exponentialRampToValueAtTime(0.001, tCrash + 0.82);

    cSrc.connect(cFilter);
    cFilter.connect(cGain);
    cGain.connect(this.masterGain);
    cSrc.start(tCrash);

    // 3. ラスト一撃：サイバー高圧トーン＋重低音ドロップ（「キーン」を長く伸ばす）
    const tDrop = tCrash + 0.03;

    // 腹に響くサブベース一撃
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(135, tDrop);
    sub.frequency.exponentialRampToValueAtTime(26, tDrop + 1.15);
    subGain.gain.setValueAtTime(0.001, tDrop);
    subGain.gain.linearRampToValueAtTime(1.0, tDrop + 0.006);
    subGain.gain.setValueAtTime(0.75, tDrop + 0.45);
    subGain.gain.exponentialRampToValueAtTime(0.001, tDrop + 1.25);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(tDrop);
    sub.stop(tDrop + 1.3);

    // 「キーン」を長く伸ばす高音レイヤー（約2.2秒かけて余韻を引っ張る）
    const kyuinTailDur = 2.2;
    [2093.0, 2637.02].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const hp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = idx === 0 ? "sine" : "sawtooth";
      osc.frequency.setValueAtTime(freq, tDrop);
      osc.frequency.setValueAtTime(
        freq * (idx === 0 ? 1.02 : 0.99),
        tDrop + 0.9,
      );
      osc.frequency.exponentialRampToValueAtTime(
        freq * 0.96,
        tDrop + kyuinTailDur,
      );

      hp.type = "highpass";
      hp.frequency.setValueAtTime(1200, tDrop);

      const peak = idx === 0 ? 0.44 : 0.22;
      g.gain.setValueAtTime(0.001, tDrop);
      g.gain.linearRampToValueAtTime(peak, tDrop + 0.012);
      g.gain.setValueAtTime(peak * 0.78, tDrop + 1.1);
      g.gain.exponentialRampToValueAtTime(0.001, tDrop + kyuinTailDur);

      osc.connect(hp);
      hp.connect(g);
      g.connect(this.masterGain);
      osc.start(tDrop);
      osc.stop(tDrop + kyuinTailDur + 0.05);
    });
  }
}
export const SFX = new SoundService();

if (typeof window !== "undefined") {
  (window as unknown as { SFX: SoundService }).SFX = SFX;
}
