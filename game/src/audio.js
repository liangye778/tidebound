/* All sound is synthesised here with WebAudio: thuds, chimes and a low crystal
   pulse. No audio files, nothing fetched. */
(function () {
  var FC = window.FC;
  var ctx = null;
  var master = null;
  var noiseBuf = null;
  var lastPulse = 0;

  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    var len = Math.floor(ctx.sampleRate * 0.5);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo, delay) {
    if (!ensure()) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain || 0.14, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, filterFreq, gain) {
    if (!ensure()) return;
    var t0 = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    var filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(filterFreq, t0);
    filt.frequency.exponentialRampToValueAtTime(Math.max(60, filterFreq * 0.25), t0 + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(gain || 0.25, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start(t0);
    src.stop(t0 + dur);
  }

  FC.Audio = {
    resume: function () {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    play: function (name) {
      ensure();
      if (!ctx) return;
      switch (name) {
        case 'break':
          noise(0.18, 900, 0.32);
          tone(88, 0.12, 'triangle', 0.08, 55);
          break;
        case 'place':
          noise(0.07, 500, 0.18);
          tone(150, 0.09, 'square', 0.05, 110);
          break;
        case 'crack':
          noise(0.1, 260, 0.09);
          break;
        case 'fossil':
          tone(660, 0.35, 'sine', 0.13);
          tone(990, 0.5, 'sine', 0.1, null, 0.08);
          tone(1320, 0.55, 'sine', 0.06, null, 0.16);
          break;
        case 'craft':
          tone(392, 0.2, 'triangle', 0.1);
          tone(587, 0.35, 'triangle', 0.09, null, 0.06);
          tone(784, 0.45, 'sine', 0.07, null, 0.12);
          break;
        case 'coat':
          tone(523, 0.3, 'sine', 0.1);
          tone(784, 0.4, 'sine', 0.07, null, 0.05);
          break;
        case 'empty':
          tone(120, 0.08, 'square', 0.03, 90);
          break;
        case 'jump':
          tone(320, 0.09, 'triangle', 0.03, 420);
          break;
        case 'day':
          tone(220, 0.5, 'sine', 0.09);
          tone(330, 0.7, 'sine', 0.07, null, 0.1);
          break;
        case 'pulse':
          var now = ctx.currentTime;
          if (now - lastPulse > 2.2) {
            lastPulse = now;
            tone(70, 0.35, 'sawtooth', 0.045, 48);
            tone(104, 0.3, 'sine', 0.03, 70);
          }
          break;
        case 'win':
          [523, 659, 784, 1046].forEach(function (f, i) {
            tone(f, 0.7, 'sine', 0.1, null, i * 0.13);
          });
          break;
        case 'fail':
          tone(196, 0.8, 'sawtooth', 0.09, 74);
          tone(147, 1.1, 'triangle', 0.07, 55, 0.15);
          noise(0.9, 300, 0.12);
          break;
      }
    }
  };
})();
