/**
 * Optional Subtle Web Audio Sound Effects
 * Lightweight synthesized UI sounds with mute toggle, cooldowns, and autoplay compliance.
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "ebook_sound_muted_v1";
  let audioCtx = null;
  let muted = false;
  let userInteracted = false;
  const lastPlayed = new Map();

  try {
    muted = localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    muted = false;
  }

  function unlockAudio() {
    userInteracted = true;
    if (!audioCtx && (global.AudioContext || global.webkitAudioContext)) {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  }

  ["pointerdown", "keydown", "touchstart"].forEach((evt) => {
    document.addEventListener(evt, unlockAudio, { once: true, passive: true });
  });

  function canPlay(key, cooldownMs) {
    if (muted || !userInteracted || !audioCtx) return false;
    const now = performance.now();
    const prev = lastPlayed.get(key) || 0;
    if (now - prev < cooldownMs) return false;
    lastPlayed.set(key, now);
    return true;
  }

  function tone({ freq = 440, endFreq = null, duration = 0.06, type = "sine", gain = 0.04, delay = 0 }) {
    if (!audioCtx) return;
    try {
      const start = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const vol = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
      }
      vol.gain.setValueAtTime(0.0001, start);
      vol.gain.linearRampToValueAtTime(gain, start + 0.008);
      vol.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(vol);
      vol.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.01);
    } catch {
      // Ignore audio scheduling errors
    }
  }

  function playClick() {
    if (!canPlay("click", 70)) return;
    tone({ freq: 520, endFreq: 380, duration: 0.045, type: "triangle", gain: 0.03 });
  }

  function playHover() {
    if (!canPlay("hover", 180)) return;
    tone({ freq: 680, endFreq: 740, duration: 0.03, type: "sine", gain: 0.014 });
  }

  function playCartAdd() {
    if (!canPlay("cartAdd", 140)) return;
    tone({ freq: 523.25, duration: 0.08, type: "sine", gain: 0.04, delay: 0 });
    tone({ freq: 659.25, duration: 0.11, type: "sine", gain: 0.045, delay: 0.06 });
  }

  function playCartRemove() {
    if (!canPlay("cartRemove", 140)) return;
    tone({ freq: 420, endFreq: 260, duration: 0.09, type: "sine", gain: 0.035 });
  }

  function playWishlist(added = true) {
    if (!canPlay("wishlist", 120)) return;
    if (added) {
      tone({ freq: 587.33, duration: 0.07, type: "sine", gain: 0.035, delay: 0 });
      tone({ freq: 880, duration: 0.1, type: "sine", gain: 0.035, delay: 0.05 });
    } else {
      tone({ freq: 440, endFreq: 330, duration: 0.07, type: "sine", gain: 0.028 });
    }
  }

  function playToast(type = "info") {
    if (!canPlay("toast", 200)) return;
    if (type === "error") {
      tone({ freq: 240, endFreq: 180, duration: 0.12, type: "triangle", gain: 0.04 });
    } else if (type === "warning") {
      tone({ freq: 440, endFreq: 390, duration: 0.09, type: "triangle", gain: 0.03 });
    } else {
      tone({ freq: 660, endFreq: 780, duration: 0.07, type: "sine", gain: 0.025 });
    }
  }

  function playSearchType() {
    if (!canPlay("search", 95)) return;
    tone({ freq: 760, endFreq: 700, duration: 0.022, type: "sine", gain: 0.012 });
  }

  function playCelebration() {
    try {
      if (!canPlay("celebration", 1200)) return;
      tone({ freq: 523.25, duration: 0.11, type: "sine", gain: 0.04, delay: 0 });
      tone({ freq: 659.25, duration: 0.11, type: "sine", gain: 0.04, delay: 0.07 });
      tone({ freq: 783.99, duration: 0.12, type: "sine", gain: 0.045, delay: 0.14 });
      tone({ freq: 1046.5, duration: 0.22, type: "triangle", gain: 0.045, delay: 0.21 });
    } catch {
      // Never let Web Audio errors interrupt callers
    }
  }

  function isMuted() {
    return muted;
  }

  function setMuted(next) {
    muted = Boolean(next);
    try {
      localStorage.setItem(STORAGE_KEY, String(muted));
    } catch {
      // ignore
    }
    updateToggleUI();
  }

  function toggleMute() {
    unlockAudio();
    setMuted(!muted);
    if (!muted) playClick();
    return muted;
  }

  function updateToggleUI() {
    const btn = document.getElementById("sound-toggle");
    if (!btn) return;
    btn.classList.toggle("ri-volume-mute-line", muted);
    btn.classList.toggle("ri-volume-up-line", !muted);
    btn.setAttribute("aria-label", muted ? "Unmute sound effects" : "Mute sound effects");
    btn.setAttribute("title", muted ? "Sound: Off (Click to enable)" : "Sound: On (Click to mute)");
  }

  function init() {
    updateToggleUI();
    const btn = document.getElementById("sound-toggle");
    if (btn && !btn.dataset.bound) {
      btn.dataset.bound = "1";
      btn.addEventListener("click", toggleMute);
    }

    // Subtle delegated click & hover feedback for buttons/cards
    if (!document.body.dataset.soundDelegated) {
      document.body.dataset.soundDelegated = "1";
      document.addEventListener("click", (e) => {
        if (e.target.closest(".button, .nav_link, .cat-pill")) {
          playClick();
        }
      });
      document.addEventListener(
        "mouseenter",
        (e) => {
          if (e.target.closest?.(".button, .featured_actions button")) {
            playHover();
          }
        },
        true
      );
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  global.SoundFX = {
    playClick,
    playHover,
    playCartAdd,
    playCartRemove,
    playWishlist,
    playToast,
    playSearchType,
    playCelebration,
    isMuted,
    setMuted,
    toggleMute,
  };
})(window);
