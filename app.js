/* SuperGestión · prototipo funcional por etapas para Evaluación 3. */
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
  const orderKey = 'supergestion.orders.v1';
  const defaultProducts = [
    { id: 'P001', name: 'Arroz grado 1', category: 'Abarrotes', price: 1490, stock: 35, enabled: true },
    { id: 'P002', name: 'Leche entera 1 L', category: 'Lácteos', price: 1190, stock: 28, enabled: true },
    { id: 'P003', name: 'Aceite vegetal 900 ml', category: 'Abarrotes', price: 2590, stock: 18, enabled: true },
    { id: 'P004', name: 'Manzana roja kg', category: 'Frutas y verduras', price: 1890, stock: 22, enabled: true },
    { id: 'P005', name: 'Detergente líquido 1 L', category: 'Limpieza', price: 3290, stock: 12, enabled: true }
  ];
  let products = readProducts();
  let orders = readOrders();
  let orderRows = [];
  let orderDraft = null;
  let selectedOrderId = null;
  let editingOrderId = null;
  let orderNotice = '';
  let processingDecision = '';
  let processingDestination = '';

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
      return Array.isArray(saved)
        ? saved.map((item) => ({ ...item, enabled: item.enabled ?? item.active ?? true }))
        : defaultProducts.map((item) => ({ ...item }));
    } catch { return defaultProducts.map((item) => ({ ...item })); }
  }

  function saveProducts() {
    try { localStorage.setItem(productKey, JSON.stringify(products)); }
    catch { /* Los cambios continúan disponibles mientras esta pestaña permanezca abierta. */ }
  }

  function readOrders() {
    try {
      const saved = JSON.parse(localStorage.getItem(orderKey) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch { return []; }
  }

  function saveOrders() {
    try { localStorage.setItem(orderKey, JSON.stringify(orders)); }
    catch { /* Los pedidos quedan disponibles en memoria durante esta pestaña. */ }
  }

  function productCanBeOrdered(item) {
    return Boolean(item?.enabled) && Number(item.stock) > 0;
  }

  function money(value) {
    return `$${Number(value || 0).toLocaleString('es-CL')}`;
  }

  function lineProduct(row) {
    return products.find((item) => item.id === row.productId);
  }

  function lineTotal(row) {
    const product = lineProduct(row);
    return Number(row.quantity || 0) * Number(row.unitPrice ?? product?.price ?? 0);
  }

  function orderTotal(rows = orderRows) {
    return rows.reduce((sum, row) => sum + lineTotal(row), 0);
  }

  function updateOrderRowDisplay(index) {
    const rowElement = document.querySelector(`[data-order-row="${index}"]`);
    const row = orderRows[index];
    if (!rowElement || !row) return;
    const product = lineProduct(row);
    const price = row.unitPrice ?? product?.price ?? 0;
    const cells = rowElement.querySelectorAll('[data-order-value]');
    if (cells[0]) cells[0].textContent = money(price);
    if (cells[1]) cells[1].textContent = money(lineTotal(row));
    const total = document.querySelector('#order-total');
    if (total) total.textContent = money(orderTotal());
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
    if (session.role === 'admin') return ['products', 'processing', 'approval'].includes(target);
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
    if (target === 'orders-new' && !editingOrderId) {
      orderRows = Array.from({ length: 5 }, () => ({ productId: '', quantity: '', unitPrice: 0 }));
      orderDraft = {};
      orderNotice = '';
    }
    if (target === 'processing') {
      selectedOrderId = null;
      processingDecision = '';
      processingDestination = '';
      orderNotice = '';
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

  function saveOrder(form) {
    const customer = {
      name: String(form.get('fullname') || '').trim(),
      run: String(form.get('run') || '').trim().toUpperCase(),
      phone: String(form.get('phone') || '').trim(),
      email: String(form.get('email') || '').trim(),
      address: String(form.get('address') || '').trim()
    };
    orderDraft = customer;
    const runOk = /^\d{1,2}\.\d{3}\.\d{3}-[\dK]$/.test(customer.run);
    const phoneOk = /^\+56\d{9}$/.test(customer.phone);
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email);
    const chosenRows = orderRows.filter((row) => row.productId || row.quantity !== '');

    if (Object.values(customer).some((value) => !value) || !runOk || !phoneOk || !emailOk || !chosenRows.length) {
      orderNotice = 'Revisa los datos obligatorios, el RUN, el teléfono, el correo y el detalle del pedido.';
      render();
      return;
    }

    const invalidLine = chosenRows.find((row) => {
      const product = lineProduct(row);
      const quantity = Number(row.quantity);
      return !productCanBeOrdered(product) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100 || quantity > Number(product.stock);
    });
    if (invalidLine) {
      const product = lineProduct(invalidLine);
      orderNotice = product
        ? `La cantidad solicitada para ${product.name} supera el stock disponible o el producto está deshabilitado.`
        : 'Completa el producto y la cantidad de cada fila utilizada.';
      render();
      return;
    }

    const items = chosenRows.map((row) => {
      const product = lineProduct(row);
      return { productId: product.id, productName: product.name, quantity: Number(row.quantity), unitPrice: Number(product.price) };
    });
    const oldOrder = orders.find((item) => item.id === editingOrderId);
    const savedOrder = {
      id: oldOrder?.id || `PED-${String(Date.now()).slice(-6)}`,
      customer,
      items,
      total: items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
      status: oldOrder?.status || 'Ingresado',
      updatedAt: new Date().toISOString()
    };
    orders = oldOrder
      ? orders.map((item) => item.id === oldOrder.id ? savedOrder : item)
      : [...orders, savedOrder];
    saveOrders();
    editingOrderId = null;
    selectedOrderId = null;
    orderRows = [];
    orderDraft = null;
    orderNotice = oldOrder ? 'Pedido guardado con los cambios.' : 'Pedido guardado correctamente.';
    route = 'orders-list';
    render();
  }

  function editSelectedOrder() {
    const order = orders.find((item) => item.id === selectedOrderId);
    if (!order) return;
    editingOrderId = order.id;
    orderDraft = { ...order.customer };
    orderRows = order.items.map((item) => ({ productId: item.productId, quantity: String(item.quantity), unitPrice: Number(item.unitPrice) }));
    while (orderRows.length < 5) orderRows.push({ productId: '', quantity: '', unitPrice: 0 });
    orderNotice = '';
    route = 'orders-new';
    render();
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
        <td><span class="status ${productCanBeOrdered(item) ? '' : 'status-off'}">${productCanBeOrdered(item) ? 'Habilitado' : 'Deshabilitado'}</span></td>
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
            <div class="field"><label><input type="checkbox" name="enabled" checked> Habilitado para pedidos</label></div>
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

  function orderPage() {
    const editing = orders.find((item) => item.id === editingOrderId);
    const customer = orderDraft ?? editing?.customer ?? {};
    const rows = orderRows.map((row, index) => {
      const selectedProduct = lineProduct(row);
      const choices = products.filter(productCanBeOrdered);
      const selectedDisabled = selectedProduct && !productCanBeOrdered(selectedProduct);
      const options = [
        '<option value="">Selecciona un producto</option>',
        ...(selectedDisabled ? [`<option value="${escapeHtml(selectedProduct.id)}" selected disabled>${escapeHtml(selectedProduct.name)} (Deshabilitado)</option>`] : []),
        ...choices.map((item) => `<option value="${escapeHtml(item.id)}"${item.id === row.productId ? ' selected' : ''}>${escapeHtml(item.name)} — ${money(item.price)} · stock ${Number(item.stock)}</option>`)
      ].join('');
      return `<tr data-order-row="${index}">
        <td><label class="sr-only" for="order-quantity-${index}">Cantidad, fila ${index + 1}</label><input id="order-quantity-${index}" name="quantity" type="number" min="1" max="100" value="${escapeHtml(row.quantity || '')}" aria-label="Cantidad, fila ${index + 1}"></td>
        <td><label class="sr-only" for="order-product-${index}">Producto, fila ${index + 1}</label><select id="order-product-${index}" name="productId" aria-label="Producto, fila ${index + 1}">${options}</select></td>
        <td class="money" data-order-value>${money(row.unitPrice ?? selectedProduct?.price ?? 0)}</td><td class="money" data-order-value>${money(lineTotal(row))}</td>
      </tr>`;
    }).join('');
    return `
      <section aria-labelledby="page-title">
        <div class="page-intro"><h1 id="page-title" tabindex="-1">${editing ? 'Editar pedido' : 'Ingreso de pedidos'}</h1><p>Completa los datos del cliente y agrega los productos disponibles para registrar el pedido.</p></div>
        ${orderNotice ? `<div class="notice ${orderNotice.startsWith('Pedido guardado') ? 'notice-success' : 'notice-error'}" role="status">${escapeHtml(orderNotice)}</div>` : ''}
        <form id="order-form">
          <section class="panel" aria-labelledby="customer-title">
            <h2 id="customer-title">Datos del cliente</h2>
            <div class="grid">
              <div class="field"><label for="order-fullname">Nombre completo *</label><input id="order-fullname" name="fullname" maxlength="255" required value="${escapeHtml(customer.name || '')}"></div>
              <div class="field"><label for="order-run">RUN *</label><input id="order-run" name="run" placeholder="12.345.678-K" required value="${escapeHtml(customer.run || '')}"></div>
              <div class="field"><label for="order-phone">Teléfono *</label><input id="order-phone" name="phone" type="tel" placeholder="+56987654321" required value="${escapeHtml(customer.phone || '')}"></div>
              <div class="field"><label for="order-email">Correo electrónico *</label><input id="order-email" name="email" type="email" maxlength="255" placeholder="nombre@dominio.cl" required value="${escapeHtml(customer.email || '')}"></div>
              <div class="field"><label for="order-address">Dirección de entrega *</label><input id="order-address" name="address" maxlength="255" required value="${escapeHtml(customer.address || '')}"></div>
            </div>
          </section>
          <section class="panel" aria-labelledby="detail-title">
            <div class="panel-heading"><div><h2 id="detail-title">Detalle del pedido</h2><p class="muted">Solo puedes agregar productos habilitados con stock disponible.</p></div></div>
            <div class="table-tools"><button class="button button-secondary" type="button" data-action="add-order-row">+ Agregar fila</button><button class="button button-secondary" type="button" data-action="remove-order-row">Eliminar fila vacía</button></div>
            ${products.some(productCanBeOrdered) ? `<div class="table-wrap"><table><thead><tr><th scope="col">Cantidad</th><th scope="col">Producto</th><th scope="col">Valor unitario</th><th scope="col">Valor venta</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="empty-state">No hay productos habilitados con stock. El administrador debe actualizar el inventario para recibir pedidos.</div>'}
            <div class="total-line">Total: <span class="money" id="order-total">${money(orderTotal())}</span></div>
            <div class="button-row"><button class="button" type="submit">${editing ? 'Guardar cambios' : 'Guardar pedido'}</button><button class="button button-secondary" type="button" data-action="cancel-order">Volver al listado</button><span class="muted">Los campos con * son obligatorios.</span></div>
          </section>
        </form>
      </section>`;
  }

  function ordersPage() {
    const rows = orders.length ? orders.slice().reverse().map((item) => `
      <tr>
        <td class="check-cell"><input type="radio" name="selected-order" aria-label="Seleccionar pedido ${escapeHtml(item.id)}" value="${escapeHtml(item.id)}"${selectedOrderId === item.id ? ' checked' : ''}></td>
        <td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.customer.name)}</td><td>${escapeHtml(item.customer.email)}</td><td>${escapeHtml(item.customer.phone)}</td>
        <td class="money">${money(item.total)}</td><td><span class="status">${escapeHtml(item.status || 'Ingresado')}</span></td>
      </tr>`).join('') : '<tr><td colspan="7" class="empty-state">Todavía no hay pedidos ingresados.</td></tr>';
    return `
      <section aria-labelledby="page-title">
        <div class="page-intro"><h1 id="page-title" tabindex="-1">Pedidos ingresados</h1><p>Consulta, edita o elimina los pedidos registrados.</p></div>
        ${orderNotice ? `<div class="notice notice-success" role="status">${escapeHtml(orderNotice)}</div>` : ''}
        <section class="panel" aria-labelledby="orders-title"><div class="panel-heading"><div><h2 id="orders-title">Listado de pedidos</h2><p class="muted">${orders.length} pedido(s) registrado(s).</p></div><button type="button" class="button" data-route="orders-new">Ingresar pedido</button></div>
          <div class="table-wrap"><table><thead><tr><th scope="col">Seleccionar</th><th scope="col">Número pedido</th><th scope="col">Nombre completo</th><th scope="col">Correo</th><th scope="col">Teléfono</th><th scope="col">Total</th><th scope="col">Estado</th></tr></thead><tbody>${rows}</tbody></table></div>
          <div class="button-row"><button class="button button-secondary" type="button" data-action="edit-order"${selectedOrderId ? '' : ' disabled'}>Editar seleccionado</button><button class="button button-danger" type="button" data-action="delete-order"${selectedOrderId ? '' : ' disabled'}>Eliminar seleccionado</button></div>
        </section>
      </section>`;
  }

  function processingPage() {
    const pendingOrders = orders.filter((item) => !item.status || item.status === 'Ingresado');
    const processedOrders = orders.filter((item) => item.status && item.status !== 'Ingresado');
    const rows = (items, emptyMessage) => items.length ? items.slice().reverse().map((item) => `
      <tr>
        <td class="check-cell"><input type="radio" name="selected-processing-order" aria-label="Seleccionar pedido ${escapeHtml(item.id)}" value="${escapeHtml(item.id)}"${selectedOrderId === item.id ? ' checked' : ''}></td>
        <td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.customer.name)}</td><td>${escapeHtml(item.customer.email)}</td>
        <td class="money">${money(item.total)}</td><td><span class="status ${item.status === 'Procesado' ? 'status-processing' : 'status-pending'}">${escapeHtml(item.status || 'Ingresado')}</span></td>
      </tr>`).join('') : `<tr><td colspan="6" class="empty-state">${emptyMessage}</td></tr>`;
    return `
      <section aria-labelledby="page-title">
        <div class="page-intro"><h1 id="page-title" tabindex="-1">Procesamiento de pedidos</h1><p>Revisa los pedidos recibidos, registra el visto bueno y define a qué área se envían.</p></div>
        ${orderNotice ? `<div class="notice notice-success" role="status">${escapeHtml(orderNotice)}</div>` : ''}
        <section class="panel" aria-labelledby="pending-orders-title">
          <div class="panel-heading"><div><h2 id="pending-orders-title">Pedidos por revisar</h2><p class="muted">${pendingOrders.length} pedido(s) pendiente(s).</p></div></div>
          <div class="table-wrap"><table><thead><tr><th scope="col">Seleccionar</th><th scope="col">Número pedido</th><th scope="col">Cliente</th><th scope="col">Correo</th><th scope="col">Total</th><th scope="col">Estado</th></tr></thead><tbody>${rows(pendingOrders, 'No hay pedidos pendientes de procesamiento.')}</tbody></table></div>
          <div class="button-row"><button type="button" class="button" data-action="process-order"${selectedOrderId && pendingOrders.some((item) => item.id === selectedOrderId) ? '' : ' disabled'}>Procesar pedido</button></div>
        </section>
        <section class="panel" aria-labelledby="processed-orders-title"><div class="panel-heading"><div><h2 id="processed-orders-title">Pedidos procesados</h2><p class="muted">Historial de vistos buenos registrados.</p></div></div>
          <div class="table-wrap"><table><thead><tr><th scope="col">Número pedido</th><th scope="col">Cliente</th><th scope="col">Estado</th><th scope="col">Visto bueno</th><th scope="col">Enviar a</th></tr></thead><tbody>${processedOrders.length ? processedOrders.slice().reverse().map((item) => `<tr><td>${escapeHtml(item.id)}</td><td>${escapeHtml(item.customer.name)}</td><td><span class="status status-processing">${escapeHtml(item.status)}</span></td><td>${escapeHtml(item.approval || '—')}</td><td>${escapeHtml(item.destination || '—')}</td></tr>`).join('') : '<tr><td colspan="5" class="empty-state">Aún no hay pedidos procesados.</td></tr>'}</tbody></table></div>
        </section>
      </section>`;
  }

  function approvalPage() {
    const order = orders.find((item) => item.id === selectedOrderId);
    if (!order || (order.status && order.status !== 'Ingresado')) {
      route = 'processing';
      return processingPage();
    }
    const detailRows = order.items.map((item) => `<tr><td>${item.quantity}</td><td>${escapeHtml(item.productName)}</td><td class="money">${money(item.unitPrice)}</td><td class="money">${money(item.quantity * item.unitPrice)}</td></tr>`).join('');
    return `
      <section aria-labelledby="page-title">
        <div class="page-intro"><h1 id="page-title" tabindex="-1">Visto bueno del pedido</h1><p>Revisa los datos y el detalle antes de registrar el procesamiento.</p></div>
        <form id="processing-form" class="panel" novalidate>
          <div class="panel-heading"><div><h2>Pedido ${escapeHtml(order.id)}</h2><p class="muted">Los datos del cliente y del pedido se muestran solo para consulta.</p></div><span class="status status-pending">Pendiente</span></div>
          <section aria-labelledby="customer-review-title"><h2 id="customer-review-title">Datos del cliente</h2><div class="grid">
            <div class="field"><label for="review-name">Nombre completo</label><input id="review-name" value="${escapeHtml(order.customer.name)}" readonly></div>
            <div class="field"><label for="review-run">RUN</label><input id="review-run" value="${escapeHtml(order.customer.run)}" readonly></div>
            <div class="field"><label for="review-phone">Teléfono</label><input id="review-phone" value="${escapeHtml(order.customer.phone)}" readonly></div>
            <div class="field"><label for="review-email">Correo electrónico</label><input id="review-email" value="${escapeHtml(order.customer.email)}" readonly></div>
            <div class="field"><label for="review-address">Dirección</label><input id="review-address" value="${escapeHtml(order.customer.address)}" readonly></div>
            <div class="field"><label for="review-total">Total del pedido</label><input id="review-total" value="${money(order.total)}" readonly></div>
          </div></section>
          <section aria-labelledby="review-items-title"><h2 id="review-items-title">Detalle de productos</h2><div class="table-wrap"><table><thead><tr><th scope="col">Cantidad</th><th scope="col">Producto</th><th scope="col">Valor unitario</th><th scope="col">Valor venta</th></tr></thead><tbody>${detailRows}</tbody></table></div></section>
          <div class="grid" style="margin-top:20px">
            <div class="field"><label for="processing-approval">Visto bueno <span class="required-mark">*</span></label><select id="processing-approval" name="approval" required><option value="">Seleccione una opción</option><option value="Sí"${processingDecision === 'Sí' ? ' selected' : ''}>Sí</option><option value="No"${processingDecision === 'No' ? ' selected' : ''}>No</option><option value="Pendiente"${processingDecision === 'Pendiente' ? ' selected' : ''}>Pendiente</option></select></div>
            <div class="field"><label for="processing-destination">Enviar a <span class="required-mark">*</span></label><select id="processing-destination" name="destination"${processingDecision ? '' : ' disabled'} required><option value="">Seleccione un destino</option><option value="Producción"${processingDestination === 'Producción' ? ' selected' : ''}>Producción</option><option value="Bodega"${processingDestination === 'Bodega' ? ' selected' : ''}>Bodega</option></select></div>
          </div>
          <div class="button-row"><button type="button" class="button button-secondary" data-action="back-processing">Volver al listado</button><span class="button-spacer"></span><button type="submit" class="button button-success"${processingDecision && processingDestination ? '' : ' disabled'}>Registrar procesamiento</button><span class="muted">Selecciona el visto bueno y el destino para continuar.</span></div>
        </form>
      </section>`;
  }

  function render() {
    if (!canOpen(route)) route = session ? 'home' : 'login';
    let body = route === 'login' ? loginPage() : route === 'home' ? homePage() : route === 'products' ? productsPage() : route === 'orders-new' ? orderPage() : route === 'orders-list' ? ordersPage() : route === 'approval' ? approvalPage() : processingPage();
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
    if (action === 'process-order') {
      const order = orders.find((item) => item.id === selectedOrderId && (!item.status || item.status === 'Ingresado'));
      if (!order) {
        orderNotice = 'Selecciona un pedido pendiente antes de procesarlo.';
        render();
        return;
      }
      processingDecision = '';
      processingDestination = '';
      route = 'approval';
      render();
      document.querySelector('#page-title')?.focus();
      return;
    }
  });

  app.addEventListener('submit', (event) => {
    if (event.target.id === 'order-form') {
      event.preventDefault();
      saveOrder(new FormData(event.target));
      return;
    }
    if (event.target.id === 'processing-form') {
      event.preventDefault();
      if (!processingDecision || !processingDestination) {
        orderNotice = 'Selecciona el visto bueno y el destino antes de registrar el procesamiento.';
        render();
        return;
      }
      const order = orders.find((item) => item.id === selectedOrderId);
      if (!order) {
        route = 'processing';
        orderNotice = 'El pedido seleccionado ya no está disponible.';
        render();
        return;
      }
      const destination = processingDestination;
      orders = orders.map((item) => item.id === order.id ? {
        ...item,
        status: 'Procesado',
        approval: processingDecision,
        destination,
        processedAt: new Date().toISOString()
      } : item);
      saveOrders();
      selectedOrderId = null;
      processingDecision = '';
      processingDestination = '';
      orderNotice = `Pedido ${order.id} procesado y enviado a ${destination}.`;
      route = 'processing';
      render();
      return;
    }
    if (event.target.id === 'product-form') {
      event.preventDefault();
      const data = new FormData(event.target);
      const id = String(data.get('id') || '');
      const stock = Number(data.get('stock'));
      const record = { id: id || `P${String(Date.now()).slice(-6)}`, name: String(data.get('name') || '').trim(), category: String(data.get('category') || ''), price: Number(data.get('price')), stock, enabled: data.get('enabled') === 'on' && stock > 0 };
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
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'add-order-row') {
      orderRows.push({ productId: '', quantity: '', unitPrice: 0 });
      render();
      return;
    }
    if (action === 'remove-order-row') {
      const emptyIndex = orderRows.map((row) => !row.productId && row.quantity === '').lastIndexOf(true);
      if (emptyIndex < 0) orderNotice = 'Solo puedes eliminar una fila vacía.';
      else { orderRows.splice(emptyIndex, 1); orderNotice = ''; }
      render();
      return;
    }
    if (action === 'cancel-order') {
      editingOrderId = null;
      orderRows = [];
      orderDraft = null;
      orderNotice = '';
      route = 'orders-list';
      render();
      return;
    }
    if (action === 'edit-order') {
      editSelectedOrder();
      return;
    }
    if (action === 'delete-order') {
      const order = orders.find((item) => item.id === selectedOrderId);
      if (order && window.confirm(`¿Eliminar el pedido ${order.id} de ${order.customer.name}?`)) {
        orders = orders.filter((item) => item.id !== order.id);
        saveOrders();
        selectedOrderId = null;
        orderNotice = 'Pedido eliminado correctamente.';
        render();
      }
      return;
    }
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
      form.elements.enabled.checked = productCanBeOrdered(item);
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

  app.addEventListener('change', (event) => {
    if (event.target.name === 'selected-order') {
      selectedOrderId = event.target.value;
      render();
      return;
    }
    if (event.target.name === 'selected-processing-order') {
      selectedOrderId = event.target.value;
      render();
      return;
    }
    if (event.target.name === 'approval') {
      processingDecision = event.target.value;
      processingDestination = '';
      render();
      return;
    }
    if (event.target.name === 'destination') {
      processingDestination = event.target.value;
      render();
      return;
    }
    if (!event.target.closest('#order-form')) return;
    const row = event.target.closest('[data-order-row]');
    if (!row) return;
    const index = Number(row.dataset.orderRow);
    if (event.target.name === 'productId') {
      const product = products.find((item) => item.id === event.target.value);
      orderRows[index] = { ...orderRows[index], productId: product?.id || '', unitPrice: Number(product?.price || 0) };
      updateOrderRowDisplay(index);
    }
  });

  app.addEventListener('input', (event) => {
    if (!event.target.closest('#order-form')) return;
    const customerFields = { fullname: 'name', run: 'run', phone: 'phone', email: 'email', address: 'address' };
    if (customerFields[event.target.name]) {
      if (!orderDraft) orderDraft = { ...(orders.find((item) => item.id === editingOrderId)?.customer || {}) };
      orderDraft[customerFields[event.target.name]] = event.target.value;
      return;
    }
    if (event.target.name !== 'quantity') return;
    const rowElement = event.target.closest('[data-order-row]');
    if (!rowElement) return;
    const index = Number(rowElement.dataset.orderRow);
    orderRows[index] = { ...orderRows[index], quantity: event.target.value };
    updateOrderRowDisplay(index);
  });

  render();
})();






