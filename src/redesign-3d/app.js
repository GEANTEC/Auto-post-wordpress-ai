import { TRANSLATIONS } from './i18n.js';
import { initScene3D } from './scene3d.js';
import { api, saveSession, getToken, clearSession } from './api.js';
import { initDashboard } from './dashboard.js';

const MODE_LABELS = [
  'MODO 3D: MONOLITO S',
  'MODO 3D: CORAL KNOT',
  'MODO 3D: NEURAL SPHERE'
];

document.addEventListener('DOMContentLoaded', () => {
  // 1. Initialize 3D WebGL Scene
  const canvas = document.getElementById('webgl-canvas');
  const scene3d = initScene3D(canvas);

  // 2. 3D Mode Switcher
  const btnMode = document.getElementById('btn-toggle-3d-mode');
  const labelMode = document.getElementById('label-3d-mode');
  btnMode?.addEventListener('click', () => {
    const modeIdx = scene3d.cycleMode();
    if (labelMode) labelMode.textContent = MODE_LABELS[modeIdx];
  });

  // 3. Custom Reticle Cursor
  const reticle = document.getElementById('cursor-reticle');
  let rx = -100, ry = -100, tx = -100, ty = -100;

  window.addEventListener('pointermove', (e) => {
    tx = e.clientX;
    ty = e.clientY;
    reticle?.classList.add('is-visible');
  });

  window.addEventListener('pointerdown', () => {
    reticle?.classList.add('is-pulse');
    setTimeout(() => reticle?.classList.remove('is-pulse'), 220);
  });

  document.querySelectorAll('a, button, input').forEach((el) => {
    el.addEventListener('mouseenter', () => reticle?.classList.add('is-hover'));
    el.addEventListener('mouseleave', () => reticle?.classList.remove('is-hover'));
  });

  function updateReticle() {
    rx += (tx - rx) * 0.22;
    ry += (ty - ry) * 0.22;
    if (reticle) {
      reticle.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
    }
    requestAnimationFrame(updateReticle);
  }
  updateReticle();

  // 4. Language Switcher (PT-BR | ES | EN)
  let currentLang = 'pt';
  const langButtons = document.querySelectorAll('.lang-btn');

  function applyLanguage(lang) {
    currentLang = lang;
    const dict = TRANSLATIONS[lang] || TRANSLATIONS.pt;
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : lang;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (dict[key]) el.textContent = dict[key];
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (dict[key]) el.setAttribute('placeholder', dict[key]);
    });

    langButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.lang === lang);
    });

    updateAuthTitle();
  }

  langButtons.forEach((btn) => {
    btn.addEventListener('click', () => applyLanguage(btn.dataset.lang));
  });

  // 5. Horizontal Showcase Carousel + Scroll Sync
  const track = document.getElementById('showcase-track');
  const cards = Array.from(document.querySelectorAll('.showcase-card'));
  const dots = Array.from(document.querySelectorAll('.dot'));
  const counterEl = document.getElementById('showcase-counter');
  const progressFill = document.getElementById('showcase-progress-fill');
  let activeCard = 0;

  function setActiveCard(index) {
    activeCard = Math.max(0, Math.min(cards.length - 1, index));
    cards.forEach((c, i) => c.classList.toggle('is-active', i === activeCard));
    dots.forEach((d, i) => d.classList.toggle('is-active', i === activeCard));

    if (counterEl) counterEl.textContent = `0${activeCard + 1} / 0${cards.length}`;
    if (progressFill) progressFill.style.width = `${((activeCard + 1) / cards.length) * 100}%`;

    if (track && cards[0]) {
      const cardWidth = cards[0].getBoundingClientRect().width + 28;
      const maxShift = Math.max(0, track.scrollWidth - track.parentElement.clientWidth);
      const shift = Math.min(maxShift, activeCard * cardWidth * 0.72);
      track.style.transform = `translate3d(-${shift}px, 0, 0)`;
    }
    scene3d.triggerPulse();
  }

  document.getElementById('btn-prev-card')?.addEventListener('click', () => setActiveCard(activeCard - 1));
  document.getElementById('btn-next-card')?.addEventListener('click', () => setActiveCard(activeCard + 1));
  dots.forEach((dot) => {
    dot.addEventListener('click', () => setActiveCard(Number(dot.dataset.index)));
  });

  // Scroll listener for 3D camera + showcase auto-advance
  const heroMeta = document.getElementById('hero-meta');
  const showcaseSection = document.getElementById('showcase');

  window.addEventListener('scroll', () => {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const progress = maxScroll > 0 ? window.scrollY / maxScroll : 0;
    scene3d.setScrollProgress(progress);

    // Subtle DDD 2024 left-column fade & translate on scroll
    if (heroMeta) {
      const heroFade = Math.max(0, 1 - window.scrollY / 420);
      heroMeta.style.opacity = String(heroFade);
      heroMeta.style.transform = `translate3d(${-(1 - heroFade) * 60}px, 0, 0)`;
    }

    // Sync showcase card index with vertical scroll inside #showcase
    if (showcaseSection) {
      const rect = showcaseSection.getBoundingClientRect();
      const scrollable = showcaseSection.offsetHeight - window.innerHeight;
      if (rect.top <= 0 && scrollable > 0) {
        const localP = Math.max(0, Math.min(0.999, -rect.top / scrollable));
        const idx = Math.floor(localP * cards.length);
        if (idx !== activeCard) {
          activeCard = idx;
          cards.forEach((c, i) => c.classList.toggle('is-active', i === activeCard));
          dots.forEach((d, i) => d.classList.toggle('is-active', i === activeCard));
          if (counterEl) counterEl.textContent = `0${activeCard + 1} / 0${cards.length}`;
          if (progressFill) progressFill.style.width = `${((activeCard + 1) / cards.length) * 100}%`;
          if (track && cards[0]) {
            const cardWidth = cards[0].getBoundingClientRect().width + 28;
            const maxShift = Math.max(0, track.scrollWidth - track.parentElement.clientWidth);
            const shift = Math.min(maxShift, activeCard * cardWidth * 0.72);
            track.style.transform = `translate3d(-${shift}px, 0, 0)`;
          }
        }
      }
    }
  }, { passive: true });

  // 6. Frosted Auth Modal
  const authModal = document.getElementById('auth-modal');
  const authHeading = document.getElementById('auth-heading');
  const authFeedback = document.getElementById('auth-feedback');
  const forms = {
    login: document.getElementById('form-login'),
    register: document.getElementById('form-register'),
    recovery: document.getElementById('form-recovery')
  };
  let activeAuthView = 'login';

  function updateAuthTitle() {
    const dict = TRANSLATIONS[currentLang] || TRANSLATIONS.pt;
    const keyMap = {
      login: 'auth_login_title',
      register: 'auth_register_title',
      recovery: 'auth_recovery_title'
    };
    if (authHeading) authHeading.textContent = dict[keyMap[activeAuthView]];
  }

  function switchAuthView(view) {
    activeAuthView = view;
    Object.entries(forms).forEach(([k, form]) => {
      form?.classList.toggle('is-active', k === view);
    });
    if (authFeedback) authFeedback.textContent = '';
    updateAuthTitle();
  }

  function openAuth(view = 'login') {
    switchAuthView(view);
    authModal?.classList.add('is-open');
    authModal?.setAttribute('aria-hidden', 'false');
    scene3d.triggerPulse();
  }

  function closeAuth() {
    authModal?.classList.remove('is-open');
    authModal?.setAttribute('aria-hidden', 'true');
  }

  document.getElementById('btn-open-auth-top')?.addEventListener('click', () => openAuth('login'));
  document.getElementById('btn-hero-signin')?.addEventListener('click', () => openAuth('login'));
  document.getElementById('btn-hero-register')?.addEventListener('click', () => openAuth('register'));
  document.getElementById('btn-card-login')?.addEventListener('click', () => openAuth('login'));
  document.getElementById('btn-drawer-open-auth')?.addEventListener('click', () => openAuth('login'));
  document.getElementById('btn-close-auth')?.addEventListener('click', closeAuth);
  document.getElementById('auth-backdrop')?.addEventListener('click', closeAuth);

  document.getElementById('link-to-register')?.addEventListener('click', () => switchAuthView('register'));
  document.getElementById('link-to-recovery')?.addEventListener('click', () => switchAuthView('recovery'));
  document.getElementById('link-register-to-login')?.addEventListener('click', () => switchAuthView('login'));
  document.getElementById('link-recovery-to-login')?.addEventListener('click', () => switchAuthView('login'));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAuth();
  });

  // Dashboard controller & session restoration
  const dashboard = initDashboard({
    scene3d,
    onLogout: (msg) => {
      if (msg) openAuth('login');
      if (msg && authFeedback) authFeedback.textContent = msg;
    }
  });

  if (getToken()) {
    api.getProfile()
      .then((res) => {
        if (res?.user) {
          saveSession(null, res.user);
          dashboard.enter(res.user);
        }
      })
      .catch(() => clearSession());
  }

  // Real API Auth Form submit handlers
  Object.entries(forms).forEach(([view, form]) => {
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const dict = TRANSLATIONS[currentLang] || TRANSLATIONS.pt;
      const inputs = Array.from(form.querySelectorAll('input[required]'));
      const valid = inputs.every((inp) => inp.value.trim().length > 0);
      if (!valid) {
        if (authFeedback) authFeedback.textContent = dict.msg_fill_fields;
        return;
      }

      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      if (authFeedback) authFeedback.textContent = '...';

      try {
        const fd = new FormData(form);
        if (view === 'login') {
          const res = await api.login(String(fd.get('email')).trim(), String(fd.get('password')));
          saveSession(res.token, res.user);
          closeAuth();
          if (window.parent !== window) {
            window.parent.postMessage({ type: 'SIRUS_AUTH_SUCCESS', token: res.token, user: res.user }, '*');
          } else {
            dashboard.enter(res.user);
          }
        } else if (view === 'register') {
          const localeMap = { pt: 'pt-BR', es: 'es', en: 'en' };
          const res = await api.register({
            name: String(fd.get('fullname')).trim(),
            email: String(fd.get('email')).trim(),
            department: String(fd.get('department')).trim(),
            password: String(fd.get('password')),
            locale: localeMap[currentLang] || 'pt-BR'
          });
          saveSession(res.token, res.user);
          closeAuth();
          if (window.parent !== window) {
            window.parent.postMessage({ type: 'SIRUS_AUTH_SUCCESS', token: res.token, user: res.user }, '*');
          } else {
            dashboard.enter(res.user);
          }
        } else {
          const res = await api.forgotPassword(String(fd.get('email')).trim());
          if (authFeedback) {
            authFeedback.textContent = res.devPreviewToken
              ? `${dict.msg_recovery_ok} (Token: ${res.devPreviewToken})`
              : dict.msg_recovery_ok;
          }
        }
        scene3d.triggerPulse();
      } catch (err) {
        if (authFeedback) authFeedback.textContent = err.message || 'Falha na autenticação.';
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  });

  // 7. Ambient Web Audio + Waveform Canvas Toggle (DDD 2024 style)
  const waveCanvas = document.getElementById('audio-wave');
  const waveCtx = waveCanvas?.getContext('2d');
  const btnAudio = document.getElementById('btn-audio');
  let audioPlaying = false;
  let audioCtx = null;
  let masterGain = null;
  let wavePhase = 0;

  btnAudio?.addEventListener('click', () => {
    audioPlaying = !audioPlaying;
    if (audioPlaying) {
      if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContextClass();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.04;
        masterGain.connect(audioCtx.destination);

        // Soft futuristic drone pad (D2 + A2)
        [73.42, 110.0].forEach((freq) => {
          const osc = audioCtx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq;
          osc.connect(masterGain);
          osc.start();
        });
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      masterGain.gain.setTargetAtTime(0.045, audioCtx.currentTime, 0.25);
    } else if (audioCtx && masterGain) {
      masterGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.2);
    }
  });

  function drawWave() {
    if (waveCtx && waveCanvas) {
      const w = waveCanvas.width;
      const h = waveCanvas.height;
      waveCtx.clearRect(0, 0, w, h);
      waveCtx.beginPath();
      waveCtx.strokeStyle = '#070512';
      waveCtx.lineWidth = 2;

      const amp = audioPlaying ? 6.5 : 1.5;
      wavePhase += audioPlaying ? 0.14 : 0.04;

      for (let x = 8; x <= w - 8; x++) {
        const norm = (x - 8) / (w - 16);
        const env = Math.sin(norm * Math.PI);
        const y = h / 2 + Math.sin(norm * 10 + wavePhase) * amp * env;
        if (x === 8) waveCtx.moveTo(x, y);
        else waveCtx.lineTo(x, y);
      }
      waveCtx.stroke();
    }
    requestAnimationFrame(drawWave);
  }
  drawWave();
});
