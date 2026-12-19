/* ---------- forms (join initiative + preorder, stored in Firestore) ---------- */
document.addEventListener('DOMContentLoaded', async function () {
    const joinForm = document.getElementById('join-form');
    const preorderForm = document.getElementById('preorder-form');
    if (!joinForm && !preorderForm) return;

    // prefill the product from ?product=... (set by the preorder page)
    const params = new URLSearchParams(window.location.search);
    const productSelect = document.getElementById('preorder-product');
    if (productSelect && params.get('product')) {
        productSelect.value = params.get('product');
    }

    let db, firestore;
    try {
        const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js");
        firestore = await import("https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js");
        const { firebaseConfig } = await import("./firebase-config.js");
        db = firestore.getFirestore(initializeApp(firebaseConfig));
    } catch (err) {
        console.error('Firebase did not load, forms will report an error on submit.', err);
    }

    function wire(form, collectionName, readFields, busyText) {
        if (!form) return;
        const status = form.querySelector('.form-status');
        const setStatus = (msg, cls) => {
            if (!status) return;
            status.textContent = msg;
            status.className = 'form-status ' + (cls || '');
        };
        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            const btn = form.querySelector('button[type="submit"]');
            const originalText = btn.textContent;
            btn.textContent = busyText;
            btn.disabled = true;
            setStatus('');
            try {
                if (!db) throw new Error('database unavailable');
                const data = readFields();
                data.timestamp = firestore.serverTimestamp();
                await firestore.addDoc(firestore.collection(db, collectionName), data);
                form.reset();
                setStatus('Thank you! We received your submission.', 'ok');
            } catch (err) {
                console.error(err);
                setStatus('Something went wrong. Please try again, or email contact@ovra.health.', 'err');
            } finally {
                btn.textContent = originalText;
                btn.disabled = false;
            }
        });
    }

    const val = id => document.getElementById(id).value.trim();

    wire(joinForm, 'initiative_signups', () => ({
        name: val('join-name'),
        phone: val('join-phone'),
        interest: val('join-interest'),
        note: val('join-note'),
        email: val('join-email')
    }), 'Sending...');

    wire(preorderForm, 'preorders', () => ({
        name: val('preorder-name'),
        email: val('preorder-email'),
        product: productSelect ? productSelect.value : '',
        quantity: parseInt(document.getElementById('preorder-quantity').value, 10) || 1,
        address: val('preorder-address')
    }), 'Processing...');
});

/* ---------- mobile menu ---------- */
document.addEventListener('DOMContentLoaded', function () {
    const btn = document.getElementById('mobile-menu-button');
    const menu = document.getElementById('mobile-menu');
    if (!btn || !menu) return;

    function closeMenu() {
        menu.classList.add('hidden');
        menu.classList.remove('translate-x-0');
        menu.classList.add('translate-x-full');
        document.body.style.overflow = '';
    }
    function openMenu() {
        menu.classList.remove('hidden');
        menu.classList.remove('translate-x-full');
        menu.classList.add('translate-x-0');
        document.body.style.overflow = 'hidden';
    }

    btn.addEventListener('click', function () {
        menu.classList.contains('hidden') ? openMenu() : closeMenu();
    });
    menu.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));

    if (!menu.querySelector('.mobile-menu-close')) {
        const closeBtn = document.createElement('button');
        closeBtn.className = 'mobile-menu-close absolute top-4 right-4 p-2 text-gray-800 hover:text-gray-600 transition-colors';
        closeBtn.setAttribute('aria-label', 'Close menu');
        closeBtn.innerHTML = `
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>`;
        closeBtn.addEventListener('click', closeMenu);
        menu.appendChild(closeBtn);
    }
});

/* ---------- homepage hero: reveal on first scroll ---------- */
(function () {
    const hero = document.querySelector('.hero-section');
    if (!hero) return;

    let fallbackId = null;
    const showHero = () => {
        if (hero.classList.contains('hero-section--in-view')) return;
        hero.classList.add('hero-section--in-view');
        detach();
    };
    const detach = () => {
        window.removeEventListener('scroll', onScroll, { passive: true });
        window.removeEventListener('wheel', showHero, { passive: true });
        window.removeEventListener('touchmove', showHero, { passive: true });
        window.removeEventListener('keydown', onKeyScroll);
        if (fallbackId) { clearTimeout(fallbackId); fallbackId = null; }
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        showHero();
        return;
    }

    const initialY = window.scrollY;
    function onScroll() { if (Math.abs(window.scrollY - initialY) > 2) showHero(); }
    function onKeyScroll(e) {
        const keys = ['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', ' ', 'Home', 'End'];
        if (keys.includes(e.key)) showHero();
    }
    requestAnimationFrame(() => requestAnimationFrame(() => {
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('wheel', showHero, { passive: true });
        window.addEventListener('touchmove', showHero, { passive: true });
        window.addEventListener('keydown', onKeyScroll);
        fallbackId = window.setTimeout(showHero, 12000);
    }));
})();

/* ---------- slideshow (homepage events preview) and carousels (programs) ---------- */
document.addEventListener('DOMContentLoaded', function () {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    document.querySelectorAll('[data-slider]').forEach(root => {
        const slides = Array.from(root.querySelectorAll('[data-slide]'));
        if (slides.length < 2) return;
        const dotsBox = root.querySelector('[data-dots]');
        const autoplay = root.hasAttribute('data-autoplay') && !reduceMotion;
        const interval = parseInt(root.getAttribute('data-autoplay'), 10) || 6000;
        let index = Math.max(0, slides.findIndex(s => s.classList.contains('is-active')));
        let timer = null;

        const dots = slides.map((_, i) => {
            if (!dotsBox) return null;
            const d = document.createElement('button');
            d.type = 'button';
            d.className = 'slide-dot';
            d.setAttribute('aria-label', 'Go to slide ' + (i + 1));
            d.addEventListener('click', () => { go(i); restart(); });
            dotsBox.appendChild(d);
            return d;
        });

        function go(i) {
            index = (i + slides.length) % slides.length;
            slides.forEach((s, n) => {
                s.classList.toggle('is-active', n === index);
                s.setAttribute('aria-hidden', n === index ? 'false' : 'true');
            });
            dots.forEach((d, n) => d && d.classList.toggle('is-active', n === index));
        }
        function restart() {
            if (!autoplay) return;
            clearInterval(timer);
            timer = setInterval(() => go(index + 1), interval);
        }
        const prev = root.querySelector('[data-prev]');
        const next = root.querySelector('[data-next]');
        if (prev) prev.addEventListener('click', () => { go(index - 1); restart(); });
        if (next) next.addEventListener('click', () => { go(index + 1); restart(); });
        root.addEventListener('keydown', e => {
            if (e.key === 'ArrowLeft') { go(index - 1); restart(); }
            if (e.key === 'ArrowRight') { go(index + 1); restart(); }
        });
        if (autoplay) {
            root.addEventListener('mouseenter', () => clearInterval(timer));
            root.addEventListener('mouseleave', restart);
            root.addEventListener('focusin', () => clearInterval(timer));
            root.addEventListener('focusout', restart);
        }
        go(index);
        restart();
    });
});

/* ---------- lightbox (afghan girls art gallery) ---------- */
document.addEventListener('DOMContentLoaded', function () {
    const box = document.getElementById('lightbox');
    if (!box) return;
    const img = box.querySelector('img');
    const count = box.querySelector('.lightbox-count');
    let group = [];
    let i = 0;
    let lastFocus = null;

    function show() {
        const item = group[i];
        img.src = item.getAttribute('data-full');
        img.alt = item.getAttribute('data-alt') || '';
        count.textContent = (i + 1) + ' / ' + group.length;
    }
    function open(trigger) {
        const name = trigger.getAttribute('data-lightbox');
        group = Array.from(document.querySelectorAll('[data-lightbox="' + name + '"]'));
        i = group.indexOf(trigger);
        lastFocus = trigger;
        show();
        box.classList.add('is-open');
        document.body.style.overflow = 'hidden';
        box.querySelector('.lightbox-close').focus();
    }
    function close() {
        box.classList.remove('is-open');
        document.body.style.overflow = '';
        img.removeAttribute('src');
        if (lastFocus) lastFocus.focus();
    }
    function step(d) { i = (i + d + group.length) % group.length; show(); }

    document.querySelectorAll('[data-lightbox]').forEach(t => t.addEventListener('click', () => open(t)));
    box.querySelector('.lightbox-close').addEventListener('click', close);
    box.querySelector('.lightbox-prev').addEventListener('click', () => step(-1));
    box.querySelector('.lightbox-next').addEventListener('click', () => step(1));
    box.addEventListener('click', e => { if (e.target === box) close(); });
    document.addEventListener('keydown', e => {
        if (!box.classList.contains('is-open')) return;
        if (e.key === 'Escape') close();
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
    });
});

/* ---------- pad prototype: highlight one layer at a time while scrolling ---------- */
document.addEventListener('DOMContentLoaded', function () {
    const root = document.querySelector('[data-pad-scroll]');
    if (!root) return;
    const figure = root.querySelector('.pad-figure');
    const steps = Array.from(root.querySelectorAll('.pad-step'));
    if (!figure || !steps.length) return;

    let current = -1;
    function activate(n) {
        if (n === current) return;
        current = n;
        steps.forEach((s, k) => s.classList.toggle('is-active', k === n));
        figure.style.setProperty('--top', steps[n].getAttribute('data-top') + '%');
        figure.style.setProperty('--h', steps[n].getAttribute('data-height') + '%');
    }
    function update() {
        const mid = window.innerHeight * (window.innerWidth < 900 ? 0.72 : 0.5);
        let best = 0, bestDist = Infinity;
        steps.forEach((s, k) => {
            const r = s.getBoundingClientRect();
            const d = Math.abs((r.top + r.bottom) / 2 - mid);
            if (d < bestDist) { bestDist = d; best = k; }
        });
        activate(best);
    }
    let ticking = false;
    window.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => { update(); ticking = false; });
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
});
