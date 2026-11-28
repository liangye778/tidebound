/* HUD and screens: crystal bar, clock and score, fossil trace, hotbar,
   warnings, pause / fail / win modals. */
(function () {
  var FC = window.FC;
  var el = {};
  var toastTimer = null;
  var lastSelected = -1;
  var lastWarn = '';

  function $(id) { return document.getElementById(id); }

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  FC.HUD = {
    init: function () {
      el.hud = $('hud');
      el.title = $('title');
      el.pause = $('pause');
      el.fail = $('fail');
      el.win = $('win');
      el.loading = $('loading');
      el.crystalFill = $('crystalFill');
      el.crystalState = $('crystalState');
      el.crystalTimer = $('crystalTimer');
      el.dayLabel = $('dayLabel');
      el.clockLabel = $('clockLabel');
      el.scoreValue = $('scoreValue');
      el.warn = $('warn');
      el.toast = $('toast');
      el.traceArrow = $('traceArrow');
      el.traceDist = $('traceDist');
      el.fossilCount = $('fossilCount');
      el.shardCount = $('shardCount');
      el.hotbar = $('hotbar');
      el.amberCount = $('amberCount');
      el.hitLabel = $('hitLabel');
      el.damage = $('damage');

      var html = '';
      for (var i = 0; i < FC.HOTBAR.length; i++) {
        var k = FC.HOTBAR[i];
        html += '<div class="slot" data-i="' + i + '">' +
          '<span class="key">' + (i + 1) + '</span>' +
          '<div class="name">' + FC.HOTBAR_LABEL[k] + '</div>' +
          '<div class="count" data-count="' + k + '">0</div>' +
          '<div class="swatch" style="background:' + FC.HOTBAR_SWATCH[k] + '"></div>' +
          '</div>';
      }
      el.hotbar.innerHTML = html;
      el.slots = Array.prototype.slice.call(el.hotbar.querySelectorAll('.slot'));
    },

    setMode: function (mode) {
      var show = function (node, on) { node.classList.toggle('hidden', !on); };
      show(el.title, mode === 'title');
      show(el.pause, mode === 'pause');
      show(el.fail, mode === 'fail');
      show(el.win, mode === 'win');
      show(el.hud, mode === 'play' || mode === 'pause' || mode === 'fail' || mode === 'win');
      show(el.loading, mode === 'loading');
    },

    toast: function (text) {
      el.toast.textContent = text;
      el.toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, 2200);
    },

    damage: function () {
      el.damage.style.opacity = '0.85';
      setTimeout(function () { el.damage.style.opacity = '0'; }, 220);
    },

    hit: function (pick) {
      if (!pick) { el.hitLabel.textContent = ''; return; }
      var def = FC.BLOCKS[pick.type];
      var extra = '';
      if (pick.block && pick.block.natural === false) {
        if (pick.block.frozen) extra = ' · amber-bound';
        else if (pick.block.stage === 2) extra = ' · near ruin';
        else if (pick.block.stage === 1) extra = ' · weathering';
      }
      el.hitLabel.textContent = (def ? def.label : pick.type) + extra;
    },

    update: function (st, world, player, nearest, targeting) {
      var frac = Math.max(0, st.crystalHealth / FC.CRYSTAL.max);
      el.crystalFill.style.width = (frac * 100).toFixed(1) + '%';
      el.crystalFill.className = 'bar-fill' + (frac < 0.33 ? ' low' : frac < 0.66 ? ' mid' : '');

      var stateText = frac > 0.66 ? 'Sound' : frac > 0.33 ? 'Fissured' : frac > 0 ? 'Crumbling' : 'Gone';
      el.crystalState.textContent = stateText;
      if (st.crystalHealth > 0) {
        el.crystalTimer.textContent = 'sands in ' + fmtTime(st.crystalSecondsLeft);
      } else {
        el.crystalTimer.textContent = 'turned to sand';
      }

      el.dayLabel.textContent = 'DAY ' + st.day;
      el.clockLabel.textContent = fmtTime(st.elapsed);
      el.scoreValue.textContent = st.score;
      el.fossilCount.textContent = st.fossils;
      el.shardCount.textContent = st.shards;
      el.amberCount.textContent = st.amber;

      for (var i = 0; i < FC.HOTBAR.length; i++) {
        var k = FC.HOTBAR[i];
        var count = k === 'amber' ? st.amber : (st.inv[k] || 0);
        var node = el.hotbar.querySelector('[data-count="' + k + '"]');
        if (node.textContent !== String(count)) node.textContent = count;
      }
      if (st.selected !== lastSelected) {
        for (var s = 0; s < el.slots.length; s++) {
          el.slots[s].classList.toggle('sel', s === st.selected);
        }
        lastSelected = st.selected;
      }

      if (nearest) {
        el.traceDist.textContent = Math.round(nearest.dist) + ' m';
        var sinY = Math.sin(player.yaw), cosY = Math.cos(player.yaw);
        var rightX = cosY, rightZ = -sinY;
        var fwdX = -sinY, fwdZ = -cosY;
        var rx = nearest.dx * rightX + nearest.dz * rightZ;
        var fz = nearest.dx * fwdX + nearest.dz * fwdZ;
        var angle = Math.atan2(rx, fz) * 180 / Math.PI;
        el.traceArrow.style.transform = 'rotate(' + angle.toFixed(1) + 'deg)';
      } else {
        el.traceDist.textContent = 'no trace';
        el.traceArrow.style.transform = 'rotate(0deg)';
      }

      var warn = '';
      if (st.crystalHealth <= 0) warn = 'The Core Crystal is gone.';
      else if (frac <= 0.33) warn = 'THE CRYSTAL IS CRUMBLING — coat it with amber (RMB).';
      else if (frac <= 0.66) warn = 'The Core Crystal is fissuring. Amber wards slow its fall.';
      else if (st.endangered > 0) warn = st.endangered + ' placed block' + (st.endangered === 1 ? '' : 's') + ' one step from crumbling. Coat them with amber.';
      if (warn !== lastWarn) {
        lastWarn = warn;
        el.warn.textContent = warn;
        el.warn.classList.toggle('hidden', !warn);
      }
    },

    showResult: function (kind, st) {
      var p = kind === 'fail' ? 'fail' : 'win';
      $(p + 'Score').textContent = st.score;
      $(p + 'Blocks').textContent = st.blocksPlaced;
      $(p + 'Fossils').textContent = st.fossils;
      $(p + 'Days').textContent = Math.max(0, st.day - 1);
      if (kind === 'fail') {
        $('failNote').textContent = st.fossils > 0
          ? 'You pulled ' + st.fossils + ' fossil' + (st.fossils === 1 ? '' : 's') + ' from the vale, but the heart weathered to sand.'
          : 'You never found the bones beneath the vale. The heart weathered to sand.';
      }
    }
  };
})();
