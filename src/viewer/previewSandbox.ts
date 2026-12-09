// AI が書いた HTML は信用しない。allow-same-origin を付けないので、中のスクリプトは sloqui の画面や API に触れない
export const PREVIEW_SANDBOX = "allow-scripts";
