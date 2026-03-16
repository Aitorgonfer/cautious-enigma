// Si la página se sirve desde Nginx (Docker), usamos ruta relativa → Nginx hace proxy a Flask.
// Si se abre como archivo local (file://), usamos localhost:5000 directamente.
const API_URL = window.location.protocol === 'file:'
    ? 'http://localhost:5000/api'
    : '/api';

// Iconos según el nombre del producto
const ICONS = {
    default: '📦',
    pocion: '🧪', pociones: '🧪', vida: '❤️‍🔥', mana: '💙', velocidad: '⚡',
    veneno: '☠️', fuego: '🔥', hielo: '❄️', curación: '💊',
    espada: '⚔️', escudo: '🛡️', arco: '🏹', hacha: '🪓', daga: '🗡️',
    armadura: '🦺', casco: '⛑️', bota: '👢', botas: '👢',
    pergamino: '📜', libro: '📚', mapa: '🗺️', llave: '🗝️',
    anillo: '💍', amuleto: '📿', gema: '💎', cristal: '🔮',
    oro: '🪙', moneda: '🪙',
};

function getIcon(nombre) {
    const lower = nombre.toLowerCase();
    for (const key in ICONS) {
        if (lower.includes(key)) return ICONS[key];
    }
    return ICONS.default;
}

// ─── INICIALIZACIÓN ────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    setupAuthForms();
    updateNav();
});

// ─── NAV Y SESIÓN ──────────────────────────────────────────────────────────────
function updateNav() {
    const user = JSON.parse(localStorage.getItem('user'));
    document.getElementById('nav-visitor').style.display = user ? 'none' : 'flex';
    document.getElementById('nav-user').style.display    = user ? 'flex' : 'none';
    document.getElementById('auth-section').style.display  = user ? 'none' : 'block';
    document.getElementById('shop-section').style.display  = user ? 'block' : 'none';

    if (user) {
        document.getElementById('user-status').innerHTML =
            `⚔️ <strong>${escapeHtml(user.username)}</strong>&nbsp;&nbsp;💰 <strong>${user.oro}</strong> oro`;
        loadProducts();
    }
}

function logout() {
    localStorage.removeItem('user');
    updateNav();
}

// ─── TABS ──────────────────────────────────────────────────────────────────────
function switchTab(tab) {
    ['shop', 'purchases', 'sell'].forEach(t => {
        document.getElementById(`tab-${t}`).style.display = t === tab ? 'block' : 'none';
    });

    // Actualizar botones activos
    document.querySelectorAll('.tab-btn').forEach((btn, i) => {
        btn.classList.toggle('active', ['shop','purchases','sell'][i] === tab);
    });

    if (tab === 'purchases') loadPurchases();
    if (tab === 'shop')      loadProducts();
}

// ─── AUTH FORMS ────────────────────────────────────────────────────────────────
function setupAuthForms() {
    const container = document.getElementById('auth-form-container');

    window.showLogin = () => {
        container.innerHTML = `
            <h2>Iniciar Sesión</h2>
            <form id="form-login" onsubmit="handleLogin(event)">
                <label>Nombre de Aventurero</label>
                <input type="text" id="log-user" placeholder="Tu nombre de batalla" autocomplete="username" required>
                <label>Contraseña</label>
                <input type="password" id="log-pass" placeholder="Contraseña secreta" autocomplete="current-password" required>
                <button type="submit">🗝️ Entrar a la Botica</button>
                <p class="auth-switch">¿Sin cuenta? <a href="#" onclick="showRegister()">Regístrate aquí</a></p>
            </form>`;
    };

    window.showRegister = () => {
        container.innerHTML = `
            <h2>Crear Aventurero</h2>
            <form id="form-register" onsubmit="handleRegister(event)">
                <label>Nombre de Aventurero</label>
                <input type="text" id="reg-user" placeholder="Tu nombre de batalla" autocomplete="username" required>
                <label>Contraseña</label>
                <input type="password" id="reg-pass" placeholder="Crea una contraseña" autocomplete="new-password" required>
                <label>Confirmar Contraseña</label>
                <input type="password" id="reg-pass2" placeholder="Repite la contraseña" autocomplete="new-password" required>
                <button type="submit">⚔️ Crear Aventurero</button>
                <p class="auth-switch">¿Ya tienes cuenta? <a href="#" onclick="showLogin()">Inicia sesión</a></p>
            </form>`;
    };

    document.getElementById('link-login').onclick    = e => { e.preventDefault(); showLogin(); };
    document.getElementById('link-register').onclick = e => { e.preventDefault(); showRegister(); };

    showLogin();
}

// ─── REGISTRO ──────────────────────────────────────────────────────────────────
async function handleRegister(e) {
    e.preventDefault();
    const username  = document.getElementById('reg-user').value.trim();
    const password  = document.getElementById('reg-pass').value;
    const password2 = document.getElementById('reg-pass2').value;

    if (password !== password2) return alert('⚠️ Las contraseñas no coinciden.');
    if (password.length < 4)    return alert('⚠️ La contraseña debe tener mínimo 4 caracteres.');
    if (!username)              return alert('⚠️ El nombre no puede estar vacío.');

    try {
        const res  = await fetch(`${API_URL}/register`, {
            method: 'POST', headers: {'Content-Type':'application/json'},
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (res.ok) { alert('✅ ¡Aventurero creado! Ahora inicia sesión.'); showLogin(); }
        else alert('❌ ' + (data.error ?? 'Error al registrar'));
    } catch { alert('🔴 Sin conexión con el servidor. ¿Está corriendo el backend?'); }
}

// ─── LOGIN ─────────────────────────────────────────────────────────────────────
async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('log-user').value.trim();
    const password = document.getElementById('log-pass').value;

    try {
        const res  = await fetch(`${API_URL}/login`, {
            method: 'POST', headers: {'Content-Type':'application/json'},
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (res.ok) {
            localStorage.setItem('user', JSON.stringify(data.user));
            updateNav();
        } else alert('❌ ' + (data.error ?? 'Credenciales incorrectas'));
    } catch { alert('🔴 Sin conexión con el servidor. ¿Está corriendo el backend?'); }
}

// ─── CATÁLOGO ──────────────────────────────────────────────────────────────────
async function loadProducts() {
    const list = document.getElementById('product-list');
    if (!list) return;
    list.innerHTML = '<p style="color:#888;text-align:center">Cargando objetos mágicos...</p>';

    try {
        const res      = await fetch(`${API_URL}/productos`);
        const products = await res.json();

        if (!products.length) {
            list.innerHTML = `<div class="empty-state">
                <div class="emoji">🏚️</div>
                <p>La tienda está vacía.<br>¡Sé el primero en poner algo a la venta!</p>
            </div>`;
            return;
        }

        list.innerHTML = products.map(p => `
            <div class="product-card">
                <div class="product-icon">${getIcon(p.nombre)}</div>
                <div class="product-body">
                    <div class="product-name">${escapeHtml(p.nombre)}</div>
                    <div class="product-desc">${escapeHtml(p.descripcion ?? 'Un objeto de poder desconocido.')}</div>
                    <div class="product-footer">
                        <span class="product-price">💰 ${p.precio} oro</span>
                        <button class="btn-buy" onclick="buyProduct(${p.id}, '${escapeHtml(p.nombre)}', ${p.precio})">
                            Comprar
                        </button>
                    </div>
                </div>
            </div>
        `).join('');
    } catch {
        list.innerHTML = '<p style="color:#e55;text-align:center">⚠️ No se puede conectar al servidor.</p>';
    }
}

// ─── COMPRAR ───────────────────────────────────────────────────────────────────
async function buyProduct(id, nombre, precio) {
    const user = JSON.parse(localStorage.getItem('user'));
    if (!user) return alert('Debes iniciar sesión primero.');

    if (user.oro < precio) {
        return alert(`❌ No tienes suficiente oro.\nNecesitas: ${precio} 💰 | Tienes: ${user.oro} 💰`);
    }

    if (!confirm(`¿Comprar "${nombre}" por ${precio} oro?`)) return;

    try {
        const res  = await fetch(`${API_URL}/comprar`, {
            method: 'POST', headers: {'Content-Type':'application/json'},
            body: JSON.stringify({ user_id: user.id, producto_id: id })
        });
        const data = await res.json();
        if (res.ok) {
            user.oro = data.nuevo_oro;
            localStorage.setItem('user', JSON.stringify(user));
            updateNav();
            alert(`✅ ${data.message}\n\nOro restante: ${data.nuevo_oro} 💰`);
        } else alert('❌ ' + data.error);
    } catch { alert('🔴 Error de conexión.'); }
}

// ─── MIS COMPRAS ───────────────────────────────────────────────────────────────
async function loadPurchases() {
    const user = JSON.parse(localStorage.getItem('user'));
    const list = document.getElementById('purchases-list');
    list.innerHTML = '<tr><td colspan="3" style="color:#888">Cargando...</td></tr>';

    try {
        const res  = await fetch(`${API_URL}/mis-compras/${user.id}`);
        const data = await res.json();
        list.innerHTML = data.length === 0
            ? '<tr><td colspan="3" style="color:#666;text-align:center">Tu inventario está vacío 🎒</td></tr>'
            : data.map(c => `
                <tr>
                    <td>${getIcon(c.nombre)} ${escapeHtml(c.nombre)}</td>
                    <td>💰 ${c.precio} oro</td>
                    <td>${new Date(c.fecha + 'Z').toLocaleString()}</td>
                </tr>`).join('');
    } catch { list.innerHTML = '<tr><td colspan="3" style="color:#e55">Error de conexión</td></tr>'; }
}

// ─── VENDER ────────────────────────────────────────────────────────────────────
async function handleSell(e) {
    e.preventDefault();
    const user       = JSON.parse(localStorage.getItem('user'));
    const nombre     = document.getElementById('sell-name').value.trim();
    const descripcion = document.getElementById('sell-desc').value.trim();
    const precio     = parseInt(document.getElementById('sell-price').value);

    if (!nombre || isNaN(precio) || precio <= 0) return alert('⚠️ Rellena todos los campos correctamente.');

    try {
        const res = await fetch(`${API_URL}/vender`, {
            method: 'POST', headers: {'Content-Type':'application/json'},
            body: JSON.stringify({ vendedor_id: user.id, nombre, descripcion, precio })
        });
        if (res.ok) {
            alert('✅ ¡Objeto publicado en la Botica!');
            e.target.reset();
            switchTab('shop');
        } else {
            const data = await res.json();
            alert('❌ ' + data.error);
        }
    } catch { alert('🔴 Error de conexión.'); }
}

// ─── UTILIDADES ────────────────────────────────────────────────────────────────
function escapeHtml(text) {
    if (!text) return '';
    return String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
