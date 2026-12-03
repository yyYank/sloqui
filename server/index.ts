import { serve } from "@hono/node-server";
import { homedir } from "node:os";
import { join } from "node:path";
import { createApp } from "./app";
import { JsonFolderStore } from "./store/folderStore";

const port = 15176;
const folderStore = new JsonFolderStore(join(process.cwd(), "data", "folder.json"));

// 手元のブラウザからだけ使うので、同じ LAN のほかの端末からはつながらないようにする
serve({ fetch: createApp({ home: homedir(), folderStore }).fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`sloqui server listening on http://127.0.0.1:${port}`);
});
