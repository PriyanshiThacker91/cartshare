/**
 * room.js — Room data management & cross-tab sync
 * Handles room creation, isolated storage per room code,
 * and the storage event listener for tab collaboration.
 */

var CartShareRoom = (function () {
  var SESSION_KEY = 'cartshare_session';
  var LEGACY_SESSION_KEY = 'cartshare_session'; // was incorrectly stored in localStorage
  var ROOM_PREFIX = 'cartshare_room_';
  var ROOM_INDEX_KEY = 'cartshare_room_index';
  var SETTINGS_KEY = 'cartshare_settings';
  var HEARTBEAT_MS = 30000;
  var ACTIVE_WINDOW_MS = 120000; // 2 min = "active" member

  var heartbeatTimer = null;
  var onRoomUpdateCallback = null;
  var storageListenerReady = false;

  // Generate a random 6-char room code
  function generateRoomCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var code = '';
    for (var i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  function roomKey(code) {
    return ROOM_PREFIX + code.toUpperCase();
  }

  // Default structure for a new room
  function createEmptyRoom(code) {
    return {
      code: code.toUpperCase(),
      createdAt: Date.now(),
      members: [],
      cart: [],
      activity: [],
      settings: {
        deliveryThreshold: 75
      }
    };
  }

  // Per-tab session (sessionStorage) so each tab can be a different user.
  // Room/cart data stays in localStorage so tabs on the same origin share rooms.
  function migrateLegacySession() {
    try {
      var legacy = localStorage.getItem(LEGACY_SESSION_KEY);
      if (legacy && !sessionStorage.getItem(SESSION_KEY)) {
        sessionStorage.setItem(SESSION_KEY, legacy);
      }
      if (legacy) {
        localStorage.removeItem(LEGACY_SESSION_KEY);
      }
    } catch (e) {
      // sessionStorage may be unavailable in rare cases
    }
  }

  function getSession() {
    migrateLegacySession();
    try {
      var raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(session) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
  }

  function getRoomIndex() {
    try {
      var raw = localStorage.getItem(ROOM_INDEX_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function registerRoom(code) {
    var normalized = code.trim().toUpperCase();
    var index = getRoomIndex();
    if (index.indexOf(normalized) === -1) {
      index.push(normalized);
      localStorage.setItem(ROOM_INDEX_KEY, JSON.stringify(index));
    }
  }

  function getRoom(code) {
    if (!code) return null;
    var normalized = code.trim().toUpperCase();

    try {
      var raw = localStorage.getItem(roomKey(normalized));
      if (raw) return JSON.parse(raw);

      // Fallback: scan stored room keys (handles case mismatches / older data)
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key && key.indexOf(ROOM_PREFIX) === 0) {
          var storedCode = key.slice(ROOM_PREFIX.length).toUpperCase();
          if (storedCode === normalized) {
            return JSON.parse(localStorage.getItem(key));
          }
        }
      }
    } catch (e) {
      return null;
    }

    return null;
  }

  function saveRoom(room) {
    room.code = room.code.trim().toUpperCase();
    registerRoom(room.code);
    localStorage.setItem(roomKey(room.code), JSON.stringify(room));
    // Notify same-tab listeners (storage event only fires in other tabs)
    window.dispatchEvent(new CustomEvent('cartshare:roomUpdated', {
      detail: { code: room.code }
    }));
  }

  function roomExists(code) {
    if (!code) return false;
    return getRoom(code) !== null;
  }

  function createRoom(userName) {
    var code = generateRoomCode();
    // Make sure code is unique (unlikely collision but just in case)
    while (roomExists(code)) {
      code = generateRoomCode();
    }

    var room = createEmptyRoom(code);
    addMemberToRoom(room, userName);
    logActivity(room, 'join', userName + ' created the room');

    saveRoom(room);

    var session = {
      userName: userName,
      roomCode: code,
      joinedAt: Date.now()
    };
    saveSession(session);

    return { session: session, room: room };
  }

  function joinRoom(userName, code) {
    code = code.trim().toUpperCase();
    if (!code) return { error: 'Please enter a room code to join.' };

    var room = getRoom(code);
    if (!room) {
      return { error: 'Room "' + code + '" does not exist. Check the code or create a new room.' };
    }

    addMemberToRoom(room, userName);
    logActivity(room, 'join', userName + ' joined the room');
    saveRoom(room);

    var session = {
      userName: userName,
      roomCode: code,
      joinedAt: Date.now()
    };
    saveSession(session);

    return { session: session, room: room };
  }

  function addMemberToRoom(room, userName) {
    var now = Date.now();
    var existing = room.members.find(function (m) {
      return m.userName.toLowerCase() === userName.toLowerCase();
    });

    if (existing) {
      existing.lastActive = now;
    } else {
      room.members.push({
        userName: userName,
        joinedAt: now,
        lastActive: now
      });
    }
  }

  function logActivity(room, type, message) {
    room.activity.unshift({
      id: 'act_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      type: type,
      message: message,
      userName: getSession() ? getSession().userName : 'Unknown',
      timestamp: Date.now()
    });

    // Keep log from growing forever
    if (room.activity.length > 100) {
      room.activity = room.activity.slice(0, 100);
    }
  }

  function getCurrentRoom() {
    var session = getSession();
    if (!session) return null;
    return getRoom(session.roomCode);
  }

  function updateCurrentRoom(mutator) {
    var session = getSession();
    if (!session) return null;

    var room = getRoom(session.roomCode);
    if (!room) return null;

    mutator(room);
    saveRoom(room);
    return room;
  }

  function getActiveMemberCount(room) {
    var now = Date.now();
    return room.members.filter(function (m) {
      return (now - m.lastActive) < ACTIVE_WINDOW_MS;
    }).length;
  }

  function heartbeat() {
    var session = getSession();
    if (!session) return;

    updateCurrentRoom(function (room) {
      var member = room.members.find(function (m) {
        return m.userName.toLowerCase() === session.userName.toLowerCase();
      });
      if (member) {
        member.lastActive = Date.now();
      }
    });
  }

  function startHeartbeat() {
    stopHeartbeat();
    heartbeat();
    heartbeatTimer = setInterval(heartbeat, HEARTBEAT_MS);
  }

  function stopHeartbeat() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  // App-wide settings (dark mode etc.)
  function getAppSettings() {
    try {
      var raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? JSON.parse(raw) : { darkMode: false };
    } catch (e) {
      return { darkMode: false };
    }
  }

  function saveAppSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  function rebuildRoomIndex() {
    var index = getRoomIndex();
    var changed = false;

    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (key && key.indexOf(ROOM_PREFIX) === 0) {
        var code = key.slice(ROOM_PREFIX.length).toUpperCase();
        if (index.indexOf(code) === -1) {
          index.push(code);
          changed = true;
        }
      }
    }

    if (changed) {
      localStorage.setItem(ROOM_INDEX_KEY, JSON.stringify(index));
    }
  }

  // Cross-tab sync via storage event
  function initStorageListener(callback) {
    onRoomUpdateCallback = callback;
    if (storageListenerReady) return;
    storageListenerReady = true;

    window.addEventListener('storage', function (e) {
      if (!e.key) return;

      var session = getSession();
      if (!session) return;

      // React when our room's data changes in another tab
      if (e.key === roomKey(session.roomCode) && e.newValue) {
        if (onRoomUpdateCallback) {
          onRoomUpdateCallback();
        }
      }
    });

    // Same-tab custom event
    window.addEventListener('cartshare:roomUpdated', function (e) {
      var session = getSession();
      if (!session) return;
      if (e.detail && e.detail.code === session.roomCode) {
        if (onRoomUpdateCallback) {
          onRoomUpdateCallback();
        }
      }
    });
  }

  return {
    SESSION_KEY: SESSION_KEY,
    generateRoomCode: generateRoomCode,
    getSession: getSession,
    saveSession: saveSession,
    clearSession: clearSession,
    getRoom: getRoom,
    saveRoom: saveRoom,
    roomExists: roomExists,
    createRoom: createRoom,
    joinRoom: joinRoom,
    logActivity: logActivity,
    getCurrentRoom: getCurrentRoom,
    updateCurrentRoom: updateCurrentRoom,
    getActiveMemberCount: getActiveMemberCount,
    startHeartbeat: startHeartbeat,
    stopHeartbeat: stopHeartbeat,
    getAppSettings: getAppSettings,
    saveAppSettings: saveAppSettings,
    initStorageListener: initStorageListener,
    rebuildRoomIndex: rebuildRoomIndex
  };
})();
