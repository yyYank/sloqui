import { serve } from "@hono/node-server";
import { createApp } from "./app";

const port = 15176;

// 手元のブラウザからだけ使うので、同じ LAN のほかの端末からはつながらないようにする
serve({ fetch: createApp().fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`sloqui server listening on http://127.0.0.1:${port}`);
});
