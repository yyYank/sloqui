// 中身がタグとして読まれない要素。この中の < を開始タグと取り違えると中身が壊れる
const RAW_TEXT_TAGS = new Set(["script", "style", "textarea", "title", "noscript", "xmp", "iframe"]);

const TAG_NAME = /[A-Za-z][A-Za-z0-9-]*/y;

function countNewlines(text: string): number {
  let count = 0;
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) {
    count++;
  }
  return count;
}

// クリックした場所を元の HTML の行に戻せるよう、開始タグに何行目かを書き足す。
// 行番号だけが要るので、HTML を組み立て直さず、元の文字列に属性を差し込むだけにする
export function annotateHtmlLines(html: string): string {
  const out: string[] = [];
  let line = 1;
  let i = 0;

  const copy = (end: number) => {
    const chunk = html.slice(i, end);
    out.push(chunk);
    line += countNewlines(chunk);
    i = end;
  };

  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      copy(html.length);
      break;
    }
    copy(lt);

    if (html.startsWith("<!--", i)) {
      const end = html.indexOf("-->", i + 4);
      copy(end === -1 ? html.length : end + 3);
      continue;
    }

    TAG_NAME.lastIndex = i + 1;
    const name = TAG_NAME.exec(html)?.[0];
    if (!name) {
      // 終了タグ・doctype・ただの < はそのまま
      copy(i + 1);
      continue;
    }

    out.push(`<${name} data-sloqui-line="${line}"`);
    i += 1 + name.length;

    // タグの終わりの > を探す。引用符の中の > や改行はタグの終わりではない
    let quote: string | null = null;
    let end = i;
    for (; end < html.length; end++) {
      const c = html[end];
      if (quote) {
        if (c === quote) {
          quote = null;
        }
      } else if (c === '"' || c === "'") {
        quote = c;
      } else if (c === ">") {
        end++;
        break;
      }
    }
    copy(end);

    if (RAW_TEXT_TAGS.has(name.toLowerCase()) && html[i - 2] !== "/") {
      const close = new RegExp(`</${name}`, "ig");
      close.lastIndex = i;
      const found = close.exec(html);
      copy(found ? found.index : html.length);
    }
  }

  return out.join("");
}
