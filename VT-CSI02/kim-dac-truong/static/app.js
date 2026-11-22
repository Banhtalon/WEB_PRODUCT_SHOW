"use strict";

const $ = id => document.getElementById(id);
const CART_KEY = "ldbot.cart.v1";
const HISTORY_KEY = "ldbot.chat.v1";
const PENDING_KEY = "ldbot.pending.v1";
const GREETING = "Chào bạn, mình là LDBot. Bạn có thể hỏi về quán, xem thực đơn hoặc nhắn “Đặt 1 burger và 2 pizza”.";
const state = {
  cart: readStorage("localStorage", CART_KEY, {}),
  history: readStorage("sessionStorage", HISTORY_KEY, []),
  menu: {},
  maxQuantity: 99,
  ready: false,
  busy: false
};

function readStorage(storage, key, fallback) {
  try {
    return JSON.parse(window[storage].getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(storage, key, value) {
  try {
    window[storage].setItem(key, JSON.stringify(value));
  } catch {
    // Trang vẫn hoạt động nếu trình duyệt tắt lưu dữ liệu.
  }
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(text, className, label, handler) {
  const element = node("button", text, className);
  element.type = "button";
  if (label) element.setAttribute("aria-label", label);
  element.disabled = state.busy;
  element.addEventListener("click", handler);
  return element;
}

async function api(path, data) {
  const options = { signal: AbortSignal.timeout(20000) };
  if (data !== undefined) {
    options.method = "POST";
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(data);
  }
  const response = await fetch(path, options);
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const detail = typeof error.detail === "string" ? error.detail : "Máy chủ chưa xử lý được yêu cầu.";
    throw new Error(detail);
  }
  return response.json();
}

function appendMessage(role, text) {
  const display = node("p", text, "chat-message " + role);
  display.setAttribute("aria-label", role === "assistant" ? "LDBot" : "Bạn");
  $("chatLog").append(display);
  $("chatLog").scrollTop = $("chatLog").scrollHeight;
}

function restoreChat() {
  $("chatLog").replaceChildren();
  if (!Array.isArray(state.history)) state.history = [];
  state.history = state.history.filter(turn =>
    turn && ["user", "assistant"].includes(turn.role) &&
    typeof turn.text === "string" && turn.text.trim()
  ).slice(-8);
  appendMessage("assistant", GREETING);
  for (const turn of state.history) appendMessage(turn.role, turn.text);
}

function setOrderStatus(message, error = false) {
  $("orderStatus").textContent = message;
  $("orderStatus").classList.toggle("error", error);
}

function renderMenu() {
  $("menuList").replaceChildren();
  for (const item of Object.values(state.menu)) {
    const card = node("article", "", "menu-item");
    const actions = node("div", "", "menu-actions");
    actions.append(
      button("Hỏi món", "button secondary", "Hỏi về " + item.name, () => sendChat("Cho mình hỏi về " + item.name)),
      button("Thêm", "button secondary", "Thêm " + item.name, () => adjustCart(item.id, 1))
    );
    card.append(node("h3", item.name), node("p", item.description), actions);
    $("menuList").append(card);
  }
  $("menuCount").textContent = Object.keys(state.menu).length + " món";
}

function renderCart() {
  const list = $("cartList");
  list.replaceChildren();
  let total = 0;
  for (const [id, quantity] of Object.entries(state.cart)) {
    const dish = state.menu[id];
    if (!dish) continue;
    const line = node("article", "", "cart-line");
    const actions = node("div", "", "cart-actions");
    actions.append(
      button("−", "", "Bớt một phần " + dish.name, () => adjustCart(id, -1)),
      button("+", "", "Thêm một phần " + dish.name, () => adjustCart(id, 1)),
      button("Xóa", "", "Xóa " + dish.name, () => updateCart({ [id]: 0 }))
    );
    line.append(node("strong", dish.name + " × " + quantity), actions);
    list.append(line);
    total += quantity;
  }
  if (!total) list.append(node("p", "Giỏ đang trống. Thêm món từ thực đơn hoặc nhắn LDBot."));
  $("total").textContent = total + " phần";
  $("sendOrder").disabled = !total || state.busy;
}

function updateCart(changes) {
  for (const [id, quantity] of Object.entries(changes)) {
    if (quantity === 0) delete state.cart[id];
    else state.cart[id] = quantity;
  }
  saveStorage("localStorage", CART_KEY, state.cart);
  setOrderStatus("");
  renderCart();
}

function adjustCart(id, delta) {
  if (state.busy) return;
  const quantity = (state.cart[id] ?? 0) + delta;
  if (quantity > state.maxQuantity) {
    setOrderStatus("Mỗi món tối đa " + state.maxQuantity + " phần.", true);
    return;
  }
  updateCart({ [id]: quantity });
}

function setBusy(busy) {
  state.busy = busy;
  $("sendMessage").disabled = busy || !state.ready;
  $("clearChat").disabled = busy;
  document.querySelectorAll("[data-chat], .menu-actions button").forEach(control => {
    control.disabled = busy || !state.ready;
  });
  renderCart();
}

async function sendChat(text) {
  const message = text.trim();
  if (!state.ready || state.busy || !message) return;
  appendMessage("user", message);
  setBusy(true);
  $("sendMessage").textContent = "Đang gửi…";
  try {
    const answer = await api("/api/chat", {
      message, history: state.history, cart: state.cart
    });
    appendMessage("assistant", answer.reply);
    state.history = [...state.history,
      { role: "user", text: message },
      { role: "assistant", text: answer.reply }
    ].slice(-8);
    saveStorage("sessionStorage", HISTORY_KEY, state.history);
    if (Object.keys(answer.cart_changes).length) updateCart(answer.cart_changes);
  } catch (error) {
    appendMessage("assistant", "Chưa gửi được tin nhắn. " + error.message);
    if (!$("message").value) $("message").value = message;
  } finally {
    $("sendMessage").textContent = "Gửi";
    setBusy(false);
    $("message").focus();
  }
}

async function sendOrder() {
  if (state.busy || !Object.keys(state.cart).length) return;
  setBusy(true);
  setOrderStatus("Đang gửi đơn…");
  try {
    const signature = JSON.stringify(Object.entries(state.cart).sort());
    const pending = readStorage("localStorage", PENDING_KEY, null);
    const id = pending?.signature === signature ? pending.id : window.crypto.randomUUID();
    saveStorage("localStorage", PENDING_KEY, { signature, id });
    const order = await api("/api/orders", { request_id: id, cart: state.cart });
    updateCart(Object.fromEntries(Object.keys(state.cart).map(itemId => [itemId, 0])));
    saveStorage("localStorage", PENDING_KEY, null);
    setOrderStatus("Bếp đã nhận đơn " + order.code + " · " + order.total_quantity + " phần.");
  } catch (error) {
    setOrderStatus("Chưa nhận được xác nhận. Bạn có thể gửi lại. " + error.message, true);
  } finally {
    setBusy(false);
  }
}

$("chatForm").addEventListener("submit", event => {
  event.preventDefault();
  if (!state.ready || state.busy || !$("message").value.trim()) return;
  const message = $("message").value;
  $("message").value = "";
  sendChat(message);
});
$("clearChat").addEventListener("click", () => {
  state.history = [];
  saveStorage("sessionStorage", HISTORY_KEY, []);
  restoreChat();
});
$("sendOrder").addEventListener("click", sendOrder);
document.querySelectorAll("[data-chat]").forEach(control => {
  control.addEventListener("click", () => sendChat(control.dataset.chat));
});

async function initialize() {
  restoreChat();
  setBusy(false);
  try {
    const { restaurant, items, max_quantity: maxQuantity } = await api("/api/menu");
    $("restaurantName").textContent = restaurant.restaurant_name;
    $("restaurantDetails").textContent = restaurant.restaurant_address;
    if (restaurant.hotline) {
      $("contact").href = "tel:" + restaurant.hotline.replace(/[^\d+]/g, "");
      $("contact").textContent = "Gọi " + restaurant.hotline;
      $("contact").hidden = false;
    }
    state.menu = Object.fromEntries(items.map(item => [item.id, item]));
    state.maxQuantity = maxQuantity;
    state.cart = Object.fromEntries(Object.entries(state.cart ?? {}).filter(([id, quantity]) =>
      Object.hasOwn(state.menu, id) && Number.isInteger(quantity) && quantity >= 1 && quantity <= maxQuantity
    ));
    renderMenu();
    state.ready = true;
    setBusy(false);
  } catch {
    $("menuList").replaceChildren(node("p", "Chưa tải được thực đơn. Bạn thử tải lại trang."));
    appendMessage("assistant", "LDBot chưa kết nối được với máy chủ. Bạn thử tải lại trang.");
  }
}

initialize();
