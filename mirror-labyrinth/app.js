"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const game = Labyrinth;
  const obr = MirrorSDK.default;
  const embedded = obr.isAvailable;
  const modalId = "gr.4keys.mirror-labyrinth/full";
  const isModal = new URL(location.href).searchParams.has("wide");
  const roman = ["I","II","III","IV","V"];
  const labels = ["Πρώτη","Δεύτερη","Τρίτη","Τέταρτη","Πέμπτη"];
  let state = game.initial(), role = "", ready = false, active = 0, door = 0;
  let pending = null, timeout, selectedEpoch = 0;
  const show = (id, value) => { const element = $(id); element.textContent = value; element.hidden = !value; };
  const speech = window.speechSynthesis;
  function speakable() {
    return speech?.getVoices().find(voice => /^el\b/i.test(voice.lang));
  }
  function chooseVoice(index) {
    active = index;
    speech?.cancel();
    const [name, words] = game.voices[index];
    $("speaker").textContent = name;
    $("quote").textContent = "«" + words + "»";
    [...$("voices").children].forEach((el,i) => el.setAttribute("aria-pressed",String(i === index)));
    show("observation","");
  }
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
    const art = state.solved ? "./assets/beyond.webp" : "./assets/chamber.webp";
    if ($("art").getAttribute("src") !== art) $("art").src = art;
    $("art").alt = state.solved ? "Η αίθουσα των σπασμένων αναμνήσεων πέρα από το κατώφλι." : "Πέντε πέτρινες πύλες στη σειρά και καθρέφτες στους πλαϊνούς τοίχους.";
    $("scene-title").textContent = state.solved ? "Η αίθουσα των σπασμένων αναμνήσεων" : "Οι πέντε πύλες";
    $("scene-help").textContent = state.solved ? "Η πρώτη πόρτα ανοίγει προς τα μέσα. Ένα κομμάτι γυαλί κυλά και σταματά στη μύτη της μπότας σου." : "Επίλεξε μια πύλη για να πλησιάσεις.";
    show("wrong", state.lastDoor && !state.solved ? labels[state.lastDoor-1]+" Πύλη · Το χέρι σου καθρεφτίζεται πίσω από το γυαλί. Η λαβή μένει ακίνητη." : "");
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
    const btn = document.createElement("button"); btn.textContent = voice[0];
    btn.onclick = () => chooseVoice(i); $("voices").append(btn);
  }
  [26.1,40.3,54.1,68.5,83.0].forEach((x,i) => {
    const btn = document.createElement("button"); btn.className="door";
    btn.id = "door-"+(i+1); btn.style.left=x+"%"; btn.setAttribute("aria-label",labels[i]+" Πύλη");
    const plate = document.createElement("span"); plate.textContent=roman[i]; btn.append(plate);
    btn.onclick = () => {
      door = i+1; selectedEpoch = state.epoch; $("choice-title").textContent=labels[i]+" Πύλη";
      $("choice").returnValue = "cancel"; $("choice").showModal();
    };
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
  function refreshSpeech() {$("speak").hidden = !speakable();}
  speech?.addEventListener("voiceschanged",refreshSpeech); refreshSpeech();
  $("speak").onclick = () => {
    const voice = speakable(); if (!voice) return;
    speech.cancel();
    const line = new SpeechSynthesisUtterance(game.voices[active][1]); line.voice=voice; line.lang="el-GR";
    speech.speak(line);
  };
  $("dm").onclick = () => {
    if(role !== "GM") return;
    $("reset-confirm").hidden=true; $("solution").open=false; $("controls").showModal();
  };
  $("give").onclick = () => { $("controls").close(); act("hint"); };
  $("reset").onclick = () => { $("reset-confirm").hidden=false; $("keep").focus(); };
  $("keep").onclick = () => { $("reset-confirm").hidden=true; };
  $("restart").onclick = () => { $("controls").close(); act("reset"); };
  $("full").onclick = async () => {
    try {
      if (embedded && isModal) await obr.modal.close(modalId);
      else if (embedded) {
        const url = new URL("./index.html",location.href); url.searchParams.set("wide","1");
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
