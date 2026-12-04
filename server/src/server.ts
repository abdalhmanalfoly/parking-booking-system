import { createServer } from "http";
import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { initRealtime } from "./modules/realtime/realtime.js";

const http = createServer(createApp());
initRealtime(http);

// 0.0.0.0 binds every IPv4 interface, so the same process answers on localhost and on
// the machine's LAN address. Socket.IO shares this HTTP server.
http.listen(env.PORT, env.HOST, () => {
  const local = env.HOST === "0.0.0.0" || env.HOST === "::" ? "localhost" : env.HOST;
  console.log(`API + Socket.IO listening on http://${local}:${env.PORT} (bound ${env.HOST}:${env.PORT})`);
});
