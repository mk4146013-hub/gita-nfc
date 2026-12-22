// Mantra Audio & Temple Ambience Controller
// Features:
// - Single-instance playback (never spawns overlapping loops across scenes or scroll).
// - Continuous loop for "Om Namo Vasudevaya" + replaceable Temple Ambience layer.
// - Explicit Placeholder Audio mode when no owner-uploaded audio files are configured yet.
// - Survives scene transitions and scroll up/down without restarting.
// - Saves mute/volume/continueInDashboard preferences to localStorage ('gita-audio-prefs').
// - Low-end device optimization (skips heavy ambience layer when hardwareConcurrency <= 2).
(function (root) {
  'use strict';

  const PREF_KEY = 'gita-audio-prefs';

  function loadPrefs() {
    const defaults = {
      muted: false,
      mantraVolume: 0.55,
      ambienceVolume: 0.25,
      continueInDashboard: true
    };
    try {
      if (typeof localStorage === 'undefined') return defaults;
      const raw = localStorage.getItem(PREF_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch {
      return defaults;
    }
  }

  function savePrefs(prefs) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    } catch {}
  }

  function createAudioController() {
    const lowPerf = Boolean(
      typeof navigator !== 'undefined' &&
      typeof navigator.hardwareConcurrency === 'number' &&
      navigator.hardwareConcurrency <= 2
    );

    const state = {
      prefs: loadPrefs(),
      config: {
        mantra: { label: 'Om Namo Vasudevaya', url: null, defaultVolume: 0.55, loop: true, isPlaceholder: true },
        ambience: { label: 'Subtle Temple Ambience', url: null, defaultVolume: 0.25, loop: true, isPlaceholder: true }
      },
      playing: false,
      blockedByAutoplay: false,
      error: null,
      inDashboard: false,
      mantraEl: null,
      ambienceEl: null,
      listeners: new Set()
    };

    const notify = () => {
      for (const fn of state.listeners) {
        try { fn(getPublicState()); } catch {}
      }
    };

    function createAudioElement(url, volume, loop) {
      if (typeof Audio === 'undefined' || !url) return null;
      const el = new Audio(url);
      el.loop = loop !== false;
      el.preload = lowPerf ? 'metadata' : 'auto';
      el.volume = state.prefs.muted ? 0 : Math.max(0, Math.min(1, volume));
      el.muted = Boolean(state.prefs.muted);
      el.addEventListener('error', () => {
        state.error = 'Audio failed to load — verify asset URL or upload in Admin Audio Config.';
        notify();
      });
      return el;
    }

    function syncVolumes() {
      const mVol = state.prefs.muted ? 0 : Math.max(0, Math.min(1, state.prefs.mantraVolume));
      const aVol = state.prefs.muted ? 0 : Math.max(0, Math.min(1, state.prefs.ambienceVolume));
      if (state.mantraEl) {
        state.mantraEl.volume = mVol;
        state.mantraEl.muted = Boolean(state.prefs.muted);
      }
      if (state.ambienceEl) {
        state.ambienceEl.volume = aVol;
        state.ambienceEl.muted = Boolean(state.prefs.muted);
      }
    }

    function configure(audioCfg) {
      if (!audioCfg || typeof audioCfg !== 'object') return;
      const prevMantraUrl = state.config.mantra?.url || null;
      const prevAmbUrl = state.config.ambience?.url || null;
      state.config = {
        mantra: { ...state.config.mantra, ...(audioCfg.mantra || {}) },
        ambience: { ...state.config.ambience, ...(audioCfg.ambience || {}) }
      };

      // Only rebuild elements if URL actually changed — never restart on scene transitions!
      if (state.config.mantra.url !== prevMantraUrl) {
        if (state.mantraEl && typeof state.mantraEl.pause === 'function') state.mantraEl.pause();
        state.mantraEl = createAudioElement(state.config.mantra.url, state.prefs.mantraVolume, state.config.mantra.loop);
      }
      if (state.config.ambience.url !== prevAmbUrl) {
        if (state.ambienceEl && typeof state.ambienceEl.pause === 'function') state.ambienceEl.pause();
        state.ambienceEl = lowPerf
          ? null
          : createAudioElement(state.config.ambience.url, state.prefs.ambienceVolume, state.config.ambience.loop);
      }
      notify();
    }

    async function startFromUserGesture() {
      state.error = null;
      state.blockedByAutoplay = false;

      // Placeholder mode when owner hasn't supplied final audio yet:
      // tracks continuous playing/muted state cleanly without generating fake music.
      if (!state.config.mantra?.url && !state.config.ambience?.url) {
        state.playing = true;
        notify();
        return { ok: true, placeholder: true };
      }

      if (!state.mantraEl && state.config.mantra?.url) {
        state.mantraEl = createAudioElement(state.config.mantra.url, state.prefs.mantraVolume, state.config.mantra.loop);
      }
      if (!state.ambienceEl && state.config.ambience?.url && !lowPerf) {
        state.ambienceEl = createAudioElement(state.config.ambience.url, state.prefs.ambienceVolume, state.config.ambience.loop);
      }

      try {
        if (state.mantraEl && state.mantraEl.paused && typeof state.mantraEl.play === 'function') {
          await state.mantraEl.play();
        }
        if (state.ambienceEl && state.ambienceEl.paused && typeof state.ambienceEl.play === 'function') {
          await state.ambienceEl.play().catch(() => {});
        }
        state.playing = true;
        syncVolumes();
        notify();
        return { ok: true, placeholder: false };
      } catch {
        state.blockedByAutoplay = true;
        state.playing = false;
        notify();
        return { ok: false, blockedByAutoplay: true };
      }
    }

    function pause() {
      if (state.mantraEl && typeof state.mantraEl.pause === 'function') state.mantraEl.pause();
      if (state.ambienceEl && typeof state.ambienceEl.pause === 'function') state.ambienceEl.pause();
      state.playing = false;
      notify();
    }

    function toggleMute() {
      state.prefs.muted = !state.prefs.muted;
      savePrefs(state.prefs);
      syncVolumes();
      notify();
      return state.prefs.muted;
    }

    function setVolumes({ mantraVolume, ambienceVolume, continueInDashboard }) {
      if (typeof mantraVolume === 'number') state.prefs.mantraVolume = Math.max(0, Math.min(1, mantraVolume));
      if (typeof ambienceVolume === 'number') state.prefs.ambienceVolume = Math.max(0, Math.min(1, ambienceVolume));
      if (typeof continueInDashboard === 'boolean') state.prefs.continueInDashboard = continueInDashboard;
      savePrefs(state.prefs);
      syncVolumes();
      notify();
    }

    function onDashboardEntered() {
      state.inDashboard = true;
      if (!state.prefs.continueInDashboard && state.playing) {
        pause();
      }
      notify();
    }

    function getPublicState() {
      const hasRealAudio = Boolean(state.config.mantra?.url || state.config.ambience?.url);
      return {
        playing: state.playing,
        muted: Boolean(state.prefs.muted),
        mantraVolume: state.prefs.mantraVolume,
        ambienceVolume: state.prefs.ambienceVolume,
        continueInDashboard: state.prefs.continueInDashboard,
        blockedByAutoplay: state.blockedByAutoplay,
        isPlaceholder: !hasRealAudio,
        lowPerfOptimized: lowPerf,
        error: state.error,
        mantraLabel: state.config.mantra?.label || 'Om Namo Vasudevaya',
        ambienceLabel: state.config.ambience?.label || 'Subtle Temple Ambience',
        loop: state.config.mantra?.loop !== false
      };
    }

    return {
      configure,
      startFromUserGesture,
      pause,
      toggleMute,
      setVolumes,
      onDashboardEntered,
      getState: getPublicState,
      subscribe: (fn) => {
        state.listeners.add(fn);
        return () => state.listeners.delete(fn);
      }
    };
  }

  root.__gitaAudio = createAudioController();
})(typeof window !== 'undefined' ? window : globalThis);
