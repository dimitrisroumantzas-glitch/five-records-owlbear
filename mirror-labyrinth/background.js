"use strict";
(() => {
  const obr = MirrorSDK.default;
  const game = Labyrinth;
  if (!obr.isAvailable) return;
  obr.onReady(() => {
    let queue = Promise.resolve();
    async function process(event) {
      if (await obr.player.getRole() !== "GM") return;
      const [own, peers] = await Promise.all([obr.player.getConnectionId(), obr.party.getPlayers()]);
      const gms = [own, ...peers.filter(p => p.role === "GM").map(p => p.connectionId)].sort();
      if (gms[0] !== own) return;
      const sender = event.connectionId === own ? {role:"GM"} : peers.find(p => p.connectionId === event.connectionId);
      if (!sender) return;
      const meta = await obr.room.getMetadata();
      const state = meta[game.key] || game.initial();
      const next = game.change(state, event.data, sender.role === "GM");
      if (next !== state) await obr.room.setMetadata({[game.key]:next});
    }
    obr.broadcast.onMessage(game.channel, event => {
      queue = queue.then(() => process(event)).catch(error => console.error("Mirror Labyrinth",error));
    });
  });
})();
