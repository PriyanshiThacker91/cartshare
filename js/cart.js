/**
 * cart.js — Cart CRUD, activity log rendering, delivery threshold,
 * search/sort, and shared UI helpers (toasts).
 */

var CartShareUI = (function () {
  function showToast(message, type) {
    type = type || 'info';
    var container = document.getElementById('toastContainer');
    var id = 'toast_' + Date.now();

    var bgClass = {
      success: 'text-bg-success',
      danger: 'text-bg-danger',
      warning: 'text-bg-warning',
      info: 'text-bg-primary'
    }[type] || 'text-bg-primary';

    var html =
      '<div id="' + id + '" class="toast align-items-center ' + bgClass + ' border-0" role="alert">' +
        '<div class="d-flex">' +
          '<div class="toast-body">' + escapeHtml(message) + '</div>' +
          '<button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>' +
        '</div>' +
      '</div>';

    container.insertAdjacentHTML('beforeend', html);
    var el = document.getElementById(id);
    var toast = new bootstrap.Toast(el, { delay: 3000 });
    toast.show();
    el.addEventListener('hidden.bs.toast', function () {
      el.remove();
    });
  }

  function escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function formatMoney(amount) {
    return '$' + amount.toFixed(2);
  }

  function formatTime(timestamp) {
    var d = new Date(timestamp);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function formatDateTime(timestamp) {
    var d = new Date(timestamp);
    return d.toLocaleString();
  }

  return {
    showToast: showToast,
    escapeHtml: escapeHtml,
    formatMoney: formatMoney,
    formatTime: formatTime,
    formatDateTime: formatDateTime
  };
})();

var CartShareCart = (function () {
  var editModal;
  var searchQuery = '';
  var sortBy = 'newest';
  var initialized = false;

  function init() {
    if (initialized) return;
    initialized = true;

    document.getElementById('addItemForm').addEventListener('submit', handleAddItem);
    document.getElementById('editItemForm').addEventListener('submit', handleEditItem);
    document.getElementById('searchItems').addEventListener('input', function (e) {
      searchQuery = e.target.value.toLowerCase();
      renderCart();
    });
    document.getElementById('sortItems').addEventListener('change', function (e) {
      sortBy = e.target.value;
      renderCart();
    });
    document.getElementById('btnSaveThreshold').addEventListener('click', handleSaveThreshold);
    document.getElementById('deliveryThreshold').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSaveThreshold();
      }
    });
    document.getElementById('btnPrintReceipt').addEventListener('click', function () {
      CartShareReceipt.print();
    });
  }

  function generateId() {
    return 'item_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  }

  function handleAddItem(e) {
    e.preventDefault();

    var name = document.getElementById('itemName').value.trim();
    var qty = parseInt(document.getElementById('itemQty').value, 10);
    var price = parseFloat(document.getElementById('itemPrice').value);

    if (!name || qty < 1 || !price || price <= 0) {
      CartShareUI.showToast('Please fill in all item fields correctly.', 'warning');
      return;
    }

    var session = CartShareRoom.getSession();

    CartShareRoom.updateCurrentRoom(function (room) {
      var item = {
        id: generateId(),
        name: name,
        quantity: qty,
        price: price,
        addedBy: session.userName,
        timestamp: Date.now()
      };
      room.cart.push(item);
      CartShareRoom.logActivity(room, 'add', session.userName + ' added "' + name + '" (x' + qty + ')');
    });

    document.getElementById('addItemForm').reset();
    document.getElementById('itemQty').value = '1';
    CartShareUI.showToast('"' + name + '" added to cart.', 'success');
    refresh();
  }

  function handleEditItem(e) {
    e.preventDefault();

    var id = document.getElementById('editItemId').value;
    var name = document.getElementById('editItemName').value.trim();
    var qty = parseInt(document.getElementById('editItemQty').value, 10);
    var price = parseFloat(document.getElementById('editItemPrice').value);
    var session = CartShareRoom.getSession();

    if (!name || qty < 1 || !price || price <= 0) return;

    CartShareRoom.updateCurrentRoom(function (room) {
      var item = room.cart.find(function (i) { return i.id === id; });
      if (!item) return;

      var oldName = item.name;
      item.name = name;
      item.quantity = qty;
      item.price = price;
      item.editedAt = Date.now();

      CartShareRoom.logActivity(room, 'edit', session.userName + ' edited "' + oldName + '" → "' + name + '"');
    });

    getEditModal().hide();
    CartShareUI.showToast('Item updated.', 'success');
    refresh();
  }

  function getEditModal() {
    if (!editModal) {
      editModal = new bootstrap.Modal(document.getElementById('editItemModal'));
    }
    return editModal;
  }

  function openEditModal(itemId) {
    var room = CartShareRoom.getCurrentRoom();
    if (!room) return;

    var item = room.cart.find(function (i) { return i.id === itemId; });
    if (!item) return;

    document.getElementById('editItemId').value = item.id;
    document.getElementById('editItemName').value = item.name;
    document.getElementById('editItemQty').value = item.quantity;
    document.getElementById('editItemPrice').value = item.price;
    getEditModal().show();
  }

  function deleteItem(itemId) {
    var session = CartShareRoom.getSession();

    CartShareRoom.updateCurrentRoom(function (room) {
      var idx = room.cart.findIndex(function (i) { return i.id === itemId; });
      if (idx === -1) return;

      var removed = room.cart.splice(idx, 1)[0];
      CartShareRoom.logActivity(room, 'delete', session.userName + ' removed "' + removed.name + '"');
    });

    CartShareUI.showToast('Item removed.', 'info');
    refresh();
  }

  function updateQuantity(itemId, delta) {
    var session = CartShareRoom.getSession();

    CartShareRoom.updateCurrentRoom(function (room) {
      var item = room.cart.find(function (i) { return i.id === itemId; });
      if (!item) return;

      var oldQty = item.quantity;
      item.quantity += delta;

      if (item.quantity <= 0) {
        room.cart = room.cart.filter(function (i) { return i.id !== itemId; });
        CartShareRoom.logActivity(room, 'delete', session.userName + ' removed "' + item.name + '" (qty reached 0)');
      } else {
        CartShareRoom.logActivity(room, 'qty', session.userName + ' changed "' + item.name + '" qty: ' + oldQty + ' → ' + item.quantity);
      }
    });

    refresh();
  }

  function handleSaveThreshold() {
    var val = parseFloat(document.getElementById('deliveryThreshold').value);
    if (!val || val < 1) {
      CartShareUI.showToast('Enter a valid threshold amount.', 'warning');
      return;
    }

    var session = CartShareRoom.getSession();

    CartShareRoom.updateCurrentRoom(function (room) {
      room.settings.deliveryThreshold = val;
      CartShareRoom.logActivity(room, 'settings', session.userName + ' set free delivery threshold to ' + CartShareUI.formatMoney(val));
    });

    CartShareUI.showToast('Delivery threshold saved.', 'success');
    refresh();
  }

  function calcTotal(cart) {
    return cart.reduce(function (sum, item) {
      return sum + (item.price * item.quantity);
    }, 0);
  }

  function filterAndSort(cart) {
    var list = cart.slice();

    if (searchQuery) {
      list = list.filter(function (item) {
        return item.name.toLowerCase().includes(searchQuery) ||
               item.addedBy.toLowerCase().includes(searchQuery);
      });
    }

    list.sort(function (a, b) {
      switch (sortBy) {
        case 'name-asc': return a.name.localeCompare(b.name);
        case 'name-desc': return b.name.localeCompare(a.name);
        case 'price-asc': return (a.price * a.quantity) - (b.price * b.quantity);
        case 'price-desc': return (b.price * b.quantity) - (a.price * a.quantity);
        default: return b.timestamp - a.timestamp;
      }
    });

    return list;
  }

  function renderCart() {
    var room = CartShareRoom.getCurrentRoom();
    var cartList = document.getElementById('cartList');
    var emptyCart = document.getElementById('emptyCart');

    if (!room) return;

    var items = filterAndSort(room.cart);
    var total = calcTotal(room.cart);

    document.getElementById('itemCountBadge').textContent = room.cart.length + ' item' + (room.cart.length !== 1 ? 's' : '');
    document.getElementById('cartTotal').textContent = CartShareUI.formatMoney(total);

    if (room.cart.length === 0) {
      cartList.innerHTML = '';
      emptyCart.classList.remove('d-none');
      return;
    }

    emptyCart.classList.add('d-none');

    if (items.length === 0) {
      cartList.innerHTML = '<p class="text-muted text-center py-3">No items match your search.</p>';
      return;
    }

    cartList.innerHTML = items.map(function (item) {
      var lineTotal = item.price * item.quantity;
      return (
        '<div class="cart-item" data-id="' + item.id + '">' +
          '<div class="cart-item-info">' +
            '<h4>' + CartShareUI.escapeHtml(item.name) + '</h4>' +
            '<div class="cart-item-meta">' +
              '<span><i class="bi bi-person"></i>' + CartShareUI.escapeHtml(item.addedBy) + '</span>' +
              '<span><i class="bi bi-clock"></i>' + CartShareUI.formatTime(item.timestamp) + '</span>' +
              '<span><i class="bi bi-tag"></i>' + CartShareUI.formatMoney(item.price) + ' each</span>' +
            '</div>' +
          '</div>' +
          '<div class="cart-item-price">' + CartShareUI.formatMoney(lineTotal) + '</div>' +
          '<div class="cart-item-actions">' +
            '<div class="qty-control">' +
              '<button class="btn btn-outline-secondary btn-sm qty-minus" data-id="' + item.id + '"><i class="bi bi-dash"></i></button>' +
              '<span>' + item.quantity + '</span>' +
              '<button class="btn btn-outline-secondary btn-sm qty-plus" data-id="' + item.id + '"><i class="bi bi-plus"></i></button>' +
            '</div>' +
            '<button class="btn btn-outline-primary btn-sm btn-edit" data-id="' + item.id + '"><i class="bi bi-pencil"></i> Edit</button>' +
            '<button class="btn btn-outline-danger btn-sm btn-delete" data-id="' + item.id + '"><i class="bi bi-trash"></i> Delete</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    // Event delegation for cart buttons
    cartList.querySelectorAll('.qty-minus').forEach(function (btn) {
      btn.addEventListener('click', function () { updateQuantity(btn.dataset.id, -1); });
    });
    cartList.querySelectorAll('.qty-plus').forEach(function (btn) {
      btn.addEventListener('click', function () { updateQuantity(btn.dataset.id, 1); });
    });
    cartList.querySelectorAll('.btn-edit').forEach(function (btn) {
      btn.addEventListener('click', function () { openEditModal(btn.dataset.id); });
    });
    cartList.querySelectorAll('.btn-delete').forEach(function (btn) {
      btn.addEventListener('click', function () { deleteItem(btn.dataset.id); });
    });
  }

  function renderActivity() {
    var room = CartShareRoom.getCurrentRoom();
    var logEl = document.getElementById('activityLog');
    var emptyEl = document.getElementById('emptyActivity');

    if (!room) return;

    if (room.activity.length === 0) {
      logEl.innerHTML = '';
      emptyEl.classList.remove('d-none');
      return;
    }

    emptyEl.classList.add('d-none');

    logEl.innerHTML = room.activity.map(function (entry) {
      return (
        '<div class="activity-entry type-' + entry.type + '">' +
          '<span class="act-time">' + CartShareUI.formatTime(entry.timestamp) + '</span>' +
          '<span class="act-msg">' + CartShareUI.escapeHtml(entry.message) + '</span>' +
        '</div>'
      );
    }).join('');
  }

  function renderDelivery() {
    var room = CartShareRoom.getCurrentRoom();
    if (!room) return;

    var threshold = room.settings.deliveryThreshold || 75;
    var total = calcTotal(room.cart);
    var progress = Math.min((total / threshold) * 100, 100);
    var remaining = Math.max(threshold - total, 0);

    document.getElementById('deliveryThreshold').value = threshold;

    var bar = document.getElementById('deliveryProgressBar');
    var progressEl = document.getElementById('deliveryProgress');
    bar.style.width = progress + '%';
    if (progressEl) {
      progressEl.setAttribute('aria-valuenow', Math.round(progress));
    }

    var status = document.getElementById('deliveryStatus');
    if (total >= threshold) {
      status.textContent = 'Free delivery unlocked!';
      status.classList.add('unlocked');
    } else {
      status.textContent = CartShareUI.formatMoney(remaining) + ' more for free delivery';
      status.classList.remove('unlocked');
    }
  }

  function renderMembers() {
    var room = CartShareRoom.getCurrentRoom();
    if (!room) return;

    var count = CartShareRoom.getActiveMemberCount(room);
    // At least show 1 if current user is in the room
    if (count < 1) count = 1;
    document.getElementById('memberCountNum').textContent = count;
  }

  function refresh() {
    renderCart();
    renderActivity();
    renderDelivery();
    renderMembers();
  }

  return {
    init: init,
    refresh: refresh,
    calcTotal: calcTotal
  };
})();
