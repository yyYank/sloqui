// AI が書いた HTML は信用しない。allow-same-origin を付けないので、中のスクリプトは sloqui の画面や API に触れない
// リンクは新しいタブで開き、開いた先のページは sandbox の制限を受けずにふつうに動かす
export const PREVIEW_SANDBOX = "allow-scripts allow-popups allow-popups-to-escape-sandbox";
