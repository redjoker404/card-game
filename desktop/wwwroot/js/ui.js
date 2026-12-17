const $ = (id) => document.getElementById(id);

let state;
let uidSeq = 0;
let timerId = null;
let mpRole = null; // null | 'host' | 'guest'
let mpPeer = null;
let mpBusy = false;

function uid(type) {
  uidSeq += 1;
  return `${type}-${uidSeq}`;
}

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildDeck() {
  const bag = [];
  for (let i = 0; i < 12; i += 1) bag.push("charge");
  for (let i = 0; i < 8; i += 1) bag.push("parry");
  for (let i = 0; i < 8; i += 1) bag.push("heal");
  for (let i = 0; i < 5; i += 1) bag.push("shuffle");
  return shuffle(bag).map((type) => ({ uid: uid(type), type }));
}

function fighter() {
  return {
    hp: MAX_HP,
    charge: START_CHARGE,
    parry: false,
    hand: [{ uid: uid("strike"), type: "strike" }],
    deck: buildDeck(),
    discard: [],
  };
}

function freshState() {
  return {
    turn: 1,
    phase: "choose",
    over: null,
    selected: null,
    seconds: ROUND_SECONDS,
    choices: { player: null, enemy: null },
    locked: { player: false, enemy: false },
    revealed: { player: null, enemy: null },
    player: fighter(),
    enemy: fighter(),
  };
}

function other(side) {
  return side === "player" ? "enemy" : "player";
}

function label(side) {
  return side === "player" ? "你" : "对手";
}

function stopTimer() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
}

function refillDeck(who) {
  if (who.deck.length) return;
  if (!who.discard.length) return;
  who.deck = shuffle(who.discard);
  who.discard = [];
}

function draw(side, n) {
  const who = state[side];
  for (let i = 0; i < n; i += 1) {
    refillDeck(who);
    if (!who.deck.length) {
      log(`${label(side)} 的牌库已空，无法再抽。`);
      break;
    }
    who.hand.push(who.deck.pop());
  }
}

function cardHtml(item, extra = {}) {
  const def = CARDS[item.type];
  const charge = extra.charge ?? START_CHARGE;
  const strike = item.type === "strike";
  const foot = strike
    ? `<div class="card-foot"><span class="card-dmg" title="当前出刀伤害">${charge}</span><span class="card-foot-label">伤害</span></div>`
    : `<div class="card-foot"><span class="card-effect">${def.tip}</span></div>`;

  return `
    <article class="card kind-${item.type}" data-uid="${item.uid}" data-type="${item.type}">
      <div class="card-frame"></div>
      <span class="card-badge">${def.badge}</span>
      <div class="card-art" aria-hidden="true">
        <div class="card-mark mark-${def.mark}"></div>
        <div class="card-glow"></div>
      </div>
      <div class="card-body">
        <h3 class="card-name">${def.name}</h3>
        <p class="card-type">${def.type}</p>
        <p class="card-text">${def.text}</p>
      </div>
      ${foot}
    </article>`;
}

let profile = loadProfile();
let avatarEditSide = "player";

function applyBattlePortraits() {
  const pImg = $("portrait-player")?.querySelector("img");
  const eImg = $("portrait-enemy")?.querySelector("img");
  if (mpRole === "guest" && mpPeer) {
    if (pImg) {
      pImg.src = avatarSrc("player", profile);
      pImg.alt = profile.playerName;
    }
    if (eImg) {
      eImg.src = mpPeer.avatar || avatarSrc("enemy", PROFILE_DEFAULT);
      eImg.alt = mpPeer.name || "对手";
    }
    if ($("name-player-battle")) $("name-player-battle").textContent = profile.playerName;
    if ($("name-enemy-battle")) $("name-enemy-battle").textContent = mpPeer.name || "对手";
    return;
  }
  if (mpRole === "host" && mpPeer) {
    if (pImg) {
      pImg.src = avatarSrc("player", profile);
      pImg.alt = profile.playerName;
    }
    if (eImg) {
      eImg.src = mpPeer.avatar || avatarSrc("enemy", PROFILE_DEFAULT);
      eImg.alt = mpPeer.name || "对手";
    }
    if ($("name-player-battle")) $("name-player-battle").textContent = profile.playerName;
    if ($("name-enemy-battle")) $("name-enemy-battle").textContent = mpPeer.name || "对手";
    return;
  }
  if (pImg) {
    pImg.src = avatarSrc("player", profile);
    pImg.alt = profile.playerName;
  }
  if (eImg) {
    eImg.src = avatarSrc("enemy", profile);
    eImg.alt = profile.enemyName;
  }
  if ($("name-player-battle")) $("name-player-battle").textContent = profile.playerName;
  if ($("name-enemy-battle")) $("name-enemy-battle").textContent = profile.enemyName;
}

function myAvatarUrl() {
  return avatarSrc("player", profile);
}

function renderProfile() {
  $("preview-player").src = avatarSrc("player", profile);
  $("preview-enemy").src = avatarSrc("enemy", profile);
  $("name-player").value = profile.playerName;
  $("name-enemy").value = profile.enemyName;

  $("avatar-target-player").classList.toggle("is-on", avatarEditSide === "player");
  $("avatar-target-enemy").classList.toggle("is-on", avatarEditSide === "enemy");

  const activeId = avatarEditSide === "player" ? profile.playerAvatar : profile.enemyAvatar;
  const hasCustom = avatarEditSide === "player" ? !!profile.customPlayer : !!profile.customEnemy;

  $("avatar-grid").innerHTML = DEFAULT_AVATARS.map(
    (a) => `
    <button type="button" class="avatar-pick ${!hasCustom && activeId === a.id ? "is-active" : ""}" data-avatar="${a.id}">
      <img src="${a.src}" alt="${a.name}" />
      <strong>${a.name}</strong>
      <span>${a.title}</span>
    </button>`
  ).join("");

  $("avatar-grid").querySelectorAll(".avatar-pick").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.avatar;
      if (avatarEditSide === "player") {
        profile.playerAvatar = id;
        profile.customPlayer = null;
        const def = DEFAULT_AVATARS.find((a) => a.id === id);
        if (def) profile.playerName = def.name;
      } else {
        profile.enemyAvatar = id;
        profile.customEnemy = null;
        const def = DEFAULT_AVATARS.find((a) => a.id === id);
        if (def) profile.enemyName = def.name;
      }
      saveProfile(profile);
      setStatus(avatarEditSide, `已选用「${DEFAULT_AVATARS.find((a) => a.id === id).name}」`);
      renderProfile();
      applyBattlePortraits();
    });
  });
}

function setStatus(side, msg) {
  const el = $(`status-${side}`);
  if (el) el.textContent = msg || "";
}

async function autoUploadAvatar(side, file) {
  try {
    setStatus(side, "正在处理图片…");
    const dataUrl = await readImageFile(file);
    if (side === "player") profile.customPlayer = dataUrl;
    else profile.customEnemy = dataUrl;
    saveProfile(profile);
    setStatus(side, `已自动上传并保存：${file.name}`);
    renderProfile();
    applyBattlePortraits();
  } catch (err) {
    setStatus(side, err.message || "上传失败");
  }
}

function bindUploadZone(side) {
  const zone = $(`upload-${side}`);
  const input = $(`file-${side}`);
  zone.addEventListener("click", () => input.click());
  zone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") input.click();
  });
  input.addEventListener("change", () => {
    const file = input.files?.[0];
    if (file) autoUploadAvatar(side, file);
    input.value = "";
  });
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("is-drag");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("is-drag"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("is-drag");
    const file = e.dataTransfer?.files?.[0];
    if (file) autoUploadAvatar(side, file);
  });
}

function showScreen(name) {
  document.querySelectorAll(".screen").forEach((el) => {
    el.classList.toggle("is-active", el.id === `screen-${name}`);
  });
  if (name === "battle") {
    mpRole = null;
    beginMatch();
  } else if (name === "profile") renderProfile();
  else if (name === "multi") {
    if (!Net.available()) {
      $("join-status").textContent = "多人模式请使用桌面版《烬域》客户端。";
    }
  } else {
    stopTimer();
  }
}

function renderCollection() {
  $("collection-grid").innerHTML = COLLECTION.map((type) =>
    cardHtml({ uid: type, type }, { charge: START_CHARGE })
  ).join("");
}

function renderEnemyHand() {
  const n = state.enemy.hand.length;
  $("enemy-hand").innerHTML = Array.from({ length: n }, () => '<div class="card-back"></div>').join("");
}

function renderHand() {
  const hand = $("player-hand");
  const items = state.player.hand;
  const canPick = state.phase === "choose" && !state.locked.player && !state.over;
  hand.innerHTML = items.map((item) => cardHtml(item, { charge: state.player.charge })).join("");
  const n = items.length;
  [...hand.children].forEach((card, i) => {
    const mid = (n - 1) / 2;
    card.style.setProperty("--rot", `${(i - mid) * 6}deg`);
    card.style.setProperty("--lift", `${Math.abs(i - mid) * 6}px`);
    card.style.zIndex = String(i);
    if (state.selected === card.dataset.uid) card.classList.add("is-selected");
    if (!canPick) card.classList.add("is-disabled");
    card.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!canPick) return;
      selectCard(card.dataset.uid);
    });
  });
}

function renderStance() {
  $("player-parry").hidden = !state.player.parry;
  $("enemy-parry").hidden = !state.enemy.parry;
  $("player-charge").textContent = state.player.charge;
  $("enemy-charge").textContent = state.enemy.charge;
  $("player-pips").innerHTML = chargePips(state.player.charge);
  $("enemy-pips").innerHTML = chargePips(state.enemy.charge);
}

function chargePips(n) {
  return Array.from({ length: Math.max(n, 1) }, (_, i) => {
    const on = i < n;
    return `<span class="pip ${on ? "on" : ""}"></span>`;
  }).join("");
}

function renderPlaySlots() {
  const enemySlot = $("enemy-play");
  const playerSlot = $("player-play");

  if (state.phase === "resolve" && state.revealed.enemy) {
    enemySlot.innerHTML = cardHtml(state.revealed.enemy, { charge: state.enemy.charge });
    enemySlot.classList.add("has-card");
  } else if (state.locked.enemy) {
    enemySlot.innerHTML = '<div class="card-back big"></div><span>已确认</span>';
    enemySlot.classList.add("has-card", "is-locked");
  } else {
    enemySlot.innerHTML = "<span>对手出牌中…</span>";
    enemySlot.classList.remove("has-card", "is-locked");
  }

  if (state.phase === "resolve" && state.revealed.player) {
    playerSlot.innerHTML = cardHtml(state.revealed.player, { charge: state.player.charge });
    playerSlot.classList.add("has-card");
  } else if (state.locked.player) {
    if (state.choices.player) {
      playerSlot.innerHTML = `${cardHtml(state.choices.player, { charge: state.player.charge })}<span>已锁定</span>`;
    } else {
      playerSlot.innerHTML = "<span>本回合跳过</span>";
    }
    playerSlot.classList.add("has-card", "is-locked");
  } else if (state.selected) {
    const item = state.player.hand.find((c) => c.uid === state.selected);
    playerSlot.innerHTML = item
      ? `${cardHtml(item, { charge: state.player.charge })}<span>待确认</span>`
      : "<span>你的出牌</span>";
    playerSlot.classList.add("has-card");
    playerSlot.classList.remove("is-locked");
  } else {
    playerSlot.innerHTML = "<span>选择一张手牌</span>";
    playerSlot.classList.remove("has-card", "is-locked");
  }
}

function updateHud() {
  $("player-hp").textContent = state.player.hp;
  $("enemy-hp").textContent = state.enemy.hp;
  $("player-hp-fill").style.width = `${(state.player.hp / MAX_HP) * 100}%`;
  $("enemy-hp-fill").style.width = `${(state.enemy.hp / MAX_HP) * 100}%`;
  $("player-deck").textContent = state.player.deck.length;
  $("enemy-deck").textContent = state.enemy.deck.length;
  $("turn-count").textContent = `第 ${state.turn} 回合`;
  $("timer").textContent = String(state.seconds);

  const box = $("timer-box");
  box.classList.toggle("is-urgent", state.seconds <= 5 && state.phase === "choose");

  if (state.over) {
    $("turn-owner").textContent = "对局结束";
  } else if (state.phase === "resolve") {
    $("turn-owner").textContent = "亮牌结算";
  } else if (state.locked.player) {
    $("turn-owner").textContent = "等待同时亮牌";
  } else {
    $("turn-owner").textContent = "同时出牌";
  }

  const canAct = state.phase === "choose" && !state.locked.player && !state.over;
  $("lock-play").disabled = !canAct || !state.selected;
  $("skip-play").disabled = !canAct;
  $("lock-play").textContent = state.locked.player ? "已确认" : "确认出牌";
  $("lock-play").classList.toggle("is-enemy", !canAct);
}

function renderInspect() {
  const inspect = $("inspect");
  const canAct = state.phase === "choose" && !state.locked.player && !state.over;
  if (!state.selected || !canAct) {
    inspect.hidden = true;
    return;
  }
  const item = state.player.hand.find((c) => c.uid === state.selected);
  if (!item) {
    inspect.hidden = true;
    return;
  }
  inspect.hidden = false;
  $("inspect-inner").innerHTML = cardHtml(item, { charge: state.player.charge });
}

function renderAll() {
  renderEnemyHand();
  renderHand();
  renderStance();
  renderPlaySlots();
  updateHud();
  renderInspect();
}

function log(msg) {
  const box = $("combat-log");
  const line = document.createElement("div");
  line.textContent = msg;
  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
}

function selectCard(id) {
  if (state.over || state.phase !== "choose" || state.locked.player) return;
  state.selected = state.selected === id ? null : id;
  renderAll();
}

function discardNonStrike(side) {
  const who = state[side];
  const keep = [];
  who.hand.forEach((c) => {
    if (c.type === "strike") keep.push(c);
    else who.discard.push(c);
  });
  who.hand = keep;
}

function reshuffleHands() {
  ["player", "enemy"].forEach((side) => {
    discardNonStrike(side);
    const need = SHUFFLE_HAND - state[side].hand.length;
    draw(side, need);
  });
}

function takeFromHand(side, uidVal) {
  const who = state[side];
  const item = who.hand.find((c) => c.uid === uidVal);
  if (!item) return null;
  if (item.type !== "strike") {
    who.hand = who.hand.filter((c) => c.uid !== uidVal);
    who.discard.push(item);
  }
  return item;
}

function resolveStrike(attackerSide, raw) {
  const defenderSide = other(attackerSide);
  const defender = state[defenderSide];
  const attacker = state[attackerSide];
  attacker.charge = START_CHARGE;

  if (defender.parry) {
    defender.parry = false;
    const bounced = Math.round(raw / 2);
    attacker.hp = Math.max(0, attacker.hp - bounced);
    log(`${label(defenderSide)} 振刀成功，不受伤害，反弹 ${bounced} 点。${label(attackerSide)} 蓄力归 1。`);
    return;
  }

  defender.hp = Math.max(0, defender.hp - raw);
  log(`${label(attackerSide)} 出刀，造成 ${raw} 点伤害，蓄力归 1。`);
}

function applyNonStrike(side, card, chargesBefore) {
  if (!card || card.type === "strike") return;
  const who = state[side];
  if (card.type === "charge") {
    who.charge = chargesBefore[side] + 1;
    log(`${label(side)} 蓄力，出刀伤害变为 ${who.charge}。`);
  } else if (card.type === "parry") {
    who.parry = true;
    log(`${label(side)} 进入振刀（仅本回合）。`);
  } else if (card.type === "heal") {
    const before = who.hp;
    who.hp = Math.min(MAX_HP, who.hp + HEAL_AMOUNT);
    log(`${label(side)} 回血 ${who.hp - before} 点，现为 ${who.hp}。`);
  } else if (card.type === "shuffle") {
    log(`${label(side)} 洗牌：双方重新拿 5 张牌。`);
    reshuffleHands();
  }
}

function expireUnusedParries(playerStruck, enemyStruck) {
  if (state.player.parry && !enemyStruck) {
    state.player.parry = false;
    log("你的振刀结束：本回合对手未出刀。");
  }
  if (state.enemy.parry && !playerStruck) {
    state.enemy.parry = false;
    log("对手的振刀结束：本回合你未出刀。");
  }
}

function checkWinner() {
  if (state.player.hp <= 0 && state.enemy.hp <= 0) {
    state.over = "draw";
    showResult("同归于尽", "双方生命同时归零。");
  } else if (state.enemy.hp <= 0) {
    state.over = "win";
    showResult("胜利", "对手生命归零。");
  } else if (state.player.hp <= 0) {
    state.over = "lose";
    showResult("败北", "你的生命归零。");
  }
}

function showResult(title, sub) {
  stopTimer();
  $("result-title").textContent = title;
  $("result-sub").textContent = sub;
  $("result-mask").hidden = false;
  log(`对局结束：${title}`);
}

function chooseEnemyCard() {
  const hand = state.enemy.hand;
  const types = new Set(hand.map((c) => c.type));
  let pick = null;

  if (state.enemy.hp <= 4 && types.has("heal")) pick = "heal";
  else if (state.player.charge >= 3 && types.has("parry")) pick = "parry";
  else if (state.enemy.charge >= 3 && types.has("strike")) pick = "strike";
  else if (state.player.hp <= state.enemy.charge && types.has("strike")) pick = "strike";
  else if (types.has("charge") && state.enemy.charge < 4) pick = "charge";
  else if (hand.length <= 2 && types.has("shuffle")) pick = "shuffle";
  else if (types.has("heal") && state.enemy.hp < MAX_HP) pick = "heal";
  else if (types.has("strike")) pick = "strike";
  else if (types.has("charge")) pick = "charge";
  else pick = hand.find((c) => c.type !== "strike")?.type || "strike";

  return hand.find((c) => c.type === pick) || hand[0] || null;
}

function lockPlayer(skip = false) {
  if (state.over || state.phase !== "choose" || state.locked.player) return;

  if (skip) {
    state.choices.player = null;
    state.selected = null;
    state.locked.player = true;
    log("你确认跳过本回合。");
  } else {
    if (!state.selected) return;
    const item = state.player.hand.find((c) => c.uid === state.selected);
    if (!item) return;
    state.choices.player = { uid: item.uid, type: item.type };
    state.locked.player = true;
    log(`你锁定了「${CARDS[item.type].name}」。`);
  }

  if (mpRole === "guest") {
    Net.sendToHost({ t: "lock", choice: state.choices.player });
    renderAll();
    return;
  }

  if (mpRole === "host") {
    Net.sendToGuest({ t: "peer_locked" });
    mpBroadcast();
    tryResolve();
    renderAll();
    return;
  }

  maybeScheduleEnemy();
  tryResolve();
  renderAll();
}

function maybeScheduleEnemy() {
  if (mpRole) return;
  if (state.locked.enemy || state.over || state.phase !== "choose") return;
  const delay = 600 + Math.floor(Math.random() * 1400);
  window.setTimeout(() => {
    if (mpRole || state.over || state.phase !== "choose" || state.locked.enemy) return;
    const card = chooseEnemyCard();
    state.choices.enemy = card ? { uid: card.uid, type: card.type } : null;
    state.locked.enemy = true;
    log("对手已确认出牌。");
    tryResolve();
    renderAll();
  }, delay);
}

function onTimerTick() {
  if (state.over || state.phase !== "choose") return;
  if (mpRole === "guest") return; // host syncs timer
  state.seconds = Math.max(0, state.seconds - 1);
  if (state.seconds <= 0) {
    if (!state.locked.player) {
      state.choices.player = null;
      state.selected = null;
      state.locked.player = true;
      log("时间到：你本回合未出牌。");
    }
    if (!state.locked.enemy) {
      state.choices.enemy = null;
      state.locked.enemy = true;
      log("时间到：对手本回合未出牌。");
    }
    tryResolve();
  }
  if (mpRole === "host") mpBroadcast();
  renderAll();
}

function startTimer() {
  stopTimer();
  state.seconds = ROUND_SECONDS;
  timerId = window.setInterval(onTimerTick, 1000);
}

function tryResolve() {
  if (state.phase !== "choose" || state.over) return;
  if (!state.locked.player || !state.locked.enemy) return;
  stopTimer();
  state.phase = "resolve";
  window.setTimeout(resolveRound, 500);
}

function resolveRound() {
  if (state.over) return;

  const playerChoice = state.choices.player;
  const enemyChoice = state.choices.enemy;
  const chargesBefore = {
    player: state.player.charge,
    enemy: state.enemy.charge,
  };

  state.revealed.player = playerChoice
    ? takeFromHand("player", playerChoice.uid)
    : null;
  state.revealed.enemy = enemyChoice
    ? takeFromHand("enemy", enemyChoice.uid)
    : null;

  const pType = state.revealed.player?.type || null;
  const eType = state.revealed.enemy?.type || null;

  log(`—— 第 ${state.turn} 回合亮牌 ——`);
  log(`你：${pType ? CARDS[pType].name : "不出牌"} ｜ 对手：${eType ? CARDS[eType].name : "不出牌"}`);

  if (!pType) log("你本回合未出牌。");
  if (!eType) log("对手本回合未出牌。");

  applyNonStrike("player", state.revealed.player, chargesBefore);
  applyNonStrike("enemy", state.revealed.enemy, chargesBefore);

  if (pType === "strike") resolveStrike("player", chargesBefore.player);
  if (eType === "strike") resolveStrike("enemy", chargesBefore.enemy);

  expireUnusedParries(pType === "strike", eType === "strike");

  renderAll();
  if (mpRole === "host") mpBroadcast();
  checkWinner();
  if (state.over) {
    if (mpRole === "host") mpBroadcast();
    return;
  }

  window.setTimeout(() => {
    if (state.over) return;
    state.turn += 1;
    beginRound();
  }, 1200);
}

function beginRound() {
  state.phase = "choose";
  state.selected = null;
  state.choices = { player: null, enemy: null };
  state.locked = { player: false, enemy: false };
  state.revealed = { player: null, enemy: null };

  if (state.turn > 1) {
    draw("player", 1);
    draw("enemy", 1);
    log(`第 ${state.turn} 回合：双方各抽 1 张，同时出牌（${ROUND_SECONDS} 秒）。`);
  } else {
    log(`第 1 回合：同时出牌（${ROUND_SECONDS} 秒），本回合不抽牌。`);
  }

  startTimer();
  maybeScheduleEnemy();
  renderAll();
  if (mpRole === "host") mpBroadcast();
}

function beginMatch() {
  stopTimer();
  $("combat-log").innerHTML = "";
  $("result-mask").hidden = true;
  uidSeq = 0;
  state = freshState();
  applyBattlePortraits();
  draw("player", START_HAND - 1);
  draw("enemy", START_HAND - 1);
  log(
    mpRole
      ? "联机对局开始。双方各 10 点生命，手牌 4 张（含常驻出刀）。"
      : "对局开始。双方各 10 点生命，手牌 4 张（含常驻出刀）。每回合同时出牌。"
  );
  beginRound();
}

function mpBroadcast() {
  if (mpRole !== "host" || !state) return;
  Net.sendToGuest({
    t: "state",
    turn: state.turn,
    phase: state.phase,
    seconds: state.seconds,
    over: state.over,
    you: {
      hp: state.enemy.hp,
      charge: state.enemy.charge,
      parry: state.enemy.parry,
      hand: state.enemy.hand,
      deck: state.enemy.deck.length,
    },
    foe: {
      hp: state.player.hp,
      charge: state.player.charge,
      parry: state.player.parry,
      handCount: state.player.hand.length,
      deck: state.player.deck.length,
    },
    lockedYou: state.locked.enemy,
    lockedFoe: state.locked.player,
    revealedYou: state.phase === "resolve" ? state.revealed.enemy : null,
    revealedFoe: state.phase === "resolve" ? state.revealed.player : null,
    choiceYou: state.locked.enemy ? state.choices.enemy : null,
  });
}

function hostStartMatch() {
  document.querySelectorAll(".screen").forEach((el) => {
    el.classList.toggle("is-active", el.id === "screen-battle");
  });
  beginMatch();
  Net.sendToGuest({
    t: "match_start",
    peer: {
      name: profile.playerName,
      avatar: myAvatarUrl(),
    },
  });
  mpBroadcast();
}

function bind() {
  document.querySelectorAll("[data-go]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.id === "multi-back") leaveMulti();
      showScreen(btn.dataset.go);
    });
  });
  $("lock-play").addEventListener("click", () => lockPlayer(false));
  $("skip-play").addEventListener("click", () => lockPlayer(true));
  $("play-selected").addEventListener("click", () => lockPlayer(false));
  $("again").addEventListener("click", () => {
    if (mpRole === "guest") {
      $("result-mask").hidden = true;
      return;
    }
    if (mpRole === "host") {
      beginMatch();
      Net.sendToGuest({
        t: "match_start",
        peer: { name: profile.playerName, avatar: myAvatarUrl() },
      });
      mpBroadcast();
      return;
    }
    beginMatch();
  });
  $("to-home").addEventListener("click", () => {
    $("result-mask").hidden = true;
    leaveMulti();
    showScreen("home");
  });

  bindUploadZone("player");
  bindUploadZone("enemy");

  $("name-player").addEventListener("change", () => {
    profile.playerName = $("name-player").value.trim() || "余烬旅人";
    saveProfile(profile);
    applyBattlePortraits();
    setStatus("player", "角色名已保存");
  });
  $("name-enemy").addEventListener("change", () => {
    profile.enemyName = $("name-enemy").value.trim() || "暗潮使徒";
    saveProfile(profile);
    applyBattlePortraits();
    setStatus("enemy", "对手名已保存");
  });

  $("avatar-target-player").addEventListener("click", () => {
    avatarEditSide = "player";
    renderProfile();
  });
  $("avatar-target-enemy").addEventListener("click", () => {
    avatarEditSide = "enemy";
    renderProfile();
  });
  $("reset-avatars").addEventListener("click", () => {
    profile = { ...PROFILE_DEFAULT };
    saveProfile(profile);
    setStatus("player", "已恢复默认头像");
    setStatus("enemy", "已恢复默认头像");
    renderProfile();
    applyBattlePortraits();
  });

  bindMultiplayer();
}

function leaveMulti() {
  stopTimer();
  Net.disconnect();
  mpRole = null;
  mpPeer = null;
  mpBusy = false;
  $("host-panel").hidden = true;
  $("btn-host").disabled = false;
  $("host-status").textContent = "";
  $("join-status").textContent = "";
}

function bindMultiplayer() {
  $("btn-host").addEventListener("click", async () => {
    if (!Net.available()) {
      $("host-status").textContent = "请使用桌面版客户端开房。";
      return;
    }
    if (mpBusy) return;
    mpBusy = true;
    $("host-status").textContent = "正在创建房间…";
    const res = await Net.hostStart();
    mpBusy = false;
    if (!res.ok) {
      $("host-status").textContent = res.message || "开房失败";
      return;
    }
    mpRole = "host";
    $("host-panel").hidden = false;
    $("btn-host").disabled = true;
    $("room-code").textContent = res.code || "----";
    $("host-tip").textContent = res.tip || "";
    $("host-status").textContent = res.message || "等待对手加入…";
  });

  $("btn-cancel-host").addEventListener("click", () => {
    leaveMulti();
    $("host-status").textContent = "已取消开房";
  });

  $("btn-copy-code").addEventListener("click", async () => {
    const code = $("room-code").textContent.trim();
    try {
      await navigator.clipboard.writeText(code);
      $("host-status").textContent = "房间码已复制";
    } catch {
      $("host-status").textContent = `请手动复制：${code}`;
    }
  });

  $("btn-join").addEventListener("click", async () => {
    if (!Net.available()) {
      $("join-status").textContent = "请使用桌面版客户端加入。";
      return;
    }
    const code = $("join-code").value.trim();
    if (!code) {
      $("join-status").textContent = "请输入房间码";
      return;
    }
    $("join-status").textContent = "正在连接…";
    try {
      await Net.guestJoin(code, {
        name: profile.playerName,
        avatar: myAvatarUrl(),
      });
      mpRole = "guest";
      $("join-status").textContent = "已连接，等待开局…";
    } catch (err) {
      $("join-status").textContent = err.message || "加入失败";
      leaveMulti();
    }
  });

  Net.on("guest", (msg) => {
    if (!msg || !msg.t) return;
    if (msg.t === "hello") {
      mpPeer = { name: msg.name || "挑战者", avatar: msg.avatar || "" };
      mpRole = "host";
      $("host-status").textContent = `${mpPeer.name} 已加入，即将开局…`;
      hostStartMatch();
      return;
    }
    if (msg.t === "lock") {
      if (!state || state.phase !== "choose" || state.locked.enemy) return;
      state.choices.enemy = msg.choice || null;
      state.locked.enemy = true;
      log("对手已确认出牌。");
      tryResolve();
      mpBroadcast();
      renderAll();
    }
  });

  Net.on("peer_left", () => {
    if (!mpRole) return;
    log("对手已断开连接。");
    $("join-status").textContent = "对手已断开";
    $("host-status").textContent = "对手已断开";
    stopTimer();
    if (state && !state.over) {
      state.over = "disconnect";
      showResult("对局中断", "对手离开了房间。");
    }
  });

  Net.on("disconnected", () => {
    if (mpRole === "guest") {
      $("join-status").textContent = "与房主断开连接";
      if (state && !state.over) {
        state.over = "disconnect";
        showResult("对局中断", "与房主的连接已断开。");
      }
    }
  });

  Net.on("host", (msg) => {
    if (!msg || !msg.t) return;
    if (msg.t === "error") {
      $("join-status").textContent = msg.msg || "房间错误";
      return;
    }
    if (msg.t === "match_start") {
      mpPeer = msg.peer || { name: "房主", avatar: "" };
      mpRole = "guest";
      document.querySelectorAll(".screen").forEach((el) => {
        el.classList.toggle("is-active", el.id === "screen-battle");
      });
      stopTimer();
      $("combat-log").innerHTML = "";
      $("result-mask").hidden = true;
      state = freshState();
      state._shownOver = null;
      applyBattlePortraits();
      log("联机对局开始。等待双方同时出牌。");
      return;
    }
    if (msg.t === "peer_locked") {
      if (!state) return;
      state.locked.enemy = true;
      log("对手已确认出牌。");
      renderAll();
      return;
    }
    if (msg.t === "state") applyGuestState(msg);
  });
}

function applyGuestState(msg) {
  if (!state) state = freshState();
  state.turn = msg.turn;
  state.phase = msg.phase;
  state.seconds = msg.seconds;
  state.over = msg.over;
  state.player.hp = msg.you.hp;
  state.player.charge = msg.you.charge;
  state.player.parry = msg.you.parry;
  state.player.hand = msg.you.hand || [];
  state.player.deck = Array.from({ length: msg.you.deck || 0 }, (_, i) => ({ uid: `gd-${i}`, type: "charge" }));
  state.enemy.hp = msg.foe.hp;
  state.enemy.charge = msg.foe.charge;
  state.enemy.parry = msg.foe.parry;
  state.enemy.hand = Array.from({ length: msg.foe.handCount || 0 }, (_, i) => ({ uid: `eh-${i}`, type: "charge" }));
  state.enemy.deck = Array.from({ length: msg.foe.deck || 0 }, (_, i) => ({ uid: `ed-${i}`, type: "charge" }));
  state.locked.player = !!msg.lockedYou;
  state.locked.enemy = !!msg.lockedFoe;
  if (msg.choiceYou) state.choices.player = msg.choiceYou;
  state.revealed.player = msg.revealedYou;
  state.revealed.enemy = msg.revealedFoe;
  if (msg.phase !== "choose") state.selected = null;
  renderAll();

  if (msg.over && state._shownOver !== msg.over) {
    state._shownOver = msg.over;
    if (msg.over === "win") showResult("败北", "对手取得了胜利。");
    else if (msg.over === "lose") showResult("胜利", "你击败了房主。");
    else if (msg.over === "draw") showResult("同归于尽", "双方生命同时归零。");
  }
}

renderCollection();
bind();
applyBattlePortraits();
