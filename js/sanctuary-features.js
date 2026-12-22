// Sanctuary Core Features:
// - First-Time Visitor Onboarding (Language -> Welcome -> 7-Scene Journey -> Climax -> Dashboard -> Profile Setup)
// - Replay Divine Journey (preserves all XP, missions, streaks, and saved wisdom)
// - Chandra Darshan (Telugu Panchangam lunar corner indicator + full details modal + location picker)
// - Birthday Wishes (Separate Desktop QR Pairing + Authenticated NFC Phone Scanner + Secret Code Verification)
// - Verified 43-Slot Artwork Hydration & Neutral Blueprint Placeholders
(function (root) {
  'use strict';

  const CITY_PRESETS = [
    { name: 'Tirupati', country: 'India', lat: 13.6288, lon: 79.4192, tz: 'Asia/Kolkata' },
    { name: 'Nellore', country: 'India', lat: 14.4426, lon: 79.9865, tz: 'Asia/Kolkata' },
    { name: 'Hyderabad', country: 'India', lat: 17.3850, lon: 78.4867, tz: 'Asia/Kolkata' },
    { name: 'Vijayawada', country: 'India', lat: 16.5062, lon: 80.6480, tz: 'Asia/Kolkata' },
    { name: 'Visakhapatnam', country: 'India', lat: 17.6868, lon: 83.2185, tz: 'Asia/Kolkata' },
    { name: 'Varanasi', country: 'India', lat: 25.3176, lon: 82.9739, tz: 'Asia/Kolkata' },
    { name: 'Bengaluru', country: 'India', lat: 12.9716, lon: 77.5946, tz: 'Asia/Kolkata' },
    { name: 'Chennai', country: 'India', lat: 13.0827, lon: 80.2707, tz: 'Asia/Kolkata' },
    { name: 'Mumbai', country: 'India', lat: 19.0760, lon: 72.8777, tz: 'Asia/Kolkata' },
    { name: 'New Delhi', country: 'India', lat: 28.6139, lon: 77.2090, tz: 'Asia/Kolkata' },
    { name: 'London', country: 'United Kingdom', lat: 51.5072, lon: -0.1276, tz: 'Europe/London' },
    { name: 'New York', country: 'United States', lat: 40.7128, lon: -74.0060, tz: 'America/New_York' }
  ];

  const MANIFEST_CACHE_NAME = 'gita-sanctuary-manifest-v1';

  function initSanctuaryFeatures(deps) {
    const { $, get, put, el, modal, closeAppModal, toast } = deps;
    let manifest = null;
    let panchangamData = null;
    let activePairingPoll = null;

    function getProfile() {
      return get('gita-profile', {
        birthday: '',
        language: root.__gitaI18n?.getLang() || 'en',
        location: null
      });
    }

    function saveProfile(partial) {
      const next = { ...getProfile(), ...partial };
      put('gita-profile', next);
      if (partial.language && root.__gitaI18n) {
        root.__gitaI18n.setLang(partial.language);
        applyLanguageChrome();
      }
      return next;
    }

    function applyLanguageChrome() {
      const copy = root.__gitaI18n?.t() || {};
      const brandTitleEl = $('brandTitleText');
      const topTagEl = $('topTaglineText');
      const bdayTitle = $('birthdayCardTitle');
      const bdayDesc = $('birthdayCardDesc');
      if (brandTitleEl && copy.brandName) brandTitleEl.textContent = copy.brandName;
      if (topTagEl && copy.tagline) topTagEl.textContent = copy.tagline;
      if (bdayTitle && copy.birthdayCardTitle) bdayTitle.textContent = copy.birthdayCardTitle;
      if (bdayDesc && copy.birthdayCardDesc) bdayDesc.textContent = copy.birthdayCardDesc;
    }

    function resolveArtworkForSlot(slotId, previewAssetMap = null) {
      const isMob = typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth <= 780;
      const variant = isMob ? 'mobile' : 'desktop';
      if (previewAssetMap && previewAssetMap[`${slotId}:${variant}`]) return previewAssetMap[`${slotId}:${variant}`];
      if (previewAssetMap && previewAssetMap[`${slotId}:desktop`]) return previewAssetMap[`${slotId}:desktop`];
      const pub = manifest?.publishedMasterAssets || {};
      return pub[`${slotId}:${variant}`] || pub[`${slotId}:desktop`] || null;
    }

    function hydrateArtworkSlots(previewAssetMap = null) {
      // Feature cards slots (17 cards)
      if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
        const slotHosts = Array.from(document.querySelectorAll('[data-artwork-slot]'));
        for (const host of slotHosts) {
          const slotId = host.getAttribute('data-artwork-slot');
          if (!slotId) continue;
          const asset = resolveArtworkForSlot(slotId, previewAssetMap);
          const bp = manifest?.slots?.find((s) => s.assetId === slotId);
          host.innerHTML = '';
          if (asset?.url) {
            const img = el('img', {
              class: 'slot-art-img',
              src: asset.url,
              alt: asset.alt_text || bp?.label || slotId,
              loading: 'lazy',
              decoding: 'async'
            });
            img.style.objectPosition = `${asset.focal_x ?? 50}% ${asset.focal_y ?? 50}%`;
            host.append(img);
          } else {
            const ph = el('div', { class: 'slot-placeholder-pill' }, `Placeholder · ${slotId}`);
            host.append(ph);
          }
        }
      }
    }

    async function syncSanctuaryManifest() {
      let payload = null;
      try {
        const res = await fetch('/api/sanctuary/manifest', { cache: 'no-store' });
        if (res && res.ok) {
          payload = await res.json();
          if (typeof caches !== 'undefined' && typeof Response !== 'undefined') {
            const cache = await caches.open(MANIFEST_CACHE_NAME);
            await cache.put('/api/sanctuary/manifest', new Response(JSON.stringify(payload), {
              headers: { 'Content-Type': 'application/json' }
            }));
          }
        }
      } catch {
        if (typeof caches !== 'undefined') {
          try {
            const cache = await caches.open(MANIFEST_CACHE_NAME);
            const cached = await cache.match('/api/sanctuary/manifest');
            if (cached) payload = await cached.json();
          } catch {}
        }
      }
      if (payload) {
        manifest = payload;
        if (root.__gitaAudio && payload.audio) {
          root.__gitaAudio.configure(payload.audio);
        }
        hydrateArtworkSlots();
      }
      return payload;
    }

    function openProfileModal({ isFirstTime = false } = {}) {
      const copy = root.__gitaI18n?.t() || {};
      const profile = getProfile();
      const box = el('div', { id: 'profileSetupView' });
      box.append(
        el('h2', {}, isFirstTime ? (copy.profileSetupTitle || 'Personalize Your Sanctuary') : 'Your space'),
        el('p', {}, copy.profileSetupPrivacy || 'Saved locally in this browser. Your Personal Note and Birthday Wishes remain verified separately by the server.')
      );

      const nameInput = el('input', {
        class: 'field',
        id: 'profileNameInput',
        placeholder: 'Your name (required to save profile)',
        value: get('gita-name', '')
      });
      const bdayInput = el('input', {
        class: 'field',
        id: 'profileBirthdayInput',
        type: 'date',
        value: profile.birthday || ''
      });
      const langSelect = el('select', { class: 'field', id: 'profileLangSelect' });
      [['en', 'English'], ['te', 'తెలుగు (Telugu)'], ['hi', 'हिन्दी (Hindi)']].forEach(([val, lbl]) => {
        const o = el('option', { value: val }, lbl);
        if (val === (profile.language || 'en')) o.selected = true;
        langSelect.append(o);
      });

      const citySelect = el('select', { class: 'field', id: 'profileCitySelect' });
      const curLoc = profile.location;
      const noneOpt = el('option', { value: '' }, 'Not set (uses Admin default Tirupati)');
      citySelect.append(noneOpt);
      CITY_PRESETS.forEach((c) => {
        const o = el('option', { value: c.name }, `${c.name}, ${c.country}`);
        if (curLoc && curLoc.name === c.name) o.selected = true;
        citySelect.append(o);
      });

      let chosenLoc = curLoc || null;
      const gpsStatus = el('p', { class: 'feature-note', id: 'profileGpsStatus' },
        chosenLoc
          ? `Selected location: ${chosenLoc.name}, ${chosenLoc.country} (${chosenLoc.tz}) · Used for Telugu Panchangam.`
          : 'Optional: select a city or grant one-time GPS permission for Telugu Panchangam.'
      );
      const gpsBtn = el('button', { class: 'btn ghost', type: 'button', id: 'profileUseGpsBtn', style: 'margin-top:8px' }, 'Use current GPS location (asks permission)');
      gpsBtn.onclick = () => {
        if (typeof navigator === 'undefined' || !navigator.geolocation || typeof navigator.geolocation.getCurrentPosition !== 'function') {
          gpsStatus.textContent = 'GPS geolocation is unavailable in this browser. Choose a city above.';
          return;
        }
        gpsStatus.textContent = 'Requesting one-time location permission (exact GPS is rounded and never tracked)...';
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = Math.round(pos.coords.latitude * 10) / 10;
            const lon = Math.round(pos.coords.longitude * 10) / 10;
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
            chosenLoc = { name: `Coarse GPS (${lat}°, ${lon}°)`, country: 'Local', lat, lon, tz, source: 'gps_coarse' };
            gpsStatus.textContent = `Coarse coordinates set (${lat}°, ${lon}° · ${tz}) for Panchangam only.`;
          },
          () => {
            gpsStatus.textContent = 'Location permission declined. Using city selection or Admin default.';
          },
          { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
        );
      };
      citySelect.onchange = () => {
        const found = CITY_PRESETS.find((c) => c.name === citySelect.value);
        chosenLoc = found ? { ...found, source: 'manual_city' } : null;
        gpsStatus.textContent = chosenLoc
          ? `Selected: ${chosenLoc.name}, ${chosenLoc.country} (${chosenLoc.tz})`
          : 'Using Admin default location (Tirupati) for Panchangam.';
      };

      const errEl = el('div', { class: 'admin-error', id: 'profileSetupError' });
      const act = el('div', { class: 'actions' });
      const saveBtn = el('button', { class: 'btn primary', type: 'button', id: 'profileSaveBtn' }, 'Save on this device');
      saveBtn.onclick = async () => {
        const nm = nameInput.value.trim();
        if (!nm) {
          errEl.textContent = 'Please enter your name (required to save profile).';
          return;
        }
        errEl.textContent = '';
        put('gita-name', nm);
        saveProfile({
          birthday: bdayInput.value || '',
          language: langSelect.value || 'en',
          location: chosenLoc
        });
        put('gita-profile-setup-done', true);
        closeAppModal();
        toast('Sanctuary profile saved locally');
        await refreshPanchangam();
      };
      const laterBtn = el('button', { class: 'btn ghost', type: 'button', id: 'profileDismissBtn' }, 'Continue without saving');
      laterBtn.onclick = () => {
        put('gita-profile-setup-done', true);
        closeAppModal();
      };
      act.append(saveBtn, laterBtn);

      box.append(
        el('label', { class: 'field-label', for: 'profileNameInput' }, 'Name (required)'), nameInput,
        el('label', { class: 'field-label', for: 'profileBirthdayInput' }, 'Birthday (optional)'), bdayInput,
        el('label', { class: 'field-label', for: 'profileLangSelect' }, 'Preferred language'), langSelect,
        el('label', { class: 'field-label', for: 'profileCitySelect' }, 'Location for Telugu Panchangam (optional)'), citySelect,
        gpsBtn,
        gpsStatus,
        errEl,
        act
      );
      modal(box);
    }

    // ---------- Audio Controls HUD ----------
    function renderAudioHud() {
      const audio = root.__gitaAudio;
      if (!audio) return;
      const st = audio.getState();
      const btn = $('audioToggleBtn');
      const statusLabel = $('audioStatusLabel');
      if (btn) {
        btn.textContent = st.muted ? '🔇 Muted' : (st.playing ? '🕉️ Mantra On' : '🕉️ Play Mantra');
        btn.setAttribute('aria-pressed', String(!st.muted && st.playing));
      }
      if (statusLabel) {
        statusLabel.textContent = st.error
          ? st.error
          : (st.isPlaceholder ? `${st.mantraLabel} (Placeholder Ready)` : `${st.mantraLabel}`);
      }
    }

    function openAudioSettingsModal() {
      const audio = root.__gitaAudio;
      if (!audio) return;
      const st = audio.getState();
      const box = el('div');
      box.append(
        el('h2', {}, '🕉️ Mantra & Temple Ambience'),
        el('p', {}, st.isPlaceholder
          ? 'Audio controller is in Placeholder Ready mode. The owner can upload final “Om Namo Vasudevaya” and Temple Ambience tracks in Admin → Audio Assets without changing code.'
          : `Now configured: ${st.mantraLabel} + ${st.ambienceLabel} (continuous loop across scenes).`)
      );
      const mRange = el('input', { class: 'field', type: 'range', min: '0', max: '1', step: '0.05', value: String(st.mantraVolume) });
      const aRange = el('input', { class: 'field', type: 'range', min: '0', max: '1', step: '0.05', value: String(st.ambienceVolume) });
      const contLabel = el('label', { class: 'field-label' });
      const contCb = el('input', { type: 'checkbox' });
      contCb.checked = st.continueInDashboard;
      contLabel.append(contCb, document.createTextNode(' Continue gentle mantra playback in Dashboard'));

      const sync = () => {
        audio.setVolumes({
          mantraVolume: Number(mRange.value),
          ambienceVolume: Number(aRange.value),
          continueInDashboard: contCb.checked
        });
      };
      mRange.oninput = sync;
      aRange.oninput = sync;
      contCb.onchange = sync;

      const act = el('div', { class: 'actions' });
      const playBtn = el('button', { class: 'btn primary', type: 'button' }, st.playing ? 'Mute / Unmute' : 'Tap to Start Mantra');
      playBtn.onclick = async () => {
        if (!st.playing) await audio.startFromUserGesture();
        else audio.toggleMute();
        closeAppModal();
      };
      const closeBtn = el('button', { class: 'btn ghost', type: 'button' }, 'Close');
      closeBtn.onclick = closeAppModal;
      act.append(playBtn, closeBtn);
      box.append(
        el('label', { class: 'field-label' }, 'Mantra Volume (Om Namo Vasudevaya)'), mRange,
        el('label', { class: 'field-label' }, 'Temple Ambience Volume'), aRange,
        contLabel,
        act
      );
      modal(box);
    }

    // ---------- Chandra Darshan & Telugu Panchangam ----------
    function updateChandraCornerUI() {
      const btn = $('chandraDarshanBtn');
      const orb = $('chandraOrb');
      const label = $('chandraCornerLabel');
      if (!btn || !orb || !label) return;
      const d = panchangamData;
      if (!d || d.unavailable) {
        label.textContent = 'Chandra Darshan · Unavailable';
        orb.style.boxShadow = '0 0 4px rgba(188,197,217,0.25)';
        orb.style.opacity = '0.6';
        return;
      }
      const paksha = d.tithi?.paksha || 'Shukla';
      const tithiNum = Number(d.tithi?.pakshaTithiNumber || 1);
      const illum = Number(d.moonIllumination ?? 50);
      const isPournami = paksha === 'Shukla' && tithiNum === 15;
      const isAmavasya = paksha === 'Krishna' && tithiNum === 15;
      const radiance = isPournami ? 1 : (isAmavasya ? 0.08 : Math.max(0.12, illum / 100));

      label.textContent = `${d.tithi?.name || 'Tithi'} · ${paksha}${d.stale ? ' (Stale)' : ''}`;
      orb.style.boxShadow = `0 0 ${Math.round(6 + radiance * 18)}px rgba(245,225,168,${(0.2 + radiance * 0.75).toFixed(2)})`;
      orb.style.background = isAmavasya
        ? 'radial-gradient(circle, #18274a 35%, #070d1f 100%)'
        : `radial-gradient(circle at 38% 38%, rgba(255,248,225,${(0.35 + radiance * 0.65).toFixed(2)}), rgba(223,184,99,${(0.18 + radiance * 0.5).toFixed(2)}) 65%, #0d1a38 100%)`;
      orb.style.opacity = '1';
    }

    async function refreshPanchangam() {
      const profile = getProfile();
      const loc = profile.location;
      const qs = new URLSearchParams();
      if (loc) {
        if (loc.name) qs.set('city', loc.name);
        if (loc.country) qs.set('country', loc.country);
        if (loc.lat !== undefined) qs.set('lat', String(loc.lat));
        if (loc.lon !== undefined) qs.set('lon', String(loc.lon));
        if (loc.tz) qs.set('tz', loc.tz);
      }
      try {
        const res = await fetch(`/api/panchangam${qs.toString() ? '?' + qs.toString() : ''}`, { cache: 'no-store' });
        if (res.ok) panchangamData = await res.json();
        else panchangamData = { unavailable: true, error: 'Panchangam service unavailable' };
      } catch {
        panchangamData = { unavailable: true, error: 'Offline — Panchangam unavailable' };
      }
      updateChandraCornerUI();
      return panchangamData;
    }

    function openChandraDarshanModal() {
      const d = panchangamData;
      const box = el('div', { id: 'chandraDarshanModal' });
      box.append(el('h2', {}, '🌙 Chandra Darshan — Telugu Panchangam'));
      if (!d || d.unavailable) {
        box.append(
          el('p', {}, d?.error || 'Panchangam data is currently unavailable.'),
          el('p', { class: 'feature-note' }, 'Tithi and festival data are never fabricated when providers are offline.')
        );
      } else {
        const pakshaNote = d.tithi?.paksha === 'Shukla'
          ? 'Shukla Paksha — lunar radiance waxes toward Pournami.'
          : 'Krishna Paksha — lunar radiance wanes toward cosmic Amavasya.';
        box.append(
          el('p', { class: 'feature-note' }, pakshaNote),
          el('p', { class: 'feature-note' }, d.verified ? 'Verified Telugu Panchangam data' : (d.accuracyNotice || 'Skeleton Drik calculation — compare against trusted Telugu Panchangam before production use.')),
          d.stale ? el('p', { class: 'admin-error' }, 'Showing last cached result (stale data indicator).') : el('span', { class: 'pill' }, `Provider: ${d.provider} · ${d.cacheHit ? 'Cached' : 'Live'}`)
        );
        const rows = [
          ['Date & Location', `${d.date} · ${d.location?.name || ''}, ${d.location?.country || ''} (${d.location?.timezone || ''})`],
          ['Tithi & Paksha', `${d.tithi?.name || '—'} (${d.tithi?.paksha || '—'} Paksha)`],
          ['Nakshatram', d.nakshatram?.name || '—'],
          ['Yoga / Karana', `${d.yoga?.name || '—'} / ${d.karana?.name || '—'}`],
          ['Samvatsaram / Masam', `${d.samvatsaram || '—'} · ${d.masam || '—'}`],
          ['Ritu / Ayanam', `${d.ritu || '—'} · ${d.ayanam || '—'}`],
          ['Sunrise / Sunset', `${d.sunrise || '—'} / ${d.sunset || '—'}`],
          ['Moonrise / Moonset', `${d.moonrise || '—'} / ${d.moonset || '—'}`],
          ['Moon Illumination', `${d.moonIllumination ?? '—'}% (${d.actualMoonPhase || '—'})`],
          ['Next Pournami / Amavasya', `${d.nextPournami || '—'} / ${d.nextAmavasya || '—'}`]
        ];
        const list = el('div', { class: 'admin-list-row' });
        rows.forEach(([k, v]) => {
          list.append(el('p', { class: 'feature-note' }, `${k}: ${v}`));
        });
        box.append(list);
      }
      const act = el('div', { class: 'actions' });
      const locBtn = el('button', { class: 'btn', type: 'button' }, 'Change Location');
      locBtn.onclick = () => openProfileModal({ isFirstTime: false });
      const closeBtn = el('button', { class: 'btn primary', type: 'button' }, 'Close');
      closeBtn.onclick = closeAppModal;
      act.append(locBtn, closeBtn);
      box.append(act);
      modal(box);
    }

    // ---------- Birthday Wishes Secure Desktop QR Pairing ----------
    function stopPairingPoll() {
      if (activePairingPoll) {
        clearInterval(activePairingPoll);
        activePairingPoll = null;
      }
    }

    function openBirthdayDesktopModal() {
      stopPairingPoll();
      const box = el('div', { id: 'birthdayDesktopModal' });
      box.append(
        el('div', { class: 'card-kicker' }, 'Two-Device NTAG216 + Secret Code Flow'),
        el('h2', {}, '🎂 Birthday Wishes — Desktop QR Pairing'),
        el('p', {}, '1. Scan this temporary QR code using your NTAG216-authenticated phone. 2. Enter your separate Birthday Secret Code after pairing succeeds.')
      );
      const stageHost = el('div', { id: 'birthdayPairingStageHost' });
      stageHost.append(el('p', { class: 'reference' }, 'Generating secure temporary QR code...'));
      const act = el('div', { class: 'actions' });
      const phoneScanBtn = el('button', { class: 'btn ghost', type: 'button', id: 'openPhoneScannerFromBdayBtn' }, 'On NFC Phone? Scan / Approve QR');
      phoneScanBtn.onclick = () => { stopPairingPoll(); openPhoneQrScannerModal(); };
      const closeBtn = el('button', { class: 'btn', type: 'button' }, 'Close');
      closeBtn.onclick = () => { stopPairingPoll(); closeAppModal(); };
      act.append(phoneScanBtn, closeBtn);
      box.append(stageHost, act);
      modal(box);

      (async () => {
        try {
          const res = await fetch('/api/birthday/pairing/create', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
          });
          if (!res.ok) {
            stageHost.innerHTML = '';
            stageHost.append(el('p', { class: 'admin-error' }, 'Unable to initialize QR pairing. Please try again.'));
            return;
          }
          const created = await res.json();
          const pairUrl = `${location.origin}/#pair=${encodeURIComponent(created.pairingId)}.${encodeURIComponent(created.qrToken)}`;
          renderQrPendingStep(stageHost, created, pairUrl);
        } catch {
          stageHost.innerHTML = '';
          stageHost.append(el('p', { class: 'admin-error' }, 'Network unavailable for QR pairing.'));
        }
      })();
    }

    function renderQrPendingStep(host, created, pairUrl) {
      host.innerHTML = '';
      const qrBox = el('div', { id: 'birthdayQrBox', style: 'display:grid;place-items:center;margin:12px 0' });
      if (root.__gitaQr && typeof root.__gitaQr.renderQrSvgString === 'function') {
        qrBox.innerHTML = root.__gitaQr.renderQrSvgString(pairUrl, 210);
      } else {
        qrBox.textContent = pairUrl;
      }
      const statusText = el('p', { class: 'feature-note', id: 'birthdayPairingStatusText' }, 'Waiting for authenticated NTAG216 phone scan (expires in 3 minutes)...');
      const copyCodeRow = el('div', { class: 'admin-code-reveal', style: 'font-size:.75rem' }, `${created.pairingId}.${created.qrToken}`);
      const regenBtn = el('button', { class: 'btn ghost', type: 'button' }, 'Generate Fresh QR');
      regenBtn.onclick = () => openBirthdayDesktopModal();
      host.append(qrBox, statusText, el('p', { class: 'feature-note' }, 'Pairing token (for manual phone paste if camera is unavailable):'), copyCodeRow, regenBtn);

      activePairingPoll = setInterval(async () => {
        try {
          const sr = await fetch(`/api/birthday/pairing/status?pairingId=${encodeURIComponent(created.pairingId)}`, {
            credentials: 'same-origin',
            cache: 'no-store'
          });
          if (!sr.ok) return;
          const st = await sr.json();
          if (st.status === 'paired') {
            stopPairingPoll();
            renderSecretCodeStep(host, created.pairingId);
          } else if (st.status === 'expired' || st.status === 'revoked') {
            stopPairingPoll();
            statusText.textContent = `Pairing ${st.status}. Please generate a fresh QR code.`;
          }
        } catch {}
      }, 2000);
    }

    function renderSecretCodeStep(host, pairingId) {
      host.innerHTML = '';
      host.append(
        el('div', { class: 'pill' }, 'Phone NFC Paired ✓'),
        el('p', {}, 'Now enter your separate Birthday Secret Code to reveal the Birthday Message.')
      );
      const codeInput = el('input', {
        class: 'field',
        id: 'birthdaySecretCodeInput',
        type: 'password',
        autocomplete: 'off',
        placeholder: 'Enter Birthday Secret Code'
      });
      const errEl = el('div', { class: 'admin-error', id: 'birthdaySecretCodeError' });
      const unlockBtn = el('button', { class: 'btn primary', type: 'button', id: 'birthdaySecretUnlockBtn', style: 'margin-top:10px' }, 'Verify Secret Code & Reveal');
      unlockBtn.onclick = async () => {
        const val = codeInput.value;
        if (!val) { errEl.textContent = 'Enter the Birthday Secret Code.'; return; }
        errEl.textContent = '';
        unlockBtn.disabled = true;
        try {
          const r = await fetch('/api/birthday/unlock', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pairingId, secretCode: val })
          });
          codeInput.value = '';
          const payload = await r.json().catch(() => ({}));
          if (!r.ok) {
            errEl.textContent = payload.error || 'Incorrect Secret Code.';
            if (payload.revoked) unlockBtn.disabled = true;
            return;
          }
          host.innerHTML = '';
          host.append(
            el('div', { class: 'pill' }, 'Verified Birthday Message'),
            el('h3', {}, payload.title || 'Birthday Wishes'),
            payload.recipientInfo ? el('div', { class: 'reference' }, payload.recipientInfo) : el('span', {}),
            el('p', { style: 'white-space:pre-wrap;margin-top:12px' }, payload.message || '')
          );
        } catch {
          errEl.textContent = 'Network unavailable.';
        } finally {
          unlockBtn.disabled = false;
        }
      };
      host.append(el('label', { class: 'field-label', for: 'birthdaySecretCodeInput' }, 'Birthday Secret Code'), codeInput, errEl, unlockBtn);
    }

    function openPhoneQrScannerModal(prefilledToken = '') {
      const box = el('div', { id: 'phoneQrScannerModal' });
      box.append(
        el('h2', {}, '📱 Approve Desktop Birthday QR'),
        el('p', {}, 'Use your NTAG216-authenticated phone to scan the desktop QR code (or paste the pairing token).')
      );
      const tokenIn = el('input', {
        class: 'field',
        id: 'phoneQrTokenInput',
        placeholder: 'Paste pairingId.qrToken or scanned URL',
        value: prefilledToken
      });
      const errEl = el('div', { class: 'admin-error', id: 'phoneQrApproveError' });
      const approveBtn = el('button', { class: 'btn primary', type: 'button', id: 'phoneQrApproveBtn', style: 'margin-top:10px' }, 'Approve Desktop Pairing');

      const parseTokenString = (raw) => {
        let s = String(raw || '').trim();
        try {
          if (s.includes('pair=')) {
            const u = new URL(s, location.origin);
            s = u.searchParams.get('pair')
              || new URLSearchParams(u.hash.replace(/^#/, '')).get('pair')
              || s;
          }
        } catch {}
        const dot = s.indexOf('.');
        if (dot <= 0) return null;
        return { pairingId: s.slice(0, dot), qrToken: s.slice(dot + 1) };
      };

      approveBtn.onclick = async () => {
        const parsed = parseTokenString(tokenIn.value);
        if (!parsed) { errEl.textContent = 'Enter a valid pairing QR token.'; return; }
        errEl.textContent = '';
        approveBtn.disabled = true;
        try {
          const r = await fetch('/api/birthday/pairing/approve', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(parsed)
          });
          const data = await r.json().catch(() => ({}));
          if (!r.ok) {
            errEl.textContent = data.error || 'Pairing approval failed. Tap your NTAG216 card on this phone first.';
            return;
          }
          box.innerHTML = '';
          box.append(
            el('h2', {}, 'Desktop Paired ✓'),
            el('p', {}, 'Desktop screen is now authorized to enter the Birthday Secret Code.'),
            el('button', { class: 'btn primary', type: 'button', onclick: closeAppModal }, 'Done')
          );
          const doneBtn = box.querySelector ? null : box.children[box.children.length - 1];
          if (doneBtn) doneBtn.onclick = closeAppModal;
        } catch {
          errEl.textContent = 'Network unavailable.';
        } finally {
          approveBtn.disabled = false;
        }
      };

      const closeBtn = el('button', { class: 'btn ghost', type: 'button', style: 'margin-top:10px' }, 'Close');
      closeBtn.onclick = closeAppModal;
      box.append(el('label', { class: 'field-label', for: 'phoneQrTokenInput' }, 'QR Token / Scanned URL'), tokenIn, errEl, approveBtn, closeBtn);
      modal(box);
    }

    function boot() {
      applyLanguageChrome();
      const params = new URLSearchParams(location.search || '');
      // The pairing token travels in the URL fragment (never sent to the server).
      // Query-string pair tokens are still accepted for older QR codes.
      const hashParams = new URLSearchParams((location.hash || '').replace(/^#/, ''));
      const pairParam = params.get('pair') || hashParams.get('pair') || '';
      if (pairParam) {
        params.delete('pair');
        hashParams.delete('pair');
        const qs = params.toString();
        const hash = hashParams.toString();
        history.replaceState({}, '', location.pathname + (qs ? '?' + qs : '') + (hash ? '#' + hash : ''));
      }

      if ($('chandraDarshanBtn')) $('chandraDarshanBtn').onclick = openChandraDarshanModal;
      if ($('birthdayWishesBtn')) $('birthdayWishesBtn').onclick = openBirthdayDesktopModal;
      if ($('birthdayPhoneScanBtn')) $('birthdayPhoneScanBtn').onclick = () => openPhoneQrScannerModal('');
      if ($('audioToggleBtn')) {
        $('audioToggleBtn').onclick = async () => {
          const audio = root.__gitaAudio;
          if (!audio) return;
          if (!audio.getState().playing) await audio.startFromUserGesture();
          else audio.toggleMute();
        };
      }
      if ($('audioSettingsBtn')) $('audioSettingsBtn').onclick = openAudioSettingsModal;
      if ($('profileBtn')) $('profileBtn').onclick = () => openProfileModal({ isFirstTime: false });

      if (root.__gitaAudio) {
        root.__gitaAudio.subscribe(renderAudioHud);
        renderAudioHud();
      }

      syncSanctuaryManifest();
      refreshPanchangam();

      if (pairParam) {
        openPhoneQrScannerModal(pairParam);
      }
    }

    return {
      boot,
      syncSanctuaryManifest,
      refreshPanchangam,
      hydrateArtworkSlots,
      resolveArtworkForSlot,
      openProfileModal,
      openChandraDarshanModal,
      openBirthdayDesktopModal,
      openPhoneQrScannerModal
    };
  }

  root.__gitaCreateSanctuaryFeatures = initSanctuaryFeatures;
})(typeof window !== 'undefined' ? window : globalThis);
