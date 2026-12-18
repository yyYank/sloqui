import type { SlopperKind } from "./sessionRow";

// Claude Code と Codex を一目で見分けるためのアイコン。SVG は public/icons/ に置き、<img> で読む
export function AgentIcon({ agent }: { agent: SlopperKind }) {
  return <img className={`agent-icon ${agent}`} src={`/icons/${agent}.svg`} alt="" width={14} height={14} />;
}
