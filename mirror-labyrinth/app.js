"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const game = Labyrinth;
  const obr = MirrorSDK.default;
  const embedded = obr.isAvailable;
  const modalId = "gr.4keys.mirror-labyrinth/full";
  const isModal = new URL(location.href).searchParams.has("wide");
  // Bounds in pixels on the original 1672 × 941 artwork, ordered left to right.
  const mirrorRects = [
    [58,270,169,655], [404,315,498,624], [679,335,757,622],
    [909,335,991,621], [1165,311,1266,628], [1498,270,1608,655]
  ];
  const doorRects = [
    [213,263,370,647], [531,292,658,629], [780,303,892,625],
    [1008,293,1139,630], [1299,264,1454,647]
  ];
  const labels = ["Πρώτη","Δεύτερη","Τρίτη","Τέταρτη","Πέμπτη"];
  let state = game.initial(), role = "", ready = false, door = 0;
  let pending = null, timeout, selectedEpoch = 0;
  const testimony = $("audio");
  let playback = 0, noticeTimer, damageTimer;
  let litMirror = null;
  function extinguishName() {
    litMirror?.classList.remove("speaking");
    litMirror = null;
  }
  testimony.addEventListener("ended", () => { if (testimony.ended) extinguishName(); });
  function notice(words, duration = 6500) {
    clearTimeout(noticeTimer);
    $("message").textContent = words;
    $("message").hidden = !words;
    if (words) noticeTimer = setTimeout(() => { $("message").hidden = true; }, duration);
  }
  function stopVoice() {
    playback++;
    testimony.pause();
    extinguishName();
  }
  function playVoice(index) {
    stopVoice();
    notice("");
    const [name, words] = game.voices[index];
    litMirror = $("mirror-" + (index + 1));
    litMirror.classList.add("speaking");
    $("transcript").textContent = name + " · " + words;
    const ticket = playback;
    const clip = "./assets/voices/" + name.toLowerCase() + ".mp3?v=130";
    if (testimony.getAttribute("src") !== clip) testimony.src = clip;
    else testimony.currentTime = 0;
    testimony.play().catch(() => {
      if (ticket === playback) {
        extinguishName();
        notice("Το ηχητικό δεν ξεκίνησε. Πάτησε ξανά τον καθρέφτη.");
      }
    });
  }
  function hotspot(rect, label, id, action) {
    const [left, top, right, bottom] = rect;
    const button = document.createElement("button");
    button.type = "button"; button.id = id; button.className = "hotspot";
    button.setAttribute("aria-label",label);
    Object.assign(button.style, {
      left: left / 1672 * 100 + "%", top: top / 941 * 100 + "%",
      width: (right-left) / 1672 * 100 + "%", height: (bottom-top) / 941 * 100 + "%"
    });
    button.onclick = action;
    return button;
  }
  document.addEventListener("visibilitychange",() => { if (document.hidden) stopVoice(); });
  window.addEventListener("pagehide",stopVoice);
  function controls() {
    const busy = !ready || !!pending;
    for (const button of $("doors").children) button.disabled = busy || state.solved;

    $("give").disabled = busy || state.solved || state.hint;
    $("restart").disabled = busy;
    $("dm").hidden = role !== "GM";
    if (role !== "GM" && $("controls").open) $("controls").close();
  }
  function render(next, announce = true) {
    if (!next || next.rev < state.rev) return;
    const previous = state;
    const reset = previous.epoch !== next.epoch;
    const attempt = next.doorEvent && next.doorEvent !== previous.doorEvent;
    state = next;
    if (reset || (pending && state.recent.includes(pending.id)) || state.solved ||
        (pending?.type === "inspect" && state.found) || (pending?.type === "hint" && state.hint)) {
      pending = null; clearTimeout(timeout);
    }
    if (reset || state.solved || attempt) {
      stopVoice();
      notice("");
      clearTimeout(damageTimer); $("wrong").hidden = true;
      if ($("choice").open) $("choice").close("cancel");
      if ($("inscription").open) $("inscription").close();
    }
    if (reset) $("transcript").textContent = "";
    $("doors").hidden = $("mirrors").hidden = $("floor").hidden = state.solved;
    const art = state.solved ? "./assets/beyond.webp" : "./assets/chamber.webp?v=110";
    if ($("art").getAttribute("src") !== art) $("art").src = art;
    $("art").alt = state.solved ? "Η αίθουσα των σπασμένων αναμνήσεων πέρα από το κατώφλι." : "Πέντε αριθμημένες πόρτες εναλλάσσονται με έξι ψηλούς καθρέφτες.";
    if (announce && ready && attempt && state.lastDoor > 1 && !state.solved) {
      $("wrong").textContent = labels[state.lastDoor-1]+" Πύλη · Ζημιά 4D6";
      $("wrong").hidden = false;
      damageTimer = setTimeout(() => { $("wrong").hidden = true; },4500);
    }
    $("known-found").textContent = game.discovery;
    $("known-hint").textContent = game.clue;
    $("known-found").hidden = !state.found;
    $("known-hint").hidden = !state.hint;
    if (announce && ready && !reset && !state.solved) {
      if (state.found && !previous.found) notice(game.discovery,11000);
      else if (state.hint && !previous.hint) notice(game.clue,9000);
    }
    controls();
  }
  async function act(type, extra = {}) {
    if (!ready || pending) return;
    const cmd = {type, ...extra, id:crypto.randomUUID(), epoch:state.epoch};
    if (!embedded) {
      const next = game.change(state,cmd,role === "GM");
      try {localStorage.setItem(game.key,JSON.stringify(next));} catch {}
      render(next);
      return;
    }
    pending = cmd; controls();
    try {
      await obr.broadcast.sendMessage(game.channel,cmd,{destination:"ALL"});
      if (pending !== cmd) return;
      timeout = setTimeout(async () => {
        if (pending !== cmd) return;
        try {render((await obr.room.getMetadata())[game.key] || game.initial());} catch {}
        if (pending !== cmd) return;
        pending = null; controls();
        notice("Η ενέργεια δεν επιβεβαιώθηκε. Έλεγξε ότι ο DM είναι συνδεδεμένος και δοκίμασε ξανά.");
      },4800);
    } catch {
      pending = null; controls();
      notice("Η αποστολή απέτυχε. Δοκίμασε ξανά.");
    }
  }
  function inspectMirror(index) {
    stopVoice();
    if (index !== 5) notice(game.bolted);
    else if (state.found) notice(game.discovery,11000);
    else act("inspect");
  }
  for (const [i,voice] of game.voices.entries()) {
    let timer, startX, startY, inspected = false;
    const button = hotspot(mirrorRects[i],"Καθρέφτης "+voice[0],"mirror-"+(i+1),() => {
      if (!inspected) playVoice(i);
      inspected = false;
    });
    button.setAttribute("aria-describedby","mirror-help");
    const nameplate = document.createElement("span");
    nameplate.className = "mirror-name";
    nameplate.setAttribute("aria-hidden", "true");
    nameplate.textContent = voice[0];
    button.append(nameplate);
    function inspectOnce() {
      clearTimeout(timer);
      if (!inspected) inspectMirror(i);
      inspected = true;
    }
    button.onpointerdown = event => {
      clearTimeout(timer); inspected = false; startX = event.clientX; startY = event.clientY;
      if (event.button === 0) timer = setTimeout(inspectOnce,650);
    };
    button.onpointermove = event => {
      if (Math.hypot(event.clientX-startX,event.clientY-startY)>10) clearTimeout(timer);
    };
    button.onpointerup = button.onpointercancel = button.onpointerleave = () => clearTimeout(timer);
    button.oncontextmenu = event => { event.preventDefault(); inspectOnce(); };
    button.onkeydown = event => {
      if (event.shiftKey && event.key === "Enter") {
        event.preventDefault(); if (!event.repeat) inspectMirror(i);
      } else if (event.key === "Enter" || event.key === " ") inspected = false;
    };
    $("mirrors").append(button);
  }
  const inscription = Array.from($("floor").querySelectorAll("textPath"), arc => arc.textContent).join(" ");
  $("inscription-words").textContent = "«" + inscription + "»";
  $("floor").onclick = () => { stopVoice(); $("inscription").showModal(); };
  doorRects.forEach((rect,i) => {
    const btn = hotspot(rect,labels[i]+" Πύλη","door-"+(i+1),() => {
      stopVoice();
      door = i+1; selectedEpoch = state.epoch; $("choice-title").textContent=labels[i]+" Πύλη";
      $("choice").returnValue = "cancel"; $("choice").showModal();
    });
    $("doors").append(btn);
  });
  $("choice").addEventListener("close",() => {
    if ($("choice").returnValue==="yes" && !state.solved && selectedEpoch === state.epoch) act("door",{door});
  });
  $("dm").onclick = () => {
    if(role !== "GM") return;
    $("reset-confirm").hidden=true; $("solution").open=false; $("controls").showModal();
  };
  $("give").onclick = () => { $("controls").close(); act("hint"); };
  $("reset").onclick = () => { $("reset-confirm").hidden=false; $("keep").focus(); };
  $("keep").onclick = () => { $("reset-confirm").hidden=true; };
  $("restart").onclick = () => { $("controls").close(); act("reset"); };
  async function toggleFullscreen() {
    if ($("controls").open) $("controls").close();
    stopVoice();
    try {
      if (embedded && isModal) await obr.modal.close(modalId);
      else if (embedded) {
        const url = new URL("./index.html",location.href); url.searchParams.set("wide","1"); url.searchParams.set("v","130");
        await obr.modal.open({id:modalId,url:url.href,fullScreen:true,hideBackdrop:true,hidePaper:true});
      } else if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { notice("Η πλήρης οθόνη δεν είναι διαθέσιμη σε αυτό το παράθυρο."); }
  };
  $("full").onclick = toggleFullscreen;
  if (isModal) $("full").textContent="Κλείσιμο πλήρους οθόνης";
  $("stage").ondblclick = event => { if (event.target === $("art")) toggleFullscreen(); };
  document.addEventListener("keydown",event => {
    if (document.querySelector("dialog[open]") || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === "f" || (isModal && event.key === "Escape")) {
      event.preventDefault(); toggleFullscreen();
    }
  });
  render(state);
  if (embedded) {
    obr.onReady(async () => {
      try {
        obr.room.onMetadataChange(meta => render(meta[game.key] || game.initial()));
        obr.player.onChange(player => {role = player.role; controls();});
        role = await obr.player.getRole();
        const metadata = await obr.room.getMetadata();
        ready = true;
        render(metadata[game.key] || state,false); controls();
      } catch {notice("Το δωμάτιο δεν απαντά. Κλείσε και άνοιξε ξανά το extension.");}
    });
  } else {
    role = new URL(location.href).searchParams.get("dm") === "1" ? "GM" : "PLAYER";
    ready = true;
    let saved;
    try {saved=JSON.parse(localStorage.getItem(game.key));} catch {}
    render(saved?.recent && Number.isInteger(saved.rev) ? saved : state,false);
  }
})();
