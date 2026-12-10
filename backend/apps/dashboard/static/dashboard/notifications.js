(() => {
    'use strict';
    const root = document.getElementById('hito-notifications');
    if (!root) return;
    const $ = id => document.getElementById(id);
    const panel = $('hn-panel'), bell = $('hn-bell'), list = $('hn-list'), toasts = $('hn-toasts');
    const csrf = $('hn-csrf').querySelector('[name=csrfmiddlewaretoken]').value;
    let audio = null, enabled = false, busy = false, stopped = false, ready = false, initializing = false;
    let latest = [], rendered = "", announced = new Set(), sounded = new Set();
    const key = item => `${item.kind}:${item.id}`;
    const storageKey = `hito-notifications:v2:${root.dataset.user}`;
    const preferenceKey = `${storageKey}:sound`;
    const playedKey = `${storageKey}:played`;
    let wantsSound = true;
    try { wantsSound = sessionStorage.getItem(preferenceKey) !== 'off'; sounded = new Set(JSON.parse(sessionStorage.getItem(playedKey) || '[]')); } catch (_) {}
    try { announced = new Set(JSON.parse(sessionStorage.getItem(storageKey) || '[]')); } catch (_) {}
    function remember() { try { sessionStorage.setItem(storageKey, JSON.stringify([...announced].slice(-500))); } catch (_) {} }
    function el(tag, text, cls) { const node = document.createElement(tag); if (text) node.textContent = text; if (cls) node.className = cls; return node; }
    function sound(sos) {
        if (!enabled || !audio || audio.state !== 'running') return false;
        const notes = sos ? [660, 880, 660, 880] : [740, 980];
        notes.forEach((freq, i) => {
            const osc = audio.createOscillator(), gain = audio.createGain();
            const t = audio.currentTime + i * 0.19;
            osc.type = 'sine'; osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.001, t); gain.gain.exponentialRampToValueAtTime(0.10, t + 0.025); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
            osc.connect(gain); gain.connect(audio.destination); osc.start(t); osc.stop(t + 0.18);
        });
        return true;
    }
    function playPending() {
        if (!ready) return;
        const pending = latest.filter(x => !x.read && !sounded.has(key(x)));
        if (pending.length && sound(pending.some(x => x.kind === 'sos'))) {
            pending.forEach(x => sounded.add(key(x)));
            try { sessionStorage.setItem(playedKey, JSON.stringify([...sounded].slice(-1000))); } catch (_) {}
        }
    }
    function audioLabel() {
        $('hn-sound').textContent = !wantsSound ? 'Activar sonido' : enabled ? 'Silenciar' : 'Habilitar audio';
        $('hn-sound').setAttribute('aria-pressed', String(enabled));
    }
    async function unlock() {
        if (!wantsSound || initializing || (enabled && audio?.state === 'running')) return;
        initializing = true;
        try {
            const Context = window.AudioContext || window.webkitAudioContext;
            if (!Context) throw new Error('Audio no disponible');
            if (!audio || audio.state === 'closed') {
                audio = new Context();
                audio.onstatechange = () => { enabled = wantsSound && audio.state === 'running'; audioLabel(); };
            }
            await audio.resume(); enabled = wantsSound && audio.state === 'running';
            playPending();
        } catch (_) { enabled = false; }
        finally { initializing = false; audioLabel(); }
    }
    // Each full Django navigation creates a new AudioContext. Unlock on a normal user gesture.
    const gesture = e => { if (!e.target.closest?.('#hn-sound')) unlock(); };
    document.addEventListener('pointerdown', gesture, true);
    document.addEventListener('keydown', gesture, true);
    $('hn-sound').addEventListener('click', async () => {
        wantsSound = !(enabled && wantsSound);
        try { sessionStorage.setItem(preferenceKey, wantsSound ? 'on' : 'off'); } catch (_) {}
        if (!wantsSound) { enabled = false; audioLabel(); return; }
        await unlock();
    });
    audioLabel();
    function toggle(open) { panel.hidden = !open; bell.setAttribute('aria-expanded', String(open)); }
    bell.addEventListener('click', () => toggle(panel.hidden));
    document.addEventListener('click', e => { if (!root.contains(e.target)) toggle(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { toggle(false); bell.focus(); } });
    async function mark(item) {
        const url = root.dataset.read.replace('/KIND/0/', `/${item.kind}/${item.id}/`);
        const res = await fetch(url, {method:'POST', credentials:'same-origin', headers:{'X-CSRFToken':csrf}});
        if (!res.ok || res.redirected) throw new Error('No se pudo marcar');
        toasts.querySelectorAll('[data-event]').forEach(node => { if (node.dataset.event === key(item)) node.remove(); });
        await refresh();
    }
    function card(item, toast = false) {
        const node = el('article', '', `hn-item${item.read ? '' : ' hn-unread'}${item.kind === 'sos' ? ' hn-sos' : ''}`);
        node.dataset.event = key(item);
        node.append(el('strong', `${item.kind === 'sos' ? 'SOS · ' : 'Incidente · '}${item.title}`));
        node.append(el('small', `${item.person} · ${item.trail}`));
        node.append(el('small', `Recibido: ${new Date(item.received).toLocaleString('es-CL')}`));
        const actions = el('div', '', 'hn-actions'), link = el('a', item.kind === 'sos' ? 'Ver rescate' : 'Ver incidente'); link.href = item.url; actions.append(link);
        if (!item.read) { const read = el('button', 'Marcar leída', 'hn-read'); read.type = 'button'; read.onclick = async () => { read.disabled = true; try { await mark(item); } catch (_) { read.disabled = false; $('hn-status').textContent = 'No se pudo marcar. Intenta nuevamente.'; } }; actions.append(read); }
        if (toast) { const close = el('button', 'Cerrar', 'hn-dismiss'); close.type = 'button'; close.onclick = () => node.remove(); actions.append(close); }
        node.append(actions); return node;
    }
    // The home overview reuses the existing feed; no second polling loop.
    const preview = $('home-notification-preview'), previewStatus = $('home-notification-status');
    let previewSignature = null;
    $('home-notification-open')?.addEventListener('click', () => {
        if (panel.hidden) toggle(true);
        bell.focus();
    });
    function renderPreview(data) {
        if (!preview || !previewStatus) return;
        previewStatus.textContent = `${data.unread} sin leer · Alertas activas recibidas`;
        const items = [...data.items].sort((a,b) => Number(b.kind === 'sos') - Number(a.kind === 'sos') || Number(a.read) - Number(b.read) || new Date(b.received) - new Date(a.received)).slice(0,4);
        const signature = JSON.stringify(items);
        if (signature === previewSignature) return;
        previewSignature = signature;
        const rows = items.map(item => {
            const link = el('a', '', `home-preview-item${item.kind === 'sos' ? ' is-sos' : ''}`);
            link.href = item.url;
            const mark = el('span', item.kind === 'sos' ? 'SOS' : '!', 'home-preview-icon');
            mark.setAttribute('aria-hidden', 'true');
            const copy = el('span', '', 'home-preview-copy');
            copy.append(el('strong', item.kind === 'sos' ? 'Solicitud SOS' : `Incidente · ${item.title}`), el('small', `${item.person} · ${item.trail}`), el('small', new Date(item.received).toLocaleString('es-CL')));
            if (!item.read) copy.append(el('span', 'Sin leer', 'home-preview-unread'));
            link.append(mark, copy); return link;
        });
        preview.replaceChildren(...rows);
        if (!rows.length) preview.append(el('p', 'Sin alertas activas.', 'home-ops-note'));
    }
    async function refresh() {
        if (busy || stopped) return;
        busy = true;
        try {
            const res = await fetch(root.dataset.feed, {credentials:'same-origin', cache:'no-store'});
            if (res.redirected || res.status === 403) { stopped = true; throw new Error('Sesión finalizada'); }
            if (!res.ok) throw new Error('Error de conexión');
            const data = await res.json(); latest = data.items; ready = true;
            $('hn-count').textContent = data.unread > 99 ? '99+' : String(data.unread); $('hn-count').hidden = !data.unread;
            $('hn-status').textContent = `${data.unread} sin leer · ${latest.length} alertas activas`;
            renderPreview(data);
            const signature = JSON.stringify(latest);
            if (signature !== rendered) {
                list.replaceChildren(...latest.map(x => card(x)));
                if (!latest.length) list.append(el('p', 'Sin notificaciones.'));
                rendered = signature;
            }
            const current = new Map(latest.map(x => [key(x), x]));
            toasts.querySelectorAll('[data-event]').forEach(node => { const item = current.get(node.dataset.event); if (!item || item.read) node.remove(); });
            const visible = new Set([...toasts.querySelectorAll('[data-event]')].map(node => node.dataset.event));
            const unseen = latest.filter(x => !x.read && !visible.has(key(x)) && !announced.has(key(x)));
            unseen.slice(0, Math.max(0, 3 - visible.size)).forEach(x => { const node = card(x, true); toasts.append(node); if (x.kind !== 'sos') setTimeout(() => node.remove(), 8000); });
            unseen.slice(0, Math.max(0, 3 - visible.size)).forEach(x => announced.add(key(x))); remember(); playPending();
        } catch (_) { if (previewStatus) previewStatus.textContent = 'Sin actualización del servidor · Datos anteriores'; $('hn-status').textContent = stopped ? 'Sesión finalizada. Vuelve a iniciar sesión.' : 'Sin conexión con el servidor. Reintentando…'; } finally { busy = false; }
    }
    refresh(); setInterval(refresh, 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (audio && wantsSound) unlock(); refresh(); } });
})();
