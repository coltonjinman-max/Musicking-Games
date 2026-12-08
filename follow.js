(() => {
    const countElement = document.getElementById('follow-count');
    const labelElement = document.getElementById('follow-label');
    const button = document.getElementById('follow-button');
    const visitorStorageKey = 'musicking-games-follow-id';

    if (!countElement || !labelElement || !button) return;

    let visitorId = null;
    let canFollow = false;
    let sessionOnly = false;
    const isValidVisitorId = value => typeof value === 'string'
        && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

    const createVisitorId = () => {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            return window.crypto.randomUUID();
        }

        const bytes = new Uint8Array(16);
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
            window.crypto.getRandomValues(bytes);
        } else {
            for (let index = 0; index < bytes.length; index += 1) {
                bytes[index] = Math.floor(Math.random() * 256);
            }
        }
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;

        const hex = [];
        for (let index = 0; index < bytes.length; index += 1) {
            hex.push(('0' + bytes[index].toString(16)).slice(-2));
        }
        return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10).join('')}`;
    };

    const getOrCreateStorageId = storage => {
        let storedId = storage.getItem(visitorStorageKey);
        if (!isValidVisitorId(storedId)) {
            storedId = createVisitorId();
            storage.setItem(visitorStorageKey, storedId);
            if (storage.getItem(visitorStorageKey) !== storedId) {
                throw new Error('Could not save the visitor ID.');
            }
        }
        return storedId;
    };

    const readCookieId = () => {
        const prefix = `${visitorStorageKey}=`;
        const cookie = document.cookie.split(';')
            .map(value => value.trim())
            .find(value => value.startsWith(prefix));
        return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : null;
    };

    const getOrCreateCookieId = () => {
        let storedId = readCookieId();
        if (!isValidVisitorId(storedId)) {
            storedId = createVisitorId();
            const isSecure = window.location.protocol === 'https:';
            document.cookie = `${visitorStorageKey}=${encodeURIComponent(storedId)}; Max-Age=31536000; Path=/; SameSite=${isSecure ? 'None' : 'Lax'}${isSecure ? '; Secure' : ''}`;
            if (readCookieId() !== storedId) {
                throw new Error('Could not save the visitor ID cookie.');
            }
        }
        return storedId;
    };

    try {
        visitorId = getOrCreateStorageId(window.localStorage);
    } catch (localStorageError) {
        try {
            visitorId = getOrCreateCookieId();
        } catch (cookieError) {
            try {
                visitorId = getOrCreateStorageId(window.sessionStorage);
                sessionOnly = true;
            } catch (sessionStorageError) {
                button.title = 'Enable browser storage to support this website.';
                button.textContent = 'Unavailable';
                button.disabled = true;
            }
        }
    }

    canFollow = Boolean(visitorId);
    if (sessionOnly) {
        button.title = 'Support may not persist after this browser session.';
    }

    const setCount = count => {
        countElement.textContent = new Intl.NumberFormat().format(count);
        labelElement.textContent = count === 1 ? 'supporter' : 'supporters';
    };

    const setState = ({ count, following }) => {
        setCount(count);
        if (!canFollow) return;

        button.disabled = false;
        button.textContent = following ? 'Supporting' : 'Support';
        button.setAttribute('aria-pressed', String(following));
        button.setAttribute(
            'aria-label',
            following ? 'Stop supporting Musicking Games' : 'Support Musicking Games'
        );
        button.title = sessionOnly
            ? 'Support may not persist after this browser session.'
            : (following ? 'Click to stop supporting this website.' : 'Support this website.');
    };

    const loadState = async () => {
        const endpoint = visitorId
            ? `/api/followers?visitorId=${encodeURIComponent(visitorId)}`
            : '/api/followers';
        const response = await fetch(endpoint, {
            cache: 'no-store',
            headers: { Accept: 'application/json' }
        });
        if (!response.ok) throw new Error('Could not load follower count.');
        setState(await response.json());
    };

    loadState().catch(() => {
        countElement.textContent = 'Unavailable';
        if (canFollow) {
            button.disabled = true;
            button.title = 'Supporter count is temporarily unavailable.';
        }
    });

    button.addEventListener('click', async () => {
        if (button.disabled) return;

        const wantsToFollow = button.getAttribute('aria-pressed') !== 'true';
        button.disabled = true;
        button.textContent = 'Saving…';

        try {
            const response = await fetch('/api/followers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ visitorId, following: wantsToFollow })
            });
            if (!response.ok) throw new Error('Could not update follow status.');
            setState(await response.json());
        } catch (error) {
            button.disabled = false;
            button.textContent = button.getAttribute('aria-pressed') === 'true' ? 'Supporting' : 'Support';
            button.title = 'Could not save your follow right now. Please try again.';
        }
    });

    window.setInterval(() => {
        loadState().catch(() => {});
    }, 60_000);

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') loadState().catch(() => {});
    });
})();
