import { type KeyboardEvent, useEffect, useRef, useState } from "react";

type Props = {
  folder: string | null;
  onSubmit: (path: string) => void;
};

// ターミナルのように、打ちながらフォルダの path を補完する入力欄
export function FolderInput({ folder, onSubmit }: Props) {
  const [value, setValue] = useState(folder ?? "");
  const [candidates, setCandidates] = useState<string[]>([]);
  // 打つのが速いと候補の返事が前後するので、最後に打った分の返事だけを使う
  const latestRequest = useRef(0);

  useEffect(() => {
    setValue(folder ?? "");
  }, [folder]);

  async function updateCandidates(input: string) {
    const request = ++latestRequest.current;
    const res = await fetch(`/api/complete?input=${encodeURIComponent(input)}`);
    const body: { candidates: string[] } = await res.json();
    if (request === latestRequest.current) {
      setCandidates(body.candidates);
    }
  }

  function change(next: string) {
    setValue(next);
    void updateCandidates(next);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Tab" && candidates[0]) {
      e.preventDefault();
      change(candidates[0]);
    }
    if (e.key === "Enter") {
      setCandidates([]);
      onSubmit(value);
    }
  }

  return (
    <div className="folder-input">
      <input
        type="text"
        placeholder="~/Desktop/work"
        value={value}
        spellCheck={false}
        onChange={(e) => change(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => setCandidates([])}
      />
      {candidates.length > 0 && (
        <ul className="candidates">
          {candidates.map((candidate) => (
            <li key={candidate}>
              {/* blur より先に選べるよう、click ではなく mousedown で拾う */}
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => change(candidate)}>
                {candidate}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
