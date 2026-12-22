// The gift uses the companion's starter verses and its saved-wisdom record format.
// Never treat favourites, query strings or the public birthday note as credentials.
(() => {
  const byId = id => document.getElementById(id);
  if (byId('birthdayPage').hidden) return;

  const menu = byId('giftMenu');
  const nav = byId('giftNav');
  const links = [...nav.querySelectorAll('a')];
  const sections = links.map(link => byId(link.hash.slice(1)));

  function setMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  }

  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) setMenu(false);
  });
  document.addEventListener('focusin', event => {
    if (!event.target.closest('.gift-bar')) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menu.focus();
    }
  });

  function markLocation() {
    const atEnd = Math.ceil(window.scrollY + innerHeight) >= document.documentElement.scrollHeight - 2;
    const bottomSection = location.hash === '#favourites' ? byId('favourites') : byId('surprise');
    const active = atEnd ? bottomSection :
      sections.filter(section => section.getBoundingClientRect().top <= innerHeight * .33).at(-1) || sections[0];
    for (const link of links) {
      if (link.hash === '#' + active.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  window.addEventListener('scroll', markLocation, { passive: true });
  window.addEventListener('resize', markLocation);
  window.addEventListener('hashchange', markLocation);
  markLocation();

  // Only excerpts already in the companion are displayed. English passages from
  // Swami Mukundananda (holy-bhagavad-gita.org, 2.47 and 6.5) and the translations
  // at heritage.iitk.ac.in/SBG (2.48 and 2.50). The reflections are separate.
  const readings = [
    ['2.47', 'You have a right to perform your prescribed duties, but you are not entitled to the fruits of your actions.',
      'What is one thing you can give your full attention to today?'],
    ['6.5', 'Elevate yourself through the power of your mind, and not degrade yourself.',
      'Speak to yourself as kindly as you would to a close friend.'],
    ['2.48', 'Evenness of mind is called Yoga.',
      'Take a quiet breath before you respond to good news or disappointment.'],
    ['2.50', 'Yoga is skill in action.',
      'Choose one ordinary task and do it slowly, with care.']
  ].map(([number, english, reflection]) => {
    const [chapter, verse] = number.split('.');
    const item = verses.find(v => v.ref.split(' ')[1] === number);
    return { item, english, reflection, reference: `Chapter ${chapter} · Verse ${verse} · Excerpt` };
  });

  const now = new Date();
  const localDay = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000;
  let index = localDay % readings.length;
  const storageKey = 'gita-favs';
  const save = byId('giftSave');
  const notice = byId('giftStorageNotice');
  const same = (a, b) => a?.ref === b.ref && a?.sanskrit === b.sanskrit;

  function readSaved() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      if (Array.isArray(saved)) return saved;
    } catch {
      // Preserve unreadable data, including when browser storage is blocked.
    }
    return null;
  }

  function toggleSaved(item) {
    const saved = readSaved();
    if (!saved) return renderSaved();
    const position = saved.findIndex(entry => same(entry, item));
    if (position === -1) saved.unshift(item);
    else saved.splice(position, 1);
    try {
      localStorage.setItem(storageKey, JSON.stringify(saved));
      renderSaved();
    } catch {
      notice.textContent = 'Your browser could not save this change. Your favourites are unchanged.';
    }
  }

  function renderSaved() {
    const saved = readSaved();
    const current = readings[index].item;
    const isSaved = saved?.some(entry => same(entry, current)) ?? false;
    save.setAttribute('aria-pressed', String(isSaved));
    save.querySelector('span').textContent = isSaved ? 'Saved to favourites' : 'Save to favourites';
    save.disabled = !saved;
    notice.textContent = saved ? '' : 'Favourites are unavailable in this browser. You can still read every verse.';
    byId('giftEmpty').hidden = !!saved?.length;
    byId('giftEmpty').textContent = saved
      ? 'Tap the heart on a verse to keep it here on this device.'
      : 'Your saved verses are unavailable in this browser.';
    const list = byId('giftSaved');
    list.replaceChildren();
    for (const entry of saved || []) {
      if (!entry || typeof entry.sanskrit !== 'string' || typeof entry.ref !== 'string') continue;
      const reading = readings.find(r => same(entry, r.item));
      const row = document.createElement('li');
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = [entry.title, entry.ref].filter(Boolean).join(' · ');
      details.append(summary);
      for (const [text, lang] of [[entry.sanskrit, 'sa'], [reading?.english, 'en'], [entry.meaning, 'te'], [reading?.reflection, 'en']]) {
        if (!text) continue;
        const paragraph = document.createElement('p');
        paragraph.lang = lang;
        paragraph.textContent = text;
        details.append(paragraph);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove from favourites';
      remove.addEventListener('click', () => {
        toggleSaved(entry);
        const target = list.querySelector('summary') || byId('giftFavTitle');
        target.focus({ preventScroll: true });
      });
      details.append(remove);
      row.append(details);
      list.append(row);
    }
  }

  function showVerse() {
    const { item, reference, english, reflection } = readings[index];
    byId('giftReference').textContent = reference;
    byId('giftSanskrit').textContent = item.sanskrit;
    byId('giftEnglish').textContent = english;
    byId('giftTelugu').textContent = item.meaning;
    byId('giftReflection').textContent = 'For today — ' + reflection;
    renderSaved();
  }

  byId('giftNext').addEventListener('click', () => {
    index = (index + 1) % readings.length;
    showVerse();
    if (byId('giftReference').getBoundingClientRect().top < nav.parentElement.offsetHeight) {
      byId('wisdom').scrollIntoView();
    }
  });
  save.addEventListener('click', () => toggleSaved(readings[index].item));
  window.addEventListener('storage', event => {
    if (!event.key || event.key === storageKey) renderSaved();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) renderSaved();
  });
  showVerse();

  const reveal = byId('giftReveal');
  const wish = byId('giftWish');
  reveal.addEventListener('click', () => {
    wish.hidden = !wish.hidden;
    reveal.setAttribute('aria-expanded', String(!wish.hidden));
    if (!wish.hidden) wish.scrollIntoView({ block: 'nearest' });
  });
})();
