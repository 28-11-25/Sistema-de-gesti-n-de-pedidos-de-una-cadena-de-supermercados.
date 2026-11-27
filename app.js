/* SuperGestión · primera etapa de Evaluación 3
 * Estructura común, acceso y separación de perfiles (RIU 1–3, 8–10).
 */
(() => {
  'use strict';

  const USERS = {
    admin: { password: '1234', name: 'Administrador', role: 'admin' },
    user: { password: '1234', name: 'Usuario', role: 'user' }
  };
  const LOCK_MS = 15 * 60 * 1000;
  const app = document.querySelector('#app');
  const sessionKey = 'supergestion.session.v1';
  const lockKey = 'supergestion.login-locks.v1';
  const productKey = 'supergestion.products.v1';
  const defaultProducts = [
    { id: 'P001', name: 'Arroz grado 1', category: 'Abarrotes', price: 1490, stock: 35, active: true },
    { id: 'P002', name: 'Leche entera 1 L', category: 'Lácteos', price: 1190, stock: 28, active: true },
    { id: 'P003', name: 'Aceite vegetal 900 ml', category: 'Abarrotes', price: 2590, stock: 18, active: true },
    { id: 'P004', name: 'Manzana roja kg', category: 'Frutas y verduras', price: 1890, stock: 22, active: true },
    { id: 'P005', name: 'Detergente  líquido 1 L', category: 'Limpieza', price: 3290, stock: 12, active: true }
  ];
  let products = readProducts();

  let session = readSession();
  let route = session ? 'home' : 'login';
  let loginError = '';

  const menus = {
    admin: [
      { label: 'Home', route: 'home' },
      { label: 'Productos', route: 'products' },
      { label: 'Procesamiento de Pedido', route: 'processing' }
    ],
    user: [
      { label: 'Home', route: 'home' },
      { label: 'Pedidos', route: 'orders-new' },
      { label: 'Pedido Ingresado', route: 'orders-list' }
    ]
  };

  function readSession() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
      return saved && USERS[saved.username] ? saved : null;
    } catch {
      return null;
    }
  }

  function readLocks() {
    try { return JSON.parse(localStorage.getItem(lockKey) || '{}'); }
    catch { return {}; }
  }

  function writeLocks(locks) {
    try { localStorage.setItem(lockKey, JSON.stringify(locks)); }
    catch { /* El control de acceso sigue funcionando durante esta pestaña. */ }
  }

  function readProducts() {
    try {
      const saved = JSON.parse(localStorage.getItem(productKey) || 'null');
      return Array.isArray(saved) ? saved : defaultProducts.map((item) => ({ ...item }));
    } catch { return defaultProducts.map((item) => ({ ...item })); }
  }

  function saveProducts() {
    try { localStorage.setItem(productKey, JSON.stringify(products)); }
    catch { /* Los cambios continúan disponibles mientras esta pestaña permanezca abierta. */ }
  }
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function currentMenu() {
    if (!session) return [{ label: 'Home', route: 'login' }];
    return menus[session.role];
  }

  function canOpen(target) {
    if (target === 'login') return !session;
    if (!session) return false;
    if (target === 'home') return true;
    if (session.role === 'admin') return ['products', 'processing'].includes(target);
    return ['orders-new', 'orders-list'].includes(target);
  }

  function go(target) {
    if (!canOpen(target)) {
      if (!session) {
        route = 'login';
        loginError = 'Inicia sesión para abrir esa vista.';
      } else {
        route = 'home';
        loginError = 'Tu perfil no tiene acceso a esa vista.';
      }
      render();
      return;
    }
    route = target;
    loginError = '';
    render();
  }

  function logOut() {
    session = null;
    try { sessionStorage.removeItem(sessionKey); } catch { /* Navegación de salida igualmente continúa. */ }
    route = 'login';
    loginError = 'La sesión se cerró correctamente.';
    render();
  }

  function signIn(form) {
    const username = String(form.get('username') || '').trim().toLowerCase();
    const password = String(form.get('password') || '');
    const locks = readLocks();
    const now = Date.now();
    const lock = locks[username];

    if (!username || !password) {
      loginError = 'Completa el usuario y la contraseña.';
      render();
      document.querySelector('#username')?.focus();
      return;
    }
    if (lock?.until > now) {
      const minutes = Math.ceil((lock.until - now) / 60000);
      loginError = `Cuenta bloqueada por intentos fallidos. Vuelve a intentar en ${minutes} minuto(s).`;
      render();
      return;
    }

    const user = USERS[username];
    if (!user) {
      const attempts = (lock?.attempts || 0) + 1;
      locks[username] = attempts >= 3
        ? { attempts: 0, until: now + LOCK_MS }
        : { attempts, until: 0 };
      writeLocks(locks);
      loginError = attempts >= 3
        ? 'Acceso bloqueado durante 15 minutos después de tres intentos fallidos.'
        : `Usuario no registrado. Intento ${attempts} de 3.`;
      render();
      document.querySelector('#username')?.focus();
      return;
    }
    if (user.password !== password) {
      const attempts = (lock?.attempts || 0) + 1;
      locks[username] = attempts >= 3
        ? { attempts: 0, until: now + LOCK_MS }
        : { attempts, until: 0 };
      writeLocks(locks);
      loginError = attempts >= 3
        ? 'Cuenta bloqueada durante 15 minutos después de tres intentos fallidos.'
        : `Contraseña incorrecta. Intento ${attempts} de 3.`;
      render();
      document.querySelector('#password')?.focus();
      return;
    }

    delete locks[username];
    writeLocks(locks);
    session = { username, name: user.name, role: user.role };
    try { sessionStorage.setItem(sessionKey, JSON.stringify(session)); }
    catch { /* La sesión se conserva en memoria si el navegador bloquea el almacenamiento. */ }
    route = 'home';
    loginError = '';
    render();
    document.querySelector('#page-title')?.focus();
  }

  function header() {
    const items = currentMenu();
    return `
      <a class="skip-link" href="#main-content">Saltar al contenido</a>
      <header class="site-header">
        <div class="header-inner">
          <div class="header-top">
            <a class="brand" href="#" data-route="${session ? 'home' : 'login'}" aria-label="SuperGestión, ir a Home">
              <span class="brand-mark" aria-hidden="true">S</span>
              <span>SUPER<em>GESTIÓN</em></span>
            </a>
            <div class="header-actions">
              ${session ? `<span class="profile-label">${escapeHtml(session.name)} · ${session.role === 'admin' ? 'Administrador' : 'Usuario'}</span>
                <button type="button" class="button button-outline button-small" data-action="logout">Cerrar sesión</button>` : ''}
            </div>
          </div>
          <nav class="primary-nav" aria-label="Navegación principal">
            ${items.map((item) => `<a href="#${item.route}" data-route="${item.route}"${route === item.route ? ' aria-current="page"' : ''}>${item.label}</a>`).join('')}
          </nav>
        </div>
      </header>`;
  }

  function footer() {
    return `
      <footer class="site-footer">
        <div class="footer-inner">
          <nav class="footer-links" aria-label="Enlaces del pie de página">
            ${currentMenu().map((item) => `<a href="#${item.route}" data-route="${item.route}">${item.label}</a>`).join('')}
            <a href="https://www.instagram.com/" target="_blank" rel="noreferrer">Instagram</a>
            <a href="https://www.facebook.com/" target="_blank" rel="noreferrer">Facebook</a>
          </nav>
          <small>© 2026 SuperGestión · Sistema de Gestión de Pedidos</small>
        </div>
      </footer>`;
  }

  function loginPage() {
    return `
      <section class="panel login-panel" aria-labelledby="page-title">
        <h1 id="page-title" tabindex="-1">Acceso al sistema</h1>
        <p class="muted">Ingresa tus credenciales para continuar.</p>
        ${loginError ? `<div class="notice ${loginError.includes('correctamente') ? 'notice-success' : 'notice-error'}" role="alert">${escapeHtml(loginError)}</div>` : ''}
        <form id="login-form" novalidate>
          <div class="field">
            <label for="username">Usuario <span class="required-mark" aria-hidden="true">*</span></label>
            <input id="username" name="username" type="text" autocomplete="username" maxlength="255" required aria-required="true">
          </div>
          <div class="field">
            <label for="password">Contraseña <span class="required-mark" aria-hidden="true">*</span></label>
            <input id="password" name="password" type="password" autocomplete="current-password" maxlength="255" required aria-required="true">
          </div>
          <div class="button-row"><button class="button" type="submit">Ingresar</button></div>
          <p class="credentials-hint">Credenciales de demostración: <strong>admin / 1234</strong> y <strong>user / 1234</strong>.</p>
        </form>
      </section>`;
  }

  function homePage() {
    const admin = session.role === 'admin';
    const cards = admin
      ? [
          { title: 'Productos', detail: 'Consulta y administra el inventario.', route: 'products' },
          { title: 'Procesamiento de Pedido', detail: 'Revisa pedidos y registra su visto bueno.', route: 'processing' }
        ]
      : [
          { title: 'Pedidos', detail: 'Registra un nuevo pedido de cliente.', route: 'orders-new' },
          { title: 'Pedido Ingresado', detail: 'Consulta los pedidos ya ingresados.', route: 'orders-list' }
        ];
    return `
      <section aria-labelledby="page-title">
        <div class="page-intro">
          <h1 id="page-title" tabindex="-1">Bienvenido ${escapeHtml(session.name)}</h1>
          <p>Panel principal · Perfil ${admin ? 'administrador' : 'usuario'}.</p>
        </div>
        <div class="welcome-cards">
          ${cards.map((card) => `<article class="welcome-card"><h2>${card.title}</h2><p class="muted">${card.detail}</p><button type="button" class="button" data-route="${card.route}">Abrir ${card.title}</button></article>`).join('')}
        </div>
      </section>`;
  }

  function productsPage() {
    const rows = products.length ? products.map((item) => `
      <tr>
        <td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.category)}</td>
        <td class="money">$${Number(item.price).toLocaleString('es-CL')}</td><td>${Number(item.stock)}</td>
        <td><span class="status ${item.active ? '' : 'status-off'}">${item.active ? 'Activo' : 'Inactivo'}</span></td>
        <td><button class="button button-secondary button-small" type="button" data-edit-product="${escapeHtml(item.id)}">Editar</button>
        <button class="button button-danger button-small" type="button" data-delete-product="${escapeHtml(item.id)}">Eliminar</button></td>
      </tr>`).join('') : '<tr><td colspan="7" class="empty-state">No hay productos registrados.</td></tr>';
    return `
      <section aria-labelledby="page-title">
        <div class="page-intro"><h1 id="page-title" tabindex="-1">Productos</h1><p>Administra el catálogo y el inventario disponible para los pedidos.</p></div>
        <section class="panel" aria-labelledby="product-form-title">
          <div class="panel-heading"><div><h2 id="product-form-title">Registrar producto</h2><p class="muted">Completa los datos obligatorios para guardar el producto.</p></div></div>
          <form id="product-form">
            <input type="hidden" name="id">
            <div class="grid">
              <div class="field"><label for="product-name">Nombre del producto *</label><input id="product-name" name="name" required maxlength="80"></div>
              <div class="field"><label for="product-category">Categoría *</label><select id="product-category" name="category" required><option value="">Selecciona una categoría</option><option>Abarrotes</option><option>Lácteos</option><option>Frutas y verduras</option><option>Bebidas</option><option>Limpieza</option><option>Otros</option></select></div>
              <div class="field"><label for="product-price">Precio unitario (CLP) *</label><input id="product-price" name="price" type="number" min="1" step="1" required></div>
              <div class="field"><label for="product-stock">Stock disponible *</label><input id="product-stock" name="stock" type="number" min="0" step="1" required></div>
            </div>
            <div class="field"><label><input type="checkbox" name="active" checked> Producto activo para pedidos</label></div>
            <div class="button-row"><button class="button" type="submit" id="product-submit">Guardar producto</button><button class="button button-secondary" type="reset" data-action="reset-product">Limpiar</button></div>
            <p id="product-feedback" class="notice" role="status" hidden></p>
          </form>
        </section>
        <section class="panel" aria-labelledby="product-list-title">
          <div class="panel-heading"><div><h2 id="product-list-title">Inventario registrado</h2><p class="muted">${products.length} producto(s) en el catálogo.</p></div></div>
          <div class="table-wrap"><table><thead><tr><th scope="col">Código</th><th scope="col">Producto</th><th scope="col">Categoría</th><th scope="col">Precio</th><th scope="col">Stock</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead><tbody>${rows}</tbody></table></div>
        </section>
      </section>`;
  }

  function placeholderPage() {
    const labels = { processing: 'Procesamiento de Pedido', 'orders-new': 'Pedidos', 'orders-list': 'Pedido Ingresado' };
    return `<section aria-labelledby="page-title"><div class="page-intro"><h1 id="page-title" tabindex="-1">${labels[route]}</h1><p>Esta vista se incorporará en la siguiente etapa de trabajo.</p></div><div class="panel"><p class="muted">La navegación por perfil ya está preparada. Las funciones de esta vista todavía no están implementadas.</p></div></section>`;
  }

  function render() {
    if (!canOpen(route)) route = session ? 'home' : 'login';
    let body = route === 'login' ? loginPage() : route === 'home' ? homePage() : route === 'products' ? productsPage() : placeholderPage();
    app.innerHTML = `${header()}<main id="main-content" tabindex="-1">${body}</main>${footer()}`;
  }

  app.addEventListener('click', (event) => {
    const routeLink = event.target.closest('[data-route]');
    if (routeLink) {
      event.preventDefault();
      go(routeLink.dataset.route);
      return;
    }
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'logout') logOut();
  });

  app.addEventListener('submit', (event) => {
    if (event.target.id === 'product-form') {
      event.preventDefault();
      const data = new FormData(event.target);
      const id = String(data.get('id') || '');
      const record = { id: id || `P${String(Date.now()).slice(-6)}`, name: String(data.get('name') || '').trim(), category: String(data.get('category') || ''), price: Number(data.get('price')), stock: Number(data.get('stock')), active: data.get('active') === 'on' };
      if (!record.name || !record.category || !Number.isInteger(record.price) || record.price < 1 || !Number.isInteger(record.stock) || record.stock < 0) return;
      if (id) products = products.map((item) => item.id === id ? record : item);
      else products.unshift(record);
      saveProducts();
      render();
      const feedback = document.querySelector('#product-feedback');
      if (feedback) { feedback.hidden = false; feedback.textContent = id ? 'Producto actualizado correctamente.' : 'Producto registrado correctamente.'; }
      return;
    }
    if (event.target.id !== 'login-form') return;
    event.preventDefault();
    signIn(new FormData(event.target));
  });

  app.addEventListener('click', (event) => {
    const editButton = event.target.closest('[data-edit-product]');
    if (editButton) {
      const item = products.find((product) => product.id === editButton.dataset.editProduct);
      if (!item) return;
      const form = document.querySelector('#product-form');
      form.elements.id.value = item.id;
      form.elements.name.value = item.name;
      form.elements.category.value = item.category;
      form.elements.price.value = item.price;
      form.elements.stock.value = item.stock;
      form.elements.active.checked = item.active;
      document.querySelector('#product-form-title').textContent = `Editar producto ${item.id}`;
      document.querySelector('#product-submit').textContent = 'Guardar cambios';
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.querySelector('#product-name').focus();
      return;
    }
    const deleteButton = event.target.closest('[data-delete-product]');
    if (deleteButton) {
      const item = products.find((product) => product.id === deleteButton.dataset.deleteProduct);
      if (item && window.confirm(`¿Eliminar ${item.name} del catálogo?`)) {
        products = products.filter((product) => product.id !== item.id);
        saveProducts();
        render();
      }
      return;
    }
    if (event.target.closest('[data-action="reset-product"]')) {
      window.setTimeout(() => {
        const title = document.querySelector('#product-form-title');
        if (title) title.textContent = 'Registrar producto';
        const submit = document.querySelector('#product-submit');
        if (submit) submit.textContent = 'Guardar producto';
      }, 0);
    }
  });

  render();
})();


