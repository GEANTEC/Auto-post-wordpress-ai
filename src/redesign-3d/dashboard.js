import { api, clearSession, getApiBase } from './api.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function initDashboard({ scene3d, onLogout }) {
  const shell = document.getElementById('dashboard-shell');
  const landing = document.getElementById('app-container');
  const header = document.getElementById('header');
  const navTabs = Array.from(document.querySelectorAll('.dash-tab-btn'));
  const panels = Array.from(document.querySelectorAll('.dash-view'));
  const userBadge = document.getElementById('dash-user-badge');
  const statusBanner = document.getElementById('dash-status-banner');

  let activeTab = 'overview';
  let cachedSites = [];

  function showStatus(msg, isError = false) {
    if (!statusBanner) return;
    statusBanner.textContent = msg;
    statusBanner.classList.toggle('is-error', isError);
    statusBanner.classList.add('is-visible');
    clearTimeout(showStatus._t);
    showStatus._t = setTimeout(() => statusBanner.classList.remove('is-visible'), 4200);
  }

  function switchTab(tab) {
    activeTab = tab;
    navTabs.forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
    panels.forEach((p) => p.classList.toggle('is-active', p.dataset.view === tab));
    scene3d.triggerPulse();
    loadTabData(tab);
  }

  navTabs.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('btn-dash-logout')?.addEventListener('click', () => {
    clearSession();
    exit();
    onLogout?.();
  });

  async function loadTabData(tab) {
    try {
      if (tab === 'overview') await loadOverview();
      else if (tab === 'scraper') await loadScraper();
      else if (tab === 'wordpress') await loadWordPress();
      else if (tab === 'logs') await loadLogs();
      else if (tab === 'settings') await loadSettings();
    } catch (err) {
      if (err.status === 401) {
        clearSession();
        exit();
        onLogout?.('Sessão expirada. Faça login novamente.');
        return;
      }
      showStatus(err.message || 'Erro ao carregar dados da API.', true);
    }
  }

  async function loadOverview() {
    const [metricsRes, infraRes] = await Promise.all([
      api.getMetrics(14),
      api.getInfraStatus()
    ]);

    const t = metricsRes.totals || {};
    document.getElementById('kpi-users').textContent = t.totalUsers ?? '—';
    document.getElementById('kpi-active').textContent = t.activeUsers ?? '—';
    document.getElementById('kpi-logins').textContent = t.loginsLast30d ?? '—';
    document.getElementById('kpi-actions').textContent = t.actionsLast30d ?? '—';

    const st = infraRes.status || {};
    const db = st.database || {};
    const q = st.cacheAndQueue || {};
    const sec = st.security || {};
    const mail = st.mail || {};

    document.getElementById('infra-grid').innerHTML = `
      <div class="infra-item"><span class="font-mono">DATABASE</span><strong>${esc(db.engine || 'PostgreSQL')} · Pool ${esc(db.poolMax ?? '-')}</strong></div>
      <div class="infra-item"><span class="font-mono">QUEUE / CACHE</span><strong>${esc(q.mode || 'BullMQ')} · ${esc(q.jobsSummary?.completed ?? 0)} jobs</strong></div>
      <div class="infra-item"><span class="font-mono">SECURITY</span><strong>${esc(sec.jwtAlgorithm || 'HS256')} · Limit ${esc(sec.rateLimitMaxRequests ?? '-')}</strong></div>
      <div class="infra-item"><span class="font-mono">MAILER</span><strong>${esc(mail.provider || 'SMTP')} · ${esc(mail.sentCount ?? 0)} sent</strong></div>
    `;

    // Render SVG activity sparkline from metricsRes.series
    const series = Array.isArray(metricsRes.series) ? metricsRes.series : [];
    const svg = document.getElementById('dash-metrics-svg');
    if (svg && series.length > 1) {
      const w = 520;
      const h = 140;
      const maxVal = Math.max(1, ...series.map((s) => Number(s.actionsCount || 0)));
      const pts = series.map((s, i) => {
        const x = (i / (series.length - 1)) * (w - 20) + 10;
        const y = h - 18 - ((Number(s.actionsCount || 0) / maxVal) * (h - 36));
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      });
      svg.innerHTML = `
        <polyline fill="none" stroke="#4EF0E1" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${pts.join(' ')}" />
      `;
    }
  }

  async function loadScraper() {
    const [sources, articles, sites] = await Promise.all([
      api.getSources(),
      api.getArticles(40),
      api.getSites()
    ]);
    cachedSites = Array.isArray(sites) ? sites : [];

    const srcList = document.getElementById('scraper-sources-list');
    srcList.innerHTML = (Array.isArray(sources) ? sources : []).map((s) => `
      <div class="glass-row">
        <div>
          <strong>${esc(s.name)}</strong>
          <div class="row-sub font-mono">${esc(s.url)} · ${esc(s.category || 'geral')}</div>
        </div>
        <button type="button" class="pill-btn pill-btn--cyan btn-sm" data-scrape-id="${esc(s.id)}">Capturar Agora</button>
      </div>
    `).join('') || '<div class="empty-msg">Nenhuma fonte cadastrada.</div>';

    srcList.querySelectorAll('[data-scrape-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          const r = await api.triggerScrape(btn.dataset.scrapeId);
          showStatus(r.message || 'Captura iniciada.');
          scene3d.triggerPulse();
        } catch (e) {
          showStatus(e.message, true);
        } finally {
          btn.disabled = false;
        }
      });
    });

    const artList = document.getElementById('scraper-articles-list');
    artList.innerHTML = (Array.isArray(articles) ? articles : []).slice(0, 20).map((a) => `
      <div class="glass-row">
        <div>
          <strong>${esc(a.title || a.originalTitle || 'Artigo capturado')}</strong>
          <div class="row-sub font-mono">${esc(a.sourceName || a.url || '')}</div>
        </div>
        <button type="button" class="pill-btn pill-btn--outline btn-sm" data-publish-article="${esc(a.id)}">Reescrever &amp; Publicar</button>
      </div>
    `).join('') || '<div class="empty-msg">Nenhum artigo capturado ainda.</div>';

    artList.querySelectorAll('[data-publish-article]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!cachedSites.length) {
          showStatus('Nenhum site WordPress conectado para publicar.', true);
          return;
        }
        btn.disabled = true;
        try {
          await api.rewriteAndPublish(btn.dataset.publishArticle, [cachedSites[0].id], false);
          showStatus('Job de reescrita + publicação enviado para a fila BullMQ.');
          scene3d.triggerPulse();
        } catch (e) {
          showStatus(e.message, true);
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  async function loadWordPress() {
    const sites = await api.getSites();
    cachedSites = Array.isArray(sites) ? sites : [];
    const list = document.getElementById('wp-sites-list');

    list.innerHTML = cachedSites.map((site) => `
      <div class="glass-card-item">
        <div class="card-badge font-mono">${site.autoPublish ? 'AUTO PUBLISH ON' : 'MANUAL'}</div>
        <h3>${esc(site.siteName)}</h3>
        <p class="font-mono row-sub">${esc(site.siteUrl)}</p>
        <div class="wp-actions">
          <button type="button" class="pill-btn pill-btn--outline btn-sm" data-wp-test="${esc(site.id)}">Testar Conexão</button>
          <button type="button" class="pill-btn pill-btn--cyan btn-sm" data-wp-pub="${esc(site.id)}">Publicar Teste</button>
        </div>
      </div>
    `).join('') || '<div class="empty-msg">Nenhum site WordPress configurado.</div>';

    list.querySelectorAll('[data-wp-test]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await api.testSiteConnection(btn.dataset.wpTest);
          showStatus(res.message || (res.success ? 'Conexão OK!' : 'Falha na conexão'), !res.success);
        } catch (e) {
          showStatus(e.message, true);
        }
      });
    });

    list.querySelectorAll('[data-wp-pub]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await api.publishLatestTest(btn.dataset.wpPub);
          showStatus(res.message || `Publicado: ${res.title || 'OK'}`);
          scene3d.triggerPulse();
        } catch (e) {
          showStatus(e.message, true);
        }
      });
    });
  }

  async function loadLogs() {
    const cat = document.getElementById('logs-category')?.value || 'all';
    const search = document.getElementById('logs-search')?.value || '';
    const data = await api.getLogs(cat, search, 80);
    const logs = Array.isArray(data.logs) ? data.logs : [];

    document.getElementById('logs-tbody').innerHTML = logs.map((l) => `
      <tr>
        <td class="font-mono">${esc(l.timestamp ? new Date(l.timestamp).toLocaleString() : '—')}</td>
        <td><span class="tag-pill font-mono">${esc(l.category)}</span></td>
        <td>${esc(l.action)}</td>
        <td class="font-mono">${esc(l.actorEmail || 'system')}</td>
        <td class="font-mono">${esc(l.latencyMs ?? '-')} ms</td>
      </tr>
    `).join('') || '<tr><td colspan="5" class="empty-msg">Nenhum log encontrado.</td></tr>';
  }

  async function loadSettings() {
    const s = await api.getSettings();
    document.getElementById('set-platform-name').value = s.platformName || '';
    document.getElementById('set-ai-provider').value = s.aiProvider || 'gemini';
    document.getElementById('set-ai-model').value = s.geminiModel || s.openRouterModel || s.llamaModel || '';
    document.getElementById('set-ai-temp').value = s.aiTemperature ?? 0.7;
  }

  // LLM Playground form
  document.getElementById('form-llm-exec')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const provider = document.getElementById('llm-provider').value;
    const prompt = document.getElementById('llm-prompt').value.trim();
    const out = document.getElementById('llm-output');
    if (!prompt) return;
    out.textContent = 'Executando no Gateway Multi-LLM...';
    try {
      const res = await api.executeLlm(provider, prompt);
      const r = res.result || {};
      out.textContent = `[${r.provider} · ${r.model} · ${r.latencyMs}ms]\n\n${r.output || ''}`;
      scene3d.triggerPulse();
    } catch (err) {
      out.textContent = `Erro: ${err.message}`;
    }
  });

  // Logs filter
  document.getElementById('btn-logs-refresh')?.addEventListener('click', () => loadLogs().catch((e) => showStatus(e.message, true)));

  // Plugin download
  document.getElementById('btn-wp-plugin-download')?.addEventListener('click', () => {
    window.location.href = `${getApiBase()}/api/wordpress/plugin/download`;
  });

  // Settings save
  document.getElementById('form-dash-settings')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.updateSettings({
        platformName: document.getElementById('set-platform-name').value.trim(),
        aiProvider: document.getElementById('set-ai-provider').value,
        aiTemperature: Number(document.getElementById('set-ai-temp').value)
      });
      showStatus('Configurações salvas no servidor.');
    } catch (err) {
      showStatus(err.message, true);
    }
  });

  function enter(user) {
    if (userBadge && user) {
      userBadge.textContent = `${user.name || user.email} · ${(user.role || 'ADMIN').toUpperCase()}`;
    }
    landing?.classList.add('is-hidden');
    header?.classList.add('is-hidden');
    shell?.classList.add('is-active');
    shell?.setAttribute('aria-hidden', 'false');
    scene3d.setScrollProgress(0.35);
    switchTab('overview');
  }

  function exit() {
    shell?.classList.remove('is-active');
    shell?.setAttribute('aria-hidden', 'true');
    landing?.classList.remove('is-hidden');
    header?.classList.remove('is-hidden');
    scene3d.setScrollProgress(0);
  }

  return { enter, exit };
}
