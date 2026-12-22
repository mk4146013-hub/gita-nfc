// Extended Admin Modules inside the single existing GITA NFC Control Sanctuary dashboard:
// - Birthday Secret Code & QR Pairings (in 'notes' tab)
// - Artwork Studio & Asset Library ('artwork' tab)
// - Monthly Theme Manager ('themes' tab)
// - Panchangam Provider Configuration ('panchangam' tab)
// - Audio Asset Configuration ('audio' tab)
(function (root) {
  'use strict';

  function createAdminExtensions(deps) {
    const { el, adminFetch, adminState, handleAdminAuthLoss, fmtUnixTs, toast, closeAppModal } = deps;

    async function adminUploadMultipart(path, formData) {
      const headers = {};
      if (adminState.csrfToken) headers['X-Admin-CSRF'] = adminState.csrfToken;
      return fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers,
        body: formData
      });
    }

    // Remembers the Artwork Studio selection between re-renders so uploading,
    // saving metadata, or removing a draft never jumps the Admin to another slot.
    const studioSelection = { cat: 'all', slotId: null, variant: 'desktop', themeId: 'master' };

    async function appendBirthdayAdminSection(bodyHost, renderTab) {
      const res = await adminFetch('/api/admin/birthday-secret');
      if (await handleAdminAuthLoss(res)) return;
      const bday = await res.json().catch(() => ({ configured: false, pairings: [] }));

      const card = el('div', { class: 'admin-list-row', id: 'adminBirthdaySecretCard' });
      card.append(
        el('h4', {}, 'Birthday Wishes — Separate Secret Code & Desktop QR Pairings'),
        el('p', { class: 'feature-note' }, bday.configured
          ? `Active (PBKDF2-SHA256, updated ${fmtUnixTs(bday.updatedAt)}). Separate from Personal Note Secure Keyword and Admin Password.`
          : 'Not configured. Set a Birthday Secret Code so paired desktop sessions can verify and reveal Birthday Wishes.')
      );

      const newCode = el('input', { class: 'field', type: 'password', id: 'adminBirthdaySecretInput', placeholder: 'New Birthday Secret Code (min 6 characters)' });
      const confCode = el('input', { class: 'field', type: 'password', id: 'adminBirthdaySecretConfirm', placeholder: 'Confirm Birthday Secret Code', style: 'margin-top:8px' });
      const btns = el('div', { class: 'actions', style: 'margin-top:10px' });
      const saveBtn = el('button', { class: 'btn primary', type: 'button', id: 'adminSaveBirthdaySecretBtn' }, bday.configured ? 'Rotate Birthday Secret Code' : 'Enable Birthday Secret Code');
      saveBtn.onclick = async () => {
        if (!newCode.value || newCode.value.length < 6) { toast('Secret Code must be at least 6 characters'); return; }
        if (newCode.value !== confCode.value) { toast('Birthday Secret Codes do not match'); return; }
        const r = await adminFetch('/api/admin/birthday-secret', {
          method: 'POST',
          body: JSON.stringify({ secretCode: newCode.value })
        });
        newCode.value = '';
        confCode.value = '';
        if (await handleAdminAuthLoss(r)) return;
        if (r.ok) { toast('Birthday Secret Code saved'); await renderTab(); }
        else toast('Failed to save Birthday Secret Code');
      };
      btns.append(saveBtn);
      if (bday.configured) {
        const disBtn = el('button', { class: 'btn ghost', type: 'button' }, 'Disable Birthday Secret Code');
        disBtn.onclick = async () => {
          const r = await adminFetch('/api/admin/birthday-secret', { method: 'POST', body: JSON.stringify({ action: 'disable' }) });
          if (await handleAdminAuthLoss(r)) return;
          if (r.ok) { toast('Birthday Secret Code disabled'); await renderTab(); }
        };
        btns.append(disBtn);
      }
      card.append(newCode, confCode, btns);

      if (Array.isArray(bday.pairings) && bday.pairings.length) {
        card.append(el('h4', { style: 'margin-top:14px' }, `Recent Desktop QR Pairings (${bday.pairings.length})`));
        bday.pairings.slice(0, 8).forEach((p) => {
          const row = el('div', { class: 'admin-list-row' });
          row.append(el('p', { class: 'feature-note' }, `${p.pairing_id.slice(0, 8)}… · Status: ${p.status} · Attempts: ${p.attempt_count} · Expires: ${fmtUnixTs(p.expires_at)}`));
          if (p.status === 'pending' || p.status === 'paired') {
            const revBtn = el('button', { class: 'btn ghost', type: 'button' }, 'Revoke Pairing');
            revBtn.onclick = async () => {
              const r = await adminFetch('/api/admin/birthday-secret', {
                method: 'POST',
                body: JSON.stringify({ action: 'revoke_pairing', pairingId: p.pairing_id })
              });
              if (await handleAdminAuthLoss(r)) return;
              if (r.ok) { toast('Pairing revoked'); await renderTab(); }
            };
            row.append(revBtn);
          }
          card.append(row);
        });
      }
      bodyHost.append(card);
    }

    async function renderArtworkStudioTab(bodyHost, renderTab) {
      const res = await adminFetch('/api/admin/artwork');
      if (await handleAdminAuthLoss(res)) return;
      const data = await res.json();
      const themesRes = await adminFetch('/api/admin/themes').catch(() => null);
      const themesData = themesRes && themesRes.ok
        ? await themesRes.json().catch(() => ({ themes: [] }))
        : { themes: [] };
      bodyHost.innerHTML = '';

      bodyHost.append(
        el('div', { class: 'pill' }, `${data.totalSlots} Verified Artwork Slots · Asset Cache v${data.assetVersion}`),
        el('p', { class: 'feature-note' }, `Breakdown: ${data.breakdown.dashboardHero} Hero + ${data.breakdown.featureCards} Feature Cards + ${data.breakdown.chapters} Chapters. Storage Adapter: ${data.storageAdapter?.activeAdapter} · ${data.storageAdapter?.durable ? 'Durable' : 'Temporary / non-durable'} (${data.storageAdapter?.note || 'zero binaries in D1'}).`)
      );

      // Draft Preview Actions (never changes live published site)
      const previewBar = el('div', { class: 'admin-list-row' });
      previewBar.append(el('h4', {}, 'Non-Destructive Draft Preview Controls'));
      const pBtns = el('div', { class: 'actions', style: 'margin-top:6px' });
      const draftAssetsMap = {};
      for (const a of data.assets || []) {
        if (a.theme_id === 'master' && !draftAssetsMap[`${a.slot_id}:${a.variant}`]) {
          draftAssetsMap[`${a.slot_id}:${a.variant}`] = { ...a, url: a.adminPreviewUrl };
        }
      }

      // Slot selector + filter
      const filterRow = el('div', { class: 'admin-list-row' });
      const catSel = el('select', { class: 'field', id: 'studioCatFilter' });
      [
        ['all', `All Verified Slots (${data.totalSlots})`],
        ['dashboard_hero', `Dashboard Hero (${data.breakdown.dashboardHero})`],
        ['feature_card', `Feature Cards (${data.breakdown.featureCards})`],
        ['chapter', `18 Chapters (${data.breakdown.chapters})`]
      ].forEach(([v, l]) => catSel.append(el('option', { value: v }, l)));

      const slotSel = el('select', { class: 'field', id: 'studioSlotSelect', style: 'margin-top:8px' });
      const varSel = el('select', { class: 'field', id: 'studioVariantSelect', style: 'margin-top:8px' });
      varSel.append(el('option', { value: 'desktop' }, 'Desktop Variant'), el('option', { value: 'mobile' }, 'Mobile Variant'));
      const themeSel = el('select', { class: 'field', id: 'studioThemeSelect', style: 'margin-top:8px' });
      themeSel.append(el('option', { value: 'master' }, 'Master / Website Default'));
      (themesData.themes || []).forEach((t) => {
        themeSel.append(el('option', { value: t.theme_id }, `Month ${t.month_number}: ${t.name}`));
      });
      // Restore the previous selection (falls back to defaults if it no longer exists).
      if ([...catSel.options].some((o) => o.value === studioSelection.cat)) {
        catSel.value = studioSelection.cat;
      }
      if ([...varSel.options].some((o) => o.value === studioSelection.variant)) {
        varSel.value = studioSelection.variant;
      }
      if ([...themeSel.options].some((o) => o.value === studioSelection.themeId)) {
        themeSel.value = studioSelection.themeId;
      }

      const detailHost = el('div', { id: 'studioSlotDetailHost' });

      function populateSlots() {
        const cat = catSel.value;
        studioSelection.cat = cat;
        slotSel.innerHTML = '';
        const visible = data.slots.filter((s) => cat === 'all' || s.category === cat);
        visible.forEach((s) => slotSel.append(el('option', { value: s.assetId }, `${s.assetId} — ${s.label}`)));
        if (studioSelection.slotId && visible.some((s) => s.assetId === studioSelection.slotId)) {
          slotSel.value = studioSelection.slotId;
        }
        renderSlotEditor();
      }

      function renderSlotEditor() {
        detailHost.innerHTML = '';
        const slotId = slotSel.value;
        const variant = varSel.value;
        const themeId = themeSel.value;
        studioSelection.slotId = slotId;
        studioSelection.variant = variant;
        studioSelection.themeId = themeId;
        const bp = data.slots.find((s) => s.assetId === slotId);
        if (!bp) return;

        const matching = (data.assets || []).filter((a) =>
          a.slot_id === slotId &&
          a.theme_id === themeId &&
          a.variant === variant &&
          // Removed drafts keep a history row but have no binary: hide them so
          // they can never be republished as an empty (broken) asset.
          (a.storage_key || a.status === 'published')
        );
        const latest = matching[0] || null;
        const published = matching.find((a) => a.status === 'published') || null;

        // Upload & Drag-and-drop zone
        const uploadCard = el('div', { class: 'admin-list-row' });
        uploadCard.append(
          el('h4', {}, `${bp.label} (${variant})`),
          el('p', { class: 'feature-note' }, published
            ? `Published v${published.version} · ${published.width}×${published.height} · ${Math.round((published.file_size || 0) / 1024)} KB (${published.mime_type})`
            : 'Currently using neutral placeholder blueprint (no published image yet).')
        );
        if (themeId !== 'master' && !slotId.startsWith('scene.')) {
        }

        const dropZone = el('div', {
          style: 'border:1.5px dashed rgba(223,184,99,0.5);border-radius:12px;padding:14px;text-align:center;margin:8px 0;background:rgba(9,17,36,0.5)'
        }, 'Drag & drop PNG / WebP / JPG here, or select a file below (SVG disabled).');
        const fileIn = el('input', { class: 'field', type: 'file', accept: 'image/png,image/webp,image/jpeg', id: 'studioFileInput' });
        const altIn = el('input', { class: 'field', id: 'studioAltInput', placeholder: 'Alt text for accessibility', value: latest?.alt_text || bp.label, style: 'margin-top:8px' });
        const fxIn = el('input', { class: 'field', id: 'studioFocalX', type: 'number', min: '0', max: '100', value: String(latest?.focal_x ?? 50), placeholder: 'Focal X % (0-100)', style: 'margin-top:8px' });
        const fyIn = el('input', { class: 'field', id: 'studioFocalY', type: 'number', min: '0', max: '100', value: String(latest?.focal_y ?? 50), placeholder: 'Focal Y % (0-100)', style: 'margin-top:8px' });
        let crop = {};
        try { crop = JSON.parse(latest?.crop_json || '{}') || {}; } catch { crop = {}; }
        const cropX = el('input', { class: 'field', id: 'studioCropX', type: 'number', min: '0', max: '100', step: '0.1', value: String(crop.x ?? 0), placeholder: 'Crop X %', style: 'margin-top:8px' });
        const cropY = el('input', { class: 'field', id: 'studioCropY', type: 'number', min: '0', max: '100', step: '0.1', value: String(crop.y ?? 0), placeholder: 'Crop Y %', style: 'margin-top:8px' });
        const cropW = el('input', { class: 'field', id: 'studioCropW', type: 'number', min: '1', max: '100', step: '0.1', value: String(crop.w ?? 100), placeholder: 'Crop Width %', style: 'margin-top:8px' });
        const cropH = el('input', { class: 'field', id: 'studioCropH', type: 'number', min: '1', max: '100', step: '0.1', value: String(crop.h ?? 100), placeholder: 'Crop Height %', style: 'margin-top:8px' });

        const doUpload = async (fileObj) => {
          if (!fileObj) { toast('Choose a PNG, WebP, or JPG file'); return; }
          const fd = new FormData();
          fd.append('slotId', slotId);
          fd.append('themeId', themeId);
          fd.append('variant', variant);
          fd.append('altText', altIn.value);
          fd.append('focalX', fxIn.value);
          fd.append('focalY', fyIn.value);
          fd.append('file', fileObj);
          const ur = await adminUploadMultipart('/api/admin/artwork/upload', fd);
          if (await handleAdminAuthLoss(ur)) return;
          const upData = await ur.json().catch(() => ({}));
          if (!ur.ok) { toast(upData.error || 'Upload rejected'); return; }
          toast(`Draft v${upData.version} uploaded (${upData.width}×${upData.height})`);
          await renderTab();
        };

        dropZone.ondragover = (ev) => { ev.preventDefault(); };
        dropZone.ondrop = (ev) => {
          ev.preventDefault();
          const f = ev.dataTransfer?.files?.[0];
          if (f) doUpload(f);
        };

        const upBtn = el('button', { class: 'btn primary', type: 'button', id: 'studioUploadDraftBtn', style: 'margin-top:10px' }, 'Upload Draft Asset');
        upBtn.onclick = () => doUpload(fileIn.files?.[0]);

        const phBtn = el('button', { class: 'btn ghost', type: 'button', style: 'margin-top:10px;margin-left:8px' }, 'Restore Placeholder');
        phBtn.onclick = async () => {
          const r = await adminFetch('/api/admin/artwork/placeholder', {
            method: 'POST',
            body: JSON.stringify({ slotId, themeId, variant })
          });
          if (await handleAdminAuthLoss(r)) return;
          if (r.ok) { toast('Placeholder restored'); await renderTab(); }
        };

        const saveMetaBtn = el('button', { class: 'btn', type: 'button', id: 'studioSaveMetaBtn', style: 'margin-top:10px;margin-left:8px' }, 'Save Alt / Focal / Crop');
        saveMetaBtn.onclick = async () => {
          if (!latest) { toast('Upload a draft asset first'); return; }
          const mr = await adminFetch('/api/admin/artwork/metadata', {
            method: 'POST',
            body: JSON.stringify({
              id: latest.id,
              altText: altIn.value,
              focalX: Number(fxIn.value),
              focalY: Number(fyIn.value),
              crop: {
                x: Number(cropX.value),
                y: Number(cropY.value),
                w: Number(cropW.value),
                h: Number(cropH.value)
              }
            })
          });
          if (await handleAdminAuthLoss(mr)) return;
          if (mr.ok) { toast(`Metadata saved for v${latest.version}`); await renderTab(); }
          else toast('Metadata update rejected');
        };

        uploadCard.append(dropZone, fileIn, altIn, fxIn, fyIn, cropX, cropY, cropW, cropH, upBtn, phBtn, saveMetaBtn);

        // Version History & Publish / Rollback
        if (matching.length) {
          uploadCard.append(el('h4', { style: 'margin-top:14px' }, `Version History (${matching.length})`));
          matching.forEach((v) => {
            const vRow = el('div', { class: 'admin-list-row' });
            vRow.append(el('p', { class: 'feature-note' }, `v${v.version} · ${v.status.toUpperCase()} · ${v.width}×${v.height} · ${Math.round((v.file_size || 0) / 1024)} KB · Focal(${v.focal_x}%, ${v.focal_y}%)`));
            if (v.status !== 'published') {
              const pubBtn = el('button', { class: 'btn primary', type: 'button' }, v.status === 'archived' ? 'Rollback & Publish' : 'Publish Draft');
              pubBtn.onclick = async () => {
                const pr = await adminFetch('/api/admin/artwork/publish', { method: 'POST', body: JSON.stringify({ id: v.id }) });
                if (await handleAdminAuthLoss(pr)) return;
                if (pr.ok) {
                  toast(`Published ${slotId} v${v.version}`);
                  if (root.__gitaSanctuary) await root.__gitaSanctuary.syncSanctuaryManifest();
                  await renderTab();
                }
              };
              const rmBtn = el('button', { class: 'btn ghost', type: 'button', id: `studioRemoveDraftBtn_${v.id}` }, 'Remove Draft');
              rmBtn.onclick = async () => {
                const dr = await adminFetch('/api/admin/artwork/delete', { method: 'POST', body: JSON.stringify({ id: v.id }) });
                if (await handleAdminAuthLoss(dr)) return;
                const drData = await dr.json().catch(() => ({}));
                if (dr.ok) { toast(`Removed draft v${v.version}`); await renderTab(); }
                else toast(drData.error || 'Remove rejected');
              };
              vRow.append(pubBtn, rmBtn);
            }
            if (v.adminPreviewUrl) {
              vRow.append(el('a', {
                class: 'btn ghost',
                href: v.adminPreviewUrl,
                target: '_blank',
                rel: 'noopener',
                style: 'margin-left:8px'
              }, 'Open Preview'));
            }
            uploadCard.append(vRow);
          });
        }
        detailHost.append(uploadCard);
      }

      catSel.onchange = populateSlots;
      slotSel.onchange = renderSlotEditor;
      varSel.onchange = renderSlotEditor;
      themeSel.onchange = renderSlotEditor;
      filterRow.append(el('label', { class: 'field-label' }, 'Filter by Category'), catSel, el('label', { class: 'field-label' }, 'Select Artwork Slot'), slotSel, varSel, themeSel);
      bodyHost.append(filterRow, detailHost);
      populateSlots();
    }
    async function renderMonthlyThemesTab(bodyHost, renderTab) {
      const res = await adminFetch('/api/admin/themes');
      if (await handleAdminAuthLoss(res)) return;
      const { themes, versions, activePublishedThemeId, currentLiveThemeId } = await res.json();
      const artRes = await adminFetch('/api/admin/artwork').catch(() => null);
      const artData = artRes && artRes.ok
        ? await artRes.json().catch(() => ({ assets: [] }))
        : { assets: [] };
      bodyHost.innerHTML = '';

      const toLocalInput = (ts) => {
        if (!ts) return '';
        const d = new Date(Number(ts) * 1000);
        return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      };
      const toEpoch = (value) => (value ? Math.floor(new Date(value).getTime() / 1000) : null);
      const previewMapFor = (themeId) => {
        const map = {};
        for (const a of artData.assets || []) {
          if (a.theme_id !== themeId || !['published', 'draft'].includes(a.status) || !a.adminPreviewUrl) continue;
          const key = `${a.slot_id}:${a.variant}`;
          if (!map[key]) map[key] = { ...a, url: a.adminPreviewUrl };
        }
        return map;
      };

      themes.forEach((th) => {
        let palette = {};
        try { palette = JSON.parse(th.palette_json || '{}') || {}; } catch { palette = {}; }
        const card = el('div', { class: 'admin-list-row' });
        card.append(
          el('h4', {}, `Month ${th.month_number}: ${th.name} (${th.status.toUpperCase()} · v${th.active_version})`),
          el('p', { class: 'feature-note' }, th.subtitle || ''),
          el('p', { class: 'feature-note' }, (() => {
            const now = Math.floor(Date.now() / 1000);
            const start = Number(th.scheduled_start || 0);
            const end = Number(th.scheduled_end || 0);
            if (th.status === 'draft') return 'Schedule: Draft';
            if (th.status === 'scheduled' && start > now) return `Schedule: Upcoming · starts ${new Date(start * 1000).toLocaleString()}`;
            if (th.status === 'scheduled' && start <= now && (!end || end > now)) return `Schedule: Active · ends ${end ? new Date(end * 1000).toLocaleString() : 'no end set'}`;
            if (th.status === 'scheduled' && end && end <= now) return 'Schedule: Expired · Master is active unless another schedule takes over';
            return th.status === 'published' ? 'Schedule: Manually published' : `Schedule: ${th.status}`;
          })())
        );
        const nameIn = el('input', { class: 'field', value: th.name || '' });
        const subIn = el('input', { class: 'field', value: th.subtitle || '', style: 'margin-top:6px' });
        const accentIn = el('input', { class: 'field', id: `themeAccent_${th.theme_id}`, value: typeof palette.accent === 'string' ? palette.accent : '', placeholder: 'Accent colour (e.g. #dfb863)', style: 'margin-top:6px' });
        const nebulaIn = el('input', { class: 'field', id: `themeNebula_${th.theme_id}`, value: typeof palette.nebula === 'string' ? palette.nebula : '', placeholder: 'Nebula colour (e.g. #183263)', style: 'margin-top:6px' });
        const startIn = el('input', { class: 'field', type: 'datetime-local', value: toLocalInput(th.scheduled_start), style: 'margin-top:6px' });
        const endIn = el('input', { class: 'field', type: 'datetime-local', value: toLocalInput(th.scheduled_end), style: 'margin-top:6px' });
        const btns = el('div', { class: 'actions', style: 'margin-top:8px' });
        const saveBtn = el('button', { class: 'btn', type: 'button', id: `themeSaveBtn_${th.theme_id}` }, 'Save Draft / Schedule');
        saveBtn.onclick = async () => {
          const scheduledStart = toEpoch(startIn.value);
          const scheduledEnd = toEpoch(endIn.value);
          if ((startIn.value && !Number.isFinite(scheduledStart)) || (endIn.value && !Number.isFinite(scheduledEnd))) {
            toast('Invalid schedule date/time');
            return;
          }
          const r = await adminFetch('/api/admin/themes/save', {
            method: 'POST',
            body: JSON.stringify({
              themeId: th.theme_id,
              monthNumber: th.month_number,
              name: nameIn.value,
              subtitle: subIn.value,
              palette: { accent: accentIn.value.trim(), nebula: nebulaIn.value.trim() },
              scheduledStart,
              scheduledEnd
            })
          });
          if (await handleAdminAuthLoss(r)) return;
          const saved = await r.json().catch(() => ({}));
          if (r.ok) { toast(`Theme ${saved.status === 'scheduled' ? 'scheduled' : 'draft saved'}`); await renderTab(); }
          else toast(saved.error || 'Theme save rejected');
        };
        const pubBtn = el('button', { class: 'btn primary', type: 'button', id: `themePublishBtn_${th.theme_id}` }, th.status === 'published' ? 'Republish' : 'Publish Theme');
        pubBtn.onclick = async () => {
          const r = await adminFetch('/api/admin/themes/publish', {
            method: 'POST',
            body: JSON.stringify({ themeId: th.theme_id })
          });
          if (await handleAdminAuthLoss(r)) return;
          if (r.ok) {
            toast(`Published ${th.name}`);
            if (root.__gitaSanctuary) await root.__gitaSanctuary.syncSanctuaryManifest();
            await renderTab();
          }
        };
        btns.append(saveBtn, pubBtn);

        // Duplicate into another month as a draft (never auto-publishes).
        const dupMonth = el('select', { class: 'field', id: 'themeDuplicateMonth' });
        for (let m = 1; m <= 12; m += 1) {
          if (m === Number(th.month_number)) continue;
          dupMonth.append(el('option', { value: String(m) }, `Copy into Month ${m}`));
        }
        const dupBtn = el('button', { class: 'btn ghost', type: 'button', id: `themeDuplicateBtn_${th.theme_id}` }, 'Duplicate as Draft');
        dupBtn.onclick = async () => {
          const r = await adminFetch('/api/admin/themes/duplicate', {
            method: 'POST',
            body: JSON.stringify({ sourceThemeId: th.theme_id, targetMonthNumber: Number(dupMonth.value) })
          });
          if (await handleAdminAuthLoss(r)) return;
          const dupData = await r.json().catch(() => ({}));
          if (r.ok) { toast(`Duplicated into ${dupData.themeId} (draft v${dupData.version})`); await renderTab(); }
          else toast(dupData.error || 'Duplicate rejected');
        };
        card.append(nameIn, subIn, accentIn, nebulaIn, startIn, endIn, btns, dupMonth, dupBtn);

        const themeVers = (versions || []).filter((v) => v.theme_id === th.theme_id);
        if (themeVers.length) {
          card.append(el('h4', { style: 'margin-top:12px' }, `Version History (${themeVers.length})`));
          themeVers.forEach((v) => {
            const vRow = el('div', { class: 'admin-list-row' });
            const when = v.created_at ? new Date(Number(v.created_at) * 1000).toLocaleString() : '';
            vRow.append(el('p', { class: 'feature-note' }, `v${v.version} · ${v.status.toUpperCase()} · ${when}`));
            if (Number(v.version) !== Number(th.active_version)) {
              const rollbackLabel = `Restore v${v.version} as Draft`;
              const rbBtn = el('button', { class: 'btn ghost', type: 'button' }, rollbackLabel);
              rbBtn.onclick = async () => {
                const r = await adminFetch('/api/admin/themes/rollback', {
                  method: 'POST',
                  body: JSON.stringify({ themeId: th.theme_id, version: v.version })
                });
                if (await handleAdminAuthLoss(r)) return;
                if (r.ok) { toast(`Rolled back to v${v.version}`); await renderTab(); }
              };
              vRow.append(rbBtn);
            }
            card.append(vRow);
          });
        }

        bodyHost.append(card);
      });
    }

    async function renderPanchangamAdminTab(bodyHost, renderTab) {
      const res = await adminFetch('/api/admin/panchangam');
      if (await handleAdminAuthLoss(res)) return;
      const { config, cachedEntriesCount, sampleVerificationChecks } = await res.json();
      bodyHost.innerHTML = '';

      const card = el('div', { class: 'admin-list-row' });
      card.append(el('h4', {}, 'Panchangam Provider Configuration (Zero-Investment / Replaceable)'));
      const provSel = el('select', { class: 'field' });
      [
        ['local_drik_skeleton', 'Local Drik Skeleton Provider (MIT / Zero-dependency)'],
        ['custom_mit_endpoint', 'Custom Open-Source MIT Endpoint Adapter'],
        ['offline_cache_only', 'Offline Cache Only (Fallback Test)']
      ].forEach(([v, l]) => {
        const o = el('option', { value: v }, l);
        if (config.provider === v) o.selected = true;
        provSel.append(o);
      });
      const epIn = el('input', { class: 'field', placeholder: 'Optional MIT API Endpoint URL (https://...)', value: config.customEndpointUrl || '', style: 'margin-top:8px' });
      const hostsIn = el('input', { class: 'field', placeholder: 'Allowed endpoint hosts (comma separated)', value: (config.customEndpointAllowedHosts || []).join(','), style: 'margin-top:8px' });
      const saveBtn = el('button', { class: 'btn primary', type: 'button', style: 'margin-top:10px' }, 'Save Provider Config');
      saveBtn.onclick = async () => {
        const r = await adminFetch('/api/admin/panchangam', {
          method: 'POST',
          body: JSON.stringify({ provider: provSel.value, customEndpointUrl: epIn.value, customEndpointAllowedHosts: hostsIn.value })
        });
        if (await handleAdminAuthLoss(r)) return;
        if (r.ok) { toast('Panchangam configuration saved'); await renderTab(); }
      };
      const clrBtn = el('button', { class: 'btn ghost', type: 'button', style: 'margin-top:10px;margin-left:8px' }, `Clear Cache (${cachedEntriesCount})`);
      clrBtn.onclick = async () => {
        const r = await adminFetch('/api/admin/panchangam', { method: 'POST', body: JSON.stringify({ action: 'clear_cache' }) });
        if (await handleAdminAuthLoss(r)) return;
        if (r.ok) { toast('Panchangam cache cleared'); await renderTab(); }
      };
      card.append(provSel, epIn, hostsIn, saveBtn, clrBtn);
      bodyHost.append(card);

      bodyHost.append(el('h3', {}, 'Sample Verification Check — Tirupati, Nellore & Hyderabad'));
      (sampleVerificationChecks || []).forEach((s) => {
        const r = el('div', { class: 'admin-list-row' });
        r.append(
          el('h4', {}, `${s.location?.name} (${s.date})`),
          el('p', { class: 'feature-note' }, s.unavailable
            ? `Unavailable: ${s.error}`
            : `Tithi: ${s.tithi?.name} (${s.tithi?.paksha}) · Nakshatram: ${s.nakshatram?.name} · Sunrise/Sunset: ${s.sunrise}/${s.sunset} · Verified: ${s.verified}`)
        );
        bodyHost.append(r);
      });
    }

    async function renderAudioAdminTab(bodyHost, renderTab) {
      const res = await adminFetch('/api/admin/audio');
      if (await handleAdminAuthLoss(res)) return;
      const { config } = await res.json();
      bodyHost.innerHTML = '';

      bodyHost.append(
        el('p', { class: 'feature-note' }, 'Upload owner-provided “Om Namo Vasudevaya” mantra and Temple Ambience tracks (MP3, WAV, OGG, M4A) or restore placeholder mode.')
      );

      ['mantra', 'ambience'].forEach((layer) => {
        const cfg = config?.[layer] || {};
        const card = el('div', { class: 'admin-list-row' });
        card.append(
          el('h4', {}, layer === 'mantra' ? 'Primary Mantra: Om Namo Vasudevaya' : 'Secondary Layer: Temple Ambience'),
          el('p', { class: 'feature-note' }, cfg.isPlaceholder ? 'Status: Placeholder Reference Active' : `Configured: ${cfg.storageKey || cfg.externalUrl} (${cfg.mimeType || 'external'})`)
        );
        const fileIn = el('input', { class: 'field', type: 'file', accept: 'audio/mpeg,audio/wav,audio/ogg,audio/mp4' });
        const upBtn = el('button', { class: 'btn primary', type: 'button', style: 'margin-top:8px' }, `Upload ${layer} Audio`);
        upBtn.onclick = async () => {
          const f = fileIn.files?.[0];
          if (!f) { toast('Choose an MP3, WAV, OGG, or M4A file'); return; }
          const fd = new FormData();
          fd.append('layer', layer);
          fd.append('file', f);
          const ur = await adminUploadMultipart('/api/admin/audio/upload', fd);
          if (await handleAdminAuthLoss(ur)) return;
          if (ur.ok) {
            toast(`${layer} audio uploaded`);
            if (root.__gitaSanctuary) await root.__gitaSanctuary.syncSanctuaryManifest();
            await renderTab();
          } else {
            const err = await ur.json().catch(() => ({}));
            toast(err.error || 'Audio upload rejected');
          }
        };
        const restBtn = el('button', { class: 'btn ghost', type: 'button', style: 'margin-top:8px;margin-left:8px' }, 'Restore Placeholder');
        restBtn.onclick = async () => {
          const r = await adminFetch('/api/admin/audio', {
            method: 'POST',
            body: JSON.stringify({ [layer]: { restorePlaceholder: true } })
          });
          if (await handleAdminAuthLoss(r)) return;
          if (r.ok) { toast('Audio placeholder restored'); await renderTab(); }
        };
        card.append(fileIn, upBtn, restBtn);
        bodyHost.append(card);
      });
    }

    async function renderApiManagerTab(bodyHost, renderTab) {
      const res = await adminFetch('/api/admin/api-manager');
      if (await handleAdminAuthLoss(res)) return;
      const data = await res.json();
      bodyHost.innerHTML = '';

      const adapters = Array.isArray(data.adapters) ? data.adapters : [];
      const categories = Array.isArray(data.categories) ? data.categories : [];
      const adapterById = (id) => adapters.find((a) => a.id === id) || null;
      const categoryLabel = (id) => (categories.find((c) => c.id === id) || { label: id }).label;
      const integration = (data.integrations || []).find((i) => i.integrationKey === 'panchangam') || null;
      const byId = (id) => (typeof document !== 'undefined' && document.getElementById ? document.getElementById(id) : null);

      function routeRole(providerId) {
        if (!integration) return null;
        if (integration.primaryProviderId === providerId) return 'primary';
        if (integration.fallbackProviderId === providerId) return 'fallback';
        return null;
      }

      function parseKeyValueLines(text) {
        const out = {};
        String(text || '').split(/\r?/).forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) return;
          const idx = trimmed.indexOf('=');
          if (idx <= 0) return;
          const key = trimmed.slice(0, idx).trim();
          if (/^[A-Za-z0-9_.-]{1,40}$/.test(key)) out[key] = trimmed.slice(idx + 1).trim();
        });
        return out;
      }

      function keyValueText(obj) {
        return Object.entries(obj || {})
          .map(([k, v]) => `${k}=${v}`)
          .join('');
      }

      function field(labelText, inputEl, hintText) {
        const wrap = el('div', { style: 'margin-top:8px' });
        wrap.append(el('div', { class: 'feature-note', style: 'font-weight:600' }, labelText));
        wrap.append(inputEl);
        if (hintText) wrap.append(el('div', { class: 'feature-note' }, hintText));
        return wrap;
      }

      if (!data.keyConfigured) {
        const warn = el('div', { class: 'admin-list-row', id: 'apiManagerKeyWarning' });
        warn.append(
          el('h4', {}, 'Credential encryption key is not configured'),
          el('p', { class: 'feature-note' }, 'Providers can be listed and edited, but new API keys cannot be stored until the Worker has API_CREDENTIAL_KEY_B64 (32 random bytes, base64). No secret is ever stored in plaintext.')
        );
        bodyHost.append(warn);
      }

      const top = el('div', { class: 'actions' });
      const addBtn = el('button', { class: 'btn primary', type: 'button', id: 'apiAddProviderBtn' }, 'Add Provider');
      top.append(addBtn);
      bodyHost.append(top);

      const editorHost = el('div', { id: 'apiManagerEditor' });
      const listHost = el('div', { id: 'apiManagerProviderList' });
      bodyHost.append(editorHost, listHost);

      function collectDraft(draft) {
        const cfg = draft.config || {};
        const adapterId = byId('apiProviderAdapter')?.value || draft.adapterId;
        return {
          ...draft,
          providerKey: byId('apiProviderProviderKey')?.value ?? draft.providerKey,
          displayName: byId('apiProviderDisplayName')?.value ?? draft.displayName,
          category: byId('apiProviderCategory')?.value ?? draft.category,
          adapterId,
          priority: Number(byId('apiProviderPriority')?.value ?? draft.priority ?? 100),
          config: {
            ...cfg,
            baseUrl: byId('apiProviderBaseUrl')?.value ?? cfg.baseUrl ?? '',
            endpointPath: byId('apiProviderEndpointPath')?.value ?? cfg.endpointPath ?? '',
            authType: byId('apiProviderAuthType')?.value ?? cfg.authType ?? 'none',
            apiKeyHeader: byId('apiProviderApiKeyHeader')?.value ?? cfg.apiKeyHeader ?? 'X-API-Key',
            apiKeyQueryParam: byId('apiProviderApiKeyQueryParam')?.value ?? cfg.apiKeyQueryParam ?? 'key',
            allowedHosts: (byId('apiProviderAllowedHosts')?.value ?? (cfg.allowedHosts || []).join(','))
              .split(',').map((s) => s.trim()).filter(Boolean),
            timeoutMs: Number(byId('apiProviderTimeout')?.value ?? cfg.timeoutMs ?? 8000),
            retryCount: Number(byId('apiProviderRetry')?.value ?? cfg.retryCount ?? 0),
            customHeaders: parseKeyValueLines(byId('apiProviderHeaders')?.value ?? keyValueText(cfg.customHeaders)),
            queryParams: parseKeyValueLines(byId('apiProviderQuery')?.value ?? keyValueText(cfg.queryParams)),
            validation: {
              requiredPath: byId('apiProviderRequiredPath')?.value ?? cfg.validation?.requiredPath ?? ''
            },
            defaultLocation: {
              name: byId('apiProviderLocName')?.value ?? cfg.defaultLocation?.name ?? 'Tirupati',
              country: byId('apiProviderLocCountry')?.value ?? cfg.defaultLocation?.country ?? 'India',
              lat: Number(byId('apiProviderLocLat')?.value ?? cfg.defaultLocation?.lat ?? 13.6288),
              lon: Number(byId('apiProviderLocLon')?.value ?? cfg.defaultLocation?.lon ?? 79.4192),
              timezone: byId('apiProviderLocTz')?.value ?? cfg.defaultLocation?.timezone ?? 'Asia/Kolkata'
            },
            cacheTtlSeconds: Number(byId('apiProviderCacheTtl')?.value ?? cfg.cacheTtlSeconds ?? 3600)
          }
        };
      }

      function renderEditor(draft) {
        editorHost.innerHTML = '';
        const isCreate = draft.mode === 'create';
        const adapter = adapterById(draft.adapterId) || adapters[0] || null;
        const cfg = draft.config || {};
        const card = el('div', { class: 'admin-list-row', id: 'apiProviderEditor' });
        card.append(el('h4', {}, isCreate ? 'Add API Provider' : `Edit ${draft.displayName || draft.providerKey}`));

        const nameIn = el('input', { class: 'field', type: 'text', id: 'apiProviderDisplayName', maxlength: '120', value: draft.displayName || '' });
        const keyIn = el('input', { class: 'field', type: 'text', id: 'apiProviderProviderKey', maxlength: '64', value: draft.providerKey || '', autocomplete: 'off' });
        if (!isCreate) keyIn.disabled = true;
        card.append(field('Display name', nameIn));
        card.append(field('Provider key (immutable)', keyIn, 'Lowercase letters, digits, dash, underscore. Used in cache keys and audit records.'));

        const categorySel = el('select', { class: 'field', id: 'apiProviderCategory' });
        categories.forEach((c) => {
          const o = el('option', { value: c.id }, c.label);
          if ((draft.category || 'other') === c.id) o.selected = true;
          categorySel.append(o);
        });
        card.append(field('Category', categorySel));

        const adapterSel = el('select', { class: 'field', id: 'apiProviderAdapter' });
        adapters.forEach((a) => {
          const o = el('option', { value: a.id }, a.label);
          if (adapter && a.id === adapter.id) o.selected = true;
          adapterSel.append(o);
        });
        if (!isCreate) adapterSel.disabled = true;
        adapterSel.onchange = () => {
          const next = collectDraft(draft);
          next.adapterId = adapterSel.value;
          next.category = (adapterById(next.adapterId) || {}).category || next.category;
          renderEditor(next);
        };
        card.append(field('Adapter', adapterSel, adapter ? adapter.description : ''));

        const priorityIn = el('input', { class: 'field', type: 'number', id: 'apiProviderPriority', min: '0', max: '10000', value: String(draft.priority ?? 100) });
        card.append(field('Priority (lower runs first)', priorityIn));

        if (adapter && adapter.requiresEndpoint) {
          card.append(field('Base URL (HTTPS only)', el('input', {
            class: 'field', type: 'url', id: 'apiProviderBaseUrl', maxlength: '300',
            value: cfg.baseUrl || '', placeholder: 'https://api.example.com'
          })));
          card.append(field('Endpoint path', el('input', {
            class: 'field', type: 'text', id: 'apiProviderEndpointPath', maxlength: '300',
            value: cfg.endpointPath || '', placeholder: '/v1/path'
          })));
          card.append(field('Allowed hosts (comma separated)', el('input', {
            class: 'field', type: 'text', id: 'apiProviderAllowedHosts', maxlength: '600',
            value: (cfg.allowedHosts || []).join(','), placeholder: 'api.example.com,*.trusted.example'
          }), 'Mandatory. The exact host (or a *.suffix wildcard) must be allowlisted. Loopback, private, link-local and metadata destinations are always rejected.'));

          const authTypes = (adapter && adapter.authTypes) || ['none'];
          const authSel = el('select', { class: 'field', id: 'apiProviderAuthType' });
          authTypes.forEach((t) => {
            const o = el('option', { value: t }, t);
            if ((cfg.authType || 'none') === t) o.selected = true;
            authSel.append(o);
          });
          authSel.onchange = () => {
            const next = collectDraft(draft);
            next.config.authType = authSel.value;
            renderEditor(next);
          };
          card.append(field('Authentication type', authSel));

          if ((cfg.authType || 'none') !== 'none') {
            card.append(field('API key header name', el('input', {
              class: 'field', type: 'text', id: 'apiProviderApiKeyHeader', maxlength: '40',
              value: cfg.apiKeyHeader || 'X-API-Key'
            })));
            card.append(field('Query parameter name (query_key auth)', el('input', {
              class: 'field', type: 'text', id: 'apiProviderApiKeyQueryParam', maxlength: '40',
              value: cfg.apiKeyQueryParam || 'key'
            })));
            const secretIn = el('input', {
              class: 'field', type: 'password', id: 'apiProviderSecret', autocomplete: 'new-password',
              placeholder: draft.credentialConfigured ? 'Leave blank to keep the existing credential' : 'API key / bearer token'
            });
            card.append(field('Credential (write-only)', secretIn, 'Never displayed after saving. Blank preserves the existing value.'));
          }

          card.append(field('Custom headers (key=value per line)', el('textarea', {
            class: 'field', id: 'apiProviderHeaders', rows: '3'
          }, keyValueText(cfg.customHeaders)), 'Host, Cookie, Origin, Authorization and forwarding headers are rejected.'));
          card.append(field('Query parameters (key=value per line)', el('textarea', {
            class: 'field', id: 'apiProviderQuery', rows: '3'
          }, keyValueText(cfg.queryParams))));
          card.append(field('Required JSON path (optional)', el('input', {
            class: 'field', type: 'text', id: 'apiProviderRequiredPath', maxlength: '200',
            value: cfg.validation?.requiredPath || '', placeholder: 'data.items'
          })));
          card.append(field('Timeout ms', el('input', {
            class: 'field', type: 'number', id: 'apiProviderTimeout', min: '1000', max: '15000',
            value: String(cfg.timeoutMs || 8000)
          })));
          card.append(field('Retry count (0-2)', el('input', {
            class: 'field', type: 'number', id: 'apiProviderRetry', min: '0', max: '2',
            value: String(cfg.retryCount || 0)
          }), 'Retries apply only to transport/timeout/5xx failures; they never switch providers.'));
        }

        if (adapter && adapter.category === 'panchangam') {
          const loc = cfg.defaultLocation || {};
          card.append(field('Default city', el('input', {
            class: 'field', type: 'text', id: 'apiProviderLocName', maxlength: '80',
            value: loc.name || 'Tirupati'
          })));
          card.append(field('Default country', el('input', {
            class: 'field', type: 'text', id: 'apiProviderLocCountry', maxlength: '80',
            value: loc.country || 'India'
          })));
          const locRow = el('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' });
          locRow.append(
            el('input', { class: 'field', type: 'number', id: 'apiProviderLocLat', step: '0.0001', value: String(loc.lat ?? 13.6288), style: 'max-width:140px' }),
            el('input', { class: 'field', type: 'number', id: 'apiProviderLocLon', step: '0.0001', value: String(loc.lon ?? 79.4192), style: 'max-width:140px' }),
            el('input', { class: 'field', type: 'text', id: 'apiProviderLocTz', maxlength: '60', value: loc.timezone || 'Asia/Kolkata', style: 'max-width:220px' })
          );
          card.append(field('Latitude / Longitude / Timezone', locRow));
          card.append(field('Cache TTL seconds', el('input', {
            class: 'field', type: 'number', id: 'apiProviderCacheTtl', min: '300', max: '86400',
            value: String(cfg.cacheTtlSeconds || 3600)
          })));
          card.append(el('p', { class: 'feature-note' }, 'Panchangam data from any external adapter stays verified=false. Accuracy notices are preserved.'));
        }

        const actions = el('div', { class: 'actions', style: 'margin-top:12px' });
        const saveBtn = el('button', { class: 'btn primary', type: 'button', id: 'apiProviderSaveBtn' }, isCreate ? 'Create Provider' : 'Save Changes');
        saveBtn.onclick = async () => {
          saveBtn.disabled = true;
          saveBtn.textContent = 'Saving...';
          try {
            const next = collectDraft(draft);
            const payload = {
              id: draft.id,
              displayName: next.displayName,
              category: next.category,
              adapterId: next.adapterId,
              priority: next.priority,
              config: next.config
            };
            if (isCreate) payload.providerKey = byId('apiProviderProviderKey')?.value || '';
            const secret = byId('apiProviderSecret')?.value || '';
            if (secret) payload.credential = secret;
            const r = await adminFetch(
              isCreate ? '/api/admin/api-manager/providers' : '/api/admin/api-manager/providers/update',
              { method: 'POST', body: JSON.stringify(payload) }
            );
            const body = await r.json().catch(() => ({}));
            if (await handleAdminAuthLoss(r)) return;
            if (r.ok) {
              toast(isCreate ? 'API provider created' : 'API provider updated');
              editorHost.innerHTML = '';
              await renderTab();
            } else {
              toast(body.error || 'Unable to save provider');
            }
          } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = isCreate ? 'Create Provider' : 'Save Changes';
          }
        };
        const cancelBtn = el('button', { class: 'btn ghost', type: 'button' }, 'Cancel');
        cancelBtn.onclick = () => { editorHost.innerHTML = ''; };
        actions.append(saveBtn, cancelBtn);
        if (!isCreate && draft.credentialConfigured) {
          const removeBtn = el('button', { class: 'btn ghost', type: 'button', id: 'apiProviderRemoveCredentialBtn' }, 'Remove stored credential');
          removeBtn.onclick = async () => {
            const ok = typeof root.confirm === 'function'
              ? root.confirm(`Remove the stored credential for ${draft.providerKey}? This cannot be undone.`)
              : false;
            if (!ok) return;
            const r = await adminFetch('/api/admin/api-manager/providers/credential', {
              method: 'POST',
              body: JSON.stringify({ id: draft.id, action: 'remove' })
            });
            const body = await r.json().catch(() => ({}));
            if (await handleAdminAuthLoss(r)) return;
            if (r.ok) { toast('Credential removed'); await renderTab(); }
            else toast(body.error || 'Unable to remove credential');
          };
          actions.append(removeBtn);
        }
        card.append(actions);
        editorHost.append(card);
      }

      function renderList() {
        listHost.innerHTML = '';
        const providers = Array.isArray(data.providers) ? data.providers : [];
        if (providers.length === 0) {
          listHost.append(el('p', { class: 'feature-note', id: 'apiManagerEmpty' }, 'No API providers configured yet.'));
          return;
        }
        providers.forEach((p) => {
          const role = routeRole(p.id);
          const row = el('div', { class: 'admin-list-row', id: `apiProviderRow-${p.id}` });
          row.append(el('h4', {}, `${p.displayName} · ${p.providerKey}`));
          row.append(el('p', { class: 'feature-note' }, [
            categoryLabel(p.category),
            p.adapterId,
            p.enabled ? 'active' : 'inactive',
            role ? `${role} provider` : null,
            p.credentialConfigured ? 'credential configured' : 'no credential',
            `v${p.version}`
          ].filter(Boolean).join(' · ')));
          row.append(el('p', { class: 'feature-note' }, p.lastTestStatus
            ? `Last test: ${p.lastTestStatus} · ${fmtUnixTs(p.lastTestAt)} · ${p.lastTestMessage || ''}`
            : 'Last test: never'));

          const actions = el('div', { class: 'actions', style: 'margin-top:6px' });
          const editBtn = el('button', { class: 'btn ghost', type: 'button' }, 'Edit');
          editBtn.onclick = () => renderEditor({ ...p, mode: 'edit' });
          actions.append(editBtn);

          const testBtn = el('button', { class: 'btn ghost', type: 'button', id: `apiTestProvider-${p.id}` }, 'Test Connection');
          testBtn.onclick = async () => {
            testBtn.disabled = true;
            testBtn.textContent = 'Testing...';
            try {
              const r = await adminFetch('/api/admin/api-manager/providers/test', {
                method: 'POST',
                body: JSON.stringify({ id: p.id })
              });
              const body = await r.json().catch(() => ({}));
              if (await handleAdminAuthLoss(r)) return;
              if (r.ok && body.result) {
                toast(`${body.result.status}: ${body.result.message}`);
                await renderTab();
              } else {
                toast(body.error || 'Test failed');
              }
            } finally {
              testBtn.disabled = false;
              testBtn.textContent = 'Test Connection';
            }
          };
          actions.append(testBtn);

          const toggleBtn = el('button', { class: 'btn ghost', type: 'button' }, p.enabled ? 'Disable' : 'Enable');
          toggleBtn.onclick = async () => {
            const r = await adminFetch('/api/admin/api-manager/providers/toggle', {
              method: 'POST',
              body: JSON.stringify({ id: p.id, enabled: !p.enabled })
            });
            const body = await r.json().catch(() => ({}));
            if (await handleAdminAuthLoss(r)) return;
            if (r.ok) { toast(p.enabled ? 'Provider disabled' : 'Provider enabled'); await renderTab(); }
            else toast(body.error || 'Unable to change provider status');
          };
          actions.append(toggleBtn);

          if (p.category === 'panchangam' && p.enabled) {
            if (role !== 'primary') {
              const primaryBtn = el('button', { class: 'btn ghost', type: 'button' }, 'Set Primary');
              primaryBtn.onclick = async () => {
                const r = await adminFetch('/api/admin/api-manager/integrations', {
                  method: 'POST',
                  body: JSON.stringify({ integrationKey: 'panchangam', role: 'primary', providerId: p.id })
                });
                const body = await r.json().catch(() => ({}));
                if (await handleAdminAuthLoss(r)) return;
                if (r.ok) { toast('Primary provider updated'); await renderTab(); }
                else toast(body.error || 'Unable to set primary provider');
              };
              actions.append(primaryBtn);
            }
            if (role !== 'fallback') {
              const fallbackBtn = el('button', { class: 'btn ghost', type: 'button' }, 'Set Fallback');
              fallbackBtn.onclick = async () => {
                const r = await adminFetch('/api/admin/api-manager/integrations', {
                  method: 'POST',
                  body: JSON.stringify({ integrationKey: 'panchangam', role: 'fallback', providerId: p.id })
                });
                const body = await r.json().catch(() => ({}));
                if (await handleAdminAuthLoss(r)) return;
                if (r.ok) { toast('Fallback provider updated'); await renderTab(); }
                else toast(body.error || 'Unable to set fallback provider');
              };
              actions.append(fallbackBtn);
            }
          }

          const histBtn = el('button', { class: 'btn ghost', type: 'button' }, 'History');
          histBtn.onclick = async () => {
            const r = await adminFetch(`/api/admin/api-manager/history?providerId=${encodeURIComponent(p.id)}`);
            if (await handleAdminAuthLoss(r)) return;
            const history = await r.json().catch(() => ({ versions: [], testResults: [] }));
            editorHost.innerHTML = '';
            const card = el('div', { class: 'admin-list-row', id: 'apiProviderHistory' });
            card.append(el('h4', {}, `History — ${p.providerKey}`));
            (history.versions || []).slice(0, 12).forEach((v) => {
              const row2 = el('div', { style: 'margin-top:6px' });
              row2.append(el('p', { class: 'feature-note' }, `v${v.version} · ${v.changeType} · ${fmtUnixTs(v.createdAt)} · ${v.enabled ? 'enabled' : 'disabled'} · credential ${v.credentialConfigured ? 'configured' : 'absent'}`));
              if (v.version < p.version) {
                const rb = el('button', { class: 'btn ghost', type: 'button' }, `Rollback to v${v.version}`);
                rb.onclick = async () => {
                  const ok = typeof root.confirm === 'function'
                    ? root.confirm(`Roll back non-secret configuration to v${v.version}? The current credential is kept.`)
                    : false;
                  if (!ok) return;
                  const rr = await adminFetch('/api/admin/api-manager/rollback', {
                    method: 'POST',
                    body: JSON.stringify({ id: p.id, versionId: v.id })
                  });
                  const b = await rr.json().catch(() => ({}));
                  if (await handleAdminAuthLoss(rr)) return;
                  if (rr.ok) { toast(`Rolled back to v${v.version}`); await renderTab(); }
                  else toast(b.error || 'Rollback failed');
                };
                row2.append(rb);
              }
              card.append(row2);
            });
            card.append(el('h4', { style: 'margin-top:12px' }, 'Recent connection tests'));
            (history.testResults || []).slice(0, 8).forEach((t) => {
              card.append(el('p', { class: 'feature-note' }, `${t.status} · ${fmtUnixTs(t.createdAt)} · ${t.message || ''}`));
            });
            const closeBtn = el('button', { class: 'btn ghost', type: 'button', style: 'margin-top:8px' }, 'Close History');
            closeBtn.onclick = () => { editorHost.innerHTML = ''; };
            card.append(closeBtn);
            editorHost.append(card);
          };
          actions.append(histBtn);

          const delBtn = el('button', { class: 'btn ghost', type: 'button' }, 'Delete');
          delBtn.onclick = async () => {
            const typed = typeof root.prompt === 'function'
              ? root.prompt(`Type the provider key "${p.providerKey}" to delete this provider.`)
              : null;
            if (typed !== p.providerKey) { toast('Deletion cancelled'); return; }
            const r = await adminFetch('/api/admin/api-manager/providers/delete', {
              method: 'POST',
              body: JSON.stringify({ id: p.id, confirmation: typed })
            });
            const body = await r.json().catch(() => ({}));
            if (await handleAdminAuthLoss(r)) return;
            if (r.ok) { toast('Provider deleted'); await renderTab(); }
            else toast(body.error || 'Unable to delete provider');
          };
          actions.append(delBtn);

          row.append(actions);
          listHost.append(row);
        });
      }

      addBtn.onclick = () => {
        const preferredAdapter = adapters.find((a) => a.id === 'rest_json_get') || adapters[0] || null;
        renderEditor({
          mode: 'create',
          providerKey: '',
          displayName: '',
          category: preferredAdapter ? preferredAdapter.category : 'other',
          adapterId: preferredAdapter ? preferredAdapter.id : '',
          priority: 100,
          config: {},
          credentialConfigured: false
        });
      };

      if (integration) {
        const routeCard = el('div', { class: 'admin-list-row', id: 'apiManagerRouting' });
        routeCard.append(
          el('h4', {}, 'Panchangam Routing'),
          el('p', { class: 'feature-note' }, `Primary: ${integration.primaryProviderKey || 'none'} · Fallback: ${integration.fallbackProviderKey || 'none'}`)
        );
        if (integration.primaryProviderId !== null || integration.fallbackProviderId !== null) {
          const clearBtn = el('button', { class: 'btn ghost', type: 'button' }, 'Clear fallback');
          clearBtn.onclick = async () => {
            const r = await adminFetch('/api/admin/api-manager/integrations', {
              method: 'POST',
              body: JSON.stringify({ integrationKey: 'panchangam', role: 'fallback', providerId: null })
            });
            if (await handleAdminAuthLoss(r)) return;
            if (r.ok) { toast('Fallback cleared'); await renderTab(); }
          };
          routeCard.append(clearBtn);
        }
        bodyHost.append(routeCard);
      }

      renderList();
    }

    return {
      appendBirthdayAdminSection,
      renderArtworkStudioTab,      renderPanchangamAdminTab,
      renderAudioAdminTab,
      renderApiManagerTab
    };
  }

  root.__gitaCreateAdminExtensions = createAdminExtensions;
})(typeof window !== 'undefined' ? window : globalThis);
