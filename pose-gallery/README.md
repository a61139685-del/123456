# 名畫姿勢美術館

用瀏覽器開啟 GitHub Pages 上的遊戲。相機模式會用 MediaPipe 辨識上半身七個關節點。完成動作並保持姿勢約一秒，遊戲會從 20 幅作品選出最相近的一幅並顯示三選一。示範模式可循環播放每幅作品的參考姿勢，不需要鏡頭。

- 選項支援點選和數字鍵 1–3。
- E 切換原畫與動作畫面，空白鍵開始下一輪。
- 開啟相機需要 HTTPS 或 localhost。相機只在按下「開啟鏡頭」後啟用，影像在裝置上處理。離開遊戲或按「關閉鏡頭」會停止畫面擷取。
- 可用 `python -m http.server 8000` 在本機執行。用瀏覽器開啟 http://localhost:8000/。

作品資訊與來源連結記錄於 works.json。MediaPipe Tasks Vision 版本為 0.10.22-rc.20250304，套件授權位於 vendor/LICENSE-MediaPipe.txt。姿勢模型採用 MediaPipe Pose Landmarker Lite。GalleryTC.otf 與 ExhibitionTC.woff2 分別是 Noto Sans CJK TC 與 Noto Serif CJK TC 的子集，授權位於 assets/FONT-LICENSE.txt。

## 音樂與音效

背景音樂為巴赫《C 大調前奏曲》（BWV 846）。此版本利用軟體合成鋼琴，樂譜與 MIDI 來自 [Mutopia Project 的公有領域版本](https://www.mutopiaproject.org/ftp/BachJS/BWV846/wtk1-prelude1/wtk1-prelude1.ly)。配對、作答和切換下一輪的音效由 Web Audio 即時合成。兩個開關各自記住上次設定。開始鏡頭或示範後，網站才播放音樂。

## 兩分鐘挑戰

入口可選單人挑戰或建立雙人邀請。雙人遊戲會等兩位玩家開啟鏡頭或示範，再一起開始。每場各自計分，同一幅作品只計一次。答錯可以依照提示重試。右側同步展示對手的姿勢骨架和本場得分。邀請房間只傳送姿勢座標、作品和計分資料。

相機模式配對後，可以用一隻手比 1、2 或 3。先放下手或握拳，再比出數字並停住約 0.65 秒。手部關節由 MediaPipe Hand Landmarker 在瀏覽器辨識，作答影像在裝置上處理。無鏡頭示範也可用滑鼠、觸控或數字鍵作答。

## 雙人拼畫

在首頁點「雙人拼畫」，把邀請連結傳給一位隊友。兩人會先看同一組 10 幅畫 20 秒，接著有 2 分鐘自由拼畫。房主負責鏡頭畫面左側的手臂，受邀玩家負責右側。一起維持匹配的姿勢約一秒可獲得共同的 1 分，同一幅畫只計一次，滿分 10 分。示範會自動演出參考姿勢。
