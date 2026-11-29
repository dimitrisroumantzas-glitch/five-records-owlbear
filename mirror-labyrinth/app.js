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
  let state = game.initial(), role = "", ready = false, active = 0, door = 0;
  let pending = null, timeout, selectedEpoch = 0;
  const show = (id, value) => { const element = $(id); element.textContent = value; element.hidden = !value; };
  const testimony = $("audio");
  let playback = 0;
  function stopVoice() {
    playback++;
    testimony.pause();
    show("audio-status","");
  }
  function chooseVoice(index, play = false) {
    active = index;
    stopVoice();
    const [name, words] = game.voices[index];
    $("speaker").textContent = name;
    $("quote").textContent = "«" + words + "»";
    [...$("voices").children].forEach((el,i) => el.setAttribute("aria-pressed",String(i === index)));
    show("observation","");
    if (!play) return;
    const ticket = playback;
    const clip = "./assets/voices/" + name.toLowerCase() + ".mp3";
    if (testimony.getAttribute("src") !== clip) testimony.src = clip;
    else testimony.currentTime = 0;
    testimony.play().catch(() => {
      if (ticket === playback) show("audio-status","Το ηχητικό δεν ξεκίνησε. Πάτησε «Ακρόαση ξανά» για νέα δοκιμή.");
    });
  }
  function hotspot(rect, label, id, action) {
    const [left, top, right, bottom] = rect;
    const button = document.createElement("button");
    button.type = "button"; button.id = id; button.className = "hotspot";
    button.setAttribute("aria-label",label); button.title = label;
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
    $("inspect").disabled = busy || state.solved;
    $("give").disabled = busy || state.solved || state.hint;
    $("restart").disabled = busy;
    $("dm").hidden = role !== "GM";
    if (role !== "GM" && $("controls").open) $("controls").close();
  }
  function render(next) {
    if (!next || next.rev < state.rev) return;
    const reset = state.epoch !== next.epoch;
    const newDoorAttempt = next.doorEvent && next.doorEvent !== state.doorEvent;
    if (newDoorAttempt || reset || (next.solved && !state.solved)) stopVoice();
    state = next;
    if (reset || (pending && state.recent.includes(pending.id)) || state.solved ||
       (pending?.type === "inspect" && state.found) || (pending?.type === "hint" && state.hint)) {
      pending = null; clearTimeout(timeout); show("sync","");
    }
    if (reset || state.solved) {
      if ($("choice").open) $("choice").close("cancel");
      show("observation","");
    }
    if (reset) chooseVoice(0);
    $("doors").hidden = state.solved;
    $("mirrors").hidden = state.solved;
    const art = state.solved ? "./assets/beyond.webp" : "./assets/chamber.webp?v=110";
    if ($("art").getAttribute("src") !== art) $("art").src = art;
    $("art").alt = state.solved ? "Η αίθουσα των σπασμένων αναμνήσεων πέρα από το κατώφλι." : "Πέντε πόρτες με αριθμούς I έως V. Έξι ψηλοί καθρέφτες εναλλάσσονται με τις πόρτες.";
    $("scene-title").textContent = state.solved ? "Η αίθουσα των σπασμένων αναμνήσεων" : "Οι πέντε πύλες";
    $("scene-help").textContent = state.solved ? "Η πρώτη πόρτα ανοίγει προς τα μέσα. Ένα κομμάτι γυαλί κυλά και σταματά στη μύτη της μπότας σου." : "Πάτησε έναν καθρέφτη για ακρόαση ή μια πόρτα για να δοκιμάσεις τη λαβή.";
    const wrong = state.lastDoor > 1 && !state.solved;
    show("wrong", wrong ? labels[state.lastDoor-1]+" Πύλη · Ζημιά 4D6" : "");
    if (wrong && newDoorAttempt && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      $("wrong").animate([{opacity:.45},{opacity:1}],{duration:300});
    }
    show("found", state.found ? game.discovery : "");
    show("hint", state.hint ? game.clue : "");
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
    pending = cmd; controls(); show("sync","Η ομάδα δοκιμάζει…");
    try {
      await obr.broadcast.sendMessage(game.channel,cmd,{destination:"ALL"});
      if (pending !== cmd) return;
      timeout = setTimeout(async () => {
        if (pending !== cmd) return;
        try {render((await obr.room.getMetadata())[game.key] || game.initial());} catch {}
        if (pending !== cmd) return;
        pending = null; controls();
        show("sync","Η ενέργεια δεν επιβεβαιώθηκε. Έλεγξε ότι ο DM είναι συνδεδεμένος και δοκίμασε ξανά.");
      },4800);
    } catch {
      pending = null; controls();
      show("sync","Η αποστολή απέτυχε. Δοκίμασε ξανά.");
    }
  }
  for (const [i,voice] of game.voices.entries()) {
    const play = () => chooseVoice(i,true);
    const btn = document.createElement("button"); btn.textContent = voice[0];
    btn.onclick = play; $("voices").append(btn);
    $("mirrors").append(hotspot(mirrorRects[i],"Καθρέφτης "+voice[0],"mirror-"+(i+1),play));
  }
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
  $("inspect").onclick = () => {
    if (active !== 5) show("observation",game.bolted);
    else if (state.found) show("observation",game.discovery);
    else act("inspect");
  };
  $("speak").onclick = () => chooseVoice(active,true);
  $("dm").onclick = () => {
    if(role !== "GM") return;
    $("reset-confirm").hidden=true; $("solution").open=false; $("controls").showModal();
  };
  $("give").onclick = () => { $("controls").close(); act("hint"); };
  $("reset").onclick = () => { $("reset-confirm").hidden=false; $("keep").focus(); };
  $("keep").onclick = () => { $("reset-confirm").hidden=true; };
  $("restart").onclick = () => { $("controls").close(); act("reset"); };
  $("full").onclick = async () => {
    stopVoice();
    try {
      if (embedded && isModal) await obr.modal.close(modalId);
      else if (embedded) {
        const url = new URL("./index.html",location.href); url.searchParams.set("wide","1"); url.searchParams.set("v","110");
        await obr.modal.open({id:modalId,url:url.href,fullScreen:true,hideBackdrop:true,hidePaper:true});
      } else if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { show("sync","Η πλήρης οθόνη δεν είναι διαθέσιμη σε αυτό το παράθυρο."); }
  };
  if (isModal) { $("full").textContent="×"; $("full").setAttribute("aria-label","Κλείσιμο πλήρους οθόνης"); }
  chooseVoice(0); render(state);
  if (embedded) {
    obr.onReady(async () => {
      try {
        obr.room.onMetadataChange(meta => render(meta[game.key] || game.initial()));
        obr.player.onChange(player => {role = player.role; controls();});
        role = await obr.player.getRole();
        const metadata = await obr.room.getMetadata();
        ready = true; $("mode").textContent="Owlbear Rodeo";
        render(metadata[game.key] || state); controls();
      } catch {show("sync","Το δωμάτιο δεν απαντά. Κλείσε και άνοιξε ξανά το extension.");}
    });
  } else {
    role="GM"; ready=true; $("mode").textContent="Τοπική δοκιμή";
    let saved;
    try {saved=JSON.parse(localStorage.getItem(game.key));} catch {}
    render(saved?.recent && Number.isInteger(saved.rev) ? saved : state);
  }
})();
