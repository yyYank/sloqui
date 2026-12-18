import { serve } from "@hono/node-server";
import { homedir } from "node:os";
import { join } from "node:path";
import { createApp } from "./app";
import { JsonCommentStore } from "./store/commentStore";
import { JsonFolderStore } from "./store/folderStore";
import { createClaudeSlopper } from "./slopper/claudeSlopper";
import { createCodexSlopper } from "./slopper/codexSlopper";
import { execWithStdin } from "./slopper/exec";
import { JsonSessionStore } from "./store/sessionStore";
import { JsonSettingsStore } from "./store/settingsStore";

const port = 15176;
const dataDir = join(process.cwd(), "data");

const app = createApp({
  home: homedir(),
  folderStore: new JsonFolderStore(join(dataDir, "folder.json")),
  sessionStore: new JsonSessionStore(join(dataDir, "sessions.json")),
  commentStore: new JsonCommentStore(join(dataDir, "comments.json")),
  settingsStore: new JsonSettingsStore(join(dataDir, "settings.json")),
  sessionRoots: { claude: join(homedir(), ".claude", "projects"), codex: join(homedir(), ".codex", "sessions") },
  orphanCwd: join(dataDir, "orphan-cwd"),
  sloppers: { claude: createClaudeSlopper(execWithStdin), codex: createCodexSlopper(execWithStdin) },
});

// 手元のブラウザからだけ使うので、同じ LAN のほかの端末からはつながらないようにする
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`sloqui server listening on http://127.0.0.1:${port}`);
});
