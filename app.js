// ==========================================
// 1. CONFIGURATION & SETUP
// ==========================================
const EMAILJS_PUBLIC_KEY = '-ng7t6K-pJ64_vr5N';
const EMAILJS_SERVICE_ID = 'service_4vcdamo';
const EMAILJS_TEMPLATE_ID = 'template_HK';

emailjs.init(EMAILJS_PUBLIC_KEY);

let products = [];
let cart = [];
let isAdminMode = false;
const TAX_RATE = 0.08875;

// ==========================================
// 2. DOM ELEMENTS
// ==========================================
const productGrid = document.getElementById('productGrid');
const searchInput = document.getElementById('searchInput');
const categoryFilter = document.getElementById('categoryFilter');
const sortSelect = document.getElementById('sortSelect');
const adminSection = document.getElementById('adminSection');
const cartDrawer = document.getElementById('cartDrawer');

// ==========================================
// 3. FETCH & RENDER PRODUCTS FROM DATABASE
// ==========================================
async function fetchProducts() {
    try {
        const res = await fetch('api.php?action=get_products');
        products = await res.json();
        renderProducts();
    } catch (err) {
        console.error('Error loading products from database:', err);
    }
}

function renderProducts() {
    const query = searchInput.value.toLowerCase();
    const category = categoryFilter.value;
    const sortBy = sortSelect.value;

    let filtered = products.filter(p => {
        const matchesSearch = p.name.toLowerCase().includes(query) || p.description.toLowerCase().includes(query);
        const matchesCategory = category === 'ALL' || p.category === category;
        return matchesSearch && matchesCategory;
    });

    if (sortBy === 'price-asc') {
        filtered.sort((a, b) => parseFloat(a.price) - parseFloat(b.price));
    } else if (sortBy === 'price-desc') {
        filtered.sort((a, b) => parseFloat(b.price) - parseFloat(a.price));
    } else if (sortBy === 'stock-desc') {
        filtered.sort((a, b) => parseInt(b.stock) - parseInt(a.stock));
    }

    productGrid.innerHTML = filtered.map(product => {
        const stock = parseInt(product.stock);
        const price = parseFloat(product.price).toFixed(2);
        const isOut = stock <= 0;

        return `
            <div class="product-card">
                <img src="${product.image_url}" alt="${product.name}">
                <div class="card-body">
                    <span class="badge">${product.category}</span>
                    <h3>${product.name}</h3>
                    <p class="card-desc">${product.description}</p>
                    <div class="card-meta">
                        <span class="price">$${price}</span>
                        <span class="stock ${isOut ? 'out' : ''}">
                            ${isOut ? 'Out of Stock' : `${stock} in stock`}
                        </span>
                    </div>
                    <button class="btn-primary" onclick="addToCart(${product.id})" ${isOut ? 'disabled' : ''}>
                        ${isOut ? 'Sold Out' : 'Add to Cart'}
                    </button>
                    ${isAdminMode ? `<button class="btn-danger" onclick="deleteProduct(${product.id})">Delete Product</button>` : ''}
                </div>
            </div>
        `;
    }).join('');
}

// ==========================================
// 4. SHOPPING CART LOGIC
// ==========================================
function addToCart(productId) {
    const product = products.find(p => parseInt(p.id) === productId);
    if (!product || parseInt(product.stock) <= 0) return;

    const existing = cart.find(item => item.id === productId);
    if (existing) {
        if (existing.quantity < parseInt(product.stock)) {
            existing.quantity++;
        } else {
            alert('Cannot exceed available stock!');
        }
    } else {
        cart.push({
            id: productId,
            name: product.name,
            price: parseFloat(product.price),
            quantity: 1,
            maxStock: parseInt(product.stock)
        });
    }
    updateCartUI();
}

function updateQuantity(productId, delta) {
    const item = cart.find(i => i.id === productId);
    if (!item) return;

    item.quantity += delta;
    if (item.quantity <= 0) {
        cart = cart.filter(i => i.id !== productId);
    } else if (item.quantity > item.maxStock) {
        item.quantity = item.maxStock;
        alert('Maximum available stock reached.');
    }
    updateCartUI();
}

function updateCartUI() {
    const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    document.getElementById('cartCount').textContent = totalCount;

    const container = document.getElementById('cartItemsContainer');
    if (cart.length === 0) {
        container.innerHTML = '<p style="color:#64748b; text-align:center; margin-top:2rem;">Your cart is empty.</p>';
    } else {
        container.innerHTML = cart.map(item => `
            <div class="cart-item">
                <div>
                    <strong>${item.name}</strong><br>
                    <small>$${item.price.toFixed(2)} each</small>
                </div>
                <div class="qty-controls">
                    <button onclick="updateQuantity(${item.id}, -1)">-</button>
                    <span>${item.quantity}</span>
                    <button onclick="updateQuantity(${item.id}, 1)">+</button>
                </div>
            </div>
        `).join('');
    }

    const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const tax = subtotal * TAX_RATE;
    const total = subtotal + tax;

    document.getElementById('subtotalText').textContent = `$${subtotal.toFixed(2)}`;
    document.getElementById('taxText').textContent = `$${tax.toFixed(2)}`;
    document.getElementById('totalText').textContent = `$${total.toFixed(2)}`;
}

// ==========================================
// 5. CHECKOUT & EMAILJS NOTIFICATION
// ==========================================
document.getElementById('checkoutForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (cart.length === 0) {
        alert('Add at least one item to your cart before checking out.');
        return;
    }

    const customerName = document.getElementById('custName').value.trim();
    const customerEmail = document.getElementById('custEmail').value.trim();
    const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const total = (subtotal * (1 + TAX_RATE)).toFixed(2);
    const orderSummary = cart.map(i => `${i.name} (x${i.quantity}) - $${(i.price * i.quantity).toFixed(2)}`).join('\n');

    const checkoutBtn = document.getElementById('checkoutBtn');
    checkoutBtn.disabled = true;
    checkoutBtn.textContent = 'Processing...';

    try {
        const res = await fetch('api.php?action=checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                customer_name: customerName,
                customer_email: customerEmail,
                order_summary: orderSummary,
                total: total,
                cart: cart
            })
        });

        const result = await res.json();
        if (!result.success) {
            throw new Error(result.error || 'Checkout failed.');
        }

        // Send EmailJS notification
        await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
            customer_name: customerName,
            customer_email: customerEmail,
            order_details: orderSummary,
            total_amount: total
        });

        cart = [];
        updateCartUI();
        cartDrawer.classList.add('hidden');
        document.getElementById('checkoutForm').reset();
        await fetchProducts();

        document.getElementById('confirmationMessage').textContent =
            `Thank you, ${customerName}! Your order of $${total} has been placed and the store owner has been notified via email.`;
        document.getElementById('confirmationModal').classList.remove('hidden');

    } catch (err) {
        alert(err.message);
    } finally {
        checkoutBtn.disabled = false;
        checkoutBtn.textContent = 'Complete Purchase';
    }
});

// ==========================================
// 6. ADMIN & EVENT LISTENERS
// ==========================================
document.getElementById('toggleAdminBtn').addEventListener('click', () => {
    isAdminMode = !isAdminMode;
    adminSection.classList.toggle('hidden', !isAdminMode);
    renderProducts();
});

document.getElementById('addProductForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const newProduct = {
        name: document.getElementById('prodName').value.trim(),
        price: parseFloat(document.getElementById('prodPrice').value),
        stock: parseInt(document.getElementById('prodStock').value),
        category: document.getElementById('prodCategory').value,
        image_url: document.getElementById('prodImage').value.trim(),
        description: document.getElementById('prodDesc').value.trim()
    };

    await fetch('api.php?action=add_product', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newProduct)
    });

    e.target.reset();
    await fetchProducts();
});

async function deleteProduct(productId) {
    if (!confirm('Remove this product from inventory?')) return;
    await fetch('api.php?action=delete_product', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: productId })
    });
    await fetchProducts();
}

searchInput.addEventListener('input', renderProducts);
categoryFilter.addEventListener('change', renderProducts);
sortSelect.addEventListener('change', renderProducts);
document.getElementById('openCartBtn').addEventListener('click', () => cartDrawer.classList.remove('hidden'));
document.getElementById('closeCartBtn').addEventListener('click', () => cartDrawer.classList.add('hidden'));
document.getElementById('closeModalBtn').addEventListener('click', () => document.getElementById('confirmationModal').classList.add('hidden'));

fetchProducts();
updateCartUI();
