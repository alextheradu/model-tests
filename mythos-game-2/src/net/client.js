// Multiplayer client (placeholder until the network layer is wired in).
export class NetClient {
  constructor(app) { this.app = app; this.connected = false; this.inMatch = false; this.status = 'OFFLINE'; this.ping = 0; this.loss = 0; this.lobby = null; this.id = null; }
  update() { }
  leave() { }
  action() { this.app.ui.toast('MULTIPLAYER SERVER NOT CONNECTED'); }
}
