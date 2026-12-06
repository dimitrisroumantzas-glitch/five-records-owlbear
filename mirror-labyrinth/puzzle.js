"use strict";
const Labyrinth = (() => {
  const key = "gr.4keys.mirror-labyrinth/state-v1";
  const channel = "gr.4keys.mirror-labyrinth/command-v1";
  const mirrors = [
    ["Sirena", "Η αληθινή έξοδος βρίσκεται ακριβώς αριστερά από τη Δεύτερη Πύλη."],
    ["Nyx", "Η Ελόρα είναι εκείνη που λέει την αλήθεια."],
    ["Killua", "Η σωστή πύλη φέρει ζυγό αριθμό."],
    ["Gogo", "Η Σιρένα και ο Νιξ ψεύδονται και οι δύο."],
    ["Elora", "Η έξοδος βρίσκεται ανάμεσα στη Δεύτερη και την Τέταρτη Πύλη."],
    ["Jade", "Ο ασφαλής δρόμος βρίσκεται πίσω από την τελευταία πύλη στα δεξιά."]
  ];
  const bolted = "Το παλιό πλαίσιο είναι βιδωμένο στην πέτρα. Το γυαλί μένει ακίνητο.";
  const discovery = "Η ασημωμένη πλάτη του καθρέφτη της Jade ξεκολλά από τον τοίχο. Από το πλάι βλέπετε πίσω από την πέμπτη πύλη. Υπάρχει μόνο συμπαγής βράχος.";
  const clue = "Αν έλεγε την αλήθεια η Elora, τι θα σήμαινε αυτό για τα λόγια του Nyx;";
  const initial = () => ({rev:0, epoch:0, solved:false, lastDoor:null, found:false, hint:false, recent:[]});
  function change(state, cmd, gm) {
    if (!cmd || typeof cmd.id !== "string" || cmd.id.length > 70 || !cmd.id ||
        cmd.epoch !== state.epoch || state.recent.includes(cmd.id)) return state;
    let next = {...state};
    switch (cmd.type) {
      case "door":
        if (state.solved || !Number.isInteger(cmd.door) || cmd.door < 1 || cmd.door > 5) return state;
        next.doorEvent = cmd.id;
        next.lastDoor = cmd.door;
        next.solved = cmd.door === 1;
        break;
      case "inspect":
        if (state.found || state.solved) return state;
        next.found = true;
        break;
      case "hint":
        if (!gm || state.hint || state.solved) return state;
        next.hint = true;
        break;
      case "reset":
        if (!gm) return state;
        next = {...initial(), epoch:state.epoch + 1};
        break;
      default: return state;
    }
    next.rev = state.rev + 1;
    next.recent = [...(cmd.type === "reset" ? [] : state.recent).slice(-23), cmd.id];
    return next;
  }
  return {key, channel, mirrors, bolted, discovery, clue, initial, change};
})();
