# 簿記の伝票ドリル

日商簿記3級の学習アプリ（Web）。スマホとPCで動く。登録なし、記録は端末内。

| 場所 | 役割 |
|---|---|
| `data/journal.js` | 仕訳問題（1行1問） |
| `data/lessons.js` | レッスン |
| `data/closing.js` | 決算問題の計算エンジンと会社データ |
| `data/books.js` | 第2問対策の帳簿問題 |
| `engine.js` | 出題、採点、復習日、模試の組み立て |
| `app.js` / `app.css` | 画面 |
| `docs/design.md` | 設計メモ |

テスト: `/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc test.js`

動かす: `python3 -m http.server 8131` のあと http://localhost:8131

公開用のファイルを変えたら `sw.js` の `C` の番号を上げる。
