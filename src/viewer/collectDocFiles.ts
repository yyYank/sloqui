// ドロップされたフォルダを読むための、FileSystemEntry のうち使う部分だけ
export type FileEntryLike = {
  isFile: true;
  isDirectory: false;
  fullPath: string;
  file: (success: (file: File) => void, error?: (err: unknown) => void) => void;
};

export type DirectoryEntryLike = {
  isFile: false;
  isDirectory: true;
  fullPath: string;
  createReader: () => {
    readEntries: (success: (entries: EntryLike[]) => void, error?: (err: unknown) => void) => void;
  };
};

export type EntryLike = FileEntryLike | DirectoryEntryLike;

export type DocFile = {
  path: string;
  file: File;
};

export async function collectDocFiles(entries: EntryLike[]): Promise<DocFile[]> {
  const files: DocFile[] = [];
  for (const entry of entries) {
    files.push(...(await walk(entry)));
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

async function walk(entry: EntryLike): Promise<DocFile[]> {
  if (entry.isFile) {
    if (!/\.(html?|md)$/i.test(entry.fullPath)) {
      return [];
    }
    const file = await new Promise<File>((resolve, reject) => entry.file(resolve, reject));
    return [{ path: entry.fullPath.replace(/^\//, ""), file }];
  }
  const files: DocFile[] = [];
  for (const child of await readAllEntries(entry)) {
    files.push(...(await walk(child)));
  }
  return files;
}

// readEntries は一度に全部を返さないので、空配列が返るまで読み続ける
async function readAllEntries(dir: DirectoryEntryLike): Promise<EntryLike[]> {
  const reader = dir.createReader();
  const all: EntryLike[] = [];
  for (;;) {
    const batch = await new Promise<EntryLike[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (batch.length === 0) {
      return all;
    }
    all.push(...batch);
  }
}
