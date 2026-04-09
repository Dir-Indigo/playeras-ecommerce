console.log('App Script Started');

var SUPABASE_URL = 'https://zxbigqdvhvfgcwsxvguq.supabase.co';
var SUPABASE_KEY = 'sb_publishable_RYOohSYeGGBu-HwYL0hnBA_T3wET6lO';

var db;
var products = [];
var cart = JSON.parse(localStorage.getItem('tropical_cart')) || [];
var currentUser = null;

function init() {
    console.log('Init function called');
    try {
        if (typeof supabase === 'undefined') {
            console.error('Supabase library not found');
            return;
        }
        db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
        console.log('DB Client initialized');
        
        setupUI();
        loadData();
    } catch (err) {
        console.error('Initialization failed:', err);
    }
}

function setupUI() {
    console.log('Setting up UI');
    
    document.getElementById('goToHome').onclick = () => showView('home');
    document.getElementById('adminBtn').onclick = () => {
        if (currentUser) showView('adminDashboard');
        else showView('adminLogin');
    };
    document.getElementById('cartBtn').onclick = () => openModal('cart');
    document.getElementById('checkoutBtn').onclick = () => openModal('checkout');
    
    document.querySelectorAll('.close-modal').forEach(b => b.onclick = closeModal);
    document.getElementById('closeSuccess').onclick = closeModal;
    
    document.getElementById('searchInput').oninput = (e) => {
        const term = e.target.value.toLowerCase();
        const filtered = products.filter(p => p.nombre.toLowerCase().includes(term));
        renderProducts(filtered);
    };

    document.getElementById('loginForm').onsubmit = handleLogin;
    document.getElementById('checkoutForm').onsubmit = handleCheckout;
    document.getElementById('productForm').onsubmit = handleProductSubmit;

    document.getElementById('addNewBtn').onclick = () => {
        document.getElementById('productForm').reset();
        document.getElementById('prodId').value = '';
        document.getElementById('formTitle').innerText = 'Nueva Playera';
        openModal('productForm');
    };

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.onclick = () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
            btn.classList.add('active');
            document.getElementById(btn.dataset.tab).classList.remove('hidden');
        };
    });

    updateCartUI();
}

async function loadData() {
    console.log('Loading products...');
    try {
        const { data, error } = await db.from('productos').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        products = data || [];
        console.log('Products:', products.length);
        renderProducts(products);
        renderAdminProducts();
    } catch (err) {
        console.error('Data error:', err);
    }
}

function renderProducts(items) {
    const list = document.getElementById('productList');
    if (!list) return;
    list.innerHTML = '';
    items.forEach(p => {
        const div = document.createElement('div');
        div.className = 'product-card';
        div.innerHTML = `
            <img src="${p.imagen_url}" alt="${p.nombre}">
            <div class="product-info">
                <h3>${p.nombre}</h3>
                <p>${p.descripcion || ''}</p>
                <div class="price-row">
                    <span class="price">${p.precio} Bs.</span>
                    <button class="btn-primary" onclick="addToLocalCart('${p.id}')">Agregar</button>
                </div>
            </div>
        `;
        list.appendChild(div);
    });
}

function renderAdminProducts() {
    const tbody = document.querySelector('#productsTable tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    products.forEach(p => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><img src="${p.imagen_url}" width="40"></td>
            <td>${p.nombre}</td>
            <td>${p.precio} Bs.</td>
            <td>${p.stock}</td>
            <td>
                <button class="btn-secondary" onclick="editProduct('${p.id}')">✏️</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

async function fetchOrders() {
    const { data, error } = await db.from('pedidos').select('*').order('created_at', { ascending: false });
    if (error) return;
    const body = document.querySelector('#ordersTable tbody');
    if (!body) return;
    body.innerHTML = '';
    data.forEach(o => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>#${o.id.substring(0,5)}</td>
            <td>${o.cliente_nombre}</td>
            <td>${o.whatsapp}</td>
            <td>${o.total} Bs.</td>
            <td><span class="status-badge ${o.estado}">${o.estado}</span></td>
            <td><button onclick="markDelivered('${o.id}')">Hecho</button></td>
        `;
        body.appendChild(tr);
    });
}

window.addToLocalCart = (id) => {
    const p = products.find(x => x.id === id);
    if (!p) return;
    const item = cart.find(x => x.id === id);
    if (item) item.quantity++;
    else cart.push({ ...p, quantity: 1 });
    saveCart();
    updateCartUI();
};

window.changeQty = (id, delta) => {
    const i = cart.findIndex(x => x.id === id);
    if (i === -1) return;
    cart[i].quantity += delta;
    if (cart[i].quantity <= 0) cart.splice(i, 1);
    saveCart();
    updateCartUI();
};

window.editProduct = (id) => {
    const p = products.find(x => x.id === id);
    document.getElementById('prodId').value = p.id;
    document.getElementById('prodNombre').value = p.nombre;
    document.getElementById('prodDesc').value = p.descripcion;
    document.getElementById('prodPrecio').value = p.precio;
    document.getElementById('prodStock').value = p.stock;
    document.getElementById('prodImagen').value = p.imagen_url;
    document.getElementById('formTitle').innerText = 'Editar Playera';
    openModal('productForm');
};

window.markDelivered = async (id) => {
    await db.from('pedidos').update({ estado: 'entregado' }).eq('id', id);
    fetchOrders();
};

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPass').value;
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error) alert('Error: ' + error.message);
    else {
        currentUser = data.user;
        showView('adminDashboard');
        fetchOrders();
    }
}

async function handleCheckout(e) {
    e.preventDefault();
    const total = cart.reduce((s, i) => s + (i.precio * i.quantity), 0);
    const order = {
        cliente_nombre: document.getElementById('custName').value,
        whatsapp: document.getElementById('custWhatsApp').value,
        ciudad: document.getElementById('custCity').value,
        direccion: document.getElementById('custAddress').value,
        total: total
    };
    const { error } = await db.from('pedidos').insert([order]);
    if (error) alert(error.message);
    else {
        window.open(`https://wa.me/${order.whatsapp}?text=Nuevo+pedido`, '_blank');
        cart = [];
        saveCart();
        updateCartUI();
        openModal('success');
    }
}

async function handleProductSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('prodId').value;
    const payload = {
        nombre: document.getElementById('prodNombre').value,
        descripcion: document.getElementById('prodDesc').value,
        precio: parseFloat(document.getElementById('prodPrecio').value),
        stock: parseInt(document.getElementById('prodStock').value),
        imagen_url: document.getElementById('prodImagen').value
    };
    const { error } = id ? await db.from('productos').update(payload).eq('id', id) : await db.from('productos').insert([payload]);
    if (error) alert(error.message);
    else {
        closeModal();
        loadData();
    }
}

function showView(name) {
    document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
    const target = document.getElementById(name + 'View');
    if (target) target.classList.remove('hidden');
    window.scrollTo(0,0);
}

function openModal(name) {
    document.getElementById('modalOverlay').classList.remove('hidden');
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
    document.getElementById(name + 'Modal').classList.remove('hidden');
}

function closeModal() {
    document.getElementById('modalOverlay').classList.add('hidden');
}

function saveCart() { localStorage.setItem('tropical_cart', JSON.stringify(cart)); }

function updateCartUI() {
    const total = cart.reduce((s, i) => s + i.quantity, 0);
    document.getElementById('cartCount').innerText = total;
    const div = document.getElementById('cartItems');
    if (!div) return;
    div.innerHTML = '';
    let price = 0;
    cart.forEach(item => {
        price += item.precio * item.quantity;
        const row = document.createElement('div');
        row.style.marginBottom = '10px';
        row.innerHTML = `<strong>${item.nombre}</strong> x${item.quantity}`;
        div.appendChild(row);
    });
    document.getElementById('cartTotal').innerText = price.toFixed(2) + ' Bs.';
}

// Call init directly if script is at bottom
init();
