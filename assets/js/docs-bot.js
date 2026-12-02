// Docs bot: a chat window that answers questions by finding the right sections in Docs. No AI and no server:
// the first time it opens it fetches the Docs pages, splits them into sections (each heading or topic with an id)
// and searches them with MiniSearch (fuzzy, so small typos still match). An answer is the best few sections, each
// with the sentences that match best and a link straight to the section.
//
// Use: <script src="assets/js/docs-bot.js" data-docs-base="docs/" defer></script>
//   data-docs-base: the path from the page to the docs folder ("docs/" from the site root, "" on a Docs page).
(function docsBot() {
    const me = document.currentScript;
    const BASE = (me && me.dataset.docsBase) || '';
    // The pages to read come from the Docs menu (docs/docs-nav.js), so a new Docs page is found as soon as it is in
    // the menu. This list is only used if the menu can't be read
    const FALLBACK_PAGES = ['index', 'products', 'support', 'dch', 'dch-troubleshooting', 'dch-change-unit', 'dch-doremi', 'dch-gdc',
        'dch-p-settings', 'dch-internal-settings', 'cloud', 'cloud-how', 'cinegame', 'cinefun', 'programmatic', 'rewards',
        'rewards-pick-a-winner', 'commercial-qa', 'app', 'app-messages', 'app-legal'];
    const MINISEARCH = 'https://cdn.jsdelivr.net/npm/minisearch@7.1.0/dist/umd/index.min.js';
    // Everyday words people type, mapped to the words Docs uses
    const SYNONYMS = {
        sound: 'audio', black: 'display', screen: 'display', picture: 'display', resolution: 'display',
        login: 'access', password: 'access', account: 'access', signin: 'access',
        price: 'cpm', cost: 'cpm', booking: 'campaign', book: 'campaign', prize: 'reward', prizes: 'rewards',
        voucher: 'reward', winner: 'pick', box: 'dch', machine: 'dch', unit: 'dch', projector: 'dch',
        stuck: 'download', update: 'download', internet: 'network', wifi: 'network'
    };
    const STOP = new Set('a an and are as at be by can do does for from how i in is it my of on or the to what when where which who why with you your'.split(' '));

    // --- Look ---
    const style = document.createElement('style');
    style.textContent = `
        .dbot-btn { position: fixed; right: 20px; bottom: 20px; z-index: 55; display: flex; align-items: center; gap: 10px; padding: 12px 18px; border-radius: 999px; background: #3dc0c8; color: #000; font: 700 12px/1 "General Sans", system-ui, sans-serif; letter-spacing: 0.08em; text-transform: uppercase; box-shadow: 0 8px 24px rgba(0,0,0,0.35); transition: background-color 150ms, transform 150ms; }
        .dbot-btn[hidden] { display: none; }
        .dbot-btn:hover { background: #fff; transform: translateY(-2px); }
        .dbot-btn i { font-size: 15px; }
        .dbot { position: fixed; right: 20px; bottom: 20px; z-index: 56; width: min(400px, calc(100vw - 32px)); height: min(600px, calc(100vh - 40px)); display: flex; flex-direction: column; background: #1a1a1a; border: 1px solid #3a3a3a; border-radius: 18px; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,0.5); color: rgba(255,255,255,0.87); font-family: "General Sans", system-ui, sans-serif; opacity: 0; transform: translateY(16px); transition: opacity 200ms, transform 300ms cubic-bezier(0.16, 1, 0.3, 1); }
        .dbot[hidden] { display: none; }
        .dbot.is-open { opacity: 1; transform: none; }
        .dbot-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px; border-bottom: 1px solid #3a3a3a; background: #282828; }
        .dbot-head b { display: block; font-size: 14px; font-weight: 800; text-transform: uppercase; letter-spacing: -0.01em; color: #fff; }
        .dbot-head small { display: block; margin-top: 2px; font-size: 11px; color: #9ca3af; }
        .dbot-close { width: 32px; height: 32px; border-radius: 50%; color: #fff; transition: background-color 150ms; }
        .dbot-close:hover { background: rgba(255,255,255,0.1); }
        .dbot-log { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 12px; font-size: 14px; line-height: 1.5; }
        .dbot-msg { max-width: 88%; padding: 10px 14px; border-radius: 14px; }
        .dbot-msg--me { align-self: flex-end; background: #3dc0c8; color: #000; border-bottom-right-radius: 4px; }
        .dbot-msg--bot { align-self: flex-start; background: #282828; border: 1px solid #3a3a3a; border-bottom-left-radius: 4px; }
        .dbot-msg--bot p + p, .dbot-msg--bot p + a, .dbot-msg--bot a + a { margin-top: 8px; }
        .dbot-hit { display: block; padding: 10px 12px; border-radius: 10px; background: #1f1f1f; border: 1px solid #3a3a3a; transition: border-color 150ms; }
        .dbot-hit:hover { border-color: #3dc0c8; }
        .dbot-hit span { display: block; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #3dc0c8; }
        .dbot-hit strong { display: block; margin-top: 2px; font-size: 13px; color: #fff; }
        .dbot-hit em { display: block; margin-top: 4px; font-style: normal; font-size: 12px; color: #9ca3af; }
        .dbot-hit mark { background: none; color: #fece00; }
        .dbot-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
        .dbot-chips button { padding: 6px 10px; border-radius: 999px; border: 1px solid #3a3a3a; font-size: 12px; color: #fff; transition: border-color 150ms; }
        .dbot-chips button:hover { border-color: #3dc0c8; }
        .dbot-form { display: flex; gap: 8px; padding: 12px; border-top: 1px solid #3a3a3a; background: #282828; }
        .dbot-form input { flex: 1; min-width: 0; padding: 10px 12px; border-radius: 10px; border: 1px solid #3a3a3a; background: #1a1a1a; color: #fff; font-size: 14px; outline: none; }
        .dbot-form input:focus { border-color: #3dc0c8; }
        .dbot-form button { width: 42px; border-radius: 10px; background: #3dc0c8; color: #000; transition: background-color 150ms; }
        .dbot-form button:hover { background: #fff; }
        .dbot-typing { display: inline-flex; gap: 4px; }
        .dbot-typing i { width: 6px; height: 6px; border-radius: 50%; background: #9ca3af; animation: dbot-dot 1s infinite; }
        .dbot-typing i:nth-child(2) { animation-delay: 150ms; } .dbot-typing i:nth-child(3) { animation-delay: 300ms; }
        @keyframes dbot-dot { 0%, 60%, 100% { opacity: 0.3; } 30% { opacity: 1; } }
        /* Phones: the chat fills the visible screen (dvh leaves out the browser's toolbars, which 100vh counts on iPhone),
           clear of the notch and the home bar; the input is 16px so iPhone doesn't zoom in on it */
        @media (max-width: 640px) {
            .dbot { inset: 0; width: 100%; height: 100vh; height: 100dvh; border: 0; border-radius: 0; }
            .dbot-head { padding-top: calc(14px + env(safe-area-inset-top)); }
            .dbot-form { padding-bottom: calc(12px + env(safe-area-inset-bottom)); }
            .dbot-form input { font-size: 16px; }
            .dbot-msg { max-width: 92%; }
            .dbot-btn { right: 16px; bottom: calc(16px + env(safe-area-inset-bottom)); }
        }
        html.dbot-lock, html.dbot-lock body { overflow: hidden; }
    `;
    document.head.appendChild(style);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dbot-btn';
    btn.innerHTML = '<i class="fa-regular fa-comments" aria-hidden="true"></i> Ask the Docs';
    const box = document.createElement('div');
    box.className = 'dbot';
    box.hidden = true;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Ask the Docs');
    box.innerHTML = `
        <div class="dbot-head"><div><b>Ask the Docs</b><small>Finds the answer in Cinemataztic Docs</small></div>
            <button type="button" class="dbot-close" aria-label="Close"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>
        <div class="dbot-log" aria-live="polite"></div>
        <form class="dbot-form"><input type="text" placeholder="Ask a question…" aria-label="Your question" autocomplete="off">
            <button type="submit" aria-label="Send"><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button></form>`;
    document.body.append(btn, box);
    const log = box.querySelector('.dbot-log'), form = box.querySelector('form'), input = form.querySelector('input');

    const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function say(html, who = 'bot') {
        const m = document.createElement('div');
        m.className = `dbot-msg dbot-msg--${who}`;
        m.innerHTML = html;
        log.appendChild(m);
        log.scrollTop = log.scrollHeight;
        return m;
    }

    // --- The index: every heading or topic with an id is a section; its text runs until the next one ---
    let searchReady = null;
    function loadScript(src) {
        return new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
    }
    async function readPage(name) {
        const html = await (await fetch(`${BASE}${name}.html`, { cache: 'no-cache' })).text();
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const article = doc.querySelector('.docs-content') || doc.body;
        const pageTitle = (doc.title || name).replace(/\s*—\s*Cinemataztic Docs\s*$/, '');
        const isAnchor = el => el.id && (/^H[1-4]$/.test(el.tagName) || el.classList.contains('docs-topic'));
        // A topic's title is its bold line or first heading; without one, its id written out ("how-it-works" → "How it works")
        const titleOf = el => {
            const t = el.classList.contains('docs-topic') ? el.querySelector('strong, h3, h4') : el;
            if (t) return t.textContent.trim().replace(/\s+/g, ' ');
            const words = el.id.replace(/-+/g, ' ');
            return words.charAt(0).toUpperCase() + words.slice(1);
        };
        const sections = [];
        let current = { id: '', title: pageTitle, parts: [] }, heading = pageTitle;
        const walker = doc.createTreeWalker(article, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
            acceptNode: n => n.nodeType === 1 && /^(SCRIPT|STYLE|NAV|BUTTON)$/.test(n.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
        });
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (n.nodeType === 1) {
                if (isAnchor(n)) {
                    sections.push(current);
                    const title = titleOf(n);
                    if (/^H[1-3]$/.test(n.tagName)) heading = title;
                    current = { id: n.id, title, heading: n.classList.contains('docs-topic') ? heading : '', parts: [] };
                } else if (/^(P|LI|TD|TH|H[1-6]|DIV|BR)$/.test(n.tagName)) current.parts.push('\n');
                continue;
            }
            current.parts.push(n.nodeValue);
        }
        sections.push(current);
        return sections.map((s, i) => ({
            id: `${name}#${s.id || i}`, page: name, pageTitle, anchor: s.id, title: s.title, heading: s.heading || '',
            text: s.parts.join(' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim()
        })).filter(s => s.text.length > 20 || s.anchor);
    }
    // Every `file: "name.html"` in the Docs menu, in menu order
    async function pageList() {
        try {
            const menu = await (await fetch(`${BASE}docs-nav.js`, { cache: 'no-cache' })).text();
            const files = [...menu.matchAll(/file:\s*["']([\w-]+)\.html["']/g)].map(m => m[1]);
            if (files.length) return [...new Set(files)];
        } catch (e) { /* use the list below */ }
        return FALLBACK_PAGES;
    }
    function buildIndex() {
        if (searchReady) return searchReady;
        searchReady = (async () => {
            if (!window.MiniSearch) await loadScript(MINISEARCH);
            const pages = await Promise.all((await pageList()).map(p => readPage(p).catch(() => [])));
            const docs = pages.flat();
            const ms = new MiniSearch({
                fields: ['title', 'heading', 'pageTitle', 'text'],
                storeFields: ['page', 'pageTitle', 'anchor', 'title', 'heading', 'text'],
                searchOptions: { boost: { title: 3, heading: 1.5, pageTitle: 1.5 }, fuzzy: 0.2, prefix: true, combineWith: 'OR' }
            });
            ms.addAll(docs);
            return ms;
        })();
        return searchReady;
    }

    // --- Answering ---
    function terms(q) {
        const words = q.toLowerCase().match(/[a-zæøå0-9-]+/g) || [];
        const out = [];
        words.forEach(w => { if (!STOP.has(w)) { out.push(w); if (SYNONYMS[w]) out.push(SYNONYMS[w]); } });
        return [...new Set(out)];
    }
    // The one or two sentences of a section that match the question best
    function snippet(text, words) {
        const sentences = text.split(/(?<=[.!?:])\s+|\n+/).map(s => s.trim()).filter(s => s.length > 12);
        if (!sentences.length) return '';
        const score = s => words.reduce((n, w) => n + (s.toLowerCase().includes(w) ? 1 : 0), 0);
        const ranked = sentences.map((s, i) => ({ s, i, n: score(s) })).sort((a, b) => b.n - a.n || a.i - b.i);
        const pick = ranked.slice(0, 2).sort((a, b) => a.i - b.i).map(r => r.s).join(' ');
        let out = esc(pick.length > 260 ? pick.slice(0, 257) + '…' : pick);
        words.filter(w => w.length > 2).forEach(w => { out = out.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>'); });
        return out;
    }
    async function answer(q) {
        say(esc(q), 'me');
        const wait = say('<span class="dbot-typing"><i></i><i></i><i></i></span>');
        let ms;
        try { ms = await buildIndex(); } catch (e) { wait.innerHTML = 'Sorry, Docs could not be loaded just now. Try again in a moment.'; searchReady = null; return; }
        const words = terms(q);
        const hits = words.length ? ms.search(words.join(' ')).slice(0, 3) : [];
        if (!hits.length || hits[0].score < 2) {
            wait.innerHTML = `<p>I couldn't find that in Docs. Try other words, or <a href="https://support.cinemataztic.com" style="color:#3dc0c8;text-decoration:underline">contact technical support</a>.</p>`;
            return;
        }
        wait.innerHTML = `<p>${hits.length > 1 ? 'Here is what I found in Docs:' : 'This is in Docs:'}</p>` + hits.map(h => `
            <a class="dbot-hit" href="${BASE}${h.page}.html${h.anchor ? '#' + h.anchor : ''}">
                <span>${esc(h.pageTitle)}${h.heading && h.heading !== h.title && h.heading !== h.pageTitle ? ' · ' + esc(h.heading) : ''}</span>
                <strong>${esc(h.title)}</strong>
                ${snippet(h.text, words) ? `<em>${snippet(h.text, words)}</em>` : ''}
            </a>`).join('');
        log.scrollTop = log.scrollHeight;
    }

    // --- Open, close, ask ---
    const EXAMPLES = ['The game download is stuck', 'No audio from the DCH', 'How do I get access to the Cloud?', 'How do I pick a winner?'];
    let greeted = false;
    function open() {
        btn.hidden = true;
        box.hidden = false;
        requestAnimationFrame(() => box.classList.add('is-open'));
        if (!greeted) {
            greeted = true;
            const hi = say('<p>Hi! Ask me about the DCH, the Cloud, CineGame, rewards and more. I find the answer in Docs.</p><div class="dbot-chips"></div>');
            EXAMPLES.forEach(t => {
                const b = document.createElement('button');
                b.type = 'button'; b.textContent = t;
                b.addEventListener('click', () => answer(t));
                hi.querySelector('.dbot-chips').appendChild(b);
            });
            buildIndex().catch(() => { searchReady = null; });
        }
        // On phones the chat covers the page, so the page behind must not scroll; and the keyboard only opens
        // when the field is tapped (opening it straight away would hide the example questions)
        if (phone.matches) document.documentElement.classList.add('dbot-lock');
        if (window.matchMedia('(hover: hover)').matches) input.focus();
    }
    function close() {
        box.classList.remove('is-open');
        document.documentElement.classList.remove('dbot-lock');
        setTimeout(() => { box.hidden = true; btn.hidden = false; }, 200);
    }
    const phone = window.matchMedia('(max-width: 640px)');
    btn.addEventListener('click', open);
    box.querySelector('.dbot-close').addEventListener('click', close);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) close(); });
    form.addEventListener('submit', e => {
        e.preventDefault();
        const q = input.value.trim();
        if (!q) return;
        input.value = '';
        answer(q);
    });
})();
