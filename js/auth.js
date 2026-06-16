/**
 * auth.js — Login, session handling, and app bootstrap
 */

var CartShareAuth = (function () {
  var loginView, dashboardView;

  function init() {
    loginView = document.getElementById('loginView');
    dashboardView = document.getElementById('dashboardView');

    CartShareRoom.rebuildRoomIndex();
    applyDarkMode(CartShareRoom.getAppSettings().darkMode);
    bindLoginEvents();
    bindDashboardEvents();

    var session = CartShareRoom.getSession();
    if (session && CartShareRoom.getRoom(session.roomCode)) {
      showDashboard();
    } else {
      showLogin();
    }
  }

  function bindLoginEvents() {
    document.getElementById('btnCreateRoom').addEventListener('click', handleCreateRoom);
    document.getElementById('btnJoinRoom').addEventListener('click', handleJoinRoom);

    document.getElementById('roomCodeInput').addEventListener('input', function (e) {
      e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    });

    // Enter key on form fields
    document.getElementById('loginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      handleCreateRoom();
    });
  }

  function bindDashboardEvents() {
    document.getElementById('btnLogout').addEventListener('click', handleLogout);
    document.getElementById('btnCopyCode').addEventListener('click', handleCopyCode);
    document.getElementById('btnDarkMode').addEventListener('click', toggleDarkMode);
  }

  function getUserName() {
    var input = document.getElementById('userName');
    var name = input.value.trim();

    if (!name) {
      input.classList.add('is-invalid');
      return null;
    }
    input.classList.remove('is-invalid');
    return name;
  }

  function showLoading(show) {
    var overlay = document.getElementById('loadingOverlay');
    if (show) {
      overlay.classList.remove('d-none');
    } else {
      overlay.classList.add('d-none');
    }
  }

  function handleCreateRoom() {
    var userName = getUserName();
    if (!userName) return;

    var codeInput = document.getElementById('roomCodeInput').value.trim().toUpperCase();

    showLoading(true);

    setTimeout(function () {
      var result;

      if (codeInput) {
        // User typed a code — try to join; if room doesn't exist, create with that code
        if (CartShareRoom.roomExists(codeInput)) {
          result = CartShareRoom.joinRoom(userName, codeInput);
        } else {
          result = createRoomWithCode(userName, codeInput);
        }
      } else {
        result = CartShareRoom.createRoom(userName);
      }

      showLoading(false);

      if (result.error) {
        CartShareUI.showToast(result.error, 'danger');
        return;
      }

      CartShareUI.showToast('Welcome, ' + userName + '! Room ' + result.session.roomCode + ' is ready.', 'success');
      showDashboard();
    }, 400);
  }

  function createRoomWithCode(userName, code) {
    var room = {
      code: code.toUpperCase(),
      createdAt: Date.now(),
      members: [],
      cart: [],
      activity: [],
      settings: { deliveryThreshold: 75 }
    };

    room.members.push({
      userName: userName,
      joinedAt: Date.now(),
      lastActive: Date.now()
    });

    CartShareRoom.logActivity(room, 'join', userName + ' created the room');
    CartShareRoom.saveRoom(room);

    var session = {
      userName: userName,
      roomCode: code.toUpperCase(),
      joinedAt: Date.now()
    };
    CartShareRoom.saveSession(session);

    return { session: session, room: room };
  }

  function handleJoinRoom() {
    var userName = getUserName();
    if (!userName) return;

    var code = document.getElementById('roomCodeInput').value.trim().toUpperCase();
    if (!code) {
      CartShareUI.showToast('Enter a room code to join an existing room.', 'warning');
      document.getElementById('roomCodeInput').focus();
      return;
    }

    if (!CartShareRoom.roomExists(code)) {
      CartShareUI.showToast(
        'Room "' + code + '" was not found. Use the exact code from the other tab and the same URL (e.g. http://localhost:5500).',
        'danger'
      );
      return;
    }

    showLoading(true);

    setTimeout(function () {
      var result = CartShareRoom.joinRoom(userName, code);
      showLoading(false);

      if (result.error) {
        CartShareUI.showToast(result.error, 'danger');
        return;
      }

      CartShareUI.showToast('Joined room ' + result.session.roomCode + '!', 'success');
      showDashboard();
    }, 400);
  }

  function handleLogout() {
    CartShareRoom.stopHeartbeat();
    CartShareRoom.clearSession();
    showLogin();
    CartShareUI.showToast('You left the room.', 'info');

    // Reset login form
    document.getElementById('roomCodeInput').value = '';
  }

  function handleCopyCode() {
    var session = CartShareRoom.getSession();
    if (!session) return;

    navigator.clipboard.writeText(session.roomCode).then(function () {
      CartShareUI.showToast('Room code copied!', 'success');
    }).catch(function () {
      // Fallback for older browsers
      var temp = document.createElement('input');
      temp.value = session.roomCode;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      CartShareUI.showToast('Room code copied!', 'success');
    });
  }

  function toggleDarkMode() {
    var settings = CartShareRoom.getAppSettings();
    settings.darkMode = !settings.darkMode;
    CartShareRoom.saveAppSettings(settings);
    applyDarkMode(settings.darkMode);
  }

  function applyDarkMode(enabled) {
    var icon = document.getElementById('darkModeIcon');
    if (enabled) {
      document.body.classList.add('dark-mode');
      if (icon) {
        icon.className = 'bi bi-sun';
      }
    } else {
      document.body.classList.remove('dark-mode');
      if (icon) {
        icon.className = 'bi bi-moon-stars';
      }
    }
  }

  function showLogin() {
    loginView.classList.remove('d-none');
    dashboardView.classList.add('d-none');
    CartShareRoom.stopHeartbeat();
  }

  function showDashboard() {
    var session = CartShareRoom.getSession();
    if (!session || !CartShareRoom.getRoom(session.roomCode)) {
      CartShareRoom.clearSession();
      showLogin();
      CartShareUI.showToast('Your room session expired. Please join again.', 'warning');
      return;
    }

    loginView.classList.add('d-none');
    dashboardView.classList.remove('d-none');

    document.getElementById('displayRoomCode').textContent = session.roomCode;

    CartShareRoom.startHeartbeat();
    CartShareCart.init();
    CartShareRoom.initStorageListener(function () {
      CartShareCart.refresh();
    });
    CartShareCart.refresh();
  }

  return {
    init: init,
    showLogin: showLogin,
    showDashboard: showDashboard
  };
})();
