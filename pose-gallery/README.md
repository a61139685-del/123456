# 名畫姿勢美術館

用瀏覽器開啟 GitHub Pages 上的遊戲。相機模式會用 MediaPipe 辨識上半身七個關節點。完成動作並保持姿勢約一秒，遊戲會從 20 幅作品選出最相近的一幅並顯示三選一。示範模式可循環播放每幅作品的參考姿勢，不需要鏡頭。

- 選項支援點選和數字鍵 1–3。
- E 切換原畫與動作畫面，空白鍵開始下一輪。
- 開啟相機需要 HTTPS 或 localhost。相機只在按下「開啟鏡頭」後啟用，影像在裝置上處理。離開遊戲或按「關閉鏡頭」會停止畫面擷取。
- 可用 `python -m http.server 8000` 在本機執行。用瀏覽器開啟 http://localhost:8000/。

作品資訊與來源連結記錄於 works.json。MediaPipe Tasks Vision 版本為 0.10.22-rc.20250304，套件授權位於 vendor/LICENSE-MediaPipe.txt。姿勢模型採用 MediaPipe Pose Landmarker Lite。GalleryTC.otf 是 Noto Sans CJK TC 的子集，授權位於 assets/FONT-LICENSE.txt。
